/**
 * VilleScene — Main Phaser scene rendering the_ville tilemap.
 * Based on generative_agents reference implementation.
 *
 * Tasks implemented:
 *  3 — Tilemap loading + camera
 *  4 — Character atlas loading + animations
 *  5 — WebSocket-driven pixel-walking movement
 *  6 — Pronunciatio & speech bubbles
 */
import * as Phaser from "phaser";
import { eventBridge } from "../EventBridge";
import { getScenarioConfig, gridToPixel, type ScenarioMapConfig } from "../scenarioMaps";
import { getDarkness, getAmbientColor, parseTimeToHour } from "../lighting";
import type { AgentState } from "@/types/simulation";

// ---------------------------------------------------------------------------
// Interfaces
// ---------------------------------------------------------------------------

interface PersonaData {
  sprite: Phaser.Types.Physics.Arcade.SpriteWithDynamicBody;
  labelContainer: Phaser.GameObjects.Container;
  labelText: Phaser.GameObjects.Text;
  labelBg: Phaser.GameObjects.Graphics;
  lastDirection: string;
  characterName: string;
  textureReady: boolean;
}

/** Accumulated conversation dialogue box between two agents */
interface ConversationBubbleData {
  container: Phaser.GameObjects.Container;
  textObj: Phaser.GameObjects.Text;
  bg: Phaser.GameObjects.Graphics;
  lines: string[];
  hideTimer: Phaser.Time.TimerEvent | null;
  agent1Id: string;
  agent2Id: string;
}

// ---------------------------------------------------------------------------
// Tileset loading configuration
// ---------------------------------------------------------------------------

/** All character sprite names — preloaded as spritesheets in preload() */
const CHARACTER_SPRITES = [
  "Abigail_Chen", "Adam_Smith", "Arthur_Burton", "Ayesha_Khan",
  "Carlos_Gomez", "Carmen_Ortiz", "Eddy_Lin", "Francisco_Lopez",
  "Giorgio_Rossi", "Hailey_Johnson", "Isabella_Rodriguez", "Jane_Moreno",
  "Jennifer_Moore", "John_Lin", "Klaus_Mueller", "Latoya_Williams",
  "Maria_Lopez", "Mei_Lin", "Rajiv_Patel", "Ryan_Park",
  "Sam_Moore", "Tamara_Taylor", "Tom_Moreno", "Wolfgang_Schulz",
  "Yuriko_Yamamoto",
];

const TILESET_IMAGES: Array<{ key: string; path: string }> = [
  { key: "blocks_1", path: "assets/the_ville/map_assets/blocks/blocks_1.png" },
  { key: "walls", path: "assets/the_ville/map_assets/v1/Room_Builder_32x32.png" },
  { key: "interiors_pt1", path: "assets/the_ville/map_assets/v1/interiors_pt1.png" },
  { key: "interiors_pt2", path: "assets/the_ville/map_assets/v1/interiors_pt2.png" },
  { key: "interiors_pt3", path: "assets/the_ville/map_assets/v1/interiors_pt3.png" },
  { key: "interiors_pt4", path: "assets/the_ville/map_assets/v1/interiors_pt4.png" },
  { key: "interiors_pt5", path: "assets/the_ville/map_assets/v1/interiors_pt5.png" },
  { key: "CuteRPG_Field_B", path: "assets/the_ville/map_assets/cute_rpg_word_VXAce/tilesets/CuteRPG_Field_B.png" },
  { key: "CuteRPG_Field_C", path: "assets/the_ville/map_assets/cute_rpg_word_VXAce/tilesets/CuteRPG_Field_C.png" },
  { key: "CuteRPG_Harbor_C", path: "assets/the_ville/map_assets/cute_rpg_word_VXAce/tilesets/CuteRPG_Harbor_C.png" },
  { key: "CuteRPG_Village_B", path: "assets/the_ville/map_assets/cute_rpg_word_VXAce/tilesets/CuteRPG_Village_B.png" },
  { key: "CuteRPG_Forest_B", path: "assets/the_ville/map_assets/cute_rpg_word_VXAce/tilesets/CuteRPG_Forest_B.png" },
  { key: "CuteRPG_Desert_C", path: "assets/the_ville/map_assets/cute_rpg_word_VXAce/tilesets/CuteRPG_Desert_C.png" },
  { key: "CuteRPG_Mountains_B", path: "assets/the_ville/map_assets/cute_rpg_word_VXAce/tilesets/CuteRPG_Mountains_B.png" },
  { key: "CuteRPG_Desert_B", path: "assets/the_ville/map_assets/cute_rpg_word_VXAce/tilesets/CuteRPG_Desert_B.png" },
  { key: "CuteRPG_Forest_C", path: "assets/the_ville/map_assets/cute_rpg_word_VXAce/tilesets/CuteRPG_Forest_C.png" },
];

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------

