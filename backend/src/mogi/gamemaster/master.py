"""Game Master — orchestrates scenario setup and agent creation."""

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


class GameMaster:
    """Orchestrates simulation setup and scenario management."""

    def __init__(self, llm: LLMAdapter | None = None):
        self.llm = llm

    def setup_from_template(
        self,
        scenario_id: str,
        player_agent_name: str | None = None,
    ) -> SimulationEngine:
        """Set up a simulation from a pre-built scenario template."""
        template = get_scenario_template(scenario_id)
        if not template:
            raise ValueError(f"Unknown scenario: {scenario_id}")

        # Load environment
        world = load_environment(template["environment"])
        engine = SimulationEngine(world=world, llm=self.llm)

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
            )

            engine.add_agent(config)
            logger.info(
                f"Created agent: {config.name} ({'PLAYER' if is_player else 'AI'}) "
                f"at {config.starting_location}"
            )

        return engine
