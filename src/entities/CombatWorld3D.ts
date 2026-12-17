import * as THREE from 'three';
import {
  getWalkableHeight,
  resolveWalkableMove,
} from '../world/TerrainHeightmap';
import { SouthwindHighlands } from '../world/SouthwindHighlands';
import { createActorMaterial } from '../shaders/ActorShader';
import type { PastelEnvUniforms } from '../shaders/PastelAtmosphere';
import { Stream3D } from '../vfx/Stream3D';
import { CombatOverlay2D, type OverheadBar } from '../vfx/CombatOverlay2D';
import type { LoadedActorSprites } from './ActorSprites';
import type { SoundManager } from '../audio/SoundManager';
import type { HudStateSnapshot, InputSnapshot, SkillId } from '../types';

type HeroState =
  | 'idle'
  | 'run'
  | 'attack'
  | 'dodge'
  | 'skill1'
  | 'skill2'
  | 'skill3'
  | 'skill4'
  | 'hurt';

interface MonsterUnit {
  id: number;
  kind: 'slime' | 'boss';
  name: string;
  x: number;
  y: number;
  z: number;
  spawnX: number;
  spawnZ: number;
  vx: number;
  vz: number;
  vy: number;
  jumpY: number;
  facing: number;
  hp: number;
  maxHp: number;
  alive: boolean;
  respawnTimer: number;
  hitFlash: number;
  squashX: number;
  squashY: number;
  hopPhase: number;
  attackCd: number;
  specialCd: number;
  dashCd: number;
  phase2: boolean;
}

interface AfterimageGhost {
  x: number;
  y: number;
  z: number;
  facing: number;
  rollZ: number;
  scaleX: number;
  scaleY: number;
  age: number;
  duration: number;
  tint: [number, number, number];
}

interface ActiveSlashVfx {
  cx: number;
  cy: number;
  cz: number;
  radius: number;
  width: number;
  startAng: number;
  sweepAng: number;
  tiltX: number;
  tiltZ: number;
  innerHex: number;
  outerHex: number;
  age: number;
  duration: number;
}

interface ActiveGroundRing {
  x: number;
  z: number;
  r0: number;
  r1: number;
  width: number;
  hex: number;
  age: number;
  duration: number;
}

interface ActivePillarVfx {
  x: number;
  y: number;
  z: number;
  height: number;
  radius: number;
  hex: number;
  age: number;
  duration: number;
}

interface Skill2Orb {
  x: number;
  y: number;
  z: number;
  vx: number;
  vz: number;
  age: number;
  detonated: boolean;
  stormTimer: number;
  tickTimer: number;
}

interface Skill3Stage {
  cx: number;
  cy: number;
  cz: number;
  timer: number;
  step: number;
  finished: boolean;
}

interface Skill4Vortex {
  cx: number;
  cz: number;
  timer: number;
  tickIdx: number;
  slammed: boolean;
}

interface LightningStrikeZone {
  x: number;
  z: number;
  radius: number;
  elapsed: number;
  delay: number;
  struck: boolean;
}

interface BossChargeLane {
  x0: number;
  z0: number;
  dx: number;
  dz: number;
  length: number;
  elapsed: number;
  warnDuration: number;
  charging: boolean;
  chargeProgress: number;
  hitHero: boolean;
}

interface OverheadBarAnchor extends OverheadBar {}

export interface CombatEvents {
  onCameraImpulse: (power: number, fovKick?: number) => void;
}

function makeActorQuadGeo(): THREE.BufferGeometry {
  const geo = new THREE.PlaneGeometry(1, 1);
  geo.translate(0, 0.5, 0);
  return geo;
}

function allocInstanceAttrs(geo: THREE.InstancedBufferGeometry | THREE.BufferGeometry, cap: number) {
  const data = new Float32Array(cap * 4);
  const tint = new Float32Array(cap * 3);
  const dataAttr = new THREE.InstancedBufferAttribute(data, 4).setUsage(THREE.DynamicDrawUsage);
  const tintAttr = new THREE.InstancedBufferAttribute(tint, 3).setUsage(THREE.DynamicDrawUsage);
  geo.setAttribute('instanceData', dataAttr);
  geo.setAttribute('instanceTint', tintAttr);
  return { dataAttr, tintAttr };
}

export class CombatWorld3D {
  public readonly hero = {
    x: 0.6,
    y: getWalkableHeight(0.6, 4.6),
    z: 4.6,
    vx: 0,
    vz: 0,
    jumpY: 0,
    vy: 0,
    facing: 1,
    dirX: 0,
    dirZ: -1,
    state: 'idle' as HeroState,
    stateTimer: 0,
    stateDuration: 0,
    comboStep: 1,
    comboResetTimer: 0,
    invulnTimer: 0,
    hitFlash: 0,
    squashX: 1,
    squashY: 1,
    rollZ: 0,
    level: 1,
    exp: 0,
    expToNext: 120,
    hp: 360,
    maxHp: 360,
    atk: 46,
    kills: 0,
    combo: 0,
    comboExpire: 0,
    dodgeCd: 0,
    dodgeMaxCd: 1.1,
    skillCds: { 1: 0, 2: 0, 3: 0, 4: 0 } as Record<SkillId, number>,
    skillMaxCds: { 1: 3.2, 2: 5.0, 3: 7.0, 4: 11.0 } as Record<SkillId, number>,
  };

  public autoEnabled = false;
  public hitstopTimer = 0;
  public slowMoTimer = 0;

  private elapsed = 0;
  private dashTrailAccum = 0;
  private skill1TrailAccum = 0;
  private skill1HitIds = new Set<number>();
  private skill1DirX = 0;
  private skill1DirZ = -1;

  private readonly addStream: Stream3D;
  private readonly normStream: Stream3D;

  private readonly heroMesh: THREE.InstancedMesh;
  private readonly heroAttrs: { dataAttr: THREE.InstancedBufferAttribute; tintAttr: THREE.InstancedBufferAttribute };
  private readonly slimeMesh: THREE.InstancedMesh;
  private readonly slimeAttrs: { dataAttr: THREE.InstancedBufferAttribute; tintAttr: THREE.InstancedBufferAttribute };
  private readonly bossMesh: THREE.InstancedMesh;
  private readonly bossAttrs: { dataAttr: THREE.InstancedBufferAttribute; tintAttr: THREE.InstancedBufferAttribute };
  private readonly shadowMesh: THREE.InstancedMesh;
  private readonly bladeMesh: THREE.Mesh;

  private readonly monsters: MonsterUnit[] = [];
  private readonly ghosts: AfterimageGhost[] = [];
  private readonly slashes: ActiveSlashVfx[] = [];
  private readonly rings: ActiveGroundRing[] = [];
  private readonly pillars: ActivePillarVfx[] = [];
  private readonly orbs: Skill2Orb[] = [];
  private readonly cloneStages: Skill3Stage[] = [];
  private readonly vortexes: Skill4Vortex[] = [];
  private readonly lightningZones: LightningStrikeZone[] = [];
  private readonly chargeLanes: BossChargeLane[] = [];
  private readonly overheadBars: OverheadBarAnchor[] = [];

  private readonly dummy = new THREE.Object3D();
  private readonly euler = new THREE.Euler(0, 0, 0, 'YXZ');
  private readonly scaleVec = new THREE.Vector3();
  private readonly posVec = new THREE.Vector3();
  private readonly titleDummyCam = new THREE.PerspectiveCamera();

  constructor(
    private readonly world: SouthwindHighlands,
    env: PastelEnvUniforms,
    sprites: LoadedActorSprites,
    private readonly overlay: CombatOverlay2D,
    private readonly sound: SoundManager,
    private readonly events: CombatEvents,
  ) {
    this.addStream = new Stream3D(world.scene, true, 36000, 6);
    this.normStream = new Stream3D(world.scene, false, 14000, 4);

    // Hero + Clones + Dodge Ghosts share 1 InstancedMesh (max 16)
    const heroGeo = makeActorQuadGeo();
    this.heroAttrs = allocInstanceAttrs(heroGeo, 16);
    const heroMat = createActorMaterial(env, sprites.heroTex, { transparent: true });
    this.heroMesh = new THREE.InstancedMesh(heroGeo, heroMat, 16);
    this.heroMesh.name = 'HeroAndGhosts';
    this.heroMesh.frustumCulled = false;
    this.heroMesh.renderOrder = 5;
    world.scene.add(this.heroMesh);

    // 12 Pink Slimes share 1 InstancedMesh (cutout depth-tested -> zero alpha sorting!)
    const slimeGeo = makeActorQuadGeo();
    this.slimeAttrs = allocInstanceAttrs(slimeGeo, 16);
    const slimeMat = createActorMaterial(env, sprites.slimeTex, { transparent: false });
    this.slimeMesh = new THREE.InstancedMesh(slimeGeo, slimeMat, 16);
    this.slimeMesh.name = 'PinkSlimePack';
    this.slimeMesh.frustumCulled = false;
    this.slimeMesh.renderOrder = 4;
    world.scene.add(this.slimeMesh);

    // Giant Thunder Sheep King Boss (1 InstancedMesh)
    const bossGeo = makeActorQuadGeo();
    this.bossAttrs = allocInstanceAttrs(bossGeo, 2);
    const bossMat = createActorMaterial(env, sprites.bossTex, { transparent: false });
    this.bossMesh = new THREE.InstancedMesh(bossGeo, bossMat, 2);
    this.bossMesh.name = 'ThunderSheepKing';
    this.bossMesh.frustumCulled = false;
    this.bossMesh.renderOrder = 4;
    world.scene.add(this.bossMesh);

    // Unified Ground Contact Shadow Discs (32 max -> 1 draw call)
    const shadGeo = new THREE.PlaneGeometry(1, 1);
    shadGeo.rotateX(-Math.PI / 2);
    const shadMat = new THREE.MeshBasicMaterial({
      map: sprites.shadowTex,
      transparent: true,
      depthWrite: false,
      opacity: 0.72,
    });
    this.shadowMesh = new THREE.InstancedMesh(shadGeo, shadMat, 32);
    this.shadowMesh.name = 'ActorContactShadows';
    this.shadowMesh.frustumCulled = false;
    this.shadowMesh.renderOrder = 1;
    world.scene.add(this.shadowMesh);

    // Attached 3D Cyan Energy Blade Mesh
    const bladeGeo = new THREE.PlaneGeometry(0.46, 1.78);
    bladeGeo.translate(0, 0.78, 0);
    const bladeMat = new THREE.MeshBasicMaterial({
      map: sprites.bladeTex,
      transparent: true,
      depthWrite: false,
      side: THREE.DoubleSide,
      opacity: 0.94,
    });
    this.bladeMesh = new THREE.Mesh(bladeGeo, bladeMat);
    this.bladeMesh.name = 'HeroEnergyBlade';
    this.bladeMesh.renderOrder = 6;
    world.scene.add(this.bladeMesh);

    this.spawnMonsters();
    this.syncTransforms(0, -0.2, 0.56);
  }