/** Extract first name from agent name, e.g. "Jordan Blake" → "Jordan" */
function getFirstName(name: string): string {
  return name.split(/[\s_]+/)[0] || name;
}

// ---------------------------------------------------------------------------
// Scene
// ---------------------------------------------------------------------------

export class VilleScene extends Phaser.Scene {
  // --- Task 3: Camera ---
  private cameraTarget!: Phaser.Types.Physics.Arcade.SpriteWithDynamicBody;
  private cursors!: Phaser.Types.Input.Keyboard.CursorKeys;
  private keyboardEnabled = true;

  // --- Task 4: Character system ---
  private personas = new Map<string, PersonaData>();
  private selectedAgent: string | null = null;
  private readonly TILE_WIDTH = 32;

  // Spritesheet frame mapping (32×32 frames, 3 cols × 4 rows in 96×128 PNG)
  // Row 0: down, Row 1: left, Row 2: right, Row 3: up
  private static readonly IDLE_FRAMES: Record<string, number> = {
    down: 1,
    left: 4,
    right: 7,
    up: 10,
  };

  // --- Task 5: Movement ---
  private movementTargets = new Map<string, { x: number; y: number }>();

  // --- Speech: Accumulated conversation boxes ---
  private conversationBubbles = new Map<string, ConversationBubbleData>();

  // --- Collision layer reference for wall-walking prevention ---
  private collisionLayer: Phaser.Tilemaps.TilemapLayer | null = null;

  // --- Task 8: Scenario mapping ---
  private scenarioConfig: ScenarioMapConfig | null = null;
  /** Stores latest tick data to replay when scenarioConfig becomes available */
  private pendingTickData: {
    agents: Record<string, AgentState>;
    tick: number;
    time: string;
    day: number;
  } | null = null;

  // --- Task 9: Day/night lighting ---
  private lightingOverlay!: Phaser.GameObjects.Rectangle;

  // Store EventBridge unsubscribe functions for cleanup
  private unsubscribers: Array<() => void> = [];

  constructor() {
    super({ key: "VilleScene" });
  }

  // =========================================================================
  // Preload
  // =========================================================================

  preload(): void {
    // Load tilemap JSON
    this.load.tilemapTiledJSON("map", "assets/the_ville/the_ville_jan7.json");

    // Load all tileset images
    for (const { key, path } of TILESET_IMAGES) {
      this.load.image(key, path);
    }

    // Preload ALL character spritesheets (each ~5KB, 96×128, 32×32 frames)
    for (const name of CHARACTER_SPRITES) {
      this.load.spritesheet(name, `assets/characters/sprites/${name}.png`, {
        frameWidth: 32,
        frameHeight: 32,
      });
    }
  }

  // =========================================================================
  // Create
  // =========================================================================

