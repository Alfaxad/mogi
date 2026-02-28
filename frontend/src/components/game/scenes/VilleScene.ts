/**
 * VilleScene — Main Phaser scene rendering the_ville tilemap.
 * Based on generative_agents reference implementation.
 */
import Phaser from "phaser";
import { eventBridge } from "../EventBridge";

// Tileset loading configuration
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

export class VilleScene extends Phaser.Scene {
  private cameraTarget!: Phaser.Types.Physics.Arcade.SpriteWithDynamicBody;
  private cursors!: Phaser.Types.Input.Keyboard.CursorKeys;
  private keyboardEnabled = true;

  // Store EventBridge unsubscribe functions for cleanup
  private unsubscribers: Array<() => void> = [];

  constructor() {
    super({ key: "VilleScene" });
  }

  preload(): void {
    // Load tilemap JSON
    this.load.tilemapTiledJSON("map", "assets/the_ville/the_ville_jan7.json");

    // Load all tileset images
    for (const { key, path } of TILESET_IMAGES) {
      this.load.image(key, path);
    }
  }

  create(): void {
    // 1. Create tilemap
    const map = this.make.tilemap({ key: "map" });

    // 2. Add all tilesets (Tiled name → Phaser cache key)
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

    // 3. Create rendering layers (order matters — bottom to top)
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

    // 4. Camera anchor (invisible physics sprite)
    this.cameraTarget = this.physics.add
      .sprite(2400, 588, "__DEFAULT")
      .setSize(30, 40)
      .setOffset(0, 0);
    this.cameraTarget.setDepth(-1);
    this.cameraTarget.setVisible(false);

    // 5. Camera setup
    const camera = this.cameras.main;
    camera.startFollow(this.cameraTarget);
    camera.setBounds(0, 0, map.widthInPixels, map.heightInPixels);

    // 6. Keyboard cursors for camera panning
    if (this.input.keyboard) {
      this.cursors = this.input.keyboard.createCursorKeys();
    }

    // 7. EventBridge listeners
    this.unsubscribers.push(
      eventBridge.on("focus-agent", ({ agentId }) => {
        // Will be implemented in Task 5 when we have agent sprites
        console.log("[VilleScene] focus-agent:", agentId);
      }),
      eventBridge.on("keyboard-capture", ({ enabled }) => {
        this.keyboardEnabled = enabled;
      }),
    );

    // 8. Emit scene-ready
    eventBridge.emit("scene-ready");
  }

  update(): void {
    if (!this.cursors || !this.keyboardEnabled) {
      this.cameraTarget?.body?.setVelocity(0);
      return;
    }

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

  /** Cleanup EventBridge subscriptions */
  shutdown(): void {
    for (const unsub of this.unsubscribers) {
      unsub();
    }
    this.unsubscribers = [];
  }
}
