"use client";

import React, { useState, useCallback } from "react";
import { SimulationProvider, useSimulation } from "@/context/SimulationContext";
import IsometricCanvas from "@/components/game/IsometricCanvas";
import ChatSidebar from "@/components/ui/ChatSidebar";
import WorldHUD from "@/components/ui/WorldHUD";
import AgentInfoPanel from "@/components/ui/AgentInfoPanel";
import ScenarioSetup from "@/components/ui/ScenarioSetup";
import SpeechBubble from "@/components/game/SpeechBubble";
import EventLog from "@/components/ui/EventLog";
import type { Camera } from "@/components/game/rendering";
import type { RoomInfo, Locale } from "@/types/simulation";

function GameContent() {
  const {
    connect,
    startSimulation,
    setPlayerAgent,
    setLocale,
    setGameMode,
    speechBubbles,
    gameMode,
    roomCode,
  } = useSimulation();
  const [mode, setMode] = useState<"setup" | "playing">("setup");
  const [selectedAgent, setSelectedAgent] = useState<string | null>(null);
  const [cameraState, setCameraState] = useState<{ camera: Camera; w: number; h: number }>({
    camera: { x: 0, y: 0, zoom: 1 },
    w: 800,
    h: 600,
  });

  const handleCameraChange = useCallback((camera: Camera, w: number, h: number) => {
    setCameraState({ camera, w, h });
  }, []);

  const handleStart = useCallback(
    (roomInfo: RoomInfo, playerAgent: string | null, locale: Locale) => {
      setGameMode(roomInfo.mode);
      setLocale(locale);
      if (playerAgent) {
        setPlayerAgent(playerAgent);
      }

      // WebSocket room code is already set by createRoom/joinRoom in context
      // but if not, set it now via the websocket manager
      connect();
      setTimeout(() => {
        startSimulation();
      }, 500);
      setMode("playing");
    },
    [connect, startSimulation, setPlayerAgent, setLocale, setGameMode]
  );

  if (mode === "setup") {
    return <ScenarioSetup onStart={handleStart} />;
  }

  return (
    <div className="flex h-screen bg-background">
      <div className="flex-1 relative">
        <WorldHUD />
        <div className="absolute inset-0 top-12">
          <IsometricCanvas
            onAgentClick={setSelectedAgent}
            selectedAgent={selectedAgent}
            onCameraChange={handleCameraChange}
          />

          {/* Speech bubbles overlaid on canvas */}
          {speechBubbles.map((bubble) => (
            <SpeechBubble key={bubble.id} bubble={bubble} />
          ))}
        </div>
        {selectedAgent && (
          <AgentInfoPanel
            agentName={selectedAgent}
            onClose={() => setSelectedAgent(null)}
          />
        )}

        {/* Room code display for multiplayer */}
        {roomCode && gameMode !== "single" && (
          <div className="absolute top-16 right-4 glass-panel rounded-lg px-3 py-2 z-10">
            <p className="text-[10px] text-muted-foreground uppercase tracking-wider">
              Room Code
            </p>
            <p className="text-lg font-mono font-bold text-primary tracking-widest">
              {roomCode}
            </p>
          </div>
        )}

        {/* Event log overlay */}
        <EventLog />

      </div>
      <ChatSidebar />
    </div>
  );
}

export default function Home() {
  return (
    <SimulationProvider>
      <GameContent />
    </SimulationProvider>
  );
}
