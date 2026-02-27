"use client";

import React from "react";
import { useSimulation } from "@/context/SimulationContext";

export default function WorldHUD() {
  const {
    world,
    time,
    day,
    tick,
    running,
    speed,
    connected,
    startSimulation,
    stopSimulation,
    setSpeed,
  } = useSimulation();

  return (
    <div className="absolute top-0 left-0 right-80 h-12 bg-gray-900/90 backdrop-blur border-b border-gray-700 flex items-center justify-between px-4 z-10">
      <div className="flex items-center gap-4">
        <h1 className="text-white font-semibold text-sm">
          {world?.name || "Mogi"}
        </h1>
        <span className="text-gray-400 text-sm">
          Day {day} — {time}
        </span>
        <span className="text-gray-500 text-xs">Tick {tick}</span>
      </div>

      <div className="flex items-center gap-3">
        {/* Connection status */}
        <div
          className={`w-2 h-2 rounded-full ${connected ? "bg-green-500" : "bg-red-500"}`}
        />

        {/* Play/Pause */}
        <button
          onClick={running ? stopSimulation : startSimulation}
          className="bg-gray-700 hover:bg-gray-600 text-white text-xs px-3 py-1 rounded"
        >
          {running ? "Pause" : "Play"}
        </button>

        {/* Speed controls */}
        {[1, 2, 3].map((s) => (
          <button
            key={s}
            onClick={() => setSpeed(s)}
            className={`text-xs px-2 py-1 rounded ${
              speed === s
                ? "bg-blue-600 text-white"
                : "bg-gray-700 text-gray-400 hover:bg-gray-600"
            }`}
          >
            {s}x
          </button>
        ))}
      </div>
    </div>
  );
}
