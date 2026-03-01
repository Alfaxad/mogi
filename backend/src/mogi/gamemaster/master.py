"""Game Master -- orchestrates scenario setup, event injection, and moderator for voice rooms."""

from __future__ import annotations

import logging
import random

from mogi.agent.models import AgentConfig, AgentAppearance, AgentPersonality
from mogi.gamemaster.scenarios import get_scenario_template
from mogi.llm.base import LLMAdapter
from mogi.simulation.engine import SimulationEngine
from mogi.world.environment import load_environment

logger = logging.getLogger(__name__)

# Default appearance palette for auto-generated agents
APPEARANCE_PALETTE = [
    AgentAppearance(skin_color="#ffd5b8", hair_color="#4a3728", shirt_color="#3b82f6", pants_color="#1f2937"),
    AgentAppearance(skin_color="#e0ac69", hair_color="#1a1a1a", shirt_color="#ef4444", pants_color="#374151"),
    AgentAppearance(skin_color="#ffc8a8", hair_color="#8b4513", shirt_color="#22c55e", pants_color="#4b5563"),
    AgentAppearance(skin_color="#c68642", hair_color="#2c1810", shirt_color="#f97316", pants_color="#1e3a8a"),
    AgentAppearance(skin_color="#ffe4c4", hair_color="#d4a574", shirt_color="#8b5cf6", pants_color="#365314"),
]

# Prompt for the GameMaster to inject dynamic events
EVENT_INJECTION_PROMPT = """You are the Game Master for a live voice room called "{scenario_name}".

Current time: {time}
Day: {day}

Agents and their states:
{agent_states}

Recent events:
{recent_events}

As Game Master, decide if something interesting should happen to keep the room dynamic and engaging.
Consider: surprise announcements, breaking news relevant to the topic, unexpected revelations, group challenges, hot takes.

Only inject an event if it would genuinely make the conversation more interesting. If nothing is needed, respond with no event.

Respond with JSON:
{{
  "inject_event": true,
  "event_type": "announcement|revelation|challenge|breaking_news|hot_take",
  "description": "What happens",
  "affected_agents": ["agent_name1", "agent_name2"],
  "importance": 5
}}

Or if no event is needed:
{{
  "inject_event": false
}}"""

MODERATOR_PROMPT = """You are the moderator/host of a live audio room (like Twitter Spaces / Clubhouse).
Your room is called "{scenario_name}" and features these speakers:
{speaker_list}

Current time: {time} (Day {day})

Recent conversation:
{recent_conversation}

Current atmosphere: {world_context}

{seed_topic_section}

Topics already covered: {topics_covered}

As the moderator, your job is to keep conversation flowing naturally with 10 speakers. You should:
1. Call on specific speakers by name -- "Let's hear from [Name] on this"
2. Use seed topics to introduce fresh discussions
3. Create connections between speakers -- "[Name], you mentioned X earlier -- [Name2], you disagree?"
4. Ask follow-up questions that deepen the discussion
5. Create friendly debate or disagreement when things get too calm
6. Do rapid-fire rounds -- "Quick: everyone's favorite [X]?"
7. Bridge ideas between speakers -- "Let me connect what [Name1] and [Name2] said..."
8. Keep the energy up -- no dead air!

Generate a SHORT moderator interjection (1-2 sentences max) that will prompt a specific speaker to share something interesting. Be a charismatic host.

Respond with JSON:
{{
  "should_moderate": true,
  "message": "the moderator message",
  "target_agent": "name of the agent to address",
  "topic_hint": "brief topic direction for the conversation"
}}

Or if the conversation is flowing well on its own:
{{"should_moderate": false}}"""

