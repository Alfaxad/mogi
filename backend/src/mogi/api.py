"""REST API routes for simulation management."""

from __future__ import annotations

import os
import logging

from fastapi import APIRouter, HTTPException
from pydantic import BaseModel

from mogi.gamemaster.master import GameMaster
from mogi.gamemaster.scenarios import list_scenarios, get_scenario_template
from mogi.llm import create_adapter
from mogi.simulation.engine import SimulationEngine

logger = logging.getLogger(__name__)
router = APIRouter(prefix="/api")

# Global simulation state
_engine: SimulationEngine | None = None
_game_master: GameMaster | None = None


def get_engine() -> SimulationEngine | None:
    return _engine


def set_engine(engine: SimulationEngine):
    global _engine
    _engine = engine


class CreateSimulationRequest(BaseModel):
    scenario_id: str
    player_agent_name: str | None = None
    llm_provider: str = "claude"
    llm_api_key: str = ""
    llm_model: str | None = None


class AdvisorMessageRequest(BaseModel):
    agent_name: str
    message: str


@router.get("/scenarios")
async def get_scenarios():
    return {"scenarios": list_scenarios()}


@router.get("/scenarios/{scenario_id}")
async def get_scenario(scenario_id: str):
    template = get_scenario_template(scenario_id)
    if not template:
        raise HTTPException(status_code=404, detail="Scenario not found")
    return template


@router.post("/simulation/create")
async def create_simulation(req: CreateSimulationRequest):
    global _engine, _game_master

    # Stop existing simulation
    if _engine and _engine.running:
        await _engine.stop()

    # Create LLM adapter
    api_key = req.llm_api_key or os.environ.get("ANTHROPIC_API_KEY", "") or os.environ.get("OPENAI_API_KEY", "")
    if not api_key:
        raise HTTPException(status_code=400, detail="LLM API key required")

    try:
        llm = create_adapter(req.llm_provider, api_key, req.llm_model)
    except ValueError as e:
        raise HTTPException(status_code=400, detail=str(e))

    _game_master = GameMaster(llm=llm)
    _engine = _game_master.setup_from_template(
        scenario_id=req.scenario_id,
        player_agent_name=req.player_agent_name,
    )

    return {
        "status": "created",
        "world": _engine.world.name,
        "agents": list(_engine.agents.keys()),
        "player_agent": next(
            (n for n, a in _engine.agents.items() if a.config.is_player_controlled),
            None,
        ),
    }


@router.post("/simulation/start")
async def start_simulation():
    if not _engine:
        raise HTTPException(status_code=400, detail="No simulation created")
    await _engine.start()
    return {"status": "running"}


@router.post("/simulation/stop")
async def stop_simulation():
    if not _engine:
        raise HTTPException(status_code=400, detail="No simulation created")
    await _engine.stop()
    return {"status": "stopped"}


@router.post("/simulation/speed")
async def set_speed(speed: int):
    if not _engine:
        raise HTTPException(status_code=400, detail="No simulation created")
    _engine.speed = max(1, min(speed, 3))
    return {"speed": _engine.speed}


@router.get("/simulation/state")
async def get_state():
    if not _engine:
        raise HTTPException(status_code=400, detail="No simulation created")
    return _engine.get_full_state()


@router.post("/advisor/message")
async def send_advisor_message(req: AdvisorMessageRequest):
    if not _engine:
        raise HTTPException(status_code=400, detail="No simulation created")
    _engine.inject_advisor_message(req.agent_name, req.message)
    return {"status": "sent"}
