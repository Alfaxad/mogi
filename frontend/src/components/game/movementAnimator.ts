/**
 * Smooth tile-to-tile movement animation system.
 *
 * Detects position changes between backend ticks and interpolates
 * agent positions at 60fps for smooth walking.
 */

import type { AgentState } from "@/types/simulation";
import { type Direction, getDirection } from "./spriteAtlas";

export interface AgentAnimation {
  agentId: string;
  fromTile: [number, number];
  toTile: [number, number];
  progress: number;           // 0.0 → 1.0
  direction: Direction;
  isWalking: boolean;
  walkFrameIndex: number;     // Cycles 0-3
  walkFrameTimer: number;     // Accumulates delta time (ms)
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
const FRAME_INTERVAL_MS = 150;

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
      const dir = (agent as AgentState & { facing_direction?: string }).facing_direction as Direction || "down";
      animations.set(name, {
        agentId: name,
        fromTile: currentTile,
        toTile: currentTile,
        progress: 1.0,
        direction: dir,
        isWalking: false,
        walkFrameIndex: 0,
        walkFrameTimer: 0,
        lastDirection: dir,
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
 * then interpolates between from and to positions with easing.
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
