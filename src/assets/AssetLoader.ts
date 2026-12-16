import { Texture } from 'pixi.js';
import type { AssetManifest, PropKey, SpriteKey, ZoneId } from '../types/game';
import {
  createFallbackPropTexture,
  createRecoloredVariantCanvas,
  createSeamlessCobbleTexture,
  createSeamlessGrassTexture,
  createVfxTextures,
  createWhiteSilhouetteTexture,
  createWorldPropTextures,
  drawProceduralSpriteCanvas,
  type VfxAtlasTextures,
  type WorldPropTextures,
} from './ProceduralArt';

export interface LoadedSpriteAsset {
  texture: Texture;
  flashTexture: Texture;
  anchorX: number;
  anchorY: number;
  scale: number;
  naturalFacing: 1 | -1;
  isExternal: boolean;
}

export interface LoadedPropAsset {
  texture: Texture;
  anchorX: number;
  anchorY: number;
  scale: number;
  shadowScale: number;
  colliderRadius: number;
  isExternal: boolean;
}

export interface GameAssetBundle {
  sprites: Record<SpriteKey, LoadedSpriteAsset>;
  propsMap: Record<PropKey, LoadedPropAsset>;
  grassTiles: Record<ZoneId, Texture>;
  cobbleTile: Texture;
  vfx: VfxAtlasTextures;
  props: WorldPropTextures;
}

const DEFAULT_SPRITE_META: Record<
  SpriteKey,
  { anchor: [number, number]; scale: number; naturalFacing: 1 | -1 }
> = {
  hero: { anchor: [0.5, 0.93], scale: 0.34, naturalFacing: -1 },
  dummy: { anchor: [0.5, 0.88], scale: 0.44, naturalFacing: 1 },
  strawberry_slime: { anchor: [0.5, 0.9], scale: 0.34, naturalFacing: 1 },
  shell_chick: { anchor: [0.5, 0.92], scale: 0.33, naturalFacing: 1 },
  lilac_bat: { anchor: [0.5, 0.88], scale: 0.36, naturalFacing: 1 },
  leaf_spirit: { anchor: [0.5, 0.92], scale: 0.34, naturalFacing: 1 },
  polka_ladybug: { anchor: [0.5, 0.9], scale: 0.34, naturalFacing: 1 },
  aqua_slime: { anchor: [0.5, 0.9], scale: 0.35, naturalFacing: 1 },
  bubble_shooter: { anchor: [0.5, 0.92], scale: 0.34, naturalFacing: 1 },
  flame_charger: { anchor: [0.5, 0.9], scale: 0.36, naturalFacing: 1 },
  thunder_sheep_king: { anchor: [0.5, 0.91], scale: 0.5, naturalFacing: -1 },
};

const DEFAULT_PROP_META: Record<
  PropKey,
  { anchor: [number, number]; scale: number; shadowScale: number; colliderRadius: number }
> = {
  tree_green: { anchor: [0.5, 0.93], scale: 0.72, shadowScale: 1.15, colliderRadius: 20 },
  tree_sakura: { anchor: [0.5, 0.93], scale: 0.74, shadowScale: 1.25, colliderRadius: 20 },
  town_house: { anchor: [0.5, 0.89], scale: 0.9, shadowScale: 2.05, colliderRadius: 72 },
  fountain: { anchor: [0.5, 0.84], scale: 0.76, shadowScale: 1.75, colliderRadius: 68 },
  signpost: { anchor: [0.5, 0.94], scale: 0.42, shadowScale: 0.56, colliderRadius: 14 },
  warp_portal: { anchor: [0.5, 0.89], scale: 0.68, shadowScale: 1.15, colliderRadius: 0 },
  water_well: { anchor: [0.5, 0.86], scale: 0.62, shadowScale: 1.15, colliderRadius: 42 },
  wood_fence: { anchor: [0.5, 0.89], scale: 0.54, shadowScale: 0.98, colliderRadius: 18 },
  flower_bush: { anchor: [0.5, 0.87], scale: 0.42, shadowScale: 0.86, colliderRadius: 0 },
  mossy_rock: { anchor: [0.5, 0.87], scale: 0.54, shadowScale: 1.1, colliderRadius: 40 },
  wood_barrel: { anchor: [0.5, 0.91], scale: 0.4, shadowScale: 0.62, colliderRadius: 24 },
  street_lamp: { anchor: [0.5, 0.95], scale: 0.54, shadowScale: 0.52, colliderRadius: 14 },
};

async function tryLoadExternalImage(url: string): Promise<HTMLImageElement | null> {
  try {
    const res = await fetch(url, { cache: 'no-cache' });
    if (!res.ok) return null;
    const contentType = res.headers.get('content-type') || '';
    if (!contentType.startsWith('image/')) return null;
    const blob = await res.blob();
    const objectUrl = URL.createObjectURL(blob);
    try {
      const img = await new Promise<HTMLImageElement>((resolve, reject) => {
        const el = new Image();
        el.onload = () => resolve(el);
        el.onerror = () => reject(new Error('Image decode failed'));
        el.src = objectUrl;
      });
      return img;
    } finally {
      URL.revokeObjectURL(objectUrl);
    }
  } catch {
    return null;
  }
}

