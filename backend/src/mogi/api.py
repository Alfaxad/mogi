"""REST API routes for room-based simulation management.

Mogi is a clubhouse for AI voice agents — all rooms are clubhouse mode.
"""

from __future__ import annotations

import logging

from fastapi import APIRouter, HTTPException
from pydantic import BaseModel

from mogi.gamemaster.master import GameMaster
from mogi.gamemaster.scenarios import list_scenarios, get_scenario_template
from mogi.llm import create_adapter
from mogi.voice.elevenlabs import (
    ElevenLabsService,
    get_voice_presets,
    get_tts_model,
)
from mogi.voice.agent_registry import ElevenLabsAgentRegistry

logger = logging.getLogger(__name__)
router = APIRouter(prefix="/api")


# ---------------------------------------------------------------------------
# Request models
# ---------------------------------------------------------------------------

class CreateRoomRequest(BaseModel):
    scenario_id: str
    locale: str = "en"


# ---------------------------------------------------------------------------
# Scenario endpoints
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
        player_agent_name=None,  # No player agents in clubhouse mode
        locale=req.locale,
    )

    # ------------------------------------------------------------------
    # Voice setup: always enabled (clubhouse is voice-first)
    # ------------------------------------------------------------------
    voice_presets = get_voice_presets(req.locale)
    tts_model = get_tts_model(req.locale)

    # Initialize ElevenLabs TTS service
    if config.voice.elevenlabs_api_key:
        tts = ElevenLabsService(
            api_key=config.voice.elevenlabs_api_key,
            model=tts_model,
        )

        # Assign voices from scenario voice_config or round-robin presets
        template = get_scenario_template(req.scenario_id)
        voice_config = template.get("voice_config") if template else None

        if voice_config:
            tts.assign_voices_from_scenario(voice_config)
        else:
            preset_keys = list(voice_presets.keys())
            for i, agent_name in enumerate(engine.agents):
                voice_key = preset_keys[i % len(preset_keys)]
                tts.assign_voice(agent_name, voice_id=voice_presets[voice_key])

        # Moderator voice — last preset key is always "moderator"
        mod_key = list(voice_presets.keys())[-1]  # "moderator"
        tts.assign_voice(
            "Moderator",
            voice_id=voice_presets[mod_key],
            stability=0.55,
            similarity_boost=0.8,
        )
        engine.tts_service = tts
        logger.info(
            "ElevenLabs TTS initialized with %d voice assignments (model=%s)",
            len(tts.voice_assignments), tts_model,
        )

        # ------------------------------------------------------------------
        # Register ElevenLabs Conversational AI agents
        # ------------------------------------------------------------------
        custom_llm_url = config.voice.custom_llm_base_url
        if custom_llm_url:
            registry = ElevenLabsAgentRegistry(
                api_key=config.voice.elevenlabs_api_key,
                custom_llm_url=custom_llm_url,
                mistral_model=config.llm.agent_model,
                locale=req.locale,
            )

            # Build agent registration configs from engine agents
            agents_config = []
            reg_voice_config = {}
            preset_keys = list(voice_presets.keys())

            for i, (name, agent) in enumerate(engine.agents.items()):
                personality = agent.config.personality
                prompt = (
                    f"You are {name}. {personality.backstory}\n"
                    f"Traits: {', '.join(personality.traits)}\n"
                    f"Speech style: {personality.speech_style}\n"
                    f"You are in a live voice room discussion. "
                    f"Respond naturally and conversationally."
                )
                agents_config.append({
                    "name": name,
                    "personality_prompt": prompt,
                    "first_message": f"Hey everyone, {name} here.",
                })

                # Map voice: use scenario voice_config or round-robin
                if voice_config and name in voice_config:
                    vc = voice_config[name]
                    v_key = vc.get("voice_key", preset_keys[i % len(preset_keys)])
                    v_id = vc.get("voice_id", voice_presets.get(v_key, ""))
                else:
                    v_key = preset_keys[i % len(preset_keys)]
                    v_id = voice_presets[v_key]
                reg_voice_config[name] = {"voice_key": v_key, "voice_id": v_id}

            try:
                await registry.register_room_agents(agents_config, reg_voice_config)
                engine.agent_registry = registry
                logger.info(
                    "Registered %d ElevenLabs agents for room",
                    len(registry.agents),
                )
            except Exception as e:
                logger.error("Agent registration failed: %s", e)
                # Room still works with direct TTS fallback

    room = room_manager.create_room(
        engine=engine,
        mode="clubhouse",
        locale=req.locale,
        voice_enabled=True,
        game_master=game_master,
    )

    return {
        "status": "created",
        "room_code": room.code,
        "world": engine.world.name,
        "agents": list(engine.agents.keys()),
        "mode": "clubhouse",
        "voice_enabled": True,
    }


@router.get("/rooms/{room_code}/state")
async def get_room_state(room_code: str):
    from mogi.server import room_manager

    room = room_manager.get_room(room_code)
    if not room:
        raise HTTPException(status_code=404, detail="Room not found")

    return room.engine.get_full_state()