  create(): void {
    // ----- 1. Tilemap -----
    const map = this.make.tilemap({ key: "map" });

    // Add all tilesets (Tiled name → Phaser cache key)
    const collisionsTileset = map.addTilesetImage("blocks", "blocks_1")!;
    const wallsTileset = map.addTilesetImage("Room_Builder_32x32", "walls")!;
    const intPt1 = map.addTilesetImage("interiors_pt1", "interiors_pt1")!;
    const intPt2 = map.addTilesetImage("interiors_pt2", "interiors_pt2")!;
    const intPt3 = map.addTilesetImage("interiors_pt3", "interiors_pt3")!;
    const intPt4 = map.addTilesetImage("interiors_pt4", "interiors_pt4")!;
    const intPt5 = map.addTilesetImage("interiors_pt5", "interiors_pt5")!;
    const fieldB = map.addTilesetImage("CuteRPG_Field_B", "CuteRPG_Field_B")!;
    const fieldC = map.addTilesetImage("CuteRPG_Field_C", "CuteRPG_Field_C")!;
    const harborC = map.addTilesetImage("CuteRPG_Harbor_C", "CuteRPG_Harbor_C")!;
    const villageB = map.addTilesetImage("CuteRPG_Village_B", "CuteRPG_Village_B")!;
    const forestB = map.addTilesetImage("CuteRPG_Forest_B", "CuteRPG_Forest_B")!;
    const desertC = map.addTilesetImage("CuteRPG_Desert_C", "CuteRPG_Desert_C")!;
    const mountainsB = map.addTilesetImage("CuteRPG_Mountains_B", "CuteRPG_Mountains_B")!;
    const desertB = map.addTilesetImage("CuteRPG_Desert_B", "CuteRPG_Desert_B")!;
    const forestC = map.addTilesetImage("CuteRPG_Forest_C", "CuteRPG_Forest_C")!;

    // Tileset group used by most layers
    const tilesetGroup = [
      fieldB, fieldC, harborC, villageB, forestB, desertC,
      mountainsB, desertB, forestC, intPt1, intPt2, intPt3,
      intPt4, intPt5, wallsTileset,
    ];

    // ----- 2. Rendering layers (bottom → top) -----
    map.createLayer("Bottom Ground", tilesetGroup, 0, 0);
    map.createLayer("Exterior Ground", tilesetGroup, 0, 0);
    map.createLayer("Exterior Decoration L1", tilesetGroup, 0, 0);
    map.createLayer("Exterior Decoration L2", tilesetGroup, 0, 0);
    map.createLayer("Interior Ground", tilesetGroup, 0, 0);
    map.createLayer("Wall", [fieldC, wallsTileset], 0, 0);
    map.createLayer("Interior Furniture L1", tilesetGroup, 0, 0);
    // NOTE: trailing space in layer name — matches Tiled JSON exactly
    map.createLayer("Interior Furniture L2 ", tilesetGroup, 0, 0);

    const fgL1 = map.createLayer("Foreground L1", tilesetGroup, 0, 0);
    const fgL2 = map.createLayer("Foreground L2", tilesetGroup, 0, 0);
    if (fgL1) fgL1.setDepth(2);
    if (fgL2) fgL2.setDepth(2);

    // Collision layer (hidden, below everything) — used for wall-walking prevention
    const collisionsLayer = map.createLayer("Collisions", collisionsTileset, 0, 0);
    if (collisionsLayer) {
      collisionsLayer.setCollisionByProperty({ collide: true });
      collisionsLayer.setVisible(false);
      collisionsLayer.setDepth(-1);
      this.collisionLayer = collisionsLayer;
    }

    // ----- 3. Camera anchor (invisible physics sprite) -----
    this.cameraTarget = this.physics.add
      .sprite(2400, 588, "__DEFAULT")
      .setSize(30, 40)
      .setOffset(0, 0);
    this.cameraTarget.setDepth(-1);
    this.cameraTarget.setVisible(false);

    // ----- 4. Camera setup -----
    const camera = this.cameras.main;
    camera.startFollow(this.cameraTarget);
    camera.setBounds(0, 0, map.widthInPixels, map.heightInPixels);

    // ----- 5. Keyboard cursors for camera panning -----
    if (this.input.keyboard) {
      this.cursors = this.input.keyboard.createCursorKeys();
    }

    // ----- 6. Day/night lighting overlay (fixed to camera) -----
    this.lightingOverlay = this.add
      .rectangle(0, 0, this.cameras.main.width * 2, this.cameras.main.height * 2, 0x0c1445)
      .setDepth(100)
      .setScrollFactor(0)
      .setAlpha(0)
      .setOrigin(0, 0);

    // Resize overlay when game resizes
    this.scale.on("resize", (gameSize: Phaser.Structs.Size) => {
      if (!this.lightingOverlay?.active) return;
      this.lightingOverlay.setSize(gameSize.width * 2, gameSize.height * 2);
    });

    // ----- 7. EventBridge listeners -----
    this.unsubscribers.push(
      eventBridge.on("focus-agent", ({ agentId }) => {
        this.handleFocusAgent(agentId);
      }),
      eventBridge.on("keyboard-capture", ({ enabled }) => {
        this.keyboardEnabled = enabled;
      }),
      eventBridge.on("tick-update", (data) => {
        this.handleTickUpdate(data);
      }),
      eventBridge.on("select-agent", ({ agentId }) => {
        this.handleSelectAgent(agentId);
      }),
      eventBridge.on("speech-event", (data) => {
        this.handleSpeechEvent(data);
      }),
      eventBridge.on("set-scenario", ({ scenarioId }) => {
        console.log(`[VilleScene] set-scenario received: ${scenarioId}`);
        this.scenarioConfig = getScenarioConfig(scenarioId);
        // Move camera to scenario's starting position
        this.cameraTarget?.setPosition(
          this.scenarioConfig.cameraStartX,
          this.scenarioConfig.cameraStartY,
        );
        this.cameraTarget?.body?.setVelocity(0);

        // Replay any buffered tick data now that we have the config
        if (this.pendingTickData) {
          console.log(`[VilleScene] Replaying buffered tick data (tick=${this.pendingTickData.tick})`);
          const buffered = this.pendingTickData;
          this.pendingTickData = null;
          this.handleTickUpdate(buffered);
        }
      }),
    );

    // ----- 7. Emit scene-ready -----
    eventBridge.emit("scene-ready");
  }

