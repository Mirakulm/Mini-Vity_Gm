import type { BiomeId, ZoneId } from '../types';

export const WORLD_HALF = 110; // 220m x 220m expansive open-field scale!
export const WALK_BOUND = 96.0;
export const WATER_Y = -0.36;

// Sub-Region 1: Safe Adventurer Camp (Southwest Plateau)
export const CAMP_CENTER_X = -32.0;
export const CAMP_CENTER_Z = 38.0;
export const CAMP_SAFE_RADIUS = 14.5;

// Creek Bridge & East Stepping Stones connecting Camp/South to Breeze Valley
export const BRIDGE_CENTER_X = -10.0;
export const BRIDGE_HALF_WIDTH = 2.65;
export const BRIDGE_Z_START = 14.2;
export const BRIDGE_Z_END = 30.8;

export const STEPPING_STONES_X = 24.0;
export const STEPPING_STONES_Z_START = 15.8;
export const STEPPING_STONES_Z_END = 29.0;

// Sub-Region 2: Breeze Valley Plaza & East Landmark Knoll
export const PLAZA_CENTER_X = 8.0;
export const PLAZA_CENTER_Z = 4.0;
export const PLAZA_RADIUS = 6.2;

export const LANDMARK_X = 38.0;
export const LANDMARK_Z = 4.0;

// Sub-Region 3: Northwest Ancient Wind Ruins (Puzzle Zone)
export const RUINS_CENTER_X = -38.0;
export const RUINS_CENTER_Z = -16.5;
export const RUINS_RADIUS = 13.5;

// Sub-Region 4: Wide Northern Boss Sanctuary Terrace & Grand Staircase
export const STAIR_CENTER_X = 0.0;
export const STAIR_HALF_WIDTH = 4.2;
export const STAIR_Z_BOTTOM = -14.0;
export const STAIR_Z_TOP = -24.5;
export const STAIR_STEPS = 16;

export const ALTAR_X = 0.0;
export const ALTAR_Z = -43.5;
export const ALTAR_MONUMENT_X = 0.0;
export const ALTAR_MONUMENT_Z = -56.5;
export const ALTAR_BASE_Y = 5.25;
export const ALTAR_ARENA_RADIUS = 17.5;

// Water biome crystal boardwalk piers spanning West & East lagoons shore-to-shore
export const WEST_PIER = { xMin: -29.5, xMax: -6.0, zCenter: -4.5, halfW: 1.95, deckY: 2.08 };
export const EAST_PIER = { xMin: 11.5, xMax: 33.5, zCenter: 1.0, halfW: 1.95, deckY: 2.08 };

// Expanded 220m Outer Regions (AAA Open-Field World POIs)
export const WEST_CROSSING_X = -52.0;
export const WEST_OUTPOST_X = -72.0;
export const WEST_OUTPOST_Z = 4.0;
export const WEST_OUTPOST_RADIUS = 12.5;
export const WEST_TOWER_X = -76.5;
export const WEST_TOWER_Z = 1.5;

export const EAST_TERRACE_X = 72.0;
export const EAST_TERRACE_Z = -10.0;
export const EAST_TERRACE_RADIUS = 13.0;
export const EAST_GAZEBO_X = 74.5;
export const EAST_GAZEBO_Z = -12.0;

export const VILLAGE_CENTER_X = 6.0;
export const VILLAGE_CENTER_Z = 66.0;
export const VILLAGE_RADIUS = 16.0;
export const VILLAGE_COTTAGE_L = { x: -5.5, z: 62.5 };
export const VILLAGE_COTTAGE_R = { x: 17.5, z: 62.5 };

export const SE_POND_X = 56.0;
export const SE_POND_Z = 56.0;
export const SE_POND_RX = 11.5;
export const SE_POND_RZ = 9.5;

export const WEST_BALCONY_X = -54.0;
export const WEST_BALCONY_Z = -52.0;
export const EAST_BALCONY_X = 54.0;
export const EAST_BALCONY_Z = -52.0;
export const BALCONY_RADIUS = 12.5;

export const WATERFALL_L_X = -20.5;
export const WATERFALL_R_X = 20.5;
export const WATERFALL_POOL_Z = -16.8;
export const WATERFALL_POOL_R = 3.6;

let activeTerrainZone: ZoneId = 'southwind';
let activeTerrainBiome: BiomeId = 'prairie';
let activeTerrainSeed = 1402;
let activeHasSafeCamp = true;

export function getActiveTerrainZone(): ZoneId {
  return activeTerrainZone;
}

