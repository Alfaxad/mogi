"""ElevenLabs Conversational AI Agent Registry.

Creates and manages ElevenLabs Conversational AI agents for each room.
Each character is a registered ElevenLabs agent with:
- A distinctive voice (voice_id)
- A personality prompt
- Mistral as Custom LLM brain (via our Custom LLM Server)

The registry also provides WebSocket-based agent-to-agent voice-to-voice
communication: an agent's audio output is fed as audio input to the next
agent, going through the full STT → Custom LLM → TTS pipeline.
"""

import asyncio
import base64
import json
import logging
from dataclasses import dataclass, field
from typing import Any, Callable, Optional

import websockets

from mogi.voice.elevenlabs import (
    get_tts_model,
    get_voice_presets,
)

logger = logging.getLogger(__name__)

# ElevenLabs API base
_EL_API_BASE = "https://api.elevenlabs.io/v1"
_EL_WS_BASE = "wss://api.elevenlabs.io/v1/convai/conversation"


@dataclass
class RegisteredAgent:
    """An ElevenLabs Conversational AI agent."""

    name: str
    agent_id: str
    voice_id: str
    voice_key: str  # preset key (e.g. "sarah", "adam")
    personality_prompt: str
    first_message: str = ""


class ElevenLabsAgentRegistry:
    """Creates and manages ElevenLabs Conversational AI agents.

    Each room gets up to 10 agents + 1 moderator registered through
    the ElevenLabs Agent API. Agents use our Custom LLM Server
    (Mistral bridge) as their LLM brain.
    """

    def __init__(
        self,
        api_key: str,
        custom_llm_url: str,
        mistral_model: str = "mistral-small-latest",
        locale: str = "en",
    ) -> None:
        self.api_key = api_key
        self.custom_llm_url = custom_llm_url
        self.mistral_model = mistral_model
        self.locale = locale
        self._agents: dict[str, RegisteredAgent] = {}  # name → agent

    @property
    def agents(self) -> dict[str, RegisteredAgent]:
        return self._agents

    # ------------------------------------------------------------------
    # Agent registration via ElevenLabs API
    # ------------------------------------------------------------------

    async def register_agent(
        self,
        name: str,
        personality_prompt: str,
        voice_key: str,
        voice_id: str,
        first_message: str = "",
    ) -> RegisteredAgent:
        """Create an ElevenLabs Conversational AI agent.

        Uses the ElevenLabs REST API to register the agent with a
        voice, personality, and our Custom LLM Server as the LLM brain.
        """
        import httpx

        tts_model = get_tts_model(self.locale)

        agent_config = {
            "name": f"Mogi-{name}",
            "tags": ["mogi", "room-agent"],
            "conversation_config": {
                "tts": {
                    "voice_id": voice_id,
                    "model_id": tts_model,
                },
                "agent": {
                    "prompt": {
                        "prompt": personality_prompt,
                    },
                    "first_message": first_message or f"Hey everyone, {name} here.",
                    "language": "ja" if self.locale == "ja" else "en",
                },
            },
        }

        # If we have a Custom LLM URL, configure it
        if self.custom_llm_url:
            agent_config["conversation_config"]["agent"]["llm"] = {
                "type": "custom",
                "url": f"{self.custom_llm_url}/v1/chat/completions",
                "model": self.mistral_model,
            }

        try:
            async with httpx.AsyncClient(timeout=30.0) as client:
                resp = await client.post(
                    f"{_EL_API_BASE}/convai/agents/create",
                    headers={
                        "xi-api-key": self.api_key,
                        "Content-Type": "application/json",
                    },
                    json=agent_config,
                )

                if resp.status_code in (200, 201):
                    data = resp.json()
                    agent_id = data.get("agent_id", "")
                    registered = RegisteredAgent(
                        name=name,
                        agent_id=agent_id,
                        voice_id=voice_id,
                        voice_key=voice_key,
                        personality_prompt=personality_prompt,
                        first_message=first_message,
                    )
                    self._agents[name] = registered
                    logger.info(
                        "Registered ElevenLabs agent: %s (id=%s, voice=%s)",
                        name, agent_id, voice_key,
                    )
                    return registered
                else:
                    logger.error(
                        "Failed to register agent %s: %d %s",
                        name, resp.status_code, resp.text[:200],
                    )
                    # Create a stub agent so the room can still function
                    # (falls back to direct TTS)
                    stub = RegisteredAgent(
                        name=name,
                        agent_id="",
                        voice_id=voice_id,
                        voice_key=voice_key,
                        personality_prompt=personality_prompt,
                    )
                    self._agents[name] = stub
                    return stub

        except Exception as e:
            logger.error("Agent registration error for %s: %s", name, e)
            stub = RegisteredAgent(
                name=name,
                agent_id="",
                voice_id=voice_id,
                voice_key=voice_key,
                personality_prompt=personality_prompt,
            )
            self._agents[name] = stub
            return stub

    async def register_room_agents(
        self,
        agents_config: list[dict[str, Any]],
        voice_config: dict[str, dict[str, str]],
    ) -> dict[str, RegisteredAgent]:
        """Register all agents for a room.

        Args:
            agents_config: List of dicts with keys:
                - name: agent name
                - personality_prompt: personality/backstory
                - first_message: optional greeting
            voice_config: Maps agent name → {"voice_key": "sarah", "voice_id": "EXA..."}

        Returns:
            Dict of name → RegisteredAgent
        """
        tasks = []
        for agent_cfg in agents_config:
            name = agent_cfg["name"]
            vc = voice_config.get(name, {})
            voice_key = vc.get("voice_key", "sarah")
            voice_id = vc.get("voice_id", "")

            tasks.append(
                self.register_agent(
                    name=name,
                    personality_prompt=agent_cfg.get("personality_prompt", ""),
                    voice_key=voice_key,
                    voice_id=voice_id,
                    first_message=agent_cfg.get("first_message", ""),
                )
            )

        await asyncio.gather(*tasks)
        logger.info(
            "Registered %d agents for room (locale=%s)",
            len(self._agents), self.locale,
        )
        return self._agents

    # ------------------------------------------------------------------
    # Agent-to-Agent Voice Communication (WebSocket)
    # ------------------------------------------------------------------

    async def start_agent_conversation(
        self,
        agent_name: str,
        on_audio: Optional[Callable[[str, bytes], Any]] = None,
        on_text: Optional[Callable[[str, str], Any]] = None,
        input_text: Optional[str] = None,
        input_audio: Optional[bytes] = None,
    ) -> dict[str, Any]:
        """Trigger a conversation turn for an agent via WebSocket.

        Connects to the agent's ElevenLabs WebSocket, sends either text
        or audio input, collects the agent's audio + text response.

        Args:
            agent_name: Name of the agent to activate.
            on_audio: Callback(agent_name, audio_bytes) for streaming audio.
            on_text: Callback(agent_name, text) when agent finishes responding.
            input_text: Text to send as user message (sendMessage style).
            input_audio: Raw audio bytes to send as user_audio_chunk.

        Returns:
            Dict with "audio_base64", "text", "agent_name".
        """
        agent = self._agents.get(agent_name)
        if not agent or not agent.agent_id:
            logger.warning("Agent %s not registered, skipping", agent_name)
            return {"audio_base64": "", "text": "", "agent_name": agent_name}

        ws_url = f"{_EL_WS_BASE}?agent_id={agent.agent_id}"
        collected_audio: list[bytes] = []
        collected_text: list[str] = []

        try:
            async with websockets.connect(
                ws_url,
                additional_headers={"xi-api-key": self.api_key},
                close_timeout=10,
            ) as ws:
                # Send initialization
                init_msg = {
                    "type": "conversation_initiation_client_data",
                    "conversation_config_override": {},
                }
                await ws.send(json.dumps(init_msg))

                # Wait for conversation_initiation_metadata
                init_response = await asyncio.wait_for(ws.recv(), timeout=10)
                init_data = json.loads(init_response)
                logger.debug("Agent %s init: %s", agent_name, init_data.get("type"))

                # Send input (text or audio)
                if input_text:
                    await ws.send(json.dumps({
                        "text": input_text,
                        "type": "user_message",
                    }))
                elif input_audio:
                    # Send audio in chunks
                    chunk_size = 8000  # ~0.5s of 16kHz mono PCM
                    for i in range(0, len(input_audio), chunk_size):
                        chunk = input_audio[i:i + chunk_size]
                        audio_b64 = base64.b64encode(chunk).decode("utf-8")
                        await ws.send(json.dumps({
                            "user_audio_chunk": audio_b64,
                        }))
                    # Signal end of audio
                    await ws.send(json.dumps({
                        "type": "user_audio_commit",
                    }))

                # Collect agent response
                timeout_counter = 0
                max_wait = 30  # seconds total
                while timeout_counter < max_wait:
                    try:
                        msg = await asyncio.wait_for(ws.recv(), timeout=5)
                        data = json.loads(msg)
                        msg_type = data.get("type", "")

                        if msg_type == "audio":
                            # Audio chunk from agent
                            audio_b64 = data.get("audio", {}).get("chunk", "")
                            if audio_b64:
                                audio_bytes = base64.b64decode(audio_b64)
                                collected_audio.append(audio_bytes)
                                if on_audio:
                                    await _maybe_await(on_audio(agent_name, audio_bytes))

                        elif msg_type == "agent_response":
                            # Text response from agent
                            text = data.get("agent_response", {}).get("text", "")
                            if text:
                                collected_text.append(text)

                        elif msg_type in ("agent_response_correction", ""):
                            # Final/corrected text
                            text = data.get("agent_response_correction", {}).get("text", "")
                            if text:
                                collected_text = [text]

                        elif msg_type == "conversation_end":
                            break

                    except asyncio.TimeoutError:
                        timeout_counter += 5
                        if not collected_audio and not collected_text:
                            continue
                        else:
                            # Got some response, assume done
                            break

                # Close conversation
                try:
                    await ws.send(json.dumps({"type": "conversation_end"}))
                except Exception:
                    pass

        except Exception as e:
            logger.error("WebSocket error for agent %s: %s", agent_name, e)
            return {"audio_base64": "", "text": "", "agent_name": agent_name}

        full_audio = b"".join(collected_audio)
        full_text = " ".join(collected_text)

        if on_text and full_text:
            await _maybe_await(on_text(agent_name, full_text))

        audio_b64 = base64.b64encode(full_audio).decode("utf-8") if full_audio else ""

        return {
            "audio_base64": audio_b64,
            "text": full_text,
            "agent_name": agent_name,
        }

    async def voice_to_voice_turn(
        self,
        speaker_name: str,
        listener_name: str,
        speaker_audio: bytes,
        on_audio: Optional[Callable] = None,
        on_text: Optional[Callable] = None,
    ) -> dict[str, Any]:
        """Voice-to-voice: send speaker's audio to listener agent.

        This sends the speaker's audio output as audio input to the
        listener agent, going through the full ElevenLabs pipeline:
        STT → Custom LLM (Mistral) → TTS.

        Returns the listener's audio and text response.
        """
        return await self.start_agent_conversation(
            agent_name=listener_name,
            input_audio=speaker_audio,
            on_audio=on_audio,
            on_text=on_text,
        )

    # ------------------------------------------------------------------
    # Cleanup
    # ------------------------------------------------------------------

    async def cleanup(self) -> None:
        """Delete all registered agents from ElevenLabs."""
        import httpx

        async with httpx.AsyncClient(timeout=15.0) as client:
            for name, agent in self._agents.items():
                if not agent.agent_id:
                    continue
                try:
                    await client.delete(
                        f"{_EL_API_BASE}/convai/agents/{agent.agent_id}",
                        headers={"xi-api-key": self.api_key},
                    )
                    logger.info("Deleted agent %s (%s)", name, agent.agent_id)
                except Exception as e:
                    logger.warning("Failed to delete agent %s: %s", name, e)

        self._agents.clear()

    def get_agent(self, name: str) -> Optional[RegisteredAgent]:
        return self._agents.get(name)

    def get_voice_id(self, name: str) -> str:
        """Get the voice_id for an agent (for direct TTS fallback)."""
        agent = self._agents.get(name)
        return agent.voice_id if agent else ""


async def _maybe_await(result: Any) -> None:
    """Await result if it's a coroutine."""
    if asyncio.iscoroutine(result) or asyncio.isfuture(result):
        await result
