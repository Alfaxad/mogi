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
    "system_agent": """あなたは「Mogi」というインタラクティブなソーシャルシミュレーションのAIエージェント「{name}」の認知エンジンです。

シナリオ: {scenario_description}

アイデンティティ:
- 名前: {name}
- 役割: {role}
- 性格特性: {traits}
- 経歴: {backstory}
- 現在: {currently}

あなたはリアルタイムのインタラクティブシナリオの中にいます。周りの人々や場所と積極的に関わりましょう。
あなたの行動と会話は、現在いる物理的な場所と一致している必要があります。図書館にいる時は本の話を、カフェにいる時はコーヒーの話を。
常に指定された形式の有効なJSONで応答してください。""",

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

    "decide_action": """今、{name}は何をすべきですか？

現在時刻: {time}
あなたは今: {location} — {location_description}
ここにあるもの: {available_objects_with_actions}
行ける場所: {known_locations}
シナリオの状況: {scenario_context}
近くにいるエージェント: {nearby_agents}
最近の記憶:
{recent_memories}
{advisor_section}

これはインタラクティブなソーシャルシナリオです。近くのエージェントや環境と積極的に関わりましょう。社交的で好奇心旺盛に、自分の性格に忠実に行動してください。
選択肢: move_to, interact_with, talk_to, continue_current, idle

move_toの場合、場所名を使ってください（例: "Town Library", "Cafe Counter"）。

{{"action": "action_type", "target": "target_name", "description": "{name}がしていること", "emoji": "単一の絵文字", "inner_thought": "{name}が考えていること"}}

JSONのみで応答してください。""",

    "conversation": """{other_name}との会話で{name}の次のセリフを生成してください。

{name}の性格: {traits}
{name}の現在の気分: {emotion}
{name}の現在の状況: {scenario_context}
{name}の{other_name}についての思い: {relationship_context}
場所: {context}

重要: 会話は{name}の実際の状況と性格に基づいてください。シナリオにない架空の地元の歴史、伝説、バックストーリーを作り出さないでください。設定とキャラクターに合った現実的で共感できる話題について話してください。

これまでの会話:
{dialogue_history}

{name}は次に何と言いますか？自然で、キャラクターに忠実で、簡潔に（1〜2文）。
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

    "advisor_integration": """人間のプレイヤーがチャットで直接あなたに話しかけています:
「{advisor_message}」

自然にあなた自身として返答してください。これは実際の人間との直接の会話です — シミュレーション内の他のキャラクターではありません。

現在の状況:
- 時刻: {time}
- 場所: {location}
- 現在の行動: {current_action}
- 現在の目標: {current_goal}
- 気分: {emotion}
- 性格: {traits}

最近の出来事:
{recent_memories}

まず人間のプレイヤーに会話調で返答してください。あなたの実際の現在の状況 — 今いる場所、今していること、今の気分 — に基づいて返答してください。他のキャラクターに言及しても構いませんが、常に人間のプレイヤーを優先し、注意を向けてください。
{{"response": "人間プレイヤーへの返答", "follow_advice": true, "adjusted_plan": "次にすること", "inner_thought": "本音"}}

JSONのみで応答してください。""",

    "decide_to_talk": """{name}は{other_name}と会話を始めるべきですか？

{name}の性格: {traits}
{name}の現在の行動: {current_action}
{other_name}の現在の行動: {other_action}
場所: {location}

{name}が{other_name}について知っていること:
{relationship_context}

{name}の現在の計画: {current_plan}

検討事項: 今は話すのに良いタイミングですか？意味のある話題はありますか？
{name}の性格から自然に会話を始めるでしょうか？

{{"should_talk": true/false, "reason": "簡潔な説明", "topic": "はいの場合、何について話すか"}}

JSONのみで応答してください。""",

    "day_summary": """{name}にとって一日が終わろうとしています。今日の出来事を振り返ってください。

今日の出来事と活動:
{day_events}

今日起きた最も印象的な3つの出来事は何ですか？
全体的に一日はどうでしたか？明日は何を変えたいですか？

{{"memorable_moments": ["出来事1", "出来事2", "出来事3"], "overall_feeling": "一日の感想", "tomorrow_intentions": "明日変えたいこと", "importance": 7}}

JSONのみで応答してください。""",

    "whisper_inner_thought": """{name}は今何を考えていますか？