export async function loadGameAssets(): Promise<GameAssetBundle> {
  let manifest: AssetManifest | null = null;
  try {
    const res = await fetch('./assets/asset-manifest.json', { cache: 'no-cache' });
    if (res.ok && (res.headers.get('content-type') || '').includes('json')) {
      manifest = (await res.json()) as AssetManifest;
    }
  } catch {
    manifest = null;
  }

  const propTextures = createWorldPropTextures();

  const spriteKeys: SpriteKey[] = [
    'hero',
    'dummy',
    'strawberry_slime',
    'shell_chick',
    'lilac_bat',
    'leaf_spirit',
    'polka_ladybug',
    'thunder_sheep_king',
  ];
  const sprites = {} as Record<SpriteKey, LoadedSpriteAsset>;
  const loadedImages: Partial<Record<SpriteKey, HTMLImageElement>> = {};

  const propKeys: PropKey[] = [
    'tree_green',
    'tree_sakura',
    'town_house',
    'fountain',
    'signpost',
    'warp_portal',
    'water_well',
    'wood_fence',
    'flower_bush',
    'mossy_rock',
    'wood_barrel',
    'street_lamp',
  ];
  const propsMap = {} as Record<PropKey, LoadedPropAsset>;

  await Promise.all([
    ...spriteKeys.map(async (key) => {
      const entry = manifest?.sprites?.[key];
      const fallback = DEFAULT_SPRITE_META[key];
      const anchor = entry?.anchor ?? fallback.anchor;
      const scale = entry?.scale ?? fallback.scale;
      const naturalFacing = entry?.naturalFacing ?? fallback.naturalFacing;

      const externalImg = entry?.idle ? await tryLoadExternalImage(entry.idle) : null;
      if (externalImg) {
        loadedImages[key] = externalImg;
        sprites[key] = {
          texture: Texture.from(externalImg),
          flashTexture: createWhiteSilhouetteTexture(externalImg),
          anchorX: anchor[0],
          anchorY: anchor[1],
          scale,
          naturalFacing,
          isExternal: true,
        };
      } else {
        const canvas = drawProceduralSpriteCanvas(key);
        sprites[key] = {
          texture: Texture.from(canvas),
          flashTexture: createWhiteSilhouetteTexture(canvas),
          anchorX: anchor[0],
          anchorY: anchor[1],
          scale,
          naturalFacing,
          isExternal: false,
        };
      }
    }),
    ...propKeys.map(async (key) => {
      const entry = manifest?.props?.[key];
      const fallback = DEFAULT_PROP_META[key];
      const anchor = entry?.anchor ?? fallback.anchor;
      const scale = entry?.scale ?? fallback.scale;
      const shadowScale = entry?.shadowScale ?? fallback.shadowScale;
      const colliderRadius = entry?.colliderRadius ?? fallback.colliderRadius;

      const externalImg = entry?.idle ? await tryLoadExternalImage(entry.idle) : null;
      propsMap[key] = {
        texture: externalImg
          ? Texture.from(externalImg)
          : createFallbackPropTexture(key, propTextures),
        anchorX: anchor[0],
        anchorY: anchor[1],
        scale,
        shadowScale,
        colliderRadius,
        isExternal: Boolean(externalImg),
      };
    }),
  ]);

  // Derive vibrant biome monster variants from the high-res external PNGs!
  const registerRecolored = (
    key: 'aqua_slime' | 'bubble_shooter' | 'flame_charger',
    baseKey: SpriteKey,
    tintHex: string,
    hueDeg: number
  ): void => {
    const baseImg = loadedImages[baseKey];
    const meta = DEFAULT_SPRITE_META[key];
    if (baseImg) {
      const canvas = createRecoloredVariantCanvas(baseImg, tintHex, hueDeg, 1.2);
      sprites[key] = {
        texture: Texture.from(canvas),
        flashTexture: createWhiteSilhouetteTexture(canvas),
        anchorX: meta.anchor[0],
        anchorY: meta.anchor[1],
        scale: meta.scale,
        naturalFacing: meta.naturalFacing,
        isExternal: true,
      };
    } else {
      const canvas = drawProceduralSpriteCanvas(key);
      sprites[key] = {
        texture: Texture.from(canvas),
        flashTexture: createWhiteSilhouetteTexture(canvas),
        anchorX: meta.anchor[0],
        anchorY: meta.anchor[1],
        scale: meta.scale,
        naturalFacing: meta.naturalFacing,
        isExternal: false,
      };
    }
  };

  registerRecolored('aqua_slime', 'strawberry_slime', '#38bdf8', 195);
  registerRecolored('bubble_shooter', 'shell_chick', '#67e8f9', 155);
  registerRecolored('flame_charger', 'polka_ladybug', '#fb923c', 22);

  return {
    sprites,
    propsMap,
    grassTiles: {
      haven: createSeamlessGrassTexture('haven'),
      meadow: createSeamlessGrassTexture('meadow'),
      woods: createSeamlessGrassTexture('woods'),
      lake: createSeamlessGrassTexture('lake'),
      canyon: createSeamlessGrassTexture('canyon'),
      altar: createSeamlessGrassTexture('altar'),
      tower: createSeamlessGrassTexture('tower'),
    },
    cobbleTile: createSeamlessCobbleTexture(),
    vfx: createVfxTextures(),
    props: propTextures,
  };
}
