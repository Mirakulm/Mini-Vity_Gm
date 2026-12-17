import * as THREE from 'three';
import {
  ALTAR_BASE_Y,
  ALTAR_X,
  ALTAR_Z,
  BRIDGE_CENTER_X,
  BRIDGE_Z_END,
  BRIDGE_Z_START,
  PLAZA_CENTER_X,
  PLAZA_CENTER_Z,
  PLAZA_RADIUS,
  STAIR_CENTER_X,
  STAIR_STEPS,
  STAIR_Z_BOTTOM,
  STAIR_Z_TOP,
  WORLD_HALF,
  clamp,
  getBridgeDeckY,
  getRiverSignedDist,
  getStairDeckY,
  getTerrainHeight,
  getTerrainNormal,
  roadDistance,
} from './TerrainHeightmap';
import { SculptBuilder } from './GeometryBuilder';
import {
  KIND_CRYSTAL,
  KIND_FOLIAGE,
  KIND_GOLD,
  KIND_RUNE,
  KIND_SAKURA,
  KIND_STONE,
  KIND_WOOD,
  createSculptMaterial,
  createTerrainMaterial,
  createWildflowerMaterial,
  createWindGrassMaterial,
} from '../shaders/PastelSurface';
import { createCrystalWaterMesh } from '../shaders/CrystalWater';
import { createPastelSkyDome, type PastelEnvUniforms } from '../shaders/PastelAtmosphere';
import {
  createRiverDepthTexture,
  createSouthwindGroundTexture,
} from '../shaders/PastelGroundPainter';
import { SakuraPetalBatch, StarGlowBatch } from './ParticleBatches';

interface DynamicLamp {
  x: number;
  y: number;
  z: number;
  r: number;
  color: [number, number, number];
  power: number;
  phase: number;
}

function makeRng(seed: number): () => number {
  let s = seed | 0;
  return () => {
    s = (Math.imul(s, 1664525) + 1013904223) | 0;
    return (s >>> 0) / 4294967296;
  };
}

function createSoftHaloTexture(): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 128;
  canvas.height = 128;
  const ctx = canvas.getContext('2d')!;
  const g = ctx.createRadialGradient(64, 64, 2, 64, 64, 64);
  g.addColorStop(0, 'rgba(255, 255, 255, 1)');
  g.addColorStop(0.28, 'rgba(130, 240, 255, 0.72)');
  g.addColorStop(0.58, 'rgba(90, 200, 255, 0.28)');
  g.addColorStop(1, 'rgba(90, 200, 255, 0)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 128, 128);
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function buildTerrainGeometry(segX = 160, segZ = 160): THREE.BufferGeometry {
  const span = WORLD_HALF * 2;
  const geo = new THREE.PlaneGeometry(span, span, segX, segZ);
  geo.rotateX(-Math.PI / 2);
  const pos = geo.attributes.position as THREE.BufferAttribute;
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i);
    const z = pos.getZ(i);
    pos.setY(i, getTerrainHeight(x, z));
  }
  pos.needsUpdate = true;
  geo.computeVertexNormals();
  return geo;
}

