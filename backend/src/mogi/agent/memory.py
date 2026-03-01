"""Agent memory systems: Memory Stream, Spatial Memory, Scratch."""

from __future__ import annotations

import math
import uuid
from datetime import datetime
from enum import Enum

from pydantic import BaseModel, Field


class MemoryType(str, Enum):
    EVENT = "event"
    THOUGHT = "thought"
    CHAT = "chat"


class MemoryNode(BaseModel):
    id: str = Field(default_factory=lambda: str(uuid.uuid4())[:8])
    type: MemoryType
    description: str
    subject: str = ""
    predicate: str = ""
    obj: str = ""  # 'object' is reserved in Python
    poignancy: int = Field(default=5, ge=1, le=10)
    created_at: datetime = Field(default_factory=datetime.now)
    last_accessed: datetime = Field(default_factory=datetime.now)
    keywords: list[str] = Field(default_factory=list)
    other_agent: str | None = None  # For chat memories


class MemoryStream:
    """Associative memory — the agent's life experience.

    Stores events, thoughts, and chat memories with poignancy scoring.
    """

    # Retrieval scoring weights (Phase 8A)
    recency_w: float = 1.0
    relevance_w: float = 1.0
    importance_w: float = 1.0

    _STOPWORDS = {
        "the", "a", "an", "is", "was", "are", "were", "been", "be", "have", "has", "had",
        "do", "does", "did", "will", "would", "could", "should", "may", "might", "shall",
        "can", "to", "of", "in", "for", "on", "with", "at", "by", "from", "as", "into",
        "through", "during", "before", "after", "above", "below", "between", "out", "off",
        "over", "under", "again", "further", "then", "once", "and", "but", "or", "nor",
        "not", "so", "yet", "both", "each", "few", "more", "most", "other", "some", "such",
        "no", "only", "own", "same", "than", "too", "very", "just", "about", "it", "its",
        "he", "she", "his", "her", "they", "them", "their", "this", "that", "these", "those",
        "i", "me", "my", "we", "us", "our", "you", "your",
    }

    def __init__(self):
        self.events: list[MemoryNode] = []
        self.thoughts: list[MemoryNode] = []
        self.chats: list[MemoryNode] = []
        self._all_nodes: dict[str, MemoryNode] = {}
        self.embedding_service = None  # Set externally for embedding-based retrieval
        self._embeddings: dict[str, list[float]] = {}  # node_id -> embedding vector
        # Pending embeddings buffer (Phase 8B)
        self._pending_embeddings: list[tuple[str, str]] = []  # (node_id, text)
        # Keyword strength tracking (Phase 8C)
        self.kw_strength_event: dict[str, int] = {}
        self.kw_strength_thought: dict[str, int] = {}

    def _extract_keywords(self, text: str) -> list[str]:
        """Extract meaningful keywords from text (simple word splitting + stopword filter)."""
        words = text.lower().split()
        return [w.strip(".,!?;:'\"()") for w in words
                if len(w) > 2 and w.strip(".,!?;:'\"()") not in self._STOPWORDS]

    def add_event(
        self,
        description: str,
        subject: str,
        predicate: str,
        obj: str,
        poignancy: int = 5,
        keywords: list[str] | None = None,
    ) -> MemoryNode:
        node = MemoryNode(
            type=MemoryType.EVENT,
            description=description,
            subject=subject,
            predicate=predicate,
            obj=obj,
            poignancy=poignancy,
            keywords=keywords or [],
        )
        self.events.append(node)
        self._all_nodes[node.id] = node
        # Auto-embed (Phase 8B)
        self._pending_embeddings.append((node.id, description))
        # Keyword strength tracking (Phase 8C)
        extracted = self._extract_keywords(description)
        node.keywords = extracted[:5]
        for kw in extracted:
            self.kw_strength_event[kw] = self.kw_strength_event.get(kw, 0) + 1
        return node

    def add_thought(
        self,
        description: str,
        poignancy: int = 5,
        keywords: list[str] | None = None,
    ) -> MemoryNode:
        node = MemoryNode(
            type=MemoryType.THOUGHT,
            description=description,
            poignancy=poignancy,
            keywords=keywords or [],
        )
        self.thoughts.append(node)
        self._all_nodes[node.id] = node
        # Auto-embed (Phase 8B)
        self._pending_embeddings.append((node.id, description))
        # Keyword strength tracking (Phase 8C)
        extracted = self._extract_keywords(description)
        node.keywords = extracted[:5]
        for kw in extracted:
            self.kw_strength_thought[kw] = self.kw_strength_thought.get(kw, 0) + 1
        return node

    def add_chat(
        self,
        description: str,
        other_agent: str,
        poignancy: int = 5,
        keywords: list[str] | None = None,
    ) -> MemoryNode:
        node = MemoryNode(
            type=MemoryType.CHAT,
            description=description,
            other_agent=other_agent,
            poignancy=poignancy,
            keywords=keywords or [],
        )
        self.chats.append(node)
        self._all_nodes[node.id] = node
        # Auto-embed (Phase 8B)
        self._pending_embeddings.append((node.id, description))
        # Keyword extraction (Phase 8C) — tracked in event strengths
        extracted = self._extract_keywords(description)
        node.keywords = extracted[:5]
        for kw in extracted:
            self.kw_strength_event[kw] = self.kw_strength_event.get(kw, 0) + 1
        return node

    def get_recent(self, count: int = 10) -> list[MemoryNode]:
        """Get most recent memories across all types."""
        all_memories = self.events + self.thoughts + self.chats
        all_memories.sort(key=lambda m: m.created_at, reverse=True)
        return all_memories[:count]

    def get_by_keyword(self, keyword: str) -> list[MemoryNode]:
        """Retrieve memories matching a keyword."""
        keyword_lower = keyword.lower()
        results = []
        for node in self._all_nodes.values():
            if keyword_lower in node.description.lower() or keyword_lower in [
                k.lower() for k in node.keywords
            ]:
                results.append(node)
        results.sort(key=lambda m: m.created_at, reverse=True)
        return results

    def get_about_agent(self, agent_name: str) -> list[MemoryNode]:
        """Get all memories involving a specific agent."""
        results = []
        name_lower = agent_name.lower()
        for node in self._all_nodes.values():
            if (
                name_lower in node.description.lower()
                or name_lower in node.subject.lower()
                or (node.other_agent and name_lower in node.other_agent.lower())
            ):
                results.append(node)
        results.sort(key=lambda m: m.created_at, reverse=True)
        return results

    def importance_sum_recent(self, count: int = 20) -> int:
        """Sum of poignancy scores for recent memories (triggers reflection)."""
        recent = self.get_recent(count)
        return sum(m.poignancy for m in recent)

    def set_embedding_service(self, service):
        """Set the embedding service for semantic retrieval."""
        self.embedding_service = service

    async def embed_memory(self, node_id: str, text: str):
        """Generate and store embedding for a memory node."""
        if self.embedding_service:
            try:
                embeddings = await self.embedding_service.embed([text])
                if embeddings:
                    self._embeddings[node_id] = embeddings[0]
            except Exception:
                pass  # Graceful degradation

    def _cosine_similarity(self, a: list[float], b: list[float]) -> float:
        """Compute cosine similarity between two vectors."""
        if not a or not b or len(a) != len(b):
            return 0.0
        dot = sum(x * y for x, y in zip(a, b))
        norm_a = math.sqrt(sum(x * x for x in a))
        norm_b = math.sqrt(sum(x * x for x in b))
        if norm_a == 0 or norm_b == 0:
            return 0.0
        return dot / (norm_a * norm_b)

    async def retrieve(self, query: str, count: int = 5) -> list[MemoryNode]:
        """Retrieve most relevant memories using additive weighted scoring.

        score = recency_w * recency * 0.5 + relevance_w * relevance * 3.0 + importance_w * importance * 2.0
        """
        all_nodes = list(self._all_nodes.values())
        if not all_nodes:
            return []

        # If no embedding service, fall back to recency-based
        if not self.embedding_service or not self._embeddings:
            return self.get_recent(count)

        try:
            query_embedding = (await self.embedding_service.embed([query]))[0]
        except Exception:
            return self.get_recent(count)

        now = datetime.now()
        scored = []

        for node in all_nodes:
            # Recency: exponential decay 0.99^age_hours, normalized to [0, 1]
            age_hours = max((now - node.created_at).total_seconds() / 3600.0, 0)
            recency = 0.99 ** age_hours

            # Relevance: cosine similarity (already in [0, 1] for normalized vectors)
            node_emb = self._embeddings.get(node.id, [])
            relevance = self._cosine_similarity(query_embedding, node_emb) if node_emb else 0.5

            # Importance: poignancy normalized to [0, 1]
            importance = node.poignancy / 10.0

            score = (
                self.recency_w * recency * 0.5
                + self.relevance_w * relevance * 3.0
                + self.importance_w * importance * 2.0
            )
            scored.append((score, node))

        scored.sort(key=lambda x: x[0], reverse=True)
        return [node for _, node in scored[:count]]

    def to_context_string(self, count: int = 10) -> str:
        """Format recent memories as context for LLM prompts."""
        recent = self.get_recent(count)
        lines = []
        for m in recent:
            time_str = m.created_at.strftime("%I:%M %p")
            lines.append(f"[{time_str}] {m.description}")
        return "\n".join(lines)

    async def flush_embeddings(self):
        """Batch-embed all pending memories."""
        if not self._pending_embeddings or not self.embedding_service:
            return
        pending = self._pending_embeddings[:]
        self._pending_embeddings.clear()
        try:
            texts = [text for _, text in pending]
            embeddings = await self.embedding_service.embed(texts)
            for (node_id, _), embedding in zip(pending, embeddings):
                self._embeddings[node_id] = embedding
        except Exception:
            pass  # Graceful degradation

    def get_top_keywords(self, memory_type: str = "all", count: int = 10) -> list[tuple[str, int]]:
        """Get top keywords by frequency."""
        if memory_type == "event":
            kws = self.kw_strength_event
        elif memory_type == "thought":
            kws = self.kw_strength_thought
        else:
            kws = {**self.kw_strength_event}
            for k, v in self.kw_strength_thought.items():
                kws[k] = kws.get(k, 0) + v
        return sorted(kws.items(), key=lambda x: x[1], reverse=True)[:count]