MODERATOR_PROMPT_JA = """あなたはライブオーディオルーム（Twitter Spaces / Clubhouseのような）のモデレーター/ホストです。
ルーム名: 「{scenario_name}」 スピーカー:
{speaker_list}

現在時刻: {time} (Day {day})

最近の会話:
{recent_conversation}

現在の雰囲気: {world_context}

{seed_topic_section}

カバー済みトピック: {topics_covered}

モデレーターとして、10人のスピーカーとの会話を自然に進めてください:
1. 名前で呼びかける — 「○○さん、これについてどう思いますか？」
2. シードトピックを自然に導入する
3. スピーカー間のつながりを作る
4. 議論を深めるフォローアップ質問をする
5. 穏やかすぎる時は友好的な議論を促す

短いモデレーターコメント（1〜2文、日本語で）を生成してください。

JSONで回答:
{{
  "should_moderate": true,
  "message": "モデレーターのメッセージ（日本語）",
  "target_agent": "対象スピーカーの名前",
  "topic_hint": "トピックの方向性"
}}

会話がうまく流れている場合:
{{"should_moderate": false}}"""

WORLD_CONTEXT_PROMPT = """You are the Game Master for a live voice room called "{scenario_name}".

Room description: {scenario_description}
Current time: {time}
Day: {day}

Current speaker activities:
{agent_states}

Recent notable events:
{recent_events}

Generate a brief (1-2 sentence) "room context" summary that captures the current conversational atmosphere and dynamics. This will be shared with all agents to help them understand the broader discussion.

Focus on: conversational tensions, group dynamics, emerging themes, mood of the room, hot topics.
Do NOT include individual instructions -- just describe the current state of the room.

Respond with JSON:
{{"world_context": "brief atmospheric summary"}}"""


