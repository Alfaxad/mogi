"use client";

import React, { useRef, useEffect, useState, useCallback } from "react";
import { useSimulation } from "@/context/SimulationContext";
import {
  Camera,
  gridToScreen,
  drawIsometricTile,
  TILE_COLORS,
  ZONE_COLORS,
} from "./rendering";
import { drawAgent, drawObject } from "./sprites";

interface IsometricCanvasProps {
  onAgentClick?: (agentName: string) => void;
  selectedAgent?: string | null;
}

export default function IsometricCanvas({
  onAgentClick,
  selectedAgent,
}: IsometricCanvasProps) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const { world, agents, speechBubbles } = useSimulation();
  const [camera, setCamera] = useState<Camera>({ x: 0, y: 0, zoom: 1 });
  const [isDragging, setIsDragging] = useState(false);
  const [lastMouse, setLastMouse] = useState({ x: 0, y: 0 });
  const animFrameRef = useRef<number>(0);

  // Center camera on world
  useEffect(() => {
    if (!world || !canvasRef.current) return;
    const canvas = canvasRef.current;
    const centerX = world.grid_width / 2;
    const centerY = world.grid_height / 2;
    const [sx, sy] = gridToScreen(centerX, centerY, { x: 0, y: 0, zoom: 1 });
    setCamera({
      x: canvas.width / 2 - sx,
      y: canvas.height / 4 - sy,
      zoom: 1,
    });
  }, [world]);

  // Render loop
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas || !world) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    const render = () => {
      canvas.width = canvas.clientWidth;
      canvas.height = canvas.clientHeight;
      ctx.clearRect(0, 0, canvas.width, canvas.height);

      // Background
      ctx.fillStyle = "#0f1219";
      ctx.fillRect(0, 0, canvas.width, canvas.height);

      // Draw tiles
      for (let y = 0; y < world.grid_height; y++) {
        for (let x = 0; x < world.grid_width; x++) {
          const tile = world.tiles[y]?.[x];
          if (!tile) continue;

          const [sx, sy] = gridToScreen(x, y, camera);

          // Skip off-screen tiles
          if (
            sx < -100 ||
            sx > canvas.width + 100 ||
            sy < -100 ||
            sy > canvas.height + 100
          )
            continue;

          const color = TILE_COLORS[tile.type] || TILE_COLORS.grass;
          drawIsometricTile(ctx, sx, sy, color, camera.zoom, "rgba(0,0,0,0.1)");

          // Zone highlight
          if (tile.zone_id && ZONE_COLORS[tile.zone_id]) {
            drawIsometricTile(
              ctx,
              sx,
              sy,
              ZONE_COLORS[tile.zone_id],
              camera.zoom
            );
          }
        }
      }

      // Draw interactive objects
      for (const obj of world.objects) {
        drawObject(ctx, obj.x, obj.y, camera, obj.name);
      }

      // Draw agents (sorted by Y for depth)
      const sortedAgents = Object.values(agents).sort(
        (a, b) => a.location[1] - b.location[1]
      );
      for (const agent of sortedAgents) {
        drawAgent(
          ctx,
          agent.location[0],
          agent.location[1],
          camera,
          agent.appearance,
          agent.name,
          agent.emotion,
          selectedAgent === agent.name,
          agent.is_player_controlled
        );
      }

      // Update speech bubble positions based on agent locations
      for (const bubble of speechBubbles) {
        const agent = agents[bubble.agentName];
        if (agent) {
          const [bx, by] = gridToScreen(
            agent.location[0],
            agent.location[1],
            camera
          );
          // Mutate directly for performance (DOM positions updated by React)
          bubble.screenX = bx;
          bubble.screenY = by - 30 * camera.zoom;
        }
      }

      animFrameRef.current = requestAnimationFrame(render);
    };

    animFrameRef.current = requestAnimationFrame(render);
    return () => cancelAnimationFrame(animFrameRef.current);
  }, [world, agents, camera, selectedAgent, speechBubbles]);

  // Mouse handlers
  const handleMouseDown = useCallback((e: React.MouseEvent) => {
    setIsDragging(true);
    setLastMouse({ x: e.clientX, y: e.clientY });
  }, []);

  const handleMouseMove = useCallback(
    (e: React.MouseEvent) => {
      if (!isDragging) return;
      const dx = e.clientX - lastMouse.x;
      const dy = e.clientY - lastMouse.y;
      setCamera((prev) => ({ ...prev, x: prev.x + dx, y: prev.y + dy }));
      setLastMouse({ x: e.clientX, y: e.clientY });
    },
    [isDragging, lastMouse]
  );

  const handleMouseUp = useCallback(() => {
    setIsDragging(false);
  }, []);

  const handleWheel = useCallback((e: React.WheelEvent) => {
    e.preventDefault();
    const delta = e.deltaY > 0 ? 0.9 : 1.1;
    setCamera((prev) => ({
      ...prev,
      zoom: Math.max(0.3, Math.min(5, prev.zoom * delta)),
    }));
  }, []);

  const handleClick = useCallback(
    (e: React.MouseEvent) => {
      if (!canvasRef.current || !agents) return;
      const rect = canvasRef.current.getBoundingClientRect();
      const clickX = e.clientX - rect.left;
      const clickY = e.clientY - rect.top;

      // Check if clicked near any agent
      for (const agent of Object.values(agents)) {
        const [sx, sy] = gridToScreen(
          agent.location[0],
          agent.location[1],
          camera
        );
        const dist = Math.sqrt((clickX - sx) ** 2 + (clickY - sy) ** 2);
        if (dist < 20 * camera.zoom) {
          onAgentClick?.(agent.name);
          return;
        }
      }
    },
    [agents, camera, onAgentClick]
  );

  return (
    <canvas
      ref={canvasRef}
      className="w-full h-full cursor-grab active:cursor-grabbing"
      onMouseDown={handleMouseDown}
      onMouseMove={handleMouseMove}
      onMouseUp={handleMouseUp}
      onMouseLeave={handleMouseUp}
      onWheel={handleWheel}
      onClick={handleClick}
    />
  );
}
