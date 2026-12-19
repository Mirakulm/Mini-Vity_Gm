import {
  getTerrainZoneKey,
  isPositionWalkable,
} from './TerrainHeightmap';

const CELL = 2.0; // Hits exact centerlines: x = -52 (west crossing), -10 (bridge), 0 (stairs), 24 (stepping stones)
const MIN_COORD = -98.0;
const GRID_N = 99;
const GRID_SIZE = GRID_N * GRID_N;
const SQRT2 = Math.SQRT2;
const WALL_CLEARANCE_PENALTY = 0.18;
const MAX_SNAP_RADIUS = 4;

const DIRS: ReadonlyArray<readonly [number, number, number]> = [
  [1, 0, 1],
  [-1, 0, 1],
  [0, 1, 1],
  [0, -1, 1],
  [1, 1, SQRT2],
  [1, -1, SQRT2],
  [-1, 1, SQRT2],
  [-1, -1, SQRT2],
];

export interface Waypoint {
  x: number;
  z: number;
}

export interface AutoPathResult {
  x: number;
  z: number;
  reachable: boolean;
}

function toGrid(v: number): number {
  const g = Math.round((v - MIN_COORD) / CELL);
  return g < 0 ? 0 : g >= GRID_N ? GRID_N - 1 : g;
}

function toWorld(g: number): number {
  return MIN_COORD + g * CELL;
}

export function isSegmentWalkable(
  x0: number,
  z0: number,
  x1: number,
  z1: number,
  radius = 0.5,
): boolean {
  const dx = x1 - x0;
  const dz = z1 - z0;
  const dist = Math.hypot(dx, dz);
  if (dist < 0.05) return isPositionWalkable(x1, z1, radius);
  const steps = Math.max(2, Math.ceil(dist / 0.45));
  for (let i = 1; i <= steps; i++) {
    const t = i / steps;
    if (!isPositionWalkable(x0 + dx * t, z0 + dz * t, radius)) return false;
  }
  return true;
}

/**
 * Lightweight cached 8-directional A* pathfinder on a 2m terrain walkability grid
 * with diagonal corner-cut prevention, subtle center-lane bias, and LOS string-pulling.
 * Zero per-frame cost when the hero has direct line-of-sight to the target.
 */
export class AutoPathfinder {
  private bakedZoneKey = '';
  private readonly walkable = new Uint8Array(GRID_SIZE);
  private readonly clearancePenalty = new Float32Array(GRID_SIZE);

  // Reusable A* scratch buffers
  private readonly gScore = new Float32Array(GRID_SIZE);
  private readonly fScore = new Float32Array(GRID_SIZE);
  private readonly parent = new Int32Array(GRID_SIZE);
  private readonly state = new Uint8Array(GRID_SIZE); // 0=unvisited, 1=open, 2=closed
  private readonly heapIdx = new Int32Array(GRID_SIZE);
  private readonly heapPos = new Int32Array(GRID_SIZE);
  private heapLen = 0;

  // Cached smoothed path
  private cachedZoneKey = '';
  private cachedGoalX = 0;
  private cachedGoalZ = 0;
  private cachedValidUntil = 0;
  private cachedWaypoints: Waypoint[] = [];
  private cachedWpIndex = 0;
  private cachedReachable = true;

  public invalidate(): void {
    this.cachedZoneKey = '';
    this.cachedWaypoints.length = 0;
    this.cachedWpIndex = 0;
    this.cachedValidUntil = 0;
    this.cachedReachable = true;
  }

  private ensureGrid(): string {
    const key = getTerrainZoneKey();
    if (key === this.bakedZoneKey) return key;

    this.bakedZoneKey = key;
    this.invalidate();

    for (let gz = 0; gz < GRID_N; gz++) {
      const wz = toWorld(gz);
      for (let gx = 0; gx < GRID_N; gx++) {
        const wx = toWorld(gx);
        this.walkable[gz * GRID_N + gx] = isPositionWalkable(wx, wz, 0.5) ? 1 : 0;
      }
    }

    // Subtle preference for bridge/stepping-stone/stair centerlines & away from bank corners
    for (let gz = 0; gz < GRID_N; gz++) {
      for (let gx = 0; gx < GRID_N; gx++) {
        const idx = gz * GRID_N + gx;
        if (!this.walkable[idx]) {
          this.clearancePenalty[idx] = 0;
          continue;
        }
        let blockedAdj = 0;
        if (gx === 0 || !this.walkable[idx - 1]) blockedAdj++;
        if (gx === GRID_N - 1 || !this.walkable[idx + 1]) blockedAdj++;
        if (gz === 0 || !this.walkable[idx - GRID_N]) blockedAdj++;
        if (gz === GRID_N - 1 || !this.walkable[idx + GRID_N]) blockedAdj++;
        this.clearancePenalty[idx] = blockedAdj * WALL_CLEARANCE_PENALTY;
      }
    }

    return key;
  }

