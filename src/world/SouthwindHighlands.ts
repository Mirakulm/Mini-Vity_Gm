import * as THREE from 'three';
import {
  ALTAR_ARENA_RADIUS,
  ALTAR_BASE_Y,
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
  EAST_PIER,
  LANDMARK_X,
  LANDMARK_Z,
  PLAZA_CENTER_X,
  PLAZA_CENTER_Z,
  PLAZA_RADIUS,
  RUINS_CENTER_X,
  RUINS_CENTER_Z,
  RUINS_RADIUS,
  STAIR_CENTER_X,
  STAIR_STEPS,
  STAIR_Z_BOTTOM,
  STAIR_Z_TOP,
  STEPPING_STONES_X,
  STEPPING_STONES_Z_END,
  STEPPING_STONES_Z_START,
  WEST_PIER,
  WORLD_HALF,
  getBridgeDeckY,
  getRiverSignedDist,
  getStairDeckY,
  getTerrainHeight,
  getTerrainNormal,
  getWalkableHeight,
  roadDistance,
  setActiveTerrainZone,
} from './TerrainHeightmap';
import { ZONE_CONFIGS, type ZoneConfig } from './ZoneConfigs';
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
  createZoneGroundTexture,
} from '../shaders/PastelGroundPainter';
import { SakuraPetalBatch, StarGlowBatch } from './ParticleBatches';
import type { ZoneId } from '../types';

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
  g.addColorStop(0.28, 'rgba(160, 245, 255, 0.72)');
  g.addColorStop(0.58, 'rgba(120, 210, 255, 0.28)');
  g.addColorStop(1, 'rgba(120, 210, 255, 0)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 128, 128);
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function buildTerrainGeometry(segX = 184, segZ = 184): THREE.BufferGeometry {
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

    p.push(x0, 0, z0, x1, 0, z0, xm + wm, ym, zm);
    uv.push(0, 0, 1, 0, 1, 0.52);
    p.push(xm + wm, ym, zm, xm - wm, ym, zm, x0, 0, z0);
    uv.push(1, 0.52, 0, 0.52, 0, 0);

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
  p.push(-0.024, 0, 0, 0.024, 0, 0, 0.018, 0.36, 0);
  uv.push(0, 0, 1, 0, 1, 0.35);
  p.push(0.018, 0.36, 0, -0.018, 0.36, 0, -0.024, 0, 0);
  uv.push(1, 0.35, 0, 0.35, 0, 0);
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
  public zoneId: ZoneId = 'southwind';

  // Persistent shared materials & meshes (reused across all 42 zone warps -> 0 shader compile stall!)
  private readonly haloTex: THREE.CanvasTexture;
  private readonly terrainMat: THREE.ShaderMaterial;
  private readonly waterMesh: THREE.Mesh;
  private readonly archMat: THREE.ShaderMaterial;
  private readonly foliageMat: THREE.ShaderMaterial;
  private readonly horizonMat: THREE.ShaderMaterial;
  private readonly grassMat: THREE.ShaderMaterial;
  private readonly flowerMat: THREE.ShaderMaterial;
  private readonly sealMesh: THREE.Mesh;
  private readonly petals: SakuraPetalBatch;

  private readonly crystalGroup = new THREE.Group();
  private readonly ringOuter = new THREE.Group();
  private readonly ringInner = new THREE.Group();
  private readonly windmillRotor = new THREE.Group();

  private readonly dynamicLamps: DynamicLamp[] = [];
  private readonly transientLamps: DynamicLamp[] = [];
  private readonly permanentDisposables: Array<{ dispose: () => void }> = [];
  private readonly zoneObjects: THREE.Object3D[] = [];
  private readonly zoneDisposables: Array<{ dispose: () => void }> = [];
  private hasSafeCampInZone = true;

  constructor(
    private readonly env: PastelEnvUniforms,
    initialZone: ZoneId = 'southwind',
  ) {
    this.staticShadowGroup.name = 'StaticShadowCasters';
    this.scene.add(this.staticShadowGroup);

    this.skyDome = createPastelSkyDome(env);
    this.scene.add(this.skyDome);

    this.haloTex = createSoftHaloTexture();

    const initCfg = ZONE_CONFIGS[initialZone] ?? ZONE_CONFIGS.southwind;
    setActiveTerrainZone(initialZone, initCfg.biome, initCfg.seed, Boolean(initCfg.safeCampCenter));
    const dummyGround = createZoneGroundTexture(initCfg, 64);
    const dummyDepth = createRiverDepthTexture(64);

    this.terrainMat = createTerrainMaterial(env, dummyGround);
    this.waterMesh = createCrystalWaterMesh(env, dummyDepth, initCfg.liquidMode);
    this.scene.add(this.waterMesh);

    this.archMat = createSculptMaterial(env, { doubleSide: true, cutaway: false });
    this.foliageMat = createSculptMaterial(env, { doubleSide: false, cutaway: true });
    this.horizonMat = createSculptMaterial(env, { doubleSide: false, cutaway: false });
    this.grassMat = createWindGrassMaterial(env);
    this.flowerMat = createWildflowerMaterial(env);

    const sealMat = new THREE.MeshBasicMaterial({
      map: this.haloTex,
      color: initCfg.arch.sealHex,
      transparent: true,
      opacity: 0.65,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      side: THREE.DoubleSide,
    });
    const sealGeo = new THREE.PlaneGeometry(11.5, 11.5);
    this.sealMesh = new THREE.Mesh(sealGeo, sealMat);
    this.sealMesh.rotation.x = -Math.PI / 2;
    this.sealMesh.position.set(ALTAR_MONUMENT_X, ALTAR_BASE_Y + 0.56, ALTAR_MONUMENT_Z);
    this.sealMesh.renderOrder = 3;
    this.scene.add(this.sealMesh);

    this.scene.add(this.crystalGroup, this.ringOuter, this.ringInner, this.windmillRotor);

    this.petals = new SakuraPetalBatch(this.scene, getTerrainHeight, 240);
    this.glows = new StarGlowBatch(this.scene, 1280);

    this.permanentDisposables.push(
      this.haloTex,
      this.terrainMat,
      this.waterMesh.geometry,
      this.waterMesh.material as THREE.Material,
      this.archMat,
      this.foliageMat,
      this.horizonMat,
      this.grassMat,
      this.flowerMat,
      sealGeo,
      sealMat,
    );

    dummyGround.dispose();
    dummyDepth.dispose();

    this.loadZone(initialZone);
  }

  public getZoneConfig(): ZoneConfig {
    return ZONE_CONFIGS[this.zoneId] ?? ZONE_CONFIGS.southwind;
  }

  public loadZone(zoneId: ZoneId): void {
    this.clearCurrentZone();
    const cfg = ZONE_CONFIGS[zoneId] ?? ZONE_CONFIGS.southwind;
    this.zoneId = cfg.id;
    this.hasSafeCampInZone = Boolean(cfg.safeCampCenter);
    setActiveTerrainZone(cfg.id, cfg.biome, cfg.seed, this.hasSafeCampInZone);

    // 1. Paint 140m ground texture & lagoon/lava depth map
    const groundTex = createZoneGroundTexture(cfg, 1024);
    const riverDepthTex = createRiverDepthTexture(256);
    this.zoneDisposables.push(groundTex, riverDepthTex);

    this.terrainMat.uniforms.uGroundMap.value = groundTex;
    this.terrainMat.uniforms.uWorldSpan.value = WORLD_HALF * 2;
    const waterMat = this.waterMesh.material as THREE.ShaderMaterial;
    waterMat.uniforms.uRiverDepth.value = riverDepthTex;
    waterMat.uniforms.uWorldSpan.value = WORLD_HALF * 2;
    waterMat.uniforms.uLiquidMode.value = cfg.liquidMode;

    // 2. 140m x 140m Zone 3D Terrain Mesh (1 DC)
    const terrainGeo = buildTerrainGeometry(184, 184);
    const terrainMesh = new THREE.Mesh(terrainGeo, this.terrainMat);
    terrainMesh.name = `Terrain_${cfg.id}`;
    this.staticShadowGroup.add(terrainMesh);
    this.zoneObjects.push(terrainMesh);
    this.zoneDisposables.push(terrainGeo);

    // 3. Horizon, Architecture (Camp, Bridge, Ruins, Arena, Landmark, Portals, Shrine), Trees, Animated Core, Vegetation
    this.buildHorizonVistas(cfg);
    this.buildArchitecture(cfg);
    this.buildTreesAndClusters(cfg);
    this.buildAnimatedLandmarks(cfg);
    this.buildVegetation(cfg);

    // 4. Update Seal & Particle Batch Theme
    (this.sealMesh.material as THREE.MeshBasicMaterial).color.setHex(cfg.arch.sealHex);
    this.petals.setTheme(cfg.vegetation.petalCols, cfg.particleRise);
  }

  private clearCurrentZone(): void {
    this.dynamicLamps.length = 0;
    for (const obj of this.zoneObjects) {
      obj.parent?.remove(obj);
    }
    this.zoneObjects.length = 0;

    this.crystalGroup.clear();
    this.ringOuter.clear();
    this.ringInner.clear();
    this.windmillRotor.clear();

    for (const d of this.zoneDisposables) {
      d.dispose();
    }
    this.zoneDisposables.length = 0;
  }

  private buildHorizonVistas(cfg: ZoneConfig): void {
    const rng = makeRng(7711 + cfg.seed * 131);
    const b = new SculptBuilder();
    const layers = [
      { radius: 126, colors: cfg.horizon.nearCols, heightBase: 17, count: 48 },
      { radius: 174, colors: cfg.horizon.midCols, heightBase: 26, count: 48 },
      { radius: 224, colors: cfg.horizon.farCols, heightBase: 36, count: 50 },
    ];

    for (const layer of layers) {
      for (let i = 0; i < layer.count; i++) {
        const a = (i / layer.count) * Math.PI * 2 + (rng() - 0.5) * 0.08;
        const r = layer.radius + (rng() - 0.5) * 12;
        const x = Math.sin(a) * r;
        const z = Math.cos(a) * r;
        const southDip = z > 52 ? 0.54 : 1.0;
        const h = (layer.heightBase + rng() * 16) * southDip;
        const w = 16 + rng() * 20;
        const col = layer.colors[i % layer.colors.length];
        const peakCol = cfg.horizon.peakCol;
        b.lathe(
          x,
          -6,
          z,
          [
            [0, w, w * 0.9, 0, 0, col],
            [h * 0.45, w * 0.55, w * 0.52, (rng() - 0.5) * 2, (rng() - 0.5) * 2, col],
            [h * 0.82, w * 0.22, w * 0.22, (rng() - 0.5) * 2, (rng() - 0.5) * 2, col],
            [h, w * 0.06, w * 0.06, 0, 0, peakCol],
          ],
          7,
          col,
          KIND_STONE,
        );
      }
    }

    const islands = [
      { x: -52, y: 24, z: -88, s: 1.3 },
      { x: 42, y: 26, z: -92, s: 1.45 },
      { x: -12, y: 29, z: -102, s: 1.2 },
      { x: 26, y: 20, z: -76, s: 1.0 },
    ];
    for (const isl of islands) {
      b.push(isl.x, isl.y, isl.z, 0.4, isl.s);
      b.lathe(
        0,
        0,
        0,
        [
          [-6.2, 0.1, 0.1, 0, 0, cfg.arch.stoneMid],
          [-2.4, 2.8, 2.5, 0.2, 0, cfg.arch.stoneMid],
          [-0.2, 5.2, 4.7, 0, 0, cfg.arch.stoneLight],
          [0.5, 5.5, 5.0, 0, 0, cfg.horizon.islandCanopyB],
          [0.85, 0, 0, 0, 0, cfg.horizon.islandCanopyB],
        ],
        8,
        cfg.arch.stoneMid,
        KIND_STONE,
      );
      b.crystal(0.4, 2.4, -0.3, 0.68, 1.6, cfg.horizon.islandCrystal, 0xffffff, KIND_CRYSTAL, 6);
      b.ball(-2.2, 1.9, 1.1, 1.6, 1.2, 1.5, cfg.horizon.islandCanopyA, 10, 6, KIND_SAKURA);
      b.ball(2.3, 1.6, -1.2, 1.4, 1.1, 1.4, cfg.horizon.islandCanopyB, 10, 6, KIND_FOLIAGE);
      b.pop();
    }

    const mesh = b.mount(this.scene, this.horizonMat, `Horizon_${cfg.id}`);
    this.zoneObjects.push(mesh);
    this.zoneDisposables.push(mesh.geometry);
  }

  private buildArchitecture(cfg: ZoneConfig): void {
    const b = new SculptBuilder();
    const {
      stoneLight,
      stoneMid,
      stoneAccent,
      woodLight,
      woodDark,
      goldTrim,
      crystalCore,
      crystalTip,
      runeHex,
      lampRgb,
    } = cfg.arch;

    // --- 1. Lower Tier Arched Bridge across Creek ---
    for (const px of [BRIDGE_CENTER_X - 2.1, BRIDGE_CENTER_X + 2.1]) {
      for (const pz of [18.5, 26.5]) {
        b.box(px, -0.35, pz, 0.96, 2.7, 1.2, stoneMid, KIND_STONE, 0.08);
        b.box(px, 0.96, pz, 1.08, 0.24, 1.32, stoneLight, KIND_STONE, 0.04);
      }
    }
    for (const az of [BRIDGE_Z_START - 0.1, BRIDGE_Z_END + 0.1]) {
      b.box(BRIDGE_CENTER_X, 0.06, az, 5.4, 1.08, 1.3, stoneMid, KIND_STONE, 0.06);
    }

    const plankCount = 28;
    for (let i = 0; i <= plankCount; i++) {
      const t = i / plankCount;
      const z = BRIDGE_Z_START + t * (BRIDGE_Z_END - BRIDGE_Z_START);
      const y = getBridgeDeckY(BRIDGE_CENTER_X, z) ?? 0.65;
      const col = i % 2 === 0 ? woodLight : stoneMid;
      b.box(BRIDGE_CENTER_X, y - 0.08, z, 5.1, 0.16, 0.52, col, KIND_WOOD, 0.03);
      if (i < plankCount) {
        const zNext = BRIDGE_Z_START + ((i + 1) / plankCount) * (BRIDGE_Z_END - BRIDGE_Z_START);
        const yNext = getBridgeDeckY(BRIDGE_CENTER_X, zNext) ?? 0.65;
        for (const sx of [-2.42, 2.42]) {
          b.beam([BRIDGE_CENTER_X + sx, y - 0.22, z], [BRIDGE_CENTER_X + sx, yNext - 0.22, zNext], 0.14, 0.14, woodDark, 6, KIND_WOOD);
          b.beam([BRIDGE_CENTER_X + sx, y + 0.88, z], [BRIDGE_CENTER_X + sx, yNext + 0.88, zNext], 0.09, 0.09, woodLight, 6, KIND_WOOD);
        }
      }
      if (i % 5 === 0) {
        for (const sx of [-2.42, 2.42]) {
          const isEnd = i === 0 || i === plankCount;
          if (isEnd) {
            b.box(BRIDGE_CENTER_X + sx, y + 0.55, z, 0.48, 1.34, 0.48, stoneLight, KIND_STONE, 0.05);
            b.box(BRIDGE_CENTER_X + sx, y + 1.24, z, 0.56, 0.14, 0.56, goldTrim, KIND_GOLD, 0.03);
            b.crystal(BRIDGE_CENTER_X + sx, y + 1.56, z, 0.2, 0.3, crystalCore, crystalTip, KIND_CRYSTAL, 6);
          } else {
            b.box(BRIDGE_CENTER_X + sx, y + 0.44, z, 0.18, 0.96, 0.18, woodDark, KIND_WOOD, 0.02);
          }
        }
      }
    }

    this.dynamicLamps.push(
      { x: BRIDGE_CENTER_X - 2.3, y: 2.3, z: BRIDGE_Z_START, r: 10.5, color: lampRgb, power: 0.48, phase: 0.3 },
      { x: BRIDGE_CENTER_X + 2.3, y: 2.3, z: BRIDGE_Z_END, r: 10.5, color: lampRgb, power: 0.48, phase: 1.7 },
    );

    // East Creek Stepping Stones
    const stepN = 7;
    for (let i = 0; i < stepN; i++) {
      const sz = STEPPING_STONES_Z_START + (i / (stepN - 1)) * (STEPPING_STONES_Z_END - STEPPING_STONES_Z_START);
      const sx = STEPPING_STONES_X + Math.sin(i * 1.4) * 0.45;
      b.cyl(sx, -0.58, sz, 1.15, 0.98, 0.46, stoneLight, 8, KIND_STONE);
    }

    // --- 2. Sub-Region 1: Safe Adventurer Camp Architecture (Campfire, Tents, Notice Board) ---
    if (cfg.safeCampCenter) {
      const cx = CAMP_CENTER_X;
      const cz = CAMP_CENTER_Z;
      const cy = getTerrainHeight(cx, cz);

      // Stone hearth ring & roaring orange embers campfire at (-32, 38)
      for (let i = 0; i < 8; i++) {
        const a = (i / 8) * Math.PI * 2;
        b.box(cx + Math.cos(a) * 1.05, cy + 0.18, cz + Math.sin(a) * 1.05, 0.45, 0.34, 0.38, stoneMid, KIND_STONE, 0.05, a);
      }
      b.beam([cx - 0.65, cy + 0.18, cz - 0.35], [cx + 0.65, cy + 0.42, cz + 0.35], 0.14, 0.12, woodDark, 6, KIND_WOOD);
      b.beam([cx + 0.65, cy + 0.18, cz - 0.35], [cx - 0.65, cy + 0.42, cz + 0.35], 0.14, 0.12, woodDark, 6, KIND_WOOD);
      b.crystal(cx, cy + 0.85, cz, 0.34, 0.72, 0xff6b1a, 0xfff3a1, KIND_CRYSTAL, 6);

      // 5 Carved timber log seats around campfire ring (inspired by Stitch concept art)
      for (let i = 0; i < 5; i++) {
        const a = (i / 5) * Math.PI * 2 + 0.52;
        const sx = cx + Math.cos(a) * 2.55;
        const sz = cz + Math.sin(a) * 2.55;
        const sy = getTerrainHeight(sx, sz);
        b.cyl(sx, sy, sz, 0.34, 0.32, 0.46, woodDark, 8, KIND_WOOD);
        b.cyl(sx, sy + 0.46, sz, 0.33, 0.33, 0.06, 0xecd0a8, 8, KIND_WOOD);
      }

      // Warm cozy Explorer Pavilion / Tent beside Recruiter (-39.5, 32.5)
      const tx = cx - 7.5;
      const tz = cz - 5.5;
      const ty = getTerrainHeight(tx, tz);
      b.push(tx, ty, tz, 0.42);
      b.box(0, 0.08, 0, 5.2, 0.2, 4.4, woodLight, KIND_WOOD, 0.04);
      for (const px of [-2.2, 2.2]) {
        for (const pz of [-1.8, 1.8]) {
          b.cyl(px, 0.18, pz, 0.15, 0.13, 2.6, woodDark, 6, KIND_WOOD);
        }
      }
      // Coral-rose warm pavilion canopy with gold finial
      b.lathe(
        0,
        2.7,
        0,
        [
          [0, 3.45, 3.05, 0, 0, 0xe87b76],
          [0.95, 2.2, 1.95, 0, 0, 0xffc6b8],
          [1.85, 0.16, 0.16, 0, 0, goldTrim],
        ],
        6,
        0xf49d92,
        KIND_STONE,
      );
      // Warm hanging string-light lanterns along the front eaves
      for (let i = -2; i <= 2; i++) {
        const lx = i * 0.88;
        const sag = Math.abs(i) === 2 ? 0.12 : Math.abs(i) === 1 ? 0.05 : 0;
        b.crystal(lx, 2.52 - sag, 1.96, 0.11, 0.14, 0xffb347, 0xfff5c0, KIND_RUNE, 5);
        b.crystal(lx, 2.52 - sag, -1.96, 0.11, 0.14, 0xffb347, 0xfff5c0, KIND_RUNE, 5);
      }
      // Supply wooden crate & twin oak barrels with iron hoops beside pavilion
      b.box(-3.2, 0.42, 0.9, 0.85, 0.84, 0.85, woodLight, KIND_WOOD, 0.03, 0.18);
      b.box(-3.2, 0.42, 0.9, 0.89, 0.1, 0.89, woodDark, KIND_WOOD, 0.01, 0.18);
      for (const [bx, bz, bh] of [
        [3.15, 0.75, 0.92],
        [3.35, -0.22, 0.78],
      ] as const) {
        b.cyl(bx, 0, bz, 0.36, 0.34, bh, woodDark, 8, KIND_WOOD);
        b.cyl(bx, bh * 0.22, bz, 0.38, 0.38, 0.08, 0x5c6675, 8, KIND_STONE);
        b.cyl(bx, bh * 0.72, bz, 0.38, 0.38, 0.08, 0x5c6675, 8, KIND_STONE);
      }
      b.pop();

      // Bounty Notice Board beside Ellie (-24.5, 33.0)
      const nx = cx + 7.5;
      const nz = cz - 5.0;
      const ny = getTerrainHeight(nx, nz);
      b.push(nx, ny, nz, -0.45);
      b.cyl(-1.05, 0, 0, 0.13, 0.11, 2.2, woodDark, 6, KIND_WOOD);
      b.cyl(1.05, 0, 0, 0.13, 0.11, 2.2, woodDark, 6, KIND_WOOD);
      b.box(0, 1.55, 0, 2.4, 1.3, 0.16, woodLight, KIND_WOOD, 0.03);
      b.box(0, 2.32, 0, 2.75, 0.22, 0.45, 0x4ca6d8, KIND_STONE, 0.02);
      b.box(-0.55, 1.58, 0.11, 0.72, 0.65, 0.04, 0xfef3c7, KIND_STONE, 0.01);
      b.box(0.55, 1.52, 0.11, 0.72, 0.75, 0.04, 0xe0f2fe, KIND_STONE, 0.01);
      b.pop();

      // Perimeter Camp Fence Lantern Posts
      for (let i = 0; i < 8; i++) {
        const a = (i / 8) * Math.PI * 2 + 0.3;
        const fx = cx + Math.cos(a) * (CAMP_SAFE_RADIUS - 0.8);
        const fz = cz + Math.sin(a) * (CAMP_SAFE_RADIUS - 0.8);
        if (Math.hypot(fx - (cx + 8), fz - (cz - 4)) < 4.5) continue; // Keep road entrance wide open!
        const fy = getTerrainHeight(fx, fz);
        b.cyl(fx, fy, fz, 0.14, 0.12, 1.35, woodDark, 6, KIND_WOOD);
        if (i % 2 === 0) {
          b.box(fx, fy + 1.48, fz, 0.36, 0.36, 0.36, 0xfbbf24, KIND_RUNE, 0.03);
        }
      }

      // Warm hearth campfire lamp + pavilion lantern glow for rich Dusk atmosphere
      this.dynamicLamps.push({
        x: cx,
        y: cy + 1.75,
        z: cz,
        r: 22.0,
        color: [1.0, 0.62, 0.24],
        power: 1.48,
        phase: 0.9,
      });
      this.dynamicLamps.push({
        x: tx,
        y: ty + 2.5,
        z: tz,
        r: 14.5,
        color: [1.0, 0.74, 0.36],
        power: 0.95,
        phase: 2.1,
      });
    }

    // --- 3. Sub-Region 3: Northwest Ancient Wind Ruins Colonnade Ring ---
    {
      const ry = getTerrainHeight(RUINS_CENTER_X, RUINS_CENTER_Z);
      for (let i = 0; i < 8; i++) {
        const a = (i / 8) * Math.PI * 2 + 0.2;
        const px = RUINS_CENTER_X + Math.cos(a) * (RUINS_RADIUS - 1.5);
        const pz = RUINS_CENTER_Z + Math.sin(a) * (RUINS_RADIUS - 1.5);
        const py = getTerrainHeight(px, pz);
        const ch = 3.2 + (i % 3) * 1.1;
        b.box(px, py + 0.22, pz, 1.25, 0.48, 1.25, stoneMid, KIND_STONE, 0.06);
        b.cyl(px, py + 0.46, pz, 0.44, 0.36, ch, stoneLight, 8, KIND_STONE);
        if (i % 2 === 0) {
          b.box(px, py + 0.46 + ch + 0.15, pz, 1.1, 0.28, 1.1, goldTrim, KIND_GOLD, 0.04);
          b.crystal(px, py + 0.46 + ch + 0.68, pz, 0.24, 0.48, crystalCore, crystalTip, KIND_CRYSTAL, 6);
        }
      }
      // Central Sealed Altar Dais for the Hidden Chest
      b.cyl(RUINS_CENTER_X, ry, RUINS_CENTER_Z, 2.2, 1.9, 0.32, stoneMid, 10, KIND_STONE);
      b.torus(RUINS_CENTER_X, ry + 0.32, RUINS_CENTER_Z, 1.75, 0.08, runeHex, KIND_RUNE, 24, 6, 'xz');
    }

    // --- 4. Biome Signature East Knoll Landmark at (LANDMARK_X=38, LANDMARK_Z=4) ---
    if (cfg.biome === 'prairie' || cfg.biome === 'forest') {
      const wy = getTerrainHeight(LANDMARK_X, LANDMARK_Z) - 0.15;
      b.push(LANDMARK_X, wy, LANDMARK_Z, -0.55);
      b.cyl(0, 0, 0, 3.8, 3.5, 1.0, stoneMid, 12, KIND_STONE);
      b.cyl(0, 1.0, 0, 3.1, 2.3, 5.4, 0xfff6ea, 12, KIND_STONE);
      b.cyl(0, 3.3, 0, 2.85, 2.85, 0.28, woodLight, 12, KIND_WOOD);
      b.cyl(0, 6.2, 0, 2.5, 2.5, 0.3, woodDark, 12, KIND_WOOD);
      b.lathe(
        0,
        6.4,
        0,
        [
          [0, 3.0, 3.0, 0, 0, cfg.biome === 'forest' ? 0xf472b6 : 0x4ca6d8],
          [1.1, 1.9, 1.9, 0, 0, cfg.biome === 'forest' ? 0xff9fc6 : 0x62b7e5],
          [2.3, 0.7, 0.7, 0, 0, cfg.biome === 'forest' ? 0xffdfed : 0x8bd5f9],
          [3.1, 0.05, 0.05, 0, 0, goldTrim],
        ],
        12,
        0x62b7e5,
        KIND_STONE,
      );
      b.cyl(0, 9.5, 0, 0.18, 0.04, 0.85, goldTrim, 8, KIND_GOLD);
      b.box(0, 2.1, 2.8, 1.2, 2.1, 0.45, woodDark, KIND_WOOD, 0.05);
      b.pop();
    } else if (cfg.biome === 'water') {
      const buildBoardwalk = (pier: typeof WEST_PIER) => {
        const span = pier.xMax - pier.xMin;
        const planks = Math.round(span / 0.56);
        for (let i = 0; i <= planks; i++) {
          const px = pier.xMin + (i / planks) * span;
          const col = i % 2 === 0 ? woodLight : stoneLight;
          b.box(px, pier.deckY - 0.09, pier.zCenter, 0.46, 0.18, pier.halfW * 2, col, KIND_WOOD, 0.03);
          if (i % 4 === 0) {
            for (const sz of [-pier.halfW + 0.18, pier.halfW - 0.18]) {
              b.cyl(px, -1.1, pier.zCenter + sz, 0.22, 0.2, pier.deckY + 1.15, stoneMid, 7, KIND_STONE);
              b.box(px, pier.deckY + 0.42, pier.zCenter + sz, 0.2, 0.85, 0.2, woodDark, KIND_WOOD, 0.02);
              if (i === 0 || i === planks) {
                b.crystal(px, pier.deckY + 1.05, pier.zCenter + sz, 0.18, 0.34, crystalCore, crystalTip, KIND_CRYSTAL, 6);
              }
            }
          }
        }
      };
      buildBoardwalk(WEST_PIER);
      buildBoardwalk(EAST_PIER);
      this.dynamicLamps.push(
        { x: -18.5, y: 3.1, z: -4.5, r: 14, color: [0.22, 0.96, 0.92], power: 0.78, phase: 0.6 },
        { x: 22.0, y: 3.1, z: 1.0, r: 14, color: [0.28, 0.88, 1.0], power: 0.78, phase: 2.1 },
      );
    } else if (cfg.biome === 'volcano') {
      const fy = getTerrainHeight(LANDMARK_X, LANDMARK_Z) - 0.15;
      b.push(LANDMARK_X, fy, LANDMARK_Z, -0.4);
      b.cyl(0, 0, 0, 3.8, 3.4, 1.4, stoneAccent, 8, KIND_STONE);
      b.cyl(0, 1.4, 0, 2.9, 2.2, 4.6, stoneMid, 8, KIND_STONE);
      b.torus(0, 3.7, 0, 2.6, 0.18, goldTrim, KIND_GOLD, 20, 6, 'xz');
      b.crystal(0, 7.2, 0, 1.1, 2.2, 0xff5a14, 0xfff3a1, KIND_CRYSTAL, 7);
      b.pop();
      this.dynamicLamps.push(
        { x: -21.0, y: 1.2, z: -5.5, r: 17, color: [1.0, 0.44, 0.1], power: 1.1, phase: 0.5 },
        { x: 22.0, y: 1.2, z: -8.0, r: 17, color: [1.0, 0.48, 0.12], power: 1.1, phase: 1.9 },
      );
    } else {
      // Desert Sun Obelisk / Snow Frost Spire / Cavern & Sanctum Astral Obelisk
      const oy = getTerrainHeight(LANDMARK_X, LANDMARK_Z) - 0.15;
      b.push(LANDMARK_X, oy, LANDMARK_Z);
      b.cyl(0, 0, 0, 3.5, 3.1, 1.2, stoneMid, 8, KIND_STONE);
      b.cyl(0, 1.2, 0, 1.8, 1.0, 6.6, stoneLight, 8, KIND_STONE);
      b.torus(0, 4.6, 0, 2.1, 0.12, goldTrim, KIND_GOLD, 24, 6, 'xz');
      b.crystal(0, 8.6, 0, 0.9, 2.0, crystalCore, crystalTip, KIND_CRYSTAL, 6);
      b.pop();
    }

    // --- 5. Scenic Boulders across 140m landscape ---
    const boulderCoords: Array<[number, number, number, number, number]> = [
      [-18.5, 16.5, 1.6, 1.0, 1.3],
      [14.5, 16.0, 1.7, 1.1, 1.4],
      [-21.0, 29.0, 1.5, 1.0, 1.2],
      [15.0, 30.0, 1.8, 1.2, 1.4],
      [34.5, -18.5, 2.3, 1.9, 2.0],
      [-19.5, -24.5, 2.5, 2.1, 2.1],
      [18.5, -24.0, 2.4, 2.0, 2.0],
      [-49.5, 16.0, 2.1, 1.6, 1.8],
      [49.5, -12.0, 2.2, 1.7, 1.9],
    ];
    const rng = makeRng(4419 + cfg.seed);
    for (const [bx, bz, rx, ry, rz] of boulderCoords) {
      if (getRiverSignedDist(bx, bz) < 0.8) continue;
      const by = getTerrainHeight(bx, bz) + ry * 0.28;
      b.push(bx, by, bz, rng() * Math.PI * 2, [rx, ry, rz]);
      b.ball(0, 0, 0, 1, 0.82, 0.92, stoneAccent, 8, 5, KIND_STONE);
      b.ball(0.45, -0.18, 0.3, 0.55, 0.48, 0.5, stoneMid, 7, 4, KIND_STONE);
      b.pop();
    }

    // --- 6. Breeze Valley Mid-Tier Plaza Rim ---
    const py = getTerrainHeight(PLAZA_CENTER_X, PLAZA_CENTER_Z);
    for (let i = 0; i < 16; i++) {
      const a = (i / 16) * Math.PI * 2;
      const sx = Math.cos(a) * (PLAZA_RADIUS + 0.3);
      const sz = Math.sin(a) * (PLAZA_RADIUS + 0.3);
      if (Math.abs(sx) < 2.8 || Math.abs(sz) < 2.4) continue;
      b.box(PLAZA_CENTER_X + sx, py + 0.22, PLAZA_CENTER_Z + sz, 1.5, 0.46, 0.54, stoneLight, KIND_STONE, 0.05, -a + Math.PI / 2);
    }

    // --- 7. Warp Portal Pedestals ---
    for (const portal of cfg.portals) {
      const pY = getWalkableHeight(portal.x, portal.z);
      b.push(portal.x, pY, portal.z);
      b.cyl(0, 0, 0, 2.0, 1.8, 0.16, stoneMid, 12, KIND_STONE);
      b.torus(0, 0.18, 0, 1.72, 0.08, goldTrim, KIND_GOLD, 24, 6, 'xz');
      for (const side of [-1, 1]) {
        b.box(side * 1.55, 0.85, -0.35, 0.36, 1.55, 0.36, stoneLight, KIND_STONE, 0.04);
        b.crystal(side * 1.55, 1.88, -0.35, 0.2, 0.4, portal.colorHex, 0xffffff, KIND_CRYSTAL, 6);
      }
      b.pop();
    }

    // --- 8. Blessing Buff Shrine Pedestal ---
    const shY = getWalkableHeight(cfg.shrinePos.x, cfg.shrinePos.z);
    b.push(cfg.shrinePos.x, shY, cfg.shrinePos.z);
    b.cyl(0, 0, 0, 1.35, 1.15, 0.26, stoneMid, 8, KIND_STONE);
    b.cyl(0, 0.26, 0, 0.52, 0.42, 1.15, stoneLight, 8, KIND_STONE);
    b.torus(0, 1.42, 0, 0.65, 0.08, goldTrim, KIND_GOLD, 20, 6, 'xz');
    b.crystal(0, 1.95, 0, 0.32, 0.62, 0x4ade80, 0xfef08a, KIND_CRYSTAL, 6);
    b.pop();

    // --- 9. Northern Boss Sanctuary 16-Step Staircase & Spacious Perimeter Colonnade ---
    const dzStep = (STAIR_Z_BOTTOM - STAIR_Z_TOP) / STAIR_STEPS;
    for (let i = 0; i < STAIR_STEPS; i++) {
      const zCenter = STAIR_Z_BOTTOM - (i + 0.5) * dzStep;
      const yTop = getStairDeckY(STAIR_CENTER_X, zCenter) ?? 2.2;
      b.box(
        STAIR_CENTER_X,
        yTop - 0.16,
        zCenter,
        8.4,
        0.34,
        dzStep + 0.08,
        i % 2 === 0 ? stoneLight : stoneMid,
        KIND_STONE,
        0.04,
      );
    }
    for (const side of [-1, 1]) {
      const rx = STAIR_CENTER_X + side * 4.4;
      for (const lz of [STAIR_Z_BOTTOM + 0.2, (STAIR_Z_BOTTOM + STAIR_Z_TOP) * 0.5, STAIR_Z_TOP - 0.2]) {
        const ly = getTerrainHeight(rx, lz);
        b.box(rx, ly + 0.78, lz, 0.75, 1.56, 0.75, stoneMid, KIND_STONE, 0.06);
        b.box(rx, ly + 1.62, lz, 0.88, 0.2, 0.88, stoneLight, KIND_STONE, 0.04);
        b.box(rx, ly + 1.98, lz, 0.44, 0.5, 0.44, runeHex, KIND_RUNE, 0.04);
        b.box(rx, ly + 2.34, lz, 0.78, 0.24, 0.78, goldTrim, KIND_GOLD, 0.04);
        this.dynamicLamps.push({ x: rx, y: ly + 2.1, z: lz, r: 9.0, color: lampRgb, power: 0.3, phase: lz });
      }
      b.beam([rx, 2.5, STAIR_Z_BOTTOM], [rx, ALTAR_BASE_Y + 0.5, STAIR_Z_TOP], 0.26, 0.26, stoneLight, 6, KIND_STONE);
    }

    // Sanctuary Crystal Monument at Back North Edge (ALTAR_MONUMENT_X=0, Z=-56.5) -> leaves center arena open!
    b.push(ALTAR_MONUMENT_X, ALTAR_BASE_Y, ALTAR_MONUMENT_Z);
    b.cyl(0, 0, 0, 5.2, 4.9, 0.34, stoneMid, 8, KIND_STONE, Math.PI / 8);
    b.cyl(0, 0.34, 0, 3.8, 3.6, 0.32, stoneLight, 8, KIND_STONE, Math.PI / 8);
    b.cyl(0, 0.66, 0, 2.3, 2.1, 0.38, stoneLight, 8, KIND_STONE, Math.PI / 8);
    b.torus(0, 1.04, 0, 2.15, 0.09, goldTrim, KIND_GOLD, 28, 6, 'xz');
    b.pop();

    // Wide Arena Ring of Towering Sanctuary Columns (r = 16.2m around (0, -43.5))
    const arenaAngles = [-2.4, -1.75, -1.05, 1.05, 1.75, 2.4];
    for (let i = 0; i < arenaAngles.length; i++) {
      const a = arenaAngles[i];
      const px = ALTAR_X + Math.sin(a) * 16.2;
      const pz = ALTAR_Z + Math.cos(a) * 16.2;
      const ch = 4.6 + (i % 3) * 1.1;
      b.box(px, ALTAR_BASE_Y + 0.24, pz, 1.32, 0.52, 1.32, stoneMid, KIND_STONE, 0.06);
      b.cyl(px, ALTAR_BASE_Y + 0.5, pz, 0.46, 0.38, ch, stoneLight, 10, KIND_STONE);
      b.box(px, ALTAR_BASE_Y + 0.5 + ch + 0.16, pz, 1.2, 0.32, 1.2, goldTrim, KIND_GOLD, 0.05);
      b.crystal(px, ALTAR_BASE_Y + 0.5 + ch + 0.72, pz, 0.28, 0.52, crystalCore, crystalTip, KIND_CRYSTAL, 6);
    }

    this.dynamicLamps.push({
      x: ALTAR_MONUMENT_X,
      y: ALTAR_BASE_Y + 2.9,
      z: ALTAR_MONUMENT_Z,
      r: 18.0,
      color: lampRgb,
      power: 0.75,
      phase: 0,
    });

    const archMesh = b.mount(this.staticShadowGroup, this.archMat, `Architecture_${cfg.id}`);
    this.zoneObjects.push(archMesh);
    this.zoneDisposables.push(archMesh.geometry);
  }

  private buildTreesAndClusters(cfg: ZoneConfig): void {
    const b = new SculptBuilder();
    const { treePrimary, treeSecondary, trunkDark, trunkLight } = cfg.vegetation;

    const addTree = (x: number, z: number, scale: number, usePrimary: boolean, seed: number) => {
      const rng = makeRng(seed);
      const y = getTerrainHeight(x, z) - 0.12;
      const palette = usePrimary ? treePrimary : treeSecondary;
      const kind = usePrimary ? KIND_SAKURA : KIND_FOLIAGE;
      const leanX = (rng() - 0.5) * 0.55 * scale;
      const leanZ = (rng() - 0.5) * 0.55 * scale;
      const trunkH = (2.6 + rng() * 0.6) * scale;

      b.beam([x, y, z], [x + leanX * 0.5, y + trunkH * 0.55, z + leanZ * 0.5], 0.36 * scale, 0.25 * scale, trunkDark, 7, KIND_WOOD);
      b.beam([x + leanX * 0.5, y + trunkH * 0.55, z + leanZ * 0.5], [x + leanX, y + trunkH, z + leanZ], 0.25 * scale, 0.14 * scale, trunkLight, 6, KIND_WOOD);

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
        b.ball(x + leanX + ox, y + oy, z + leanZ + oz, rad * scale * (0.95 + rng() * 0.15), rad * scale * (0.76 + rng() * 0.12), rad * scale * (0.95 + rng() * 0.15), col, 14, 8, kind);
      }
    };

    const addCrystalCluster = (x: number, z: number, scale: number, hexCore: number, hexTip: number) => {
      const y = getTerrainHeight(x, z) - 0.1;
      b.push(x, y, z, x * 0.5, scale);
      b.crystal(0, 1.25, 0, 0.55, 1.65, hexCore, hexTip, KIND_CRYSTAL, 6);
      b.crystal(-0.62, 0.75, 0.28, 0.36, 1.05, hexCore, hexTip, KIND_CRYSTAL, 6);
      b.crystal(0.58, 0.82, -0.25, 0.38, 1.12, hexCore, hexTip, KIND_CRYSTAL, 6);
      b.pop();
    };

    if (cfg.biome === 'water' || cfg.biome === 'cavern' || cfg.biome === 'snow' || cfg.biome === 'volcano' || cfg.biome === 'sanctum') {
      const cCore = cfg.arch.crystalCore;
      const cTip = cfg.arch.crystalTip;
      const spots: Array<[number, number, number]> = [
        [-18.0, -7.5, 1.35],
        [-21.5, 0.5, 1.25],
        [23.0, -4.0, 1.35],
        [25.5, 5.5, 1.25],
        [-12.0, 15.0, 1.2],
        [15.0, 15.5, 1.2],
        [45.0, -18.0, 1.35],
        [-49.0, 2.0, 1.3],
      ];
      for (const [cx, cz, sc] of spots) {
        addCrystalCluster(cx, cz, sc, cCore, cTip);
      }
    }

    // Procedurally seeded perimeter trees across 140m landscape (never inside Arena, Ruins core, Safe Camp or Road!)
    const rng = makeRng(1100 + cfg.seed * 73);
    const treeTarget = cfg.biome === 'forest' ? 42 : cfg.biome === 'sanctum' ? 18 : 30;
    let placed = 0;
    for (let attempt = 0; attempt < 420 && placed < treeTarget; attempt++) {
      const tx = (rng() - 0.5) * 116;
      const tz = (rng() - 0.5) * 116;
      if (getRiverSignedDist(tx, tz) < 2.6) continue;
      if (roadDistance(tx, tz) < 3.6) continue;
      if (Math.hypot(tx - ALTAR_X, tz - ALTAR_Z) < ALTAR_ARENA_RADIUS + 2.0) continue;
      if (Math.hypot(tx - RUINS_CENTER_X, tz - RUINS_CENTER_Z) < RUINS_RADIUS - 1.5) continue;
      if (cfg.safeCampCenter && Math.hypot(tx - CAMP_CENTER_X, tz - CAMP_CENTER_Z) < CAMP_SAFE_RADIUS + 0.5) continue;
      if (Math.hypot(tx - LANDMARK_X, tz - LANDMARK_Z) < 6.5) continue;
      const [, ny] = getTerrainNormal(tx, tz);
      if (ny < 0.85) continue;

      const sc = 1.05 + rng() * 0.35;
      const primary = cfg.biome === 'forest' ? rng() < 0.72 : rng() < 0.52;
      addTree(tx, tz, sc, primary, 1100 + attempt * 37 + cfg.seed);
      placed++;
    }

    const treeMesh = b.mount(this.staticShadowGroup, this.foliageMat, `Trees_${cfg.id}`);
    this.zoneObjects.push(treeMesh);
    this.zoneDisposables.push(treeMesh.geometry);
  }

  private buildAnimatedLandmarks(cfg: ZoneConfig): void {
    const { crystalCore, crystalTip, goldTrim, runeHex } = cfg.arch;

    this.crystalGroup.position.set(ALTAR_MONUMENT_X, ALTAR_BASE_Y + 2.95, ALTAR_MONUMENT_Z);
    const coreBuilder = new SculptBuilder();
    coreBuilder.crystal(0, 0, 0, 0.78, 1.65, crystalCore, crystalTip, KIND_CRYSTAL, 6);
    for (let i = 0; i < 4; i++) {
      const a = (i / 4) * Math.PI * 2;
      coreBuilder.crystal(Math.cos(a) * 1.55, Math.sin(i * 1.7) * 0.3, Math.sin(a) * 1.55, 0.24, 0.52, runeHex, 0xffffff, KIND_CRYSTAL, 5);
    }
    const coreMesh = coreBuilder.mount(this.crystalGroup, this.archMat, `CrystalCore_${cfg.id}`);
    this.zoneDisposables.push(coreMesh.geometry);

    const outerB = new SculptBuilder();
    outerB.torus(0, 0, 0, 2.25, 0.055, goldTrim, KIND_GOLD, 36, 6, 'xz');
    const outerM = outerB.mount(this.ringOuter, this.archMat, `CrystalOuterRing_${cfg.id}`);
    this.zoneDisposables.push(outerM.geometry);
    this.ringOuter.position.set(ALTAR_MONUMENT_X, ALTAR_BASE_Y + 2.95, ALTAR_MONUMENT_Z);
    this.ringOuter.rotation.set(0.32, 0, 0.18);

    const innerB = new SculptBuilder();
    innerB.torus(0, 0, 0, 1.75, 0.048, runeHex, KIND_RUNE, 32, 6, 'xz');
    const innerM = innerB.mount(this.ringInner, this.archMat, `CrystalInnerRing_${cfg.id}`);
    this.zoneDisposables.push(innerM.geometry);
    this.ringInner.position.set(ALTAR_MONUMENT_X, ALTAR_BASE_Y + 2.95, ALTAR_MONUMENT_Z);
    this.ringInner.rotation.set(-0.42, 0, -0.25);

    if (cfg.biome === 'prairie' || cfg.biome === 'forest') {
      const wy = getTerrainHeight(LANDMARK_X, LANDMARK_Z) - 0.15;
      this.windmillRotor.position.set(LANDMARK_X, wy + 5.85, LANDMARK_Z);
      this.windmillRotor.rotation.y = -0.55;
      this.windmillRotor.visible = true;
      const hub = new THREE.Group();
      hub.position.set(0, 0, 2.65);
      this.windmillRotor.add(hub);

      const sailB = new SculptBuilder();
      sailB.beam([0, 0, -0.45], [0, 0, 0.25], 0.34, 0.22, 0xf2c56b, 8, KIND_GOLD, true);
      for (let i = 0; i < 4; i++) {
        const a = (i / 4) * Math.PI * 2;
        sailB.push(0, 0, 0.08, 0, 1, 0, a);
        sailB.beam([0, 0.1, 0], [0, 3.75, 0], 0.08, 0.055, 0x8c5c43, 6, KIND_WOOD);
        sailB.box(0.48, 2.25, 0.04, 0.85, 2.5, 0.045, 0xfff8ef, KIND_STONE, 0.01);
        sailB.box(0.48, 2.25, 0.06, 0.78, 0.22, 0.05, 0x7fd4fa, KIND_STONE, 0.01);
        sailB.pop();
      }
      const sailMesh = sailB.mount(hub, this.archMat, 'WindmillSails');
      this.zoneDisposables.push(sailMesh.geometry);
    } else {
      this.windmillRotor.visible = false;
    }
  }

  private buildVegetation(cfg: ZoneConfig): void {
    const rng = makeRng(8842 + cfg.seed * 53);
    const dummy = new THREE.Object3D();
    const tmpCol = new THREE.Color();

    const maxGrass = cfg.biome === 'volcano' ? 2400 : cfg.biome === 'sanctum' ? 3000 : 5000;
    const grassGeo = createGrassTuftGeometry();
    const grassTintArray = new Float32Array(maxGrass * 3);
    const grassMesh = new THREE.InstancedMesh(grassGeo, this.grassMat, maxGrass);
    grassMesh.name = `WindGrass_${cfg.id}`;
    grassMesh.frustumCulled = false;

    const grassPalette = cfg.vegetation.grassCols;
    let gCount = 0;

    for (let attempt = 0; attempt < 22000 && gCount < maxGrass; attempt++) {
      const gx = (rng() - 0.5) * 124;
      const gz = (rng() - 0.5) * 124;
      if (getRiverSignedDist(gx, gz) < 1.35) continue;
      if (roadDistance(gx, gz) < 2.35) continue;
      if (Math.hypot(gx - LANDMARK_X, gz - LANDMARK_Z) < 4.8) continue;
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
    this.zoneObjects.push(grassMesh);
    this.zoneDisposables.push(grassGeo);

    const maxFlowers = cfg.biome === 'volcano' ? 450 : 860;
    const flowerGeo = createWildflowerGeometry();
    const flowerTintArray = new Float32Array(maxFlowers * 3);
    const flowerMesh = new THREE.InstancedMesh(flowerGeo, this.flowerMat, maxFlowers);
    flowerMesh.name = `Wildflowers_${cfg.id}`;
    flowerMesh.frustumCulled = false;

    const flowerPalette = cfg.vegetation.flowerCols;
    let fCount = 0;

    for (let attempt = 0; attempt < 11000 && fCount < maxFlowers; attempt++) {
      const fx = (rng() - 0.5) * 116;
      const fz = (rng() - 0.5) * 116;
      if (getRiverSignedDist(fx, fz) < 1.35) continue;
      if (roadDistance(fx, fz) < 2.35) continue;
      if (Math.hypot(fx - LANDMARK_X, fz - LANDMARK_Z) < 4.8) continue;
      const [, ny] = getTerrainNormal(fx, fz);
      if (ny < 0.9) continue;

      const fy = getTerrainHeight(fx, fz) - 0.02;
      dummy.position.set(fx, fy, fz);
      dummy.rotation.set((rng() - 0.5) * 0.16, rng() * Math.PI * 2, (rng() - 0.5) * 0.16);
      dummy.scale.setScalar(0.84 + rng() * 0.55);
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
    this.zoneObjects.push(flowerMesh);
    this.zoneDisposables.push(flowerGeo);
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
    this.skyDome.position.copy(cameraPos);
    this.env.uHeroFocus.value.copy(focusPos);

    const hover = Math.sin(elapsed * 2.1) * 0.28;
    this.crystalGroup.position.y = ALTAR_BASE_Y + 3.05 + hover;
    this.crystalGroup.rotation.y = elapsed * 0.52;

    this.ringOuter.position.y = ALTAR_BASE_Y + 3.05 + hover * 0.5;
    this.ringOuter.rotation.y = -elapsed * 0.72;
    this.ringInner.position.y = ALTAR_BASE_Y + 3.05 + hover * 0.5;
    this.ringInner.rotation.y = elapsed * 0.98;

    this.sealMesh.rotation.z = elapsed * 0.24;
    const sealPulse = 0.94 + 0.08 * Math.sin(elapsed * 2.5);
    this.sealMesh.scale.setScalar(sealPulse);
    (this.sealMesh.material as THREE.MeshBasicMaterial).opacity = 0.55 + 0.2 * this.env.uMood.value;

    const rotorHub = this.windmillRotor.children[0];
    if (rotorHub) rotorHub.rotation.z = -elapsed * 0.55;

    const allLamps = [...this.transientLamps, ...this.dynamicLamps];
    const sorted = allLamps
      .map((l) => {
        const dx = focusPos.x - l.x;
        const dz = focusPos.z - l.z;
        const distSq = dx * dx + dz * dz;
        return { l, score: l.power / (1 + distSq * 0.012) };
      })
      .sort((a, b) => b.score - a.score);

    for (let i = 0; i < 4; i++) {
      const item = sorted[i];
      if (item) {
        const { l } = item;
        const flicker = l.phase === 0 ? 1.0 : 0.92 + 0.08 * Math.cos(elapsed * 4.2 + l.phase);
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

    this.petals.update(dt, elapsed, getTerrainHeight, focusPos.x, focusPos.z);
    this.emitAmbientSparkles(elapsed, focusPos);
    this.glows.flush();
  }

  private emitAmbientSparkles(elapsed: number, focusPos: THREE.Vector3): void {
    const cfg = this.getZoneConfig();
    const { sparkleHexA, sparkleHexB } = cfg.vegetation;

    // Altar crystal ambient glow
    this.glows.put(
      ALTAR_MONUMENT_X,
      ALTAR_BASE_Y + 3.05 + Math.sin(elapsed * 2.1) * 0.28,
      ALTAR_MONUMENT_Z,
      4.8,
      sparkleHexA,
      0.34,
      1,
      0,
    );
    for (let i = 0; i < 24; i++) {
      const phase = (elapsed * 0.32 + i * 0.19) % 1;
      const ang = elapsed * 0.7 + i * 1.47;
      const rad = 1.2 + (i % 5) * 0.72 + Math.sin(phase * Math.PI) * 0.5;
      const sx = ALTAR_MONUMENT_X + Math.cos(ang) * rad;
      const sz = ALTAR_MONUMENT_Z + Math.sin(ang) * rad;
      const sy = ALTAR_BASE_Y + 0.8 + phase * 4.8;
      this.glows.put(sx, sy, sz, 0.28 + (i % 3) * 0.09, i % 3 === 0 ? sparkleHexB : sparkleHexA, Math.sin(phase * Math.PI) * 0.85, 1, 1);
    }

    // Safe Campfire rising embers!
    if (this.hasSafeCampInZone && Math.hypot(focusPos.x - CAMP_CENTER_X, focusPos.z - CAMP_CENTER_Z) < 42) {
      const cy = getTerrainHeight(CAMP_CENTER_X, CAMP_CENTER_Z);
      this.glows.put(CAMP_CENTER_X, cy + 0.9, CAMP_CENTER_Z, 2.2, 0xff8c38, 0.42, 1, 0);
      for (let i = 0; i < 10; i++) {
        const p = (elapsed * 0.75 + i * 0.21) % 1;
        const a = elapsed * 2.2 + i * 1.9;
        const rad = 0.18 + (1 - p) * 0.36;
        this.glows.put(
          CAMP_CENTER_X + Math.cos(a) * rad,
          cy + 0.55 + p * 2.4,
          CAMP_CENTER_Z + Math.sin(a) * rad,
          0.24 * (1 - p * 0.4),
          i % 2 === 0 ? 0xff7b29 : 0xfef08a,
          (1 - p) * 0.88,
          1,
          1,
        );
      }
    }

    // Creek sparkles near focus
    for (let i = 0; i < 20; i++) {
      const cx = -48 + ((i * 4.8 + Math.sin(elapsed * 0.4 + i) * 1.6) % 96);
      const cz = 22.5 + Math.sin(cx * 0.055) * 3.0 + Math.cos(i * 2.3) * 2.4;
      const pulse = Math.max(0, Math.sin(elapsed * 2.8 + i * 1.9));
      this.glows.put(cx, -0.22, cz, 0.22 + pulse * 0.24, sparkleHexB, pulse * 0.75, 1, 1);
    }

    for (const lamp of this.dynamicLamps) {
      if (lamp.y > 2.2) {
        const p = 0.85 + 0.15 * Math.sin(elapsed * 3.1 + lamp.phase);
        this.glows.put(lamp.x, lamp.y, lamp.z, 1.35 * p, sparkleHexA, 0.34, 1, 0);
      }
    }
  }

  public dispose(): void {
    this.clearCurrentZone();
    this.petals.dispose();
    this.glows.dispose();
    for (const d of this.permanentDisposables) d.dispose();
  }
}