  private spawnMonsters(): void {
    const slimeCoords: Array<[number, number]> = [
      [-2.8, 1.6],
      [0.6, 1.0],
      [4.4, 1.4],
      [2.6, -0.8],
      [-1.2, -2.2],
      [6.2, -2.2],
      [-4.8, -3.4],
      [3.8, -4.6],
      [-0.2, -4.8],
      [7.2, 0.4],
      [-4.4, 2.8],
      [1.8, -3.0],
    ];

    slimeCoords.forEach(([sx, sz], idx) => {
      const sy = getWalkableHeight(sx, sz);
      this.monsters.push({
        id: idx + 1,
        kind: 'slime',
        name: '粉紅史萊姆',
        x: sx,
        y: sy,
        z: sz,
        spawnX: sx,
        spawnZ: sz,
        vx: 0,
        vz: 0,
        vy: 0,
        jumpY: 0,
        facing: sx > 0 ? -1 : 1,
        hp: 240,
        maxHp: 240,
        alive: true,
        respawnTimer: 0,
        hitFlash: 0,
        squashX: 1,
        squashY: 1,
        hopPhase: idx * 0.85,
        attackCd: 1.0 + (idx % 4) * 0.35,
        specialCd: 0,
        dashCd: 0,
        phase2: false,
      });
    });

    const bx = -0.8;
    const bz = -9.4;
    this.monsters.push({
      id: 99,
      kind: 'boss',
      name: '雷雲羊王 · 奧拉',
      x: bx,
      y: getWalkableHeight(bx, bz),
      z: bz,
      spawnX: bx,
      spawnZ: bz,
      vx: 0,
      vz: 0,
      vy: 0,
      jumpY: 0,
      facing: 1,
      hp: 4200,
      maxHp: 4200,
      alive: true,
      respawnTimer: 0,
      hitFlash: 0,
      squashX: 1,
      squashY: 1,
      hopPhase: 0,
      attackCd: 1.2,
      specialCd: 3.6,
      dashCd: 6.2,
      phase2: false,
    });
  }

  public getFocusVector(): THREE.Vector3 {
    return this.posVec.set(this.hero.x, this.hero.y + this.hero.jumpY * 0.45 + 1.0, this.hero.z);
  }

  public update(
    dt: number,
    playing: boolean,
    input: InputSnapshot | null,
    camYaw: number,
    camPitch: number,
  ): void {
    this.elapsed += dt;

    // Cooldowns & temporary timers advance on real frame dt
    const h = this.hero;
    h.dodgeCd = Math.max(0, h.dodgeCd - dt);
    h.invulnTimer = Math.max(0, h.invulnTimer - dt);
    h.hitFlash = Math.max(0, h.hitFlash - dt * 5.0);
    h.comboResetTimer = Math.max(0, h.comboResetTimer - dt);
    if (h.comboResetTimer === 0 && h.state !== 'attack') h.comboStep = 1;
    h.comboExpire = Math.max(0, h.comboExpire - dt);
    if (h.comboExpire === 0) h.combo = 0;

    for (const sid of [1, 2, 3, 4] as SkillId[]) {
      h.skillCds[sid] = Math.max(0, h.skillCds[sid] - dt);
    }

    // Hitstop freezes hero & monster physics while 3D ribbons/particles continue flying smoothly!
    const freezeActors = this.hitstopTimer > 0;
    if (this.hitstopTimer > 0) {
      this.hitstopTimer = Math.max(0, this.hitstopTimer - dt);
    }
    let worldDt = dt;
    if (this.slowMoTimer > 0) {
      this.slowMoTimer = Math.max(0, this.slowMoTimer - dt);
      worldDt = dt * 0.34;
    }

    if (!playing) {
      // Gentle living idle scene on Title Screen
      this.updateMonstersIdle(dt);
      this.syncTransforms(camYaw, camPitch, dt);
      this.renderVfxStreams(dt, camYaw);
      this.overlay.updateAndRender(dt, this.titleDummyCam, []);
      return;
    }

    if (!freezeActors) {
      const effectiveInput = this.autoEnabled ? this.computeAutoAiInput(input, camYaw) : input;
      if (effectiveInput) {
        this.updateHero(worldDt, effectiveInput, camYaw);
      }
      this.updateMonsters(worldDt);
    } else {
      // Even during Hitstop, smoothly recover squash/flash slightly on recovery end
      h.hitFlash = Math.max(0, h.hitFlash - dt * 2);
    }

    this.updateSkillTimelines(dt);
    this.syncTransforms(camYaw, camPitch, dt);
    this.renderVfxStreams(dt, camYaw);
  }

  public renderOverlay(dt: number, camera: THREE.Camera): void {
    this.overheadBars.length = 0;
    for (const m of this.monsters) {
      if (!m.alive || m.kind !== 'slime') continue;
      if (Math.hypot(m.x - this.hero.x, m.z - this.hero.z) > 22) continue;
      this.overheadBars.push({
        wx: m.x,
        wy: m.y + m.jumpY + 1.48,
        wz: m.z,
        ratio: m.hp / m.maxHp,
        widthPx: 38,
        fillColor: '#fb7185',
      });
    }
    this.overlay.updateAndRender(dt, camera, this.overheadBars);
  }

  private updateMonstersIdle(dt: number): void {
    for (const m of this.monsters) {
      if (!m.alive) continue;
      m.hopPhase += dt * (m.kind === 'boss' ? 1.8 : 2.9);
      const bob = Math.max(0, Math.sin(m.hopPhase));
      m.jumpY = m.kind === 'slime' ? bob * 0.16 : bob * 0.08;
      m.squashX = 1 + (0.5 - bob) * 0.08;
      m.squashY = 1 - (0.5 - bob) * 0.08;
    }
  }

  private computeAutoAiInput(manual: InputSnapshot | null, camYaw: number): InputSnapshot {
    if (manual && (manual.isManualMoving || manual.attackPressed || manual.dodgePressed || manual.skillPressed)) {
      return manual;
    }

    const h = this.hero;
    let moveX = 0;
    let moveY = 0;
    let dodgePressed = false;
    let attackHeld = false;
    let skillPressed: SkillId | null = null;

    // 1. Dodge out of Boss crimson lightning circles
    for (const lz of this.lightningZones) {
      if (lz.struck) continue;
      const dx = h.x - lz.x;
      const dz = h.z - lz.z;
      const d = Math.hypot(dx, dz);
      if (d < lz.radius + 0.85 && h.dodgeCd <= 0 && lz.elapsed > lz.delay * 0.42) {
        const outX = d > 0.05 ? dx / d : 1;
        const outZ = d > 0.05 ? dz / d : 0;
        const scr = this.worldToScreenDir(outX, outZ, camYaw);
        moveX = scr.x;
        moveY = scr.y;
        dodgePressed = true;
        break;
      }
    }

    // 2. Acquire nearest living Slime first, or Boss
    const target = this.findNearestEnemy(h.x, h.z, 26);
    if (target && !dodgePressed) {
      const dx = target.x - h.x;
      const dz = target.z - h.z;
      const dist = Math.hypot(dx, dz);
      const scr = this.worldToScreenDir(dx / (dist || 1), dz / (dist || 1), camYaw);

      if (dist > 2.35) {
        moveX = scr.x;
        moveY = scr.y;
      }

      if (dist <= 6.2) {
        if (h.skillCds[4] <= 0 && dist <= 5.5) skillPressed = 4;
        else if (h.skillCds[2] <= 0) skillPressed = 2;
        else if (h.skillCds[3] <= 0 && dist <= 5.0) skillPressed = 3;
        else if (h.skillCds[1] <= 0 && dist <= 7.0) skillPressed = 1;
      }
      if (dist <= 3.1 && !skillPressed) {
        attackHeld = true;
      }
    }

    return {
      moveX,
      moveY,
      attackPressed: attackHeld,
      attackHeld,
      dodgePressed,
      skillPressed,
      aimDirX: 1,
      aimDirY: 0,
      hasAimOverride: false,
      isManualMoving: Math.hypot(moveX, moveY) > 0.05,
    };
  }