  private snapToWalkable(wx: number, wz: number): number {
    const cx = toGrid(wx);
    const cz = toGrid(wz);
    const centerIdx = cz * GRID_N + cx;
    if (this.walkable[centerIdx]) return centerIdx;

    let bestIdx = -1;
    let bestDistSq = Infinity;
    for (let r = 1; r <= MAX_SNAP_RADIUS; r++) {
      for (let dz = -r; dz <= r; dz++) {
        const gz = cz + dz;
        if (gz < 0 || gz >= GRID_N) continue;
        for (let dx = -r; dx <= r; dx++) {
          if (Math.abs(dx) !== r && Math.abs(dz) !== r) continue;
          const gx = cx + dx;
          if (gx < 0 || gx >= GRID_N) continue;
          const idx = gz * GRID_N + gx;
          if (!this.walkable[idx]) continue;
          const dSq = (toWorld(gx) - wx) ** 2 + (toWorld(gz) - wz) ** 2;
          if (dSq < bestDistSq) {
            bestDistSq = dSq;
            bestIdx = idx;
          }
        }
      }
      if (bestIdx >= 0) return bestIdx;
    }
    return -1;
  }

  private heapPush(node: number): void {
    let i = this.heapLen++;
    this.heapIdx[i] = node;
    this.heapPos[node] = i;
    this.siftUp(i);
  }

  private heapPop(): number {
    const top = this.heapIdx[0];
    this.heapPos[top] = -1;
    this.heapLen--;
    if (this.heapLen > 0) {
      const last = this.heapIdx[this.heapLen];
      this.heapIdx[0] = last;
      this.heapPos[last] = 0;
      this.siftDown(0);
    }
    return top;
  }

  private siftUp(i: number): void {
    const f = this.fScore;
    const node = this.heapIdx[i];
    const score = f[node];
    while (i > 0) {
      const p = (i - 1) >> 1;
      const pNode = this.heapIdx[p];
      if (f[pNode] <= score) break;
      this.heapIdx[i] = pNode;
      this.heapPos[pNode] = i;
      i = p;
    }
    this.heapIdx[i] = node;
    this.heapPos[node] = i;
  }

  private siftDown(i: number): void {
    const f = this.fScore;
    const n = this.heapLen;
    const node = this.heapIdx[i];
    const score = f[node];
    while (true) {
      let child = (i << 1) + 1;
      if (child >= n) break;
      const right = child + 1;
      if (right < n && f[this.heapIdx[right]] < f[this.heapIdx[child]]) {
        child = right;
      }
      const cNode = this.heapIdx[child];
      if (f[cNode] >= score) break;
      this.heapIdx[i] = cNode;
      this.heapPos[cNode] = i;
      i = child;
    }
    this.heapIdx[i] = node;
    this.heapPos[node] = i;
  }

  private runAStar(startIdx: number, goalIdx: number): Waypoint[] | null {
    if (startIdx < 0 || goalIdx < 0) return null;
    if (startIdx === goalIdx) {
      const gx = goalIdx % GRID_N;
      const gz = (goalIdx - gx) / GRID_N;
      return [{ x: toWorld(gx), z: toWorld(gz) }];
    }

    this.state.fill(0);
    this.parent.fill(-1);
    this.heapPos.fill(-1);
    this.heapLen = 0;

    const goalX = goalIdx % GRID_N;
    const goalZ = (goalIdx - goalX) / GRID_N;
    const heuristic = (gx: number, gz: number): number => {
      const adx = Math.abs(gx - goalX);
      const adz = Math.abs(gz - goalZ);
      return adx > adz ? adx + (SQRT2 - 1) * adz : adz + (SQRT2 - 1) * adx;
    };

    this.gScore[startIdx] = 0;
    const sx = startIdx % GRID_N;
    const sz = (startIdx - sx) / GRID_N;
    this.fScore[startIdx] = heuristic(sx, sz);
    this.state[startIdx] = 1;
    this.heapPush(startIdx);

    while (this.heapLen > 0) {
      const cur = this.heapPop();
      if (cur === goalIdx) {
        const raw: Waypoint[] = [];
        let trace = goalIdx;
        while (trace !== -1) {
          const tx = trace % GRID_N;
          const tz = (trace - tx) / GRID_N;
          raw.push({ x: toWorld(tx), z: toWorld(tz) });
          trace = this.parent[trace];
        }
        raw.reverse();
        return raw;
      }

      this.state[cur] = 2;
      const cx = cur % GRID_N;
      const cz = (cur - cx) / GRID_N;
      const curG = this.gScore[cur];

      for (let d = 0; d < 8; d++) {
        const [dx, dz, stepCost] = DIRS[d];
        const nx = cx + dx;
        const nz = cz + dz;
        if (nx < 0 || nx >= GRID_N || nz < 0 || nz >= GRID_N) continue;
        const nIdx = nz * GRID_N + nx;
        if (!this.walkable[nIdx] || this.state[nIdx] === 2) continue;
        // Prevent diagonal corner cutting through river banks, cliffs, or pillars
        if (dx !== 0 && dz !== 0) {
          if (!this.walkable[cz * GRID_N + nx] || !this.walkable[nz * GRID_N + cx]) continue;
        }

        const tentativeG = curG + stepCost + this.clearancePenalty[nIdx];
        if (this.state[nIdx] === 0 || tentativeG < this.gScore[nIdx]) {
          this.parent[nIdx] = cur;
          this.gScore[nIdx] = tentativeG;
          this.fScore[nIdx] = tentativeG + heuristic(nx, nz);
          if (this.state[nIdx] === 0) {
            this.state[nIdx] = 1;
            this.heapPush(nIdx);
          } else {
            this.siftUp(this.heapPos[nIdx]);
          }
        }
      }
    }

    return null;
  }

