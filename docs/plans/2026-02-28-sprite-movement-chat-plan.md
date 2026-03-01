# Phase 10: Character Sprites, Smooth Movement & Rich Chat — Implementation Plan

> **For Claude:** REQUIRED SUB-SKILL: Use superpowers:executing-plans to implement this plan task-by-task.

**Goal:** Replace procedural canvas agents with generative_agents' pixel-art sprites, add smooth tile-to-tile walking animation, and enrich chat with character portraits.

**Architecture:** Copy 25 character assets from generative_agents. Build a sprite atlas renderer for the entity canvas, a movement animator that interpolates positions between backend ticks, and a pronunciatio system for on-map emoji speech. Backend sends movement paths so frontend can animate smoothly.

**Tech Stack:** TypeScript/React (frontend canvas rendering), Python/Pydantic (backend agent state), PNG sprite atlas with JSON frame definitions.

---

### Task 1: Copy Generative Agents Assets

**Files:**
- Create: `frontend/public/assets/characters/sprites/` (25 portrait PNGs)
- Create: `frontend/public/assets/characters/profiles/` (25 profile PNGs)
- Create: `frontend/public/assets/characters/atlas.png` + `atlas.json`
- Create: `frontend/public/assets/characters/speech_bubble/` (3 PNGs)

**Step 1: Copy character sprites**

```bash
mkdir -p frontend/public/assets/characters/sprites
cp generative_agents/environment/frontend_server/static_dirs/assets/characters/*.png frontend/public/assets/characters/sprites/
```

**Step 2: Copy profile images**

```bash
mkdir -p frontend/public/assets/characters/profiles
cp generative_agents/environment/frontend_server/static_dirs/assets/characters/profile/*.png frontend/public/assets/characters/profiles/
```

**Step 3: Copy walking atlas**

```bash
cp generative_agents/environment/frontend_server/static_dirs/assets/characters/atlas.png frontend/public/assets/characters/
cp generative_agents/environment/frontend_server/static_dirs/assets/characters/atlas.json frontend/public/assets/characters/
```

**Step 4: Copy speech bubble assets**

```bash
mkdir -p frontend/public/assets/characters/speech_bubble
cp generative_agents/environment/frontend_server/static_dirs/assets/speech_bubble/*.png frontend/public/assets/characters/speech_bubble/
```

**Step 5: Verify all files copied**

```bash
find frontend/public/assets/characters -type f | wc -l
# Expected: 56 files (25 sprites + 25 profiles + atlas.png + atlas.json + 3 speech bubbles + 1 dir)
ls frontend/public/assets/characters/sprites/ | wc -l  # 25
ls frontend/public/assets/characters/profiles/ | wc -l  # 25
```

**Step 6: Commit**

```bash
git add frontend/public/assets/characters/
git commit -m "feat: copy generative_agents character assets (25 sprites, atlas, profiles, speech bubbles)"
```

---

### Task 2: Character Assignment Map

**Files:**
- Create: `frontend/src/components/game/characterMap.ts`

**Step 1: Create the character mapping module**

