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
    cors_origins: list[str] = [
        "http://localhost:3000",
        "http://localhost:3001",
        "http://localhost:8000",
        "https://mogi.nadhari.ai",
    ]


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
    agent_model: str = "ministral-8b-2512"
    gamemaster_model: str = "mistral-large-latest"
    embedding_model: str = "mistral-embed"
    mistral_agent_id: str = ""
    use_agent_api: bool = False
    gamemaster_agent_id: str = ""


class VoiceConfig(BaseModel):
    """ElevenLabs voice configuration."""

    elevenlabs_api_key: str = ""
    tts_model: str = "eleven_flash_v2_5"
    tts_model_en: str = "eleven_flash_v2_5"  # Fastest for English
    tts_model_ja: str = "eleven_multilingual_v2"  # Japanese support
    default_stability: float = 0.5
    default_similarity_boost: float = 0.75
    # Public URL of our Custom LLM Server (for ElevenLabs agent config)
    # In dev: use ngrok tunnel URL. In prod: use deployed backend URL.
    custom_llm_base_url: str = ""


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

# Load Mistral Agent API settings from environment
config.llm.mistral_agent_id = os.environ.get("MISTRAL_AGENT_ID", "")
config.llm.gamemaster_agent_id = os.environ.get("MISTRAL_GM_AGENT_ID", "")
if config.llm.mistral_agent_id:
    config.llm.use_agent_api = True

# Load Custom LLM base URL for ElevenLabs agents
config.voice.custom_llm_base_url = os.environ.get("CUSTOM_LLM_BASE_URL", "")

# Override CORS origins from environment (comma-separated)
_extra_cors = os.environ.get("CORS_ORIGINS", "")
if _extra_cors:
    config.server.cors_origins.extend(
        [o.strip() for o in _extra_cors.split(",") if o.strip()]
    )