export function setActiveTerrainZone(
  zoneId: ZoneId,
  biome: BiomeId = 'prairie',
  seed = 1402,
  hasSafeCamp = zoneId === 'southwind',
): void {
  activeTerrainZone = zoneId;
  activeTerrainBiome = biome;
  activeTerrainSeed = seed;
  activeHasSafeCamp = hasSafeCamp;
}

export function getTerrainZoneKey(): string {
  return `${activeTerrainZone}:${activeTerrainBiome}:${activeTerrainSeed}:${activeHasSafeCamp ? 1 : 0}`;
}

export function getSteppingStoneBounds(): {
  x: number;
  zStart: number;
  zEnd: number;
  halfW: number;
} {
  const rc = riverCenterZ(STEPPING_STONES_X);
  const hw = riverHalfWidth(STEPPING_STONES_X);
  return {
    x: STEPPING_STONES_X,
    zStart: Math.min(STEPPING_STONES_Z_START, rc - hw - 0.15),
    zEnd: Math.max(STEPPING_STONES_Z_END, rc + hw + 0.15),
    halfW: 1.65,
  };
}

export function getWestCrossingBounds(): {
  x: number;
  zStart: number;
  zEnd: number;
  halfW: number;
} {
  const rc = riverCenterZ(WEST_CROSSING_X);
  const hw = riverHalfWidth(WEST_CROSSING_X);
  return {
    x: WEST_CROSSING_X,
    zStart: Math.min(15.2, rc - hw - 0.25),
    zEnd: Math.max(29.8, rc + hw + 0.25),
    halfW: 1.8,
  };
}

export function isInSafeCampArea(x: number, z: number): boolean {
  if (!activeHasSafeCamp) return false;
  return Math.hypot(x - CAMP_CENTER_X, z - CAMP_CENTER_Z) <= CAMP_SAFE_RADIUS;
}

export function clamp(v: number, lo: number, hi: number): number {
  return Math.max(lo, Math.min(hi, v));
}

export function mix(a: number, b: number, t: number): number {
  return a + (b - a) * t;
}

export function smoothstep(edge0: number, edge1: number, x: number): number {
  const t = clamp((x - edge0) / (edge1 - edge0), 0, 1);
  return t * t * (3 - 2 * t);
}

export function riverCenterZ(x: number): number {
  const waveShift = ((activeTerrainSeed % 17) - 8) * 0.14;
  return 22.5 + 3.1 * Math.sin(x * 0.055 + waveShift) + 0.85 * Math.cos(x * 0.11);
}

export function riverHalfWidth(x: number): number {
  const base = activeTerrainBiome === 'water' ? 6.4 : activeTerrainBiome === 'desert' ? 4.2 : 5.1;
  return base + 0.75 * Math.sin(x * 0.09 + 0.7);
}

function distToSegment(px: number, pz: number, ax: number, az: number, bx: number, bz: number): number {
  const dx = bx - ax;
  const dz = bz - az;
  const lenSq = dx * dx + dz * dz || 1;
  const t = clamp(((px - ax) * dx + (pz - az) * dz) / lenSq, 0, 1);
  return Math.hypot(px - (ax + dx * t), pz - (az + dz * t));
}

export function roadCenterX(z: number): number {
  if (z >= 14.0) return BRIDGE_CENTER_X;
  if (z <= -13.5) return STAIR_CENTER_X;
  const u = clamp((14.0 - z) / 27.5, 0, 1);
  const s = Math.sin(u * Math.PI);
  return mix(BRIDGE_CENTER_X, PLAZA_CENTER_X, Math.min(1, u * 1.4)) * (1 - u * 0.45) + 4.0 * s;
}