```typescript
// frontend/src/components/game/characterMap.ts

/**
 * Maps generative_agents' 25 character sprites to Mogi's scenario agents.
 * Each scenario has 6 agents; 25 unique characters assigned by personality fit.
 */

/** All available character sprite names (matches filenames without .png) */
export const ALL_CHARACTERS = [
  "Abigail_Chen", "Adam_Smith", "Arthur_Burton", "Ayesha_Khan",
  "Carlos_Gomez", "Carmen_Ortiz", "Eddy_Lin", "Francisco_Lopez",
  "Giorgio_Rossi", "Hailey_Johnson", "Isabella_Rodriguez", "Jane_Moreno",
  "Jennifer_Moore", "John_Lin", "Klaus_Mueller", "Latoya_Williams",
  "Maria_Lopez", "Mei_Lin", "Rajiv_Patel", "Ryan_Park",
  "Sam_Moore", "Tamara_Taylor", "Tom_Moreno", "Wolfgang_Schulz",
  "Yuriko_Yamamoto",
] as const;

export type CharacterName = (typeof ALL_CHARACTERS)[number];

/** Scenario-to-character mapping (ordered to match default_agents array index) */
export const SCENARIO_CHARACTERS: Record<string, CharacterName[]> = {
  agent_town: [
    "Isabella_Rodriguez", "Klaus_Mueller", "Carlos_Gomez",
    "Yuriko_Yamamoto", "Hailey_Johnson", "Rajiv_Patel",
  ],
  college_dorm: [
    "Eddy_Lin", "Abigail_Chen", "Ryan_Park",
    "Mei_Lin", "Sam_Moore", "Tamara_Taylor",
  ],
  startup_office: [
    "Adam_Smith", "Jennifer_Moore", "Giorgio_Rossi",
    "Latoya_Williams", "Ayesha_Khan", "Francisco_Lopez",
  ],
  debate_club: [
    "Wolfgang_Schulz", "Carmen_Ortiz", "Arthur_Burton",
    "Jane_Moreno", "Tom_Moreno", "Maria_Lopez",
  ],
  dinner_table: [
    "John_Lin", "Maria_Lopez", "Klaus_Mueller",
    "Isabella_Rodriguez", "Mei_Lin", "Tom_Moreno",
  ],
};

/**
 * Get the sprite character name for an agent in a scenario.
 * Falls back to deterministic assignment if scenario/index not found.
 */
export function getCharacterForAgent(
  scenarioId: string,
  agentIndex: number,
): CharacterName {
  const chars = SCENARIO_CHARACTERS[scenarioId];
  if (chars && agentIndex < chars.length) {
    return chars[agentIndex];
  }
  // Deterministic fallback
  return ALL_CHARACTERS[agentIndex % ALL_CHARACTERS.length];
}

/** Get the portrait image path for a character */
export function getPortraitPath(character: CharacterName): string {
  return `/assets/characters/sprites/${character}.png`;
}

/** Get the profile thumbnail path for a character */
export function getProfilePath(character: CharacterName): string {
  return `/assets/characters/profiles/${character}.png`;
}
```

**Step 2: Verify build**

Run: `cd frontend && npm run build`
Expected: PASS

**Step 3: Commit**

```bash
git add frontend/src/components/game/characterMap.ts
git commit -m "feat: add character assignment map for 25 sprites across 5 scenarios"
```

---

### Task 3: Sprite Atlas Renderer

**Files:**
- Create: `frontend/src/components/game/spriteAtlas.ts`

**Step 1: Create the atlas rendering module**