  // =========================================================================
  // Update (runs every frame)
  // =========================================================================

  update(): void {
    if (!this.add) return; // Scene destroyed
    // --- Camera movement via arrow keys ---
    if (!this.cursors || !this.keyboardEnabled) {
      this.cameraTarget?.body?.setVelocity(0);
    } else {
      const speed = 400;
      this.cameraTarget.body?.setVelocity(0);

      if (this.cursors.left.isDown) {
        this.cameraTarget.body?.setVelocityX(-speed);
      } else if (this.cursors.right.isDown) {
        this.cameraTarget.body?.setVelocityX(speed);
      }

      if (this.cursors.up.isDown) {
        this.cameraTarget.body?.setVelocityY(-speed);
      } else if (this.cursors.down.isDown) {
        this.cameraTarget.body?.setVelocityY(speed);
      }
    }

    // --- Task 5: Pixel-walking movement for every persona ---
    this.personas.forEach((persona, agentId) => {
      const target = this.movementTargets.get(agentId);
      const { sprite } = persona;

      if (!target) {
        // No movement target — idle
        this.stopAndIdle(persona);
        return;
      }

      const dx = target.x - sprite.x;
      const dy = target.y - sprite.y;
      const distance = Math.sqrt(dx * dx + dy * dy);

      if (distance < 2) {
        // Close enough — snap and idle
        sprite.setPosition(target.x, target.y);
        this.stopAndIdle(persona);
        this.movementTargets.delete(agentId);
      } else {
        // Check if the straight-line path crosses a collision tile.
        // If so, teleport the sprite to avoid visually walking through walls.
        if (this.pathCrossesCollision(sprite.x, sprite.y, target.x, target.y)) {
          sprite.setPosition(target.x, target.y);
          this.stopAndIdle(persona);
          this.movementTargets.delete(agentId);
        } else {
          // Move toward target at 2px per frame
          const moveSpeed = 2;
          const threshold = 1;

          if (Math.abs(dx) > Math.abs(dy)) {
            // Horizontal dominant
            if (dx > threshold) {
              sprite.x += moveSpeed;
              persona.lastDirection = "right";
              this.playWalkAnim(sprite, persona, "right");
            } else if (dx < -threshold) {
              sprite.x -= moveSpeed;
              persona.lastDirection = "left";
              this.playWalkAnim(sprite, persona, "left");
            }
            // Also move vertically to keep proportional
            sprite.y += (dy / distance) * moveSpeed;
          } else {
            // Vertical dominant
            if (dy > threshold) {
              sprite.y += moveSpeed;
              persona.lastDirection = "down";
              this.playWalkAnim(sprite, persona, "down");
            } else if (dy < -threshold) {
              sprite.y -= moveSpeed;
              persona.lastDirection = "up";
              this.playWalkAnim(sprite, persona, "up");
            }
            // Also move horizontally to keep proportional
            sprite.x += (dx / distance) * moveSpeed;
          }
        }
      }

      // Update label position to follow sprite
      persona.labelContainer.setPosition(sprite.x, sprite.y - 44);
    });

    // Update conversation bubble positions (follow midpoint of agents)
    let bubbleSlot = 0;
    this.conversationBubbles.forEach((bubble) => {
      const p1 = this.personas.get(bubble.agent1Id);
      const p2 = this.personas.get(bubble.agent2Id);
      if (p1 && p2) {
        const midX = (p1.sprite.x + p2.sprite.x) / 2;
        const midY = Math.min(p1.sprite.y, p2.sprite.y) - 70 - (bubbleSlot * 70);
        bubble.container.setPosition(midX, midY);
      }
      bubbleSlot++;
    });
  }

