"""Runs the agent cognitive cycle for voice-first clubhouse mode.

Simplified pipeline: perceive -> converse -> reflect
No spatial movement -- agents are always "in the room" talking.
"""

from __future__ import annotations

import logging
from typing import TYPE_CHECKING

from mogi.config import config as app_config
from mogi.i18n.prompts import get_prompt
from mogi.llm.base import LLMAdapter

if TYPE_CHECKING:
    from mogi.agent.agent import Agent
    from mogi.voice.elevenlabs import ElevenLabsService
    from mogi.world.models import World

logger = logging.getLogger(__name__)


async def _synthesize_speech_audio(
    events: list[dict],
    tts_service: "ElevenLabsService | None",
    locale: str = "en",
) -> None:
    """Attach audio_base64 to agent_speech events when TTS is available."""
    if not tts_service:
        return
    for event in events:
        if event.get("type") == "agent_speech" and event.get("text"):
            try:
                audio = await tts_service.synthesize_base64(
                    text=event["text"],
                    agent_name=event["agent_id"],
                    locale=locale,
                )
                if audio:
                    event["audio_base64"] = audio
            except Exception as e:
                logger.warning("TTS synthesis failed for %s: %s", event["agent_id"], e)


async def run_cognitive_tick(
    agent: Agent,
    world: World,
    other_agents: dict[str, Agent],
    llm: LLMAdapter,
    locale: str = "en",
    scenario_description: str = "",
    world_context: str = "",
    tts_service: "ElevenLabsService | None" = None,
) -> dict:
    """Run one cognitive tick for an agent in voice-first mode.

    Simplified for clubhouse: no spatial movement, no pathfinding, no daily schedules.
    Agents focus entirely on conversation and reflection.

    Returns dict of actions taken for broadcasting to clients.
    """
    actions = []

    # 1. PERCEIVE -- agents know who's in the room and what's been said
    agent.perceive(world, other_agents)

    # 2. CONVERSE -- the core of the voice-first experience
    # Decide whether to speak this tick based on room context
    speech_event = await _decide_and_speak(
        agent=agent,
        world=world,
        other_agents=other_agents,
        llm=llm,
        locale=locale,
        scenario_description=scenario_description,
        world_context=world_context,
    )
    if speech_event:
        actions.append(speech_event)

    # 3. REFLECT -- triggered by accumulated importance
    if hasattr(agent.memory, 'importance_sum_recent'):
        importance_sum = agent.memory.importance_sum_recent(20)
        threshold = getattr(agent.scratch, 'importance_trigger_curr', 150)
        if importance_sum >= threshold:
            try:
                reflections = await _run_reflection(agent, llm, locale)
                actions.extend(reflections)
                agent.scratch.importance_trigger_curr = threshold + 150
            except Exception as e:
                logger.error(f"Reflection error for {agent.config.name}: {e}")

    # 4. Synthesize TTS audio for speech events
    await _synthesize_speech_audio(actions, tts_service, locale)

    return {
        "agent_name": agent.config.display_name or agent.name,
        "actions": actions,
        "advisor_response": None,
    }


def _room_system_prompt(agent: Agent, locale: str = "en", scenario_description: str = "") -> str:
    """Build the system prompt for a voice room agent."""
    display_name = agent.config.display_name or agent.name
    return get_prompt("system_agent", locale).format(
        name=display_name,
        role=agent.config.role,
        traits=", ".join(agent.config.personality.traits),
        backstory=agent.config.personality.backstory,
        currently=agent.config.personality.currently,
        scenario_description=scenario_description or "A live voice room discussion.",
    )


