# Mogi Phase 10: Character Sprites, Smooth Movement & Rich Chat

**Date**: 2026-02-28
**Status**: Approved

## Problem

Agents are procedurally drawn canvas shapes that teleport between tiles. Conversations appear as generic glass bubbles with no character identity. The simulation *works* but looks generic.

## Solution

Reuse generative_agents' 25 character sprites (walking atlas + portraits) and 3-phase movement system. Combine with Mogi's crispy isometric rendering for a distinctive RPG aesthetic.

## Key Decisions

| Decision | Choice | Rationale |
|----------|--------|-----------|
| Sprite style | Walking atlas on map + portraits in UI | Best of both worlds |
| Movement | 3-phase loop (backend path, frontend animate) | Most authentic walking feel |
| Chat display | Emoji on map + portraits in side panel | Rich without cluttering map |
| Art mixing | Top-down sprites on isometric tiles | Classic JRPG aesthetic |

## Architecture

### Asset Pipeline (10A)
Copy 25 character sprites, walking atlas (32x32, 20 frames), 25 profiles, 3 speech bubbles from generative_agents to `frontend/public/assets/characters/`.

### Character Mapping (10B)
Map 25 sprites to 5 scenarios x 6 agents by personality fit. `characterMap.ts` exports scenario-to-sprite lookup.

### Atlas Renderer (10C)
Parse `atlas.json` for frame coordinates. Render walk/idle frames on entity canvas at 1.5x scale. Direction auto-detected from movement delta.

### Portrait UI (10D)
64x85 portraits in AgentInfoPanel, 32x42 thumbnails in ChatSidebar messages. Fallback to colored initials.

### Smooth Movement (10E) - Core Change
Backend sends `movement_path` (next 5 tiles) in tick updates. Frontend `movementAnimator.ts` interpolates position between tiles at 60fps. Walk animation cycles 4 frames over ~500ms per tile. Ease-in-out cubic for natural feel.

### Map Pronunciatio (10F)
Canvas-rendered emoji + short text above agents. White rounded-rect background, auto-fades after 3-5 seconds. Replaces DOM bubbles for on-map display.

### Rich Chat Panel (10G)
ChatSidebar redesigned with character portraits per message. Agent-to-agent conversations in "World Events" feed above advisor chat.

### Backend Path Broadcasting (10H)
`to_client_state()` adds `movement_path`, `facing_direction`, `action_emoji`. ScratchMemory gets matching fields.

## Files Changed

**New**: `characterMap.ts`, `spriteAtlas.ts`, `movementAnimator.ts`, `pronunciatio.ts`, `assets/characters/` directory
**Modified**: `IsometricCanvas.tsx`, `sprites.ts`, `AgentInfoPanel.tsx`, `ChatSidebar.tsx`, `simulation.ts`, `agent.py`, `memory.py`, `cognitive_cycle.py`, scenario JSONs

## Verification

- 25 sprites render on isometric tiles with walk animations
- Smooth tile-to-tile movement (no teleporting)
- Portraits in UI panels and chat messages
- Emoji pronunciatio on map, fading after timeout
- 60fps, all tests pass, build clean
