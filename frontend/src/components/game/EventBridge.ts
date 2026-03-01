/**
 * Typed event bus bridging React ↔ Phaser communication.
 * Singleton — import eventBridge from any module.
 */

import type { AgentState } from "@/types/simulation";

// Event payload types
export interface EventMap {
  /** Full tick data from WebSocket → Phaser scene */
  "tick-update": {
    agents: Record<string, AgentState>;
    tick: number;
    time: string;
    day: number;
  };
  /** Agent clicked in Phaser → React UI */
  "agent-clicked": { agentId: string };
  /** React tells Phaser to highlight an agent */
  "select-agent": { agentId: string | null };
  /** Camera position changed in Phaser → React */
  "camera-changed": { x: number; y: number; zoom: number };
  /** Agent speech event → Phaser speech bubble */
  "speech-event": {
    agentId: string;
    agentName: string;
    text: string;
    target: string;
    emotion: string;
  };
  /** Pronunciatio update (emoji/action above character) */
  "pronunciatio": {
    agentId: string;
    emoji: string;
    description: string;
  };
  /** Phaser scene fully ready */
  "scene-ready": void;
  /** React tells Phaser to pan camera to an agent */
  "focus-agent": { agentId: string };
  /** Keyboard capture toggle (disable Phaser keys when chat focused) */
  "keyboard-capture": { enabled: boolean };
  /** Set the active scenario for coordinate mapping */
  "set-scenario": { scenarioId: string };
}

type Handler<T> = (data: T) => void;

class EventBridge {
  private listeners = new Map<string, Set<Handler<unknown>>>();

  on<K extends keyof EventMap>(
    event: K,
    handler: Handler<EventMap[K]>,
  ): () => void {
    const key = event as string;
    if (!this.listeners.has(key)) {
      this.listeners.set(key, new Set());
    }
    const set = this.listeners.get(key)!;
    set.add(handler as Handler<unknown>);

    // Return unsubscribe function
    return () => {
      set.delete(handler as Handler<unknown>);
      if (set.size === 0) this.listeners.delete(key);
    };
  }

  emit<K extends keyof EventMap>(
    event: K,
    ...[data]: EventMap[K] extends void ? [] : [EventMap[K]]
  ): void {
    const set = this.listeners.get(event as string);
    if (!set) return;
    for (const handler of set) {
      handler(data as unknown);
    }
  }

  /** Remove all listeners (useful for cleanup) */
  clear(): void {
    this.listeners.clear();
  }
}

/** Singleton instance */
export const eventBridge = new EventBridge();
