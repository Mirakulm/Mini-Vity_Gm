import * as THREE from 'three';
import {
  getWalkableHeight,
  resolveWalkableMove,
} from '../world/TerrainHeightmap';
import { SouthwindHighlands } from '../world/SouthwindHighlands';
import { ZONE_CONFIGS } from '../world/ZoneConfigs';
import { SculptBuilder } from '../world/GeometryBuilder';
import { createActorMaterial } from '../shaders/ActorShader';
import {
  KIND_CRYSTAL,
  KIND_GOLD,
  KIND_WOOD,
  createSculptMaterial,
} from '../shaders/PastelSurface';
import type { PastelEnvUniforms } from '../shaders/PastelAtmosphere';
import { Stream3D } from '../vfx/Stream3D';
import {
  CombatOverlay2D,
  type OverheadBar,
  type WorldPromptTag,
} from '../vfx/CombatOverlay2D';
import type { LoadedActorSprites } from './ActorSprites';
import type { SoundManager } from '../audio/SoundManager';
import type { ProgressionStore } from '../progression/ProgressionStore';
import {
  RO_ELEMENT_META,
  computeRoDefenseFactor,
  evaluateRoElementalDamage,
  formatRoAttrSizeTag,
  formatRoBossSubTag,
  getBestSkillAgainstRoMob,
  getRoMobById,
  type RoMobRecord,
} from '../data/mob_db';
import {
  ELEMENT_META,
  ELEMENT_ORDER,
  SKILL_ELEMENT_MAP,
  type ElementType,
  type HeroActionKey,
  type HudStateSnapshot,
  type InputSnapshot,
  type MinimapMarker,
  type SkillId,
  type ZoneId,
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
  mobId: number;
  roDef: RoMobRecord;
  kind: 'mob' | 'boss';
  elite: boolean;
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
  chasing: boolean;
  animSeed: number;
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

interface GoldenChestUnit {
  id: number;
  x: number;
  y: number;
  z: number;
  opened: boolean;
  respawnTimer: number;
  isRoyal: boolean;
  phase: number;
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
  vy: number;
  vz: number;
  age: number;
  isMini: boolean;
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
  totalSteps: number;
  cloneCount: number;
  finished: boolean;
}

interface Skill4Vortex {
  cx: number;
  cz: number;
  scaleMult: number;
  timer: number;
  tickIdx: number;
  slammed: boolean;
}

interface ActiveHomingTornado {
  x: number;
  y: number;
  z: number;
  timer: number;
  tickTimer: number;
}

interface ActiveChainBolt {
  points: Array<[number, number, number]>;
  age: number;
  duration: number;
}

interface ActiveAstralField {
  x: number;
  z: number;
  radius: number;
  timer: number;
  maxTimer: number;
  tickTimer: number;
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

export interface CombatEvents {
  onCameraImpulse: (power: number, fovKick?: number) => void;
  onZoneChanged?: (zoneId: ZoneId) => void;
}

interface InstancedActorBatch {
  mesh: THREE.InstancedMesh;
  mat: THREE.ShaderMaterial;
  dataAttr: THREE.InstancedBufferAttribute;
  tintAttr: THREE.InstancedBufferAttribute;
  frameAttr: THREE.InstancedBufferAttribute;
}

const MAX_SPECIES_SLOTS = 8;
const MAX_INSTANCES_PER_SPECIES = 10;

function makeActorQuadGeo(): THREE.BufferGeometry {
  const geo = new THREE.PlaneGeometry(1, 1);
  geo.translate(0, 0.5, 0);
  return geo;
}

function buildGoldenChestGeometry(): THREE.BufferGeometry {
  const b = new SculptBuilder();
  // Ornate curved pastel-gold & warm-oak treasure chest (1 single geometry for InstancedMesh!)
  b.box(0, 0.28, 0, 1.08, 0.54, 0.76, 0xb86f38, KIND_WOOD, 0.05);
  b.box(0, 0.62, 0, 1.12, 0.30, 0.80, 0xd48446, KIND_WOOD, 0.08);
  // Gold corner straps & trim bands
  for (const sx of [-0.42, 0, 0.42]) {
    b.box(sx, 0.42, 0, 0.13, 0.82, 0.84, 0xfacc15, KIND_GOLD, 0.03);
  }
  b.box(0, 0.52, 0, 1.16, 0.10, 0.85, 0xfde047, KIND_GOLD, 0.02);
  // Glowing star crystal lock clasp on front & top
  b.crystal(0, 0.52, 0.44, 0.16, 0.24, 0x38bdf8, 0xffffff, KIND_CRYSTAL, 6);
  b.crystal(0, 0.86, 0, 0.18, 0.26, 0xfbbf24, 0xffffff, KIND_CRYSTAL, 6);
  return b.buildGeometry();
}

function createActorBatch(
  env: PastelEnvUniforms,
  texture: THREE.Texture,
  cap: number,
  name: string,
  options: { transparent: boolean; renderOrder: number; alphaTest?: number; sheetFrames?: number },
): InstancedActorBatch {
  const geo = makeActorQuadGeo();
  const data = new Float32Array(cap * 4);
  const tint = new Float32Array(cap * 3);
  const frames = new Float32Array(cap);
  const dataAttr = new THREE.InstancedBufferAttribute(data, 4).setUsage(THREE.DynamicDrawUsage);
  const tintAttr = new THREE.InstancedBufferAttribute(tint, 3).setUsage(THREE.DynamicDrawUsage);
  const frameAttr = new THREE.InstancedBufferAttribute(frames, 1).setUsage(THREE.DynamicDrawUsage);
  geo.setAttribute('instanceData', dataAttr);
  geo.setAttribute('instanceTint', tintAttr);
  geo.setAttribute('instanceFrame', frameAttr);

  const mat = createActorMaterial(env, texture, {
    transparent: options.transparent,
    alphaTest: options.alphaTest,
    sheetFrames: options.sheetFrames ?? 1,
  });
  const mesh = new THREE.InstancedMesh(geo, mat, cap);
  mesh.name = name;
  mesh.frustumCulled = false;
  mesh.renderOrder = options.renderOrder;
  return { mesh, mat, dataAttr, tintAttr, frameAttr };
}

const _clickProj = new THREE.Vector3();

export class CombatWorld3D {
  public readonly hero = {
    x: 0.6,
    y: 2.05,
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
    combo: 0,
    comboExpire: 0,
    dodgeCharges: 1,
    dodgeRechargeTimer: 0,
    dodgeMaxCd: 1.0,
    skillCds: { 1: 0, 2: 0, 3: 0, 4: 0 } as Record<SkillId, number>,
    skillMaxCds: { 1: 3.4, 2: 5.0, 3: 6.8, 4: 11.0 } as Record<SkillId, number>,
  };

  public autoEnabled = false;

  private readonly addStream: Stream3D;
  private readonly normStream: Stream3D;

  private readonly heroBody: InstancedActorBatch;
  private readonly heroGhosts: InstancedActorBatch;
  private readonly mobSpeciesSlots: InstancedActorBatch[] = [];
  private readonly chestMesh: THREE.InstancedMesh;
  private readonly shadowMesh: THREE.InstancedMesh;

  private readonly monsters: MonsterUnit[] = [];
  private readonly chests: GoldenChestUnit[] = [];
  private readonly ghosts: AfterimageGhost[] = [];
  private readonly slashes: ActiveSlashVfx[] = [];
  private readonly rings: ActiveGroundRing[] = [];
  private readonly pillars: ActivePillarVfx[] = [];
  private readonly orbs: Skill2Orb[] = [];
  private readonly cloneStages: Skill3Stage[] = [];
  private readonly vortexes: Skill4Vortex[] = [];
  private readonly tornadoes: ActiveHomingTornado[] = [];
  private readonly chainBolts: ActiveChainBolt[] = [];
  private readonly astralFields: ActiveAstralField[] = [];
  private readonly lightningZones: LightningStrikeZone[] = [];
  private readonly chargeLanes: BossChargeLane[] = [];
  private readonly overheadBars: OverheadBar[] = [];
  private readonly worldTags: WorldPromptTag[] = [];
  private readonly minimapMarkers: MinimapMarker[] = [];

  private readonly dummy = new THREE.Object3D();
  private readonly euler = new THREE.Euler(0, 0, 0, 'YXZ');
  private readonly posVec = new THREE.Vector3();
  private readonly titleDummyCam = new THREE.PerspectiveCamera();

  private elapsed = 0;
  private hitstopTimer = 0;
  private slowMoTimer = 0;
  private portalArrivalCooldown = 2.0;
  private shrineCooldown = 0;
  private shrineBuffTimer = 0;
  private chainBoltCd = 0;
  private nextEntityId = 1;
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
    private readonly progression: ProgressionStore,
    private readonly events: CombatEvents,
  ) {
    this.addStream = new Stream3D(world.scene, true, 42000, 6);
    this.normStream = new Stream3D(world.scene, false, 16000, 4);

    this.heroBody = createActorBatch(env, sprites.hero.idle.texture, 1, 'HeroBodyOpaque', {
      transparent: false,
      renderOrder: 4,
      alphaTest: 0.36,
    });
    world.scene.add(this.heroBody.mesh);

    this.heroGhosts = createActorBatch(env, sprites.hero.slash.texture, 16, 'HeroGhostsTranslucent', {
      transparent: true,
      renderOrder: 5,
    });
    this.heroGhosts.mesh.visible = false;
    world.scene.add(this.heroGhosts.mesh);

    // Reusable 8-slot pool for active zone RO Monster & MVP Sprite Sheets (<= 7 DC per zone -> total scene < 35 DC!)
    const seedSheet = sprites.mobSheets.getSheet(1062);
    for (let s = 0; s < MAX_SPECIES_SLOTS; s++) {
      const batch = createActorBatch(
        env,
        seedSheet.texture,
        MAX_INSTANCES_PER_SPECIES,
        `RoMobSpeciesSlot_${s}`,
        {
          transparent: false,
          renderOrder: 4,
          alphaTest: 0.36,
          sheetFrames: seedSheet.frames,
        },
      );
      batch.mesh.visible = false;
      this.mobSpeciesSlots.push(batch);
      world.scene.add(batch.mesh);
    }

    // 3D Sculpted Golden Treasure Chests (all chests share 1 InstancedMesh -> 1 Draw Call!)
    const chestGeo = buildGoldenChestGeometry();
    const chestMat = createSculptMaterial(env, { doubleSide: false, cutaway: false, instanced: true });
    this.chestMesh = new THREE.InstancedMesh(chestGeo, chestMat, 8);
    this.chestMesh.name = 'GoldenTreasureChests';
    this.chestMesh.frustumCulled = false;
    this.chestMesh.renderOrder = 4;
    world.scene.add(this.chestMesh);

    const shadGeo = new THREE.PlaneGeometry(1, 1);
    shadGeo.rotateX(-Math.PI / 2);
    const shadMat = new THREE.MeshBasicMaterial({
      map: sprites.shadowTex,
      transparent: true,
      depthWrite: false,
      opacity: 0.72,
    });
    this.shadowMesh = new THREE.InstancedMesh(shadGeo, shadMat, 44);
    this.shadowMesh.name = 'ActorContactShadows';
    this.shadowMesh.frustumCulled = false;
    this.shadowMesh.renderOrder = 1;
    world.scene.add(this.shadowMesh);

    this.syncStatsFromStore(true);
    this.populateZoneEntities(world.zoneId);
    this.syncTransforms(-0.2, 0.56, 0);
  }

  public syncStatsFromStore(refillHp = false): void {
    const s = this.progression.state;
    const h = this.hero;
    h.level = s.level;
    h.exp = s.exp;
    h.expToNext = s.expToNext;
    h.maxHp = 360 + (s.level - 1) * 55;
    h.atk = 52 + (s.level - 1) * 10 + (s.jobLevel - 1) * 3;
    if (refillHp || h.hp > h.maxHp) {
      h.hp = h.maxHp;
    }
    const maxCharges = this.progression.modifiers.maxDodgeCharges;
    if (h.dodgeCharges > maxCharges) h.dodgeCharges = maxCharges;
    if (refillHp) h.dodgeCharges = maxCharges;
  }

  public resetToFreshSave(): void {
    this.progression.resetAll();
    this.shrineBuffTimer = 0;
    this.hero.combo = 0;
    this.hero.comboExpire = 0;
    this.syncStatsFromStore(true);
    this.warpToZone('southwind', true);
    this.overlay.spawnDamage(this.hero.x, this.hero.y + 3.1, this.hero.z, 0, {
      label: '存檔已重置 · 重新啟程!',
      color: '#5eead4',
    });
  }

  public claimActiveQuest(): boolean {
    const res = this.progression.claimCompletedQuest();
    if (!res) return false;
    this.sound.playLevelUp();
    this.grantExp(res.rewardExp, Math.round(res.rewardExp * 0.75));
    this.rings.push({
      x: this.hero.x,
      z: this.hero.z,
      r0: 0.6,
      r1: 5.2,
      width: 0.68,
      hex: 0xfde047,
      age: 0,
      duration: 0.48,
    });
    this.emitSparkBurst(this.hero.x, this.hero.y + 1.4, this.hero.z, 34, 0xfde047, 0x5eead4);
    this.overlay.spawnDamage(this.hero.x, this.hero.y + 3.4, this.hero.z, 0, {
      label: `懸賞達成! +${res.rewardCores}★ 星核`,
      color: '#fde047',
    });
    return true;
  }

  public warpToZone(targetZone: ZoneId, forceRebuild = false): void {
    if (!forceRebuild && this.world.zoneId === targetZone && this.monsters.length > 0) return;

    // On-demand lazy load of the destination zone's 7 RO monster sprite sheets!
    void this.sprites.mobSheets.preloadZone(targetZone);

    this.world.loadZone(targetZone);
    this.progression.setZone(targetZone);
    this.populateZoneEntities(targetZone);
    this.events.onZoneChanged?.(targetZone);

    const cfg = ZONE_CONFIGS[targetZone];
    const meta = ELEMENT_META[cfg.themeElement];
    this.sound.playSkill1Ding();
    this.rings.push({
      x: this.hero.x,
      z: this.hero.z,
      r0: 0.5,
      r1: 4.8,
      width: 0.65,
      hex: meta.hex,
      age: 0,
      duration: 0.52,
    });
    this.emitSparkBurst(this.hero.x, this.hero.y + 1.3, this.hero.z, 32, meta.hex, 0xffffff);
    this.overlay.spawnDamage(this.hero.x, this.hero.y + 3.1, this.hero.z, 0, {
      label: `抵達 · ${cfg.name}`,
      color: meta.color,
    });
  }

  private populateZoneEntities(zoneId: ZoneId): void {
    const cfg = ZONE_CONFIGS[zoneId];
    void this.sprites.mobSheets.preloadZone(zoneId);

    this.monsters.length = 0;
    this.chests.length = 0;
    this.ghosts.length = 0;
    this.slashes.length = 0;
    this.rings.length = 0;
    this.pillars.length = 0;
    this.orbs.length = 0;
    this.cloneStages.length = 0;
    this.vortexes.length = 0;
    this.tornadoes.length = 0;
    this.chainBolts.length = 0;
    this.astralFields.length = 0;
    this.lightningZones.length = 0;
    this.chargeLanes.length = 0;

    this.portalArrivalCooldown = 2.4;
    this.shrineCooldown = 0;

    const h = this.hero;
    h.x = cfg.heroSpawn.x;
    h.z = cfg.heroSpawn.z;
    h.y = getWalkableHeight(h.x, h.z);
    h.jumpY = 0;
    h.rollZ = 0;
    h.state = 'idle';
    h.actionKey = 'idle';
    h.dirX = 0;
    h.dirZ = -1;

    cfg.monsters.forEach((sp, idx) => {
      const roDef = getRoMobById(sp.mobId);
      const isElite = Boolean(sp.elite);
      const hp = roDef.hp;
      const sy = getWalkableHeight(sp.x, sp.z);
      this.monsters.push({
        id: this.nextEntityId++,
        mobId: roDef.id,
        roDef,
        kind: 'mob',
        elite: isElite,
        name: sp.eliteTitle ?? roDef.name,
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
        hp,
        maxHp: hp,
        speed: roDef.moveSpeed,
        contactDmg: roDef.atk,
        alive: true,
        chasing: false,
        animSeed: idx * 1.37,
        respawnTimer: 0,
        hitFlash: 0,
        squashX: 1,
        squashY: 1,
        hopPhase: idx * 0.85,
        attackCd: 1.0 + (idx % 4) * 0.35,
        specialCd: isElite ? 3.8 : 0,
        dashCd: 0,
        phase2: false,
      });
    });

    if (cfg.hasBoss && cfg.bossSpawn) {
      const roBoss = getRoMobById(cfg.bossSpawn.mobId);
      const bx = cfg.bossSpawn.x;
      const bz = cfg.bossSpawn.z;
      this.monsters.push({
        id: this.nextEntityId++,
        mobId: roBoss.id,
        roDef: roBoss,
        kind: 'boss',
        elite: false,
        name: `【MVP】${roBoss.name}`,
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
        hp: roBoss.hp,
        maxHp: roBoss.hp,
        speed: roBoss.moveSpeed,
        contactDmg: roBoss.atk,
        alive: true,
        chasing: false,
        animSeed: 0,
        respawnTimer: 0,
        hitFlash: 0,
        squashX: 1,
        squashY: 1,
        hopPhase: 0,
        attackCd: 1.2,
        specialCd: 3.4,
        dashCd: 5.8,
        phase2: false,
      });
    }

    cfg.chestSpots.forEach(([cx, cz], idx) => {
      this.chests.push({
        id: this.nextEntityId++,
        x: cx,
        y: getWalkableHeight(cx, cz),
        z: cz,
        opened: false,
        respawnTimer: 0,
        isRoyal: false,
        phase: idx * 1.7,
      });
    });
  }

  /** Click-to-interact with 3D Warp Portals or nearby Golden Chests on stage tap/click */
  public tryInteractAtScreenPoint(
    clientX: number,
    clientY: number,
    camera: THREE.Camera,
    viewportW: number,
    viewportH: number,
  ): boolean {
    const cfg = ZONE_CONFIGS[this.world.zoneId];

    // 1. Check 3D Warp Portals (clickable from anywhere in view!)
    for (const portal of cfg.portals) {
      const py = getWalkableHeight(portal.x, portal.z) + 1.0;
      _clickProj.set(portal.x, py, portal.z).project(camera);
      if (_clickProj.z >= -1 && _clickProj.z <= 1) {
        const sx = (_clickProj.x * 0.5 + 0.5) * viewportW;
        const sy = (-_clickProj.y * 0.5 + 0.5) * viewportH;
        if (Math.hypot(clientX - sx, clientY - sy) <= 56) {
          this.warpToZone(portal.targetZone);
          return true;
        }
      }
    }

    // 2. Check 3D Golden Chests (if within 6.5m of Hero or clicked directly)
    for (const ch of this.chests) {
      if (ch.opened) continue;
      _clickProj.set(ch.x, ch.y + 0.6, ch.z).project(camera);
      if (_clickProj.z >= -1 && _clickProj.z <= 1) {
        const sx = (_clickProj.x * 0.5 + 0.5) * viewportW;
        const sy = (-_clickProj.y * 0.5 + 0.5) * viewportH;
        if (Math.hypot(clientX - sx, clientY - sy) <= 46 && Math.hypot(ch.x - this.hero.x, ch.z - this.hero.z) <= 8.5) {
          this.openGoldenChest(ch);
          return true;
        }
      }
    }

    return false;
  }

  public cycleHeroElement(): ElementType {
    const idx = ELEMENT_ORDER.indexOf(this.hero.element);
    const next = ELEMENT_ORDER[(idx + 1) % ELEMENT_ORDER.length];
    this.hero.element = next;
    this.hero.imbueTimer = 0;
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
    const mods = this.progression.modifiers;
    const h = this.hero;

    this.portalArrivalCooldown = Math.max(0, this.portalArrivalCooldown - dt);
    this.shrineCooldown = Math.max(0, this.shrineCooldown - dt);
    this.shrineBuffTimer = Math.max(0, this.shrineBuffTimer - dt);
    this.chainBoltCd = Math.max(0, this.chainBoltCd - dt);

    const cdRate = this.shrineBuffTimer > 0 ? 2.0 : 1.0;

    // Multi-charge dodge regeneration (Tech Surv-2 unlocks 2 charges!)
    if (h.dodgeCharges < mods.maxDodgeCharges) {
      h.dodgeRechargeTimer += dt * cdRate;
      if (h.dodgeRechargeTimer >= h.dodgeMaxCd) {
        h.dodgeRechargeTimer -= h.dodgeMaxCd;
        h.dodgeCharges = Math.min(mods.maxDodgeCharges, h.dodgeCharges + 1);
        if (h.dodgeCharges >= mods.maxDodgeCharges) {
          h.dodgeRechargeTimer = 0;
        }
      }
    } else {
      h.dodgeRechargeTimer = 0;
    }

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
      h.skillCds[sid] = Math.max(0, h.skillCds[sid] - dt * cdRate);
    }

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
      const manualMove = Boolean(input && Math.hypot(input.moveX, input.moveY) > 0.14);
      const effectiveInput = this.autoEnabled ? this.computeAutoAiInput(input, camYaw) : input;
      if (effectiveInput) {
        this.updateHero(worldDt, effectiveInput, camYaw);
      }
      this.updateWorldInteractions(worldDt, manualMove);
      this.updateMonsters(worldDt);
    } else {
      h.hitFlash = Math.max(0, h.hitFlash - dt * 2);
    }

    this.updateSkillTimelines(dt);
    this.syncTransforms(camYaw, camPitch, dt);
    this.renderVfxStreams(dt, camYaw);
  }

  private updateWorldInteractions(dt: number, manualMove: boolean): void {
    const h = this.hero;
    const cfg = ZONE_CONFIGS[this.world.zoneId];

    // 1. Update Golden Chest respawns & proximity auto-open
    for (let i = this.chests.length - 1; i >= 0; i--) {
      const ch = this.chests[i];
      if (ch.opened) {
        if (ch.isRoyal) {
          this.chests.splice(i, 1);
          continue;
        }
        ch.respawnTimer -= dt;
        if (ch.respawnTimer <= 0) {
          ch.opened = false;
          this.emitSparkBurst(ch.x, ch.y + 0.8, ch.z, 14, 0xfde047, 0xffffff);
        }
        continue;
      }
      if (Math.hypot(h.x - ch.x, h.z - ch.z) <= 2.15) {
        this.openGoldenChest(ch);
      }
    }

    // 2. Blessing Buff Shrine touch activation (20s 2x Attack Speed + 2x Cooldown Recovery!)
    if (this.shrineCooldown <= 0) {
      const sx = cfg.shrinePos.x;
      const sz = cfg.shrinePos.z;
      if (Math.hypot(h.x - sx, h.z - sz) <= 2.25) {
        this.shrineCooldown = 32.0;
        this.shrineBuffTimer = 20.0;
        this.sound.playLevelUp();
        const sy = getWalkableHeight(sx, sz);
        this.pillars.push({ x: sx, y: sy, z: sz, height: 9.5, radius: 1.15, hex: 0x4ade80, age: 0, duration: 0.65 });
        this.rings.push({ x: sx, z: sz, r0: 0.5, r1: 5.0, width: 0.65, hex: 0xfde047, age: 0, duration: 0.48 });
        this.emitSparkBurst(sx, sy + 1.5, sz, 36, 0x4ade80, 0xfde047);
        this.overlay.spawnDamage(sx, sy + 3.2, sz, 0, {
          label: '星神狂熱! 20秒攻速加倍·減CD',
          color: '#4ade80',
        });
      }
    }

    // 3. Walk-in 3D Warp Portal transition (manual walk-in only when AUTO is grinding, so AFK doesn't wander out of zone)
    if (
      (!this.autoEnabled || manualMove) &&
      this.portalArrivalCooldown <= 0 &&
      h.state !== 'skill3' &&
      h.state !== 'skill4'
    ) {
      for (const portal of cfg.portals) {
        if (Math.hypot(h.x - portal.x, h.z - portal.z) <= 1.85) {
          this.warpToZone(portal.targetZone);
          return;
        }
      }
    }
  }

  private openGoldenChest(ch: GoldenChestUnit): void {
    if (ch.opened) return;
    ch.opened = true;
    ch.respawnTimer = 26.0;

    const mods = this.progression.modifiers;
    const bonusCore = ch.isRoyal ? 2 : mods.rewardMult > 1.1 && Math.random() < 0.45 ? 2 : 1;
    const goldGain = Math.round((ch.isRoyal ? 160 : 72) * mods.rewardMult);
    const expGain = Math.round((ch.isRoyal ? 140 : 65) * mods.rewardMult);

    this.sound.playLevelUp();
    this.progression.addStarCores(bonusCore);
    this.progression.addGold(goldGain);
    this.progression.recordChestOpened();
    this.grantExp(expGain);

    this.pillars.push({
      x: ch.x,
      y: ch.y,
      z: ch.z,
      height: ch.isRoyal ? 12 : 8.5,
      radius: 1.1,
      hex: 0xfacc15,
      age: 0,
      duration: 0.62,
    });
    this.rings.push({
      x: ch.x,
      z: ch.z,
      r0: 0.4,
      r1: 4.4,
      width: 0.62,
      hex: 0xfde047,
      age: 0,
      duration: 0.45,
    });
    this.emitSparkBurst(ch.x, ch.y + 1.0, ch.z, 42, 0xfde047, 0x5eead4);
    this.world.addTransientLight(ch.x, ch.y + 1.3, ch.z, 11.5, [1.0, 0.85, 0.3], 1.35);
    this.overlay.spawnDamage(ch.x, ch.y + 2.5, ch.z, 0, {
      label: `寶箱開啟! +${bonusCore}★星核 +${goldGain}星幣`,
      color: '#fde047',
    });
  }

  public renderOverlay(dt: number, camera: THREE.Camera): void {
    this.overheadBars.length = 0;
    this.worldTags.length = 0;
    const h = this.hero;
    const cfg = ZONE_CONFIGS[this.world.zoneId];

    for (const m of this.monsters) {
      if (!m.alive || m.kind !== 'mob') continue;
      if (Math.hypot(m.x - h.x, m.z - h.z) > 23) continue;
      const roMeta = RO_ELEMENT_META[m.roDef.element.type];
      const sheet = this.sprites.mobSheets.getSheet(m.mobId);
      const eliteScale = m.elite ? 1.18 : 1.0;
      const spH = sheet.worldHeight * eliteScale;
      const attrSizeTag = formatRoAttrSizeTag(m.roDef);
      this.overheadBars.push({
        wx: m.x,
        wy: m.y + m.jumpY + spH + 0.18,
        wz: m.z,
        ratio: m.hp / m.maxHp,
        widthPx: m.elite ? 58 : 42,
        fillColor: m.elite ? '#facc15' : roMeta.color,
        badgeLabel: `${roMeta.label}${m.roDef.element.level}`,
        badgeColor: roMeta.color,
        badgeStroke: roMeta.stroke,
        roHeaderTag: m.elite ? `👑 ${attrSizeTag} ${m.name}` : `${attrSizeTag} ${m.name}`,
        isElite: m.elite,
      });
    }

    for (const portal of cfg.portals) {
      if (Math.hypot(portal.x - h.x, portal.z - h.z) <= 22) {
        const py = getWalkableHeight(portal.x, portal.z);
        this.worldTags.push({
          wx: portal.x,
          wy: py + 2.55,
          wz: portal.z,
          text: `🌀 ${portal.label}`,
          bgColor: 'rgba(15, 23, 42, 0.82)',
          borderColor: '#7dd3fc',
          textColor: '#e0f2fe',
        });
      }
    }

    for (const ch of this.chests) {
      if (ch.opened) continue;
      if (Math.hypot(ch.x - h.x, ch.z - h.z) <= 19) {
        this.worldTags.push({
          wx: ch.x,
          wy: ch.y + 1.55,
          wz: ch.z,
          text: ch.isRoyal ? '👑 王者黃金寶箱' : '★ 黃金寶箱',
          bgColor: 'rgba(66, 32, 6, 0.85)',
          borderColor: '#fde047',
          textColor: '#fef08a',
        });
      }
    }

    if (this.shrineCooldown <= 0) {
      const sx = cfg.shrinePos.x;
      const sz = cfg.shrinePos.z;
      if (Math.hypot(sx - h.x, sz - h.z) <= 19) {
        this.worldTags.push({
          wx: sx,
          wy: getWalkableHeight(sx, sz) + 2.65,
          wz: sz,
          text: '✦ 祈福神殿 (攻速2x)',
          bgColor: 'rgba(6, 58, 42, 0.84)',
          borderColor: '#4ade80',
          textColor: '#bbf7d0',
        });
      }
    }

    this.overlay.updateAndRender(dt, camera, this.overheadBars, this.worldTags);
  }

  private updateMonstersIdle(dt: number): void {
    for (const m of this.monsters) {
      if (!m.alive) continue;
      m.chasing = false;
      m.hopPhase += dt * (m.kind === 'boss' ? 1.8 : 2.6);
      const breathe = Math.sin(m.hopPhase);
      m.jumpY = 0;
      m.squashX = 1 + breathe * (m.kind === 'boss' ? 0.018 : 0.03);
      m.squashY = 1 - breathe * (m.kind === 'boss' ? 0.018 : 0.03);
    }
  }

  private computeAutoAiInput(manual: InputSnapshot | null, camYaw: number): InputSnapshot {
    if (manual && (manual.isManualMoving || manual.attackPressed || manual.dodgePressed || manual.skillPressed)) {
      return manual;
    }

    const h = this.hero;
    const mods = this.progression.modifiers;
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
      const triggerFrac = mods.smartAutoLoot ? 0.25 : 0.42;
      if (d < lz.radius + 0.9 && h.dodgeCharges > 0 && lz.elapsed > lz.delay * triggerFrac) {
        const outX = d > 0.05 ? dx / d : 1;
        const outZ = d > 0.05 ? dz / d : 0;
        const scr = this.worldToScreenDir(outX, outZ, camYaw);
        moveX = scr.x;
        moveY = scr.y;
        dodgePressed = true;
        break;
      }
    }

    // Smart Auto (Tech Surv-4): also dodge sideways out of Boss charge lanes!
    if (!dodgePressed && mods.smartAutoLoot && h.dodgeCharges > 0) {
      for (const cl of this.chargeLanes) {
        if (cl.charging) continue;
        const relX = h.x - cl.x0;
        const relZ = h.z - cl.z0;
        const along = relX * cl.dx + relZ * cl.dz;
        const perp = relX * -cl.dz + relZ * cl.dx;
        if (along > -1.0 && along < cl.length + 1.0 && Math.abs(perp) < 1.85) {
          const sideSign = perp >= 0 ? 1 : -1;
          const scr = this.worldToScreenDir(-cl.dz * sideSign, cl.dx * sideSign, camYaw);
          moveX = scr.x;
          moveY = scr.y;
          dodgePressed = true;
          break;
        }
      }
    }

    // Smart Auto (Tech Surv-4): prioritize looting nearby unopened Golden Chests or ready Buff Shrine!
    if (!dodgePressed && mods.smartAutoLoot) {
      let lootTarget: { x: number; z: number } | null = null;
      let bestLootD = 16.5;
      for (const ch of this.chests) {
        if (ch.opened) continue;
        const d = Math.hypot(ch.x - h.x, ch.z - h.z);
        if (d < bestLootD) {
          bestLootD = d;
          lootTarget = ch;
        }
      }
      if (!lootTarget && this.shrineCooldown <= 0 && this.shrineBuffTimer <= 2) {
        const sp = ZONE_CONFIGS[this.world.zoneId].shrinePos;
        const sd = Math.hypot(sp.x - h.x, sp.z - h.z);
        if (sd < 14.0) lootTarget = sp;
      }
      if (lootTarget) {
        const dx = lootTarget.x - h.x;
        const dz = lootTarget.z - h.z;
        const dist = Math.hypot(dx, dz) || 1;
        const scr = this.worldToScreenDir(dx / dist, dz / dist, camYaw);
        return {
          moveX: scr.x,
          moveY: scr.y,
          attackPressed: false,
          attackHeld: false,
          dodgePressed: false,
          skillPressed: null,
          aimDirX: 1,
          aimDirY: 0,
          hasAimOverride: false,
          isManualMoving: true,
        };
      }
    }

    // 2. Acquire nearest living enemy & prefer RO elemental counter skill when ready
    const target = this.findNearestEnemy(h.x, h.z, 28);
    if (target && !dodgePressed) {
      const dx = target.x - h.x;
      const dz = target.z - h.z;
      const dist = Math.hypot(dx, dz);
      const scr = this.worldToScreenDir(dx / (dist || 1), dz / (dist || 1), camYaw);

      if (dist > 2.35) {
        moveX = scr.x;
        moveY = scr.y;
      }

      if (dist <= 6.8) {
        const preferred = getBestSkillAgainstRoMob(target.roDef);
        if (h.skillCds[preferred] <= 0 && dist <= 5.8) {
          skillPressed = preferred;
        } else if (h.skillCds[4] <= 0 && dist <= 5.8) {
          skillPressed = 4;
        } else if (h.skillCds[2] <= 0) {
          skillPressed = 2;
        } else if (h.skillCds[3] <= 0 && dist <= 5.4) {
          skillPressed = 3;
        } else if (h.skillCds[1] <= 0 && dist <= 7.2) {
          skillPressed = 1;
        }
      }
      if (dist <= 3.3 && !skillPressed) {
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
    const mods = this.progression.modifiers;
    const hasMove = Math.hypot(input.moveX, input.moveY) > 0.06;
    if (hasMove) {
      const wDir = this.screenToWorldDir(input.moveX, input.moveY, camYaw);
      h.dirX = wDir.x;
      h.dirZ = wDir.z;
      const scrX = wDir.x * Math.cos(camYaw) - wDir.z * Math.sin(camYaw);
      if (Math.abs(scrX) > 0.08) h.facing = scrX >= 0 ? 1 : -1;
    }

    if (input.dodgePressed && h.dodgeCharges > 0 && h.state !== 'skill4') {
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

      const speed = this.shrineBuffTimer > 0 ? 8.4 : 7.4;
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

        this.footDustAccum += dt;
        if (this.footDustAccum >= 0.16) {
          this.footDustAccum = 0;
          this.emitFootDust(h.x - h.dirX * 0.35, h.y, h.z - h.dirZ * 0.35);
        }
      } else {
        h.state = 'idle';
        h.actionKey = 'idle';
        h.jumpY = 0;
        h.rollZ *= Math.exp(-dt * 14);
        h.squashX = 1 + Math.sin(this.elapsed * 2.8) * 0.022;
        h.squashY = 1 - Math.sin(this.elapsed * 2.8) * 0.022;
      }
      return;
    }

    h.stateTimer += dt;
    const p = h.stateDuration > 0 ? Math.min(1, h.stateTimer / h.stateDuration) : 1;

    if (h.state === 'attack') {
      const stepSpeed = h.comboStep === 1 ? 6.4 : 4.2;
      const moveAmt = stepSpeed * (1 - p) * dt;
      const res = resolveWalkableMove(h.x, h.z, h.x + h.dirX * moveAmt, h.z + h.dirZ * moveAmt, 0.45);
      h.x = res.x;
      h.z = res.z;
      h.y = res.y;
      const isFinisher = h.comboStep === 1;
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

        let spawnedTornadoThisDash = false;
        for (const m of this.monsters) {
          if (!m.alive || this.skill1HitIds.has(m.id)) continue;
          const hitRad = m.kind === 'boss' ? 3.5 : m.elite ? 2.8 : 2.35;
          if (Math.hypot(m.x - h.x, m.z - h.z) <= hitRad) {
            this.skill1HitIds.add(m.id);
            this.sound.playSkill1Ding();
            this.damageMonster(m, h.atk * 2.45, true, this.skill1DirX, this.skill1DirZ, 6.2, 4.2, 0.065, 'wind');
            this.emitSparkBurst(m.x, m.y + 1.0, m.z, 22, 0x5eead4, 0x72f6ff);

            // Tech Wind-3 Morph: Spawn 3-second 3D Homing Cyan Tornado on hit!
            if (mods.skill1Tornado && !spawnedTornadoThisDash && this.tornadoes.length < 3) {
              spawnedTornadoThisDash = true;
              this.tornadoes.push({
                x: m.x,
                y: m.y,
                z: m.z,
                timer: 3.0,
                tickTimer: 0.12,
              });
            }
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
    const mods = this.progression.modifiers;
    this.aimAtNearestEnemy(camYaw, 7.8);
    const step = h.comboStep;
    const elem = h.element;
    const elemMeta = ELEMENT_META[elem];

    const speedMult = mods.atkSpeedMult * (this.shrineBuffTimer > 0 ? 1.85 : 1.0);
    const slashMult = mods.slashScaleMult;

    h.state = 'attack';
    h.actionKey = 'slash';
    h.stateTimer = 0;
    h.stateDuration = (step === 3 ? 0.30 : 0.21) / speedMult;
    h.comboResetTimer = 0.78;
    h.comboStep = (step % 3) + 1;

    this.sound.playSlash(step);

    const aimAng = Math.atan2(h.dirZ, h.dirX);
    const rad = (step === 3 ? 3.55 : step === 2 ? 2.85 : 2.55) * slashMult;
    const sweep = step === 3 ? Math.PI * 1.92 : Math.PI * 1.08;
    const startAng = step === 3 ? aimAng : aimAng - sweep * 0.5;
    const tiltX = step === 1 ? 0.32 : step === 2 ? -0.34 : 0.12;
    const tiltZ = step === 1 ? -0.22 : step === 2 ? 0.24 : -0.14;

    this.slashes.push({
      cx: h.x + h.dirX * (step === 3 ? 0.3 : 0.85),
      cy: h.y + 1.08,
      cz: h.z + h.dirZ * (step === 3 ? 0.3 : 0.85),
      radius: rad,
      width: (step === 3 ? 1.15 : 0.82) * slashMult,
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
        r1: 4.1 * slashMult,
        width: 0.58,
        hex: elemMeta.hex,
        age: 0,
        duration: 0.32,
      });
      this.world.addTransientLight(h.x, h.y + 1.2, h.z, 10.5, elemMeta.lightRgb, 0.95);
    }

    // Attack also pops open nearby 3D Golden Chests!
    for (const ch of this.chests) {
      if (!ch.opened && Math.hypot(ch.x - h.x, ch.z - h.z) <= 3.4) {
        this.openGoldenChest(ch);
      }
    }

    const reach = (step === 3 ? 3.85 : 3.05) * slashMult;
    let hitAny = false;
    for (const m of this.monsters) {
      if (!m.alive) continue;
      const dx = m.x - h.x;
      const dz = m.z - h.z;
      const dist = Math.hypot(dx, dz);
      const extra = m.kind === 'boss' ? 1.4 : m.elite ? 0.85 : 0.55;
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
    const mods = this.progression.modifiers;
    if (Math.hypot(h.dirX, h.dirZ) < 0.1) {
      this.aimAtNearestEnemy(camYaw, 10);
    }

    const originX = h.x;
    const originY = h.y;
    const originZ = h.z;

    h.state = 'dodge';
    h.actionKey = 'run';
    h.stateTimer = 0;
    h.stateDuration = 0.24;
    h.dodgeCharges = Math.max(0, h.dodgeCharges - 1);
    h.invulnTimer = 0.32;
    this.dashTrailAccum = 0.05;
    this.sound.playDodge();

    this.rings.push({
      x: originX,
      z: originZ,
      r0: 0.4,
      r1: mods.dodgeWindBlast ? 3.8 : 2.3,
      width: mods.dodgeWindBlast ? 0.62 : 0.35,
      hex: mods.dodgeWindBlast ? 0x5eead4 : 0xbae6fd,
      age: 0,
      duration: 0.32,
    });

    // Tech Wind-2 Morph: Explosive 3D Wind-Blast Afterimage left behind at origin!
    if (mods.dodgeWindBlast) {
      this.ghosts.push({
        x: originX,
        y: originY,
        z: originZ,
        facing: h.facing,
        rollZ: 0,
        scaleX: 1.12,
        scaleY: 1.08,
        action: 'ultimate',
        age: 0,
        duration: 0.45,
        tint: [0.35, 1.0, 0.92],
      });
      this.pillars.push({
        x: originX,
        y: originY,
        z: originZ,
        height: 4.8,
        radius: 0.75,
        hex: 0x5eead4,
        age: 0,
        duration: 0.36,
      });
      this.emitSparkBurst(originX, originY + 1.0, originZ, 26, 0x5eead4, 0x76f6ff);
      this.world.addTransientLight(originX, originY + 1.2, originZ, 10, ELEMENT_META.wind.lightRgb, 1.2);

      for (const m of this.monsters) {
        if (!m.alive) continue;
        const dx = m.x - originX;
        const dz = m.z - originZ;
        const dist = Math.hypot(dx, dz);
        if (dist <= 3.7) {
          this.damageMonster(
            m,
            h.atk * 1.65,
            true,
            dist > 0.05 ? dx / dist : -h.dirX,
            dist > 0.05 ? dz / dist : -h.dirZ,
            5.2,
            3.4,
            0.04,
            'wind',
          );
        }
      }
    }
  }

  private startSkill(id: SkillId, camYaw: number): void {
    const h = this.hero;
    const mods = this.progression.modifiers;
    this.aimAtNearestEnemy(camYaw, 14);
    h.skillCds[id] = h.skillMaxCds[id];

    const skillElem = SKILL_ELEMENT_MAP[id];
    const elemMeta = ELEMENT_META[skillElem];
    h.element = skillElem;
    h.imbueTimer = 5.0;
    h.actionKey = 'ultimate';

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
        vy: 0,
        vz: h.dirZ * 16.5,
        age: 0,
        isMini: false,
        detonated: false,
        stormTimer: 0,
        tickTimer: 0,
      });
    } else if (id === 3) {
      h.state = 'skill3';
      h.stateTimer = 0;
      h.stateDuration = 0.74;
      h.invulnTimer = 0.78;
      const target = this.findNearestEnemy(h.x, h.z, 12);
      const cx = target ? target.x : h.x + h.dirX * 3.5;
      const cz = target ? target.z : h.z + h.dirZ * 3.5;
      const cy = getWalkableHeight(cx, cz);
      const cloneCount = 3 + mods.skill3ExtraClones; // 3 base -> 5 clones with wind_4!
      this.sound.playSkill3Cast();
      this.cloneStages.push({
        cx,
        cy,
        cz,
        timer: 0,
        step: 0,
        totalSteps: cloneCount * 2,
        cloneCount,
        finished: false,
      });
    } else if (id === 4) {
      h.state = 'skill4';
      h.stateTimer = 0;
      h.stateDuration = 0.92;
      h.invulnTimer = 1.05;
      const target = this.findNearestEnemy(h.x, h.z, 12);
      const cx = target ? target.x : h.x + h.dirX * 2.5;
      const cz = target ? target.z : h.z + h.dirZ * 2.5;
      this.sound.playSkill4Vortex();
      this.vortexes.push({
        cx,
        cz,
        scaleMult: mods.skill4ExpandedField ? 1.4 : 1.0,
        timer: 0,
        tickIdx: 0,
        slammed: false,
      });
    }
  }

  private updateSkillTimelines(dt: number): void {
    const h = this.hero;
    const mods = this.progression.modifiers;

    for (let i = this.ghosts.length - 1; i >= 0; i--) {
      this.ghosts[i].age += dt;
      if (this.ghosts[i].age >= this.ghosts[i].duration) this.ghosts.splice(i, 1);
    }
    for (let i = this.slashes.length - 1; i >= 0; i--) {
      this.slashes[i].age += dt;
      if (this.slashes[i].age >= this.slashes[i].duration) this.slashes.splice(i, 1);
    }
    for (let i = this.rings.length - 1; i >= 0; i--) {
      this.rings[i].age += dt;
      if (this.rings[i].age >= this.rings[i].duration) this.rings.splice(i, 1);
    }
    for (let i = this.pillars.length - 1; i >= 0; i--) {
      this.pillars[i].age += dt;
      if (this.pillars[i].age >= this.pillars[i].duration) this.pillars.splice(i, 1);
    }
    for (let i = this.chainBolts.length - 1; i >= 0; i--) {
      this.chainBolts[i].age += dt;
      if (this.chainBolts[i].age >= this.chainBolts[i].duration) this.chainBolts.splice(i, 1);
    }

    // Tech Wind-3: 3-Second Homing 3D Cyan Tornadoes!
    for (let i = this.tornadoes.length - 1; i >= 0; i--) {
      const t = this.tornadoes[i];
      t.timer -= dt;
      t.tickTimer -= dt;
      const target = this.findNearestEnemy(t.x, t.z, 14);
      if (target) {
        const dx = target.x - t.x;
        const dz = target.z - t.z;
        const dist = Math.hypot(dx, dz);
        if (dist > 0.35) {
          const step = 5.4 * dt;
          const res = resolveWalkableMove(t.x, t.z, t.x + (dx / dist) * step, t.z + (dz / dist) * step, 0.35);
          t.x = res.x;
          t.z = res.z;
          t.y = res.y;
        }
      }
      this.world.addTransientLight(t.x, t.y + 1.4, t.z, 9.5, ELEMENT_META.wind.lightRgb, 0.9);
      if (Math.random() < 0.7) {
        const a = Math.random() * Math.PI * 2;
        this.world.glows.put(
          t.x + Math.cos(a) * 1.1,
          t.y + Math.random() * 2.8,
          t.z + Math.sin(a) * 1.1,
          0.32,
          0x5eead4,
          0.85,
          1,
          1,
        );
      }
      if (t.tickTimer <= 0) {
        t.tickTimer = 0.32;
        for (const m of this.monsters) {
          if (!m.alive) continue;
          const dx = t.x - m.x;
          const dz = t.z - m.z;
          const dist = Math.hypot(dx, dz);
          if (dist <= 2.85) {
            this.damageMonster(m, h.atk * 0.65, false, dx / (dist || 1), dz / (dist || 1), 1.8, 1.8, 0, 'wind');
          }
        }
      }
      if (t.timer <= 0) this.tornadoes.splice(i, 1);
    }

    // Tech Star-4: 4-Second Lingering Scorch/Shock Astral Field!
    for (let i = this.astralFields.length - 1; i >= 0; i--) {
      const f = this.astralFields[i];
      f.timer -= dt;
      f.tickTimer -= dt;
      const fy = getWalkableHeight(f.x, f.z);
      this.world.addTransientLight(f.x, fy + 1.1, f.z, f.radius * 1.8, [0.45, 0.75, 1.0], 1.1 * (f.timer / f.maxTimer));
      if (Math.random() < 0.85) {
        const a = Math.random() * Math.PI * 2;
        const r = Math.sqrt(Math.random()) * f.radius;
        this.world.glows.put(
          f.x + Math.cos(a) * r,
          fy + 0.25 + Math.random() * 1.4,
          f.z + Math.sin(a) * r,
          0.34,
          Math.random() < 0.5 ? 0x60a5fa : 0xe879f9,
          0.9,
          1,
          1,
        );
      }
      if (f.tickTimer <= 0) {
        f.tickTimer = 0.42;
        for (const m of this.monsters) {
          if (!m.alive) continue;
          if (Math.hypot(m.x - f.x, m.z - f.z) <= f.radius) {
            this.damageMonster(m, h.atk * 0.72, false, 0, 0, 0.5, 0.8, 0, 'water');
          }
        }
      }
      if (f.timer <= 0) this.astralFields.splice(i, 1);
    }

    // Skill 2: Blazing Spiral Orb + Tech Star-2 3-Way Sub-Orb Fission!
    const fireMeta = ELEMENT_META.fire;
    for (let i = this.orbs.length - 1; i >= 0; i--) {
      const o = this.orbs[i];
      o.age += dt;
      if (!o.detonated) {
        o.x += o.vx * dt;
        o.z += o.vz * dt;
        const groundY = getWalkableHeight(o.x, o.z);
        if (o.isMini) {
          o.y += o.vy * dt;
          o.vy -= 18.0 * dt;
        } else {
          o.y = groundY + 1.25;
        }
        const sz = o.isMini ? 0.65 : 1.1 + o.age * 1.4;
        this.world.addTransientLight(o.x, o.y + 0.4, o.z, o.isMini ? 8 : 12, fireMeta.lightRgb, o.isMini ? 0.85 : 1.2);
        this.world.glows.put(o.x, o.y, o.z, sz, 0xfb923c, 0.92, 1, 1);
        this.world.glows.put(o.x, o.y, o.z, sz * 1.6, 0x6ef6ff, 0.48, 1, 0);

        const hit = !o.isMini
          ? this.monsters.some(
              (m) => m.alive && Math.hypot(m.x - o.x, m.z - o.z) <= (m.kind === 'boss' ? 2.6 : 1.55),
            )
          : o.y <= groundY + 0.35 || o.age >= 0.42;

        if (hit || (!o.isMini && o.age >= 0.55)) {
          o.detonated = true;
          o.y = groundY + 1.1;
          o.stormTimer = o.isMini ? 0.32 : 0.95;
          o.tickTimer = 0.24;
          this.sound.playSkill2Detonate();
          this.events.onCameraImpulse(o.isMini ? 0.12 : 0.24, o.isMini ? 0.8 : 1.8);
          const blastRad = o.isMini ? 3.2 : 5.2;
          this.rings.push({ x: o.x, z: o.z, r0: 0.4, r1: blastRad, width: o.isMini ? 0.55 : 0.82, hex: 0xfb923c, age: 0, duration: 0.42 });
          this.emitSparkBurst(o.x, o.y, o.z, o.isMini ? 24 : 55, 0xfb923c, 0xffe485);

          for (const m of this.monsters) {
            if (!m.alive) continue;
            const dx = m.x - o.x;
            const dz = m.z - o.z;
            const dist = Math.hypot(dx, dz);
            if (dist <= blastRad) {
              this.damageMonster(
                m,
                h.atk * (o.isMini ? 1.45 : 2.65),
                true,
                dist > 0.05 ? dx / dist : 0,
                dist > 0.05 ? dz / dist : 1,
                o.isMini ? 2.8 : 4.2,
                o.isMini ? 3.2 : 5.4,
                o.isMini ? 0.03 : 0.068,
                'fire',
              );
            }
          }

          // Tech Star-2 Morph: Split into 3 secondary mini spiral orbs at 120°!
          if (!o.isMini && mods.skill2SplitOrbs) {
            const baseA = Math.random() * Math.PI * 2;
            for (let k = 0; k < 3; k++) {
              const a = baseA + (k * Math.PI * 2) / 3;
              this.orbs.push({
                x: o.x,
                y: groundY + 1.25,
                z: o.z,
                vx: Math.cos(a) * 8.6,
                vy: 4.8,
                vz: Math.sin(a) * 8.6,
                age: 0,
                isMini: true,
                detonated: false,
                stormTimer: 0,
                tickTimer: 0,
              });
            }
          }
        }
      } else {
        o.stormTimer -= dt;
        o.tickTimer -= dt;
        if (!o.isMini) {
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
        }
        if (o.stormTimer <= 0) this.orbs.splice(i, 1);
      }
    }

    // Skill 3: Mirror Clones Thunder-Slash (3 Clones base -> 5 Clones Star Pentagram with Tech Wind-4!)
    const thMeta = ELEMENT_META.thunder;
    for (let i = this.cloneStages.length - 1; i >= 0; i--) {
      const s = this.cloneStages[i];
      s.timer += dt;
      const interval = 0.52 / s.totalSteps;
      while (s.step < s.totalSteps && s.timer >= s.step * interval) {
        const idx = s.step++;
        const cloneIdx = idx % s.cloneCount;
        const ang = (cloneIdx / s.cloneCount) * Math.PI * 2 + (idx >= s.cloneCount ? 0.36 : 0.0);
        const radDist = s.cloneCount >= 5 ? 2.55 : 2.1;
        const gx = s.cx + Math.cos(ang) * radDist;
        const gz = s.cz + Math.sin(ang) * radDist;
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
          duration: 0.28,
          tint: idx % 2 === 0 ? [0.46, 0.94, 1.0] : [0.88, 0.56, 1.0],
        });
        this.slashes.push({
          cx: s.cx,
          cy: gy + 1.05,
          cz: s.cz,
          radius: s.cloneCount >= 5 ? 3.55 : 3.1,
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
          if (Math.hypot(m.x - s.cx, m.z - s.cz) <= (s.cloneCount >= 5 ? 4.8 : 4.35)) {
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
        this.rings.push({ x: s.cx, z: s.cz, r0: 0.6, r1: s.cloneCount >= 5 ? 5.4 : 4.5, width: 0.72, hex: 0xc084fc, age: 0, duration: 0.38 });
        this.emitSparkBurst(s.cx, h.y + 1.0, s.cz, 34, 0xe879f9, 0x76f6ff);
        for (const m of this.monsters) {
          if (!m.alive) continue;
          const dx = m.x - s.cx;
          const dz = m.z - s.cz;
          const dist = Math.hypot(dx, dz);
          if (dist <= (s.cloneCount >= 5 ? 5.2 : 4.6)) {
            this.damageMonster(m, h.atk * 2.35, true, dx / (dist || 1), dz / (dist || 1), 6.5, 5.2, 0.075, 'thunder');
          }
        }
        this.cloneStages.splice(i, 1);
      }
    }

    // Skill 4: Galaxy Vortex -> Slow-Mo -> Light Pillar (+ Tech Star-4 40% Expansion & 4s Lingering Field!)
    const waterMeta = ELEMENT_META.water;
    for (let i = this.vortexes.length - 1; i >= 0; i--) {
      const v = this.vortexes[i];
      v.timer += dt;
      const vxY = getWalkableHeight(v.cx, v.cz);
      const radMax = 7.8 * v.scaleMult;
      this.world.addTransientLight(v.cx, vxY + 1.6, v.cz, 19 * v.scaleMult, waterMeta.lightRgb, 1.48);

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
            if (dist <= radMax) {
              const pull = dist > 0.6 ? 2.8 : 0;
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
        this.pillars.push({
          x: v.cx,
          y: slamRes.y,
          z: v.cz,
          height: 14.5,
          radius: 1.85 * v.scaleMult,
          hex: 0x38bdf8,
          age: 0,
          duration: 0.78,
        });
        this.rings.push({ x: v.cx, z: v.cz, r0: 0.8, r1: 8.2 * v.scaleMult, width: 1.05, hex: 0x67f2ff, age: 0, duration: 0.54 });
        this.rings.push({ x: v.cx, z: v.cz, r0: 0.5, r1: 6.4 * v.scaleMult, width: 0.78, hex: 0x60a5fa, age: 0, duration: 0.46 });
        this.emitSparkBurst(v.cx, slamRes.y + 1.2, v.cz, 95, 0x60a5fa, 0x74f5ff);

        if (v.scaleMult > 1.1) {
          this.astralFields.push({
            x: v.cx,
            z: v.cz,
            radius: 6.4,
            timer: 4.0,
            maxTimer: 4.0,
            tickTimer: 0.35,
          });
        }

        for (const m of this.monsters) {
          if (!m.alive) continue;
          const dx = m.x - v.cx;
          const dz = m.z - v.cz;
          const dist = Math.hypot(dx, dz);
          if (dist <= 8.0 * v.scaleMult) {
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

    for (const m of this.monsters) {
      if (!m.alive) {
        m.chasing = false;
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
          this.emitSparkBurst(m.x, m.y + 0.8, m.z, 12, RO_ELEMENT_META[m.roDef.element.type].hex, 0xffffff);
        }
        continue;
      }

      m.hitFlash = Math.max(0, m.hitFlash - dt * 5.0);
      m.attackCd = Math.max(0, m.attackCd - dt);
      m.specialCd = Math.max(0, m.specialCd - dt);
      m.dashCd = Math.max(0, m.dashCd - dt);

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
        const aggroRad = m.elite ? 15.0 : 11.5;
        const chasing = dist < aggroRad && dist > 1.45;
        m.chasing = chasing;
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
        if (m.elite && dist < 8.5 && m.specialCd <= 0) {
          m.specialCd = 5.2;
          this.lightningZones.push({
            x: h.x,
            z: h.z,
            radius: 2.1,
            elapsed: 0,
            delay: 1.25,
            struck: false,
          });
        }
        if (dist <= (m.elite ? 1.95 : 1.65) && m.attackCd <= 0 && h.invulnTimer <= 0) {
          m.attackCd = 1.45;
          this.damageHero(m.contactDmg);
        }
        m.hopPhase += dt * (chasing ? 5.2 : 2.2);
        const hop = Math.max(0, Math.sin(m.hopPhase));
        if (m.vy === 0 && m.jumpY <= 0.12) {
          m.jumpY = chasing ? hop * 0.08 : 0;
        }
        m.squashX = 1 + (0.5 - hop) * (chasing ? 0.05 : 0.02);
        m.squashY = 1 - (0.5 - hop) * (chasing ? 0.05 : 0.02);
      } else {
        const bossElemMeta = RO_ELEMENT_META[m.roDef.element.type];
        if (!m.phase2 && m.hp <= m.maxHp * 0.5) {
          m.phase2 = true;
          this.sound.playBossWarn();
          this.rings.push({ x: m.x, z: m.z, r0: 0.8, r1: 7.2, width: 0.9, hex: bossElemMeta.hex, age: 0, duration: 0.55 });
          this.emitSparkBurst(m.x, m.y + 2.2, m.z, 54, bossElemMeta.hex, 0x67f2ff);
          this.overlay.spawnDamage(m.x, m.y + 4.4, m.z, 0, { label: `${m.name} · 狂暴覺醒!!`, color: bossElemMeta.color });
        }

        if (m.phase2) {
          this.world.addTransientLight(m.x, m.y + 2.2, m.z, 13.5, bossElemMeta.lightRgb, 0.95);
          if (Math.random() < 0.6) {
            const ang = Math.random() * Math.PI * 2;
            const rad = 1.1 + Math.random() * 1.4;
            this.world.glows.put(
              m.x + Math.cos(ang) * rad,
              m.y + 0.8 + Math.random() * 2.8,
              m.z + Math.sin(ang) * rad,
              0.36,
              Math.random() < 0.5 ? bossElemMeta.hex : 0x67f2ff,
              0.92,
              1,
              1,
            );
          }
        }

        const chasing = dist < 21.0 && dist > 2.8 && this.chargeLanes.length === 0;
        m.chasing = chasing;
        if (dist < 21.0) {
          if (chasing) {
            const speed = m.phase2 ? m.speed * 1.25 : m.speed;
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
            m.specialCd = m.phase2 ? 4.0 : 5.2;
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
          } else if (m.dashCd <= 0 && dist < 13.5) {
            m.dashCd = m.phase2 ? 5.4 : 7.2;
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
        if (m.vy === 0 && m.jumpY <= 0.1) {
          m.jumpY = chasing ? bob * 0.06 : 0;
        }
        m.squashX = 1 + (0.5 - bob) * 0.03;
        m.squashY = 1 - (0.5 - bob) * 0.03;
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
    fromChain = false,
  ): void {
    if (!m.alive) return;
    const mods = this.progression.modifiers;
    const { multiplier, isCounter, isResist } = evaluateRoElementalDamage(
      attackElement,
      m.roDef.element.type,
      m.roDef.element.level,
      mods.counterMult,
    );
    const isMagical = attackElement === 'fire' || attackElement === 'water' || fromChain;
    const defFactor = computeRoDefenseFactor(isMagical ? m.roDef.mdef : m.roDef.def, isMagical);
    const isCrit = !fromChain && (heavy || Math.random() < 0.26);
    const baseRoll = isCrit ? 1.48 : 0.94 + Math.random() * 0.14;
    const finalDmg = Math.max(1, Math.round(rawDmg * baseRoll * multiplier * defFactor));
    m.hp -= finalDmg;
    m.hitFlash = 1.0;

    const kbResist = m.kind === 'boss' ? 0.25 : m.elite ? 0.55 : 1.0;
    m.vx += kx * kbStrength * kbResist;
    m.vz += kz * kbStrength * kbResist;
    if (liftY > 0 && m.kind !== 'boss') {
      m.vy = Math.max(m.vy, liftY * (m.elite ? 0.6 : 1.0));
    }

    const h = this.hero;
    h.combo++;
    h.comboExpire = 3.2;

    if (hitstopSec > 0) {
      this.hitstopTimer = Math.max(this.hitstopTimer, hitstopSec);
    }
    this.sound.playHit(heavy || isCounter, isCrit || isCounter);

    const sheet = this.sprites.mobSheets.getSheet(m.mobId);
    const textY = m.y + m.jumpY + sheet.worldHeight * (m.elite ? 1.18 : 1.0) + 0.15;
    this.overlay.spawnDamage(m.x, textY, m.z, finalDmg, {
      crit: isCrit,
      element: attackElement,
      counter: isCounter,
      resist: isResist,
    });

    if (isCounter) {
      const meta = ELEMENT_META[attackElement];
      this.emitSparkBurst(m.x, m.y + 1.1, m.z, 10, meta.hex, 0xffffff);
      this.world.addTransientLight(m.x, m.y + 1.2, m.z, 8.5, meta.lightRgb, 0.85);
    }

    // Tech Star-3 Morph: Critical Hit triggers 3D Violet-Cyan Chain Lightning arcing to 2 nearby enemies!
    if (isCrit && mods.critChainLightning && !fromChain && this.chainBoltCd <= 0) {
      this.chainBoltCd = 0.32;
      const others = this.monsters
        .filter((o) => o.alive && o !== m && Math.hypot(o.x - m.x, o.z - m.z) <= 8.2)
        .sort((a, b) => Math.hypot(a.x - m.x, a.z - m.z) - Math.hypot(b.x - m.x, b.z - m.z))
        .slice(0, 2);

      if (others.length > 0) {
        let prevX = m.x;
        let prevY = m.y + 1.2;
        let prevZ = m.z;
        for (const nextM of others) {
          const ny = nextM.y + 1.2;
          const mid1: [number, number, number] = [
            prevX + (nextM.x - prevX) * 0.33 + (Math.random() - 0.5) * 0.9,
            prevY + (ny - prevY) * 0.33 + 0.65,
            prevZ + (nextM.z - prevZ) * 0.33 + (Math.random() - 0.5) * 0.9,
          ];
          const mid2: [number, number, number] = [
            prevX + (nextM.x - prevX) * 0.66 + (Math.random() - 0.5) * 0.9,
            prevY + (ny - prevY) * 0.66 + 0.45,
            prevZ + (nextM.z - prevZ) * 0.66 + (Math.random() - 0.5) * 0.9,
          ];
          this.chainBolts.push({
            points: [[prevX, prevY, prevZ], mid1, mid2, [nextM.x, ny, nextM.z]],
            age: 0,
            duration: 0.24,
          });
          this.world.addTransientLight(nextM.x, ny, nextM.z, 9, [0.84, 0.48, 1.0], 1.15);
          this.damageMonster(nextM, h.atk * 0.88, false, 0, 0, 0.6, 0.8, 0, 'thunder', true);
          prevX = nextM.x;
          prevY = ny;
          prevZ = nextM.z;
        }
      }
    }

    if (m.hp <= 0) {
      m.alive = false;
      m.hp = 0;
      m.chasing = false;
      m.respawnTimer = m.kind === 'boss' ? 14.0 : m.elite ? 9.0 : 4.8;

      // Tech Surv-1: Kill Heal 8% Max HP!
      if (mods.killHealRatio > 0) {
        const healAmt = Math.round(h.maxHp * mods.killHealRatio);
        h.hp = Math.min(h.maxHp, h.hp + healAmt);
        this.overlay.spawnDamage(h.x, h.y + 2.4, h.z, healAmt, { heal: true });
      }

      const rawBaseExp = m.roDef.baseExp;
      const rawJobExp = m.roDef.jobExp;
      const rawGold = m.kind === 'boss' ? 180 : m.elite ? 52 : 12 + Math.round(m.roDef.level * 0.7);
      this.progression.addGold(Math.round(rawGold * mods.rewardMult));
      this.progression.recordMonsterKill(this.world.zoneId, m.kind === 'boss');
      this.grantExp(Math.round(rawBaseExp * mods.rewardMult), Math.round(rawJobExp * mods.rewardMult));

      // Roll classic RO Drops (cards grant +1★ Star Core!)
      let droppedCard = false;
      for (const drop of m.roDef.drops) {
        if (Math.random() < drop.rate * mods.rewardMult) {
          if (drop.isCard) {
            droppedCard = true;
            this.progression.addStarCores(1);
            this.overlay.spawnDamage(m.x, m.y + 2.9, m.z, 0, {
              label: `🃏 ${drop.name}! (+1★)`,
              color: '#fde047',
            });
          } else if (m.kind !== 'boss') {
            this.overlay.spawnDamage(m.x, m.y + 2.35, m.z, 0, {
              label: `掉落 · ${drop.name}`,
              color: '#bae6fd',
            });
          }
          break;
        }
      }

      if (!droppedCard && m.elite && Math.random() < 0.4) {
        this.progression.addStarCores(1);
        this.overlay.spawnDamage(m.x, m.y + 2.8, m.z, 0, { label: '菁英掉落 +1★星核!', color: '#fde047' });
      }

      this.emitSparkBurst(
        m.x,
        m.y + 1.1,
        m.z,
        m.kind === 'boss' ? 64 : m.elite ? 32 : 20,
        RO_ELEMENT_META[m.roDef.element.type].hex,
        0xffd78c,
      );

      if (m.kind === 'boss') {
        this.sound.playLevelUp();
        this.progression.addStarCores(3);
        this.pillars.push({ x: m.x, y: m.y, z: m.z, height: 14, radius: 1.9, hex: 0xffdf78, age: 0, duration: 0.95 });
        this.overlay.spawnDamage(m.x, m.y + 4.5, m.z, 0, {
          label: `MVP 討伐! ${m.roDef.name} (+3★)`,
          color: '#fde047',
        });
        // Spawn a bonus Royal Golden Chest right in the arena!
        const chestRes = resolveWalkableMove(m.x, m.z, m.x + 2.4, m.z + 1.4, 0.5);
        this.chests.push({
          id: this.nextEntityId++,
          x: chestRes.x,
          y: chestRes.y,
          z: chestRes.z,
          opened: false,
          respawnTimer: 0,
          isRoyal: true,
          phase: 0,
        });
      }
    }
  }

  private grantExp(baseExp: number, jobExp = 0): void {
    const h = this.hero;
    const s = this.progression.state;
    h.exp += baseExp;
    s.jobExp += jobExp;

    let levelsGained = 0;
    while (h.exp >= h.expToNext) {
      h.exp -= h.expToNext;
      h.level++;
      h.expToNext = Math.round(h.expToNext * 1.26);
      levelsGained++;
    }

    let jobGained = 0;
    while (s.jobExp >= s.jobExpToNext) {
      s.jobExp -= s.jobExpToNext;
      s.jobLevel++;
      s.jobExpToNext = Math.round(s.jobExpToNext * 1.24);
      jobGained++;
    }

    s.level = h.level;
    s.exp = h.exp;
    s.expToNext = h.expToNext;
    h.maxHp = 360 + (h.level - 1) * 55;
    h.atk = 52 + (h.level - 1) * 10 + (s.jobLevel - 1) * 3;
    if (levelsGained > 0) {
      h.hp = h.maxHp;
    }

    if (levelsGained > 0) {
      s.starCores += levelsGained;
      this.progression.save();
      this.sound.playLevelUp();
      this.pillars.push({ x: h.x, y: h.y, z: h.z, height: 10.5, radius: 1.25, hex: 0xffe474, age: 0, duration: 0.72 });
      this.rings.push({ x: h.x, z: h.z, r0: 0.5, r1: 5.5, width: 0.7, hex: 0xffe474, age: 0, duration: 0.5 });
      this.overlay.spawnDamage(h.x, h.y + 3.65, h.z, 0, {
        label: `Base Lv.${h.level} · Job Lv.${s.jobLevel} (+${levelsGained}★)`,
        color: '#fde047',
      });
      this.emitSparkBurst(h.x, h.y + 1.4, h.z, 36, 0xffe474, 0x76f6ff);
    } else if (jobGained > 0) {
      this.progression.save();
      this.overlay.spawnDamage(h.x, h.y + 3.2, h.z, 0, {
        label: `Job Level Up! Job Lv.${s.jobLevel}`,
        color: '#5eead4',
      });
    } else {
      this.progression.save();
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
    const groundSeatOffset = -0.03;
    let shadowCount = 0;

    const putShadow = (sx: number, sy: number, sz: number, jumpY: number, rad: number, alpha = 1) => {
      if (shadowCount >= 44) return;
      const shrink = Math.max(0.35, 1 - jumpY * 0.14);
      d.position.set(sx, sy + 0.035, sz);
      d.rotation.set(0, 0, 0);
      d.scale.set(rad * shrink, 1, rad * 0.8 * shrink * alpha);
      d.updateMatrix();
      this.shadowMesh.setMatrixAt(shadowCount++, d.matrix);
    };

    // 1. Hero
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
        h.state.startsWith('skill') || this.shrineBuffTimer > 0 ? 0.35 : 0,
      );
      this.heroBody.tintAttr.setXYZ(0, 1, 1, 1);
      this.heroBody.frameAttr.setX(0, 0);
      this.heroBody.mesh.count = 1;
      this.heroBody.mesh.visible = true;
      this.heroBody.mesh.instanceMatrix.needsUpdate = true;
      this.heroBody.dataAttr.needsUpdate = true;
      this.heroBody.tintAttr.needsUpdate = true;
      this.heroBody.frameAttr.needsUpdate = true;
      putShadow(h.x, h.y, h.z, h.jumpY, 1.9);
    } else {
      this.heroBody.mesh.count = 0;
      this.heroBody.mesh.visible = false;
    }

    // 2. Ghosts & Clones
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
        this.heroGhosts.frameAttr.setX(ghostCount, 0);
        ghostCount++;
      }
    }
    this.heroGhosts.mesh.count = ghostCount;
    this.heroGhosts.mesh.visible = ghostCount > 0;
    if (ghostCount > 0) {
      this.heroGhosts.mesh.instanceMatrix.needsUpdate = true;
      this.heroGhosts.dataAttr.needsUpdate = true;
      this.heroGhosts.tintAttr.needsUpdate = true;
      this.heroGhosts.frameAttr.needsUpdate = true;
    }

    // 3. RO Animated Sprite Sheet Monsters & Regional MVP Bosses (<= 7 species slots active -> < 35 DC!)
    const slotByMobId = new Map<number, number>();
    const slotCounts = new Array<number>(MAX_SPECIES_SLOTS).fill(0);
    let nextSlotIdx = 0;

    for (const m of this.monsters) {
      if (!m.alive) continue;
      let slotIdx = slotByMobId.get(m.mobId);
      if (slotIdx === undefined) {
        if (nextSlotIdx >= MAX_SPECIES_SLOTS) continue;
        slotIdx = nextSlotIdx++;
        slotByMobId.set(m.mobId, slotIdx);
        const sheet = this.sprites.mobSheets.getSheet(m.mobId);
        const batch = this.mobSpeciesSlots[slotIdx];
        if (batch.mat.uniforms.uActorMap.value !== sheet.texture) {
          batch.mat.uniforms.uActorMap.value = sheet.texture;
        }
        batch.mat.uniforms.uSheetFrames.value = sheet.frames;
      }

      const instIdx = slotCounts[slotIdx];
      if (instIdx >= MAX_INSTANCES_PER_SPECIES) continue;
      slotCounts[slotIdx]++;

      const batch = this.mobSpeciesSlots[slotIdx];
      const sheet = this.sprites.mobSheets.getSheet(m.mobId);
      const eliteScale = m.elite && m.kind !== 'boss' ? 1.18 : 1.0;

      // Advance looping GIF sprite sheet frame according to manifest fps
      const animRate = m.chasing ? 1.24 : 1.0;
      const frameIdx =
        sheet.frames > 1
          ? Math.floor((this.elapsed * sheet.fps * animRate + m.animSeed) % sheet.frames)
          : 0;
      if (instIdx === 0 && sheet.frames > 1) {
        sheet.texture.offset.x = frameIdx / sheet.frames;
      }

      this.euler.set(tiltBack, camYaw, 0, 'YXZ');
      d.quaternion.setFromEuler(this.euler);
      d.position.set(m.x, m.y + m.jumpY + groundSeatOffset, m.z);
      d.scale.set(sheet.worldWidth * eliteScale * m.squashX, sheet.worldHeight * eliteScale * m.squashY, 1);
      d.updateMatrix();
      batch.mesh.setMatrixAt(instIdx, d.matrix);
      batch.frameAttr.setX(instIdx, frameIdx);

      const glowBoost = m.kind === 'boss' ? (m.phase2 ? 0.34 : 0.1) : m.elite ? 0.24 : 0;
      batch.dataAttr.setXYZW(instIdx, sheet.naturalFacing * m.facing, m.hitFlash, 1.0, glowBoost);

      if (m.kind === 'boss' && m.phase2) {
        batch.tintAttr.setXYZ(instIdx, 1.08, 0.88, 1.16);
      } else if (m.elite) {
        batch.tintAttr.setXYZ(instIdx, 1.08, 1.03, 0.94);
      } else {
        batch.tintAttr.setXYZ(instIdx, 1, 1, 1);
      }

      const shadowRad = Math.max(1.2, Math.min(4.2, sheet.worldWidth * eliteScale * 0.85));
      putShadow(m.x, m.y, m.z, m.jumpY, shadowRad);
    }

    for (let s = 0; s < MAX_SPECIES_SLOTS; s++) {
      const batch = this.mobSpeciesSlots[s];
      const cnt = slotCounts[s];
      batch.mesh.count = cnt;
      batch.mesh.visible = cnt > 0;
      if (cnt > 0) {
        batch.mesh.instanceMatrix.needsUpdate = true;
        batch.dataAttr.needsUpdate = true;
        batch.tintAttr.needsUpdate = true;
        batch.frameAttr.needsUpdate = true;
      }
    }

    // 4. Unopened 3D Golden Treasure Chests (1 InstancedMesh DC!)
    let chestCount = 0;
    for (const ch of this.chests) {
      if (ch.opened || chestCount >= 8) continue;
      const bob = Math.sin(this.elapsed * 3.4 + ch.phase) * 0.06;
      const sc = ch.isRoyal ? 1.38 : 1.05;
      d.position.set(ch.x, ch.y + 0.05 + Math.max(0, bob), ch.z);
      d.rotation.set(0, Math.sin(this.elapsed * 1.4 + ch.phase) * 0.16, 0);
      d.scale.setScalar(sc);
      d.updateMatrix();
      this.chestMesh.setMatrixAt(chestCount++, d.matrix);
      putShadow(ch.x, ch.y, ch.z, 0, 1.45 * sc);
    }
    this.chestMesh.count = chestCount;
    this.chestMesh.visible = chestCount > 0;
    if (chestCount > 0) {
      this.chestMesh.instanceMatrix.needsUpdate = true;
    }

    this.shadowMesh.count = shadowCount;
    this.shadowMesh.instanceMatrix.needsUpdate = true;
  }

  private renderVfxStreams(_dt: number, camYaw: number): void {
    const camPos = this.world.scene.getObjectByName('PastelSkyDome')?.position ?? this.posVec.set(0, 12, 22);
    void camYaw;
    const cfg = ZONE_CONFIGS[this.world.zoneId];

    // 0A. 3D Glowing Warp Portals (Swirling twin rings + beacon helix -> 0 extra draw calls!)
    for (const portal of cfg.portals) {
      const py = getWalkableHeight(portal.x, portal.z);
      this.addStream.groundRing3D(portal.x, portal.z, 1.62, 0.24, portal.colorHex, 0.85, 0.16, 0, Math.PI * 2, 28);
      this.addStream.groundRing3D(
        portal.x,
        portal.z,
        1.15 + Math.sin(this.elapsed * 3.2) * 0.12,
        0.18,
        0xffffff,
        0.72,
        0.22,
        this.elapsed * 1.8,
        Math.PI * 1.5,
        20,
      );
      this.addStream.helix3D(
        [portal.x, py + 0.2, portal.z],
        [portal.x, py + 2.5, portal.z],
        1.35,
        0.65,
        1.5,
        0.14,
        camPos,
        portal.colorHex,
        0.68,
        this.elapsed * 3.5,
        18,
      );
      this.world.glows.put(portal.x, py + 1.1, portal.z, 2.2, portal.colorHex, 0.32, 1, 0);
    }

    // 0B. 3D Golden Chest Sparkle Rings & Blessing Buff Shrine Aura
    for (const ch of this.chests) {
      if (ch.opened) continue;
      this.addStream.groundRing3D(
        ch.x,
        ch.z,
        1.05 + Math.sin(this.elapsed * 3.5 + ch.phase) * 0.1,
        0.16,
        0xfde047,
        0.78,
        0.09,
        0,
        Math.PI * 2,
        22,
      );
      if (Math.random() < 0.35) {
        this.world.glows.put(
          ch.x + (Math.random() - 0.5) * 0.9,
          ch.y + 0.6 + Math.random() * 0.9,
          ch.z + (Math.random() - 0.5) * 0.9,
          0.26,
          0xfef08a,
          0.9,
          1,
          1,
        );
      }
    }

    if (this.shrineCooldown <= 0) {
      const sx = cfg.shrinePos.x;
      const sz = cfg.shrinePos.z;
      const sy = getWalkableHeight(sx, sz);
      this.addStream.groundRing3D(sx, sz, 1.45, 0.2, 0x4ade80, 0.82, 0.12, 0, Math.PI * 2, 24);
      this.world.glows.put(sx, sy + 2.0 + Math.sin(this.elapsed * 3) * 0.12, sz, 1.5, 0x4ade80, 0.48, 1, 1);
    }

    if (this.shrineBuffTimer > 0) {
      this.addStream.groundRing3D(
        this.hero.x,
        this.hero.z,
        1.25,
        0.16,
        0x4ade80,
        0.82,
        0.09,
        this.elapsed * 5,
        Math.PI * 1.65,
        20,
      );
    }

    // 0C. Elite Monster Golden Ground Halo
    for (const m of this.monsters) {
      if (!m.alive || !m.elite) continue;
      this.addStream.groundRing3D(m.x, m.z, 1.35, 0.18, 0xfacc15, 0.72, 0.08, 0, Math.PI * 2, 22);
    }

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

    // 2B. Tech Wind-3: 3D Homing Cyan Tornadoes!
    for (const t of this.tornadoes) {
      const alpha = Math.min(1, t.timer / 0.45) * 0.88;
      this.addStream.groundRing3D(t.x, t.z, 1.45, 0.24, 0x5eead4, alpha, 0.1, 0, Math.PI * 2, 22);
      for (let arm = 0; arm < 2; arm++) {
        this.addStream.helix3D(
          [t.x, t.y + 0.1, t.z],
          [t.x, t.y + 3.4, t.z],
          0.38,
          1.45,
          2.6,
          0.22,
          camPos,
          arm === 0 ? 0x5eead4 : 0x76f6ff,
          alpha,
          this.elapsed * 16 + arm * Math.PI,
          22,
        );
      }
    }

    // 2C. Tech Star-3: 3D Jagged Chain Lightning Arcs!
    for (const b of this.chainBolts) {
      const alpha = (1 - b.age / b.duration) * 0.95;
      for (let s = 0; s < b.points.length - 1; s++) {
        this.addStream.beam3D(b.points[s], b.points[s + 1], 0.24, 0.2, camPos, 0xe879f9, alpha, 0x67f2ff, alpha);
      }
    }

    // 2D. Tech Star-4: 4-Second Lingering Glowing Scorch/Shock Astral Field!
    for (const f of this.astralFields) {
      const fade = Math.min(1, f.timer / 0.7) * 0.86;
      this.addStream.groundRing3D(f.x, f.z, f.radius, 0.34, 0x60a5fa, fade, 0.11, 0, Math.PI * 2, 34);
      this.addStream.groundRing3D(
        f.x,
        f.z,
        f.radius * 0.64,
        0.26,
        0xe879f9,
        fade * 0.9,
        0.12,
        this.elapsed * 2.4,
        Math.PI * 1.6,
        26,
      );
    }

    // 2E. Tech Wind-4: 5-Clone Star Pentagram Ground Array during Skill 3!
    for (const s of this.cloneStages) {
      if (s.cloneCount >= 5) {
        this.addStream.groundRing3D(s.cx, s.cz, 3.2, 0.24, 0xe879f9, 0.82, 0.12, 0, Math.PI * 2, 28);
        const pts: Array<[number, number, number]> = [];
        for (let k = 0; k < 5; k++) {
          const a = (k / 5) * Math.PI * 2 + this.elapsed * 1.5;
          const px = s.cx + Math.cos(a) * 3.15;
          const pz = s.cz + Math.sin(a) * 3.15;
          pts.push([px, getWalkableHeight(px, pz) + 0.14, pz]);
        }
        for (let k = 0; k < 5; k++) {
          this.addStream.beam3D(pts[k], pts[(k + 2) % 5], 0.16, 0.16, camPos, 0x67f2ff, 0.78, 0xe879f9, 0.78);
        }
      }
    }

    // 3. Skill 2 Spinning Blazing Storm Helices
    for (const o of this.orbs) {
      if (o.detonated && !o.isMini) {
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

    // 4. Skill 4 Giant Ground Galaxy Vortex
    for (const v of this.vortexes) {
      const p = Math.min(1, v.timer / 0.68);
      const vy = getWalkableHeight(v.cx, v.cz);
      const sm = v.scaleMult;
      this.addStream.groundRing3D(v.cx, v.cz, 7.2 * sm * (0.4 + 0.6 * p), 0.52, 0x60a5fa, 0.88, 0.14);
      this.addStream.groundRing3D(v.cx, v.cz, 4.4 * sm * (1 - p * 0.4), 0.42, 0x67f2ff, 0.78, 0.12);
      for (let arm = 0; arm < 4; arm++) {
        const startA = this.elapsed * 6.5 + (arm * Math.PI) / 2;
        this.addStream.slashArc3D(
          v.cx,
          vy + 0.35 + arm * 0.18,
          v.cz,
          6.8 * sm * (1 - p * 0.25),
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

    // 7. Feathered Light Pillars + Twin Helices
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

    // 9. Boss Crimson Lightning Warning Circles & Charge Lanes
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
    const s = this.progression.state;
    const mods = this.progression.modifiers;
    const cfg = ZONE_CONFIGS[this.world.zoneId];

    const boss = this.monsters.find((m) => m.kind === 'boss' && m.alive);
    const showBoss =
      boss && Math.hypot(boss.x - h.x, boss.z - h.z) <= 26
        ? {
            name: boss.name,
            roTag: formatRoBossSubTag(boss.roDef),
            hp: boss.hp,
            maxHp: boss.maxHp,
            phase2: boss.phase2,
          }
        : null;

    this.minimapMarkers.length = 0;
    for (const p of cfg.portals) {
      this.minimapMarkers.push({ kind: 'portal', x: p.x, z: p.z, label: p.label, targetZone: p.targetZone });
    }
    for (const ch of this.chests) {
      if (!ch.opened) {
        this.minimapMarkers.push({ kind: 'chest', x: ch.x, z: ch.z });
      }
    }
    if (this.shrineCooldown <= 0) {
      this.minimapMarkers.push({ kind: 'shrine', x: cfg.shrinePos.x, z: cfg.shrinePos.z });
    }
    for (const m of this.monsters) {
      if (!m.alive) continue;
      if (m.kind === 'boss') {
        this.minimapMarkers.push({ kind: 'boss', x: m.x, z: m.z, label: m.name });
      } else if (m.elite) {
        this.minimapMarkers.push({ kind: 'elite', x: m.x, z: m.z, label: m.name });
      }
    }

    const dodgeRemaining =
      h.dodgeCharges >= mods.maxDodgeCharges ? 0 : Math.max(0, h.dodgeMaxCd - h.dodgeRechargeTimer);

    return {
      zoneId: this.world.zoneId,
      zoneName: cfg.name,
      level: h.level,
      exp: h.exp,
      expToNext: h.expToNext,
      hp: Math.round(h.hp),
      maxHp: h.maxHp,
      atk: h.atk,
      kills: s.kills,
      gold: s.gold,
      starCores: s.starCores,
      combo: h.combo,
      comboRatio: Math.min(1, h.comboExpire / 3.2),
      heroElement: h.element,
      autoEnabled: this.autoEnabled,
      shrineBuffRemaining: this.shrineBuffTimer,
      cooldowns: {
        1: { remaining: h.skillCds[1], total: h.skillMaxCds[1] },
        2: { remaining: h.skillCds[2], total: h.skillMaxCds[2] },
        3: { remaining: h.skillCds[3], total: h.skillMaxCds[3] },
        4: { remaining: h.skillCds[4], total: h.skillMaxCds[4] },
      },
      dodgeCooldown: {
        remaining: dodgeRemaining,
        total: h.dodgeMaxCd,
        charges: h.dodgeCharges,
        maxCharges: mods.maxDodgeCharges,
      },
      boss: showBoss,
      quest: this.progression.getQuestSnapshot(),
      heroPos: { x: h.x, z: h.z, dirX: h.dirX, dirZ: h.dirZ },
      minimapMarkers: this.minimapMarkers,
    };
  }

  public dispose(): void {
    this.addStream.dispose();
    this.normStream.dispose();
    this.heroBody.mesh.geometry.dispose();
    this.heroBody.mat.dispose();
    this.heroGhosts.mesh.geometry.dispose();
    this.heroGhosts.mat.dispose();
    for (const batch of this.mobSpeciesSlots) {
      batch.mesh.geometry.dispose();
      batch.mat.dispose();
    }
    this.chestMesh.geometry.dispose();
    (this.chestMesh.material as THREE.Material).dispose();
    this.shadowMesh.geometry.dispose();
    (this.shadowMesh.material as THREE.Material).dispose();
  }
}
