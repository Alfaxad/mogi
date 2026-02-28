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
  pronunciatio: Phaser.GameObjects.Text;
  lastDirection: string;
}

// ---------------------------------------------------------------------------
// Tileset loading configuration
// ---------------------------------------------------------------------------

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

/** Extract initials from a full name, e.g. "Isabella Rodriguez" → "IR" */
function getInitials(name: string): string {
  return name
    .split(/[\s_]+/)
    .map((word) => word.charAt(0).toUpperCase())
    .join("");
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
  private loadingCharacters = new Set<string>();
  private selectedAgent: string | null = null;
  private readonly TILE_WIDTH = 32;

  // --- Task 5: Movement ---
  private movementTargets = new Map<string, { x: number; y: number }>();

  // --- Task 8: Scenario mapping ---
  private scenarioConfig: ScenarioMapConfig | null = null;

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

    // Collision layer (hidden, below everything)
    const collisionsLayer = map.createLayer("Collisions", collisionsTileset, 0, 0);
    if (collisionsLayer) {
      collisionsLayer.setCollisionByProperty({ collide: true });
      collisionsLayer.setDepth(-1);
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
        this.scenarioConfig = getScenarioConfig(scenarioId);
        // Move camera to scenario's starting position
        this.cameraTarget.setPosition(
          this.scenarioConfig.cameraStartX,
          this.scenarioConfig.cameraStartY,
        );
        this.cameraTarget.body.setVelocity(0);
      }),
    );

    // ----- 7. Emit scene-ready -----
    eventBridge.emit("scene-ready");
  }

  // =========================================================================
  // Update (runs every frame)
  // =========================================================================

  update(): void {
    // --- Camera movement via arrow keys ---
    if (!this.cursors || !this.keyboardEnabled) {
      this.cameraTarget?.body?.setVelocity(0);
    } else {
      const speed = 400;
      this.cameraTarget.body.setVelocity(0);

      if (this.cursors.left.isDown) {
        this.cameraTarget.body.setVelocityX(-speed);
      } else if (this.cursors.right.isDown) {
        this.cameraTarget.body.setVelocityX(speed);
      }

      if (this.cursors.up.isDown) {
        this.cameraTarget.body.setVelocityY(-speed);
      } else if (this.cursors.down.isDown) {
        this.cameraTarget.body.setVelocityY(speed);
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

      // Update pronunciatio position to follow sprite
      persona.pronunciatio.setPosition(sprite.x, sprite.y - 40);
    });
  }

  // =========================================================================
  // Task 4: Character Atlas Loading + Animations
  // =========================================================================

  /**
   * Ensure the character's atlas (spritesheet) and walk animations are loaded.
   * Safe to call multiple times — will skip if already loaded or in progress.
   */
  private ensureCharacterLoaded(characterName: string): void {
    // Already loaded or currently loading — nothing to do
    if (this.textures.exists(characterName) || this.loadingCharacters.has(characterName)) {
      return;
    }

    this.loadingCharacters.add(characterName);

    // Queue mid-game asset load
    this.load.atlas(
      characterName,
      `assets/characters/sprites/${characterName}.png`,
      "assets/characters/atlas.json",
    );

    // When this specific atlas finishes loading, create the 4 walk animations
    this.load.once(`filecomplete-atlas-${characterName}`, () => {
      const directions = ["down", "left", "right", "up"] as const;
      for (const dir of directions) {
        this.anims.create({
          key: `${characterName}-${dir}-walk`,
          frames: this.anims.generateFrameNames(characterName, {
            prefix: `${dir}-walk.`,
            start: 0,
            end: 3,
            zeroPad: 3,
          }),
          frameRate: 4,
          repeat: -1,
        });
      }
      this.loadingCharacters.delete(characterName);
    });

    // Kick off the load queue
    this.load.start();
  }

  /**
   * Create a persona sprite + pronunciatio text for an agent and store it.
   */
  private createPersona(
    agentId: string,
    characterName: string,
    tileX: number,
    tileY: number,
  ): void {
    // Ensure atlas is loaded (may be async, sprite will show default until ready)
    this.ensureCharacterLoaded(characterName);

    const pixelX = tileX * this.TILE_WIDTH + this.TILE_WIDTH / 2; // center of tile
    const pixelY = tileY * this.TILE_WIDTH + this.TILE_WIDTH;     // bottom of tile

    // Create physics sprite
    const sprite = this.physics.add.sprite(pixelX, pixelY, characterName, "down");
    sprite.displayWidth = 40;
    sprite.scaleY = sprite.scaleX;
    sprite.setDepth(1);

    // Make interactive — clicking emits agent-clicked to React
    sprite.setInteractive();
    sprite.on("pointerdown", () => {
      eventBridge.emit("agent-clicked", { agentId });
    });

    // Pronunciatio text (emoji/action label above character)
    const pronunciatio = this.add
      .text(pixelX, pixelY - 40, "", {
        fontSize: "14px",
        color: "#ffffff",
        backgroundColor: "rgba(0,0,0,0.6)",
        padding: { left: 4, right: 4, top: 2, bottom: 2 },
      })
      .setDepth(3)
      .setOrigin(0.5);

    this.personas.set(agentId, {
      sprite,
      pronunciatio,
      lastDirection: "down",
    });
  }

  // =========================================================================
  // Task 5: Movement System — WebSocket-Driven Pixel-Walking
  // =========================================================================

  /**
   * Handle a tick-update from the WebSocket (via EventBridge).
   * Creates new personas on first sight; sets movement targets for existing ones.
   */
  private handleTickUpdate(data: {
    agents: Record<string, AgentState>;
    tick: number;
    time: string;
    day: number;
  }): void {
    for (const [agentId, agent] of Object.entries(data.agents)) {
      const [gridX, gridY] = agent.location;
      const characterName = agent.sprite_character;

      // Transform backend grid coords → the_ville pixel coords
      const config = this.scenarioConfig;
      const [pixelX, pixelY] = config
        ? gridToPixel(gridX, gridY, config)
        : [gridX * this.TILE_WIDTH + this.TILE_WIDTH / 2, gridY * this.TILE_WIDTH + this.TILE_WIDTH];

      // Create persona on first encounter
      if (!this.personas.has(agentId)) {
        const tileX = config ? config.originX + gridX : gridX;
        const tileY = config ? config.originY + gridY : gridY;
        this.createPersona(agentId, characterName, tileX, tileY);
      }

      // Set pixel-level movement target
      this.movementTargets.set(agentId, { x: pixelX, y: pixelY });

      // Update pronunciatio with initials + emoji
      const persona = this.personas.get(agentId);
      if (persona) {
        const label = `${getInitials(agent.name)}: ${agent.action_emoji || ""}`;
        persona.pronunciatio.setText(label);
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
    const persona = this.personas.get(agentId);
    if (persona) {
      this.cameraTarget.setPosition(persona.sprite.x, persona.sprite.y);
      this.cameraTarget.body.setVelocity(0);
    } else {
      console.log("[VilleScene] focus-agent: persona not found for", agentId);
    }
  }

  /**
   * Select an agent — tint selected sprite yellow, clear previous selection.
   */
  private handleSelectAgent(agentId: string | null): void {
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
  // Task 6: Speech Bubbles
  // =========================================================================

  /**
   * Show a temporary speech bubble near an agent sprite.
   */
  private handleSpeechEvent(data: {
    agentId: string;
    agentName: string;
    text: string;
    emotion: string;
  }): void {
    const persona = this.personas.get(data.agentId);
    if (!persona) return;

    const { sprite } = persona;

    // Create speech bubble text
    const bubble = this.add
      .text(sprite.x, sprite.y - 60, data.text, {
        fontSize: "12px",
        color: "#ffffff",
        backgroundColor: "#333333",
        padding: { left: 8, right: 8, top: 6, bottom: 6 },
        wordWrap: { width: 200 },
        align: "center",
      })
      .setDepth(4)
      .setOrigin(0.5, 1);

    // Auto-hide after a duration proportional to text length (min 2s)
    const duration = Math.max(2000, data.text.length * 60);
    this.time.delayedCall(duration, () => {
      bubble.destroy();
    });

    // Follow the sprite while visible by updating position each frame
    const followEvent = this.time.addEvent({
      delay: 16, // ~60fps
      loop: true,
      callback: () => {
        if (bubble.active) {
          bubble.setPosition(sprite.x, sprite.y - 60);
        } else {
          followEvent.destroy();
        }
      },
    });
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
    // Set idle frame corresponding to last direction
    const texture = sprite.texture.key;
    if (this.textures.exists(texture) && texture !== "__DEFAULT") {
      sprite.setFrame(lastDirection);
    }
  }

  /** Play walk animation for the given direction if not already playing. */
  private playWalkAnim(
    sprite: Phaser.Types.Physics.Arcade.SpriteWithDynamicBody,
    persona: PersonaData,
    direction: string,
  ): void {
    const animKey = `${sprite.texture.key}-${direction}-walk`;
    if (this.anims.exists(animKey)) {
      if (!sprite.anims.isPlaying || sprite.anims.currentAnim?.key !== animKey) {
        sprite.anims.play(animKey);
      }
    }
    persona.lastDirection = direction;
  }

  // =========================================================================
  // Cleanup
  // =========================================================================

  /** Cleanup EventBridge subscriptions */
  shutdown(): void {
    for (const unsub of this.unsubscribers) {
      unsub();
    }
    this.unsubscribers = [];
  }
}