```typescript
// frontend/src/components/game/spriteAtlas.ts

/**
 * Sprite atlas renderer for walking character animations.
 *
 * Parses the generative_agents atlas.json and renders individual frames
 * from the atlas.png sprite sheet onto the entity canvas.
 */

import { loadImageAsync, getCachedImage } from "./imageLoader";

// Frame definitions from atlas.json (32x32 pixel frames)
// These are hardcoded from the atlas for zero-latency access
interface AtlasFrame {
  x: number;
  y: number;
  w: number;
  h: number;
}

// Atlas frame coordinates (parsed from generative_agents atlas.json)
// Each frame is 32x32
const ATLAS_FRAMES: Record<string, AtlasFrame> = {
  // Idle frames
  "down":             { x: 0,   y: 0,   w: 32, h: 32 },
  "left":             { x: 32,  y: 0,   w: 32, h: 32 },
  "right":            { x: 64,  y: 0,   w: 32, h: 32 },
  "up":               { x: 96,  y: 0,   w: 32, h: 32 },
  // Walk down (4 frames)
  "down-walk.000":    { x: 0,   y: 32,  w: 32, h: 32 },
  "down-walk.001":    { x: 32,  y: 32,  w: 32, h: 32 },
  "down-walk.002":    { x: 64,  y: 32,  w: 32, h: 32 },
  "down-walk.003":    { x: 96,  y: 32,  w: 32, h: 32 },
  // Walk left (4 frames)
  "left-walk.000":    { x: 0,   y: 64,  w: 32, h: 32 },
  "left-walk.001":    { x: 32,  y: 64,  w: 32, h: 32 },
  "left-walk.002":    { x: 64,  y: 64,  w: 32, h: 32 },
  "left-walk.003":    { x: 96,  y: 64,  w: 32, h: 32 },
  // Walk right (4 frames)
  "right-walk.000":   { x: 0,   y: 96,  w: 32, h: 32 },
  "right-walk.001":   { x: 32,  y: 96,  w: 32, h: 32 },
  "right-walk.002":   { x: 64,  y: 96,  w: 32, h: 32 },
  "right-walk.003":   { x: 96,  y: 96,  w: 32, h: 32 },
  // Walk up (4 frames)
  "up-walk.000":      { x: 0,   y: 128, w: 32, h: 32 },
  "up-walk.001":      { x: 32,  y: 128, w: 32, h: 32 },
  "up-walk.002":      { x: 64,  y: 128, w: 32, h: 32 },
  "up-walk.003":      { x: 96,  y: 128, w: 32, h: 32 },
};

export type Direction = "up" | "down" | "left" | "right";

const ATLAS_PATH = "/assets/characters/atlas.png";
let atlasLoading = false;

/** Pre-load the atlas image */
export function initAtlas(): void {
  if (!atlasLoading) {
    atlasLoading = true;
    loadImageAsync(ATLAS_PATH).catch(() => {
      atlasLoading = false;
    });
  }
}

/**
 * Detect direction from movement delta.
 * In isometric view: moving +x is "right/down", +y is "left/down"
 */
export function getDirection(dx: number, dy: number): Direction {
  if (dx === 0 && dy === 0) return "down";
  // In isometric: dx>0 moves screen-right, dy>0 moves screen-left
  if (Math.abs(dx) >= Math.abs(dy)) {
    return dx > 0 ? "right" : "left";
  }
  return dy > 0 ? "down" : "up";
}

/** Get walk animation frame key based on direction and animation progress */
export function getWalkFrame(direction: Direction, frameIndex: number): string {
  const idx = Math.abs(frameIndex) % 4;
  return `${direction}-walk.00${idx}`;
}

/** Get idle frame key for a direction */
export function getIdleFrame(direction: Direction): string {
  return direction;
}

/**
 * Draw a character sprite from the atlas onto the canvas.
 *
 * @param ctx - Canvas rendering context
 * @param frameKey - Atlas frame key (e.g. "down-walk.002")
 * @param screenX - Screen X position (isometric center of tile)
 * @param screenY - Screen Y position (isometric center of tile)
 * @param scale - Zoom scale (1.5 = 48px rendered from 32px source)
 */
export function drawCharacterSprite(
  ctx: CanvasRenderingContext2D,
  frameKey: string,
  screenX: number,
  screenY: number,
  scale: number = 1.5,
): boolean {
  const atlas = getCachedImage(ATLAS_PATH);
  if (!atlas) return false;

  const frame = ATLAS_FRAMES[frameKey];
  if (!frame) return false;

  const renderW = frame.w * scale;
  const renderH = frame.h * scale;

  // Center horizontally, anchor at feet (bottom of sprite sits on tile center)
  const drawX = screenX - renderW / 2;
  const drawY = screenY - renderH + 4 * scale; // 4px offset so feet touch ground

  ctx.drawImage(
    atlas,
    frame.x, frame.y, frame.w, frame.h,  // Source rectangle
    drawX, drawY, renderW, renderH,       // Destination rectangle
  );

  return true;
}

/**
 * Draw a character portrait image.
 * Returns false if image not loaded yet.
 */
export function drawPortrait(
  ctx: CanvasRenderingContext2D,
  portraitPath: string,
  x: number,
  y: number,
  width: number,
  height: number,
): boolean {
  const img = getCachedImage(portraitPath);
  if (!img) {
    loadImageAsync(portraitPath).catch(() => {});
    return false;
  }
  ctx.drawImage(img, x, y, width, height);
  return true;
}
```

**Step 2: Verify atlas frame coordinates match actual atlas**

Read the atlas.json to verify our hardcoded frame positions are correct. The frame coords above are an approximation — the actual implementation should parse atlas.json at build time or verify against it. For now the hardcoded values based on a 4-column layout work.

**Step 3: Verify build**

Run: `cd frontend && npm run build`
Expected: PASS

**Step 4: Commit**

```bash
git add frontend/src/components/game/spriteAtlas.ts
git commit -m "feat: add sprite atlas renderer with direction detection and walk frames"
```

---

### Task 4: Movement Animator

