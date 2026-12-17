import * as THREE from 'three';
import { ELEMENT_META, type ElementType, type HeroActionKey } from '../types';

export interface SpriteAssetEntry {
  texture: THREE.Texture;
  worldWidth: number;
  worldHeight: number;
  naturalFacing: 1 | -1;
  name?: string;
}

export interface LoadedActorSprites {
  hero: Record<HeroActionKey, SpriteAssetEntry>;
  monsters: Record<ElementType, SpriteAssetEntry>;
  boss: SpriteAssetEntry;
  shadowTex: THREE.CanvasTexture;
}

interface ManifestSpriteSpec {
  url: string;
  name?: string;
  worldWidth: number;
  worldHeight: number;
  naturalFacing?: 1 | -1;
}

interface V3Manifest {
  hero?: Partial<Record<HeroActionKey, ManifestSpriteSpec>>;
  monsters?: Partial<Record<ElementType, ManifestSpriteSpec>>;
  boss?: {
    thunder_sheep_king?: ManifestSpriteSpec;
  };
}

const DEFAULT_HERO_SPECS: Record<HeroActionKey, ManifestSpriteSpec> = {
  idle: { url: './assets/v3/hero_idle.png', worldWidth: 2.475, worldHeight: 2.48, naturalFacing: -1 },
  run: { url: './assets/v3/hero_run.png', worldWidth: 3.027, worldHeight: 2.436, naturalFacing: -1 },
  slash: { url: './assets/v3/hero_slash.png', worldWidth: 2.722, worldHeight: 2.364, naturalFacing: -1 },
  ultimate: { url: './assets/v3/hero_ultimate.png', worldWidth: 3.231, worldHeight: 3.118, naturalFacing: -1 },
};

const DEFAULT_MONSTER_SPECS: Record<ElementType, ManifestSpriteSpec> = {
  wind: { url: './assets/v3/monster_wind.png', name: '疾風靈狐', worldWidth: 2.332, worldHeight: 1.82, naturalFacing: -1 },
  fire: { url: './assets/v3/monster_fire.png', name: '熾炎小獅', worldWidth: 1.752, worldHeight: 1.76, naturalFacing: -1 },
  water: { url: './assets/v3/monster_water.png', name: '珊瑚水靈', worldWidth: 1.88, worldHeight: 1.56, naturalFacing: -1 },
  thunder: { url: './assets/v3/monster_thunder.png', name: '紫電翼蝠', worldWidth: 2.281, worldHeight: 1.78, naturalFacing: -1 },
};

const DEFAULT_BOSS_SPEC: ManifestSpriteSpec = {
  url: './assets/v3/boss_thunder_sheep.png',
  name: '雷雲羊王 · 奧拉',
  worldWidth: 4.16,
  worldHeight: 4.35,
  naturalFacing: -1,
};

function loadImageTexture(url: string, fallbackFn: () => THREE.CanvasTexture): Promise<THREE.Texture> {
  return new Promise((resolve) => {
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => {
      const tex = new THREE.Texture(img);
      tex.colorSpace = THREE.SRGBColorSpace;
      tex.minFilter = THREE.LinearMipMapLinearFilter;
      tex.magFilter = THREE.LinearFilter;
      tex.wrapS = THREE.ClampToEdgeWrapping;
      tex.wrapT = THREE.ClampToEdgeWrapping;
      tex.generateMipmaps = true;
      tex.anisotropy = 4;
      tex.needsUpdate = true;
      resolve(tex);
    };
    img.onerror = () => resolve(fallbackFn());
    img.src = url;
  });
}

function makeCanvasFallback(
  w: number,
  h: number,
  draw: (ctx: CanvasRenderingContext2D, w: number, h: number) => void,
): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d')!;
  draw(ctx, w, h);
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  tex.needsUpdate = true;
  return tex;
}

function drawHeroFallback(action: HeroActionKey): THREE.CanvasTexture {
  return makeCanvasFallback(256, 256, (c) => {
    c.lineJoin = 'round';
    c.strokeStyle = '#35273d';
    c.lineWidth = 6;
    if (action === 'ultimate') {
      c.strokeStyle = '#38bdf8';
      c.lineWidth = 10;
      c.beginPath();
      c.arc(128, 72, 54, 0, Math.PI * 1.8);
      c.stroke();
      c.strokeStyle = '#35273d';
      c.lineWidth = 6;
    }
    // Scarf
    c.fillStyle = '#38bdf8';
    c.beginPath();
    c.ellipse(166, 152, 42, 16, 0.2, 0, Math.PI * 2);
    c.fill();
    c.stroke();
    // Tunic body
    c.fillStyle = '#f8fafc';
    c.beginPath();
    c.roundRect(96, 134, 64, 96, 22);
    c.fill();
    c.stroke();
    // Head
    c.fillStyle = '#ffe2cc';
    c.beginPath();
    c.arc(128, 96, 46, 0, Math.PI * 2);
    c.fill();
    c.stroke();
    // Silver hair
    c.fillStyle = '#e2e8f0';
    c.beginPath();
    c.arc(128, 82, 48, Math.PI * 0.9, Math.PI * 2.1);
    c.fill();
    c.stroke();
    // Eyes
    c.fillStyle = '#0ea5e9';
    c.beginPath();
    c.arc(110, 102, 7, 0, Math.PI * 2);
    c.arc(142, 102, 7, 0, Math.PI * 2);
    c.fill();
    // Cyan sword
    c.fillStyle = '#67e8f9';
    c.beginPath();
    c.moveTo(28, action === 'slash' ? 128 : 184);
    c.lineTo(100, 152);
    c.lineTo(106, 166);
    c.closePath();
    c.fill();
    c.stroke();
  });
}

