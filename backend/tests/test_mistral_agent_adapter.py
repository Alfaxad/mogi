"""Tests for the Mistral Agent adapter, agent tools, and related config."""

import pytest

from mogi.llm.base import LLMAdapter, create_adapter
from mogi.llm.mistral_agent_adapter import MistralAgentAdapter, _MAX_HISTORY
from mogi.llm.agent_tools import AGENT_TOOLS, parse_tool_call
from mogi.config import LLMConfig


# ── Adapter creation and config ─────────────────────────────────────────


def test_adapter_creation_defaults():
    adapter = MistralAgentAdapter(api_key="test-key")
    assert adapter.agent_id == ""
    assert adapter.model == "mistral-small-latest"
    assert adapter._histories == {}


def test_adapter_creation_with_agent_id():
    adapter = MistralAgentAdapter(api_key="test-key", agent_id="ag:abc123")
    assert adapter.agent_id == "ag:abc123"


def test_adapter_creation_with_custom_model():
    adapter = MistralAgentAdapter(
        api_key="test-key", model="mistral-large-latest"
    )
    assert adapter.model == "mistral-large-latest"


def test_adapter_creation_model_none_uses_default():
    adapter = MistralAgentAdapter(api_key="test-key", model=None)
    assert adapter.model == "mistral-small-latest"


def test_adapter_is_llm_adapter():
    adapter = MistralAgentAdapter(api_key="test-key")
    assert isinstance(adapter, LLMAdapter)


# ── History management ──────────────────────────────────────────────────


def test_get_history_creates_empty_list():
    adapter = MistralAgentAdapter(api_key="test-key")
    history = adapter._get_history("alice")
    assert history == []
    assert "alice" in adapter._histories


def test_get_history_returns_same_list():
    adapter = MistralAgentAdapter(api_key="test-key")
    h1 = adapter._get_history("bob")
    h1.append({"role": "user", "content": "hi"})
    h2 = adapter._get_history("bob")
    assert h2 is h1
    assert len(h2) == 1


def test_get_history_separate_per_agent():
    adapter = MistralAgentAdapter(api_key="test-key")
    adapter._get_history("alice").append({"role": "user", "content": "a"})
    adapter._get_history("bob").append({"role": "user", "content": "b"})
    assert len(adapter._histories["alice"]) == 1
    assert len(adapter._histories["bob"]) == 1
    assert adapter._histories["alice"][0]["content"] == "a"
    assert adapter._histories["bob"][0]["content"] == "b"


def test_clear_history_removes_agent():
    adapter = MistralAgentAdapter(api_key="test-key")
    adapter._get_history("alice").append({"role": "user", "content": "hi"})
    adapter.clear_history("alice")
    assert "alice" not in adapter._histories


def test_clear_history_nonexistent_agent_no_error():
    adapter = MistralAgentAdapter(api_key="test-key")
    adapter.clear_history("nobody")  # should not raise


def test_clear_all_histories():
    adapter = MistralAgentAdapter(api_key="test-key")
    adapter._get_history("alice").append({"role": "user", "content": "a"})
    adapter._get_history("bob").append({"role": "user", "content": "b"})
    adapter.clear_all_histories()
    assert adapter._histories == {}


# ── _trim_history edge cases ────────────────────────────────────────────


def test_trim_history_empty():
    history = []
    MistralAgentAdapter._trim_history(history)
    assert history == []


def test_trim_history_under_limit():
    history = [{"role": "user", "content": str(i)} for i in range(10)]
    MistralAgentAdapter._trim_history(history)
    assert len(history) == 10


def test_trim_history_at_limit():
    history = [{"role": "user", "content": str(i)} for i in range(_MAX_HISTORY)]
    MistralAgentAdapter._trim_history(history)
    assert len(history) == _MAX_HISTORY


def test_trim_history_over_limit_no_system():
    n = _MAX_HISTORY + 20
    history = [{"role": "user", "content": str(i)} for i in range(n)]
    original_last = history[-1]
    MistralAgentAdapter._trim_history(history)
    assert len(history) == _MAX_HISTORY
    # Should keep the last _MAX_HISTORY messages
    assert history[-1] == original_last
    # First message should be what was at index (n - _MAX_HISTORY)
    assert history[0]["content"] == str(n - _MAX_HISTORY)