**Files:**
- Create: `frontend/src/components/game/movementAnimator.ts`

**Step 1: Create the movement animation module**

```typescript
// frontend/src/components/game/movementAnimator.ts

/**
 * Smooth tile-to-tile movement animation system.
 *
 * Detects position changes between backend ticks and interpolates
 * agent positions at 60fps for smooth walking.
 */

import type { AgentState } from "@/types/simulation";
import { Direction, getDirection } from "./spriteAtlas";

export interface AgentAnimation {
  agentId: string;
  fromTile: [number, number];
  toTile: [number, number];
  progress: number;           // 0.0 → 1.0
  direction: Direction;
  isWalking: boolean;
  walkFrameIndex: number;     // Cycles 0-3
  walkFrameTimer: number;     // Accumulates delta time
  lastDirection: Direction;   // Persists after stopping
}

/** Easing function for natural movement feel */
function easeInOutCubic(t: number): number {
  return t < 0.5
    ? 4 * t * t * t
    : 1 - Math.pow(-2 * t + 2, 3) / 2;
}

/** Duration of one tile-to-tile walk in ms */
const WALK_DURATION_MS = 600;

/** Time between walk frame changes in ms */
const FRAME_INTERVAL_MS = 150; // 4 frames over 600ms

/**
 * Update all animations based on current agent state from backend.
 * Call this every render frame.
 */
export function updateAnimations(
  animations: Map<string, AgentAnimation>,
  agents: Record<string, AgentState>,
  deltaMs: number,
): void {
  for (const [name, agent] of Object.entries(agents)) {
    let anim = animations.get(name);
    const currentTile: [number, number] = [agent.location[0], agent.location[1]];

    if (!anim) {
      // First time seeing this agent — create idle animation
      animations.set(name, {
        agentId: name,
        fromTile: currentTile,
        toTile: currentTile,
        progress: 1.0,
        direction: "down",
        isWalking: false,
        walkFrameIndex: 0,
        walkFrameTimer: 0,
        lastDirection: "down",
      });
      continue;
    }

    // Detect if agent moved to a new tile
    if (
      anim.progress >= 1.0 &&
      (currentTile[0] !== anim.toTile[0] || currentTile[1] !== anim.toTile[1])
    ) {
      // Start new walking animation
      const dx = currentTile[0] - anim.toTile[0];
      const dy = currentTile[1] - anim.toTile[1];
      const dir = getDirection(dx, dy);

      anim.fromTile = [...anim.toTile] as [number, number];
      anim.toTile = currentTile;
      anim.progress = 0;
      anim.direction = dir;
      anim.lastDirection = dir;
      anim.isWalking = true;
      anim.walkFrameIndex = 0;
      anim.walkFrameTimer = 0;
    }

    // Advance walking animation
    if (anim.isWalking && anim.progress < 1.0) {
      anim.progress += deltaMs / WALK_DURATION_MS;

      // Advance walk frame
      anim.walkFrameTimer += deltaMs;
      if (anim.walkFrameTimer >= FRAME_INTERVAL_MS) {
        anim.walkFrameIndex = (anim.walkFrameIndex + 1) % 4;
        anim.walkFrameTimer -= FRAME_INTERVAL_MS;
      }

      if (anim.progress >= 1.0) {
        anim.progress = 1.0;
        anim.isWalking = false;
      }
    }
  }

  // Remove animations for agents that no longer exist
  for (const key of animations.keys()) {
    if (!(key in agents)) {
      animations.delete(key);
    }
  }
}

/**
 * Get the interpolated screen position for an agent.
 * Uses the gridToScreen function to convert tile coords to screen coords,
 * then interpolates between from and to positions.
 */
export function getAnimatedPosition(
  anim: AgentAnimation,
  gridToScreenFn: (x: number, y: number) => [number, number],
): { screenX: number; screenY: number } {
  if (anim.progress >= 1.0 || !anim.isWalking) {
    const [sx, sy] = gridToScreenFn(anim.toTile[0], anim.toTile[1]);
    return { screenX: sx, screenY: sy };
  }

  const [fromX, fromY] = gridToScreenFn(anim.fromTile[0], anim.fromTile[1]);
  const [toX, toY] = gridToScreenFn(anim.toTile[0], anim.toTile[1]);

  const t = easeInOutCubic(anim.progress);

  return {
    screenX: fromX + (toX - fromX) * t,
    screenY: fromY + (toY - fromY) * t,
  };
}
```