  private worldToScreenDir(wx: number, wz: number, camYaw: number): { x: number; y: number } {
    const sy = Math.sin(camYaw);
    const cy = Math.cos(camYaw);
    // Inverse of screen->world rotation: right = (cy, -sy), fwd = (-sy, -cy)
    const sx = wx * cy - wz * sy;
    const screenUp = wx * -sy + wz * -cy;
    return { x: sx, y: -screenUp };
  }

  private screenToWorldDir(sx: number, sy: number, camYaw: number): { x: number; z: number } {
    const rightX = Math.cos(camYaw);
    const rightZ = -Math.sin(camYaw);
    const fwdX = -Math.sin(camYaw);
    const fwdZ = -Math.cos(camYaw);
    const wx = rightX * sx + fwdX * -sy;
    const wz = rightZ * sx + fwdZ * -sy;
    const len = Math.hypot(wx, wz) || 1;
    return { x: wx / len, z: wz / len };
  }

  private updateHero(dt: number, input: InputSnapshot, camYaw: number): void {
    const h = this.hero;
    const hasMove = Math.hypot(input.moveX, input.moveY) > 0.06;
    if (hasMove) {
      const wDir = this.screenToWorldDir(input.moveX, input.moveY, camYaw);
      h.dirX = wDir.x;
      h.dirZ = wDir.z;
      const scrX = wDir.x * Math.cos(camYaw) - wDir.z * Math.sin(camYaw);
      if (Math.abs(scrX) > 0.08) h.facing = scrX >= 0 ? 1 : -1;
    }

    // Immediate zero-delay action interrupts
    if (input.dodgePressed && h.dodgeCd <= 0 && h.state !== 'skill4') {
      this.startDodge(camYaw);
      return;
    }
    if (input.skillPressed && h.skillCds[input.skillPressed] <= 0 && h.state !== 'skill4') {
      this.startSkill(input.skillPressed, camYaw);
      return;
    }

    if (h.state === 'idle' || h.state === 'run') {
      if (input.attackPressed || input.attackHeld) {
        this.startComboAttack(camYaw);
        return;
      }

      const speed = 7.4;
      if (hasMove) {
        h.state = 'run';
        const nextX = h.x + h.dirX * speed * dt;
        const nextZ = h.z + h.dirZ * speed * dt;
        const resolved = resolveWalkableMove(h.x, h.z, nextX, nextZ, 0.45);
        h.x = resolved.x;
        h.z = resolved.z;
        h.y = resolved.y;

        const stride = Math.sin(this.elapsed * 14);
        h.jumpY = Math.abs(stride) * 0.14;
        h.rollZ = -h.facing * 0.09 + stride * 0.05;
        h.squashX = 1.04 - Math.abs(stride) * 0.05;
        h.squashY = 0.96 + Math.abs(stride) * 0.06;
      } else {
        h.state = 'idle';
        h.jumpY = Math.max(0, Math.sin(this.elapsed * 3.1)) * 0.04;
        h.rollZ *= Math.exp(-dt * 14);
        h.squashX = 1 + Math.sin(this.elapsed * 2.8) * 0.02;
        h.squashY = 1 - Math.sin(this.elapsed * 2.8) * 0.02;
      }
      return;
    }

    // Advance timed action states
    h.stateTimer += dt;
    const p = h.stateDuration > 0 ? Math.min(1, h.stateTimer / h.stateDuration) : 1;

    if (h.state === 'attack') {
      const stepSpeed = h.comboStep === 3 ? 6.5 : 4.2;
      const moveAmt = stepSpeed * (1 - p) * dt;
      const res = resolveWalkableMove(h.x, h.z, h.x + h.dirX * moveAmt, h.z + h.dirZ * moveAmt, 0.45);
      h.x = res.x;
      h.z = res.z;
      h.y = res.y;
      if (h.comboStep === 3) {
        h.jumpY = Math.sin(p * Math.PI) * 0.65;
        h.rollZ = h.facing * p * Math.PI * 2;
      } else {
        h.rollZ = h.facing * (h.comboStep === 1 ? -0.26 : 0.24) * Math.sin(p * Math.PI);
      }
      h.squashX = 1 + Math.sin(p * Math.PI) * 0.14;
      h.squashY = 1 - Math.sin(p * Math.PI) * 0.1;

      if (h.stateTimer >= h.stateDuration) {
        h.state = 'idle';
        h.jumpY = 0;
        h.rollZ = 0;
        if (input.attackHeld) this.startComboAttack(camYaw);
      }
    } else if (h.state === 'dodge') {
      const dashSpeed = 23.0 * (1 - p * 0.35);
      const res = resolveWalkableMove(
        h.x,
        h.z,
        h.x + h.dirX * dashSpeed * dt,
        h.z + h.dirZ * dashSpeed * dt,
        0.4,
      );
      h.x = res.x;
      h.z = res.z;
      h.y = res.y;
      h.rollZ = h.facing * p * Math.PI * 2;
      h.jumpY = Math.sin(p * Math.PI) * 0.42;
      h.squashX = 1.18;
      h.squashY = 0.86;

      this.dashTrailAccum += dt;
      if (this.dashTrailAccum >= 0.045) {
        this.dashTrailAccum = 0;
        this.spawnAfterimage([0.36, 0.9, 1.0], 0.32);
      }
      if (h.stateTimer >= h.stateDuration) {
        h.state = 'idle';
        h.rollZ = 0;
        h.jumpY = 0;
      }
    } else if (h.state === 'skill1') {
      // Crouch 0..0.2 -> High-speed dash 0.2..0.9 -> Settle
      if (p < 0.2) {
        h.squashX = 1.24;
        h.squashY = 0.72;
        h.rollZ = -h.facing * 0.2;
      } else {
        const dashSpeed = 36.0;
        const res = resolveWalkableMove(
          h.x,
          h.z,
          h.x + this.skill1DirX * dashSpeed * dt,
          h.z + this.skill1DirZ * dashSpeed * dt,
          0.4,
        );
        h.x = res.x;
        h.z = res.z;
        h.y = res.y;
        h.squashX = 1.28;
        h.squashY = 0.8;
        h.rollZ = h.facing * 0.38;
        h.jumpY = 0.25;

        this.world.addTransientLight(h.x, h.y + 1.1, h.z, 11.5, [0.3, 0.9, 1.0], 1.1);
        this.skill1TrailAccum += dt;
        if (this.skill1TrailAccum >= 0.032) {
          this.skill1TrailAccum = 0;
          this.spawnAfterimage([0.28, 0.94, 1.0], 0.38);
          this.world.glows.put(h.x, h.y + 0.9, h.z, 0.45, 0x76f6ff, 0.9, 1, 1);
        }

        // Sweep corridor hits
        for (const m of this.monsters) {
          if (!m.alive || this.skill1HitIds.has(m.id)) continue;
          const hitRad = m.kind === 'boss' ? 3.2 : 2.3;
          if (Math.hypot(m.x - h.x, m.z - h.z) <= hitRad) {
            this.skill1HitIds.add(m.id);
            this.sound.playSkill1Ding();
            this.damageMonster(m, h.atk * 2.45, true, this.skill1DirX, this.skill1DirZ, 6.2, 4.2, 0.065);
            this.emitSparkBurst(m.x, m.y + 1.0, m.z, 22, 0x72f6ff, 0xffd1e8);
          }
        }
      }
      if (h.stateTimer >= h.stateDuration) {
        h.state = 'idle';
        h.rollZ = 0;
        h.jumpY = 0;
      }
    } else if (h.state === 'skill2') {
      // Raise hands & gather energy -> recoil throw
      if (p < 0.5) {
        h.squashX = 0.88;
        h.squashY = 1.16;
        h.rollZ = -h.facing * 0.14;
        this.world.addTransientLight(h.x, h.y + 2.4, h.z, 10, [0.4, 0.92, 1.0], 0.95);
        this.world.glows.put(h.x, h.y + 2.5, h.z, 0.95 + Math.sin(p * 30) * 0.2, 0x74f5ff, 0.85, 1, 1);
      } else {
        h.squashX = 1.16;
        h.squashY = 0.88;
        h.rollZ = h.facing * 0.24;
      }
      if (h.stateTimer >= h.stateDuration) {
        h.state = 'idle';
        h.rollZ = 0;
      }
    } else if (h.state === 'skill3') {
      // Brief shadow blink during clone slashes, then high dive slam at end
      if (p < 0.72) {
        h.jumpY = 0.6 + p * 2.8;
        h.squashX = 0.82;
        h.squashY = 1.14;
      } else {
        const dive = (p - 0.72) / 0.28;
        h.jumpY = (1 - dive) * 2.6;
        h.rollZ = h.facing * dive * Math.PI * 2;
      }
      if (h.stateTimer >= h.stateDuration) {
        h.state = 'idle';
        h.jumpY = 0;
        h.rollZ = 0;
      }
    } else if (h.state === 'skill4') {
      // Soar up -> mid-air spin -> thunderous meteor slam
      if (p < 0.58) {
        const rise = Math.sin((p / 0.58) * Math.PI * 0.5);
        h.jumpY = rise * 4.2;
        h.rollZ = h.facing * p * 14.0;
        h.squashX = 0.92;
        h.squashY = 1.12;
      } else if (p < 0.78) {
        const drop = (p - 0.58) / 0.2;
        h.jumpY = (1 - drop * drop) * 4.2;
        h.rollZ = h.facing * 12.0;
        h.squashX = 0.85;
        h.squashY = 1.25;
      } else {
        h.jumpY = 0;
        h.rollZ = 0;
        h.squashX = 1.28;
        h.squashY = 0.74;
      }
      if (h.stateTimer >= h.stateDuration) {
        h.state = 'idle';
        h.jumpY = 0;
        h.rollZ = 0;
      }
    } else if (h.state === 'hurt') {
      h.rollZ = -h.facing * 0.28 * (1 - p);
      if (h.stateTimer >= h.stateDuration) {
        h.state = 'idle';
        h.rollZ = 0;
      }
    }
  }

