import * as THREE from 'three';
import { clamp, getWalkableHeight } from '../world/TerrainHeightmap';

export type CameraPreset =
  | 'gameplay25d'
  | 'panorama'
  | 'waterBridge'
  | 'crystalAltar'
  | 'tour';

interface PresetPose {
  tx: number;
  ty: number;
  tz: number;
  yaw: number;
  pitch: number;
  dist: number;
  fovDesktop: number;
  fovPortrait: number;
}

const PRESETS: Record<Exclude<CameraPreset, 'tour'>, PresetPose> = {
  gameplay25d: {
    tx: 0.4,
    ty: 2.15,
    tz: -2.0,
    yaw: -0.26,
    pitch: 0.54,
    dist: 21.0,
    fovDesktop: 47,
    fovPortrait: 58,
  },
  panorama: {
    tx: -0.5,
    ty: 3.7,
    tz: -5.5,
    yaw: 0.36,
    pitch: 0.31,
    dist: 41.5,
    fovDesktop: 49,
    fovPortrait: 60,
  },
  waterBridge: {
    tx: -1.4,
    ty: 0.9,
    tz: 17.6,
    yaw: -0.46,
    pitch: 0.36,
    dist: 15.6,
    fovDesktop: 46,
    fovPortrait: 57,
  },
  crystalAltar: {
    tx: -1.5,
    ty: 7.05,
    tz: -26.8,
    yaw: 0.28,
    pitch: 0.20,
    dist: 15.2,
    fovDesktop: 47,
    fovPortrait: 58,
  },
};

function shortestAngleDiff(from: number, to: number): number {
  return Math.atan2(Math.sin(to - from), Math.cos(to - from));
}

export class ShowcaseCamera {
  public readonly camera: THREE.PerspectiveCamera;
  public preset: CameraPreset = 'gameplay25d';
  public readonly focusPoint = new THREE.Vector3(0.4, 2.15, -2.0);

  private targetPose: PresetPose = { ...PRESETS.gameplay25d };
  private curPose: PresetPose = { ...PRESETS.gameplay25d };
  private tourTime = 0;

  private isDragging = false;
  private dragButton = 0;
  private lastX = 0;
  private lastY = 0;
  private pinchDist = 0;
  private readonly keys = new Set<string>();
  private readonly activePointers = new Map<number, { x: number; y: number }>();

  constructor(private readonly canvas: HTMLCanvasElement) {
    this.camera = new THREE.PerspectiveCamera(47, 16 / 9, 0.25, 450);
    this.applyPoseToCamera(1, 16 / 9);
    this.bindInputs();
  }

  public setPreset(preset: CameraPreset, instant = false): void {
    this.preset = preset;
    if (preset !== 'tour') {
      this.targetPose = { ...PRESETS[preset] };
      if (instant) {
        this.curPose = { ...this.targetPose };
        this.applyPoseToCamera(1, this.camera.aspect);
      }
    }
  }

  public resize(width: number, height: number): void {
    this.camera.aspect = Math.max(0.3, width / Math.max(1, height));
    this.camera.updateProjectionMatrix();
  }

  public update(dt: number): void {
    const aspect = this.camera.aspect;

    if (this.preset === 'tour') {
      this.tourTime += dt * 0.22;
      const a = this.tourTime;
      this.targetPose.tx = -0.5 + Math.sin(a * 0.7) * 4.5;
      this.targetPose.tz = -2.0 + Math.cos(a * 0.5) * 14.0;
      this.targetPose.ty = getWalkableHeight(this.targetPose.tx, this.targetPose.tz) + 0.9;
      this.targetPose.yaw = a * 0.85;
      this.targetPose.pitch = 0.42 + 0.1 * Math.sin(a * 1.1);
      this.targetPose.dist = 28.0 + 7.5 * Math.cos(a * 0.8);
      this.targetPose.fovDesktop = 48;
      this.targetPose.fovPortrait = 59;
    } else if (this.keys.size > 0) {
      const moveSpeed = 14.0 * dt;
      let fwd = 0;
      let right = 0;
      if (this.keys.has('KeyW') || this.keys.has('ArrowUp')) fwd += 1;
      if (this.keys.has('KeyS') || this.keys.has('ArrowDown')) fwd -= 1;
      if (this.keys.has('KeyD') || this.keys.has('ArrowRight')) right += 1;
      if (this.keys.has('KeyA') || this.keys.has('ArrowLeft')) right -= 1;
      if (fwd !== 0 || right !== 0) {
        const len = Math.hypot(fwd, right) || 1;
        fwd /= len;
        right /= len;
        const sinY = Math.sin(this.curPose.yaw);
        const cosY = Math.cos(this.curPose.yaw);
        this.targetPose.tx = clamp(this.targetPose.tx + (-sinY * fwd + cosY * right) * moveSpeed, -34, 34);
        this.targetPose.tz = clamp(this.targetPose.tz + (-cosY * fwd - sinY * right) * moveSpeed, -34, 34);
        this.targetPose.ty = getWalkableHeight(this.targetPose.tx, this.targetPose.tz) + 0.8;
      }
    }

    const k = 1 - Math.exp(-dt * 8.5);
    this.curPose.tx += (this.targetPose.tx - this.curPose.tx) * k;
    this.curPose.ty += (this.targetPose.ty - this.curPose.ty) * k;
    this.curPose.tz += (this.targetPose.tz - this.curPose.tz) * k;
    this.curPose.yaw += shortestAngleDiff(this.curPose.yaw, this.targetPose.yaw) * k;
    this.curPose.pitch += (this.targetPose.pitch - this.curPose.pitch) * k;
    this.curPose.dist += (this.targetPose.dist - this.curPose.dist) * k;
    this.curPose.fovDesktop += (this.targetPose.fovDesktop - this.curPose.fovDesktop) * k;
    this.curPose.fovPortrait += (this.targetPose.fovPortrait - this.curPose.fovPortrait) * k;

    this.applyPoseToCamera(k, aspect);
  }