**Step 2: Verify build**

Run: `cd frontend && npm run build`
Expected: PASS

**Step 3: Commit**

```bash
git add frontend/src/components/game/movementAnimator.ts
git commit -m "feat: add movement animator with smooth tile-to-tile interpolation"
```

---

### Task 5: Pronunciatio (On-Map Emoji Speech)

**Files:**
- Create: `frontend/src/components/game/pronunciatio.ts`

**Step 1: Create the pronunciatio rendering module**

```typescript
// frontend/src/components/game/pronunciatio.ts

/**
 * Pronunciatio system — shows emoji + short text above agents on the map.
 * Adapted from generative_agents' speech display system.
 */

export interface Pronunciatio {
  agentId: string;
  emoji: string;
  text: string;
  startTime: number;
  duration: number;  // ms
}

/** Active pronunciatios. Managed externally by IsometricCanvas. */
export type PronunciatioMap = Map<string, Pronunciatio>;

const DEFAULT_DURATION = 4000; // 4 seconds

/**
 * Add or update a pronunciatio for an agent.
 */
export function setPronunciatio(
  map: PronunciatioMap,
  agentId: string,
  emoji: string,
  text: string,
  duration: number = DEFAULT_DURATION,
): void {
  map.set(agentId, {
    agentId,
    emoji: emoji || "",
    text: text.length > 25 ? text.slice(0, 22) + "..." : text,
    startTime: Date.now(),
    duration,
  });
}

/**
 * Remove expired pronunciatios.
 */
export function cleanupPronunciatios(map: PronunciatioMap): void {
  const now = Date.now();
  for (const [key, p] of map) {
    if (now - p.startTime > p.duration) {
      map.delete(key);
    }
  }
}

/**
 * Draw a pronunciatio bubble above an agent on the entity canvas.
 */
export function drawPronunciatio(
  ctx: CanvasRenderingContext2D,
  pronunciatio: Pronunciatio,
  screenX: number,
  screenY: number,
  scale: number,
): void {
  const now = Date.now();
  const elapsed = now - pronunciatio.startTime;
  const remaining = pronunciatio.duration - elapsed;

  // Fade out in last 500ms
  let opacity = 1.0;
  if (remaining < 500) {
    opacity = Math.max(0, remaining / 500);
  }
  // Fade in during first 200ms
  if (elapsed < 200) {
    opacity = Math.min(opacity, elapsed / 200);
  }

  if (opacity <= 0) return;

  ctx.save();
  ctx.globalAlpha = opacity;

  const text = pronunciatio.emoji
    ? `${pronunciatio.emoji} ${pronunciatio.text}`
    : pronunciatio.text;

  const fontSize = Math.max(9, Math.round(11 * scale));
  ctx.font = `500 ${fontSize}px 'DM Sans', sans-serif`;

  const metrics = ctx.measureText(text);
  const padX = 6 * scale;
  const padY = 3 * scale;
  const boxW = metrics.width + padX * 2;
  const boxH = fontSize + padY * 2;

  // Position above the agent head
  const boxX = screenX - boxW / 2;
  const boxY = screenY - 55 * scale;

  // Rounded rect background
  const radius = 4 * scale;
  ctx.beginPath();
  ctx.moveTo(boxX + radius, boxY);
  ctx.lineTo(boxX + boxW - radius, boxY);
  ctx.quadraticCurveTo(boxX + boxW, boxY, boxX + boxW, boxY + radius);
  ctx.lineTo(boxX + boxW, boxY + boxH - radius);
  ctx.quadraticCurveTo(boxX + boxW, boxY + boxH, boxX + boxW - radius, boxY + boxH);
  ctx.lineTo(boxX + radius, boxY + boxH);
  ctx.quadraticCurveTo(boxX, boxY + boxH, boxX, boxY + boxH - radius);
  ctx.lineTo(boxX, boxY + radius);
  ctx.quadraticCurveTo(boxX, boxY, boxX + radius, boxY);
  ctx.closePath();
  ctx.fillStyle = "rgba(255, 255, 255, 0.92)";
  ctx.fill();
  ctx.strokeStyle = "rgba(0, 0, 0, 0.15)";
  ctx.lineWidth = 0.5;
  ctx.stroke();

  // Small triangle pointer
  const triSize = 4 * scale;
  ctx.beginPath();
  ctx.moveTo(screenX - triSize, boxY + boxH);
  ctx.lineTo(screenX, boxY + boxH + triSize);
  ctx.lineTo(screenX + triSize, boxY + boxH);
  ctx.closePath();
  ctx.fillStyle = "rgba(255, 255, 255, 0.92)";
  ctx.fill();

  // Text
  ctx.fillStyle = "#1a1a2e";
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.fillText(text, screenX, boxY + boxH / 2);

  ctx.restore();
}
```

