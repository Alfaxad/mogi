"""Tests for the provider-agnostic LLM adapter layer."""

import pytest

from mogi.llm.base import LLMAdapter, LLMResponse, create_adapter


# ── LLMResponse model tests ──────────────────────────────────────────────


def test_llm_response_model():
    resp = LLMResponse(
        text="Hello world", usage={"input_tokens": 10, "output_tokens": 5}
    )
    assert resp.text == "Hello world"
    assert resp.usage["input_tokens"] == 10


def test_llm_response_defaults():
    resp = LLMResponse(text="bare")
    assert resp.text == "bare"
    assert resp.usage == {}


# ── LLMAdapter abstract-class tests ─────────────────────────────────────


def test_llm_adapter_is_abstract():
    with pytest.raises(TypeError):
        LLMAdapter()


# ── Factory function tests ───────────────────────────────────────────────


def test_create_adapter_claude():
    adapter = create_adapter("claude", api_key="test-key")
    from mogi.llm.claude_adapter import ClaudeAdapter

    assert isinstance(adapter, ClaudeAdapter)


def test_create_adapter_anthropic_alias():
    adapter = create_adapter("anthropic", api_key="test-key")
    from mogi.llm.claude_adapter import ClaudeAdapter

    assert isinstance(adapter, ClaudeAdapter)


def test_create_adapter_openai():
    adapter = create_adapter("openai", api_key="test-key")
    from mogi.llm.openai_adapter import OpenAIAdapter

    assert isinstance(adapter, OpenAIAdapter)


def test_create_adapter_custom_model():
    adapter = create_adapter("claude", api_key="test-key", model="claude-opus-4-20250514")
    assert adapter.model == "claude-opus-4-20250514"


def test_create_adapter_unknown_provider():
    with pytest.raises(ValueError, match="Unknown LLM provider"):
        create_adapter("gemini", api_key="test-key")
