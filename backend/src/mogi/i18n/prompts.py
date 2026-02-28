"""Locale-aware prompt templates for cognitive cycle.

English prompts are the canonical source (from agent/prompts.py).
Japanese prompts instruct the LLM to respond in Japanese while
keeping the same JSON schema.
"""

from typing import Literal

Locale = Literal["en", "ja"]
SUPPORTED_LOCALES: list[Locale] = ["en", "ja"]

# ── Japanese prompt translations ───────────────────────────────────────

_JA_PROMPTS: dict[str, str] = {
    "system_agent": """あなたは「Mogi（模擬）」というシミュレーションにおけるAIエージェント「{name}」の認知エンジンです。

アイデンティティ:
- 名前: {name}
- 役割: {role}
- 性格特性: {traits}
- バックストーリー: {backstory}
- 現在の状態: {currently}

キャラクターとして応答してください。あなたの応答がシミュレーション内のエージェントの行動を決定します。
必ず日本語で応答し、各プロンプトで指定された有効なJSONで返してください。""",

    "daily_plan": """新しい一日の始まりです。{name}の日課計画を生成してください。

{name}のライフスタイル: {lifestyle}
{name}の現在の状態: {currently}
今日は{day}日目です。

既知の場所:
{spatial_memory}

6〜8個の大まかな活動とおおよその時間をJSON形式で生成してください。
例: {{"plan": ["7:00に起床して朝食をとる", "8:00にカフェに行って開店準備をする", ...]}}

JSONのみで応答してください。""",

    "hourly_schedule": """この活動を具体的なサブタスクに分解してください。

{name}がこれからすること: {activity}
所要時間: {duration}分
場所の選択肢: {locations}
現在時刻: {time}

サブタスクのリストを分単位の所要時間付きで生成してください。
{{"subtasks": [{{"task": "説明", "duration": 15, "location": "場所名"}}, ...]}}

JSONのみで応答してください。""",

    "decide_action": """{name}は今何をすべきですか？

現在時刻: {time}
現在地: {location}
現在の計画: {current_plan_item}
近くのエージェント: {nearby_agents}
近くのオブジェクト: {nearby_objects}
最近の記憶:
{recent_memories}
{advisor_section}

性格と現在の状況に基づいて、{name}は次に何をすべきですか？
選択肢: move_to, interact_with, talk_to, continue_current, idle

{{"action": "action_type", "target": "target_name", "description": "{name}がしていること", "emoji": "単一の絵文字", "inner_thought": "{name}が考えていること"}}

JSONのみで応答してください。""",

    "conversation": """{name}と{other_name}の会話における{name}の次のセリフを生成してください。

{name}の性格: {traits}
{name}の現在の気分: {emotion}
{name}の{other_name}に対する認識: {relationship_context}
会話のコンテキスト: {context}

これまでの対話:
{dialogue_history}

{name}は次に何と言いますか？自然で、キャラクターに忠実で、簡潔に（1〜3文）。
{{"utterance": "{name}が言うこと", "emotion": "現在の感情", "wants_to_continue": true}}

JSONのみで応答してください。""",

    "poignancy": """このイベントの重要度を1〜10で評価してください。
1 = 日常的（歯磨き、散歩）
5 = 注目に値する（興味深い会話、タスクの完了）
10 = 人生を変える（大きな発見、劇的な出来事）

イベント: {description}

{{"score": N}}

JSONのみで応答してください。""",

    "focal_point": """最近の記憶に基づいて、振り返る価値のある最も重要な3つのトピックを特定してください。

最近の記憶:
{memories}

JSONで応答してください:
{{
  "focal_points": ["トピック1", "トピック2", "トピック3"]
}}""",

    "reflection": """あなたは{name}として最近の経験を振り返っています。

焦点: {focal_point}

関連する記憶:
{related_memories}

これについてどのような洞察や気づきがありますか？あなたの性格に忠実に、思慮深く誠実に答えてください。

JSONで応答してください:
{{
  "reflection": "あなたの洞察や気づき",
  "importance": 8
}}""",

    "conversation_summary": """{agent_name}と{partner_name}の間のこの会話を要約してください:

{dialogue}

JSONで応答してください:
{{
  "gist": "会話の一文要約",
  "importance": 5
}}""",

    "advisor_integration": """あなたの人間のアドバイザーからの提案:
「{advisor_message}」

現在の状況を考慮してこのアドバイスを検討してください:
- 現在の行動: {current_action}
- 現在の目標: {current_goal}
- 性格: {traits}

このアドバイスにどう応答しますか？従いますか、部分的に従いますか、丁重にお断りしますか？
{{"response": "アドバイザーへの返答", "follow_advice": true/false, "adjusted_plan": "変更する内容（または同じ）", "inner_thought": "本音"}}

JSONのみで応答してください。""",
}