export function roadDistance(x: number, z: number): number {
  const dCampPath = distToSegment(x, z, CAMP_CENTER_X + 6.0, CAMP_CENTER_Z - 2.0, BRIDGE_CENTER_X, BRIDGE_Z_END);
  const dBridgePath = distToSegment(x, z, BRIDGE_CENTER_X, BRIDGE_Z_START, PLAZA_CENTER_X, PLAZA_CENTER_Z);
  const dStairPath = distToSegment(x, z, PLAZA_CENTER_X, PLAZA_CENTER_Z, STAIR_CENTER_X, STAIR_Z_BOTTOM);
  const dRuinsPath = distToSegment(x, z, PLAZA_CENTER_X - 4.0, PLAZA_CENTER_Z - 2.0, RUINS_CENTER_X + 8.0, RUINS_CENTER_Z + 4.0);
  const dEastPath = distToSegment(x, z, PLAZA_CENTER_X + 4.0, PLAZA_CENTER_Z, LANDMARK_X - 4.5, LANDMARK_Z);

  // Expanded 220m outer POI roads
  const dVillagePath = distToSegment(x, z, BRIDGE_CENTER_X, BRIDGE_Z_END + 1.0, VILLAGE_CENTER_X, VILLAGE_CENTER_Z);
  const dVillagePondPath = distToSegment(x, z, VILLAGE_CENTER_X + 8.0, VILLAGE_CENTER_Z - 2.0, SE_POND_X - SE_POND_RX - 1.5, SE_POND_Z + 4.0);
  const dWestOutpostPath = distToSegment(x, z, RUINS_CENTER_X - 8.0, RUINS_CENTER_Z + 8.0, WEST_OUTPOST_X + 6.0, WEST_OUTPOST_Z);
  const dWestCrossPath = distToSegment(x, z, CAMP_CENTER_X - 9.0, CAMP_CENTER_Z - 3.0, WEST_CROSSING_X, 32.0);
  const dWestNorthPath = distToSegment(x, z, WEST_CROSSING_X, 13.0, WEST_OUTPOST_X + 6.0, WEST_OUTPOST_Z + 4.0);
  const dEastTerracePath = distToSegment(x, z, LANDMARK_X + 4.5, LANDMARK_Z - 1.5, EAST_TERRACE_X - 6.0, EAST_TERRACE_Z);
  const dWestBalconyPath = distToSegment(x, z, ALTAR_X - 13.0, ALTAR_Z - 3.5, WEST_BALCONY_X + 7.5, WEST_BALCONY_Z + 3.0);
  const dEastBalconyPath = distToSegment(x, z, ALTAR_X + 13.0, ALTAR_Z - 3.5, EAST_BALCONY_X - 7.5, EAST_BALCONY_Z + 3.0);

  let minD = Math.min(
    dCampPath,
    dBridgePath,
    dStairPath,
    dRuinsPath,
    dEastPath,
    dVillagePath,
    dVillagePondPath,
    dWestOutpostPath,
    dWestCrossPath,
    dWestNorthPath,
    dEastTerracePath,
    dWestBalconyPath,
    dEastBalconyPath,
  );

  const dCamp = Math.hypot(x - CAMP_CENTER_X, z - CAMP_CENTER_Z);
  if (dCamp < CAMP_SAFE_RADIUS - 1.5) minD = Math.min(minD, Math.max(0, dCamp - (CAMP_SAFE_RADIUS - 3.5)));

  const dPlaza = Math.hypot(x - PLAZA_CENTER_X, z - PLAZA_CENTER_Z);
  if (dPlaza < PLAZA_RADIUS + 1.2) minD = Math.min(minD, Math.max(0, dPlaza - PLAZA_RADIUS + 1.4));

  const dRuins = Math.hypot(x - RUINS_CENTER_X, z - RUINS_CENTER_Z);
  if (dRuins < RUINS_RADIUS) minD = Math.min(minD, Math.max(0, dRuins - (RUINS_RADIUS - 2.2)));

  const dAltar = Math.hypot(x - ALTAR_X, z - ALTAR_Z);
  if (dAltar < ALTAR_ARENA_RADIUS) minD = Math.min(minD, Math.max(0, dAltar - (ALTAR_ARENA_RADIUS - 2.0)));

  const dVillage = Math.hypot(x - VILLAGE_CENTER_X, z - VILLAGE_CENTER_Z);
  if (dVillage < VILLAGE_RADIUS - 2.0) minD = Math.min(minD, Math.max(0, dVillage - (VILLAGE_RADIUS - 4.0)));

  const dWestOutpost = Math.hypot(x - WEST_OUTPOST_X, z - WEST_OUTPOST_Z);
  if (dWestOutpost < WEST_OUTPOST_RADIUS - 1.5) minD = Math.min(minD, Math.max(0, dWestOutpost - (WEST_OUTPOST_RADIUS - 3.5)));

  const dEastTerrace = Math.hypot(x - EAST_TERRACE_X, z - EAST_TERRACE_Z);
  if (dEastTerrace < EAST_TERRACE_RADIUS - 1.5) minD = Math.min(minD, Math.max(0, dEastTerrace - (EAST_TERRACE_RADIUS - 3.5)));

  const dWestBalcony = Math.hypot(x - WEST_BALCONY_X, z - WEST_BALCONY_Z);
  if (dWestBalcony < BALCONY_RADIUS - 1.5) minD = Math.min(minD, Math.max(0, dWestBalcony - (BALCONY_RADIUS - 3.5)));

  const dEastBalcony = Math.hypot(x - EAST_BALCONY_X, z - EAST_BALCONY_Z);
  if (dEastBalcony < BALCONY_RADIUS - 1.5) minD = Math.min(minD, Math.max(0, dEastBalcony - (BALCONY_RADIUS - 3.5)));

  return minD;
}