class SpatialMemory:
    """Hierarchical spatial memory — what the agent knows about the world.

    Structure: World -> Zone -> SubArea -> [Objects]  (3-tier)
    Agents only know about places they've visited.
    """

    def __init__(self):
        # 3-level: world -> zone -> sub_area -> [objects]
        self.tree: dict[str, dict[str, dict[str, list[str]]]] = {}

    def add_location(
        self,
        world: str,
        zone: str,
        sub_area: str | None = None,
        game_object: str | None = None,
    ):
        """Record knowledge of a location (3-tier: world/zone/sub_area/objects)."""
        if world not in self.tree:
            self.tree[world] = {}
        if zone not in self.tree[world]:
            self.tree[world][zone] = {}
        area = sub_area or "_default"
        if area not in self.tree[world][zone]:
            self.tree[world][zone][area] = []
        if game_object and game_object not in self.tree[world][zone][area]:
            self.tree[world][zone][area].append(game_object)

    def get_known_zones(self, world: str) -> list[str]:
        """Get all zones the agent knows about in a world."""
        return list(self.tree.get(world, {}).keys())

    # Keep backward compat:
    def get_known_sectors(self, world: str) -> list[str]:
        """Get all sectors (zones) the agent knows about in a world."""
        return self.get_known_zones(world)

    def get_sub_areas(self, world: str, zone: str) -> list[str]:
        """Get all sub-areas the agent knows about in a zone."""
        areas = list(self.tree.get(world, {}).get(zone, {}).keys())
        return [a for a in areas if a != "_default"]

    def get_objects_in(
        self, world: str, zone: str, sub_area: str | None = None
    ) -> list[str]:
        """Get objects in a zone or specific sub-area."""
        zone_data = self.tree.get(world, {}).get(zone, {})
        if sub_area:
            return zone_data.get(sub_area, [])
        # Return all objects across all sub-areas
        all_objects: list[str] = []
        for objects in zone_data.values():
            all_objects.extend(objects)
        return all_objects

    # Keep backward compat:
    def get_known_objects(self, world: str, sector: str) -> list[str]:
        """Get all objects the agent knows about in a sector/zone."""
        return self.get_objects_in(world, sector)

    def knows_about(self, world: str, sector: str) -> bool:
        return sector in self.tree.get(world, {})

    def to_summary_string(self, world: str) -> str:
        """Format spatial memory as string for LLM prompts."""
        if world not in self.tree:
            return "No known locations."
        lines = []
        for zone, sub_areas in self.tree[world].items():
            all_objects: list[str] = []
            for area, objects in sub_areas.items():
                if area != "_default" and objects:
                    all_objects.extend([f"{obj} (in {area})" for obj in objects])
                else:
                    all_objects.extend(objects)
            obj_str = ", ".join(all_objects) if all_objects else "no notable objects"
            lines.append(f"- {zone}: {obj_str}")
        return "\n".join(lines)


