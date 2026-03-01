"""Three-tier planning module for agent cognitive architecture.

Decomposes high-level daily plans into hourly schedules and 5-minute subtasks.
Adapted from generative_agents' planning system.
"""

from __future__ import annotations

import logging
from typing import TYPE_CHECKING

from mogi.i18n.prompts import get_prompt
from mogi.llm.base import LLMAdapter

if TYPE_CHECKING:
    from mogi.agent.agent import Agent
    from mogi.world.models import World

logger = logging.getLogger(__name__)


async def generate_hourly_schedule(
    agent: Agent,
    world: World,
    llm: LLMAdapter,
    locale: str = "en",
) -> list[tuple[str, int]]:
    """Decompose the daily plan into hourly blocks with durations.

    Returns list of (activity, duration_in_minutes) tuples.
    Stored in agent.scratch.hourly_schedule.
    """
    if not agent.scratch.daily_plan:
        return []

    # Get the system prompt for this agent
    from mogi.simulation.cognitive_cycle import _system_prompt
    system = _system_prompt(agent, locale)

    # Build location options from spatial memory
    locations = agent.spatial_memory.to_summary_string(world.name)

    # Format daily plan as text
    plan_text = "\n".join(f"- {item}" for item in agent.scratch.daily_plan)

    prompt = get_prompt("hourly_schedule", locale).format(
        name=agent.name,
        activity=plan_text,
        duration=960,  # 16 waking hours = 960 minutes
        locations=locations,
        time=world.time_string(),
    )

    try:
        result = await llm.generate_json_for_agent(
            agent.name,
            prompt=prompt,
            system=system,
        )
        subtasks = result.get("subtasks", [])
        schedule = []
        for task in subtasks:
            if isinstance(task, dict):
                activity = task.get("task", "rest")
                duration = task.get("duration", 60)
                schedule.append((activity, min(duration, 240)))
            elif isinstance(task, str):
                schedule.append((task, 60))

        if schedule:
            agent.scratch.hourly_schedule = schedule
            agent.scratch.current_schedule_index = 0
            logger.info(f"{agent.name} hourly schedule: {len(schedule)} blocks")
            return schedule
    except Exception as e:
        logger.error(f"Failed to generate hourly schedule for {agent.name}: {e}")

    # Fallback: split daily plan evenly
    n = len(agent.scratch.daily_plan)
    minutes_each = 960 // max(n, 1)
    fallback = [(item, minutes_each) for item in agent.scratch.daily_plan]
    agent.scratch.hourly_schedule = fallback
    agent.scratch.current_schedule_index = 0
    return fallback


async def decompose_current_activity(
    agent: Agent,
    world: World,
    llm: LLMAdapter,
    locale: str = "en",
) -> list[dict]:
    """Break the current hourly activity into 5-minute subtasks.

    Returns list of {task, duration, location} dicts.
    Stored in agent.scratch.current_subtasks.
    """
    schedule = agent.scratch.hourly_schedule
    idx = agent.scratch.current_schedule_index

    if not schedule or idx >= len(schedule):
        return []

    activity, total_duration = schedule[idx]

    from mogi.simulation.cognitive_cycle import _system_prompt
    system = _system_prompt(agent, locale)
    locations = agent.spatial_memory.to_summary_string(world.name)

    prompt = get_prompt("hourly_schedule", locale).format(
        name=agent.name,
        activity=activity,
        duration=total_duration,
        locations=locations,
        time=world.time_string(),
    )

    try:
        result = await llm.generate_json_for_agent(
            agent.name,
            prompt=prompt,
            system=system,
        )
        subtasks = result.get("subtasks", [])
        parsed = []
        for st in subtasks:
            if isinstance(st, dict):
                parsed.append({
                    "task": st.get("task", activity),
                    "duration": st.get("duration", 5),
                    "location": st.get("location", ""),
                })
        if parsed:
            agent.scratch.current_subtasks = parsed
            agent.scratch.current_subtask_index = 0
            return parsed
    except Exception as e:
        logger.error(f"Failed to decompose activity for {agent.name}: {e}")

    # Fallback: single subtask
    fallback = [{"task": activity, "duration": total_duration, "location": ""}]
    agent.scratch.current_subtasks = fallback
    agent.scratch.current_subtask_index = 0
    return fallback


def advance_schedule(agent: Agent, elapsed_minutes: int) -> bool:
    """Check if current activity has elapsed and advance to next.

    Returns True if the schedule advanced to a new activity.
    """
    agent.scratch.schedule_elapsed_minutes += elapsed_minutes

    schedule = agent.scratch.hourly_schedule
    idx = agent.scratch.current_schedule_index

    if not schedule or idx >= len(schedule):
        return False

    _, duration = schedule[idx]

    if agent.scratch.schedule_elapsed_minutes >= duration:
        # Move to next activity
        agent.scratch.current_schedule_index += 1
        agent.scratch.schedule_elapsed_minutes = 0
        agent.scratch.current_subtasks = []
        agent.scratch.current_subtask_index = 0

        if agent.scratch.current_schedule_index >= len(schedule):
            logger.info(f"{agent.name} completed all scheduled activities")
            return True

        new_activity = schedule[agent.scratch.current_schedule_index][0]
        logger.info(f"{agent.name} advancing to: {new_activity}")
        return True

    return False


def get_current_activity(agent: Agent) -> str:
    """Get the agent's current scheduled activity description."""
    schedule = agent.scratch.hourly_schedule
    idx = agent.scratch.current_schedule_index

    if schedule and idx < len(schedule):
        return schedule[idx][0]

    # Fallback to daily plan
    if agent.scratch.daily_plan:
        return agent.scratch.daily_plan[0]

    return "no specific plan"