/** Signed distance to any water/lava/glacier basin (< 0 means inside basin) */
export function getRiverSignedDist(x: number, z: number): number {
  let d = Math.abs(z - riverCenterZ(x)) - riverHalfWidth(x);

  // Serene SE Lotus Pond in expanded south meadow
  const dSePond =
    (Math.hypot((x - SE_POND_X) / SE_POND_RX, (z - SE_POND_Z) / SE_POND_RZ) - 1.0) * 10.5;
  d = Math.min(d, dSePond);

  // Twin Northern Waterfall misty plunge pools flanking the Boss Sanctuary staircase
  const dPoolL = Math.hypot(x - WATERFALL_L_X, z - WATERFALL_POOL_Z) - WATERFALL_POOL_R;
  const dPoolR = Math.hypot(x - WATERFALL_R_X, z - WATERFALL_POOL_Z) - WATERFALL_POOL_R;
  d = Math.min(d, dPoolL, dPoolR);

  if (activeTerrainBiome === 'water') {
    const dWestLagoon = Math.hypot((x + 17.5) * 0.72, (z + 4.2) * 0.85) - 7.8;
    const dEastLagoon = Math.hypot((x - 21.5) * 0.75, (z - 1.2) * 0.88) - 7.2;
    d = Math.min(d, dWestLagoon, dEastLagoon);
  } else if (activeTerrainBiome === 'volcano') {
    const dWestLava = Math.hypot((x + 22.0) * 1.05, (z + 5.5) * 0.48) - 4.4;
    const dEastLava = Math.hypot((x - 23.0) * 1.05, (z + 8.0) * 0.5) - 4.2;
    d = Math.min(d, dWestLava, dEastLava);
  } else if (activeTerrainBiome === 'desert') {
    const dOasis = Math.hypot((x - 20.5) * 0.78, (z - 34.0) * 0.85) - 6.8;
    d = Math.min(d, dOasis);
  }

  return d;
}

export function getBoardwalkDeckY(x: number, z: number): number | null {
  if (activeTerrainBiome !== 'water') return null;
  if (
    x >= WEST_PIER.xMin &&
    x <= WEST_PIER.xMax &&
    Math.abs(z - WEST_PIER.zCenter) <= WEST_PIER.halfW
  ) {
    return WEST_PIER.deckY;
  }
  if (
    x >= EAST_PIER.xMin &&
    x <= EAST_PIER.xMax &&
    Math.abs(z - EAST_PIER.zCenter) <= EAST_PIER.halfW
  ) {
    return EAST_PIER.deckY;
  }
  return null;
}

