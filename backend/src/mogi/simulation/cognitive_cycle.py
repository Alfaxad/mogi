"""Runs the agent cognitive cycle using LLM calls.

This module orchestrates: perceive -> plan -> execute -> converse -> reflect
for each agent on every simulation tick.
"""

from __future__ import annotations

import logging
from typing import TYPE_CHECKING

from mogi.agent import prompts
from mogi.llm.base import LLMAdapter
from mogi.world.pathfinding import find_path

if TYPE_CHECKING:
    from mogi.agent.agent import Agent
    from mogi.world.models import World

logger = logging.getLogger(__name__)


async def run_cognitive_tick(
    agent: Agent,
    world: World,
    other_agents: dict[str, Agent],
    llm: LLMAdapter,
) -> dict:
    """Run one cognitive tick for an agent.

    Returns dict of actions taken for broadcasting to clients.
    """
    actions = []

    # 1. PERCEIVE
    perceived = agent.perceive(world, other_agents)

    # 2. Handle advisor messages (save context before clearing flag)
    advisor_response = None
    advisor_ctx = ""
    if agent.scratch.advisor_message_pending:
        advisor_response = await _handle_advisor_message(agent, llm)
        advisor_ctx = agent.get_advisor_context(clear=False)
        agent.scratch.advisor_message_pending = False

    # 3. PLAN -- Decide what to do
    if agent.needs_daily_plan:
        await _generate_daily_plan(agent, world, llm)
        agent.needs_daily_plan = False

    action_result = await _decide_action(agent, world, perceived, llm, advisor_ctx=advisor_ctx)

    # 4. EXECUTE -- Carry out the decided action
    if action_result:
        execute_result = _execute_action(agent, world, action_result)
        actions.append(execute_result)

        # Store event in memory
        agent.memory.add_event(
            description=action_result.get("description", ""),
            subject=agent.name,
            predicate=action_result.get("action", "idle"),
            obj=action_result.get("target", ""),
            poignancy=3,
        )

    # 5. CONVERSE -- If near another agent and initiated conversation
    if action_result and action_result.get("action") == "talk_to":
        target_name = action_result.get("target", "")
        if target_name in other_agents and not agent.scratch.chatting_with:
            partner = other_agents[target_name]
            # Use conversation burst for a multi-turn exchange
            speech_events = await _run_conversation_sequence(
                agent, partner, world, llm, max_turns=4,
            )
            actions.extend(speech_events)
        elif agent.scratch.chatting_with:
            # Continue existing conversation with a single turn
            convo = await _run_conversation_turn(agent, world, other_agents, llm)
            if convo:
                actions.append(convo)

    # 6. REFLECT -- triggered by accumulated importance
    if hasattr(agent.memory, 'importance_sum_recent'):
        importance_sum = agent.memory.importance_sum_recent(20)
        threshold = getattr(agent.scratch, 'importance_trigger_curr', 150)
        if importance_sum >= threshold:
            try:
                reflections = await _run_reflection(agent, llm)
                actions.extend(reflections)
                agent.scratch.importance_trigger_curr = threshold + 150
            except Exception as e:
                logger.error(f"Reflection error for {agent.config.name}: {e}")

    return {
        "agent_name": agent.name,
        "actions": actions,
        "advisor_response": advisor_response,
    }


async def _generate_daily_plan(agent: Agent, world: World, llm: LLMAdapter):
    """Generate the agent's daily plan via LLM."""
    system = prompts.SYSTEM_AGENT.format(
        name=agent.name,
        role=agent.config.role,
        traits=", ".join(agent.config.personality.traits),
        backstory=agent.config.personality.backstory,
        currently=agent.config.personality.currently,
    )
    prompt = prompts.DAILY_PLAN_PROMPT.format(
        name=agent.name,
        lifestyle=agent.config.lifestyle or "typical daily routine",
        currently=agent.config.personality.currently,
        day=world.day,
        spatial_memory=agent.spatial_memory.to_summary_string(world.name),
    )

    try:
        result = await llm.generate_json(prompt=prompt, system=system)
        plan = result.get("plan", [])
        agent.scratch.daily_plan = plan if isinstance(plan, list) else []
        logger.info(f"{agent.name} daily plan: {agent.scratch.daily_plan[:3]}...")
    except Exception as e:
        logger.error(f"Failed to generate daily plan for {agent.name}: {e}")
        agent.scratch.daily_plan = [
            "Start the day with morning routine",
            "Go to usual spot",
            "Interact with people nearby",
            "Take a break",
            "Continue daily activities",
            "Wind down for the evening",
        ]