  // =========================================================================
  // Task 4: Character Atlas Loading + Animations
  // =========================================================================

  /**
   * Ensure walk animations exist for this character.
   * All spritesheets are preloaded in preload(), so this just creates
   * the animation configs if they don't already exist.
   *
   * Frame layout: 32×32 frames, 3 columns × 4 rows (96×128 PNG)
   *   Row 0 (frames 0-2): down walk
   *   Row 1 (frames 3-5): left walk
   *   Row 2 (frames 6-8): right walk
   *   Row 3 (frames 9-11): up walk
   */
  private ensureAnimationsCreated(characterName: string): void {
    // Check if animations already exist for this character
    if (this.anims.exists(`${characterName}-down-walk`)) {
      return;
    }

    // Walk cycle: left-step, center, right-step, center (4-frame bounce)
    const walkFrames: Record<string, number[]> = {
      down: [0, 1, 2, 1],
      left: [3, 4, 5, 4],
      right: [6, 7, 8, 7],
      up: [9, 10, 11, 10],
    };

    for (const [dir, frames] of Object.entries(walkFrames)) {
      this.anims.create({
        key: `${characterName}-${dir}-walk`,
        frames: frames.map((f) => ({ key: characterName, frame: f })),
        frameRate: 6,
        repeat: -1,
      });
    }
  }

  /**
   * Create a persona sprite + pronunciatio text for an agent and store it.
   * All character spritesheets are preloaded, so textures are immediately available.
   */
  private createPersona(
    agentId: string,
    characterName: string,
    tileX: number,
    tileY: number,
  ): void {
    console.log(`[VilleScene] createPersona: ${agentId} char=${characterName} tile=(${tileX},${tileY}) config=${!!this.scenarioConfig}`);

    // Ensure walk animations exist for this character
    this.ensureAnimationsCreated(characterName);

    const pixelX = tileX * this.TILE_WIDTH + this.TILE_WIDTH / 2; // center of tile
    const pixelY = tileY * this.TILE_WIDTH + this.TILE_WIDTH;     // bottom of tile

    // Use preloaded texture — fall back to __DEFAULT if sprite name is unknown
    const textureReady = this.textures.exists(characterName);
    const textureKey = textureReady ? characterName : "__DEFAULT";
    const frame = textureReady ? VilleScene.IDLE_FRAMES["down"] : undefined;

    if (!textureReady) {
      console.warn(`[VilleScene] Texture not found for character: ${characterName}, using fallback`);
    }

    // Create physics sprite
    const sprite = this.physics.add.sprite(pixelX, pixelY, textureKey, frame);
    sprite.displayWidth = 40;
    sprite.scaleY = sprite.scaleX;
    sprite.setDepth(1);

    // Make interactive — clicking emits agent-clicked to React
    sprite.setInteractive();
    sprite.on("pointerdown", () => {
      eventBridge.emit("agent-clicked", { agentId });
    });

    // Speech-bubble-style label (white rounded rect with tail)
    const labelText = this.add.text(0, 0, "", {
      fontSize: "11px",
      fontFamily: "Arial, sans-serif",
      color: "#000000",
    }).setOrigin(0.5);
    const labelBg = this.add.graphics();
    const labelContainer = this.add
      .container(pixelX, pixelY - 44, [labelBg, labelText])
      .setDepth(3);

    this.personas.set(agentId, {
      sprite,
      labelContainer,
      labelText,
      labelBg,
      lastDirection: "down",
      characterName,
      textureReady,
    });
  }