export function getTerrainHeight(x: number, z: number): number {
  // 1. South-to-Mid Terrace Step across Creek (Lower Y = 0.58 -> Mid Valley Y = 2.05)
  const bridgeDist = Math.abs(x - BRIDGE_CENTER_X);
  const southCorridor = 1.0 - smoothstep(2.6, 6.8, bridgeDist);
  const southRamp = smoothstep(14.5, 8.2, z);
  const southCliff = smoothstep(12.2, 8.6, z);
  const tMid = mix(southCliff, southRamp, southCorridor);

  // Smooth East Stepping-Stone Ramp & West Stepping-Stone Ramp up to Mid Terrace
  const eastStepDist = Math.abs(x - STEPPING_STONES_X);
  const eastCorridor = (1.0 - smoothstep(2.2, 5.8, eastStepDist)) * (1 - smoothstep(16.0, 9.0, z));
  const westCrossDist = Math.abs(x - WEST_CROSSING_X);
  const westCorridor = (1.0 - smoothstep(2.4, 6.2, westCrossDist)) * (1 - smoothstep(16.0, 8.5, z));
  const tMidWithRamps = Math.max(
    tMid,
    eastCorridor * smoothstep(16.0, 8.8, z),
    westCorridor * smoothstep(16.2, 8.4, z),
  );

  // 2. Mid-to-Upper Northern Sanctuary Cliff & Grand Stair Ramp (Mid 2.05 -> Upper 5.25)
  const stairDist = Math.abs(x - STAIR_CENTER_X);
  const stairCorridor = 1.0 - smoothstep(3.6, 8.2, stairDist);
  const stairRamp = smoothstep(STAIR_Z_BOTTOM, STAIR_Z_TOP, z);
  const upperCliff = smoothstep(-20.0, -24.8, z);
  const tUpper = mix(upperCliff, stairRamp, stairCorridor);

  let y = 0.58 + tMidWithRamps * (2.05 - 0.58) + tUpper * (ALTAR_BASE_Y - 2.05);

  // Keep NW Ruins (centered around (-38, -16.5)) smoothly reachable on the Mid Terrace even past z=-20!
  const ruinsBowl = 1.0 - smoothstep(RUINS_RADIUS + 1.5, RUINS_RADIUS + 7.5, Math.hypot(x - RUINS_CENTER_X, z - RUINS_CENTER_Z));
  y = mix(y, 2.05, ruinsBowl * 0.92);

  // Keep SW Safe Camp (-32, 38), South Village (6, 66), Boss Arena & Wing Balconies smoothly flat
  const campFlat = smoothstep(CAMP_SAFE_RADIUS * 0.72, CAMP_SAFE_RADIUS + 5.0, Math.hypot(x - CAMP_CENTER_X, z - CAMP_CENTER_Z));
  const villageFlat = smoothstep(VILLAGE_RADIUS * 0.7, VILLAGE_RADIUS + 6.5, Math.hypot(x - VILLAGE_CENTER_X, z - VILLAGE_CENTER_Z));
  const altarFlat = smoothstep(ALTAR_ARENA_RADIUS - 1.5, ALTAR_ARENA_RADIUS + 6.0, Math.hypot(x - ALTAR_X, z - ALTAR_Z));
  const westBalcFlat = smoothstep(BALCONY_RADIUS * 0.7, BALCONY_RADIUS + 6.0, Math.hypot(x - WEST_BALCONY_X, z - WEST_BALCONY_Z));
  const eastBalcFlat = smoothstep(BALCONY_RADIUS * 0.7, BALCONY_RADIUS + 6.0, Math.hypot(x - EAST_BALCONY_X, z - EAST_BALCONY_Z));
  const roadFlatten = smoothstep(2.2, 6.2, roadDistance(x, z));
  const flatMask = roadFlatten * campFlat * villageFlat * altarFlat * westBalcFlat * eastBalcFlat;

  // Scenic outer lookout bluffs (smooth walkable ramps from every side)
  const westBluff = 1.15 * (1.0 - smoothstep(WEST_OUTPOST_RADIUS - 1.0, WEST_OUTPOST_RADIUS + 13.0, Math.hypot(x - WEST_OUTPOST_X, z - WEST_OUTPOST_Z)));
  const eastBluff = 1.95 * (1.0 - smoothstep(EAST_TERRACE_RADIUS - 1.0, EAST_TERRACE_RADIUS + 14.0, Math.hypot(x - EAST_TERRACE_X, z - EAST_TERRACE_Z)));
  y += westBluff + eastBluff;

  // 3. Zone & Biome Seeded Hills & Landmarks outside walkways/arenas
  const seedPhase = (activeTerrainSeed % 97) * 0.13;
  if (activeTerrainBiome === 'volcano') {
    const forgeMesa = 2.0 * Math.exp(-((x - LANDMARK_X) ** 2 + (z - LANDMARK_Z) ** 2) / 96.0);
    const westRidge = 2.2 * Math.exp(-((x + 48.0) ** 2 + (z - 8.0) ** 2) / 110.0);
    const wave = (0.68 * Math.sin(x * 0.085 + seedPhase) * Math.cos(z * 0.08) + 0.32 * Math.cos(x * 0.18 + z * 0.15)) * flatMask;
    y += forgeMesa + westRidge + wave;
  } else if (activeTerrainBiome === 'desert') {
    const dunes = (0.78 * Math.sin(x * 0.062 + z * 0.042 + seedPhase) + 0.42 * Math.cos(x * 0.12 - z * 0.08)) * flatMask;
    const monumentKnoll = 1.35 * Math.exp(-((x - LANDMARK_X) ** 2 + (z - LANDMARK_Z) ** 2) / 90.0);
    y += dunes + monumentKnoll;
  } else if (activeTerrainBiome === 'snow' || activeTerrainBiome === 'cavern' || activeTerrainBiome === 'sanctum') {
    const knoll = 1.25 * Math.exp(-((x - LANDMARK_X) ** 2 + (z - LANDMARK_Z) ** 2) / 88.0);
    const roll = 0.42 * Math.sin(x * 0.075 + seedPhase) * Math.cos(z * 0.08) * flatMask;
    y += knoll + roll;
  } else {
    // Prairie / Forest / Water rolling hills across the 220m meadow
    const eastKnoll = 1.45 * Math.exp(-((x - LANDMARK_X) ** 2 + (z - LANDMARK_Z) ** 2) / 84.0);
    const seKnoll = 1.05 * Math.exp(-((x - 42.0) ** 2 + (z - 38.0) ** 2) / 95.0);
    const swRoll = 1.25 * Math.exp(-((x + 56.0) ** 2 + (z - 68.0) ** 2) / 145.0);
    const gentleRoll =
      (0.55 * Math.sin(x * 0.07 + seedPhase) * Math.cos(z * 0.068) +
        0.26 * Math.sin(x * 0.16 - z * 0.13)) *
      flatMask;
    y += eastKnoll + seKnoll + swRoll + gentleRoll;
  }

  // Keep South Village core softly grounded above water
  y = mix(y, 0.72, (1.0 - villageFlat) * 0.75);

  // 4. Outer 220m valley framing ridges (outside walkable ±96m bounds)
  const rimScale = activeTerrainBiome === 'volcano' ? 1.45 : 1.08;
  const rimX = smoothstep(91.0, 108.5, Math.abs(x));
  const rimZN = smoothstep(-91.0, -108.5, z);
  const rimZS = smoothstep(91.0, 108.5, z) * 0.42;
  y += (rimX * (7.2 + 2.2 * Math.sin(z * 0.11)) + rimZN * (8.4 + 2.4 * Math.cos(x * 0.11)) + rimZS * 3.8) * rimScale;

  // 5. Carve continuous creek / SE lotus pond / waterfall pools / lagoons / lava trenches / oasis
  const rEdge = getRiverSignedDist(x, z);
  const riverCut = 1.0 - smoothstep(-1.5, 2.6, rEdge);
  const floorBase = activeTerrainBiome === 'water' || activeTerrainBiome === 'desert' ? -1.02 : -1.18;
  const depthBoost = clamp(-rEdge / 5.5, 0, 1) * 0.85;
  const basinFloorY = floorBase - depthBoost;
  y = mix(y, Math.min(y, basinFloorY), riverCut);

  return y;
}

