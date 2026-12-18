import * as THREE from 'three';
import {
  ALTAR_ARENA_RADIUS,
  ALTAR_MONUMENT_X,
  ALTAR_MONUMENT_Z,
  ALTAR_X,
  ALTAR_Z,
  BRIDGE_CENTER_X,
  BRIDGE_Z_END,
  BRIDGE_Z_START,
  CAMP_CENTER_X,
  CAMP_CENTER_Z,
  CAMP_SAFE_RADIUS,
  LANDMARK_X,
  LANDMARK_Z,
  PLAZA_CENTER_X,
  PLAZA_CENTER_Z,
  PLAZA_RADIUS,
  RUINS_CENTER_X,
  RUINS_CENTER_Z,
  RUINS_RADIUS,
  STAIR_CENTER_X,
  STAIR_Z_BOTTOM,
  STAIR_Z_TOP,
  WATER_Y,
  WORLD_HALF,
  clamp,
  getRiverSignedDist,
  getTerrainHeight,
  getTerrainNormal,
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
      const pier1 = Math.hypot(x - (BRIDGE_CENTER_X - 2.1), z - 18.5) - 1.1;
      const pier2 = Math.hypot(x - (BRIDGE_CENTER_X + 2.1), z - 18.5) - 1.1;
      const pier3 = Math.hypot(x - (BRIDGE_CENTER_X - 2.1), z - 26.5) - 1.1;
      const pier4 = Math.hypot(x - (BRIDGE_CENTER_X + 2.1), z - 26.5) - 1.1;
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
  const rng = makeRng(202603 + zoneCfg.seed * 7919);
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

  // 2. Watercolor terrain washes across 140m x 140m
  for (let i = 0; i < 480; i++) {
    wash(
      rand(-66, 66),
      rand(-66, 66),
      rand(3.0, 12.5),
      rand(2.6, 10.5),
      gPal.washes[i % gPal.washes.length],
      rand(0.2, 0.44),
    );
  }

  // 3. Cliff strata shading where slope is steep
  for (let gz = -66; gz <= 66; gz += 1.6) {
    for (let gx = -66; gx <= 66; gx += 1.6) {
      const [, ny] = getTerrainNormal(gx, gz);
      const h = getTerrainHeight(gx, gz);
      if (ny < 0.87 && h > 0.5) {
        const rockTint = ny < 0.72 ? gPal.cliffDark : gPal.cliffLight;
        wash(
          gx + rand(-0.35, 0.35),
          gz + rand(-0.35, 0.35),
          2.2,
          2.1,
          rockTint,
          clamp((0.89 - ny) * 3.1, 0.25, 0.9),
        );
      }
    }
  }

  // 4. Shoreline sand / oasis / molten lava bank glow
  for (let gx = -66; gx <= 66; gx += 1.15) {
    for (let gz = -22; gz <= 42; gz += 1.15) {
      const rDist = getRiverSignedDist(gx, gz);
      if (rDist < 2.5) {
        const sandAlpha = clamp(1 - (rDist + 0.3) / 2.8, 0, 0.92);
        wash(gx, gz, 1.8, 1.6, rDist < -0.7 ? gPal.bankDeep : gPal.bankSand, sandAlpha * 0.82);
      }
    }
  }

  for (let i = 0; i < 420; i++) {
    const px = rand(-62, 62);
    const pz = rand(-18, 40);
    const rDist = getRiverSignedDist(px, pz);
    if (rDist > -2.3 && rDist < 2.1) {
      ctx.save();
      ctx.translate(px, pz);
      ctx.rotate(rand(0, Math.PI));
      ctx.fillStyle = gPal.pebbles[i % gPal.pebbles.length];
      ctx.globalAlpha = rand(0.45, 0.84);
      ctx.beginPath();
      ctx.ellipse(0, 0, rand(0.16, 0.42), rand(0.11, 0.28), 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }
  }

  // 5. Hand-painted flagstones along Camp, Bridge, Plaza, Ruins & Sanctuary Roads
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
    ctx.lineWidth = 0.06;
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
    ctx.restore();
  };

  const paintPathStrip = (ax: number, az: number, bx: number, bz: number, stepM = 1.25) => {
    const dist = Math.hypot(bx - ax, bz - az);
    const steps = Math.max(2, Math.floor(dist / stepM));
    const ang = Math.atan2(bx - ax, bz - az);
    const perpX = Math.cos(ang);
    const perpZ = -Math.sin(ang);
    for (let s = 0; s <= steps; s++) {
      const t = s / steps;
      const cx = ax + (bx - ax) * t;
      const cz = az + (bz - az) * t;
      wash(cx, cz, 3.2, 2.2, gPal.roadBed, 0.58);
      for (const side of [-1.25, 0, 1.25]) {
        if (Math.abs(side) > 0.5 && rng() < 0.16) continue;
        drawFlagstone(
          cx + perpX * side + rand(-0.12, 0.12),
          cz + perpZ * side + rand(-0.12, 0.12),
          rand(1.05, 1.38),
          rand(0.82, 1.05),
          ang + rand(-0.08, 0.08),
          rand(0.82, 0.96),
        );
      }
    }
  };

  // Roadbeds & stone segments linking all 4 Sub-Regions
  if (zoneCfg.safeCampCenter) {
    wash(CAMP_CENTER_X, CAMP_CENTER_Z, CAMP_SAFE_RADIUS + 0.5, CAMP_SAFE_RADIUS + 0.5, gPal.roadBed, 0.72);
    paintPathStrip(CAMP_CENTER_X + 7.5, CAMP_CENTER_Z - 2.5, BRIDGE_CENTER_X, BRIDGE_Z_END + 0.5);
  } else {
    paintPathStrip(BRIDGE_CENTER_X, BRIDGE_Z_END + 10.0, BRIDGE_CENTER_X, BRIDGE_Z_END + 0.5);
  }
  paintPathStrip(BRIDGE_CENTER_X, BRIDGE_Z_START - 0.5, PLAZA_CENTER_X, PLAZA_CENTER_Z);
  paintPathStrip(PLAZA_CENTER_X, PLAZA_CENTER_Z, STAIR_CENTER_X, STAIR_Z_BOTTOM + 0.5);
  paintPathStrip(PLAZA_CENTER_X - 4.0, PLAZA_CENTER_Z - 2.0, RUINS_CENTER_X + 7.5, RUINS_CENTER_Z + 3.5);
  paintPathStrip(PLAZA_CENTER_X + 4.5, PLAZA_CENTER_Z, LANDMARK_X - 4.5, LANDMARK_Z);
  paintPathStrip(ALTAR_X, STAIR_Z_TOP - 0.5, ALTAR_X, ALTAR_Z + 6.0);

  const paveDisc = (cx: number, cz: number, radius: number, rings: number) => {
    for (let r = 1; r <= rings; r++) {
      const rr = (r / rings) * radius;
      const n = Math.max(8, Math.round((2 * Math.PI * rr) / 1.35));
      for (let i = 0; i < n; i++) {
        const a = (i / n) * Math.PI * 2 + (r % 2) * 0.14;
        drawFlagstone(
          cx + Math.cos(a) * rr,
          cz + Math.sin(a) * rr,
          1.25,
          0.95,
          -a + rand(-0.04, 0.04),
          0.9,
        );
      }
    }
  };

  wash(PLAZA_CENTER_X, PLAZA_CENTER_Z, PLAZA_RADIUS + 2.0, PLAZA_RADIUS + 2.0, gPal.roadBed, 0.8);
  wash(RUINS_CENTER_X, RUINS_CENTER_Z, RUINS_RADIUS + 1.0, RUINS_RADIUS + 1.0, gPal.roadBed, 0.72);
  wash(ALTAR_X, ALTAR_Z, ALTAR_ARENA_RADIUS + 1.0, ALTAR_ARENA_RADIUS + 1.0, gPal.roadBed, 0.86);

  paveDisc(PLAZA_CENTER_X, PLAZA_CENTER_Z, PLAZA_RADIUS, 5);
  paveDisc(RUINS_CENTER_X, RUINS_CENTER_Z, 9.2, 6);
  paveDisc(ALTAR_X, ALTAR_Z, 12.5, 8);
  if (zoneCfg.safeCampCenter) {
    paveDisc(CAMP_CENTER_X, CAMP_CENTER_Z, 8.8, 5);
  }

  const drawCompassSeal = (cx: number, cz: number, rad: number, colA: string, colB: string) => {
    ctx.save();
    ctx.translate(cx, cz);
    ctx.strokeStyle = colA;
    ctx.globalAlpha = 0.74;
    for (const [r, lw] of [
      [rad, 0.16],
      [rad * 0.85, 0.07],
      [rad * 0.65, 0.11],
      [rad * 0.36, 0.08],
    ] as const) {
      ctx.beginPath();
      ctx.arc(0, 0, r, 0, Math.PI * 2);
      ctx.lineWidth = lw;
      ctx.stroke();
    }
    ctx.strokeStyle = colB;
    ctx.lineWidth = 0.08;
    for (let i = 0; i < 8; i++) {
      ctx.rotate(Math.PI / 4);
      ctx.beginPath();
      ctx.moveTo(0, rad * 0.42);
      ctx.lineTo(-0.26, rad * 0.64);
      ctx.lineTo(0, rad * 0.85);
      ctx.lineTo(0.26, rad * 0.64);
      ctx.closePath();
      ctx.stroke();
    }
    ctx.restore();
  };

  drawCompassSeal(PLAZA_CENTER_X, PLAZA_CENTER_Z, 4.2, gPal.sealPrimary, gPal.sealSecondary);
  drawCompassSeal(RUINS_CENTER_X, RUINS_CENTER_Z, 6.2, gPal.sealSecondary, gPal.sealPrimary);
  drawCompassSeal(ALTAR_X, ALTAR_Z, 8.2, gPal.sealPrimary, gPal.sealSecondary);
  drawCompassSeal(ALTAR_MONUMENT_X, ALTAR_MONUMENT_Z, 4.2, gPal.sealPrimary, gPal.sealSecondary);
  if (zoneCfg.safeCampCenter) {
    drawCompassSeal(CAMP_CENTER_X, CAMP_CENTER_Z, CAMP_SAFE_RADIUS, gPal.sealSecondary, gPal.sealPrimary);
  }
  for (const portal of zoneCfg.portals) {
    drawCompassSeal(portal.x, portal.z, 2.2, gPal.sealSecondary, gPal.sealPrimary);
  }

  // 6. Micro-details
  for (let i = 0; i < 11000; i++) {
    const px = rand(-66, 66);
    const pz = rand(-66, 66);
    if (getRiverSignedDist(px, pz) < 0.8) continue;
    ctx.fillStyle = rng() < 0.52 ? gPal.microColA : gPal.microColB;
    ctx.globalAlpha = rand(0.12, 0.28);
    const w = rand(0.08, 0.22);
    ctx.fillRect(px, pz, w, w * rand(1.4, 2.6));
  }

  for (let i = 0; i < 2000; i++) {
    const px = rand(-60, 60);
    const pz = rand(-56, 56);
    if (getRiverSignedDist(px, pz) < 0.2) continue;
    ctx.fillStyle = gPal.speckCols[i % 4];
    ctx.globalAlpha = rand(0.35, 0.78);
    ctx.beginPath();
    ctx.arc(px, pz, rand(0.07, 0.18), 0, Math.PI * 2);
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
