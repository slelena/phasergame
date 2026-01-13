// src/scenes/Game.ts
import Phaser from "phaser";
import Player from "../gameObjects/Player";

export class Game extends Phaser.Scene {
  private player1!: Player;
  private player2!: Player;

  private pad1?: Phaser.Input.Gamepad.Gamepad;
  private pad2?: Phaser.Input.Gamepad.Gamepad;

  constructor() {
    super("Game");
  }

  preload(): void {
    this.load.image("arena-bg", "assets/arena_bg.png");

    this.load.spritesheet("player", "assets/Idle.png", {
      frameWidth: 48,
      frameHeight: 48,
    });

    this.load.spritesheet("player_jump", "assets/Jump.png", {
      frameWidth: 48,
      frameHeight: 48,
    });

    this.load.spritesheet("player_run", "assets/Run.png", {
      frameWidth: 48,
      frameHeight: 48,
    });

    this.load.spritesheet("player_attack_1", "assets/Attack_1.png", {
      frameWidth: 48,
      frameHeight: 48,
    });

    this.load.spritesheet("player_attack_2", "assets/Attack_2.png", {
      frameWidth: 48,
      frameHeight: 48,
    });

    this.load.spritesheet("player_attack_3", "assets/Attack_3.png", {
      frameWidth: 48,
      frameHeight: 48,
    });

    this.load.spritesheet("player_attack_4", "assets/Attack_4.png", {
      frameWidth: 48,
      frameHeight: 48,
    });
  }

  create(): void {
    this.resizeGame();

    window.addEventListener("resize", () => {
      this.resizeGame();
    });

    this.add.image(0, 0, "arena-bg").setOrigin(0, 0).setScrollFactor(0);

    this.textures.get("arena-bg").setFilter(Phaser.Textures.FilterMode.NEAREST);

    this.player1 = new Player(this, 150, 300, "player");
    this.player2 = new Player(this, 350, 300, "player");

    // --- Sword overlaps (damage / knockback)
    this.physics.add.overlap(this.player1.getHitbox(), this.player2, () => {
      console.log("overlap detected");
      if (!this.player1.tryRegisterHit()) return;

      console.log("Player 1 hit Player 2");

      const knockX = this.player1.flipX ? -250 : 250;

      // ✅ Best practice: apply knockback through player's state system
      this.player2.applyKnockback(knockX, -950, 180); // (vx, vy, durationMs)

      // TODO: apply health/damage here
    });

    this.physics.add.overlap(this.player2.getHitbox(), this.player1, () => {
      console.log("overlap detected");
      if (!this.player2.tryRegisterHit()) return;

      console.log("Player 2 hit Player 1");

      const knockX = this.player2.flipX ? -250 : 250;

      // ✅ Best practice: apply knockback through player's state system
      this.player1.applyKnockback(knockX, -950, 180);

      // TODO: apply health/damage here
    });

    this.assignAlreadyConnectedPads();

    this.time.delayedCall(200, () => this.assignAlreadyConnectedPads());
    this.time.delayedCall(800, () => this.assignAlreadyConnectedPads());
  }

  private assignAlreadyConnectedPads(): void {
    const pads = this.input.gamepad.gamepads;
    for (const pad of pads) {
      if (pad) this.assignPad(pad);
    }
  }

  private assignPad(pad: Phaser.Input.Gamepad.Gamepad): void {
    if (this.pad1?.index === pad.index || this.pad2?.index === pad.index)
      return;

    if (!this.pad1) {
      this.pad1 = pad;
      this.player1.setPad(pad);
      console.log("Assigned pad to Player 1:", pad.index, pad.id);
      return;
    }

    if (!this.pad2) {
      this.pad2 = pad;
      this.player2.setPad(pad);
      console.log("Assigned pad to Player 2:", pad.index, pad.id);
      return;
    }

    console.log("Extra pad connected (ignored):", pad.index, pad.id);
  }

  private resizeGame(): void {
    const baseW = 576; // SAME as GameConfig width
    const baseH = 324; // SAME as GameConfig height

    const canvas = this.game.canvas;
    const parent = canvas.parentElement!;

    const scaleX = parent.clientWidth / baseW;
    const scaleY = parent.clientHeight / baseH;
    const scale = Math.max(1, Math.floor(Math.min(scaleX, scaleY)));

    canvas.style.width = `${baseW * scale + 190}px`;
    canvas.style.height = `${baseH * scale + 100}px`;
  }

  update(): void {
    this.player1.update();
    this.player2.update();
  }
}
