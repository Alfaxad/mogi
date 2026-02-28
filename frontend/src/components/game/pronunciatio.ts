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