  private aimAtNearestEnemy(camYaw: number, maxRange = 9.0): void {
    const target = this.findNearestEnemy(this.hero.x, this.hero.z, maxRange);
    if (!target) return;
    const dx = target.x - this.hero.x;
    const dz = target.z - this.hero.z;
    const dist = Math.hypot(dx, dz);
    if (dist > 0.1) {
      this.hero.dirX = dx / dist;
      this.hero.dirZ = dz / dist;
      const scrX = this.hero.dirX * Math.cos(camYaw) - this.hero.dirZ * Math.sin(camYaw);
      if (Math.abs(scrX) > 0.05) this.hero.facing = scrX >= 0 ? 1 : -1;
    }
  }

  private startComboAttack(camYaw: number): void {
    const h = this.hero;
    this.aimAtNearestEnemy(camYaw, 7.5);
    const step = h.comboStep;
    h.state = 'attack';
    h.stateTimer = 0;
    h.stateDuration = step === 3 ? 0.30 : 0.21;
    h.comboResetTimer = 0.75;
    h.comboStep = (step % 3) + 1;

    this.sound.playSlash(step);

    const aimAng = Math.atan2(h.dirZ, h.dirX);
    const rad = step === 3 ? 3.55 : step === 2 ? 2.85 : 2.55;
    const sweep = step === 3 ? Math.PI * 1.92 : Math.PI * 1.05;
    const startAng = step === 3 ? aimAng : aimAng - sweep * 0.5;
    const tiltX = step === 1 ? 0.32 : step === 2 ? -0.34 : 0.12;
    const tiltZ = step === 1 ? -0.22 : step === 2 ? 0.24 : -0.14;

    this.slashes.push({
      cx: h.x + h.dirX * (step === 3 ? 0.3 : 0.85),
      cy: h.y + 1.08,
      cz: h.z + h.dirZ * (step === 3 ? 0.3 : 0.85),
      radius: rad,
      width: step === 3 ? 1.15 : 0.82,
      startAng,
      sweepAng: sweep,
      tiltX,
      tiltZ,
      innerHex: step === 3 ? 0xfff3a6 : 0x76f6ff,
      outerHex: step === 2 ? 0xffa6d8 : 0x22d3ee,
      age: 0,
      duration: step === 3 ? 0.28 : 0.18,
    });

    if (step === 3) {
      this.rings.push({
        x: h.x,
        z: h.z,
        r0: 0.7,
        r1: 4.1,
        width: 0.55,
        hex: 0x67e8f9,
        age: 0,
        duration: 0.32,
      });
      this.world.addTransientLight(h.x, h.y + 1.2, h.z, 10, [0.38, 0.92, 1.0], 0.9);
    }

    // Immediate melee hit evaluation
    const reach = step === 3 ? 3.85 : 3.05;
    let hitAny = false;
    for (const m of this.monsters) {
      if (!m.alive) continue;
      const dx = m.x - h.x;
      const dz = m.z - h.z;
      const dist = Math.hypot(dx, dz);
      const extra = m.kind === 'boss' ? 1.15 : 0.45;
      if (dist > reach + extra) continue;
      if (step < 3 && dist > 0.6) {
        const dot = (dx * h.dirX + dz * h.dirZ) / dist;
        if (dot < -0.15) continue;
      }
      hitAny = true;
      const mult = step === 1 ? 1.0 : step === 2 ? 1.22 : 1.72;
      const kx = dist > 0.05 ? dx / dist : h.dirX;
      const kz = dist > 0.05 ? dz / dist : h.dirZ;
      this.damageMonster(
        m,
        h.atk * mult,
        step === 3,
        kx,
        kz,
        step === 3 ? 5.6 : 2.6,
        step === 3 ? 3.6 : 0,
        step === 3 ? 0.072 : 0.042,
      );
      this.emitSparkBurst(m.x, m.y + 0.9, m.z, step === 3 ? 18 : 9, 0x76f6ff, 0xffc6e5);
    }
    if (hitAny && step === 3) {
      this.events.onCameraImpulse(0.18, 1.2);
    }
  }

  private startDodge(camYaw: number): void {
    const h = this.hero;
    if (Math.hypot(h.dirX, h.dirZ) < 0.1) {
      this.aimAtNearestEnemy(camYaw, 10);
    }
    h.state = 'dodge';
    h.stateTimer = 0;
    h.stateDuration = 0.24;
    h.dodgeCd = h.dodgeMaxCd;
    h.invulnTimer = 0.3;
    this.dashTrailAccum = 0.05;
    this.sound.playDodge();

    this.rings.push({
      x: h.x,
      z: h.z,
      r0: 0.4,
      r1: 2.3,
      width: 0.35,
      hex: 0xbae6fd,
      age: 0,
      duration: 0.28,
    });
  }

  private startSkill(id: SkillId, camYaw: number): void {
    const h = this.hero;
    this.aimAtNearestEnemy(camYaw, 14);
    h.skillCds[id] = h.skillMaxCds[id];

    if (id === 1) {
      h.state = 'skill1';
      h.stateTimer = 0;
      h.stateDuration = 0.24;
      h.invulnTimer = 0.3;
      this.skill1HitIds.clear();
      this.skill1DirX = h.dirX;
      this.skill1DirZ = h.dirZ;
      this.skill1TrailAccum = 0.04;
      this.sound.playSkill1Dash();
      this.rings.push({ x: h.x, z: h.z, r0: 0.5, r1: 3.1, width: 0.5, hex: 0x76f6ff, age: 0, duration: 0.35 });
    } else if (id === 2) {
      h.state = 'skill2';
      h.stateTimer = 0;
      h.stateDuration = 0.28;
      this.sound.playSkill2Charge();
      this.orbs.push({
        x: h.x + h.dirX * 1.1,
        y: h.y + 1.35,
        z: h.z + h.dirZ * 1.1,
        vx: h.dirX * 16.5,
        vz: h.dirZ * 16.5,
        age: 0,
        detonated: false,
        stormTimer: 0,
        tickTimer: 0,
      });
    } else if (id === 3) {
      h.state = 'skill3';
      h.stateTimer = 0;
      h.stateDuration = 0.72;
      h.invulnTimer = 0.76;
      const target = this.findNearestEnemy(h.x, h.z, 12);
      const cx = target ? target.x : h.x + h.dirX * 3.5;
      const cz = target ? target.z : h.z + h.dirZ * 3.5;
      const cy = getWalkableHeight(cx, cz);
      this.sound.playSkill3Cast();
      this.cloneStages.push({ cx, cy, cz, timer: 0, step: 0, finished: false });
    } else if (id === 4) {
      h.state = 'skill4';
      h.stateTimer = 0;
      h.stateDuration = 0.92;
      h.invulnTimer = 1.05;
      const target = this.findNearestEnemy(h.x, h.z, 12);
      const cx = target ? target.x : h.x + h.dirX * 2.5;
      const cz = target ? target.z : h.z + h.dirZ * 2.5;
      this.sound.playSkill4Vortex();
      this.vortexes.push({ cx, cz, timer: 0, tickIdx: 0, slammed: false });
    }
  }