export function getTerrainNormal(x: number, z: number): [number, number, number] {
  const e = 0.34;
  const hL = getTerrainHeight(x - e, z);
  const hR = getTerrainHeight(x + e, z);
  const hD = getTerrainHeight(x, z - e);
  const hU = getTerrainHeight(x, z + e);
  const nx = hL - hR;
  const ny = 2 * e;
  const nz = hD - hU;
  const len = Math.hypot(nx, ny, nz) || 1;
  return [nx / len, ny / len, nz / len];
}

export function getBridgeDeckY(x: number, z: number): number | null {
  if (
    Math.abs(x - BRIDGE_CENTER_X) > BRIDGE_HALF_WIDTH ||
    z < BRIDGE_Z_START ||
    z > BRIDGE_Z_END
  ) {
    return null;
  }
  const u = (z - BRIDGE_Z_START) / (BRIDGE_Z_END - BRIDGE_Z_START);
  const arch = Math.sin(u * Math.PI);
  return 0.65 + arch * 0.88;
}

export function getStairDeckY(x: number, z: number): number | null {
  if (
    Math.abs(x - STAIR_CENTER_X) > STAIR_HALF_WIDTH ||
    z > STAIR_Z_BOTTOM ||
    z < STAIR_Z_TOP
  ) {
    return null;
  }
  const t = clamp((STAIR_Z_BOTTOM - z) / (STAIR_Z_BOTTOM - STAIR_Z_TOP), 0, 1);
  return 2.05 + t * (ALTAR_BASE_Y - 2.05);
}

export function getWalkableHeight(x: number, z: number): number {
  let y = getTerrainHeight(x, z);
  const bY = getBridgeDeckY(x, z);
  if (bY !== null) y = Math.max(y, bY);
  const sY = getStairDeckY(x, z);
  if (sY !== null) y = Math.max(y, sY);
  const pY = getBoardwalkDeckY(x, z);
  if (pY !== null) y = Math.max(y, pY);

  const monDist = Math.hypot(x - ALTAR_MONUMENT_X, z - ALTAR_MONUMENT_Z);
  if (monDist < 5.2 && monDist > 2.0) {
    y = Math.max(y, ALTAR_BASE_Y + 0.22);
  }
  return y;
}

