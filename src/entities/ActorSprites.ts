import * as THREE from 'three';
import { HERO_CLASSES, getHeroClassDef } from '../data/hero_classes';
import {
  RO_ELEMENT_META,
  RO_SIZE_META,
  ZONE_RO_MOBS,
  getRoMobById,
  type RoMobRecord,
} from '../data/mob_db';
import type { HeroActionKey, HeroClassId, ZoneId } from '../types';
import { assetUrl } from '../assetUrl';

export interface HeroActionManifestEntry {
  url: string;
  frames: number;
  frameWidth: number;
  frameHeight: number;
  sheetWidth?: number;
  sheetHeight?: number;
  fps: number;
  loop: boolean;
  worldWidth: number;
  worldHeight: number;
  naturalFacing: 1 | -1;
}

export interface HeroClassManifestEntry {
  id: HeroClassId;
  avatarUrl: string;
  naturalFacing?: 1 | -1;
  actions: Partial<Record<HeroActionKey, HeroActionManifestEntry>>;
}

export interface HeroesManifestFile {
  version: number;
  pivot: string;
  classes: Partial<Record<HeroClassId, HeroClassManifestEntry>>;
}

export interface HeroSheetAsset {
  classId: HeroClassId;
  action: HeroActionKey;
  texture: THREE.Texture;
  frames: number;
  fps: number;
  loop: boolean;
  worldWidth: number;
  worldHeight: number;
  naturalFacing: 1 | -1;
  ready: boolean;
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
  heroes: HeroSheetLoader;
  mobSheets: MobSheetLoader;
  shadowTex: THREE.CanvasTexture;
}

const ALL_HERO_ACTIONS: readonly HeroActionKey[] = [
  'idle',
  'move',
  'attack',
  'skill',
  'ultimate',
  'hurt',
] as const;

const DEFAULT_ACTION_FPS: Record<HeroActionKey, { fps: number; loop: boolean }> = {
  idle: { fps: 10, loop: true },
  move: { fps: 12, loop: true },
  attack: { fps: 15, loop: false },
  skill: { fps: 14, loop: false },
  ultimate: { fps: 12, loop: false },
  hurt: { fps: 14, loop: false },
};

let _activeImgLoads = 0;
const _imgLoadQueue: Array<() => void> = [];
const MAX_CONCURRENT_IMG_LOADS = 2;
const IMG_PACING_MS = 90;

function scheduleImgLoad(run: () => void): void {
  if (_activeImgLoads < MAX_CONCURRENT_IMG_LOADS) {
    _activeImgLoads++;
    run();
  } else {
    _imgLoadQueue.push(run);
  }
}

function releaseImgLoad(): void {
  setTimeout(() => {
    _activeImgLoads = Math.max(0, _activeImgLoads - 1);
    const next = _imgLoadQueue.shift();
    if (next) {
      _activeImgLoads++;
      next();
    }
  }, IMG_PACING_MS);
}

const RETRY_DELAYS_MS = [450, 1000, 1800, 3000];

