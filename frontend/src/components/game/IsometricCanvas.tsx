"use client";

/**
 * Multi-layer isometric canvas renderer.
 *
 * Uses 4 stacked canvases for performance:
 *   1. baseCanvas     — terrain tiles (redrawn on camera change)
 *   2. buildingsCanvas — building sprites (redrawn on camera change)
 *   3. entityCanvas   — agents + objects (redrawn every frame)
 *   4. uiCanvas       — lighting + hover (redrawn on time/selection change)
 *
 * Adapted from isometric-city's multi-canvas architecture.
 */

import React, { useRef, useEffect, useState, useCallback } from "react";
import { useSimulation } from "@/context/SimulationContext";
import type { AgentState, WorldState } from "@/types/simulation";
import {
  Camera,
  gridToScreen,
  drawGreenBaseTile,
  drawRoadTile,
  drawWaterTile,
  drawFloorTile,
  drawGreyBaseTile,
  getVisibleGridRange,
} from "./rendering";
import { drawAgent, drawObject } from "./sprites";
import {
  initBuildingSprites,
  selectBuildingForZone,
  shouldRenderBuilding,
  drawBuildingSprite,
} from "./buildingSprites";
import { onImageLoaded } from "./imageLoader";
import { drawLightingOverlay, parseTimeToHour } from "./lighting";
import { initCharacterSprites, drawCharacterSprite, getWalkFrame, getIdleFrame } from "./spriteAtlas";
import {
  type AgentAnimation,
  updateAnimations,
  getAnimatedPosition,
} from "./movementAnimator";
import {
  type PronunciatioMap,
  setPronunciatio,
  cleanupPronunciatios,
  drawPronunciatio,
} from "./pronunciatio";

// ============================================================================
// Component
// ============================================================================

interface IsometricCanvasProps {
  onAgentClick?: (agentName: string) => void;
  selectedAgent?: string | null;
  onCameraChange?: (camera: Camera, canvasW: number, canvasH: number) => void;
}

