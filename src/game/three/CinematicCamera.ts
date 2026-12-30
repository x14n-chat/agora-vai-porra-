import * as THREE from 'three';
import { GameSettings } from '../types';

export type CameraMode =
  | 'lobby'
  | 'hub'
  | 'duelSide'
  | 'critZoom'
  | 'aoePullback'
  | 'specialOrbit'
  | 'finisher'
  | 'victory'
  | 'trial';

/**
 * Exact third-person camera port from Ecos da Lâmina (src/ecos/camera.js):
 * close over-the-shoulder view (dist=3.4, shoulder=0.42, pivotY=1.42, pitch=-0.16, sens=0.0024).
 */
export class CinematicCamera {
  private yaw = 0; // 0 looks toward -Z
  private pitch = -0.16;
  private sensitivity = 0.0024;
  private dist = 3.6;
  private shoulder = 0.42;
  private pivotY = 1.42;
  private baseFov = 55;
  private zoomBoost = 0;
  private trauma = 0;
  private shakeSeed = Math.random() * 10;
  private mode: CameraMode = 'lobby';
  private modeTimer = 0;
  private orbitAngle = 0;
  private lockOn = false;

  private readonly lookDir = new THREE.Vector3();
  private readonly desired = new THREE.Vector3();
  private readonly target = new THREE.Vector3();

  setMode(mode: CameraMode, duration = 0): void {
    this.mode = mode;
    this.modeTimer = duration;
  }

  setLockOn(locked: boolean): void {
    this.lockOn = locked;
  }

  isLockedOn(): boolean {
    return this.lockOn;
  }

  toggleLockOn(): boolean {
    this.lockOn = !this.lockOn;
    return this.lockOn;
  }

  /** Aligns Ecos camera straight behind a character facing +Z at heroYaw. */
  resetBehind(heroYaw: number): void {
    this.yaw = Math.PI - heroYaw;
    this.pitch = -0.16;
  }

  /** Exact Ecos da Lâmina camera.look(dx, dy). */
  look(dx: number, dy: number): void {
    if (this.lockOn) return;
    this.yaw += dx * this.sensitivity;
    this.pitch = Math.max(-0.95, Math.min(0.55, this.pitch - dy * this.sensitivity));
    this.orbitAngle = this.yaw;
  }

  /** Alias kept for compatibility. */
  orbit(dx: number, dy: number): void {
    this.look(dx, dy);
  }

  zoom(deltaY: number): void {
    this.dist = THREE.MathUtils.clamp(this.dist + deltaY * 0.004, 2.4, 8.8);
  }

  addShake(amount: number): void {
    this.trauma = Math.min(1.0, this.trauma + amount);
  }

  pulseZoom(amount = 0.8): void {
    this.zoomBoost = Math.min(1.1, Math.max(this.zoomBoost, amount));
  }

  setSensitivity(v: number): void {
    this.sensitivity = Math.max(0.0008, Math.min(0.006, v));
  }

  getYaw(): number {
    return this.yaw;
  }

  getPitch(): number {
    return this.pitch;
  }

  /** Exact Ecos horizontal forward unit vector (zero lag from damping). */
  forward(): { x: number; z: number } {
    return { x: Math.sin(this.yaw), z: -Math.cos(this.yaw) };
  }

  /** Exact Ecos horizontal right unit vector (zero lag from damping). */
  right(): { x: number; z: number } {
    return { x: Math.cos(this.yaw), z: Math.sin(this.yaw) };
  }

  /** Immediately snap camera behind hero with zero lerp delay. */
  snap(camera: THREE.PerspectiveCamera, heroPos: THREE.Vector3): void {
    const cosP = Math.cos(this.pitch);
    const sinP = Math.sin(this.pitch);
    this.lookDir.set(Math.sin(this.yaw) * cosP, sinP, -Math.cos(this.yaw) * cosP);
    const rightX = Math.cos(this.yaw);
    const rightZ = Math.sin(this.yaw);
    camera.position.set(
      heroPos.x - this.lookDir.x * this.dist + rightX * this.shoulder,
      heroPos.y + Math.max(0.55, this.pivotY - this.lookDir.y * this.dist + 0.22),
      heroPos.z - this.lookDir.z * this.dist + rightZ * this.shoulder,
    );
    camera.lookAt(
      heroPos.x + this.lookDir.x * 2.4 + rightX * this.shoulder,
      heroPos.y + this.pivotY + this.lookDir.y * 2.4 + 0.18,
      heroPos.z + this.lookDir.z * 2.4 + rightZ * this.shoulder,
    );
  }