  // =========================================================================
  // Task 5: Movement System — WebSocket-Driven Pixel-Walking
  // =========================================================================

  /**
   * Handle a tick-update from the WebSocket (via EventBridge).
   * Creates new personas on first sight; sets movement targets for existing ones.
   * If scenarioConfig is not yet set, buffers data and replays when config arrives.
   */
  private handleTickUpdate(data: {
    agents: Record<string, AgentState>;
    tick: number;
    time: string;
    day: number;
  }): void {
    // Guard against events arriving after scene is destroyed (HMR)
    if (!this.add) return;
    // If scenarioConfig isn't set yet, buffer this data and wait
    if (!this.scenarioConfig) {
      this.pendingTickData = data;
      return;
    }

    const config = this.scenarioConfig;

    for (const [agentId, agent] of Object.entries(data.agents)) {
      const [gridX, gridY] = agent.location;
      const characterName = agent.sprite_character;

      // Transform backend grid coords → the_ville pixel coords
      const [pixelX, pixelY] = gridToPixel(gridX, gridY, config);

      // Create persona on first encounter
      if (!this.personas.has(agentId)) {
        const tileX = config.originX + gridX;
        const tileY = config.originY + gridY;
        this.createPersona(agentId, characterName, tileX, tileY);
      }

      // Set pixel-level movement target
      this.movementTargets.set(agentId, { x: pixelX, y: pixelY });

      // Update pronunciatio label with first name + emoji
      const persona = this.personas.get(agentId);
      if (persona && persona.labelText.active) {
        const label = `${getFirstName(agent.name)}: ${agent.action_emoji || ""}`;
        persona.labelText.setText(label);
        this.drawLabelBubble(persona);
      }
    }

    // Update day/night lighting
    this.updateLighting(data.time);
  }

  /**
   * Update the day/night lighting overlay based on simulation time.
   */
  private updateLighting(timeStr: string): void {
    const hour = parseTimeToHour(timeStr);
    const darkness = getDarkness(hour);
    const ambient = getAmbientColor(hour);

    // Convert ambient color to Phaser integer color
    const color = Phaser.Display.Color.GetColor(ambient.r, ambient.g, ambient.b);
    this.lightingOverlay.setFillStyle(color);
    this.lightingOverlay.setAlpha(darkness * 0.65);
  }

  /**
   * Focus camera on a specific agent by moving cameraTarget to their sprite.
   */
  private handleFocusAgent(agentId: string): void {
    if (!this.add) return;
    const persona = this.personas.get(agentId);
    if (persona) {
      this.cameraTarget?.setPosition(persona.sprite.x, persona.sprite.y);
      this.cameraTarget?.body?.setVelocity(0);
    } else {
      console.log("[VilleScene] focus-agent: persona not found for", agentId);
    }
  }

  /**
   * Select an agent — tint selected sprite yellow, clear previous selection.
   */
  private handleSelectAgent(agentId: string | null): void {
    if (!this.add) return;
    // Clear previous selection
    if (this.selectedAgent) {
      const prev = this.personas.get(this.selectedAgent);
      if (prev) {
        prev.sprite.clearTint();
      }
    }

    this.selectedAgent = agentId;

    // Apply yellow tint to newly selected agent
    if (agentId) {
      const persona = this.personas.get(agentId);
      if (persona) {
        persona.sprite.setTint(0xffff00);
      }
    }
  }

  // =========================================================================
  // Speech Bubbles — White dialogue boxes with accumulated conversation
  // =========================================================================