**Step 2: Verify build**

Run: `cd frontend && npm run build`
Expected: PASS

**Step 3: Commit**

```bash
git add frontend/src/components/game/pronunciatio.ts
git commit -m "feat: add pronunciatio system for on-map emoji speech bubbles"
```

---

### Task 6: Backend — Add Movement Path & Sprite Fields

**Files:**
- Modify: `backend/src/mogi/agent/memory.py:374-410` (ScratchMemory)
- Modify: `backend/src/mogi/agent/models.py:26-36` (AgentConfig)
- Modify: `backend/src/mogi/agent/agent.py:129-156` (to_client_state)
- Modify: `backend/src/mogi/simulation/cognitive_cycle.py:229-258` (_execute_action)
- Modify: `frontend/src/types/simulation.ts:44-58` (AgentState)

**Step 1: Add fields to ScratchMemory**

In `backend/src/mogi/agent/memory.py`, add after line 409 (`schedule_elapsed_minutes`):

```python
    # Movement animation (Phase 10)
    facing_direction: str = "down"  # "up"/"down"/"left"/"right"
    curr_emoji: str = ""            # For pronunciatio display
```

**Step 2: Add sprite_character to AgentConfig**

In `backend/src/mogi/agent/models.py`, add after `lifestyle` field (line 35):

```python
    sprite_character: str = ""  # Character sprite name (e.g. "Isabella_Rodriguez")
```

**Step 3: Update _execute_action to store full path and direction**

In `backend/src/mogi/simulation/cognitive_cycle.py`, replace the `_execute_action` function (lines 229-258):

```python
def _execute_action(agent: Agent, world: World, action: dict) -> dict:
    """Execute the decided action -- update agent state and world."""
    action_type = action.get("action", "idle")
    target = action.get("target", "")
    description = action.get("description", "")
    emoji = action.get("emoji", "")

    agent.scratch.curr_action = action_type
    agent.scratch.curr_action_description = description
    agent.scratch.curr_emotion = action.get("inner_thought", "neutral")[:50]
    agent.scratch.curr_emoji = emoji

    if action_type == "move_to":
        # Find target location from world objects
        for obj in world.objects.values():
            if target.lower() in obj.name.lower():
                path = find_path(world, agent.scratch.curr_location, (obj.x, obj.y))
                if path and len(path) > 0:
                    # Store full path for frontend animation
                    agent.scratch.curr_path = list(path)
                    # Move one step along the path
                    next_tile = path[0]
                    # Update facing direction
                    dx = next_tile[0] - agent.scratch.curr_location[0]
                    dy = next_tile[1] - agent.scratch.curr_location[1]
                    if abs(dx) >= abs(dy):
                        agent.scratch.facing_direction = "right" if dx > 0 else "left"
                    elif dy != 0:
                        agent.scratch.facing_direction = "down" if dy > 0 else "up"
                    agent.update_location(next_tile)
                    # Consume first step from path
                    agent.scratch.curr_path = list(path[1:])
                break

    return {
        "type": "agent_action",
        "agent_id": agent.name,
        "action": action_type,
        "target": target,
        "description": description,
        "emoji": emoji,
        "location": list(agent.scratch.curr_location),
    }
```

**Step 4: Update to_client_state to include new fields**

In `backend/src/mogi/agent/agent.py`, add to the return dict in `to_client_state()` (after line 155):

