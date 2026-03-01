"""Structured tool schemas for Mistral function-calling agents.

These definitions can be attached to a Mistral agent via the console or
passed directly in API requests.  The companion ``parse_tool_call`` helper
converts a raw Mistral tool-call response object into the action-dict format
consumed by the cognitive cycle.
"""

from __future__ import annotations

import json
from typing import Any

# -----------------------------------------------------------------------
# Tool schemas (Mistral function-calling format)
# -----------------------------------------------------------------------

AGENT_TOOLS: list[dict[str, Any]] = [
    {
        "type": "function",
        "function": {
            "name": "move_to",
            "description": "Move to a specific location or object in the world.",
            "parameters": {
                "type": "object",
                "properties": {
                    "target": {
                        "type": "string",
                        "description": "Name of the location or object to move to.",
                    },
                    "reason": {
                        "type": "string",
                        "description": "Why the agent wants to move there.",
                    },
                },
                "required": ["target"],
            },
        },
    },
    {
        "type": "function",
        "function": {
            "name": "talk_to",
            "description": "Initiate or continue a conversation with another agent.",
            "parameters": {
                "type": "object",
                "properties": {
                    "target": {
                        "type": "string",
                        "description": "Name of the agent to talk to.",
                    },
                    "topic": {
                        "type": "string",
                        "description": "What the agent wants to talk about.",
                    },
                },
                "required": ["target"],
            },
        },
    },
    {
        "type": "function",
        "function": {
            "name": "use_object",
            "description": "Interact with an object in the world.",
            "parameters": {
                "type": "object",
                "properties": {
                    "object_name": {
                        "type": "string",
                        "description": "Name of the object to interact with.",
                    },
                    "action": {
                        "type": "string",
                        "description": "The action to perform on the object (e.g. 'pick up', 'open', 'sit on').",
                    },
                },
                "required": ["object_name"],
            },
        },
    },
    {
        "type": "function",
        "function": {
            "name": "idle",
            "description": "Remain in the current location without performing a visible action.",
            "parameters": {
                "type": "object",
                "properties": {
                    "thought": {
                        "type": "string",
                        "description": "The agent's internal thought while idling.",
                    },
                },
                "required": [],
            },
        },
    },
    {
        "type": "function",
        "function": {
            "name": "express",
            "description": "Express an emotion or visible reaction.",
            "parameters": {
                "type": "object",
                "properties": {
                    "emotion": {
                        "type": "string",
                        "description": "The emotion to express (e.g. 'happy', 'sad', 'surprised', 'angry').",
                    },
                    "description": {
                        "type": "string",
                        "description": "A short narrative description of the expression or gesture.",
                    },
                },
                "required": ["emotion"],
            },
        },
    },
]


# -----------------------------------------------------------------------
# Helper to translate Mistral tool calls into cognitive-cycle action dicts
# -----------------------------------------------------------------------

def parse_tool_call(tool_call: Any) -> dict[str, Any]:
    """Convert a Mistral tool-call object into an action dict.

    The returned dict always contains an ``"action"`` key set to the
    function name, plus all arguments from the tool call merged in.

    Parameters
    ----------
    tool_call:
        A single tool-call entry from
        ``response.choices[0].message.tool_calls``.  Expected to expose
        ``.function.name`` and ``.function.arguments`` (the latter being
        either a JSON string or an already-parsed dict).

    Returns
    -------
    dict
        Example::

            {"action": "move_to", "target": "park", "reason": "taking a walk"}
    """
    name: str = tool_call.function.name
    raw_args = tool_call.function.arguments

    if isinstance(raw_args, str):
        args: dict[str, Any] = json.loads(raw_args) if raw_args else {}
    elif isinstance(raw_args, dict):
        args = raw_args
    else:
        args = {}

    return {"action": name, **args}