# ── English prompts (imported from agent/prompts.py keys) ──────────────
# We map the same keys to the English originals so get_prompt() works uniformly.

_EN_PROMPTS: dict[str, str] = {
    "system_agent": """You are the cognitive engine for an AI agent named {name} in a simulation called Mogi.

IDENTITY:
- Name: {name}
- Role: {role}
- Personality traits: {traits}
- Backstory: {backstory}
- Currently: {currently}

You must respond in character. Your responses drive the agent's behavior in the simulation.
Always respond with valid JSON as specified in each prompt.""",

    "daily_plan": """It is the start of a new day. Generate a daily plan for {name}.

{name}'s lifestyle: {lifestyle}
{name} is currently: {currently}
Today is Day {day}.

Known locations:
{spatial_memory}

Generate a daily plan as a JSON list of 6-8 broad activities with approximate times.
Example: {{"plan": ["Wake up and have breakfast at 7:00 AM", "Walk to the cafe and open up at 8:00 AM", ...]}}

Respond with JSON only.""",

    "hourly_schedule": """Break down this activity into specific subtasks.

{name} is going to: {activity}
Duration: {duration} minutes
Location options: {locations}
Current time: {time}

Generate a list of subtasks with durations in minutes.
{{"subtasks": [{{"task": "description", "duration": 15, "location": "place_name"}}, ...]}}

Respond with JSON only.""",

    "decide_action": """What should {name} do right now?

Current time: {time}
Current location: {location}
Current plan: {current_plan_item}
Nearby agents: {nearby_agents}
Nearby objects: {nearby_objects}
Recent memories:
{recent_memories}
{advisor_section}

Based on personality and current situation, what should {name} do next?
Options: move_to, interact_with, talk_to, continue_current, idle

{{"action": "action_type", "target": "target_name", "description": "what {name} is doing", "emoji": "single_emoji", "inner_thought": "what {name} is thinking"}}

Respond with JSON only.""",

    "conversation": """Generate {name}'s next line in a conversation with {other_name}.

{name}'s personality: {traits}
{name}'s current mood: {emotion}
{name}'s thoughts about {other_name}: {relationship_context}
Conversation context: {context}

Previous dialogue:
{dialogue_history}

What does {name} say next? Keep it natural, in character, and concise (1-3 sentences).
{{"utterance": "what {name} says", "emotion": "current_emotion", "wants_to_continue": true}}

Respond with JSON only.""",

    "poignancy": """Rate the importance of this event on a scale of 1-10.
1 = mundane (brushing teeth, walking)
5 = notable (interesting conversation, completing a task)
10 = life-changing (major revelation, dramatic event)

Event: {description}

{{"score": N}}

Respond with JSON only.""",

    "focal_point": """Based on these recent memories, identify the 3 most important topics worth reflecting on.

Recent memories:
{memories}

Respond with JSON:
{{
  "focal_points": ["topic1", "topic2", "topic3"]
}}""",

    "reflection": """You are reflecting on your recent experiences as {name}.

Focal point: {focal_point}

Related memories:
{related_memories}

What insight or realization do you have about this? Be thoughtful and genuine to your personality.

Respond with JSON:
{{
  "reflection": "your insight or realization",
  "importance": 8
}}""",

    "conversation_summary": """Summarize this conversation between {agent_name} and {partner_name}:

{dialogue}

Respond with JSON:
{{
  "gist": "one sentence summary of the conversation",
  "importance": 5
}}""",

    "advisor_integration": """Your human advisor has sent you a suggestion:
"{advisor_message}"

Consider this advice given your current situation:
- You are currently: {current_action}
- Your current goal: {current_goal}
- Your personality: {traits}

How do you respond to this advice? Do you follow it, partially follow it, or respectfully decline?
{{"response": "what you say to your advisor", "follow_advice": true/false, "adjusted_plan": "what you'll do differently (or same)", "inner_thought": "what you really think"}}

Respond with JSON only.""",
}

# ── Lookup ─────────────────────────────────────────────────────────────

_PROMPTS: dict[str, dict[str, str]] = {
    "en": _EN_PROMPTS,
    "ja": _JA_PROMPTS,
}


def get_prompt(key: str, locale: Locale = "en") -> str:
    """Return a prompt template by key and locale.

    Falls back to English if the key is missing for the requested locale.

    Args:
        key: Prompt identifier (e.g. "system_agent", "decide_action").
        locale: Language code ("en" or "ja").

    Returns:
        The prompt template string with {placeholders}.
    """
    locale_prompts = _PROMPTS.get(locale, _EN_PROMPTS)
    prompt = locale_prompts.get(key)
    if prompt is None:
        # Fallback to English
        prompt = _EN_PROMPTS.get(key, "")
    return prompt