function drawElementMonsterFallback(elem: ElementType): THREE.CanvasTexture {
  const meta = ELEMENT_META[elem];
  return makeCanvasFallback(192, 192, (c) => {
    c.lineWidth = 6;
    c.strokeStyle = meta.stroke;
    c.fillStyle = meta.color;
    c.beginPath();
    c.moveTo(28, 146);
    c.bezierCurveTo(28, 66, 164, 66, 164, 146);
    c.bezierCurveTo(164, 184, 28, 184, 28, 146);
    c.closePath();
    c.fill();
    c.stroke();
    c.fillStyle = '#1e293b';
    c.beginPath();
    c.arc(76, 126, 6, 0, Math.PI * 2);
    c.arc(116, 126, 6, 0, Math.PI * 2);
    c.fill();
  });
}

function drawBossFallback(): THREE.CanvasTexture {
  return makeCanvasFallback(256, 256, (c) => {
    c.lineWidth = 7;
    c.strokeStyle = '#2d1c3d';
    c.fillStyle = '#ede9fe';
    c.beginPath();
    c.arc(128, 146, 84, 0, Math.PI * 2);
    c.fill();
    c.stroke();
    c.fillStyle = '#fbbf24';
    c.beginPath();
    c.moveTo(92, 68);
    c.lineTo(128, 32);
    c.lineTo(164, 68);
    c.closePath();
    c.fill();
    c.stroke();
  });
}

function makeContactShadowTexture(): THREE.CanvasTexture {
  return makeCanvasFallback(128, 128, (c, w, h) => {
    const g = c.createRadialGradient(w / 2, h / 2, 4, w / 2, h / 2, w / 2);
    g.addColorStop(0, 'rgba(30, 36, 68, 0.56)');
    g.addColorStop(0.55, 'rgba(36, 48, 88, 0.28)');
    g.addColorStop(1, 'rgba(36, 48, 88, 0)');
    c.fillStyle = g;
    c.fillRect(0, 0, w, h);
  });
}

async function fetchManifest(): Promise<V3Manifest> {
  try {
    const res = await fetch('./assets/v3/manifest.json', { cache: 'no-cache' });
    if (!res.ok) return {};
    return (await res.json()) as V3Manifest;
  } catch {
    return {};
  }
}

export async function loadActorSprites(): Promise<LoadedActorSprites> {
  const manifest = await fetchManifest();

  const heroActions: HeroActionKey[] = ['idle', 'run', 'slash', 'ultimate'];
  const elemKeys: ElementType[] = ['wind', 'fire', 'water', 'thunder'];

  const heroEntries = await Promise.all(
    heroActions.map(async (key) => {
      const spec = { ...DEFAULT_HERO_SPECS[key], ...(manifest.hero?.[key] ?? {}) };
      const texture = await loadImageTexture(spec.url, () => drawHeroFallback(key));
      return [
        key,
        {
          texture,
          worldWidth: spec.worldWidth,
          worldHeight: spec.worldHeight,
          naturalFacing: spec.naturalFacing ?? -1,
        } satisfies SpriteAssetEntry,
      ] as const;
    }),
  );

  const monsterEntries = await Promise.all(
    elemKeys.map(async (elem) => {
      const spec = { ...DEFAULT_MONSTER_SPECS[elem], ...(manifest.monsters?.[elem] ?? {}) };
      const texture = await loadImageTexture(spec.url, () => drawElementMonsterFallback(elem));
      return [
        elem,
        {
          texture,
          worldWidth: spec.worldWidth,
          worldHeight: spec.worldHeight,
          naturalFacing: spec.naturalFacing ?? -1,
          name: spec.name,
        } satisfies SpriteAssetEntry,
      ] as const;
    }),
  );

  const bossSpec = { ...DEFAULT_BOSS_SPEC, ...(manifest.boss?.thunder_sheep_king ?? {}) };
  const bossTex = await loadImageTexture(bossSpec.url, drawBossFallback);

  return {
    hero: Object.fromEntries(heroEntries) as Record<HeroActionKey, SpriteAssetEntry>,
    monsters: Object.fromEntries(monsterEntries) as Record<ElementType, SpriteAssetEntry>,
    boss: {
      texture: bossTex,
      worldWidth: bossSpec.worldWidth,
      worldHeight: bossSpec.worldHeight,
      naturalFacing: bossSpec.naturalFacing ?? -1,
      name: bossSpec.name,
    },
    shadowTex: makeContactShadowTexture(),
  };
}
