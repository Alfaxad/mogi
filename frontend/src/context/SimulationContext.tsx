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
  playerAgent: string | null;

  // Room
  roomCode: string | null;
  gameMode: GameMode;
  locale: Locale;

  // Speech & voice
  speechBubbles: SpeechBubbleData[];
  audioManager: AudioManager;

  // Actions
  createRoom: (
    mode: GameMode,
    scenarioId: string,
    playerAgentName: string | null,
    locale: Locale
  ) => Promise<RoomInfo>;
  joinRoom: (code: string) => Promise<RoomInfo>;
  connect: () => void;
  disconnect: () => void;
  sendAdvisorMessage: (agentName: string, message: string) => void;
  startSimulation: () => void;
  stopSimulation: () => void;
  setSpeed: (speed: number) => void;
  setPlayerAgent: (name: string) => void;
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
  const [agents, setAgents] = useState<Record<string, AgentState>>({});
  const [tick, setTick] = useState(0);
  const [time, setTime] = useState("6:00 AM");
  const [day, setDay] = useState(1);
  const [events, setEvents] = useState<SimulationEvent[]>([]);
  const [connected, setConnected] = useState(false);
  const [running, setRunning] = useState(false);
  const [speed, setSpeedState] = useState(1);
  const [playerAgent, setPlayerAgent] = useState<string | null>(null);

  // Room state
  const [roomCode, setRoomCode] = useState<string | null>(null);
  const [gameMode, setGameMode] = useState<GameMode>("single");
  const [locale, setLocale] = useState<Locale>("en");

  // Speech bubbles
  const [speechBubbles, setSpeechBubbles] = useState<SpeechBubbleData[]>([]);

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
      setAgents(state.agents);
      setTick(state.tick);
      setTime(state.world.time);
      setDay(state.world.day);

      // Tell Phaser which scenario is active for coordinate mapping
      eventBridge.emit("set-scenario", { scenarioId: state.world.id });
    });

    ws.on("tick_update", (data) => {
      const update = data as unknown as TickUpdate;
      setAgents(update.agents);
      setTick(update.tick);
      setTime(update.time);
      setDay(update.day);
      setEvents((prev) => [...prev.slice(-50), ...update.events]);

      // Emit tick data to Phaser via EventBridge
      eventBridge.emit("tick-update", {
        agents: update.agents,
        tick: update.tick,
        time: update.time,
        day: update.day,
      });

      // Process speech events for bubbles
      for (const event of update.events) {
        if (event.type === "agent_speech") {
          const agentName = (event.agent_name as string) || event.agent_id;
          const text = (event.speech as string) || "";
          const audioBase64 = event.audio_base64 as string | undefined;

          // Emit speech event to Phaser
          eventBridge.emit("speech-event", {
            agentId: event.agent_id,
            agentName,
            text,
            emotion: (event.emotion as string) || "",
          });

          // Create speech bubble
          const bubbleId = `${Date.now()}-${agentName}`;
          const baseDuration = Math.max(2000, text.length * 60);

          setSpeechBubbles((prev) => [
            ...prev.filter((b) => b.agentName !== agentName), // one bubble per agent
            {
              id: bubbleId,
              agentName,
              text,
              screenX: 0, // updated by canvas
              screenY: 0,
              startTime: Date.now(),
              duration: baseDuration,
              fading: false,
            },
          ]);

          // Play audio if present
          if (audioBase64) {
            audioRef.current
              .playAgentSpeech(audioBase64)
              .then((durationMs) => {
                // Extend bubble to match audio duration
                setSpeechBubbles((prev) =>
                  prev.map((b) =>
                    b.id === bubbleId
                      ? { ...b, duration: Math.max(b.duration, durationMs) }
                      : b
                  )
                );
              })
              .catch(() => {
                /* graceful degradation */
              });
          }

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
        }
      }
    });

    return () => {
      ws.disconnect();
    };
  }, []);

  // ── Room Management ──

  const createRoom = useCallback(
    async (
      mode: GameMode,
      scenarioId: string,
      playerAgentName: string | null,
      loc: Locale
    ): Promise<RoomInfo> => {
      const res = await fetch("/api/rooms/create", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          scenario_id: scenarioId,
          player_agent_name: playerAgentName,
          mode,
          locale: loc,
        }),
      });

      if (!res.ok) {
        const err = await res.json();
        throw new Error(err.detail || "Failed to create room");
      }

      const info: RoomInfo = await res.json();
      setRoomCode(info.room_code);
      setGameMode(mode);
      setLocale(loc);

      // Set room code on websocket
      wsRef.current?.setRoomCode(info.room_code);

      return info;
    },
    []
  );

  const joinRoom = useCallback(
    async (code: string): Promise<RoomInfo> => {
      const res = await fetch(`/api/rooms/${code}/join`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({}),
      });

      if (!res.ok) {
        const err = await res.json();
        throw new Error(err.detail || "Room not found");
      }

      const info: RoomInfo = await res.json();
      setRoomCode(info.room_code);
      setGameMode(info.mode);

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

  const sendAdvisorMessage = useCallback(
    (agentName: string, message: string) => {
      wsRef.current?.send({
        type: "advisor_message",
        agent_name: agentName,
        content: message,
      });
    },
    []
  );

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
        playerAgent,
        roomCode,
        gameMode,
        locale,
        speechBubbles,
        audioManager: audioRef.current,
        createRoom,
        joinRoom,
        connect,
        disconnect,
        sendAdvisorMessage,
        startSimulation,
        stopSimulation,
        setSpeed,
        setPlayerAgent,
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
