"""ElevenLabs text-to-speech integration."""

import base64
import logging
from dataclasses import dataclass, field

import httpx

logger = logging.getLogger(__name__)

DEFAULT_VOICE_ID = "EXAVITQu4vr4xnSDxMaL"  # "Sarah" - a default female voice

# Pre-selected voices for agent diversity
VOICE_PRESETS = {
    "female_warm": "EXAVITQu4vr4xnSDxMaL",      # Sarah
    "male_confident": "pNInz6obpgDQGcFmaJgB",     # Adam
    "female_young": "21m00Tcm4TlvDq8ikWAM",       # Rachel
    "male_calm": "29vD33N1CtxCmqQRPOHJ",          # Drew
    "female_energetic": "MF3mGyEYCl7XYWbV9V6O",   # Elli
    "male_deep": "TxGEqnHWrfWFTfGW9XjX",          # Josh
    "female_professional": "XB0fDUnXU5powFXDhCwa", # Charlotte
    "male_friendly": "VR6AewLTigWG4xSOukaG",      # Arnold
}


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
        """Generate TTS audio for agent speech. Returns MP3 bytes or None on error."""
        if not self.api_key:
            return None

        assignment = self.voice_assignments.get(agent_name, VoiceAssignment())

        try:
            client = await self._get_client()
            response = await client.post(
                f"{self.base_url}/text-to-speech/{assignment.voice_id}",
                json={
                    "text": text,
                    "model_id": self.model,
                    "voice_settings": {
                        "stability": assignment.stability,
                        "similarity_boost": assignment.similarity_boost,
                        "style": assignment.style,
                    },
                },
            )

            if response.status_code == 200:
                return response.content
            else:
                logger.warning(
                    "ElevenLabs TTS failed (status %d): %s",
                    response.status_code,
                    response.text[:200],
                )
                return None

        except Exception as e:
            logger.error("ElevenLabs TTS error: %s", e)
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