  /**
   * Draw/redraw the white rounded-rect background for a pronunciatio label.
   * Called when text changes (not every frame — container handles repositioning).
   */
  private drawLabelBubble(persona: PersonaData): void {
    const { labelText, labelBg } = persona;
    const w = labelText.width + 16;
    const h = labelText.height + 8;

    labelBg.clear();

    // White fill
    labelBg.fillStyle(0xffffff, 0.95);
    labelBg.fillRoundedRect(-w / 2, -h / 2, w, h, 6);

    // Dark border
    labelBg.lineStyle(1.5, 0x555555, 1);
    labelBg.strokeRoundedRect(-w / 2, -h / 2, w, h, 6);

    // Small tail triangle pointing down toward sprite
    const tailY = h / 2;
    labelBg.fillStyle(0xffffff, 0.95);
    labelBg.fillTriangle(-4, tailY, 4, tailY, 0, tailY + 6);
    // Stroke only the two outer edges of the tail (not the top edge shared with rect)
    labelBg.lineStyle(1.5, 0x555555, 1);
    labelBg.lineBetween(-4, tailY, 0, tailY + 6);
    labelBg.lineBetween(4, tailY, 0, tailY + 6);
  }

  /**
   * Handle a speech event: create or append to an accumulated conversation
   * dialogue box positioned between the two conversing agents.
   */
  private handleSpeechEvent(data: {
    agentId: string;
    agentName: string;
    text: string;
    target: string;
    emotion: string;
  }): void {
    // Guard against events arriving after scene is destroyed (HMR)
    if (!this.add) return;
    if (!data.text || !data.target) return;

    // Create a stable key for this agent pair (sorted alphabetically)
    const pairKey = [data.agentId, data.target].sort().join("|");
    const speakerFirst = getFirstName(data.agentName);
    // Truncate long utterances to keep the box compact
    const maxLen = 80;
    const truncated = data.text.length > maxLen
      ? data.text.slice(0, maxLen) + "..."
      : data.text;
    const newLine = `[${speakerFirst}]: ${truncated}`;

    const existing = this.conversationBubbles.get(pairKey);

    if (existing) {
      // Append to existing conversation box
      existing.lines.push(newLine);
      // Keep only last 2 lines so the box stays compact
      if (existing.lines.length > 2) {
        existing.lines = existing.lines.slice(-2);
      }
      existing.textObj.setText(existing.lines.join("\n"));
      this.drawConversationBubble(existing);

      // Reset the hide timer
      if (existing.hideTimer) existing.hideTimer.destroy();
      existing.hideTimer = this.time.delayedCall(8000, () => {
        this.removeConversationBubble(pairKey);
      });
    } else {
      // Create new conversation box
      const textObj = this.add.text(0, 0, newLine, {
        fontSize: "10px",
        fontFamily: "Arial, sans-serif",
        color: "#000000",
        wordWrap: { width: 200 },
        lineSpacing: 3,
      }).setOrigin(0.5);

      const bg = this.add.graphics();

      // Position at midpoint between agents, above them
      // Offset vertically by existing bubble count to prevent overlap
      const p1 = this.personas.get(data.agentId);
      const p2 = this.personas.get(data.target);
      let posX = 0, posY = 0;
      const verticalSlot = this.conversationBubbles.size;
      if (p1 && p2) {
        posX = (p1.sprite.x + p2.sprite.x) / 2;
        posY = Math.min(p1.sprite.y, p2.sprite.y) - 70 - (verticalSlot * 70);
      } else if (p1) {
        posX = p1.sprite.x;
        posY = p1.sprite.y - 70 - (verticalSlot * 70);
      }

      const container = this.add
        .container(posX, posY, [bg, textObj])
        .setDepth(5);

      const bubbleData: ConversationBubbleData = {
        container,
        textObj,
        bg,
        lines: [newLine],
        hideTimer: this.time.delayedCall(8000, () => {
          this.removeConversationBubble(pairKey);
        }),
        agent1Id: data.agentId,
        agent2Id: data.target,
      };

      this.conversationBubbles.set(pairKey, bubbleData);
      this.drawConversationBubble(bubbleData);
    }
  }

