"""Claude / Anthropic LLM adapter."""

import json
import re

import anthropic

from mogi.llm.base import LLMAdapter, LLMResponse

_DEFAULT_MODEL = "claude-sonnet-4-20250514"


class ClaudeAdapter(LLMAdapter):
    """Adapter for the Anthropic Messages API."""

    def __init__(self, api_key: str, model: str | None = None) -> None:
        self.client = anthropic.AsyncAnthropic(api_key=api_key)
        self.model = model or _DEFAULT_MODEL

    async def generate(
        self,
        prompt: str,
        system: str = "",
        temperature: float = 0.7,
        max_tokens: int = 1000,
    ) -> LLMResponse:
        kwargs: dict = {
            "model": self.model,
            "max_tokens": max_tokens,
            "temperature": temperature,
            "messages": [{"role": "user", "content": prompt}],
        }
        if system:
            kwargs["system"] = system

        response = await self.client.messages.create(**kwargs)

        text = response.content[0].text
        usage = {
            "input_tokens": response.usage.input_tokens,
            "output_tokens": response.usage.output_tokens,
        }
        return LLMResponse(text=text, usage=usage)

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
