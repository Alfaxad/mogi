"""A* pathfinding for the world grid."""

from __future__ import annotations

import heapq
from typing import Optional

from mogi.world.models import World


def _manhattan(a: tuple[int, int], b: tuple[int, int]) -> int:
    """Manhattan distance heuristic."""
    return abs(a[0] - b[0]) + abs(a[1] - b[1])


def find_path(
    world: World,
    start: tuple[int, int],
    end: tuple[int, int],
) -> Optional[list[tuple[int, int]]]:
    """Find a path from start to end using A* with Manhattan heuristic.

    Args:
        world: The simulation world containing the grid.
        start: Starting (x, y) coordinate.
        end: Target (x, y) coordinate.

    Returns:
        A list of (x, y) tuples representing the path from start to end
        (inclusive of end, exclusive of start), or None if no path exists.
    """
    # Validate start and end tiles
    start_tile = world.get_tile(start[0], start[1])
    end_tile = world.get_tile(end[0], end[1])
    if start_tile is None or end_tile is None:
        return None
    if not end_tile.walkable:
        return None

    # Early return for trivial case
    if start == end:
        return []

    # A* search
    # Priority queue entries: (f_score, counter, (x, y))
    counter = 0
    open_set: list[tuple[int, int, tuple[int, int]]] = []
    heapq.heappush(open_set, (_manhattan(start, end), counter, start))

    came_from: dict[tuple[int, int], tuple[int, int]] = {}
    g_score: dict[tuple[int, int], int] = {start: 0}

    closed_set: set[tuple[int, int]] = set()

    while open_set:
        _, _, current = heapq.heappop(open_set)

        if current == end:
            # Reconstruct path (exclude start, include end)
            path: list[tuple[int, int]] = []
            node = current
            while node in came_from:
                path.append(node)
                node = came_from[node]
            path.reverse()
            return path

        if current in closed_set:
            continue
        closed_set.add(current)

        for neighbor in world.get_walkable_neighbors(current[0], current[1]):
            if neighbor in closed_set:
                continue

            tentative_g = g_score[current] + 1

            if tentative_g < g_score.get(neighbor, float("inf")):
                came_from[neighbor] = current
                g_score[neighbor] = tentative_g
                f = tentative_g + _manhattan(neighbor, end)
                counter += 1
                heapq.heappush(open_set, (f, counter, neighbor))

    # No path found
    return None