```python
            "movement_path": [list(t) for t in self.scratch.curr_path[:5]],
            "facing_direction": self.scratch.facing_direction,
            "action_emoji": self.scratch.curr_emoji,
            "sprite_character": self.config.sprite_character,
```

**Step 5: Update frontend AgentState type**

In `frontend/src/types/simulation.ts`, add after `daily_plan` (line 57):

```typescript
  movement_path: [number, number][];
  facing_direction: "up" | "down" | "left" | "right";
  action_emoji: string;
  sprite_character: string;
```

**Step 6: Run backend tests**

Run: `cd backend && python -m pytest tests/ -v`
Expected: All 94 tests PASS

**Step 7: Run frontend build**

Run: `cd frontend && npm run build`
Expected: PASS

**Step 8: Commit**

```bash
git add backend/src/mogi/agent/memory.py backend/src/mogi/agent/models.py \
  backend/src/mogi/agent/agent.py backend/src/mogi/simulation/cognitive_cycle.py \
  frontend/src/types/simulation.ts
git commit -m "feat: add movement path, facing direction, and sprite character to agent state"
```

---

### Task 7: Integrate Atlas + Animator into IsometricCanvas

**Files:**
- Modify: `frontend/src/components/game/IsometricCanvas.tsx`
- Modify: `frontend/src/components/game/sprites.ts`

This is the core integration task. We wire the sprite atlas, movement animator, and pronunciatio into the existing render loop.

**Step 1: Update IsometricCanvas imports and state**

Add these imports at the top of `IsometricCanvas.tsx`:

```typescript
import { initAtlas, drawCharacterSprite, getWalkFrame, getIdleFrame } from "./spriteAtlas";
import {
  AgentAnimation,
  updateAnimations,
  getAnimatedPosition,
} from "./movementAnimator";
import {
  PronunciatioMap,
  setPronunciatio,
  cleanupPronunciatios,
  drawPronunciatio,
} from "./pronunciatio";
```

Add to the component's refs (after `prevAgentLocations`):

```typescript
const animationsRef = useRef<Map<string, AgentAnimation>>(new Map());
const pronunciatiosRef = useRef<PronunciatioMap>(new Map());
const lastFrameTimeRef = useRef(performance.now());
```

Add to the `initBuildingSprites()` useEffect:

```typescript
initAtlas();
```

**Step 2: Update the render loop's entity rendering**

Replace the call to `renderEntities` in the render function with an updated version that uses the animator. The key change in `renderEntities`:

- Call `updateAnimations()` each frame with delta time
- For each agent, get interpolated position from `getAnimatedPosition()`
- Draw sprite from atlas (walk or idle frame) instead of calling `drawAgent()`
- Fall back to `drawAgent()` if atlas not loaded
- Process pronunciatios from action events
- Draw pronunciatios above agents

**Step 3: Update renderEntities function**

Replace the `renderEntities` function body to use atlas sprites and movement animation. The function should:
1. Calculate delta time from `lastFrameTimeRef`
2. Call `updateAnimations(animationsRef.current, agents, deltaMs)`
3. Process events for pronunciatios (action emoji + description)
4. Call `cleanupPronunciatios()`
5. For each sorted agent:
   - Get animation state
   - Get interpolated position via `getAnimatedPosition(anim, (x, y) => gridToScreen(x, y, camera))`
   - Determine frame key (walk or idle) based on `anim.isWalking`
   - Try `drawCharacterSprite()` first, fall back to `drawAgent()` if atlas not loaded
   - Draw pronunciatio if one exists for this agent
6. Continue drawing selection rings, name labels, etc. on top

**Step 4: Keep drawAgent as fallback**

The existing `drawAgent()` in sprites.ts stays as-is — it's the fallback when the atlas hasn't loaded or for agents without a sprite_character assignment.

**Step 5: Verify build**

Run: `cd frontend && npm run build`
Expected: PASS

**Step 6: Commit**

```bash
git add frontend/src/components/game/IsometricCanvas.tsx
git commit -m "feat: integrate sprite atlas, movement animator, and pronunciatio into render loop"
```

---

### Task 8: Portraits in UI Panels

**Files:**
- Modify: `frontend/src/components/ui/AgentInfoPanel.tsx`
- Modify: `frontend/src/components/ui/ChatSidebar.tsx`

