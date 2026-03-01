// TypeScript interfaces matching backend data models

export interface TileData {
  x: number;
  y: number;
  type: "grass" | "road" | "water" | "building" | "floor";
  zone_id: string | null;
  building_type: string | null;
  object_id: string | null;
}

export interface ZoneData {
  id: string;
  name: string;
  description: string;
  tiles: [number, number][];
  objects: string[];
}

export interface InteractiveObjectData {
  id: string;
  name: string;
  description: string;
  x: number;
  y: number;
  zone_id: string;
  actions: string[];
}

export interface AgentAppearance {
  skin_color: string;
  hair_color: string;
  hair_style: string;
  shirt_color: string;
  pants_color: string;
  accessory: string | null;
}

export interface ScheduleItem {
  activity: string;
  duration: number;
}

export interface AgentState {
  id: string;
  name: string;
  display_name?: string;  // Locale-aware display name (Japanese when locale=ja)
  role: string;
  role_display?: string;  // Locale-aware role
  appearance: AgentAppearance;
  location: [number, number];
  action: string;
  action_description: string;
  emotion: string;
  chatting_with: string | null;
  is_player_controlled: boolean;
  current_schedule_item: string | null;
  upcoming_schedule: ScheduleItem[];
  daily_plan: string[];
  movement_path: [number, number][];
  facing_direction: "up" | "down" | "left" | "right";
  action_emoji: string;
  sprite_character: string;
}

export interface WorldState {
  id: string;
  name: string;
  grid_width: number;
  grid_height: number;
  tiles: TileData[][];
  zones: ZoneData[];
  objects: InteractiveObjectData[];
  time: string;
  day: number;
  weather: string;
}

export interface SimulationState {
  type: "world_state";
  world: WorldState;
  agents: Record<string, AgentState>;
  tick: number;
}

export interface TickUpdate {
  type: "tick_update";
  tick: number;
  time: string;
  day: number;
  agents: Record<string, AgentState>;
  events: SimulationEvent[];
  world_context?: string;
}

export interface SimulationEvent {
  type: "agent_action" | "agent_speech" | "chat_response" | "agent_reflection" | "world_event" | "moderator_message";
  agent_id: string;
  [key: string]: unknown;
}

/** Speech event with optional voice audio */
export interface AgentSpeechEvent extends SimulationEvent {
  type: "agent_speech";
  agent_id: string;
  /** Character name for display in transcript */
  agent_name?: string;
  text: string;
  target: string;
  emotion?: string;
  /** @deprecated Use text instead */
  speech?: string;
  /** @deprecated Use target instead */
  partner?: string;
  /** Base64-encoded MP3 audio for voice playback */
  audio_base64?: string;
}

/** Active speech bubble shown on the isometric canvas */
export interface SpeechBubbleData {
  id: string;
  agentName: string;
  text: string;
  screenX: number;
  screenY: number;
  startTime: number;
  duration: number; // ms
  fading: boolean;
}

/** Room info returned from the API */
export interface RoomInfo {
  room_code: string;
  world: string;
  agents: string[];
  player_agent: string | null;
  mode: GameMode;
  voice_enabled: boolean;
}

export type GameMode = "clubhouse";
export type Locale = "en" | "ja";

export interface ScenarioSummary {
  id: string;
  name: string;
  name_ja?: string;
  description: string;
  description_ja?: string;
  agent_count: number;
  seed_topics?: string[];
}

export interface ScenarioTemplate extends ScenarioSummary {
  environment: string;
  default_agents: {
    name: string;
    role: string;
    sprite_character: string;
    personality: {
      traits: string[];
      backstory: string;
      speech_style?: string;
    };
  }[];
  sprite_characters?: string[];
  seed_topics?: string[];
}
