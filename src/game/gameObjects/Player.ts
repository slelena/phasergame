import Phaser from "phaser";

enum MoveState {
  Normal,
  Attacking,
  Knockback,
}

enum AttackType {
  Attack1,
  Attack2,
}

export default class Player extends Phaser.Physics.Arcade.Sprite {
  private pad?: Phaser.Input.Gamepad.Gamepad;

  private speed = 150;
  private jumpSpeed = 360;

  // --- Input edge detection
  private prevJump = false;
  private prevAttack = false;

  // --- Movement authority
  private moveState: MoveState = MoveState.Normal;

  // Input intent (what the player wants)
  private inputMoveDirX = 0; // -1, 0, 1
  private jumpJustPressed = false;
  private attackJustPressed = false;

  // Desired velocities (what gets applied)
  private desiredVelocityX = 0;
  private desiredVelocityY: number | null = null; // null = don't touch Y this frame

  // --- Knockback timer (when it ends)
  private knockbackEndsAt = 0;

  // --- Attack & hitbox
  private isAttacking = false;
  private attackHitbox: Phaser.GameObjects.Zone;
  private attackHitboxBody: Phaser.Physics.Arcade.Body;
  private hitThisAttack = false;

  // --- Combo state
  private currentAttack: AttackType = AttackType.Attack1;
  private queuedAttack: AttackType | null = null;

  constructor(
    scene: Phaser.Scene,
    x: number,
    y: number,
    texture = "player",
    pad?: Phaser.Input.Gamepad.Gamepad
  ) {
    super(scene, x, y, texture);

    scene.add.existing(this);
    scene.physics.add.existing(this);

    this.setCollideWorldBounds(true);
    this.setGravityY(900);
    //this.setScale(2);

    this.pad = pad;

    const body = this.body as Phaser.Physics.Arcade.Body;
    body.setSize(13, 16);
    this.setOrigin(0.5, 1); // x center, y bottom (feet)
    body.setOffset(13, 20);


    // --- Create sword hitbox (invisible zone)
    this.attackHitbox = scene.add.zone(this.x, this.y, 40, 20);
    scene.physics.add.existing(this.attackHitbox);

    this.attackHitboxBody = this.attackHitbox
      .body as Phaser.Physics.Arcade.Body;
    this.attackHitboxBody.setAllowGravity(false);
    this.attackHitboxBody.setImmovable(true);
    this.attackHitboxBody.setSize(40, 20, true);
    this.attackHitboxBody.enable = false;

    this.createAnimations();

    // Enable hitbox only for “active” frames of the attack (tweak frame window)
    this.on(Phaser.Animations.Events.ANIMATION_UPDATE, (_anim, frame) => {
      const key = this.anims.currentAnim?.key;
      if (key !== "player-attack-1" && key !== "player-attack-2") return;

      // Tune these per spritesheet
      let active = false;
      if (key === "player-attack-1") {
        active = frame.index >= 4 && frame.index <= 7 && !this.hitThisAttack;
      } else {
        // Example active frames for attack 2 (adjust to your spritesheet)
        active = frame.index >= 3 && frame.index <= 6 && !this.hitThisAttack;
      }

      this.attackHitboxBody.enable = active;
      this.updateAttackHitboxPosition();
    });

    this.on(
      Phaser.Animations.Events.ANIMATION_COMPLETE,
      (anim: Phaser.Animations.Animation) => {
        // Attack 1 complete
        if (anim.key === "player-attack-1") {
          if (this.queuedAttack === AttackType.Attack2) {
            // Chain into attack 2
            this.queuedAttack = null;
            this.currentAttack = AttackType.Attack2;

            this.isAttacking = true;
            this.hitThisAttack = false;
            this.attackHitboxBody.enable = false;

            this.anims.play("player-attack-2", true);
            return;
          }

          // End attack sequence
          this.finishAttack();
          return;
        }

        // Attack 2 complete
        if (anim.key === "player-attack-2") {
          this.finishAttack();
          return;
        }
      }
    );
  }

  setPad(pad: Phaser.Input.Gamepad.Gamepad) {
    this.pad = pad;
  }