  /** Draw/redraw the white rounded-rect background for a conversation box. */
  private drawConversationBubble(bubble: ConversationBubbleData): void {
    const { textObj, bg } = bubble;
    const w = textObj.width + 20;
    const h = textObj.height + 16;

    bg.clear();

    // White fill with slight transparency
    bg.fillStyle(0xffffff, 0.95);
    bg.fillRoundedRect(-w / 2, -h / 2, w, h, 8);

    // Dark border
    bg.lineStyle(1.5, 0x444444, 1);
    bg.strokeRoundedRect(-w / 2, -h / 2, w, h, 8);

    // Small tail pointing down
    const tailY = h / 2;
    bg.fillStyle(0xffffff, 0.95);
    bg.fillTriangle(-5, tailY, 5, tailY, 0, tailY + 8);
    bg.lineStyle(1.5, 0x444444, 1);
    bg.lineBetween(-5, tailY, 0, tailY + 8);
    bg.lineBetween(5, tailY, 0, tailY + 8);
  }

  /** Remove a conversation bubble and clean up resources. */
  private removeConversationBubble(pairKey: string): void {
    const bubble = this.conversationBubbles.get(pairKey);
    if (!bubble) return;
    if (bubble.hideTimer) bubble.hideTimer.destroy();
    bubble.container.destroy();
    this.conversationBubbles.delete(pairKey);
  }

  // =========================================================================
  // Helpers
  // =========================================================================

  /** Stop sprite movement and show idle frame based on last direction. */
  private stopAndIdle(persona: PersonaData): void {
    const { sprite, lastDirection } = persona;
    if (sprite.anims.isPlaying) {
      sprite.anims.stop();
    }
    // Set idle frame only when the real texture is loaded
    if (persona.textureReady) {
      const idleFrame = VilleScene.IDLE_FRAMES[lastDirection] ?? 1;
      sprite.setFrame(idleFrame);
    }
  }

  /** Play walk animation for the given direction if not already playing. */
  private playWalkAnim(
    sprite: Phaser.Types.Physics.Arcade.SpriteWithDynamicBody,
    persona: PersonaData,
    direction: string,
  ): void {
    if (!persona.textureReady) return; // Can't animate until atlas is loaded
    const animKey = `${persona.characterName}-${direction}-walk`;
    if (this.anims.exists(animKey)) {
      if (!sprite.anims.isPlaying || sprite.anims.currentAnim?.key !== animKey) {
        sprite.anims.play(animKey);
      }
    }
    persona.lastDirection = direction;
  }

  /**
   * Check if the straight-line path between two pixel positions crosses
   * a collision tile on the tilemap. Samples points along the path
   * and checks the Collisions layer for non-empty tiles.
   */
  private pathCrossesCollision(
    fromX: number,
    fromY: number,
    toX: number,
    toY: number,
  ): boolean {
    if (!this.collisionLayer) return false;

    const dx = toX - fromX;
    const dy = toY - fromY;
    const dist = Math.sqrt(dx * dx + dy * dy);

    // Sample every half-tile (16px) along the path
    const steps = Math.ceil(dist / 16);
    if (steps <= 1) return false;

    for (let i = 1; i < steps; i++) {
      const t = i / steps;
      const sampleX = fromX + dx * t;
      const sampleY = fromY + dy * t;

      // Convert pixel position to tile coordinates
      const tileX = Math.floor(sampleX / this.TILE_WIDTH);
      const tileY = Math.floor(sampleY / this.TILE_WIDTH);

      const tile = this.collisionLayer.getTileAt(tileX, tileY);
      if (tile && tile.index !== -1 && tile.index !== 0) {
        return true; // Path crosses a collision tile
      }
    }
    return false;
  }

  // =========================================================================
  // Cleanup
  // =========================================================================

  /** Cleanup EventBridge subscriptions and conversation bubbles */
  shutdown(): void {
    for (const unsub of this.unsubscribers) {
      unsub();
    }
    this.unsubscribers = [];
    // Clean up conversation bubbles
    this.conversationBubbles.forEach((bubble) => {
      if (bubble.hideTimer) bubble.hideTimer.destroy();
      bubble.container.destroy();
    });
    this.conversationBubbles.clear();
  }
}
