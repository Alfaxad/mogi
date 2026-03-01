"""Agent data models."""

from __future__ import annotations

from pydantic import BaseModel, Field


class AgentAppearance(BaseModel):
    skin_color: str = "#ffd5b8"
    hair_color: str = "#4a3728"
    hair_style: str = "short"
    shirt_color: str = "#3b82f6"
    pants_color: str = "#1f2937"
    accessory: str | None = None


class AgentPersonality(BaseModel):
    traits: list[str] = Field(default_factory=list)
    backstory: str = ""
    speech_style: str = "casual"
    innate: str = ""  # L0: permanent core traits
    learned: str = ""  # L1: stable learned traits
    currently: str = ""  # L2: current focus/goal


class AgentConfig(BaseModel):
    """Configuration for creating an agent."""
    name: str
    display_name: str = ""  # Locale-aware display name (Japanese when locale=ja)
    role: str = ""
    role_display: str = ""  # Locale-aware role (Japanese when locale=ja)
    appearance: AgentAppearance = AgentAppearance()
    personality: AgentPersonality = AgentPersonality()
    starting_location: tuple[int, int] = (15, 15)
    is_player_controlled: bool = False
    daily_routine: str = ""  # Natural language description
    lifestyle: str = ""  # e.g., "goes to bed at 11pm, wakes at 7am"
    sprite_character: str = ""  # Character sprite name (e.g. "Isabella_Rodriguez")