async def _decide_and_speak(
    agent: Agent,
    world: World,
    other_agents: dict[str, Agent],
    llm: LLMAdapter,
    locale: str = "en",
    scenario_description: str = "",
    world_context: str = "",
) -> dict | None:
    """Decide if the agent should speak, and generate their utterance.

    In voice-first mode, conversation is driven by:
    - Moderator prompts (world_context includes moderator messages)
    - Natural back-and-forth with other speakers
    - Agent's personality and interests
    """
    system = _room_system_prompt(agent, locale, scenario_description=scenario_description)

    # Build room context
    other_speakers = ", ".join(
        f"{a.config.display_name or name} ({a.config.role_display or a.config.role})"
        for name, a in other_agents.items()
    ) or "no other speakers"

    # Recent conversation from memory
    recent_chat = agent.scratch.chat_history[-8:] if hasattr(agent.scratch, 'chat_history') else []
    recent_dialogue = "\n".join(
        f"{speaker}: {msg}" for speaker, msg in recent_chat
    ) if recent_chat else "The conversation just started."

    # Build layered context
    context_parts = []
    if scenario_description:
        context_parts.append(f"Room topic: {scenario_description}")
    if world_context:
        context_parts.append(f"Current discussion: {world_context}")
    personal_ctx = agent.config.personality.currently or ""
    if personal_ctx:
        context_parts.append(f"Your angle: {personal_ctx}")
    room_context = " | ".join(context_parts) if context_parts else "Open discussion."

    # Speech style guidance
    speech_style = ""
    if hasattr(agent.config.personality, 'speech_style') and agent.config.personality.speech_style:
        speech_style = f"\nYour speech style: {agent.config.personality.speech_style}"

    display_name = agent.config.display_name or agent.name
    if locale == "ja":
        prompt = f"""あなたは{display_name}です。ライブボイスルームのスピーカーです。

ルームコンテキスト: {room_context}
他のスピーカー: {other_speakers}
{speech_style}

最近の会話:
{recent_dialogue}

最近の記憶: {agent.memory.to_context_string(count=5)}

会話の流れに基づいて、今発言すべきかどうか判断してください。
発言すべき場合:
- モデレーターがあなたを名指しした
- 誰かがあなたに質問した、またはあなたの専門分野について言及した
- 今言われたことに対して強い意見や反応がある
- あなたの視点を述べる自然な機会がある

黙っているべき場合:
- 最近話したばかり（他の人に順番を譲る）
- 現在の話題があなたの専門外
- 他の人の興味深いやり取りを聞いていたい

JSONで回答してください（utteranceは必ず日本語で）:
{{
  "should_speak": true,
  "utterance": "あなたの発言（1〜3文、自然な会話調で日本語）",
  "target": "返答相手の名前、または空文字列",
  "emotion": "現在の感情状態",
  "inner_thought": "本当に考えていること"
}}

または聞いている場合:
{{
  "should_speak": false,
  "inner_thought": "聞きながら考えていること"
}}"""
    else:
        prompt = f"""You are {display_name}, a speaker in a live voice room discussion.

Room context: {room_context}
Other speakers in the room: {other_speakers}
{speech_style}

Recent conversation:
{recent_dialogue}

Recent memories: {agent.memory.to_context_string(count=5)}

Based on the conversation flow, decide if you should speak now.
You should speak if:
- The moderator called on you specifically
- Someone asked you a question or mentioned your area of expertise
- You have a strong opinion or reaction to what was just said
- There's a natural opening for your perspective
- The conversation needs a new angle that matches your personality

You should stay quiet if:
- You just spoke recently (let others have a turn)
- The current topic doesn't relate to your expertise
- Others are in an interesting exchange you'd rather listen to

Respond with JSON:
{{
  "should_speak": true,
  "utterance": "Your spoken response (1-3 sentences, conversational and natural)",
  "target": "name of speaker you're responding to, or empty string",
  "emotion": "your current emotional state",
  "inner_thought": "what you're really thinking"
}}

Or if you decide to listen:
{{
  "should_speak": false,
  "inner_thought": "what you're thinking while listening"
}}"""

    try:
        result = await llm.generate_json_for_agent(
            agent.name, prompt=prompt, system=system, temperature=0.85,
        )

        if result.get("should_speak"):
            utterance = result.get("utterance", "...")
            target = result.get("target", "")
            emotion = result.get("emotion", "neutral")

            # Update agent state
            agent.scratch.curr_action = "speaking"
            agent.scratch.curr_action_description = f"Speaking: {utterance[:50]}..."
            agent.scratch.curr_emotion = emotion[:50]
            agent.scratch.curr_emoji = _emotion_to_emoji(emotion)

            # Update chat history for this agent and all others
            if hasattr(agent.scratch, 'chat_history'):
                agent.scratch.chat_history.append((display_name, utterance))
            for other_agent in other_agents.values():
                if hasattr(other_agent.scratch, 'chat_history'):
                    other_agent.scratch.chat_history.append((display_name, utterance))

            # Store in memory
            agent.memory.add_chat(
                description=f"{display_name} said: {utterance}",
                other_agent=target or "the room",
                poignancy=4,
            )

            return {
                "type": "agent_speech",
                "agent_id": agent.name,
                "agent_name": display_name,
                "text": utterance,
                "target": target,
                "emotion": emotion,
            }
        else:
            # Update state to show listening
            inner = result.get("inner_thought", "listening")
            agent.scratch.curr_action = "listening"
            agent.scratch.curr_action_description = f"Listening: {inner[:50]}"
            agent.scratch.curr_emotion = "attentive"

    except Exception as e:
        logger.error(f"Speech decision error for {agent.name}: {e}")
        agent.scratch.curr_action = "listening"
        agent.scratch.curr_action_description = "Listening to the conversation"

    return None


