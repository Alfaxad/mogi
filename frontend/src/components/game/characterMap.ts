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
export function getPortraitPath(character: string): string {
  return `/assets/characters/sprites/${character}.png`;
}

/** Get the profile thumbnail path for a character */
export function getProfilePath(character: string): string {
  return `/assets/characters/profiles/${character}.png`;
}
