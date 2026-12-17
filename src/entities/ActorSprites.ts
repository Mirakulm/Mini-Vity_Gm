import * as THREE from 'three';
import {
  RO_ELEMENT_META,
  RO_SIZE_META,
  ZONE_RO_MOBS,
  getRoMobById,
  type RoMobRecord,
} from '../data/mob_db';
import type { HeroActionKey, ZoneId } from '../types';

export interface SpriteAssetEntry {
  texture: THREE.Texture;
  worldWidth: number;
  worldHeight: number;
  naturalFacing: 1 | -1;
  name?: string;
}

export interface MobSheetManifestEntry {
  mobId: number;
  frames: number;
  frameWidth: number;
  frameHeight: number;
  sheetWidth?: number;
  sheetHeight?: number;
  fps: number;
  sheetUrl: string;
  zones?: ZoneId[];
}

export interface MobsManifestFile {
  version: number;
  pivot: string;
  totalMobs: number;
  zoneRosters?: Partial<Record<ZoneId, number[]>>;
  mobs: Record<string, MobSheetManifestEntry>;
}

export interface MobSheetAsset {
  mobId: number;
  texture: THREE.Texture;
  frames: number;
  frameWidth: number;
  frameHeight: number;
  fps: number;
  worldWidth: number;
  worldHeight: number;
  naturalFacing: 1 | -1;
  ready: boolean;
}

export interface LoadedActorSprites {
  hero: Record<HeroActionKey, SpriteAssetEntry>;
  mobSheets: MobSheetLoader;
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
}

const DEFAULT_HERO_SPECS: Record<HeroActionKey, ManifestSpriteSpec> = {
  idle: { url: './assets/v3/hero_idle.png', worldWidth: 2.475, worldHeight: 2.48, naturalFacing: -1 },
  run: { url: './assets/v3/hero_run.png', worldWidth: 3.027, worldHeight: 2.436, naturalFacing: -1 },
  slash: { url: './assets/v3/hero_slash.png', worldWidth: 2.722, worldHeight: 2.364, naturalFacing: -1 },
  ultimate: { url: './assets/v3/hero_ultimate.png', worldWidth: 3.231, worldHeight: 3.118, naturalFacing: -1 },
};

