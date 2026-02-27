"""Mogi FastAPI server with WebSocket support."""

import logging
from contextlib import asynccontextmanager
from pathlib import Path

import uvicorn
from fastapi import FastAPI, WebSocket, WebSocketDisconnect
from fastapi.middleware.cors import CORSMiddleware
from fastapi.staticfiles import StaticFiles

from mogi.api import router as api_router, get_engine
from mogi.config import config

logger = logging.getLogger(__name__)


class ConnectionManager:
    """Manages active WebSocket connections."""

    def __init__(self) -> None:
        self.active_connections: list[WebSocket] = []

    async def connect(self, websocket: WebSocket) -> None:
        await websocket.accept()
        self.active_connections.append(websocket)
        logger.info("Client connected. Total connections: %d", len(self.active_connections))

    def disconnect(self, websocket: WebSocket) -> None:
        self.active_connections.remove(websocket)
        logger.info("Client disconnected. Total connections: %d", len(self.active_connections))

    async def broadcast(self, message: dict) -> None:
        """Send message to all connected clients."""
        disconnected = []
        for connection in self.active_connections:
            try:
                await connection.send_json(message)
            except Exception as e:
                logger.warning("Failed to send to client: %s", e)
                disconnected.append(connection)
        for connection in disconnected:
            self.active_connections.remove(connection)


manager = ConnectionManager()


@asynccontextmanager
async def lifespan(app: FastAPI):
    logger.info("Mogi server starting...")
    yield
    # Stop simulation on shutdown
    engine = get_engine()
    if engine and engine.running:
        await engine.stop()
    logger.info("Mogi server shutting down...")


app = FastAPI(title="Mogi Backend", version="0.1.0", lifespan=lifespan)

app.add_middleware(
    CORSMiddleware,
    allow_origins=config.server.cors_origins,
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

# Include API routes
app.include_router(api_router)


@app.get("/health")
async def health_check() -> dict:
    return {"status": "ok", "version": "0.1.0"}


@app.websocket("/ws/simulation")
async def websocket_simulation(websocket: WebSocket) -> None:
    await manager.connect(websocket)
    try:
        # Send current state if simulation exists
        engine = get_engine()
        if engine:
            await websocket.send_json(engine.get_full_state())
            # Set up broadcast callback
            engine.set_broadcast_callback(manager.broadcast)

        while True:
            data = await websocket.receive_json()
            msg_type = data.get("type")

            if msg_type == "ping":
                await websocket.send_json({"type": "pong"})

            elif msg_type == "advisor_message":
                engine = get_engine()
                if engine:
                    agent_name = data.get("agent_name", "")
                    message = data.get("content", "")
                    engine.inject_advisor_message(agent_name, message)

            elif msg_type == "start_simulation":
                engine = get_engine()
                if engine:
                    engine.set_broadcast_callback(manager.broadcast)
                    await engine.start()

            elif msg_type == "stop_simulation":
                engine = get_engine()
                if engine:
                    await engine.stop()

            elif msg_type == "speed_change":
                engine = get_engine()
                if engine:
                    speed = data.get("speed", 1)
                    engine.speed = max(1, min(speed, 3))

            else:
                logger.warning("Unknown message type: %s", msg_type)

    except WebSocketDisconnect:
        manager.disconnect(websocket)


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
