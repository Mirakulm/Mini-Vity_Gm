import * as THREE from 'three';
import {
  CAMP_CENTER_X,
  CAMP_CENTER_Z,
  getTerrainHeight,
  getWalkableHeight,
} from './TerrainHeightmap';
import type { PastelEnvUniforms } from '../shaders/PastelAtmosphere';
import {
  createCampFlameMaterial,
  createContactShadowMaterial,
  createDioramaSpriteMaterial,
  createPlazaDecalMaterial,
  createPortalVortexMaterial,
} from '../shaders/PastelSurface';
import type { PortalPlacement } from './ZoneConfigs';

interface ShadowSpec {
  x: number;
  y: number;
  z: number;
  rx: number;
  rz: number;
}

interface SpritePlacement {
  x: number;
  z: number;
  w: number;
  h: number;
  flipX?: boolean;
  yOffset?: number;
  shadowRx?: number;
  shadowRz?: number;
}

const CAM_YAW = -0.20;

function makeRng(seed: number): () => number {
  let s = seed | 0;
  return () => {
    s = (Math.imul(s, 1664525) + 1013904223) | 0;
    return (s >>> 0) / 4294967296;
  };
}

/**
 * Hand-painted 2.5D diorama layer for Southwind Highlands camp:
 * combines high-res WebP art plates/cutouts with real-time Day/Dusk lighting,
 * campfire radial glow, swirling GLSL portal vortex, flickering flame, and contact AO.
 */
export class SouthwindCamp25D {
  public readonly group = new THREE.Group();
  private readonly disposables: Array<{ dispose: () => void }> = [];
  private readonly loader = new THREE.TextureLoader();

  constructor(
    private readonly env: PastelEnvUniforms,
    portals: PortalPlacement[],
  ) {
    this.group.name = 'SouthwindCamp25D';
    this.build(portals);
  }

  private loadTex(name: string): THREE.Texture {
    const tex = this.loader.load(`./assets/camp/${name}`);
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.anisotropy = 4;
    tex.wrapS = THREE.ClampToEdgeWrapping;
    tex.wrapT = THREE.ClampToEdgeWrapping;
    this.disposables.push(tex);
    return tex;
  }

  private makeSpriteGeo(w = 1, h = 1): THREE.PlaneGeometry {
    const g = new THREE.PlaneGeometry(w, h);
    g.translate(0, h * 0.5, 0);
    this.disposables.push(g);
    return g;
  }

