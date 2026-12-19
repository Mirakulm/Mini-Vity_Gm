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
  N: { x: 11.5, z: -49.0 },
  S: { x: -10.5, z: 39.5 },
  W: { x: -11.5, z: -49.0 },
  E: { x: 13.8, z: -38.5 },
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

  // Build neighbor portals strictly at the Start Safe Sanctuary & North Exit Safe Sanctuary along the single road
  const neighbors = getZoneNeighbors(meta.id);
  const portals: PortalPlacement[] = [];
  if (meta.id === 'southwind') {
    portals.push(
      { x: -24.0, z: 42.5, targetZone: 'emerald_lake', label: '傳送 翡翠水境', colorHex: 0x38bdf8 },
      { x: 11.5, z: -49.0, targetZone: 'prontera_north', label: '北往 普隆德拉北森', colorHex: 0x4ade80 },
      { x: -11.5, z: -49.0, targetZone: 'prontera_west', label: '西往 普隆德拉西坡', colorHex: 0x5eead4 },
    );
  } else {
    const exitSlots = [
      { x: -11.5, z: -49.0 },
      { x: 11.5, z: -49.0 },
      { x: 13.8, z: -38.5 },
    ];
    let slotIdx = 0;
    for (const nb of neighbors.slice(0, 3)) {
      const pos = nb.dir === 'S' ? PORTAL_DIR_POSITIONS.S : exitSlots[slotIdx++ % exitSlots.length];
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
        x: meta.safeCamp ? -24.0 : -10.5,
        z: meta.safeCamp ? 42.5 : 39.5,
        targetZone: 'southwind',
        label: '返回 南風營地',
        colorHex: 0x5eead4,
      });
    }
  }

  // Flagship Chapter 1: Southwind Highlands — single winding highway: Start Sanctuary -> Bridge -> Valley Plaza -> Grand Stair -> Boss Sanctuary -> North Portal Sanctuaries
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
      chestSpots: [],
      crateSpots: [],
      monsters: [
        // Wave 1: Camp Exit -> South Bridge approach
        { x: -17.0, z: 33.0, mobId: 1062 },
        { x: -13.5, z: 32.0, mobId: 1062 },
        { x: -9.8, z: 33.2, mobId: 1004 },
        { x: -6.5, z: 33.0, mobId: 1062 },
        // Wave 2: Bridge North Landing
        { x: -12.2, z: 12.2, mobId: 1062 },
        { x: -9.6, z: 11.4, mobId: 1004 },
        { x: -6.8, z: 12.0, mobId: 1010 },
        { x: -4.2, z: 9.8, mobId: 1062 },
        // Wave 3: Winding Valley Curve into Central Plaza
        { x: -1.8, z: 8.8, mobId: 1004 },
        { x: 0.8, z: 7.4, mobId: 1010 },
        { x: 3.4, z: 6.6, mobId: 1062 },
        { x: 5.5, z: 4.5, mobId: 1004 },
        { x: 8.2, z: 7.8, mobId: 1010 },
        { x: 10.6, z: 5.2, mobId: 1060 },
        { x: 12.0, z: 2.2, mobId: 1004 },
        { x: 8.8, z: 0.5, mobId: 1062 },
        // Wave 4: Plaza -> North Grand Staircase Highway
        { x: 6.0, z: -2.0, mobId: 1010 },
        { x: 3.5, z: -4.0, mobId: 1060 },
        { x: 7.2, z: -5.5, mobId: 1004 },
        { x: 2.2, z: -7.5, mobId: 1010 },
        { x: -1.5, z: -8.0, mobId: 1062 },
        { x: 3.4, z: -10.8, mobId: 1060 },
        { x: -2.4, z: -11.5, mobId: 1010 },
        { x: 0.4, z: -12.6, mobId: 1004 },
        // Wave 5: Staircase Top Elite Gatekeepers (before Boss Sanctuary)
        { x: -3.2, z: -27.2, mobId: 1060 },
        { x: 3.4, z: -27.5, mobId: 1060 },
        { x: 0.0, z: -28.8, mobId: 1059, elite: true, eliteTitle: '聖殿守門・蜂后' },
        { x: -4.2, z: -30.5, mobId: 1096, elite: true, eliteTitle: '聖殿護法・天使波利' },
        { x: 4.2, z: -30.5, mobId: 1010 },
      ],
      hasBoss: true,
      bossSpawn: { mobId: bossMobId, x: 0.0, z: -43.5 },
    };
  }

  // Remaining 41 zones: single winding road from Start Sanctuary -> Bridge -> Plaza -> Stair -> Boss Sanctuary -> Portal Safe Sanctuaries
  const campCenter = meta.safeCamp ? { x: -32.0, z: 38.0, radius: 14.5 } : undefined;
  const heroSpawn = meta.safeCamp
    ? { x: -31.8, z: 41.2 }
    : { x: -10.0, z: 35.8 };

  const npcs: NpcPlacement[] = meta.safeCamp
    ? [{ id: 'recruiter', name: '組隊招募官・雷恩', roleTitle: 'AI夥伴編隊', x: -35.6, z: 35.0, classId: 'knight' }]
    : [];

  // Escalating single-road monster waves along Bridge -> Plaza -> Staircase -> Boss Gate
  const monsterSpots: Array<[number, number, boolean]> = [
    // Wave 1: South Bridge approach
    [-13.5, 32.2, false],
    [-9.8, 32.5, false],
    [-6.5, 32.0, false],
    // Wave 2: Bridge North landing
    [-11.8, 12.0, false],
    [-9.0, 11.2, false],
    [-6.2, 11.5, false],
    [-3.8, 9.6, false],
    // Wave 3: Valley Curve & Central Plaza
    [-1.2, 8.2, false],
    [1.6, 6.8, false],
    [4.5, 6.2, false],
    [6.8, 4.0, false],
    [9.4, 6.5, false],
    [11.2, 3.8, false],
    [10.2, 1.0, false],
    [7.4, -1.2, false],
    // Wave 4: Highway north to Grand Staircase
    [5.2, -3.5, false],
    [2.6, -5.2, false],
    [-0.8, -5.8, false],
    [4.0, -8.2, false],
    [1.2, -9.8, false],
    [-2.4, -10.2, false],
    [0.2, -12.2, false],
    // Wave 5: Staircase top Elite Gatekeepers
    [-3.2, -27.2, false],
    [3.2, -27.5, false],
    [0.0, -28.6, true],
    [-4.2, -30.5, true],
    [4.2, -30.5, false],
  ];

  const monsters: MonsterSpawnSpec[] = monsterSpots.map(([bx, bz, isElite], idx) => {
    const jitterX = (rng() - 0.5) * 2.4;
    const jitterZ = (rng() - 0.5) * 2.0;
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
    chestSpots: [],
    crateSpots: [],
    monsters,
    hasBoss: true,
    bossSpawn: { mobId: bossMobId, x: 0.0, z: -43.5 },
  };
}

export const ZONE_CONFIGS: Record<ZoneId, ZoneConfig> = Object.fromEntries(
  WORLD_MAP_ZONES.map((meta) => [meta.id, buildZoneConfigFromMeta(meta)]),
);