  // Expose hitbox to the Scene so it can register overlaps
  getHitbox(): Phaser.GameObjects.Zone {
    return this.attackHitbox;
  }

  /**
   * Called by Scene overlap callbacks.
   * Returns true once per attack if a hit is allowed.
   * Also disables the hitbox immediately (so it "disappears" after a hit).
   */
  tryRegisterHit(): boolean {
    if (!this.isAttacking) return false;
    if (this.hitThisAttack) return false;

    this.hitThisAttack = true;

    // sword disappears immediately after first hit
    this.attackHitboxBody.enable = false;

    return true;
  }

  /**
   * External force that should override input movement temporarily.
   * Best-practice: sets state to Knockback and lets update() apply it.
   */
  applyKnockback(vx: number, vy = 0, durationMs = 150) {
    const body = this.body as Phaser.Physics.Arcade.Body;

    this.cancelAttack();

    this.moveState = MoveState.Knockback;
    this.knockbackEndsAt = this.scene.time.now + durationMs;

    // store X so Knockback state can keep owning horizontal motion
    this.desiredVelocityX = vx;

    // --- Apply immediately (this frame)
    this.setVelocityX(vx);

    if (vy !== 0) {
      // If grounded, Arcade can "eat" small vertical impulses.
      // Nudge up 1px to ensure we're not glued to the floor.
      this.y -= 1;

      // Apply vertical impulse now
      this.setVelocityY(vy);

      // Make sure we don't get treated as grounded in the same moment
      body.blocked.down = false;
    }

    // IMPORTANT: don't keep forcing Y every frame during knockback
    // (let physics + gravity take over after the impulse)
    this.desiredVelocityY = null;
  }

  private finishAttack() {
    this.isAttacking = false;
    this.hitThisAttack = false;
    this.attackHitboxBody.enable = false;

    this.currentAttack = AttackType.Attack1;
    this.queuedAttack = null;

    if (this.moveState === MoveState.Attacking) {
      this.moveState = MoveState.Normal;
    }
  }

  private updateAttackHitboxPosition() {
    const facing = this.flipX ? -1 : 1;
    const key = this.anims.currentAnim?.key;

    // Default (attack 1)
    let offsetX = 12 * facing;
    let offsetY = -18;
    this.attackHitbox.setSize(15, 7);
    this.attackHitboxBody.setSize(15, 7, true);

    // Optional: different offsets for attack 2
    if (key === "player-attack-2") {
      offsetX = 15 * facing;
      offsetY = -20;
      this.attackHitbox.setSize(20, 15);
      this.attackHitboxBody.setSize(20, 15, true);
    }

    this.attackHitbox.setPosition(this.x + offsetX, this.y + offsetY);
    this.attackHitboxBody.updateFromGameObject();
  }

  private createAnimations(): void {
    const anims = this.scene.anims;

    if (!anims.exists("player-idle")) {
      anims.create({
        key: "player-idle",
        frames: anims.generateFrameNumbers("player", { start: 0, end: 5 }),
        frameRate: 6,
        repeat: -1,
      });

      anims.create({
        key: "player-run",
        frames: anims.generateFrameNumbers("player_run", { start: 0, end: 7 }),
        frameRate: 8,
        repeat: -1,
      });

      anims.create({
        key: "player-jump",
        frames: anims.generateFrameNumbers("player_jump", {
          start: 0,
          end: 10,
        }),
        frameRate: 11,
      });

      anims.create({
        key: "player-attack-1",
        frames: anims.generateFrameNumbers("player_attack_1", {
          start: 3,
          end: 8,
        }),
        frameRate: 16,
      });

      anims.create({
        key: "player-attack-2",
        frames: anims.generateFrameNumbers("player_attack_2", {
          start: 0,
          end: 3,
        }),
        frameRate: 12,
      });
    }
  }

