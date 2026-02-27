"""Tests for the Game Master."""

import pytest

from mogi.gamemaster.scenarios import get_scenario_template, list_scenarios
from mogi.gamemaster.master import GameMaster


def test_list_scenarios():
    scenarios = list_scenarios()
    assert len(scenarios) >= 1
    assert any(s["id"] == "small_town_life" for s in scenarios)


def test_get_scenario_template():
    template = get_scenario_template("small_town_life")
    assert template is not None
    assert template["name"] == "Small Town Life"
    assert len(template["default_agents"]) >= 3


def test_gamemaster_creation():
    gm = GameMaster()
    assert gm is not None


def test_gamemaster_setup_from_template():
    gm = GameMaster()
    engine = gm.setup_from_template("small_town_life")
    assert engine is not None
    assert len(engine.agents) >= 3
    assert engine.world.name == "Small Town"
