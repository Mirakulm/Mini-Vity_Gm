import * as THREE from 'three';
import {
  ALTAR_ARENA_RADIUS,
  ALTAR_BASE_Y,
  ALTAR_MONUMENT_X,
  ALTAR_MONUMENT_Z,
  ALTAR_X,
  ALTAR_Z,
  BALCONY_RADIUS,
  BRIDGE_CENTER_X,
  BRIDGE_Z_END,
  BRIDGE_Z_START,
  CAMP_CENTER_X,
  CAMP_CENTER_Z,
  CAMP_SAFE_RADIUS,
  EAST_BALCONY_X,
  EAST_BALCONY_Z,
  EAST_GAZEBO_X,
  EAST_GAZEBO_Z,
  EAST_PIER,
  EAST_TERRACE_X,
  EAST_TERRACE_Z,
  LANDMARK_X,
  LANDMARK_Z,
  PLAZA_CENTER_X,
  PLAZA_CENTER_Z,
  PLAZA_RADIUS,
  RUINS_CENTER_X,
  RUINS_CENTER_Z,
  RUINS_RADIUS,
  SE_POND_RX,
  SE_POND_RZ,
  SE_POND_X,
  SE_POND_Z,
  STAIR_CENTER_X,
  STAIR_STEPS,
  STAIR_Z_BOTTOM,
  STAIR_Z_TOP,
  VILLAGE_CENTER_X,
  VILLAGE_CENTER_Z,
  VILLAGE_COTTAGE_L,
  VILLAGE_COTTAGE_R,
  WATERFALL_L_X,
  WATERFALL_POOL_Z,
  WATERFALL_R_X,
  WEST_BALCONY_X,
  WEST_BALCONY_Z,
  WEST_OUTPOST_X,
  WEST_OUTPOST_Z,
  WEST_PIER,
  WEST_TOWER_X,
  WEST_TOWER_Z,
  WORLD_HALF,
  getBridgeDeckY,
  getRiverSignedDist,
  getStairDeckY,
  getSteppingStoneBounds,
  getTerrainHeight,
  getTerrainNormal,
  getWalkableHeight,
  getWestCrossingBounds,
  riverCenterZ,
  roadDistance,
  setActiveTerrainZone,
  snapToWalkable,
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
import {
  createSkyFlockSystem,
  createWaterfallSystem,
  type SkyFlockSystem,
  type WaterfallSystem,
} from './WorldLifeAndFX';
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
  public shrinePos: { x: number; z: number } = { x: 18.5, z: 6.5 };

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
  private readonly waterfalls: WaterfallSystem;
  private readonly skyFlock: SkyFlockSystem;

  private readonly crystalGroup = new THREE.Group();
  private readonly ringOuter = new THREE.Group();
  private readonly ringInner = new THREE.Group();
  private readonly windmillRotor = new THREE.Group();

  private readonly dynamicLamps: DynamicLamp[] = [];
  private readonly transientLamps: DynamicLamp[] = [];
  private readonly huntingBraziers: Array<{ x: number; y: number; z: number; hex: number; phase: number }> = [];
  private readonly permanentDisposables: Array<{ dispose: () => void }> = [];
  private readonly zoneObjects: THREE.Object3D[] = [];
  private readonly zoneDisposables: Array<{ dispose: () => void }> = [];
  private hasSafeCampInZone = true;

  constructor(
    public readonly env: PastelEnvUniforms,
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

    this.waterfalls = createWaterfallSystem(env);
    this.scene.add(this.waterfalls.group);
    this.skyFlock = createSkyFlockSystem(22);
    this.scene.add(this.skyFlock.mesh);

    this.petals = new SakuraPetalBatch(this.scene, getTerrainHeight, 260);
    this.glows = new StarGlowBatch(this.scene, 1480);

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
      this.waterfalls,
      this.skyFlock,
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

    // 1. Paint 220m high-res ground texture & lagoon/pond/lava depth map
    const groundTex = createZoneGroundTexture(cfg, 2048);
    const riverDepthTex = createRiverDepthTexture(384);
    this.zoneDisposables.push(groundTex, riverDepthTex);

    this.terrainMat.uniforms.uGroundMap.value = groundTex;
    this.terrainMat.uniforms.uWorldSpan.value = WORLD_HALF * 2;
    const waterMat = this.waterMesh.material as THREE.ShaderMaterial;
    waterMat.uniforms.uRiverDepth.value = riverDepthTex;
    waterMat.uniforms.uWorldSpan.value = WORLD_HALF * 2;
    waterMat.uniforms.uLiquidMode.value = cfg.liquidMode;

    // 2. 220m x 220m Zone 3D Terrain Mesh (1 DC)
    const terrainGeo = buildTerrainGeometry(232, 232);
    const terrainMesh = new THREE.Mesh(terrainGeo, this.terrainMat);
    terrainMesh.name = `Terrain_${cfg.id}`;
    this.staticShadowGroup.add(terrainMesh);
    this.zoneObjects.push(terrainMesh);
    this.zoneDisposables.push(terrainGeo);

    // 3. Horizon, Architecture (Camp, Village, Bridge, Outpost, Terrace, Ruins, Arena, Landmark, Portals, Shrine), Trees, Animated Core, Vegetation
    this.buildHorizonVistas(cfg);
    this.buildArchitecture(cfg);
    this.buildTreesAndClusters(cfg);
    this.buildAnimatedLandmarks(cfg);
    this.buildVegetation(cfg);

    // 4. Update Seal, Waterfalls, Sky Flock & Particle Batch Theme
    (this.sealMesh.material as THREE.MeshBasicMaterial).color.setHex(cfg.arch.sealHex);
    this.waterfalls.setLiquidMode(cfg.liquidMode);
    if (cfg.biome === 'volcano') this.skyFlock.setColors(0xfbbf24, 0xf97316);
    else if (cfg.biome === 'snow') this.skyFlock.setColors(0xffffff, 0x93c5fd);
    else if (cfg.biome === 'sanctum' || cfg.biome === 'cavern') this.skyFlock.setColors(0xe0e7ff, 0xc084fc);
    else if (cfg.biome === 'desert') this.skyFlock.setColors(0xfffbeb, 0xf59e0b);
    else this.skyFlock.setColors(0xffffff, 0xbae6fd);
    this.petals.setTheme(cfg.vegetation.petalCols, cfg.particleRise);
  }

  private clearCurrentZone(): void {
    this.dynamicLamps.length = 0;
    this.huntingBraziers.length = 0;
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
      { radius: 174, colors: cfg.horizon.nearCols, heightBase: 25, count: 52 },
      { radius: 240, colors: cfg.horizon.midCols, heightBase: 38, count: 52 },
      { radius: 312, colors: cfg.horizon.farCols, heightBase: 54, count: 54 },
    ];

    for (const layer of layers) {
      for (let i = 0; i < layer.count; i++) {
        const a = (i / layer.count) * Math.PI * 2 + (rng() - 0.5) * 0.08;
        const r = layer.radius + (rng() - 0.5) * 16;
        const x = Math.sin(a) * r;
        const z = Math.cos(a) * r;
        const southDip = z > 88 ? 0.48 : 1.0;
        const h = (layer.heightBase + rng() * 22) * southDip;
        const w = 22 + rng() * 28;
        const col = layer.colors[i % layer.colors.length];
        const peakCol = cfg.horizon.peakCol;
        b.lathe(
          x,
          -8,
          z,
          [
            [0, w, w * 0.9, 0, 0, col],
            [h * 0.45, w * 0.56, w * 0.52, (rng() - 0.5) * 2.8, (rng() - 0.5) * 2.8, col],
            [h * 0.82, w * 0.22, w * 0.22, (rng() - 0.5) * 2.8, (rng() - 0.5) * 2.8, col],
            [h, w * 0.06, w * 0.06, 0, 0, peakCol],
          ],
          7,
          col,
          KIND_STONE,
        );
      }
    }

    // Lush floating sky archipelago
    const islands = [
      { x: -82, y: 31, z: -124, s: 1.85 },
      { x: 76, y: 34, z: -128, s: 2.0 },
      { x: -42, y: 24, z: -112, s: 1.25 },
      { x: 46, y: 26, z: -108, s: 1.35 },
      { x: -120, y: 27, z: -36, s: 1.4 },
      { x: 122, y: 29, z: -42, s: 1.5 },
    ];
    for (const isl of islands) {
      b.push(isl.x, isl.y, isl.z, 0.4, isl.s);
      b.lathe(
        0,
        0,
        0,
        [
          [-6.8, 0.1, 0.1, 0, 0, cfg.arch.stoneMid],
          [-2.8, 2.8, 2.5, 0.2, 0, cfg.arch.stoneMid],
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

    // Grand Floating Sky Citadel crowning the northern horizon behind Boss Sanctum
    b.push(0, 44, -148, 0, 1.95);
    b.lathe(
      0,
      0,
      0,
      [
        [-11.5, 0.2, 0.2, 0, 0, cfg.arch.stoneMid],
        [-5.2, 5.2, 4.6, 0, 0, cfg.arch.stoneMid],
        [-0.4, 9.6, 8.8, 0, 0, cfg.arch.stoneLight],
        [0.8, 9.8, 9.0, 0, 0, cfg.horizon.islandCanopyB],
      ],
      10,
      cfg.arch.stoneMid,
      KIND_STONE,
    );
    b.cyl(0, 0.9, 0, 4.2, 3.4, 7.6, cfg.arch.stoneLight, 10, KIND_STONE);
    b.torus(0, 5.0, 0, 4.6, 0.26, cfg.arch.goldTrim, KIND_GOLD, 24, 6, 'xz');
    b.lathe(
      0,
      8.5,
      0,
      [
        [0, 3.8, 3.8, 0, 0, cfg.arch.goldTrim],
        [2.6, 2.2, 2.2, 0, 0, cfg.arch.stoneLight],
        [6.8, 0.35, 0.35, 0, 0, cfg.arch.goldTrim],
      ],
      10,
      cfg.arch.goldTrim,
      KIND_GOLD,
    );
    b.crystal(0, 16.5, 0, 1.1, 2.6, cfg.horizon.islandCrystal, 0xffffff, KIND_CRYSTAL, 6);
    for (let i = 0; i < 4; i++) {
      const a = (i / 4) * Math.PI * 2 + Math.PI * 0.25;
      b.cyl(Math.cos(a) * 5.8, 0.8, Math.sin(a) * 5.8, 1.1, 0.8, 5.6, cfg.arch.stoneLight, 8, KIND_STONE);
      b.crystal(Math.cos(a) * 5.8, 7.2, Math.sin(a) * 5.8, 0.45, 1.1, cfg.horizon.islandCrystal, 0xffffff, KIND_CRYSTAL, 6);
    }
    b.pop();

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
            if (i === 10 || i === 20) {
              // Hanging warm brass bridge lantern for magical river twilight reflections
              b.beam([BRIDGE_CENTER_X + sx, y + 0.92, z], [BRIDGE_CENTER_X + sx, y + 1.62, z], 0.06, 0.05, woodDark, 5, KIND_WOOD);
              b.beam([BRIDGE_CENTER_X + sx, y + 1.58, z], [BRIDGE_CENTER_X + sx * 0.84, y + 1.58, z], 0.035, 0.03, goldTrim, 4, KIND_GOLD);
              b.box(BRIDGE_CENTER_X + sx * 0.84, y + 1.34, z, 0.22, 0.28, 0.22, 0xfbbf24, KIND_RUNE, 0.03);
              b.box(BRIDGE_CENTER_X + sx * 0.84, y + 1.50, z, 0.28, 0.07, 0.28, woodDark, KIND_WOOD, 0.02);
            }
          }
        }
      }
      // Subtle under-deck cross bracing beams
      if (i % 4 === 2) {
        b.beam([BRIDGE_CENTER_X - 2.3, y - 0.28, z], [BRIDGE_CENTER_X + 2.3, y - 0.28, z], 0.12, 0.12, woodDark, 6, KIND_WOOD);
      }
    }

    // Scenic Timber Camp Departure Arch framing road from Safe Camp -> Creek Bridge
    if (cfg.safeCampCenter) {
      const ax = BRIDGE_CENTER_X;
      const az = BRIDGE_Z_END + 1.6;
      const ay = getTerrainHeight(ax, az);
      b.push(ax, ay, az);
      for (const sx of [-2.95, 2.95]) {
        b.box(sx, 0.25, 0, 0.65, 0.5, 0.65, stoneMid, KIND_STONE, 0.05);
        b.cyl(sx, 0.45, 0, 0.22, 0.18, 4.1, woodDark, 7, KIND_WOOD);
        b.box(sx, 4.5, 0, 0.5, 0.22, 0.5, goldTrim, KIND_GOLD, 0.03);
      }
      b.box(0, 4.15, 0, 7.1, 0.36, 0.48, woodDark, KIND_WOOD, 0.04);
      b.box(0, 4.62, 0, 7.8, 0.28, 0.72, 0x3b82b8, KIND_STONE, 0.04);
      b.box(0, 4.82, 0, 5.2, 0.16, 0.24, goldTrim, KIND_GOLD, 0.03);
      b.crystal(0, 5.12, 0, 0.24, 0.44, crystalCore, crystalTip, KIND_CRYSTAL, 6);
      b.pop();
    }

    this.dynamicLamps.push(
      { x: BRIDGE_CENTER_X - 2.3, y: 2.3, z: BRIDGE_Z_START, r: 10.5, color: lampRgb, power: 0.48, phase: 0.3 },
      { x: BRIDGE_CENTER_X + 2.3, y: 2.3, z: BRIDGE_Z_END, r: 10.5, color: lampRgb, power: 0.48, phase: 1.7 },
      { x: BRIDGE_CENTER_X, y: 2.6, z: (BRIDGE_Z_START + BRIDGE_Z_END) * 0.5, r: 10.0, color: [1.0, 0.78, 0.38], power: 0.38, phase: 0.9 },
    );

    // East Creek Stepping Stones
    const stepBounds = getSteppingStoneBounds();
    const stepN = Math.max(7, Math.ceil((stepBounds.zEnd - stepBounds.zStart) / 2.2) + 1);
    for (let i = 0; i < stepN; i++) {
      const sz = stepBounds.zStart + (i / (stepN - 1)) * (stepBounds.zEnd - stepBounds.zStart);
      const sx = stepBounds.x + Math.sin(i * 1.4) * 0.45;
      b.cyl(sx, -0.58, sz, 1.15, 0.98, 0.46, stoneLight, 8, KIND_STONE);
    }

    // West Creek Stepping Stones connecting Safe Camp / SW Meadow -> Far West Outpost
    const westBounds = getWestCrossingBounds();
    const westN = Math.max(7, Math.ceil((westBounds.zEnd - westBounds.zStart) / 2.15) + 1);
    for (let i = 0; i < westN; i++) {
      const sz = westBounds.zStart + (i / (westN - 1)) * (westBounds.zEnd - westBounds.zStart);
      const sx = westBounds.x + Math.cos(i * 1.3) * 0.42;
      b.cyl(sx, -0.58, sz, 1.28, 1.1, 0.48, stoneLight, 8, KIND_STONE);
    }

    // --- 2. Sub-Region 1: Safe Adventurer Camp Architecture (AAA Diorama Campfire, Pavilion, Board, Lanterns) ---
    if (cfg.safeCampCenter) {
      const cx = CAMP_CENTER_X;
      const cz = CAMP_CENTER_Z;
      const cy = getTerrainHeight(cx, cz);

      // Rich stone hearth ring, ash pit, crossed logs, iron kettle tripod & tiered roaring flame core
      b.cyl(cx, cy - 0.02, cz, 1.48, 1.38, 0.14, stoneAccent, 12, KIND_STONE);
      b.cyl(cx, cy + 0.08, cz, 0.88, 0.82, 0.08, 0x3b2c2a, 10, KIND_STONE);
      for (let i = 0; i < 10; i++) {
        const a = (i / 10) * Math.PI * 2;
        const sr = 1.08 + (i % 2) * 0.06;
        b.box(cx + Math.cos(a) * sr, cy + 0.18, cz + Math.sin(a) * sr, 0.42, 0.30, 0.36, i % 2 === 0 ? stoneMid : stoneLight, KIND_STONE, 0.06, -a);
      }
      b.beam([cx - 0.72, cy + 0.18, cz - 0.32], [cx + 0.72, cy + 0.38, cz + 0.32], 0.13, 0.10, woodDark, 6, KIND_WOOD);
      b.beam([cx + 0.72, cy + 0.18, cz - 0.32], [cx - 0.72, cy + 0.38, cz + 0.32], 0.13, 0.10, woodDark, 6, KIND_WOOD);
      b.beam([cx - 0.18, cy + 0.18, cz - 0.68], [cx + 0.22, cy + 0.34, cz + 0.68], 0.11, 0.09, woodLight, 6, KIND_WOOD);
      // Warm ember bed + layered flame tongues
      b.ball(cx, cy + 0.24, cz, 0.46, 0.18, 0.44, 0xff5a1f, 8, 5, KIND_RUNE);
      b.crystal(cx, cy + 0.76, cz, 0.30, 0.64, 0xff6b1a, 0xfff7b8, KIND_CRYSTAL, 6);
      b.crystal(cx - 0.18, cy + 0.56, cz + 0.12, 0.17, 0.38, 0xff4d12, 0xfef08a, KIND_CRYSTAL, 5);
      b.crystal(cx + 0.19, cy + 0.54, cz - 0.10, 0.15, 0.34, 0xf97316, 0xfef9c3, KIND_CRYSTAL, 5);

      // Iron tripod & soup pot suspended over the campfire
      for (let i = 0; i < 3; i++) {
        const a = (i / 3) * Math.PI * 2 + 0.4;
        b.beam([cx + Math.cos(a) * 1.38, cy, cz + Math.sin(a) * 1.38], [cx, cy + 1.98, cz], 0.045, 0.032, 0x3f4350, 5, KIND_GOLD);
      }
      b.cyl(cx, cy + 1.04, cz, 0.36, 0.32, 0.34, 0x3b4252, 8, KIND_STONE);
      b.torus(cx, cy + 1.38, cz, 0.33, 0.04, goldTrim, KIND_GOLD, 16, 5, 'xz');

      // Cozy carved log benches flanking the campfire (keeps clear front path!)
      for (const bAng of [Math.PI * 0.78, Math.PI * 0.22]) {
        const bx = cx + Math.cos(bAng) * 3.1;
        const bz = cz + Math.sin(bAng) * 3.1;
        b.push(bx, cy, bz, -bAng + Math.PI * 0.5);
        b.cyl(-0.85, 0, 0, 0.22, 0.2, 0.38, stoneMid, 7, KIND_STONE);
        b.cyl(0.85, 0, 0, 0.22, 0.2, 0.38, stoneMid, 7, KIND_STONE);
        b.box(0, 0.44, 0, 2.25, 0.22, 0.56, woodLight, KIND_WOOD, 0.05);
        b.pop();
      }

      // Handcrafted Guild Explorer Pavilion beside Recruiter (-39.5, 32.5)
      const tx = cx - 7.5;
      const tz = cz - 5.5;
      const ty = getTerrainHeight(tx, tz);
      b.push(tx, ty, tz, 0.42);
      // Timber deck + stone foundation step + woven welcome rug
      b.box(0, 0.08, 0, 5.8, 0.22, 4.9, stoneMid, KIND_STONE, 0.05);
      b.box(0, 0.21, 0, 5.4, 0.12, 4.5, woodLight, KIND_WOOD, 0.03);
      b.box(0, 0.24, 2.48, 2.2, 0.12, 0.72, stoneLight, KIND_STONE, 0.03);
      b.box(0, 0.29, 0.2, 3.2, 0.04, 2.3, 0xd96b7e, KIND_STONE, 0.01);
      b.box(0, 0.30, 0.2, 2.8, 0.035, 1.9, 0xfff1dc, KIND_STONE, 0.01);
      // Four carved pillars with stone plinths, rafters & hanging front lanterns
      for (const px of [-2.35, 2.35]) {
        for (const pz of [-1.95, 1.95]) {
          b.box(px, 0.42, pz, 0.42, 0.36, 0.42, stoneLight, KIND_STONE, 0.04);
          b.cyl(px, 0.56, pz, 0.16, 0.14, 2.35, woodDark, 7, KIND_WOOD);
          b.box(px, 2.82, pz, 0.30, 0.14, 0.30, goldTrim, KIND_GOLD, 0.02);
        }
        // Side beams
        b.beam([px, 2.74, -2.0], [px, 2.74, 2.0], 0.11, 0.11, woodDark, 6, KIND_WOOD);
      }
      b.beam([-2.4, 2.74, 1.95], [2.4, 2.74, 1.95], 0.12, 0.12, woodDark, 6, KIND_WOOD);
      b.beam([-2.4, 2.74, -1.95], [2.4, 2.74, -1.95], 0.12, 0.12, woodDark, 6, KIND_WOOD);
      // Layered scalloped guild canopy roof (warm ivory & rose-coral tiers + gold spire finial)
      b.lathe(
        0,
        2.74,
        0,
        [
          [0, 3.85, 3.35, 0, 0, 0xe87b8f],
          [0.26, 3.55, 3.08, 0, 0, 0xfff5eb],
          [0.72, 2.85, 2.48, 0, 0, 0xf296a6],
          [1.22, 1.92, 1.68, 0, 0, 0xffe4ec],
          [1.76, 0.88, 0.78, 0, 0, 0xe87b8f],
          [2.24, 0.14, 0.14, 0, 0, goldTrim],
        ],
        8,
        0xf5a9b8,
        KIND_STONE,
      );
      b.crystal(0, 5.26, 0, 0.22, 0.42, goldTrim, 0xfff9db, KIND_GOLD, 6);
      // Front roof valance flags + hanging warm lanterns
      for (const lx of [-1.85, 1.85]) {
        b.beam([lx, 2.72, 2.02], [lx, 2.32, 2.02], 0.025, 0.025, goldTrim, 4, KIND_GOLD);
        b.box(lx, 2.18, 2.02, 0.26, 0.30, 0.26, 0xfbbf24, KIND_RUNE, 0.03);
        b.box(lx, 2.35, 2.02, 0.32, 0.08, 0.32, woodDark, KIND_WOOD, 0.02);
      }
      // Cargo crates, oak barrels & shield rack inside/beside pavilion
      b.box(-1.65, 0.56, -1.05, 0.78, 0.62, 0.68, woodLight, KIND_WOOD, 0.04, 0.12);
      b.box(-1.55, 1.12, -1.05, 0.54, 0.50, 0.52, woodDark, KIND_WOOD, 0.03, -0.2);
      b.cyl(1.72, 0.27, -1.18, 0.38, 0.36, 0.88, woodDark, 9, KIND_WOOD);
      b.torus(1.72, 0.46, -1.18, 0.39, 0.03, goldTrim, KIND_GOLD, 14, 4, 'xz');
      b.torus(1.72, 0.96, -1.18, 0.39, 0.03, goldTrim, KIND_GOLD, 14, 4, 'xz');
      b.pop();

      // Detailed Guild Bounty Notice Board beside Ellie (-24.5, 33.0)
      const nx = cx + 7.5;
      const nz = cz - 5.0;
      const ny = getTerrainHeight(nx, nz);
      b.push(nx, ny, nz, -0.45);
      b.box(-1.12, 0.16, 0, 0.44, 0.32, 0.44, stoneMid, KIND_STONE, 0.04);
      b.box(1.12, 0.16, 0, 0.44, 0.32, 0.44, stoneMid, KIND_STONE, 0.04);
      b.cyl(-1.12, 0.26, 0, 0.13, 0.11, 2.28, woodDark, 6, KIND_WOOD);
      b.cyl(1.12, 0.26, 0, 0.13, 0.11, 2.28, woodDark, 6, KIND_WOOD);
      b.box(0, 1.56, 0, 2.52, 1.38, 0.18, woodDark, KIND_WOOD, 0.03);
      b.box(0, 1.56, 0.02, 2.26, 1.14, 0.16, 0xd8b184, KIND_WOOD, 0.02);
      // Pitched shingle roof canopy + gold crest
      b.box(0, 2.38, 0.20, 2.95, 0.14, 0.62, 0x3b82b8, KIND_STONE, 0.02, 0);
      b.box(0, 2.52, 0, 3.0, 0.16, 0.38, 0x5ca9dc, KIND_STONE, 0.02);
      b.box(0, 2.66, 0, 3.06, 0.10, 0.16, goldTrim, KIND_GOLD, 0.02);
      // Hanging parchment bounty notices with wax seals
      b.box(-0.62, 1.66, 0.12, 0.62, 0.66, 0.03, 0xfef3c7, KIND_STONE, 0.01, -0.06);
      b.ball(-0.62, 1.94, 0.145, 0.06, 0.06, 0.03, 0xe11d48, 6, 4, KIND_STONE);
      b.box(0.06, 1.44, 0.125, 0.56, 0.58, 0.03, 0xfffbeb, KIND_STONE, 0.01, 0.04);
      b.box(0.68, 1.64, 0.12, 0.58, 0.72, 0.03, 0xe0f2fe, KIND_STONE, 0.01, -0.03);
      b.ball(0.68, 1.95, 0.145, 0.06, 0.06, 0.03, 0x0284c7, 6, 4, KIND_STONE);
      // Hanging side lantern arm
      b.beam([1.12, 2.12, 0], [1.62, 2.12, 0.18], 0.05, 0.04, 0x3f4350, 5, KIND_GOLD);
      b.box(1.60, 1.88, 0.18, 0.24, 0.28, 0.24, 0xfbbf24, KIND_RUNE, 0.03);
      b.box(1.60, 2.04, 0.18, 0.30, 0.08, 0.30, woodDark, KIND_WOOD, 0.02);
      // Small wooden supply crate at foot of notice board
      b.box(-1.55, 0.28, 0.42, 0.62, 0.56, 0.56, woodLight, KIND_WOOD, 0.04, 0.24);
      b.pop();

      // Crafted Perimeter Camp Lantern Posts with stone bases, curved brackets & caps
      for (let i = 0; i < 8; i++) {
        const a = (i / 8) * Math.PI * 2 + 0.3;
        const fx = cx + Math.cos(a) * (CAMP_SAFE_RADIUS - 0.8);
        const fz = cz + Math.sin(a) * (CAMP_SAFE_RADIUS - 0.8);
        if (Math.hypot(fx - (cx + 8), fz - (cz - 4)) < 4.5) continue;
        const fy = getTerrainHeight(fx, fz);
        b.push(fx, fy, fz, -a + Math.PI);
        b.box(0, 0.14, 0, 0.48, 0.28, 0.48, stoneMid, KIND_STONE, 0.04);
        b.cyl(0, 0.26, 0, 0.12, 0.09, i % 2 === 0 ? 1.85 : 1.08, woodDark, 6, KIND_WOOD);
        if (i % 2 === 0) {
          b.beam([0, 2.02, 0], [0.46, 2.02, 0], 0.045, 0.035, 0x3f4350, 5, KIND_GOLD);
          b.box(0.42, 1.72, 0, 0.26, 0.30, 0.26, 0xfbbf24, KIND_RUNE, 0.03);
          b.box(0.42, 1.90, 0, 0.34, 0.08, 0.34, woodDark, KIND_WOOD, 0.02);
          b.box(0.42, 1.54, 0, 0.30, 0.06, 0.30, goldTrim, KIND_GOLD, 0.02);
          this.dynamicLamps.push({
            x: fx,
            y: fy + 1.8,
            z: fz,
            r: 8.5,
            color: [1.0, 0.78, 0.36],
            power: 0.32,
            phase: i * 1.1,
          });
        } else {
          b.box(0, 1.38, 0, 0.26, 0.12, 0.26, goldTrim, KIND_GOLD, 0.02);
        }
        b.pop();
      }

      // Cozy camp supply barrels on clear SW edge balancing the portal side
      const sbx = cx - 4.2;
      const sbz = cz + 5.4;
      const sby = getTerrainHeight(sbx, sbz);
      b.cyl(sbx, sby, sbz, 0.42, 0.38, 0.92, woodDark, 9, KIND_WOOD);
      b.torus(sbx, sby + 0.28, sbz, 0.41, 0.03, goldTrim, KIND_GOLD, 14, 4, 'xz');
      b.torus(sbx, sby + 0.72, sbz, 0.41, 0.03, goldTrim, KIND_GOLD, 14, 4, 'xz');
      b.box(sbx + 0.85, sby + 0.32, sbz + 0.22, 0.68, 0.64, 0.68, woodLight, KIND_WOOD, 0.04, -0.3);

      this.dynamicLamps.push({
        x: cx,
        y: cy + 1.6,
        z: cz,
        r: 18.5,
        color: [1.0, 0.60, 0.22],
        power: 1.15,
        phase: 0.9,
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
      // Ancient stone arch lintels connecting alternating ruin colonnade pairs
      for (const idxA of [0, 4]) {
        const a0 = (idxA / 8) * Math.PI * 2 + 0.2;
        const a1 = ((idxA + 1) / 8) * Math.PI * 2 + 0.2;
        const x0 = RUINS_CENTER_X + Math.cos(a0) * (RUINS_RADIUS - 1.5);
        const z0 = RUINS_CENTER_Z + Math.sin(a0) * (RUINS_RADIUS - 1.5);
        const x1 = RUINS_CENTER_X + Math.cos(a1) * (RUINS_RADIUS - 1.5);
        const z1 = RUINS_CENTER_Z + Math.sin(a1) * (RUINS_RADIUS - 1.5);
        b.beam([x0, getTerrainHeight(x0, z0) + 3.9, z0], [x1, getTerrainHeight(x1, z1) + 4.4, z1], 0.34, 0.32, stoneLight, 6, KIND_STONE);
      }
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

    // --- 8. Roadside Blessing Buff Shrine removed per balance update ---
    this.shrinePos = snapToWalkable(cfg.shrinePos.x, cfg.shrinePos.z, 0.65);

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
      const rx = STAIR_CENTER_X + side * 4.55;
      for (const lz of [STAIR_Z_BOTTOM + 0.2, (STAIR_Z_BOTTOM + STAIR_Z_TOP) * 0.5, STAIR_Z_TOP - 0.2]) {
        const ly = getTerrainHeight(rx, lz);
        b.box(rx, ly + 0.36, lz, 0.56, 0.86, 0.56, stoneMid, KIND_STONE, 0.05);
        b.box(rx, ly + 0.84, lz, 0.66, 0.14, 0.66, stoneLight, KIND_STONE, 0.04);
        b.box(rx, ly + 1.05, lz, 0.26, 0.26, 0.26, runeHex, KIND_RUNE, 0.03);
        b.box(rx, ly + 1.24, lz, 0.42, 0.10, 0.42, goldTrim, KIND_GOLD, 0.03);
        this.dynamicLamps.push({ x: rx, y: ly + 1.15, z: lz, r: 8.0, color: lampRgb, power: 0.26, phase: lz });
      }
      const railBotY = getTerrainHeight(rx, STAIR_Z_BOTTOM + 0.2) + 0.72;
      const railTopY = getTerrainHeight(rx, STAIR_Z_TOP - 0.2) + 0.72;
      b.beam([rx, railBotY, STAIR_Z_BOTTOM + 0.2], [rx, railTopY, STAIR_Z_TOP - 0.2], 0.10, 0.10, stoneLight, 6, KIND_STONE, true);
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

    // --- 10. Far West Lookout Watchtower Outpost (WEST_TOWER_X=-76.5, Z=1.5) ---
    {
      const wy = getTerrainHeight(WEST_TOWER_X, WEST_TOWER_Z) - 0.12;
      b.push(WEST_TOWER_X, wy, WEST_TOWER_Z, 0.35);
      b.box(0, 0.45, 0, 5.4, 0.9, 5.4, stoneMid, KIND_STONE, 0.08);
      b.box(0, 3.6, 0, 4.4, 5.6, 4.4, cfg.biome === 'volcano' ? stoneAccent : 0xfff5eb, KIND_STONE, 0.08);
      // Corner stone buttresses & timber framing
      for (const sx of [-2.2, 2.2]) {
        for (const sz of [-2.2, 2.2]) {
          b.box(sx, 3.6, sz, 0.65, 5.8, 0.65, stoneLight, KIND_STONE, 0.05);
        }
      }
      // Flared timber battlement deck + balcony rails
      b.box(0, 6.55, 0, 5.8, 0.42, 5.8, woodDark, KIND_WOOD, 0.05);
      for (const s of [-2.65, 2.65]) {
        b.box(0, 7.15, s, 5.6, 0.75, 0.25, woodLight, KIND_WOOD, 0.03);
        b.box(s, 7.15, 0, 0.25, 0.75, 5.6, woodLight, KIND_WOOD, 0.03);
      }
      // Glowing arched watch window & warm timber door
      b.box(0, 1.85, 2.22, 1.35, 2.0, 0.24, woodDark, KIND_WOOD, 0.03);
      b.box(0, 4.6, 2.23, 0.85, 1.15, 0.16, 0xfbbf24, KIND_RUNE, 0.02);
      // Four turret posts + pitched spire roof
      for (const sx of [-2.25, 2.25]) {
        for (const sz of [-2.25, 2.25]) {
          b.cyl(sx, 6.75, sz, 0.2, 0.18, 2.7, woodDark, 6, KIND_WOOD);
        }
      }
      const roofCol = cfg.biome === 'forest' ? 0xd96b7e : cfg.biome === 'volcano' ? 0xb91c1c : cfg.biome === 'desert' ? 0xd97706 : 0x3b82b8;
      b.lathe(
        0,
        9.4,
        0,
        [
          [0, 4.0, 4.0, 0, 0, roofCol],
          [1.6, 2.3, 2.3, 0, 0, roofCol],
          [3.5, 0.25, 0.25, 0, 0, goldTrim],
        ],
        8,
        roofCol,
        KIND_STONE,
      );
      b.crystal(0, 13.4, 0, 0.36, 0.78, crystalCore, crystalTip, KIND_CRYSTAL, 6);
      // Fluttering side pennant banners
      b.box(2.95, 5.2, 1.5, 0.08, 2.6, 0.95, 0xe11d48, KIND_STONE, 0.02);
      b.box(2.95, 3.85, 1.5, 0.1, 0.18, 1.0, goldTrim, KIND_GOLD, 0.02);
      b.pop();
      this.dynamicLamps.push({
        x: WEST_TOWER_X + 1.5,
        y: wy + 5.2,
        z: WEST_TOWER_Z + 2.4,
        r: 14,
        color: [1.0, 0.74, 0.34],
        power: 0.72,
        phase: 2.3,
      });
    }

    // --- 11. Far East Crystal Gazebo Terrace (EAST_GAZEBO_X=74.5, Z=-12.0) ---
    {
      const gy = getTerrainHeight(EAST_GAZEBO_X, EAST_GAZEBO_Z) - 0.1;
      b.push(EAST_GAZEBO_X, gy, EAST_GAZEBO_Z);
      b.cyl(0, 0, 0, 6.2, 5.8, 0.38, stoneMid, 8, KIND_STONE, Math.PI / 8);
      b.cyl(0, 0.38, 0, 5.4, 5.2, 0.24, stoneLight, 8, KIND_STONE, Math.PI / 8);
      for (let i = 0; i < 8; i++) {
        const a = (i / 8) * Math.PI * 2 + Math.PI / 8;
        const px = Math.cos(a) * 4.65;
        const pz = Math.sin(a) * 4.65;
        b.box(px, 0.8, pz, 0.65, 0.55, 0.65, stoneMid, KIND_STONE, 0.04);
        b.cyl(px, 1.05, pz, 0.24, 0.2, 4.1, stoneLight, 8, KIND_STONE);
        b.box(px, 5.18, pz, 0.62, 0.24, 0.62, goldTrim, KIND_GOLD, 0.03);
      }
      b.torus(0, 5.3, 0, 4.7, 0.2, goldTrim, KIND_GOLD, 24, 6, 'xz');
      b.lathe(
        0,
        5.35,
        0,
        [
          [0, 5.2, 5.2, 0, 0, stoneLight],
          [1.4, 4.0, 4.0, 0, 0, goldTrim],
          [3.1, 2.0, 2.0, 0, 0, stoneLight],
          [4.4, 0.2, 0.2, 0, 0, goldTrim],
        ],
        8,
        stoneLight,
        KIND_STONE,
      );
      b.crystal(0, 10.2, 0, 0.52, 1.25, crystalCore, crystalTip, KIND_CRYSTAL, 6);
      // Central glowing star plinth
      b.cyl(0, 0.62, 0, 1.1, 0.9, 1.0, stoneMid, 8, KIND_STONE);
      b.crystal(0, 2.25, 0, 0.48, 0.98, runeHex, 0xffffff, KIND_CRYSTAL, 6);
      b.pop();
      this.dynamicLamps.push({
        x: EAST_GAZEBO_X,
        y: gy + 2.6,
        z: EAST_GAZEBO_Z,
        r: 15,
        color: lampRgb,
        power: 0.72,
        phase: 1.4,
      });
    }

    // --- 12. South Village Hamlet (VILLAGE_CENTER = (6, 66)): Cottages, Well, Market Stall, Wagon & Fences ---
    {
      const buildCottage = (cx: number, cz: number, rot: number, roofHex: number, wallHex: number) => {
        const cy = getTerrainHeight(cx, cz) - 0.1;
        b.push(cx, cy, cz, rot);
        // Stone plinth foundation + warm stucco walls + corner beams
        b.box(0, 0.3, 0, 6.0, 0.6, 5.0, stoneMid, KIND_STONE, 0.06);
        b.box(0, 2.1, 0, 5.4, 3.0, 4.4, wallHex, KIND_STONE, 0.06);
        for (const sx of [-2.7, 2.7]) {
          for (const sz of [-2.2, 2.2]) {
            b.box(sx, 2.1, sz, 0.3, 3.1, 0.3, woodDark, KIND_WOOD, 0.02);
          }
        }
        // Timber doorway + stone step + warm glowing windows
        b.box(0, 1.35, 2.24, 1.15, 1.8, 0.18, woodDark, KIND_WOOD, 0.03);
        b.box(0, 0.3, 2.62, 1.65, 0.3, 0.72, stoneLight, KIND_STONE, 0.03);
        for (const wx of [-1.65, 1.65]) {
          b.box(wx, 2.2, 2.23, 0.85, 0.85, 0.12, 0xfbbf24, KIND_RUNE, 0.02);
          b.box(wx, 2.2, 2.28, 0.98, 0.1, 0.14, woodDark, KIND_WOOD, 0.01);
        }
        // Pitched gable shingle roof + chimney
        b.lathe(
          0,
          3.6,
          0,
          [
            [0, 4.35, 3.55, 0, 0, roofHex],
            [1.15, 2.95, 2.4, 0, 0, roofHex],
            [2.35, 0.75, 0.6, 0, 0, goldTrim],
          ],
          4,
          roofHex,
          KIND_STONE,
          Math.PI / 4,
        );
        b.box(1.65, 4.5, -0.95, 0.72, 2.2, 0.72, stoneAccent, KIND_STONE, 0.04);
        b.box(1.65, 5.66, -0.95, 0.88, 0.2, 0.88, stoneLight, KIND_STONE, 0.03);
        b.pop();
      };

      const wallCol =
        cfg.biome === 'volcano' ? 0x4b4248 : cfg.biome === 'desert' ? 0xf3dfc1 : cfg.biome === 'sanctum' || cfg.biome === 'cavern' ? 0xe0e7ff : 0xfff8ed;
      const roofA =
        cfg.biome === 'forest' ? 0xf472b6 : cfg.biome === 'volcano' ? 0x991b1b : cfg.biome === 'desert' ? 0xd97706 : cfg.biome === 'snow' ? 0x7dd3fc : 0xe07b5d;
      const roofB =
        cfg.biome === 'forest' ? 0x5eead4 : cfg.biome === 'volcano' ? 0x7c2d12 : cfg.biome === 'desert' ? 0xb45309 : cfg.biome === 'snow' ? 0x60a5fa : 0x4a90b8;

      buildCottage(VILLAGE_COTTAGE_L.x, VILLAGE_COTTAGE_L.z, 0.24, roofA, wallCol);
      buildCottage(VILLAGE_COTTAGE_R.x, VILLAGE_COTTAGE_R.z, -0.26, roofB, wallCol);

      // Village Central Stone Well
      const wx = VILLAGE_CENTER_X;
      const wz = VILLAGE_CENTER_Z + 1.5;
      const wy = getTerrainHeight(wx, wz) - 0.05;
      b.push(wx, wy, wz);
      b.cyl(0, 0, 0, 1.35, 1.2, 0.9, stoneMid, 10, KIND_STONE);
      b.cyl(0, 0.85, 0, 1.44, 1.44, 0.16, stoneLight, 10, KIND_STONE);
      b.cyl(0, 0.65, 0, 0.95, 0.95, 0.14, 0x38bdf8, 8, KIND_CRYSTAL);
      b.cyl(-1.05, 0.9, 0, 0.11, 0.09, 1.85, woodDark, 6, KIND_WOOD);
      b.cyl(1.05, 0.9, 0, 0.11, 0.09, 1.85, woodDark, 6, KIND_WOOD);
      b.box(0, 2.75, 0.25, 2.5, 0.14, 0.72, roofA, KIND_STONE, 0.03);
      b.box(0, 2.9, 0, 2.55, 0.16, 0.45, goldTrim, KIND_GOLD, 0.03);
      b.pop();

      // Market Awning Stall + Wooden Supply Wagon
      const msx = VILLAGE_CENTER_X - 8.5;
      const msz = VILLAGE_CENTER_Z + 8.5;
      const msy = getTerrainHeight(msx, msz);
      b.push(msx, msy, msz, 0.42);
      b.box(0, 0.55, 0, 3.2, 0.18, 1.45, woodLight, KIND_WOOD, 0.03);
      for (const px of [-1.45, 1.45]) {
        b.cyl(px, 0, -0.6, 0.09, 0.08, 2.25, woodDark, 6, KIND_WOOD);
        b.cyl(px, 0, 0.6, 0.09, 0.08, 1.95, woodDark, 6, KIND_WOOD);
      }
      b.box(0, 2.22, 0, 3.55, 0.14, 1.95, 0xe87b8f, KIND_STONE, 0.02);
      b.box(0, 2.25, 0.2, 1.2, 0.16, 1.95, 0xfff5eb, KIND_STONE, 0.02);
      b.box(-0.75, 0.85, 0, 0.52, 0.42, 0.52, woodDark, KIND_WOOD, 0.03);
      b.ball(0.45, 0.82, 0, 0.26, 0.24, 0.26, 0xf97316, 8, 6, KIND_STONE);
      b.ball(0.95, 0.8, 0.12, 0.22, 0.2, 0.22, 0xfde047, 8, 6, KIND_STONE);
      b.pop();

      const wgx = VILLAGE_CENTER_X + 9.2;
      const wgz = VILLAGE_CENTER_Z + 7.5;
      const wgy = getTerrainHeight(wgx, wgz);
      b.push(wgx, wgy, wgz, -0.52);
      b.box(0, 0.82, 0, 2.0, 0.24, 3.2, woodLight, KIND_WOOD, 0.04);
      for (const side of [-1.05, 1.05]) {
        b.box(side, 1.15, 0, 0.16, 0.65, 3.1, woodDark, KIND_WOOD, 0.03);
        for (const wz of [-0.95, 0.95]) {
          b.push(side * 1.12, 0.52, wz, Math.PI * 0.5);
          b.torus(0, 0, 0, 0.48, 0.09, woodDark, KIND_WOOD, 14, 5, 'xy');
          b.pop();
        }
      }
      b.box(0, 1.35, -0.55, 1.25, 0.85, 1.15, 0xeab308, KIND_STONE, 0.08, 0.08);
      b.box(0.15, 1.25, 0.82, 0.95, 0.65, 0.85, 0xca8a04, KIND_STONE, 0.06, -0.15);
      b.pop();
    }

    // --- 13. Northern Wing Balconies (WEST_BALCONY=(-54, -52), EAST_BALCONY=(54, -52)) ---
    for (const [bx, bz, side] of [
      [WEST_BALCONY_X, WEST_BALCONY_Z, -1],
      [EAST_BALCONY_X, EAST_BALCONY_Z, 1],
    ] as const) {
      const by = getTerrainHeight(bx, bz);
      for (let i = 0; i < 6; i++) {
        const a = Math.PI * 0.2 + (i / 5) * Math.PI * 1.1 + (side < 0 ? 0.85 : -0.35);
        const px = bx + Math.cos(a) * (BALCONY_RADIUS - 1.2);
        const pz = bz + Math.sin(a) * (BALCONY_RADIUS - 1.2);
        b.box(px, by + 0.35, pz, 1.15, 0.7, 1.15, stoneMid, KIND_STONE, 0.05);
        b.cyl(px, by + 0.7, pz, 0.42, 0.34, 4.2 + (i % 2) * 1.2, stoneLight, 8, KIND_STONE);
        if (i % 2 === 0) {
          b.crystal(px, by + 5.2 + (i % 2) * 1.2, pz, 0.28, 0.56, crystalCore, crystalTip, KIND_CRYSTAL, 6);
        }
      }
      b.cyl(bx, by, bz, 2.2, 1.9, 0.35, stoneMid, 8, KIND_STONE);
      b.torus(bx, by + 0.35, bz, 1.8, 0.08, runeHex, KIND_RUNE, 22, 5, 'xz');
    }

    // --- 14. Ancient Broken Aqueduct Arches near NW Ruins + Roadside Signposts + Fences ---
    for (let i = 0; i < 3; i++) {
      const ax = -26.0 + i * 5.2;
      const az = -11.5 + i * 0.6;
      const ay = getTerrainHeight(ax, az);
      b.box(ax, ay + 1.8, az, 1.1, 3.8, 1.1, stoneMid, KIND_STONE, 0.06);
      if (i < 2) {
        b.beam([ax, ay + 3.4, az], [ax + 5.2, ay + 3.4, az + 0.6], 0.48, 0.48, stoneLight, 6, KIND_STONE);
      }
    }
    // Split-rail wooden fences guiding eyes along South Village road & plaza edges
    const addFenceSpan = (x0: number, z0: number, x1: number, z1: number, count: number) => {
      for (let i = 0; i <= count; i++) {
        const t = i / count;
        const fx = x0 + (x1 - x0) * t;
        const fz = z0 + (z1 - z0) * t;
        if (getRiverSignedDist(fx, fz) < 0.8) continue;
        const fy = getTerrainHeight(fx, fz);
        b.cyl(fx, fy, fz, 0.11, 0.09, 1.05, woodDark, 5, KIND_WOOD);
        if (i < count) {
          const nx = x0 + (x1 - x0) * ((i + 1) / count);
          const nz = z0 + (z1 - z0) * ((i + 1) / count);
          const ny = getTerrainHeight(nx, nz);
          b.beam([fx, fy + 0.42, fz], [nx, ny + 0.42, nz], 0.055, 0.055, woodLight, 4, KIND_WOOD);
          b.beam([fx, fy + 0.78, fz], [nx, ny + 0.78, nz], 0.055, 0.055, woodLight, 4, KIND_WOOD);
        }
      }
    };
    addFenceSpan(-13.5, 42.0, -5.0, 56.0, 5);
    addFenceSpan(2.0, 39.0, 12.5, 53.0, 5);
    addFenceSpan(-66.0, 16.0, -58.0, 12.0, 3);

    // Directional wooden signposts
    for (const [sx, sz, rot] of [
      [11.5, 8.8, -0.4],
      [-5.5, 41.5, 0.3],
      [41.5, 9.5, -0.8],
    ] as const) {
      const sy = getTerrainHeight(sx, sz);
      b.push(sx, sy, sz, rot);
      b.cyl(0, 0, 0, 0.12, 0.09, 2.25, woodDark, 6, KIND_WOOD);
      b.box(0.45, 1.85, 0, 1.15, 0.28, 0.08, woodLight, KIND_WOOD, 0.02, 0.05);
      b.box(-0.38, 1.48, 0, 0.98, 0.26, 0.08, woodLight, KIND_WOOD, 0.02, -0.06);
      b.pop();
    }

    // --- 15. SE Lotus Pond Rowboat, Floating Lotus Pads & Riverbank Cattail Reeds ---
    {
      const boatX = SE_POND_X - SE_POND_RX + 2.4;
      const boatZ = SE_POND_Z - 1.2;
      b.push(boatX, -0.28, boatZ, 0.58);
      b.box(0, 0, 0, 1.6, 0.32, 3.6, woodDark, KIND_WOOD, 0.08);
      b.box(0, 0.18, 0, 1.25, 0.22, 3.1, woodLight, KIND_WOOD, 0.04);
      b.box(0, 0.26, 0.1, 1.38, 0.08, 0.42, woodDark, KIND_WOOD, 0.02);
      b.pop();

      const reedRng = makeRng(3311 + cfg.seed);
      // Floating lotus/lily pads on SE Pond
      for (let i = 0; i < 18; i++) {
        const a = (i / 18) * Math.PI * 2 + reedRng() * 0.25;
        const rr = 0.28 + reedRng() * 0.52;
        const lx = SE_POND_X + Math.cos(a) * SE_POND_RX * rr;
        const lz = SE_POND_Z + Math.sin(a) * SE_POND_RZ * rr;
        b.cyl(lx, -0.34, lz, 0.58 + reedRng() * 0.32, 0.58 + reedRng() * 0.32, 0.05, 0x34d399, 8, KIND_FOLIAGE);
        if (i % 3 === 0) {
          b.ball(lx, -0.22, lz, 0.2, 0.15, 0.2, 0xf9a8d4, 7, 5, KIND_SAKURA);
        }
      }
      // Cattail reeds hugging creek & SE pond edges
      for (let i = 0; i < 36; i++) {
        const isPond = i < 16;
        const rx = isPond
          ? SE_POND_X + Math.cos((i / 16) * Math.PI * 2) * (SE_POND_RX + 0.65)
          : -88 + reedRng() * 176;
        const rz = isPond
          ? SE_POND_Z + Math.sin((i / 16) * Math.PI * 2) * (SE_POND_RZ + 0.65)
          : riverCenterZ(rx) + (reedRng() < 0.5 ? -1 : 1) * 5.8;
        const ry = getTerrainHeight(rx, rz);
        if (ry < -0.55) continue;
        for (let k = 0; k < 3; k++) {
          const ox = (reedRng() - 0.5) * 0.7;
          const oz = (reedRng() - 0.5) * 0.7;
          const h = 1.15 + reedRng() * 0.65;
          b.cyl(rx + ox, ry, rz + oz, 0.045, 0.025, h, 0x4d7c0f, 5, KIND_FOLIAGE);
          b.cyl(rx + ox, ry + h * 0.72, rz + oz, 0.075, 0.07, 0.32, 0x713f12, 5, KIND_WOOD);
        }
      }
    }

    // --- 15. Cinematic Off-Road Monster Zone Vignettes (0 extra draw calls!) ---
    // Rich storytelling props flanking all 8 monster pack meadows so hunting zones feel alive & filmic
    const vignetteRng = makeRng(4417 + cfg.seed * 131);
    const vignetteSpots: ReadonlyArray<[number, number, number, 'shrine' | 'battle' | 'camp' | 'crystal']> = [
      [21.8, 45.8, -0.42, 'camp'],     // SE meadow flank
      [-29.5, 65.5, 0.36, 'shrine'],   // SW meadow flank
      [-26.2, 8.8, 0.65, 'battle'],    // North creek west flank
      [30.5, -9.8, -0.55, 'crystal'],  // East landmark flank
      [-24.0, -18.5, 0.28, 'shrine'],  // Mid-north ruins flank
      [23.8, -26.5, -0.35, 'battle'],  // Staircase east flank
      [-30.5, -43.5, 0.48, 'crystal'], // Upper western sanctum flank
      [31.5, -43.0, -0.48, 'shrine'],  // Upper eastern sanctum flank
    ];
    const warmFlameHex = cfg.biome === 'snow' ? 0x7dd3fc : cfg.biome === 'cavern' ? 0x38bdf8 : cfg.biome === 'sanctum' ? 0xe879f9 : 0xff8a2b;
    const warmFlameTip = cfg.biome === 'snow' || cfg.biome === 'cavern' ? 0xf0f9ff : cfg.biome === 'sanctum' ? 0xfdf4ff : 0xfef08a;
    const flameRgb: [number, number, number] =
      cfg.biome === 'snow' || cfg.biome === 'cavern'
        ? [0.45, 0.85, 1.0]
        : cfg.biome === 'sanctum'
          ? [0.88, 0.52, 1.0]
          : [1.0, 0.66, 0.28];
    const bannerHex =
      cfg.biome === 'snow' ? 0x334155 : cfg.biome === 'forest' ? 0x166534 : cfg.biome === 'water' ? 0x0f766e : 0x7f1d1d;

    for (let vIdx = 0; vIdx < vignetteSpots.length; vIdx++) {
      const [vx, vz, vRot, vKind] = vignetteSpots[vIdx];
      if (getRiverSignedDist(vx, vz) < 1.8) continue;
      const vy = getTerrainHeight(vx, vz) - 0.06;
      b.push(vx, vy, vz, vRot);

      // Grounded mossy boulder cluster anchoring the vignette silhouette
      b.ball(-1.8, 0.45, -1.2, 1.25, 0.72, 1.05, stoneAccent, 8, 5, KIND_STONE);
      b.ball(-0.8, 0.28, -1.8, 0.75, 0.48, 0.68, stoneMid, 7, 5, KIND_STONE);
      b.ball(1.9, 0.34, 0.9, 0.85, 0.52, 0.76, stoneAccent, 7, 5, KIND_STONE);

      // Warm ritual brazier casting cinematic warm-vs-cool light across the monster pack
      const bx = 0.65;
      const bz = -0.35;
      for (let leg = 0; leg < 3; leg++) {
        const la = (leg / 3) * Math.PI * 2;
        b.beam([bx + Math.cos(la) * 0.42, 0.0, bz + Math.sin(la) * 0.42], [bx, 0.88, bz], 0.055, 0.04, 0x30343d, 5, KIND_GOLD);
      }
      b.cyl(bx, 0.84, bz, 0.34, 0.48, 0.28, 0x3b3d47, 8, KIND_GOLD);
      b.crystal(bx, 1.28, bz, 0.22, 0.50, warmFlameHex, warmFlameTip, KIND_CRYSTAL, 6);
      const wbX = vx + Math.cos(vRot) * bx + Math.sin(vRot) * bz;
      const wbZ = vz - Math.sin(vRot) * bx + Math.cos(vRot) * bz;
      this.huntingBraziers.push({ x: wbX, y: vy + 1.38, z: wbZ, hex: warmFlameHex, phase: vIdx * 1.37 });
      this.dynamicLamps.push({ x: wbX, y: vy + 1.65, z: wbZ, r: 13.5, color: flameRgb, power: 0.48, phase: vIdx * 1.7 + 0.4 });

      if (vKind === 'shrine') {
        // Broken ancient carved obelisk + fallen stone lintel + carved ring base
        b.cyl(-0.85, 0.05, 0.6, 1.05, 0.92, 0.22, stoneMid, 8, KIND_STONE);
        b.box(-0.85, 1.35, 0.6, 0.68, 2.35, 0.68, stoneLight, KIND_STONE, 0.06, 0.08);
        b.box(-0.85, 2.58, 0.6, 0.78, 0.16, 0.78, goldTrim, KIND_GOLD, 0.03, 0.08);
        b.box(0.55, 0.26, 1.35, 1.65, 0.46, 0.58, stoneMid, KIND_STONE, 0.05, -0.32);
        b.crystal(-0.85, 2.95, 0.6, 0.18, 0.42, runeHex, warmFlameTip, KIND_CRYSTAL, 6);
      } else if (vKind === 'battle') {
        // Tattered battlefield pennant + planted knight greatsword + weathered round shield
        b.cyl(-1.05, 0.0, 0.35, 0.08, 0.055, 3.65, woodDark, 6, KIND_WOOD);
        b.box(-0.55, 2.92, 0.35, 1.05, 0.82, 0.06, bannerHex, KIND_STONE, 0.02);
        b.box(-0.55, 2.48, 0.35, 1.08, 0.09, 0.08, goldTrim, KIND_GOLD, 0.02);
        // Leaning planted greatsword blade + brass crossguard
        b.beam([-0.15, 0.02, 0.95], [0.18, 1.15, 0.82], 0.04, 0.028, 0xcbd5e1, 4, KIND_GOLD);
        b.beam([-0.02, 0.96, 0.84], [0.34, 1.02, 0.80], 0.035, 0.035, goldTrim, 4, KIND_GOLD);
        b.beam([0.16, 1.02, 0.82], [0.28, 1.38, 0.76], 0.03, 0.03, woodDark, 4, KIND_WOOD);
        // Fallen shield resting beside boulder
        b.cyl(-1.25, 0.35, -0.45, 0.52, 0.50, 0.10, stoneMid, 10, KIND_STONE, 0.4);
      } else if (vKind === 'camp') {
        // Old scout outpost: supply crates, lantern post, leaning wooden barrel
        b.box(-1.0, 0.42, 0.65, 0.84, 0.82, 0.84, woodLight, KIND_WOOD, 0.05, 0.25);
        b.box(-0.22, 0.30, 1.12, 0.60, 0.58, 0.60, woodDark, KIND_WOOD, 0.04, -0.3);
        b.cyl(-1.55, 0.0, 0.05, 0.30, 0.28, 0.72, woodDark, 8, KIND_WOOD);
        b.cyl(1.45, 0.0, -0.95, 0.10, 0.075, 2.95, woodDark, 6, KIND_WOOD);
        b.beam([1.45, 2.65, -0.95], [0.95, 2.65, -0.95], 0.05, 0.04, 0x3f4350, 4, KIND_GOLD);
        b.box(0.95, 2.38, -0.95, 0.26, 0.34, 0.26, warmFlameHex, KIND_RUNE, 0.03);
      } else {
        // Towering glowing mineral crystal outcrop + stepped stone plinth
        const cCore = cfg.biome === 'volcano' ? 0xff5a14 : cfg.arch.crystalCore;
        const cTip = cfg.biome === 'volcano' ? 0xfff3a1 : cfg.arch.crystalTip;
        b.cyl(-0.75, 0.0, 0.55, 1.15, 0.96, 0.24, stoneAccent, 7, KIND_STONE);
        b.crystal(-0.75, 1.38, 0.55, 0.52, 1.75, cCore, cTip, KIND_CRYSTAL, 6);
        b.crystal(-1.28, 0.85, 0.22, 0.32, 1.05, cCore, cTip, KIND_CRYSTAL, 5);
        b.crystal(-0.28, 0.78, 0.95, 0.28, 0.92, cCore, cTip, KIND_CRYSTAL, 5);
      }

      // Scattered mossy pebble accents
      for (let pk = 0; pk < 3; pk++) {
        const px = (vignetteRng() - 0.5) * 4.4;
        const pz = (vignetteRng() - 0.5) * 4.4;
        b.ball(px, 0.12, pz, 0.24 + vignetteRng() * 0.2, 0.16 + vignetteRng() * 0.1, 0.22 + vignetteRng() * 0.18, stoneMid, 6, 4, KIND_STONE);
      }
      b.pop();
    }

    const archMesh = b.mount(this.staticShadowGroup, this.archMat, `Architecture_${cfg.id}`);
    this.zoneObjects.push(archMesh);
    this.zoneDisposables.push(archMesh.geometry);
  }

  private buildTreesAndClusters(cfg: ZoneConfig): void {
    const b = new SculptBuilder();
    const { treePrimary, treeSecondary, trunkDark, trunkLight } = cfg.vegetation;

    const addPineTree = (x: number, z: number, scale: number, seed: number) => {
      const rng = makeRng(seed);
      const y = getTerrainHeight(x, z) - 0.1;
      const h = (4.6 + rng() * 1.4) * scale;
      b.cyl(x, y, z, 0.28 * scale, 0.12 * scale, h * 0.45, trunkDark, 6, KIND_WOOD);
      const tiers = 4;
      for (let t = 0; t < tiers; t++) {
        const ty = y + h * (0.28 + t * 0.19);
        const rad = (2.1 - t * 0.42) * scale;
        const th = (1.9 - t * 0.18) * scale;
        const col = t % 2 === 0 ? treeSecondary[t % treeSecondary.length] : treePrimary[t % treePrimary.length];
        b.lathe(
          x,
          ty,
          z,
          [
            [0, rad, rad, 0, 0, col],
            [th * 0.72, rad * 0.34, rad * 0.34, 0, 0, col],
            [th, 0.04, 0.04, 0, 0, cfg.biome === 'snow' ? 0xf8fafc : col],
          ],
          7,
          col,
          KIND_FOLIAGE,
        );
      }
    };

    const addPalmTree = (x: number, z: number, scale: number, seed: number) => {
      const rng = makeRng(seed);
      const y = getTerrainHeight(x, z) - 0.1;
      const leanX = (rng() - 0.5) * 1.8 * scale;
      const leanZ = (rng() - 0.5) * 1.8 * scale;
      const h = (4.6 + rng() * 1.4) * scale;
      b.beam([x, y, z], [x + leanX * 0.5, y + h * 0.55, z + leanZ * 0.5], 0.3 * scale, 0.2 * scale, trunkDark, 6, KIND_WOOD);
      b.beam([x + leanX * 0.5, y + h * 0.55, z + leanZ * 0.5], [x + leanX, y + h, z + leanZ], 0.2 * scale, 0.14 * scale, trunkLight, 6, KIND_WOOD);
      const tx = x + leanX;
      const ty = y + h;
      const tz = z + leanZ;
      const frondCol = treeSecondary[0] ?? 0x22c55e;
      for (let i = 0; i < 6; i++) {
        const a = (i / 6) * Math.PI * 2 + rng() * 0.2;
        const fx = tx + Math.cos(a) * 2.15 * scale;
        const fz = tz + Math.sin(a) * 2.15 * scale;
        b.beam([tx, ty, tz], [fx, ty - 0.45 * scale, fz], 0.18 * scale, 0.06 * scale, frondCol, 5, KIND_FOLIAGE);
      }
    };

    const addCactus = (x: number, z: number, scale: number) => {
      const y = getTerrainHeight(x, z) - 0.08;
      b.push(x, y, z, x * 0.7, scale);
      b.cyl(0, 0, 0, 0.28, 0.24, 2.3, 0x3f8a4b, 7, KIND_FOLIAGE);
      b.beam([0, 1.0, 0], [0.55, 1.25, 0], 0.15, 0.13, 0x3f8a4b, 6, KIND_FOLIAGE);
      b.cyl(0.55, 1.25, 0, 0.14, 0.12, 0.85, 0x4ca358, 6, KIND_FOLIAGE);
      b.beam([0, 1.35, 0], [-0.52, 1.55, 0], 0.14, 0.12, 0x3f8a4b, 6, KIND_FOLIAGE);
      b.cyl(-0.52, 1.55, 0, 0.13, 0.11, 0.72, 0x4ca358, 6, KIND_FOLIAGE);
      b.pop();
    };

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
        b.ball(x + leanX + ox, y + oy, z + leanZ + oz, rad * scale * (0.95 + rng() * 0.15), rad * scale * (0.76 + rng() * 0.12), rad * scale * (0.95 + rng() * 0.15), col, 12, 7, kind);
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
        [-68.0, -28.0, 1.55],
        [72.0, 28.0, 1.5],
        [68.0, 62.0, 1.4],
        [-62.0, 64.0, 1.45],
      ];
      for (const [cx, cz, sc] of spots) {
        addCrystalCluster(cx, cz, sc, cCore, cTip);
      }
    }

    // Procedurally seeded perimeter trees across 220m landscape (biome-unique silhouettes!)
    const rng = makeRng(1100 + cfg.seed * 73);
    const treeTarget = cfg.biome === 'forest' ? 108 : cfg.biome === 'sanctum' ? 54 : 82;
    let placed = 0;
    for (let attempt = 0; attempt < 1100 && placed < treeTarget; attempt++) {
      const tx = (rng() - 0.5) * 188;
      const tz = (rng() - 0.5) * 188;
      if (getRiverSignedDist(tx, tz) < 2.6) continue;
      if (roadDistance(tx, tz) < 3.8) continue;
      if (Math.hypot(tx - ALTAR_X, tz - ALTAR_Z) < ALTAR_ARENA_RADIUS + 2.2) continue;
      if (Math.hypot(tx - RUINS_CENTER_X, tz - RUINS_CENTER_Z) < RUINS_RADIUS - 1.0) continue;
      if (Math.hypot(tx - VILLAGE_CENTER_X, tz - VILLAGE_CENTER_Z) < 13.5) continue;
      if (Math.hypot(tx - WEST_OUTPOST_X, tz - WEST_OUTPOST_Z) < 10.5) continue;
      if (Math.hypot(tx - EAST_TERRACE_X, tz - EAST_TERRACE_Z) < 11.5) continue;
      if (Math.hypot(tx - WEST_BALCONY_X, tz - WEST_BALCONY_Z) < 10.5) continue;
      if (Math.hypot(tx - EAST_BALCONY_X, tz - EAST_BALCONY_Z) < 10.5) continue;
      if (cfg.safeCampCenter && Math.hypot(tx - CAMP_CENTER_X, tz - CAMP_CENTER_Z) < CAMP_SAFE_RADIUS + 0.5) continue;
      if (Math.hypot(tx - LANDMARK_X, tz - LANDMARK_Z) < 6.8) continue;
      const [, ny] = getTerrainNormal(tx, tz);
      if (ny < 0.85) continue;

      const sc = 1.02 + rng() * 0.42;
      const tSeed = 1100 + attempt * 37 + cfg.seed;
      if (cfg.biome === 'snow') {
        addPineTree(tx, tz, sc, tSeed);
      } else if (cfg.biome === 'desert') {
        if (rng() < 0.45) addPalmTree(tx, tz, sc, tSeed);
        else addCactus(tx, tz, sc * 0.92);
      } else if (cfg.biome === 'water') {
        if (rng() < 0.62) addPalmTree(tx, tz, sc, tSeed);
        else addTree(tx, tz, sc, true, tSeed);
      } else if (cfg.biome === 'prairie' && rng() < 0.28) {
        addPineTree(tx, tz, sc * 0.88, tSeed);
      } else if (cfg.biome === 'volcano' && rng() < 0.42) {
        addCrystalCluster(tx, tz, sc * 1.15, 0xff5a14, 0xfff3a1);
      } else {
        const primary = cfg.biome === 'forest' ? rng() < 0.72 : rng() < 0.52;
        addTree(tx, tz, sc, primary, tSeed);
      }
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

    const maxGrass = cfg.biome === 'volcano' ? 5200 : cfg.biome === 'sanctum' ? 6800 : 11200;
    const grassGeo = createGrassTuftGeometry();
    const grassTintArray = new Float32Array(maxGrass * 3);
    const grassMesh = new THREE.InstancedMesh(grassGeo, this.grassMat, maxGrass);
    grassMesh.name = `WindGrass_${cfg.id}`;
    grassMesh.frustumCulled = false;

    const grassPalette = cfg.vegetation.grassCols;
    let gCount = 0;

    // Lush framing tufts hugging Safe Camp perimeter, lantern posts, pavilion & notice board
    if (cfg.safeCampCenter) {
      for (let i = 0; i < 240 && gCount < maxGrass; i++) {
        const a = (i / 240) * Math.PI * 2 + (rng() - 0.5) * 0.14;
        const rad = CAMP_SAFE_RADIUS - 2.6 + rng() * 3.8;
        const gx = CAMP_CENTER_X + Math.cos(a) * rad;
        const gz = CAMP_CENTER_Z + Math.sin(a) * rad;
        if (Math.hypot(gx - (CAMP_CENTER_X + 8), gz - (CAMP_CENTER_Z - 4)) < 2.8) continue;
        if (getRiverSignedDist(gx, gz) < 1.1) continue;
        const gy = getTerrainHeight(gx, gz) - 0.03;
        dummy.position.set(gx, gy, gz);
        dummy.rotation.set(0, rng() * Math.PI * 2, 0);
        const sc = 0.72 + rng() * 0.62;
        dummy.scale.set(sc, sc * (0.85 + rng() * 0.45), sc);
        dummy.updateMatrix();
        grassMesh.setMatrixAt(gCount, dummy.matrix);
        tmpCol.setHex(grassPalette[i % grassPalette.length], THREE.SRGBColorSpace);
        const lift = 0.94 + rng() * 0.16;
        grassTintArray[gCount * 3] = tmpCol.r * lift;
        grassTintArray[gCount * 3 + 1] = tmpCol.g * lift;
        grassTintArray[gCount * 3 + 2] = tmpCol.b * lift;
        gCount++;
      }
    }

    // Lush tall meadow grass hugging all 8 hunting-zone braziers & ruined shrines
    for (const br of this.huntingBraziers) {
      for (let i = 0; i < 42 && gCount < maxGrass; i++) {
        const a = (i / 42) * Math.PI * 2 + (rng() - 0.5) * 0.35;
        const rad = 1.6 + rng() * 5.2;
        const gx = br.x + Math.cos(a) * rad;
        const gz = br.z + Math.sin(a) * rad;
        if (roadDistance(gx, gz) < 2.2 || getRiverSignedDist(gx, gz) < 1.2) continue;
        const gy = getTerrainHeight(gx, gz) - 0.03;
        dummy.position.set(gx, gy, gz);
        dummy.rotation.set(0, rng() * Math.PI * 2, 0);
        const sc = 0.85 + rng() * 0.72;
        dummy.scale.set(sc, sc * (0.95 + rng() * 0.52), sc);
        dummy.updateMatrix();
        grassMesh.setMatrixAt(gCount, dummy.matrix);
        tmpCol.setHex(grassPalette[i % grassPalette.length], THREE.SRGBColorSpace);
        const lift = 0.92 + rng() * 0.18;
        grassTintArray[gCount * 3] = tmpCol.r * lift;
        grassTintArray[gCount * 3 + 1] = tmpCol.g * lift;
        grassTintArray[gCount * 3 + 2] = tmpCol.b * lift;
        gCount++;
      }
    }

    for (let attempt = 0; attempt < 38000 && gCount < maxGrass; attempt++) {
      const gx = (rng() - 0.5) * 192;
      const gz = (rng() - 0.5) * 192;
      if (getRiverSignedDist(gx, gz) < 1.35) continue;
      if (roadDistance(gx, gz) < 2.35) continue;
      if (Math.hypot(gx - LANDMARK_X, gz - LANDMARK_Z) < 4.8) continue;
      const [, ny] = getTerrainNormal(gx, gz);
      if (ny < 0.89) continue;

      const gy = getTerrainHeight(gx, gz) - 0.03;
      dummy.position.set(gx, gy, gz);
      dummy.rotation.set(0, rng() * Math.PI * 2, 0);
      const sc = 0.78 + rng() * 0.74;
      dummy.scale.set(sc, sc * (0.85 + rng() * 0.52), sc);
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

    const maxFlowers = cfg.biome === 'volcano' ? 1100 : 2200;
    const flowerGeo = createWildflowerGeometry();
    const flowerTintArray = new Float32Array(maxFlowers * 3);
    const flowerMesh = new THREE.InstancedMesh(flowerGeo, this.flowerMat, maxFlowers);
    flowerMesh.name = `Wildflowers_${cfg.id}`;
    flowerMesh.frustumCulled = false;

    const flowerPalette = cfg.vegetation.flowerCols;
    let fCount = 0;

    // Bright pastel daisy clusters framing Safe Camp edges
    if (cfg.safeCampCenter) {
      for (let i = 0; i < 88 && fCount < maxFlowers; i++) {
        const a = (i / 88) * Math.PI * 2 + (rng() - 0.5) * 0.22;
        const rad = CAMP_SAFE_RADIUS - 2.3 + rng() * 3.4;
        const fx = CAMP_CENTER_X + Math.cos(a) * rad;
        const fz = CAMP_CENTER_Z + Math.sin(a) * rad;
        if (Math.hypot(fx - (CAMP_CENTER_X + 8), fz - (CAMP_CENTER_Z - 4)) < 3.0) continue;
        if (getRiverSignedDist(fx, fz) < 1.2) continue;
        const fy = getTerrainHeight(fx, fz) - 0.02;
        dummy.position.set(fx, fy, fz);
        dummy.rotation.set((rng() - 0.5) * 0.14, rng() * Math.PI * 2, (rng() - 0.5) * 0.14);
        dummy.scale.setScalar(0.85 + rng() * 0.52);
        dummy.updateMatrix();
        flowerMesh.setMatrixAt(fCount, dummy.matrix);
        tmpCol.setHex(flowerPalette[i % flowerPalette.length], THREE.SRGBColorSpace);
        flowerTintArray[fCount * 3] = tmpCol.r;
        flowerTintArray[fCount * 3 + 1] = tmpCol.g;
        flowerTintArray[fCount * 3 + 2] = tmpCol.b;
        fCount++;
      }
    }

    for (let attempt = 0; attempt < 18000 && fCount < maxFlowers; attempt++) {
      const fx = (rng() - 0.5) * 188;
      const fz = (rng() - 0.5) * 188;
      if (getRiverSignedDist(fx, fz) < 1.35) continue;
      if (roadDistance(fx, fz) < 2.35) continue;
      if (Math.hypot(fx - LANDMARK_X, fz - LANDMARK_Z) < 4.8) continue;
      const [, ny] = getTerrainNormal(fx, fz);
      if (ny < 0.9) continue;

      const fy = getTerrainHeight(fx, fz) - 0.02;
      dummy.position.set(fx, fy, fz);
      dummy.rotation.set((rng() - 0.5) * 0.16, rng() * Math.PI * 2, (rng() - 0.5) * 0.16);
      dummy.scale.setScalar(0.84 + rng() * 0.56);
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

  private readonly topLamps: Array<DynamicLamp | null> = [null, null, null, null];
  private readonly topScores = [-1, -1, -1, -1];

  public update(dt: number, elapsed: number, focusPos: THREE.Vector3, cameraPos: THREE.Vector3): void {
    this.skyDome.position.copy(cameraPos);
    this.env.uHeroFocus.value.copy(focusPos);
    this.env.uHeroWorldPos.value.copy(focusPos);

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

    // Zero-allocation top-4 dynamic point light selector
    this.topScores[0] = -1;
    this.topScores[1] = -1;
    this.topScores[2] = -1;
    this.topScores[3] = -1;
    this.topLamps[0] = null;
    this.topLamps[1] = null;
    this.topLamps[2] = null;
    this.topLamps[3] = null;

    const considerLamp = (l: DynamicLamp) => {
      const dx = focusPos.x - l.x;
      const dz = focusPos.z - l.z;
      const score = l.power / (1 + (dx * dx + dz * dz) * 0.012);
      if (score <= this.topScores[3]) return;
      let ins = 3;
      while (ins > 0 && score > this.topScores[ins - 1]) {
        this.topScores[ins] = this.topScores[ins - 1];
        this.topLamps[ins] = this.topLamps[ins - 1];
        ins--;
      }
      this.topScores[ins] = score;
      this.topLamps[ins] = l;
    };

    for (let i = 0; i < this.transientLamps.length; i++) considerLamp(this.transientLamps[i]);
    for (let i = 0; i < this.dynamicLamps.length; i++) considerLamp(this.dynamicLamps[i]);

    for (let i = 0; i < 4; i++) {
      const l = this.topLamps[i];
      if (l) {
        const flicker = l.phase === 0 ? 1.0 : 0.92 + 0.08 * Math.cos(elapsed * 4.2 + l.phase);
        const moodBoost = 1.0 + 0.40 * this.env.uMood.value;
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

    this.skyFlock.update(elapsed);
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

    // Twin Northern Waterfall plunge-pool mist sparkles
    for (const wx of [WATERFALL_L_X, WATERFALL_R_X]) {
      for (let i = 0; i < 10; i++) {
        const p = (elapsed * 0.55 + i * 0.17) % 1;
        const a = elapsed * 1.1 + i * 2.1;
        const r = 0.6 + p * 3.1;
        this.glows.put(
          wx + Math.cos(a) * r,
          -0.18 + Math.sin(p * Math.PI) * 1.55,
          WATERFALL_POOL_Z + Math.sin(a) * r * 0.75,
          0.32 + p * 0.24,
          cfg.biome === 'volcano' ? 0xfbbf24 : 0xe0f2fe,
          (1 - p) * 0.72,
          1,
          1,
        );
      }
    }

    // Safe Campfire rising glowing embers & warm halo!
    if (this.hasSafeCampInZone && Math.hypot(focusPos.x - CAMP_CENTER_X, focusPos.z - CAMP_CENTER_Z) < 52) {
      const cy = getTerrainHeight(CAMP_CENTER_X, CAMP_CENTER_Z);
      this.glows.put(CAMP_CENTER_X, cy + 0.85, CAMP_CENTER_Z, 2.5, 0xff8c38, 0.44 + Math.sin(elapsed * 9.0) * 0.05, 1, 0);
      for (let i = 0; i < 14; i++) {
        const p = (elapsed * 0.68 + i * 0.17) % 1;
        const a = elapsed * 2.4 + i * 1.7;
        const rad = 0.14 + (1 - p) * 0.38;
        this.glows.put(
          CAMP_CENTER_X + Math.cos(a) * rad,
          cy + 0.55 + p * 2.8,
          CAMP_CENTER_Z + Math.sin(a) * rad,
          0.22 * (1 - p * 0.45),
          i % 2 === 0 ? 0xff7b29 : 0xfef08a,
          (1 - p) * 0.90,
          1,
          1,
        );
      }
    }

    // East Crystal Gazebo floating star halo
    if (Math.hypot(focusPos.x - EAST_GAZEBO_X, focusPos.z - EAST_GAZEBO_Z) < 62) {
      const gy = getTerrainHeight(EAST_GAZEBO_X, EAST_GAZEBO_Z);
      this.glows.put(EAST_GAZEBO_X, gy + 2.35, EAST_GAZEBO_Z, 2.8, sparkleHexA, 0.45, 1, 0);
    }

    // Creek sparkles across the entire 220m river length
    for (let i = 0; i < 36; i++) {
      const cx = -88 + ((i * 5.0 + Math.sin(elapsed * 0.4 + i) * 1.8) % 176);
      const cz = riverCenterZ(cx) + Math.cos(i * 2.3) * 2.2;
      const pulse = Math.max(0, Math.sin(elapsed * 2.8 + i * 1.9));
      this.glows.put(cx, -0.22, cz, 0.24 + pulse * 0.28, sparkleHexB, pulse * 0.78, 1, 1);
    }

    // SE Lotus Pond water sparkles
    for (let i = 0; i < 12; i++) {
      const a = (i / 12) * Math.PI * 2 + elapsed * 0.14;
      const r = 0.35 + (i % 3) * 0.22;
      const pulse = Math.max(0, Math.sin(elapsed * 2.2 + i * 1.7));
      this.glows.put(
        SE_POND_X + Math.cos(a) * SE_POND_RX * r,
        -0.2,
        SE_POND_Z + Math.sin(a) * SE_POND_RZ * r,
        0.26 + pulse * 0.24,
        i % 2 === 0 ? 0xf9a8d4 : sparkleHexB,
        pulse * 0.75,
        1,
        1,
      );
    }

    for (const lamp of this.dynamicLamps) {
      if (lamp.y > 1.7) {
        const p = 0.85 + 0.15 * Math.sin(elapsed * 3.1 + lamp.phase);
        this.glows.put(lamp.x, lamp.y, lamp.z, 1.35 * p, lamp.phase % 2 > 0.5 ? 0xfbbf24 : sparkleHexA, 0.32, 1, 0);
      }
    }

    // Rising cinematic embers & warm glow over all 8 hunting-zone ritual braziers
    for (const br of this.huntingBraziers) {
      if (Math.hypot(focusPos.x - br.x, focusPos.z - br.z) > 64) continue;
      this.glows.put(br.x, br.y + 0.15, br.z, 1.85, br.hex, 0.42 + Math.sin(elapsed * 7.5 + br.phase) * 0.06, 1, 0);
      for (let i = 0; i < 6; i++) {
        const p = (elapsed * 0.62 + i * 0.19 + br.phase * 0.2) % 1;
        const a = elapsed * 1.9 + i * 2.1 + br.phase;
        const rad = 0.08 + p * 0.42;
        this.glows.put(
          br.x + Math.cos(a) * rad,
          br.y + 0.1 + p * 2.15,
          br.z + Math.sin(a) * rad,
          0.20 * (1 - p * 0.45),
          i % 2 === 0 ? br.hex : 0xfef08a,
          (1 - p) * 0.85,
          1,
          1,
        );
      }
    }

    // Drifting enchanted golden fireflies / atmospheric sun-motes hovering across the active view
    const moteColA = cfg.biome === 'snow' || cfg.biome === 'cavern' ? 0xbae6fd : cfg.biome === 'sanctum' ? 0xf5d0fe : 0xfde68a;
    for (let i = 0; i < 42; i++) {
      const seed = i * 17.31;
      const ox = Math.sin(seed * 1.7 + elapsed * 0.08) * 28.0 + Math.cos(seed * 2.9) * 14.0;
      const oz = Math.cos(seed * 1.3 + elapsed * 0.07) * 26.0 + Math.sin(seed * 2.1) * 12.0;
      const mx = focusPos.x + ((ox + 120) % 56) - 28;
      const mz = focusPos.z + ((oz + 120) % 52) - 26;
      const my = getTerrainHeight(mx, mz) + 0.75 + (i % 5) * 0.55 + Math.sin(elapsed * 0.95 + seed) * 0.42;
      const pulse = 0.5 + 0.5 * Math.sin(elapsed * (1.2 + (i % 4) * 0.35) + seed);
      if (pulse < 0.22) continue;
      this.glows.put(
        mx,
        my,
        mz,
        0.18 + pulse * 0.16,
        i % 3 === 0 ? sparkleHexB : moteColA,
        pulse * 0.62,
        1,
        1,
      );
    }
  }

  public dispose(): void {
    this.clearCurrentZone();
    this.petals.dispose();
    this.glows.dispose();
    for (const d of this.permanentDisposables) d.dispose();
  }
}
