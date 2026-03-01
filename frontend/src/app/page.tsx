"use client";

import React, { useState, useCallback, useEffect, useRef } from "react";
import { SimulationProvider, useSimulation } from "@/context/SimulationContext";
import ClubhouseView from "@/components/ui/ClubhouseView";
import ScenarioSetup from "@/components/ui/ScenarioSetup";
import type { RoomInfo, Locale } from "@/types/simulation";

function GameContent() {
  const {
    connect,
    disconnect,
    connected,
    startSimulation,
    stopSimulation,
    setLocale,
    setGameMode,
  } = useSimulation();
  const [mode, setMode] = useState<"setup" | "playing">("setup");
  const needsStart = useRef(false);

  // Handle browser Back button — return to setup screen
  useEffect(() => {
    const handlePopState = (e: PopStateEvent) => {
      if (!e.state || e.state.view !== "playing") {
        stopSimulation();
        disconnect();
        setMode("setup");
      }
    };
    window.addEventListener("popstate", handlePopState);
    return () => window.removeEventListener("popstate", handlePopState);
  }, [disconnect, stopSimulation]);

  // Start simulation once WebSocket is actually connected
  useEffect(() => {
    if (connected && needsStart.current) {
      needsStart.current = false;
      startSimulation();
    }
  }, [connected, startSimulation]);

  const handleStart = useCallback(
    (_roomInfo: RoomInfo, _playerAgent: string | null, locale: Locale) => {
      setGameMode("clubhouse");
      setLocale(locale);

      needsStart.current = true;
      connect();
      setMode("playing");
      window.history.pushState({ view: "playing" }, "");
    },
    [connect, setLocale, setGameMode]
  );

  if (mode === "setup") {
    return <ScenarioSetup onStart={handleStart} />;
  }

  // Always render ClubhouseView — Mogi is a voice agent platform
  return <ClubhouseView />;
}

export default function Home() {
  return (
    <SimulationProvider>
      <GameContent />
    </SimulationProvider>
  );
}