  private updateSkillTimelines(dt: number): void {
    const h = this.hero;

    // 1. Afterimage Ghosts
    for (let i = this.ghosts.length - 1; i >= 0; i--) {
      this.ghosts[i].age += dt;
      if (this.ghosts[i].age >= this.ghosts[i].duration) {
        this.ghosts.splice(i, 1);
      }
    }

    // 2. Active Slash Arcs
    for (let i = this.slashes.length - 1; i >= 0; i--) {
      this.slashes[i].age += dt;
      if (this.slashes[i].age >= this.slashes[i].duration) {
        this.slashes.splice(i, 1);
      }
    }

    // 3. Expanding Terrain Rings
    for (let i = this.rings.length - 1; i >= 0; i--) {
      this.rings[i].age += dt;
      if (this.rings[i].age >= this.rings[i].duration) {
        this.rings.splice(i, 1);
      }
    }

    // 4. Rising Light Pillars
    for (let i = this.pillars.length - 1; i >= 0; i--) {
      this.pillars[i].age += dt;
      if (this.pillars[i].age >= this.pillars[i].duration) {
        this.pillars.splice(i, 1);
      }
    }

    // 5. Skill 2: Rasengan Orbs + Expanding Wind Storm
    for (let i = this.orbs.length - 1; i >= 0; i--) {
      const o = this.orbs[i];
      o.age += dt;
      if (!o.detonated) {
        o.x += o.vx * dt;
        o.z += o.vz * dt;
        o.y = getWalkableHeight(o.x, o.z) + 1.25;
        this.world.addTransientLight(o.x, o.y + 0.4, o.z, 11, [0.35, 0.92, 1.0], 1.1);
        this.world.glows.put(o.x, o.y, o.z, 1.1 + o.age * 1.4, 0x6ef6ff, 0.92, 1, 1);
        this.world.glows.put(o.x, o.y, o.z, 1.9 + o.age * 1.8, 0xffa6d8, 0.45, 1, 0);

        const hit = this.monsters.some(
          (m) => m.alive && Math.hypot(m.x - o.x, m.z - o.z) <= (m.kind === 'boss' ? 2.4 : 1.5),
        );
        if (hit || o.age >= 0.55) {
          o.detonated = true;
          o.stormTimer = 0.95;
          o.tickTimer = 0.24;
          this.sound.playSkill2Detonate();
          this.events.onCameraImpulse(0.24, 1.8);
          this.rings.push({ x: o.x, z: o.z, r0: 0.6, r1: 5.2, width: 0.8, hex: 0x67f2ff, age: 0, duration: 0.46 });
          this.rings.push({ x: o.x, z: o.z, r0: 0.5, r1: 4.5, width: 0.6, hex: 0xffb3dc, age: 0, duration: 0.55 });
          this.emitSparkBurst(o.x, o.y, o.z, 55, 0x67f2ff, 0xffb3dc);

          for (const m of this.monsters) {
            if (!m.alive) continue;
            const dx = m.x - o.x;
            const dz = m.z - o.z;
            const dist = Math.hypot(dx, dz);
            if (dist <= 5.0) {
              this.damageMonster(
                m,
                h.atk * 2.65,
                true,
                dist > 0.05 ? dx / dist : 0,
                dist > 0.05 ? dz / dist : 1,
                4.2,
                5.4,
                0.068,
              );
            }
          }
        }
      } else {
        o.stormTimer -= dt;
        o.tickTimer -= dt;
        this.world.addTransientLight(o.x, o.y + 0.8, o.z, 15, [0.42, 0.92, 1.0], 1.25 * (o.stormTimer / 0.95));
        if (Math.random() < 0.85) {
          const ang = Math.random() * Math.PI * 2;
          const rad = Math.random() * 4.2;
          this.world.glows.put(
            o.x + Math.cos(ang) * rad,
            o.y - 0.5 + Math.random() * 3.4,
            o.z + Math.sin(ang) * rad,
            0.38,
            Math.random() < 0.5 ? 0x6ef6ff : 0xffb8e0,
            0.88,
            1,
            1,
          );
        }
        if (o.tickTimer <= 0 && o.stormTimer > 0.05) {
          o.tickTimer = 0.25;
          for (const m of this.monsters) {
            if (!m.alive) continue;
            const dx = o.x - m.x;
            const dz = o.z - m.z;
            const dist = Math.hypot(dx, dz);
            if (dist <= 5.2) {
              this.damageMonster(m, h.atk * 0.72, false, dx / (dist || 1), dz / (dist || 1), 2.4, 2.8, 0);
            }
          }
        }
        if (o.stormTimer <= 0) this.orbs.splice(i, 1);
      }
    }

    // 6. Skill 3: Mirror Clones Cross-Slash Sequence
    for (let i = this.cloneStages.length - 1; i >= 0; i--) {
      const s = this.cloneStages[i];
      s.timer += dt;
      while (s.step < 6 && s.timer >= s.step * 0.088) {
        const idx = s.step++;
        const ang = idx * 1.08 + 0.4;
        const gx = s.cx + Math.cos(ang) * 2.1;
        const gz = s.cz + Math.sin(ang) * 2.1;
        const gy = getWalkableHeight(gx, gz);
        this.ghosts.push({
          x: gx,
          y: gy,
          z: gz,
          facing: Math.cos(ang) > 0 ? -1 : 1,
          rollZ: (idx % 2 === 0 ? 1 : -1) * 0.28,
          scaleX: 1.05,
          scaleY: 1.02,
          age: 0,
          duration: 0.26,
          tint: [0.46, 0.94, 1.0],
        });
        this.slashes.push({
          cx: s.cx,
          cy: gy + 1.05,
          cz: s.cz,
          radius: 3.1,
          width: 0.85,
          startAng: ang,
          sweepAng: Math.PI * 1.25,
          tiltX: (idx % 2 === 0 ? 1 : -1) * 0.45,
          tiltZ: (idx % 3 === 0 ? -1 : 1) * 0.35,
          innerHex: 0x7df9ff,
          outerHex: idx % 2 === 0 ? 0xffb3dc : 0x38bdf8,
          age: 0,
          duration: 0.2,
        });
        this.world.addTransientLight(s.cx, gy + 1.2, s.cz, 12, [0.4, 0.92, 1.0], 1.15);

        for (const m of this.monsters) {
          if (!m.alive) continue;
          if (Math.hypot(m.x - s.cx, m.z - s.cz) <= 4.3) {
            this.damageMonster(m, h.atk * 0.56, idx % 2 === 1, 0, 0, 0.8, 1.5, 0);
            this.emitSparkBurst(m.x, m.y + 0.9, m.z, 7, 0x7df9ff, 0xffffff);
          }
        }
      }

      if (!s.finished && s.timer >= 0.56) {
        s.finished = true;
        const finRes = resolveWalkableMove(h.x, h.z, s.cx, s.cz, 0.45);
        h.x = finRes.x;
        h.z = finRes.z;
        h.y = finRes.y;
        this.sound.playSkill1Ding();
        this.events.onCameraImpulse(0.22, 1.5);
        this.rings.push({ x: s.cx, z: s.cz, r0: 0.6, r1: 4.5, width: 0.72, hex: 0x76f6ff, age: 0, duration: 0.38 });
        this.emitSparkBurst(s.cx, h.y + 1.0, s.cz, 34, 0x76f6ff, 0xffd78c);
        for (const m of this.monsters) {
          if (!m.alive) continue;
          const dx = m.x - s.cx;
          const dz = m.z - s.cz;
          const dist = Math.hypot(dx, dz);
          if (dist <= 4.6) {
            this.damageMonster(m, h.atk * 2.35, true, dx / (dist || 1), dz / (dist || 1), 6.5, 5.2, 0.075);
          }
        }
        this.cloneStages.splice(i, 1);
      }
    }

    // 7. Skill 4: Galaxy Vortex Suction -> Slow-Mo -> 14m Heaven-Piercing Light Pillar
    for (let i = this.vortexes.length - 1; i >= 0; i--) {
      const v = this.vortexes[i];
      v.timer += dt;
      const vxY = getWalkableHeight(v.cx, v.cz);
      this.world.addTransientLight(v.cx, vxY + 1.6, v.cz, 19, [0.42, 0.88, 1.0], 1.45);

      if (v.timer < 0.68) {
        if (v.timer >= 0.48 && this.slowMoTimer <= 0) {
          this.slowMoTimer = 0.2;
        }
        if (v.timer >= v.tickIdx * 0.14) {
          v.tickIdx++;
          for (const m of this.monsters) {
            if (!m.alive) continue;
            const dx = v.cx - m.x;
            const dz = v.cz - m.z;
            const dist = Math.hypot(dx, dz);
            if (dist <= 7.8) {
              const pull = dist > 0.6 ? 2.5 : 0;
              this.damageMonster(m, h.atk * 0.52, false, dx / (dist || 1), dz / (dist || 1), pull, 2.2, 0);
            }
          }
        }
      } else if (!v.slammed) {
        v.slammed = true;
        const slamRes = resolveWalkableMove(h.x, h.z, v.cx, v.cz, 0.45);
        h.x = slamRes.x;
        h.z = slamRes.z;
        h.y = slamRes.y;

        this.sound.playSkill4PillarBoom();
        this.events.onCameraImpulse(0.42, 3.4);
        this.pillars.push({ x: v.cx, y: slamRes.y, z: v.cz, height: 14.5, radius: 1.85, hex: 0x62f0ff, age: 0, duration: 0.78 });
        this.rings.push({ x: v.cx, z: v.cz, r0: 0.8, r1: 8.2, width: 1.05, hex: 0x67f2ff, age: 0, duration: 0.54 });
        this.rings.push({ x: v.cx, z: v.cz, r0: 0.5, r1: 6.4, width: 0.78, hex: 0xffdf78, age: 0, duration: 0.46 });
        this.emitSparkBurst(v.cx, slamRes.y + 1.2, v.cz, 95, 0x74f5ff, 0xffe485);

        for (const m of this.monsters) {
          if (!m.alive) continue;
          const dx = m.x - v.cx;
          const dz = m.z - v.cz;
          const dist = Math.hypot(dx, dz);
          if (dist <= 8.0) {
            this.damageMonster(
              m,
              h.atk * 4.35,
              true,
              dist > 0.05 ? dx / dist : 0,
              dist > 0.05 ? dz / dist : -1,
              7.8,
              7.4,
              0.095,
            );
          }
        }
        this.vortexes.splice(i, 1);
      }
    }
  }