export default function IsometricCanvas({
  onAgentClick,
  selectedAgent,
  onCameraChange,
}: IsometricCanvasProps) {
  // Canvas refs — 4 stacked layers
  const baseCanvasRef = useRef<HTMLCanvasElement>(null);
  const buildingsCanvasRef = useRef<HTMLCanvasElement>(null);
  const entityCanvasRef = useRef<HTMLCanvasElement>(null);
  const uiCanvasRef = useRef<HTMLCanvasElement>(null);
  const containerRef = useRef<HTMLDivElement>(null);

  const { world, agents, tick, speechBubbles, events } = useSimulation();

  // Camera state
  const [camera, setCamera] = useState<Camera>({ x: 0, y: 0, zoom: 1 });
  const cameraRef = useRef<Camera>({ x: 0, y: 0, zoom: 1 });

  // Interaction state
  const [isDragging, setIsDragging] = useState(false);
  const lastMouseRef = useRef({ x: 0, y: 0 });

  // Dirty flags for selective re-rendering
  const cameraDirtyRef = useRef(true);
  const animFrameRef = useRef<number>(0);
  const tickRef = useRef(0);
  const prevAgentLocations = useRef<Record<string, [number, number]>>({});

  // Sprite animation state (Phase 10)
  const animationsRef = useRef<Map<string, AgentAnimation>>(new Map());
  const pronunciatiosRef = useRef<PronunciatioMap>(new Map());
  const lastFrameTimeRef = useRef(performance.now());
  const lastProcessedEventsRef = useRef(0);

  // Keep camera ref in sync and notify parent
  useEffect(() => {
    cameraRef.current = camera;
    cameraDirtyRef.current = true;
    if (onCameraChange && containerRef.current) {
      const rect = containerRef.current.getBoundingClientRect();
      onCameraChange(camera, rect.width, rect.height);
    }
  }, [camera, onCameraChange]);

  // Sync tick ref
  useEffect(() => {
    tickRef.current = tick;
  }, [tick]);

  // Initialize building sprites on mount
  useEffect(() => {
    initBuildingSprites();
    // Re-render when sprite images load
    const unsubscribe = onImageLoaded(() => {
      cameraDirtyRef.current = true;
    });
    return unsubscribe;
  }, []);

  // Preload character sprite sheets when agents become available
  useEffect(() => {
    const characterNames = Object.values(agents)
      .map((a) => a.sprite_character)
      .filter(Boolean);
    if (characterNames.length > 0) {
      initCharacterSprites(characterNames);
    }
  }, [agents]);

  // Center camera on world when it loads
  useEffect(() => {
    if (!world || !containerRef.current) return;
    const rect = containerRef.current.getBoundingClientRect();
    const centerX = world.grid_width / 2;
    const centerY = world.grid_height / 2;
    const [sx, sy] = gridToScreen(centerX, centerY, { x: 0, y: 0, zoom: 1 });
    setCamera({
      x: rect.width / 2 - sx,
      y: rect.height / 4 - sy,
      zoom: 1,
    });
  }, [world]);

  // ========================================================================
  // Render Loop
  // ========================================================================
  useEffect(() => {
    if (!world) return;
    const baseCanvas = baseCanvasRef.current;
    const buildingsCanvas = buildingsCanvasRef.current;
    const entityCanvas = entityCanvasRef.current;
    const uiCanvas = uiCanvasRef.current;
    if (!baseCanvas || !buildingsCanvas || !entityCanvas || !uiCanvas) return;

    const baseCtx = baseCanvas.getContext("2d");
    const buildingsCtx = buildingsCanvas.getContext("2d");
    const entityCtx = entityCanvas.getContext("2d");
    const uiCtx = uiCanvas.getContext("2d");
    if (!baseCtx || !buildingsCtx || !entityCtx || !uiCtx) return;

    const render = () => {
      const cam = cameraRef.current;
      const currentTick = tickRef.current;

      // Sync canvas sizes with container
      const w = uiCanvas.clientWidth;
      const h = uiCanvas.clientHeight;

      if (baseCanvas.width !== w || baseCanvas.height !== h) {
        [baseCanvas, buildingsCanvas, entityCanvas, uiCanvas].forEach((c) => {
          c.width = w;
          c.height = h;
        });
        cameraDirtyRef.current = true;
      }

      // --- Layer 1 & 2: Base tiles + Buildings (only on camera change) ---
      if (cameraDirtyRef.current) {
        renderBaseTiles(baseCtx, world, cam, w, h, currentTick);
        renderBuildings(buildingsCtx, world, cam, w, h);
        cameraDirtyRef.current = false;
      }

      // --- Calculate delta time for animations ---
      const now = performance.now();
      const deltaMs = Math.min(now - lastFrameTimeRef.current, 100); // Cap at 100ms
      lastFrameTimeRef.current = now;

      // --- Update movement animations ---
      updateAnimations(animationsRef.current, agents, deltaMs);

      // --- Process events for pronunciatios ---
      const eventsArray = events;
      if (eventsArray.length > lastProcessedEventsRef.current) {
        for (let i = lastProcessedEventsRef.current; i < eventsArray.length; i++) {
          const evt = eventsArray[i];
          if (evt.type === "agent_action") {
            const emoji = (evt as Record<string, unknown>).emoji as string || "";
            const desc = (evt as Record<string, unknown>).description as string || "";
            if (emoji || desc) {
              setPronunciatio(pronunciatiosRef.current, evt.agent_id, emoji, desc);
            }
          }
        }
        lastProcessedEventsRef.current = eventsArray.length;
      }
      cleanupPronunciatios(pronunciatiosRef.current);

      // --- Layer 3: Entities (every frame) ---
      renderEntities(
        entityCtx, world, agents, cam, w, h,
        selectedAgent, currentTick, prevAgentLocations.current,
        animationsRef.current, pronunciatiosRef.current,
      );

      // --- Layer 4: UI overlay (lighting) ---
      renderUI(uiCtx, world, w, h);

      // Update speech bubble screen positions (use animated positions)
      if (speechBubbles) {
        for (const bubble of speechBubbles) {
          const anim = animationsRef.current.get(bubble.agentName);
          if (anim) {
            const { screenX, screenY } = getAnimatedPosition(
              anim, (gx, gy) => gridToScreen(gx, gy, cam),
            );
            bubble.screenX = screenX;
            bubble.screenY = screenY - 40 * cam.zoom;
          } else {
            const agent = agents[bubble.agentName];
            if (agent) {
              const [bx, by] = gridToScreen(agent.location[0], agent.location[1], cam);
              bubble.screenX = bx;
              bubble.screenY = by - 40 * cam.zoom;
            }
          }
        }
      }

      // Track previous agent locations for walking animation
      const prevLocs: Record<string, [number, number]> = {};
      for (const [name, agent] of Object.entries(agents)) {
        prevLocs[name] = [...agent.location] as [number, number];
      }
      prevAgentLocations.current = prevLocs;

      animFrameRef.current = requestAnimationFrame(render);
    };

    animFrameRef.current = requestAnimationFrame(render);
    return () => cancelAnimationFrame(animFrameRef.current);
  }, [world, agents, selectedAgent, speechBubbles, tick, events]);

  // ========================================================================
  // Mouse / Touch Handlers
  // ========================================================================
  const handleMouseDown = useCallback((e: React.MouseEvent) => {
    setIsDragging(true);
    lastMouseRef.current = { x: e.clientX, y: e.clientY };
  }, []);

  const handleMouseMove = useCallback(
    (e: React.MouseEvent) => {
      if (!isDragging) return;
      const dx = e.clientX - lastMouseRef.current.x;
      const dy = e.clientY - lastMouseRef.current.y;
      lastMouseRef.current = { x: e.clientX, y: e.clientY };
      setCamera((prev) => ({ ...prev, x: prev.x + dx, y: prev.y + dy }));
    },
    [isDragging]
  );

  const handleMouseUp = useCallback(() => setIsDragging(false), []);

  const handleWheel = useCallback((e: React.WheelEvent) => {
    e.preventDefault();
    const factor = e.deltaY > 0 ? 0.92 : 1.08;
    setCamera((prev) => ({
      ...prev,
      zoom: Math.max(0.3, Math.min(5, prev.zoom * factor)),
    }));
  }, []);

  const handleClick = useCallback(
    (e: React.MouseEvent) => {
      if (!uiCanvasRef.current || !agents) return;
      const rect = uiCanvasRef.current.getBoundingClientRect();
      const clickX = e.clientX - rect.left;
      const clickY = e.clientY - rect.top;
      const cam = cameraRef.current;

      for (const agent of Object.values(agents)) {
        // Use animated position for better hit detection
        const anim = animationsRef.current.get(agent.name);
        let sx: number, sy: number;
        if (anim) {
          const pos = getAnimatedPosition(anim, (gx, gy) => gridToScreen(gx, gy, cam));
          sx = pos.screenX;
          sy = pos.screenY;
        } else {
          [sx, sy] = gridToScreen(agent.location[0], agent.location[1], cam);
        }
        const dist = Math.sqrt((clickX - sx) ** 2 + (clickY - sy) ** 2);
        if (dist < 20 * cam.zoom) {
          onAgentClick?.(agent.name);
          return;
        }
      }
    },
    [agents, onAgentClick]
  );

  return (
    <div ref={containerRef} className="relative w-full h-full overflow-hidden">
      <canvas
        ref={baseCanvasRef}
        className="absolute inset-0 w-full h-full"
        style={{ zIndex: 1 }}
      />
      <canvas
        ref={buildingsCanvasRef}
        className="absolute inset-0 w-full h-full"
        style={{ zIndex: 2 }}
      />
      <canvas
        ref={entityCanvasRef}
        className="absolute inset-0 w-full h-full"
        style={{ zIndex: 3 }}
      />
      <canvas
        ref={uiCanvasRef}
        className="absolute inset-0 w-full h-full cursor-grab active:cursor-grabbing"
        style={{ zIndex: 4 }}
        onMouseDown={handleMouseDown}
        onMouseMove={handleMouseMove}
        onMouseUp={handleMouseUp}
        onMouseLeave={handleMouseUp}
        onWheel={handleWheel}
        onClick={handleClick}
      />
    </div>
  );
}

