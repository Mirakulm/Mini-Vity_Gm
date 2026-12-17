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

  // Smooth value noise slightly so bilinear FBM feels silky and organic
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
      // Distance to shoreline (plus subtle pier circles around bridge abutments)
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

export function createSouthwindGroundTexture(size = 2048): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;
  const rng = makeRng(202603);
  const rand = (a: number, b: number) => a + (b - a) * rng();

  const span = WORLD_HALF * 2;
  const toPx = (wx: number) => ((wx + WORLD_HALF) / span) * size;
  const toPy = (wz: number) => ((wz + WORLD_HALF) / span) * size;
  const mToPx = size / span;

  // 1. Base luminous spring meadow gradient
  const baseGrad = ctx.createLinearGradient(0, 0, 0, size);
  baseGrad.addColorStop(0, '#a2e496');
  baseGrad.addColorStop(0.48, '#95df88');
  baseGrad.addColorStop(1, '#8ad68c');
  ctx.fillStyle = baseGrad;
  ctx.fillRect(0, 0, size, size);

  // Switch context transform to world coordinates (-46..+46)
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

  // 2. Watercolor pastoral patches across meadow & hills
  const grassTones = ['#b9f09d', '#7fd184', '#c9f3a3', '#8be19f', '#a4e895'];
  for (let i = 0; i < 420; i++) {
    wash(
      rand(-44, 44),
      rand(-44, 44),
      rand(2.0, 9.5),
      rand(1.6, 7.5),
      grassTones[i % grassTones.length],
      rand(0.18, 0.42),
    );
  }

  // 3. Soft limestone strata where slope is steep (cliff terraces)
  for (let gz = -44; gz <= 44; gz += 1.0) {
    for (let gx = -44; gx <= 44; gx += 1.0) {
      const [, ny] = getTerrainNormal(gx, gz);
      const h = getTerrainHeight(gx, gz);
      if (ny < 0.87 && h > 0.6) {
        const rockTint = ny < 0.72 ? '#cfbebe' : '#e6d8cb';
        wash(gx + rand(-0.3, 0.3), gz + rand(-0.3, 0.3), 1.65, 1.55, rockTint, clamp((0.89 - ny) * 3.1, 0.25, 0.9));
      }
    }
  }

  // 4. Creamy river sand & wet mint-pebble riverbed
  for (let gx = -45; gx <= 45; gx += 0.65) {
    for (let gz = 7; gz <= 28; gz += 0.65) {
      const rDist = getRiverSignedDist(gx, gz);
      if (rDist < 2.2) {
        const sandAlpha = clamp(1 - (rDist + 0.3) / 2.5, 0, 0.9);
        wash(gx, gz, 1.35, 1.25, rDist < -0.8 ? '#9adfd2' : '#f4e3c4', sandAlpha * 0.78);
      }
    }
  }

  // Riverbank pebbles
  for (let i = 0; i < 420; i++) {
    const px = rand(-42, 42);
    const pz = rand(9, 26);
    const rDist = getRiverSignedDist(px, pz);
    if (rDist > -2.4 && rDist < 1.9) {
      ctx.save();
      ctx.translate(px, pz);
      ctx.rotate(rand(0, Math.PI));
      ctx.fillStyle = ['#efe1cf', '#d7cdca', '#c5dfd9', '#e5caba'][i % 4];
      ctx.globalAlpha = rand(0.45, 0.82);
      ctx.beginPath();
      ctx.ellipse(0, 0, rand(0.11, 0.32), rand(0.08, 0.22), 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }
  }

  // 5. Hand-painted bevelled cream/apricot flagstones along Road, Blossom Plaza & Altar Terrace
  const drawFlagstone = (x: number, z: number, w: number, h: number, angle: number, alpha: number) => {
    const hw = w * 0.5;
    const hh = h * 0.5;
    ctx.save();
    ctx.translate(x, z);
    ctx.rotate(angle);
    ctx.globalAlpha = alpha;
    ctx.fillStyle = rng() < 0.55 ? '#fbf2e3' : rng() < 0.7 ? '#f4e4d1' : '#edd9c7';
    ctx.strokeStyle = '#97808f';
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

    // Sunny top-left rim highlight
    ctx.globalAlpha = 0.42 * alpha;
    ctx.strokeStyle = '#ffffff';
    ctx.lineWidth = 0.045;
    ctx.beginPath();
    ctx.moveTo(-hw + 0.08, -hh + 0.06);
    ctx.lineTo(hw - 0.1, -hh + 0.06);
    ctx.stroke();
    ctx.restore();
  };

  // Warm sand bedding beneath path
  for (let z = -34; z <= 36; z += 0.7) {
    if (z > 10.6 && z < 25.0) continue; // under bridge is creek water
    const rx = roadCenterX(z);
    wash(rx, z, 3.0, 1.5, '#e8dcc7', 0.48);
  }
  wash(PLAZA_CENTER_X, PLAZA_CENTER_Z, PLAZA_RADIUS + 1.4, PLAZA_RADIUS + 1.4, '#ede2cf', 0.75);
  wash(ALTAR_X, ALTAR_Z, 8.6, 8.6, '#ece5dc', 0.85);

  // Path tiles
  for (let z = -34; z <= 35; z += 0.92) {
    if (z > 10.3 && z < 25.5) continue;
    if (z > -20.7 && z < -12.1) continue; // stairs are sculpted 3D meshes
    const cx = roadCenterX(z);
    const nx = roadCenterX(z - 0.5);
    const pathAngle = Math.atan2(nx - cx, -0.5);
    const cols = [-1.1, 0, 1.1];
    for (const cOff of cols) {
      if (Math.abs(cOff) > 0.8 && rng() < 0.15) continue;
      drawFlagstone(
        cx + cOff + rand(-0.1, 0.1) + (Math.round(z) % 2) * 0.18,
        z + rand(-0.08, 0.08),
        rand(0.95, 1.28),
        rand(0.72, 0.9),
        pathAngle + rand(-0.06, 0.06),
        rand(0.78, 0.95),
      );
    }
  }

  // Plaza radial stones & Sanctuary marble paving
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
  paveDisc(PLAZA_CENTER_X, PLAZA_CENTER_Z, PLAZA_RADIUS - 0.4, 5);
  paveDisc(ALTAR_X, ALTAR_Z, 7.2, 6);

  // Inlaid RO golden-aqua magic compass seals on Blossom Plaza & Crystal Altar Plaza
  const drawCompassSeal = (cx: number, cz: number, rad: number, goldHex: string, cyanHex: string) => {
    ctx.save();
    ctx.translate(cx, cz);
    ctx.strokeStyle = goldHex;
    ctx.globalAlpha = 0.62;
    for (const [r, lw] of [
      [rad, 0.12],
      [rad * 0.88, 0.05],
      [rad * 0.68, 0.09],
      [rad * 0.38, 0.06],
    ] as const) {
      ctx.beginPath();
      ctx.arc(0, 0, r, 0, Math.PI * 2);
      ctx.lineWidth = lw;
      ctx.stroke();
    }
    ctx.strokeStyle = cyanHex;
    ctx.lineWidth = 0.065;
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
  drawCompassSeal(PLAZA_CENTER_X, PLAZA_CENTER_Z, 3.6, '#e2b25c', '#54c7d9');
  drawCompassSeal(ALTAR_X, ALTAR_Z, 5.2, '#e6b85c', '#3fd6e8');

  // 6. Delicate grass micro-strokes & fallen sakura petals
  for (let i = 0; i < 16000; i++) {
    const px = rand(-44, 44);
    const pz = rand(-44, 44);
    if (getRiverSignedDist(px, pz) < 0.8) continue;
    ctx.fillStyle = rng() < 0.55 ? '#e4ffb8' : '#58a964';
    ctx.globalAlpha = rand(0.12, 0.3);
    const w = rand(0.05, 0.16);
    ctx.fillRect(px, pz, w, w * rand(1.4, 2.6));
  }

  for (let i = 0; i < 2400; i++) {
    const px = rand(-40, 40);
    const pz = rand(-36, 36);
    if (getRiverSignedDist(px, pz) < 0.2) continue;
    ctx.fillStyle = ['#ffb8d6', '#ffd9ea', '#fff6bd', '#baefff'][i % 4];
    ctx.globalAlpha = rand(0.35, 0.78);
    ctx.beginPath();
    ctx.arc(px, pz, rand(0.05, 0.14), 0, Math.PI * 2);
    ctx.fill();
  }

  ctx.restore();

  // 7. Gentle film grain across canvas for organic painted texture
  const img = ctx.getImageData(0, 0, size, size);
  const d = img.data;
  for (let i = 0; i < d.length; i += 4) {
    const g = (rng() + rng() - 1) * 7;
    d[i] = clamp(d[i] + g, 0, 255);
    d[i + 1] = clamp(d[i + 1] + g, 0, 255);
    d[i + 2] = clamp(d[i + 2] + g, 0, 255);
  }
  ctx.putImageData(img, 0, 0);

  // Unused helper check prevention
  void toPx;
  void toPy;

  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.ClampToEdgeWrapping;
  tex.wrapT = THREE.ClampToEdgeWrapping;
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  tex.needsUpdate = true;
  return tex;
}
