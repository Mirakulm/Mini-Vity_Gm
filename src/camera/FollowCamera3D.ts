import * as THREE from 'three';
import { getTerrainHeight } from '../world/TerrainHeightmap';

export type CameraMode = 'titleOrbit' | 'combat25d';

export const CAMERA_ZOOM_PRESETS = [
  { label: '近', dist: 14.0 },
  { label: '中', dist: 20.0 },
  { label: '遠', dist: 28.5 },
  { label: '超遠', dist: 38.0 },
] as const;

export class FollowCamera3D {
  public readonly camera: THREE.PerspectiveCamera;
  public mode: CameraMode = 'titleOrbit';
  public yaw = -0.22;
  public pitch = 0.43;

  private combatDist = 20.0;
  private curDist = 25.0;
  private curFov = 46;
  private curFocus = new THREE.Vector3(1.2, 2.2, -1.8);
  private curPos = new THREE.Vector3();

  private trauma = 0;
  private fovKick = 0;
  private shakeClock = 0;
  private aspect = 16 / 9;
  private initialized = false;

  private readonly targetFocus = new THREE.Vector3();
  private readonly desiredPos = new THREE.Vector3();
  private readonly shakeOffset = new THREE.Vector3();

  constructor(aspect = 16 / 9) {
    this.aspect = Math.max(0.3, aspect);
    this.camera = new THREE.PerspectiveCamera(46, this.aspect, 0.25, 680);
    this.camera.rotation.order = 'YXZ';
    this.snapToTitle();
  }

  public snapToTitle(): void {
    this.mode = 'titleOrbit';
    this.yaw = -0.22;
    this.pitch = 0.44;
    const isPortrait = this.aspect < 0.92;
    this.curDist = isPortrait ? 30.0 : 25.5;
    this.curFov = isPortrait ? 56 : 47;
    this.curFocus.set(-28.0, getTerrainHeight(-28.0, 38.0) + 1.4, 38.0);
    this.computeCameraPos(this.curFocus, this.yaw, this.pitch, this.curDist, this.curPos);
    this.camera.fov = this.curFov;
    this.camera.updateProjectionMatrix();
    this.camera.position.copy(this.curPos);
    this.camera.lookAt(this.curFocus);
    this.initialized = true;
  }

  public setMode(nextMode: CameraMode): void {
    this.mode = nextMode;
    this.fovKick = 0;
  }

  public resize(width: number, height: number): void {
    this.aspect = Math.max(0.3, width / Math.max(1, height));
    this.camera.aspect = this.aspect;
    this.camera.updateProjectionMatrix();
  }

  public zoomBy(deltaY: number): void {
    if (this.mode !== 'combat25d') return;
    this.combatDist = THREE.MathUtils.clamp(this.combatDist + deltaY * 0.015, 11.5, 42.0);
  }

  public setZoomDistance(dist: number): void {
    this.combatDist = THREE.MathUtils.clamp(dist, 11.5, 42.0);
  }

  public getZoomDistance(): number {
    return this.combatDist;
  }

  public getZoomPresetIndex(): number {
    let best = 0;
    let bestDiff = Infinity;
    for (let i = 0; i < CAMERA_ZOOM_PRESETS.length; i++) {
      const diff = Math.abs(this.combatDist - CAMERA_ZOOM_PRESETS[i].dist);
      if (diff < bestDiff) {
        bestDiff = diff;
        best = i;
      }
    }
    return best;
  }

  public getZoomPresetLabel(): string {
    return CAMERA_ZOOM_PRESETS[this.getZoomPresetIndex()].label;
  }

  public cycleZoomPreset(): { label: string; dist: number } {
    const nextIdx = (this.getZoomPresetIndex() + 1) % CAMERA_ZOOM_PRESETS.length;
    const preset = CAMERA_ZOOM_PRESETS[nextIdx];
    this.combatDist = preset.dist;
    return { label: preset.label, dist: preset.dist };
  }

  public addImpulse(traumaDelta: number, fovKickDelta = 0): void {
    this.trauma = THREE.MathUtils.clamp(this.trauma + traumaDelta, 0, 1);
    const clamped = THREE.MathUtils.clamp(fovKickDelta, -0.8, 1.8);
    if (Math.abs(clamped) > Math.abs(this.fovKick)) {
      this.fovKick = clamped;
    }
  }

