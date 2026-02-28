"""LLM adapter base interface — provider-agnostic."""

from abc import ABC, abstractmethod

from pydantic import BaseModel


class LLMResponse(BaseModel):
    """Standardised response from any LLM provider."""

    text: str
    usage: dict = {}


class LLMAdapter(ABC):
    """Abstract base class every LLM provider adapter must implement."""

    @abstractmethod
    async def generate(
        self,
        prompt: str,
        system: str = "",
        temperature: float = 0.7,
        max_tokens: int = 1000,
    ) -> LLMResponse: ...

    @abstractmethod
    async def generate_json(
        self,
        prompt: str,
        system: str = "",
        temperature: float = 0.3,
        max_tokens: int = 1000,
    ) -> dict: ...


def create_adapter(
    provider: str, api_key: str, model: str | None = None
) -> LLMAdapter:
    """Factory function.

    provider='claude'/'anthropic' -> ClaudeAdapter
    provider='openai'             -> OpenAIAdapter
    provider='mistral'            -> MistralAdapter
    """
    provider = provider.lower().strip()

    if provider in ("claude", "anthropic"):
        from mogi.llm.claude_adapter import ClaudeAdapter

        return ClaudeAdapter(api_key=api_key, model=model)

    if provider == "openai":
        from mogi.llm.openai_adapter import OpenAIAdapter

        return OpenAIAdapter(api_key=api_key, model=model)

    if provider == "mistral":
        from mogi.llm.mistral_adapter import MistralAdapter

        return MistralAdapter(api_key=api_key, model=model)

    raise ValueError(
        f"Unknown LLM provider: '{provider}'. "
        "Supported providers: 'claude', 'anthropic', 'openai', 'mistral'."
    )
