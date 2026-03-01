"use client";

import React, { useState, useCallback, useEffect, useRef } from "react";
import { SimulationProvider, useSimulation } from "@/context/SimulationContext";
import ClubhouseView from "@/components/ui/ClubhouseView";
import ScenarioSetup from "@/components/ui/ScenarioSetup";
import type { RoomInfo, Locale } from "@/types/simulation";

function GameContent() {
  const {
    connect,
    connected,
    startSimulation,
    setLocale,
    setGameMode,
  } = useSimulation();
  const [mode, setMode] = useState<"setup" | "playing">("setup");
  const needsStart = useRef(false);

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