  private build(portals: PortalPlacement[]): void {
    const cx = CAMP_CENTER_X;
    const cz = CAMP_CENTER_Z;
    const cy = getTerrainHeight(cx, cz);
    const shadows: ShadowSpec[] = [];
    const dummy = new THREE.Object3D();

    // 1. High-resolution concentric cobblestone plaza decal (1024x1024)
    const plazaTex = this.loadTex('plaza.webp');
    const plazaSize = 18.8;
    const plazaGeo = new THREE.PlaneGeometry(plazaSize, plazaSize, 16, 16);
    plazaGeo.rotateX(-Math.PI / 2);
    const pPos = plazaGeo.attributes.position as THREE.BufferAttribute;
    for (let i = 0; i < pPos.count; i++) {
      const wx = cx + pPos.getX(i);
      const wz = cz + pPos.getZ(i);
      pPos.setY(i, getTerrainHeight(wx, wz) + 0.045);
    }
    pPos.needsUpdate = true;
    const plazaMat = createPlazaDecalMaterial(envHearthOrSelf(this.env), plazaTex, new THREE.Vector3(cx, cy, cz));
    const plazaMesh = new THREE.Mesh(plazaGeo, plazaMat);
    plazaMesh.position.set(cx, 0, cz);
    plazaMesh.renderOrder = 1;
    this.group.add(plazaMesh);
    this.disposables.push(plazaGeo, plazaMat);

    // 2. Campfire Hearth Stone Ring & Live Animated GLSL Flame
    const hearthTex = this.loadTex('campfire_hearth.webp');
    const hearthGeo = new THREE.PlaneGeometry(3.5, 3.5);
    const hearthMat = createDioramaSpriteMaterial(this.env, hearthTex, { glowBias: 1.4, sway: 0 });
    const hearthMesh = new THREE.Mesh(hearthGeo, hearthMat);
    hearthMesh.position.set(cx, cy + 0.22, cz);
    hearthMesh.rotation.set(-Math.PI * 0.36, CAM_YAW, 0);
    hearthMesh.renderOrder = 2;
    this.group.add(hearthMesh);
    this.disposables.push(hearthGeo, hearthMat);
    shadows.push({ x: cx, y: cy + 0.06, z: cz, rx: 1.9, rz: 1.6 });

    const flameGeo = this.makeSpriteGeo(1.75, 2.05);
    const flameMat = createCampFlameMaterial(this.env);
    for (const rotOff of [0, 0.52]) {
      const flameMesh = new THREE.Mesh(flameGeo, flameMat);
      flameMesh.position.set(cx, cy + 0.42, cz + 0.08);
      flameMesh.rotation.y = CAM_YAW + rotOff;
      flameMesh.renderOrder = 5;
      this.group.add(flameMesh);
    }
    this.disposables.push(flameMat);

    // 3. Carved Oak Log Seats around campfire (1 InstancedMesh)
    const seatSpecs: SpritePlacement[] = [];
    for (let i = 0; i < 5; i++) {
      const a = (i / 5) * Math.PI * 2 + 0.62;
      seatSpecs.push({
        x: cx + Math.cos(a) * 2.85,
        z: cz + Math.sin(a) * 2.85,
        w: 1.28,
        h: 1.28,
        flipX: i % 2 === 1,
        yOffset: -0.05,
        shadowRx: 0.72,
        shadowRz: 0.52,
      });
    }
    this.addInstancedSprites('log_seat.webp', seatSpecs, { sway: 0, glowBias: 0.2 }, shadows, dummy);

    // 4. Cozy Hand-Painted Merchant Pavilion Tent (left side of camp)
    const pavTex = this.loadTex('pavilion.webp');
    const pavGeo = this.makeSpriteGeo(9.4, 9.4);
    const pavMat = createDioramaSpriteMaterial(this.env, pavTex, { glowBias: 1.35, sway: 0.025 });
    const px = cx - 8.4;
    const pz = cz - 4.2;
    const py = getTerrainHeight(px, pz);
    const pavMesh = new THREE.Mesh(pavGeo, pavMat);
    pavMesh.position.set(px, py - 0.16, pz);
    pavMesh.rotation.y = CAM_YAW;
    this.group.add(pavMesh);
    this.disposables.push(pavMat);
    shadows.push({ x: px, y: py + 0.05, z: pz + 0.25, rx: 4.5, rz: 2.8 });

    // 5. Guild Quest Notice Board beside Ellie (back-right)
    const boardTex = this.loadTex('notice_board.webp');
    const boardGeo = this.makeSpriteGeo(3.6, 3.6);
    const boardMat = createDioramaSpriteMaterial(this.env, boardTex, { glowBias: 0.9, sway: 0.01 });
    const bx = cx + 6.4;
    const bz = cz - 5.4;
    const by = getTerrainHeight(bx, bz);
    const boardMesh = new THREE.Mesh(boardGeo, boardMat);
    boardMesh.position.set(bx, by - 0.06, bz);
    boardMesh.rotation.y = CAM_YAW - 0.08;
    this.group.add(boardMesh);
    this.disposables.push(boardMat);
    shadows.push({ x: bx, y: by + 0.05, z: bz + 0.1, rx: 1.75, rz: 0.95 });

    // 6. Crates, Oak Barrels & Wooden Bench Clusters (2 clusters framing plaza)
    const propSpecs: SpritePlacement[] = [
      { x: cx + 6.9, z: cz + 0.7, w: 3.1, h: 3.1, flipX: false, yOffset: -0.06, shadowRx: 1.65, shadowRz: 1.05 },
      { x: cx - 7.3, z: cz + 3.7, w: 2.75, h: 2.75, flipX: true, yOffset: -0.06, shadowRx: 1.45, shadowRz: 0.95 },
    ];
    this.addInstancedSprites('props_barrels.webp', propSpecs, { glowBias: 0.95, sway: 0 }, shadows, dummy);

    // 7. Ancient Mossy Stone Portal Arch + Live GLSL Swirling Cyan Vortex
    const portalTex = this.loadTex('portal_arch.webp');
    const portalGeo = this.makeSpriteGeo(5.8, 5.8);
    const portalMat = createDioramaSpriteMaterial(this.env, portalTex, { glowBias: 1.35, sway: 0 });
    const vortexGeo = new THREE.PlaneGeometry(2.35, 3.25);
    const vortexMat = createPortalVortexMaterial(this.env);
    this.disposables.push(portalMat, vortexGeo, vortexMat);

    // Place slightly behind camera-facing yaw so mossy stone pillars frame the vortex cleanly
    const backX = Math.sin(CAM_YAW) * -0.18;
    const backZ = Math.cos(CAM_YAW) * -0.18;
    for (const portal of portals) {
      const pY = getWalkableHeight(portal.x, portal.z);
      const archMesh = new THREE.Mesh(portalGeo, portalMat);
      archMesh.position.set(portal.x, pY - 0.16, portal.z);
      archMesh.rotation.y = CAM_YAW;
      archMesh.renderOrder = 3;
      this.group.add(archMesh);

      const vortexMesh = new THREE.Mesh(vortexGeo, vortexMat);
      vortexMesh.position.set(portal.x + backX, pY + 2.95, portal.z + backZ);
      vortexMesh.rotation.y = CAM_YAW;
      vortexMesh.renderOrder = 2;
      this.group.add(vortexMesh);

      shadows.push({ x: portal.x, y: pY + 0.05, z: portal.z + 0.1, rx: 2.8, rz: 1.8 });
    }

    // 8. Warm Wooden Lantern Posts around camp rim
    const lampSpecs: SpritePlacement[] = [
      { x: cx - 3.8, z: cz - 8.2, w: 3.1, h: 3.1, flipX: false, yOffset: -0.08, shadowRx: 0.72, shadowRz: 0.5 },
      { x: cx + 9.2, z: cz - 2.4, w: 3.1, h: 3.1, flipX: true, yOffset: -0.08, shadowRx: 0.72, shadowRz: 0.5 },
      { x: cx - 9.8, z: cz + 0.2, w: 2.95, h: 2.95, flipX: false, yOffset: -0.08, shadowRx: 0.68, shadowRz: 0.48 },
      { x: cx + 3.4, z: cz + 8.1, w: 3.0, h: 3.0, flipX: true, yOffset: -0.08, shadowRx: 0.7, shadowRz: 0.5 },
      { x: cx - 4.4, z: cz + 7.6, w: 2.9, h: 2.9, flipX: false, yOffset: -0.08, shadowRx: 0.68, shadowRz: 0.48 },
    ];
    this.addInstancedSprites('lantern_post.webp', lampSpecs, { glowBias: 1.65, sway: 0.015 }, shadows, dummy);

    // 9. Lush Flowering Shrub Clusters framing camp rim & riverbank (1 InstancedMesh)
    const rng = makeRng(20261220);
    const bushSpecs: SpritePlacement[] = [
      // Foreground & side framing hugging the cobblestone rim
      { x: cx - 6.8, z: cz + 6.4, w: 2.9, h: 2.4, flipX: false },
      { x: cx - 4.6, z: cz + 8.6, w: 2.6, h: 2.15, flipX: true },
      { x: cx + 0.9, z: cz + 8.8, w: 2.8, h: 2.35, flipX: false },
      { x: cx + 4.4, z: cz + 7.4, w: 3.1, h: 2.55, flipX: true },
      { x: cx + 10.6, z: cz + 5.2, w: 3.2, h: 2.65, flipX: false },
      { x: cx + 11.4, z: cz + 2.4, w: 2.7, h: 2.25, flipX: true },
      // Behind tent & notice board
      { x: cx - 12.2, z: cz - 1.2, w: 3.4, h: 2.8, flipX: false },
      { x: cx - 11.4, z: cz - 6.8, w: 3.1, h: 2.55, flipX: true },
      { x: cx - 5.2, z: cz - 9.0, w: 2.9, h: 2.4, flipX: false },
      { x: cx - 1.8, z: cz - 9.4, w: 2.5, h: 2.1, flipX: true },
      { x: cx + 2.4, z: cz - 9.2, w: 2.8, h: 2.35, flipX: false },
      { x: cx + 9.2, z: cz - 6.4, w: 3.2, h: 2.65, flipX: true },
      { x: cx + 12.6, z: cz - 3.6, w: 2.8, h: 2.3, flipX: false },
    ];
    // Add scenic riverfront & meadow bushes behind camp toward the bridge
    for (let i = 0; i < 16; i++) {
      const bx2 = cx - 22 + rng() * 48;
      const bz2 = cz - 10 - rng() * 20;
      if (Math.abs(bx2 - -10) < 4.5 && bz2 > 13 && bz2 < 32) continue; // Keep bridge road clear
      const s = 2.2 + rng() * 1.4;
      bushSpecs.push({ x: bx2, z: bz2, w: s * 1.15, h: s * 0.95, flipX: rng() < 0.5 });
    }
    this.addInstancedSprites(
      'bush.webp',
      bushSpecs.map((s) => ({ ...s, yOffset: -0.14, shadowRx: s.w * 0.48, shadowRz: s.w * 0.3 })),
      { sway: 0.08, glowBias: 0.15 },
      shadows,
      dummy,
    );

    // 10. Mossy Highland Boulders grounding camp flanks & shoreline (1 InstancedMesh)
    const boulderSpecs: SpritePlacement[] = [
      { x: cx - 10.8, z: cz + 3.2, w: 2.7, h: 2.2, flipX: false },
      { x: cx - 8.2, z: cz - 8.8, w: 2.9, h: 2.3, flipX: true },
      { x: cx + 10.8, z: cz + 0.4, w: 2.4, h: 1.95, flipX: false },
      { x: cx + 11.4, z: cz + 6.8, w: 2.8, h: 2.3, flipX: true },
      { x: cx + 1.8, z: cz - 10.2, w: 2.2, h: 1.8, flipX: false },
      { x: cx - 15.5, z: cz - 6.0, w: 3.1, h: 2.5, flipX: true },
      { x: cx + 14.5, z: cz - 7.5, w: 3.0, h: 2.4, flipX: false },
      { x: -18.5, z: 27.5, w: 2.6, h: 2.1, flipX: true },
      { x: -2.0, z: 27.2, w: 2.9, h: 2.35, flipX: false },
      { x: -26.0, z: 16.0, w: 3.2, h: 2.6, flipX: true },
      { x: 4.5, z: 16.5, w: 2.8, h: 2.25, flipX: false },
      { x: -14.5, z: 15.8, w: 2.4, h: 1.95, flipX: true },
    ];
    this.addInstancedSprites(
      'boulder.webp',
      boulderSpecs.map((s) => ({ ...s, yOffset: -0.14, shadowRx: s.w * 0.46, shadowRz: s.w * 0.3 })),
      { sway: 0, glowBias: 0.08 },
      shadows,
      dummy,
    );

    // 11. Majestic Hand-Painted Oak Trees framing camp backdrop & far shore (1 InstancedMesh)
    const oakSpots: Array<[number, number, number]> = [
      [cx - 14.5, cz - 10.5, 9.8],
      [cx - 6.8, cz - 12.6, 10.8],
      [cx - 18.5, cz - 2.0, 9.4],
      [cx + 15.2, cz - 9.8, 9.2],
      // Far bank behind the creek & bridge (visible right in upper 1/3!)
      [-46, 10, 10.5],
      [-37, 8, 11.4],
      [-28, 10, 10.2],
      [-21, 9, 9.6],
      [-1.5, 10, 10.8],
      [7, 9, 10.4],
      [15, 10, 9.8],
      [-42, -2, 12.2],
      [-25, -4, 11.6],
      [2, -5, 11.8],
      [18, -3, 11.2],
      [-12, -8, 12.5],
    ];
    this.addInstancedSprites(
      'tree_oak.webp',
      oakSpots.map(([tx, tz, s], i) => ({
        x: tx,
        z: tz,
        w: s,
        h: s,
        flipX: i % 2 === 1,
        yOffset: -0.35,
        shadowRx: s * 0.38,
        shadowRz: s * 0.22,
      })),
      { sway: 0.14, glowBias: 0.05 },
      shadows,
      dummy,
    );

    // 12. Dreamy Pastel Sakura Blossom Trees accenting the highlands horizon (1 InstancedMesh)
    const sakuraSpots: Array<[number, number, number]> = [
      [cx + 12.0, cz - 11.5, 8.6],
      [-32, 7, 9.2],
      [-16, 11, 8.8],
      [2.5, 11, 8.5],
      [-49, 2, 10.0],
      [-33, -6, 10.2],
      [-18, -6, 9.8],
      [11, -3, 9.6],
      [24, 6, 9.2],
      [22, -6, 10.4],
    ];
    this.addInstancedSprites(
      'tree_sakura.webp',
      sakuraSpots.map(([tx, tz, s], i) => ({
        x: tx,
        z: tz,
        w: s,
        h: s,
        flipX: i % 2 === 0,
        yOffset: -0.3,
        shadowRx: s * 0.36,
        shadowRz: s * 0.22,
      })),
      { sway: 0.16, glowBias: 0.22 },
      shadows,
      dummy,
    );

    // 13. Combined Soft Contact AO Shadow Discs (1 single Draw Call!)
    if (shadows.length > 0) {
      const shGeo = new THREE.PlaneGeometry(2, 2);
      shGeo.rotateX(-Math.PI / 2);
      const shMat = createContactShadowMaterial(this.env);
      const shInst = new THREE.InstancedMesh(shGeo, shMat, shadows.length);
      shInst.renderOrder = 1;
      for (let i = 0; i < shadows.length; i++) {
        const s = shadows[i];
        dummy.position.set(s.x, s.y, s.z);
        dummy.rotation.set(0, CAM_YAW, 0);
        dummy.scale.set(s.rx, 1, s.rz);
        dummy.updateMatrix();
        shInst.setMatrixAt(i, dummy.matrix);
      }
      shInst.instanceMatrix.needsUpdate = true;
      this.group.add(shInst);
      this.disposables.push(shGeo, shMat);
    }
  }

