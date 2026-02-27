"""Runs the agent cognitive cycle using LLM calls.

This module orchestrates: perceive -> plan -> execute -> converse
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
            agent.start_conversation(other_agents[target_name])
        convo = await _run_conversation_turn(agent, world, other_agents, llm)
        if convo:
            actions.append(convo)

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
