import type { ZoneId } from '../types';

export const WORLD_HALF = 46;
export const WATER_Y = -0.36;

export const BRIDGE_CENTER_X = -2.0;
export const BRIDGE_HALF_WIDTH = 2.35;
export const BRIDGE_Z_START = 10.4;
export const BRIDGE_Z_END = 25.4;

export const PLAZA_CENTER_X = 2.45;
export const PLAZA_CENTER_Z = -1.5;
export const PLAZA_RADIUS = 5.4;

export const STAIR_CENTER_X = -1.5;
export const STAIR_HALF_WIDTH = 2.65;
export const STAIR_Z_BOTTOM = -12.2;
export const STAIR_Z_TOP = -20.6;
export const STAIR_STEPS = 14;

export const ALTAR_X = -1.5;
export const ALTAR_Z = -27.5;
export const ALTAR_BASE_Y = 5.25;

// Emerald Lake timber-stone boardwalk piers extending out over West & East shallow lagoons
export const WEST_PIER = { xMin: -13.6, xMax: -3.0, zCenter: -3.5, halfW: 1.75, deckY: 2.08 };
export const EAST_PIER = { xMin: 6.8, xMax: 14.2, zCenter: 1.5, halfW: 1.75, deckY: 2.08 };

let activeTerrainZone: ZoneId = 'southwind';

export function getActiveTerrainZone(): ZoneId {
  return activeTerrainZone;
}

export function setActiveTerrainZone(zoneId: ZoneId): void {
  activeTerrainZone = zoneId;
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
  return 17.2 + 2.4 * Math.sin(x * 0.075) + 0.75 * Math.cos(x * 0.15);
}

export function riverHalfWidth(x: number): number {
  const base = activeTerrainZone === 'emerald_lake' ? 6.4 : 4.9;
  return base + 0.75 * Math.sin(x * 0.11 + 0.7);
}

export function roadCenterX(z: number): number {
  if (z >= 9.0) return BRIDGE_CENTER_X;
  if (z <= -12.0) return STAIR_CENTER_X;
  const u = clamp((9.0 - z) / 21.0, 0, 1);
  const s = Math.sin(u * Math.PI);
  return BRIDGE_CENTER_X + 0.5 * smoothstep(9.0, -12.0, z) + 4.2 * s * s;
}

export function roadDistance(x: number, z: number): number {
  const rx = roadCenterX(z);
  const dx = Math.abs(x - rx);
  const dzPlaza = Math.hypot(x - PLAZA_CENTER_X, z - PLAZA_CENTER_Z);
  const dzAltar = Math.hypot(x - ALTAR_X, z - ALTAR_Z);
  if (dzPlaza < PLAZA_RADIUS + 0.9) {
    return Math.min(dx, Math.max(0, dzPlaza - PLAZA_RADIUS + 1.5));
  }
  if (dzAltar < 7.8) {
    return Math.min(dx, Math.max(0, dzAltar - 6.6 + 1.5));
  }
  return dx;
}

/** Signed distance to any water/lava basin (< 0 means inside water/lava basin) */
export function getRiverSignedDist(x: number, z: number): number {
  let d = Math.abs(z - riverCenterZ(x)) - riverHalfWidth(x);

  if (activeTerrainZone === 'emerald_lake') {
    // Two expansive crystal-clear shallow lagoons flanking Blossom Plaza!
    const dWestLagoon = Math.hypot((x + 11.8) * 0.82, (z + 3.2) * 0.92) - 6.6;
    const dEastLagoon = Math.hypot((x - 13.8) * 0.85, (z - 1.8) * 0.95) - 5.8;
    d = Math.min(d, dWestLagoon, dEastLagoon);
  } else if (activeTerrainZone === 'flame_canyon') {
    // Glowing molten magma trenches curving along the outer canyon walls!
    const dWestLava = Math.hypot((x + 15.2) * 1.15, (z + 3.5) * 0.52) - 3.6;
    const dEastLava = Math.hypot((x - 15.6) * 1.15, (z + 6.5) * 0.55) - 3.4;
    d = Math.min(d, dWestLava, dEastLava);
  }

  return d;
}

