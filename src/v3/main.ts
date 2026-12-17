import './v3.css';
import { V3Renderer, type QualityTier, type RendererStats } from './core/Renderer';
import {
  createPastelEnvUniforms,
  updateAtmosphere,
} from './shaders/PastelAtmosphere';
import { createTileableNoiseTexture } from './shaders/PastelGroundPainter';
import { SouthwindHighlands } from './world/SouthwindHighlands';
import {
  ShowcaseCamera,
  type CameraPreset,
} from './camera/ShowcaseCamera';
import {
  getWalkableHeight,
  verifyWalkabilityPath,
  type WalkabilityReport,
} from './world/TerrainHeightmap';

export interface V3BenchmarkApi {
  ready: boolean;
  setCameraPreset: (preset: CameraPreset, instant?: boolean) => void;
  setMood: (value: number, instant?: boolean) => void;
  setQuality: (tier: QualityTier) => void;
  setHudVisible: (visible: boolean) => void;
  sampleHeight: (x: number, z: number) => number;
  verifyWalkabilityPath: () => WalkabilityReport;
  getStats: () => RendererStats;
}

declare global {
  interface Window {
    __V3_BENCHMARK__?: V3BenchmarkApi;
  }
}

function getEl<T extends HTMLElement>(id: string): T {
  const el = document.getElementById(id);
  if (!el) throw new Error(`Missing required element #${id}`);
  return el as T;
}

function bootV3Scene(): void {
  const canvas = getEl<HTMLCanvasElement>('v3-canvas');
  const hud = getEl<HTMLDivElement>('v3-hud');
  const statsLabel = getEl<HTMLSpanElement>('v3-stats');
  const btnMood = getEl<HTMLButtonElement>('btn-mood');
  const btnQuality = getEl<HTMLButtonElement>('btn-quality');
  const btnHideHud = getEl<HTMLButtonElement>('btn-hide-hud');
  const btnShowHud = getEl<HTMLButtonElement>('btn-show-hud');
  const errorBanner = getEl<HTMLDivElement>('v3-error');
  const presetButtons = [...document.querySelectorAll<HTMLButtonElement>('.preset-btn')];

  const isMobileScreen = Math.min(window.innerWidth, window.innerHeight) < 768;
  const initialQuality: QualityTier = isMobileScreen ? 1 : 2;
  const qualityNames: Record<QualityTier, string> = {
    0: '畫質: 流暢',
    1: '畫質: 均衡',
    2: '畫質: 精緻',
  };

  let renderer: V3Renderer;
  try {
    renderer = new V3Renderer(canvas, initialQuality);
  } catch (err) {
    errorBanner.hidden = false;
    errorBanner.textContent = `無法初始化 WebGL2 3D 場景：${err instanceof Error ? err.message : String(err)}`;
    return;
  }

  const noiseTex = createTileableNoiseTexture(409, 256);
  const env = createPastelEnvUniforms(noiseTex);
  const world = new SouthwindHighlands(env);
  const camRig = new ShowcaseCamera(canvas);

  renderer.resize(window.innerWidth, window.innerHeight);
  camRig.resize(window.innerWidth, window.innerHeight);

  // Initial state & 1-shot static sun shadow bake (MORNING RO PASTEL DEFAULT: mood = 0)
  let targetMood = 0;
  let currentMood = 0;
  let elapsed = 0;
  let lastStamp = 0;
  let lastStatsTextAt = 0;
  let lastStats: RendererStats = renderer.getStats(env);

  updateAtmosphere(env, 0, currentMood);
  camRig.setPreset('gameplay25d', true);
  renderer.bakeSunShadow(world.staticShadowGroup, env, 2048);

  const syncMoodButton = () => {
    const isDusk = targetMood >= 0.5;
    btnMood.textContent = isDusk ? '🌇 暖霞黃昏' : '☀ 晴晝晨光';
    btnMood.classList.toggle('is-dusk', isDusk);
  };

  const syncQualityButton = () => {
    btnQuality.textContent = qualityNames[renderer.qualityTier];
  };

  const syncPresetButtons = (active: CameraPreset) => {
    for (const btn of presetButtons) {
      btn.classList.toggle('active', btn.dataset.preset === active);
    }
  };

  const setHudVisible = (visible: boolean) => {
    hud.classList.toggle('is-hidden', !visible);
    btnShowHud.classList.toggle('hidden', visible);
  };

  syncMoodButton();
  syncQualityButton();
  syncPresetButtons('gameplay25d');

  btnMood.addEventListener('click', () => {
    targetMood = targetMood >= 0.5 ? 0 : 1;
    syncMoodButton();
  });

  btnQuality.addEventListener('click', () => {
    const next = ((renderer.qualityTier + 2) % 3) as QualityTier;
    renderer.setQuality(next);
    syncQualityButton();
  });

  btnHideHud.addEventListener('click', () => setHudVisible(false));
  btnShowHud.addEventListener('click', () => setHudVisible(true));

  for (const btn of presetButtons) {
    btn.addEventListener('click', () => {
      const preset = (btn.dataset.preset ?? 'gameplay25d') as CameraPreset;
      camRig.setPreset(preset, false);
      syncPresetButtons(preset);
    });
  }

  window.addEventListener('resize', () => {
    renderer.resize(window.innerWidth, window.innerHeight);
    camRig.resize(window.innerWidth, window.innerHeight);
  });

  const renderOnce = (dt: number) => {
    elapsed += dt;
    currentMood += (targetMood - currentMood) * (1 - Math.exp(-dt * 4.5));
    updateAtmosphere(env, elapsed, currentMood);
    camRig.update(dt);
    world.update(dt, elapsed, camRig.focusPoint, camRig.camera.position);
    renderer.render(world.scene, camRig.camera);
    lastStats = renderer.getStats(env);
  };

  // Expose deterministic Benchmark & Visual QA API
  window.__V3_BENCHMARK__ = {
    ready: true,
    setCameraPreset: (preset, instant = true) => {
      camRig.setPreset(preset, instant);
      syncPresetButtons(preset);
      if (instant) renderOnce(0.016);
    },
    setMood: (value, instant = true) => {
      targetMood = Math.max(0, Math.min(1, value));
      if (instant) {
        currentMood = targetMood;
        renderOnce(0.016);
      }
      syncMoodButton();
    },
    setQuality: (tier) => {
      renderer.setQuality(tier);
      syncQualityButton();
      renderOnce(0.016);
    },
    setHudVisible,
    sampleHeight: (x, z) => getWalkableHeight(x, z),
    verifyWalkabilityPath: () => verifyWalkabilityPath(),
    getStats: () => lastStats,
  };

  // Warm first frame immediately
  renderOnce(0.016);

  const tick = (stamp: number) => {
    requestAnimationFrame(tick);
    if (document.hidden || renderer.lostContext) {
      lastStamp = 0;
      return;
    }
    const rawDt = lastStamp ? Math.max(0, (stamp - lastStamp) * 0.001) : 0.0167;
    lastStamp = stamp;
    const dt = Math.min(0.08, rawDt);
    if (dt <= 0) return;

    renderer.recordFrameDelta(dt);
    renderOnce(dt);

    if (stamp - lastStatsTextAt > 350) {
      lastStatsTextAt = stamp;
      statsLabel.textContent = `${lastStats.fps} FPS · ${lastStats.drawCalls} Draw Calls · DPR ${lastStats.dpr}`;
    }
  };

  requestAnimationFrame(tick);
}

bootV3Scene();
