"use client";

import React, {
  createContext,
  useContext,
  useEffect,
  useRef,
  useState,
  useCallback,
} from "react";
import { WebSocketManager } from "@/lib/websocket";
import { AudioManager } from "@/lib/audio";
import { API_BASE } from "@/lib/config";
import { eventBridge } from "@/components/game/EventBridge";
import type {
  WorldState,
  AgentState,
  SimulationEvent,
  TickUpdate,
  SimulationState,
  SpeechBubbleData,
  GameMode,
  Locale,
  RoomInfo,
} from "@/types/simulation";

interface SimulationContextValue {
  // State
  world: WorldState | null;
  agents: Record<string, AgentState>;
  tick: number;
  time: string;
  day: number;
  events: SimulationEvent[];
  connected: boolean;
  running: boolean;
  speed: number;

  // Room
  roomCode: string | null;
  gameMode: GameMode;
  locale: Locale;

  // Speech & voice
  speechBubbles: SpeechBubbleData[];
  audioManager: AudioManager;
  currentSpeaker: string | null;

  // Actions
  createRoom: (
    mode: GameMode,
    scenarioId: string,
    playerAgentName: string | null,
    locale: Locale
  ) => Promise<RoomInfo>;
  connect: () => void;
  disconnect: () => void;
  startSimulation: () => void;
  stopSimulation: () => void;
  setSpeed: (speed: number) => void;
  setLocale: (locale: Locale) => void;
  setGameMode: (mode: GameMode) => void;
}

const SimulationContext = createContext<SimulationContextValue | null>(null);

