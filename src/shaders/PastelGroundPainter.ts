import * as THREE from 'three';
import {
  ALTAR_X,
  ALTAR_Z,
  PLAZA_CENTER_X,
  PLAZA_CENTER_Z,
  PLAZA_RADIUS,
  WATER_Y,
  WORLD_HALF,
  clamp,
  getRiverSignedDist,
  getTerrainHeight,
  getTerrainNormal,
  roadCenterX,
} from '../world/TerrainHeightmap';
import { ZONE_CONFIGS, type ZoneConfig } from '../world/ZoneConfigs';

function makeRng(seed: number): () => number {
  let s = seed | 0;
  return () => {
    s = (Math.imul(s, 1664525) + 1013904223) | 0;
    return (s >>> 0) / 4294967296;
  };
}

export function createTileableNoiseTexture(seed = 409, size = 256): THREE.DataTexture {
  const rng = makeRng(seed);
  const data = new Uint8Array(size * size * 4);
  const base = new Float32Array(size * size);
  for (let i = 0; i < base.length; i++) base[i] = rng();

  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const idx = y * size + x;
      const v0 = base[idx];
      const v1 = base[y * size + ((x + 1) % size)];
      const v2 = base[((y + 1) % size) * size + x];
      const v3 = base[((y + 1) % size) * size + ((x + 1) % size)];
      const c = Math.round((v0 * 0.52 + v1 * 0.16 + v2 * 0.16 + v3 * 0.16) * 255);
      const p = idx * 4;
      data[p] = c;
      data[p + 1] = Math.round(base[(idx * 7) % base.length] * 255);
      data[p + 2] = c;
      data[p + 3] = 255;
    }
  }

  const tex = new THREE.DataTexture(data, size, size, THREE.RGBAFormat);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.minFilter = THREE.LinearMipMapLinearFilter;
  tex.magFilter = THREE.LinearFilter;
  tex.generateMipmaps = true;
  tex.colorSpace = THREE.NoColorSpace;
  tex.needsUpdate = true;
  return tex;
}

export function createRiverDepthTexture(size = 256): THREE.DataTexture {
  const data = new Uint8Array(size * size * 4);
  const span = WORLD_HALF * 2;
  for (let py = 0; py < size; py++) {
    const z = (py / (size - 1)) * span - WORLD_HALF;
    for (let px = 0; px < size; px++) {
      const x = (px / (size - 1)) * span - WORLD_HALF;
      const h = getTerrainHeight(x, z);
      const depth = clamp((WATER_Y - h) / 1.75, 0, 1);
      const signedBank = -getRiverSignedDist(x, z);
      const pier1 = Math.hypot(x - -3.9, z - 14.3) - 1.05;
      const pier2 = Math.hypot(x - -0.1, z - 14.3) - 1.05;
      const pier3 = Math.hypot(x - -3.9, z - 21.5) - 1.05;
      const pier4 = Math.hypot(x - -0.1, z - 21.5) - 1.05;
      const minPier = Math.min(pier1, pier2, pier3, pier4);
      const edgeProx = clamp(Math.min(signedBank, minPier) / 2.2, 0, 1);

      const i = (py * size + px) * 4;
      data[i] = Math.round(depth * 255);
      data[i + 1] = Math.round(edgeProx * 255);
      data[i + 2] = h < WATER_Y + 0.12 ? 255 : 0;
      data[i + 3] = 255;
    }
  }
  const tex = new THREE.DataTexture(data, size, size, THREE.RGBAFormat);
  tex.wrapS = THREE.ClampToEdgeWrapping;
  tex.wrapT = THREE.ClampToEdgeWrapping;
  tex.minFilter = THREE.LinearFilter;
  tex.magFilter = THREE.LinearFilter;
  tex.colorSpace = THREE.NoColorSpace;
  tex.needsUpdate = true;
  return tex;
}

