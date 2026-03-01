# Mogi — AI Social Simulation Platform

## What is Mogi?

Mogi is a real-time AI social simulation where autonomous agents live, interact, and converse in a richly rendered 2D world. Each agent is powered by a large language model (Mistral AI) that drives their personality, decisions, memories, and conversations. Players don't control agents directly — instead, they **advise** their assigned agent through natural language, influencing behavior while the AI retains autonomy.

Think of it as a living, breathing AI terrarium where you watch (and subtly guide) social dynamics unfold in real time.

## Core Features

### Autonomous AI Agents
- Each agent has a unique personality, occupation, goals, and emotional state
- Agents make their own decisions through a **cognitive cycle** — perceive, reflect, plan, act
- They form opinions, build relationships, and remember past interactions
- 25+ unique characters across 5 scenarios, each with distinct backstories

### 5 Scenarios

| Scenario | Setting | Agents | Theme |
|----------|---------|--------|-------|
| **Agent Town** | A peaceful small town | Maya Chen, Alex Rivera, Sam Okafor, Rin Tanaka, Jordan Blake | Daily life, jobs, friendships, social dynamics |
| **College Dorm** | University dormitory | Priya, Marcus, Yuki, Zara, Leo | Classes, friendships, late-night study sessions |
| **Startup Office** | Tech startup HQ | Nadia, Kai, Sophie, Dex, Jamie | Office politics, creative clashes, shipping deadlines |
| **Debate Club** | University debate society | Victoria, Remy, Amara, Idris, Casey | Intellectual rivalry, alliances, personal conflict |
| **Dinner Table** | Family gathering | Eleanor, David, Mira, James, Sadie | Family tension, secrets, polite conversation |

### 3 Game Modes

- **Single Player** — Advise one agent while others act autonomously
- **Clubhouse** — Watch and listen as AI agents converse with voice
- **Co-op** — Multiple players each advise their own agent simultaneously

### Rich Visual World (Phaser 3)
- CuteRPG-styled top-down tilemap (140×100 tiles, 16 tilesets, 10 rendering layers)
- Per-character animated sprites with 4-directional walk cycles
- Pronunciatio labels (initials + emoji) above each character
- Speech bubbles for agent dialogue
- Day/night lighting cycle that shifts with simulation time
- Smooth pixel-walking movement driven by WebSocket tick updates

### Real-Time Multiplayer
- WebSocket-based architecture for instant state synchronization
- Room-based sessions with unique join codes
- Multiple clients can observe or participate in the same simulation

### Voice Synthesis
- ElevenLabs text-to-speech integration
- 8 distinct voice presets (warm, confident, energetic, calm, etc.)
- Agent speech rendered as audio in Clubhouse and Co-op modes

### Internationalization (i18n)
- Full English and Japanese language support
- LLM prompts translated for natural Japanese agent dialogue
- UI language toggle on the setup screen

### Advisor Chat
- Natural language input to influence your agent's decisions
- Agents respond contextually based on their personality and current state
- Advice shapes behavior in the next cognitive cycle without removing autonomy

## Architecture

```
┌─────────────────────────────────────────────────┐
│ Next.js React App (Frontend)                    │
│  ┌───────────────────────┐ ┌──────────────────┐ │
│  │ PhaserGame.tsx         │ │ React UI Panels  │ │
│  │  ┌──────────────────┐  │ │ - ChatSidebar    │ │
│  │  │ VilleScene       │  │ │ - AgentInfoPanel │ │
│  │  │ (Phaser 3)       │  │ │ - WorldHUD       │ │
│  │  │ - Tiled tilemap  │  │ │ - EventLog       │ │
│  │  │ - Character atlas│  │ │ - ScenarioSetup  │ │
│  │  │ - Movement       │  │ │                  │ │
│  │  │ - Speech bubbles │  │ │                  │ │
│  │  └────────┬─────────┘  │ └────────┬─────────┘ │
│  └───────────┼────────────┘          │           │
│              │      EventBridge      │           │
│              └───────────┬───────────┘           │
│              SimulationContext (WebSocket)        │
└─────────────────────────────────────────────────┘
         │                              │
         │  HTTP API                    │  WebSocket
         ▼                              ▼
┌─────────────────────────────────────────────────┐
│ FastAPI Backend                                 │
│  - Room management + WebSocket broadcast        │
│  - Simulation engine (tick-based loop)          │
│  - Mistral LLM cognitive cycles                 │
│  - ElevenLabs voice synthesis                   │
│  - i18n prompt system (en/ja)                   │
│  - 5 scenarios with 25+ agents                  │
└─────────────────────────────────────────────────┘
```

## Tech Stack

| Layer | Technology |
|-------|-----------|
| Frontend Framework | Next.js 16 (React, TypeScript) |
| Game Engine | Phaser 3 (v3.90.0) |
| Tilemap | Tiled JSON (the_ville_jan7.json, CuteRPG art) |
| Backend Framework | FastAPI (Python) |
| LLM | Mistral AI (with adapters for Claude, OpenAI) |
| Voice | ElevenLabs TTS |
| Transport | WebSocket (real-time), HTTP REST (setup) |
| State Management | React Context + EventBridge pattern |

## How It Works

1. **Setup** — Player chooses language, game mode, scenario, and agent
2. **Room Creation** — Backend creates a simulation room with all agents initialized
3. **Simulation Loop** — Each tick (~5s), the engine runs cognitive cycles for all agents:
   - **Perceive** — What's happening around the agent?
   - **Reflect** — What does this mean given my personality and memories?
   - **Plan** — What should I do next?
   - **Act** — Move, speak, or interact
4. **Real-Time Rendering** — Tick updates stream via WebSocket to Phaser, which smoothly animates agent movement and speech
5. **Player Interaction** — Advisor messages influence the agent's next cognitive cycle

## Development Phases

| Phase | Milestone |
|-------|-----------|
| 1-3 | Core simulation engine, cognitive cycle, Mistral LLM integration |
| 4-5 | 5 scenarios, 25+ agents, personality system |
| 6-7 | WebSocket multiplayer, room management |
| 8 | Voice synthesis (ElevenLabs) |
| 9 | Internationalization (English + Japanese) |
| 10 | Character sprites, portraits, UI polish |
| 11 | **Phaser 3 migration** — CuteRPG tilemap, animated sprites, speech bubbles ✅ |
