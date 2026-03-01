"""ElevenLabs text-to-speech integration with retry logic."""

import asyncio
import base64
import logging
from dataclasses import dataclass, field

import httpx

logger = logging.getLogger(__name__)

DEFAULT_VOICE_ID = "wWWn96OtTHu1sn8SRGEr"  # Default male voice

# Retry configuration for TTS
_TTS_MAX_RETRIES = 2
_TTS_BASE_DELAY = 0.5  # seconds

# ---------------------------------------------------------------------------
# English voice presets — 10 agents + 1 moderator (11 total)
# User-provided distinctive voice IDs — maximally varied timbres.
# Alternating male/female for natural conversation dynamics.
# Each voice ID is UNIQUE — no duplicates.
# ---------------------------------------------------------------------------
VOICE_PRESETS_EN = {
    # Alternating male/female for distinctive sound
    "voice_m1":  "wWWn96OtTHu1sn8SRGEr",  # Male 1
    "voice_f1":  "ZF6FPAbjXT4488VcRRnw",  # Female 1
    "voice_m2":  "ZthjuvLPty3kTMaNKVKb",  # Male 2
    "voice_f2":  "l4Coq6695JDX9xtLqXDE",  # Female 2
    "voice_m3":  "WrPknjKhmIXkCONEtG3j",  # Male 3
    "voice_f3":  "iWq9tCtTw1SYmVpvsRjY",  # Female 3
    "voice_m4":  "77aEIu0qStu8Jwv1EdhX",  # Male 4
    "voice_f4":  "3eeY9rFz1akxkQTWoYXs",  # Female 4
    "voice_m5":  "keLVje3aBMuRpxuu0bqO",  # Male 5
    "voice_f5":  "EXAVITQu4vr4xnSDxMaL",  # Female 5
    # Moderator — authoritative voice
    "moderator": "JBFqnCBsd6RMkjVDRZzb",  # Moderator (George — authoritative British)
}

# ---------------------------------------------------------------------------
# Japanese voice presets — 10 agents + 1 moderator (11 total)
# User-provided native Japanese speaker voice IDs
# ---------------------------------------------------------------------------
VOICE_PRESETS_JA = {
    # Alternating male/female
    "voice_m1":  "3JDquces8E8bkmvbh6Bc",  # Male 1
    "voice_f1":  "hMK7c1GPJmptCzI4bQIu",  # Female 1
    "voice_m2":  "LIisRj2veIKEBdr6KZ5y",  # Male 2
    "voice_f2":  "wcs09USXSN5Bl7FXohVZ",  # Female 2
    "voice_m3":  "2UGDsJpBJAiAlF0jQQ7x",  # Male 3
    "voice_f3":  "oAlEJuW30knHWhA6cF0e",  # Female 3
    "voice_m4":  "NuhW57w81uacPyz9OIsB",  # Male 4
    "voice_f4":  "lhTvHflPVOqgSWyuWQry",  # Female 4
    "voice_m5":  "pUgmTF2V1ptIKsYb6qON",  # Male 5
    "voice_f5":  "8PfKHL4nZToWC3pbz9U9",  # Female 5
    # Moderator
    "moderator": "Mv8AjrYZCBkdsmDHNwcB",  # Male — authoritative, moderator
}

# TTS model IDs per language
TTS_MODEL_EN = "eleven_flash_v2_5"       # Fastest English model
TTS_MODEL_JA = "eleven_multilingual_v2"  # Japanese support

# Backward-compatible alias
VOICE_PRESETS = VOICE_PRESETS_EN


def get_voice_presets(locale: str = "en") -> dict[str, str]:
    """Return the voice preset map for a given locale."""
    if locale == "ja":
        return VOICE_PRESETS_JA
    return VOICE_PRESETS_EN


def get_tts_model(locale: str = "en") -> str:
    """Return the appropriate TTS model for a given locale."""
    if locale == "ja":
        return TTS_MODEL_JA
    return TTS_MODEL_EN


@dataclass
class VoiceAssignment:
    """Voice configuration for a specific agent."""
    voice_id: str = DEFAULT_VOICE_ID
    stability: float = 0.5
    similarity_boost: float = 0.75
    style: float = 0.0
    speed: float = 1.0


