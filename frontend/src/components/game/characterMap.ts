/**
 * Maps character sprites to Mogi room agents.
 * Each room has 10 agents; 25 unique character profiles available.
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

/** Room-to-character mapping (ordered to match default_agents array index) */
export const SCENARIO_CHARACTERS: Record<string, CharacterName[]> = {
  late_night_show: [
    "Latoya_Williams", "Tom_Moreno", "Maria_Lopez", "Ryan_Park",
    "Jennifer_Moore", "Giorgio_Rossi", "John_Lin", "Carmen_Ortiz",
    "Sam_Moore", "Isabella_Rodriguez",
  ],
  science_salon: [
    "Ayesha_Khan", "Adam_Smith", "Tamara_Taylor", "Klaus_Mueller",
    "Mei_Lin", "Francisco_Lopez", "Jane_Moreno", "Rajiv_Patel",
    "Abigail_Chen", "Carlos_Gomez",
  ],
  pitch_room: [
    "Mei_Lin", "Sam_Moore", "Ayesha_Khan", "Klaus_Mueller",
    "Latoya_Williams", "Wolfgang_Schulz", "Yuriko_Yamamoto",
    "Tom_Moreno", "Jennifer_Moore", "Rajiv_Patel",
  ],
  culture_club: [
    "Isabella_Rodriguez", "Eddy_Lin", "Carmen_Ortiz", "Francisco_Lopez",
    "Latoya_Williams", "John_Lin", "Jane_Moreno", "Hailey_Johnson",
    "Ryan_Park", "Maria_Lopez",
  ],
  game_night: [
    "Giorgio_Rossi", "Abigail_Chen", "Tom_Moreno", "Tamara_Taylor",
    "Carlos_Gomez", "Mei_Lin", "Arthur_Burton", "Carmen_Ortiz",
    "Sam_Moore", "Hailey_Johnson",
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
export function getPortraitPath(character: string): string {
  return `/assets/characters/sprites/${character}.png`;
}

/** Get the profile thumbnail path for a character */
export function getProfilePath(character: string): string {
  return `/assets/characters/profiles/${character}.png`;
}
