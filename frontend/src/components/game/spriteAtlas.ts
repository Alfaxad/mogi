/**
 * Sprite atlas renderer for walking character animations.
 *
 * Parses the generative_agents atlas.json frame positions and renders
 * individual frames from the atlas.png sprite sheet onto the entity canvas.
 *
 * Atlas layout (from atlas.json):
 *   Row 0 (y=0):  down-walk.000-003 + down idle
 *   Row 1 (y=32): left-walk.000-003 + left idle
 *   Row 2 (y=64): right-walk.000-003 + right idle
 *   Row 3 (y=96): up-walk.000-003 + up idle
 *
 * Note: frames 003 and idle share coords with frame 001 (0-1-2-1 cycle).
 */

import { loadImage, getCachedImage } from "./imageLoader";

interface AtlasFrame {
  x: number;
  y: number;
  w: number;
  h: number;
}

// Exact frame coordinates from atlas.json.
// Each character's 96×128 PNG is an individual sprite sheet with 3 cols × 4 rows of 32×32 frames.
// These coordinates are applied to EACH character's PNG individually.
const ATLAS_FRAMES: Record<string, AtlasFrame> = {
  // Down walk + idle (row 0, y=0)
  "down-walk.000":    { x: 0,  y: 0,  w: 32, h: 32 },
  "down-walk.001":    { x: 32, y: 0,  w: 32, h: 32 },
  "down-walk.002":    { x: 64, y: 0,  w: 32, h: 32 },
  "down-walk.003":    { x: 32, y: 0,  w: 32, h: 32 },  // Same as 001
  "down":             { x: 32, y: 0,  w: 32, h: 32 },  // Idle = frame 001

  // Left walk + idle (row 1, y=32)
  "left-walk.000":    { x: 0,  y: 32, w: 32, h: 32 },
  "left-walk.001":    { x: 32, y: 32, w: 32, h: 32 },
  "left-walk.002":    { x: 64, y: 32, w: 32, h: 32 },
  "left-walk.003":    { x: 32, y: 32, w: 32, h: 32 },
  "left":             { x: 32, y: 32, w: 32, h: 32 },

  // Right walk + idle (row 2, y=64)
  "right-walk.000":   { x: 0,  y: 64, w: 32, h: 32 },
  "right-walk.001":   { x: 32, y: 64, w: 32, h: 32 },
  "right-walk.002":   { x: 64, y: 64, w: 32, h: 32 },
  "right-walk.003":   { x: 32, y: 64, w: 32, h: 32 },
  "right":            { x: 32, y: 64, w: 32, h: 32 },

  // Up walk + idle (row 3, y=96)
  "up-walk.000":      { x: 0,  y: 96, w: 32, h: 32 },
  "up-walk.001":      { x: 32, y: 96, w: 32, h: 32 },
  "up-walk.002":      { x: 64, y: 96, w: 32, h: 32 },
  "up-walk.003":      { x: 32, y: 96, w: 32, h: 32 },
  "up":               { x: 32, y: 96, w: 32, h: 32 },
};

export type Direction = "up" | "down" | "left" | "right";

/** Path to a character's individual sprite sheet (96×128 PNG with walk frames) */
function getSpritePath(characterName: string): string {
  return `/assets/characters/sprites/${characterName}.png`;
}

/**
 * Pre-load sprite sheets for a list of character names.
 * Call once when the simulation starts. Uses lazy-load internally:
 * images that aren't cached yet will begin loading in the background.
 */
export function initCharacterSprites(characterNames: string[]): void {
  for (const name of characterNames) {
    if (name) {
      loadImage(getSpritePath(name));
    }
  }
}

/**
 * Detect direction from movement delta.
 * In isometric view: dx>0 moves screen-right, dy>0 moves screen-down
 */
export function getDirection(dx: number, dy: number): Direction {
  if (dx === 0 && dy === 0) return "down";
  if (Math.abs(dx) >= Math.abs(dy)) {
    return dx > 0 ? "right" : "left";
  }
  return dy > 0 ? "down" : "up";
}

/** Get walk animation frame key based on direction and frame index */
export function getWalkFrame(direction: Direction, frameIndex: number): string {
  const idx = Math.abs(frameIndex) % 4;
  return `${direction}-walk.00${idx}`;
}

/** Get idle frame key for a direction */
export function getIdleFrame(direction: Direction): string {
  return direction;
}

/**
 * Draw a character sprite from their individual sprite sheet onto the canvas.
 *
 * Each character has their own 96×128 PNG with 3×4 grid of 32×32 walk frames.
 * The atlas.json frame coordinates are applied per-character.
 *
 * @param ctx - Canvas rendering context
 * @param characterName - Sprite character name (e.g. "Isabella_Rodriguez")
 * @param frameKey - Atlas frame key (e.g. "down-walk.002")
 * @param screenX - Screen X (isometric center of tile)
 * @param screenY - Screen Y (isometric center of tile)
 * @param scale - Render scale (1.5 = 48px from 32px source)
 * @returns true if drawn, false if sprite sheet not loaded
 */
export function drawCharacterSprite(
  ctx: CanvasRenderingContext2D,
  characterName: string,
  frameKey: string,
  screenX: number,
  screenY: number,
  scale: number = 1.5,
): boolean {
  if (!characterName) return false;

  const spritePath = getSpritePath(characterName);

  // Try to get cached image; triggers lazy load if not yet loaded
  let spriteSheet = getCachedImage(spritePath);
  if (!spriteSheet) {
    // Kick off loading for next frame
    loadImage(spritePath);
    return false;
  }

  const frame = ATLAS_FRAMES[frameKey];
  if (!frame) return false;

  // Verify the sprite sheet is large enough for the requested frame
  if (spriteSheet.width < frame.x + frame.w || spriteSheet.height < frame.y + frame.h) {
    return false;
  }

  const renderW = frame.w * scale;
  const renderH = frame.h * scale;

  // Center horizontally, anchor at feet
  const drawX = screenX - renderW / 2;
  const drawY = screenY - renderH + 4 * scale;

  ctx.drawImage(
    spriteSheet,
    frame.x, frame.y, frame.w, frame.h,
    drawX, drawY, renderW, renderH,
  );

  return true;
}
