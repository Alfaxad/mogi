"""Tests for agent memory system."""

import pytest
from datetime import datetime

from mogi.agent.memory import MemoryStream, MemoryNode, MemoryType, SpatialMemory


def test_memory_node_creation():
    node = MemoryNode(
        type=MemoryType.EVENT,
        description="Maya is cooking breakfast at the kitchen counter",
        subject="Maya",
        predicate="is cooking",
        obj="breakfast",
        poignancy=3,
    )
    assert node.type == MemoryType.EVENT
    assert node.poignancy == 3
    assert node.id is not None


def test_memory_stream_add_event():
    stream = MemoryStream()
    stream.add_event(
        description="Alex walked into the cafe",
        subject="Alex",
        predicate="walked into",
        obj="the cafe",
        poignancy=4,
    )
    assert len(stream.events) == 1
    assert stream.events[0].subject == "Alex"


def test_memory_stream_add_thought():
    stream = MemoryStream()
    stream.add_thought(
        description="I think Alex is avoiding me since our argument",
        poignancy=7,
    )
    assert len(stream.thoughts) == 1
    assert stream.thoughts[0].poignancy == 7


def test_memory_stream_add_chat():
    stream = MemoryStream()
    stream.add_chat(
        description="Had a conversation with Alex about the weather",
        other_agent="Alex",
        poignancy=3,
    )
    assert len(stream.chats) == 1


def test_memory_stream_recent():
    stream = MemoryStream()
    for i in range(10):
        stream.add_event(
            description=f"Event {i}",
            subject="Test",
            predicate="did",
            obj=f"thing {i}",
            poignancy=5,
        )
    recent = stream.get_recent(count=3)
    assert len(recent) == 3
    # Most recent first
    assert recent[0].description == "Event 9"


def test_spatial_memory():
    s_mem = SpatialMemory()
    s_mem.add_location("Small Town", "Town Square", game_object="fountain")
    s_mem.add_location("Small Town", "Town Square", game_object="bench")
    s_mem.add_location("Small Town", "Cafe", game_object="counter")

    sectors = s_mem.get_known_sectors("Small Town")
    assert "Town Square" in sectors
    assert "Cafe" in sectors

    objects = s_mem.get_known_objects("Small Town", "Town Square")
    assert "fountain" in objects
    assert "bench" in objects


def test_spatial_memory_unknown_location():
    s_mem = SpatialMemory()
    sectors = s_mem.get_known_sectors("Unknown World")
    assert sectors == []