  private updateMonsters(dt: number): void {
    const h = this.hero;

    // 1. Update Boss Lightning Telegraphs
    for (let i = this.lightningZones.length - 1; i >= 0; i--) {
      const lz = this.lightningZones[i];
      lz.elapsed += dt;
      if (!lz.struck && lz.elapsed >= lz.delay) {
        lz.struck = true;
        this.sound.playLightningStrike();
        const ly = getWalkableHeight(lz.x, lz.z);
        this.pillars.push({ x: lz.x, y: ly, z: lz.z, height: 15, radius: 1.0, hex: 0xc084fc, age: 0, duration: 0.34 });
        this.rings.push({ x: lz.x, z: lz.z, r0: 0.4, r1: lz.radius * 1.15, width: 0.45, hex: 0xfef08a, age: 0, duration: 0.28 });
        this.emitSparkBurst(lz.x, ly + 0.8, lz.z, 26, 0xd8b4fe, 0xfef08a);
        this.world.addTransientLight(lz.x, ly + 1.5, lz.z, 12, [0.78, 0.52, 1.0], 1.5);

        if (h.invulnTimer <= 0 && Math.hypot(h.x - lz.x, h.z - lz.z) <= lz.radius) {
          this.damageHero(34);
        }
      }
      if (lz.elapsed >= lz.delay + 0.35) {
        this.lightningZones.splice(i, 1);
      }
    }

    // 2. Update Boss Dash Lanes
    for (let i = this.chargeLanes.length - 1; i >= 0; i--) {
      const cl = this.chargeLanes[i];
      cl.elapsed += dt;
      const boss = this.monsters.find((m) => m.kind === 'boss' && m.alive);
      if (!boss) {
        this.chargeLanes.splice(i, 1);
        continue;
      }
      if (!cl.charging) {
        if (cl.elapsed >= cl.warnDuration) {
          cl.charging = true;
          cl.chargeProgress = 0;
        }
      } else {
        const dashStep = 17.5 * dt;
        cl.chargeProgress += dashStep;
        const res = resolveWalkableMove(boss.x, boss.z, boss.x + cl.dx * dashStep, boss.z + cl.dz * dashStep, 1.1);
        boss.x = res.x;
        boss.z = res.z;
        boss.y = res.y;
        this.world.glows.put(boss.x, boss.y + 0.8, boss.z, 0.9, 0xd8b4fe, 0.85, 1, 1);

        if (!cl.hitHero && h.invulnTimer <= 0 && Math.hypot(h.x - boss.x, h.z - boss.z) <= 2.3) {
          cl.hitHero = true;
          this.damageHero(30);
        }
        if (cl.chargeProgress >= cl.length) {
          this.chargeLanes.splice(i, 1);
        }
      }
    }

    // 3. Individual Monster AI, Physics, Knockback & Respawns
    for (const m of this.monsters) {
      if (!m.alive) {
        m.respawnTimer -= dt;
        if (m.respawnTimer <= 0) {
          m.alive = true;
          m.hp = m.maxHp;
          m.phase2 = false;
          m.x = m.spawnX;
          m.z = m.spawnZ;
          m.y = getWalkableHeight(m.x, m.z);
          m.vx = 0;
          m.vz = 0;
          m.jumpY = 0;
          m.vy = 0;
          this.emitSparkBurst(m.x, m.y + 0.8, m.z, 12, 0xffbcd9, 0xffffff);
        }
        continue;
      }

      m.hitFlash = Math.max(0, m.hitFlash - dt * 5.0);
      m.attackCd = Math.max(0, m.attackCd - dt);
      m.specialCd = Math.max(0, m.specialCd - dt);
      m.dashCd = Math.max(0, m.dashCd - dt);

      // Gravity + knockback decay
      if (m.jumpY > 0 || m.vy !== 0) {
        m.jumpY += m.vy * dt;
        m.vy -= 22.0 * dt;
        if (m.jumpY <= 0) {
          m.jumpY = 0;
          m.vy = 0;
        }
      }
      if (Math.hypot(m.vx, m.vz) > 0.05) {
        const kr = resolveWalkableMove(m.x, m.z, m.x + m.vx * dt, m.z + m.vz * dt, m.kind === 'boss' ? 1.0 : 0.45);
        m.x = kr.x;
        m.z = kr.z;
        m.y = kr.y;
        const damp = Math.exp(-dt * 8.5);
        m.vx *= damp;
        m.vz *= damp;
      }

      const dx = h.x - m.x;
      const dz = h.z - m.z;
      const dist = Math.hypot(dx, dz);

      if (m.kind === 'slime') {
        if (dist < 11.5 && dist > 1.35) {
          const speed = 2.6;
          const nx = dx / dist;
          const nz = dz / dist;
          // Mild separation from neighbors
          let sepX = 0;
          let sepZ = 0;
          for (const o of this.monsters) {
            if (o === m || !o.alive) continue;
            const sdx = m.x - o.x;
            const sdz = m.z - o.z;
            const sd = Math.hypot(sdx, sdz);
            if (sd > 0.01 && sd < 1.35) {
              sepX += (sdx / sd) * (1.35 - sd);
              sepZ += (sdz / sd) * (1.35 - sd);
            }
          }
          const rx = m.x + (nx * speed + sepX * 3.0) * dt;
          const rz = m.z + (nz * speed + sepZ * 3.0) * dt;
          const res = resolveWalkableMove(m.x, m.z, rx, rz, 0.42);
          m.x = res.x;
          m.z = res.z;
          m.y = res.y;
          m.facing = nx >= 0 ? 1 : -1;
        }
        if (dist <= 1.55 && m.attackCd <= 0 && h.invulnTimer <= 0) {
          m.attackCd = 1.45;
          this.damageHero(14);
        }
        m.hopPhase += dt * (dist < 11.5 ? 5.2 : 2.8);
        const hop = Math.max(0, Math.sin(m.hopPhase));
        if (m.jumpY === 0) m.jumpY = hop * (dist < 11.5 ? 0.25 : 0.14);
        m.squashX = 1 + (0.5 - hop) * 0.14;
        m.squashY = 1 - (0.5 - hop) * 0.14;
      } else {
        // Giant Thunder Sheep King Boss
        if (!m.phase2 && m.hp <= m.maxHp * 0.5) {
          m.phase2 = true;
          this.sound.playBossWarn();
          this.overlay.spawnDamage(m.x, m.y + 3.8, m.z, 0, { label: '雷雲狂暴!!', color: '#e879f9' });
        }

        if (dist < 19.0) {
          if (dist > 2.6 && this.chargeLanes.length === 0) {
            const speed = m.phase2 ? 3.5 : 2.75;
            const res = resolveWalkableMove(
              m.x,
              m.z,
              m.x + (dx / dist) * speed * dt,
              m.z + (dz / dist) * speed * dt,
              1.05,
            );
            m.x = res.x;
            m.z = res.z;
            m.y = res.y;
            m.facing = dx >= 0 ? 1 : -1;
          }

          if (m.specialCd <= 0) {
            m.specialCd = m.phase2 ? 4.2 : 5.4;
            this.sound.playBossWarn();
            const count = m.phase2 ? 5 : 3;
            for (let k = 0; k < count; k++) {
              const ang = (k / count) * Math.PI * 2 + Math.random() * 0.4;
              const rad = k === 0 ? 0.4 : 2.2 + Math.random() * 2.5;
              this.lightningZones.push({
                x: Math.max(-31, Math.min(31, h.x + Math.cos(ang) * rad)),
                z: Math.max(-31, Math.min(31, h.z + Math.sin(ang) * rad)),
                radius: 2.35,
                elapsed: 0,
                delay: 1.15,
                struck: false,
              });
            }
          } else if (m.dashCd <= 0 && dist < 13.0) {
            m.dashCd = m.phase2 ? 5.6 : 7.4;
            this.sound.playBossWarn();
            this.chargeLanes.push({
              x0: m.x,
              z0: m.z,
              dx: dx / (dist || 1),
              dz: dz / (dist || 1),
              length: 9.5,
              elapsed: 0,
              warnDuration: 0.95,
              charging: false,
              chargeProgress: 0,
              hitHero: false,
            });
          } else if (dist <= 2.7 && m.attackCd <= 0 && h.invulnTimer <= 0) {
            m.attackCd = 1.6;
            this.damageHero(24);
          }
        }
        m.hopPhase += dt * 2.4;
        const bob = Math.max(0, Math.sin(m.hopPhase));
        if (m.jumpY === 0) m.jumpY = bob * 0.1;
        m.squashX = 1 + (0.5 - bob) * 0.06;
        m.squashY = 1 - (0.5 - bob) * 0.06;
      }
    }
  }

  private damageHero(amount: number): void {
    const h = this.hero;
    if (h.invulnTimer > 0) return;
    h.hp = Math.max(1, h.hp - amount);
    h.invulnTimer = 0.55;
    h.hitFlash = 0.9;
    if (h.state === 'idle' || h.state === 'run') {
      h.state = 'hurt';
      h.stateTimer = 0;
      h.stateDuration = 0.18;
    }
    this.events.onCameraImpulse(0.16, 0.8);
    this.overlay.spawnDamage(h.x, h.y + 2.3, h.z, amount, { color: '#fb7185' });
  }