// ============================================================================
// Layer Render Functions
// ============================================================================

/** Render terrain tiles on the base canvas. */
function renderBaseTiles(
  ctx: CanvasRenderingContext2D,
  world: WorldState,
  camera: Camera,
  canvasW: number,
  canvasH: number,
  tick: number
): void {
  ctx.clearRect(0, 0, canvasW, canvasH);

  // Dark background
  ctx.fillStyle = "#0a0e17";
  ctx.fillRect(0, 0, canvasW, canvasH);

  const [minX, maxX, minY, maxY] = getVisibleGridRange(
    camera, canvasW, canvasH, world.grid_width, world.grid_height
  );

  for (let y = minY; y <= maxY; y++) {
    for (let x = minX; x <= maxX; x++) {
      const tile = world.tiles[y]?.[x];
      if (!tile) continue;

      const [sx, sy] = gridToScreen(x, y, camera);

      switch (tile.type) {
        case "water":
          drawWaterTile(ctx, sx, sy, camera.zoom, tick);
          break;
        case "road":
          drawRoadTile(ctx, sx, sy, camera.zoom);
          break;
        case "floor":
          drawFloorTile(ctx, sx, sy, camera.zoom);
          break;
        case "building":
          drawGreyBaseTile(ctx, sx, sy, camera.zoom);
          break;
        case "grass":
        default:
          drawGreenBaseTile(ctx, sx, sy, camera.zoom, tile.zone_id);
          break;
      }
    }
  }
}

