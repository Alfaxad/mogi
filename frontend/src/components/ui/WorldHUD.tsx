"use client";

import React from "react";
import { useSimulation } from "@/context/SimulationContext";
import { useTranslation } from "@/i18n/useTranslation";

export default function WorldHUD() {
  const {
    world,
    time,
    day,
    tick,
    running,
    speed,
    connected,
    roomCode,
    gameMode,
    locale,
    startSimulation,
    stopSimulation,
    setSpeed,
  } = useSimulation();

  const t = useTranslation(locale);

  return (
    <div className="absolute top-0 left-0 right-80 h-12 stats-bar backdrop-blur flex items-center justify-between px-4 z-10">
      <div className="flex items-center gap-4">
        <h1 className="text-foreground font-semibold text-sm">
          {world?.name || t("app.title")}
        </h1>
        <span className="text-muted-foreground text-sm">
          {t("hud.day")} {day} — {time}
        </span>
        <span className="text-muted-foreground/60 text-xs">
          {t("hud.tick")} {tick}
        </span>
        {roomCode && gameMode !== "single" && (
          <span className="text-xs font-mono px-2 py-0.5 rounded bg-secondary text-primary tracking-widest">
            {roomCode}
          </span>
        )}
      </div>

      <div className="flex items-center gap-3">
        {/* Connection status */}
        <div
          className={`w-2 h-2 rounded-full ${
            connected ? "bg-accent" : "bg-destructive"
          }`}
        />

        {/* Play/Pause */}
        <button
          onClick={running ? stopSimulation : startSimulation}
          className="bg-secondary hover:bg-secondary/80 text-foreground text-xs px-3 py-1 rounded transition"
        >
          {running ? t("hud.pause") : t("hud.play")}
        </button>

        {/* Speed controls */}
        {[1, 2, 3].map((s) => (
          <button
            key={s}
            onClick={() => setSpeed(s)}
            className={`text-xs px-2 py-1 rounded transition ${
              speed === s
                ? "bg-primary text-primary-foreground"
                : "bg-secondary text-muted-foreground hover:text-foreground"
            }`}
          >
            {s}x
          </button>
        ))}
      </div>
    </div>
  );
}