async def _decide_action(
    agent: Agent,
    world: World,
    perceived: list[dict],
    llm: LLMAdapter,
    advisor_ctx: str = "",
) -> dict | None:
    """Use LLM to decide the agent's next action."""
    system = prompts.SYSTEM_AGENT.format(
        name=agent.name,
        role=agent.config.role,
        traits=", ".join(agent.config.personality.traits),
        backstory=agent.config.personality.backstory,
        currently=agent.config.personality.currently,
    )

    nearby_agents_str = ", ".join(
        f"{p['name']} ({p['action']})" for p in perceived if p["type"] == "agent"
    ) or "nobody nearby"

    nearby_objects_str = ", ".join(
        f"{p['name']}" for p in perceived if p["type"] == "object"
    ) or "nothing notable"

    current_plan = (
        agent.scratch.daily_plan[0] if agent.scratch.daily_plan else "no specific plan"
    )

    advisor_section = ""
    if advisor_ctx:
        advisor_section = f"\n{advisor_ctx}\nConsider your advisor's suggestion in your decision."

    zone = world.get_zone_at(*agent.scratch.curr_location)
    location_name = zone.name if zone else "unknown area"

    prompt = prompts.DECIDE_ACTION_PROMPT.format(
        name=agent.name,
        time=world.time_string(),
        location=location_name,
        current_plan_item=current_plan,
        nearby_agents=nearby_agents_str,
        nearby_objects=nearby_objects_str,
        recent_memories=agent.memory.to_context_string(count=5),
        advisor_section=advisor_section,
    )

    try:
        result = await llm.generate_json(prompt=prompt, system=system, temperature=0.8)
        return result
    except Exception as e:
        logger.error(f"Failed to decide action for {agent.name}: {e}")
        return {"action": "idle", "target": "", "description": f"{agent.name} is thinking", "emoji": ""}


def _execute_action(agent: Agent, world: World, action: dict) -> dict:
    """Execute the decided action -- update agent state and world."""
    action_type = action.get("action", "idle")
    target = action.get("target", "")
    description = action.get("description", "")
    emoji = action.get("emoji", "")

    agent.scratch.curr_action = action_type
    agent.scratch.curr_action_description = description
    agent.scratch.curr_emotion = action.get("inner_thought", "neutral")[:50]

    if action_type == "move_to":
        # Find target location from world objects
        for obj in world.objects.values():
            if target.lower() in obj.name.lower():
                path = find_path(world, agent.scratch.curr_location, (obj.x, obj.y))
                if path and len(path) > 0:
                    # Move one step along the path
                    agent.update_location(path[0])
                break

    return {
        "type": "agent_action",
        "agent_id": agent.name,
        "action": action_type,
        "target": target,
        "description": description,
        "emoji": emoji,
        "location": list(agent.scratch.curr_location),
    }


async def _handle_advisor_message(agent: Agent, llm: LLMAdapter) -> dict | None:
    """Process a human advisor's message."""
    if not agent.scratch.advisor_messages:
        return None

    system = prompts.SYSTEM_AGENT.format(
        name=agent.name,
        role=agent.config.role,
        traits=", ".join(agent.config.personality.traits),
        backstory=agent.config.personality.backstory,
        currently=agent.config.personality.currently,
    )

    latest_message = agent.scratch.advisor_messages[-1]
    prompt = prompts.ADVISOR_INTEGRATION_PROMPT.format(
        advisor_message=latest_message,
        current_action=agent.scratch.curr_action_description or "nothing in particular",
        current_goal=agent.scratch.daily_plan[0] if agent.scratch.daily_plan else "no specific goal",
        traits=", ".join(agent.config.personality.traits),
    )

    try:
        result = await llm.generate_json(prompt=prompt, system=system)
        return {
            "type": "chat_response",
            "agent_id": agent.name,
            "response": result.get("response", "I'll think about that."),
            "inner_thought": result.get("inner_thought", ""),
        }
    except Exception as e:
        logger.error(f"Failed to handle advisor message for {agent.name}: {e}")
        return {
            "type": "chat_response",
            "agent_id": agent.name,
            "response": "Hmm, let me think about that...",
        }


async def _run_conversation_turn(
    agent: Agent,
    world: World,
    other_agents: dict[str, Agent],
    llm: LLMAdapter,
) -> dict | None:
    """Generate one turn of conversation between two agents."""
    partner_name = agent.scratch.chatting_with
    if not partner_name or partner_name not in other_agents:
        return None

    partner = other_agents[partner_name]
    system = prompts.SYSTEM_AGENT.format(
        name=agent.name,
        role=agent.config.role,
        traits=", ".join(agent.config.personality.traits),
        backstory=agent.config.personality.backstory,
        currently=agent.config.personality.currently,
    )

    # Get relationship context from memory
    memories_about = agent.memory.get_about_agent(partner_name)
    relationship_str = (
        "; ".join(m.description for m in memories_about[:3])
        if memories_about
        else "No prior interactions"
    )

    dialogue_str = "\n".join(
        f"{speaker}: {msg}" for speaker, msg in agent.scratch.chat_history[-6:]
    )

    zone = world.get_zone_at(*agent.scratch.curr_location)
    context = f"They are at {zone.name if zone else 'an unknown location'}"

    prompt = prompts.CONVERSATION_PROMPT.format(
        name=agent.name,
        other_name=partner_name,
        traits=", ".join(agent.config.personality.traits),
        emotion=agent.scratch.curr_emotion,
        relationship_context=relationship_str,
        context=context,
        dialogue_history=dialogue_str or "Conversation just started.",
    )

    try:
        result = await llm.generate_json(prompt=prompt, system=system)
        utterance = result.get("utterance", "...")

        # Update chat history for both agents
        agent.scratch.chat_history.append((agent.name, utterance))
        partner.scratch.chat_history.append((agent.name, utterance))

        # Store in memory
        agent.memory.add_chat(
            description=f"{agent.name} said to {partner_name}: {utterance}",
            other_agent=partner_name,
            poignancy=4,
        )

        if not result.get("wants_to_continue", True):
            agent.end_conversation()
            partner.end_conversation()

        return {
            "type": "agent_speech",
            "agent_id": agent.name,
            "text": utterance,
            "target": partner_name,
        }
    except Exception as e:
        logger.error(f"Conversation error for {agent.name}: {e}")
        return None