export function getBoardwalkDeckY(x: number, z: number): number | null {
  if (activeTerrainZone !== 'emerald_lake') return null;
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
  // 1. South-to-Mid Terrace Step (Lower Y = 0.58 -> Mid Y = 2.05)
  const rDist = Math.abs(x - roadCenterX(z));
  const southCorridor = 1.0 - smoothstep(2.4, 6.2, rDist);
  const southRamp = smoothstep(10.8, 5.2, z);
  const southCliff = smoothstep(9.0, 6.6, z);
  const tMid = mix(southCliff, southRamp, southCorridor);

  // 2. Mid-to-Upper Sanctuary Cliff & Stair Ramp (Mid Y = 2.05 -> Upper Y = 5.25)
  const stairDist = Math.abs(x - STAIR_CENTER_X);
  const stairCorridor = 1.0 - smoothstep(2.6, 6.0, stairDist);
  const stairRamp = smoothstep(STAIR_Z_BOTTOM, STAIR_Z_TOP, z);
  const upperCliff = smoothstep(-14.6, -18.0, z);
  const tUpper = mix(upperCliff, stairRamp, stairCorridor);

  let y = 0.58 + tMid * (2.05 - 0.58) + tUpper * (ALTAR_BASE_Y - 2.05);

  // 3. Zone-specific topography Outside Walkways & Plazas
  const roadFlatten = smoothstep(1.9, 5.4, roadDistance(x, z));
  const altarFlatten = smoothstep(7.2, 13.5, Math.hypot(x - ALTAR_X, z - ALTAR_Z));

  if (activeTerrainZone === 'flame_canyon') {
    // Dramatic warm canyon mesas & rocky ridges
    const eastForgeMesa =
      1.65 * Math.exp(-((x - 18.5) ** 2 + (z + 2.5) ** 2) / 48.0) * smoothstep(24.0, 12.0, z);
    const westMesa = 1.85 * Math.exp(-((x + 22.0) ** 2 + (z - 3.5) ** 2) / 52.0);
    const canyonWaves =
      (0.54 * Math.sin(x * 0.16 + 0.6) * Math.cos(z * 0.15) +
        0.26 * Math.cos(x * 0.31 + z * 0.24)) *
      roadFlatten *
      altarFlatten;
    y += eastForgeMesa + westMesa + canyonWaves;
  } else if (activeTerrainZone === 'thunder_altar') {
    // Flatter, monumental royal battle arena plateau in the center
    const arenaFlat = smoothstep(8.5, 15.0, Math.hypot(x - 0.5, z + 2.5));
    const obeliskKnoll =
      0.95 * Math.exp(-((x - 18.5) ** 2 + (z + 2.5) ** 2) / 54.0) * smoothstep(24.0, 12.0, z);
    const roll = 0.22 * Math.sin(x * 0.14) * Math.cos(z * 0.14) * roadFlatten * altarFlatten * arenaFlat;
    y += obeliskKnoll + roll;
  } else if (activeTerrainZone === 'emerald_lake') {
    // Gentle coral islands & crystal banks
    const crystalKnoll =
      0.9 * Math.exp(-((x - 20.5) ** 2 + (z + 6.5) ** 2) / 46.0) * smoothstep(24.0, 12.0, z);
    const roll =
      0.24 * Math.sin(x * 0.15 + 0.3) * Math.cos(z * 0.14) * roadFlatten * altarFlatten;
    y += crystalKnoll + roll;
  } else {
    const windmillKnoll =
      1.15 * Math.exp(-((x - 18.5) ** 2 + (z + 2.5) ** 2) / 56.0) * smoothstep(24.0, 12.0, z);
    const westKnoll = 0.85 * Math.exp(-((x + 19.5) ** 2 + (z + 1.0) ** 2) / 62.0);
    const gentleRoll =
      (0.32 * Math.sin(x * 0.14 + 0.4) * Math.cos(z * 0.13) +
        0.18 * Math.sin(x * 0.27 - z * 0.21)) *
      roadFlatten *
      altarFlatten;
    y += windmillKnoll + westKnoll + gentleRoll;
  }

  // 4. Outer valley scenic framing ridges
  const rimScale = activeTerrainZone === 'flame_canyon' ? 1.42 : 1.0;
  const rimX = smoothstep(26.0, 44.0, Math.abs(x)) * smoothstep(26.0, 8.0, z);
  const rimZ = smoothstep(-32.5, -45.5, z);
  y += (rimX * (3.6 + 1.2 * Math.sin(z * 0.18)) + rimZ * (4.4 + 1.3 * Math.cos(x * 0.2))) * rimScale;

  // 5. Carve continuous creek / shallow lagoons / molten lava trenches
  const rEdge = getRiverSignedDist(x, z);
  const riverCut = 1.0 - smoothstep(-1.4, 2.4, rEdge);
  const floorBase = activeTerrainZone === 'emerald_lake' ? -0.98 : -1.15;
  const depthBoost = clamp(-rEdge / 5.2, 0, 1) * 0.82;
  const basinFloorY = floorBase - depthBoost;
  y = mix(y, Math.min(y, basinFloorY), riverCut);

  return y;
}

