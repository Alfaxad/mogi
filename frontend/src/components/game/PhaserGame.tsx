"use client";

import React, { useEffect, useRef } from "react";
import { eventBridge } from "./EventBridge";

interface PhaserGameProps {
  onAgentClick?: (agentId: string) => void;
  selectedAgent?: string | null;
}

export default function PhaserGame({ onAgentClick, selectedAgent }: PhaserGameProps) {
  const containerRef = useRef<HTMLDivElement>(null);
  const gameRef = useRef<Phaser.Game | null>(null);

  // Initialize Phaser (dynamic import to avoid SSR)
  useEffect(() => {
    if (!containerRef.current || gameRef.current) return;

    let mounted = true;

    (async () => {
      try {
        const Phaser = await import("phaser");

        if (!mounted || !containerRef.current) return;

        // Import scene dynamically too
        const { VilleScene } = await import("./scenes/VilleScene");

        if (!mounted || !containerRef.current) return;

        const game = new Phaser.Game({
          type: Phaser.AUTO,
          parent: containerRef.current,
          pixelArt: true,
          roundPixels: true,
          antialias: false,
          backgroundColor: "#1a1a2e",
          scale: {
            mode: Phaser.Scale.RESIZE,
            width: 800,
            height: 600,
          },
          physics: {
            default: "arcade",
            arcade: {
              gravity: { x: 0, y: 0 },
              debug: false,
            },
          },
          scene: [VilleScene],
        });

        if (!mounted) {
          game.destroy(true);
          return;
        }

        gameRef.current = game;
      } catch (err) {
        console.error("[PhaserGame] Failed to initialize Phaser:", err);
      }
    })();

    return () => {
      mounted = false;
      if (gameRef.current) {
        gameRef.current.destroy(true);
        gameRef.current = null;
      }
    };
  }, []);

  // Bridge: agent clicked in Phaser → React
  useEffect(() => {
    if (!onAgentClick) return;
    return eventBridge.on("agent-clicked", ({ agentId }) => {
      onAgentClick(agentId);
    });
  }, [onAgentClick]);

  // Bridge: React selected agent → Phaser
  useEffect(() => {
    eventBridge.emit("select-agent", { agentId: selectedAgent ?? null });
  }, [selectedAgent]);

  return (
    <div
      ref={containerRef}
      className="w-full h-full"
      style={{ cursor: "grab" }}
    />
  );
}
