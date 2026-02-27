"""Tests for the agent cognitive engine."""

import pytest

from mogi.agent.agent import Agent
from mogi.agent.models import AgentConfig, AgentPersonality
from mogi.world.models import World, TileType


@pytest.fixture
def simple_world():
    world = World(id="test", name="Test", grid_width=20, grid_height=20)
    world.initialize_grid()
    return world


@pytest.fixture
def test_agent():
    config = AgentConfig(
        name="Maya",
        role="cafe owner",
        personality=AgentPersonality(
            traits=["friendly", "outgoing", "hospitable"],
            backstory="Maya owns a small cafe in town. She loves making people feel welcome.",
            innate="friendly, outgoing, hospitable",
            currently="running the cafe and preparing for the lunch rush",
        ),
        starting_location=(10, 10),
    )
    return Agent(config)


def test_agent_creation(test_agent):
    assert test_agent.name == "Maya"
    assert test_agent.config.role == "cafe owner"
    assert test_agent.scratch.curr_location == (10, 10)


def test_agent_perceive(test_agent, simple_world):
    events = test_agent.perceive(simple_world, other_agents={})
    assert isinstance(events, list)


def test_agent_receive_advisor_message(test_agent):
    test_agent.receive_advisor_message("Try talking to Alex about the party")
    assert test_agent.scratch.advisor_message_pending is True
    assert len(test_agent.scratch.advisor_messages) == 1


def test_agent_to_client_state(test_agent):
    state = test_agent.to_client_state()
    assert state["name"] == "Maya"
    assert "location" in state
    assert "action" in state
    assert "emotion" in state
