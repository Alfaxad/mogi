/**
 * Day/night lighting system for isometric world.
 * Adapted from isometric-city's lightingSystem.ts.
 *
 * Creates atmospheric lighting overlay based on time of day.
 */

// ============================================================================
// Time-Based Calculations
// ============================================================================

/**
 * Calculate darkness level based on hour (0-23).
 * Returns 0 for full daylight, 1 for full night.
 */
export function getDarkness(hour: number): number {
  // Full daylight: 7 AM - 6 PM
  if (hour >= 7 && hour < 18) return 0;

  // Dawn transition: 5 AM - 7 AM
  if (hour >= 5 && hour < 7) {
    return 1 - (hour - 5) / 2;
  }

  // Dusk transition: 6 PM - 8 PM
  if (hour >= 18 && hour < 20) {
    return (hour - 18) / 2;
  }

  // Full night: 8 PM - 5 AM
  return 1;
}

/**
 * Get ambient light color based on time of day.
 * Returns RGB values for the lighting overlay.
 */
export function getAmbientColor(hour: number): { r: number; g: number; b: number } {
  // Daylight (7 AM - 5 PM): warm white
  if (hour >= 7 && hour < 17) {
    return { r: 255, g: 255, b: 255 };
  }

  // Golden hour (5 PM - 6 PM): warm orange
  if (hour >= 17 && hour < 18) {
    const t = hour - 17;
    return {
      r: Math.round(255 - t * 155),
      g: Math.round(255 - t * 185),
      b: Math.round(255 - t * 165),
    };
  }

  // Dusk (6 PM - 8 PM): deepening blue
  if (hour >= 18 && hour < 20) {
    const t = (hour - 18) / 2;
    return {
      r: Math.round(100 - t * 80),
      g: Math.round(70 - t * 40),
      b: Math.round(90 + t * 10),
    };
  }

  // Night (8 PM - 4 AM): deep blue
  if (hour >= 20 || hour < 4) {
    return { r: 15, g: 20, b: 50 };
  }

  // Pre-dawn (4 AM - 5 AM): slight purple hint
  if (hour >= 4 && hour < 5) {
    const t = hour - 4;
    return {
      r: Math.round(15 + t * 45),
      g: Math.round(20 + t * 20),
      b: Math.round(50 + t * 40),
    };
  }

  // Dawn (5 AM - 7 AM): warm transition
  if (hour >= 5 && hour < 7) {
    const t = (hour - 5) / 2;
    return {
      r: Math.round(60 + t * 195),
      g: Math.round(40 + t * 215),
      b: Math.round(90 + t * 165),
    };
  }

  return { r: 255, g: 255, b: 255 };
}

// ============================================================================
// Rendering
// ============================================================================

/**
 * Draw the lighting overlay on the UI canvas.
 * This creates the atmospheric day/night effect.
 */
export function drawLightingOverlay(
  ctx: CanvasRenderingContext2D,
  canvasWidth: number,
  canvasHeight: number,
  hour: number
): void {
  const darkness = getDarkness(hour);

  // Skip if full daylight
  if (darkness <= 0.01) return;

  const ambient = getAmbientColor(hour);

  // Apply semi-transparent overlay
  // During transition hours, use lower opacity for subtlety
  const maxOpacity = 0.65;
  const opacity = darkness * maxOpacity;

  ctx.fillStyle = `rgba(${ambient.r}, ${ambient.g}, ${ambient.b}, ${opacity})`;
  ctx.fillRect(0, 0, canvasWidth, canvasHeight);
}

/**
 * Parse a time string like "7:00 AM" or "19:30" into an hour (0-23).
 */
export function parseTimeToHour(timeStr: string): number {
  if (!timeStr) return 12; // Default to noon

  // Try "H:MM AM/PM" format
  const amPmMatch = timeStr.match(/(\d{1,2}):(\d{2})\s*(AM|PM|am|pm)/);
  if (amPmMatch) {
    let hour = parseInt(amPmMatch[1], 10);
    const isPM = amPmMatch[3].toUpperCase() === "PM";
    if (isPM && hour !== 12) hour += 12;
    if (!isPM && hour === 12) hour = 0;
    return hour;
  }

  // Try "H:MM" 24-hour format
  const h24Match = timeStr.match(/(\d{1,2}):(\d{2})/);
  if (h24Match) {
    return parseInt(h24Match[1], 10);
  }

  return 12;
}

/**
 * Get a human-readable description of the time of day.
 */
export function getTimeOfDayLabel(hour: number): string {
  if (hour >= 5 && hour < 7) return "Dawn";
  if (hour >= 7 && hour < 12) return "Morning";
  if (hour >= 12 && hour < 14) return "Midday";
  if (hour >= 14 && hour < 17) return "Afternoon";
  if (hour >= 17 && hour < 20) return "Evening";
  if (hour >= 20 && hour < 23) return "Night";
  return "Late Night";
}

/**
 * Get a CSS gradient background color based on time of day.
 * Useful for UI elements that should match the lighting.
 */
export function getSkyGradient(hour: number): string {
  if (hour >= 7 && hour < 17) {
    return "linear-gradient(180deg, #87CEEB 0%, #E0F0FF 100%)";
  }
  if (hour >= 17 && hour < 20) {
    return "linear-gradient(180deg, #FF6B35 0%, #FFB347 50%, #2C3E50 100%)";
  }
  if (hour >= 20 || hour < 5) {
    return "linear-gradient(180deg, #0C1445 0%, #1A1A2E 100%)";
  }
  // Dawn
  return "linear-gradient(180deg, #FF9A76 0%, #FFD4A2 50%, #87CEEB 100%)";
}
