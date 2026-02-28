/**
 * Main game scene — stub for Task 1 (fleshed out in Task 3).
 */
import Phaser from "phaser";

export class VilleScene extends Phaser.Scene {
  constructor() {
    super({ key: "VilleScene" });
  }

  preload(): void {
    // Will load tilemap + tilesets in Task 3
  }

  create(): void {
    // Will create tilemap layers + camera in Task 3
    this.add.text(
      this.cameras.main.centerX,
      this.cameras.main.centerY,
      "Phaser 3 — VilleScene loaded ✓",
      { fontSize: "20px", color: "#ffffff" }
    ).setOrigin(0.5);
  }
}