  private smoothPath(sx: number, sz: number, raw: Waypoint[]): Waypoint[] {
    if (raw.length <= 2) return raw;
    const out: Waypoint[] = [];
    let curX = sx;
    let curZ = sz;
    let i = 0;

    while (i < raw.length - 1) {
      let best = i + 1;
      // Greedily pick farthest waypoint with a clear walkable corridor
      for (let j = raw.length - 1; j > i + 1; j--) {
        if (isSegmentWalkable(curX, curZ, raw[j].x, raw[j].z, 0.5)) {
          best = j;
          break;
        }
      }
      out.push(raw[best]);
      curX = raw[best].x;
      curZ = raw[best].z;
      i = best;
    }

    return out;
  }

  public nextWaypoint(
    sx: number,
    sz: number,
    tx: number,
    tz: number,
    now: number,
    forceRecompute = false,
  ): AutoPathResult {
    const key = this.ensureGrid();

    // Fast path: direct clear line-of-sight (zero A* overhead in open combat)
    if (!forceRecompute && isSegmentWalkable(sx, sz, tx, tz, 0.5)) {
      this.cachedWaypoints.length = 0;
      this.cachedReachable = true;
      return { x: tx, z: tz, reachable: true };
    }

    const goalMoved = Math.hypot(tx - this.cachedGoalX, tz - this.cachedGoalZ);
    let needRecompute =
      forceRecompute ||
      this.cachedZoneKey !== key ||
      goalMoved > 2.5 ||
      now >= this.cachedValidUntil ||
      this.cachedWaypoints.length === 0;

    if (!needRecompute && this.cachedReachable) {
      const wp = this.cachedWaypoints[this.cachedWpIndex];
      if (!wp || Math.hypot(wp.x - sx, wp.z - sz) > 8.5) {
        needRecompute = true;
      }
    }

    if (needRecompute) {
      this.cachedZoneKey = key;
      this.cachedGoalX = tx;
      this.cachedGoalZ = tz;
      this.cachedValidUntil = now + 0.65;
      this.cachedWpIndex = 0;

      const startIdx = this.snapToWalkable(sx, sz);
      const goalIdx = this.snapToWalkable(tx, tz);
      const raw = this.runAStar(startIdx, goalIdx);

      if (!raw) {
        this.cachedWaypoints.length = 0;
        this.cachedReachable = false;
        return { x: tx, z: tz, reachable: false };
      }

      if (isPositionWalkable(tx, tz, 0.45)) {
        raw[raw.length - 1] = { x: tx, z: tz };
      }
      this.cachedWaypoints = this.smoothPath(sx, sz, raw);
      this.cachedReachable = true;
    }

    if (!this.cachedReachable) {
      return { x: tx, z: tz, reachable: false };
    }

    // Advance along cached waypoints & opportunistically skip ahead when LOS opens
    while (this.cachedWpIndex < this.cachedWaypoints.length - 1) {
      const cur = this.cachedWaypoints[this.cachedWpIndex];
      const next = this.cachedWaypoints[this.cachedWpIndex + 1];
      const nearCur = Math.hypot(cur.x - sx, cur.z - sz) < 1.35;
      const canSkip = isSegmentWalkable(sx, sz, next.x, next.z, 0.5);
      if (nearCur || canSkip) {
        this.cachedWpIndex++;
      } else {
        break;
      }
    }

    const wp = this.cachedWaypoints[this.cachedWpIndex] ?? { x: tx, z: tz };
    return { x: wp.x, z: wp.z, reachable: true };
  }
}
