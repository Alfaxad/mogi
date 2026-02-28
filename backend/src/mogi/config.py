"""Mogi backend configuration."""

import os
from pathlib import Path

from dotenv import load_dotenv
from pydantic import BaseModel

# Load .env from backend directory (or project root)
_env_path = Path(__file__).resolve().parent.parent.parent / ".env"
load_dotenv(_env_path, override=False)


class ServerConfig(BaseModel):
    """HTTP/WebSocket server configuration."""

    host: str = "0.0.0.0"
    port: int = 8000
    cors_origins: list[str] = ["http://localhost:3000", "http://localhost:8000"]


class SimulationConfig(BaseModel):
    """Simulation parameters."""

    tick_interval_seconds: float = 2.0
    game_minutes_per_tick: int = 5
    max_agents: int = 10
    vision_radius: int = 8
    att_bandwidth: int = 5


class LLMConfig(BaseModel):
    """LLM provider configuration."""

    provider: str = "mistral"
    mistral_api_key: str = ""
    agent_model: str = "mistral-small-latest"
    gamemaster_model: str = "mistral-large-latest"
    embedding_model: str = "mistral-embed"


class VoiceConfig(BaseModel):
    """ElevenLabs voice configuration."""

    elevenlabs_api_key: str = ""
    tts_model: str = "eleven_flash_v2_5"
    default_stability: float = 0.5
    default_similarity_boost: float = 0.75


class I18nConfig(BaseModel):
    """Internationalization configuration."""

    default_locale: str = "en"
    supported_locales: list[str] = ["en", "ja"]


class Config(BaseModel):
    """Top-level application configuration."""

    server: ServerConfig = ServerConfig()
    simulation: SimulationConfig = SimulationConfig()
    llm: LLMConfig = LLMConfig()
    voice: VoiceConfig = VoiceConfig()
    i18n: I18nConfig = I18nConfig()


config = Config()

# Load API keys from environment
config.llm.mistral_api_key = os.environ.get("MISTRAL_API_KEY", "")
config.voice.elevenlabs_api_key = os.environ.get("ELEVENLABS_API_KEY", "")