function loadImageTexture(
  url: string,
  fallbackFn: () => THREE.CanvasTexture,
  isSpriteSheet = false,
): Promise<THREE.Texture> {
  return new Promise((resolve) => {
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => {
      const tex = new THREE.Texture(img);
      tex.colorSpace = THREE.SRGBColorSpace;
      tex.wrapS = THREE.ClampToEdgeWrapping;
      tex.wrapT = THREE.ClampToEdgeWrapping;
      if (isSpriteSheet) {
        // Disable mipmaps on horizontal strips so adjacent frames never bleed at low mip levels
        tex.generateMipmaps = false;
        tex.minFilter = THREE.LinearFilter;
        tex.magFilter = THREE.LinearFilter;
      } else {
        tex.generateMipmaps = true;
        tex.minFilter = THREE.LinearMipMapLinearFilter;
        tex.magFilter = THREE.LinearFilter;
        tex.anisotropy = 4;
      }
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
  tex.generateMipmaps = false;
  tex.minFilter = THREE.LinearFilter;
  tex.magFilter = THREE.LinearFilter;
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
    c.fillStyle = '#38bdf8';
    c.beginPath();
    c.ellipse(166, 152, 42, 16, 0.2, 0, Math.PI * 2);
    c.fill();
    c.stroke();
    c.fillStyle = '#f8fafc';
    c.beginPath();
    c.roundRect(96, 134, 64, 96, 22);
    c.fill();
    c.stroke();
    c.fillStyle = '#ffe2cc';
    c.beginPath();
    c.arc(128, 96, 46, 0, Math.PI * 2);
    c.fill();
    c.stroke();
    c.fillStyle = '#e2e8f0';
    c.beginPath();
    c.arc(128, 82, 48, Math.PI * 0.9, Math.PI * 2.1);
    c.fill();
    c.stroke();
    c.fillStyle = '#0ea5e9';
    c.beginPath();
    c.arc(110, 102, 7, 0, Math.PI * 2);
    c.arc(142, 102, 7, 0, Math.PI * 2);
    c.fill();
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

function drawRoMobFallback(roMob: RoMobRecord): THREE.CanvasTexture {
  const meta = RO_ELEMENT_META[roMob.element.type];
  return makeCanvasFallback(160, 160, (c) => {
    c.lineWidth = 6;
    c.strokeStyle = meta.stroke;
    c.fillStyle = meta.color;
    c.beginPath();
    c.moveTo(26, 132);
    c.bezierCurveTo(26, 52, 134, 52, 134, 132);
    c.bezierCurveTo(134, 156, 26, 156, 26, 132);
    c.closePath();
    c.fill();
    c.stroke();
    c.fillStyle = '#1e293b';
    c.beginPath();
    c.arc(64, 112, 5.5, 0, Math.PI * 2);
    c.arc(96, 112, 5.5, 0, Math.PI * 2);
    c.fill();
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

/** Computes proportional 3D world dimensions from RO sprite cell size & RO Size/MVP tier */
function computeMobWorldDimensions(
  frameW: number,
  frameH: number,
  roMob: RoMobRecord,
): { worldWidth: number; worldHeight: number } {
  const safeH = Math.max(24, frameH);
  const safeW = Math.max(20, frameW);
  const aspect = Math.min(2.15, Math.max(0.42, safeW / safeH));
  // Normalize RO pixel height (~39..279px) into cohesive 3D world height relative to 2.48m Hero
  const baseNormalizedH = Math.min(2.45, Math.max(1.18, safeH / 72));
  const sizeScale = RO_SIZE_META[roMob.size].scaleMultiplier;
  const bossScale = roMob.isBoss ? 1.48 : 1.0;
  const worldHeight = Number((baseNormalizedH * sizeScale * bossScale).toFixed(3));
  const worldWidth = Number((worldHeight * aspect).toFixed(3));
  return { worldWidth, worldHeight };
}

/**
 * On-demand per-zone RO Animated Sprite Sheet Loader & Cache.
 * Only loads the 7 monster sprite sheets assigned to the active zone at startup,
 * dynamically fetching other zones' monster sheets upon zone warp.
 */
export class MobSheetLoader {
  private readonly manifestMap = new Map<number, MobSheetManifestEntry>();
  private readonly loadedAssets = new Map<number, MobSheetAsset>();
  private readonly inflightLoads = new Map<number, Promise<MobSheetAsset>>();
  private readonly placeholders = new Map<number, MobSheetAsset>();

  constructor(manifest: MobsManifestFile | null) {
    if (manifest && manifest.mobs) {
      for (const entry of Object.values(manifest.mobs)) {
        this.manifestMap.set(entry.mobId, entry);
      }
    }
  }

  public async preloadZone(zoneId: ZoneId): Promise<void> {
    const mobIds = ZONE_RO_MOBS[zoneId] ?? [];
    await Promise.all(mobIds.map((id) => this.loadMob(id)));
  }

  public loadMob(mobId: number): Promise<MobSheetAsset> {
    const cached = this.loadedAssets.get(mobId);
    if (cached) return Promise.resolve(cached);

    const inflight = this.inflightLoads.get(mobId);
    if (inflight) return inflight;

    const roMob = getRoMobById(mobId);
    const meta = this.manifestMap.get(mobId) ?? {
      mobId,
      frames: 1,
      frameWidth: 96,
      frameHeight: 96,
      fps: 8,
      sheetUrl: `./assets/mobs/${mobId}_sheet.png`,
    };

    const promise = loadImageTexture(meta.sheetUrl, () => drawRoMobFallback(roMob), true).then((tex) => {
      const frames = Math.max(1, meta.frames);
      // Set repeat metadata for standard UV offset compatibility as well
      tex.repeat.set(1 / frames, 1);
      const dims = computeMobWorldDimensions(meta.frameWidth, meta.frameHeight, roMob);
      const asset: MobSheetAsset = {
        mobId,
        texture: tex,
        frames,
        frameWidth: meta.frameWidth,
        frameHeight: meta.frameHeight,
        fps: meta.fps || 8,
        worldWidth: dims.worldWidth,
        worldHeight: dims.worldHeight,
        naturalFacing: roMob.naturalFacing,
        ready: true,
      };
      this.loadedAssets.set(mobId, asset);
      this.inflightLoads.delete(mobId);
      return asset;
    });

    this.inflightLoads.set(mobId, promise);
    return promise;
  }

  /** Synchronously returns the cached sheet or kicks off lazy loading & returns a pastel placeholder */
  public getSheet(mobId: number): MobSheetAsset {
    const loaded = this.loadedAssets.get(mobId);
    if (loaded) return loaded;

    void this.loadMob(mobId);

    let ph = this.placeholders.get(mobId);
    if (!ph) {
      const roMob = getRoMobById(mobId);
      const meta = this.manifestMap.get(mobId);
      const fw = meta?.frameWidth ?? 96;
      const fh = meta?.frameHeight ?? 96;
      const dims = computeMobWorldDimensions(fw, fh, roMob);
      ph = {
        mobId,
        texture: drawRoMobFallback(roMob),
        frames: 1,
        frameWidth: fw,
        frameHeight: fh,
        fps: 8,
        worldWidth: dims.worldWidth,
        worldHeight: dims.worldHeight,
        naturalFacing: roMob.naturalFacing,
        ready: false,
      };
      this.placeholders.set(mobId, ph);
    }
    return ph;
  }
}

async function fetchJsonOrNull<T>(url: string): Promise<T | null> {
  try {
    const res = await fetch(url, { cache: 'no-cache' });
    if (!res.ok) return null;
    return (await res.json()) as T;
  } catch {
    return null;
  }
}

export async function loadActorSprites(initialZone: ZoneId = 'southwind'): Promise<LoadedActorSprites> {
  const [heroManifest, mobsManifest] = await Promise.all([
    fetchJsonOrNull<V3Manifest>('./assets/v3/manifest.json'),
    fetchJsonOrNull<MobsManifestFile>('./assets/mobs/mobs_manifest.json'),
  ]);

  const heroActions: HeroActionKey[] = ['idle', 'run', 'slash', 'ultimate'];
  const mobSheets = new MobSheetLoader(mobsManifest);

  const [heroEntries] = await Promise.all([
    Promise.all(
      heroActions.map(async (key) => {
        const spec = { ...DEFAULT_HERO_SPECS[key], ...(heroManifest?.hero?.[key] ?? {}) };
        const texture = await loadImageTexture(spec.url, () => drawHeroFallback(key), false);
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
    ),
    // Lazy loading discipline: ONLY preload the active starting zone's 7 RO monster sprite sheets!
    mobSheets.preloadZone(initialZone),
  ]);

  return {
    hero: Object.fromEntries(heroEntries) as Record<HeroActionKey, SpriteAssetEntry>,
    mobSheets,
    shadowTex: makeContactShadowTexture(),
  };
}