  private applyPoseToCamera(_k: number, aspect: number): void {
    const isPortrait = aspect < 0.92;
    const fov = isPortrait ? this.curPose.fovPortrait : this.curPose.fovDesktop;
    const distScale = isPortrait ? 1.24 : 1.0;
    const dist = this.curPose.dist * distScale;

    this.camera.fov = fov;
    this.camera.updateProjectionMatrix();

    const cp = Math.cos(this.curPose.pitch);
    const sp = Math.sin(this.curPose.pitch);
    const sy = Math.sin(this.curPose.yaw);
    const cy = Math.cos(this.curPose.yaw);

    const camX = this.curPose.tx + sy * cp * dist;
    const camZ = this.curPose.tz + cy * cp * dist;
    const minGround = getWalkableHeight(camX, camZ) + 1.1;
    const camY = Math.max(minGround, this.curPose.ty + sp * dist);

    this.camera.position.set(camX, camY, camZ);
    this.focusPoint.set(this.curPose.tx, this.curPose.ty, this.curPose.tz);
    this.camera.lookAt(this.focusPoint);
    this.camera.updateMatrixWorld(true);
  }

  private bindInputs(): void {
    const c = this.canvas;
    c.addEventListener('contextmenu', (e) => e.preventDefault());

    c.addEventListener('pointerdown', (e) => {
      c.setPointerCapture(e.pointerId);
      this.activePointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
      if (this.activePointers.size === 1) {
        this.isDragging = true;
        this.dragButton = e.button;
        this.lastX = e.clientX;
        this.lastY = e.clientY;
        if (this.preset === 'tour') this.preset = 'gameplay25d';
      } else if (this.activePointers.size === 2) {
        const pts = [...this.activePointers.values()];
        this.pinchDist = Math.hypot(pts[1].x - pts[0].x, pts[1].y - pts[0].y);
      }
    });

    c.addEventListener('pointermove', (e) => {
      if (!this.activePointers.has(e.pointerId)) return;
      this.activePointers.set(e.pointerId, { x: e.clientX, y: e.clientY });

      if (this.activePointers.size === 2) {
        const pts = [...this.activePointers.values()];
        const dist = Math.hypot(pts[1].x - pts[0].x, pts[1].y - pts[0].y);
        if (this.pinchDist > 0) {
          const delta = this.pinchDist - dist;
          this.targetPose.dist = clamp(this.targetPose.dist + delta * 0.06, 9.0, 56.0);
        }
        this.pinchDist = dist;
        return;
      }

      if (!this.isDragging) return;
      const dx = e.clientX - this.lastX;
      const dy = e.clientY - this.lastY;
      this.lastX = e.clientX;
      this.lastY = e.clientY;

      if (this.dragButton === 2 || e.shiftKey) {
        const panScale = this.targetPose.dist * 0.0018;
        const sinY = Math.sin(this.targetPose.yaw);
        const cosY = Math.cos(this.targetPose.yaw);
        this.targetPose.tx = clamp(this.targetPose.tx - cosY * dx * panScale - sinY * dy * panScale, -34, 34);
        this.targetPose.tz = clamp(this.targetPose.tz + sinY * dx * panScale - cosY * dy * panScale, -34, 34);
        this.targetPose.ty = getWalkableHeight(this.targetPose.tx, this.targetPose.tz) + 0.8;
      } else {
        this.targetPose.yaw -= dx * 0.0055;
        this.targetPose.pitch = clamp(this.targetPose.pitch + dy * 0.0042, 0.16, 1.18);
      }
    });

    const releasePointer = (e: PointerEvent) => {
      this.activePointers.delete(e.pointerId);
      if (this.activePointers.size < 2) this.pinchDist = 0;
      if (this.activePointers.size === 0) this.isDragging = false;
    };
    c.addEventListener('pointerup', releasePointer);
    c.addEventListener('pointercancel', releasePointer);

    c.addEventListener(
      'wheel',
      (e) => {
        e.preventDefault();
        this.targetPose.dist = clamp(this.targetPose.dist + e.deltaY * 0.015, 9.0, 56.0);
      },
      { passive: false },
    );

    window.addEventListener('keydown', (e) => {
      this.keys.add(e.code);
    });
    window.addEventListener('keyup', (e) => {
      this.keys.delete(e.code);
    });
  }
}