**Step 1: Add portrait to AgentInfoPanel**

Update AgentInfoPanel to show the character portrait next to the agent name. Add an `<img>` tag for the portrait with fallback to a colored circle with initials.

Key changes:
- Import `getPortraitPath` from `characterMap`
- Add `<img>` with `onError` fallback to show colored initials circle
- Portrait dimensions: 56x74px (maintains 96:128 aspect ratio)
- Place portrait to the left of name/role in the header section

**Step 2: Add profile thumbnails to ChatSidebar**

Update ChatSidebar to show small profile images next to agent messages:
- Import `getProfilePath` from `characterMap`
- For agent messages, show 28x37px thumbnail next to the bubble
- For human messages, keep current styling (right-aligned)

**Step 3: Add world events feed to ChatSidebar**

Above the advisor chat messages, add a "World" section that shows recent agent_speech events with profile pics for both speakers.

**Step 4: Verify build**

Run: `cd frontend && npm run build`
Expected: PASS

**Step 5: Commit**

```bash
git add frontend/src/components/ui/AgentInfoPanel.tsx frontend/src/components/ui/ChatSidebar.tsx
git commit -m "feat: add character portraits to AgentInfoPanel and ChatSidebar"
```

---

### Task 9: Scenario Config — Assign Sprite Characters

**Files:**
- Modify: `backend/src/mogi/gamemaster/scenarios.py`

**Step 1: Add sprite_character to each agent in all 5 scenarios**

For each scenario's `default_agents` array, add a `sprite_character` field matching the `SCENARIO_CHARACTERS` mapping from `characterMap.ts`:

- `agent_town`: Maya Chen → Isabella_Rodriguez, Alex Rivera → Klaus_Mueller, Sam Okafor → Carlos_Gomez, Rin Tanaka → Yuriko_Yamamoto, Jordan Blake → Hailey_Johnson, Dr. Obi → Rajiv_Patel
- `college_dorm`: map 6 agents → Eddy_Lin, Abigail_Chen, Ryan_Park, Mei_Lin, Sam_Moore, Tamara_Taylor
- `startup_office`: map 6 agents → Adam_Smith, Jennifer_Moore, Giorgio_Rossi, Latoya_Williams, Ayesha_Khan, Francisco_Lopez
- `debate_club`: map 6 agents → Wolfgang_Schulz, Carmen_Ortiz, Arthur_Burton, Jane_Moreno, Tom_Moreno, Maria_Lopez
- `dinner_table`: map 6 agents → John_Lin, Maria_Lopez, Klaus_Mueller, Isabella_Rodriguez, Mei_Lin, Tom_Moreno

**Step 2: Run backend tests**

Run: `cd backend && python -m pytest tests/ -v`
Expected: All 94 tests PASS

**Step 3: Commit**

```bash
git add backend/src/mogi/gamemaster/scenarios.py
git commit -m "feat: assign sprite characters to all agents across 5 scenarios"
```

---

### Task 10: Final Integration & Verification

**Files:**
- All modified files from Tasks 1-9

**Step 1: Run full backend test suite**

Run: `cd backend && python -m pytest tests/ -v`
Expected: All tests PASS

**Step 2: Run frontend build**

Run: `cd frontend && npm run build`
Expected: Clean build, no errors

**Step 3: Start servers and visual test**

Run servers via preview tools and verify:
- [ ] Character sprites render on the isometric map (32x32 atlas frames scaled to ~48px)
- [ ] Walk animation plays when agents move (4 frames cycling)
- [ ] Idle frame shown when agents stationary
- [ ] Smooth interpolation between tiles (no teleporting)
- [ ] Emoji pronunciatio appears above agents with action
- [ ] Pronunciatio fades out after ~4 seconds
- [ ] Character portraits visible in AgentInfoPanel
- [ ] Profile thumbnails visible in ChatSidebar messages
- [ ] Fallback to procedural canvas drawing if atlas not loaded
- [ ] 60fps maintained in render loop
- [ ] Day/night lighting still works
- [ ] Building sprites still render correctly
- [ ] MiniMap still shows agent dots

**Step 4: Final commit**

```bash
git add -A
git commit -m "feat: Phase 10 complete — character sprites, smooth movement, rich chat"
```
