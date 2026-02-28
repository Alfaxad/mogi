"""Core simulation engine -- manages world state, agents, and tick loop."""

from __future__ import annotations

import asyncio
import logging

from mogi.agent.agent import Agent
from mogi.agent.models import AgentConfig
from mogi.config import config as app_config
from mogi.llm.base import LLMAdapter
from mogi.simulation.cognitive_cycle import run_cognitive_tick
from mogi.world.models import World

logger = logging.getLogger(__name__)


class SimulationEngine:
    """Manages the simulation world and agent lifecycle."""

    def __init__(self, world: World, llm: LLMAdapter | None = None, locale: str = "en"):
        self.world = world
        self.llm = llm
        self.locale = locale
        self.agents: dict[str, Agent] = {}
        self.tick_count = 0
        self.running = False
        self.speed = 1  # 1x, 2x, 3x
        self._tick_task: asyncio.Task | None = None
        self._broadcast_callback = None
        self._game_master = None  # Set by room for event injection
        self._recent_events: list[dict] = []  # Rolling buffer for GM context

    def add_agent(self, config: AgentConfig) -> Agent:
        """Create and register a new agent."""
        agent = Agent(config)
        self.agents[config.name] = agent
        logger.info(f"Agent added: {config.name} at {config.starting_location}")
        return agent

    def remove_agent(self, name: str):
        if name in self.agents:
            del self.agents[name]

    def get_agent(self, name: str) -> Agent | None:
        return self.agents.get(name)

    def set_broadcast_callback(self, callback):
        """Set the function used to broadcast state updates to clients."""
        self._broadcast_callback = callback

    def set_game_master(self, game_master):
        """Set the GameMaster for event injection."""
        self._game_master = game_master

    async def start(self):
        """Start the simulation tick loop."""
        if self.running:
            return
        self.running = True
        self._tick_task = asyncio.create_task(self._tick_loop())
        logger.info("Simulation started")

    async def stop(self):
        """Stop the simulation tick loop."""
        self.running = False
        if self._tick_task:
            self._tick_task.cancel()
            try:
                await self._tick_task
            except asyncio.CancelledError:
                pass
        logger.info("Simulation stopped")

    async def _tick_loop(self):
        """Main simulation loop -- runs cognitive cycles for all agents."""
        while self.running:
            try:
                tick_results = await self.run_tick()

                # Broadcast updates to connected clients
                if self._broadcast_callback:
                    update = {
                        "type": "tick_update",
                        "tick": self.tick_count,
                        "time": self.world.time_string(),
                        "day": self.world.day,
                        "agents": {
                            name: agent.to_client_state()
                            for name, agent in self.agents.items()
                        },
                        "events": tick_results,
                    }
                    await self._broadcast_callback(update)

                # Sleep based on simulation speed
                interval = app_config.simulation.tick_interval_seconds / max(self.speed, 1)
                await asyncio.sleep(interval)

            except asyncio.CancelledError:
                break
            except Exception as e:
                logger.error(f"Tick error: {e}", exc_info=True)
                await asyncio.sleep(1)

    async def run_tick(self) -> list[dict]:
        """Execute one simulation tick -- all agents run their cognitive cycle."""
        self.tick_count += 1
        self.world.advance_time(app_config.simulation.game_minutes_per_tick)
        all_events = []

        if not self.llm:
            logger.warning("No LLM configured -- agents will idle")
            return all_events

        # Run cognitive cycle for each agent concurrently
        async def _run_agent_tick(name: str, agent: Agent) -> list[dict]:
            other_agents = {n: a for n, a in self.agents.items() if n != name}
            try:
                result = await run_cognitive_tick(
                    agent=agent,
                    world=self.world,
                    other_agents=other_agents,
                    llm=self.llm,
                    locale=self.locale,
                )
                events = list(result.get("actions", []))
                if result.get("advisor_response"):
                    events.append(result["advisor_response"])
                return events
            except Exception as e:
                logger.error(f"Cognitive cycle error for {name}: {e}")
                return []

        results = await asyncio.gather(
            *[_run_agent_tick(name, agent) for name, agent in self.agents.items()],
            return_exceptions=True,
        )

        for result in results:
            if isinstance(result, list):
                all_events.extend(result)
            elif isinstance(result, Exception):
                logger.error(f"Agent tick exception: {result}")

        # GameMaster event injection (every N ticks)
        if self._game_master and hasattr(self._game_master, 'maybe_inject_event'):
            try:
                event = await self._game_master.maybe_inject_event(self, self._recent_events)
                if event:
                    all_events.append(event)
            except Exception as e:
                logger.error(f"GameMaster event injection error: {e}")

        # Keep a rolling buffer of recent events for GM context
        self._recent_events.extend(all_events)
        self._recent_events = self._recent_events[-50:]  # Keep last 50

        return all_events

    def get_full_state(self) -> dict:
        """Get complete simulation state for initial client sync."""
        return {
            "type": "world_state",
            "world": self.world.to_client_state(),
            "agents": {
                name: agent.to_client_state()
                for name, agent in self.agents.items()
            },
            "tick": self.tick_count,
        }

    def inject_advisor_message(self, agent_name: str, message: str):
        """Inject a human advisor message to a specific agent."""
        agent = self.agents.get(agent_name)
        if agent and agent.config.is_player_controlled:
            agent.receive_advisor_message(message)
            logger.info(f"Advisor message to {agent_name}: {message[:50]}")
