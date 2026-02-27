"""Tests for the simulation engine."""

import pytest

from mogi.agent.agent import Agent
from mogi.agent.models import AgentConfig, AgentPersonality
from mogi.simulation.engine import SimulationEngine
from mogi.world.environment import load_environment


@pytest.fixture
def engine():
    world = load_environment("small_town")
    return SimulationEngine(world=world)


def test_engine_creation(engine):
    assert engine.world is not None
    assert engine.tick_count == 0
    assert engine.running is False


def test_add_agent(engine):
    config = AgentConfig(
        name="Maya",
        role="cafe owner",
        personality=AgentPersonality(traits=["friendly"]),
        starting_location=(10, 10),
    )
    engine.add_agent(config)
    assert "Maya" in engine.agents
    assert engine.agents["Maya"].scratch.curr_location == (10, 10)


def test_get_world_state(engine):
    config = AgentConfig(name="Maya", starting_location=(10, 10))
    engine.add_agent(config)
    state = engine.get_full_state()
    assert "world" in state
    assert "agents" in state
    assert "tick" in state
    assert len(state["agents"]) == 1