def test_trim_history_over_limit_with_system():
    system_msg = {"role": "system", "content": "You are a helpful agent."}
    n = _MAX_HISTORY + 20
    history = [system_msg] + [
        {"role": "user", "content": str(i)} for i in range(n)
    ]
    original_last = history[-1]
    MistralAgentAdapter._trim_history(history)
    assert len(history) == _MAX_HISTORY
    # System message must be preserved at position 0
    assert history[0]["role"] == "system"
    assert history[0]["content"] == "You are a helpful agent."
    # Last message must be preserved
    assert history[-1] == original_last
    # The remaining messages should be the last (_MAX_HISTORY - 1)
    assert len(history) == _MAX_HISTORY


def test_trim_history_modifies_in_place():
    history = [{"role": "user", "content": str(i)} for i in range(50)]
    ref = history
    MistralAgentAdapter._trim_history(history)
    assert ref is history
    assert len(ref) == _MAX_HISTORY


# ── Factory integration ─────────────────────────────────────────────────


def test_create_adapter_mistral_agent():
    adapter = create_adapter("mistral_agent", api_key="test-key")
    assert isinstance(adapter, MistralAgentAdapter)


def test_create_adapter_mistral_agent_with_model():
    adapter = create_adapter(
        "mistral_agent", api_key="test-key", model="mistral-large-latest"
    )
    assert isinstance(adapter, MistralAgentAdapter)
    assert adapter.model == "mistral-large-latest"


# ── Agent tools ─────────────────────────────────────────────────────────


def test_agent_tools_count():
    assert len(AGENT_TOOLS) == 5


def test_agent_tools_names():
    names = [tool["function"]["name"] for tool in AGENT_TOOLS]
    assert names == ["move_to", "talk_to", "use_object", "idle", "express"]


def test_agent_tools_are_function_type():
    for tool in AGENT_TOOLS:
        assert tool["type"] == "function"
        assert "function" in tool
        assert "name" in tool["function"]
        assert "description" in tool["function"]
        assert "parameters" in tool["function"]


def test_parse_tool_call_string_args():
    class MockToolCall:
        class function:
            name = "move_to"
            arguments = '{"target": "park", "reason": "taking a walk"}'

    result = parse_tool_call(MockToolCall())
    assert result == {
        "action": "move_to",
        "target": "park",
        "reason": "taking a walk",
    }


def test_parse_tool_call_dict_args():
    class MockToolCall:
        class function:
            name = "talk_to"
            arguments = {"target": "alice", "topic": "weather"}

    result = parse_tool_call(MockToolCall())
    assert result == {
        "action": "talk_to",
        "target": "alice",
        "topic": "weather",
    }


def test_parse_tool_call_empty_string_args():
    class MockToolCall:
        class function:
            name = "idle"
            arguments = ""

    result = parse_tool_call(MockToolCall())
    assert result == {"action": "idle"}


def test_parse_tool_call_none_args():
    class MockToolCall:
        class function:
            name = "idle"
            arguments = None

    result = parse_tool_call(MockToolCall())
    assert result == {"action": "idle"}


def test_parse_tool_call_express():
    class MockToolCall:
        class function:
            name = "express"
            arguments = '{"emotion": "happy", "description": "smiles brightly"}'

    result = parse_tool_call(MockToolCall())
    assert result["action"] == "express"
    assert result["emotion"] == "happy"
    assert result["description"] == "smiles brightly"


# ── LLMConfig fields ───────────────────────────────────────────────────


def test_llm_config_has_mistral_agent_id():
    cfg = LLMConfig()
    assert hasattr(cfg, "mistral_agent_id")
    assert cfg.mistral_agent_id == ""


def test_llm_config_has_use_agent_api():
    cfg = LLMConfig()
    assert hasattr(cfg, "use_agent_api")
    assert cfg.use_agent_api is False


def test_llm_config_has_gamemaster_agent_id():
    cfg = LLMConfig()
    assert hasattr(cfg, "gamemaster_agent_id")
    assert cfg.gamemaster_agent_id == ""


def test_llm_config_custom_values():
    cfg = LLMConfig(
        mistral_agent_id="ag:test",
        use_agent_api=True,
        gamemaster_agent_id="ag:gm",
    )
    assert cfg.mistral_agent_id == "ag:test"
    assert cfg.use_agent_api is True
    assert cfg.gamemaster_agent_id == "ag:gm"
