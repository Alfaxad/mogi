/**
 * Scenario map configurations — maps backend grid coordinates
 * to positions on the_ville tilemap (140×100 tiles).
 *
 * Each scenario uses an abstract grid (30×30 or 20×20) on the backend.
 * This module provides coordinate transforms to place agents on the
 * appropriate region of the_ville map.
 */

export interface ScenarioMapConfig {
  /** Top-left tile coordinate where this scenario's area begins */
  originX: number;
  originY: number;
  /** Backend grid dimensions */
  gridWidth: number;
  gridHeight: number;
  /** Camera starting position in pixels */
  cameraStartX: number;
  cameraStartY: number;
  /** Initial camera zoom */
  initialZoom: number;
}

/**
 * Map regions on the_ville (140×100) for each scenario.
 * Each scenario occupies a distinct area of the tilemap.
 */
export const SCENARIO_MAP_CONFIGS: Record<string, ScenarioMapConfig> = {
  // Region 4 interior (57-70, 43-53) — town center shops/library area
  agent_town: {
    originX: 53,
    originY: 27,
    gridWidth: 30,
    gridHeight: 30,
    cameraStartX: 61 * 32, // center on agent cluster
    cameraStartY: 47 * 32,
    initialZoom: 1,
  },
  // Region 0 interior (15-42, 18-34) — large multi-room dorm building
  college_dorm: {
    originX: 10,
    originY: 18,
    gridWidth: 30,
    gridHeight: 30,
    cameraStartX: 28 * 32, // center on agent cluster
    cameraStartY: 26 * 32,
    initialZoom: 1,
  },
  // Region 1 interior (106-132, 45-62) — large office/commercial building
  startup_office: {
    originX: 104,
    originY: 43,
    gridWidth: 30,
    gridHeight: 30,
    cameraStartX: 116 * 32, // center on agent cluster
    cameraStartY: 52 * 32,
    initialZoom: 1,
  },
  // Region 6 interior (51-62, 65-75) — house/meeting room
  debate_club: {
    originX: 45,
    originY: 60,
    gridWidth: 30,
    gridHeight: 30,
    cameraStartX: 55 * 32, // center on agent cluster
    cameraStartY: 69 * 32,
    initialZoom: 1,
  },
  // Region 5 interior (72-83, 13-26) — cozy house interior
  dinner_table: {
    originX: 68,
    originY: 11,
    gridWidth: 20,
    gridHeight: 20,
    cameraStartX: 77 * 32, // center on agent cluster
    cameraStartY: 19 * 32,
    initialZoom: 1.2,
  },
};

/** Default config used when scenario ID is unknown */
const DEFAULT_CONFIG: ScenarioMapConfig = {
  originX: 53,
  originY: 27,
  gridWidth: 30,
  gridHeight: 30,
  cameraStartX: 61 * 32,
  cameraStartY: 47 * 32,
  initialZoom: 1,
};

/**
 * Get the map config for a scenario.
 */
export function getScenarioConfig(scenarioId: string): ScenarioMapConfig {
  return SCENARIO_MAP_CONFIGS[scenarioId] ?? DEFAULT_CONFIG;
}

/**
 * Transform a backend grid coordinate to the_ville tile coordinate.
 */
export function gridToTile(
  gridX: number,
  gridY: number,
  config: ScenarioMapConfig,
): [number, number] {
  // Clamp to grid bounds
  const clampedX = Math.max(0, Math.min(gridX, config.gridWidth - 1));
  const clampedY = Math.max(0, Math.min(gridY, config.gridHeight - 1));
  return [config.originX + clampedX, config.originY + clampedY];
}

/**
 * Transform a backend grid coordinate to pixel position on the_ville.
 * Returns center of the tile for sprite placement.
 */
export function gridToPixel(
  gridX: number,
  gridY: number,
  config: ScenarioMapConfig,
): [number, number] {
  const [tileX, tileY] = gridToTile(gridX, gridY, config);
  return [tileX * 32 + 16, tileY * 32 + 32];
}
