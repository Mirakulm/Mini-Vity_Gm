import type { BiomeId, ElementType, ZoneDangerTier, ZoneId } from '../types';
import { ZONE_RO_MOBS } from '../data/mob_db';
import {
  BIOME_TEMPLATES,
  WORLD_MAP_ZONES,
  getZoneNeighbors,
  type BiomeMoodPalette,
  type WorldZoneMeta,
} from './WorldMapRegistry';

export type ZoneMoodPalette = BiomeMoodPalette;

export interface PortalPlacement {
  x: number;
  z: number;
  targetZone: ZoneId;
  label: string;
  colorHex: number;
}

export interface MonsterSpawnSpec {
  x: number;
  z: number;
  mobId: number;
  elite?: boolean;
  eliteTitle?: string;
}

export interface NpcPlacement {
  id: 'ellie' | 'recruiter';
  name: string;
  roleTitle: string;
  x: number;
  z: number;
  classId: 'archer' | 'knight';
}

export interface PuzzleCrystalSpec {
  idx: number;
  x: number;
  z: number;
  label: string;
}

export interface ZoneConfig {
  id: ZoneId;
  mapCode: string;
  name: string;
  subtitle: string;
  badgeText: string;
  biome: BiomeId;
  dangerTier: ZoneDangerTier;
  minLv: number;
  maxLv: number;
  seed: number;
  themeElement: ElementType;
  liquidMode: 0 | 1 | 2 | 3 | 4 | 5;
  particleRise: boolean;
  heroSpawn: { x: number; z: number };
  safeCampCenter?: { x: number; z: number; radius: number };
  npcs: NpcPlacement[];
  crystals: PuzzleCrystalSpec[];
  ruinsHiddenChestSpot?: [number, number];
  ruinsEliteSpawn?: MonsterSpawnSpec;
  moodPrimaryLabel: string;
  moodAltLabel: string;
  primaryPalette: BiomeMoodPalette;
  altPalette: BiomeMoodPalette;
  ground: BiomeTemplateLike['ground'];
  horizon: BiomeTemplateLike['horizon'];
  arch: BiomeTemplateLike['arch'];
  vegetation: BiomeTemplateLike['vegetation'];
  minimapBg: BiomeTemplateLike['minimapBg'];
  portals: PortalPlacement[];
  shrinePos: { x: number; z: number };
  chestSpots: Array<[number, number]>;
  crateSpots: Array<[number, number]>;
  monsters: MonsterSpawnSpec[];
  hasBoss: boolean;
  bossSpawn?: { mobId: number; x: number; z: number };
}

type BiomeTemplateLike = (typeof BIOME_TEMPLATES)[BiomeId];

function makeSeededRng(seed: number): () => number {
  let s = seed | 0;
  return () => {
    s = (Math.imul(s, 1664525) + 1013904223) | 0;
    return (s >>> 0) / 4294967296;
  };
}

const PORTAL_DIR_POSITIONS: Record<'N' | 'S' | 'W' | 'E', { x: number; z: number }> = {
  N: { x: -12, z: -20 },
  S: { x: -12, z: 42 },
  W: { x: -46, z: 4 },
  E: { x: 46, z: 4 },
};

const DIR_PORTAL_COLORS: Record<'N' | 'S' | 'W' | 'E', number> = {
  N: 0xc084fc,
  S: 0x4ade80,
  W: 0x38bdf8,
  E: 0xfb923c,
};

