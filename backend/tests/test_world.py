"""Tests for the world data model, environment loading, and pathfinding."""

from mogi.world.models import InteractiveObject, Tile, TileType, World, Zone
from mogi.world.environment import load_environment
from mogi.world.pathfinding import find_path


# --- Tile tests ---


def test_tile_creation():
    tile = Tile(x=0, y=0, type=TileType.GRASS)
    assert tile.walkable is True


def test_tile_water_not_walkable():
    tile = Tile(x=0, y=0, type=TileType.WATER)
    assert tile.walkable is False


def test_tile_building_not_walkable():
    tile = Tile(x=0, y=0, type=TileType.BUILDING)
    assert tile.walkable is False


def test_tile_road_walkable():
    tile = Tile(x=0, y=0, type=TileType.ROAD)
    assert tile.walkable is True


def test_tile_floor_walkable():
    tile = Tile(x=0, y=0, type=TileType.FLOOR)
    assert tile.walkable is True


# --- World grid tests ---


def test_world_initialize_grid():
    world = World(id="test", name="Test", grid_width=5, grid_height=5)
    world.initialize_grid()
    assert len(world.grid) == 5
    assert len(world.grid[0]) == 5
    assert world.grid[0][0].type == TileType.GRASS


def test_world_get_tile():
    world = World(id="test", name="Test", grid_width=5, grid_height=5)
    world.initialize_grid()
    tile = world.get_tile(2, 3)
    assert tile is not None and tile.x == 2 and tile.y == 3


def test_world_get_tile_out_of_bounds():
    world = World(id="test", name="Test", grid_width=5, grid_height=5)
    world.initialize_grid()
    assert world.get_tile(-1, 0) is None
    assert world.get_tile(5, 5) is None


def test_world_get_tile_boundary():
    world = World(id="test", name="Test", grid_width=5, grid_height=5)
    world.initialize_grid()
    assert world.get_tile(0, 0) is not None
    assert world.get_tile(4, 4) is not None
    assert world.get_tile(5, 0) is None
    assert world.get_tile(0, 5) is None


# --- Walkable neighbors tests ---


def test_world_get_walkable_neighbors_center():
    world = World(id="test", name="Test", grid_width=5, grid_height=5)
    world.initialize_grid()
    neighbors = world.get_walkable_neighbors(2, 2)
    assert len(neighbors) == 4
    assert (2, 1) in neighbors
    assert (2, 3) in neighbors
    assert (1, 2) in neighbors
    assert (3, 2) in neighbors


def test_world_get_walkable_neighbors_corner():
    world = World(id="test", name="Test", grid_width=5, grid_height=5)
    world.initialize_grid()
    neighbors = world.get_walkable_neighbors(0, 0)
    assert len(neighbors) == 2
    assert (1, 0) in neighbors
    assert (0, 1) in neighbors


def test_world_get_walkable_neighbors_blocked():
    world = World(id="test", name="Test", grid_width=5, grid_height=5)
    world.initialize_grid()
    world.grid[1][2].type = TileType.WATER  # block (2, 1)
    world.grid[3][2].type = TileType.BUILDING  # block (2, 3)
    neighbors = world.get_walkable_neighbors(2, 2)
    assert (2, 1) not in neighbors
    assert (2, 3) not in neighbors
    assert len(neighbors) == 2


# --- Zone tests ---


def test_world_get_zone_at():
    world = World(id="test", name="Test", grid_width=5, grid_height=5)
    world.initialize_grid()
    zone = Zone(id="z1", name="Zone 1", description="Test zone")
    world.zones["z1"] = zone
    world.grid[2][3].zone_id = "z1"
    result = world.get_zone_at(3, 2)
    assert result is not None
    assert result.id == "z1"


def test_world_get_zone_at_none():
    world = World(id="test", name="Test", grid_width=5, grid_height=5)
    world.initialize_grid()
    result = world.get_zone_at(0, 0)
    assert result is None


# --- Objects tests ---


def test_world_get_objects_in_radius():
    world = World(id="test", name="Test", grid_width=10, grid_height=10)
    world.initialize_grid()
    obj1 = InteractiveObject(id="o1", name="Obj1", x=5, y=5)
    obj2 = InteractiveObject(id="o2", name="Obj2", x=7, y=5)
    obj3 = InteractiveObject(id="o3", name="Obj3", x=9, y=9)
    world.objects = {"o1": obj1, "o2": obj2, "o3": obj3}
    results = world.get_objects_in_radius(5, 5, 3)
    assert obj1 in results
    assert obj2 in results
    assert obj3 not in results


# --- Time tests ---


def test_world_advance_time():
    world = World(id="test", name="Test", grid_width=5, grid_height=5)
    world.time_hour = 6
    world.time_minute = 0
    world.advance_time(90)
    assert world.time_hour == 7
    assert world.time_minute == 30


def test_world_advance_time_day_rollover():
    world = World(id="test", name="Test", grid_width=5, grid_height=5)
    world.time_hour = 23
    world.time_minute = 30
    world.day = 1
    world.advance_time(60)
    assert world.time_hour == 0
    assert world.time_minute == 30
    assert world.day == 2


