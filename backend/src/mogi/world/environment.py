"""Environment loader for pre-built world configurations."""

from __future__ import annotations

import json
from pathlib import Path

from mogi.world.models import InteractiveObject, Tile, TileType, World, Zone

# Path to the environments data directory
DATA_DIR = Path(__file__).resolve().parent.parent.parent.parent / "data" / "environments"


def load_environment(env_name: str) -> World:
    """Load a world environment from a JSON file.

    Args:
        env_name: Name of the environment (without .json extension).

    Returns:
        A fully constructed World instance.

    Raises:
        FileNotFoundError: If the environment file does not exist.
    """
    env_path = DATA_DIR / f"{env_name}.json"
    if not env_path.exists():
        raise FileNotFoundError(f"Environment file not found: {env_path}")

    with open(env_path, "r") as f:
        data = json.load(f)

    world = World(
        id=data.get("id", env_name),
        name=data.get("name", env_name),
        grid_width=data.get("grid_width", 30),
        grid_height=data.get("grid_height", 30),
        time_hour=data.get("time_hour", 6),
        time_minute=data.get("time_minute", 0),
        day=data.get("day", 1),
        weather=data.get("weather", "clear"),
    )

    world.initialize_grid()

    # Apply water tiles
    for water_rect in data.get("water", []):
        _apply_tile_rect(world, water_rect, TileType.WATER)

    # Apply road tiles
    for road_rect in data.get("roads", []):
        _apply_tile_rect(world, road_rect, TileType.ROAD)

    # Apply zones
    for zone_data in data.get("zones", []):
        zone = Zone(
            id=zone_data["id"],
            name=zone_data["name"],
            description=zone_data.get("description", ""),
        )

        tile_rect = zone_data.get("tile_rect", {})
        zx = tile_rect.get("x", 0)
        zy = tile_rect.get("y", 0)
        zw = tile_rect.get("w", 0)
        zh = tile_rect.get("h", 0)
        tile_type_str = zone_data.get("tile_type", "floor")
        zone_tile_type = TileType(tile_type_str)

        for ty in range(zy, zy + zh):
            for tx in range(zx, zx + zw):
                tile = world.get_tile(tx, ty)
                if tile is not None:
                    tile.type = zone_tile_type
                    tile.zone_id = zone.id
                    zone.tiles.append((tx, ty))

        world.zones[zone.id] = zone

    # Apply objects
    for obj_data in data.get("objects", []):
        obj = InteractiveObject(
            id=obj_data["id"],
            name=obj_data["name"],
            description=obj_data.get("description", ""),
            x=obj_data["x"],
            y=obj_data["y"],
            zone_id=obj_data.get("zone_id"),
            actions=obj_data.get("actions", []),
        )

        # Place object reference on its tile
        tile = world.get_tile(obj.x, obj.y)
        if tile is not None:
            tile.object_id = obj.id

        # Register object in its zone
        if obj.zone_id and obj.zone_id in world.zones:
            world.zones[obj.zone_id].objects.append(obj.id)

        world.objects[obj.id] = obj

    return world


def _apply_tile_rect(world: World, rect: dict, tile_type: TileType) -> None:
    """Apply a tile type to a rectangular region of the grid."""
    rx = rect.get("x", 0)
    ry = rect.get("y", 0)
    rw = rect.get("w", 0)
    rh = rect.get("h", 0)

    for ty in range(ry, ry + rh):
        for tx in range(rx, rx + rw):
            tile = world.get_tile(tx, ty)
            if tile is not None:
                tile.type = tile_type
