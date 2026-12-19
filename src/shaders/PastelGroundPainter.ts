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
  PLAZA_CENTER_X,
  PLAZA_CENTER_Z,
  PLAZA_RADIUS,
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
  size = 1536,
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

  // 2. Watercolor terrain washes across 220m x 220m
  for (let i = 0; i < 820; i++) {
    wash(
      rand(-106, 106),
      rand(-106, 106),
      rand(4.0, 16.5),
      rand(3.4, 14.0),
      gPal.washes[i % gPal.washes.length],
      rand(0.18, 0.42),
    );
  }

  // 3. Cliff strata shading where slope is steep
  for (let gz = -106; gz <= 106; gz += 2.2) {
    for (let gx = -106; gx <= 106; gx += 2.2) {
      const [, ny] = getTerrainNormal(gx, gz);
      const h = getTerrainHeight(gx, gz);
      if (ny < 0.87 && h > 0.5) {
        const rockTint = ny < 0.72 ? gPal.cliffDark : gPal.cliffLight;
        wash(
          gx + rand(-0.45, 0.45),
          gz + rand(-0.45, 0.45),
          2.9,
          2.7,
          rockTint,
          clamp((0.89 - ny) * 3.1, 0.25, 0.9),
        );
      }
    }
  }

  // 4. Shoreline sand / SE Lotus Pond / Waterfall plunge pools / oasis / lava bank glow
  for (let gx = -104; gx <= 104; gx += 1.6) {
    for (let gz = -26; gz <= 74; gz += 1.6) {
      const rDist = getRiverSignedDist(gx, gz);
      if (rDist < 2.6) {
        const sandAlpha = clamp(1 - (rDist + 0.3) / 2.9, 0, 0.92);
        wash(gx, gz, 2.2, 2.0, rDist < -0.7 ? gPal.bankDeep : gPal.bankSand, sandAlpha * 0.82);
      }
    }
  }

  for (let i = 0; i < 780; i++) {
    const px = rand(-100, 100);
    const pz = rand(-24, 72);
    const rDist = getRiverSignedDist(px, pz);
    if (rDist > -2.3 && rDist < 2.2) {
      ctx.save();
      ctx.translate(px, pz);
      ctx.rotate(rand(0, Math.PI));
      ctx.fillStyle = gPal.pebbles[i % gPal.pebbles.length];
      ctx.globalAlpha = rand(0.45, 0.84);
      ctx.beginPath();
      ctx.ellipse(0, 0, rand(0.16, 0.46), rand(0.11, 0.30), 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }
  }

  // 5. Hand-painted beveled flagstones with sunlit rim, mortar shadow & subtle moss accents
  const drawFlagstone = (x: number, z: number, w: number, h: number, angle: number, alpha: number) => {
    const hw = w * 0.5;
    const hh = h * 0.5;
    ctx.save();
    ctx.translate(x, z);
    ctx.rotate(angle);
    ctx.globalAlpha = alpha;

    // Soft recessed mortar shadow
    ctx.fillStyle = gPal.tileStroke;
    ctx.beginPath();
    ctx.roundRect(-hw - 0.05, -hh - 0.03, w + 0.12, h + 0.1, 0.16);
    ctx.fill();

    // Base stone fill
    const pick = rng();
    ctx.fillStyle = pick < 0.45 ? gPal.tileColors[0] : pick < 0.78 ? gPal.tileColors[1] : gPal.tileColors[2];
    ctx.strokeStyle = gPal.tileStroke;
    ctx.lineWidth = 0.055;
    ctx.beginPath();
    ctx.moveTo(-hw + rand(0.04, 0.16), -hh);
    ctx.lineTo(hw - rand(0.04, 0.14), -hh);
    ctx.lineTo(hw, -hh + rand(0.04, 0.16));
    ctx.lineTo(hw, hh - rand(0.04, 0.14));
    ctx.lineTo(hw - rand(0.04, 0.16), hh);
    ctx.lineTo(-hw + rand(0.04, 0.14), hh);
    ctx.lineTo(-hw, hh - rand(0.04, 0.16));
    ctx.lineTo(-hw, -hh + rand(0.04, 0.14));
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    // Top-left sunlit bevel highlight for sculptural depth
    ctx.strokeStyle = 'rgba(255, 252, 240, 0.42)';
    ctx.lineWidth = 0.045;
    ctx.beginPath();
    ctx.moveTo(-hw + 0.12, hh * 0.25);
    ctx.lineTo(-hw + 0.12, -hh + 0.12);
    ctx.lineTo(hw * 0.52, -hh + 0.12);
    ctx.stroke();

    // Occasional hairline crack
    if (rng() < 0.28) {
      ctx.strokeStyle = 'rgba(65, 58, 48, 0.28)';
      ctx.lineWidth = 0.03;
      ctx.beginPath();
      ctx.moveTo(rand(-hw * 0.4, hw * 0.4), -hh * 0.5);
      ctx.lineTo(rand(-0.18, 0.18), rand(-0.15, 0.15));
      ctx.lineTo(rand(-hw * 0.4, hw * 0.4), hh * 0.5);
      ctx.stroke();
    }
    ctx.restore();
  };

  const paintPathStrip = (ax: number, az: number, bx: number, bz: number, stepM = 1.02) => {
    const dist = Math.hypot(bx - ax, bz - az);
    const steps = Math.max(2, Math.floor(dist / stepM));
    const ang = Math.atan2(bx - ax, bz - az);
    const perpX = Math.cos(ang);
    const perpZ = -Math.sin(ang);
    for (let s = 0; s <= steps; s++) {
      const t = s / steps;
      const cx = ax + (bx - ax) * t;
      const cz = az + (bz - az) * t;
      wash(cx, cz, 3.0, 2.2, gPal.roadBed, 0.78);
      for (const side of [-1.18, 0, 1.18]) {
        if (Math.abs(side) > 0.5 && rng() < 0.10) continue;
        drawFlagstone(
          cx + perpX * side + rand(-0.1, 0.1),
          cz + perpZ * side + rand(-0.1, 0.1),
          rand(1.02, 1.24),
          rand(0.78, 0.96),
          ang + rand(-0.07, 0.07),
          rand(0.88, 0.98),
        );
      }
    }
  };

  // Single unmistakable winding adventure highway ("一條路闖關大道")
  if (zoneCfg.safeCampCenter) {
    wash(CAMP_CENTER_X, CAMP_CENTER_Z, CAMP_SAFE_RADIUS + 0.8, CAMP_SAFE_RADIUS + 0.8, gPal.roadBed, 0.90);
    paintPathStrip(CAMP_CENTER_X + 7.2, CAMP_CENTER_Z - 2.2, BRIDGE_CENTER_X, BRIDGE_Z_END + 0.5);
  } else {
    paintPathStrip(BRIDGE_CENTER_X, BRIDGE_Z_END + 9.5, BRIDGE_CENTER_X, BRIDGE_Z_END + 0.5);
  }
  paintPathStrip(BRIDGE_CENTER_X, BRIDGE_Z_START - 0.5, PLAZA_CENTER_X, PLAZA_CENTER_Z);
  paintPathStrip(PLAZA_CENTER_X, PLAZA_CENTER_Z, STAIR_CENTER_X, STAIR_Z_BOTTOM + 0.5);
  paintPathStrip(ALTAR_X, STAIR_Z_TOP - 0.5, ALTAR_X, ALTAR_Z + 6.0);

  const paveDisc = (cx: number, cz: number, radius: number, rings: number) => {
    // Inner circular stone medallion so plaza centers never look empty
    wash(cx, cz, radius * 0.98, radius * 0.98, gPal.tileStroke, 0.42);
    drawFlagstone(cx, cz, 2.0, 2.0, 0, 0.94);
    for (let r = 1; r <= rings; r++) {
      const rr = (r / rings) * radius;
      const n = Math.max(10, Math.round((2 * Math.PI * rr) / 1.12));
      for (let i = 0; i < n; i++) {
        const a = (i / n) * Math.PI * 2 + (r % 2) * (Math.PI / n);
        drawFlagstone(
          cx + Math.cos(a) * rr,
          cz + Math.sin(a) * rr,
          1.12,
          0.92,
          -a + rand(-0.03, 0.03),
          0.96,
        );
      }
    }
  };

  wash(PLAZA_CENTER_X, PLAZA_CENTER_Z, PLAZA_RADIUS + 2.4, PLAZA_RADIUS + 2.4, gPal.roadBed, 0.90);
  wash(ALTAR_X, ALTAR_Z, ALTAR_ARENA_RADIUS + 1.2, ALTAR_ARENA_RADIUS + 1.2, gPal.roadBed, 0.92);

  paveDisc(PLAZA_CENTER_X, PLAZA_CENTER_Z, PLAZA_RADIUS + 0.8, 6);
  paveDisc(ALTAR_X, ALTAR_Z, 13.8, 11);
  if (zoneCfg.safeCampCenter) {
    paveDisc(CAMP_CENTER_X, CAMP_CENTER_Z, 10.2, 8);
    wash(CAMP_CENTER_X, CAMP_CENTER_Z, 4.4, 4.4, gPal.tileColors[0], 0.50);
  }
  for (const portal of zoneCfg.portals) {
    // Connect each portal sanctuary cleanly to the main highway node
    const nearCamp = Math.hypot(portal.x - CAMP_CENTER_X, portal.z - CAMP_CENTER_Z) < 22;
    const nearAltar = Math.hypot(portal.x - ALTAR_X, portal.z - ALTAR_Z) < 24;
    if (nearAltar) paintPathStrip(ALTAR_X, ALTAR_Z, portal.x, portal.z);
    else if (nearCamp && zoneCfg.safeCampCenter) paintPathStrip(CAMP_CENTER_X, CAMP_CENTER_Z, portal.x, portal.z);
    wash(portal.x, portal.z, 6.4, 6.4, gPal.roadBed, 0.88);
    paveDisc(portal.x, portal.z, 5.2, 4);
  }

  const drawCompassSeal = (cx: number, cz: number, rad: number, colA: string, colB: string) => {
    ctx.save();
    ctx.translate(cx, cz);
    ctx.strokeStyle = colA;
    ctx.globalAlpha = 0.86;
    for (const [r, lw] of [
      [rad, 0.18],
      [rad * 0.85, 0.08],
      [rad * 0.65, 0.12],
      [rad * 0.36, 0.09],
    ] as const) {
      ctx.beginPath();
      ctx.arc(0, 0, r, 0, Math.PI * 2);
      ctx.lineWidth = lw;
      ctx.stroke();
    }
    ctx.strokeStyle = colB;
    ctx.lineWidth = 0.10;
    for (let i = 0; i < 8; i++) {
      ctx.rotate(Math.PI / 4);
      ctx.beginPath();
      ctx.moveTo(0, rad * 0.42);
      ctx.lineTo(-0.28, rad * 0.64);
      ctx.lineTo(0, rad * 0.85);
      ctx.lineTo(0.28, rad * 0.64);
      ctx.closePath();
      ctx.stroke();
    }
    ctx.restore();
  };

  drawCompassSeal(PLAZA_CENTER_X, PLAZA_CENTER_Z, 4.6, gPal.sealPrimary, gPal.sealSecondary);
  drawCompassSeal(ALTAR_X, ALTAR_Z, 9.2, gPal.sealPrimary, gPal.sealSecondary);
  drawCompassSeal(ALTAR_MONUMENT_X, ALTAR_MONUMENT_Z, 4.4, gPal.sealPrimary, gPal.sealSecondary);
  if (zoneCfg.safeCampCenter) {
    drawCompassSeal(CAMP_CENTER_X, CAMP_CENTER_Z, CAMP_SAFE_RADIUS, gPal.sealSecondary, gPal.sealPrimary);
  }
  for (const portal of zoneCfg.portals) {
    drawCompassSeal(portal.x, portal.z, 4.6, gPal.sealSecondary, gPal.sealPrimary);
  }

  // 6. Micro-details across 220m world
  for (let i = 0; i < 19000; i++) {
    const px = rand(-106, 106);
    const pz = rand(-106, 106);
    if (getRiverSignedDist(px, pz) < 0.8) continue;
    ctx.fillStyle = rng() < 0.52 ? gPal.microColA : gPal.microColB;
    ctx.globalAlpha = rand(0.14, 0.30);
    const w = rand(0.08, 0.24);
    ctx.fillRect(px, pz, w, w * rand(1.4, 2.6));
  }

  for (let i = 0; i < 3600; i++) {
    const px = rand(-98, 98);
    const pz = rand(-94, 94);
    if (getRiverSignedDist(px, pz) < 0.2) continue;
    ctx.fillStyle = gPal.speckCols[i % 4];
    ctx.globalAlpha = rand(0.38, 0.82);
    ctx.beginPath();
    ctx.arc(px, pz, rand(0.08, 0.2), 0, Math.PI * 2);
    ctx.fill();
  }

  ctx.restore();

  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.ClampToEdgeWrapping;
  tex.wrapT = THREE.ClampToEdgeWrapping;
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 8;
  tex.needsUpdate = true;
  return tex;
}