function loadImageTexture(
  url: string,
  fallbackFn: () => THREE.CanvasTexture,
  isSpriteSheet = false,
): Promise<{ texture: THREE.Texture; isFallback: boolean }> {
  return new Promise((resolve) => {
    const attemptLoad = (attemptIdx: number): void => {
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
        releaseImgLoad();
        resolve({ texture: tex, isFallback: false });
      };
      img.onerror = () => {
        if (attemptIdx < RETRY_DELAYS_MS.length) {
          const delay = RETRY_DELAYS_MS[attemptIdx];
          releaseImgLoad();
          setTimeout(() => scheduleImgLoad(() => attemptLoad(attemptIdx + 1)), delay);
          return;
        }
        releaseImgLoad();
        resolve({ texture: fallbackFn(), isFallback: true });
      };
      img.src = assetUrl(url);
    };
    scheduleImgLoad(() => attemptLoad(0));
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

function drawHeroFallback(classId: HeroClassId, action: HeroActionKey): THREE.CanvasTexture {
  const cls = getHeroClassDef(classId);
  return makeCanvasFallback(256, 256, (c) => {
    c.lineJoin = 'round';
    c.strokeStyle = '#35273d';
    c.lineWidth = 6;
    if (action === 'ultimate' || action === 'skill') {
      c.strokeStyle = cls.glowColor;
      c.lineWidth = 10;
      c.beginPath();
      c.arc(128, 72, 54, 0, Math.PI * 1.8);
      c.stroke();
      c.strokeStyle = '#35273d';
      c.lineWidth = 6;
    }
    c.fillStyle = cls.glowColor;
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
    c.fillStyle = cls.accentColor;
    c.beginPath();
    c.arc(110, 102, 7, 0, Math.PI * 2);
    c.arc(142, 102, 7, 0, Math.PI * 2);
    c.fill();
    c.fillStyle = cls.glowColor;
    c.beginPath();
    c.moveTo(28, action === 'attack' ? 128 : 184);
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

/**
 * On-demand 6-Class Hero Animated Sprite Sheet Loader (Lazy Load).
 * Startup loads ONLY the active class's 6 action sprite sheets (`idle`, `move`, `attack`, `skill`,
 * `ultimate`, `hurt`). Switching class fetches that class's 6 sheets on demand and caches them.
 */
export class HeroSheetLoader {
  private readonly loaded = new Map<HeroClassId, Record<HeroActionKey, HeroSheetAsset>>();
  private readonly inflight = new Map<HeroClassId, Promise<void>>();
  private readonly fallbacks = new Map<string, HeroSheetAsset>();
  private lastReadyClass: HeroClassId | null = null;

  constructor(private readonly manifest: HeroesManifestFile | null) {}

  public isClassReady(classId: HeroClassId): boolean {
    return this.loaded.has(classId);
  }

  public isClassLoading(classId: HeroClassId): boolean {
    return this.inflight.has(classId);
  }

  public getAvatarUrl(classId: HeroClassId): string {
    return this.manifest?.classes?.[classId]?.avatarUrl ?? HERO_CLASSES[classId].avatarUrl;
  }

  public preloadClass(classId: HeroClassId): Promise<void> {
    if (this.loaded.has(classId)) return Promise.resolve();
    const existing = this.inflight.get(classId);
    if (existing) return existing;

    const clsEntry = this.manifest?.classes?.[classId];

    const promise = Promise.all(
      ALL_HERO_ACTIONS.map(async (action) => {
        const spec = clsEntry?.actions?.[action];
        const url = spec?.url ?? `./assets/heroes/${classId}_${action}.webp`;
        const { texture: tex, isFallback } = await loadImageTexture(url, () => drawHeroFallback(classId, action), true);
        const frames = isFallback ? 1 : Math.max(1, spec?.frames ?? 1);
        tex.repeat.set(1 / frames, 1);
        const defMeta = DEFAULT_ACTION_FPS[action];
        return [
          action,
          {
            classId,
            action,
            texture: tex,
            frames,
            fps: spec?.fps ?? defMeta.fps,
            loop: spec?.loop ?? defMeta.loop,
            worldWidth: spec?.worldWidth ?? 2.48,
            worldHeight: spec?.worldHeight ?? 2.48,
            naturalFacing: spec?.naturalFacing ?? clsEntry?.naturalFacing ?? -1,
            ready: !isFallback,
          } satisfies HeroSheetAsset,
        ] as const;
      }),
    ).then((entries) => {
      const record = Object.fromEntries(entries) as Record<HeroActionKey, HeroSheetAsset>;
      this.loaded.set(classId, record);
      this.lastReadyClass = classId;
      this.inflight.delete(classId);
    });

    this.inflight.set(classId, promise);
    return promise;
  }

  public getActionSheet(classId: HeroClassId, action: HeroActionKey): HeroSheetAsset {
    const classRecord = this.loaded.get(classId);
    if (classRecord) {
      return classRecord[action];
    }

    // Kick off lazy load in the background while smoothly displaying the last ready class
    void this.preloadClass(classId);
    if (this.lastReadyClass) {
      const readyRec = this.loaded.get(this.lastReadyClass);
      if (readyRec) return readyRec[action];
    }

    const key = `${classId}_${action}`;
    let fb = this.fallbacks.get(key);
    if (!fb) {
      const defMeta = DEFAULT_ACTION_FPS[action];
      fb = {
        classId,
        action,
        texture: drawHeroFallback(classId, action),
        frames: 1,
        fps: defMeta.fps,
        loop: defMeta.loop,
        worldWidth: 2.48,
        worldHeight: 2.48,
        naturalFacing: -1,
        ready: false,
      };
      this.fallbacks.set(key, fb);
    }
    return fb;
  }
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
  const baseNormalizedH = Math.min(2.85, Math.max(1.88, 1.52 + safeH / 165));
  const sizeScale = RO_SIZE_META[roMob.size].scaleMultiplier;
  const bossScale = roMob.isBoss ? 1.72 : 1.0;
  const maxH = roMob.isBoss ? 4.35 : 3.05;
  const worldHeight = Number(Math.min(maxH, baseNormalizedH * sizeScale * bossScale).toFixed(3));
  const worldWidth = Number((worldHeight * aspect).toFixed(3));
  return { worldWidth, worldHeight };
}

/**
 * On-demand per-zone RO Animated Sprite Sheet Loader & Cache.
 */
export class MobSheetLoader {
  private readonly manifestMap = new Map<number, MobSheetManifestEntry>();
  private readonly loadedAssets = new Map<number, MobSheetAsset>();
  private readonly inflightLoads = new Map<number, Promise<MobSheetAsset>>();
  private readonly placeholders = new Map<number, MobSheetAsset>();
  private activeZoneIds = new Set<number>();
  private readonly maxCachedSheets = 32;

  constructor(manifest: MobsManifestFile | null) {
    if (manifest && manifest.mobs) {
      for (const entry of Object.values(manifest.mobs)) {
        this.manifestMap.set(entry.mobId, entry);
      }
    }
  }

  public getManifestEntry(mobId: number): MobSheetManifestEntry | null {
    return this.manifestMap.get(mobId) ?? null;
  }

  public async preloadZone(zoneId: ZoneId): Promise<void> {
    const mobIds = ZONE_RO_MOBS[zoneId] ?? [];
    this.activeZoneIds = new Set(mobIds);
    await Promise.all(mobIds.map((id) => this.loadMob(id)));
    this.evictStaleTextures();
  }

  private evictStaleTextures(): void {
    if (this.loadedAssets.size <= this.maxCachedSheets) return;
    for (const [id, asset] of this.loadedAssets.entries()) {
      if (this.loadedAssets.size <= this.maxCachedSheets) break;
      if (this.activeZoneIds.has(id)) continue;
      asset.texture.dispose();
      this.loadedAssets.delete(id);
    }
  }

  public loadMob(mobId: number): Promise<MobSheetAsset> {
    const cached = this.loadedAssets.get(mobId);
    if (cached) {
      // Refresh LRU insertion order
      this.loadedAssets.delete(mobId);
      this.loadedAssets.set(mobId, cached);
      return Promise.resolve(cached);
    }

    const inflight = this.inflightLoads.get(mobId);
    if (inflight) return inflight;

    const roMob = getRoMobById(mobId);
    const meta = this.manifestMap.get(mobId) ?? {
      mobId,
      frames: 1,
      frameWidth: 96,
      frameHeight: 96,
      fps: 8,
      sheetUrl: `./assets/mobs/${mobId}_sheet.webp`,
    };

    const promise = loadImageTexture(meta.sheetUrl, () => drawRoMobFallback(roMob), true).then(({ texture: tex, isFallback }) => {
      const frames = isFallback ? 1 : Math.max(1, meta.frames);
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
        ready: !isFallback,
      };
      this.loadedAssets.set(mobId, asset);
      this.inflightLoads.delete(mobId);
      this.evictStaleTextures();
      return asset;
    });

    this.inflightLoads.set(mobId, promise);
    return promise;
  }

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
    const res = await fetch(assetUrl(url), { cache: 'no-cache' });
    if (!res.ok) return null;
    return (await res.json()) as T;
  } catch {
    return null;
  }
}

export async function loadActorSprites(
  initialZone: ZoneId = 'southwind',
  initialClass: HeroClassId = 'knight',
): Promise<LoadedActorSprites> {
  const [heroesManifest, mobsManifest] = await Promise.all([
    fetchJsonOrNull<HeroesManifestFile>('./assets/heroes/heroes_manifest.json'),
    fetchJsonOrNull<MobsManifestFile>('./assets/mobs/mobs_manifest.json'),
  ]);

  const heroes = new HeroSheetLoader(heroesManifest);
  const mobSheets = new MobSheetLoader(mobsManifest);

  // Lazy loading discipline: ONLY preload active Hero Class (6 sheets) + starting Zone mobs (7 sheets)!
  await Promise.all([heroes.preloadClass(initialClass), mobSheets.preloadZone(initialZone)]);

  return {
    heroes,
    mobSheets,
    shadowTex: makeContactShadowTexture(),
  };
}
