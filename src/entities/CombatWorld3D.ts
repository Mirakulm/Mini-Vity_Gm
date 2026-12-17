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
import {
  ELEMENT_META,
  ELEMENT_ORDER,
  SKILL_ELEMENT_MAP,
  getElementCounterInfo,
  type ElementType,
  type HeroActionKey,
  type HudStateSnapshot,
  type InputSnapshot,
  type SkillId,
} from '../types';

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
  kind: 'mob' | 'boss';
  element: ElementType;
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
  speed: number;
  contactDmg: number;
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
  action: HeroActionKey;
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

interface InstancedActorBatch {
  mesh: THREE.InstancedMesh;
  mat: THREE.ShaderMaterial;
  dataAttr: THREE.InstancedBufferAttribute;
  tintAttr: THREE.InstancedBufferAttribute;
}

function makeActorQuadGeo(): THREE.BufferGeometry {
  const geo = new THREE.PlaneGeometry(1, 1);
  // Bottom-center pivot: y = 0 sits squarely on terrain surface, x = 0 at horizontal foot center
  geo.translate(0, 0.5, 0);
  return geo;
}

function createActorBatch(
  env: PastelEnvUniforms,
  texture: THREE.Texture,
  cap: number,
  name: string,
  options: { transparent: boolean; renderOrder: number; alphaTest?: number },
): InstancedActorBatch {
  const geo = makeActorQuadGeo();
  const data = new Float32Array(cap * 4);
  const tint = new Float32Array(cap * 3);
  const dataAttr = new THREE.InstancedBufferAttribute(data, 4).setUsage(THREE.DynamicDrawUsage);
  const tintAttr = new THREE.InstancedBufferAttribute(tint, 3).setUsage(THREE.DynamicDrawUsage);
  geo.setAttribute('instanceData', dataAttr);
  geo.setAttribute('instanceTint', tintAttr);

  const mat = createActorMaterial(env, texture, {
    transparent: options.transparent,
    alphaTest: options.alphaTest,
  });
  const mesh = new THREE.InstancedMesh(geo, mat, cap);
  mesh.name = name;
  mesh.frustumCulled = false;
  mesh.renderOrder = options.renderOrder;
  return { mesh, mat, dataAttr, tintAttr };
}