  public update(
    dt: number,
    elapsed: number,
    focusWorldPos: THREE.Vector3,
    lookLeadX = 0,
    lookLeadZ = 0,
  ): void {
    if (!this.initialized) this.snapToTitle();

    const safeDt = Math.min(0.05, Math.max(0.001, dt));
    this.shakeClock += safeDt;
    const isPortrait = this.aspect < 0.92;

    let goalYaw: number;
    let goalPitch: number;
    let goalDist: number;
    let goalFov: number;
    let paramSpeed: number;
    let focusSpeed: number;

    if (this.mode === 'titleOrbit') {
      // Sweeping orbital showcase around Hero's zone spawn / Camp & Creek
      goalYaw = -0.20 + Math.sin(elapsed * 0.19) * 0.34;
      goalPitch = 0.44 + Math.sin(elapsed * 0.13) * 0.035;
      goalDist = (isPortrait ? 28.5 : 24.5) + Math.sin(elapsed * 0.16) * 1.2;
      goalFov = isPortrait ? 56 : 45;
      this.targetFocus.set(
        focusWorldPos.x + Math.sin(elapsed * 0.17) * 1.8,
        focusWorldPos.y + 1.15,
        focusWorldPos.z - 2.2 + Math.cos(elapsed * 0.14) * 1.2,
      );
      paramSpeed = 3.2;
      focusSpeed = 3.6;
    } else {
      const zoomNorm = THREE.MathUtils.clamp((this.combatDist - 14.0) / (38.0 - 14.0), 0, 1);
      goalYaw = -0.20;
      goalPitch = isPortrait
        ? THREE.MathUtils.lerp(0.60, 0.44, zoomNorm)
        : THREE.MathUtils.lerp(0.56, 0.39, zoomNorm);
      goalDist = this.combatDist * (isPortrait ? 1.22 : 1.0);
      goalFov = isPortrait
        ? THREE.MathUtils.lerp(58, 62, zoomNorm)
        : THREE.MathUtils.lerp(45, 52, zoomNorm);
      this.targetFocus.set(
        focusWorldPos.x + lookLeadX * 1.05,
        focusWorldPos.y + THREE.MathUtils.lerp(1.08, 1.85, zoomNorm),
        focusWorldPos.z + lookLeadZ * 1.05,
      );
      // < 0.85s crisp damped pull-in from Title Screen -> 2.5D combat framing
      paramSpeed = 6.8;
      focusSpeed = 10.5;
    }

    const alphaParam = 1 - Math.exp(-paramSpeed * safeDt);
    const alphaFocus = 1 - Math.exp(-focusSpeed * safeDt);

    this.yaw = THREE.MathUtils.lerp(this.yaw, goalYaw, alphaParam);
    this.pitch = THREE.MathUtils.lerp(this.pitch, goalPitch, alphaParam);
    this.curDist = THREE.MathUtils.lerp(this.curDist, goalDist, alphaParam);
    this.curFocus.lerp(this.targetFocus, alphaFocus);

    // Decay screen trauma and dynamic FOV kick
    this.trauma = Math.max(0, this.trauma - safeDt * 2.9);
    this.fovKick *= Math.exp(-8.5 * safeDt);
    if (Math.abs(this.fovKick) < 0.02) this.fovKick = 0;

    const targetFovWithKick = goalFov + this.fovKick;
    this.curFov = THREE.MathUtils.lerp(this.curFov, targetFovWithKick, 1 - Math.exp(-12 * safeDt));
    if (Math.abs(this.camera.fov - this.curFov) > 0.03) {
      this.camera.fov = this.curFov;
      this.camera.updateProjectionMatrix();
    }

    this.computeCameraPos(this.curFocus, this.yaw, this.pitch, this.curDist, this.desiredPos);

    // Prevent camera from dipping below undulating hillsides
    const minGroundY = getTerrainHeight(this.desiredPos.x, this.desiredPos.z) + 2.25;
    if (this.desiredPos.y < minGroundY) {
      this.desiredPos.y = minGroundY;
    }

    // Apply squared trauma shake
    const shakeMag = this.trauma * this.trauma * 0.44;
    if (shakeMag > 0.001) {
      const t = this.shakeClock * 44;
      this.shakeOffset.set(
        (Math.sin(t * 1.13) + Math.cos(t * 2.37) * 0.5) * shakeMag,
        (Math.cos(t * 1.71) + Math.sin(t * 2.89) * 0.5) * shakeMag * 0.8,
        Math.sin(t * 2.05) * shakeMag * 0.65,
      );
    } else {
      this.shakeOffset.set(0, 0, 0);
    }

    this.curPos.copy(this.desiredPos).add(this.shakeOffset);
    this.camera.position.copy(this.curPos);
    this.camera.lookAt(
      this.curFocus.x + this.shakeOffset.x * 0.35,
      this.curFocus.y + this.shakeOffset.y * 0.35,
      this.curFocus.z + this.shakeOffset.z * 0.35,
    );
  }

  private computeCameraPos(
    focus: THREE.Vector3,
    yaw: number,
    pitch: number,
    dist: number,
    out: THREE.Vector3,
  ): void {
    const cosP = Math.cos(pitch);
    const sinP = Math.sin(pitch);
    out.set(
      focus.x + Math.sin(yaw) * cosP * dist,
      focus.y + sinP * dist,
      focus.z + Math.cos(yaw) * cosP * dist,
    );
  }
}
