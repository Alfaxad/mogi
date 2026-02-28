"""Game Master — orchestrates scenario setup, event injection, and two-LLM strategy."""

from __future__ import annotations

import logging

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
EVENT_INJECTION_PROMPT = """You are the Game Master for a social simulation called Mogi.

Current scenario: {scenario_name}
Current time: {time}
Day: {day}

Agents and their states:
{agent_states}

Recent events:
{recent_events}

As Game Master, decide if something interesting should happen to keep the simulation dynamic and engaging.
Consider: surprise visitors, weather changes, unexpected discoveries, rumors, group activities, conflicts, celebrations.

Only inject an event if it would genuinely make the simulation more interesting. If nothing is needed, respond with no event.

Respond with JSON:
{{
  "inject_event": true,
  "event_type": "announcement|discovery|weather|visitor|conflict|celebration",
  "description": "What happens",
  "affected_agents": ["agent_name1", "agent_name2"],
  "importance": 5
}}

Or if no event is needed:
{{
  "inject_event": false
}}"""


class GameMaster:
    """Orchestrates simulation setup, two-LLM strategy, and event injection."""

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
        self._event_injection_interval = 10  # Inject events every N ticks

    def setup_from_template(
        self,
        scenario_id: str,
        player_agent_name: str | None = None,
        locale: str = "en",
    ) -> SimulationEngine:
        """Set up a simulation from a pre-built scenario template."""
        template = get_scenario_template(scenario_id)
        if not template:
            raise ValueError(f"Unknown scenario: {scenario_id}")

        # Load environment
        world = load_environment(template["environment"])
        engine = SimulationEngine(world=world, llm=self.llm, locale=locale)

        # Create agents from template
        for i, agent_data in enumerate(template["default_agents"]):
            is_player = (
                agent_data["name"] == player_agent_name
                if player_agent_name
                else i == len(template["default_agents"]) - 1
            )

            personality = AgentPersonality(**agent_data["personality"])
            appearance = APPEARANCE_PALETTE[i % len(APPEARANCE_PALETTE)]

            config = AgentConfig(
                name=agent_data["name"],
                role=agent_data["role"],
                personality=personality,
                appearance=appearance,
                starting_location=tuple(agent_data["starting_location"]),
                is_player_controlled=is_player,
                daily_routine=agent_data.get("daily_routine", ""),
                lifestyle=agent_data.get("lifestyle", ""),
                sprite_character=agent_data.get("sprite_character", ""),
            )

            engine.add_agent(config)
            logger.info(
                f"Created agent: {config.name} ({'PLAYER' if is_player else 'AI'}) "
                f"at {config.starting_location}"
            )

        return engine

    async def maybe_inject_event(
        self,
        engine: SimulationEngine,
        recent_events: list[dict] | None = None,
    ) -> dict | None:
        """Periodically ask the large LLM if an interesting event should happen.

        Returns an event dict to broadcast, or None if no event is injected.
        """
        self._event_tick_counter += 1
        if self._event_tick_counter < self._event_injection_interval:
            return None
        self._event_tick_counter = 0

        if not self.llm_large:
            return None

        # Build context about current state
        agent_states = "\n".join(
            f"- {name}: {agent.scratch.curr_action_description or 'idle'} "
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