async def _run_reflection(agent: Agent, llm: LLMAdapter) -> list[dict]:
    """Generate reflections from recent important memories."""
    from mogi.agent.prompts import FOCAL_POINT_PROMPT, REFLECTION_PROMPT

    recent = agent.memory.get_recent(20)
    if len(recent) < 5:
        return []  # Not enough memories to reflect on

    memories_text = "\n".join(f"- {node.description}" for node in recent)

    # Step 1: Identify focal points
    focal_result = await llm.generate_json(
        prompt=FOCAL_POINT_PROMPT.format(memories=memories_text),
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
        reflection_result = await llm.generate_json(
            prompt=REFLECTION_PROMPT.format(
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


async def _run_conversation_sequence(
    agent: Agent,
    partner: Agent,
    world: World,
    llm: LLMAdapter,
    max_turns: int = 4,
) -> list[dict]:
    """Run a multi-turn conversation burst between two agents."""
    from mogi.agent.prompts import CONVERSATION_SUMMARY_PROMPT

    # Mark both agents as chatting
    agent.start_conversation(partner)

    speech_events = []
    speakers = [(agent, partner), (partner, agent)]

    for turn in range(max_turns):
        speaker, listener = speakers[turn % 2]

        # Build conversation context
        chat_history = speaker.scratch.chat_history[-6:]
        history_text = (
            "\n".join(f"{s}: {m}" for s, m in chat_history)
            if chat_history
            else "Conversation just started."
        )

        # Get relationship context
        memories_about = speaker.memory.get_about_agent(listener.config.name)
        about = (
            "; ".join(m.description for m in memories_about[:3])
            if memories_about
            else "No prior interactions"
        )

        # Build system prompt for speaker
        system = prompts.SYSTEM_AGENT.format(
            name=speaker.config.name,
            role=speaker.config.role,
            traits=", ".join(speaker.config.personality.traits),
            backstory=speaker.config.personality.backstory,
            currently=speaker.config.personality.currently,
        )

        zone = world.get_zone_at(*speaker.scratch.curr_location)
        context = f"They are at {zone.name if zone else 'an unknown location'}"

        try:
            result = await llm.generate_json(
                prompt=prompts.CONVERSATION_PROMPT.format(
                    name=speaker.config.name,
                    other_name=listener.config.name,
                    traits=", ".join(speaker.config.personality.traits),
                    emotion=speaker.scratch.curr_emotion,
                    relationship_context=about,
                    context=context,
                    dialogue_history=history_text,
                ),
                system=system,
                temperature=0.8,
            )
        except Exception as e:
            logger.error(f"Conversation error: {e}")
            break

        utterance = result.get("utterance", "...")
        emotion = result.get("emotion", "neutral")
        wants_continue = result.get("wants_to_continue", True)

        # Update both agents' chat histories
        speaker.scratch.chat_history.append((speaker.config.name, utterance))
        listener.scratch.chat_history.append((speaker.config.name, utterance))

        speech_events.append({
            "type": "agent_speech",
            "agent_id": speaker.config.name,
            "text": utterance,
            "target": listener.config.name,
            "emotion": emotion,
        })

        if not wants_continue:
            break

    # Store conversation summary in memory
    if speech_events:
        dialogue_text = "\n".join(
            f"{e['agent_id']}: {e['text']}" for e in speech_events
        )
        try:
            summary = await llm.generate_json(
                prompt=CONVERSATION_SUMMARY_PROMPT.format(
                    agent_name=agent.config.name,
                    partner_name=partner.config.name,
                    dialogue=dialogue_text,
                ),
                temperature=0.3,
            )
            gist = summary.get("gist", "Had a conversation")
            importance = summary.get("importance", 5)

            agent.memory.add_chat(
                description=f"Talked with {partner.config.name}: {gist}",
                other_agent=partner.config.name,
                poignancy=importance,
            )
            partner.memory.add_chat(
                description=f"Talked with {agent.config.name}: {gist}",
                other_agent=agent.config.name,
                poignancy=importance,
            )
        except Exception:
            pass

    # End conversation for both agents
    agent.end_conversation()
    partner.end_conversation()

    return speech_events
