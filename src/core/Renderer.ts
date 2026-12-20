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
  0: 1_100_000,
  1: 2_100_000,
  2: 3_600_000,
};

const DPR_CAPS: Record<QualityTier, number> = {
  0: 1.25,
  1: 1.7,
  2: 2.0,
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
  private sceneRT: THREE.WebGLRenderTarget | null = null;
  private bloomRTA: THREE.WebGLRenderTarget | null = null;
  private bloomRTB: THREE.WebGLRenderTarget | null = null;
  private readonly postScene = new THREE.Scene();
  private readonly postCam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
  private readonly postQuad: THREE.Mesh;
  private readonly brightMat: THREE.ShaderMaterial;
  private readonly blurMat: THREE.ShaderMaterial;
  private readonly compMat: THREE.ShaderMaterial;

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

    const passVS = /* glsl */ `
      varying vec2 vUv;
      void main() {
        vUv = uv;
        gl_Position = vec4(position.xy, 0.0, 1.0);
      }
    `;

    this.brightMat = new THREE.ShaderMaterial({
      uniforms: {
        tScene: { value: null },
        uThreshold: { value: 0.90 },
      },
      depthTest: false,
      depthWrite: false,
      vertexShader: passVS,
      fragmentShader: /* glsl */ `
        uniform sampler2D tScene;
        uniform float uThreshold;
        varying vec2 vUv;
        void main() {
          vec3 c = texture2D(tScene, vUv).rgb;
          float luma = dot(c, vec3(0.299, 0.587, 0.114));
          float mx = max(c.r, max(c.g, c.b));
          float energy = max(luma * 0.92, mx);
          float w = smoothstep(uThreshold, uThreshold + 0.18, energy);
          gl_FragColor = vec4(c * w, 1.0);
        }
      `,
    });

    this.blurMat = new THREE.ShaderMaterial({
      uniforms: {
        tInput: { value: null },
        uDir: { value: new THREE.Vector2(1, 0) },
      },
      depthTest: false,
      depthWrite: false,
      vertexShader: passVS,
      fragmentShader: /* glsl */ `
        uniform sampler2D tInput;
        uniform vec2 uDir;
        varying vec2 vUv;
        void main() {
          vec3 sum = texture2D(tInput, vUv).rgb * 0.227027;
          sum += texture2D(tInput, vUv + uDir * 1.384615).rgb * 0.316216;
          sum += texture2D(tInput, vUv - uDir * 1.384615).rgb * 0.316216;
          sum += texture2D(tInput, vUv + uDir * 3.230769).rgb * 0.070270;
          sum += texture2D(tInput, vUv - uDir * 3.230769).rgb * 0.070270;
          gl_FragColor = vec4(sum, 1.0);
        }
      `,
    });

    this.compMat = new THREE.ShaderMaterial({
      uniforms: {
        tScene: { value: null },
        tBloom: { value: null },
        uBloomStrength: { value: 0.22 },
        uVignette: { value: 0.24 },
        uTexel: { value: new THREE.Vector2(1 / 1280, 1 / 720) },
        uSaturation: { value: 1.04 },
        uContrast: { value: 1.13 },
        uSharpen: { value: 0.34 },
      },
      depthTest: false,
      depthWrite: false,
      vertexShader: passVS,
      fragmentShader: /* glsl */ `
        uniform sampler2D tScene;
        uniform sampler2D tBloom;
        uniform float uBloomStrength;
        uniform float uVignette;
        uniform vec2 uTexel;
        uniform float uSaturation;
        uniform float uContrast;
        uniform float uSharpen;
        varying vec2 vUv;
        void main() {
          vec3 base = texture2D(tScene, vUv).rgb;
          // Crisp 5-tap unsharp mask so zoomed-in illustrated characters & terrain props stay ink-sharp
          vec3 blur4 = (
            texture2D(tScene, vUv + vec2(uTexel.x, 0.0)).rgb +
            texture2D(tScene, vUv - vec2(uTexel.x, 0.0)).rgb +
            texture2D(tScene, vUv + vec2(0.0, uTexel.y)).rgb +
            texture2D(tScene, vUv - vec2(0.0, uTexel.y)).rgb
          ) * 0.25;
          vec3 sharp = clamp(base + (base - blur4) * uSharpen, 0.0, 1.0);
          vec3 bloom = texture2D(tBloom, vUv).rgb;
          vec3 col = sharp + bloom * uBloomStrength;
          // Soft ACES-inspired highlight roll-off so sunlit yellow ground never blows out
          col = col / (col * 0.16 + 0.90);
          // Warm parchment sunlit highlights + cool slate-sepia shadow split toning (classic RO depth)
          float luma = dot(col, vec3(0.299, 0.587, 0.114));
          vec3 shTint = vec3(0.92, 0.94, 1.04);
          vec3 hiTint = vec3(1.05, 1.01, 0.93);
          col *= mix(shTint, hiTint, smoothstep(0.18, 0.80, luma));
          col = mix(vec3(luma), col, uSaturation);
          col = (col - 0.5) * uContrast + 0.49;
          // Soft cinematic radial vignette anchoring attention on the party
          vec2 q = vUv - 0.5;
          float vig = 1.0 - smoothstep(0.32, 0.86, dot(q, q) * 1.72) * uVignette;
          col *= vig;
          gl_FragColor = vec4(clamp(col, 0.0, 1.0), 1.0);
        }
      `,
    });

    this.postQuad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), this.compMat);
    this.postQuad.frustumCulled = false;
    this.postScene.add(this.postQuad);

    canvas.addEventListener('webglcontextlost', (e) => {
      e.preventDefault();
      this.lostContext = true;
    });
    canvas.addEventListener('webglcontextrestored', () => {
      this.lostContext = false;
      this.disposePostTargets();
      if (this.shadowTarget) {
        this.shadowTarget.dispose();
        this.shadowTarget = null;
      }
      this.ensurePostTargets();
      if (this.lastBakedRoot && this.lastEnv) {
        this.bakeSunShadow(this.lastBakedRoot, this.lastEnv);
      }
    });
  }

  private disposePostTargets(): void {
    this.sceneRT?.dispose();
    this.bloomRTA?.dispose();
    this.bloomRTB?.dispose();
    this.sceneRT = null;
    this.bloomRTA = null;
    this.bloomRTB = null;
  }

  private ensurePostTargets(): void {
    const pw = Math.max(2, Math.round(this.width * this.dpr));
    const ph = Math.max(2, Math.round(this.height * this.dpr));
    const bw = Math.max(2, pw >> 2);
    const bh = Math.max(2, ph >> 2);

    if (!this.sceneRT || this.sceneRT.width !== pw || this.sceneRT.height !== ph) {
      this.disposePostTargets();
      const rtOpts: THREE.RenderTargetOptions = {
        minFilter: THREE.LinearFilter,
        magFilter: THREE.LinearFilter,
        depthBuffer: true,
        stencilBuffer: false,
      };
      this.sceneRT = new THREE.WebGLRenderTarget(pw, ph, rtOpts);
      this.sceneRT.texture.colorSpace = THREE.NoColorSpace;

      const bloomOpts: THREE.RenderTargetOptions = {
        minFilter: THREE.LinearFilter,
        magFilter: THREE.LinearFilter,
        depthBuffer: false,
        stencilBuffer: false,
      };
      this.bloomRTA = new THREE.WebGLRenderTarget(bw, bh, bloomOpts);
      this.bloomRTA.texture.colorSpace = THREE.NoColorSpace;
      this.bloomRTB = new THREE.WebGLRenderTarget(bw, bh, bloomOpts);
      this.bloomRTB.texture.colorSpace = THREE.NoColorSpace;
    }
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
    this.dpr = clamp(targetDpr, 0.75, 2.0);
    this.gl.setPixelRatio(this.dpr);
    this.gl.setSize(this.width, this.height, false);
    this.compMat.uniforms.uTexel.value.set(1 / Math.max(1, this.width * this.dpr), 1 / Math.max(1, this.height * this.dpr));
    if (this.qualityTier >= 1) {
      this.ensurePostTargets();
    }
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
      if (avg > 0.042 && this.slowScale > 0.90) {
        this.slowScale = Math.max(0.90, this.slowScale - 0.05);
      } else if (avg < 0.022 && this.slowScale < 1.0) {
        this.slowScale = Math.min(1.0, this.slowScale + 0.05);
      }
      if (Math.abs(this.slowScale - prev) > 0.001) {
        this.resize(this.width, this.height);
      }
    }
  }

  private sceneDrawCalls = 0;
  private sceneTriangles = 0;

  public render(scene: THREE.Scene, camera: THREE.Camera): void {
    if (this.lostContext) return;

    const useBloom = this.qualityTier >= 1 && this.gl.capabilities.isWebGL2;
    if (!useBloom) {
      this.gl.setRenderTarget(null);
      this.gl.render(scene, camera);
      this.sceneDrawCalls = this.gl.info.render.calls;
      this.sceneTriangles = this.gl.info.render.triangles;
      return;
    }

    this.ensurePostTargets();
    const sRT = this.sceneRT!;
    const bA = this.bloomRTA!;
    const bB = this.bloomRTB!;

    // 1. Render main 3D scene into offscreen RT (capture accurate scene DC/tri stats)
    this.gl.setRenderTarget(sRT);
    this.gl.render(scene, camera);
    this.sceneDrawCalls = this.gl.info.render.calls;
    this.sceneTriangles = this.gl.info.render.triangles;

    // 2. Extract bright magic circles, spell cores & crystals at 1/4 res (high threshold avoids smearing actors!)
    this.postQuad.material = this.brightMat;
    this.brightMat.uniforms.tScene.value = sRT.texture;
    this.brightMat.uniforms.uThreshold.value = this.qualityTier === 2 ? 1.02 : 1.06;
    this.gl.setRenderTarget(bA);
    this.gl.render(this.postScene, this.postCam);

    // 3. Separable Gaussian blur pass (H -> V)
    const invW = 1 / bA.width;
    const invH = 1 / bA.height;
    this.postQuad.material = this.blurMat;
    this.blurMat.uniforms.tInput.value = bA.texture;
    this.blurMat.uniforms.uDir.value.set(invW, 0);
    this.gl.setRenderTarget(bB);
    this.gl.render(this.postScene, this.postCam);

    this.blurMat.uniforms.tInput.value = bB.texture;
    this.blurMat.uniforms.uDir.value.set(0, invH);
    this.gl.setRenderTarget(bA);
    this.gl.render(this.postScene, this.postCam);

    // 4. Composite bloom + crisp unsharp + vivid saturation onto screen
    this.postQuad.material = this.compMat;
    this.compMat.uniforms.tScene.value = sRT.texture;
    this.compMat.uniforms.tBloom.value = bA.texture;
    this.compMat.uniforms.uBloomStrength.value = this.qualityTier === 2 ? 0.22 : 0.16;
    this.gl.setRenderTarget(null);
    this.gl.render(this.postScene, this.postCam);
  }

  public getStats(env: PastelEnvUniforms): RendererStats {
    return {
      fps: this.fps,
      drawCalls: this.sceneDrawCalls || this.gl.info.render.calls,
      triangles: this.sceneTriangles || this.gl.info.render.triangles,
      dpr: Number(this.dpr.toFixed(2)),
      qualityTier: this.qualityTier,
      width: this.width,
      height: this.height,
      shadowBaked: env.uShadowEnabled.value > 0.5,
    };
  }

  public dispose(): void {
    this.disposePostTargets();
    this.brightMat.dispose();
    this.blurMat.dispose();
    this.compMat.dispose();
    this.postQuad.geometry.dispose();
    this.shadowTarget?.dispose();
    this.depthMat.dispose();
    this.gl.dispose();
  }
}
