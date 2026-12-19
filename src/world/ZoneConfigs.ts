import type { BiomeId, ElementType, ZoneDangerTier, ZoneId } from '../types';
import { ZONE_RO_MOBS } from '../data/mob_db';
import {
  BIOME_TEMPLATES,
  WORLD_MAP_ZONES,
  getZoneNeighbors,
  type BiomeMoodPalette,
  type WorldZoneMeta,
} from './WorldMapRegistry';
import {
  ALTAR_ARENA_RADIUS,
  ALTAR_X,
  ALTAR_Z,
  getRiverSignedDist,
  isPositionWalkable,
  roadDistance,
  setActiveTerrainZone,
} from './TerrainHeightmap';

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

// Off-road open meadow cluster anchors strictly outside walkways, bridges, stairs, water, camp, and portals
const OFFROAD_PACK_ANCHORS: ReadonlyArray<{ x: number; z: number; count: number; eliteLeader?: boolean }> = [
  { x: 16.5, z: 42.5, count: 5 },          // South meadow east of camp/bridge road
  { x: -25.0, z: 62.0, count: 4 },         // Southwest meadow west of village road
  { x: -21.5, z: 6.5, count: 5 },          // North creek west meadow (off central highway)
  { x: 25.5, z: -7.5, count: 5 },          // East meadow north of landmark
  { x: -19.5, z: -16.5, count: 4 },        // Mid-north western meadow near ruins flank
  { x: 19.0, z: -24.0, count: 5, eliteLeader: true }, // Staircase eastern flank pack
  { x: -25.5, z: -40.0, count: 4, eliteLeader: true }, // Upper western sanctum flank pack
  { x: 26.5, z: -40.0, count: 4 },         // Upper eastern sanctum flank pack
];

function findOffRoadSpot(
  ax: number,
  az: number,
  safeCamp: { x: number; z: number; radius: number } | undefined,
  portals: PortalPlacement[],
  npcs: NpcPlacement[],
  minRoadDist = 5.4,
): { x: number; z: number } | null {
  const isValid = (px: number, pz: number): boolean => {
    if (Math.abs(px) > 88 || Math.abs(pz) > 88) return false;
    if (roadDistance(px, pz) < minRoadDist) return false;
    if (getRiverSignedDist(px, pz) < 2.2) return false;
    if (Math.hypot(px - ALTAR_X, pz - ALTAR_Z) < ALTAR_ARENA_RADIUS + 2.2) return false;
    if (safeCamp && Math.hypot(px - safeCamp.x, pz - safeCamp.z) < safeCamp.radius + 3.2) return false;
    for (const pt of portals) {
      if (Math.hypot(px - pt.x, pz - pt.z) < 10.5) return false;
    }
    for (const n of npcs) {
      if (Math.hypot(px - n.x, pz - n.z) < 8.0) return false;
    }
    return isPositionWalkable(px, pz, 0.65);
  };

  if (isValid(ax, az)) return { x: Number(ax.toFixed(1)), z: Number(az.toFixed(1)) };
  for (let r = 1.5; r <= 24.0; r += 1.5) {
    const steps = Math.max(12, Math.round(r * 4));
    for (let i = 0; i < steps; i++) {
      const ang = (i / steps) * Math.PI * 2;
      const px = ax + Math.cos(ang) * r;
      const pz = az + Math.sin(ang) * r;
      if (isValid(px, pz)) return { x: Number(px.toFixed(1)), z: Number(pz.toFixed(1)) };
    }
  }
  return null;
}