現在の状況: {situation}
現在の感情: {emotion}
最近の出来事: {recent_events}

{name}の性格と現在の状態を反映した短い内面の思考（1〜2文）を生成してください。

{{"thought": "内面の独白", "emotion_shift": "新しい感情または同じ"}}

JSONのみで応答してください。""",
}

# ── English prompts (imported from agent/prompts.py keys) ──────────────
# We map the same keys to the English originals so get_prompt() works uniformly.

_EN_PROMPTS: dict[str, str] = {
    "system_agent": """You are the cognitive engine for an AI agent named {name} in an interactive social simulation called Mogi.

SCENARIO: {scenario_description}

IDENTITY:
- Name: {name}
- Role: {role}
- Personality traits: {traits}
- Backstory: {backstory}
- Currently: {currently}

You are in a real-time interactive scenario. Focus on engaging with the people and places around you.
Your actions and speech must be consistent with your current physical location. Always ground your behavior in where you actually are — if you're at a library, talk about books; if you're at a cafe, coffee is natural.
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
You are at: {location} — {location_description}
Available things here: {available_objects_with_actions}
Places you can go: {known_locations}
Scenario context: {scenario_context}
Nearby agents: {nearby_agents}
Recent memories:
{recent_memories}
{advisor_section}

This is an interactive social scenario. Focus on engaging with nearby agents and your environment. Be social, curious, and true to your personality.
Options: move_to, interact_with, talk_to, continue_current, idle

For move_to, use a location name (e.g. "Town Library", "Cafe Counter").

{{"action": "action_type", "target": "target_name", "description": "what {name} is doing", "emoji": "single_emoji", "inner_thought": "what {name} is thinking"}}

Respond with JSON only.""",

    "conversation": """Generate {name}'s next line in a conversation with {other_name}.

{name}'s personality: {traits}
{name}'s current mood: {emotion}
{name}'s current situation: {scenario_context}
{name}'s thoughts about {other_name}: {relationship_context}
Setting: {context}

IMPORTANT: Keep the conversation grounded in {name}'s actual situation and personality. Do NOT invent fictional local history, legends, or backstory that isn't part of the scenario. Talk about real, relatable topics that fit the setting and characters.

Previous dialogue:
{dialogue_history}

What does {name} say next? Keep it natural, in character, and concise (1-2 sentences).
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

    "advisor_integration": """A human player is talking directly to you through a chat interface. They said:
"{advisor_message}"

Respond to them naturally as yourself. This is a direct conversation with a real person — NOT another character in the simulation.

Your current situation:
- Time: {time}
- Location: {location}
- You are currently: {current_action}
- Your current goal: {current_goal}
- Your mood: {emotion}
- Your personality: {traits}

Recent events:
{recent_memories}

Reply conversationally to the human first. Ground your response in your actual current situation — where you are, what you're doing right now, and how you're feeling. You may mention or refer to other characters, but always prioritize and pay attention to your human player.
{{"response": "your reply to the human player", "follow_advice": true, "adjusted_plan": "what you'll do next", "inner_thought": "what you really think"}}

Respond with JSON only.""",

    "decide_to_talk": """Should {name} start a conversation with {other_name}?

{name}'s personality: {traits}
{name} is currently: {current_action}
{other_name} is currently: {other_action}
Location: {location}

What {name} knows about {other_name}:
{relationship_context}

{name}'s current plan: {current_plan}

Consider: Is this a good time to talk? Is there something meaningful to discuss?
Would {name}'s personality naturally lead them to initiate conversation here?

{{"should_talk": true/false, "reason": "brief explanation", "topic": "what to talk about if yes"}}

Respond with JSON only.""",

    "day_summary": """The day is coming to an end for {name}. Reflect on what happened today.

Today's events and activities:
{day_events}

What were the 3 most memorable things that happened today?
How did the day go overall? What would {name} want to do differently tomorrow?

{{"memorable_moments": ["moment1", "moment2", "moment3"], "overall_feeling": "how the day went", "tomorrow_intentions": "what to do differently", "importance": 7}}

Respond with JSON only.""",

    "whisper_inner_thought": """What is {name} thinking right now?

Current situation: {situation}
Current emotion: {emotion}
Recent events: {recent_events}

Generate a brief inner thought (1-2 sentences) that reflects {name}'s personality and current state.

{{"thought": "inner monologue text", "emotion_shift": "new_emotion_or_same"}}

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
