"use client";

import React from "react";
import { useSimulation } from "@/context/SimulationContext";

interface AgentInfoPanelProps {
  agentName: string;
  onClose: () => void;
}

export default function AgentInfoPanel({
  agentName,
  onClose,
}: AgentInfoPanelProps) {
  const { agents } = useSimulation();
  const agent = agents[agentName];

  if (!agent) return null;

  return (
    <div className="absolute bottom-4 left-4 w-72 bg-gray-900/95 backdrop-blur border border-gray-700 rounded-xl p-4 shadow-xl">
      <div className="flex justify-between items-start">
        <div>
          <h3 className="text-white font-semibold">{agent.name}</h3>
          <p className="text-gray-400 text-sm">{agent.role}</p>
        </div>
        <button
          onClick={onClose}
          className="text-gray-500 hover:text-white text-lg"
        >
          &times;
        </button>
      </div>

      <div className="mt-3 space-y-2 text-sm">
        <div>
          <span className="text-gray-500">Action: </span>
          <span className="text-gray-300">
            {agent.action_description || "Idle"}
          </span>
        </div>
        <div>
          <span className="text-gray-500">Emotion: </span>
          <span className="text-gray-300">{agent.emotion || "neutral"}</span>
        </div>
        {agent.chatting_with && (
          <div>
            <span className="text-gray-500">Talking to: </span>
            <span className="text-gray-300">{agent.chatting_with}</span>
          </div>
        )}
        <div className="flex items-center gap-2 mt-2">
          <div
            className="w-4 h-4 rounded-full border border-gray-600"
            style={{ backgroundColor: agent.appearance.shirt_color }}
          />
          <span className="text-gray-400 text-xs">
            {agent.is_player_controlled ? "Your Agent" : "AI Agent"}
          </span>
        </div>
      </div>
    </div>
  );
}
