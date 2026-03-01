"""Core simulation engine -- manages world state, agents, and tick loop.

Voice-first architecture: agents take sequential turns, each speech is
broadcast individually with audio so the frontend plays them one at a time
like a real voice room.
"""

from __future__ import annotations

import asyncio
import logging
import random

from mogi.agent.agent import Agent
from mogi.agent.models import AgentConfig
from mogi.config import config as app_config
from mogi.llm.base import LLMAdapter
from mogi.simulation.cognitive_cycle import run_cognitive_tick
from mogi.world.models import World

logger = logging.getLogger(__name__)

# How many agents may speak per tick (keeps turns natural)
_MAX_SPEAKERS_PER_TICK = 2


class SimulationEngine:
    """Manages the simulation world and agent lifecycle.

    Voice-first design: instead of running all agents in parallel and batching
    results, the engine picks 1-2 agents per tick, runs their cognitive cycle
    sequentially, and broadcasts each speech event individually.  This makes
    the room feel like a real conversation where speakers take turns.
    """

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
        self.scenario_description: str = ""  # Static shared scenario context
        self.world_context: str = ""  # Dynamic GM-generated context (updated periodically)
        self.tts_service = None  # ElevenLabsService — set when voice_enabled (clubhouse mode)
        self.agent_registry = None  # ElevenLabsAgentRegistry — set when agents are registered

        # Turn-taking state
        self._speaker_order: list[str] = []  # Shuffled agent name order
        self._speaker_index: int = 0  # Current position in speaker order
        self._recent_speakers: list[str] = []  # Last N speakers (avoid repeats)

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

    async def _broadcast_speech_event(self, event: dict) -> None:
        """Broadcast a single speech event immediately to all clients."""
        if self._broadcast_callback:
            msg = {
                "type": "speech_event",
                "tick": self.tick_count,
                "time": self.world.time_string(),
                "day": self.world.day,
                "event": event,
            }
            await self._broadcast_callback(msg)

    async def start(self):
        """Start the simulation tick loop."""
        if self.running:
            return
        self.running = True

        # Initialize speaker order
        self._speaker_order = list(self.agents.keys())
        random.shuffle(self._speaker_order)
        self._speaker_index = 0

        # Broadcast initial agent state so clients see agents before the first tick
        if self._broadcast_callback:
            initial_update = {
                "type": "tick_update",
                "tick": 0,
                "time": self.world.time_string(),
                "day": self.world.day,
                "agents": {
                    name: agent.to_client_state()
                    for name, agent in self.agents.items()
                },
                "events": [],
                "world_context": self.world_context,
            }
            await self._broadcast_callback(initial_update)

        self._tick_task = asyncio.create_task(self._tick_loop())
        logger.info("Simulation started with %d agents", len(self.agents))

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

    def _pick_next_speakers(self, count: int = _MAX_SPEAKERS_PER_TICK) -> list[str]:
        """Pick the next agents who get a chance to speak.

        Uses a rotating order so every agent gets equal opportunity,
        while avoiding immediate repeats.
        """
        if not self._speaker_order:
            self._speaker_order = list(self.agents.keys())
            random.shuffle(self._speaker_order)
            self._speaker_index = 0

        picked: list[str] = []
        attempts = 0
        max_attempts = len(self._speaker_order) * 2

        while len(picked) < count and attempts < max_attempts:
            name = self._speaker_order[self._speaker_index % len(self._speaker_order)]
            self._speaker_index += 1

            # Wrap around and reshuffle
            if self._speaker_index >= len(self._speaker_order):
                self._speaker_index = 0
                random.shuffle(self._speaker_order)

            # Avoid very recent speakers if possible
            if name not in self._recent_speakers[-3:] or attempts > len(self._speaker_order):
                picked.append(name)

            attempts += 1

        return picked

    async def _tick_loop(self):
        """Main simulation loop -- voice-first sequential turns."""
        while self.running:
            try:
                tick_events = await self.run_tick()

                # Send a lightweight tick summary (no audio -- audio was already
                # streamed per-speech-event above).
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
                        "events": [],  # Events were already streamed individually
                        "world_context": self.world_context,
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
        """Execute one simulation tick -- sequential voice turns.

        Voice-first approach:
        1. Moderator may interject (broadcast immediately)
        2. Pick 1-2 agents for this turn
        3. Each agent decides whether to speak
        4. Speech + audio broadcast individually as they happen
        5. Reflect and update world state
        """
        self.tick_count += 1
        self.world.advance_time(app_config.simulation.game_minutes_per_tick)
        all_events: list[dict] = []

        if not self.llm:
            logger.warning("No LLM configured -- agents will idle")
            return all_events

        # --- Moderator interjection (every N ticks) ---
        if self._game_master and hasattr(self._game_master, 'generate_moderator_prompt'):
            try:
                mod_event = await self._game_master.generate_moderator_prompt(
                    self, self._recent_events,
                )
                if mod_event:
                    # Synthesize moderator TTS
                    if self.tts_service:
                        try:
                            audio = await self.tts_service.synthesize_base64(
                                text=mod_event["text"],
                                agent_name="Moderator",
                                locale=self.locale,
                            )
                            if audio:
                                mod_event["audio_base64"] = audio
                        except Exception:
                            pass  # Graceful degradation

                    # Broadcast moderator speech immediately
                    await self._broadcast_speech_event(mod_event)
                    all_events.append(mod_event)
            except Exception as e:
                logger.error(f"GameMaster moderator error: {e}")

        # --- Sequential agent turns ---
        speakers = self._pick_next_speakers(_MAX_SPEAKERS_PER_TICK)

        for name in speakers:
            agent = self.agents.get(name)
            if not agent:
                continue

            other_agents = {n: a for n, a in self.agents.items() if n != name}

            try:
                result = await run_cognitive_tick(
                    agent=agent,
                    world=self.world,
                    other_agents=other_agents,
                    llm=self.llm,
                    locale=self.locale,
                    scenario_description=self.scenario_description,
                    world_context=self.world_context,
                    tts_service=self.tts_service,
                )

                actions = list(result.get("actions", []))

                # Broadcast each speech event individually (with audio)
                for event in actions:
                    if event.get("type") == "agent_speech":
                        await self._broadcast_speech_event(event)
                        self._recent_speakers.append(name)
                        # Keep recent speakers list bounded
                        if len(self._recent_speakers) > 10:
                            self._recent_speakers = self._recent_speakers[-10:]

                all_events.extend(actions)

            except Exception as e:
                logger.error(f"Cognitive cycle error for {name}: {e}")

        # --- Background: perception for non-speaking agents (no LLM call) ---
        for name, agent in self.agents.items():
            if name not in speakers:
                other_agents = {n: a for n, a in self.agents.items() if n != name}
                agent.perceive(self.world, other_agents)

        # --- GameMaster event injection (every N ticks) ---
        if self._game_master and hasattr(self._game_master, 'maybe_inject_event'):
            try:
                event = await self._game_master.maybe_inject_event(self, self._recent_events)
                if event:
                    all_events.append(event)
            except Exception as e:
                logger.error(f"GameMaster event injection error: {e}")

        # --- GameMaster world context update ---
        if self._game_master and hasattr(self._game_master, 'generate_world_context'):
            try:
                new_context = await self._game_master.generate_world_context(
                    self, self._recent_events,
                )
                if new_context:
                    self.world_context = new_context
            except Exception as e:
                logger.error(f"GameMaster world context error: {e}")

        # --- Flush pending embeddings ---
        for agent in self.agents.values():
            try:
                await agent.memory.flush_embeddings()
            except Exception:
                pass  # Graceful degradation

        # Keep a rolling buffer of recent events for GM context
        self._recent_events.extend(all_events)
        self._recent_events = self._recent_events[-50:]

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
            "scenario_description": self.scenario_description,
        }

    async def cleanup(self):
        """Clean up resources (agent registry, TTS service)."""
        if self.agent_registry:
            try:
                await self.agent_registry.cleanup()
            except Exception as e:
                logger.error("Agent registry cleanup error: %s", e)
        if self.tts_service:
            try:
                await self.tts_service.close()
            except Exception as e:
                logger.error("TTS service cleanup error: %s", e)