function buildZoneConfigFromMeta(meta: WorldZoneMeta): ZoneConfig {
  const tpl = BIOME_TEMPLATES[meta.biome];
  const roster = ZONE_RO_MOBS[meta.id] ?? [1062, 1004, 1010, 1060, 1096, 3810];
  const bossMobId = roster[roster.length - 1];
  const fieldPool = roster.length > 1 ? roster.slice(0, roster.length - 1) : roster;
  const rng = makeSeededRng(meta.seed * 7919 + 42);

  // Build neighbor portals (max 3 per zone + guaranteed southwind shortcuts so draw calls & clutter stay crisp)
  const neighbors = getZoneNeighbors(meta.id);
  const portals: PortalPlacement[] = [];
  if (meta.id === 'southwind') {
    portals.push(
      { x: -24.0, z: 42.5, targetZone: 'emerald_lake', label: '傳送 翡翠水境', colorHex: 0x38bdf8 },
      { x: 42.0, z: 6.5, targetZone: 'prontera_north', label: '東往 普隆德拉北森', colorHex: 0x4ade80 },
      { x: -50.0, z: 8.0, targetZone: 'prontera_west', label: '西往 普隆德拉西坡', colorHex: 0x5eead4 },
    );
  } else {
    for (const nb of neighbors.slice(0, 3)) {
      const pos = PORTAL_DIR_POSITIONS[nb.dir];
      portals.push({
        x: pos.x,
        z: pos.z,
        targetZone: nb.zone.id,
        label: `前往 ${nb.zone.name}`,
        colorHex: DIR_PORTAL_COLORS[nb.dir],
      });
    }
    if (!neighbors.some((n) => n.zone.id === 'southwind')) {
      portals.push({
        x: -20.5,
        z: 40.5,
        targetZone: 'southwind',
        label: '返回 南風營地',
        colorHex: 0x5eead4,
      });
    }
  }

  // Flagship 140m Chapter 1: Southwind Highlands (Safe Camp + Field Valley + Ancient Wind Ruins + Boss Sanctuary)
  if (meta.id === 'southwind') {
    return {
      id: meta.id,
      mapCode: meta.mapCode,
      name: meta.name,
      subtitle: meta.subtitle,
      badgeText: `Lv.${meta.minLv}~${meta.maxLv} ${tpl.label}`,
      biome: meta.biome,
      dangerTier: meta.dangerTier,
      minLv: meta.minLv,
      maxLv: meta.maxLv,
      seed: meta.seed,
      themeElement: meta.themeElement,
      liquidMode: tpl.liquidMode,
      particleRise: tpl.particleRise,
      heroSpawn: { x: -31.8, z: 41.2 },
      safeCampCenter: { x: -32.0, z: 38.0, radius: 14.5 },
      npcs: [
        { id: 'ellie', name: '巡林官艾莉', roleTitle: '序章引導人', x: -28.4, z: 34.8, classId: 'archer' },
        { id: 'recruiter', name: '組隊招募官・雷恩', roleTitle: 'AI夥伴編隊', x: -35.6, z: 35.0, classId: 'knight' },
      ],
      crystals: [
        { idx: 0, x: -46.5, z: -9.5, label: '失衡風晶 I' },
        { idx: 1, x: -40.5, z: -27.5, label: '失衡風晶 II' },
        { idx: 2, x: -26.5, z: -15.5, label: '失衡風晶 III' },
      ],
      ruinsHiddenChestSpot: [-38.0, -16.5],
      ruinsEliteSpawn: { x: -35.5, z: -14.2, mobId: 1059, elite: true, eliteTitle: '遺跡守衛·蜂后' },
      moodPrimaryLabel: tpl.moodPrimaryLabel,
      moodAltLabel: tpl.moodAltLabel,
      primaryPalette: tpl.primaryPalette,
      altPalette: tpl.altPalette,
      ground: tpl.ground,
      horizon: tpl.horizon,
      arch: tpl.arch,
      vegetation: tpl.vegetation,
      minimapBg: tpl.minimapBg,
      portals,
      shrinePos: { x: 18.5, z: 6.5 },
      chestSpots: [
        [24.5, -6.5],
        [-5.5, 11.5],
        [34.5, 36.0],
      ],
      crateSpots: [
        [-12.0, 32.5],
        [2.5, 9.5],
        [13.5, 11.2],
        [26.0, 4.5],
        [-18.0, -2.5],
        [-29.5, -24.0],
        [16.5, 33.5],
        [-6.5, -6.5],
      ],
      monsters: [
        // Breeze Valley & Central Meadow packs (well outside Safe Camp!)
        { x: -10.5, z: 6.5, mobId: 1062 },
        { x: -4.2, z: 4.5, mobId: 1004 },
        { x: 4.5, z: 7.5, mobId: 1062 },
        { x: 9.8, z: 0.5, mobId: 1010 },
        { x: 14.5, z: -4.5, mobId: 1004 },
        { x: 22.0, z: 10.5, mobId: 1062 },
        { x: 26.5, z: -1.5, mobId: 1060 },
        { x: 31.5, z: 11.0, mobId: 1010 },
        // Southeast Creek Shore pack
        { x: 18.0, z: 34.5, mobId: 1062 },
        { x: 27.5, z: 33.0, mobId: 1004 },
        { x: 33.0, z: 39.5, mobId: 1060 },
        // Northwest Ruins patrol
        { x: -33.0, z: -6.5, mobId: 1010 },
        { x: -42.5, z: -19.5, mobId: 1060 },
        { x: -29.0, z: -23.0, mobId: 1096, elite: true },
        // Pre-sanctuary upper landing elite
        { x: 4.2, z: -29.5, mobId: 1059, elite: true },
      ],
      hasBoss: true,
      bossSpawn: { mobId: bossMobId, x: 0.0, z: -43.5 },
    };
  }

  // Remaining 41 zones: Seeded 140m x 140m ecology layouts across the 8 Biome templates
  const campCenter = meta.safeCamp ? { x: -32.0, z: 38.0, radius: 14.5 } : undefined;
  const heroSpawn = meta.safeCamp
    ? { x: -31.8, z: 41.2 }
    : { x: (rng() - 0.5) * 6.0, z: 9.0 + (rng() - 0.5) * 4.0 };

  const npcs: NpcPlacement[] = meta.safeCamp
    ? [{ id: 'recruiter', name: '組隊招募官・雷恩', roleTitle: 'AI夥伴編隊', x: -35.6, z: 35.0, classId: 'knight' }]
    : [];

  const monsterSpots: Array<[number, number, boolean]> = [
    [-12.0, 6.0, false],
    [-4.5, 2.5, false],
    [6.0, 6.8, false],
    [13.5, -1.5, false],
    [22.5, 8.0, false],
    [-18.0, -4.5, false],
    [-28.0, -14.0, false],
    [-38.0, -21.0, false],
    [26.0, -11.0, false],
    [19.5, 34.0, false],
    [30.0, 36.0, false],
    [-5.0, -11.0, true],
    [7.5, -28.0, true],
  ];

  const monsters: MonsterSpawnSpec[] = monsterSpots.map(([bx, bz, isElite], idx) => {
    const jitterX = (rng() - 0.5) * 4.2;
    const jitterZ = (rng() - 0.5) * 4.2;
    const mobId = isElite
      ? fieldPool[fieldPool.length - 1]
      : fieldPool[idx % Math.max(1, fieldPool.length - 1)];
    return {
      x: Number((bx + jitterX).toFixed(1)),
      z: Number((bz + jitterZ).toFixed(1)),
      mobId,
      elite: isElite,
    };
  });

  const crateSpots: Array<[number, number]> = [
    [3.5, 11.5],
    [15.0, 9.5],
    [-16.0, 1.5],
    [-27.0, -19.5],
    [28.5, 2.0],
    [24.0, 35.0],
  ];

  const dangerLabel = meta.dangerTier === 'mvp' ? '👑 MVP禁區' : meta.dangerTier === 'dungeon' ? '⚠ 危險洞穴' : tpl.label;

  return {
    id: meta.id,
    mapCode: meta.mapCode,
    name: meta.name,
    subtitle: meta.subtitle,
    badgeText: `Lv.${meta.minLv}~${meta.maxLv} ${dangerLabel}`,
    biome: meta.biome,
    dangerTier: meta.dangerTier,
    minLv: meta.minLv,
    maxLv: meta.maxLv,
    seed: meta.seed,
    themeElement: meta.themeElement,
    liquidMode: tpl.liquidMode,
    particleRise: tpl.particleRise,
    heroSpawn,
    safeCampCenter: campCenter,
    npcs,
    crystals: [],
    moodPrimaryLabel: tpl.moodPrimaryLabel,
    moodAltLabel: tpl.moodAltLabel,
    primaryPalette: tpl.primaryPalette,
    altPalette: tpl.altPalette,
    ground: tpl.ground,
    horizon: tpl.horizon,
    arch: tpl.arch,
    vegetation: tpl.vegetation,
    minimapBg: tpl.minimapBg,
    portals,
    shrinePos: { x: 18.5 + (rng() - 0.5) * 4, z: 6.5 + (rng() - 0.5) * 4 },
    chestSpots: [
      [25.0 + (rng() - 0.5) * 4, -7.0],
      [-35.0, -16.0],
      [-8.5, -48.5],
    ],
    crateSpots,
    monsters,
    hasBoss: true,
    bossSpawn: { mobId: bossMobId, x: 0.0, z: -43.5 },
  };
}

export const ZONE_CONFIGS: Record<ZoneId, ZoneConfig> = Object.fromEntries(
  WORLD_MAP_ZONES.map((meta) => [meta.id, buildZoneConfigFromMeta(meta)]),
);
