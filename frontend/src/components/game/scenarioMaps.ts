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
  agent_town: {
    originX: 50,
    originY: 35,
    gridWidth: 30,
    gridHeight: 30,
    cameraStartX: 65 * 32, // center of the 30×30 area
    cameraStartY: 50 * 32,
    initialZoom: 1,
  },
  college_dorm: {
    originX: 8,
    originY: 8,
    gridWidth: 30,
    gridHeight: 30,
    cameraStartX: 23 * 32,
    cameraStartY: 23 * 32,
    initialZoom: 1,
  },
  startup_office: {
    originX: 85,
    originY: 25,
    gridWidth: 30,
    gridHeight: 30,
    cameraStartX: 100 * 32,
    cameraStartY: 40 * 32,
    initialZoom: 1,
  },
  debate_club: {
    originX: 45,
    originY: 60,
    gridWidth: 30,
    gridHeight: 30,
    cameraStartX: 60 * 32,
    cameraStartY: 75 * 32,
    initialZoom: 1,
  },
  dinner_table: {
    originX: 100,
    originY: 5,
    gridWidth: 20,
    gridHeight: 20,
    cameraStartX: 110 * 32,
    cameraStartY: 15 * 32,
    initialZoom: 1.2,
  },
};

/** Default config used when scenario ID is unknown */
const DEFAULT_CONFIG: ScenarioMapConfig = {
  originX: 50,
  originY: 35,
  gridWidth: 30,
  gridHeight: 30,
  cameraStartX: 65 * 32,
  cameraStartY: 50 * 32,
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