def test_world_time_string_am():
    world = World(id="test", name="Test", grid_width=5, grid_height=5)
    world.time_hour = 6
    world.time_minute = 0
    assert world.time_string() == "6:00 AM"


def test_world_time_string_pm():
    world = World(id="test", name="Test", grid_width=5, grid_height=5)
    world.time_hour = 14
    world.time_minute = 30
    assert world.time_string() == "2:30 PM"


def test_world_time_string_noon():
    world = World(id="test", name="Test", grid_width=5, grid_height=5)
    world.time_hour = 12
    world.time_minute = 0
    assert world.time_string() == "12:00 PM"


def test_world_time_string_midnight():
    world = World(id="test", name="Test", grid_width=5, grid_height=5)
    world.time_hour = 0
    world.time_minute = 0
    assert world.time_string() == "12:00 AM"


# --- Client state serialization ---


def test_world_to_client_state():
    world = World(id="test", name="Test", grid_width=3, grid_height=3)
    world.initialize_grid()
    state = world.to_client_state()
    assert state["id"] == "test"
    assert state["name"] == "Test"
    assert state["grid_width"] == 3
    assert state["grid_height"] == 3
    assert len(state["tiles"]) == 3
    assert len(state["tiles"][0]) == 3
    assert state["time"] == "6:00 AM"
    assert state["day"] == 1
    assert state["weather"] == "clear"


# --- Environment loading tests ---


def test_load_small_town():
    world = load_environment("small_town")
    assert world.name == "Small Town"
    assert world.grid_width > 0
    assert len(world.zones) > 0


def test_load_small_town_has_zones():
    world = load_environment("small_town")
    assert len(world.zones) == 8
    assert "town_square" in world.zones
    assert "cafe" in world.zones
    assert "market" in world.zones
    assert "park" in world.zones
    assert "library" in world.zones
    assert "workshop" in world.zones
    assert "homes_north" in world.zones
    assert "homes_east" in world.zones


def test_load_small_town_has_objects():
    world = load_environment("small_town")
    assert len(world.objects) >= 15
    assert "fountain" in world.objects
    assert "cafe_counter" in world.objects
    assert "library_desk" in world.objects
    assert "workshop_bench" in world.objects


def test_load_small_town_has_water():
    world = load_environment("small_town")
    # Bottom 3 rows should be water
    tile = world.get_tile(15, 28)
    assert tile is not None
    assert tile.type == TileType.WATER


def test_load_small_town_has_roads():
    world = load_environment("small_town")
    # Main vertical road
    tile = world.get_tile(14, 10)
    assert tile is not None
    assert tile.type == TileType.ROAD


def test_load_nonexistent_environment():
    try:
        load_environment("nonexistent")
        assert False, "Should have raised FileNotFoundError"
    except FileNotFoundError:
        pass


# --- Pathfinding tests ---


def test_pathfinding_simple():
    world = World(id="test", name="Test", grid_width=10, grid_height=10)
    world.initialize_grid()
    path = find_path(world, (0, 0), (3, 3))
    assert path is not None and len(path) > 0 and path[-1] == (3, 3)


def test_pathfinding_blocked():
    world = World(id="test", name="Test", grid_width=5, grid_height=5)
    world.initialize_grid()
    for x in range(5):
        world.grid[2][x].type = TileType.WATER
    path = find_path(world, (0, 0), (4, 4))
    assert path is None


def test_pathfinding_same_position():
    world = World(id="test", name="Test", grid_width=5, grid_height=5)
    world.initialize_grid()
    path = find_path(world, (2, 2), (2, 2))
    assert path is not None and len(path) == 0


def test_pathfinding_optimal_length():
    world = World(id="test", name="Test", grid_width=10, grid_height=10)
    world.initialize_grid()
    path = find_path(world, (0, 0), (3, 3))
    assert path is not None
    # Manhattan distance is 6, so optimal path is 6 steps
    assert len(path) == 6


def test_pathfinding_around_obstacle():
    world = World(id="test", name="Test", grid_width=5, grid_height=5)
    world.initialize_grid()
    # Create a partial wall
    world.grid[2][1].type = TileType.WATER
    world.grid[2][2].type = TileType.WATER
    world.grid[2][3].type = TileType.WATER
    # Path should still exist around the wall
    path = find_path(world, (2, 0), (2, 4))
    assert path is not None
    assert path[-1] == (2, 4)


def test_pathfinding_to_unwalkable_target():
    world = World(id="test", name="Test", grid_width=5, grid_height=5)
    world.initialize_grid()
    world.grid[4][4].type = TileType.WATER
    path = find_path(world, (0, 0), (4, 4))
    assert path is None


def test_pathfinding_out_of_bounds():
    world = World(id="test", name="Test", grid_width=5, grid_height=5)
    world.initialize_grid()
    path = find_path(world, (0, 0), (10, 10))
    assert path is None


def test_pathfinding_in_small_town():
    """Test pathfinding within the loaded Small Town environment."""
    world = load_environment("small_town")
    # Path from town square area to cafe area (both are floor tiles)
    path = find_path(world, (12, 9), (2, 8))
    assert path is not None
    assert path[-1] == (2, 8)
