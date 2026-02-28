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

    def __init__(self):
        self.events: list[MemoryNode] = []
        self.thoughts: list[MemoryNode] = []
        self.chats: list[MemoryNode] = []
        self._all_nodes: dict[str, MemoryNode] = {}
        self.embedding_service = None  # Set externally for embedding-based retrieval
        self._embeddings: dict[str, list[float]] = {}  # node_id -> embedding vector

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
        """Retrieve most relevant memories using recency x relevance x poignancy."""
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
            # Recency: exponential decay (half-life of ~1 hour in game time)
            age_seconds = max((now - node.created_at).total_seconds(), 1)
            recency = math.exp(-0.0001 * age_seconds)

            # Relevance: cosine similarity
            node_emb = self._embeddings.get(node.id, [])
            relevance = self._cosine_similarity(query_embedding, node_emb) if node_emb else 0.5

            # Poignancy: normalized 0-1
            poignancy = node.poignancy / 10.0

            score = recency * relevance * poignancy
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


class SpatialMemory:
    """Hierarchical spatial memory — what the agent knows about the world.

    Structure: World -> Sector (Zone) -> Objects
    Agents only know about places they've visited.
    """

    def __init__(self):
        self.tree: dict[str, dict[str, list[str]]] = {}

    def add_location(self, world: str, sector: str, obj: str | None = None):
        """Record knowledge of a location."""
        if world not in self.tree:
            self.tree[world] = {}
        if sector not in self.tree[world]:
            self.tree[world][sector] = []
        if obj and obj not in self.tree[world][sector]:
            self.tree[world][sector].append(obj)

    def get_known_sectors(self, world: str) -> list[str]:
        """Get all sectors the agent knows about in a world."""
        return list(self.tree.get(world, {}).keys())

    def get_known_objects(self, world: str, sector: str) -> list[str]:
        """Get all objects the agent knows about in a sector."""
        return self.tree.get(world, {}).get(sector, [])

    def knows_about(self, world: str, sector: str) -> bool:
        return sector in self.tree.get(world, {})

    def to_summary_string(self, world: str) -> str:
        """Format spatial memory as string for LLM prompts."""
        if world not in self.tree:
            return "No known locations."
        lines = []
        for sector, objects in self.tree[world].items():
            obj_str = ", ".join(objects) if objects else "no notable objects"
            lines.append(f"- {sector}: {obj_str}")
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