function getSolidCircles(): ReadonlyArray<{ x: number; z: number; r: number }> {
  const solids: Array<{ x: number; z: number; r: number }> = [
    // Northern Sanctuary Crystal Monument backdrop
    { x: ALTAR_MONUMENT_X, z: ALTAR_MONUMENT_Z, r: 2.3 },
    // East Knoll Windmill / Citadel / Obelisk collider
    { x: LANDMARK_X, z: LANDMARK_Z, r: 3.65 },
    // Far West Lookout Watchtower base
    { x: WEST_TOWER_X, z: WEST_TOWER_Z, r: 3.1 },
    // South Village Cottages / Outpost Buildings (wide 12m central avenue remains open!)
    { x: VILLAGE_COTTAGE_L.x, z: VILLAGE_COTTAGE_L.z, r: 3.4 },
    { x: VILLAGE_COTTAGE_R.x, z: VILLAGE_COTTAGE_R.z, r: 3.4 },
    // Village center stone well
    { x: VILLAGE_CENTER_X, z: VILLAGE_CENTER_Z + 1.5, r: 1.2 },
    // Far East Crystal Gazebo center altar
    { x: EAST_GAZEBO_X, z: EAST_GAZEBO_Z, r: 1.25 },
  ];
  if (activeHasSafeCamp) {
    solids.push({ x: CAMP_CENTER_X, z: CAMP_CENTER_Z, r: 1.35 }); // Warm campfire pit
  }
  // Northern Sanctum Torii archway columns flanking top of stairs
  for (const side of [-1, 1]) {
    solids.push({ x: STAIR_CENTER_X + side * 5.0, z: STAIR_Z_TOP - 0.6, r: 0.78 });
    for (const lz of [STAIR_Z_BOTTOM + 0.2, (STAIR_Z_BOTTOM + STAIR_Z_TOP) * 0.5, STAIR_Z_TOP - 0.2]) {
      solids.push({ x: STAIR_CENTER_X + side * 4.55, z: lz, r: 0.56 });
    }
  }
  // Wide Sanctuary Perimeter Columns at radius 16.2m around Arena center
  for (const a of [-2.4, -1.75, -1.05, 1.05, 1.75, 2.4]) {
    solids.push({
      x: ALTAR_X + Math.sin(a) * 16.2,
      z: ALTAR_Z + Math.cos(a) * 16.2,
      r: 0.78,
    });
  }
  return solids;
}

export function isPositionWalkable(x: number, z: number, radius = 0.45): boolean {
  if (Math.abs(x) > WALK_BOUND || z < -WALK_BOUND || z > WALK_BOUND) return false;

  const onBridge =
    Math.abs(x - BRIDGE_CENTER_X) <= BRIDGE_HALF_WIDTH - radius * 0.55 &&
    z >= BRIDGE_Z_START - 0.35 &&
    z <= BRIDGE_Z_END + 0.35;
  const stepBounds = getSteppingStoneBounds();
  const onSteppingStones =
    Math.abs(x - stepBounds.x) <= stepBounds.halfW &&
    z >= stepBounds.zStart - 0.4 &&
    z <= stepBounds.zEnd + 0.4;
  const westBounds = getWestCrossingBounds();
  const onWestCrossing =
    Math.abs(x - westBounds.x) <= westBounds.halfW &&
    z >= westBounds.zStart - 0.4 &&
    z <= westBounds.zEnd + 0.4;
  const onBoardwalk = getBoardwalkDeckY(x, z) !== null;

  if (!onBridge && !onSteppingStones && !onWestCrossing && !onBoardwalk && getRiverSignedDist(x, z) < -0.15) {
    return false;
  }

  // Keep actors from clipping into the carved staircase side balustrades
  const stairEdgeAbs = Math.abs(x - STAIR_CENTER_X);
  if (
    z <= STAIR_Z_BOTTOM + 0.25 &&
    z >= STAIR_Z_TOP - 0.35 &&
    stairEdgeAbs > 4.0 &&
    stairEdgeAbs < 5.05
  ) {
    return false;
  }

  const onStairs =
    Math.abs(x - STAIR_CENTER_X) <= STAIR_HALF_WIDTH - radius * 0.5 &&
    z <= STAIR_Z_BOTTOM + 0.45 &&
    z >= STAIR_Z_TOP - 0.45;
  const onSouthRamp =
    z >= 7.5 && z <= 15.2 && Math.abs(x - BRIDGE_CENTER_X) <= 4.8;
  const onEastRamp =
    z >= 7.8 && z <= Math.max(16.5, stepBounds.zStart + 0.7) && Math.abs(x - STEPPING_STONES_X) <= 4.2;
  const onWestRamp =
    z >= 7.5 && z <= Math.max(16.5, westBounds.zStart + 0.7) && Math.abs(x - WEST_CROSSING_X) <= 4.4;

  if (!onBridge && !onStairs && !onSouthRamp && !onEastRamp && !onWestRamp && !onBoardwalk && !onSteppingStones && !onWestCrossing) {
    const [, ny] = getTerrainNormal(x, z);
    if (ny < 0.7) return false;
  }

  const solids = getSolidCircles();
  for (const c of solids) {
    if (Math.hypot(x - c.x, z - c.z) < c.r + radius * 0.5) {
      return false;
    }
  }
  return true;
}

