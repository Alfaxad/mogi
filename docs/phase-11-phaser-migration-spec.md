# Phase 11: Phaser 3 Migration — Specification & Progress

## Goal

Replace the custom buggy isometric canvas renderer with **Phaser 3 + Tiled tilemaps** from the generative_agents reference project. The result: a visually rich, CuteRPG-styled top-down world rendered by Phaser 3, embedded in the existing Next.js React app, with all Mogi-specific features preserved (WebSocket multiplayer, advisor chat, i18n, LLM backend).

## Architecture

```
┌─────────────────────────────────────────────────┐
│ Next.js React App (port 3001)                   │
│  ┌───────────────────────┐ ┌──────────────────┐ │
│  │ PhaserGame.tsx         │ │ React UI Panels  │ │
│  │  ┌──────────────────┐  │ │ - ChatSidebar    │ │
│  │  │ VilleScene       │  │ │ - AgentInfoPanel │ │
│  │  │ (Phaser 3)       │  │ │ - WorldHUD       │ │
│  │  │ - Tiled tilemap  │  │ │ - EventLog       │ │
│  │  │ - Character atlas│  │ │ - ScenarioSetup  │ │
│  │  │ - Movement       │  │ │                  │ │
│  │  │ - Pronunciatio   │  │ │                  │ │
│  │  │ - Day/night      │  │ │                  │ │
│  │  └────────┬─────────┘  │ └────────┬─────────┘ │
│  └───────────┼────────────┘          │           │
│              │      EventBridge      │           │
│              └───────────┬───────────┘           │
│                          │                       │
│              SimulationContext (WebSocket)        │
│                  → ws://localhost:8000            │
└─────────────────────────────────────────────────┘
         │                              │
         │  HTTP API (fetch)            │  WebSocket
         ▼                              ▼
┌─────────────────────────────────────────────────┐
│ FastAPI Backend (port 8000)                     │
│  - Room management                              │
│  - Simulation engine (tick loop)                │
│  - Mistral LLM cognitive cycles                 │
│  - 5 scenarios                                  │
└─────────────────────────────────────────────────┘
```

## Key Technical Decisions

| Decision | Choice | Rationale |
|----------|--------|-----------|
| Renderer | Phaser 3 (v3.90.0) | Proven game engine, handles tilemap + sprites + animation |
| Tilemap | the_ville_jan7.json (140x100 tiles) | From generative_agents, 10 rendering layers, CuteRPG art |
| Tile size | 32x32 pixels | Standard CuteRPG tileset size |
| View | Top-down (not isometric) | Matches tilemap art direction |
| React bridge | EventBridge singleton | Typed event bus decoupling React state from Phaser scene |
| SSR safety | Dynamic import() | Phaser can't run server-side; lazy-loaded on client |
| API routing | Direct fetch to backend | API_BASE env var, CORS configured for cross-origin |
| Character sprites | Per-character PNG + shared atlas.json | 20 characters (32x32 frames, 4 directions x 4 walk + idle) |

## Files Created / Modified

### New Files
| File | Purpose |
|------|---------|
| `frontend/src/components/game/PhaserGame.tsx` | React wrapper: creates/destroys Phaser.Game, bridges events |
| `frontend/src/components/game/EventBridge.ts` | Typed singleton event emitter (React ↔ Phaser) |
| `frontend/src/components/game/scenes/VilleScene.ts` | Main Phaser scene: tilemap, characters, movement, speech, lighting |
| `frontend/src/components/game/scenarioMaps.ts` | Coordinate transforms: backend grid → tilemap pixels |
| `frontend/src/lib/config.ts` | API_BASE / WS_BASE URL configuration |
| `frontend/public/assets/the_ville/` | 19 tilemap assets (1 JSON + 18 tileset PNGs) |

### Modified Files
| File | Changes |
|------|---------|
| `frontend/package.json` | Added `phaser: ^3.90.0` |
| `frontend/next.config.ts` | Webpack externals for SSR, turbopack config |
| `frontend/src/context/SimulationContext.tsx` | EventBridge emissions for tick-update, speech-event, set-scenario |
| `frontend/src/app/page.tsx` | Replaced IsometricCanvas with PhaserGame, WebSocket-ready start |
| `frontend/src/components/ui/ScenarioSetup.tsx` | API_BASE for fetch calls |
| `frontend/src/lib/websocket.ts` | WS_BASE for WebSocket URL |
| `backend/src/mogi/config.py` | Added localhost:3001 to CORS origins |

