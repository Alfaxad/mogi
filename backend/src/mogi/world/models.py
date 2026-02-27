"""World data models for the Mogi simulation."""

from __future__ import annotations

from enum import Enum
from typing import Optional

from pydantic import BaseModel, Field


class TileType(str, Enum):
    """Types of tiles in the world grid."""

    GRASS = "grass"
    ROAD = "road"
    WATER = "water"
    BUILDING = "building"
    FLOOR = "floor"


class Tile(BaseModel):
    """A single tile in the world grid."""

    x: int
    y: int
    type: TileType = TileType.GRASS
    zone_id: Optional[str] = None
    building_type: Optional[str] = None
    object_id: Optional[str] = None

    @property
    def walkable(self) -> bool:
        """Return True if this tile can be walked on."""
        return self.type not in (TileType.WATER, TileType.BUILDING)


class Zone(BaseModel):
    """A named region within the world."""

    id: str
    name: str
    description: str = ""
    tiles: list[tuple[int, int]] = Field(default_factory=list)
    objects: list[str] = Field(default_factory=list)


class InteractiveObject(BaseModel):
    """An object in the world that agents can interact with."""

    id: str
    name: str
    description: str = ""
    x: int
    y: int
    zone_id: Optional[str] = None
    actions: list[str] = Field(default_factory=list)


class World(BaseModel):
    """The simulation world containing the grid, zones, and objects."""

    id: str
    name: str
    grid_width: int = 30
    grid_height: int = 30
    grid: list[list[Tile]] = Field(default_factory=list)
    zones: dict[str, Zone] = Field(default_factory=dict)
    objects: dict[str, InteractiveObject] = Field(default_factory=dict)
    time_hour: int = 6
    time_minute: int = 0
    day: int = 1
    weather: str = "clear"

    def initialize_grid(self) -> None:
        """Create a blank grid filled with grass tiles."""
        self.grid = [
            [Tile(x=x, y=y, type=TileType.GRASS) for x in range(self.grid_width)]
            for y in range(self.grid_height)
        ]

    def get_tile(self, x: int, y: int) -> Optional[Tile]:
        """Get the tile at (x, y) with bounds checking."""
        if 0 <= x < self.grid_width and 0 <= y < self.grid_height:
            return self.grid[y][x]
        return None

    def get_walkable_neighbors(self, x: int, y: int) -> list[tuple[int, int]]:
        """Return 4-directional adjacent walkable tile coordinates."""
        neighbors: list[tuple[int, int]] = []
        for dx, dy in [(0, -1), (0, 1), (-1, 0), (1, 0)]:
            nx, ny = x + dx, y + dy
            tile = self.get_tile(nx, ny)
            if tile is not None and tile.walkable:
                neighbors.append((nx, ny))
        return neighbors

    def get_zone_at(self, x: int, y: int) -> Optional[Zone]:
        """Get the zone that contains tile (x, y)."""
        tile = self.get_tile(x, y)
        if tile is not None and tile.zone_id is not None:
            return self.zones.get(tile.zone_id)
        return None

    def get_objects_in_radius(
        self, x: int, y: int, radius: int
    ) -> list[InteractiveObject]:
        """Return objects within Manhattan distance of (x, y)."""
        result: list[InteractiveObject] = []
        for obj in self.objects.values():
            if abs(obj.x - x) + abs(obj.y - y) <= radius:
                result.append(obj)
        return result

    def advance_time(self, minutes: int) -> None:
        """Advance the game clock by the given number of minutes."""
        total_minutes = self.time_hour * 60 + self.time_minute + minutes
        total_days, remaining_minutes = divmod(total_minutes, 24 * 60)
        self.day += total_days
        self.time_hour, self.time_minute = divmod(remaining_minutes, 60)

    def time_string(self) -> str:
        """Format the current time as a human-readable string (e.g. '6:00 AM')."""
        hour_12 = self.time_hour % 12
        if hour_12 == 0:
            hour_12 = 12
        period = "AM" if self.time_hour < 12 else "PM"
        return f"{hour_12}:{self.time_minute:02d} {period}"

    def to_client_state(self) -> dict:
        """Serialize the world state for WebSocket transmission."""
        return {
            "id": self.id,
            "name": self.name,
            "grid_width": self.grid_width,
            "grid_height": self.grid_height,
            "tiles": [
                [{"x": tile.x, "y": tile.y, "type": tile.type.value, "zone_id": tile.zone_id}
                 for tile in row]
                for row in self.grid
            ],
            "zones": [
                {
                    "id": zone.id,
                    "name": zone.name,
                    "description": zone.description,
                    "tiles": zone.tiles,
                    "objects": zone.objects,
                }
                for zone in self.zones.values()
            ],
            "objects": [
                {
                    "id": obj.id,
                    "name": obj.name,
                    "description": obj.description,
                    "x": obj.x,
                    "y": obj.y,
                    "zone_id": obj.zone_id,
                    "actions": obj.actions,
                }
                for obj in self.objects.values()
            ],
            "time": self.time_string(),
            "day": self.day,
            "weather": self.weather,
        }