export function SimulationProvider({
  children,
}: {
  children: React.ReactNode;
}) {
  const wsRef = useRef<WebSocketManager | null>(null);
  const audioRef = useRef<AudioManager>(new AudioManager());

  const [world, setWorld] = useState<WorldState | null>(null);
  const worldRef = useRef<WorldState | null>(null);
  const [agents, setAgents] = useState<Record<string, AgentState>>({});
  const [tick, setTick] = useState(0);
  const [time, setTime] = useState("6:00 AM");
  const [day, setDay] = useState(1);
  const [events, setEvents] = useState<SimulationEvent[]>([]);
  const [connected, setConnected] = useState(false);
  const [running, setRunning] = useState(false);
  const [speed, setSpeedState] = useState(1);

  // Room state
  const [roomCode, setRoomCode] = useState<string | null>(null);
  const [gameMode, setGameMode] = useState<GameMode>("clubhouse");
  const [locale, setLocale] = useState<Locale>("en");

  // Speech bubbles
  const [speechBubbles, setSpeechBubbles] = useState<SpeechBubbleData[]>([]);
  const [currentSpeaker, setCurrentSpeaker] = useState<string | null>(null);

  // Track world context to detect changes
  const prevWorldContext = useRef<string>("");

  // Monotonic sequence counter stamped on every event for reliable dedup
  const eventSeqRef = useRef(0);

  // Global speech queue — drains at a steady pace regardless of tick speed
  const speechQueueRef = useRef<SimulationEvent[]>([]);
  const drainTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  // Initialize WebSocket
  useEffect(() => {
    const ws = new WebSocketManager();
    wsRef.current = ws;

    ws.on("connection", (data) => {
      setConnected(data.status === "connected");
    });

    ws.on("world_state", (data) => {
      const state = data as unknown as SimulationState;
      setWorld(state.world);
      worldRef.current = state.world;
      setAgents(state.agents);
      setTick(state.tick);
      setTime(state.world.time);
      setDay(state.world.day);

      // Tell Phaser which scenario is active for coordinate mapping
      eventBridge.emit("set-scenario", { scenarioId: state.world.id });
    });

    // When Phaser scene is ready, re-send current scenario so it doesn't
    // miss the initial set-scenario (which fires before scene exists)
    eventBridge.on("scene-ready", () => {
      if (wsRef.current) {
        const currentWorld = worldRef.current;
        if (currentWorld) {
          eventBridge.emit("set-scenario", { scenarioId: currentWorld.id });
        }
      }
    });

    // Speech queue drain — processes one queued speech event at a time
    const SPEECH_STAGGER_MS = 600; // 600ms gap between voice turns

    function drainNextSpeech() {
      const event = speechQueueRef.current.shift();
      if (!event) {
        drainTimerRef.current = null;
        setCurrentSpeaker(null);
        return;
      }

      const agentName = (event.agent_name as string) || event.agent_id;
      const text =
        (event.text as string) || (event.speech as string) || "";
      const audioBase64 = event.audio_base64 as string | undefined;
      const bubbleId = `${Date.now()}-${agentName}`;

      // ── Voice-first: show text only when audio starts playing ──
      // This function reveals the speaker's text in transcript + bubble
      const revealSpeech = (audioDurationMs?: number) => {
        const baseDuration = audioDurationMs
          ? audioDurationMs + 1500 // pad audio duration slightly
          : Math.max(5000, text.length * 80); // fallback for no audio

        // Set current speaker (triggers avatar glow in ClubhouseView)
        setCurrentSpeaker(agentName);

        // Add to transcript now that audio is playing
        setEvents((prev) => [...prev.slice(-50), event]);

        // Emit speech event to Phaser
        eventBridge.emit("speech-event", {
          agentId: event.agent_id,
          agentName,
          text,
          target: (event.target as string) || "",
          emotion: (event.emotion as string) || "",
        });

        // Create speech bubble in React state
        setSpeechBubbles((prev) => [
          ...prev.filter((b) => b.agentName !== agentName),
          {
            id: bubbleId,
            agentName,
            text,
            screenX: 0,
            screenY: 0,
            startTime: Date.now(),
            duration: baseDuration,
            fading: false,
          },
        ]);

        // Schedule bubble removal
        setTimeout(() => {
          setSpeechBubbles((prev) =>
            prev.map((b) =>
              b.id === bubbleId ? { ...b, fading: true } : b
            )
          );
          setTimeout(() => {
            setSpeechBubbles((prev) =>
              prev.filter((b) => b.id !== bubbleId)
            );
          }, 300);
        }, baseDuration);
      };

      if (audioBase64) {
        // Voice-first: start audio, reveal text when audio begins playing
        audioRef.current
          .playAgentSpeech(audioBase64)
          .then((durationMs) => {
            revealSpeech(durationMs);
          })
          .catch(() => {
            // Audio failed — show text anyway as fallback
            revealSpeech();
          });
      } else {
        // No audio available — show text immediately (text-only fallback)
        revealSpeech();
      }

      // Schedule next drain — short gap between turns
      // AudioManager queue already prevents overlap, so just add a brief pause
      drainTimerRef.current = setTimeout(drainNextSpeech, SPEECH_STAGGER_MS);
    }

    // Handle individual speech events (streamed in real-time from engine)
    // Voice-first: events are NOT added to transcript until audio starts playing.
    // This ensures text never renders before the voice is heard.
    ws.on("speech_event", (data) => {
      const event = (data as { event: SimulationEvent }).event;
      if (!event) return;

      // Stamp with sequence number
      event._seq = ++eventSeqRef.current;

      // Queue for speech drain — text will appear when audio starts playing
      speechQueueRef.current.push(event);
      if (!drainTimerRef.current) {
        drainNextSpeech();
      }
    });

    ws.on("tick_update", (data) => {
      const update = data as unknown as TickUpdate;
      setAgents(update.agents);
      setTick(update.tick);
      setTime(update.time);
      setDay(update.day);

      // Inject Game Master world context as an event when it changes
      const wc = update.world_context;
      if (wc && wc !== prevWorldContext.current) {
        prevWorldContext.current = wc;
        const contextEvent = {
          type: "world_event",
          description: wc,
          agent_id: "GameMaster",
          agent_name: "Game Master",
          _seq: ++eventSeqRef.current,
        } as SimulationEvent;
        setEvents((prev) => [...prev.slice(-50), contextEvent]);
      }

      // Emit tick data to Phaser via EventBridge
      eventBridge.emit("tick-update", {
        agents: update.agents,
        tick: update.tick,
        time: update.time,
        day: update.day,
      });

      // Also handle any events still attached to tick_update (backward compat)
      if (update.events && update.events.length > 0) {
        const speechEvents = update.events.filter(
          (e) => e.type === "agent_speech" || e.type === "moderator_message"
        );
        if (speechEvents.length > 0) {
          for (const evt of speechEvents) {
            evt._seq = ++eventSeqRef.current;
          }
          setEvents((prev) => [...prev.slice(-50), ...speechEvents]);
          speechQueueRef.current.push(...speechEvents);
          if (!drainTimerRef.current) {
            drainNextSpeech();
          }
        }
      }
    });

    return () => {
      ws.disconnect();
      // Clear speech queue and drain timer
      if (drainTimerRef.current) {
        clearTimeout(drainTimerRef.current);
        drainTimerRef.current = null;
      }
      speechQueueRef.current = [];
    };
  }, []);

  // ── Room Management ──

  const createRoom = useCallback(
    async (
      _mode: GameMode,
      scenarioId: string,
      _playerAgentName: string | null,
      loc: Locale
    ): Promise<RoomInfo> => {
      const res = await fetch(`${API_BASE}/api/rooms/create`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          scenario_id: scenarioId,
          locale: loc,
        }),
      });

      if (!res.ok) {
        const err = await res.json();
        throw new Error(err.detail || "Failed to create room");
      }

      const info: RoomInfo = await res.json();
      setRoomCode(info.room_code);
      setGameMode("clubhouse");
      setLocale(loc);

      // Set room code on websocket
      wsRef.current?.setRoomCode(info.room_code);

      return info;
    },
    []
  );

  const connect = useCallback(() => {
    wsRef.current?.connect();
  }, []);

  const disconnect = useCallback(() => {
    wsRef.current?.disconnect();
  }, []);

  const startSimulation = useCallback(() => {
    wsRef.current?.send({ type: "start_simulation" });
    setRunning(true);
  }, []);

  const stopSimulation = useCallback(() => {
    wsRef.current?.send({ type: "stop_simulation" });
    setRunning(false);
  }, []);

  const setSpeed = useCallback((newSpeed: number) => {
    wsRef.current?.send({ type: "speed_change", speed: newSpeed });
    setSpeedState(newSpeed);
  }, []);

  return (
    <SimulationContext.Provider
      value={{
        world,
        agents,
        tick,
        time,
        day,
        events,
        connected,
        running,
        speed,
        roomCode,
        gameMode,
        locale,
        speechBubbles,
        audioManager: audioRef.current,
        currentSpeaker,
        createRoom,
        connect,
        disconnect,
        startSimulation,
        stopSimulation,
        setSpeed,
        setLocale,
        setGameMode,
      }}
    >
      {children}
    </SimulationContext.Provider>
  );
}

export function useSimulation() {
  const context = useContext(SimulationContext);
  if (!context)
    throw new Error("useSimulation must be used within SimulationProvider");
  return context;
}