### Deleted Files (old renderer)
- `IsometricCanvas.tsx`, `SpeechBubble.tsx`, `rendering.ts`, `sprites.ts`
- `spriteAtlas.ts`, `movementAnimator.ts`, `pronunciatio.ts`

### Kept Files
- `characterMap.ts` — portrait paths for React UI panels
- `lighting.ts` — pure day/night functions reused by Phaser overlay

## EventBridge Events

| Event | Direction | Payload |
|-------|-----------|---------|
| `tick-update` | React → Phaser | `{ agents, tick, time, day }` |
| `speech-event` | React → Phaser | `{ agentId, agentName, text, emotion }` |
| `set-scenario` | React → Phaser | `{ scenarioId }` |
| `agent-clicked` | Phaser → React | `{ agentId }` |
| `select-agent` | React → Phaser | `{ agentId }` |
| `focus-agent` | React → Phaser | `{ agentId }` |
| `camera-changed` | Phaser → React | `{ x, y, zoom }` |
| `keyboard-capture` | React → Phaser | `{ enabled }` |
| `scene-ready` | Phaser → React | void |

## Scenario Map Regions

Each scenario maps its backend grid (30x30 or 20x20) to a region of the_ville (140x100):

| Scenario | Origin (tile) | Grid Size | Camera Start | Zoom |
|----------|--------------|-----------|-------------|------|
| agent_town | (50, 35) | 30x30 | center of region | 1.0 |
| college_dorm | (8, 8) | 30x30 | center of region | 1.0 |
| startup_office | (85, 25) | 30x30 | center of region | 1.0 |
| debate_club | (45, 60) | 30x30 | center of region | 1.0 |
| dinner_table | (100, 5) | 20x20 | center of region | 1.2 |

## Implementation Progress

### Completed (10 commits)
- [x] **Task 1**: Install Phaser & create React wrapper (PhaserGame.tsx + EventBridge.ts) — `929f76e`, `11d8fcd`
- [x] **Task 2**: Copy tilemap assets (19 files) — `edfb6ee`
- [x] **Task 3**: VilleScene tilemap + camera (16 tilesets, 10 layers, collision) — `facf985`
- [x] **Task 4**: Character atlas loading + walk animations — `7b734a2`
- [x] **Task 5**: WebSocket-driven pixel-walking movement — `7b734a2`
- [x] **Task 6**: Pronunciatio & speech bubbles — `7b734a2`
- [x] **Task 7**: React-Phaser bridge wiring (SimulationContext + page.tsx) — `8c57cef`
- [x] **Task 8**: Scenario map configuration + coordinate mapping — `6a55e3f`
- [x] **Task 9**: Day/night lighting overlay — `0fc7b32`
- [x] **Task 10**: Cleanup old rendering code — `f7887a4`

### Post-Implementation Fixes (in progress)
- [x] **API proxy**: Created `lib/config.ts` with API_BASE/WS_BASE, updated all fetch/WS calls
- [x] **CORS**: Added localhost:3001 to backend CORS origins
- [x] **Sprite race condition**: Fixed createPersona to use __DEFAULT texture until atlas loads
- [x] **Simulation start timing**: Wait for WebSocket `connected` before sending start_simulation
- [ ] **Browser verification**: End-to-end test — agents appear, move, speak in Phaser view

## Verification Checklist

| # | Check | Status |
|---|-------|--------|
| 1 | `npm install` — Phaser 3 installed | PASS |
| 2 | `npm run build` — passes with no errors | PASS |
| 3 | Tilemap renders in browser with CuteRPG tile art | PASS |
| 4 | Arrow keys pan camera across the 140x100 map | PASS |
| 5 | Start simulation → character sprites appear at correct positions | TESTING |
| 6 | Agents animate walk cycles when moving between tiles | TESTING |
| 7 | Pronunciatio text shows above characters | TESTING |
| 8 | Click agent → React AgentInfoPanel opens | TESTING |
| 9 | Chat sidebar works — advisor messages reach agents | TESTING |
| 10 | Day/night overlay changes based on simulation time | TESTING |
| 11 | All 5 scenarios load agents in correct map regions | TESTING |
| 12 | 94 backend tests pass | PASS |
| 13 | No critical console errors in browser | TESTING |

## Known Issues Being Fixed

1. **Sprite __MISSING warnings** — Agents created with placeholder texture while atlas loads asynchronously. Fixed by using `__DEFAULT` and swapping on load complete.
2. **Simulation won't start (Tick 0)** — `startSimulation()` was called before WebSocket finished connecting. Fixed by using `useEffect` to wait for `connected` state.
