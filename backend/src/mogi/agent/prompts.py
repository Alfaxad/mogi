"""LLM prompt templates for agent cognition."""

SYSTEM_AGENT = """You are the cognitive engine for an AI agent named {name} in a simulation called Mogi.

IDENTITY:
- Name: {name}
- Role: {role}
- Personality traits: {traits}
- Backstory: {backstory}
- Currently: {currently}

You must respond in character. Your responses drive the agent's behavior in the simulation.
Always respond with valid JSON as specified in each prompt."""


DAILY_PLAN_PROMPT = """It is the start of a new day. Generate a daily plan for {name}.

{name}'s lifestyle: {lifestyle}
{name} is currently: {currently}
Today is Day {day}.

Known locations:
{spatial_memory}

Generate a daily plan as a JSON list of 6-8 broad activities with approximate times.
Example: {{"plan": ["Wake up and have breakfast at 7:00 AM", "Walk to the cafe and open up at 8:00 AM", ...]}}

Respond with JSON only."""


HOURLY_SCHEDULE_PROMPT = """Break down this activity into specific subtasks.

{name} is going to: {activity}
Duration: {duration} minutes
Location options: {locations}
Current time: {time}

Generate a list of subtasks with durations in minutes.
{{"subtasks": [{{"task": "description", "duration": 15, "location": "place_name"}}, ...]}}

Respond with JSON only."""


DECIDE_ACTION_PROMPT = """What should {name} do right now?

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

Respond with JSON only."""


CONVERSATION_PROMPT = """Generate {name}'s next line in a conversation with {other_name}.

{name}'s personality: {traits}
{name}'s current mood: {emotion}
{name}'s thoughts about {other_name}: {relationship_context}
Conversation context: {context}

Previous dialogue:
{dialogue_history}

What does {name} say next? Keep it natural, in character, and concise (1-3 sentences).
{{"utterance": "what {name} says", "emotion": "current_emotion", "wants_to_continue": true}}

Respond with JSON only."""


POIGNANCY_PROMPT = """Rate the importance of this event on a scale of 1-10.
1 = mundane (brushing teeth, walking)
5 = notable (interesting conversation, completing a task)
10 = life-changing (major revelation, dramatic event)

Event: {description}

{{"score": N}}

Respond with JSON only."""


FOCAL_POINT_PROMPT = """Based on these recent memories, identify the 3 most important topics worth reflecting on.

Recent memories:
{memories}

Respond with JSON:
{{
  "focal_points": ["topic1", "topic2", "topic3"]
}}"""

REFLECTION_PROMPT = """You are reflecting on your recent experiences as {name}.

Focal point: {focal_point}

Related memories:
{related_memories}

What insight or realization do you have about this? Be thoughtful and genuine to your personality.

Respond with JSON:
{{
  "reflection": "your insight or realization",
  "importance": 8
}}"""

CONVERSATION_SUMMARY_PROMPT = """Summarize this conversation between {agent_name} and {partner_name}:

{dialogue}

Respond with JSON:
{{
  "gist": "one sentence summary of the conversation",
  "importance": 5
}}"""


ADVISOR_INTEGRATION_PROMPT = """Your human advisor has sent you a suggestion:
"{advisor_message}"

Consider this advice given your current situation:
- You are currently: {current_action}
- Your current goal: {current_goal}
- Your personality: {traits}

How do you respond to this advice? Do you follow it, partially follow it, or respectfully decline?
{{"response": "what you say to your advisor", "follow_advice": true/false, "adjusted_plan": "what you'll do differently (or same)", "inner_thought": "what you really think"}}

Respond with JSON only."""
