"""Mogi FastAPI server with WebSocket support and room-based architecture."""

import logging
from contextlib import asynccontextmanager
from pathlib import Path

import uvicorn
from fastapi import FastAPI, WebSocket, WebSocketDisconnect
from fastapi.middleware.cors import CORSMiddleware
from fastapi.staticfiles import StaticFiles

from mogi.config import config
from mogi.rooms import RoomManager

logger = logging.getLogger(__name__)

# Global room manager instance (imported by api.py)
room_manager = RoomManager()


@asynccontextmanager
async def lifespan(app: FastAPI):
    logger.info("Mogi server starting...")
    room_manager.start_cleanup()
    yield
    # Stop all rooms on shutdown
    logger.info("Mogi server shutting down — destroying all rooms...")
    room_manager.stop_cleanup()
    for code in list(room_manager.rooms.keys()):
        await room_manager.destroy_room(code)
    logger.info("Mogi server shut down.")


app = FastAPI(title="Mogi Backend", version="0.1.0", lifespan=lifespan)

app.add_middleware(
    CORSMiddleware,
    allow_origins=config.server.cors_origins,
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

# Include API routes
from mogi.api import router as api_router  # noqa: E402

app.include_router(api_router)

# Mount Custom LLM Server for ElevenLabs agents → Mistral bridge
if config.llm.mistral_api_key:
    from mogi.llm.custom_llm_server import create_llm_router

    llm_router = create_llm_router(
        mistral_api_key=config.llm.mistral_api_key,
        model=config.llm.agent_model,
    )
    app.include_router(llm_router, prefix="/llm")
    logger.info("Custom LLM Server mounted at /llm/v1/chat/completions")


@app.get("/health")
async def health_check() -> dict:
    return {"status": "ok", "version": "0.1.0"}


@app.websocket("/ws/simulation/{room_code}")
async def websocket_simulation(websocket: WebSocket, room_code: str) -> None:
    room = room_manager.get_room(room_code)
    if room is None:
        await websocket.close(code=4004, reason="Room not found")
        return

    await websocket.accept()
    room_manager.connect(room_code, websocket)

    try:
        # Send current full state to newly connected client
        await websocket.send_json(room.engine.get_full_state())

        # Set broadcast callback so engine updates go to all room clients
        room.engine.set_broadcast_callback(room.broadcast)

        while True:
            data = await websocket.receive_json()
            msg_type = data.get("type")

            if msg_type == "ping":
                await websocket.send_json({"type": "pong"})

            elif msg_type == "start_simulation":
                room.engine.set_broadcast_callback(room.broadcast)
                if room.game_master:
                    room.engine.set_game_master(room.game_master)
                await room.engine.start()

            elif msg_type == "stop_simulation":
                await room.engine.stop()

            elif msg_type == "speed_change":
                speed = data.get("speed", 1)
                room.engine.speed = max(1, min(speed, 3))

            else:
                logger.warning("Unknown message type: %s", msg_type)

    except WebSocketDisconnect:
        room_manager.disconnect(room_code, websocket)
        # If room is now empty, the background cleanup task will handle
        # destroying it after STALE_ROOM_TIMEOUT seconds.


# Serve frontend static export (must be last — catch-all route)
_frontend_out = Path(__file__).resolve().parent.parent.parent.parent / "frontend" / "out"
if _frontend_out.is_dir():
    app.mount("/", StaticFiles(directory=str(_frontend_out), html=True), name="frontend")


def start() -> None:
    """Start the server using uvicorn."""
    logging.basicConfig(level=logging.INFO)
    uvicorn.run(
        "mogi.server:app",
        host=config.server.host,
        port=config.server.port,
        reload=True,
    )


if __name__ == "__main__":
    start()