  private addInstancedSprites(
    fileName: string,
    specs: SpritePlacement[],
    matOpts: { sway?: number; glowBias?: number },
    shadows: ShadowSpec[],
    dummy: THREE.Object3D,
  ): void {
    if (specs.length === 0) return;
    const tex = this.loadTex(fileName);
    const geo = this.makeSpriteGeo(1, 1);
    const mat = createDioramaSpriteMaterial(this.env, tex, {
      ...matOpts,
      instanced: true,
    });
    const inst = new THREE.InstancedMesh(geo, mat, specs.length);
    for (let i = 0; i < specs.length; i++) {
      const sp = specs[i];
      const y = getTerrainHeight(sp.x, sp.z) + (sp.yOffset ?? 0);
      dummy.position.set(sp.x, y, sp.z);
      dummy.rotation.set(0, CAM_YAW, 0);
      dummy.scale.set(sp.flipX ? -sp.w : sp.w, sp.h, 1);
      dummy.updateMatrix();
      inst.setMatrixAt(i, dummy.matrix);
      if (sp.shadowRx && sp.shadowRz) {
        shadows.push({ x: sp.x, y: getTerrainHeight(sp.x, sp.z) + 0.055, z: sp.z, rx: sp.shadowRx, rz: sp.shadowRz });
      }
    }
    inst.instanceMatrix.needsUpdate = true;
    this.group.add(inst);
    this.disposables.push(mat);
  }

  public dispose(): void {
    for (const d of this.disposables) d.dispose();
    this.disposables.length = 0;
  }
}

function envHearthOrSelf(env: PastelEnvUniforms): PastelEnvUniforms {
  return env;
}
