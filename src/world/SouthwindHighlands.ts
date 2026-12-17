import * as THREE from 'three';
import {
  ALTAR_BASE_Y,
  ALTAR_X,
  ALTAR_Z,
  BRIDGE_CENTER_X,
  BRIDGE_Z_END,
  BRIDGE_Z_START,
  EAST_PIER,
  PLAZA_CENTER_X,
  PLAZA_CENTER_Z,
  PLAZA_RADIUS,
  STAIR_CENTER_X,
  STAIR_STEPS,
  STAIR_Z_BOTTOM,
  STAIR_Z_TOP,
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

function buildTerrainGeometry(segX = 152, segZ = 152): THREE.BufferGeometry {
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

  // Persistent shared materials & meshes (reused across zone warps -> 0 shader compile stall!)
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

  constructor(
    private readonly env: PastelEnvUniforms,
    initialZone: ZoneId = 'southwind',
  ) {
    this.staticShadowGroup.name = 'StaticShadowCasters';
    this.scene.add(this.staticShadowGroup);

    this.skyDome = createPastelSkyDome(env);
    this.scene.add(this.skyDome);

    this.haloTex = createSoftHaloTexture();

    setActiveTerrainZone(initialZone);
    const initCfg = ZONE_CONFIGS[initialZone];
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
    const sealGeo = new THREE.PlaneGeometry(8.5, 8.5);
    this.sealMesh = new THREE.Mesh(sealGeo, sealMat);
    this.sealMesh.rotation.x = -Math.PI / 2;
    this.sealMesh.position.set(ALTAR_X, ALTAR_BASE_Y + 0.56, ALTAR_Z);
    this.sealMesh.renderOrder = 3;
    this.scene.add(this.sealMesh);

    this.scene.add(this.crystalGroup, this.ringOuter, this.ringInner, this.windmillRotor);

    this.petals = new SakuraPetalBatch(this.scene, getTerrainHeight, 240);
    this.glows = new StarGlowBatch(this.scene, 1024);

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
    return ZONE_CONFIGS[this.zoneId];
  }

  public loadZone(zoneId: ZoneId): void {
    this.clearCurrentZone();
    this.zoneId = zoneId;
    setActiveTerrainZone(zoneId);
    const cfg = ZONE_CONFIGS[zoneId];

    // 1. Paint zone ground texture & lagoon/lava depth map
    const groundTex = createZoneGroundTexture(cfg, 1024);
    const riverDepthTex = createRiverDepthTexture(256);
    this.zoneDisposables.push(groundTex, riverDepthTex);

    this.terrainMat.uniforms.uGroundMap.value = groundTex;
    const waterMat = this.waterMesh.material as THREE.ShaderMaterial;
    waterMat.uniforms.uRiverDepth.value = riverDepthTex;
    waterMat.uniforms.uLiquidMode.value = cfg.liquidMode;

    // 2. Zone 3D Terrain Mesh
    const terrainGeo = buildTerrainGeometry(152, 152);
    const terrainMesh = new THREE.Mesh(terrainGeo, this.terrainMat);
    terrainMesh.name = `Terrain_${zoneId}`;
    this.staticShadowGroup.add(terrainMesh);
    this.zoneObjects.push(terrainMesh);
    this.zoneDisposables.push(terrainGeo);

    // 3. Horizon Vistas, Architecture + Portals + Shrine + Landmarks, Trees/Crystals, Animated Core, Vegetation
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
    const rng = makeRng(7711 + cfg.id.length * 131);
    const b = new SculptBuilder();
    const layers = [
      { radius: 96, colors: cfg.horizon.nearCols, heightBase: 14, count: 44 },
      { radius: 136, colors: cfg.horizon.midCols, heightBase: 21, count: 46 },
      { radius: 180, colors: cfg.horizon.farCols, heightBase: 28, count: 48 },
    ];

    for (let li = 0; li < layers.length; li++) {
      const layer = layers[li];
      for (let i = 0; i < layer.count; i++) {
        const a = (i / layer.count) * Math.PI * 2 + (rng() - 0.5) * 0.08;
        const r = layer.radius + (rng() - 0.5) * 10;
        const x = Math.sin(a) * r;
        const z = Math.cos(a) * r;
        const southDip = z > 35 ? 0.54 : 1.0;
        const h = (layer.heightBase + rng() * 13) * southDip;
        const w = 13 + rng() * 16;
        const col = layer.colors[i % layer.colors.length];
        const peakCol = cfg.id === 'flame_canyon' ? 0xffb36b : cfg.id === 'thunder_altar' ? 0xd8b4fe : 0xf2f8ff;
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

    // --- 1. Lower Tier Arched Bridge ---
    for (const px of [BRIDGE_CENTER_X - 1.95, BRIDGE_CENTER_X + 1.95]) {
      for (const pz of [14.3, 21.5]) {
        b.box(px, -0.35, pz, 0.92, 2.6, 1.15, stoneMid, KIND_STONE, 0.08);
        b.box(px, 0.92, pz, 1.05, 0.24, 1.28, stoneLight, KIND_STONE, 0.04);
      }
    }
    for (const az of [BRIDGE_Z_START - 0.1, BRIDGE_Z_END + 0.1]) {
      b.box(BRIDGE_CENTER_X, 0.04, az, 4.9, 1.04, 1.25, stoneMid, KIND_STONE, 0.06);
    }

    const plankCount = 26;
    for (let i = 0; i <= plankCount; i++) {
      const t = i / plankCount;
      const z = BRIDGE_Z_START + t * (BRIDGE_Z_END - BRIDGE_Z_START);
      const y = getBridgeDeckY(BRIDGE_CENTER_X, z) ?? 0.62;
      const col = i % 2 === 0 ? woodLight : stoneMid;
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
            woodLight,
            6,
            KIND_WOOD,
          );
        }
      }
      if (i % 5 === 0) {
        for (const sx of [-2.12, 2.12]) {
          const isEnd = i === 0 || i === plankCount;
          if (isEnd) {
            b.box(BRIDGE_CENTER_X + sx, y + 0.55, z, 0.46, 1.32, 0.46, stoneLight, KIND_STONE, 0.05);
            b.box(BRIDGE_CENTER_X + sx, y + 1.24, z, 0.54, 0.14, 0.54, goldTrim, KIND_GOLD, 0.03);
            b.crystal(BRIDGE_CENTER_X + sx, y + 1.56, z, 0.19, 0.28, crystalCore, crystalTip, KIND_CRYSTAL, 6);
          } else {
            b.box(BRIDGE_CENTER_X + sx, y + 0.44, z, 0.18, 0.96, 0.18, woodDark, KIND_WOOD, 0.02);
          }
        }
      }
    }

    this.dynamicLamps.push(
      { x: BRIDGE_CENTER_X - 2.1, y: 2.3, z: BRIDGE_Z_START, r: 9.5, color: lampRgb, power: 0.45, phase: 0.3 },
      { x: BRIDGE_CENTER_X + 2.1, y: 2.3, z: BRIDGE_Z_END, r: 9.5, color: lampRgb, power: 0.45, phase: 1.7 },
    );

    // --- 2. Zone-Specific Signature Structures ---
    if (cfg.id === 'southwind') {
      // Stepping stones + Pastel Breeze Windmill Pavilion on East Knoll
      const steppingPts: Array<[number, number, number]> = [
        [12.2, 12.6, 0.85],
        [12.8, 14.3, 0.78],
        [13.4, 16.0, 0.92],
        [13.9, 17.8, 0.82],
        [14.2, 19.6, 0.88],
        [14.0, 21.4, 0.8],
      ];
      for (const [sx, sz, sr] of steppingPts) {
        b.cyl(sx, -0.58, sz, sr * 1.1, sr * 0.95, 0.46, stoneLight, 8, KIND_STONE);
      }

      const wx = 18.5;
      const wz = -2.5;
      const wy = getTerrainHeight(wx, wz) - 0.15;
      b.push(wx, wy, wz, -0.55);
      b.cyl(0, 0, 0, 3.6, 3.3, 1.0, stoneMid, 12, KIND_STONE);
      b.cyl(0, 1.0, 0, 3.0, 2.25, 5.2, 0xfff6ea, 12, KIND_STONE);
      b.cyl(0, 3.2, 0, 2.75, 2.75, 0.28, woodLight, 12, KIND_WOOD);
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
      b.lathe(
        0,
        6.3,
        0,
        [
          [0, 2.95, 2.95, 0, 0, 0x4ca6d8],
          [1.1, 1.85, 1.85, 0, 0, 0x62b7e5],
          [2.3, 0.68, 0.68, 0, 0, 0x8bd5f9],
          [3.1, 0.05, 0.05, 0, 0, goldTrim],
        ],
        12,
        0x62b7e5,
        KIND_STONE,
      );
      b.cyl(0, 9.3, 0, 0.18, 0.04, 0.85, goldTrim, 8, KIND_GOLD);
      b.box(0, 2.1, 2.75, 1.15, 2.1, 0.45, woodDark, KIND_WOOD, 0.05);
      b.box(0, 4.4, 2.42, 0.72, 0.92, 0.25, 0xffd27d, KIND_RUNE, 0.03);
      b.pop();
    } else if (cfg.id === 'emerald_lake') {
      // Walkable Timber-Stone Boardwalk Piers across West & East Shallow Crystal Lagoons!
      const buildBoardwalk = (pier: typeof WEST_PIER) => {
        const span = pier.xMax - pier.xMin;
        const planks = Math.round(span / 0.52);
        for (let i = 0; i <= planks; i++) {
          const px = pier.xMin + (i / planks) * span;
          const col = i % 2 === 0 ? woodLight : stoneLight;
          b.box(px, pier.deckY - 0.09, pier.zCenter, 0.44, 0.18, pier.halfW * 2, col, KIND_WOOD, 0.03);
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
        for (const sz of [-pier.halfW + 0.18, pier.halfW - 0.18]) {
          b.beam(
            [pier.xMin, pier.deckY + 0.72, pier.zCenter + sz],
            [pier.xMax, pier.deckY + 0.72, pier.zCenter + sz],
            0.075,
            0.075,
            woodLight,
            5,
            KIND_WOOD,
          );
        }
      };
      buildBoardwalk(WEST_PIER);
      buildBoardwalk(EAST_PIER);

      this.dynamicLamps.push(
        { x: -12.4, y: 3.1, z: -3.5, r: 12.5, color: [0.22, 0.96, 0.92], power: 0.78, phase: 0.6 },
        { x: 13.0, y: 3.1, z: 1.5, r: 12.5, color: [0.28, 0.88, 1.0], power: 0.78, phase: 2.1 },
      );
    } else if (cfg.id === 'flame_canyon') {
      // Sun-Flame Magma Forge Citadel on East Knoll + Lava Trench Point Lights illuminating canyon rock walls!
      const fx = 18.5;
      const fz = -2.5;
      const fy = getTerrainHeight(fx, fz) - 0.15;
      b.push(fx, fy, fz, -0.4);
      b.cyl(0, 0, 0, 3.7, 3.3, 1.4, stoneAccent, 8, KIND_STONE);
      b.cyl(0, 1.4, 0, 2.8, 2.2, 4.4, stoneMid, 8, KIND_STONE);
      b.torus(0, 3.6, 0, 2.55, 0.18, goldTrim, KIND_GOLD, 20, 6, 'xz');
      b.torus(0, 5.7, 0, 2.25, 0.22, goldTrim, KIND_GOLD, 20, 6, 'xz');
      // Blazing magma core brazier crown
      b.crystal(0, 7.1, 0, 1.05, 2.1, 0xff5a14, 0xfff3a1, KIND_CRYSTAL, 7);
      for (let i = 0; i < 4; i++) {
        const a = (i / 4) * Math.PI * 2;
        b.box(Math.cos(a) * 2.5, 3.8, Math.sin(a) * 2.5, 0.65, 5.2, 0.65, stoneAccent, KIND_STONE, 0.05);
        b.crystal(Math.cos(a) * 2.5, 6.7, Math.sin(a) * 2.5, 0.34, 0.78, 0xff7b29, 0xfff0b3, KIND_CRYSTAL, 5);
      }
      b.pop();

      // Molten Lava Fissure Lights casting warm fiery bounce onto surrounding red-rock canyon walls!
      this.dynamicLamps.push(
        { x: -14.8, y: 1.2, z: -3.5, r: 14.5, color: [1.0, 0.44, 0.1], power: 1.15, phase: 0.5 },
        { x: 15.2, y: 1.2, z: -6.2, r: 14.5, color: [1.0, 0.48, 0.12], power: 1.15, phase: 1.9 },
        { x: 4.5, y: 1.0, z: 13.5, r: 13.5, color: [1.0, 0.38, 0.08], power: 0.95, phase: 3.1 },
      );
    } else if (cfg.id === 'thunder_altar') {
      // Grand Ring of Towering Ruin Stone Columns around Central Storm Arena + East Storm Obelisk!
      const arenaRadius = 10.6;
      const arenaAngles = [-2.65, -2.2, -1.75, -1.15, -0.7, 0.7, 1.15, 1.75, 2.2, 2.65];
      for (let i = 0; i < arenaAngles.length; i++) {
        const a = arenaAngles[i];
        const px = PLAZA_CENTER_X + Math.sin(a) * arenaRadius;
        const pz = PLAZA_CENTER_Z + Math.cos(a) * arenaRadius;
        if (getRiverSignedDist(px, pz) < 1.2) continue;
        const py = getTerrainHeight(px, pz);
        const ch = 4.6 + (i % 3) * 1.15;
        b.box(px, py + 0.24, pz, 1.35, 0.55, 1.35, stoneMid, KIND_STONE, 0.06);
        b.cyl(px, py + 0.5, pz, 0.48, 0.40, ch, stoneLight, 10, KIND_STONE);
        b.box(px, py + 0.5 + ch + 0.16, pz, 1.22, 0.34, 1.22, goldTrim, KIND_GOLD, 0.05);
        b.crystal(px, py + 0.5 + ch + 0.82, pz, 0.30, 0.62, crystalCore, crystalTip, KIND_CRYSTAL, 6);
      }

      // East Knoll Astral Thunder Conductor Obelisk
      const ox = 18.5;
      const oz = -2.5;
      const oy = getTerrainHeight(ox, oz) - 0.15;
      b.push(ox, oy, oz);
      b.cyl(0, 0, 0, 3.4, 3.0, 1.1, stoneMid, 8, KIND_STONE);
      b.cyl(0, 1.1, 0, 1.6, 0.95, 6.2, stoneLight, 8, KIND_STONE);
      b.torus(0, 4.2, 0, 1.9, 0.12, goldTrim, KIND_GOLD, 24, 6, 'xz');
      b.crystal(0, 8.2, 0, 0.82, 1.85, 0xc084fc, 0xffffff, KIND_CRYSTAL, 6);
      b.pop();

      this.dynamicLamps.push(
        { x: PLAZA_CENTER_X - 8.5, y: 4.5, z: PLAZA_CENTER_Z - 5.5, r: 14, color: [0.82, 0.48, 1.0], power: 0.85, phase: 0.8 },
        { x: PLAZA_CENTER_X + 8.5, y: 4.5, z: PLAZA_CENTER_Z - 5.5, r: 14, color: [0.42, 0.88, 1.0], power: 0.85, phase: 2.3 },
      );
    }

    // --- 3. Sculpted Rocks & Boulders ---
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
    ];
    const rng = makeRng(4419);
    for (const [bx, bz, rx, ry, rz] of boulderCoords) {
      if (getRiverSignedDist(bx, bz) < 0.6) continue;
      const by = getTerrainHeight(bx, bz) + ry * 0.28;
      b.push(bx, by, bz, rng() * Math.PI * 2, [rx, ry, rz]);
      b.ball(0, 0, 0, 1, 0.82, 0.92, stoneAccent, 8, 5, KIND_STONE);
      b.ball(0.45, -0.18, 0.3, 0.55, 0.48, 0.5, stoneMid, 7, 4, KIND_STONE);
      b.pop();
    }

    // --- 4. Mid-Tier Plaza Rim ---
    const py = getTerrainHeight(PLAZA_CENTER_X, PLAZA_CENTER_Z);
    const rimRad = cfg.id === 'thunder_altar' ? PLAZA_RADIUS + 2.4 : PLAZA_RADIUS + 0.3;
    for (let i = 0; i < 16; i++) {
      const a = (i / 16) * Math.PI * 2;
      const sx = Math.cos(a) * rimRad;
      const sz = Math.sin(a) * rimRad;
      if (Math.abs(sx) < 2.5 || Math.abs(sz) < 2.1) continue;
      b.box(
        PLAZA_CENTER_X + sx,
        py + 0.22,
        PLAZA_CENTER_Z + sz,
        1.45,
        0.46,
        0.52,
        stoneLight,
        KIND_STONE,
        0.05,
        -a + Math.PI / 2,
      );
    }

    // --- 5. Sculpted 3D Warp Portal Pedestals (merged into 1 Architecture DC!) ---
    for (const portal of cfg.portals) {
      const pY = getWalkableHeight(portal.x, portal.z);
      b.push(portal.x, pY, portal.z);
      b.cyl(0, 0, 0, 1.95, 1.75, 0.16, stoneMid, 12, KIND_STONE);
      b.torus(0, 0.18, 0, 1.68, 0.08, goldTrim, KIND_GOLD, 24, 6, 'xz');
      for (const side of [-1, 1]) {
        b.box(side * 1.55, 0.85, -0.35, 0.36, 1.55, 0.36, stoneLight, KIND_STONE, 0.04);
        b.crystal(side * 1.55, 1.88, -0.35, 0.20, 0.40, portal.colorHex, 0xffffff, KIND_CRYSTAL, 6);
      }
      b.pop();
    }

    // --- 6. Sculpted 3D Blessing Buff Shrine Pedestal ---
    const shY = getWalkableHeight(cfg.shrinePos.x, cfg.shrinePos.z);
    b.push(cfg.shrinePos.x, shY, cfg.shrinePos.z);
    b.cyl(0, 0, 0, 1.35, 1.15, 0.26, stoneMid, 8, KIND_STONE);
    b.cyl(0, 0.26, 0, 0.52, 0.42, 1.15, stoneLight, 8, KIND_STONE);
    b.torus(0, 1.42, 0, 0.65, 0.08, goldTrim, KIND_GOLD, 20, 6, 'xz');
    b.crystal(0, 1.95, 0, 0.32, 0.62, 0x4ade80, 0xfef08a, KIND_CRYSTAL, 6);
    b.pop();

    // --- 7. Upper Tier 14-Step Sanctuary Staircase & Altar Ruin Colonnade ---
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
        i % 2 === 0 ? stoneLight : stoneMid,
        KIND_STONE,
        0.04,
      );
    }
    for (const side of [-1, 1]) {
      const rx = STAIR_CENTER_X + side * 2.85;
      for (const lz of [STAIR_Z_BOTTOM + 0.2, (STAIR_Z_BOTTOM + STAIR_Z_TOP) * 0.5, STAIR_Z_TOP - 0.2]) {
        const ly = getTerrainHeight(rx, lz);
        b.box(rx, ly + 0.78, lz, 0.72, 1.56, 0.72, stoneMid, KIND_STONE, 0.06);
        b.box(rx, ly + 1.62, lz, 0.86, 0.2, 0.86, stoneLight, KIND_STONE, 0.04);
        b.box(rx, ly + 1.98, lz, 0.42, 0.5, 0.42, runeHex, KIND_RUNE, 0.04);
        b.box(rx, ly + 2.34, lz, 0.76, 0.24, 0.76, goldTrim, KIND_GOLD, 0.04);
        this.dynamicLamps.push({
          x: rx,
          y: ly + 2.1,
          z: lz,
          r: 7.5,
          color: lampRgb,
          power: 0.26,
          phase: lz,
        });
      }
      b.beam(
        [rx, 2.5, STAIR_Z_BOTTOM],
        [rx, ALTAR_BASE_Y + 0.5, STAIR_Z_TOP],
        0.24,
        0.24,
        stoneLight,
        6,
        KIND_STONE,
      );
    }

    b.push(ALTAR_X, ALTAR_BASE_Y, ALTAR_Z);
    b.cyl(0, 0, 0, 4.9, 4.7, 0.34, stoneMid, 8, KIND_STONE, Math.PI / 8);
    b.cyl(0, 0.34, 0, 3.6, 3.45, 0.32, stoneLight, 8, KIND_STONE, Math.PI / 8);
    b.cyl(0, 0.66, 0, 2.2, 2.0, 0.38, stoneLight, 8, KIND_STONE, Math.PI / 8);
    b.torus(0, 1.02, 0, 2.05, 0.09, goldTrim, KIND_GOLD, 28, 6, 'xz');

    const colAngles = [-2.55, -2.0, -1.35, 1.35, 2.0, 2.55];
    const colHeights = [4.9, 6.2, 4.1, 4.3, 6.2, 4.7];
    for (let i = 0; i < colAngles.length; i++) {
      const a = colAngles[i];
      const r = 6.9;
      const cx = Math.sin(a) * r;
      const cz = Math.cos(a) * r;
      const ch = colHeights[i];
      b.box(cx, 0.25, cz, 1.25, 0.52, 1.25, stoneMid, KIND_STONE, 0.06);
      b.cyl(cx, 0.5, cz, 0.44, 0.37, ch, stoneLight, 10, KIND_STONE);
      b.box(cx, 0.5 + ch + 0.16, cz, 1.15, 0.32, 1.15, goldTrim, KIND_GOLD, 0.05);
      if (i % 2 === 1) {
        b.crystal(cx, 0.5 + ch + 0.72, cz, 0.24, 0.42, crystalCore, crystalTip, KIND_CRYSTAL, 6);
      }
    }
    b.beam(
      [Math.sin(-2.0) * 6.9, 6.7, Math.cos(-2.0) * 6.9],
      [Math.sin(-2.55) * 6.9, 5.45, Math.cos(-2.55) * 6.9],
      0.34,
      0.32,
      stoneLight,
      6,
      KIND_STONE,
    );
    b.beam(
      [Math.sin(2.0) * 6.9, 6.7, Math.cos(2.0) * 6.9],
      [Math.sin(2.55) * 6.9, 5.25, Math.cos(2.55) * 6.9],
      0.34,
      0.32,
      stoneLight,
      6,
      KIND_STONE,
    );
    b.pop();

    this.dynamicLamps.push({
      x: ALTAR_X,
      y: ALTAR_BASE_Y + 2.7,
      z: ALTAR_Z,
      r: 13.0,
      color: lampRgb,
      power: 0.65,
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

      b.beam(
        [x, y, z],
        [x + leanX * 0.5, y + trunkH * 0.55, z + leanZ * 0.5],
        0.36 * scale,
        0.25 * scale,
        trunkDark,
        7,
        KIND_WOOD,
      );
      b.beam(
        [x + leanX * 0.5, y + trunkH * 0.55, z + leanZ * 0.5],
        [x + leanX, y + trunkH, z + leanZ],
        0.25 * scale,
        0.14 * scale,
        trunkLight,
        6,
        KIND_WOOD,
      );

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

    const addCrystalCluster = (x: number, z: number, scale: number, hexCore: number, hexTip: number) => {
      const y = getTerrainHeight(x, z) - 0.1;
      b.push(x, y, z, x * 0.5, scale);
      b.crystal(0, 1.25, 0, 0.55, 1.65, hexCore, hexTip, KIND_CRYSTAL, 6);
      b.crystal(-0.62, 0.75, 0.28, 0.36, 1.05, hexCore, hexTip, KIND_CRYSTAL, 6);
      b.crystal(0.58, 0.82, -0.25, 0.38, 1.12, hexCore, hexTip, KIND_CRYSTAL, 6);
      b.crystal(0.15, 0.55, 0.65, 0.28, 0.78, hexCore, hexTip, KIND_CRYSTAL, 5);
      b.pop();
    };

    if (cfg.id === 'emerald_lake') {
      // Giant Glowing Crystal Clusters rising out of the shallow lagoons & banks!
      const crystalSpots: Array<[number, number, number]> = [
        [-11.5, -6.8, 1.35],
        [-15.2, -0.4, 1.25],
        [-8.2, -0.2, 1.05],
        [14.6, -2.2, 1.35],
        [16.8, 4.6, 1.3],
        [10.2, 4.8, 1.05],
        [-7.5, 14.2, 1.25],
        [8.4, 14.8, 1.25],
      ];
      for (const [cx, cz, sc] of crystalSpots) {
        addCrystalCluster(cx, cz, sc, 0x22d3ee, 0xe0ffff);
      }
    } else if (cfg.id === 'flame_canyon') {
      // Jagged Glowing Magma-Crystal Spires flanking lava fissures & canyon trails!
      const spireSpots: Array<[number, number, number]> = [
        [-13.2, -2.5, 1.35],
        [-14.5, -6.8, 1.25],
        [13.6, -5.2, 1.35],
        [14.8, -8.8, 1.25],
        [-7.8, 8.2, 1.1],
        [8.2, 8.4, 1.15],
      ];
      for (const [cx, cz, sc] of spireSpots) {
        addCrystalCluster(cx, cz, sc, 0xff5a14, 0xfff0a8);
      }
    } else if (cfg.id === 'thunder_altar') {
      // Crackling Amethyst Storm Crystal Clusters!
      const stormSpots: Array<[number, number, number]> = [
        [-12.5, -2.5, 1.25],
        [13.2, -6.5, 1.25],
        [-8.4, 8.5, 1.15],
        [9.2, 8.2, 1.15],
      ];
      for (const [cx, cz, sc] of stormSpots) {
        addCrystalCluster(cx, cz, sc, 0xc084fc, 0xfaf5ff);
      }
    }

    const treePlacements: Array<[number, number, number, boolean]> = [
      [-12.8, 25.4, 1.08, true],
      [9.4, 28.8, 1.15, false],
      [-16.2, 23.6, 1.22, false],
      [16.2, 26.2, 1.05, true],
      [-19.4, 6.2, 1.15, true],
      [-9.5, 9.2, 1.02, false],
      [7.8, 9.6, 1.12, true],
      [17.8, 10.2, 1.18, false],
      [-4.6, -1.2, 1.2, true],
      [9.6, -0.8, 1.22, true],
      [8.4, -6.6, 1.1, false],
      [-9.2, -6.2, 1.14, true],
      [-18.8, -1.5, 1.26, false],
      [-20.5, 3.4, 1.12, true],
      [-24.0, -5.5, 1.25, false],
      [23.5, 2.5, 1.22, false],
      [24.8, -8.5, 1.28, true],
      [-9.8, -21.2, 1.15, true],
      [7.4, -21.6, 1.18, true],
      [-13.5, -28.0, 1.25, false],
      [11.2, -28.8, 1.22, true],
      [-7.2, -34.2, 1.15, false],
      [5.5, -34.8, 1.18, true],
      [-22.2, -23.5, 1.32, false],
      [21.4, -23.0, 1.28, false],
      [-28.5, -14.2, 1.35, true],
      [29.2, -14.8, 1.32, false],
      [-27.5, 21.8, 1.25, false],
      [28.5, 22.4, 1.22, true],
    ];

    const densityStride = cfg.id === 'thunder_altar' ? 2 : 1;
    for (let i = 0; i < treePlacements.length; i += densityStride) {
      const [tx, tz, sc, sak] = treePlacements[i];
      if (getRiverSignedDist(tx, tz) < 2.2) continue;
      if (cfg.id === 'thunder_altar' && Math.hypot(tx - PLAZA_CENTER_X, tz - PLAZA_CENTER_Z) < 12.2) {
        continue;
      }
      addTree(tx, tz, sc, sak, 1100 + i * 37);
    }

    const treeMesh = b.mount(this.staticShadowGroup, this.foliageMat, `Trees_${cfg.id}`);
    this.zoneObjects.push(treeMesh);
    this.zoneDisposables.push(treeMesh.geometry);
  }

  private buildAnimatedLandmarks(cfg: ZoneConfig): void {
    const { crystalCore, crystalTip, goldTrim, runeHex } = cfg.arch;

    this.crystalGroup.position.set(ALTAR_X, ALTAR_BASE_Y + 2.85, ALTAR_Z);
    const coreBuilder = new SculptBuilder();
    coreBuilder.crystal(0, 0, 0, 0.74, 1.56, crystalCore, crystalTip, KIND_CRYSTAL, 6);
    for (let i = 0; i < 4; i++) {
      const a = (i / 4) * Math.PI * 2;
      coreBuilder.crystal(
        Math.cos(a) * 1.48,
        Math.sin(i * 1.7) * 0.3,
        Math.sin(a) * 1.48,
        0.22,
        0.48,
        runeHex,
        0xffffff,
        KIND_CRYSTAL,
        5,
      );
    }
    const coreMesh = coreBuilder.mount(this.crystalGroup, this.archMat, `CrystalCore_${cfg.id}`);
    this.zoneDisposables.push(coreMesh.geometry);

    const outerB = new SculptBuilder();
    outerB.torus(0, 0, 0, 2.15, 0.055, goldTrim, KIND_GOLD, 36, 6, 'xz');
    const outerM = outerB.mount(this.ringOuter, this.archMat, `CrystalOuterRing_${cfg.id}`);
    this.zoneDisposables.push(outerM.geometry);
    this.ringOuter.position.set(ALTAR_X, ALTAR_BASE_Y + 2.85, ALTAR_Z);
    this.ringOuter.rotation.set(0.32, 0, 0.18);

    const innerB = new SculptBuilder();
    innerB.torus(0, 0, 0, 1.68, 0.048, runeHex, KIND_RUNE, 32, 6, 'xz');
    const innerM = innerB.mount(this.ringInner, this.archMat, `CrystalInnerRing_${cfg.id}`);
    this.zoneDisposables.push(innerM.geometry);
    this.ringInner.position.set(ALTAR_X, ALTAR_BASE_Y + 2.85, ALTAR_Z);
    this.ringInner.rotation.set(-0.42, 0, -0.25);

    // Windmill spinning sails only in Southwind Highlands!
    if (cfg.id === 'southwind') {
      const wx = 18.5;
      const wz = -2.5;
      const wy = getTerrainHeight(wx, wz) - 0.15;
      this.windmillRotor.position.set(wx, wy + 5.75, wz);
      this.windmillRotor.rotation.y = -0.55;
      this.windmillRotor.visible = true;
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
      const sailMesh = sailB.mount(hub, this.archMat, 'WindmillSails');
      this.zoneDisposables.push(sailMesh.geometry);
    } else {
      this.windmillRotor.visible = false;
    }
  }

  private buildVegetation(cfg: ZoneConfig): void {
    const rng = makeRng(8842 + cfg.id.length * 53);
    const dummy = new THREE.Object3D();
    const tmpCol = new THREE.Color();

    const maxGrass = cfg.id === 'flame_canyon' ? 2200 : cfg.id === 'thunder_altar' ? 2800 : 4400;
    const grassGeo = createGrassTuftGeometry();
    const grassTintArray = new Float32Array(maxGrass * 3);
    const grassMesh = new THREE.InstancedMesh(grassGeo, this.grassMat, maxGrass);
    grassMesh.name = `WindGrass_${cfg.id}`;
    grassMesh.frustumCulled = false;

    const grassPalette = cfg.vegetation.grassCols;
    let gCount = 0;

    for (let attempt = 0; attempt < 18000 && gCount < maxGrass; attempt++) {
      const gx = (rng() - 0.5) * 78;
      const gz = (rng() - 0.5) * 78;
      if (getRiverSignedDist(gx, gz) < 1.25) continue;
      if (roadDistance(gx, gz) < (cfg.id === 'thunder_altar' ? 4.2 : 2.25)) continue;
      if (Math.hypot(gx - 18.5, gz + 2.5) < 4.4) continue;
      const [, ny] = getTerrainNormal(gx, gz);
      if (ny < 0.89) continue;

      const gy = getTerrainHeight(gx, gz) - 0.03;
      dummy.position.set(gx, gy, gz);
      dummy.rotation.set(0, rng() * Math.PI * 2, 0);
      const sc = 0.76 + rng() * 0.72;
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

    const maxFlowers = cfg.id === 'flame_canyon' ? 420 : 680;
    const flowerGeo = createWildflowerGeometry();
    const flowerTintArray = new Float32Array(maxFlowers * 3);
    const flowerMesh = new THREE.InstancedMesh(flowerGeo, this.flowerMat, maxFlowers);
    flowerMesh.name = `Wildflowers_${cfg.id}`;
    flowerMesh.frustumCulled = false;

    const flowerPalette = cfg.vegetation.flowerCols;
    let fCount = 0;

    for (let attempt = 0; attempt < 8500 && fCount < maxFlowers; attempt++) {
      const fx = (rng() - 0.5) * 72;
      const fz = (rng() - 0.5) * 72;
      if (getRiverSignedDist(fx, fz) < 1.25) continue;
      if (roadDistance(fx, fz) < (cfg.id === 'thunder_altar' ? 4.2 : 2.25)) continue;
      if (Math.hypot(fx - 18.5, fz + 2.5) < 4.4) continue;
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

    this.petals.update(dt, elapsed, getTerrainHeight);
    this.emitAmbientSparkles(elapsed);
    this.glows.flush();
  }

  private emitAmbientSparkles(elapsed: number): void {
    const cfg = ZONE_CONFIGS[this.zoneId];
    const { sparkleHexA, sparkleHexB } = cfg.vegetation;

    this.glows.put(
      ALTAR_X,
      ALTAR_BASE_Y + 2.95 + Math.sin(elapsed * 2.1) * 0.28,
      ALTAR_Z,
      4.4,
      sparkleHexA,
      0.34,
      1,
      0,
    );
    for (let i = 0; i < 32; i++) {
      const phase = (elapsed * 0.32 + i * 0.19) % 1;
      const ang = elapsed * 0.7 + i * 1.47;
      const rad = 1.1 + (i % 5) * 0.68 + Math.sin(phase * Math.PI) * 0.5;
      const sx = ALTAR_X + Math.cos(ang) * rad;
      const sz = ALTAR_Z + Math.sin(ang) * rad;
      const sy = ALTAR_BASE_Y + 0.8 + phase * 4.8;
      const alpha = Math.sin(phase * Math.PI) * 0.85;
      this.glows.put(sx, sy, sz, 0.28 + (i % 3) * 0.09, i % 3 === 0 ? sparkleHexB : sparkleHexA, alpha, 1, 1);
    }

    for (let i = 0; i < 24; i++) {
      const cx = -28 + ((i * 2.4 + Math.sin(elapsed * 0.4 + i) * 1.5) % 56);
      const cz = 15.8 + Math.sin(cx * 0.08) * 2.2 + Math.cos(i * 2.3) * 2.4;
      const pulse = Math.max(0, Math.sin(elapsed * 2.8 + i * 1.9));
      this.glows.put(cx, -0.22, cz, 0.22 + pulse * 0.24, sparkleHexB, pulse * 0.78, 1, 1);
    }

    for (const lamp of this.dynamicLamps) {
      if (lamp.y > 2.2) {
        const p = 0.85 + 0.15 * Math.sin(elapsed * 3.1 + lamp.phase);
        this.glows.put(lamp.x, lamp.y, lamp.z, 1.3 * p, sparkleHexA, 0.34, 1, 0);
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
