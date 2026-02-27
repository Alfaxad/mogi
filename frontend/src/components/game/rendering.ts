// Isometric constants
export const TILE_WIDTH = 64;
export const TILE_HEIGHT = 38; // ~0.6 aspect ratio
export const HALF_TILE_W = TILE_WIDTH / 2;
export const HALF_TILE_H = TILE_HEIGHT / 2;

// Tile colors by type
export const TILE_COLORS: Record<string, string> = {
  grass: "#7ec850",
  road: "#b8a88a",
  water: "#4a9eff",
  building: "#8b7355",
  floor: "#d4c5a9",
};

// Zone highlight colors (semi-transparent)
export const ZONE_COLORS: Record<string, string> = {
  town_square: "rgba(255, 215, 0, 0.15)",
  cafe: "rgba(139, 69, 19, 0.15)",
  market: "rgba(255, 140, 0, 0.15)",
  park: "rgba(34, 139, 34, 0.15)",
  library: "rgba(70, 130, 180, 0.15)",
  workshop: "rgba(178, 34, 34, 0.15)",
  homes_north: "rgba(147, 112, 219, 0.15)",
  homes_east: "rgba(147, 112, 219, 0.15)",
};

export interface Camera {
  x: number;
  y: number;
  zoom: number;
}

export function gridToScreen(
  gridX: number,
  gridY: number,
  camera: Camera
): [number, number] {
  const isoX = (gridX - gridY) * HALF_TILE_W * camera.zoom;
  const isoY = (gridX + gridY) * HALF_TILE_H * camera.zoom;
  return [isoX + camera.x, isoY + camera.y];
}

export function screenToGrid(
  screenX: number,
  screenY: number,
  camera: Camera
): [number, number] {
  const relX = (screenX - camera.x) / camera.zoom;
  const relY = (screenY - camera.y) / camera.zoom;
  const gridX = (relX / HALF_TILE_W + relY / HALF_TILE_H) / 2;
  const gridY = (relY / HALF_TILE_H - relX / HALF_TILE_W) / 2;
  return [Math.round(gridX), Math.round(gridY)];
}

export function drawIsometricTile(
  ctx: CanvasRenderingContext2D,
  screenX: number,
  screenY: number,
  color: string,
  zoom: number,
  strokeColor?: string
): void {
  const w = HALF_TILE_W * zoom;
  const h = HALF_TILE_H * zoom;

  ctx.beginPath();
  ctx.moveTo(screenX, screenY - h);
  ctx.lineTo(screenX + w, screenY);
  ctx.lineTo(screenX, screenY + h);
  ctx.lineTo(screenX - w, screenY);
  ctx.closePath();

  ctx.fillStyle = color;
  ctx.fill();

  if (strokeColor) {
    ctx.strokeStyle = strokeColor;
    ctx.lineWidth = 0.5;
    ctx.stroke();
  }
}