def _emotion_to_emoji(emotion: str) -> str:
    """Map an emotion string to a representative emoji."""
    emotion_lower = emotion.lower()
    mapping = {
        "happy": "\U0001f60a",
        "excited": "\U0001f929",
        "curious": "\U0001f914",
        "thoughtful": "\U0001f4ad",
        "amused": "\U0001f604",
        "surprised": "\U0001f632",
        "skeptical": "\U0001f928",
        "passionate": "\U0001f525",
        "concerned": "\U0001f61f",
        "neutral": "\U0001f60c",
        "agreeing": "\U0001f44d",
        "disagreeing": "\U0001f645",
        "inspired": "\U0001f4a1",
        "confident": "\U0001f4aa",
        "nostalgic": "\U0001f60c",
        "angry": "\U0001f620",
        "sad": "\U0001f622",
    }
    for key, emoji in mapping.items():
        if key in emotion_lower:
            return emoji
    return "\U0001f4ac"  # Default speech bubble


async def _run_reflection(agent: Agent, llm: LLMAdapter, locale: str = "en") -> list[dict]:
    """Generate reflections from recent important memories."""
    recent = agent.memory.get_recent(20)
    if len(recent) < 5:
        return []  # Not enough memories to reflect on

    memories_text = "\n".join(f"- {node.description}" for node in recent)

    # Step 1: Identify focal points
    focal_result = await llm.generate_json_for_agent(
        agent.config.name,
        prompt=get_prompt("focal_point", locale).format(memories=memories_text),
        temperature=0.5,
    )
    focal_points = focal_result.get("focal_points", [])[:3]

    reflection_actions = []
    for focal_point in focal_points:
        # Step 2: Retrieve related memories
        if hasattr(agent.memory, 'retrieve'):
            related = await agent.memory.retrieve(focal_point, count=5)
        else:
            related = recent[:5]

        related_text = "\n".join(f"- {node.description}" for node in related)

        # Step 3: Generate reflection
        reflection_result = await llm.generate_json_for_agent(
            agent.config.name,
            prompt=get_prompt("reflection", locale).format(
                name=agent.config.name,
                focal_point=focal_point,
                related_memories=related_text,
            ),
            temperature=0.6,
        )

        reflection_text = reflection_result.get("reflection", "")
        importance = reflection_result.get("importance", 7)

        if reflection_text:
            agent.memory.add_thought(
                description=reflection_text,
                poignancy=importance,
            )
            reflection_actions.append({
                "type": "agent_reflection",
                "agent_id": agent.config.name,
                "reflection": reflection_text,
            })

    return reflection_actions
