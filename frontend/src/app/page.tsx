"use client";

import React, { useState, useCallback } from "react";
import { SimulationProvider, useSimulation } from "@/context/SimulationContext";
import IsometricCanvas from "@/components/game/IsometricCanvas";
import ChatSidebar from "@/components/ui/ChatSidebar";
import WorldHUD from "@/components/ui/WorldHUD";
import AgentInfoPanel from "@/components/ui/AgentInfoPanel";
import ScenarioSetup from "@/components/ui/ScenarioSetup";

function GameContent() {
  const { connect, startSimulation, setPlayerAgent } = useSimulation();
  const [mode, setMode] = useState<"setup" | "playing">("setup");
  const [selectedAgent, setSelectedAgent] = useState<string | null>(null);

  const handleStart = useCallback(
    (_scenarioId: string, playerAgent: string, _apiKey: string) => {
      setPlayerAgent(playerAgent);
      connect();
      // Small delay to let WebSocket connect before starting
      setTimeout(() => {
        startSimulation();
      }, 500);
      setMode("playing");
    },
    [connect, startSimulation, setPlayerAgent]
  );

  if (mode === "setup") {
    return <ScenarioSetup onStart={handleStart} />;
  }

  return (
    <div className="flex h-screen bg-gray-950">
      <div className="flex-1 relative">
        <WorldHUD />
        <div className="absolute inset-0 top-12">
          <IsometricCanvas
            onAgentClick={setSelectedAgent}
            selectedAgent={selectedAgent}
          />
        </div>
        {selectedAgent && (
          <AgentInfoPanel
            agentName={selectedAgent}
            onClose={() => setSelectedAgent(null)}
          />
        )}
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
