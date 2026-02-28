"""Room lifecycle management."""

import asyncio
import logging
import secrets
import time
from dataclasses import dataclass, field

from fastapi import WebSocket

from mogi.simulation.engine import SimulationEngine

logger = logging.getLogger(__name__)

ROOM_CODE_LENGTH = 6
STALE_ROOM_TIMEOUT = 60  # seconds with no connections before cleanup


@dataclass
class Room:
    """A simulation session with connected clients."""

    code: str
    engine: SimulationEngine
    mode: str  # "single", "clubhouse", "coop"
    locale: str = "en"
    voice_enabled: bool = False
    game_master: object | None = None  # GameMaster instance for event injection
    created_at: float = field(default_factory=time.time)
    connections: list[WebSocket] = field(default_factory=list)
    player_assignments: dict[str, str] = field(default_factory=dict)  # ws_id -> agent_name

    @property
    def is_empty(self) -> bool:
        return len(self.connections) == 0

    async def broadcast(self, message: dict) -> None:
        """Send message to all connected clients in this room."""
        disconnected = []
        for ws in self.connections:
            try:
                await ws.send_json(message)
            except Exception as e:
                logger.warning("Failed to send to client in room %s: %s", self.code, e)
                disconnected.append(ws)
        for ws in disconnected:
            self.connections.remove(ws)


class RoomManager:
    """Manages active simulation rooms."""

    def __init__(self) -> None:
        self.rooms: dict[str, Room] = {}
        self._cleanup_task: asyncio.Task | None = None

    def _generate_code(self) -> str:
        """Generate a unique room code."""
        while True:
            code = secrets.token_hex(ROOM_CODE_LENGTH // 2).upper()
            if code not in self.rooms:
                return code

    def create_room(
        self,
        engine: SimulationEngine,
        mode: str = "single",
        locale: str = "en",
        voice_enabled: bool = False,
        game_master: object | None = None,
    ) -> Room:
        """Create a new room with a simulation engine."""
        code = self._generate_code()
        room = Room(
            code=code,
            engine=engine,
            mode=mode,
            locale=locale,
            voice_enabled=voice_enabled or mode == "clubhouse",
            game_master=game_master,
        )
        self.rooms[code] = room
        logger.info("Room %s created (mode=%s, locale=%s)", code, mode, locale)
        return room

    def get_room(self, code: str) -> Room | None:
        """Get a room by code."""
        return self.rooms.get(code.upper())

    def connect(self, code: str, websocket: WebSocket) -> Room | None:
        """Add a WebSocket connection to a room."""
        room = self.get_room(code)
        if room is None:
            return None
        room.connections.append(websocket)
        logger.info("Client joined room %s. Connections: %d", code, len(room.connections))
        return room

    def disconnect(self, code: str, websocket: WebSocket) -> None:
        """Remove a WebSocket connection from a room."""
        room = self.get_room(code)
        if room and websocket in room.connections:
            room.connections.remove(websocket)
            logger.info("Client left room %s. Connections: %d", code, len(room.connections))

    async def destroy_room(self, code: str) -> None:
        """Stop the engine and remove the room."""
        room = self.rooms.pop(code.upper(), None)
        if room:
            if room.engine.running:
                await room.engine.stop()
            logger.info("Room %s destroyed", code)

    async def cleanup_stale_rooms(self) -> None:
        """Background task to remove rooms with no connections."""
        while True:
            await asyncio.sleep(30)
            now = time.time()
            stale = [
                code for code, room in self.rooms.items()
                if room.is_empty and (now - room.created_at) > STALE_ROOM_TIMEOUT
            ]
            for code in stale:
                logger.info("Cleaning up stale room %s", code)
                await self.destroy_room(code)

    def start_cleanup(self) -> None:
        """Start the background cleanup task."""
        if self._cleanup_task is None:
            self._cleanup_task = asyncio.create_task(self.cleanup_stale_rooms())

    def stop_cleanup(self) -> None:
        """Stop the background cleanup task."""
        if self._cleanup_task:
            self._cleanup_task.cancel()
            self._cleanup_task = None