  private damageMonster(
    m: MonsterUnit,
    rawDmg: number,
    heavy: boolean,
    kx: number,
    kz: number,
    kbStrength: number,
    liftY: number,
    hitstopSec: number,
  ): void {
    if (!m.alive) return;
    const isCrit = heavy || Math.random() < 0.24;
    const finalDmg = Math.round(rawDmg * (isCrit ? 1.48 : 0.94 + Math.random() * 0.14));
    m.hp -= finalDmg;
    m.hitFlash = 1.0;

    const kbResist = m.kind === 'boss' ? 0.25 : 1.0;
    m.vx += kx * kbStrength * kbResist;
    m.vz += kz * kbStrength * kbResist;
    if (liftY > 0 && m.kind !== 'boss') {
      m.vy = Math.max(m.vy, liftY);
    }

    const h = this.hero;
    h.combo++;
    h.comboExpire = 3.2;

    if (hitstopSec > 0) {
      this.hitstopTimer = Math.max(this.hitstopTimer, hitstopSec);
    }
    this.sound.playHit(heavy, isCrit);
    this.overlay.spawnDamage(m.x, m.y + m.jumpY + (m.kind === 'boss' ? 3.2 : 1.45), m.z, finalDmg, {
      crit: isCrit,
    });

    if (m.hp <= 0) {
      m.alive = false;
      m.hp = 0;
      m.respawnTimer = m.kind === 'boss' ? 10.0 : 4.5;
      h.kills++;
      this.grantExp(m.kind === 'boss' ? 280 : 38);
      this.emitSparkBurst(m.x, m.y + 1.1, m.z, m.kind === 'boss' ? 60 : 20, 0xffd78c, 0xffb3dc);
      if (m.kind === 'boss') {
        this.sound.playLevelUp();
        this.pillars.push({ x: m.x, y: m.y, z: m.z, height: 13, radius: 1.8, hex: 0xffdf78, age: 0, duration: 0.9 });
        this.overlay.spawnDamage(m.x, m.y + 3.6, m.z, 0, { label: '討伐羊王成功!', color: '#fde047' });
      }
    }
  }

  private grantExp(exp: number): void {
    const h = this.hero;
    h.exp += exp;
    let leveled = false;
    while (h.exp >= h.expToNext) {
      h.exp -= h.expToNext;
      h.level++;
      h.expToNext = Math.round(h.expToNext * 1.28);
      h.maxHp += 55;
      h.hp = h.maxHp;
      h.atk += 9;
      leveled = true;
    }
    if (leveled) {
      this.sound.playLevelUp();
      this.pillars.push({ x: h.x, y: h.y, z: h.z, height: 10.5, radius: 1.25, hex: 0xffe474, age: 0, duration: 0.72 });
      this.rings.push({ x: h.x, z: h.z, r0: 0.5, r1: 5.5, width: 0.7, hex: 0xffe474, age: 0, duration: 0.5 });
      this.overlay.spawnDamage(h.x, h.y + 3.65, h.z, 0, { label: `LEVEL UP! Lv.${h.level}`, color: '#fde047' });
      this.emitSparkBurst(h.x, h.y + 1.4, h.z, 36, 0xffe474, 0x76f6ff);
    }
  }

  private spawnAfterimage(tint: [number, number, number], duration: number): void {
    const h = this.hero;
    this.ghosts.push({
      x: h.x,
      y: h.y + h.jumpY,
      z: h.z,
      facing: h.facing,
      rollZ: h.rollZ,
      scaleX: h.squashX,
      scaleY: h.squashY,
      age: 0,
      duration,
      tint,
    });
  }

  private emitSparkBurst(x: number, y: number, z: number, count: number, hexA: number, hexB: number): void {
    for (let i = 0; i < count; i++) {
      const a = Math.random() * Math.PI * 2;
      const r = 0.2 + Math.random() * 1.4;
      const h = (Math.random() - 0.15) * 2.1;
      this.world.glows.put(
        x + Math.cos(a) * r,
        y + h,
        z + Math.sin(a) * r,
        0.24 + Math.random() * 0.28,
        i % 2 === 0 ? hexA : hexB,
        0.92,
        1,
        1,
      );
    }
  }

  private findNearestEnemy(px: number, pz: number, maxRange: number): MonsterUnit | null {
    let best: MonsterUnit | null = null;
    let bestD = maxRange;
    for (const m of this.monsters) {
      if (!m.alive) continue;
      const d = Math.hypot(m.x - px, m.z - pz);
      if (d < bestD) {
        bestD = d;
        best = m;
      }
    }
    return best;
  }

  private syncTransforms(camYaw: number, camPitch: number, _dt: number): void {
    const d = this.dummy;
    const tiltBack = -camPitch * 0.72;
    let shadowCount = 0;

    const putShadow = (sx: number, sy: number, sz: number, jumpY: number, rad: number, alpha = 1) => {
      if (shadowCount >= 32) return;
      const shrink = Math.max(0.35, 1 - jumpY * 0.14);
      d.position.set(sx, sy + 0.04, sz);
      d.rotation.set(0, 0, 0);
      d.scale.set(rad * shrink, 1, rad * 0.8 * shrink * alpha);
      d.updateMatrix();
      this.shadowMesh.setMatrixAt(shadowCount++, d.matrix);
    };

    // 1. Hero & Afterimages / Clones
    const h = this.hero;
    const heroW = 2.15;
    const heroH = 2.45;
    const heroVisible = !(h.state === 'skill3' && h.stateTimer < h.stateDuration * 0.7);
    let heroCount = 0;

    if (heroVisible) {
      this.euler.set(tiltBack, camYaw, h.rollZ, 'YXZ');
      d.quaternion.setFromEuler(this.euler);
      d.position.set(h.x, h.y + h.jumpY, h.z);
      d.scale.set(heroW * h.squashX, heroH * h.squashY, 1);
      d.updateMatrix();
      this.heroMesh.setMatrixAt(0, d.matrix);
      // hero.png naturalFacing = -1
      this.heroAttrs.dataAttr.setXYZW(0, -h.facing, h.hitFlash, 1.0, h.state.startsWith('skill') ? 0.55 : 0);
      this.heroAttrs.tintAttr.setXYZ(0, 1, 1, 1);
      putShadow(h.x, h.y, h.z, h.jumpY, 1.85);
      heroCount = 1;
    }

    for (const g of this.ghosts) {
      if (heroCount >= 16) break;
      const a = 1 - g.age / g.duration;
      this.euler.set(tiltBack, camYaw, g.rollZ, 'YXZ');
      d.quaternion.setFromEuler(this.euler);
      d.position.set(g.x, g.y, g.z);
      d.scale.set(heroW * g.scaleX, heroH * g.scaleY, 1);
      d.updateMatrix();
      this.heroMesh.setMatrixAt(heroCount, d.matrix);
      this.heroAttrs.dataAttr.setXYZW(heroCount, -g.facing, 0, a * 0.72, 0.9);
      this.heroAttrs.tintAttr.setXYZ(heroCount, g.tint[0], g.tint[1], g.tint[2]);
      heroCount++;
    }
    this.heroMesh.count = heroCount;
    this.heroMesh.instanceMatrix.needsUpdate = true;
    this.heroAttrs.dataAttr.needsUpdate = true;
    this.heroAttrs.tintAttr.needsUpdate = true;

    // 2. Hero Attached 3D Cyan Energy Blade
    this.bladeMesh.visible = heroVisible;
    if (heroVisible) {
      const bladeSwing =
        h.state === 'attack'
          ? (h.comboStep === 1 ? -1.4 : 1.4) * Math.sin((h.stateTimer / h.stateDuration) * Math.PI)
          : Math.sin(this.elapsed * 3.2) * 0.1;
      const camRightX = Math.cos(camYaw);
      const camRightZ = -Math.sin(camYaw);
      const handOff = h.facing * 0.62;
      this.bladeMesh.position.set(
        h.x + camRightX * handOff,
        h.y + h.jumpY + 0.92,
        h.z + camRightZ * handOff,
      );
      this.bladeMesh.rotation.set(
        tiltBack * 0.7,
        camYaw,
        h.rollZ - h.facing * (0.48 + bladeSwing),
        'YXZ',
      );
      const bScale = h.state === 'attack' || h.state.startsWith('skill') ? 1.25 : 0.95;
      this.bladeMesh.scale.setScalar(bScale);
    }

    // 3. 12 Pink Slimes & 1 Giant Boss
    let slimeCount = 0;
    let bossCount = 0;
    for (const m of this.monsters) {
      if (!m.alive) continue;
      if (m.kind === 'slime') {
        this.euler.set(tiltBack, camYaw, 0, 'YXZ');
        d.quaternion.setFromEuler(this.euler);
        d.position.set(m.x, m.y + m.jumpY, m.z);
        d.scale.set(1.38 * m.squashX, 1.26 * m.squashY, 1);
        d.updateMatrix();
        this.slimeMesh.setMatrixAt(slimeCount, d.matrix);
        this.slimeAttrs.dataAttr.setXYZW(slimeCount, m.facing, m.hitFlash, 1.0, 0);
        this.slimeAttrs.tintAttr.setXYZ(slimeCount, 1, 1, 1);
        putShadow(m.x, m.y, m.z, m.jumpY, 1.35);
        slimeCount++;
      } else {
        this.euler.set(tiltBack, camYaw, 0, 'YXZ');
        d.quaternion.setFromEuler(this.euler);
        d.position.set(m.x, m.y + m.jumpY, m.z);
        d.scale.set(3.5 * m.squashX, 3.55 * m.squashY, 1);
        d.updateMatrix();
        this.bossMesh.setMatrixAt(bossCount, d.matrix);
        // thunder_sheep_king.png naturalFacing = -1
        this.bossAttrs.dataAttr.setXYZW(bossCount, -m.facing, m.hitFlash, 1.0, m.phase2 ? 0.35 : 0);
        if (m.phase2) {
          this.bossAttrs.tintAttr.setXYZ(bossCount, 1.05, 0.78, 1.15);
        } else {
          this.bossAttrs.tintAttr.setXYZ(bossCount, 1, 1, 1);
        }
        putShadow(m.x, m.y, m.z, m.jumpY, 3.4);
        bossCount++;
      }
    }
    this.slimeMesh.count = slimeCount;
    this.slimeMesh.instanceMatrix.needsUpdate = true;
    this.slimeAttrs.dataAttr.needsUpdate = true;
    this.slimeAttrs.tintAttr.needsUpdate = true;

    this.bossMesh.count = bossCount;
    this.bossMesh.instanceMatrix.needsUpdate = true;
    this.bossAttrs.dataAttr.needsUpdate = true;
    this.bossAttrs.tintAttr.needsUpdate = true;

    this.shadowMesh.count = shadowCount;
    this.shadowMesh.instanceMatrix.needsUpdate = true;
    void this.scaleVec;
  }