export function getTerrainNormal(x: number, z: number): [number, number, number] {
  const e = 0.28;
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
  return 0.62 + arch * 0.84;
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

  const altarDist = Math.hypot(x - ALTAR_X, z - ALTAR_Z);
  if (altarDist < 4.8 && altarDist > 2.0) {
    y = Math.max(y, ALTAR_BASE_Y + 0.22);
  }
  return y;
}

function getSolidCirclesForZone(zoneId: ZoneId): ReadonlyArray<{ x: number; z: number; r: number }> {
  const base: Array<{ x: number; z: number; r: number }> = [
    { x: ALTAR_X, z: ALTAR_Z, r: 2.1 },
    ...[-2.55, -2.0, -1.35, 1.35, 2.0, 2.55].map((a) => ({
      x: ALTAR_X + Math.sin(a) * 6.9,
      z: ALTAR_Z + Math.cos(a) * 6.9,
      r: 0.72,
    })),
  ];
  if (zoneId !== 'emerald_lake') {
    // East Knoll Windmill / Flame Forge / Storm Obelisk tower collider
    base.push({ x: 18.5, z: -2.5, r: 3.45 });
  }
  return base;
}

export function isPositionWalkable(x: number, z: number, radius = 0.45): boolean {
  if (Math.abs(x) > 33.0 || z < -33.5 || z > 33.0) return false;

  const onBridge =
    Math.abs(x - BRIDGE_CENTER_X) <= BRIDGE_HALF_WIDTH - radius * 0.65 &&
    z >= BRIDGE_Z_START - 0.35 &&
    z <= BRIDGE_Z_END + 0.35;
  const onSteppingStones =
    activeTerrainZone === 'southwind' &&
    Math.abs(x - 13.3) <= 1.25 &&
    z >= 11.8 &&
    z <= 22.2;
  const onBoardwalk = getBoardwalkDeckY(x, z) !== null;

  if (!onBridge && !onSteppingStones && !onBoardwalk && getRiverSignedDist(x, z) < -0.15) {
    return false;
  }

  const onStairs =
    Math.abs(x - STAIR_CENTER_X) <= STAIR_HALF_WIDTH - radius * 0.5 &&
    z <= STAIR_Z_BOTTOM + 0.45 &&
    z >= STAIR_Z_TOP - 0.45;
  const onSouthRamp =
    z >= 4.5 && z <= 11.2 && Math.abs(x - roadCenterX(z)) <= 3.6;

  if (!onBridge && !onStairs && !onSouthRamp && !onBoardwalk) {
    const [, ny] = getTerrainNormal(x, z);
    if (ny < 0.72) return false;
  }

  const solids = getSolidCirclesForZone(activeTerrainZone);
  for (const c of solids) {
    if (Math.hypot(x - c.x, z - c.z) < c.r + radius * 0.5) {
      return false;
    }
  }
  return true;
}

export function resolveWalkableMove(
  x0: number,
  z0: number,
  x1: number,
  z1: number,
  radius = 0.45,
): { x: number; z: number; y: number } {
  let rx = clamp(x1, -33.0, 33.0);
  let rz = clamp(z1, -33.5, 33.0);

  if (!isPositionWalkable(rx, rz, radius)) {
    if (isPositionWalkable(rx, z0, radius)) {
      rz = z0;
    } else if (isPositionWalkable(x0, rz, radius)) {
      rx = x0;
    } else {
      rx = x0;
      rz = z0;
    }
  }

  const solids = getSolidCirclesForZone(activeTerrainZone);
  for (const c of solids) {
    const dx = rx - c.x;
    const dz = rz - c.z;
    const minDist = c.r + radius * 0.5;
    const dist = Math.hypot(dx, dz);
    if (dist < minDist) {
      const nx = dist > 0.001 ? dx / dist : 0;
      const nz = dist > 0.001 ? dz / dist : 1;
      rx = c.x + nx * minDist;
      rz = c.z + nz * minDist;
    }
  }

  return { x: rx, z: rz, y: getWalkableHeight(rx, rz) };
}