class GameMaster:
    """Orchestrates room setup, event injection, and moderator for voice rooms."""

    def __init__(
        self,
        llm: LLMAdapter | None = None,
        llm_large: LLMAdapter | None = None,
    ):
        """Initialize with optional two-LLM strategy.

        Args:
            llm: Primary LLM for agents (mistral-small).
            llm_large: Optional larger LLM for orchestration (mistral-large).
                       Falls back to ``llm`` if not provided.
        """
        self.llm = llm
        self.llm_large = llm_large or llm
        self._event_tick_counter = 0
        self._event_injection_interval = 15  # Inject events every N ticks (longer for 10 agents)
        self._context_tick_counter = 0
        self._context_update_interval = 5  # Update world context every 5 ticks
        self._moderator_tick_counter = 0
        self._moderator_interval = 8  # Moderate every N ticks (longer cadence for 10 agents)

        # Seed topic tracking
        self._seed_topics: list[str] = []
        self._topics_covered: set[str] = set()
        self._topic_index = 0

    def setup_from_template(
        self,
        scenario_id: str,
        player_agent_name: str | None = None,
        locale: str = "en",
    ) -> SimulationEngine:
        """Set up a simulation from a pre-built scenario template."""
        template = get_scenario_template(scenario_id, locale=locale)
        if not template:
            raise ValueError(f"Unknown scenario: {scenario_id}")

        # Load environment
        world = load_environment(template["environment"])
        engine = SimulationEngine(world=world, llm=self.llm, locale=locale)
        engine.scenario_description = template.get("description", "")

        # Load seed topics for the moderator
        self._seed_topics = list(template.get("seed_topics", []))
        random.shuffle(self._seed_topics)
        self._topics_covered = set()
        self._topic_index = 0

        # Create agents from template
        for i, agent_data in enumerate(template["default_agents"]):
            personality = AgentPersonality(**agent_data["personality"])
            appearance = APPEARANCE_PALETTE[i % len(APPEARANCE_PALETTE)]

            # Locale-aware display name and role
            if locale == "ja" and agent_data.get("name_ja"):
                display_name = agent_data["name_ja"]
                role_display = agent_data.get("role_ja", agent_data.get("role", ""))
            else:
                display_name = agent_data["name"]
                role_display = agent_data.get("role", "")

            config = AgentConfig(
                name=agent_data["name"],
                display_name=display_name,
                role=agent_data["role"],
                role_display=role_display,
                personality=personality,
                appearance=appearance,
                starting_location=tuple(agent_data.get("starting_location", (0, 0))),
                is_player_controlled=False,  # No player agents in clubhouse mode
                daily_routine=agent_data.get("daily_routine", ""),
                lifestyle=agent_data.get("lifestyle", ""),
                sprite_character=agent_data.get("sprite_character", ""),
            )

            engine.add_agent(config)
            logger.info(f"Created agent: {config.name} (AI) at {config.starting_location}")

        return engine

    def _get_next_seed_topic(self) -> str | None:
        """Get the next unused seed topic, cycling through the list."""
        if not self._seed_topics:
            return None

        # Try to find an uncovered topic
        for _ in range(len(self._seed_topics)):
            topic = self._seed_topics[self._topic_index % len(self._seed_topics)]
            self._topic_index += 1
            if topic not in self._topics_covered:
                return topic

        # All topics covered -- reset and pick a random one
        self._topics_covered.clear()
        topic = random.choice(self._seed_topics)
        return topic

    async def maybe_inject_event(
        self,
        engine: SimulationEngine,
        recent_events: list[dict] | None = None,
    ) -> dict | None:
        """Periodically ask the large LLM if an interesting event should happen."""
        self._event_tick_counter += 1
        if self._event_tick_counter < self._event_injection_interval:
            return None
        self._event_tick_counter = 0

        if not self.llm_large:
            return None

        # Build context about current state
        agent_states = "\n".join(
            f"- {agent.config.display_name or name}: "
            f"{agent.scratch.curr_action_description or 'idle'} "
            f"(emotion: {agent.scratch.curr_emotion or 'neutral'})"
            for name, agent in engine.agents.items()
        )

        recent_text = ""
        if recent_events:
            recent_text = "\n".join(
                f"- {e.get('description', e.get('text', str(e)))}"
                for e in recent_events[-10:]
            )

        prompt = EVENT_INJECTION_PROMPT.format(
            scenario_name=engine.world.name,
            time=engine.world.time_string(),
            day=engine.world.day,
            agent_states=agent_states,
            recent_events=recent_text or "No recent notable events.",
        )

        try:
            result = await self.llm_large.generate_json_for_agent(
                "GameMaster",
                prompt=prompt,
                temperature=0.9,
            )
            if result.get("inject_event"):
                event = {
                    "type": "world_event",
                    "event_type": result.get("event_type", "announcement"),
                    "description": result.get("description", ""),
                    "affected_agents": result.get("affected_agents", []),
                    "importance": result.get("importance", 5),
                }

                # Store event in affected agents' memories
                for agent_name in event["affected_agents"]:
                    agent = engine.get_agent(agent_name)
                    if agent:
                        agent.memory.add_event(
                            description=event["description"],
                            subject="World",
                            predicate=event["event_type"],
                            obj=agent_name,
                            poignancy=event["importance"],
                        )

                logger.info(f"GameMaster injected event: {event['description'][:80]}")
                return event
        except Exception as e:
            logger.error(f"Event injection error: {e}")

        return None

    async def generate_world_context(
        self,
        engine: SimulationEngine,
        recent_events: list[dict] | None = None,
    ) -> str | None:
        """Generate a dynamic world context briefing using the large LLM."""
        self._context_tick_counter += 1
        if self._context_tick_counter < self._context_update_interval:
            return None
        self._context_tick_counter = 0

        if not self.llm_large:
            return None

        # Build context about current state
        agent_states = "\n".join(
            f"- {agent.config.display_name or name}: "
            f"{agent.scratch.curr_action_description or 'idle'} "
            f"(emotion: {agent.scratch.curr_emotion or 'neutral'})"
            for name, agent in engine.agents.items()
        )

        recent_text = ""
        if recent_events:
            recent_text = "\n".join(
                f"- {e.get('description', e.get('text', str(e)))}"
                for e in recent_events[-10:]
            )

        prompt = WORLD_CONTEXT_PROMPT.format(
            scenario_name=engine.world.name,
            scenario_description=engine.scenario_description,
            time=engine.world.time_string(),
            day=engine.world.day,
            agent_states=agent_states,
            recent_events=recent_text or "No recent notable events.",
        )

        try:
            result = await self.llm_large.generate_json_for_agent(
                "GameMaster",
                prompt=prompt,
                temperature=0.7,
            )
            context = result.get("world_context", "")
            if context:
                logger.info(f"GameMaster world context: {context[:80]}")
                return context
        except Exception as e:
            logger.error(f"World context generation error: {e}")

        return None

    async def generate_moderator_prompt(
        self,
        engine: SimulationEngine,
        recent_events: list[dict] | None = None,
    ) -> dict | None:
        """Generate a Spaces-host-style moderator interjection.

        Uses seed_topics from the room template to guide conversation.
        Returns a moderator_message event dict, or None.
        """
        self._moderator_tick_counter += 1
        if self._moderator_tick_counter < self._moderator_interval:
            return None
        self._moderator_tick_counter = 0

        if not self.llm_large:
            return None

        # Build speaker list with roles and current state (locale-aware names)
        speaker_list = "\n".join(
            f"- {agent.config.display_name or name} ({agent.config.role_display or agent.config.role}): "
            f"{agent.scratch.curr_action_description or 'idle'}"
            for name, agent in engine.agents.items()
        )

        # Recent conversation (speech events only)
        recent_conversation = ""
        if recent_events:
            speech_events = [
                e for e in recent_events[-20:]
                if e.get("type") in ("agent_speech", "moderator_message")
            ]
            if speech_events:
                recent_conversation = "\n".join(
                    f"[{e.get('agent_id', '?')}]: {e.get('text', '')[:120]}"
                    for e in speech_events
                )

        # Build seed topic section
        next_topic = self._get_next_seed_topic()
        if next_topic:
            seed_topic_section = (
                f"SUGGESTED NEXT TOPIC: \"{next_topic}\"\n"
                f"You can introduce this topic naturally, or skip it if the current conversation is engaging."
            )
        else:
            seed_topic_section = "No specific topic suggestion -- keep the current discussion going."

        topics_covered_str = ", ".join(self._topics_covered) if self._topics_covered else "None yet"

        mod_template = MODERATOR_PROMPT_JA if engine.locale == "ja" else MODERATOR_PROMPT
        prompt = mod_template.format(
            scenario_name=engine.world.name,
            time=engine.world.time_string(),
            day=engine.world.day,
            speaker_list=speaker_list,
            recent_conversation=recent_conversation or "No conversation yet -- kick things off!",
            world_context=engine.world_context or "The room just opened.",
            seed_topic_section=seed_topic_section,
            topics_covered=topics_covered_str,
        )

        try:
            result = await self.llm_large.generate_json_for_agent(
                "GameMaster",
                prompt=prompt,
                temperature=0.85,
            )

            if result.get("should_moderate"):
                message = result.get("message", "")
                target = result.get("target_agent", "")

                if message:
                    # Track the topic as covered
                    topic_hint = result.get("topic_hint", "")
                    if topic_hint:
                        self._topics_covered.add(topic_hint)
                    if next_topic:
                        self._topics_covered.add(next_topic)

                    # Inject the topic into the world context so agents pick it up
                    if topic_hint:
                        engine.world_context = (
                            f"{engine.world_context} The room moderator just said: "
                            f"'{message}'" + (f" Topic: {topic_hint}" if topic_hint else "")
                        )

                    event = {
                        "type": "moderator_message",
                        "agent_id": "Moderator",
                        "agent_name": "Moderator",
                        "text": message,
                        "target": target,
                        "topic_hint": topic_hint,
                    }
                    logger.info(f"Moderator: {message[:80]}")
                    return event

        except Exception as e:
            logger.error(f"Moderator prompt error: {e}")

        return None
