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
import type {
  WorldState,
  AgentState,
  SimulationEvent,
  TickUpdate,
  SimulationState,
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

  // Actions
  connect: () => void;
  disconnect: () => void;
  sendAdvisorMessage: (agentName: string, message: string) => void;
  startSimulation: () => void;
  stopSimulation: () => void;
  setSpeed: (speed: number) => void;
  setPlayerAgent: (name: string) => void;
}

const SimulationContext = createContext<SimulationContextValue | null>(null);

export function SimulationProvider({
  children,
}: {
  children: React.ReactNode;
}) {
  const wsRef = useRef<WebSocketManager | null>(null);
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
    });

    ws.on("tick_update", (data) => {
      const update = data as unknown as TickUpdate;
      setAgents(update.agents);
      setTick(update.tick);
      setTime(update.time);
      setDay(update.day);
      setEvents((prev) => [...prev.slice(-50), ...update.events]);
    });

    return () => {
      ws.disconnect();
    };
  }, []);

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
        connect,
        disconnect,
        sendAdvisorMessage,
        startSimulation,
        stopSimulation,
        setSpeed,
        setPlayerAgent,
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