  // --- Input -> intent only (no physics here)
  private readInputIntent(): void {
    if (!this.pad) {
      this.inputMoveDirX = 0;
      this.jumpJustPressed = false;
      this.attackJustPressed = false;
      return;
    }

    const jumpNow =
      this.pad.buttons.length > 2 ? this.pad.buttons[2].pressed : false;
    const attackNow =
      this.pad.buttons.length > 5 ? this.pad.buttons[5].pressed : false;

    this.jumpJustPressed = jumpNow && !this.prevJump;
    this.attackJustPressed = attackNow && !this.prevAttack;

    this.prevJump = jumpNow;
    this.prevAttack = attackNow;

    const axisX = this.pad.axes.length ? this.pad.axes[0].getValue() : 0;
    const deadzone = 0.2;

    let moveX = 0;
    if (axisX < -deadzone) moveX = -1;
    else if (axisX > deadzone) moveX = 1;

    this.inputMoveDirX = moveX;
  }

  // --- State -> desired velocities (no setVelocity here)
  private computeDesiredMotion(): void {
    const body = this.body as Phaser.Physics.Arcade.Body;

    // defaults each frame
    this.desiredVelocityY = null;

    // Let knockback expire automatically
    if (
      this.moveState === MoveState.Knockback &&
      this.scene.time.now >= this.knockbackEndsAt
    ) {
      this.moveState = MoveState.Normal;
    }

    // Start attacks from Normal only
    if (
      this.attackJustPressed &&
      this.moveState === MoveState.Normal &&
      !this.isAttacking
    ) {
      this.moveState = MoveState.Attacking;
      this.isAttacking = true;
      this.hitThisAttack = false;

      this.currentAttack = AttackType.Attack1;
      this.queuedAttack = null;

      // play attack 1
      this.anims.play("player-attack-1", true);
      return;
    }

    switch (this.moveState) {
      case MoveState.Knockback: {
        // desiredVelocityX/Y already set by applyKnockback()
        return;
      }

      case MoveState.Attacking: {
        // Optional: allow chaining attack 2 if pressed during attack 1
        if (this.attackJustPressed && this.isAttacking) {
          if (this.anims.currentAnim?.key === "player-attack-1") {
            this.queuedAttack = AttackType.Attack2;
          }
        }

        // Keep whatever desiredVelocityX was previously (or set 0 if you want)
        // this.desiredVelocityX = 0;
        return;
      }

      case MoveState.Normal:
      default: {
        // Face direction from input intent
        if (this.inputMoveDirX < 0 && !this.flipX) {
          body.setOffset(22, body.offset.y);
          this.setFlipX(true);
        }
        if (this.inputMoveDirX > 0 && this.flipX) {
          body.setOffset(13, body.offset.y);
          this.setFlipX(false);
        }

        // Desired horizontal motion from input intent
        this.desiredVelocityX = this.inputMoveDirX * this.speed;

        // Jump intent (only affects Y once)
        if (this.jumpJustPressed && body.blocked.down) {
          this.desiredVelocityY = -this.jumpSpeed;
        }
        return;
      }
    }
  }

  private cancelAttack() {
    this.isAttacking = false;
    this.hitThisAttack = false;

    // turn off sword hitbox immediately
    this.attackHitboxBody.enable = false;

    this.currentAttack = AttackType.Attack1;
    this.queuedAttack = null;

    // optional: stop attack animation so we don't depend on ANIMATION_COMPLETE
    const key = this.anims.currentAnim?.key;
    if (key === "player-attack-1" || key === "player-attack-2") {
      this.anims.stop();
    }
  }

  // --- One place where physics is applied
  private applyMotion(): void {
    this.setVelocityX(this.desiredVelocityX);

    if (this.desiredVelocityY !== null) {
      this.setVelocityY(this.desiredVelocityY);
    }
  }

  private updateAnimations(): void {
    const body = this.body as Phaser.Physics.Arcade.Body;

    // Don’t override attack animation while attacking
    if (this.moveState === MoveState.Attacking) return;

    if (!body.blocked.down) {
      this.anims.play("player-jump", true);
    } else if (Math.abs(body.velocity.x) > 0) {
      this.anims.play("player-run", true);
    } else {
      this.anims.play("player-idle", true);
    }
  }

  update(): void {
    if (!this.pad) return;

    // Keep hitbox following player (even when disabled)
    this.updateAttackHitboxPosition();

    // Input -> intent
    this.readInputIntent();

    // State -> desired velocities
    this.computeDesiredMotion();

    // Apply velocities (single authority point)
    this.applyMotion();

    // Visuals
    this.updateAnimations();
  }
}
