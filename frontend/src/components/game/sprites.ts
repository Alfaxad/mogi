import { Camera, gridToScreen } from "./rendering";

export function drawAgent(
  ctx: CanvasRenderingContext2D,
  gridX: number,
  gridY: number,
  camera: Camera,
  appearance: { shirt_color: string; hair_color: string; skin_color: string },
  name: string,
  emotion: string,
  isSelected: boolean,
  isPlayerControlled: boolean
): void {
  const [sx, sy] = gridToScreen(gridX, gridY, camera);
  const radius = 8 * camera.zoom;

  // Shadow
  ctx.beginPath();
  ctx.ellipse(
    sx,
    sy + radius * 0.3,
    radius * 1.2,
    radius * 0.4,
    0,
    0,
    Math.PI * 2
  );
  ctx.fillStyle = "rgba(0,0,0,0.2)";
  ctx.fill();

  // Body (shirt color)
  ctx.beginPath();
  ctx.arc(sx, sy - radius * 0.5, radius, 0, Math.PI * 2);
  ctx.fillStyle = appearance.shirt_color;
  ctx.fill();

  // Head (skin color)
  ctx.beginPath();
  ctx.arc(sx, sy - radius * 1.8, radius * 0.6, 0, Math.PI * 2);
  ctx.fillStyle = appearance.skin_color;
  ctx.fill();

  // Hair
  ctx.beginPath();
  ctx.arc(sx, sy - radius * 2.1, radius * 0.5, Math.PI, Math.PI * 2);
  ctx.fillStyle = appearance.hair_color;
  ctx.fill();

  // Selection ring
  if (isSelected) {
    ctx.beginPath();
    ctx.arc(sx, sy - radius * 0.5, radius * 1.5, 0, Math.PI * 2);
    ctx.strokeStyle = "#fbbf24";
    ctx.lineWidth = 2;
    ctx.stroke();
  }

  // Player indicator
  if (isPlayerControlled) {
    ctx.beginPath();
    ctx.moveTo(sx, sy - radius * 3.5);
    ctx.lineTo(sx - 3, sy - radius * 3);
    ctx.lineTo(sx + 3, sy - radius * 3);
    ctx.closePath();
    ctx.fillStyle = "#fbbf24";
    ctx.fill();
  }

  // Name label
  const fontSize = Math.max(9, 11 * camera.zoom);
  ctx.font = `${fontSize}px sans-serif`;
  ctx.textAlign = "center";
  ctx.fillStyle = "white";
  ctx.strokeStyle = "rgba(0,0,0,0.7)";
  ctx.lineWidth = 3;
  ctx.strokeText(name, sx, sy - radius * 2.8);
  ctx.fillText(name, sx, sy - radius * 2.8);

  // Emotion emoji
  if (emotion && emotion !== "neutral") {
    ctx.font = `${14 * camera.zoom}px sans-serif`;
    ctx.fillText(emotion.slice(0, 2), sx, sy - radius * 3.8);
  }
}

export function drawObject(
  ctx: CanvasRenderingContext2D,
  gridX: number,
  gridY: number,
  camera: Camera,
  _name: string
): void {
  const [sx, sy] = gridToScreen(gridX, gridY, camera);
  const size = 4 * camera.zoom;

  ctx.beginPath();
  ctx.rect(sx - size, sy - size, size * 2, size * 2);
  ctx.fillStyle = "rgba(139, 92, 246, 0.6)";
  ctx.fill();
  ctx.strokeStyle = "rgba(139, 92, 246, 0.8)";
  ctx.lineWidth = 1;
  ctx.stroke();
}