function buildOffRoadSpeciesPacks(
  meta: WorldZoneMeta,
  fieldPool: number[],
  safeCamp: { x: number; z: number; radius: number } | undefined,
  portals: PortalPlacement[],
  npcs: NpcPlacement[],
  rng: () => number,
  overrideSpecies?: number[],
): MonsterSpawnSpec[] {
  setActiveTerrainZone(meta.id, meta.biome, meta.seed, Boolean(meta.safeCamp));
  const out: MonsterSpawnSpec[] = [];
  const usedCenters: Array<{ x: number; z: number }> = [];

  for (let pIdx = 0; pIdx < OFFROAD_PACK_ANCHORS.length; pIdx++) {
    const anchor = OFFROAD_PACK_ANCHORS[pIdx];
    let center = findOffRoadSpot(anchor.x, anchor.z, safeCamp, portals, npcs, 6.2);
    // Avoid overlapping two different species packs
    if (center && usedCenters.some((c) => Math.hypot(c.x - center!.x, c.z - center!.z) < 11.5)) {
      center = findOffRoadSpot(anchor.x + (anchor.x >= 0 ? 12 : -12), anchor.z + (anchor.z >= 0 ? 8 : -8), safeCamp, portals, npcs, 6.0);
    }
    if (!center) continue;
    usedCenters.push(center);

    const mobId = overrideSpecies
      ? overrideSpecies[pIdx % overrideSpecies.length]
      : anchor.eliteLeader && fieldPool.length > 0
        ? fieldPool[fieldPool.length - 1]
        : fieldPool[pIdx % Math.max(1, fieldPool.length)];

    // Center / leader slot first (same species!)
    out.push({
      x: center.x,
      z: center.z,
      mobId,
      elite: Boolean(anchor.eliteLeader),
    });

    // Pack members tightly clustered around center (same mobId!)
    const ringCount = anchor.count - 1;
    for (let k = 0; k < ringCount; k++) {
      const baseAng = (k / ringCount) * Math.PI * 2 + rng() * 0.45;
      const baseR = 2.0 + rng() * 1.45;
      let placed: { x: number; z: number } | null = null;
      for (let attempt = 0; attempt < 16; attempt++) {
        const ang = baseAng + attempt * 0.42;
        const rad = attempt < 8 ? baseR : 1.6 + attempt * 0.25;
        const candX = center.x + Math.cos(ang) * rad;
        const candZ = center.z + Math.sin(ang) * rad;
        if (
          roadDistance(candX, candZ) >= 4.8 &&
          getRiverSignedDist(candX, candZ) >= 2.0 &&
          Math.hypot(candX - ALTAR_X, candZ - ALTAR_Z) >= ALTAR_ARENA_RADIUS + 1.5 &&
          (!safeCamp || Math.hypot(candX - safeCamp.x, candZ - safeCamp.z) >= safeCamp.radius + 2.5) &&
          portals.every((pt) => Math.hypot(candX - pt.x, candZ - pt.z) >= 9.5) &&
          isPositionWalkable(candX, candZ, 0.55) &&
          out.every((prev) => Math.hypot(prev.x - candX, prev.z - candZ) >= 1.55)
        ) {
          placed = { x: Number(candX.toFixed(1)), z: Number(candZ.toFixed(1)) };
          break;
        }
      }
      if (placed) {
        out.push({ x: placed.x, z: placed.z, mobId, elite: false });
      }
    }
  }
  setActiveTerrainZone('southwind', 'prairie', 1402, true);
  return out;
}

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

  // Flagship Chapter 1: Southwind Highlands — off-road same-species packs flanking the single winding road
  if (meta.id === 'southwind') {
    const safeCamp = { x: -32.0, z: 38.0, radius: 14.5 };
    const npcs: NpcPlacement[] = [
      { id: 'ellie', name: '巡林官艾莉', roleTitle: '序章引導人', x: -28.4, z: 34.8, classId: 'archer' },
      { id: 'recruiter', name: '組隊招募官・雷恩', roleTitle: 'AI夥伴編隊', x: -35.6, z: 35.0, classId: 'knight' },
    ];
    const monsters = buildOffRoadSpeciesPacks(meta, fieldPool, safeCamp, portals, npcs, rng, [
      1062, // 聖誕波利 pack
      1004, // 蜂兵 pack
      1010, // 樹精 pack
      1060, // 大腳熊 pack
      1004, // 蜂兵 flank pack
      1059, // 蜂后 pack (with elite leader)
      1096, // 天使波利 pack (with elite leader)
      1060, // 大腳熊 upper pack
    ]);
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
      safeCampCenter: safeCamp,
      npcs,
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
      monsters,
      hasBoss: true,
      bossSpawn: { mobId: bossMobId, x: 0.0, z: -43.5 },
    };
  }

  // Remaining 41 zones: off-road same-species packs flanking the clear single winding road
  const campCenter = meta.safeCamp ? { x: -32.0, z: 38.0, radius: 14.5 } : undefined;
  const heroSpawn = meta.safeCamp
    ? { x: -31.8, z: 41.2 }
    : { x: -10.0, z: 35.8 };

  const npcs: NpcPlacement[] = meta.safeCamp
    ? [{ id: 'recruiter', name: '組隊招募官・雷恩', roleTitle: 'AI夥伴編隊', x: -35.6, z: 35.0, classId: 'knight' }]
    : [];

  const monsters = buildOffRoadSpeciesPacks(meta, fieldPool, campCenter, portals, npcs, rng);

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