/** Render building sprites on the buildings canvas. */
function renderBuildings(
  ctx: CanvasRenderingContext2D,
  world: WorldState,
  camera: Camera,
  canvasW: number,
  canvasH: number
): void {
  ctx.clearRect(0, 0, canvasW, canvasH);

  const [minX, maxX, minY, maxY] = getVisibleGridRange(
    camera, canvasW, canvasH, world.grid_width, world.grid_height
  );

  // Only render buildings when zoomed in enough
  if (camera.zoom < 0.35) return;

  // Collect building tiles and sort by depth (y + x for isometric)
  const buildingTiles: { x: number; y: number; zoneId: string; objectId: string | null }[] = [];

  for (let y = minY; y <= maxY; y++) {
    for (let x = minX; x <= maxX; x++) {
      const tile = world.tiles[y]?.[x];
      if (!tile || !tile.zone_id) continue;

      if (shouldRenderBuilding(tile.zone_id, x, y, tile.object_id)) {
        buildingTiles.push({ x, y, zoneId: tile.zone_id, objectId: tile.object_id });
      }
    }
  }

  // Sort by depth (back to front)
  buildingTiles.sort((a, b) => (a.x + a.y) - (b.x + b.y));

  for (const bt of buildingTiles) {
    const buildingType = selectBuildingForZone(bt.zoneId, bt.x, bt.y);
    if (!buildingType) continue;

    const [sx, sy] = gridToScreen(bt.x, bt.y, camera);
    drawBuildingSprite(ctx, buildingType, sx, sy, camera.zoom);
  }
}

