"""Core Agent class — the autonomous entity in the simulation."""

from __future__ import annotations

import logging

from mogi.agent.memory import MemoryStream, ScratchMemory, SpatialMemory
from mogi.agent.models import AgentConfig
from mogi.world.models import World

logger = logging.getLogger(__name__)


class Agent:
    """An autonomous agent in the Mogi simulation.

    Each agent has its own memory systems and cognitive cycle:
    perceive -> plan -> execute -> converse -> reflect
    """

    def __init__(self, config: AgentConfig):
        self.config = config
        self.name = config.name

        # Memory systems
        self.memory = MemoryStream()
        self.spatial_memory = SpatialMemory()
        self.scratch = ScratchMemory(
            curr_location=config.starting_location,
        )

        # Runtime state
        self.needs_daily_plan = True
        self.conversation_partner: Agent | None = None

    def perceive(
        self,
        world: World,
        other_agents: dict[str, Agent],
    ) -> list[dict]:
        """Observe nearby events, agents, and objects.

        Returns list of perceived events for the retrieve/plan phases.
        """
        x, y = self.scratch.curr_location
        radius = self.scratch.vision_radius
        perceived = []

        # Perceive nearby agents
        for name, agent in other_agents.items():
            if name == self.name:
                continue
            ax, ay = agent.scratch.curr_location
            dist = abs(ax - x) + abs(ay - y)
            if dist <= radius:
                event = {
                    "type": "agent",
                    "name": name,
                    "distance": dist,
                    "action": agent.scratch.curr_action_description or "standing around",
                    "location": (ax, ay),
                }
                perceived.append(event)

        # Perceive nearby objects
        nearby_objects = world.get_objects_in_radius(x, y, radius)
        for obj in nearby_objects:
            perceived.append({
                "type": "object",
                "id": obj.id,
                "name": obj.name,
                "description": obj.description,
                "distance": abs(obj.x - x) + abs(obj.y - y),
                "actions": obj.actions,
                "location": (obj.x, obj.y),
            })

        # Update spatial memory with perceived locations
        zone = world.get_zone_at(x, y)
        if zone:
            self.spatial_memory.add_location(world.name, zone.name)
            for obj in nearby_objects:
                obj_zone = world.get_zone_at(obj.x, obj.y)
                if obj_zone:
                    self.spatial_memory.add_location(world.name, obj_zone.name, game_object=obj.name)

        # Sort by distance, take top N
        perceived.sort(key=lambda e: e["distance"])
        return perceived[: self.scratch.att_bandwidth]

    def receive_advisor_message(self, message: str):
        """Receive a message from the human advisor."""
        message = message.strip()
        if not message:
            return
        # Deduplicate: ignore if the same message was just received
        if self.scratch.advisor_messages and self.scratch.advisor_messages[-1] == message:
            return
        self.scratch.advisor_messages.append(message)
        if len(self.scratch.advisor_messages) > 10:
            self.scratch.advisor_messages = self.scratch.advisor_messages[-10:]
        self.scratch.advisor_message_pending = True

    def get_advisor_context(self, clear: bool = True) -> str:
        """Format pending advisor messages for the LLM prompt."""
        if not self.scratch.advisor_message_pending:
            return ""
        messages = self.scratch.advisor_messages[-3:]  # Last 3 messages
        context = "Your human advisor suggests:\n"
        for msg in messages:
            context += f'- "{msg}"\n'
        if clear:
            self.scratch.advisor_message_pending = False
        return context

    def update_location(self, new_location: tuple[int, int]):
        """Move agent to a new tile."""
        self.scratch.curr_location = new_location

    def start_conversation(self, partner: Agent):
        """Begin a conversation with another agent (updates both sides)."""
        self.scratch.chatting_with = partner.name
        self.conversation_partner = partner
        partner.scratch.chatting_with = self.name
        partner.conversation_partner = self

    def end_conversation(self):
        """End the current conversation."""
        self.scratch.chatting_with = None
        self.scratch.chat_history = []
        self.conversation_partner = None

    def to_client_state(self) -> dict:
        """Serialize agent state for WebSocket transmission."""
        # Current scheduled activity
        schedule = self.scratch.hourly_schedule
        idx = self.scratch.current_schedule_index
        current_schedule_item = schedule[idx][0] if schedule and idx < len(schedule) else None

        # Upcoming schedule (next 3 items after current)
        upcoming = []
        for i in range(idx + 1, min(idx + 4, len(schedule))):
            activity, duration = schedule[i]
            upcoming.append({"activity": activity, "duration": duration})

        return {
            "id": self.name,
            "name": self.name,
            "display_name": self.config.display_name or self.name,
            "role": self.config.role,
            "role_display": self.config.role_display or self.config.role,
            "appearance": self.config.appearance.model_dump(),
            "location": list(self.scratch.curr_location),
            "action": self.scratch.curr_action,
            "action_description": self.scratch.curr_action_description,
            "emotion": self.scratch.curr_emotion,
            "chatting_with": self.scratch.chatting_with,
            "is_player_controlled": self.config.is_player_controlled,
            "current_schedule_item": current_schedule_item,
            "upcoming_schedule": upcoming,
            "daily_plan": self.scratch.daily_plan[:5],  # Send first 5 items
            "movement_path": [list(t) for t in self.scratch.curr_path[:5]],
            "facing_direction": self.scratch.facing_direction,
            "action_emoji": self.scratch.curr_emoji,
            "sprite_character": self.config.sprite_character,
        }