export function snapToWalkable(
  x: number,
  z: number,
  radius = 0.55,
  maxDist = 12,
): { x: number; z: number } {
  const cx = clamp(x, -WALK_BOUND, WALK_BOUND);
  const cz = clamp(z, -WALK_BOUND, WALK_BOUND);
  if (isPositionWalkable(cx, cz, radius)) return { x: cx, z: cz };
  for (let r = 1.0; r <= maxDist; r += 1.0) {
    const segs = Math.max(12, Math.round(r * 6));
    let bestX = cx;
    let bestZ = cz;
    let found = false;
    let bestScore = Infinity;
    for (let i = 0; i < segs; i++) {
      const a = (i / segs) * Math.PI * 2;
      const tx = clamp(cx + Math.cos(a) * r, -WALK_BOUND, WALK_BOUND);
      const tz = clamp(cz + Math.sin(a) * r, -WALK_BOUND, WALK_BOUND);
      if (!isPositionWalkable(tx, tz, radius)) continue;
      const d = Math.hypot(tx - cx, tz - cz);
      if (d < bestScore) {
        bestScore = d;
        bestX = tx;
        bestZ = tz;
        found = true;
      }
    }
    if (found) return { x: bestX, z: bestZ };
  }
  return { x: cx, z: cz };
}

const SLIDE_ANGLES = [0.55, -0.55, 1.05, -1.05, 1.48, -1.48];

export function resolveWalkableMove(
  x0: number,
  z0: number,
  x1: number,
  z1: number,
  radius = 0.45,
): { x: number; z: number; y: number } {
  let rx = clamp(x1, -WALK_BOUND, WALK_BOUND);
  let rz = clamp(z1, -WALK_BOUND, WALK_BOUND);

  if (!isPositionWalkable(rx, rz, radius)) {
    const dx = rx - x0;
    const dz = rz - z0;
    const stepLen = Math.hypot(dx, dz);
    let slid = false;

    // 1. Try smooth angled wall-slide projections along curved banks/cliffs/columns
    if (stepLen > 0.0005) {
      const baseAng = Math.atan2(dz, dx);
      for (let i = 0; i < SLIDE_ANGLES.length; i++) {
        const a = baseAng + SLIDE_ANGLES[i];
        const proj = stepLen * Math.max(0.35, Math.cos(SLIDE_ANGLES[i]));
        const tx = clamp(x0 + Math.cos(a) * proj, -WALK_BOUND, WALK_BOUND);
        const tz = clamp(z0 + Math.sin(a) * proj, -WALK_BOUND, WALK_BOUND);
        if (isPositionWalkable(tx, tz, radius)) {
          rx = tx;
          rz = tz;
          slid = true;
          break;
        }
      }
    }

    // 2. Axis-aligned fallback
    if (!slid) {
      if (isPositionWalkable(rx, z0, radius)) {
        rz = z0;
      } else if (isPositionWalkable(x0, rz, radius)) {
        rx = x0;
      } else {
        rx = x0;
        rz = z0;
      }
    }
  }

  const solids = getSolidCircles();
  for (const c of solids) {
    const dx = rx - c.x;
    const dz = rz - c.z;
    const minDist = c.r + radius * 0.5;
    const dist = Math.hypot(dx, dz);
    if (dist < minDist) {
      const nx = dist > 0.001 ? dx / dist : 0;
      const nz = dist > 0.001 ? dz / dist : 1;
      const px = clamp(c.x + nx * minDist, -WALK_BOUND, WALK_BOUND);
      const pz = clamp(c.z + nz * minDist, -WALK_BOUND, WALK_BOUND);
      if (isPositionWalkable(px, pz, radius * 0.6)) {
        rx = px;
        rz = pz;
      }
    }
  }

  return { x: rx, z: rz, y: getWalkableHeight(rx, rz) };
}