export function createZoneGroundTexture(
  zoneCfg: ZoneConfig = ZONE_CONFIGS.southwind,
  size = 1024,
): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;
  const rng = makeRng(202603 + zoneCfg.id.length * 7919);
  const rand = (a: number, b: number) => a + (b - a) * rng();
  const gPal = zoneCfg.ground;

  const span = WORLD_HALF * 2;
  const mToPx = size / span;

  // 1. Base zone terrain gradient
  const baseGrad = ctx.createLinearGradient(0, 0, 0, size);
  baseGrad.addColorStop(0, gPal.gradTop);
  baseGrad.addColorStop(0.48, gPal.gradMid);
  baseGrad.addColorStop(1, gPal.gradBot);
  ctx.fillStyle = baseGrad;
  ctx.fillRect(0, 0, size, size);

  ctx.save();
  ctx.scale(mToPx, mToPx);
  ctx.translate(WORLD_HALF, WORLD_HALF);

  const wash = (x: number, z: number, rx: number, rz: number, color: string, alpha: number) => {
    ctx.save();
    ctx.translate(x, z);
    ctx.scale(rx, rz);
    ctx.globalAlpha = alpha;
    const g = ctx.createRadialGradient(0, 0, 0.02, 0, 0, 1);
    g.addColorStop(0, color);
    g.addColorStop(0.65, color + 'aa');
    g.addColorStop(1, color + '00');
    ctx.fillStyle = g;
    ctx.fillRect(-1, -1, 2, 2);
    ctx.restore();
  };

  // 2. Watercolor terrain washes
  for (let i = 0; i < 360; i++) {
    wash(
      rand(-44, 44),
      rand(-44, 44),
      rand(2.2, 9.5),
      rand(1.8, 7.5),
      gPal.washes[i % gPal.washes.length],
      rand(0.20, 0.44),
    );
  }

  // 3. Cliff strata shading where slope is steep
  for (let gz = -44; gz <= 44; gz += 1.15) {
    for (let gx = -44; gx <= 44; gx += 1.15) {
      const [, ny] = getTerrainNormal(gx, gz);
      const h = getTerrainHeight(gx, gz);
      if (ny < 0.87 && h > 0.5) {
        const rockTint = ny < 0.72 ? gPal.cliffDark : gPal.cliffLight;
        wash(
          gx + rand(-0.3, 0.3),
          gz + rand(-0.3, 0.3),
          1.7,
          1.6,
          rockTint,
          clamp((0.89 - ny) * 3.1, 0.25, 0.9),
        );
      }
    }
  }

  // 4. Shoreline sand / lagoon coral / molten lava bank glow
  for (let gx = -44; gx <= 44; gx += 0.85) {
    for (let gz = -18; gz <= 28; gz += 0.85) {
      const rDist = getRiverSignedDist(gx, gz);
      if (rDist < 2.3) {
        const sandAlpha = clamp(1 - (rDist + 0.3) / 2.6, 0, 0.92);
        wash(gx, gz, 1.4, 1.3, rDist < -0.7 ? gPal.bankDeep : gPal.bankSand, sandAlpha * 0.8);
      }
    }
  }

  for (let i = 0; i < 340; i++) {
    const px = rand(-42, 42);
    const pz = rand(-14, 26);
    const rDist = getRiverSignedDist(px, pz);
    if (rDist > -2.2 && rDist < 1.9) {
      ctx.save();
      ctx.translate(px, pz);
      ctx.rotate(rand(0, Math.PI));
      ctx.fillStyle = gPal.pebbles[i % gPal.pebbles.length];
      ctx.globalAlpha = rand(0.45, 0.84);
      ctx.beginPath();
      ctx.ellipse(0, 0, rand(0.12, 0.34), rand(0.08, 0.22), 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }
  }

  // 5. Hand-painted flagstones along Road, Plaza & Sanctuary
  const drawFlagstone = (x: number, z: number, w: number, h: number, angle: number, alpha: number) => {
    const hw = w * 0.5;
    const hh = h * 0.5;
    ctx.save();
    ctx.translate(x, z);
    ctx.rotate(angle);
    ctx.globalAlpha = alpha;
    ctx.fillStyle =
      rng() < 0.52 ? gPal.tileColors[0] : rng() < 0.68 ? gPal.tileColors[1] : gPal.tileColors[2];
    ctx.strokeStyle = gPal.tileStroke;
    ctx.lineWidth = 0.055;
    ctx.beginPath();
    ctx.moveTo(-hw + rand(0.02, 0.14), -hh);
    ctx.lineTo(hw - rand(0.02, 0.12), -hh);
    ctx.lineTo(hw, -hh + rand(0.02, 0.14));
    ctx.lineTo(hw, hh - rand(0.02, 0.12));
    ctx.lineTo(hw - rand(0.02, 0.14), hh);
    ctx.lineTo(-hw + rand(0.02, 0.12), hh);
    ctx.lineTo(-hw, hh - rand(0.02, 0.14));
    ctx.lineTo(-hw, -hh + rand(0.02, 0.12));
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    ctx.globalAlpha = 0.36 * alpha;
    ctx.strokeStyle = zoneCfg.id === 'flame_canyon' ? '#ffb066' : '#ffffff';
    ctx.lineWidth = 0.045;
    ctx.beginPath();
    ctx.moveTo(-hw + 0.08, -hh + 0.06);
    ctx.lineTo(hw - 0.1, -hh + 0.06);
    ctx.stroke();
    ctx.restore();
  };

  for (let z = -34; z <= 36; z += 0.75) {
    if (z > 10.6 && z < 25.0) continue;
    const rx = roadCenterX(z);
    wash(rx, z, 3.0, 1.5, gPal.roadBed, 0.55);
  }
  wash(PLAZA_CENTER_X, PLAZA_CENTER_Z, PLAZA_RADIUS + 1.6, PLAZA_RADIUS + 1.6, gPal.roadBed, 0.78);
  wash(ALTAR_X, ALTAR_Z, 8.6, 8.6, gPal.roadBed, 0.85);

  for (let z = -34; z <= 35; z += 0.92) {
    if (z > 10.3 && z < 25.5) continue;
    if (z > -20.7 && z < -12.1) continue;
    const cx = roadCenterX(z);
    const nx = roadCenterX(z - 0.5);
    const pathAngle = Math.atan2(nx - cx, -0.5);
    for (const cOff of [-1.1, 0, 1.1]) {
      if (Math.abs(cOff) > 0.8 && rng() < 0.15) continue;
      drawFlagstone(
        cx + cOff + rand(-0.1, 0.1) + (Math.round(z) % 2) * 0.18,
        z + rand(-0.08, 0.08),
        rand(0.95, 1.28),
        rand(0.72, 0.9),
        pathAngle + rand(-0.06, 0.06),
        rand(0.80, 0.96),
      );
    }
  }

  const paveDisc = (cx: number, cz: number, radius: number, rings: number) => {
    for (let r = 1; r <= rings; r++) {
      const rr = (r / rings) * radius;
      const n = Math.max(8, Math.round((2 * Math.PI * rr) / 1.15));
      for (let i = 0; i < n; i++) {
        const a = (i / n) * Math.PI * 2 + (r % 2) * 0.12;
        drawFlagstone(
          cx + Math.cos(a) * rr,
          cz + Math.sin(a) * rr,
          1.12,
          0.86,
          -a + rand(-0.04, 0.04),
          0.9,
        );
      }
    }
  };
  const plazaRad = zoneCfg.id === 'thunder_altar' ? PLAZA_RADIUS + 2.2 : PLAZA_RADIUS - 0.4;
  paveDisc(PLAZA_CENTER_X, PLAZA_CENTER_Z, plazaRad, zoneCfg.id === 'thunder_altar' ? 7 : 5);
  paveDisc(ALTAR_X, ALTAR_Z, 7.2, 6);

  // Inlaid magic compass seals on Plaza, Altar, and Warp Portal pads
  const drawCompassSeal = (cx: number, cz: number, rad: number, colA: string, colB: string) => {
    ctx.save();
    ctx.translate(cx, cz);
    ctx.strokeStyle = colA;
    ctx.globalAlpha = 0.72;
    for (const [r, lw] of [
      [rad, 0.13],
      [rad * 0.86, 0.055],
      [rad * 0.66, 0.095],
      [rad * 0.38, 0.065],
    ] as const) {
      ctx.beginPath();
      ctx.arc(0, 0, r, 0, Math.PI * 2);
      ctx.lineWidth = lw;
      ctx.stroke();
    }
    ctx.strokeStyle = colB;
    ctx.lineWidth = 0.07;
    for (let i = 0; i < 8; i++) {
      ctx.rotate(Math.PI / 4);
      ctx.beginPath();
      ctx.moveTo(0, rad * 0.42);
      ctx.lineTo(-0.22, rad * 0.64);
      ctx.lineTo(0, rad * 0.85);
      ctx.lineTo(0.22, rad * 0.64);
      ctx.closePath();
      ctx.stroke();
    }
    ctx.restore();
  };

  drawCompassSeal(
    PLAZA_CENTER_X,
    PLAZA_CENTER_Z,
    zoneCfg.id === 'thunder_altar' ? 5.2 : 3.6,
    gPal.sealPrimary,
    gPal.sealSecondary,
  );
  drawCompassSeal(ALTAR_X, ALTAR_Z, 5.2, gPal.sealPrimary, gPal.sealSecondary);
  for (const portal of zoneCfg.portals) {
    drawCompassSeal(portal.x, portal.z, 2.0, gPal.sealSecondary, gPal.sealPrimary);
  }

  // 6. Micro-details (meadow blades / crystal frost / glowing lava cracks / runic flecks)
  const microColA =
    zoneCfg.id === 'flame_canyon'
      ? '#ff9d42'
      : zoneCfg.id === 'thunder_altar'
        ? '#c4b5fd'
        : zoneCfg.id === 'emerald_lake'
          ? '#ccfbf1'
          : '#e4ffb8';
  const microColB =
    zoneCfg.id === 'flame_canyon'
      ? '#7c2d12'
      : zoneCfg.id === 'thunder_altar'
        ? '#4c1d95'
        : zoneCfg.id === 'emerald_lake'
          ? '#0d9488'
          : '#58a964';

  for (let i = 0; i < 9000; i++) {
    const px = rand(-44, 44);
    const pz = rand(-44, 44);
    if (getRiverSignedDist(px, pz) < 0.8) continue;
    ctx.fillStyle = rng() < 0.52 ? microColA : microColB;
    ctx.globalAlpha = rand(0.12, 0.28);
    const w = rand(0.06, 0.17);
    ctx.fillRect(px, pz, w, w * rand(1.4, 2.6));
  }

  const speckCols =
    zoneCfg.id === 'flame_canyon'
      ? ['#ffb74d', '#ff7043', '#ffe082', '#ff5722']
      : zoneCfg.id === 'thunder_altar'
        ? ['#e879f9', '#67e8f9', '#fef08a', '#c4b5fd']
        : zoneCfg.id === 'emerald_lake'
          ? ['#a5f3fc', '#99f6e4', '#ffffff', '#bae6fd']
          : ['#ffb8d6', '#ffd9ea', '#fff6bd', '#baefff'];

  for (let i = 0; i < 1600; i++) {
    const px = rand(-40, 40);
    const pz = rand(-36, 36);
    if (getRiverSignedDist(px, pz) < 0.2) continue;
    ctx.fillStyle = speckCols[i % 4];
    ctx.globalAlpha = rand(0.35, 0.78);
    ctx.beginPath();
    ctx.arc(px, pz, rand(0.05, 0.14), 0, Math.PI * 2);
    ctx.fill();
  }

  ctx.restore();

  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.ClampToEdgeWrapping;
  tex.wrapT = THREE.ClampToEdgeWrapping;
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  tex.needsUpdate = true;
  return tex;
}