function createGrassTuftGeometry(): THREE.BufferGeometry {
  const p: number[] = [];
  const uv: number[] = [];
  const blades = [
    { x: -0.07, z: 0.025, leanX: -0.12, leanZ: 0.06, h: 0.56, w: 0.062 },
    { x: 0.015, z: -0.045, leanX: 0.06, leanZ: -0.09, h: 0.72, w: 0.068 },
    { x: 0.075, z: 0.04, leanX: 0.14, leanZ: 0.05, h: 0.50, w: 0.058 },
  ];
  for (const b of blades) {
    const x0 = b.x - b.w;
    const x1 = b.x + b.w;
    const z0 = b.z;
    const xm = b.x + b.leanX * 0.42;
    const zm = b.z + b.leanZ * 0.42;
    const ym = b.h * 0.52;
    const wm = b.w * 0.62;
    const xt = b.x + b.leanX;
    const zt = b.z + b.leanZ;
    const yt = b.h;

    // Lower quad (2 tris)
    p.push(x0, 0, z0, x1, 0, z0, xm + wm, ym, zm);
    uv.push(0, 0, 1, 0, 1, 0.52);
    p.push(xm + wm, ym, zm, xm - wm, ym, zm, x0, 0, z0);
    uv.push(1, 0.52, 0, 0.52, 0, 0);

    // Upper pointed tip (1 tri)
    p.push(xm - wm, ym, zm, xm + wm, ym, zm, xt, yt, zt);
    uv.push(0, 0.52, 1, 0.52, 0.5, 1.0);
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(p, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  geo.computeVertexNormals();
  return geo;
}

function createWildflowerGeometry(): THREE.BufferGeometry {
  const p: number[] = [];
  const uv: number[] = [];
  // Short stem cross-strip
  p.push(-0.024, 0, 0, 0.024, 0, 0, 0.018, 0.36, 0);
  uv.push(0, 0, 1, 0, 1, 0.35);
  p.push(0.018, 0.36, 0, -0.018, 0.36, 0, -0.024, 0, 0);
  uv.push(1, 0.35, 0, 0.35, 0, 0);
  // 5-petal blossom cap angled toward light
  for (let i = 0; i < 5; i++) {
    const a0 = (i / 5) * Math.PI * 2;
    const a1 = ((i + 1) / 5) * Math.PI * 2;
    const r = 0.21;
    p.push(
      0,
      0.38,
      0,
      Math.cos(a0) * r,
      0.395,
      Math.sin(a0) * r,
      Math.cos(a1) * r,
      0.395,
      Math.sin(a1) * r,
    );
    uv.push(0.5, 0.9, 0.2, 1.0, 0.8, 1.0);
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(p, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  geo.computeVertexNormals();
  return geo;
}

export class SouthwindHighlands {
  public readonly scene = new THREE.Scene();
  public readonly staticShadowGroup = new THREE.Group();
  public readonly skyDome: THREE.Mesh;
  public readonly glows: StarGlowBatch;

  private readonly groundTex: THREE.CanvasTexture;
  private readonly riverDepthTex: THREE.DataTexture;
  private readonly haloTex: THREE.CanvasTexture;
  private readonly petals: SakuraPetalBatch;
  private readonly crystalGroup = new THREE.Group();
  private readonly ringOuter = new THREE.Group();
  private readonly ringInner = new THREE.Group();
  private readonly windmillRotor = new THREE.Group();
  private readonly sealMesh: THREE.Mesh;
  private readonly dynamicLamps: DynamicLamp[] = [];
  private readonly transientLamps: DynamicLamp[] = [];
  private readonly disposables: Array<{ dispose: () => void }> = [];

  constructor(private readonly env: PastelEnvUniforms) {
    this.staticShadowGroup.name = 'StaticShadowCasters';
    this.scene.add(this.staticShadowGroup);

    this.skyDome = createPastelSkyDome(env);
    this.scene.add(this.skyDome);

    this.groundTex = createSouthwindGroundTexture(2048);
    this.riverDepthTex = createRiverDepthTexture(256);
    this.haloTex = createSoftHaloTexture();
    this.disposables.push(this.groundTex, this.riverDepthTex, this.haloTex);

    // 1. Continuous 3-tier Terrain Mesh
    const terrainGeo = buildTerrainGeometry(160, 160);
    const terrainMat = createTerrainMaterial(env, this.groundTex);
    const terrainMesh = new THREE.Mesh(terrainGeo, terrainMat);
    terrainMesh.name = 'SouthwindTerrain';
    this.staticShadowGroup.add(terrainMesh);
    this.disposables.push(terrainGeo, terrainMat);

    // 2. Emerald-Mint 4-Wave Creek Water
    const waterMesh = createCrystalWaterMesh(env, this.riverDepthTex);
    this.scene.add(waterMesh);
    this.disposables.push(waterMesh.geometry, waterMesh.material as THREE.Material);

    // 3. Distant Mountain Ring & Sky Islands (low fog sensitivity, painterly pastel silhouette)
    this.buildHorizonVistas();

    // 4. Static Architecture: Bridge, Plaza, Windmill Tower, Stairs, Ruin Pillars, Rocks
    const archMat = createSculptMaterial(env, { doubleSide: true, cutaway: false });
    this.disposables.push(archMat);
    this.buildArchitecture(archMat);

    // 5. Lush Sakura & Spring Trees (inside staticShadowGroup for cloud-like sun shadows)
    const foliageMat = createSculptMaterial(env, { doubleSide: false, cutaway: true });
    this.disposables.push(foliageMat);
    this.buildTrees(foliageMat);

    // 6. Animated Altar Crystal Core, Orbiting Shards, Rune Rings & Windmill Sails
    this.buildAnimatedLandmarks(archMat);

    // 7. Ground Magic Seal on Crystal Altar
    const sealMat = new THREE.MeshBasicMaterial({
      map: this.haloTex,
      color: 0x6ef3ff,
      transparent: true,
      opacity: 0.65,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      side: THREE.DoubleSide,
    });
    const sealGeo = new THREE.PlaneGeometry(8.5, 8.5);
    this.sealMesh = new THREE.Mesh(sealGeo, sealMat);
    this.sealMesh.rotation.x = -Math.PI / 2;
    this.sealMesh.position.set(ALTAR_X, ALTAR_BASE_Y + 0.56, ALTAR_Z);
    this.sealMesh.renderOrder = 3;
    this.scene.add(this.sealMesh);
    this.disposables.push(sealGeo, sealMat);

    // 8. GPU Wind-Wave Grass & Wildflower Instances
    this.buildVegetation();

    // 9. Single-Batch Falling Sakura Petals & Unified Ambient+Skill Star Sparkles
    this.petals = new SakuraPetalBatch(this.scene, getTerrainHeight, 240);
    this.glows = new StarGlowBatch(this.scene, 1024);
  }

  private buildHorizonVistas(): void {
    const rng = makeRng(7711);
    const b = new SculptBuilder();
    const layers = [
      { radius: 96, colors: [0x79c6a0, 0x8ad2ac, 0x70ba94], heightBase: 13, count: 44 },
      { radius: 136, colors: [0x8ebce4, 0x9ec8ed, 0x81afd8], heightBase: 20, count: 46 },
      { radius: 180, colors: [0xa6b5ec, 0xb6c3f2, 0x98a8e3], heightBase: 27, count: 48 },
    ];

    for (let li = 0; li < layers.length; li++) {
      const layer = layers[li];
      for (let i = 0; i < layer.count; i++) {
        const a = (i / layer.count) * Math.PI * 2 + (rng() - 0.5) * 0.08;
        const r = layer.radius + (rng() - 0.5) * 10;
        const x = Math.sin(a) * r;
        const z = Math.cos(a) * r;
        // Keep southern vista slightly lower & wider so horizon sky feels expansive
        const southDip = z > 35 ? 0.54 : 1.0;
        const h = (layer.heightBase + rng() * 12) * southDip;
        const w = 13 + rng() * 16;
        const col = layer.colors[i % layer.colors.length];
        b.lathe(
          x,
          -6,
          z,
          [
            [0, w, w * 0.9, 0, 0, col],
            [h * 0.45, w * 0.55, w * 0.52, (rng() - 0.5) * 2, (rng() - 0.5) * 2, col],
            [h * 0.82, w * 0.22, w * 0.22, (rng() - 0.5) * 2, (rng() - 0.5) * 2, col],
            [h, w * 0.06, w * 0.06, 0, 0, 0xf2f8ff],
          ],
          7,
          col,
          KIND_STONE,
        );
      }
    }

    // 4 Distant Floating Sky Islands in northern background framed cleanly in panorama & altar views
    const islands = [
      { x: -34, y: 19, z: -64, s: 1.1 },
      { x: 28, y: 21, z: -66, s: 1.25 },
      { x: -9, y: 23, z: -76, s: 1.05 },
      { x: 18, y: 16, z: -54, s: 0.85 },
    ];
    for (const isl of islands) {
      b.push(isl.x, isl.y, isl.z, 0.4, isl.s);
      b.lathe(
        0,
        0,
        0,
        [
          [-6.2, 0.1, 0.1, 0, 0, 0xa892a5],
          [-2.4, 2.8, 2.5, 0.2, 0, 0xcab4a9],
          [-0.2, 5.2, 4.7, 0, 0, 0xdccbb9],
          [0.5, 5.5, 5.0, 0, 0, 0x8ad882],
          [0.85, 0, 0, 0, 0, 0xa7e798],
        ],
        8,
        0xcab4a9,
        KIND_STONE,
      );
      b.crystal(0.4, 2.4, -0.3, 0.62, 1.5, 0x45dfed, 0xdffbff, KIND_CRYSTAL, 6);
      b.ball(-2.2, 1.9, 1.1, 1.6, 1.2, 1.5, 0xffb4d2, 10, 6, KIND_SAKURA);
      b.ball(2.3, 1.6, -1.2, 1.4, 1.1, 1.4, 0x82dc8a, 10, 6, KIND_FOLIAGE);
      b.pop();
    }

    const horizonMat = createSculptMaterial(this.env, { doubleSide: false, cutaway: false });
    const mesh = b.mount(this.scene, horizonMat, 'HorizonMountainsAndIslands');
    this.disposables.push(mesh.geometry, horizonMat);
  }

  private buildArchitecture(mat: THREE.ShaderMaterial): void {
    const b = new SculptBuilder();
    const stoneCream = 0xe7d6c2;
    const stoneMid = 0xd2beaa;
    const stoneMoss = 0xbbc6b0;
    const woodWarm = 0xc68a57;
    const woodDark = 0x8c5c43;
    const goldTrim = 0xf2c56b;
    const roofBlue = 0x62b7e5;

    // --- 1. Lower Tier Arched Timber-Stone Bridge (X = -2.0, Z = 10.4..25.4) ---
    for (const px of [BRIDGE_CENTER_X - 1.95, BRIDGE_CENTER_X + 1.95]) {
      for (const pz of [14.3, 21.5]) {
        b.box(px, -0.35, pz, 0.92, 2.6, 1.15, stoneMid, KIND_STONE, 0.08);
        b.box(px, 0.92, pz, 1.05, 0.24, 1.28, stoneCream, KIND_STONE, 0.04);
      }
    }
    // End Stone Abutments flush with meadow banks (top at y = 0.56)
    for (const az of [BRIDGE_Z_START - 0.1, BRIDGE_Z_END + 0.1]) {
      b.box(BRIDGE_CENTER_X, 0.04, az, 4.9, 1.04, 1.25, stoneMid, KIND_STONE, 0.06);
    }

    // Wooden Planks & Railings along exact bridge arch profile
    const plankCount = 26;
    for (let i = 0; i <= plankCount; i++) {
      const t = i / plankCount;
      const z = BRIDGE_Z_START + t * (BRIDGE_Z_END - BRIDGE_Z_START);
      const y = getBridgeDeckY(BRIDGE_CENTER_X, z) ?? 0.62;
      const col = i % 2 === 0 ? woodWarm : 0xd29764;
      b.box(BRIDGE_CENTER_X, y - 0.08, z, 4.55, 0.16, 0.48, col, KIND_WOOD, 0.03);
      if (i < plankCount) {
        const zNext = BRIDGE_Z_START + ((i + 1) / plankCount) * (BRIDGE_Z_END - BRIDGE_Z_START);
        const yNext = getBridgeDeckY(BRIDGE_CENTER_X, zNext) ?? 0.62;
        for (const sx of [-2.12, 2.12]) {
          b.beam(
            [BRIDGE_CENTER_X + sx, y - 0.22, z],
            [BRIDGE_CENTER_X + sx, yNext - 0.22, zNext],
            0.14,
            0.14,
            woodDark,
            6,
            KIND_WOOD,
          );
          b.beam(
            [BRIDGE_CENTER_X + sx, y + 0.88, z],
            [BRIDGE_CENTER_X + sx, yNext + 0.88, zNext],
            0.09,
            0.09,
            woodWarm,
            6,
            KIND_WOOD,
          );
        }
      }
      if (i % 5 === 0) {
        for (const sx of [-2.12, 2.12]) {
          const isEnd = i === 0 || i === plankCount;
          if (isEnd) {
            b.box(BRIDGE_CENTER_X + sx, y + 0.55, z, 0.46, 1.32, 0.46, stoneCream, KIND_STONE, 0.05);
            b.box(BRIDGE_CENTER_X + sx, y + 1.24, z, 0.54, 0.14, 0.54, goldTrim, KIND_GOLD, 0.03);
            b.crystal(BRIDGE_CENTER_X + sx, y + 1.56, z, 0.19, 0.28, 0x45e3f5, 0xebffff, KIND_CRYSTAL, 6);
          } else {
            b.box(BRIDGE_CENTER_X + sx, y + 0.44, z, 0.18, 0.96, 0.18, woodDark, KIND_WOOD, 0.02);
          }
        }
      }
    }

    // Bridge entrance lanterns illuminate the bridge at dawn & dusk
    this.dynamicLamps.push(
      { x: BRIDGE_CENTER_X - 2.1, y: 2.3, z: BRIDGE_Z_START, r: 9.5, color: [0.35, 0.88, 1.0], power: 0.42, phase: 0.3 },
      { x: BRIDGE_CENTER_X + 2.1, y: 2.3, z: BRIDGE_Z_END, r: 9.5, color: [0.35, 0.88, 1.0], power: 0.42, phase: 1.7 },
    );

    // --- 2. Rustic Meadow Fences, Signpost & Creek Stepping Stones ---
    const fenceRun = (x0: number, z0: number, x1: number, z1: number, posts: number) => {
      for (let i = 0; i <= posts; i++) {
        const t = i / posts;
        const fx = x0 + (x1 - x0) * t;
        const fz = z0 + (z1 - z0) * t;
        const fy = getTerrainHeight(fx, fz);
        b.box(fx, fy + 0.52, fz, 0.18, 1.15, 0.18, woodDark, KIND_WOOD, 0.02);
        b.box(fx, fy + 1.12, fz, 0.24, 0.1, 0.24, goldTrim, KIND_GOLD, 0.02);
        if (i < posts) {
          const nx = x0 + (x1 - x0) * ((i + 1) / posts);
          const nz = z0 + (z1 - z0) * ((i + 1) / posts);
          const ny = getTerrainHeight(nx, nz);
          for (const ry of [0.36, 0.78]) {
            b.beam([fx, fy + ry, fz], [nx, ny + ry, nz], 0.065, 0.065, woodWarm, 5, KIND_WOOD);
          }
        }
      }
    };
    fenceRun(-5.8, 26.2, -5.8, 33.4, 3);
    fenceRun(1.8, 26.2, 1.8, 33.4, 3);

    // Cute directional signpost near south bridge entrance
    const spX = 1.4;
    const spZ = 25.8;
    const spY = getTerrainHeight(spX, spZ);
    b.cyl(spX, spY, spZ, 0.13, 0.11, 2.35, woodDark, 7, KIND_WOOD);
    b.box(spX + 0.45, spY + 1.95, spZ, 1.15, 0.34, 0.11, woodWarm, KIND_WOOD, 0.03, 0.2);
    b.box(spX - 0.38, spY + 1.5, spZ, 1.05, 0.32, 0.11, 0xf3d19a, KIND_WOOD, 0.03, -0.22);

    // East shallow creek stepping stones & riverside boulders
    const steppingPts: Array<[number, number, number]> = [
      [12.2, 12.6, 0.85],
      [12.8, 14.3, 0.78],
      [13.4, 16.0, 0.92],
      [13.9, 17.8, 0.82],
      [14.2, 19.6, 0.88],
      [14.0, 21.4, 0.8],
    ];
    for (const [sx, sz, sr] of steppingPts) {
      b.cyl(sx, -0.58, sz, sr * 1.1, sr * 0.95, 0.46, stoneCream, 8, KIND_STONE);
    }

    const boulderCoords: Array<[number, number, number, number, number]> = [
      [-11.5, 13.5, 1.4, 0.9, 1.1],
      [-9.8, 22.8, 1.2, 0.85, 1.0],
      [6.5, 12.8, 1.5, 1.0, 1.2],
      [9.5, 22.4, 1.7, 1.1, 1.3],
      [-15.2, 8.2, 1.8, 1.35, 1.4],
      [13.6, 7.6, 1.6, 1.2, 1.4],
      [-11.2, -16.4, 2.4, 2.1, 2.0],
      [9.8, -16.1, 2.6, 2.2, 2.1],
      [15.6, -15.8, 2.2, 1.8, 1.8],
      [-17.4, -15.9, 2.1, 1.7, 1.9],
      [-23.5, 16.2, 1.9, 1.2, 1.6],
      [25.2, 14.5, 2.2, 1.3, 1.7],
    ];
    const rng = makeRng(4419);
    for (const [bx, bz, rx, ry, rz] of boulderCoords) {
      const by = getTerrainHeight(bx, bz) + ry * 0.28;
      b.push(bx, by, bz, rng() * Math.PI * 2, [rx, ry, rz]);
      b.ball(0, 0, 0, 1, 0.82, 0.92, stoneMoss, 8, 5, KIND_STONE);
      b.ball(0.45, -0.18, 0.3, 0.55, 0.48, 0.5, stoneMid, 7, 4, KIND_STONE);
      b.pop();
    }

    // --- 3. Mid-Tier Blossom Plaza Rim & Wooden Benches (X = 2.45, Z = -1.5) ---
    const py = getTerrainHeight(PLAZA_CENTER_X, PLAZA_CENTER_Z);
    for (let i = 0; i < 16; i++) {
      const a = (i / 16) * Math.PI * 2;
      const sx = Math.cos(a) * (PLAZA_RADIUS + 0.3);
      const sz = Math.sin(a) * (PLAZA_RADIUS + 0.3);
      // Leave generous openings along the N-S walkway
      if (Math.abs(sx) < 2.3) continue;
      b.box(
        PLAZA_CENTER_X + sx,
        py + 0.22,
        PLAZA_CENTER_Z + sz,
        1.5,
        0.48,
        0.55,
        stoneCream,
        KIND_STONE,
        0.05,
        -a + Math.PI / 2,
      );
    }

    // Two cozy timber benches flanking Blossom Plaza
    for (const side of [-1, 1]) {
      const bx = PLAZA_CENTER_X + side * 4.4;
      const bz = PLAZA_CENTER_Z;
      const by = getTerrainHeight(bx, bz);
      b.push(bx, by, bz, side * Math.PI * 0.5);
      b.box(0, 0.42, 0, 2.2, 0.14, 0.72, woodWarm, KIND_WOOD, 0.03);
      b.box(0, 0.88, -0.32, 2.2, 0.5, 0.12, woodWarm, KIND_WOOD, 0.03);
      for (const lx of [-0.88, 0.88]) {
        b.box(lx, 0.22, 0, 0.16, 0.44, 0.65, woodDark, KIND_WOOD, 0.02);
      }
      b.pop();
    }

    // --- 4. Pastel Breeze Windmill Pavilion on East Knoll (18.5, -2.5) ---
    const wx = 18.5;
    const wz = -2.5;
    const wy = getTerrainHeight(wx, wz) - 0.15;
    b.push(wx, wy, wz, -0.55);
    b.cyl(0, 0, 0, 3.6, 3.3, 1.0, stoneMid, 12, KIND_STONE);
    b.cyl(0, 1.0, 0, 3.0, 2.25, 5.2, 0xfff6ea, 12, KIND_STONE);
    // Timber ring trims & wooden cross-beams
    b.cyl(0, 3.2, 0, 2.75, 2.75, 0.28, woodWarm, 12, KIND_WOOD);
    b.cyl(0, 6.1, 0, 2.45, 2.45, 0.3, woodDark, 12, KIND_WOOD);
    for (let i = 0; i < 6; i++) {
      const a = (i / 6) * Math.PI * 2;
      b.beam(
        [Math.sin(a) * 2.95, 1.0, Math.cos(a) * 2.95],
        [Math.sin(a) * 2.28, 6.1, Math.cos(a) * 2.28],
        0.13,
        0.11,
        woodDark,
        6,
        KIND_WOOD,
      );
    }
    // Conical Pastel Cerulean Roof + Gold Spire
    b.lathe(
      0,
      6.3,
      0,
      [
        [0, 2.95, 2.95, 0, 0, 0x4ca6d8],
        [1.1, 1.85, 1.85, 0, 0, roofBlue],
        [2.3, 0.68, 0.68, 0, 0, 0x8bd5f9],
        [3.1, 0.05, 0.05, 0, 0, goldTrim],
      ],
      12,
      roofBlue,
      KIND_STONE,
    );
    b.cyl(0, 9.3, 0, 0.18, 0.04, 0.85, goldTrim, 8, KIND_GOLD);
    // Wooden arched doorway & warm lit windows
    b.box(0, 2.1, 2.75, 1.15, 2.1, 0.45, woodDark, KIND_WOOD, 0.05);
    b.box(0, 4.4, 2.42, 0.72, 0.92, 0.25, 0xffd27d, KIND_RUNE, 0.03);
    b.box(-1.6, 4.4, 1.75, 0.66, 0.85, 0.25, 0xffd27d, KIND_RUNE, 0.03, -0.7);
    b.pop();

    // --- 5. Upper Tier 14-Step Sanctuary Staircase (X = -1.5, Z = -12.2..-20.6) ---
    const dzStep = (STAIR_Z_BOTTOM - STAIR_Z_TOP) / STAIR_STEPS;
    for (let i = 0; i < STAIR_STEPS; i++) {
      const zCenter = STAIR_Z_BOTTOM - (i + 0.5) * dzStep;
      const yTop = getStairDeckY(STAIR_CENTER_X, zCenter) ?? 2.2;
      b.box(
        STAIR_CENTER_X,
        yTop - 0.16,
        zCenter,
        5.2,
        0.34,
        dzStep + 0.08,
        i % 2 === 0 ? stoneCream : 0xdccbb7,
        KIND_STONE,
        0.04,
      );
    }
    // Stepped Stone Balustrades & 6 Rune Lantern Pillars
    for (const side of [-1, 1]) {
      const rx = STAIR_CENTER_X + side * 2.85;
      for (const lz of [STAIR_Z_BOTTOM + 0.2, (STAIR_Z_BOTTOM + STAIR_Z_TOP) * 0.5, STAIR_Z_TOP - 0.2]) {
        const ly = getTerrainHeight(rx, lz);
        b.box(rx, ly + 0.78, lz, 0.72, 1.56, 0.72, stoneMid, KIND_STONE, 0.06);
        b.box(rx, ly + 1.62, lz, 0.86, 0.2, 0.86, stoneCream, KIND_STONE, 0.04);
        b.box(rx, ly + 1.98, lz, 0.42, 0.5, 0.42, 0x57ebff, KIND_RUNE, 0.04);
        b.box(rx, ly + 2.34, lz, 0.76, 0.24, 0.76, goldTrim, KIND_GOLD, 0.04);
        this.dynamicLamps.push({
          x: rx,
          y: ly + 2.1,
          z: lz,
          r: 7.5,
          color: [0.35, 0.88, 1.0],
          power: 0.24,
          phase: lz,
        });
      }
      b.beam(
        [rx, 2.5, STAIR_Z_BOTTOM],
        [rx, ALTAR_BASE_Y + 0.5, STAIR_Z_TOP],
        0.24,
        0.24,
        stoneCream,
        6,
        KIND_STONE,
      );
    }

    // --- 6. Upper Sanctuary Crystal Altar Dais & Ruin Colonade (-1.5, 5.25, -27.5) ---
    b.push(ALTAR_X, ALTAR_BASE_Y, ALTAR_Z);
    b.cyl(0, 0, 0, 4.9, 4.7, 0.34, stoneMid, 8, KIND_STONE, Math.PI / 8);
    b.cyl(0, 0.34, 0, 3.6, 3.45, 0.32, stoneCream, 8, KIND_STONE, Math.PI / 8);
    b.cyl(0, 0.66, 0, 2.2, 2.0, 0.38, 0xeee0ce, 8, KIND_STONE, Math.PI / 8);
    b.torus(0, 1.02, 0, 2.05, 0.09, goldTrim, KIND_GOLD, 28, 6, 'xz');

    // 6 Fluted Ivory Ruin Columns in a grand crescent behind & beside the Altar
    const colAngles = [-2.55, -2.0, -1.35, 1.35, 2.0, 2.55];
    const colHeights = [4.9, 6.2, 4.1, 4.3, 6.2, 4.7];
    for (let i = 0; i < colAngles.length; i++) {
      const a = colAngles[i];
      const r = 6.9;
      const cx = Math.sin(a) * r;
      const cz = Math.cos(a) * r;
      const ch = colHeights[i];
      b.box(cx, 0.25, cz, 1.25, 0.52, 1.25, stoneMid, KIND_STONE, 0.06);
      b.cyl(cx, 0.5, cz, 0.44, 0.37, ch, stoneCream, 10, KIND_STONE);
      b.box(cx, 0.5 + ch + 0.16, cz, 1.15, 0.32, 1.15, goldTrim, KIND_GOLD, 0.05);
      if (i % 2 === 1) {
        b.crystal(cx, 0.5 + ch + 0.72, cz, 0.24, 0.42, 0x45e5f6, 0xebffff, KIND_CRYSTAL, 6);
      }
    }

    // Twin Carved Sandstone Rune Lintels linking rear pillars
    b.beam(
      [Math.sin(-2.0) * 6.9, 6.7, Math.cos(-2.0) * 6.9],
      [Math.sin(-2.55) * 6.9, 5.45, Math.cos(-2.55) * 6.9],
      0.34,
      0.32,
      stoneCream,
      6,
      KIND_STONE,
    );
    b.beam(
      [Math.sin(2.0) * 6.9, 6.7, Math.cos(2.0) * 6.9],
      [Math.sin(2.55) * 6.9, 5.25, Math.cos(2.55) * 6.9],
      0.34,
      0.32,
      stoneCream,
      6,
      KIND_STONE,
    );
    b.pop();

    // Primary Azure Resonance Crystal Light on the Altar
    this.dynamicLamps.push({
      x: ALTAR_X,
      y: ALTAR_BASE_Y + 2.7,
      z: ALTAR_Z,
      r: 12.5,
      color: [0.30, 0.88, 1.0],
      power: 0.58,
      phase: 0,
    });

    b.mount(this.staticShadowGroup, mat, 'SouthwindArchitecture');
  }

  private buildTrees(mat: THREE.ShaderMaterial): void {
    const b = new SculptBuilder();
    const trunkDark = 0x7d5548;
    const trunkLight = 0x9b6e59;
    const sakuraTones = [0xffb4d2, 0xffcbe0, 0xffdfed, 0xff9fc6];
    const greenTones = [0x84dd8b, 0xa2ec97, 0x6cd084, 0xbcf4a1];

    const addTree = (
      x: number,
      z: number,
      scale: number,
      isSakura: boolean,
      seed: number,
    ) => {
      const rng = makeRng(seed);
      const y = getTerrainHeight(x, z) - 0.12;
      const palette = isSakura ? sakuraTones : greenTones;
      const kind = isSakura ? KIND_SAKURA : KIND_FOLIAGE;
      const leanX = (rng() - 0.5) * 0.55 * scale;
      const leanZ = (rng() - 0.5) * 0.55 * scale;
      const trunkH = (2.6 + rng() * 0.6) * scale;

      b.beam([x, y, z], [x + leanX * 0.5, y + trunkH * 0.55, z + leanZ * 0.5], 0.36 * scale, 0.25 * scale, trunkDark, 7, KIND_WOOD);
      b.beam(
        [x + leanX * 0.5, y + trunkH * 0.55, z + leanZ * 0.5],
        [x + leanX, y + trunkH, z + leanZ],
        0.25 * scale,
        0.14 * scale,
        trunkLight,
        6,
        KIND_WOOD,
      );

      // 6 Fluffy overlapping rounded blossom / foliage clusters
      const clusters: Array<[number, number, number, number]> = [
        [0, trunkH + 0.65 * scale, 0, 1.55],
        [-1.15 * scale, trunkH + 0.1 * scale, 0.45 * scale, 1.25],
        [1.15 * scale, trunkH + 0.15 * scale, -0.35 * scale, 1.28],
        [0.35 * scale, trunkH + 0.25 * scale, 1.05 * scale, 1.18],
        [-0.45 * scale, trunkH + 0.25 * scale, -1.05 * scale, 1.18],
        [0.1 * scale, trunkH + 1.25 * scale, 0.15 * scale, 1.05],
      ];
      for (let i = 0; i < clusters.length; i++) {
        const [ox, oy, oz, rad] = clusters[i];
        const col = palette[(i + Math.floor(rng() * 3)) % palette.length];
        b.ball(
          x + leanX + ox,
          y + oy,
          z + leanZ + oz,
          rad * scale * (0.95 + rng() * 0.15),
          rad * scale * (0.76 + rng() * 0.12),
          rad * scale * (0.95 + rng() * 0.15),
          col,
          14,
          8,
          kind,
        );
      }
    };

    // Curated tree placements framing creek, plaza, windmill knoll, and sanctuary cliff (zero water or camera occlusion)
    const treePlacements: Array<[number, number, number, boolean]> = [
      // South creek banks & bridge entrance
      [-12.8, 25.4, 1.08, true],
      [9.4, 28.8, 1.15, false],
      [-16.2, 23.6, 1.22, false],
      [16.2, 26.2, 1.05, true],
      [-19.4, 6.2, 1.15, true],
      [-9.5, 9.2, 1.02, false],
      [7.8, 9.6, 1.12, true],
      [17.8, 10.2, 1.18, false],

      // Mid-tier Sakura Blossom Plaza & Meadow Groves
      [-4.2, -1.2, 1.24, true],
      [9.4, -0.8, 1.28, true],
      [8.2, -6.4, 1.1, false],
      [-8.8, -5.8, 1.16, true],
      [-15.8, -1.5, 1.3, false],
      [-19.5, 3.4, 1.12, true],
      [-24.0, -5.5, 1.25, false],
      [13.4, 3.2, 1.08, true],
      [23.5, 2.5, 1.22, false],
      [24.8, -8.5, 1.28, true],
      [14.2, -9.8, 1.12, false],

      // Upper Sanctuary Cliff Framing Trees
      [-9.8, -21.2, 1.15, true],
      [7.4, -21.6, 1.18, true],
      [-13.5, -28.0, 1.25, false],
      [11.2, -28.8, 1.22, true],
      [-7.2, -34.2, 1.15, false],
      [5.5, -34.8, 1.18, true],
      [-22.2, -23.5, 1.32, false],
      [21.4, -23.0, 1.28, false],

      // Outer Scenic Backdrop Groves
      [-28.5, -14.2, 1.35, true],
      [29.2, -14.8, 1.32, false],
      [-27.5, 21.8, 1.25, false],
      [28.5, 22.4, 1.22, true],
    ];

    for (let i = 0; i < treePlacements.length; i++) {
      const [tx, tz, sc, sak] = treePlacements[i];
      if (getRiverSignedDist(tx, tz) < 2.2) continue;
      addTree(tx, tz, sc, sak, 1100 + i * 37);
    }

    b.mount(this.staticShadowGroup, mat, 'SouthwindSakuraAndTrees');
  }

  private buildAnimatedLandmarks(mat: THREE.ShaderMaterial): void {
    // 1. Levitating Azure Resonance Crystal & Orbiting Shards
    this.crystalGroup.position.set(ALTAR_X, ALTAR_BASE_Y + 2.85, ALTAR_Z);
    const coreBuilder = new SculptBuilder();
    coreBuilder.crystal(0, 0, 0, 0.72, 1.52, 0x26d8ec, 0xe8fdff, KIND_CRYSTAL, 6);
    for (let i = 0; i < 4; i++) {
      const a = (i / 4) * Math.PI * 2;
      coreBuilder.crystal(
        Math.cos(a) * 1.48,
        Math.sin(i * 1.7) * 0.3,
        Math.sin(a) * 1.48,
        0.22,
        0.48,
        0x5cefff,
        0xffffff,
        KIND_CRYSTAL,
        5,
      );
    }
    const coreMesh = coreBuilder.mount(this.crystalGroup, mat, 'CrystalCoreCluster');
    this.disposables.push(coreMesh.geometry);

    // Dual counter-rotating rune & gold rings
    const outerB = new SculptBuilder();
    outerB.torus(0, 0, 0, 2.15, 0.055, 0xf6cb6b, KIND_GOLD, 36, 6, 'xz');
    const outerM = outerB.mount(this.ringOuter, mat, 'CrystalOuterRing');
    this.disposables.push(outerM.geometry);
    this.ringOuter.position.set(ALTAR_X, ALTAR_BASE_Y + 2.85, ALTAR_Z);
    this.ringOuter.rotation.set(0.32, 0, 0.18);

    const innerB = new SculptBuilder();
    innerB.torus(0, 0, 0, 1.68, 0.048, 0x6ef6ff, KIND_RUNE, 32, 6, 'xz');
    const innerM = innerB.mount(this.ringInner, mat, 'CrystalInnerRing');
    this.disposables.push(innerM.geometry);
    this.ringInner.position.set(ALTAR_X, ALTAR_BASE_Y + 2.85, ALTAR_Z);
    this.ringInner.rotation.set(-0.42, 0, -0.25);

    this.scene.add(this.crystalGroup, this.ringOuter, this.ringInner);

    // 2. Windmill Spinning 4-Blade Cloth Sails
    const wx = 18.5;
    const wz = -2.5;
    const wy = getTerrainHeight(wx, wz) - 0.15;
    this.windmillRotor.position.set(wx, wy + 5.75, wz);
    this.windmillRotor.rotation.y = -0.55;
    // Offset rotor slightly forward out of the windmill turret face along local +Z
    const hub = new THREE.Group();
    hub.position.set(0, 0, 2.55);
    this.windmillRotor.add(hub);

    const sailB = new SculptBuilder();
    sailB.beam([0, 0, -0.45], [0, 0, 0.25], 0.34, 0.22, 0xf2c56b, 8, KIND_GOLD, true);
    for (let i = 0; i < 4; i++) {
      const a = (i / 4) * Math.PI * 2;
      sailB.push(0, 0, 0.08, 0, 1, 0, a);
      sailB.beam([0, 0.1, 0], [0, 3.65, 0], 0.08, 0.055, 0x8c5c43, 6, KIND_WOOD);
      sailB.box(0.48, 2.2, 0.04, 0.85, 2.45, 0.045, 0xfff8ef, KIND_STONE, 0.01);
      sailB.box(0.48, 2.2, 0.06, 0.78, 0.22, 0.05, 0x7fd4fa, KIND_STONE, 0.01);
      sailB.pop();
    }
    const sailMesh = sailB.mount(hub, mat, 'WindmillSails');
    this.disposables.push(sailMesh.geometry);
    this.scene.add(this.windmillRotor);
  }

  private buildVegetation(): void {
    const rng = makeRng(8842);
    const dummy = new THREE.Object3D();

    // 1. ~4,600 GPU Wind-Wave Grass Tufts (avoid roads, plazas, cliff faces, and river)
    const maxGrass = 4600;
    const grassGeo = createGrassTuftGeometry();
    const grassTintArray = new Float32Array(maxGrass * 3);
    const grassMat = createWindGrassMaterial(this.env);
    const grassMesh = new THREE.InstancedMesh(grassGeo, grassMat, maxGrass);
    grassMesh.name = 'WindGrassMeadow';
    grassMesh.frustumCulled = false;

    const grassPalette = [0x82dc7f, 0x99e78d, 0x74ce83, 0xb2ef98];
    const tmpCol = new THREE.Color();
    let gCount = 0;

    for (let attempt = 0; attempt < 20000 && gCount < maxGrass; attempt++) {
      const gx = (rng() - 0.5) * 78;
      const gz = (rng() - 0.5) * 78;
      if (getRiverSignedDist(gx, gz) < 1.15) continue;
      if (roadDistance(gx, gz) < 2.25) continue;
      if (Math.hypot(gx - 18.5, gz + 2.5) < 4.2) continue;
      const [, ny] = getTerrainNormal(gx, gz);
      if (ny < 0.89) continue;

      const gy = getTerrainHeight(gx, gz) - 0.03;
      dummy.position.set(gx, gy, gz);
      dummy.rotation.set(0, rng() * Math.PI * 2, 0);
      const sc = 0.78 + rng() * 0.72;
      dummy.scale.set(sc, sc * (0.85 + rng() * 0.5), sc);
      dummy.updateMatrix();
      grassMesh.setMatrixAt(gCount, dummy.matrix);

      tmpCol.setHex(grassPalette[attempt % grassPalette.length], THREE.SRGBColorSpace);
      const lift = 0.92 + rng() * 0.16;
      grassTintArray[gCount * 3] = tmpCol.r * lift;
      grassTintArray[gCount * 3 + 1] = tmpCol.g * lift;
      grassTintArray[gCount * 3 + 2] = tmpCol.b * lift;
      gCount++;
    }
    grassGeo.setAttribute('instanceTint', new THREE.InstancedBufferAttribute(grassTintArray, 3));
    grassMesh.count = gCount;
    grassMesh.instanceMatrix.needsUpdate = true;
    this.scene.add(grassMesh);
    this.disposables.push(grassGeo, grassMat);

    // 2. ~720 Pastel Wildflowers clustered near paths & trees
    const maxFlowers = 720;
    const flowerGeo = createWildflowerGeometry();
    const flowerTintArray = new Float32Array(maxFlowers * 3);
    const flowerMat = createWildflowerMaterial(this.env);
    const flowerMesh = new THREE.InstancedMesh(flowerGeo, flowerMat, maxFlowers);
    flowerMesh.name = 'PastelWildflowers';
    flowerMesh.frustumCulled = false;

    const flowerPalette = [0xffa6d0, 0xfff08a, 0x99e8ff, 0xffffff, 0xd8b4fe];
    let fCount = 0;

    for (let attempt = 0; attempt < 9000 && fCount < maxFlowers; attempt++) {
      const fx = (rng() - 0.5) * 72;
      const fz = (rng() - 0.5) * 72;
      if (getRiverSignedDist(fx, fz) < 1.2) continue;
      if (roadDistance(fx, fz) < 2.2) continue;
      if (Math.hypot(fx - 18.5, fz + 2.5) < 4.2) continue;
      const [, ny] = getTerrainNormal(fx, fz);
      if (ny < 0.9) continue;

      const fy = getTerrainHeight(fx, fz) - 0.02;
      dummy.position.set(fx, fy, fz);
      dummy.rotation.set((rng() - 0.5) * 0.16, rng() * Math.PI * 2, (rng() - 0.5) * 0.16);
      dummy.scale.setScalar(0.82 + rng() * 0.55);
      dummy.updateMatrix();
      flowerMesh.setMatrixAt(fCount, dummy.matrix);

      tmpCol.setHex(flowerPalette[attempt % flowerPalette.length], THREE.SRGBColorSpace);
      flowerTintArray[fCount * 3] = tmpCol.r;
      flowerTintArray[fCount * 3 + 1] = tmpCol.g;
      flowerTintArray[fCount * 3 + 2] = tmpCol.b;
      fCount++;
    }
    flowerGeo.setAttribute('instanceTint', new THREE.InstancedBufferAttribute(flowerTintArray, 3));
    flowerMesh.count = fCount;
    flowerMesh.instanceMatrix.needsUpdate = true;
    this.scene.add(flowerMesh);
    this.disposables.push(flowerGeo, flowerMat);
  }

  public addTransientLight(
    x: number,
    y: number,
    z: number,
    r: number,
    color: [number, number, number],
    power: number,
  ): void {
    this.transientLamps.push({ x, y, z, r, color, power, phase: 0 });
  }

  public update(dt: number, elapsed: number, focusPos: THREE.Vector3, cameraPos: THREE.Vector3): void {
    // Keep sky dome centered on camera
    this.skyDome.position.copy(cameraPos);
    this.env.uHeroFocus.value.copy(focusPos);

    // Animate Crystal Core, Rune Rings, Magic Seal & Windmill Sails
    const hover = Math.sin(elapsed * 2.1) * 0.28;
    this.crystalGroup.position.y = ALTAR_BASE_Y + 2.95 + hover;
    this.crystalGroup.rotation.y = elapsed * 0.52;

    this.ringOuter.position.y = ALTAR_BASE_Y + 2.95 + hover * 0.5;
    this.ringOuter.rotation.y = -elapsed * 0.72;
    this.ringInner.position.y = ALTAR_BASE_Y + 2.95 + hover * 0.5;
    this.ringInner.rotation.y = elapsed * 0.98;

    this.sealMesh.rotation.z = elapsed * 0.24;
    const sealPulse = 0.94 + 0.08 * Math.sin(elapsed * 2.5);
    this.sealMesh.scale.setScalar(sealPulse);
    (this.sealMesh.material as THREE.MeshBasicMaterial).opacity = 0.55 + 0.2 * this.env.uMood.value;

    const rotorHub = this.windmillRotor.children[0];
    if (rotorHub) rotorHub.rotation.z = -elapsed * 0.55;

    // Select Top-4 closest dynamic + combat transient lights for uPointLights[4]
    const allLamps = [...this.transientLamps, ...this.dynamicLamps];
    const sorted = allLamps
      .map((l) => {
        const dx = focusPos.x - l.x;
        const dz = focusPos.z - l.z;
        const distSq = dx * dx + dz * dz;
        return { l, score: l.power / (1 + distSq * 0.014) };
      })
      .sort((a, b) => b.score - a.score);

    for (let i = 0; i < 4; i++) {
      const item = sorted[i];
      if (item) {
        const { l } = item;
        const flicker = l.phase === 0 ? 1.0 : 0.92 + 0.08 * Math.cos(elapsed * 3.8 + l.phase);
        const moodBoost = 1.0 + 0.35 * this.env.uMood.value;
        this.env.uPointLights.value[i].set(l.x, l.y, l.z, 1 / (l.r * l.r));
        this.env.uPointColors.value[i].set(
          l.color[0] * l.power * flicker * moodBoost,
          l.color[1] * l.power * flicker * moodBoost,
          l.color[2] * l.power * flicker * moodBoost,
        );
      } else {
        this.env.uPointLights.value[i].set(0, -1000, 0, 1);
        this.env.uPointColors.value[i].setScalar(0);
      }
    }
    this.transientLamps.length = 0;

    // Update falling sakura petals & single-batch additive sparkles
    this.petals.update(dt, elapsed, getTerrainHeight);
    this.emitAmbientSparkles(elapsed);
    this.glows.flush();
  }

  private emitAmbientSparkles(elapsed: number): void {
    // 1. Halo + rising cyan/gold sparkles around Crystal Altar
    this.glows.put(
      ALTAR_X,
      ALTAR_BASE_Y + 2.95 + Math.sin(elapsed * 2.1) * 0.28,
      ALTAR_Z,
      4.4,
      0x66eeff,
      0.34,
      1,
      0,
    );
    for (let i = 0; i < 36; i++) {
      const phase = ((elapsed * 0.32 + i * 0.19) % 1);
      const ang = elapsed * 0.7 + i * 1.47;
      const rad = 1.1 + (i % 5) * 0.68 + Math.sin(phase * Math.PI) * 0.5;
      const sx = ALTAR_X + Math.cos(ang) * rad;
      const sz = ALTAR_Z + Math.sin(ang) * rad;
      const sy = ALTAR_BASE_Y + 0.8 + phase * 4.8;
      const alpha = Math.sin(phase * Math.PI) * 0.85;
      this.glows.put(sx, sy, sz, 0.28 + (i % 3) * 0.09, i % 3 === 0 ? 0xffeb99 : 0x7ff6ff, alpha, 1, 1);
    }

    // 2. Gentle diamond sunbeams dancing on Emerald Creek surface
    for (let i = 0; i < 28; i++) {
      const cx = -28 + ((i * 2.15 + Math.sin(elapsed * 0.4 + i) * 1.5) % 56);
      const cz = 15.8 + Math.sin(cx * 0.08) * 2.2 + Math.cos(i * 2.3) * 2.4;
      const pulse = Math.max(0, Math.sin(elapsed * 2.8 + i * 1.9));
      this.glows.put(cx, -0.25, cz, 0.22 + pulse * 0.24, 0xfff8cf, pulse * 0.78, 1, 1);
    }

    // 3. Soft glow halos on staircase rune lanterns
    for (const lamp of this.dynamicLamps) {
      if (lamp.y > 4 && lamp.z < -10) {
        const p = 0.85 + 0.15 * Math.sin(elapsed * 3.1 + lamp.phase);
        this.glows.put(lamp.x, lamp.y, lamp.z, 1.35 * p, 0x72f2ff, 0.36, 1, 0);
      }
    }
    void clamp;
  }

  public dispose(): void {
    this.petals.dispose();
    this.glows.dispose();
    for (const d of this.disposables) d.dispose();
  }
}