  update(
    camera: THREE.PerspectiveCamera,
    dt: number,
    elapsed: number,
    heroPos: THREE.Vector3,
    bossPos: THREE.Vector3,
    settings: GameSettings,
  ): void {
    if (this.modeTimer > 0) {
      this.modeTimer -= dt;
      if (
        this.modeTimer <= 0 &&
        (this.mode === 'critZoom' ||
          this.mode === 'aoePullback' ||
          this.mode === 'specialOrbit' ||
          this.mode === 'finisher')
      ) {
        this.mode = 'duelSide';
      }
    }

    if (this.mode === 'lobby' || this.mode === 'victory') {
      this.orbitAngle += dt * (this.mode === 'lobby' ? 0.14 : 0.42);
      const radius = this.mode === 'lobby' ? 4.8 : 5.0;
      const h = this.mode === 'lobby' ? 2.0 + Math.sin(elapsed * 0.4) * 0.1 : 2.25;
      this.desired.set(
        heroPos.x + Math.sin(this.orbitAngle) * radius,
        h,
        heroPos.z + Math.cos(this.orbitAngle) * radius,
      );
      this.target.set(heroPos.x, 1.24, heroPos.z);
      camera.position.lerp(this.desired, 1 - Math.exp(-dt * 8));
      camera.lookAt(this.target);
      if (Math.abs(camera.fov - 46) > 0.1) {
        camera.fov = THREE.MathUtils.damp(camera.fov, 46, 6, dt);
        camera.updateProjectionMatrix();
      }
      return;
    }

    // Ecos lock-on auto-tracking toward boss
    const hasBoss =
      this.lockOn &&
      this.mode !== 'hub' &&
      bossPos.distanceToSquared(heroPos) > 0.09;
    if (hasBoss) {
      const dx = bossPos.x - heroPos.x;
      const dz = bossPos.z - heroPos.z;
      const wantYaw = Math.atan2(dx, -dz);
      const diff = Math.atan2(Math.sin(wantYaw - this.yaw), Math.cos(wantYaw - this.yaw));
      this.yaw += diff * (1 - Math.exp(-dt * 9));
      this.pitch += (-0.14 - this.pitch) * (1 - Math.exp(-dt * 6));
    }

    // Subtle cinematic zoom pulse on crits/aoe without breaking orientation
    const activeMode =
      !settings.autoCamera &&
      (this.mode === 'critZoom' || this.mode === 'aoePullback' || this.mode === 'specialOrbit')
        ? 'duelSide'
        : this.mode;
    let targetDist = this.dist;
    if (activeMode === 'critZoom' || activeMode === 'finisher') targetDist = Math.max(2.4, this.dist - 0.65);
    else if (activeMode === 'aoePullback') targetDist = Math.min(8.8, this.dist + 1.4);

    if (hasBoss) targetDist = Math.max(targetDist, 5.65 + Math.max(0,bossPos.y) * .68);
    const curDist = Math.max(1.75, targetDist - this.zoomBoost * 0.75);
    this.zoomBoost = Math.max(0, this.zoomBoost - dt * 0.55);

    const cosP = Math.cos(this.pitch);
    const sinP = Math.sin(this.pitch);
    this.lookDir.set(Math.sin(this.yaw) * cosP, sinP, -Math.cos(this.yaw) * cosP);
    const baseY = heroPos.y;
    const rightX = Math.cos(this.yaw);
    const rightZ = Math.sin(this.yaw);

    this.desired.set(
      heroPos.x - this.lookDir.x * curDist + rightX * this.shoulder,
      baseY + Math.max(0.55, this.pivotY - this.lookDir.y * curDist + 0.22),
      heroPos.z - this.lookDir.z * curDist + rightZ * this.shoulder,
    );

    // Crisp Ecos follow rate (16) so camera stays locked tightly behind shoulder with zero floaty lag
    camera.position.lerp(this.desired, 1 - Math.exp(-dt * 16));

    if (hasBoss) {
      this.target.set(
        (heroPos.x + bossPos.x * 1.35) / 2.35,
        baseY + this.pivotY + 0.48 + Math.max(0,bossPos.y)*.49,
        (heroPos.z + bossPos.z * 1.35) / 2.35,
      );
    } else {
      this.target.set(
        heroPos.x + this.lookDir.x * 2.4 + rightX * this.shoulder,
        baseY + this.pivotY + this.lookDir.y * 2.4 + 0.18,
        heroPos.z + this.lookDir.z * 2.4 + rightZ * this.shoulder,
      );
    }
    camera.lookAt(this.target);

    if (this.trauma > 0.002 && !settings.reduceCinematic) {
      this.shakeSeed += dt * 60;
      const mag = this.trauma * this.trauma * 0.12 * settings.cameraShake;
      camera.position.x += (Math.sin(this.shakeSeed * 1.7) + Math.sin(this.shakeSeed * 0.73)) * mag;
      camera.position.y += Math.cos(this.shakeSeed * 1.3) * mag;
    }
    this.trauma = Math.max(0, this.trauma - dt * 2.8);

    if (Math.abs(camera.fov - this.baseFov) > 0.1) {
      camera.fov = THREE.MathUtils.damp(camera.fov, this.baseFov, 10, dt);
      camera.updateProjectionMatrix();
    }
  }
}