class ElevenLabsService:
    """Text-to-speech service using ElevenLabs API."""

    def __init__(
        self,
        api_key: str,
        model: str = "eleven_flash_v2_5",
    ) -> None:
        self.api_key = api_key
        self.model = model
        self.base_url = "https://api.elevenlabs.io/v1"
        self.voice_assignments: dict[str, VoiceAssignment] = {}
        self._client: httpx.AsyncClient | None = None

    async def _get_client(self) -> httpx.AsyncClient:
        if self._client is None:
            self._client = httpx.AsyncClient(
                timeout=30.0,
                headers={"xi-api-key": self.api_key},
            )
        return self._client

    def assign_voice(
        self,
        agent_name: str,
        voice_id: str | None = None,
        stability: float = 0.5,
        similarity_boost: float = 0.75,
        style: float = 0.0,
        speed: float = 1.0,
    ) -> None:
        """Assign a voice to an agent."""
        self.voice_assignments[agent_name] = VoiceAssignment(
            voice_id=voice_id or DEFAULT_VOICE_ID,
            stability=stability,
            similarity_boost=similarity_boost,
            style=style,
            speed=speed,
        )

    def assign_voices_from_scenario(self, voice_config: dict) -> None:
        """Assign voices from a scenario template's voice_config dict.

        Expected format:
        {
            "Agent Name": {"voice_id": "xxx", "stability": 0.5, ...},
            ...
        }
        """
        for agent_name, config in voice_config.items():
            self.assign_voice(
                agent_name=agent_name,
                voice_id=config.get("voice_id"),
                stability=config.get("stability", 0.5),
                similarity_boost=config.get("similarity_boost", 0.75),
                style=config.get("style", 0.0),
                speed=config.get("speed", 1.0),
            )

    async def synthesize(
        self,
        text: str,
        agent_name: str,
        locale: str = "en",
    ) -> bytes | None:
        """Generate TTS audio for agent speech. Returns MP3 bytes or None on error.

        Retries on 409 (conflict) and 429 (rate limit) with exponential backoff.
        """
        if not self.api_key:
            return None

        assignment = self.voice_assignments.get(agent_name, VoiceAssignment())
        # Use locale-appropriate model (e.g. multilingual for Japanese)
        model = get_tts_model(locale)

        for attempt in range(_TTS_MAX_RETRIES + 1):
            try:
                client = await self._get_client()
                response = await client.post(
                    f"{self.base_url}/text-to-speech/{assignment.voice_id}",
                    json={
                        "text": text,
                        "model_id": model,
                        "voice_settings": {
                            "stability": assignment.stability,
                            "similarity_boost": assignment.similarity_boost,
                            "style": assignment.style,
                        },
                    },
                )

                if response.status_code == 200:
                    return response.content

                # Retry on 409 (conflict) or 429 (rate limit)
                if response.status_code in (409, 429) and attempt < _TTS_MAX_RETRIES:
                    delay = _TTS_BASE_DELAY * (2 ** attempt)
                    logger.warning(
                        "ElevenLabs TTS %d for %s (attempt %d/%d), retrying in %.1fs",
                        response.status_code, agent_name,
                        attempt + 1, _TTS_MAX_RETRIES + 1, delay,
                    )
                    await asyncio.sleep(delay)
                    continue

                logger.warning(
                    "ElevenLabs TTS failed (status %d): %s",
                    response.status_code,
                    response.text[:200],
                )
                return None

            except Exception as e:
                logger.error("ElevenLabs TTS error: %s", e)
                return None

        return None

    async def synthesize_base64(
        self,
        text: str,
        agent_name: str,
        locale: str = "en",
    ) -> str | None:
        """Generate TTS audio and return as base64-encoded string."""
        audio_bytes = await self.synthesize(text, agent_name, locale)
        if audio_bytes:
            return base64.b64encode(audio_bytes).decode("utf-8")
        return None

    async def close(self) -> None:
        """Close the HTTP client."""
        if self._client:
            await self._client.aclose()
            self._client = None
