"""Custom LLM Server — OpenAI-compatible endpoint wrapping Mistral.

Implements ``/v1/chat/completions`` in SSE streaming format so that
ElevenLabs Conversational AI agents can use Mistral as their LLM brain.

Based on the pattern from ElevenLabs docs (eleven-labs-custom-llm.txt):
each request arrives in OpenAI Chat Completions format; we forward to
Mistral, stream chunks back as ``data: {json}\n\n``, and finish with
``data: [DONE]\n\n``.

Room context (the full transcript of what all agents in the room have
said) is injected into the system prompt so every agent is aware of
the ongoing conversation.
"""

import json
import logging
import time
import uuid
from typing import Any, Optional

from fastapi import APIRouter, Request
from fastapi.responses import StreamingResponse
from mistralai import Mistral
from pydantic import BaseModel, Field

logger = logging.getLogger(__name__)

_DEFAULT_MODEL = "ministral-8b-2512"
_MAX_HISTORY = 40

# ---------------------------------------------------------------------------
# Request / response models (OpenAI Chat Completions format)
# ---------------------------------------------------------------------------


class Message(BaseModel):
    role: str
    content: str


class ChatCompletionRequest(BaseModel):
    messages: list[Message]
    model: str = _DEFAULT_MODEL
    temperature: Optional[float] = 0.7
    max_tokens: Optional[int] = None
    stream: Optional[bool] = True
    user_id: Optional[str] = None
    # ElevenLabs passes custom params here when "Custom LLM extra body" is on
    elevenlabs_extra_body: Optional[dict[str, Any]] = None


# ---------------------------------------------------------------------------
# Custom LLM Server
# ---------------------------------------------------------------------------


class CustomLLMServer:
    """OpenAI-compatible ``/v1/chat/completions`` wrapping Mistral.

    The server maintains per-agent conversation histories so that each
    ElevenLabs agent can hold multi-turn conversations through Mistral.

    Room context (the shared conversation transcript) is injected into
    the system prompt so every agent "hears" what others have said.
    """

    def __init__(
        self,
        mistral_api_key: str,
        model: str = _DEFAULT_MODEL,
    ) -> None:
        self.client = Mistral(api_key=mistral_api_key)
        self.model = model
        self._histories: dict[str, list[dict[str, Any]]] = {}
        self._room_context: str = ""

    # -- Room context -------------------------------------------------------

    def set_room_context(self, context: str) -> None:
        """Update the shared room transcript that all agents see."""
        self._room_context = context

    def get_room_context(self) -> str:
        return self._room_context

    # -- History helpers ----------------------------------------------------

    def _get_history(self, agent_name: str) -> list[dict[str, Any]]:
        if agent_name not in self._histories:
            self._histories[agent_name] = []
        return self._histories[agent_name]

    @staticmethod
    def _trim(history: list[dict[str, Any]]) -> None:
        if len(history) <= _MAX_HISTORY:
            return
        if history and history[0].get("role") == "system":
            keep = [history[0]] + history[-(_MAX_HISTORY - 1) :]
            history[:] = keep
        else:
            history[:] = history[-_MAX_HISTORY:]

    # -- Core completion ----------------------------------------------------

    async def chat_completions(
        self, request: ChatCompletionRequest
    ) -> StreamingResponse:
        """Handle an OpenAI-compatible chat/completions request.

        Injects room context, routes through Mistral, streams back.
        """
        extra = request.elevenlabs_extra_body or {}
        agent_name = extra.get("agent_name", "unknown")
        model = request.model or self.model

        # Build message list ------------------------------------------------
        messages: list[dict[str, Any]] = []

        for msg in request.messages:
            m = {"role": msg.role, "content": msg.content}
            # Inject room context into the system prompt so the agent
            # "hears" everything that was said in the room.
            if msg.role == "system" and self._room_context:
                m["content"] = (
                    f"{msg.content}\n\n"
                    f"## Room conversation so far\n{self._room_context}"
                )
            messages.append(m)

        # Record in history
        history = self._get_history(agent_name)
        if not history and messages and messages[0]["role"] == "system":
            history.append(messages[0])
        if messages:
            last_user = [m for m in messages if m["role"] == "user"]
            if last_user:
                history.append(last_user[-1])
        self._trim(history)

        # Call Mistral (streaming) ------------------------------------------
        try:
            stream = await self.client.chat.stream_async(
                model=model,
                messages=messages,
                temperature=request.temperature or 0.7,
                max_tokens=request.max_tokens or 1000,
            )
        except Exception as e:
            logger.error("Mistral API error for agent %s: %s", agent_name, e)
            # Return an error in SSE format
            async def error_stream():
                err = {
                    "error": {
                        "message": f"Mistral API error: {e}",
                        "type": "server_error",
                    }
                }
                yield f"data: {json.dumps(err)}\n\n"

            return StreamingResponse(
                error_stream(), media_type="text/event-stream"
            )

        collected_text: list[str] = []

        async def event_stream():
            try:
                async for chunk in stream:
                    chunk_dict = chunk.model_dump()
                    # Collect text for history
                    delta = (
                        chunk_dict.get("data", {})
                        .get("choices", [{}])[0]
                        .get("delta", {})
                    )
                    if delta and delta.get("content"):
                        collected_text.append(delta["content"])
                    # ElevenLabs expects the data field directly
                    data = chunk_dict.get("data", chunk_dict)
                    yield f"data: {json.dumps(data)}\n\n"
                yield "data: [DONE]\n\n"

                # Record assistant reply in history
                full_text = "".join(collected_text)
                if full_text:
                    history.append({"role": "assistant", "content": full_text})
                    self._trim(history)

            except Exception as e:
                logger.error("Stream error for %s: %s", agent_name, e)
                yield f"data: {json.dumps({'error': str(e)})}\n\n"

        return StreamingResponse(
            event_stream(), media_type="text/event-stream"
        )

    # -- History management -------------------------------------------------

    def clear_history(self, agent_name: str) -> None:
        self._histories.pop(agent_name, None)

    def clear_all(self) -> None:
        self._histories.clear()
        self._room_context = ""


# ---------------------------------------------------------------------------
# FastAPI router
# ---------------------------------------------------------------------------

# Singleton — initialised lazily by ``create_llm_router()``.
_server: CustomLLMServer | None = None


def get_server() -> CustomLLMServer | None:
    """Return the shared CustomLLMServer instance (if initialised)."""
    return _server


def create_llm_router(
    mistral_api_key: str,
    model: str = _DEFAULT_MODEL,
) -> APIRouter:
    """Build a FastAPI router that serves ``/v1/chat/completions``.

    Mount this on the main app under a prefix like ``/llm``.
    """
    global _server
    _server = CustomLLMServer(mistral_api_key=mistral_api_key, model=model)

    router = APIRouter()

    @router.post("/v1/chat/completions")
    async def chat_completions(request: Request):
        body = await request.json()
        req = ChatCompletionRequest(**body)
        return await _server.chat_completions(req)

    @router.get("/health")
    async def llm_health():
        return {"status": "ok", "model": model}

    logger.info(
        "Custom LLM Server initialised (model=%s)", model
    )
    return router