/** Render agents and interactive objects on the entity canvas. */
function renderEntities(
  ctx: CanvasRenderingContext2D,
  world: WorldState,
  agents: Record<string, AgentState>,
  camera: Camera,
  canvasW: number,
  canvasH: number,
  selectedAgent: string | null | undefined,
  tick: number,
  prevLocations: Record<string, [number, number]>,
  animations: Map<string, AgentAnimation>,
  pronunciatios: PronunciatioMap,
): void {
  ctx.clearRect(0, 0, canvasW, canvasH);

  // Draw interactive objects first (below agents)
  if (camera.zoom >= 0.5) {
    for (const obj of world.objects) {
      const [sx, sy] = gridToScreen(obj.x, obj.y, camera);
      if (sx < -50 || sx > canvasW + 50 || sy < -50 || sy > canvasH + 50) continue;
      drawObject(ctx, obj.x, obj.y, camera, obj.name, false);
    }
  }

  // Draw agents sorted by depth (x + y for isometric)
  const sortedAgents = Object.values(agents).sort(
    (a, b) => (a.location[0] + a.location[1]) - (b.location[0] + b.location[1])
  );

  const gridToScreenFn = (gx: number, gy: number): [number, number] =>
    gridToScreen(gx, gy, camera);

  for (const agent of sortedAgents) {
    // Get animated position (smooth interpolation)
    const anim = animations.get(agent.name);
    let sx: number, sy: number;

    if (anim) {
      const pos = getAnimatedPosition(anim, gridToScreenFn);
      sx = pos.screenX;
      sy = pos.screenY;
    } else {
      [sx, sy] = gridToScreen(agent.location[0], agent.location[1], camera);
    }

    // Viewport culling
    if (sx < -80 || sx > canvasW + 80 || sy < -80 || sy > canvasH + 80) continue;

    // Determine sprite frame
    let spriteDrawn = false;
    const characterName = agent.sprite_character;
    if (characterName) {
      const dir = anim
        ? (anim.isWalking ? anim.direction : anim.lastDirection)
        : "down";
      const frameKey = anim?.isWalking
        ? getWalkFrame(dir, anim.walkFrameIndex)
        : getIdleFrame(dir);

      // Try drawing per-character sprite sheet
      spriteDrawn = drawCharacterSprite(ctx, characterName, frameKey, sx, sy, 1.5 * camera.zoom);
    }

    // Fallback to procedural drawing if atlas not loaded
    if (!spriteDrawn) {
      drawAgent(
        ctx,
        agent.location[0],
        agent.location[1],
        camera,
        agent.appearance,
        agent.name,
        agent.emotion,
        selectedAgent === agent.name,
        agent.is_player_controlled,
        !!agent.chatting_with,
        tick,
        prevLocations[agent.name] ?? null,
      );
    } else {
      // Draw shadow under sprite
      ctx.save();
      ctx.globalAlpha = 0.25;
      ctx.fillStyle = "#000";
      ctx.beginPath();
      const shadowW = 16 * camera.zoom;
      const shadowH = 6 * camera.zoom;
      ctx.ellipse(sx, sy + 2 * camera.zoom, shadowW, shadowH, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();

      // Selection ring
      if (selectedAgent === agent.name) {
        ctx.save();
        ctx.strokeStyle = agent.is_player_controlled ? "#22d3ee" : "#fbbf24";
        ctx.lineWidth = 2;
        ctx.setLineDash([4, 3]);
        ctx.beginPath();
        ctx.ellipse(sx, sy + 2 * camera.zoom, 18 * camera.zoom, 8 * camera.zoom, 0, 0, Math.PI * 2);
        ctx.stroke();
        ctx.setLineDash([]);
        ctx.restore();
      }

      // Name label below sprite
      if (camera.zoom >= 0.5) {
        ctx.save();
        const fontSize = Math.max(8, Math.round(10 * camera.zoom));
        ctx.font = `600 ${fontSize}px 'DM Sans', sans-serif`;
        ctx.textAlign = "center";
        ctx.textBaseline = "top";
        // Background
        const nameMetrics = ctx.measureText(agent.name);
        const nameW = nameMetrics.width + 6;
        const nameH = fontSize + 4;
        const nameX = sx - nameW / 2;
        const nameY = sy + 6 * camera.zoom;
        ctx.fillStyle = agent.is_player_controlled
          ? "rgba(34, 211, 238, 0.85)"
          : "rgba(0, 0, 0, 0.6)";
        ctx.beginPath();
        ctx.roundRect(nameX, nameY, nameW, nameH, 3);
        ctx.fill();
        // Text
        ctx.fillStyle = "#fff";
        ctx.fillText(agent.name, sx, nameY + 2);
        ctx.restore();
      }
    }

    // Draw pronunciatio bubble above agent
    const pronunciatio = pronunciatios.get(agent.name);
    if (pronunciatio) {
      drawPronunciatio(ctx, pronunciatio, sx, sy, camera.zoom);
    }
  }
}

/** Render UI overlay (lighting) on the top canvas. */
function renderUI(
  ctx: CanvasRenderingContext2D,
  world: WorldState,
  canvasW: number,
  canvasH: number
): void {
  ctx.clearRect(0, 0, canvasW, canvasH);

  // Day/night lighting overlay
  const hour = parseTimeToHour(world.time);
  drawLightingOverlay(ctx, canvasW, canvasH, hour);
}
