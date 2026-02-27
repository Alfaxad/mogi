"use client";

import React, { useEffect, useState } from "react";
import type { ScenarioTemplate } from "@/types/simulation";

interface ScenarioSetupProps {
  onStart: (scenarioId: string, playerAgent: string, apiKey: string) => void;
}

export default function ScenarioSetup({ onStart }: ScenarioSetupProps) {
  const [scenarios, setScenarios] = useState<ScenarioTemplate[]>([]);
  const [selectedScenario, setSelectedScenario] =
    useState<ScenarioTemplate | null>(null);
  const [selectedAgent, setSelectedAgent] = useState<string>("");
  const [apiKey, setApiKey] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    fetch("http://localhost:8000/api/scenarios")
      .then((r) => r.json())
      .then((data) => {
        const ids = data.scenarios || [];
        // Fetch full templates
        Promise.all(
          ids.map((s: { id: string }) =>
            fetch(`http://localhost:8000/api/scenarios/${s.id}`).then((r) =>
              r.json()
            )
          )
        ).then(setScenarios);
      })
      .catch(() => setError("Could not connect to backend. Is it running?"));
  }, []);

  const handleStart = async () => {
    if (!selectedScenario || !selectedAgent || !apiKey) return;
    setLoading(true);
    setError("");

    try {
      const res = await fetch("http://localhost:8000/api/simulation/create", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          scenario_id: selectedScenario.id,
          player_agent_name: selectedAgent,
          llm_api_key: apiKey,
          llm_provider: "claude",
        }),
      });

      if (!res.ok) {
        const data = await res.json();
        throw new Error(data.detail || "Failed to create simulation");
      }

      onStart(selectedScenario.id, selectedAgent, apiKey);
    } catch (e: unknown) {
      const errorMessage =
        e instanceof Error ? e.message : "An unknown error occurred";
      setError(errorMessage);
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="min-h-screen bg-gray-950 flex items-center justify-center p-8">
      <div className="max-w-2xl w-full">
        <h1 className="text-4xl font-bold text-white mb-2">Mogi</h1>
        <p className="text-gray-400 mb-8">An open-ended AI simulation</p>

        {error && (
          <div className="bg-red-900/50 border border-red-700 text-red-300 rounded-lg p-3 mb-6 text-sm">
            {error}
          </div>
        )}

        {/* API Key */}
        <div className="mb-6">
          <label className="block text-gray-300 text-sm mb-2">
            Claude API Key
          </label>
          <input
            type="password"
            value={apiKey}
            onChange={(e) => setApiKey(e.target.value)}
            placeholder="sk-ant-..."
            className="w-full bg-gray-800 text-white rounded-lg px-4 py-2 border border-gray-700 focus:border-blue-500 focus:outline-none"
          />
        </div>

        {/* Scenarios */}
        <div className="mb-6">
          <label className="block text-gray-300 text-sm mb-2">
            Choose a Scenario
          </label>
          <div className="space-y-3">
            {scenarios.map((scenario) => (
              <button
                key={scenario.id}
                onClick={() => {
                  setSelectedScenario(scenario);
                  if (scenario.default_agents.length > 0) {
                    setSelectedAgent(
                      scenario.default_agents[
                        scenario.default_agents.length - 1
                      ].name
                    );
                  }
                }}
                className={`w-full text-left p-4 rounded-xl border transition ${
                  selectedScenario?.id === scenario.id
                    ? "border-blue-500 bg-blue-950/30"
                    : "border-gray-700 bg-gray-800/50 hover:border-gray-600"
                }`}
              >
                <h3 className="text-white font-semibold">{scenario.name}</h3>
                <p className="text-gray-400 text-sm mt-1">
                  {scenario.description}
                </p>
              </button>
            ))}
          </div>
        </div>

        {/* Agent selection */}
        {selectedScenario && (
          <div className="mb-6">
            <label className="block text-gray-300 text-sm mb-2">
              Choose Your Agent
            </label>
            <div className="grid grid-cols-2 gap-2">
              {selectedScenario.default_agents.map((agent) => (
                <button
                  key={agent.name}
                  onClick={() => setSelectedAgent(agent.name)}
                  className={`text-left p-3 rounded-lg border transition ${
                    selectedAgent === agent.name
                      ? "border-blue-500 bg-blue-950/30"
                      : "border-gray-700 bg-gray-800/50 hover:border-gray-600"
                  }`}
                >
                  <p className="text-white text-sm font-medium">{agent.name}</p>
                  <p className="text-gray-500 text-xs">{agent.role}</p>
                </button>
              ))}
            </div>
          </div>
        )}

        {/* Start button */}
        <button
          onClick={handleStart}
          disabled={!selectedScenario || !selectedAgent || !apiKey || loading}
          className="w-full bg-blue-600 hover:bg-blue-500 disabled:bg-gray-700 disabled:text-gray-500 text-white font-semibold py-3 rounded-xl transition"
        >
          {loading ? "Creating Simulation..." : "Start Simulation"}
        </button>
      </div>
    </div>
  );
}