/** Counter-target lookup: which skill element beats targetElement? */
function getCounteringSkill(targetElem: ElementType): SkillId {
  switch (targetElem) {
    case 'thunder':
      return 1; // Wind counters Thunder
    case 'wind':
      return 2; // Fire counters Wind
    case 'water':
      return 3; // Thunder counters Water
    case 'fire':
      return 4; // Water counters Fire
  }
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
    actionKey: 'idle' as HeroActionKey,
    element: 'wind' as ElementType,
    imbueTimer: 0,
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
    dodgeMaxCd: 1.0,
    skillCds: { 1: 0, 2: 0, 3: 0, 4: 0 } as Record<SkillId, number>,
    skillMaxCds: { 1: 3.4, 2: 5.0, 3: 6.8, 4: 11.0 } as Record<SkillId, number>,
  };

  public autoEnabled = false;

  private readonly addStream: Stream3D;
  private readonly normStream: Stream3D;

  // Depth-written alphaTest/alphaToCoverage opaque actor batches (zero canopy/water z-fighting!)
  private readonly heroBody: InstancedActorBatch;
  private readonly heroGhosts: InstancedActorBatch;
  private readonly monsterBatches: Record<ElementType, InstancedActorBatch>;
  private readonly bossBatch: InstancedActorBatch;
  private readonly shadowMesh: THREE.InstancedMesh;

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
  private readonly posVec = new THREE.Vector3();
  private readonly titleDummyCam = new THREE.PerspectiveCamera();

  private elapsed = 0;
  private hitstopTimer = 0;
  private slowMoTimer = 0;
  private footDustAccum = 0;
  private dashTrailAccum = 0;
  private skill1TrailAccum = 0;
  private skill1DirX = 0;
  private skill1DirZ = -1;
  private readonly skill1HitIds = new Set<number>();

  constructor(
    private readonly world: SouthwindHighlands,
    env: PastelEnvUniforms,
    private readonly sprites: LoadedActorSprites,
    private readonly overlay: CombatOverlay2D,
    private readonly sound: SoundManager,
    private readonly events: CombatEvents,
  ) {
    this.addStream = new Stream3D(world.scene, true, 36000, 6);
    this.normStream = new Stream3D(world.scene, false, 14000, 4);

    // 1. Opaque Depth-Written Hero Body (switches texture dynamically across Idle/Run/Slash/Ultimate)
    this.heroBody = createActorBatch(env, sprites.hero.idle.texture, 1, 'HeroBodyOpaque', {
      transparent: false,
      renderOrder: 4,
      alphaTest: 0.36,
    });
    world.scene.add(this.heroBody.mesh);

    // 2. Translucent Hero Afterimages & Skill 3 Clones (0 DC when empty!)
    this.heroGhosts = createActorBatch(env, sprites.hero.slash.texture, 16, 'HeroGhostsTranslucent', {
      transparent: true,
      renderOrder: 5,
    });
    this.heroGhosts.mesh.visible = false;
    world.scene.add(this.heroGhosts.mesh);

    // 3. Four Elemental Monster Opaque Depth-Written Batches (Wind / Fire / Water / Thunder)
    this.monsterBatches = {
      wind: createActorBatch(env, sprites.monsters.wind.texture, 6, 'MonsterBatch_wind', {
        transparent: false,
        renderOrder: 4,
        alphaTest: 0.36,
      }),
      fire: createActorBatch(env, sprites.monsters.fire.texture, 6, 'MonsterBatch_fire', {
        transparent: false,
        renderOrder: 4,
        alphaTest: 0.36,
      }),
      water: createActorBatch(env, sprites.monsters.water.texture, 6, 'MonsterBatch_water', {
        transparent: false,
        renderOrder: 4,
        alphaTest: 0.36,
      }),
      thunder: createActorBatch(env, sprites.monsters.thunder.texture, 6, 'MonsterBatch_thunder', {
        transparent: false,
        renderOrder: 4,
        alphaTest: 0.36,
      }),
    };
    for (const elem of ELEMENT_ORDER) {
      world.scene.add(this.monsterBatches[elem].mesh);
    }

    // 4. Giant Boss Thunder Sheep King Opaque Depth-Written Batch (2.5x normal monster scale)
    this.bossBatch = createActorBatch(env, sprites.boss.texture, 2, 'ThunderSheepKingBoss', {
      transparent: false,
      renderOrder: 4,
      alphaTest: 0.36,
    });
    world.scene.add(this.bossBatch.mesh);

    // 5. Unified Ground Contact Shadow Discs (32 max -> 1 draw call)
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

    this.spawnMonsters();
    this.syncTransforms(-0.2, 0.56, 0);
  }

  public cycleHeroElement(): ElementType {
    const idx = ELEMENT_ORDER.indexOf(this.hero.element);
    const next = ELEMENT_ORDER[(idx + 1) % ELEMENT_ORDER.length];
    this.hero.element = next;
    this.hero.imbueTimer = 0; // Manual choice persists until next cast/toggle
    const meta = ELEMENT_META[next];
    this.rings.push({
      x: this.hero.x,
      z: this.hero.z,
      r0: 0.4,
      r1: 2.6,
      width: 0.38,
      hex: meta.hex,
      age: 0,
      duration: 0.32,
    });
    this.emitSparkBurst(this.hero.x, this.hero.y + 1.1, this.hero.z, 16, meta.hex, 0xffffff);
    this.overlay.spawnDamage(this.hero.x, this.hero.y + 2.8, this.hero.z, 0, {
      label: `${meta.title} · ${meta.label}共鳴`,
      color: meta.color,
    });
    return next;
  }

  private spawnMonsters(): void {
    const spawns: Array<{ x: number; z: number; element: ElementType }> = [
      // Ring around central courtyard showing all 4 elements right away!
      { x: -3.2, z: 1.5, element: 'wind' },
      { x: 0.5, z: 0.9, element: 'fire' },
      { x: 4.2, z: 1.4, element: 'water' },
      { x: 2.5, z: -1.1, element: 'thunder' },
      { x: -1.4, z: -2.4, element: 'water' },
      { x: 6.1, z: -2.1, element: 'wind' },
      { x: -4.9, z: -3.3, element: 'fire' },
      { x: 3.9, z: -4.6, element: 'thunder' },
      { x: -0.3, z: -4.9, element: 'wind' },
      { x: 7.0, z: 0.5, element: 'fire' },
      { x: -4.4, z: 2.8, element: 'thunder' },
      { x: 1.9, z: -3.1, element: 'water' },
    ];

    const elementStats: Record<ElementType, { name: string; hp: number; speed: number; dmg: number }> = {
      wind: { name: this.sprites.monsters.wind.name ?? '疾風靈狐', hp: 230, speed: 3.3, dmg: 13 },
      fire: { name: this.sprites.monsters.fire.name ?? '熾炎小獅', hp: 270, speed: 2.85, dmg: 16 },
      water: { name: this.sprites.monsters.water.name ?? '珊瑚水靈', hp: 300, speed: 2.45, dmg: 13 },
      thunder: { name: this.sprites.monsters.thunder.name ?? '紫電翼蝠', hp: 250, speed: 3.1, dmg: 15 },
    };

    spawns.forEach((sp, idx) => {
      const cfg = elementStats[sp.element];
      const sy = getWalkableHeight(sp.x, sp.z);
      this.monsters.push({
        id: idx + 1,
        kind: 'mob',
        element: sp.element,
        name: cfg.name,
        x: sp.x,
        y: sy,
        z: sp.z,
        spawnX: sp.x,
        spawnZ: sp.z,
        vx: 0,
        vz: 0,
        vy: 0,
        jumpY: 0,
        facing: sp.x > 0 ? -1 : 1,
        hp: cfg.hp,
        maxHp: cfg.hp,
        speed: cfg.speed,
        contactDmg: cfg.dmg,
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
      element: 'thunder',
      name: this.sprites.boss.name ?? '雷雲羊王 · 奧拉',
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
      speed: 2.75,
      contactDmg: 24,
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

    if (h.imbueTimer > 0) {
      h.imbueTimer = Math.max(0, h.imbueTimer - dt);
      if (h.imbueTimer === 0) {
        h.element = 'wind';
      }
    }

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
      // Grounded breathing idle on Title Screen (zero floating!)
      h.actionKey = 'idle';
      h.jumpY = 0;
      h.squashX = 1 + Math.sin(this.elapsed * 2.8) * 0.022;
      h.squashY = 1 - Math.sin(this.elapsed * 2.8) * 0.022;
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
      h.hitFlash = Math.max(0, h.hitFlash - dt * 2);
    }

    this.updateSkillTimelines(dt);
    this.syncTransforms(camYaw, camPitch, dt);
    this.renderVfxStreams(dt, camYaw);
  }

  public renderOverlay(dt: number, camera: THREE.Camera): void {
    this.overheadBars.length = 0;
    for (const m of this.monsters) {
      if (!m.alive || m.kind !== 'mob') continue;
      if (Math.hypot(m.x - this.hero.x, m.z - this.hero.z) > 22) continue;
      const meta = ELEMENT_META[m.element];
      const spH = this.sprites.monsters[m.element].worldHeight;
      this.overheadBars.push({
        wx: m.x,
        wy: m.y + m.jumpY + spH + 0.14,
        wz: m.z,
        ratio: m.hp / m.maxHp,
        widthPx: 38,
        fillColor: meta.color,
        element: m.element,
      });
    }
    this.overlay.updateAndRender(dt, camera, this.overheadBars);
  }

  private updateMonstersIdle(dt: number): void {
    for (const m of this.monsters) {
      if (!m.alive) continue;
      m.hopPhase += dt * (m.kind === 'boss' ? 1.8 : 2.6);
      // Grounded breathing squash/stretch with feet strictly planted (jumpY = 0!)
      const breathe = Math.sin(m.hopPhase);
      m.jumpY = 0;
      m.squashX = 1 + breathe * (m.kind === 'boss' ? 0.025 : 0.045);
      m.squashY = 1 - breathe * (m.kind === 'boss' ? 0.025 : 0.045);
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

    // 2. Acquire nearest living enemy & prefer elemental counter skill when ready!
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

      if (dist <= 6.5) {
        const preferred = getCounteringSkill(target.element);
        if (h.skillCds[preferred] <= 0 && dist <= 5.8) {
          skillPressed = preferred;
        } else if (h.skillCds[4] <= 0 && dist <= 5.5) {
          skillPressed = 4;
        } else if (h.skillCds[2] <= 0) {
          skillPressed = 2;
        } else if (h.skillCds[3] <= 0 && dist <= 5.2) {
          skillPressed = 3;
        } else if (h.skillCds[1] <= 0 && dist <= 7.0) {
          skillPressed = 1;
        }
      }
      if (dist <= 3.2 && !skillPressed) {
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

  private resolveHeroActionKey(state: HeroState): HeroActionKey {
    if (state === 'run' || state === 'dodge') return 'run';
    if (state === 'attack') return 'slash';
    if (state === 'skill1' || state === 'skill2' || state === 'skill3' || state === 'skill4') {
      return 'ultimate';
    }
    return 'idle';
  }

  private emitFootDust(x: number, y: number, z: number): void {
    for (let i = 0; i < 3; i++) {
      const ox = (Math.random() - 0.5) * 0.45;
      const oz = (Math.random() - 0.5) * 0.45;
      this.world.glows.put(
        x + ox,
        y + 0.1 + Math.random() * 0.16,
        z + oz,
        0.24 + Math.random() * 0.16,
        i === 0 ? 0xfff5db : 0xd9f99d,
        0.52,
        0,
        0,
      );
    }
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
      h.actionKey = this.resolveHeroActionKey(h.state);
      return;
    }
    if (input.skillPressed && h.skillCds[input.skillPressed] <= 0 && h.state !== 'skill4') {
      this.startSkill(input.skillPressed, camYaw);
      h.actionKey = this.resolveHeroActionKey(h.state);
      return;
    }

    if (h.state === 'idle' || h.state === 'run') {
      if (input.attackPressed || input.attackHeld) {
        this.startComboAttack(camYaw);
        h.actionKey = this.resolveHeroActionKey(h.state);
        return;
      }

      const speed = 7.4;
      if (hasMove) {
        h.state = 'run';
        h.actionKey = 'run';
        const nextX = h.x + h.dirX * speed * dt;
        const nextZ = h.z + h.dirZ * speed * dt;
        const resolved = resolveWalkableMove(h.x, h.z, nextX, nextZ, 0.45);
        h.x = resolved.x;
        h.z = resolved.z;
        h.y = resolved.y;

        const stride = Math.sin(this.elapsed * 14);
        h.jumpY = Math.abs(stride) * 0.11;
        h.rollZ = -h.facing * 0.08 + stride * 0.045;
        h.squashX = 1.03 - Math.abs(stride) * 0.04;
        h.squashY = 0.97 + Math.abs(stride) * 0.05;

        // Crisp footstep dust puffs along the trail
        this.footDustAccum += dt;
        if (this.footDustAccum >= 0.16) {
          this.footDustAccum = 0;
          this.emitFootDust(h.x - h.dirX * 0.35, h.y, h.z - h.dirZ * 0.35);
        }
      } else {
        h.state = 'idle';
        h.actionKey = 'idle';
        h.jumpY = 0; // Strictly grounded — zero idle floating!
        h.rollZ *= Math.exp(-dt * 14);
        h.squashX = 1 + Math.sin(this.elapsed * 2.8) * 0.022;
        h.squashY = 1 - Math.sin(this.elapsed * 2.8) * 0.022;
      }
      return;
    }

    // Advance timed action states
    h.stateTimer += dt;
    const p = h.stateDuration > 0 ? Math.min(1, h.stateTimer / h.stateDuration) : 1;

    if (h.state === 'attack') {
      const stepSpeed = h.comboStep === 1 ? 6.4 : 4.2; // comboStep already incremented after start
      const moveAmt = stepSpeed * (1 - p) * dt;
      const res = resolveWalkableMove(h.x, h.z, h.x + h.dirX * moveAmt, h.z + h.dirZ * moveAmt, 0.45);
      h.x = res.x;
      h.z = res.z;
      h.y = res.y;
      const isFinisher = h.stateDuration >= 0.28;
      if (isFinisher) {
        h.jumpY = Math.sin(p * Math.PI) * 0.52;
        h.rollZ = h.facing * p * Math.PI * 2;
      } else {
        h.jumpY = Math.sin(p * Math.PI) * 0.08;
        h.rollZ = h.facing * (h.comboStep === 2 ? -0.18 : 0.16) * Math.sin(p * Math.PI);
      }
      h.squashX = 1 + Math.sin(p * Math.PI) * 0.11;
      h.squashY = 1 - Math.sin(p * Math.PI) * 0.08;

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
      h.jumpY = Math.sin(p * Math.PI) * 0.36;
      h.squashX = 1.14;
      h.squashY = 0.88;

      this.dashTrailAccum += dt;
      if (this.dashTrailAccum >= 0.045) {
        this.dashTrailAccum = 0;
        this.spawnAfterimage([0.36, 0.9, 1.0], 0.32, 'run');
      }
      if (h.stateTimer >= h.stateDuration) {
        h.state = 'idle';
        h.rollZ = 0;
        h.jumpY = 0;
      }
    } else if (h.state === 'skill1') {
      const windMeta = ELEMENT_META.wind;
      if (p < 0.2) {
        h.squashX = 1.18;
        h.squashY = 0.82;
        h.rollZ = -h.facing * 0.15;
        this.world.addTransientLight(h.x, h.y + 1.1, h.z, 10, windMeta.lightRgb, 0.95);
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
        h.squashX = 1.18;
        h.squashY = 0.88;
        h.rollZ = h.facing * 0.22;
        h.jumpY = 0.22;

        this.world.addTransientLight(h.x, h.y + 1.1, h.z, 12.5, windMeta.lightRgb, 1.25);
        this.skill1TrailAccum += dt;
        if (this.skill1TrailAccum >= 0.032) {
          this.skill1TrailAccum = 0;
          this.spawnAfterimage([0.32, 0.96, 0.94], 0.38, 'slash');
          this.world.glows.put(h.x, h.y + 0.9, h.z, 0.45, 0x76f6ff, 0.9, 1, 1);
        }

        // Sweep corridor hits (Wind counters Thunder -> 1.35x!)
        for (const m of this.monsters) {
          if (!m.alive || this.skill1HitIds.has(m.id)) continue;
          const hitRad = m.kind === 'boss' ? 3.5 : 2.35;
          if (Math.hypot(m.x - h.x, m.z - h.z) <= hitRad) {
            this.skill1HitIds.add(m.id);
            this.sound.playSkill1Ding();
            this.damageMonster(m, h.atk * 2.45, true, this.skill1DirX, this.skill1DirZ, 6.2, 4.2, 0.065, 'wind');
            this.emitSparkBurst(m.x, m.y + 1.0, m.z, 22, 0x5eead4, 0x72f6ff);
          }
        }
      }
      if (h.stateTimer >= h.stateDuration) {
        h.state = 'idle';
        h.rollZ = 0;
        h.jumpY = 0;
      }
    } else if (h.state === 'skill2') {
      const fireMeta = ELEMENT_META.fire;
      this.world.addTransientLight(h.x, h.y + 2.0, h.z, 12, fireMeta.lightRgb, 1.15);
      if (p < 0.5) {
        h.squashX = 0.92;
        h.squashY = 1.1;
        h.rollZ = -h.facing * 0.1;
        this.world.glows.put(h.x, h.y + 2.5, h.z, 0.95 + Math.sin(p * 30) * 0.2, 0xfb923c, 0.9, 1, 1);
      } else {
        h.squashX = 1.12;
        h.squashY = 0.92;
        h.rollZ = h.facing * 0.16;
      }
      if (h.stateTimer >= h.stateDuration) {
        h.state = 'idle';
        h.rollZ = 0;
      }
    } else if (h.state === 'skill3') {
      const thMeta = ELEMENT_META.thunder;
      this.world.addTransientLight(h.x, h.y + 1.5, h.z, 12.5, thMeta.lightRgb, 1.15);
      if (p < 0.72) {
        h.jumpY = 0.5 + p * 2.4;
        h.squashX = 0.9;
        h.squashY = 1.08;
      } else {
        const dive = (p - 0.72) / 0.28;
        h.jumpY = (1 - dive) * 2.2;
        h.rollZ = h.facing * dive * Math.PI * 2;
      }
      if (h.stateTimer >= h.stateDuration) {
        h.state = 'idle';
        h.jumpY = 0;
        h.rollZ = 0;
      }
    } else if (h.state === 'skill4') {
      const waterMeta = ELEMENT_META.water;
      this.world.addTransientLight(h.x, h.y + 1.8, h.z, 15.5, waterMeta.lightRgb, 1.35);
      if (p < 0.58) {
        const rise = Math.sin((p / 0.58) * Math.PI * 0.5);
        h.jumpY = rise * 3.8;
        h.rollZ = h.facing * p * 12.0;
        h.squashX = 0.95;
        h.squashY = 1.08;
      } else if (p < 0.78) {
        const drop = (p - 0.58) / 0.2;
        h.jumpY = (1 - drop * drop) * 3.8;
        h.rollZ = h.facing * 10.0;
        h.squashX = 0.88;
        h.squashY = 1.18;
      } else {
        h.jumpY = 0;
        h.rollZ = 0;
        h.squashX = 1.18;
        h.squashY = 0.84;
      }
      if (h.stateTimer >= h.stateDuration) {
        h.state = 'idle';
        h.jumpY = 0;
        h.rollZ = 0;
      }
    } else if (h.state === 'hurt') {
      h.rollZ = -h.facing * 0.22 * (1 - p);
      if (h.stateTimer >= h.stateDuration) {
        h.state = 'idle';
        h.rollZ = 0;
      }
    }

    h.actionKey = this.resolveHeroActionKey(h.state);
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
    const elem = h.element;
    const elemMeta = ELEMENT_META[elem];

    h.state = 'attack';
    h.actionKey = 'slash';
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
      outerHex: elemMeta.hex,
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
        hex: elemMeta.hex,
        age: 0,
        duration: 0.32,
      });
      this.world.addTransientLight(h.x, h.y + 1.2, h.z, 10.5, elemMeta.lightRgb, 0.95);
    }

    // Immediate melee hit evaluation
    const reach = step === 3 ? 3.85 : 3.05;
    let hitAny = false;
    for (const m of this.monsters) {
      if (!m.alive) continue;
      const dx = m.x - h.x;
      const dz = m.z - h.z;
      const dist = Math.hypot(dx, dz);
      const extra = m.kind === 'boss' ? 1.4 : 0.55;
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
        elem,
      );
      this.emitSparkBurst(m.x, m.y + 0.9, m.z, step === 3 ? 18 : 9, 0x76f6ff, elemMeta.hex);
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
    h.actionKey = 'run';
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

    // Imbue Hero basic attacks with cast skill's element for 5s!
    const skillElem = SKILL_ELEMENT_MAP[id];
    const elemMeta = ELEMENT_META[skillElem];
    h.element = skillElem;
    h.imbueTimer = 5.0;
    h.actionKey = 'ultimate';

    // Immediate dynamic ground illumination on every skill cast!
    this.world.addTransientLight(h.x, h.y + 1.5, h.z, 13.5, elemMeta.lightRgb, 1.3);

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
      this.rings.push({ x: h.x, z: h.z, r0: 0.5, r1: 3.1, width: 0.5, hex: elemMeta.hex, age: 0, duration: 0.35 });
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

    // 5. Skill 2: Blazing Spiral Orb (Fire element -> counters Wind 1.35x!)
    const fireMeta = ELEMENT_META.fire;
    for (let i = this.orbs.length - 1; i >= 0; i--) {
      const o = this.orbs[i];
      o.age += dt;
      if (!o.detonated) {
        o.x += o.vx * dt;
        o.z += o.vz * dt;
        o.y = getWalkableHeight(o.x, o.z) + 1.25;
        this.world.addTransientLight(o.x, o.y + 0.4, o.z, 12, fireMeta.lightRgb, 1.2);
        this.world.glows.put(o.x, o.y, o.z, 1.1 + o.age * 1.4, 0xfb923c, 0.92, 1, 1);
        this.world.glows.put(o.x, o.y, o.z, 1.9 + o.age * 1.8, 0x6ef6ff, 0.48, 1, 0);

        const hit = this.monsters.some(
          (m) => m.alive && Math.hypot(m.x - o.x, m.z - o.z) <= (m.kind === 'boss' ? 2.6 : 1.55),
        );
        if (hit || o.age >= 0.55) {
          o.detonated = true;
          o.stormTimer = 0.95;
          o.tickTimer = 0.24;
          this.sound.playSkill2Detonate();
          this.events.onCameraImpulse(0.24, 1.8);
          this.rings.push({ x: o.x, z: o.z, r0: 0.6, r1: 5.2, width: 0.82, hex: 0xfb923c, age: 0, duration: 0.46 });
          this.rings.push({ x: o.x, z: o.z, r0: 0.5, r1: 4.5, width: 0.6, hex: 0x67f2ff, age: 0, duration: 0.55 });
          this.emitSparkBurst(o.x, o.y, o.z, 55, 0xfb923c, 0xffe485);

          for (const m of this.monsters) {
            if (!m.alive) continue;
            const dx = m.x - o.x;
            const dz = m.z - o.z;
            const dist = Math.hypot(dx, dz);
            if (dist <= 5.1) {
              this.damageMonster(
                m,
                h.atk * 2.65,
                true,
                dist > 0.05 ? dx / dist : 0,
                dist > 0.05 ? dz / dist : 1,
                4.2,
                5.4,
                0.068,
                'fire',
              );
            }
          }
        }
      } else {
        o.stormTimer -= dt;
        o.tickTimer -= dt;
        this.world.addTransientLight(o.x, o.y + 0.8, o.z, 15.5, fireMeta.lightRgb, 1.3 * (o.stormTimer / 0.95));
        if (Math.random() < 0.85) {
          const ang = Math.random() * Math.PI * 2;
          const rad = Math.random() * 4.2;
          this.world.glows.put(
            o.x + Math.cos(ang) * rad,
            o.y - 0.5 + Math.random() * 3.4,
            o.z + Math.sin(ang) * rad,
            0.38,
            Math.random() < 0.55 ? 0xfb923c : 0x6ef6ff,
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
              this.damageMonster(m, h.atk * 0.72, false, dx / (dist || 1), dz / (dist || 1), 2.4, 2.8, 0, 'fire');
            }
          }
        }
        if (o.stormTimer <= 0) this.orbs.splice(i, 1);
      }
    }

    // 6. Skill 3: Mirror Clones Thunder-Slash Sequence (Thunder element -> counters Water 1.35x!)
    const thMeta = ELEMENT_META.thunder;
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
          rollZ: (idx % 2 === 0 ? 1 : -1) * 0.22,
          scaleX: 1.04,
          scaleY: 1.02,
          action: 'slash',
          age: 0,
          duration: 0.26,
          tint: idx % 2 === 0 ? [0.46, 0.94, 1.0] : [0.85, 0.56, 1.0],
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
          outerHex: idx % 2 === 0 ? 0xe879f9 : 0x38bdf8,
          age: 0,
          duration: 0.2,
        });
        this.world.addTransientLight(s.cx, gy + 1.2, s.cz, 13, thMeta.lightRgb, 1.25);

        for (const m of this.monsters) {
          if (!m.alive) continue;
          if (Math.hypot(m.x - s.cx, m.z - s.cz) <= 4.35) {
            this.damageMonster(m, h.atk * 0.56, idx % 2 === 1, 0, 0, 0.8, 1.5, 0, 'thunder');
            this.emitSparkBurst(m.x, m.y + 0.9, m.z, 7, 0xe879f9, 0x7df9ff);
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
        this.rings.push({ x: s.cx, z: s.cz, r0: 0.6, r1: 4.5, width: 0.72, hex: 0xc084fc, age: 0, duration: 0.38 });
        this.emitSparkBurst(s.cx, h.y + 1.0, s.cz, 34, 0xe879f9, 0x76f6ff);
        for (const m of this.monsters) {
          if (!m.alive) continue;
          const dx = m.x - s.cx;
          const dz = m.z - s.cz;
          const dist = Math.hypot(dx, dz);
          if (dist <= 4.6) {
            this.damageMonster(m, h.atk * 2.35, true, dx / (dist || 1), dz / (dist || 1), 6.5, 5.2, 0.075, 'thunder');
          }
        }
        this.cloneStages.splice(i, 1);
      }
    }

    // 7. Skill 4: Frost-Tide Galaxy Vortex -> Slow-Mo -> 14.5m Light Pillar (Water -> counters Fire 1.35x!)
    const waterMeta = ELEMENT_META.water;
    for (let i = this.vortexes.length - 1; i >= 0; i--) {
      const v = this.vortexes[i];
      v.timer += dt;
      const vxY = getWalkableHeight(v.cx, v.cz);
      this.world.addTransientLight(v.cx, vxY + 1.6, v.cz, 19, waterMeta.lightRgb, 1.48);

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
              this.damageMonster(m, h.atk * 0.52, false, dx / (dist || 1), dz / (dist || 1), pull, 2.2, 0, 'water');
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
        this.pillars.push({ x: v.cx, y: slamRes.y, z: v.cz, height: 14.5, radius: 1.85, hex: 0x38bdf8, age: 0, duration: 0.78 });
        this.rings.push({ x: v.cx, z: v.cz, r0: 0.8, r1: 8.2, width: 1.05, hex: 0x67f2ff, age: 0, duration: 0.54 });
        this.rings.push({ x: v.cx, z: v.cz, r0: 0.5, r1: 6.4, width: 0.78, hex: 0x60a5fa, age: 0, duration: 0.46 });
        this.emitSparkBurst(v.cx, slamRes.y + 1.2, v.cz, 95, 0x60a5fa, 0x74f5ff);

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
              'water',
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
        this.world.glows.put(boss.x, boss.y + 1.2, boss.z, 0.9, 0xd8b4fe, 0.85, 1, 1);

        if (!cl.hitHero && h.invulnTimer <= 0 && Math.hypot(h.x - boss.x, h.z - boss.z) <= 2.4) {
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
          this.emitSparkBurst(m.x, m.y + 0.8, m.z, 12, ELEMENT_META[m.element].hex, 0xffffff);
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
        const kr = resolveWalkableMove(m.x, m.z, m.x + m.vx * dt, m.z + m.vz * dt, m.kind === 'boss' ? 1.15 : 0.45);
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

      if (m.kind === 'mob') {
        const chasing = dist < 11.5 && dist > 1.45;
        if (chasing) {
          const nx = dx / dist;
          const nz = dz / dist;
          let sepX = 0;
          let sepZ = 0;
          for (const o of this.monsters) {
            if (o === m || !o.alive) continue;
            const sdx = m.x - o.x;
            const sdz = m.z - o.z;
            const sd = Math.hypot(sdx, sdz);
            const minSep = o.kind === 'boss' ? 2.4 : 1.45;
            if (sd > 0.01 && sd < minSep) {
              sepX += (sdx / sd) * (minSep - sd);
              sepZ += (sdz / sd) * (minSep - sd);
            }
          }
          const rx = m.x + (nx * m.speed + sepX * 3.0) * dt;
          const rz = m.z + (nz * m.speed + sepZ * 3.0) * dt;
          const res = resolveWalkableMove(m.x, m.z, rx, rz, 0.44);
          m.x = res.x;
          m.z = res.z;
          m.y = res.y;
          m.facing = nx >= 0 ? 1 : -1;
        }
        if (dist <= 1.65 && m.attackCd <= 0 && h.invulnTimer <= 0) {
          m.attackCd = 1.45;
          this.damageHero(m.contactDmg);
        }
        m.hopPhase += dt * (chasing ? 5.6 : 2.6);
        const hop = Math.max(0, Math.sin(m.hopPhase));
        // Only hop off the ground slightly while actively chasing; stay firmly grounded when idle!
        if (m.vy === 0 && m.jumpY <= 0.16) {
          m.jumpY = chasing ? hop * 0.14 : 0;
        }
        m.squashX = 1 + (0.5 - hop) * (chasing ? 0.12 : 0.05);
        m.squashY = 1 - (0.5 - hop) * (chasing ? 0.12 : 0.05);
      } else {
        // Giant Thunder Sheep King Boss (2.5x scale, Phase 2 electric storm)
        if (!m.phase2 && m.hp <= m.maxHp * 0.5) {
          m.phase2 = true;
          this.sound.playBossWarn();
          this.rings.push({ x: m.x, z: m.z, r0: 0.8, r1: 7.2, width: 0.9, hex: 0xc084fc, age: 0, duration: 0.55 });
          this.emitSparkBurst(m.x, m.y + 2.2, m.z, 54, 0xc084fc, 0x67f2ff);
          this.overlay.spawnDamage(m.x, m.y + 4.4, m.z, 0, { label: '雷雲狂暴!!', color: '#e879f9' });
        }

        if (m.phase2) {
          this.world.addTransientLight(m.x, m.y + 2.2, m.z, 13.5, [0.76, 0.45, 1.0], 0.95);
          if (Math.random() < 0.6) {
            const ang = Math.random() * Math.PI * 2;
            const rad = 1.1 + Math.random() * 1.4;
            this.world.glows.put(
              m.x + Math.cos(ang) * rad,
              m.y + 0.8 + Math.random() * 2.8,
              m.z + Math.sin(ang) * rad,
              0.36,
              Math.random() < 0.5 ? 0xe879f9 : 0x67f2ff,
              0.92,
              1,
              1,
            );
          }
        }

        const chasing = dist < 19.0 && dist > 2.8 && this.chargeLanes.length === 0;
        if (dist < 19.0) {
          if (chasing) {
            const speed = m.phase2 ? 3.55 : m.speed;
            const res = resolveWalkableMove(
              m.x,
              m.z,
              m.x + (dx / dist) * speed * dt,
              m.z + (dz / dist) * speed * dt,
              1.15,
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
          } else if (dist <= 2.85 && m.attackCd <= 0 && h.invulnTimer <= 0) {
            m.attackCd = 1.6;
            this.damageHero(m.contactDmg);
          }
        }
        m.hopPhase += dt * (chasing ? 3.2 : 2.0);
        const bob = Math.max(0, Math.sin(m.hopPhase));
        if (m.vy === 0 && m.jumpY <= 0.12) {
          m.jumpY = chasing ? bob * 0.08 : 0;
        }
        m.squashX = 1 + (0.5 - bob) * 0.045;
        m.squashY = 1 - (0.5 - bob) * 0.045;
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
    attackElement: ElementType,
  ): void {
    if (!m.alive) return;
    const { multiplier, isCounter } = getElementCounterInfo(attackElement, m.element);
    const isCrit = heavy || Math.random() < 0.24;
    const baseRoll = isCrit ? 1.48 : 0.94 + Math.random() * 0.14;
    const finalDmg = Math.round(rawDmg * baseRoll * multiplier);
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
    this.sound.playHit(heavy || isCounter, isCrit || isCounter);

    const textY = m.y + m.jumpY + (m.kind === 'boss' ? 3.8 : 1.65);
    this.overlay.spawnDamage(m.x, textY, m.z, finalDmg, {
      crit: isCrit,
      element: attackElement,
      counter: isCounter,
    });

    if (isCounter) {
      const meta = ELEMENT_META[attackElement];
      this.emitSparkBurst(m.x, m.y + 1.1, m.z, 10, meta.hex, 0xffffff);
      this.world.addTransientLight(m.x, m.y + 1.2, m.z, 8.5, meta.lightRgb, 0.85);
    }

    if (m.hp <= 0) {
      m.alive = false;
      m.hp = 0;
      m.respawnTimer = m.kind === 'boss' ? 10.0 : 4.5;
      h.kills++;
      this.grantExp(m.kind === 'boss' ? 280 : 38);
      this.emitSparkBurst(
        m.x,
        m.y + 1.1,
        m.z,
        m.kind === 'boss' ? 60 : 20,
        ELEMENT_META[m.element].hex,
        0xffd78c,
      );
      if (m.kind === 'boss') {
        this.sound.playLevelUp();
        this.pillars.push({ x: m.x, y: m.y, z: m.z, height: 13, radius: 1.8, hex: 0xffdf78, age: 0, duration: 0.9 });
        this.overlay.spawnDamage(m.x, m.y + 4.4, m.z, 0, { label: '討伐羊王成功!', color: '#fde047' });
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

  private spawnAfterimage(tint: [number, number, number], duration: number, action: HeroActionKey): void {
    const h = this.hero;
    this.ghosts.push({
      x: h.x,
      y: h.y + h.jumpY,
      z: h.z,
      facing: h.facing,
      rollZ: h.rollZ,
      scaleX: h.squashX,
      scaleY: h.squashY,
      action,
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
    const groundSeatOffset = -0.03; // -3cm grounding bias guarantees zero daylight under boots/paws/hooves
    let shadowCount = 0;

    const putShadow = (sx: number, sy: number, sz: number, jumpY: number, rad: number, alpha = 1) => {
      if (shadowCount >= 32) return;
      const shrink = Math.max(0.35, 1 - jumpY * 0.14);
      d.position.set(sx, sy + 0.035, sz);
      d.rotation.set(0, 0, 0);
      d.scale.set(rad * shrink, 1, rad * 0.8 * shrink * alpha);
      d.updateMatrix();
      this.shadowMesh.setMatrixAt(shadowCount++, d.matrix);
    };

    // 1. Opaque Depth-Written Hero Body (swaps texture cleanly across Idle / Run / Slash / Ultimate)
    const h = this.hero;
    const heroSprite = this.sprites.hero[h.actionKey];
    if (this.heroBody.mat.uniforms.uActorMap.value !== heroSprite.texture) {
      this.heroBody.mat.uniforms.uActorMap.value = heroSprite.texture;
    }

    const heroVisible = !(h.state === 'skill3' && h.stateTimer < h.stateDuration * 0.7);
    if (heroVisible) {
      this.euler.set(tiltBack, camYaw, h.rollZ, 'YXZ');
      d.quaternion.setFromEuler(this.euler);
      d.position.set(h.x, h.y + h.jumpY + groundSeatOffset, h.z);
      d.scale.set(heroSprite.worldWidth * h.squashX, heroSprite.worldHeight * h.squashY, 1);
      d.updateMatrix();
      this.heroBody.mesh.setMatrixAt(0, d.matrix);
      this.heroBody.dataAttr.setXYZW(
        0,
        heroSprite.naturalFacing * h.facing,
        h.hitFlash,
        1.0,
        h.state.startsWith('skill') ? 0.35 : 0,
      );
      this.heroBody.tintAttr.setXYZ(0, 1, 1, 1);
      this.heroBody.mesh.count = 1;
      this.heroBody.mesh.visible = true;
      this.heroBody.mesh.instanceMatrix.needsUpdate = true;
      this.heroBody.dataAttr.needsUpdate = true;
      this.heroBody.tintAttr.needsUpdate = true;
      putShadow(h.x, h.y, h.z, h.jumpY, 1.9);
    } else {
      this.heroBody.mesh.count = 0;
      this.heroBody.mesh.visible = false;
    }

    // 2. Translucent Dodge Afterimages & Mirror Clones (0 DC when empty)
    let ghostCount = 0;
    if (this.ghosts.length > 0) {
      const ghostAction = this.ghosts[this.ghosts.length - 1].action;
      const ghostSprite = this.sprites.hero[ghostAction];
      if (this.heroGhosts.mat.uniforms.uActorMap.value !== ghostSprite.texture) {
        this.heroGhosts.mat.uniforms.uActorMap.value = ghostSprite.texture;
      }
      for (const g of this.ghosts) {
        if (ghostCount >= 16) break;
        const a = 1 - g.age / g.duration;
        this.euler.set(tiltBack, camYaw, g.rollZ, 'YXZ');
        d.quaternion.setFromEuler(this.euler);
        d.position.set(g.x, g.y + groundSeatOffset, g.z);
        d.scale.set(ghostSprite.worldWidth * g.scaleX, ghostSprite.worldHeight * g.scaleY, 1);
        d.updateMatrix();
        this.heroGhosts.mesh.setMatrixAt(ghostCount, d.matrix);
        this.heroGhosts.dataAttr.setXYZW(ghostCount, ghostSprite.naturalFacing * g.facing, 0, a * 0.72, 0.9);
        this.heroGhosts.tintAttr.setXYZ(ghostCount, g.tint[0], g.tint[1], g.tint[2]);
        ghostCount++;
      }
    }
    this.heroGhosts.mesh.count = ghostCount;
    this.heroGhosts.mesh.visible = ghostCount > 0;
    if (ghostCount > 0) {
      this.heroGhosts.mesh.instanceMatrix.needsUpdate = true;
      this.heroGhosts.dataAttr.needsUpdate = true;
      this.heroGhosts.tintAttr.needsUpdate = true;
    }

    // 3. Four Elemental Monsters & Giant Thunder Sheep King Boss (all opaque depth-written)
    const elemCounts: Record<ElementType, number> = { wind: 0, fire: 0, water: 0, thunder: 0 };
    let bossCount = 0;

    for (const m of this.monsters) {
      if (!m.alive) continue;
      if (m.kind === 'mob') {
        const batch = this.monsterBatches[m.element];
        const sp = this.sprites.monsters[m.element];
        const idx = elemCounts[m.element]++;
        this.euler.set(tiltBack, camYaw, 0, 'YXZ');
        d.quaternion.setFromEuler(this.euler);
        d.position.set(m.x, m.y + m.jumpY + groundSeatOffset, m.z);
        d.scale.set(sp.worldWidth * m.squashX, sp.worldHeight * m.squashY, 1);
        d.updateMatrix();
        batch.mesh.setMatrixAt(idx, d.matrix);
        batch.dataAttr.setXYZW(idx, sp.naturalFacing * m.facing, m.hitFlash, 1.0, 0);
        batch.tintAttr.setXYZ(idx, 1, 1, 1);
        putShadow(m.x, m.y, m.z, m.jumpY, 1.48);
      } else {
        const sp = this.sprites.boss;
        this.euler.set(tiltBack, camYaw, 0, 'YXZ');
        d.quaternion.setFromEuler(this.euler);
        d.position.set(m.x, m.y + m.jumpY + groundSeatOffset, m.z);
        d.scale.set(sp.worldWidth * m.squashX, sp.worldHeight * m.squashY, 1);
        d.updateMatrix();
        this.bossBatch.mesh.setMatrixAt(bossCount, d.matrix);
        this.bossBatch.dataAttr.setXYZW(
          bossCount,
          sp.naturalFacing * m.facing,
          m.hitFlash,
          1.0,
          m.phase2 ? 0.34 : 0,
        );
        if (m.phase2) {
          this.bossBatch.tintAttr.setXYZ(bossCount, 1.06, 0.86, 1.18);
        } else {
          this.bossBatch.tintAttr.setXYZ(bossCount, 1, 1, 1);
        }
        putShadow(m.x, m.y, m.z, m.jumpY, 3.85);
        bossCount++;
      }
    }

    for (const elem of ELEMENT_ORDER) {
      const batch = this.monsterBatches[elem];
      const cnt = elemCounts[elem];
      batch.mesh.count = cnt;
      batch.mesh.visible = cnt > 0;
      if (cnt > 0) {
        batch.mesh.instanceMatrix.needsUpdate = true;
        batch.dataAttr.needsUpdate = true;
        batch.tintAttr.needsUpdate = true;
      }
    }

    this.bossBatch.mesh.count = bossCount;
    this.bossBatch.mesh.visible = bossCount > 0;
    if (bossCount > 0) {
      this.bossBatch.mesh.instanceMatrix.needsUpdate = true;
      this.bossBatch.dataAttr.needsUpdate = true;
      this.bossBatch.tintAttr.needsUpdate = true;
    }

    this.shadowMesh.count = shadowCount;
    this.shadowMesh.instanceMatrix.needsUpdate = true;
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

    // 2. Skill 1 Corkscrew Helix Trail (Wind)
    if (this.hero.state === 'skill1' && this.hero.stateTimer >= this.hero.stateDuration * 0.2) {
      const h = this.hero;
      const backX = h.x - this.skill1DirX * 4.2;
      const backZ = h.z - this.skill1DirZ * 4.2;
      const backY = getWalkableHeight(backX, backZ) + 0.9;
      this.addStream.helix3D(
        [backX, backY, backZ],
        [h.x, h.y + 1.0, h.z],
        0.95,
        0.3,
        2.2,
        0.22,
        camPos,
        0x5eead4,
        0.88,
        this.elapsed * 24,
        22,
      );
    }

    // 3. Skill 2 Spinning Blazing Storm Helices (Fire)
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
            arm === 0 ? 0xfb923c : 0x6ef6ff,
            k * 0.85,
            this.elapsed * 11 + arm * Math.PI,
            24,
          );
        }
      }
    }

    // 4. Skill 4 Giant 7.2m Ground Galaxy Vortex (Water)
    for (const v of this.vortexes) {
      const p = Math.min(1, v.timer / 0.68);
      const vy = getWalkableHeight(v.cx, v.cz);
      this.addStream.groundRing3D(v.cx, v.cz, 7.2 * (0.4 + 0.6 * p), 0.52, 0x60a5fa, 0.88, 0.14);
      this.addStream.groundRing3D(v.cx, v.cz, 4.4 * (1 - p * 0.4), 0.42, 0x67f2ff, 0.78, 0.12);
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
          0x38bdf8,
          0.82,
          18,
        );
      }
    }

    // 5. Boss Phase 2 Crackling 3D Electric Arcs
    for (const m of this.monsters) {
      if (!m.alive || m.kind !== 'boss' || !m.phase2) continue;
      for (let arc = 0; arc < 3; arc++) {
        const baseA = this.elapsed * (3.2 + arc) + arc * 2.1;
        const r = 2.05;
        const p0: [number, number, number] = [
          m.x + Math.cos(baseA) * r,
          m.y + 0.8 + Math.sin(baseA * 1.7) * 0.4,
          m.z + Math.sin(baseA) * r,
        ];
        const pMid: [number, number, number] = [
          m.x + Math.cos(baseA + 0.55) * (r + 0.45),
          m.y + 2.1 + Math.cos(this.elapsed * 18 + arc) * 0.35,
          m.z + Math.sin(baseA + 0.55) * (r + 0.45),
        ];
        const p1: [number, number, number] = [
          m.x + Math.cos(baseA + 1.15) * (r * 0.85),
          m.y + 3.4,
          m.z + Math.sin(baseA + 1.15) * (r * 0.85),
        ];
        const hex = arc % 2 === 0 ? 0xe879f9 : 0x67f2ff;
        this.addStream.beam3D(p0, pMid, 0.24, 0.18, camPos, hex, 0.85, 0xffffff, 0.75);
        this.addStream.beam3D(pMid, p1, 0.18, 0.12, camPos, 0xffffff, 0.75, hex, 0.5);
      }
    }

    // 6. Terrain-Conforming Shockwave Rings
    for (const r of this.rings) {
      const k = r.age / r.duration;
      const rad = r.r0 + (r.r1 - r.r0) * (1 - Math.pow(1 - k, 2.5));
      this.addStream.groundRing3D(r.x, r.z, rad, r.width * (1 - k * 0.5), r.hex, (1 - k) * 0.88, 0.1);
    }

    // 7. Heaven-Piercing Feathered Light Pillars + Twin Helices + Soft Terrain Flare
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

    // 8. AUTO Combat Soft Range Ring
    if (this.autoEnabled) {
      const elemHex = ELEMENT_META[this.hero.element].hex;
      this.addStream.groundRing3D(this.hero.x, this.hero.z, 8.2, 0.18, elemHex, 0.38, 0.06, 0, Math.PI * 2, 36);
    }

    // 9. Boss Crimson Lightning Warning Circles & Charge Lanes (Normal Blending Stream)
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
      const px = -cl.dz * 1.25;
      const pz = cl.dx * 1.25;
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
        ? { name: boss.name, hp: boss.hp, maxHp: boss.maxHp, phase2: boss.phase2, element: boss.element }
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
      heroElement: h.element,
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
    this.heroBody.mesh.geometry.dispose();
    this.heroBody.mat.dispose();
    this.heroGhosts.mesh.geometry.dispose();
    this.heroGhosts.mat.dispose();
    for (const elem of ELEMENT_ORDER) {
      this.monsterBatches[elem].mesh.geometry.dispose();
      this.monsterBatches[elem].mat.dispose();
    }
    this.bossBatch.mesh.geometry.dispose();
    this.bossBatch.mat.dispose();
    this.shadowMesh.geometry.dispose();
    (this.shadowMesh.material as THREE.Material).dispose();
  }
}