class ScratchMemory(BaseModel):
    """Working memory — agent's current transient state."""

    # Current state
    curr_location: tuple[int, int] = (0, 0)
    curr_action: str = "idle"
    curr_action_description: str = ""
    curr_emotion: str = "neutral"
    curr_destination: tuple[int, int] | None = None
    curr_path: list[tuple[int, int]] = Field(default_factory=list)

    # Planning
    daily_plan: list[str] = Field(default_factory=list)
    hourly_schedule: list[tuple[str, int]] = Field(default_factory=list)  # (activity, duration_minutes)
    current_schedule_index: int = 0

    # Conversation
    chatting_with: str | None = None
    chat_history: list[tuple[str, str]] = Field(default_factory=list)  # (speaker, message)

    # Human advisor
    advisor_messages: list[str] = Field(default_factory=list)
    advisor_message_pending: bool = False

    # Perception params
    vision_radius: int = 8
    att_bandwidth: int = 5

    # Reflection tracking
    importance_trigger_max: int = 150
    importance_trigger_curr: int = 150

    # Three-tier planning (Phase 8D)
    current_subtasks: list[dict] = Field(default_factory=list)  # [{task, duration, location}]
    current_subtask_index: int = 0
    schedule_elapsed_minutes: int = 0

    # Movement animation (Phase 10)
    facing_direction: str = "down"  # "up"/"down"/"left"/"right"
    curr_emoji: str = ""            # For pronunciatio display

    # Approach-before-talk (Phase 12)
    approaching_agent: str | None = None  # Name of agent we're walking toward for conversation
    approach_recompute_count: int = 0     # Guard against infinite chase loops
