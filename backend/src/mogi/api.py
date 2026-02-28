"""REST API routes for room-based simulation management."""

from __future__ import annotations

import logging

from fastapi import APIRouter, HTTPException
from pydantic import BaseModel

from mogi.gamemaster.master import GameMaster
from mogi.gamemaster.scenarios import list_scenarios, get_scenario_template
from mogi.llm import create_adapter

logger = logging.getLogger(__name__)
router = APIRouter(prefix="/api")


# ---------------------------------------------------------------------------
# Request models
# ---------------------------------------------------------------------------

class CreateRoomRequest(BaseModel):
    scenario_id: str
    player_agent_name: str | None = None
    mode: str = "single"  # "single", "clubhouse", "coop"
    locale: str = "en"


class JoinRoomRequest(BaseModel):
    player_agent_name: str | None = None


# ---------------------------------------------------------------------------
# Scenario endpoints (unchanged)
# ---------------------------------------------------------------------------

@router.get("/scenarios")
async def get_scenarios():
    return {"scenarios": list_scenarios()}


@router.get("/scenarios/{scenario_id}")
async def get_scenario(scenario_id: str):
    template = get_scenario_template(scenario_id)
    if not template:
        raise HTTPException(status_code=404, detail="Scenario not found")
    return template


# ---------------------------------------------------------------------------
# Room endpoints
# ---------------------------------------------------------------------------

@router.post("/rooms/create")
async def create_room(req: CreateRoomRequest):
    from mogi.server import room_manager
    from mogi.config import config

    api_key = config.llm.mistral_api_key
    if not api_key:
        raise HTTPException(status_code=500, detail="Server LLM not configured")

    llm = create_adapter(config.llm.provider, api_key, config.llm.agent_model)

    # Two-LLM strategy: large model for orchestration, small for agents
    llm_large = None
    if config.llm.gamemaster_model and config.llm.gamemaster_model != config.llm.agent_model:
        llm_large = create_adapter(config.llm.provider, api_key, config.llm.gamemaster_model)

    game_master = GameMaster(llm=llm, llm_large=llm_large)
    engine = game_master.setup_from_template(
        scenario_id=req.scenario_id,
        player_agent_name=req.player_agent_name if req.mode != "clubhouse" else None,
        locale=req.locale,
    )

    voice_enabled = req.mode in ("clubhouse", "coop")
    room = room_manager.create_room(
        engine=engine,
        mode=req.mode,
        locale=req.locale,
        voice_enabled=voice_enabled,
        game_master=game_master,
    )

    return {
        "status": "created",
        "room_code": room.code,
        "world": engine.world.name,
        "agents": list(engine.agents.keys()),
        "player_agent": next(
            (n for n, a in engine.agents.items() if a.config.is_player_controlled), None
        ),
        "mode": room.mode,
        "voice_enabled": room.voice_enabled,
    }


@router.post("/rooms/{room_code}/join")
async def join_room(room_code: str, req: JoinRoomRequest):
    from mogi.server import room_manager

    room = room_manager.get_room(room_code)
    if not room:
        raise HTTPException(status_code=404, detail="Room not found")

    return {
        "status": "joined",
        "room_code": room.code,
        "world": room.engine.world.name,
        "agents": list(room.engine.agents.keys()),
        "mode": room.mode,
    }


@router.get("/rooms/{room_code}/state")
async def get_room_state(room_code: str):
    from mogi.server import room_manager

    room = room_manager.get_room(room_code)
    if not room:
        raise HTTPException(status_code=404, detail="Room not found")

    return room.engine.get_full_state()