  private renderVfxStreams(_dt: number, camYaw: number): void {
    const camPos = this.world.scene.getObjectByName('PastelSkyDome')?.position ?? this.posVec.set(0, 12, 22);
    void camYaw;

    // 1. 3D Crescent Slashes
    for (const s of this.slashes) {
      const k = s.age / s.duration;
      const a = 1 - k * k;
      this.addStream.slashArc3D(
        s.cx,
        s.cy,
        s.cz,
        s.radius + k * 0.35,
        s.width * (1 - k * 0.35),
        s.startAng,
        s.sweepAng,
        s.tiltX,
        s.tiltZ,
        s.innerHex,
        s.outerHex,
        a,
      );
    }

    // 2. Skill 1 Corkscrew Helix Trail
    if (this.hero.state === 'skill1' && this.hero.stateTimer >= this.hero.stateDuration * 0.2) {
      const h = this.hero;
      const backX = h.x - this.skill1DirX * 4.2;
      const backZ = h.z - this.skill1DirZ * 4.2;
      const backY = getWalkableHeight(backX, backZ) + 0.9;
      this.addStream.helix3D(
        [backX, backY, backZ],
        [h.x, h.y + 1.0, h.z],
        0.55,
        0.2,
        2.2,
        0.22,
        camPos,
        0x67f2ff,
        0.88,
        this.elapsed * 24,
        22,
      );
    }

    // 3. Skill 2 Spinning Storm Helices
    for (const o of this.orbs) {
      if (o.detonated) {
        const k = Math.max(0, o.stormTimer / 0.95);
        for (let arm = 0; arm < 2; arm++) {
          this.addStream.helix3D(
            [o.x, o.y - 0.8, o.z],
            [o.x, o.y + 4.4, o.z],
            0.8,
            4.2,
            1.8,
            0.26 * k,
            camPos,
            arm === 0 ? 0x6ef6ff : 0xffb3dc,
            k * 0.85,
            this.elapsed * 11 + arm * Math.PI,
            24,
          );
        }
      }
    }

    // 4. Skill 4 Giant 7.2m Ground Galaxy Vortex
    for (const v of this.vortexes) {
      const p = Math.min(1, v.timer / 0.68);
      const vy = getWalkableHeight(v.cx, v.cz);
      this.addStream.groundRing3D(v.cx, v.cz, 7.2 * (0.4 + 0.6 * p), 0.52, 0x67f2ff, 0.88, 0.14);
      this.addStream.groundRing3D(v.cx, v.cz, 4.4 * (1 - p * 0.4), 0.42, 0xe879f9, 0.78, 0.12);
      for (let arm = 0; arm < 4; arm++) {
        const startA = this.elapsed * 6.5 + (arm * Math.PI) / 2;
        this.addStream.slashArc3D(
          v.cx,
          vy + 0.35 + arm * 0.18,
          v.cz,
          6.8 * (1 - p * 0.25),
          0.65,
          startA,
          Math.PI * 1.15,
          0.04,
          0.04,
          0x7ef8ff,
          0xc084fc,
          0.82,
          18,
        );
      }
    }

    // 5. Terrain-Conforming Shockwave Rings
    for (const r of this.rings) {
      const k = r.age / r.duration;
      const rad = r.r0 + (r.r1 - r.r0) * (1 - Math.pow(1 - k, 2.5));
      this.addStream.groundRing3D(r.x, r.z, rad, r.width * (1 - k * 0.5), r.hex, (1 - k) * 0.88, 0.1);
    }

    // 6. Heaven-Piercing Light Pillars + Twin Helices + Soft Terrain Flare
    for (const p of this.pillars) {
      const k = p.age / p.duration;
      const alpha = (1 - k * k) * 0.78;
      const w = p.radius * (1 - k * 0.35);
      this.addStream.groundDisc3D(p.x, p.z, w * 2.1, p.hex, alpha * 0.56, 0.07, 24);
      this.addStream.beam3D(
        [p.x, p.y, p.z],
        [p.x, p.y + p.height, p.z],
        w * 1.35,
        w * 0.7,
        camPos,
        p.hex,
        alpha * 0.75,
        0xffffff,
        alpha * 0.25,
      );
      this.addStream.helix3D(
        [p.x, p.y, p.z],
        [p.x, p.y + p.height * 0.92, p.z],
        w * 1.35,
        w * 0.75,
        3.0,
        0.24,
        camPos,
        0xfff29c,
        alpha * 0.85,
        this.elapsed * 14,
        28,
      );
    }

    // 7. AUTO Combat Dotted/Soft Range Indicator
    if (this.autoEnabled) {
      this.addStream.groundRing3D(this.hero.x, this.hero.z, 8.2, 0.18, 0x38bdf8, 0.38, 0.06, 0, Math.PI * 2, 36);
    }

    // 8. Boss Crimson Lightning Warning Circles & Charge Lanes (Normal Blending Stream)
    for (const lz of this.lightningZones) {
      const prog = Math.min(1, lz.elapsed / lz.delay);
      const alpha = lz.struck ? Math.max(0, 1 - (lz.elapsed - lz.delay) / 0.35) : 0.88;
      this.normStream.groundRing3D(lz.x, lz.z, lz.radius, 0.24, 0xf43f5e, alpha, 0.07, 0, Math.PI * 2, 26);
      if (!lz.struck) {
        this.normStream.groundDisc3D(lz.x, lz.z, lz.radius * prog, 0xf43f5e, 0.34, 0.055, 22);
      }
    }

    for (const cl of this.chargeLanes) {
      if (cl.charging) continue;
      const prog = Math.min(1, cl.elapsed / cl.warnDuration);
      const px = -cl.dz * 1.15;
      const pz = cl.dx * 1.15;
      const x1 = cl.x0 + cl.dx * cl.length;
      const z1 = cl.z0 + cl.dz * cl.length;
      const y0 = getWalkableHeight(cl.x0, cl.z0) + 0.08;
      const y1 = getWalkableHeight(x1, z1) + 0.08;
      this.normStream.quad(
        [cl.x0 - px, y0, cl.z0 - pz],
        [cl.x0 + px, y0, cl.z0 + pz],
        [x1 + px, y1, z1 + pz],
        [x1 - px, y1, z1 - pz],
        [0.96, 0.18, 0.34],
        0.24 + 0.22 * prog,
      );
    }

    this.addStream.finish();
    this.normStream.finish();
  }

  public getHudSnapshot(): HudStateSnapshot {
    const h = this.hero;
    const boss = this.monsters.find((m) => m.kind === 'boss' && m.alive);
    const showBoss =
      boss && Math.hypot(boss.x - h.x, boss.z - h.z) <= 22
        ? { name: boss.name, hp: boss.hp, maxHp: boss.maxHp, phase2: boss.phase2 }
        : null;

    return {
      level: h.level,
      exp: h.exp,
      expToNext: h.expToNext,
      hp: Math.round(h.hp),
      maxHp: h.maxHp,
      atk: h.atk,
      kills: h.kills,
      combo: h.combo,
      comboRatio: Math.min(1, h.comboExpire / 3.2),
      autoEnabled: this.autoEnabled,
      cooldowns: {
        1: { remaining: h.skillCds[1], total: h.skillMaxCds[1] },
        2: { remaining: h.skillCds[2], total: h.skillMaxCds[2] },
        3: { remaining: h.skillCds[3], total: h.skillMaxCds[3] },
        4: { remaining: h.skillCds[4], total: h.skillMaxCds[4] },
      },
      dodgeCooldown: { remaining: h.dodgeCd, total: h.dodgeMaxCd },
      boss: showBoss,
    };
  }

  public dispose(): void {
    this.addStream.dispose();
    this.normStream.dispose();
    this.heroMesh.geometry.dispose();
    (this.heroMesh.material as THREE.Material).dispose();
    this.slimeMesh.geometry.dispose();
    (this.slimeMesh.material as THREE.Material).dispose();
    this.bossMesh.geometry.dispose();
    (this.bossMesh.material as THREE.Material).dispose();
    this.shadowMesh.geometry.dispose();
    (this.shadowMesh.material as THREE.Material).dispose();
    this.bladeMesh.geometry.dispose();
    (this.bladeMesh.material as THREE.Material).dispose();
  }
}
