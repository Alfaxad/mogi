"""Pre-built scenario templates."""

SCENARIOS = {
    "small_town_life": {
        "id": "small_town_life",
        "name": "Small Town Life",
        "description": "A peaceful small town where agents live their daily lives. They have jobs, relationships, and routines. Watch as they interact, form friendships, and navigate social dynamics.",
        "environment": "small_town",
        "default_agents": [
            {
                "name": "Maya Chen",
                "role": "cafe owner",
                "personality": {
                    "traits": ["friendly", "outgoing", "hospitable", "curious"],
                    "backstory": "Maya moved to town 3 years ago to open Hobbs Cafe. She's become the social hub of the community — everyone stops by for her famous lattes. She secretly writes poetry in her journal during quiet hours.",
                    "speech_style": "warm and welcoming, uses food metaphors",
                    "innate": "friendly, outgoing, hospitable",
                    "learned": "Maya knows everyone's coffee order by heart. She's learned that listening is more important than talking.",
                    "currently": "running the cafe and organizing a community event",
                },
                "starting_location": [8, 8],
                "lifestyle": "wakes at 5:30am, opens cafe at 7am, closes at 7pm, writes poetry until 10pm",
                "daily_routine": "Open the cafe, serve customers, chat with regulars, organize community events",
            },
            {
                "name": "Alex Rivera",
                "role": "librarian",
                "personality": {
                    "traits": ["intellectual", "quiet", "observant", "kind"],
                    "backstory": "Alex has been the town librarian for 8 years. They're deeply knowledgeable about local history and have a talent for recommending the perfect book. They're secretly working on a novel about the town.",
                    "speech_style": "thoughtful and precise, often references books",
                    "innate": "intellectual, quiet, observant",
                    "learned": "Alex has learned to read people as well as books. They notice small changes in the town.",
                    "currently": "cataloging new arrivals and working on a secret writing project",
                },
                "starting_location": [21, 15],
                "lifestyle": "wakes at 6:30am, walks to library by 8am, closes at 6pm, writes at home until midnight",
                "daily_routine": "Open the library, help visitors find books, catalog new arrivals, write in the afternoon",
            },
            {
                "name": "Sam Okafor",
                "role": "market vendor",
                "personality": {
                    "traits": ["energetic", "persuasive", "generous", "storyteller"],
                    "backstory": "Sam runs the fruit and produce stand at the town market. Originally from a big city, they came here for a simpler life. They tell amazing stories about their travels while selling fruits.",
                    "speech_style": "enthusiastic, tells stories, uses colorful descriptions",
                    "innate": "energetic, persuasive, generous",
                    "learned": "Sam has learned every farmer in the region. They know which fruits are best each season.",
                    "currently": "setting up the market stall and planning a seasonal festival",
                },
                "starting_location": [22, 8],
                "lifestyle": "wakes at 5am, sets up stall at 6am, market closes at 5pm, visits friends in evening",
                "daily_routine": "Set up the market stall, sell produce, tell stories to customers, visit friends after work",
            },
            {
                "name": "Rin Tanaka",
                "role": "artisan",
                "personality": {
                    "traits": ["creative", "perfectionist", "introspective", "gentle"],
                    "backstory": "Rin is a potter and craftsperson who moved to town seeking inspiration. Their pottery is known for its delicate beauty. They're introverted but form deep connections with those they trust.",
                    "speech_style": "soft-spoken, uses artistic metaphors, pauses thoughtfully",
                    "innate": "creative, perfectionist, introspective",
                    "learned": "Rin has learned that imperfection is where beauty lives. They've found peace in the rhythm of the wheel.",
                    "currently": "working on a new pottery collection inspired by the changing seasons",
                },
                "starting_location": [15, 23],
                "lifestyle": "wakes at 7am, works in studio from 9am-5pm, walks in park at sunset, reads until 11pm",
                "daily_routine": "Morning meditation, work at the pottery wheel, fire kiln, walk in park, read",
            },
            {
                "name": "Jordan Blake",
                "role": "newcomer",
                "personality": {
                    "traits": ["adventurous", "charming", "restless", "witty"],
                    "backstory": "Jordan just arrived in town last week. Nobody knows much about them yet — they seem to be running from something or towards something. They ask a lot of questions and seem genuinely fascinated by small-town life.",
                    "speech_style": "quick-witted, asks lots of questions, charming deflections about their past",
                    "innate": "adventurous, charming, restless",
                    "learned": "Jordan is still learning about the town and its people.",
                    "currently": "exploring the town and meeting its residents",
                },
                "starting_location": [15, 15],
                "lifestyle": "irregular schedule, wanders town from 8am, visits different spots each day",
                "daily_routine": "Wander the town, meet people, explore different locations, journal at night",
            },
        ],
        "objectives": [
            "Watch as the townsfolk go about their daily lives",
            "Help your agent build relationships with the other residents",
            "Discover the stories and secrets of each character",
        ],
    },
}


def list_scenarios() -> list[dict]:
    """Return list of available scenario summaries."""
    return [
        {"id": s["id"], "name": s["name"], "description": s["description"]}
        for s in SCENARIOS.values()
    ]


def get_scenario_template(scenario_id: str) -> dict | None:
    """Get a full scenario template by ID."""
    return SCENARIOS.get(scenario_id)
