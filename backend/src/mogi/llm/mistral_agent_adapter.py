"""Mistral AI Agent adapter — uses the Agents Completion API when an agent_id
is configured, otherwise falls back to the standard Chat Completion API.

Each named *game agent* gets its own conversation history so that the Mistral
agent can maintain context across multiple turns within a simulation tick.
"""

import json
import re
from typing import Any

from mistralai import Mistral

from mogi.llm.base import LLMAdapter, LLMResponse

_DEFAULT_MODEL = "ministral-8b-2512"
_MAX_HISTORY = 40


class MistralAgentAdapter(LLMAdapter):
    """Adapter that can route requests through the Mistral Agents API.

    Parameters
    ----------
    api_key:
        Mistral API key.
    agent_id:
        If provided, calls go through ``client.agents.complete_async``
        which encapsulates model, system prompt and tools on the server side.
    model:
        Model name used only when *no* ``agent_id`` is set and the adapter
        falls back to ``client.chat.complete_async``.
    """

    def __init__(
        self,
        api_key: str,
        agent_id: str = "",
        model: str | None = None,
    ) -> None:
        self.client = Mistral(api_key=api_key)
        self.agent_id = agent_id
        self.model = model or _DEFAULT_MODEL
        # Per-agent conversation histories keyed by agent name.
        self._histories: dict[str, list[dict[str, Any]]] = {}

    # ------------------------------------------------------------------
    # Internal helpers
    # ------------------------------------------------------------------

    def _get_history(self, agent_name: str) -> list[dict[str, Any]]:
        """Return (and lazily create) the history list for *agent_name*."""
        if agent_name not in self._histories:
            self._histories[agent_name] = []
        return self._histories[agent_name]

    @staticmethod
    def _trim_history(history: list[dict[str, Any]]) -> None:
        """Trim *history* in-place to at most ``_MAX_HISTORY`` messages.

        If the first message is a system message it is always preserved.
        """
        if len(history) <= _MAX_HISTORY:
            return

        if history and history[0].get("role") == "system":
            # Keep system message + the most recent (_MAX_HISTORY - 1) msgs.
            keep = [history[0]] + history[-(_MAX_HISTORY - 1):]
            history[:] = keep
        else:
            history[:] = history[-_MAX_HISTORY:]

    async def _call_api(
        self,
        messages: list[dict[str, Any]],
        temperature: float = 0.7,
        max_tokens: int = 1000,
    ) -> Any:
        """Dispatch to either the Agents API or the Chat API."""
        if self.agent_id:
            return await self.client.agents.complete_async(
                agent_id=self.agent_id,
                messages=messages,
            )
        return await self.client.chat.complete_async(
            model=self.model,
            messages=messages,
            temperature=temperature,
            max_tokens=max_tokens,
        )

    @staticmethod
    def _parse_response(response: Any) -> LLMResponse:
        """Extract text and usage from a Mistral API response."""
        text = response.choices[0].message.content
        usage = {
            "input_tokens": response.usage.prompt_tokens,
            "output_tokens": response.usage.completion_tokens,
        }
        return LLMResponse(text=text, usage=usage)

    @staticmethod
    def _strip_code_fences(raw: str) -> str:
        """Remove optional markdown code fences wrapping JSON."""
        raw = re.sub(r"^```(?:json)?\s*", "", raw)
        raw = re.sub(r"\s*```$", "", raw)
        return raw

    # ------------------------------------------------------------------
    # Standard LLMAdapter interface (stateless, no history)
    # ------------------------------------------------------------------

    async def generate(
        self,
        prompt: str,
        system: str = "",
        temperature: float = 0.7,
        max_tokens: int = 1000,
    ) -> LLMResponse:
        """Stateless single-turn generation (compatible with MistralAdapter)."""
        messages: list[dict[str, Any]] = []
        if system:
            messages.append({"role": "system", "content": system})
        messages.append({"role": "user", "content": prompt})

        response = await self._call_api(
            messages=messages,
            temperature=temperature,
            max_tokens=max_tokens,
        )
        return self._parse_response(response)

    async def generate_json(
        self,
        prompt: str,
        system: str = "",
        temperature: float = 0.3,
        max_tokens: int = 1000,
    ) -> dict:
        """Stateless single-turn generation expecting a JSON response."""
        json_system = "Respond ONLY with valid JSON. No markdown, no explanation."
        if system:
            json_system = f"{system}\n\n{json_system}"

        resp = await self.generate(
            prompt=prompt,
            system=json_system,
            temperature=temperature,
            max_tokens=max_tokens,
        )

        raw = self._strip_code_fences(resp.text.strip())
        return json.loads(raw)

    # ------------------------------------------------------------------
    # Agent-aware interface (maintains per-agent conversation history)
    # ------------------------------------------------------------------

    async def generate_for_agent(
        self,
        agent_name: str,
        prompt: str,
        system: str = "",
        temperature: float = 0.7,
        max_tokens: int = 1000,
    ) -> LLMResponse:
        """Generate a response while maintaining *agent_name*'s history.

        The conversation history is automatically trimmed to the last
        ``_MAX_HISTORY`` messages (the initial system message, if any, is
        always preserved).
        """
        history = self._get_history(agent_name)

        # Inject the system message once at the start of the conversation.
        if system and (not history or history[0].get("role") != "system"):
            history.insert(0, {"role": "system", "content": system})
        elif system and history and history[0].get("role") == "system":
            # Update the system message if it changed.
            history[0]["content"] = system

        history.append({"role": "user", "content": prompt})
        self._trim_history(history)

        response = await self._call_api(
            messages=list(history),  # send a copy
            temperature=temperature,
            max_tokens=max_tokens,
        )
        llm_resp = self._parse_response(response)

        # Record the assistant reply in history for future turns.
        history.append({"role": "assistant", "content": llm_resp.text})
        self._trim_history(history)

        return llm_resp

    async def generate_json_for_agent(
        self,
        agent_name: str,
        prompt: str,
        system: str = "",
        temperature: float = 0.3,
        max_tokens: int = 1000,
    ) -> dict:
        """Agent-aware generation expecting a JSON response."""
        json_system = "Respond ONLY with valid JSON. No markdown, no explanation."
        if system:
            json_system = f"{system}\n\n{json_system}"

        resp = await self.generate_for_agent(
            agent_name=agent_name,
            prompt=prompt,
            system=json_system,
            temperature=temperature,
            max_tokens=max_tokens,
        )

        raw = self._strip_code_fences(resp.text.strip())
        return json.loads(raw)

    # ------------------------------------------------------------------
    # History management helpers
    # ------------------------------------------------------------------

    def clear_history(self, agent_name: str) -> None:
        """Drop the conversation history for a specific agent."""
        self._histories.pop(agent_name, None)

    def clear_all_histories(self) -> None:
        """Drop all conversation histories."""
        self._histories.clear()
