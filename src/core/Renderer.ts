import * as THREE from 'three';
import type { PastelEnvUniforms } from '../shaders/PastelAtmosphere';

export type QualityTier = 0 | 1 | 2;

export interface RendererStats {
  fps: number;
  drawCalls: number;
  triangles: number;
  dpr: number;
  qualityTier: QualityTier;
  width: number;
  height: number;
  shadowBaked: boolean;
}

const PIXEL_BUDGETS: Record<QualityTier, number> = {
  0: 820_000,
  1: 1_650_000,
  2: 2_750_000,
};

const DPR_CAPS: Record<QualityTier, number> = {
  0: 1.0,
  1: 1.45,
  2: 1.95,
};

function clamp(v: number, lo: number, hi: number): number {
  return Math.max(lo, Math.min(hi, v));
}

export class V3Renderer {
  public readonly gl: THREE.WebGLRenderer;
  public qualityTier: QualityTier;
  public dpr = 1;
  public width = 1;
  public height = 1;
  public slowScale = 1;
  public fps = 60;
  public lostContext = false;

  private shadowTarget: THREE.WebGLRenderTarget | null = null;
  private readonly sunCam = new THREE.OrthographicCamera(-48, 48, 48, -48, 0.5, 190);
  private readonly depthMat = new THREE.MeshDepthMaterial({ side: THREE.DoubleSide });
  private readonly frameTimes: number[] = [];
  private fpsAccumTime = 0;
  private fpsFrames = 0;
  private lastBakedRoot: THREE.Object3D | null = null;
  private lastEnv: PastelEnvUniforms | null = null;

  constructor(canvas: HTMLCanvasElement, initialQuality: QualityTier = 2) {
    this.qualityTier = initialQuality;
    this.gl = new THREE.WebGLRenderer({
      canvas,
      antialias: true,
      alpha: false,
      powerPreference: 'high-performance',
      stencil: false,
      preserveDrawingBuffer: false,
    });
    this.gl.toneMapping = THREE.NoToneMapping;
    this.gl.outputColorSpace = THREE.SRGBColorSpace;
    this.gl.shadowMap.enabled = false;

    canvas.addEventListener('webglcontextlost', (e) => {
      e.preventDefault();
      this.lostContext = true;
    });
    canvas.addEventListener('webglcontextrestored', () => {
      this.lostContext = false;
      if (this.shadowTarget) {
        this.shadowTarget.dispose();
        this.shadowTarget = null;
      }
      if (this.lastBakedRoot && this.lastEnv) {
        this.bakeSunShadow(this.lastBakedRoot, this.lastEnv);
      }
    });
  }

  public setQuality(tier: QualityTier): void {
    this.qualityTier = tier;
    this.slowScale = 1;
    this.resize(this.width, this.height);
  }

  public resize(width = window.innerWidth, height = window.innerHeight): void {
    this.width = Math.max(1, width);
    this.height = Math.max(1, height);
    const nativeDpr = window.devicePixelRatio || 1;
    const cap = DPR_CAPS[this.qualityTier];
    const budget = PIXEL_BUDGETS[this.qualityTier];
    const maxByPixels = Math.sqrt(budget / (this.width * this.height));
    const targetDpr = Math.min(nativeDpr, cap, maxByPixels) * this.slowScale;
    this.dpr = clamp(targetDpr, 0.5, 2.0);
    this.gl.setPixelRatio(this.dpr);
    this.gl.setSize(this.width, this.height, false);
  }

  public bakeSunShadow(staticRoot: THREE.Object3D, env: PastelEnvUniforms, size = 2048): void {
    this.lastBakedRoot = staticRoot;
    this.lastEnv = env;

    if (!this.gl.capabilities.isWebGL2) {
      env.uShadowEnabled.value = 0;
      return;
    }

    if (!this.shadowTarget || this.shadowTarget.width !== size) {
      this.shadowTarget?.dispose();
      const depthTex = new THREE.DepthTexture(size, size, THREE.UnsignedIntType);
      depthTex.minFilter = THREE.NearestFilter;
      depthTex.magFilter = THREE.NearestFilter;
      this.shadowTarget = new THREE.WebGLRenderTarget(size, size, {
        minFilter: THREE.NearestFilter,
        magFilter: THREE.NearestFilter,
        depthTexture: depthTex,
      });
    }

    const center = new THREE.Vector3(0, 2.0, -2.0);
    const span = 76;
    this.sunCam.left = -span;
    this.sunCam.right = span;
    this.sunCam.top = span;
    this.sunCam.bottom = -span;
    this.sunCam.near = 1;
    this.sunCam.far = 290;
    this.sunCam.position.copy(env.uKeyDir.value).multiplyScalar(140).add(center);
    this.sunCam.lookAt(center);
    this.sunCam.updateProjectionMatrix();
    this.sunCam.updateMatrixWorld(true);

    env.uShadowMatrix.value.multiplyMatrices(this.sunCam.projectionMatrix, this.sunCam.matrixWorldInverse);

    const shadowScene = new THREE.Scene();
    shadowScene.overrideMaterial = this.depthMat;
    const prevParent = staticRoot.parent;
    const prevClearAlpha = this.gl.getClearAlpha();

    shadowScene.add(staticRoot);
    shadowScene.updateMatrixWorld(true);

    this.gl.setRenderTarget(this.shadowTarget);
    this.gl.setClearColor(0xffffff, 1);
    this.gl.clear();
    this.gl.render(shadowScene, this.sunCam);
    this.gl.setRenderTarget(null);

    shadowScene.remove(staticRoot);
    if (prevParent) prevParent.add(staticRoot);
    this.gl.setClearAlpha(prevClearAlpha);

    env.uShadowTex.value = this.shadowTarget.depthTexture;
    env.uShadowStep.value = 1 / size;
    env.uShadowEnabled.value = 1;
  }

  public recordFrameDelta(dt: number): void {
    if (dt <= 0 || dt >= 0.5) return;
    this.fpsAccumTime += dt;
    this.fpsFrames++;
    if (this.fpsAccumTime >= 0.4) {
      this.fps = Math.round(this.fpsFrames / this.fpsAccumTime);
      this.fpsAccumTime = 0;
      this.fpsFrames = 0;
    }

    this.frameTimes.push(dt);
    if (this.frameTimes.length >= 40) {
      const avg = this.frameTimes.reduce((acc, v) => acc + v, 0) / this.frameTimes.length;
      this.frameTimes.length = 0;
      const prev = this.slowScale;
      if (avg > 0.034 && this.slowScale > 0.72) {
        this.slowScale = Math.max(0.72, this.slowScale - 0.1);
      } else if (avg < 0.018 && this.slowScale < 1.0) {
        this.slowScale = Math.min(1.0, this.slowScale + 0.05);
      }
      if (Math.abs(this.slowScale - prev) > 0.001) {
        this.resize(this.width, this.height);
      }
    }
  }

  public render(scene: THREE.Scene, camera: THREE.Camera): void {
    if (this.lostContext) return;
    this.gl.render(scene, camera);
  }

  public getStats(env: PastelEnvUniforms): RendererStats {
    return {
      fps: this.fps,
      drawCalls: this.gl.info.render.calls,
      triangles: this.gl.info.render.triangles,
      dpr: Number(this.dpr.toFixed(2)),
      qualityTier: this.qualityTier,
      width: this.width,
      height: this.height,
      shadowBaked: env.uShadowEnabled.value > 0.5,
    };
  }

  public dispose(): void {
    this.shadowTarget?.dispose();
    this.depthMat.dispose();
    this.gl.dispose();
  }
}
