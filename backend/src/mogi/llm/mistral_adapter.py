"""Mistral AI LLM adapter with retry logic for transient failures."""

import asyncio
import json
import logging
import re

from mistralai import Mistral

from mogi.llm.base import LLMAdapter, LLMResponse

logger = logging.getLogger(__name__)

_DEFAULT_MODEL = "ministral-8b-2512"

# Retry configuration
_MAX_RETRIES = 3
_BASE_DELAY = 1.0  # seconds
_RETRYABLE_STATUS_CODES = {429, 500, 502, 503, 504}


class MistralAdapter(LLMAdapter):
    """Adapter for the Mistral AI Chat API with retry logic."""

    def __init__(self, api_key: str, model: str | None = None) -> None:
        self.client = Mistral(api_key=api_key)
        self.model = model or _DEFAULT_MODEL

    async def generate(
        self,
        prompt: str,
        system: str = "",
        temperature: float = 0.7,
        max_tokens: int = 1000,
    ) -> LLMResponse:
        messages: list[dict] = []
        if system:
            messages.append({"role": "system", "content": system})
        messages.append({"role": "user", "content": prompt})

        last_error: Exception | None = None
        for attempt in range(_MAX_RETRIES):
            try:
                response = await self.client.chat.complete_async(
                    model=self.model,
                    messages=messages,
                    temperature=temperature,
                    max_tokens=max_tokens,
                )

                text = response.choices[0].message.content
                usage = {
                    "input_tokens": response.usage.prompt_tokens,
                    "output_tokens": response.usage.completion_tokens,
                }
                return LLMResponse(text=text, usage=usage)

            except Exception as e:
                last_error = e
                error_str = str(e)
                # Check if this is a retryable error (502, 503, 429, etc.)
                is_retryable = any(
                    str(code) in error_str for code in _RETRYABLE_STATUS_CODES
                )
                if is_retryable and attempt < _MAX_RETRIES - 1:
                    delay = _BASE_DELAY * (2 ** attempt)
                    logger.warning(
                        "Mistral API error (attempt %d/%d), retrying in %.1fs: %s",
                        attempt + 1, _MAX_RETRIES, delay, error_str[:120],
                    )
                    await asyncio.sleep(delay)
                else:
                    raise

        raise last_error  # type: ignore[misc]

    async def generate_json(
        self,
        prompt: str,
        system: str = "",
        temperature: float = 0.3,
        max_tokens: int = 1000,
    ) -> dict:
        json_system = "Respond ONLY with valid JSON. No markdown, no explanation."
        if system:
            json_system = f"{system}\n\n{json_system}"

        resp = await self.generate(
            prompt=prompt,
            system=json_system,
            temperature=temperature,
            max_tokens=max_tokens,
        )

        raw = resp.text.strip()
        # Strip optional markdown code fences
        raw = re.sub(r"^```(?:json)?\s*", "", raw)
        raw = re.sub(r"\s*```$", "", raw)
        return json.loads(raw)


class MistralEmbeddingService:
    """Thin wrapper around the Mistral Embeddings API."""

    def __init__(self, api_key: str, model: str = "mistral-embed") -> None:
        self.client = Mistral(api_key=api_key)
        self.model = model

    async def embed(self, texts: list[str]) -> list[list[float]]:
        """Return embedding vectors for the given texts."""
        response = await self.client.embeddings.create_async(
            model=self.model,
            inputs=texts,
        )
        return [r.embedding for r in response.data]
