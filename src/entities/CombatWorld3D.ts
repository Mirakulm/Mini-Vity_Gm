import * as THREE from 'three';
import {
  CAMP_CENTER_X,
  RUINS_CENTER_X,
  RUINS_CENTER_Z,
  getWalkableHeight,
  isInSafeCampArea,
  isPositionWalkable,
  resolveWalkableMove,
  riverCenterZ,
  riverHalfWidth,
  snapToWalkable,
} from '../world/TerrainHeightmap';
import { AutoPathfinder } from '../world/AutoPathfinder';
import { SouthwindHighlands } from '../world/SouthwindHighlands';
import { ZONE_CONFIGS } from '../world/ZoneConfigs';
import { SculptBuilder } from '../world/GeometryBuilder';
import { createActorMaterial } from '../shaders/ActorShader';
import {
  KIND_CRYSTAL,
  KIND_GOLD,
  KIND_RUNE,
  KIND_STONE,
  KIND_WOOD,
  createSculptMaterial,
} from '../shaders/PastelSurface';
import type { PastelEnvUniforms } from '../shaders/PastelAtmosphere';
import { Stream3D } from '../vfx/Stream3D';
import {
  CombatOverlay2D,
  type EdgeWaypoint,
  type OverheadBar,
  type WorldPromptTag,
} from '../vfx/CombatOverlay2D';
import type { LoadedActorSprites } from './ActorSprites';
import type { SoundManager } from '../audio/SoundManager';
import type { ProgressionStore } from '../progression/ProgressionStore';
import { getHeroClassDef } from '../data/hero_classes';
import {
  RO_JOBS_DB,
  getSkillById,
  type ComputedJobCombatProfile,
  type RoSkillDef,
} from '../data/jobs_db';
import {
  RO_ELEMENT_META,
  computeRoDefenseFactor,
  evaluateRoElementalDamage,
  evaluateRoFullElementDamage,
  formatRoAttrSizeTag,
  formatRoBossSubTag,
  getBestSkillAgainstRoMob,
  getRoMobById,
  roElemToVisualElement,
  type RoElementType,
  type RoMobRecord,
} from '../data/mob_db';
import { getBiomeMerchantMeta, type ShopBlessingDef } from '../data/weapons_db';
import { computeAppearanceShaderParams, renderAppearancePortraitDataUrl } from '../data/appearance_db';
import {
  DIFFICULTY_META,
  ELEMENT_META,
  ELEMENT_ORDER,
  type ActiveBuffBadge,
  type DifficultyMode,
  type ElementType,
  type EquippedSkillHudSlot,
  type HeroActionKey,
  type HeroClassId,
  type HudStateSnapshot,
  type InputSnapshot,
  type MinimapMarker,
  type PartyMemberHudInfo,
  type PotionHudSlot,
  type PotionSlotIndex,
  type SkillId,
  type SkillPageIndex,
  type WorldInteractPrompt,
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

interface ActiveProjectile {
  kind: 'arrow' | 'bolt' | 'holy_spear' | 'shuriken';
  fromAlly?: boolean;
  attackerLevel?: number;
  x: number;
  y: number;
  z: number;
  vx: number;
  vy: number;
  vz: number;
  prevX: number;
  prevY: number;
  prevZ: number;
  speed: number;
  age: number;
  maxAge: number;
  dmg: number;
  heavy: boolean;
  elem: ElementType;
  roElem: RoElementType;
  isMagic: boolean;
  hex: number;
  coreHex: number;
  splashRadius: number;
  piercing: boolean;
  homingId: number | null;
  hitIds: Set<number>;
  spin: number;
}

interface MonsterUnit {
  id: number;
  mobId: number;
  roDef: RoMobRecord;
  kind: 'mob' | 'boss';
  elite: boolean;
  isRuinsElite?: boolean;
  isTelegrapher?: boolean;
  windupTimer: number;
  windupDuration: number;
  windupRadius: number;
  windupTargetX: number;
  windupTargetZ: number;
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
  ashTimer: number;
  poisonTimer: number;
  chillTimer: number;
  poisonTickTimer: number;
  provokedTimer?: number;
  lastCombatTimer?: number;
  patternIdx?: number;
}

interface GoldenChestUnit {
  id: number;
  x: number;
  y: number;
  z: number;
  opened: boolean;
  respawnTimer: number;
  isRoyal: boolean;
  isRuinsSecret?: boolean;
  phase: number;
}

interface BreakableCrateUnit {
  id: number;
  x: number;
  y: number;
  z: number;
  alive: boolean;
  respawnTimer: number;
  rotY: number;
}

interface PuzzleCrystalUnit {
  idx: number;
  x: number;
  y: number;
  z: number;
  label: string;
  activated: boolean;
}

interface CampNpcUnit {
  id: 'ellie' | 'recruiter' | 'merchant';
  name: string;
  roleTitle: string;
  x: number;
  y: number;
  z: number;
  classId: 'archer' | 'knight' | 'priest';
  facing: number;
}

export interface GuestInput {
  x: number;
  y: number;
  attack: boolean;
  skill: boolean;
}

interface CompanionUnit {
  slot: number;
  classId: HeroClassId;
  name: string;
  roleLabel: string;
  x: number;
  y: number;
  z: number;
  jumpY: number;
  facing: number;
  dirX: number;
  dirZ: number;
  action: HeroActionKey;
  actionTimer: number;
  actionDuration: number;
  attackCd: number;
  skillCd: number;
  hp: number;
  maxHp: number;
  phase: number;
  downed?: boolean;
}

interface AfterimageGhost {
  x: number;
  y: number;
  z: number;
  facing: number;
  rollZ: number;
  scaleX: number;
  scaleY: number;
  classId: HeroClassId;
  action: HeroActionKey;
  frameIdx: number;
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
  dmg?: number;
  roElem?: RoElementType;
  radiusMult?: number;
  chillSec?: number;
  ashSec?: number;
  poisonSec?: number;
  piercing?: boolean;
  hitIds?: Set<number>;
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
  dmgMult?: number;
  roElem?: RoElementType;
  isMagic?: boolean;
}

interface Skill4Vortex {
  cx: number;
  cz: number;
  scaleMult: number;
  timer: number;
  tickIdx: number;
  slammed: boolean;
  dmgMult?: number;
  roElem?: RoElementType;
  isMagic?: boolean;
  lingeringField?: boolean;
  sanctuaryHeal?: boolean;
}

interface ActiveHomingTornado {
  x: number;
  y: number;
  z: number;
  timer: number;
  tickTimer: number;
  dmg?: number;
  roElem?: RoElementType;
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
  roElem?: RoElementType;
  dmg?: number;
}

interface ActiveFalconStrike {
  x: number;
  y: number;
  z: number;
  tx: number;
  tz: number;
  age: number;
  duration: number;
  hit: boolean;
  dmg: number;
}

interface ActiveArrowRain {
  x: number;
  z: number;
  radius: number;
  timer: number;
  tickTimer: number;
  dmg: number;
  roElem: RoElementType;
}

interface ActiveSkyMeteor {
  x: number;
  y: number;
  z: number;
  vy: number;
  radius: number;
  hit: boolean;
  dmg: number;
  roElem: RoElementType;
}

interface ActiveHolySanctuary {
  x: number;
  z: number;
  radius: number;
  timer: number;
  maxTimer: number;
  tickTimer: number;
  healAmt: number;
  dmg: number;
}

interface ActiveBuffEffect {
  id: string;
  icon: string;
  label: string;
  remaining: number;
  duration: number;
  color: string;
  atkPct: number;
  matkPct: number;
  aspdPct: number;
  movePct: number;
  critBonus: number;
  dmgRedPct: number;
  kyrieShield: number;
  cdRateBonus: number;
}

interface LightningStrikeZone {
  x: number;
  z: number;
  radius: number;
  elapsed: number;
  delay: number;
  struck: boolean;
  casterLevel?: number;
  dmg?: number;
  elem?: RoElementType;
  style?:
    | 'meteor'
    | 'ice_lance'
    | 'frost_nova'
    | 'storm_bolt'
    | 'cyclone'
    | 'quake_spike'
    | 'holy_pillar'
    | 'shadow_eclipse'
    | 'poison_pool'
    | 'ghost_rift'
    | 'undead_bone'
    | 'king_slam';
  hex?: number;
  coreHex?: number;
  lingerSec?: number;
  lingerTickTimer?: number;
  isMoving?: boolean;
  vx?: number;
  vz?: number;
  spinSeed?: number;
  slowHero?: boolean;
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
  casterLevel?: number;
  dmg?: number;
  elem?: RoElementType;
  hex?: number;
  coreHex?: number;
  halfW?: number;
  dashSpeed?: number;
  isBlink?: boolean;
  skillLabel?: string;
}

const BOSS_ELEM_VFX: Record<
  RoElementType,
  { hex: number; coreHex: number; color: string; lightRgb: [number, number, number]; chargeName: string }
> = {
  fire: { hex: 0xff5722, coreHex: 0xffdf40, color: '#ff8a4c', lightRgb: [1.0, 0.48, 0.16], chargeName: '烈焰狂衝' },
  water: { hex: 0x0ea5e9, coreHex: 0xa5f3fc, color: '#7dd3fc', lightRgb: [0.24, 0.78, 1.0], chargeName: '冰晶裂衝' },
  wind: { hex: 0x14b8a6, coreHex: 0xd9f99d, color: '#5eead4', lightRgb: [0.24, 0.96, 0.84], chargeName: '疾風閃斬' },
  earth: { hex: 0xd97706, coreHex: 0xfde68a, color: '#fbbf24', lightRgb: [0.95, 0.68, 0.22], chargeName: '巨岩碾壓' },
  holy: { hex: 0xfacc15, coreHex: 0xffffff, color: '#fef08a', lightRgb: [1.0, 0.95, 0.56], chargeName: '聖輝裁決' },
  shadow: { hex: 0xe11d48, coreHex: 0xfbbf24, color: '#fda4af', lightRgb: [0.95, 0.22, 0.36], chargeName: '幽影瞬襲' },
  undead: { hex: 0x2dd4bf, coreHex: 0xe2e8f0, color: '#99f6e4', lightRgb: [0.38, 0.88, 0.78], chargeName: '死靈鐮衝' },
  poison: { hex: 0x22c55e, coreHex: 0xd9f99d, color: '#86efac', lightRgb: [0.32, 0.92, 0.44], chargeName: '腐液噴衝' },
  ghost: { hex: 0x38bdf8, coreHex: 0xf0abfc, color: '#a5f3fc', lightRgb: [0.56, 0.78, 1.0], chargeName: '虛空閃躍' },
  neutral: { hex: 0xf59e0b, coreHex: 0xffffff, color: '#fde68a', lightRgb: [1.0, 0.84, 0.42], chargeName: '王者破陣' },
};

/** Refined hand-painted classic RO palette per job (matches reference illustration — zero neon glare) */
const RO_CLASS_VFX: Record<
  HeroClassId,
  { primary: number; secondary: number; accent: number; starPts: number; labelColor: string; rgb: [number, number, number] }
> = {
  knight:   { primary: 0xd4a857, secondary: 0x6b7c96, accent: 0xf5e6c8, starPts: 4, labelColor: '#f5dfb0', rgb: [0.92, 0.78, 0.46] },
  mage:     { primary: 0x8f7fa8, secondary: 0xd4b26a, accent: 0xefe7d6, starPts: 8, labelColor: '#e2d5f0', rgb: [0.76, 0.66, 0.86] },
  archer:   { primary: 0x7b9664, secondary: 0xd4b068, accent: 0xf4ebd6, starPts: 6, labelColor: '#cfe0b4', rgb: [0.68, 0.80, 0.56] },
  priest:   { primary: 0xe2c06b, secondary: 0xc996a0, accent: 0xfff8ea, starPts: 8, labelColor: '#f7e5b4', rgb: [1.0, 0.92, 0.72] },
  assassin: { primary: 0xb35247, secondary: 0x6e6560, accent: 0xd9c2a3, starPts: 6, labelColor: '#e6b2a6', rgb: [0.85, 0.46, 0.42] },
  ninja:    { primary: 0xc86446, secondary: 0x5c6b82, accent: 0xf2e3c6, starPts: 5, labelColor: '#f0baa0', rgb: [0.88, 0.56, 0.42] },
};

export interface CombatEvents {
  onCameraImpulse: (power: number, fovKick?: number) => void;
  onZoneChanged?: (zoneId: ZoneId) => void;
  onInteractNpc?: (npcId: 'ellie' | 'recruiter' | 'merchant') => void;
  onBossPhase2?: () => void;
}

interface InstancedActorBatch {
  mesh: THREE.InstancedMesh;
  mat: THREE.ShaderMaterial;
  dataAttr: THREE.InstancedBufferAttribute;
  tintAttr: THREE.InstancedBufferAttribute;
  frameAttr: THREE.InstancedBufferAttribute;
}

const MAX_SPECIES_SLOTS = 7;
const MAX_INSTANCES_PER_SPECIES = 28;
const HERO_WORLD_SCALE = 0.72;
const ALLY_WORLD_SCALE = 0.70;
const NPC_WORLD_SCALE = 0.72;
const ELITE_WORLD_SCALE = 1.22;

function makeActorQuadGeo(): THREE.BufferGeometry {
  const geo = new THREE.PlaneGeometry(1, 1, 2, 6);
  geo.translate(0, 0.5, 0);
  return geo;
}

function buildGoldenChestGeometry(): THREE.BufferGeometry {
  const b = new SculptBuilder();
  b.box(0, 0.28, 0, 1.08, 0.54, 0.76, 0xb86f38, KIND_WOOD, 0.05);
  b.box(0, 0.62, 0, 1.12, 0.30, 0.80, 0xd48446, KIND_WOOD, 0.08);
  for (const sx of [-0.42, 0, 0.42]) {
    b.box(sx, 0.42, 0, 0.13, 0.82, 0.84, 0xfacc15, KIND_GOLD, 0.03);
  }
  b.box(0, 0.52, 0, 1.16, 0.10, 0.85, 0xfde047, KIND_GOLD, 0.02);
  b.crystal(0, 0.52, 0.44, 0.16, 0.24, 0x38bdf8, 0xffffff, KIND_CRYSTAL, 6);
  b.crystal(0, 0.86, 0, 0.18, 0.26, 0xfbbf24, 0xffffff, KIND_CRYSTAL, 6);
  return b.buildGeometry();
}

function buildWoodenCrateGeometry(): THREE.BufferGeometry {
  const b = new SculptBuilder();
  b.box(0, 0.48, 0, 0.96, 0.92, 0.96, 0xc68a57, KIND_WOOD, 0.05);
  b.box(0, 0.48, 0, 1.02, 0.16, 1.02, 0x8c5c43, KIND_WOOD, 0.03);
  b.box(0, 0.92, 0, 0.84, 0.12, 0.84, 0xdfb27c, KIND_WOOD, 0.03);
  b.box(0, 0.48, 0.50, 0.24, 0.24, 0.08, 0xfacc15, KIND_GOLD, 0.02);
  return b.buildGeometry();
}

function buildPuzzleCrystalGeometry(): THREE.BufferGeometry {
  const b = new SculptBuilder();
  b.cyl(0, 0.16, 0, 1.15, 0.95, 0.34, 0xd2beaa, 8, KIND_STONE);
  b.torus(0, 0.36, 0, 0.92, 0.06, 0xf2c56b, KIND_GOLD, 20, 6, 'xz');
  b.crystal(0, 1.48, 0, 0.52, 1.25, 0x26d8ec, 0xf0ffff, KIND_CRYSTAL, 6);
  b.crystal(-0.46, 0.92, 0.26, 0.26, 0.62, 0x5eead4, 0xffffff, KIND_RUNE, 5);
  b.crystal(0.42, 0.88, -0.26, 0.24, 0.56, 0x5eead4, 0xffffff, KIND_RUNE, 5);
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
    classId: 'knight' as HeroClassId,
    x: -31.8,
    y: 0.58,
    z: 41.2,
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
    sp: 180,
    maxSp: 180,
    atk: 46,
    matk: 42,
    aspd: 1.0,
    crit: 18,
    moveSpeedMult: 1.0,
    combo: 0,
    comboExpire: 0,
    dodgeCharges: 1,
    dodgeRechargeTimer: 0,
    dodgeMaxCd: 1.15,
    skillCds: { 1: 0, 2: 0, 3: 0, 4: 0, 5: 0 } as Record<SkillId, number>,
    skillMaxCds: { 1: 3.4, 2: 5.0, 3: 6.8, 4: 11.0, 5: 14.0 } as Record<SkillId, number>,
  };

  public autoEnabled = false;
  private combatProfile!: ComputedJobCombatProfile;

  private readonly addStream: Stream3D;
  private readonly normStream: Stream3D;

  private readonly heroBody: InstancedActorBatch;
  private readonly heroGhosts: InstancedActorBatch;
  private readonly companionBatches: [InstancedActorBatch, InstancedActorBatch, InstancedActorBatch];
  private readonly npcBatches: InstancedActorBatch[];
  private readonly mobSpeciesSlots: InstancedActorBatch[] = [];
  private readonly chestMesh: THREE.InstancedMesh;
  private readonly crateMesh: THREE.InstancedMesh;
  private readonly puzzleCrystalMesh: THREE.InstancedMesh;
  private readonly shadowMesh: THREE.InstancedMesh;

  private readonly monsters: MonsterUnit[] = [];
  private readonly chests: GoldenChestUnit[] = [];
  private readonly crates: BreakableCrateUnit[] = [];
  private readonly puzzleCrystals: PuzzleCrystalUnit[] = [];
  private readonly npcs: CampNpcUnit[] = [];
  private readonly companions: CompanionUnit[] = [];
  private readonly ghosts: AfterimageGhost[] = [];
  private readonly slashes: ActiveSlashVfx[] = [];
  private readonly rings: ActiveGroundRing[] = [];
  private readonly pillars: ActivePillarVfx[] = [];
  private readonly orbs: Skill2Orb[] = [];
  private readonly projectiles: ActiveProjectile[] = [];
  private readonly cloneStages: Skill3Stage[] = [];
  private readonly vortexes: Skill4Vortex[] = [];
  private readonly tornadoes: ActiveHomingTornado[] = [];
  private readonly chainBolts: ActiveChainBolt[] = [];
  private readonly astralFields: ActiveAstralField[] = [];
  private readonly falconStrikes: ActiveFalconStrike[] = [];
  private readonly arrowRains: ActiveArrowRain[] = [];
  private readonly skyMeteors: ActiveSkyMeteor[] = [];
  private readonly sanctuaries: ActiveHolySanctuary[] = [];
  private readonly lightningZones: LightningStrikeZone[] = [];
  private readonly chargeLanes: BossChargeLane[] = [];
  private readonly overheadBars: OverheadBar[] = [];
  private readonly worldTags: WorldPromptTag[] = [];
  private readonly minimapMarkers: MinimapMarker[] = [];
  private readonly edgeWaypoints: EdgeWaypoint[] = [];
  private readonly lootBeams: Array<{
    x: number;
    y: number;
    z: number;
    hex: number;
    age: number;
    duration: number;
    width: number;
  }> = [];
  private readonly magicCircles: Array<{
    x: number;
    z: number;
    radius: number;
    outerHex: number;
    innerHex: number;
    age: number;
    duration: number;
    spinSpeed: number;
    starPoints: number;
  }> = [];

  public guestInputs: Array<GuestInput | null> = [];
  public gmAutoRefill = true;
  private selectedMobId: number | null = null;
  private wipeReviveTimer = 0;

  private readonly skillCdsById = new Map<string, { remaining: number; total: number }>();
  private readonly activeBuffs = new Map<string, ActiveBuffEffect>();
  private readonly triResonanceElements = new Set<'fire' | 'water' | 'wind'>();
  private readonly potionCds: [number, number, number] = [0, 0, 0];

  private readonly dummy = new THREE.Object3D();
  private readonly euler = new THREE.Euler(0, 0, 0, 'YXZ');
  private readonly posVec = new THREE.Vector3();
  private readonly titleDummyCam = new THREE.PerspectiveCamera();

  private elapsed = 0;
  private currentHeroFrame = 0;
  private lastHeroRunFrame = -1;
  private lastCamYaw = 0;

  private computeSpatialAudio(tx: number, tz: number): { pan: number; gain: number } {
    const dx = tx - this.hero.x;
    const dz = tz - this.hero.z;
    const dist = Math.hypot(dx, dz);
    const rightX = Math.cos(this.lastCamYaw);
    const rightZ = -Math.sin(this.lastCamYaw);
    const pan = Math.max(-0.82, Math.min(0.82, (dx * rightX + dz * rightZ) / 14));
    const gain = Math.max(0.32, Math.min(1.0, 1 - dist / 46));
    return { pan, gain };
  }
  private classLoading = false;
  private pendingClassRequest: HeroClassId | null = null;
  private hitstopTimer = 0;
  private slowMoTimer = 0;
  private perfectCounterTimer = 0;
  private lastAttackClass: HeroClassId = 'knight';
  private lastAttackStep = 1;
  private portalArrivalCooldown = 2.0;
  private shrineCooldown = 0;
  private shrineBuffTimer = 0;
  private campHealTick = 0;
  private chainBoltCd = 0;
  private autoBowlingCd = 0;
  private swordWaveCd = 0;
  private falconDiveCd = 0;
  private divinePunishCd = 0;
  private cicadaCd = 0;
  private nextEntityId = 1;
  private footDustAccum = 0;
  private dashTrailAccum = 0;
  private skill1TrailAccum = 0;
  private skill1DirX = 0;
  private skill1DirZ = -1;
  private activeDashRatio = 2.35;
  private activeDashRoElem: RoElementType = 'wind';
  private activeDashIsMagic = false;
  private readonly skill1HitIds = new Set<number>();
  private autoLastX = 0;
  private autoLastZ = 0;
  private autoCheckTimer = 0;
  private autoStuckTimer = 0;
  private autoBypassTimer = 0;
  private autoSteerSign: 1 | -1 = 1;
  private readonly autoBlacklistMobs = new Map<number, number>();
  private readonly autoBlacklistChests = new Map<number, number>();
  private autoActiveTargetMobId: number | null = null;
  private autoActiveTargetChestIdx: number | null = null;
  private autoForcePathRecompute = false;
  private readonly autoPathfinder = new AutoPathfinder();

  constructor(
    private readonly world: SouthwindHighlands,
    env: PastelEnvUniforms,
    private readonly sprites: LoadedActorSprites,
    private readonly overlay: CombatOverlay2D,
    private readonly sound: SoundManager,
    private readonly progression: ProgressionStore,
    private readonly events: CombatEvents,
  ) {
    this.addStream = new Stream3D(world.scene, true, 96000, 6);
    this.normStream = new Stream3D(world.scene, false, 48000, 4);

    this.hero.classId = progression.state.heroClass;
    this.hero.element = getHeroClassDef(this.hero.classId).defaultElement;

    const initIdleSheet = sprites.heroes.getActionSheet(this.hero.classId, 'idle');
    this.heroBody = createActorBatch(env, initIdleSheet.texture, 1, 'HeroBodyOpaque', {
      transparent: false,
      renderOrder: 4,
      alphaTest: 0.36,
      sheetFrames: initIdleSheet.frames,
    });
    world.scene.add(this.heroBody.mesh);

    const initSkillSheet = sprites.heroes.getActionSheet(this.hero.classId, 'skill');
    this.heroGhosts = createActorBatch(env, initSkillSheet.texture, 16, 'HeroGhostsTranslucent', {
      transparent: true,
      renderOrder: 5,
      sheetFrames: initSkillSheet.frames,
    });
    this.heroGhosts.mesh.visible = false;
    world.scene.add(this.heroGhosts.mesh);

    this.companionBatches = [0, 1, 2].map((slot) => {
      const b = createActorBatch(env, initIdleSheet.texture, 1, `AiCompanion_${slot}`, {
        transparent: false,
        renderOrder: 4,
        alphaTest: 0.36,
        sheetFrames: initIdleSheet.frames,
      });
      b.mesh.visible = false;
      world.scene.add(b.mesh);
      return b;
    }) as [InstancedActorBatch, InstancedActorBatch, InstancedActorBatch];

    this.npcBatches = [0, 1, 2, 3, 4, 5].map((slot) => {
      const b = createActorBatch(env, initIdleSheet.texture, 1, `CampNpc_${slot}`, {
        transparent: false,
        renderOrder: 4,
        alphaTest: 0.36,
        sheetFrames: initIdleSheet.frames,
      });
      b.mesh.visible = false;
      world.scene.add(b.mesh);
      return b;
    });

    // Reusable 7-slot pool for active zone RO Monster & MVP Sprite Sheets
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

    const propMat = createSculptMaterial(env, { doubleSide: false, cutaway: false, instanced: true });

    const chestGeo = buildGoldenChestGeometry();
    this.chestMesh = new THREE.InstancedMesh(chestGeo, propMat, 8);
    this.chestMesh.name = 'GoldenTreasureChests';
    this.chestMesh.frustumCulled = false;
    this.chestMesh.renderOrder = 4;
    world.scene.add(this.chestMesh);

    const crateGeo = buildWoodenCrateGeometry();
    this.crateMesh = new THREE.InstancedMesh(crateGeo, propMat, 12);
    this.crateMesh.name = 'BreakableWoodenCrates';
    this.crateMesh.frustumCulled = false;
    this.crateMesh.renderOrder = 4;
    world.scene.add(this.crateMesh);

    const pCrystalGeo = buildPuzzleCrystalGeometry();
    this.puzzleCrystalMesh = new THREE.InstancedMesh(pCrystalGeo, propMat, 3);
    this.puzzleCrystalMesh.name = 'UnbalancedElementCrystals';
    this.puzzleCrystalMesh.frustumCulled = false;
    this.puzzleCrystalMesh.renderOrder = 4;
    world.scene.add(this.puzzleCrystalMesh);

    const shadGeo = new THREE.PlaneGeometry(1, 1);
    shadGeo.rotateX(-Math.PI / 2);
    const shadMat = new THREE.MeshBasicMaterial({
      map: sprites.shadowTex,
      transparent: true,
      depthWrite: false,
      opacity: 0.78,
    });
    this.shadowMesh = new THREE.InstancedMesh(shadGeo, shadMat, 160);
    this.shadowMesh.name = 'ActorContactShadows';
    this.shadowMesh.frustumCulled = false;
    this.shadowMesh.renderOrder = 1;
    world.scene.add(this.shadowMesh);

    this.syncStatsFromStore(true);
    this.syncPartyFromStore();
    this.populateZoneEntities(world.zoneId);
    this.syncTransforms(-0.2, 0.56, 0);
  }

  public syncStatsFromStore(refillHp = false): void {
    const s = this.progression.state;
    const h = this.hero;
    this.combatProfile = this.progression.getComputedProfile(h.classId);
    const p = this.combatProfile;
    h.level = s.level;
    h.exp = s.exp;
    h.expToNext = s.expToNext;
    h.maxHp = Math.max(120, Math.round(p.maxHp));
    h.maxSp = Math.max(60, Math.round(p.maxSp));
    h.atk = Math.max(15, Math.round(p.atk));
    h.matk = Math.max(15, Math.round(p.matk));
    h.aspd = p.aspd;
    h.crit = Math.round(p.critPct * 100);
    h.moveSpeedMult = p.moveSpeedMult;
    if (refillHp || h.hp > h.maxHp) {
      h.hp = h.maxHp;
    }
    if (refillHp || h.sp > h.maxSp) {
      h.sp = h.maxSp;
    }
    const maxCharges = this.getEffectiveMaxDodgeCharges();
    if (h.dodgeCharges > maxCharges) h.dodgeCharges = maxCharges;
    if (refillHp) h.dodgeCharges = maxCharges;
  }

  private getEffectiveMaxDodgeCharges(): number {
    let maxCharges = this.combatProfile?.extraDodgeCharges ?? 1;
    if (this.combatProfile?.affixSet.has('nj_cicada_blink')) {
      maxCharges = Math.max(maxCharges, 2);
    }
    return maxCharges;
  }

  public async switchHeroClass(classId: HeroClassId): Promise<void> {
    if (this.hero.classId === classId && this.sprites.heroes.isClassReady(classId)) return;
    this.pendingClassRequest = classId;
    this.classLoading = true;
    await this.sprites.heroes.preloadClass(classId);
    if (this.pendingClassRequest !== classId) return;

    this.classLoading = false;
    this.hero.classId = classId;
    this.progression.setHeroClass(classId);
    const cls = getHeroClassDef(classId);
    this.hero.element = cls.defaultElement;
    this.hero.imbueTimer = 0;
    this.activeBuffs.clear();
    this.triResonanceElements.clear();
    this.skillCdsById.clear();
    this.syncStatsFromStore(true);
    this.syncPartyFromStore();

    this.sound.playSkill1Ding();
    const elemHex = ELEMENT_META[cls.defaultElement].hex;
    this.rings.push({
      x: this.hero.x,
      z: this.hero.z,
      r0: 0.45,
      r1: 3.8,
      width: 0.52,
      hex: elemHex,
      age: 0,
      duration: 0.44,
    });
    this.emitSparkBurst(this.hero.x, this.hero.y + 1.2, this.hero.z, 28, elemHex, 0xffffff);
    this.overlay.spawnDamage(this.hero.x, this.hero.y + 3.05, this.hero.z, 0, {
      label: `轉職覺醒 · ${cls.name}!`,
      color: cls.glowColor,
    });
  }

  public syncPartyFromStore(refillHp = false): void {
    const allyClasses = this.progression.state.partyCompanions
      .filter((c, i, arr) => c !== this.hero.classId && arr.indexOf(c) === i)
      .slice(0, 3);
    const roleMap: Record<HeroClassId, string> = {
      knight: '🛡️ 坦克扛怪',
      priest: '💚 神聖補師',
      mage: '🔮 元素砲台',
      archer: '🏹 疾風狙擊',
      assassin: '⚔️ 暗影連擊',
      ninja: '🥷 忍法爆發',
    };
    const prevBySlot = new Map(this.companions.map((c) => [c.slot, c]));
    this.companions.length = 0;
    const wingAngles = [-2.05, 2.05, Math.PI];
    const wingDists = [2.85, 2.85, 3.65];

    allyClasses.forEach((cid, slot) => {
      void this.sprites.heroes.preloadClass(cid);
      const clsDef = getHeroClassDef(cid);
      const prev = prevBySlot.get(slot);
      const prof = this.progression.getComputedProfile(cid);
      const maxHp = Math.max(240, Math.round(prof.maxHp * (cid === 'knight' ? 1.18 : 1.0)));
      const ang = wingAngles[slot] ?? Math.PI;
      const dist = wingDists[slot] ?? 3.2;
      const sx = this.hero.x + Math.cos(ang) * dist;
      const sz = this.hero.z + Math.sin(ang) * dist;
      const keepPrev = prev && prev.classId === cid;
      const nextHp = refillHp || !keepPrev
        ? maxHp
        : prev.downed
          ? 0
          : Math.max(1, Math.min(maxHp, Math.round(maxHp * (prev.hp / Math.max(1, prev.maxHp)))));
      this.companions.push({
        slot,
        classId: cid,
        name: clsDef.name,
        roleLabel: roleMap[cid],
        x: prev && Math.hypot(prev.x - this.hero.x, prev.z - this.hero.z) < 24 ? prev.x : sx,
        y: getWalkableHeight(sx, sz),
        z: prev && Math.hypot(prev.x - this.hero.x, prev.z - this.hero.z) < 24 ? prev.z : sz,
        jumpY: 0,
        facing: this.hero.facing,
        dirX: this.hero.dirX,
        dirZ: this.hero.dirZ,
        action: 'idle',
        actionTimer: 0,
        actionDuration: 0.4,
        attackCd: 0.35 + slot * 0.22,
        skillCd: 2.0 + slot * 0.9,
        hp: nextHp,
        maxHp,
        phase: slot * 1.45,
        downed: !refillHp && Boolean(keepPrev && prev.downed),
      });
    });
  }

  public isInAnySafeSanctuary(x: number, z: number): boolean {
    if (isInSafeCampArea(x, z)) return true;
    const cfg = ZONE_CONFIGS[this.world.zoneId];
    if (!cfg) return false;
    for (const pt of cfg.portals) {
      if (Math.hypot(x - pt.x, z - pt.z) <= 7.8) return true;
    }
    return false;
  }

  private computeLevelGapDamageDealtMult(attackerLv: number, defenderLv: number): number {
    const gap = defenderLv - attackerLv;
    if (gap <= -10) return 1.3;
    if (gap <= 0) return 1 + (-gap) * 0.025;
    if (gap <= 4) return 1 - gap * 0.05;
    if (gap <= 9) return 0.8 - (gap - 4) * 0.07;
    if (gap <= 19) return Math.max(0.18, 0.42 - (gap - 10) * 0.024);
    if (gap <= 49) return Math.max(0.05, 0.18 - (gap - 20) * 0.0044);
    return Math.max(0.015, 0.05 - (gap - 50) * 0.0007);
  }

  private computeLevelGapDamageTakenMult(defenderLv: number, attackerLv: number): number {
    const gap = attackerLv - defenderLv;
    if (gap <= -10) return 0.45;
    if (gap <= 0) return 1 + gap * 0.04;
    if (gap <= 4) return 1 + gap * 0.08;
    if (gap <= 9) return 1.32 + (gap - 4) * 0.13;
    if (gap <= 19) return 2.0 + (gap - 10) * 0.18;
    if (gap <= 49) return 3.8 + (gap - 20) * 0.15;
    return Math.min(18.0, 8.3 + (gap - 50) * 0.18);
  }

  private computeMobTargetHp(
    roDef: RoMobRecord,
    isElite: boolean,
    diffMeta: (typeof DIFFICULTY_META)[DifficultyMode],
  ): number {
    const diffScale = diffMeta.hpMult / DIFFICULTY_META.challenge.hpMult;
    const baseHp = Math.max(roDef.hp * 2.6, 260 + roDef.level * 620);
    return Math.max(420, Math.round(baseHp * (isElite ? 2.4 : 1.0) * diffScale));
  }

  private computeMobContactDmg(
    roDef: RoMobRecord,
    isElite: boolean,
    diffMeta: (typeof DIFFICULTY_META)[DifficultyMode],
  ): number {
    const diffScale = diffMeta.atkMult / DIFFICULTY_META.challenge.atkMult;
    const baseAtk = Math.max(roDef.atk * 2.2, 65 + roDef.level * 18.5);
    return Math.max(24, Math.round(baseAtk * (isElite ? 1.55 : 1.0) * diffScale));
  }

  private computeBossTargetHp(roBoss: RoMobRecord, diffMeta: (typeof DIFFICULTY_META)[DifficultyMode]): number {
    // Calibrated so a well-paired, geared 4-player team needs ~45–55s on default 挑戰 difficulty
    const estSquadDps = (80 + roBoss.level * 36) * 2.8;
    const diffScale = diffMeta.hpMult / DIFFICULTY_META.challenge.hpMult;
    const target48sHp = estSquadDps * 48 * diffScale;
    const baseFloor = roBoss.hp * 8.5 * diffScale;
    return Math.max(12000, Math.round(Math.max(baseFloor, target48sHp)));
  }

  private computeBossContactDmg(roBoss: RoMobRecord, diffMeta: (typeof DIFFICULTY_META)[DifficultyMode]): number {
    const diffScale = diffMeta.atkMult / DIFFICULTY_META.challenge.atkMult;
    const baseAtk = Math.max(roBoss.atk * 3.1, 130 + roBoss.level * 28);
    return Math.max(55, Math.round(baseAtk * diffScale));
  }

  public applyShopBlessing(def: ShopBlessingDef): void {
    const isMight = def.id === 'bless_might';
    const isGuard = def.id === 'bless_guard';
    const isHaste = def.id === 'bless_haste';
    this.activeBuffs.set(def.id, {
      id: def.id,
      icon: def.icon,
      label: def.name,
      remaining: def.durationSec,
      duration: def.durationSec,
      color: def.color,
      atkPct: isMight ? 0.25 : 0,
      matkPct: isMight ? 0.25 : 0,
      aspdPct: isHaste ? 0.28 : 0,
      movePct: isHaste ? 0.14 : 0,
      critBonus: isHaste ? 12 : 0,
      dmgRedPct: isGuard ? 0.22 : 0,
      kyrieShield: isGuard ? Math.round(this.hero.maxHp * 0.25) : 0,
      cdRateBonus: isHaste ? 0.15 : 0,
    });
    this.spawnMagicCircle(this.hero.x, this.hero.z, 4.6, 0xffdf00, 0x00e5ff, 1.35, 2.2, 8);
    this.sound.playLevelUp();
    this.overlay.spawnDamage(this.hero.x, this.hero.y + 3.0, this.hero.z, 0, {
      label: `${def.icon} 全隊祝福・${def.name}!`,
      color: def.color,
    });
  }

  private spawnMagicCircle(
    x: number,
    z: number,
    radius: number,
    outerHex: number,
    innerHex: number,
    duration = 1.15,
    spinSpeed = 1.6,
    starPoints = 8,
  ): void {
    if (this.magicCircles.length > 24) this.magicCircles.shift();
    this.magicCircles.push({ x, z, radius, outerHex, innerHex, age: 0, duration, spinSpeed, starPoints });
  }

  public getActiveInteractPrompt(): WorldInteractPrompt | null {
    const h = this.hero;
    for (const npc of this.npcs) {
      if (Math.hypot(npc.x - h.x, npc.z - h.z) <= 4.8) {
        if (npc.id === 'merchant') {
          return {
            kind: 'npc_merchant',
            label: `🏪 與${npc.name}交易 [F]`,
            subHint: `${npc.roleTitle} · 藥水／祝福／武器鍛造`,
          };
        }
        return {
          kind: npc.id === 'ellie' ? 'npc_ellie' : 'npc_recruiter',
          label: npc.id === 'ellie' ? '💬 與巡林官艾莉對話 [F]' : '🤝 招募 AI 冒險夥伴 [F]',
          subHint: npc.roleTitle,
        };
      }
    }
    for (const cr of this.puzzleCrystals) {
      if (!cr.activated && Math.hypot(cr.x - h.x, cr.z - h.z) <= 4.4) {
        return {
          kind: 'crystal',
          label: `🔮 啟動 ${cr.label} [F]`,
          subHint: '序章解謎 · 觸發元素共鳴',
          crystalIdx: cr.idx,
        };
      }
    }
    const cfg = ZONE_CONFIGS[this.world.zoneId];
    for (const pt of cfg.portals) {
      if (Math.hypot(pt.x - h.x, pt.z - h.z) <= 3.4) {
        return {
          kind: 'portal',
          label: `🌀 ${pt.label} [F]`,
          subHint: '星盤傳送陣',
          targetZone: pt.targetZone,
        };
      }
    }
    return null;
  }

  public triggerPrimaryWorldInteraction(): boolean {
    const prompt = this.getActiveInteractPrompt();
    if (!prompt) return false;
    if (prompt.kind === 'npc_ellie') {
      this.events.onInteractNpc?.('ellie');
      return true;
    }
    if (prompt.kind === 'npc_recruiter') {
      this.events.onInteractNpc?.('recruiter');
      return true;
    }
    if (prompt.kind === 'npc_merchant') {
      this.events.onInteractNpc?.('merchant');
      return true;
    }
    if (prompt.kind === 'crystal' && prompt.crystalIdx !== undefined) {
      return this.activatePuzzleCrystal(prompt.crystalIdx);
    }
    if (prompt.kind === 'portal' && prompt.targetZone) {
      this.warpToZone(prompt.targetZone);
      return true;
    }
    return false;
  }

  public resetToFreshSave(): void {
    this.progression.resetAll();
    this.shrineBuffTimer = 0;
    this.activeBuffs.clear();
    this.triResonanceElements.clear();
    this.skillCdsById.clear();
    this.potionCds[0] = 0;
    this.potionCds[1] = 0;
    this.potionCds[2] = 0;
    this.hero.classId = this.progression.state.heroClass;
    this.hero.element = getHeroClassDef(this.hero.classId).defaultElement;
    this.hero.combo = 0;
    this.hero.comboExpire = 0;
    this.syncStatsFromStore(true);
    this.syncPartyFromStore();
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

  public usePotion(idx: PotionSlotIndex): boolean {
    if (this.potionCds[idx] > 0) return false;
    const h = this.hero;
    const potBonus = this.combatProfile?.potionHealBonus ?? 1.0;
    if (idx === 0) {
      if (!this.progression.consumePotion('hp')) return false;
      this.potionCds[0] = 2.5;
      const heal = Math.max(120, Math.round(h.maxHp * 0.35 * potBonus));
      h.hp = Math.min(h.maxHp, h.hp + heal);
      this.sound.playSkill1Ding();
      this.emitSparkBurst(h.x, h.y + 1.1, h.z, 16, 0x4ade80, 0x86efac);
      this.overlay.spawnDamage(h.x, h.y + 2.5, h.z, heal, { heal: true });
      return true;
    }
    if (idx === 1) {
      if (!this.progression.consumePotion('sp')) return false;
      this.potionCds[1] = 2.5;
      const spGain = Math.max(70, Math.round(h.maxSp * 0.4 * potBonus));
      h.sp = Math.min(h.maxSp, h.sp + spGain);
      this.sound.playSkill1Ding();
      this.emitSparkBurst(h.x, h.y + 1.1, h.z, 16, 0x38bdf8, 0xbae6fd);
      this.overlay.spawnDamage(h.x, h.y + 2.5, h.z, 0, {
        label: `+${spGain} SP`,
        color: '#7dd3fc',
      });
      return true;
    }
    if (!this.progression.consumePotion('awake')) return false;
    this.potionCds[2] = 8.0;
    this.activeBuffs.set('awake_pot', {
      id: 'awake_pot',
      icon: '⚡',
      label: '覺醒藥水',
      remaining: 25,
      duration: 25,
      color: '#fbbf24',
      atkPct: 0.1,
      matkPct: 0.1,
      aspdPct: 0.22,
      movePct: 0.12,
      critBonus: 8,
      dmgRedPct: 0,
      kyrieShield: 0,
      cdRateBonus: 0.15,
    });
    this.sound.playLevelUp();
    this.rings.push({ x: h.x, z: h.z, r0: 0.4, r1: 3.4, width: 0.46, hex: 0xfacc15, age: 0, duration: 0.36 });
    this.emitSparkBurst(h.x, h.y + 1.2, h.z, 22, 0xfacc15, 0xfef08a);
    this.overlay.spawnDamage(h.x, h.y + 2.8, h.z, 0, {
      label: '⚡ 覺醒藥水 · 攻速+22%·移速+12%!',
      color: '#fde047',
    });
    return true;
  }

  public toggleSkillPage(): SkillPageIndex {
    const next = this.progression.toggleSkillPage();
    this.overlay.spawnDamage(this.hero.x, this.hero.y + 2.5, this.hero.z, 0, {
      label: `技能頁切換 · 第 ${next + 1} 頁`,
      color: '#a5f3fc',
    });
    return next;
  }

  public gmAddLevels(): void {
    const s = this.progression.state;
    const h = this.hero;
    s.level += 5;
    s.jobLevel += 3;
    s.exp = 0;
    s.jobExp = 0;
    s.expToNext = Math.round(s.expToNext * Math.pow(1.26, 5));
    s.jobExpToNext = Math.round(s.jobExpToNext * Math.pow(1.24, 3));
    s.starCores += 5;
    this.progression.save();
    this.syncStatsFromStore(true);
    this.sound.playLevelUp();
    this.pillars.push({ x: h.x, y: h.y, z: h.z, height: 11, radius: 1.3, hex: 0xffe474, age: 0, duration: 0.72 });
    this.emitSparkBurst(h.x, h.y + 1.4, h.z, 36, 0xffe474, 0x76f6ff);
    this.overlay.spawnDamage(h.x, h.y + 3.4, h.z, 0, {
      label: `GM +5 Base / +3 Job! (Lv.${h.level})`,
      color: '#fde047',
    });
  }

  public gmFullRestore(quiet = false): void {
    const h = this.hero;
    this.wipeReviveTimer = 0;
    this.syncStatsFromStore(true);
    this.syncPartyFromStore(true);
    for (const ally of this.companions) {
      ally.downed = false;
      ally.hp = ally.maxHp;
      ally.skillCd = 0;
      ally.attackCd = 0;
    }
    this.skillCdsById.clear();
    this.potionCds[0] = 0;
    this.potionCds[1] = 0;
    this.potionCds[2] = 0;
    h.dodgeCharges = this.getEffectiveMaxDodgeCharges();
    if (!quiet) {
      this.sound.playSkill1Ding();
      this.rings.push({ x: h.x, z: h.z, r0: 0.4, r1: 3.8, width: 0.55, hex: 0x4ade80, age: 0, duration: 0.4 });
      this.emitSparkBurst(h.x, h.y + 1.2, h.z, 26, 0x4ade80, 0x67e8f9);
      this.overlay.spawnDamage(h.x, h.y + 3.0, h.z, 0, {
        label: 'GM 全滿回復 + 清除冷卻!',
        color: '#4ade80',
      });
    }
  }

  public labRegroup(): void {
    const h = this.hero;
    const angles = [-2.0, 2.0, Math.PI];
    this.companions.forEach((ally, i) => {
      const ang = angles[i % 3];
      const res = resolveWalkableMove(h.x, h.z, h.x + Math.cos(ang) * 2.7, h.z + Math.sin(ang) * 2.7, 0.4);
      ally.x = res.x;
      ally.z = res.z;
      ally.y = res.y;
      ally.jumpY = 0;
    });
    this.overlay.spawnDamage(h.x, h.y + 2.8, h.z, 0, {
      label: '全隊集合完成',
      color: '#5eead4',
    });
  }

  public labView() {
    const h = this.hero;
    const pInfo = (cid: HeroClassId, x: number, z: number, hp: number, maxHp: number, cd: number, downed = false) => ({
      name: getHeroClassDef(cid).name,
      level: this.progression.getMemberLoadout(cid).level,
      x,
      z,
      hp,
      maxHp,
      cd,
      downed,
    });
    return {
      zone: this.world.zoneId,
      players: [
        pInfo(h.classId, h.x, h.z, h.hp, h.maxHp, h.skillCds[1] ?? 0, h.hp <= 0),
        ...this.companions.map((c) => pInfo(c.classId, c.x, c.z, c.hp, c.maxHp, c.skillCd, Boolean(c.downed))),
      ],
      foes: this.monsters
        .filter((m) => m.alive && Math.hypot(m.x - h.x, m.z - h.z) <= 28)
        .slice(0, 20)
        .map((m) => ({ x: m.x, z: m.z, boss: m.kind === 'boss' })),
    };
  }

  private damageCompanion(ally: CompanionUnit, rawDmg: number, attackerLevel?: number): void {
    if (ally.downed) return;
    const prof = this.progression.getComputedProfile(ally.classId);
    const allyLv = this.progression.getMemberLoadout(ally.classId).level;
    const gapMult = attackerLevel !== undefined ? this.computeLevelGapDamageTakenMult(allyLv, attackerLevel) : 1.0;
    const dmg = Math.max(2, Math.round(rawDmg * gapMult * (1 - Math.min(0.72, prof.dmgRedPct))));
    ally.hp = Math.max(0, ally.hp - dmg);
    ally.action = 'hurt';
    ally.actionDuration = 0.24;
    ally.actionTimer = 0.24;
    if (ally.hp <= 0) {
      ally.downed = true;
      ally.action = 'idle';
      this.overlay.spawnDamage(ally.x, ally.y + 2.3, ally.z, 0, {
        label: `☠ ${ally.name} 倒地!`,
        color: '#94a3b8',
      });
    }
  }

  public reviveWholeParty(atSafeCamp: boolean): void {
    if (atSafeCamp) {
      const cfg = ZONE_CONFIGS[this.world.zoneId] ?? ZONE_CONFIGS.southwind;
      const sx = cfg.safeCampCenter?.x ?? cfg.heroSpawn.x;
      const sz = cfg.safeCampCenter?.z ?? cfg.heroSpawn.z;
      this.hero.x = sx;
      this.hero.z = sz;
      this.hero.y = getWalkableHeight(sx, sz);
    }
    this.wipeReviveTimer = 0;
    this.gmFullRestore(true);
    this.labRegroup();
    this.overlay.spawnDamage(this.hero.x, this.hero.y + 3.0, this.hero.z, 0, {
      label: atSafeCamp ? '全隊已於安全點復活！' : '全隊已原地復活！',
      color: '#fde047',
    });
  }

  public gmSpawnOrRespawnBoss(): void {
    const boss = this.monsters.find((m) => m.kind === 'boss');
    if (boss) {
      boss.alive = true;
      boss.hp = boss.maxHp;
      boss.phase2 = false;
      boss.x = boss.spawnX;
      boss.z = boss.spawnZ;
      boss.y = getWalkableHeight(boss.x, boss.z);
      boss.vx = 0;
      boss.vz = 0;
      boss.ashTimer = 0;
      boss.poisonTimer = 0;
      boss.chillTimer = 0;
      boss.poisonTickTimer = 0;
      this.sound.playBossWarn();
      this.pillars.push({ x: boss.x, y: boss.y, z: boss.z, height: 14, radius: 1.6, hex: 0xf43f5e, age: 0, duration: 0.7 });
      this.overlay.spawnDamage(boss.x, boss.y + 4.0, boss.z, 0, {
        label: `GM 召喚 MVP · ${boss.roDef.name}!`,
        color: '#fda4af',
      });
      return;
    }
    this.warpToZone('thunder_altar');
  }

  public gmSyncLevelsAndStats(refillOverride?: boolean): void {
    const refill = refillOverride ?? this.gmAutoRefill;
    const s = this.progression.state;
    const h = this.hero;
    h.level = s.level;
    h.exp = s.exp;
    h.expToNext = s.expToNext;
    this.syncStatsFromStore(refill);
    this.syncPartyFromStore(refill);
    this.sound.playSkill1Ding();
  }

  public gmApplyDifficulty(mode: DifficultyMode): void {
    const meta = DIFFICULTY_META[mode];
    for (const m of this.monsters) {
      const ratio = m.maxHp > 0 ? Math.min(1, m.hp / m.maxHp) : 1;
      const nextMax =
        m.kind === 'boss'
          ? this.computeBossTargetHp(m.roDef, meta)
          : this.computeMobTargetHp(m.roDef, Boolean(m.elite || m.isRuinsElite), meta);
      m.maxHp = nextMax;
      m.hp = m.alive ? Math.max(1, Math.round(nextMax * ratio)) : nextMax;
      m.contactDmg =
        m.kind === 'boss'
          ? this.computeBossContactDmg(m.roDef, meta)
          : this.computeMobContactDmg(m.roDef, Boolean(m.elite || m.isRuinsElite), meta);
    }
    this.sound.playSkill1Ding();
  }

  public warpToZone(targetZone: ZoneId, forceRebuild = false): void {
    if (!forceRebuild && this.world.zoneId === targetZone && this.monsters.length > 0) return;

    // On-demand lazy load of the destination zone's 7 RO monster sprite sheets!
    void this.sprites.mobSheets.preloadZone(targetZone);

    this.world.loadZone(targetZone);
    this.autoCheckTimer = 0;
    this.autoStuckTimer = 0;
    this.autoBypassTimer = 0;
    this.autoForcePathRecompute = false;
    this.autoPathfinder.invalidate();
    this.autoBlacklistMobs.clear();
    this.autoBlacklistChests.clear();
    this.autoActiveTargetMobId = null;
    this.autoActiveTargetChestIdx = null;
    this.progression.setZone(targetZone);
    this.populateZoneEntities(targetZone);
    this.events.onZoneChanged?.(targetZone);

    const cfg = ZONE_CONFIGS[targetZone];
    const meta = ELEMENT_META[cfg.themeElement];
    this.sound.playSkill1Ding();
    this.spawnMagicCircle(this.hero.x, this.hero.z, 5.0, meta.hex, 0xffdf00, 1.4, 2.0, 8);
    this.emitSparkBurst(this.hero.x, this.hero.y + 1.3, this.hero.z, 32, meta.hex, 0xffffff);
    this.overlay.spawnDamage(this.hero.x, this.hero.y + 3.1, this.hero.z, 0, {
      label: `抵達 · ${cfg.name}`,
      color: meta.color,
    });
  }

  private populateZoneEntities(zoneId: ZoneId): void {
    const cfg = ZONE_CONFIGS[zoneId] ?? ZONE_CONFIGS.southwind;
    void this.sprites.mobSheets.preloadZone(cfg.id);

    this.monsters.length = 0;
    this.chests.length = 0;
    this.crates.length = 0;
    this.puzzleCrystals.length = 0;
    this.npcs.length = 0;
    this.ghosts.length = 0;
    this.slashes.length = 0;
    this.rings.length = 0;
    this.pillars.length = 0;
    this.orbs.length = 0;
    this.projectiles.length = 0;
    this.cloneStages.length = 0;
    this.vortexes.length = 0;
    this.tornadoes.length = 0;
    this.chainBolts.length = 0;
    this.astralFields.length = 0;
    this.falconStrikes.length = 0;
    this.arrowRains.length = 0;
    this.skyMeteors.length = 0;
    this.sanctuaries.length = 0;
    this.lightningZones.length = 0;
    this.chargeLanes.length = 0;
    this.magicCircles.length = 0;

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

    // Position AI teammates beside Hero
    for (const ally of this.companions) {
      const ang = ally.slot === 0 ? -2.3 : 2.3;
      const res = resolveWalkableMove(h.x, h.z, h.x + Math.cos(ang) * 2.5, h.z + Math.sin(ang) * 2.5, 0.4);
      ally.x = res.x;
      ally.z = res.z;
      ally.y = res.y;
      ally.jumpY = 0;
      ally.action = 'idle';
    }

    // Camp NPCs (Lazy-preload their sprite sheets only if zone hosts NPCs)
    for (const n of cfg.npcs) {
      void this.sprites.heroes.preloadClass(n.classId);
      this.npcs.push({
        id: n.id,
        name: n.name,
        roleTitle: n.roleTitle,
        x: n.x,
        y: getWalkableHeight(n.x, n.z),
        z: n.z,
        classId: n.classId,
        facing: n.x < CAMP_CENTER_X ? 1 : -1,
      });
    }

    // Biome-themed Safe Sanctuary Merchants at every warp portal
    const merchantMeta = getBiomeMerchantMeta(cfg.biome);
    void this.sprites.heroes.preloadClass('priest');
    for (const portal of cfg.portals) {
      if (this.npcs.length >= 6) break;
      const mx0 = portal.x + (portal.x > 0 ? -2.4 : 2.4);
      const mz0 = portal.z + (portal.z < 0 ? 1.8 : -1.8);
      const safeM = snapToWalkable(mx0, mz0, 0.55);
      this.npcs.push({
        id: 'merchant',
        name: merchantMeta.name,
        roleTitle: merchantMeta.roleTitle,
        x: safeM.x,
        y: getWalkableHeight(safeM.x, safeM.z),
        z: safeM.z,
        classId: 'priest',
        facing: safeM.x <= portal.x ? 1 : -1,
      });
    }

    // Chapter 1 Northwest Unbalanced Elemental Crystals (Southwind)
    const ch1 = this.progression.state.chapter1;
    for (const cr of cfg.crystals) {
      this.puzzleCrystals.push({
        idx: cr.idx,
        x: cr.x,
        y: getWalkableHeight(cr.x, cr.z),
        z: cr.z,
        label: cr.label,
        activated: Boolean(ch1.crystals[cr.idx]),
      });
    }

    const diffMeta = DIFFICULTY_META[this.progression.state.difficulty];

    cfg.monsters.forEach((sp, idx) => {
      const roDef = getRoMobById(sp.mobId);
      const isElite = Boolean(sp.elite);
      const hp = this.computeMobTargetHp(roDef, isElite, diffMeta);
      const safe = snapToWalkable(sp.x, sp.z, 0.55);
      const sy = getWalkableHeight(safe.x, safe.z);
      this.monsters.push({
        id: this.nextEntityId++,
        mobId: roDef.id,
        roDef,
        kind: 'mob',
        elite: isElite,
        isTelegrapher: isElite || idx % 3 === 0,
        windupTimer: 0,
        windupDuration: 0,
        windupRadius: isElite ? 2.85 : 2.35,
        windupTargetX: safe.x,
        windupTargetZ: safe.z,
        name: sp.eliteTitle ?? roDef.name,
        x: safe.x,
        y: sy,
        z: safe.z,
        spawnX: safe.x,
        spawnZ: safe.z,
        vx: 0,
        vz: 0,
        vy: 0,
        jumpY: 0,
        facing: safe.x > 0 ? -1 : 1,
        hp,
        maxHp: hp,
        speed: roDef.moveSpeed,
        contactDmg: this.computeMobContactDmg(roDef, isElite, diffMeta),
        alive: true,
        chasing: false,
        animSeed: idx * 1.37,
        respawnTimer: 0,
        hitFlash: 0,
        squashX: 1,
        squashY: 1,
        hopPhase: idx * 0.85,
        attackCd: 1.2 + (idx % 4) * 0.4,
        specialCd: isElite ? 4.4 : 0,
        dashCd: 0,
        phase2: false,
        ashTimer: 0,
        poisonTimer: 0,
        chillTimer: 0,
        poisonTickTimer: 0,
        provokedTimer: 0,
      });
    });

    // If Southwind 3/3 crystals were activated earlier, restore pending Elite Guardian (no ground chests)
    if (cfg.id === 'southwind' && ch1.crystals.every(Boolean)) {
      if (!ch1.eliteKilled && cfg.ruinsEliteSpawn) {
        const sp = cfg.ruinsEliteSpawn;
        const roDef = getRoMobById(sp.mobId);
        const safe = snapToWalkable(sp.x, sp.z, 0.55);
        const sy = getWalkableHeight(safe.x, safe.z);
        const eHp = this.computeMobTargetHp(roDef, true, diffMeta);
        this.monsters.push({
          id: this.nextEntityId++,
          mobId: roDef.id,
          roDef,
          kind: 'mob',
          elite: true,
          isRuinsElite: true,
          isTelegrapher: true,
          windupTimer: 0,
          windupDuration: 0,
          windupRadius: 3.1,
          windupTargetX: safe.x,
          windupTargetZ: safe.z,
          name: sp.eliteTitle ?? `遺跡守衛·${roDef.name}`,
          x: safe.x,
          y: sy,
          z: safe.z,
          spawnX: safe.x,
          spawnZ: safe.z,
          vx: 0,
          vz: 0,
          vy: 0,
          jumpY: 0,
          facing: 1,
          hp: eHp,
          maxHp: eHp,
          speed: roDef.moveSpeed,
          contactDmg: this.computeMobContactDmg(roDef, true, diffMeta),
          alive: true,
          chasing: false,
          animSeed: 2.1,
          respawnTimer: 0,
          hitFlash: 0,
          squashX: 1,
          squashY: 1,
          hopPhase: 0.4,
          attackCd: 1.4,
          specialCd: 4.5,
          dashCd: 0,
          phase2: false,
          ashTimer: 0,
          poisonTimer: 0,
          chillTimer: 0,
          poisonTickTimer: 0,
          provokedTimer: 0,
        });
      }
    }

    if (cfg.hasBoss && cfg.bossSpawn) {
      const roBoss = getRoMobById(cfg.bossSpawn.mobId);
      const safeB = snapToWalkable(cfg.bossSpawn.x, cfg.bossSpawn.z, 1.15);
      const bx = safeB.x;
      const bz = safeB.z;
      const bHp = this.computeBossTargetHp(roBoss, diffMeta);
      this.monsters.push({
        id: this.nextEntityId++,
        mobId: roBoss.id,
        roDef: roBoss,
        kind: 'boss',
        elite: false,
        isTelegrapher: true,
        windupTimer: 0,
        windupDuration: 0,
        windupRadius: 3.8,
        windupTargetX: bx,
        windupTargetZ: bz,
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
        hp: bHp,
        maxHp: bHp,
        speed: roBoss.moveSpeed,
        contactDmg: this.computeBossContactDmg(roBoss, diffMeta),
        alive: true,
        chasing: false,
        animSeed: 0,
        respawnTimer: 0,
        hitFlash: 0,
        squashX: 1,
        squashY: 1,
        hopPhase: 0,
        attackCd: 1.5,
        specialCd: 4.2,
        dashCd: 6.8,
        phase2: false,
        ashTimer: 0,
        poisonTimer: 0,
        chillTimer: 0,
        poisonTickTimer: 0,
        provokedTimer: 0,
      });
    }
    // Note: All ground treasure chests & breakable supply crates removed; use Portal Safe Sanctuary merchants instead.
  }

  private activatePuzzleCrystal(idx: number): boolean {
    const cr = this.puzzleCrystals.find((c) => c.idx === idx);
    if (!cr || cr.activated) return false;
    cr.activated = true;
    const { allDone } = this.progression.activateChapter1Crystal(idx);

    this.sound.playLevelUp();
    this.pillars.push({ x: cr.x, y: cr.y, z: cr.z, height: 14, radius: 1.25, hex: 0x38bdf8, age: 0, duration: 0.78 });
    this.rings.push({ x: cr.x, z: cr.z, r0: 0.5, r1: 5.5, width: 0.7, hex: 0xfde047, age: 0, duration: 0.5 });
    this.emitSparkBurst(cr.x, cr.y + 1.5, cr.z, 40, 0x38bdf8, 0xfde047);
    this.world.addTransientLight(cr.x, cr.y + 1.8, cr.z, 13, [0.3, 0.9, 1.0], 1.4);

    // Spawn 2 ambush guards around the awakened crystal
    const diffMeta = DIFFICULTY_META[this.progression.state.difficulty];
    const ambushPool = [1004, 1010, 1060];
    for (let k = 0; k < 2; k++) {
      const ang = (k === 0 ? 0.6 : -0.6) + idx;
      const pos = resolveWalkableMove(cr.x, cr.z, cr.x + Math.cos(ang) * 3.8, cr.z + Math.sin(ang) * 3.8, 0.45);
      const roDef = getRoMobById(ambushPool[(idx + k) % ambushPool.length]);
      const aHp = this.computeMobTargetHp(roDef, false, diffMeta);
      this.monsters.push({
        id: this.nextEntityId++,
        mobId: roDef.id,
        roDef,
        kind: 'mob',
        elite: false,
        isTelegrapher: k === 0,
        windupTimer: 0,
        windupDuration: 0,
        windupRadius: 2.35,
        windupTargetX: pos.x,
        windupTargetZ: pos.z,
        name: `遺跡伏兵·${roDef.name}`,
        x: pos.x,
        y: pos.y,
        z: pos.z,
        spawnX: pos.x,
        spawnZ: pos.z,
        vx: 0,
        vz: 0,
        vy: 0,
        jumpY: 0,
        facing: pos.x > this.hero.x ? -1 : 1,
        hp: aHp,
        maxHp: aHp,
        speed: roDef.moveSpeed,
        contactDmg: this.computeMobContactDmg(roDef, false, diffMeta),
        alive: true,
        chasing: true,
        animSeed: k * 1.4,
        respawnTimer: 0,
        hitFlash: 0,
        squashX: 1,
        squashY: 1,
        hopPhase: 0,
        attackCd: 1.4,
        specialCd: 0,
        dashCd: 0,
        phase2: false,
        ashTimer: 0,
        poisonTimer: 0,
        chillTimer: 0,
        poisonTickTimer: 0,
      });
    }

    if (allDone) {
      this.overlay.spawnDamage(cr.x, cr.y + 3.6, cr.z, 0, {
        label: '✨ 3/3 水晶全共鳴! 遺跡秘寶與菁英守衛現身!',
        color: '#fde047',
      });
      this.spawnRuinsSecretReward();
    } else {
      const doneCnt = this.puzzleCrystals.filter((c) => c.activated).length;
      this.overlay.spawnDamage(cr.x, cr.y + 3.4, cr.z, 0, {
        label: `🔮 ${cr.label} 共鳴 (${doneCnt}/3) · 遺跡伏兵襲來!`,
        color: '#5eead4',
      });
    }
    return true;
  }

  private spawnRuinsSecretReward(): void {
    const cfg = ZONE_CONFIGS[this.world.zoneId];
    const diffMeta = DIFFICULTY_META[this.progression.state.difficulty];
    if (cfg.ruinsEliteSpawn && !this.monsters.some((m) => m.isRuinsElite && m.alive)) {
      const sp = cfg.ruinsEliteSpawn;
      const roDef = getRoMobById(sp.mobId);
      const ry = getWalkableHeight(sp.x, sp.z);
      const eHp = this.computeMobTargetHp(roDef, true, diffMeta);
      this.monsters.push({
        id: this.nextEntityId++,
        mobId: roDef.id,
        roDef,
        kind: 'mob',
        elite: true,
        isRuinsElite: true,
        isTelegrapher: true,
        windupTimer: 0,
        windupDuration: 0,
        windupRadius: 3.1,
        windupTargetX: sp.x,
        windupTargetZ: sp.z,
        name: sp.eliteTitle ?? `遺跡守衛·${roDef.name}`,
        x: sp.x,
        y: ry,
        z: sp.z,
        spawnX: sp.x,
        spawnZ: sp.z,
        vx: 0,
        vz: 0,
        vy: 0,
        jumpY: 0,
        facing: 1,
        hp: eHp,
        maxHp: eHp,
        speed: roDef.moveSpeed,
        contactDmg: this.computeMobContactDmg(roDef, true, diffMeta),
        alive: true,
        chasing: true,
        animSeed: 0.4,
        respawnTimer: 0,
        hitFlash: 0,
        squashX: 1,
        squashY: 1,
        hopPhase: 0,
        attackCd: 1.4,
        specialCd: 4.0,
        dashCd: 0,
        phase2: false,
        ashTimer: 0,
        poisonTimer: 0,
        chillTimer: 0,
        poisonTickTimer: 0,
      });
    }
  }

  private smashCrate(crate: BreakableCrateUnit): void {
    if (!crate.alive) return;
    crate.alive = false;
    crate.respawnTimer = 30.0;
    const goldGain = 22 + Math.floor(Math.random() * 24);
    this.progression.addGold(goldGain);
    this.sound.playHit(false, false);
    this.rings.push({ x: crate.x, z: crate.z, r0: 0.3, r1: 2.4, width: 0.4, hex: 0xfbbf24, age: 0, duration: 0.28 });
    this.emitSparkBurst(crate.x, crate.y + 0.6, crate.z, 18, 0xd48446, 0xfde047);

    const roll = Math.random();
    if (roll < 0.26) {
      this.progression.addPotionDrop('hp', 1);
      this.overlay.spawnDamage(crate.x, crate.y + 1.8, crate.z, 0, {
        label: `📦 擊碎木箱! +${goldGain}幣 · ❤️赤紅藥水`,
        color: '#fde047',
      });
    } else if (roll < 0.46) {
      this.progression.addPotionDrop('sp', 1);
      this.overlay.spawnDamage(crate.x, crate.y + 1.8, crate.z, 0, {
        label: `📦 擊碎木箱! +${goldGain}幣 · 💧湛藍藥水`,
        color: '#bae6fd',
      });
    } else {
      this.overlay.spawnDamage(crate.x, crate.y + 1.8, crate.z, 0, {
        label: `📦 +${goldGain} 星幣`,
        color: '#fef08a',
      });
    }
  }

  /** Click-to-interact with NPCs, Puzzle Crystals, Warp Portals, or Golden Chests on canvas tap */
  public tryInteractAtScreenPoint(
    clientX: number,
    clientY: number,
    camera: THREE.Camera,
    viewportW: number,
    viewportH: number,
  ): boolean {
    const cfg = ZONE_CONFIGS[this.world.zoneId] ?? ZONE_CONFIGS.southwind;

    // 1. Camp NPCs (when within 12m)
    for (const npc of this.npcs) {
      _clickProj.set(npc.x, npc.y + 1.1, npc.z).project(camera);
      if (_clickProj.z >= -1 && _clickProj.z <= 1) {
        const sx = (_clickProj.x * 0.5 + 0.5) * viewportW;
        const sy = (-_clickProj.y * 0.5 + 0.5) * viewportH;
        if (Math.hypot(clientX - sx, clientY - sy) <= 58 && Math.hypot(npc.x - this.hero.x, npc.z - this.hero.z) <= 13) {
          this.events.onInteractNpc?.(npc.id);
          return true;
        }
      }
    }

    // 2. Unbalanced Crystals (within 8.5m)
    for (const cr of this.puzzleCrystals) {
      if (cr.activated) continue;
      _clickProj.set(cr.x, cr.y + 1.0, cr.z).project(camera);
      if (_clickProj.z >= -1 && _clickProj.z <= 1) {
        const sx = (_clickProj.x * 0.5 + 0.5) * viewportW;
        const sy = (-_clickProj.y * 0.5 + 0.5) * viewportH;
        if (Math.hypot(clientX - sx, clientY - sy) <= 54 && Math.hypot(cr.x - this.hero.x, cr.z - this.hero.z) <= 8.5) {
          return this.activatePuzzleCrystal(cr.idx);
        }
      }
    }

    // 3. 3D Warp Portals (clickable when nearby or directly tapped)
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

    // 4. 3D Golden Chests (if within 8.5m of Hero)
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

  private getActiveBuffTotals() {
    let atkPct = 0;
    let matkPct = 0;
    let aspdPct = 0;
    let movePct = 0;
    let critBonus = 0;
    let dmgRedPct = 0;
    let cdRateBonus = 0;
    for (const b of this.activeBuffs.values()) {
      atkPct += b.atkPct;
      matkPct += b.matkPct;
      aspdPct += b.aspdPct;
      movePct += b.movePct;
      critBonus += b.critBonus;
      dmgRedPct = Math.min(0.65, dmgRedPct + b.dmgRedPct);
      cdRateBonus += b.cdRateBonus;
    }
    return { atkPct, matkPct, aspdPct, movePct, critBonus, dmgRedPct, cdRateBonus };
  }

  private getEquippedSkillForSlot(slot: SkillId): { def: RoSkillDef; level: number } | null {
    const build = this.progression.getBuild(this.hero.classId);
    const page = this.progression.state.activeSkillPage;
    const skillId = build.hotbar[page * 5 + (slot - 1)];
    if (!skillId) return null;
    const def = getSkillById(this.hero.classId, skillId);
    if (!def) return null;
    const level = Math.max(1, build.skillLevels[skillId] ?? 1);
    return { def, level };
  }

  public update(
    dt: number,
    playing: boolean,
    input: InputSnapshot | null,
    camYaw: number,
    camPitch: number,
    camPos?: THREE.Vector3,
  ): void {
    this.elapsed += dt;
    this.lastCamYaw = camYaw;
    const h = this.hero;
    const cls = getHeroClassDef(h.classId);
    const p = this.combatProfile;
    const buffTotals = this.getActiveBuffTotals();

    this.portalArrivalCooldown = Math.max(0, this.portalArrivalCooldown - dt);
    this.shrineCooldown = Math.max(0, this.shrineCooldown - dt);
    this.shrineBuffTimer = Math.max(0, this.shrineBuffTimer - dt);
    this.chainBoltCd = Math.max(0, this.chainBoltCd - dt);
    this.autoBowlingCd = Math.max(0, this.autoBowlingCd - dt);
    this.swordWaveCd = Math.max(0, this.swordWaveCd - dt);
    this.falconDiveCd = Math.max(0, this.falconDiveCd - dt);
    this.divinePunishCd = Math.max(0, this.divinePunishCd - dt);
    this.cicadaCd = Math.max(0, this.cicadaCd - dt);

    for (let i = 0; i < 3; i++) {
      this.potionCds[i] = Math.max(0, this.potionCds[i] - dt);
    }
    for (const [bid, b] of this.activeBuffs.entries()) {
      b.remaining -= dt;
      if (b.remaining <= 0) {
        this.activeBuffs.delete(bid);
      }
    }

    const cdRate = p.cdRateMult * (1 + buffTotals.cdRateBonus);

    if (playing) {
      const hpRegen = cls.perks.hpRegenPerSec + p.hpRegenPct;
      if (hpRegen > 0 && h.hp < h.maxHp) {
        h.hp = Math.min(h.maxHp, h.hp + h.maxHp * hpRegen * dt);
      }
      if (h.sp < h.maxSp) {
        const spRegen = 0.045 + p.spRegenPct;
        h.sp = Math.min(h.maxSp, h.sp + h.maxSp * spRegen * dt);
      }
    }

    const maxCharges = this.getEffectiveMaxDodgeCharges();
    if (h.dodgeCharges < maxCharges) {
      h.dodgeRechargeTimer += dt * cdRate;
      if (h.dodgeRechargeTimer >= h.dodgeMaxCd) {
        h.dodgeRechargeTimer -= h.dodgeMaxCd;
        h.dodgeCharges = Math.min(maxCharges, h.dodgeCharges + 1);
        if (h.dodgeCharges >= maxCharges) {
          h.dodgeRechargeTimer = 0;
        }
      }
    } else {
      h.dodgeRechargeTimer = 0;
    }

    h.invulnTimer = Math.max(0, h.invulnTimer - dt);
    this.perfectCounterTimer = Math.max(0, this.perfectCounterTimer - dt);
    h.hitFlash = Math.max(0, h.hitFlash - dt * 5.0);
    h.comboResetTimer = Math.max(0, h.comboResetTimer - dt);
    if (h.comboResetTimer === 0 && h.state !== 'attack') h.comboStep = 1;
    h.comboExpire = Math.max(0, h.comboExpire - dt);
    if (h.comboExpire === 0) h.combo = 0;

    if (h.imbueTimer > 0) {
      h.imbueTimer = Math.max(0, h.imbueTimer - dt);
      if (h.imbueTimer === 0) {
        h.element = cls.defaultElement;
      }
    }

    for (const [skillId, entry] of this.skillCdsById.entries()) {
      entry.remaining = Math.max(0, entry.remaining - dt * cdRate);
      if (entry.remaining <= 0) {
        this.skillCdsById.delete(skillId);
      }
    }
    for (const sid of [1, 2, 3, 4, 5] as SkillId[]) {
      const equipped = this.getEquippedSkillForSlot(sid);
      if (equipped) {
        const entry = this.skillCdsById.get(equipped.def.id);
        h.skillCds[sid] = entry ? entry.remaining : 0;
        h.skillMaxCds[sid] = entry ? entry.total : equipped.def.cooldown;
      } else {
        h.skillCds[sid] = 0;
        h.skillMaxCds[sid] = 1;
      }
    }

    if (playing && input) {
      if (input.pageTogglePressed) {
        this.toggleSkillPage();
      }
      if (input.potionPressed !== null) {
        this.usePotion(input.potionPressed);
      }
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
      h.squashX = 1 + Math.sin(this.elapsed * 2.4) * 0.02;
      h.squashY = 1 - Math.sin(this.elapsed * 2.4) * 0.02;
      this.updateMonstersIdle(dt);
      this.syncTransforms(camYaw, camPitch, dt);
      this.renderVfxStreams(dt, camYaw, camPos);
      this.overlay.updateAndRender(dt, this.titleDummyCam, []);
      return;
    }

    if (!freezeActors) {
      const manualMove = Boolean(input && Math.hypot(input.moveX, input.moveY) > 0.14);
      const effectiveInput = this.autoEnabled ? this.computeAutoAiInput(input, camYaw, worldDt) : input;
      if (effectiveInput) {
        this.updateHero(worldDt, effectiveInput, camYaw);
      }
      this.updateWorldInteractions(worldDt, manualMove);
      this.updateMonsters(worldDt);
      this.updateCompanions(worldDt, camYaw);
      this.updateProjectiles(worldDt);
    } else {
      h.hitFlash = Math.max(0, h.hitFlash - dt * 2);
    }

    this.updateSkillTimelines(dt);
    this.syncTransforms(camYaw, camPitch, dt);
    this.renderVfxStreams(dt, camYaw, camPos);
  }

  private updateWorldInteractions(dt: number, manualMove: boolean): void {
    const h = this.hero;
    const cfg = ZONE_CONFIGS[this.world.zoneId] ?? ZONE_CONFIGS.southwind;

    // 0. Safe Camp & Portal Safe Sanctuary Passive HP/SP Recovery (+ shop sanctuary blessing)
    if (this.isInAnySafeSanctuary(h.x, h.z)) {
      h.hp = Math.min(h.maxHp, h.hp + h.maxHp * 0.12 * dt);
      h.sp = Math.min(h.maxSp, h.sp + h.maxSp * 0.14 * dt);
      for (const ally of this.companions) {
        ally.hp = Math.min(ally.maxHp, ally.hp + ally.maxHp * 0.16 * dt);
      }
      this.campHealTick += dt;
      if (this.campHealTick >= 1.8) {
        this.campHealTick = 0;
        if (h.hp < h.maxHp - 5) {
          this.overlay.spawnDamage(h.x, h.y + 2.5, h.z, Math.round(h.maxHp * 0.08), { heal: true });
        }
      }
    }
    if (this.activeBuffs.has('bless_sanctuary')) {
      h.hp = Math.min(h.maxHp, h.hp + h.maxHp * 0.025 * dt);
      h.sp = Math.min(h.maxSp, h.sp + h.maxSp * 0.03 * dt);
      for (const ally of this.companions) {
        ally.hp = Math.min(ally.maxHp, ally.hp + ally.maxHp * 0.03 * dt);
      }
    }

    // 0B. Respawn smashed crates
    for (const cr of this.crates) {
      if (!cr.alive) {
        cr.respawnTimer -= dt;
        if (cr.respawnTimer <= 0) {
          cr.alive = true;
          this.emitSparkBurst(cr.x, cr.y + 0.6, cr.z, 10, 0xd48446, 0xfef08a);
        }
      }
    }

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

    // 2. Roadside Blessing Buff Shrine removed per balance update

    // 3. Walk-in 3D Warp Portal transition (manual walk-in only when AUTO is grinding)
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

  private spawnProjectile(opts: {
    kind: ActiveProjectile['kind'];
    fromAlly?: boolean;
    attackerLevel?: number;
    x: number;
    y: number;
    z: number;
    dirX: number;
    dirZ: number;
    vy?: number;
    speed: number;
    maxAge: number;
    dmg: number;
    heavy?: boolean;
    elem: ElementType;
    roElem: RoElementType;
    isMagic?: boolean;
    hex: number;
    coreHex?: number;
    splashRadius?: number;
    piercing?: boolean;
    homingId?: number | null;
  }): void {
    const len = Math.hypot(opts.dirX, opts.dirZ) || 1;
    const dx = opts.dirX / len;
    const dz = opts.dirZ / len;
    this.projectiles.push({
      kind: opts.kind,
      fromAlly: opts.fromAlly,
      attackerLevel: opts.attackerLevel,
      x: opts.x,
      y: opts.y,
      z: opts.z,
      vx: dx * opts.speed,
      vy: opts.vy ?? 0,
      vz: dz * opts.speed,
      prevX: opts.x,
      prevY: opts.y,
      prevZ: opts.z,
      speed: opts.speed,
      age: 0,
      maxAge: opts.maxAge,
      dmg: opts.dmg,
      heavy: Boolean(opts.heavy),
      elem: opts.elem,
      roElem: opts.roElem,
      isMagic: Boolean(opts.isMagic),
      hex: opts.hex,
      coreHex: opts.coreHex ?? 0xffffff,
      splashRadius: opts.splashRadius ?? 0,
      piercing: Boolean(opts.piercing),
      homingId: opts.homingId ?? null,
      hitIds: new Set<number>(),
      spin: Math.random() * Math.PI * 2,
    });
  }

  private updateProjectiles(dt: number): void {
    for (let i = this.projectiles.length - 1; i >= 0; i--) {
      const pr = this.projectiles[i];
      pr.age += dt;
      if (pr.age >= pr.maxAge) {
        this.projectiles.splice(i, 1);
        continue;
      }
      pr.prevX = pr.x;
      pr.prevY = pr.y;
      pr.prevZ = pr.z;
      pr.spin += dt * 18.0;

      // Gentle homing steering for Mage bolts / Holy spears
      if (pr.homingId !== null) {
        const tgt = this.monsters.find((m) => m.alive && m.id === pr.homingId);
        if (tgt) {
          const tx = tgt.x - pr.x;
          const tz = tgt.z - pr.z;
          const td = Math.hypot(tx, tz) || 1;
          const steer = Math.min(1, dt * (pr.kind === 'holy_spear' ? 9.0 : 6.2));
          const nx = pr.vx / pr.speed;
          const nz = pr.vz / pr.speed;
          const rx = nx + (tx / td - nx) * steer;
          const rz = nz + (tz / td - nz) * steer;
          const rl = Math.hypot(rx, rz) || 1;
          pr.vx = (rx / rl) * pr.speed;
          pr.vz = (rz / rl) * pr.speed;
        }
      }

      pr.x += pr.vx * dt;
      pr.z += pr.vz * dt;
      const gY = getWalkableHeight(pr.x, pr.z);
      if (pr.kind === 'holy_spear') {
        pr.y += pr.vy * dt;
        pr.vy -= 14.0 * dt;
        if (pr.y < gY + 0.55) pr.y = gY + 0.55;
      } else {
        pr.y = Math.max(gY + 0.95, pr.y + pr.vy * dt);
      }

      // Break nearby wooden crates & resonate crystals with ranged attacks
      if (!pr.fromAlly) {
        for (const cr of this.crates) {
          if (cr.alive && Math.hypot(cr.x - pr.x, cr.z - pr.z) <= 1.25) {
            this.smashCrate(cr);
          }
        }
        for (const ch of this.chests) {
          if (!ch.opened && Math.hypot(ch.x - pr.x, ch.z - pr.z) <= 1.5) {
            this.openGoldenChest(ch);
          }
        }
      }

      // Monster collision check
      let consumed = false;
      for (const m of this.monsters) {
        if (!m.alive || pr.hitIds.has(m.id)) continue;
        const hitR = m.kind === 'boss' ? 2.15 : m.elite ? 1.55 : 1.18;
        if (Math.hypot(m.x - pr.x, m.z - pr.z) <= hitR) {
          pr.hitIds.add(m.id);
          const dirLen = Math.hypot(pr.vx, pr.vz) || 1;
          const kx = pr.vx / dirLen;
          const kz = pr.vz / dirLen;
          this.damageMonster(
            m,
            pr.dmg,
            pr.heavy,
            kx,
            kz,
            pr.heavy ? 3.8 : 1.8,
            pr.heavy && pr.kind === 'bolt' ? 2.2 : 0,
            pr.heavy && !pr.fromAlly ? 0.032 : 0,
            pr.elem,
            Boolean(pr.fromAlly),
            pr.isMagic,
            pr.roElem,
            pr.attackerLevel,
          );
          this.emitSparkBurst(
            pr.x,
            pr.y,
            pr.z,
            pr.kind === 'bolt' ? 14 : pr.kind === 'holy_spear' ? 16 : 8,
            pr.hex,
            pr.coreHex,
          );

          if (pr.splashRadius > 0.2) {
            this.rings.push({
              x: pr.x,
              z: pr.z,
              r0: 0.25,
              r1: pr.splashRadius,
              width: 0.42,
              hex: pr.hex,
              age: 0,
              duration: 0.3,
            });
            for (const o of this.monsters) {
              if (!o.alive || o.id === m.id) continue;
              const od = Math.hypot(o.x - pr.x, o.z - pr.z);
              if (od <= pr.splashRadius) {
                this.damageMonster(
                  o,
                  pr.dmg * 0.62,
                  false,
                  (o.x - pr.x) / (od || 1),
                  (o.z - pr.z) / (od || 1),
                  2.2,
                  0,
                  0,
                  pr.elem,
                  true,
                  pr.isMagic,
                  pr.roElem,
                  pr.attackerLevel,
                );
              }
            }
          }

          if (!pr.piercing) {
            consumed = true;
            break;
          }
        }
      }

      if (consumed) {
        this.projectiles.splice(i, 1);
      }
    }
  }

  private updateCompanions(dt: number, camYaw: number): void {
    const h = this.hero;
    if (this.wipeReviveTimer > 0) {
      this.wipeReviveTimer -= dt;
      if (this.wipeReviveTimer <= 0) {
        this.reviveWholeParty(true);
      }
      return;
    }
    if (this.companions.length === 0) return;

    const heroInSafeCamp = this.isInAnySafeSanctuary(h.x, h.z);
    const wingOffsets = [-2.05, 2.05, Math.PI];
    const wingDists = [2.85, 2.85, 3.65];

    for (const ally of this.companions) {
      ally.attackCd = Math.max(0, ally.attackCd - dt);
      ally.skillCd = Math.max(0, ally.skillCd - dt);
      if (ally.actionTimer > 0) {
        ally.actionTimer = Math.max(0, ally.actionTimer - dt);
      }

      if (ally.downed) {
        if (heroInSafeCamp) {
          ally.downed = false;
          ally.hp = Math.round(ally.maxHp * 0.65);
          this.overlay.spawnDamage(ally.x, ally.y + 2.3, ally.z, ally.hp, { label: `✦ ${ally.name} 蘇醒`, heal: true });
        } else {
          ally.action = 'idle';
          ally.jumpY = 0;
          continue;
        }
      }

      const allyProf = this.progression.getComputedProfile(ally.classId);

      // Teleport catch-up if far behind Hero
      const distToHero = Math.hypot(ally.x - h.x, ally.z - h.z);
      if (distToHero > 26.0) {
        const ang = wingOffsets[ally.slot] ?? Math.PI;
        const tp = resolveWalkableMove(h.x, h.z, h.x + Math.cos(ang) * 2.8, h.z + Math.sin(ang) * 2.8, 0.4);
        ally.x = tp.x;
        ally.z = tp.z;
        ally.y = tp.y;
        this.emitSparkBurst(ally.x, ally.y + 1.1, ally.z, 10, 0x5eead4, 0xffffff);
      }

      // LAN Co-op Phone Controller Override (P2-P4 inside test mode!)
      const pad = this.progression.state.testMode ? this.guestInputs[ally.slot] : null;
      if (pad) {
        const mag = Math.hypot(pad.x, pad.y);
        if (mag > 0.08) {
          const moveSpd = 6.2;
          const mx = pad.x * Math.cos(camYaw) + pad.y * Math.sin(camYaw);
          const mz = -pad.x * Math.sin(camYaw) + pad.y * Math.cos(camYaw);
          const res = resolveWalkableMove(ally.x, ally.z, ally.x + mx * moveSpd * dt, ally.z + mz * moveSpd * dt, 0.4);
          ally.x = res.x;
          ally.z = res.z;
          ally.y = res.y;
          ally.dirX = mx / (Math.hypot(mx, mz) || 1);
          ally.dirZ = mz / (Math.hypot(mx, mz) || 1);
          ally.action = 'move';
          ally.facing = pad.x >= 0 ? 1 : -1;
          ally.jumpY = Math.abs(Math.sin(this.elapsed * 10 + ally.phase)) * 0.07;
        } else if (ally.actionTimer <= 0) {
          ally.action = 'idle';
          ally.jumpY = 0;
        }
        const allyLv = this.progression.getMemberLoadout(ally.classId).level;
        const guestPower = (ally.classId === 'mage' || ally.classId === 'priest' ? allyProf.matk : allyProf.atk) * 0.65;
        if (pad.skill && ally.skillCd <= 0) {
          ally.skillCd = 4.2;
          ally.action = 'skill';
          ally.actionDuration = 0.48;
          ally.actionTimer = 0.48;
          if (ally.classId === 'priest') {
            h.hp = Math.min(h.maxHp, h.hp + Math.round(h.maxHp * 0.3));
            for (const c of this.companions) {
              c.downed = false;
              c.hp = Math.min(c.maxHp, c.hp + Math.round(c.maxHp * 0.35));
            }
            this.spawnMagicCircle(ally.x, ally.z, 4.4, 0x4ade80, 0xffdf00, 1.1, 2.0, 8);
          } else {
            const foe = this.findNearestEnemy(ally.x, ally.z, 12.0);
            if (foe) {
              this.damageMonster(foe, guestPower * 1.9, true, 0, 0, 3.2, 1.8, 0, getHeroClassDef(ally.classId).defaultElement, true, ally.classId === 'mage', undefined, allyLv);
            }
          }
        } else if (pad.attack && ally.attackCd <= 0) {
          ally.attackCd = 0.65;
          ally.action = 'attack';
          ally.actionDuration = 0.3;
          ally.actionTimer = 0.3;
          const foe = this.findNearestEnemy(ally.x, ally.z, ally.classId === 'knight' || ally.classId === 'assassin' ? 3.8 : 11.5);
          if (foe) {
            this.damageMonster(foe, guestPower, false, 0, 0, 1.4, 0.4, 0, getHeroClassDef(ally.classId).defaultElement, true, ally.classId === 'mage' || ally.classId === 'priest', undefined, allyLv);
          }
        }
        continue;
      }

      // 1. Dodge out of Boss lightning red circles, charge lanes, and enemy windups
      let evadeX = 0;
      let evadeZ = 0;
      for (const lz of this.lightningZones) {
        if (lz.struck) continue;
        const dx = ally.x - lz.x;
        const dz = ally.z - lz.z;
        const d = Math.hypot(dx, dz);
        if (d < lz.radius + 1.0) {
          evadeX += d > 0.05 ? dx / d : 1;
          evadeZ += d > 0.05 ? dz / d : 0;
        }
      }
      for (const cl of this.chargeLanes) {
        if (cl.charging) continue;
        const rx = ally.x - cl.x0;
        const rz = ally.z - cl.z0;
        const along = rx * cl.dx + rz * cl.dz;
        const perp = rx * -cl.dz + rz * cl.dx;
        if (along > -1.0 && along < cl.length + 1.0 && Math.abs(perp) < 2.2) {
          const sign = perp >= 0 ? 1 : -1;
          evadeX += -cl.dz * sign;
          evadeZ += cl.dx * sign;
        }
      }
      for (const m of this.monsters) {
        if (!m.alive || m.windupTimer <= 0) continue;
        const dx = ally.x - m.windupTargetX;
        const dz = ally.z - m.windupTargetZ;
        const d = Math.hypot(dx, dz);
        if (d < m.windupRadius + 0.65) {
          evadeX += d > 0.05 ? dx / d : 0.7;
          evadeZ += d > 0.05 ? dz / d : 0.7;
        }
      }

      // Calculate 3-wing crescent formation behind Hero (4-player squad!)
      const baseAngle = Math.atan2(h.dirZ, h.dirX);
      const wingAng = baseAngle + (wingOffsets[ally.slot] ?? Math.PI);
      const wingDist = wingDists[ally.slot] ?? 3.2;
      const formX = h.x + Math.cos(wingAng) * wingDist;
      const formZ = h.z + Math.sin(wingAng) * wingDist;

      if (Math.hypot(evadeX, evadeZ) > 0.1) {
        const len = Math.hypot(evadeX, evadeZ) || 1;
        const res = resolveWalkableMove(ally.x, ally.z, ally.x + (evadeX / len) * 7.6 * dt, ally.z + (evadeZ / len) * 7.6 * dt, 0.4);
        ally.x = res.x;
        ally.z = res.z;
        ally.y = res.y;
        ally.dirX = evadeX / len;
        ally.dirZ = evadeZ / len;
        ally.action = 'move';
        ally.jumpY = Math.abs(Math.sin(this.elapsed * 11 + ally.phase)) * 0.1;
        const scrX = ally.dirX * Math.cos(camYaw) - ally.dirZ * Math.sin(camYaw);
        if (Math.abs(scrX) > 0.08) ally.facing = scrX >= 0 ? 1 : -1;
        continue;
      }

      // 2. Priest Support Heal & Revive Priority!
      if (ally.classId === 'priest' && ally.skillCd <= 0) {
        const downedAlly = this.companions.find((c) => c.downed);
        const lowHero = h.hp < h.maxHp * 0.78;
        const lowAlly = this.companions.some((c) => !c.downed && c.hp < c.maxHp * 0.78);
        if (downedAlly) {
          ally.skillCd = 6.5;
          ally.action = 'skill';
          ally.actionDuration = 0.52;
          ally.actionTimer = 0.52;
          downedAlly.downed = false;
          downedAlly.hp = Math.round(downedAlly.maxHp * 0.5);
          this.spawnMagicCircle(downedAlly.x, downedAlly.z, 3.6, 0x4ade80, 0xffdf00, 1.3, 2.2, 8);
          this.overlay.spawnDamage(downedAlly.x, downedAlly.y + 2.5, downedAlly.z, downedAlly.hp, {
            label: `✦ 復活術 · ${downedAlly.name}!`,
            heal: true,
          });
          continue;
        }
        if (lowHero || lowAlly) {
          ally.skillCd = 4.6;
          ally.action = 'skill';
          ally.actionDuration = 0.52;
          ally.actionTimer = 0.52;
          const healHero = Math.max(85, Math.round(h.maxHp * 0.26));
          h.hp = Math.min(h.maxHp, h.hp + healHero);
          for (const c of this.companions) {
            if (!c.downed) c.hp = Math.min(c.maxHp, c.hp + Math.round(c.maxHp * 0.3));
          }
          this.spawnMagicCircle(h.x, h.z, 4.4, 0x4ade80, 0xffdf00, 1.0, 1.8, 8);
          this.pillars.push({ x: h.x, y: h.y, z: h.z, height: 8.5, radius: 0.85, hex: 0xfef08a, age: 0, duration: 0.5 });
          this.emitSparkBurst(h.x, h.y + 1.1, h.z, 20, 0x4ade80, 0xfef08a);
          this.overlay.spawnDamage(h.x, h.y + 2.6, h.z, healHero, { heal: true });
          continue;
        }
      }

      // 3. Acquire GM's active target (or nearest enemy) whenever hero is attacking or outside Safe Sanctuary
      const heroAttacking = h.state === 'attack' || h.state.startsWith('skill');
      const selectedTarget =
        this.selectedMobId !== null
          ? this.monsters.find(
              (m) => m.alive && m.id === this.selectedMobId && Math.hypot(m.x - h.x, m.z - h.z) <= 26.0,
            ) ?? null
          : null;
      const target =
        heroAttacking || !heroInSafeCamp
          ? selectedTarget ?? this.findNearestEnemy(h.x, h.z, heroAttacking ? 24.0 : 20.5)
          : null;
      if (target) {
        const dx = target.x - ally.x;
        const dz = target.z - ally.z;
        const dist = Math.hypot(dx, dz) || 1;
        const isRanged =
          ally.classId === 'mage' || ally.classId === 'archer' || ally.classId === 'priest' || ally.classId === 'ninja';
        const desiredDist =
          ally.classId === 'knight' ? 2.4 : ally.classId === 'assassin' ? 2.3 : ally.classId === 'ninja' ? 7.8 : 10.2;
        ally.dirX = dx / dist;
        ally.dirZ = dz / dist;
        const scrX = ally.dirX * Math.cos(camYaw) - ally.dirZ * Math.sin(camYaw);
        if (Math.abs(scrX) > 0.08) ally.facing = scrX >= 0 ? 1 : -1;

        const skillCastRange = desiredDist + (isRanged ? 4.5 : 2.6);
        if (heroAttacking && ally.skillCd > 1.2) {
          ally.skillCd = Math.max(0, ally.skillCd - dt * 1.45);
        }

        if (dist > desiredDist + 0.65 && ally.actionTimer <= 0) {
          const moveSpd = (ally.classId === 'assassin' || ally.classId === 'ninja' ? 6.4 : 5.5) + (heroAttacking ? 1.2 : 0);
          const nx = ally.x + ally.dirX * moveSpd * dt;
          const nz = ally.z + ally.dirZ * moveSpd * dt;
          if (heroAttacking || !this.isInAnySafeSanctuary(nx, nz)) {
            const res = resolveWalkableMove(ally.x, ally.z, nx, nz, 0.4);
            ally.x = res.x;
            ally.z = res.z;
            ally.y = res.y;
          }
          ally.action = 'move';
          ally.jumpY = Math.abs(Math.sin(this.elapsed * 9.5 + ally.phase)) * 0.07;
        }
        if (dist <= skillCastRange) {
          if (dist <= desiredDist + 0.65) ally.jumpY = 0;
          const allyLv = this.progression.getMemberLoadout(ally.classId).level;
          const allyPower = (ally.classId === 'mage' || ally.classId === 'priest' ? allyProf.matk : allyProf.atk) * 0.52;
          if (ally.skillCd <= 0) {
            ally.skillCd = 2.8 + ally.slot * 0.45;
            ally.action = 'skill';
            ally.actionDuration = 0.48;
            ally.actionTimer = 0.48;
            const aVfx = RO_CLASS_VFX[ally.classId];
            if (ally.classId === 'knight') {
              this.spawnMagicCircle(ally.x, ally.z, 3.8, aVfx.primary, aVfx.secondary, 0.78, 1.9, 4);
              this.rings.push({ x: ally.x, z: ally.z, r0: 0.4, r1: 4.4, width: 0.62, hex: aVfx.primary, age: 0, duration: 0.38 });
              this.overlay.spawnDamage(ally.x, ally.y + 2.4, ally.z, 0, { label: '✦ 怒爆!', color: aVfx.labelColor });
              for (const m of this.monsters) {
                if (m.alive && Math.hypot(m.x - ally.x, m.z - ally.z) <= 4.8) {
                  this.damageMonster(m, allyPower * 1.4, true, (m.x - ally.x) / 3, (m.z - ally.z) / 3, 4.2, 2.2, 0, 'fire', true, false, 'fire', allyLv);
                }
              }
            } else if (ally.classId === 'archer') {
              this.spawnMagicCircle(ally.x, ally.z, 2.6, aVfx.primary, aVfx.accent, 0.65, 2.1, 6);
              this.overlay.spawnDamage(ally.x, ally.y + 2.4, ally.z, 0, { label: '✦ 散射箭雨!', color: aVfx.labelColor });
              const baseAng = Math.atan2(ally.dirZ, ally.dirX);
              for (const off of [-0.16, 0, 0.16]) {
                this.spawnProjectile({
                  kind: 'arrow',
                  fromAlly: true,
                  attackerLevel: allyLv,
                  x: ally.x + Math.cos(baseAng + off) * 0.7,
                  y: ally.y + 1.15,
                  z: ally.z + Math.sin(baseAng + off) * 0.7,
                  dirX: Math.cos(baseAng + off),
                  dirZ: Math.sin(baseAng + off),
                  speed: 28,
                  maxAge: 0.75,
                  dmg: allyPower * 0.85,
                  heavy: off === 0,
                  elem: 'wind',
                  roElem: 'wind',
                  hex: aVfx.primary,
                  coreHex: aVfx.accent,
                });
              }
            } else if (ally.classId === 'mage') {
              this.spawnMagicCircle(target.x, target.z, 3.4, aVfx.primary, aVfx.secondary, 0.88, 2.0, 8);
              this.overlay.spawnDamage(ally.x, ally.y + 2.4, ally.z, 0, { label: '✦ 星火爆炎!', color: aVfx.labelColor });
              this.spawnProjectile({
                kind: 'bolt',
                fromAlly: true,
                attackerLevel: allyLv,
                x: ally.x + ally.dirX * 0.7,
                y: ally.y + 1.25,
                z: ally.z + ally.dirZ * 0.7,
                dirX: ally.dirX,
                dirZ: ally.dirZ,
                speed: 19,
                maxAge: 1.0,
                dmg: allyPower * 1.5,
                heavy: true,
                elem: 'fire',
                roElem: 'fire',
                isMagic: true,
                hex: 0xd98a4a,
                coreHex: aVfx.accent,
                splashRadius: 2.9,
                homingId: target.id,
              });
            } else if (ally.classId === 'priest') {
              this.spawnMagicCircle(target.x, target.z, 3.1, aVfx.primary, aVfx.secondary, 0.85, 1.8, 8);
              this.overlay.spawnDamage(ally.x, ally.y + 2.4, ally.z, 0, { label: '✦ 聖光審判!', color: aVfx.labelColor });
              this.spawnProjectile({
                kind: 'holy_spear',
                fromAlly: true,
                attackerLevel: allyLv,
                x: ally.x + ally.dirX * 0.5,
                y: ally.y + 2.6,
                z: ally.z + ally.dirZ * 0.5,
                dirX: ally.dirX,
                dirZ: ally.dirZ,
                vy: -2.2,
                speed: 21,
                maxAge: 0.9,
                dmg: allyPower * 1.3,
                heavy: true,
                elem: 'thunder',
                roElem: 'holy',
                isMagic: true,
                hex: aVfx.primary,
                coreHex: aVfx.accent,
                splashRadius: 2.2,
                homingId: target.id,
              });
            } else if (ally.classId === 'ninja') {
              this.spawnMagicCircle(ally.x, ally.z, 2.7, aVfx.primary, aVfx.secondary, 0.72, 2.4, 5);
              this.overlay.spawnDamage(ally.x, ally.y + 2.4, ally.z, 0, { label: '✦ 風魔雙鏢!', color: aVfx.labelColor });
              const baseAng = Math.atan2(ally.dirZ, ally.dirX);
              for (const off of [-0.18, 0.18]) {
                this.spawnProjectile({
                  kind: 'shuriken',
                  fromAlly: true,
                  attackerLevel: allyLv,
                  x: ally.x + Math.cos(baseAng + off) * 0.65,
                  y: ally.y + 1.08,
                  z: ally.z + Math.sin(baseAng + off) * 0.65,
                  dirX: Math.cos(baseAng + off),
                  dirZ: Math.sin(baseAng + off),
                  speed: 24,
                  maxAge: 0.72,
                  dmg: allyPower * 0.95,
                  elem: 'water',
                  roElem: 'water',
                  hex: aVfx.primary,
                  coreHex: aVfx.accent,
                  piercing: true,
                });
              }
            } else {
              this.spawnMagicCircle(target.x, target.z, 2.8, aVfx.primary, aVfx.secondary, 0.72, 2.6, 6);
              this.overlay.spawnDamage(ally.x, ally.y + 2.4, ally.z, 0, { label: '✦ 音速十字斬!', color: aVfx.labelColor });
              const aimAng = Math.atan2(ally.dirZ, ally.dirX);
              this.slashes.push({
                cx: ally.x + ally.dirX * 0.9,
                cy: ally.y + 1.05,
                cz: ally.z + ally.dirZ * 0.9,
                radius: 2.8,
                width: 0.95,
                startAng: aimAng - 1.4,
                sweepAng: 2.8,
                tiltX: 0.35,
                tiltZ: -0.35,
                innerHex: aVfx.accent,
                outerHex: aVfx.primary,
                age: 0,
                duration: 0.26,
              });
              this.damageMonster(target, allyPower * 1.55, true, ally.dirX, ally.dirZ, 3.0, 1.5, 0, getHeroClassDef(ally.classId).defaultElement, true, false, undefined, allyLv);
            }
          } else if (dist <= desiredDist + 1.8 && ally.attackCd <= 0) {
            ally.attackCd = ally.classId === 'assassin' || ally.classId === 'ninja' ? 0.85 : 1.15;
            ally.action = 'attack';
            ally.actionDuration = 0.34;
            ally.actionTimer = 0.34;
            const elem = getHeroClassDef(ally.classId).defaultElement;
            if (isRanged) {
              const pKind: ActiveProjectile['kind'] =
                ally.classId === 'archer'
                  ? 'arrow'
                  : ally.classId === 'mage'
                    ? 'bolt'
                    : ally.classId === 'priest'
                      ? 'holy_spear'
                      : 'shuriken';
              this.spawnProjectile({
                kind: pKind,
                fromAlly: true,
                attackerLevel: allyLv,
                x: ally.x + ally.dirX * 0.7,
                y: ally.y + (pKind === 'holy_spear' ? 2.1 : 1.15),
                z: ally.z + ally.dirZ * 0.7,
                dirX: ally.dirX,
                dirZ: ally.dirZ,
                vy: pKind === 'holy_spear' ? -1.4 : 0,
                speed: pKind === 'arrow' ? 27 : pKind === 'shuriken' ? 23 : 19,
                maxAge: 0.85,
                dmg: allyPower,
                elem,
                roElem: ally.classId === 'priest' ? 'holy' : ally.classId === 'mage' ? 'fire' : elem === 'water' ? 'water' : 'wind',
                isMagic: ally.classId === 'mage' || ally.classId === 'priest',
                hex: ELEMENT_META[elem].hex,
                coreHex: 0xffffff,
                homingId: pKind === 'bolt' || pKind === 'holy_spear' ? target.id : null,
              });
            } else {
              const aimAng = Math.atan2(ally.dirZ, ally.dirX);
              this.slashes.push({
                cx: ally.x + ally.dirX * 0.75,
                cy: ally.y + 1.0,
                cz: ally.z + ally.dirZ * 0.75,
                radius: 2.35,
                width: 0.65,
                startAng: aimAng - 1.1,
                sweepAng: 2.2,
                tiltX: 0.22,
                tiltZ: 0.14,
                innerHex: 0x76f6ff,
                outerHex: ELEMENT_META[elem].hex,
                age: 0,
                duration: 0.22,
              });
              this.damageMonster(target, allyPower, false, ally.dirX, ally.dirZ, 2.0, 0, 0, elem, true, false, undefined, allyLv);
            }
          }
        }
        continue;
      }

      // 4. Follow Hero back to 3-wing crescent formation
      const fdx = formX - ally.x;
      const fdz = formZ - ally.z;
      const fdist = Math.hypot(fdx, fdz);
      if (fdist > 0.65 && ally.actionTimer <= 0) {
        const res = resolveWalkableMove(ally.x, ally.z, ally.x + (fdx / fdist) * 5.4 * dt, ally.z + (fdz / fdist) * 5.4 * dt, 0.4);
        ally.x = res.x;
        ally.z = res.z;
        ally.y = res.y;
        ally.dirX = fdx / fdist;
        ally.dirZ = fdz / fdist;
        ally.action = 'move';
        ally.jumpY = Math.abs(Math.sin(this.elapsed * 9.5 + ally.phase)) * 0.06;
        const scrX = ally.dirX * Math.cos(camYaw) - ally.dirZ * Math.sin(camYaw);
        if (Math.abs(scrX) > 0.08) ally.facing = scrX >= 0 ? 1 : -1;
      } else if (ally.actionTimer <= 0) {
        ally.action = 'idle';
        ally.jumpY = 0;
      }
    }
  }

  private openGoldenChest(ch: GoldenChestUnit): void {
    if (ch.opened) return;
    ch.opened = true;
    ch.respawnTimer = 26.0;

    if (ch.isRuinsSecret) {
      this.progression.recordChapter1RuinsChest();
    }

    const rewardMult = 1.0;
    const bonusCore = ch.isRoyal ? 2 : rewardMult > 1.1 && Math.random() < 0.45 ? 2 : 1;
    const goldGain = Math.round((ch.isRoyal ? 160 : 72) * rewardMult);
    const expGain = Math.round((ch.isRoyal ? 140 : 65) * rewardMult);

    this.sound.playLevelUp();
    this.progression.addStarCores(bonusCore);
    this.progression.addGold(goldGain);
    this.progression.recordChestOpened();
    this.grantExp(expGain, Math.round(expGain * 0.75));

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
      label: ch.isRuinsSecret
        ? `👑 遺跡秘寶開啟! +${bonusCore}★星核 +${goldGain}星幣`
        : `寶箱開啟! +${bonusCore}★星核 +${goldGain}星幣`,
      color: '#fde047',
    });
  }

  public renderOverlay(dt: number, camera: THREE.Camera): void {
    this.overheadBars.length = 0;
    this.worldTags.length = 0;
    const h = this.hero;
    const cfg = ZONE_CONFIGS[this.world.zoneId] ?? ZONE_CONFIGS.southwind;

    // AI/LAN Companion Overhead Slim Bars
    for (const ally of this.companions) {
      const sheet = this.sprites.heroes.getActionSheet(ally.classId, ally.action);
      const allyLv = this.progression.getMemberLoadout(ally.classId).level;
      const guestTag = this.guestInputs[ally.slot] ? `P${ally.slot + 2}` : 'AI';
      this.overheadBars.push({
        wx: ally.x,
        wy: ally.y + ally.jumpY + sheet.worldHeight * ALLY_WORLD_SCALE + 0.14,
        wz: ally.z,
        footWy: ally.y + ally.jumpY + 0.04,
        ratio: ally.downed ? 0 : ally.hp / Math.max(1, ally.maxHp),
        widthPx: 64,
        fillColor: ally.downed ? '#64748b' : '#4ade80',
        levelLabel: String(allyLv),
        shortName: ally.name,
        roHeaderTag: `${guestTag} · ${ally.name}${ally.downed ? ' (倒地)' : ''}`,
        isElite: false,
        isAlly: true,
        downed: Boolean(ally.downed),
      });
    }

    for (const m of this.monsters) {
      if (!m.alive || m.kind !== 'mob') continue;
      if (Math.hypot(m.x - h.x, m.z - h.z) > 25) continue;
      const roMeta = RO_ELEMENT_META[m.roDef.element.type];
      const sheet = this.sprites.mobSheets.getSheet(m.mobId);
      const eliteScale = m.elite ? ELITE_WORLD_SCALE : 1.0;
      const spH = sheet.worldHeight * eliteScale;
      const masked = m.roDef.level >= h.level + 10;
      const isPassiveLow = m.roDef.level <= h.level - 10 && (m.provokedTimer ?? 0) <= 0;
      const selected = m.id === this.selectedMobId;
      const combatLeft = m.lastCombatTimer ?? 0;
      const engaged = m.chasing || combatLeft > 0 || m.hp < m.maxHp || selected;
      if (!engaged) {
        this.overheadBars.push({
          wx: m.x,
          wy: m.y + m.jumpY + spH + 0.12,
          wz: m.z,
          footWy: m.y + 0.05,
          ratio: 1,
          widthPx: 72,
          fillColor: roMeta.color,
          levelLabel: masked ? '??' : String(m.roDef.level),
          shortName: masked ? `?? ${m.name}` : m.name,
          isElite: m.elite || masked,
          idleOnly: true,
          alpha: 0.92,
        });
        continue;
      }
      const attrSizeTag = masked ? 'Lv.???' : formatRoAttrSizeTag(m.roDef);
      const fadeAlpha =
        m.chasing || selected ? 1 : Math.max(0.18, Math.min(1, combatLeft > 0 ? combatLeft / 1.1 : 0.72));
      this.overheadBars.push({
        wx: m.x,
        wy: m.y + m.jumpY + spH + 0.18,
        wz: m.z,
        footWy: m.y + 0.05,
        ratio: m.hp / Math.max(1, m.maxHp),
        widthPx: m.elite || masked ? 92 : 84,
        fillColor: masked ? '#ef4444' : m.elite ? '#facc15' : isPassiveLow ? '#94a3b8' : roMeta.color,
        badgeLabel: masked ? '??' : `${roMeta.label}${m.roDef.element.level}`,
        badgeColor: masked ? '#ef4444' : roMeta.color,
        badgeStroke: masked ? '#450a0a' : roMeta.stroke,
        levelLabel: masked ? '??' : String(m.roDef.level),
        shortName: m.name,
        roHeaderTag: masked
          ? `☠ 未知強敵 ${m.name}`
          : m.elite
            ? `👑 ${attrSizeTag} ${m.name}`
            : `${attrSizeTag} ${m.name}`,
        isElite: m.elite || masked,
        selected,
        idleOnly: false,
        alpha: fadeAlpha,
      });
    }

    // Camp & Portal Sanctuary NPC Tags
    for (const npc of this.npcs) {
      if (Math.hypot(npc.x - h.x, npc.z - h.z) <= 24) {
        const icon = npc.id === 'ellie' ? '💬' : npc.id === 'merchant' ? '🏪' : '🤝';
        const border = npc.id === 'ellie' ? '#fde047' : npc.id === 'merchant' ? '#38bdf8' : '#5eead4';
        this.worldTags.push({
          wx: npc.x,
          wy: npc.y + 2.65,
          wz: npc.z,
          text: `${icon} ${npc.name}`,
          bgColor: 'rgba(15, 23, 42, 0.88)',
          borderColor: border,
          textColor: '#fef9c3',
        });
      }
    }

    // Unbalanced Crystal Tags
    for (const cr of this.puzzleCrystals) {
      if (Math.hypot(cr.x - h.x, cr.z - h.z) <= 22) {
        this.worldTags.push({
          wx: cr.x,
          wy: cr.y + 2.35,
          wz: cr.z,
          text: cr.activated ? `✦ ${cr.label} 已共鳴` : `🔮 ${cr.label} (點擊/按F)`,
          bgColor: cr.activated ? 'rgba(6, 78, 59, 0.82)' : 'rgba(59, 7, 100, 0.86)',
          borderColor: cr.activated ? '#4ade80' : '#c084fc',
          textColor: cr.activated ? '#bbf7d0' : '#f3e8ff',
        });
      }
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



    this.edgeWaypoints.length = 0;
    const bossLive = this.monsters.find((m) => m.alive && m.kind === 'boss');
    if (bossLive && Math.hypot(bossLive.x - h.x, bossLive.z - h.z) > 12) {
      this.edgeWaypoints.push({
        wx: bossLive.x,
        wy: bossLive.y + 2.8,
        wz: bossLive.z,
        label: '👑 MVP',
        color: '#f43f5e',
      });
    }
    if (cfg.safeCampCenter) {
      const distCamp = Math.hypot(cfg.safeCampCenter.x - h.x, cfg.safeCampCenter.z - h.z);
      if (distCamp > 16) {
        this.edgeWaypoints.push({
          wx: cfg.safeCampCenter.x,
          wy: getWalkableHeight(cfg.safeCampCenter.x, cfg.safeCampCenter.z) + 2.2,
          wz: cfg.safeCampCenter.z,
          label: '🏕️ 營地',
          color: '#6ee7b7',
        });
      }
    }
    const nextCrystal = this.puzzleCrystals.find((cr) => !cr.activated);
    if (nextCrystal && Math.hypot(nextCrystal.x - h.x, nextCrystal.z - h.z) > 18) {
      this.edgeWaypoints.push({
        wx: nextCrystal.x,
        wy: nextCrystal.y + 2.0,
        wz: nextCrystal.z,
        label: '🔮 遺跡',
        color: '#d8b4fe',
      });
    }

    this.overlay.updateAndRender(dt, camera, this.overheadBars, this.worldTags, this.edgeWaypoints);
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

  private computeAutoAiInput(manual: InputSnapshot | null, camYaw: number, dt = 0.016): InputSnapshot {
    if (
      manual &&
      (manual.isManualMoving ||
        manual.attackPressed ||
        manual.dodgePressed ||
        manual.skillPressed ||
        manual.potionPressed !== null ||
        manual.pageTogglePressed)
    ) {
      this.autoCheckTimer = 0;
      this.autoStuckTimer = 0;
      this.autoBypassTimer = 0;
      return manual;
    }

    const h = this.hero;
    const p = this.combatProfile;
    let moveX = 0;
    let moveY = 0;
    let dodgePressed = false;
    let attackHeld = false;
    let skillPressed: SkillId | null = null;
    let potionPressed: PotionSlotIndex | null = null;

    this.autoBypassTimer = Math.max(0, this.autoBypassTimer - dt);
    for (const [id, until] of this.autoBlacklistMobs.entries()) {
      if (this.elapsed >= until) this.autoBlacklistMobs.delete(id);
    }
    for (const [idx, until] of this.autoBlacklistChests.entries()) {
      if (this.elapsed >= until) this.autoBlacklistChests.delete(idx);
    }

    if (h.hp < h.maxHp * 0.45 && this.potionCds[0] <= 0 && this.progression.state.potions.hp > 0) {
      potionPressed = 0;
    } else if (h.sp < h.maxSp * 0.2 && this.potionCds[1] <= 0 && this.progression.state.potions.sp > 0) {
      potionPressed = 1;
    }

    const smartAutoLoot = true;
    // 1. Dodge out of Boss crimson lightning circles
    for (const lz of this.lightningZones) {
      if (lz.struck) continue;
      const dx = h.x - lz.x;
      const dz = h.z - lz.z;
      const d = Math.hypot(dx, dz);
      const triggerFrac = smartAutoLoot ? 0.25 : 0.42;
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

    // Smart Auto: dodge sideways out of Boss charge lanes
    if (!dodgePressed && smartAutoLoot && h.dodgeCharges > 0) {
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

    const classifyBank = (px: number, pz: number): -1 | 0 | 1 => {
      const cz = riverCenterZ(px);
      const hw = riverHalfWidth(px) + 0.85;
      if (pz > cz + hw) return 1; // south bank
      if (pz < cz - hw) return -1; // north bank
      return 0; // inside river corridor (bridge/stepping stones/bank edge)
    };

    const isBlockedByTerrain = (tx: number, tz: number): boolean => {
      const hB = classifyBank(h.x, h.z);
      const tB = classifyBank(tx, tz);
      if (hB !== 0 && tB !== 0 && hB !== tB) return true;
      const inRuinsH = Math.hypot(h.x - RUINS_CENTER_X, h.z - RUINS_CENTER_Z) < 16.5;
      const inRuinsT = Math.hypot(tx - RUINS_CENTER_X, tz - RUINS_CENTER_Z) < 16.5;
      if (!inRuinsH && !inRuinsT) {
        const hUpper = h.z < -24.5;
        const tUpper = tz < -24.5;
        const hMid = h.z > -19.5;
        const tMid = tz > -19.5;
        if ((hUpper && tMid) || (hMid && tUpper)) return true;
      }
      return false;
    };

    // A* grid pathfinding across rivers, bridges, stepping stones, boardwalk piers, lagoons, lava trenches, oases, cliffs, and solid props
    const findNextMoveTarget = (tx: number, tz: number) => {
      const force = this.autoForcePathRecompute;
      this.autoForcePathRecompute = false;
      return this.autoPathfinder.nextWaypoint(h.x, h.z, tx, tz, this.elapsed, force);
    };

    const steerTowardWithAvoidance = (wxGoal: number, wzGoal: number): { x: number; y: number } => {
      const dx = wxGoal - h.x;
      const dz = wzGoal - h.z;
      const dist = Math.hypot(dx, dz);
      if (dist < 0.05) return { x: 0, y: 0 };
      const baseAng = Math.atan2(dz, dx);
      const isClear = (ang: number, dProbe: number): boolean =>
        isPositionWalkable(h.x + Math.cos(ang) * dProbe, h.z + Math.sin(ang) * dProbe, 0.46);

      const probeShort = Math.min(1.15, dist);
      const probeFar = Math.min(2.3, dist);
      let chosenAng = baseAng;
      const forwardClear =
        this.autoBypassTimer <= 0 && isClear(baseAng, probeShort) && isClear(baseAng, probeFar);

      if (!forwardClear) {
        const offsets = [0.42, 0.85, 1.32, 1.78, 2.28];
        let found = false;
        for (const sign of [this.autoSteerSign, -this.autoSteerSign] as const) {
          for (const off of offsets) {
            const ang = baseAng + off * sign;
            if (isClear(ang, 1.15) && isClear(ang, 2.15)) {
              chosenAng = ang;
              found = true;
              break;
            }
          }
          if (found) break;
        }
        if (!found) {
          for (const sign of [this.autoSteerSign, -this.autoSteerSign] as const) {
            for (const off of offsets) {
              const ang = baseAng + off * sign;
              if (isClear(ang, 0.9)) {
                chosenAng = ang;
                found = true;
                break;
              }
            }
            if (found) break;
          }
        }
      }

      return this.worldToScreenDir(Math.cos(chosenAng), Math.sin(chosenAng), camYaw);
    };

    const tickStuckWatchdog = (moving: boolean): boolean => {
      if (!moving || h.state === 'attack' || h.state === 'dodge') {
        this.autoCheckTimer = 0;
        this.autoStuckTimer = 0;
        this.autoLastX = h.x;
        this.autoLastZ = h.z;
        return false;
      }
      this.autoCheckTimer += dt;
      if (this.autoCheckTimer < 0.35) return false;
      const moved = Math.hypot(h.x - this.autoLastX, h.z - this.autoLastZ);
      this.autoLastX = h.x;
      this.autoLastZ = h.z;
      this.autoCheckTimer = 0;

      if (moved < 0.14) {
        this.autoStuckTimer += 0.35;
        this.autoSteerSign = this.autoSteerSign === 1 ? -1 : 1;
        this.autoBypassTimer = 0.45;
        this.autoForcePathRecompute = true;
        if (this.autoStuckTimer >= 1.75) {
          this.autoStuckTimer = 0;
          return true;
        }
      } else {
        this.autoStuckTimer = Math.max(0, this.autoStuckTimer - 0.35);
      }
      return false;
    };

    // Smart Auto: prioritize looting nearby unopened Golden Chests or ready Buff Shrine
    if (!dodgePressed && smartAutoLoot) {
      let lootTarget: { x: number; z: number } | null = null;
      let lootChestIdx: number | null = null;
      let bestLootD = 16.5;
      for (let i = 0; i < this.chests.length; i++) {
        const ch = this.chests[i];
        if (ch.opened || this.autoBlacklistChests.has(i)) continue;
        const d = Math.hypot(ch.x - h.x, ch.z - h.z);
        if (d < bestLootD) {
          bestLootD = d;
          lootTarget = ch;
          lootChestIdx = i;
        }
      }

      if (lootTarget) {
        if (this.autoActiveTargetChestIdx !== lootChestIdx) {
          this.autoActiveTargetChestIdx = lootChestIdx;
          this.autoStuckTimer = 0;
        }
        const wp = findNextMoveTarget(lootTarget.x, lootTarget.z);
        if (!wp.reachable && lootChestIdx !== null) {
          this.autoBlacklistChests.set(lootChestIdx, this.elapsed + 10.0);
          this.autoActiveTargetChestIdx = null;
        } else {
          const scr = steerTowardWithAvoidance(wp.x, wp.z);
          const stuckTooLong = tickStuckWatchdog(Math.hypot(scr.x, scr.y) > 0.15);
          if (stuckTooLong && lootChestIdx !== null) {
            this.autoBlacklistChests.set(lootChestIdx, this.elapsed + 10.0);
            this.autoActiveTargetChestIdx = null;
          } else {
            return {
              moveX: scr.x,
              moveY: scr.y,
              attackPressed: false,
              attackHeld: false,
              dodgePressed: false,
              skillPressed: null,
              potionPressed,
              pageTogglePressed: false,
              aimDirX: 1,
              aimDirY: 0,
              hasAimOverride: false,
              isManualMoving: true,
            };
          }
        }
      }
    }

    // 2. Acquire nearest living non-blacklisted enemy (28m first, widen to 85m across the map!)
    const findAutoEnemy = (maxRange: number): MonsterUnit | null => {
      let best: MonsterUnit | null = null;
      let bestScore = maxRange * 1.5;
      for (const m of this.monsters) {
        if (!m.alive || this.autoBlacklistMobs.has(m.id)) continue;
        const d = Math.hypot(m.x - h.x, m.z - h.z);
        if (d > maxRange) continue;
        // Prefer reachable same-bank/same-terrace enemies over targets across a river/cliff
        const penalty = isBlockedByTerrain(m.x, m.z) ? 14.0 : 0;
        const score = d + penalty;
        if (score < bestScore) {
          bestScore = score;
          best = m;
        }
      }
      return best;
    };

    const target = findAutoEnemy(32) ?? findAutoEnemy(165);
    if (target && !dodgePressed) {
      if (this.autoActiveTargetMobId !== target.id) {
        this.autoActiveTargetMobId = target.id;
        this.autoStuckTimer = 0;
      }
      const dx = target.x - h.x;
      const dz = target.z - h.z;
      const dist = Math.hypot(dx, dz);
      const terrainBlocked = isBlockedByTerrain(target.x, target.z);
      const isRangedAuto =
        h.classId === 'archer' || h.classId === 'mage' || h.classId === 'priest' || h.classId === 'ninja';
      const moveStopDist = isRangedAuto ? 9.2 : 2.35;
      const autoFireDist = isRangedAuto ? 12.2 : 3.45;
      const autoSkillDist = isRangedAuto ? 12.5 : 7.2;
      let reachable = true;

      if (dist > moveStopDist || terrainBlocked) {
        const wp = findNextMoveTarget(target.x, target.z);
        reachable = wp.reachable;
        if (reachable) {
          const scr = steerTowardWithAvoidance(wp.x, wp.z);
          moveX = scr.x;
          moveY = scr.y;
        } else {
          this.autoBlacklistMobs.set(target.id, this.elapsed + 9.0);
          this.autoActiveTargetMobId = null;
        }
      }

      if (reachable && !terrainBlocked && dist <= autoSkillDist) {
        const preferred = getBestSkillAgainstRoMob(target.roDef);
        const order: SkillId[] = [preferred, 5, 4, 3, 2, 1];
        const spMult = p.activeGemSet?.setDef.id === 'elemental_sage' ? 0.8 : 1.0;
        for (const sid of order) {
          if (h.skillCds[sid] > 0) continue;
          const eq = this.getEquippedSkillForSlot(sid);
          if (!eq) continue;
          if (h.sp < Math.max(4, Math.round(eq.def.spCost * spMult))) continue;
          if (eq.def.type === 'buff' && this.activeBuffs.has(eq.def.id)) continue;
          skillPressed = sid;
          break;
        }
      }
      if (reachable && !terrainBlocked && dist <= autoFireDist && !skillPressed) {
        attackHeld = true;
      }

      if (reachable) {
        const stuckTooLong = tickStuckWatchdog(Math.hypot(moveX, moveY) > 0.15 && !attackHeld && !skillPressed);
        if (stuckTooLong) {
          this.autoBlacklistMobs.set(target.id, this.elapsed + 9.0);
          this.autoActiveTargetMobId = null;
        }
      }
    } else {
      tickStuckWatchdog(false);
    }

    return {
      moveX,
      moveY,
      attackPressed: attackHeld,
      attackHeld,
      dodgePressed,
      skillPressed,
      potionPressed,
      pageTogglePressed: false,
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
    if (state === 'run' || state === 'dodge') return 'move';
    if (state === 'attack') return 'attack';
    if (state === 'skill1' || state === 'skill2' || state === 'skill3') return 'skill';
    if (state === 'skill4') return 'ultimate';
    if (state === 'hurt') return 'hurt';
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
    const p = this.combatProfile;
    const buffTotals = this.getActiveBuffTotals();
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
      this.startSkill(input.skillPressed, camYaw, !this.autoEnabled);
      h.actionKey = this.resolveHeroActionKey(h.state);
      return;
    }

    if (h.state === 'idle' || h.state === 'run') {
      if (input.attackPressed || input.attackHeld) {
        this.startComboAttack(camYaw);
        h.actionKey = this.resolveHeroActionKey(h.state);
        return;
      }

      const speed =
        5.2 * h.moveSpeedMult * (1 + buffTotals.movePct);
      if (hasMove) {
        h.state = 'run';
        h.actionKey = 'move';
        const nextX = h.x + h.dirX * speed * dt;
        const nextZ = h.z + h.dirZ * speed * dt;
        const resolved = resolveWalkableMove(h.x, h.z, nextX, nextZ, 0.45);
        h.x = resolved.x;
        h.z = resolved.z;
        h.y = resolved.y;

        const stride = Math.sin(this.elapsed * 10.5);
        h.jumpY = Math.abs(stride) * 0.08;
        h.rollZ = -h.facing * 0.06 + stride * 0.035;
        h.squashX = 1.02 - Math.abs(stride) * 0.03;
        h.squashY = 0.98 + Math.abs(stride) * 0.03;

        this.footDustAccum += dt;
        if (this.footDustAccum >= 0.2) {
          this.footDustAccum = 0;
          this.emitFootDust(h.x - h.dirX * 0.35, h.y, h.z - h.dirZ * 0.35);
        }
      } else {
        h.state = 'idle';
        h.actionKey = 'idle';
        h.jumpY = 0;
        h.rollZ *= Math.exp(-dt * 14);
        h.squashX = 1 + Math.sin(this.elapsed * 2.3) * 0.016;
        h.squashY = 1 - Math.sin(this.elapsed * 2.3) * 0.016;
      }
      return;
    }

    h.stateTimer += dt;
    const prog = h.stateDuration > 0 ? Math.min(1, h.stateTimer / h.stateDuration) : 1;

    if (h.state === 'attack') {
      const clsId = this.lastAttackClass;
      const step = this.lastAttackStep;
      const isFinisher = step === 3;
      let moveSpd = 0;
      if (clsId === 'knight') {
        moveSpd = isFinisher ? 6.2 : 4.2;
      } else if (clsId === 'assassin') {
        moveSpd = isFinisher ? 9.4 : 6.4;
      } else if (clsId === 'ninja') {
        moveSpd = isFinisher ? 9.6 : -1.5;
      } else if (clsId === 'mage') {
        moveSpd = isFinisher ? -2.4 : -1.2;
      } else if (clsId === 'archer') {
        moveSpd = isFinisher ? -2.8 : -1.6;
      } else if (clsId === 'priest') {
        moveSpd = isFinisher ? -0.9 : 0;
      }
      if (Math.abs(moveSpd) > 0.05) {
        const moveAmt = moveSpd * (1 - prog) * dt;
        const res = resolveWalkableMove(h.x, h.z, h.x + h.dirX * moveAmt, h.z + h.dirZ * moveAmt, 0.45);
        h.x = res.x;
        h.z = res.z;
        h.y = res.y;
      }
      if (clsId === 'priest') {
        h.jumpY = Math.sin(prog * Math.PI) * (isFinisher ? 0.42 : 0.22);
        h.rollZ = -h.facing * 0.06 * Math.sin(prog * Math.PI);
        h.squashX = 0.96;
        h.squashY = 1.06 + Math.sin(prog * Math.PI) * 0.05;
      } else if (clsId === 'mage' || clsId === 'archer') {
        h.jumpY = Math.sin(prog * Math.PI) * (clsId === 'mage' && isFinisher ? 0.24 : 0.05);
        h.rollZ = -h.facing * (clsId === 'archer' ? 0.14 : 0.08) * Math.sin(prog * Math.PI);
        h.squashX = 1 - Math.sin(prog * Math.PI) * 0.05;
        h.squashY = 1 + Math.sin(prog * Math.PI) * 0.06;
      } else if (clsId === 'assassin' || (clsId === 'ninja' && isFinisher)) {
        h.jumpY = Math.sin(prog * Math.PI) * (isFinisher ? 0.28 : 0.08);
        h.rollZ = h.facing * (step === 2 ? -0.18 : 0.22) * Math.sin(prog * Math.PI);
        h.squashX = 1 + Math.sin(prog * Math.PI) * 0.12;
        h.squashY = 1 - Math.sin(prog * Math.PI) * 0.08;
      } else {
        h.jumpY = Math.sin(prog * Math.PI) * (isFinisher ? 0.46 : 0.06);
        h.rollZ = h.facing * (step === 2 ? -0.15 : 0.18) * Math.sin(prog * Math.PI);
        h.squashX = 1 + Math.sin(prog * Math.PI) * 0.08;
        h.squashY = 1 - Math.sin(prog * Math.PI) * 0.06;
      }

      if (h.stateTimer >= h.stateDuration) {
        h.state = 'idle';
        h.jumpY = 0;
        h.rollZ = 0;
        if (input.attackHeld) this.startComboAttack(camYaw);
      }
    } else if (h.state === 'dodge') {
      const dashSpeed = 16.8 * h.moveSpeedMult * (1 - prog * 0.35);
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
      h.rollZ = h.facing * prog * Math.PI * 2;
      h.jumpY = Math.sin(prog * Math.PI) * 0.34;
      h.squashX = 1.12;
      h.squashY = 0.89;

      this.dashTrailAccum += dt;
      if (this.dashTrailAccum >= 0.055) {
        this.dashTrailAccum = 0;
        this.spawnAfterimage([0.36, 0.9, 1.0], 0.32, 'move');
      }
      if (h.stateTimer >= h.stateDuration) {
        h.state = 'idle';
        h.rollZ = 0;
        h.jumpY = 0;
      }
    } else if (h.state === 'skill1') {
      const visElem = h.element;
      const windMeta = ELEMENT_META[visElem];
      if (prog < 0.22) {
        h.squashX = 1.14;
        h.squashY = 0.86;
        h.rollZ = -h.facing * 0.12;
        this.world.addTransientLight(h.x, h.y + 1.1, h.z, 10, windMeta.lightRgb, 0.95);
      } else {
        const dashSpeed = 25.5;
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
        h.squashX = 1.12;
        h.squashY = 0.9;
        h.rollZ = h.facing * 0.18;
        h.jumpY = 0.2;

        this.world.addTransientLight(h.x, h.y + 1.1, h.z, 12.5, windMeta.lightRgb, 1.25);
        this.skill1TrailAccum += dt;
        if (this.skill1TrailAccum >= 0.04) {
          this.skill1TrailAccum = 0;
          this.spawnAfterimage([0.32, 0.96, 0.94], 0.38, 'skill');
          this.world.glows.put(h.x, h.y + 0.9, h.z, 0.45, windMeta.hex, 0.9, 1, 1);
        }

        let spawnedTornadoThisDash = false;
        const baseDashStat = this.activeDashIsMagic
          ? h.matk * (1 + buffTotals.matkPct)
          : h.atk * (1 + buffTotals.atkPct);
        for (const m of this.monsters) {
          if (!m.alive || this.skill1HitIds.has(m.id)) continue;
          const hitRad = m.kind === 'boss' ? 3.5 : m.elite ? 2.8 : 2.35;
          if (Math.hypot(m.x - h.x, m.z - h.z) <= hitRad) {
            this.skill1HitIds.add(m.id);
            this.sound.playSkill1Ding();
            this.damageMonster(
              m,
              baseDashStat * this.activeDashRatio,
              true,
              this.skill1DirX,
              this.skill1DirZ,
              6.2,
              4.2,
              0.065,
              visElem,
              false,
              this.activeDashIsMagic,
              this.activeDashRoElem,
            );
            this.emitSparkBurst(m.x, m.y + 1.0, m.z, 22, windMeta.hex, 0xffffff);

            if (
              (p.affixSet.has('kn_auto_bowling') || p.affixSet.has('ar_pierce_gale') || h.classId === 'ninja') &&
              !spawnedTornadoThisDash &&
              this.tornadoes.length < 3
            ) {
              spawnedTornadoThisDash = true;
              this.tornadoes.push({
                x: m.x,
                y: m.y,
                z: m.z,
                timer: 3.0,
                tickTimer: 0.14,
                dmg: baseDashStat * 0.65,
                roElem: this.activeDashRoElem,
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
      const elemMeta = ELEMENT_META[h.element];
      this.world.addTransientLight(h.x, h.y + 2.0, h.z, 12, elemMeta.lightRgb, 1.15);
      if (prog < 0.5) {
        h.squashX = 0.94;
        h.squashY = 1.06;
        h.rollZ = -h.facing * 0.08;
        this.world.glows.put(h.x, h.y + 2.5, h.z, 0.95 + Math.sin(prog * 30) * 0.2, elemMeta.hex, 0.9, 1, 1);
      } else {
        h.squashX = 1.08;
        h.squashY = 0.94;
        h.rollZ = h.facing * 0.12;
      }
      if (h.stateTimer >= h.stateDuration) {
        h.state = 'idle';
        h.rollZ = 0;
      }
    } else if (h.state === 'skill3') {
      const elemMeta = ELEMENT_META[h.element];
      this.world.addTransientLight(h.x, h.y + 1.5, h.z, 12.5, elemMeta.lightRgb, 1.15);
      if (prog < 0.72) {
        h.jumpY = 0.5 + prog * 2.4;
        h.squashX = 0.92;
        h.squashY = 1.06;
      } else {
        const dive = (prog - 0.72) / 0.28;
        h.jumpY = (1 - dive) * 2.2;
        h.rollZ = h.facing * dive * Math.PI * 2;
      }
      if (h.stateTimer >= h.stateDuration) {
        h.state = 'idle';
        h.jumpY = 0;
        h.rollZ = 0;
      }
    } else if (h.state === 'skill4') {
      const elemMeta = ELEMENT_META[h.element];
      this.world.addTransientLight(h.x, h.y + 1.8, h.z, 15.5, elemMeta.lightRgb, 1.35);
      if (prog < 0.58) {
        const rise = Math.sin((prog / 0.58) * Math.PI * 0.5);
        h.jumpY = rise * 3.2;
        h.rollZ = h.facing * prog * 0.45;
        h.squashX = 0.97;
        h.squashY = 1.05;
      } else if (prog < 0.78) {
        const drop = (prog - 0.58) / 0.2;
        h.jumpY = (1 - drop * drop) * 3.2;
        h.rollZ = h.facing * 0.2;
        h.squashX = 0.92;
        h.squashY = 1.1;
      } else {
        h.jumpY = 0;
        h.rollZ = 0;
        h.squashX = 1.1;
        h.squashY = 0.9;
      }
      if (h.stateTimer >= h.stateDuration) {
        h.state = 'idle';
        h.jumpY = 0;
        h.rollZ = 0;
      }
    } else if (h.state === 'hurt') {
      h.rollZ = -h.facing * 0.16 * (1 - prog);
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
    const p = this.combatProfile;
    const buffTotals = this.getActiveBuffTotals();
    const isRangedAim = h.classId === 'archer' || h.classId === 'mage' || h.classId === 'priest' || (h.classId === 'ninja' && h.comboStep < 3);
    this.aimAtNearestEnemy(camYaw, isRangedAim ? 14.5 : 8.2);
    const step = h.comboStep;
    const elem = h.element;
    const elemMeta = ELEMENT_META[elem];
    this.lastAttackClass = h.classId;
    this.lastAttackStep = step;

    const speedMult = p.aspdMult * (1 + buffTotals.aspdPct);
    const slashMult = p.slashScaleMult * (this.activeBuffs.has('pr_seraph_grace_buff') ? 1.75 : 1.0);

    h.state = 'attack';
    h.actionKey = 'attack';
    h.stateTimer = 0;
    h.stateDuration = (step === 3 ? 0.44 : h.classId === 'assassin' || h.classId === 'archer' ? 0.28 : 0.32) / Math.max(0.65, speedMult);
    h.comboResetTimer = 1.12;
    h.comboStep = (step % 3) + 1;

    this.sound.playSlash(step);

    const aimAng = Math.atan2(h.dirZ, h.dirX);
    const atkPower = h.atk * (1 + buffTotals.atkPct);
    const matkPower = h.matk * (1 + buffTotals.matkPct);
    const effectivePower = h.classId === 'mage' || h.classId === 'priest' ? atkPower * 0.4 + matkPower * 0.78 : atkPower;
    const mult = step === 1 ? 1.0 : step === 2 ? 1.24 : 1.76;

    // 1. Ranged & Hybrid Class Projectiles (Distinct physical feel vs Melee!)
    if (h.classId === 'archer') {
      this.rings.push({ x: h.x, z: h.z, r0: 0.35, r1: step === 3 ? 2.6 : 1.8, width: 0.26, hex: 0x34d399, age: 0, duration: 0.26 });
      const offsets = step === 1 ? [0] : step === 2 ? [-0.11, 0.11] : [-0.21, 0, 0.21];
      const perArrowMult = step === 1 ? 1.05 : step === 2 ? 0.78 : 0.72;
      for (const off of offsets) {
        const a = aimAng + off;
        const dx = Math.cos(a);
        const dz = Math.sin(a);
        this.spawnProjectile({
          kind: 'arrow',
          x: h.x + dx * 0.75,
          y: h.y + 1.18,
          z: h.z + dz * 0.75,
          dirX: dx,
          dirZ: dz,
          speed: step === 3 ? 34 : 30,
          maxAge: 0.75,
          dmg: atkPower * perArrowMult,
          heavy: step === 3 && off === 0,
          elem,
          roElem: elem === 'fire' ? 'fire' : elem === 'water' ? 'water' : 'wind',
          hex: step === 3 ? 0xfde047 : 0x34d399,
          coreHex: 0xffffff,
          piercing: step === 3 && off === 0,
        });
      }
      if (step === 3) {
        this.emitSparkBurst(h.x + h.dirX * 0.8, h.y + 1.15, h.z + h.dirZ * 0.8, 12, 0x34d399, 0xfef08a);
      }
      return;
    }

    if (h.classId === 'mage') {
      const target = this.findNearestEnemy(h.x, h.z, 14.5);
      this.rings.push({ x: h.x, z: h.z, r0: 0.65, r1: step === 3 ? 3.2 : 2.1, width: 0.34, hex: elemMeta.hex, age: 0, duration: 0.32 });
      const offsets = step === 1 ? [0] : step === 2 ? [-0.24, 0.24] : [0];
      const dmgMult = step === 1 ? 1.08 : step === 2 ? 0.8 : 1.72;
      for (const off of offsets) {
        const a = aimAng + off;
        const dx = Math.cos(a);
        const dz = Math.sin(a);
        this.spawnProjectile({
          kind: 'bolt',
          x: h.x + dx * 0.8,
          y: h.y + 1.32,
          z: h.z + dz * 0.8,
          dirX: dx,
          dirZ: dz,
          speed: step === 3 ? 19.5 : 22.0,
          maxAge: 0.95,
          dmg: effectivePower * dmgMult,
          heavy: step === 3,
          elem,
          roElem: elem === 'fire' ? 'fire' : elem === 'water' ? 'water' : 'wind',
          isMagic: true,
          hex: elemMeta.hex,
          coreHex: 0xfff7b2,
          splashRadius: step === 3 ? 3.8 : 1.9,
          homingId: target?.id ?? null,
        });
      }
      this.world.addTransientLight(h.x + h.dirX * 0.8, h.y + 1.4, h.z + h.dirZ * 0.8, 9.0, elemMeta.lightRgb, 0.9);
      return;
    }

    if (h.classId === 'priest') {
      const target = this.findNearestEnemy(h.x, h.z, 13.0);
      this.rings.push({ x: h.x, z: h.z, r0: 0.5, r1: step === 3 ? 4.2 : 2.2, width: 0.36, hex: 0xfef08a, age: 0, duration: 0.36 });
      this.spawnProjectile({
        kind: 'holy_spear',
        x: h.x + h.dirX * 0.55,
        y: h.y + (step === 3 ? 3.2 : 2.3),
        z: h.z + h.dirZ * 0.55,
        dirX: h.dirX,
        dirZ: h.dirZ,
        vy: step === 3 ? -3.0 : -1.5,
        speed: 23,
        maxAge: 0.85,
        dmg: effectivePower * mult,
        heavy: step === 3,
        elem: 'thunder',
        roElem: 'holy',
        isMagic: true,
        hex: 0xfef08a,
        coreHex: 0xffffff,
        splashRadius: step === 3 ? 3.2 : 1.6,
        homingId: target?.id ?? null,
      });
      if (step === 3) {
        const healAmt = Math.max(18, Math.round(h.maxHp * 0.045));
        h.hp = Math.min(h.maxHp, h.hp + healAmt);
        for (const c of this.companions) {
          c.hp = Math.min(c.maxHp, c.hp + Math.round(c.maxHp * 0.06));
        }
        this.emitSparkBurst(h.x, h.y + 1.1, h.z, 14, 0x4ade80, 0xfef08a);
        this.overlay.spawnDamage(h.x, h.y + 2.5, h.z, healAmt, { heal: true });
      }
      return;
    }

    if (h.classId === 'ninja' && step < 3) {
      const offsets = step === 1 ? [0] : [-0.16, 0.16];
      for (const off of offsets) {
        const a = aimAng + off;
        const dx = Math.cos(a);
        const dz = Math.sin(a);
        this.spawnProjectile({
          kind: 'shuriken',
          x: h.x + dx * 0.65,
          y: h.y + 1.08,
          z: h.z + dz * 0.65,
          dirX: dx,
          dirZ: dz,
          speed: 26,
          maxAge: 0.68,
          dmg: atkPower * (step === 1 ? 1.02 : 0.78),
          elem,
          roElem: elem === 'fire' ? 'fire' : elem === 'water' ? 'water' : 'wind',
          hex: step === 2 ? 0x38bdf8 : elemMeta.hex,
          coreHex: 0xffffff,
          piercing: true,
        });
      }
      return;
    }

    // 2. Melee & Hybrid Finisher Slashes (Knight, Assassin, Ninja Step 3)
    const isDualCross = h.classId === 'assassin' || h.classId === 'ninja';
    const rad = (step === 3 ? 3.65 : step === 2 ? 2.95 : 2.65) * slashMult;
    const sweep = step === 3 && h.classId === 'knight' ? Math.PI * 1.98 : Math.PI * 1.12;
    const startAng = step === 3 && h.classId === 'knight' ? aimAng : aimAng - sweep * 0.5;

    const mVfx = RO_CLASS_VFX[h.classId];
    if (isDualCross) {
      // Twin-dagger / Kunai X-cross diagonal slashes!
      this.slashes.push({
        cx: h.x + h.dirX * 0.95,
        cy: h.y + 1.08,
        cz: h.z + h.dirZ * 0.95,
        radius: rad * (step === 3 ? 1.08 : 0.92),
        width: (step === 3 ? 0.98 : 0.72) * slashMult,
        startAng: aimAng - 1.15,
        sweepAng: 2.3,
        tiltX: 0.62,
        tiltZ: -0.52,
        innerHex: mVfx.accent,
        outerHex: mVfx.primary,
        age: 0,
        duration: step === 3 ? 0.28 : 0.2,
      });
      this.slashes.push({
        cx: h.x + h.dirX * 0.95,
        cy: h.y + 1.12,
        cz: h.z + h.dirZ * 0.95,
        radius: rad * (step === 3 ? 1.08 : 0.92),
        width: (step === 3 ? 0.98 : 0.72) * slashMult,
        startAng: aimAng - 1.15,
        sweepAng: 2.3,
        tiltX: -0.62,
        tiltZ: 0.52,
        innerHex: 0xfff8ea,
        outerHex: mVfx.secondary,
        age: 0,
        duration: step === 3 ? 0.3 : 0.22,
      });
      if (step === 3) {
        this.spawnAfterimage(mVfx.rgb, 0.34, 'attack');
      }
    } else {
      // Heavy Knight Sweeping Brass-Steel Crescent Blade!
      const tiltX = step === 1 ? 0.34 : step === 2 ? -0.34 : 0.1;
      const tiltZ = step === 1 ? -0.24 : step === 2 ? 0.24 : -0.1;
      this.slashes.push({
        cx: h.x + h.dirX * (step === 3 ? 0.3 : 0.92),
        cy: h.y + 1.12,
        cz: h.z + h.dirZ * (step === 3 ? 0.3 : 0.92),
        radius: rad,
        width: (step === 3 ? 1.25 : 0.9) * slashMult,
        startAng,
        sweepAng: sweep,
        tiltX,
        tiltZ,
        innerHex: mVfx.accent,
        outerHex: mVfx.primary,
        age: 0,
        duration: step === 3 ? 0.34 : 0.24,
      });
      if (step >= 2) {
        this.slashes.push({
          cx: h.x + h.dirX * 0.45,
          cy: h.y + 0.98,
          cz: h.z + h.dirZ * 0.45,
          radius: rad * 0.85,
          width: 0.55 * slashMult,
          startAng: startAng + 0.35,
          sweepAng: sweep * 0.86,
          tiltX: -tiltX * 0.6,
          tiltZ: -tiltZ * 0.6,
          innerHex: 0xfff8ea,
          outerHex: mVfx.secondary,
          age: 0,
          duration: 0.22,
        });
      }
    }

    if (step === 3) {
      this.rings.push({
        x: h.x,
        z: h.z,
        r0: 0.7,
        r1: 4.3 * slashMult,
        width: 0.62,
        hex: elemMeta.hex,
        age: 0,
        duration: 0.34,
      });
      this.world.addTransientLight(h.x, h.y + 1.2, h.z, 10.5, elemMeta.lightRgb, 0.95);
    }

    // Attack pops open nearby 3D Golden Chests, smashes wooden Crates, and resonates Puzzle Crystals
    for (const ch of this.chests) {
      if (!ch.opened && Math.hypot(ch.x - h.x, ch.z - h.z) <= 3.4) {
        this.openGoldenChest(ch);
      }
    }
    const crateReach = (step === 3 ? 3.85 : 3.1) * slashMult;
    for (const cr of this.crates) {
      if (cr.alive && Math.hypot(cr.x - h.x, cr.z - h.z) <= crateReach) {
        this.smashCrate(cr);
      }
    }
    for (const cry of this.puzzleCrystals) {
      if (!cry.activated && Math.hypot(cry.x - h.x, cry.z - h.z) <= 3.8) {
        this.activatePuzzleCrystal(cry.idx);
      }
    }

    const reach = (step === 3 ? 3.95 : 3.15) * slashMult;
    let hitAny = false;
    let firstTarget: MonsterUnit | null = null;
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
      if (!firstTarget) firstTarget = m;
      const kx = dist > 0.05 ? dx / dist : h.dirX;
      const kz = dist > 0.05 ? dz / dist : h.dirZ;
      this.damageMonster(
        m,
        effectivePower * mult,
        step === 3,
        kx,
        kz,
        step === 3 ? 5.8 : 2.6,
        step === 3 ? 3.6 : 0,
        step === 3 ? 0.072 : 0.042,
        elem,
        false,
        false,
      );
      this.emitSparkBurst(m.x, m.y + 0.9, m.z, step === 3 ? 18 : 9, 0x76f6ff, elemMeta.hex);
    }

    // Affix: Knight Auto Bowling Bash!
    if (hitAny && p.affixSet.has('kn_auto_bowling') && this.autoBowlingCd <= 0 && (step === 3 || Math.random() < 0.4)) {
      this.autoBowlingCd = 1.45;
      this.sound.playSkill1Ding();
      this.slashes.push({
        cx: h.x,
        cy: h.y + 1.2,
        cz: h.z,
        radius: 4.5,
        width: 1.25,
        startAng: aimAng,
        sweepAng: Math.PI * 2,
        tiltX: 0.28,
        tiltZ: -0.22,
        innerHex: 0xfde047,
        outerHex: 0xf97316,
        age: 0,
        duration: 0.34,
      });
      this.rings.push({ x: h.x, z: h.z, r0: 0.6, r1: 5.0, width: 0.72, hex: 0xfb923c, age: 0, duration: 0.38 });
      for (const m of this.monsters) {
        if (!m.alive) continue;
        const d = Math.hypot(m.x - h.x, m.z - h.z);
        if (d <= 5.2) {
          this.damageMonster(m, atkPower * 1.45, true, (m.x - h.x) / (d || 1), (m.z - h.z) / (d || 1), 6.2, 3.8, 0.05, 'fire', true, false, 'fire');
        }
      }
      this.overlay.spawnDamage(h.x, h.y + 2.8, h.z, 0, { label: '🌀 自動連擊·怪物互擊!', color: '#fb923c' });
    }

    // Affix: Knight Piercing Aura Sword Wave / Archer Piercing Gale Bolt!
    const launchWave =
      (p.affixSet.has('kn_sword_wave') && this.swordWaveCd <= 0 && Math.random() < 0.45) ||
      (p.affixSet.has('ar_pierce_gale') && this.swordWaveCd <= 0 && step === 3);
    if (launchWave) {
      this.swordWaveCd = 1.2;
      if (p.affixSet.has('kn_sword_wave') && h.hp < h.maxHp) {
        h.hp = Math.min(h.maxHp, h.hp + Math.max(10, Math.round(h.maxHp * 0.02)));
      }
      this.orbs.push({
        x: h.x + h.dirX * 0.9,
        y: h.y + 1.25,
        z: h.z + h.dirZ * 0.9,
        vx: h.dirX * 15.5,
        vy: 0,
        vz: h.dirZ * 15.5,
        age: 0,
        isMini: false,
        detonated: false,
        stormTimer: 0,
        tickTimer: 0,
        dmg: atkPower * 1.32,
        roElem: 'wind',
        piercing: true,
        hitIds: new Set<number>(),
      });
    }

    // Affix: Archer Sky Falcon Dive on hit
    if (firstTarget && p.affixSet.has('ar_sky_falcon') && this.falconDiveCd <= 0 && Math.random() < 0.45) {
      this.falconDiveCd = 1.1;
      this.falconStrikes.push({
        x: firstTarget.x - 4.2,
        y: firstTarget.y + 8.5,
        z: firstTarget.z - 2.4,
        tx: firstTarget.x,
        tz: firstTarget.z,
        age: 0,
        duration: 0.34,
        hit: false,
        dmg: atkPower * 1.65,
      });
    }

    // Affix: Priest Divine Punish Light Pillar!
    if (firstTarget && p.affixSet.has('pr_divine_punish') && this.divinePunishCd <= 0 && (step === 3 || Math.random() < 0.45)) {
      this.divinePunishCd = 1.25;
      this.pillars.push({ x: firstTarget.x, y: firstTarget.y, z: firstTarget.z, height: 11, radius: 1.05, hex: 0xfef08a, age: 0, duration: 0.42 });
      this.rings.push({ x: firstTarget.x, z: firstTarget.z, r0: 0.4, r1: 3.6, width: 0.52, hex: 0xfef08a, age: 0, duration: 0.36 });
      this.damageMonster(firstTarget, matkPower * 1.75, true, 0, 0, 1.2, 2.5, 0.03, 'thunder', true, true, 'holy');
    }

    // Affix: Assassin / Ninja Shadow Strike on 3rd combo hit
    if (firstTarget && step === 3 && (p.affixSet.has('as_shadow_chain') || p.affixSet.has('nj_shadow_dance'))) {
      this.spawnAfterimage([0.78, 0.48, 1.0], 0.38, 'attack');
      this.damageMonster(firstTarget, atkPower * 0.9, false, h.dirX, h.dirZ, 1.8, 1.6, 0, elem, true, false, 'shadow');
    }

    if (hitAny && step === 3) {
      this.events.onCameraImpulse(0.14, 0);
    }
  }

  private startDodge(camYaw: number): void {
    const h = this.hero;
    const p = this.combatProfile;
    if (Math.hypot(h.dirX, h.dirZ) < 0.1) {
      this.aimAtNearestEnemy(camYaw, 10);
    }

    const originX = h.x;
    const originY = h.y;
    const originZ = h.z;

    // Detect Perfect Dodge (極限閃避): dodging inside un-struck lightning, charge lane, or enemy windup telegraph!
    let isPerfectDodge = false;
    for (const lz of this.lightningZones) {
      if (!lz.struck && Math.hypot(originX - lz.x, originZ - lz.z) <= lz.radius + 0.95) {
        isPerfectDodge = true;
        break;
      }
    }
    if (!isPerfectDodge) {
      for (const cl of this.chargeLanes) {
        if (cl.charging) continue;
        const rx = originX - cl.x0;
        const rz = originZ - cl.z0;
        const along = rx * cl.dx + rz * cl.dz;
        const perp = Math.abs(rx * -cl.dz + rz * cl.dx);
        if (along > -1.0 && along < cl.length + 1.0 && perp < 2.2) {
          isPerfectDodge = true;
          break;
        }
      }
    }
    if (!isPerfectDodge) {
      for (const m of this.monsters) {
        if (m.alive && m.windupTimer > 0 && Math.hypot(originX - m.windupTargetX, originZ - m.windupTargetZ) <= m.windupRadius + 1.1) {
          isPerfectDodge = true;
          break;
        }
      }
    }

    h.state = 'dodge';
    h.actionKey = 'move';
    h.stateTimer = 0;
    h.stateDuration = 0.31;
    h.dodgeCharges = isPerfectDodge ? h.dodgeCharges : Math.max(0, h.dodgeCharges - 1);
    h.invulnTimer = isPerfectDodge ? 0.8 : 0.42;
    this.dashTrailAccum = 0.05;
    this.sound.playDodge();

    if (isPerfectDodge) {
      this.slowMoTimer = Math.max(this.slowMoTimer, 0.28);
      this.perfectCounterTimer = 3.5;
      h.sp = Math.min(h.maxSp, h.sp + Math.round(h.maxSp * 0.18));
      this.sound.playSkill1Ding();
      this.overlay.flashScreen('#67e8f9', 0.36, 0.38);
      this.spawnAfterimage([0.45, 0.98, 1.0], 0.48, 'move');
      this.emitSparkBurst(originX, originY + 1.1, originZ, 26, 0x67e8f9, 0xfde047);
      this.overlay.note('極限', '極限閃避！慢動作反擊窗口開啟（下次攻擊必暴擊 +60% · 退還閃避次數）');
    }

    const hasDecoyBlast =
      p.affixSet.has('ar_elem_trap') || p.affixSet.has('as_phantom_step') || p.affixSet.has('nj_cicada_blink');

    this.rings.push({
      x: originX,
      z: originZ,
      r0: 0.4,
      r1: isPerfectDodge ? 4.4 : hasDecoyBlast ? 3.8 : 2.3,
      width: isPerfectDodge ? 0.72 : hasDecoyBlast ? 0.62 : 0.35,
      hex: isPerfectDodge ? 0xfde047 : hasDecoyBlast ? 0x5eead4 : 0xbae6fd,
      age: 0,
      duration: 0.34,
    });

    if (hasDecoyBlast) {
      const skillFrames = this.sprites.heroes.getActionSheet(h.classId, 'skill').frames;
      this.ghosts.push({
        x: originX,
        y: originY,
        z: originZ,
        facing: h.facing,
        rollZ: 0,
        scaleX: 1.12,
        scaleY: 1.08,
        classId: h.classId,
        action: 'skill',
        frameIdx: Math.floor(skillFrames * 0.5),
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
            h.atk * 1.55,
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

  private startSkill(id: SkillId, camYaw: number, manualTrigger = true): void {
    const h = this.hero;
    const p = this.combatProfile;
    const buffTotals = this.getActiveBuffTotals();
    const equipped = this.getEquippedSkillForSlot(id);
    if (!equipped) {
      if (manualTrigger) {
        this.overlay.spawnDamage(h.x, h.y + 2.5, h.z, 0, { label: `槽位 ${id} 尚未配置技能`, color: '#cbd5e1' });
      }
      return;
    }

    const { def: sk, level: skLv } = equipped;
    const sageDiscount = p.activeGemSet?.setDef.id === 'elemental_sage' ? 0.8 : 1.0;
    const spCost = Math.max(4, Math.round(sk.spCost * sageDiscount));
    if (h.sp < spCost) {
      if (manualTrigger) {
        this.overlay.spawnDamage(h.x, h.y + 2.5, h.z, 0, { label: 'SP 不足!', color: '#7dd3fc' });
      }
      return;
    }

    h.sp -= spCost;
    const totalCd = Math.max(1.2, sk.cooldown * (1 - p.cdrPct));
    this.skillCdsById.set(sk.id, { remaining: totalCd, total: totalCd });
    h.skillCds[id] = totalCd;
    h.skillMaxCds[id] = totalCd;

    this.aimAtNearestEnemy(camYaw, 14);
    const visElem = roElemToVisualElement(sk.element);
    const elemMeta = ELEMENT_META[visElem];
    h.element = visElem;
    h.imbueTimer = 6.0;
    if (id === 5) {
      this.overlay.flashScreen(elemMeta.color, 0.30, 0.42);
      this.events.onCameraImpulse(0.36, 1.2);
      this.lootBeams.push({ x: h.x, y: h.y, z: h.z, hex: elemMeta.hex, age: 0, duration: 0.72, width: 0.65 });
    }

    const atkBase = h.atk * (1 + buffTotals.atkPct);
    const matkBase = h.matk * (1 + buffTotals.matkPct);
    const isMagic = sk.damageKind === 'magical';
    const isHybrid = sk.damageKind === 'hybrid';
    const skillRatio = (sk.multiplier + sk.perLvMultiplier * (skLv - 1)) / 100;
    const rawPowerStat = isMagic ? matkBase : isHybrid ? (atkBase + matkBase) * 0.62 : atkBase;
    const powerBase = rawPowerStat * skillRatio;

    if (p.affixSet.has('nj_tri_resonance')) {
      if (sk.element === 'fire' || sk.element === 'water' || sk.element === 'wind') {
        this.triResonanceElements.add(sk.element);
        if (this.triResonanceElements.size >= 3) {
          this.triResonanceElements.clear();
          this.rings.push({ x: h.x, z: h.z, r0: 0.6, r1: 6.8, width: 0.9, hex: 0xe879f9, age: 0, duration: 0.55 });
          this.pillars.push({ x: h.x, y: h.y, z: h.z, height: 13, radius: 1.5, hex: 0x67f2ff, age: 0, duration: 0.6 });
          this.emitSparkBurst(h.x, h.y + 1.5, h.z, 48, 0xfb923c, 0x67f2ff);
          for (const m of this.monsters) {
            if (!m.alive) continue;
            const d = Math.hypot(m.x - h.x, m.z - h.z);
            if (d <= 6.8) {
              this.damageMonster(m, (atkBase + matkBase) * 2.1, true, (m.x - h.x) / (d || 1), (m.z - h.z) / (d || 1), 6.0, 4.5, 0.06, 'thunder', true, true, 'ghost');
            }
          }
          this.overlay.spawnDamage(h.x, h.y + 3.4, h.z, 0, { label: '☯ 三系共鳴 · 極限星爆!!', color: '#f0abfc' });
        }
      }
    }

    if (p.affixSet.has('pr_seraph_grace') && (sk.type === 'buff' || sk.archetype === 'heal_sanctuary')) {
      this.activeBuffs.set('pr_seraph_grace_buff', {
        id: 'pr_seraph_grace_buff',
        icon: '🪽',
        label: '熾天使祝禱',
        remaining: 10,
        duration: 10,
        color: '#fb923c',
        atkPct: 0.12,
        matkPct: 0.12,
        aspdPct: 0.15,
        movePct: 0.1,
        critBonus: 8,
        dmgRedPct: 0.08,
        kyrieShield: 0,
        cdRateBonus: 0.2,
      });
    }

    const clsVfx = RO_CLASS_VFX[h.classId];
    this.world.addTransientLight(h.x, h.y + 1.5, h.z, 13.0, clsVfx.rgb, 1.15);
    const mcOuter = id === 5 ? clsVfx.accent : clsVfx.primary;
    const mcInner = id === 5 ? clsVfx.primary : clsVfx.secondary;
    this.spawnMagicCircle(h.x, h.z, id === 5 ? 6.2 : 4.1, mcOuter, mcInner, id === 5 ? 2.0 : 1.15, id === 5 ? 2.0 : 1.4, clsVfx.starPts);

    if (sk.type === 'buff') {
      h.actionKey = 'skill';
      this.sound.playLevelUp();
      const duration = 18 + skLv * 1.5;
      const isShield = sk.id.includes('kyrie') || sk.id.includes('steel') || sk.id.includes('defend') || sk.id.includes('cicada');
      this.activeBuffs.set(sk.id, {
        id: sk.id,
        icon: sk.icon,
        label: sk.name,
        remaining: duration,
        duration,
        color: clsVfx.labelColor,
        atkPct: sk.damageKind === 'physical' ? 0.16 + skLv * 0.02 : 0.08,
        matkPct: sk.damageKind === 'magical' ? 0.18 + skLv * 0.02 : 0.08,
        aspdPct: 0.22 + skLv * 0.015,
        movePct: sk.id.includes('agi') || sk.id.includes('wind') ? 0.2 : 0.06,
        critBonus: sk.id.includes('conc') || sk.id.includes('aura') || sk.id.includes('true') ? 14 : 6,
        dmgRedPct: isShield ? 0.35 : 0.1,
        kyrieShield: isShield ? Math.round(h.maxHp * 0.35) : 0,
        cdRateBonus: 0.12,
      });
      this.rings.push({ x: h.x, z: h.z, r0: 0.4, r1: 3.9, width: 0.56, hex: clsVfx.primary, age: 0, duration: 0.44 });
      this.emitSparkBurst(h.x, h.y + 1.2, h.z, 24, clsVfx.primary, clsVfx.accent);
      this.overlay.spawnDamage(h.x, h.y + 2.9, h.z, 0, { label: `${sk.icon} ${sk.name} Lv.${skLv}!`, color: clsVfx.labelColor });
      return;
    }

    if (sk.archetype === 'heal_sanctuary') {
      h.state = 'skill2';
      h.actionKey = 'skill';
      h.stateTimer = 0;
      h.stateDuration = 0.44;
      this.sound.playLevelUp();
      const target = this.findNearestEnemy(h.x, h.z, 10);
      const sx = target ? target.x : h.x;
      const sz = target ? target.z : h.z;
      const hasEternal = p.affixSet.has('pr_eternal_sanct');
      const healVal = Math.max(85, Math.round(h.maxHp * (0.14 + skLv * 0.015) * p.potionHealBonus));
      h.hp = Math.min(h.maxHp, h.hp + healVal);
      for (const ally of this.companions) {
        if (!ally.downed) ally.hp = Math.min(ally.maxHp, ally.hp + Math.round(healVal * 0.85));
      }
      this.overlay.spawnDamage(h.x, h.y + 2.6, h.z, healVal, { heal: true });
      this.sanctuaries.push({
        x: sx,
        z: sz,
        radius: hasEternal ? 6.2 : 4.8,
        timer: hasEternal ? 7.5 : 5.0,
        maxTimer: hasEternal ? 7.5 : 5.0,
        tickTimer: 0.45,
        healAmt: Math.round(healVal * 0.42),
        dmg: powerBase * 0.55,
      });
      this.pillars.push({ x: h.x, y: h.y, z: h.z, height: 11, radius: 1.05, hex: clsVfx.primary, age: 0, duration: 0.52 });
      this.rings.push({ x: sx, z: sz, r0: 0.5, r1: hasEternal ? 6.2 : 4.8, width: 0.65, hex: clsVfx.primary, age: 0, duration: 0.5 });
      return;
    }

    if (sk.archetype === 'dash') {
      h.state = 'skill1';
      h.actionKey = 'skill';
      h.stateTimer = 0;
      h.stateDuration = 0.38;
      h.invulnTimer = 0.42;
      this.skill1HitIds.clear();
      this.skill1DirX = h.dirX;
      this.skill1DirZ = h.dirZ;
      this.activeDashRatio = skillRatio;
      this.activeDashRoElem = sk.element;
      this.activeDashIsMagic = isMagic;
      this.skill1TrailAccum = 0.04;
      this.sound.playSkill1Dash();
      this.rings.push({ x: h.x, z: h.z, r0: 0.5, r1: 3.1, width: 0.5, hex: clsVfx.primary, age: 0, duration: 0.35 });
      return;
    }

    if (sk.archetype === 'projectile' || sk.archetype === 'aoe_burst') {
      h.state = 'skill2';
      h.actionKey = 'skill';
      h.stateTimer = 0;
      h.stateDuration = 0.46;
      const target = this.findNearestEnemy(h.x, h.z, 13);
      const aimAng = Math.atan2(target ? target.z - h.z : h.dirZ, target ? target.x - h.x : h.dirX);
      const tx = target ? target.x : h.x + Math.cos(aimAng) * 5.0;
      const tz = target ? target.z : h.z + Math.sin(aimAng) * 5.0;

      if (h.classId === 'knight') {
        // Knight: Heavy Brass-Gold Broadsword Cleave Arcs + Ground Breaker Shockwave!
        this.sound.playSlash(3);
        this.events.onCameraImpulse(0.22, 0.45);
        this.slashes.push({
          cx: h.x + h.dirX * 1.1,
          cy: h.y + 1.18,
          cz: h.z + h.dirZ * 1.1,
          radius: 4.5,
          width: 1.38,
          startAng: aimAng - 1.55,
          sweepAng: 3.1,
          tiltX: 0.28,
          tiltZ: -0.22,
          innerHex: clsVfx.accent,
          outerHex: clsVfx.primary,
          age: 0,
          duration: 0.34,
        });
        this.slashes.push({
          cx: h.x + h.dirX * 0.9,
          cy: h.y + 1.0,
          cz: h.z + h.dirZ * 0.9,
          radius: 3.8,
          width: 0.9,
          startAng: aimAng - 1.25,
          sweepAng: 2.5,
          tiltX: -0.22,
          tiltZ: 0.18,
          innerHex: 0xffffff,
          outerHex: clsVfx.secondary,
          age: 0,
          duration: 0.28,
        });
        this.rings.push({ x: tx, z: tz, r0: 0.4, r1: 4.9, width: 0.72, hex: clsVfx.primary, age: 0, duration: 0.42 });
        this.emitSparkBurst(tx, getWalkableHeight(tx, tz) + 0.9, tz, 28, clsVfx.primary, clsVfx.accent);
        for (const m of this.monsters) {
          if (!m.alive) continue;
          const d = Math.hypot(m.x - h.x, m.z - h.z);
          if (d <= 5.6) {
            this.damageMonster(m, powerBase, true, (m.x - h.x) / (d || 1), (m.z - h.z) / (d || 1), 5.6, 2.8, 0.05, visElem, false, false, sk.element);
          }
        }
        return;
      }

      if (h.classId === 'archer') {
        // Archer: 5-Arrow Feathered Volley Fan + Arrow Rain + Falcon Dive!
        this.sound.playSlash(1);
        for (const off of [-0.30, -0.15, 0, 0.15, 0.30]) {
          this.spawnProjectile({
            kind: 'arrow',
            x: h.x + Math.cos(aimAng + off) * 0.85,
            y: h.y + 1.25,
            z: h.z + Math.sin(aimAng + off) * 0.85,
            dirX: Math.cos(aimAng + off),
            dirZ: Math.sin(aimAng + off),
            speed: 31,
            maxAge: 0.92,
            dmg: powerBase * 0.56,
            heavy: off === 0,
            elem: 'wind',
            roElem: sk.element,
            hex: clsVfx.primary,
            coreHex: clsVfx.accent,
            piercing: off === 0,
          });
        }
        this.arrowRains.push({ x: tx, z: tz, radius: 4.4, timer: 2.6, tickTimer: 0.15, dmg: powerBase * 0.42, roElem: sk.element });
        this.falconStrikes.push({ x: h.x, y: h.y + 3.5, z: h.z, tx, tz, age: 0, duration: 0.44, hit: false, dmg: powerBase * 0.95 });
        return;
      }

      if (h.classId === 'ninja') {
        // Ninja: 5 Spinning Iron-Vermilion Huuma Shuriken Fan!
        this.sound.playSlash(2);
        for (const off of [-0.36, -0.18, 0, 0.18, 0.36]) {
          this.spawnProjectile({
            kind: 'shuriken',
            x: h.x + Math.cos(aimAng + off) * 0.8,
            y: h.y + 1.15,
            z: h.z + Math.sin(aimAng + off) * 0.8,
            dirX: Math.cos(aimAng + off),
            dirZ: Math.sin(aimAng + off),
            speed: 25,
            maxAge: 0.88,
            dmg: powerBase * 0.58,
            heavy: off === 0,
            elem: visElem,
            roElem: sk.element,
            hex: clsVfx.primary,
            coreHex: clsVfx.accent,
            piercing: true,
          });
        }
        return;
      }

      if (h.classId === 'priest') {
        // Priest: Descending Cathedral Gold Pillar + Holy Cross Shockwave!
        this.sound.playSkill4PillarBoom();
        const py = getWalkableHeight(tx, tz);
        this.pillars.push({ x: tx, y: py, z: tz, height: 15, radius: 1.45, hex: clsVfx.primary, age: 0, duration: 0.56 });
        this.rings.push({ x: tx, z: tz, r0: 0.3, r1: 4.5, width: 0.65, hex: clsVfx.accent, age: 0, duration: 0.44 });
        this.emitSparkBurst(tx, py + 1.0, tz, 26, clsVfx.primary, clsVfx.accent);
        this.spawnMagicCircle(tx, tz, 4.0, clsVfx.primary, clsVfx.secondary, 1.35, 1.6, 8);
        for (const m of this.monsters) {
          if (m.alive && Math.hypot(m.x - tx, m.z - tz) <= 4.6) {
            this.damageMonster(m, powerBase * 1.18, true, (m.x - tx) / 3, (m.z - tz) / 3, 4.2, 2.2, 0.05, 'thunder', true, true, 'holy');
          }
        }
        return;
      }

      if (h.classId === 'assassin') {
        // Assassin: Instant X-Cross Twin Katar Rend at Target!
        this.sound.playSlash(3);
        this.spawnAfterimage([0.72, 0.42, 0.38], 0.38, 'attack');
        const ty = getWalkableHeight(tx, tz);
        for (const sgn of [-1, 1]) {
          this.slashes.push({
            cx: tx,
            cy: ty + 1.12,
            cz: tz,
            radius: 3.4,
            width: 1.02,
            startAng: aimAng - 1.35,
            sweepAng: 2.7,
            tiltX: 0.65 * sgn,
            tiltZ: -0.55 * sgn,
            innerHex: clsVfx.accent,
            outerHex: clsVfx.primary,
            age: 0,
            duration: 0.28,
          });
        }
        this.rings.push({ x: tx, z: tz, r0: 0.35, r1: 3.9, width: 0.52, hex: clsVfx.primary, age: 0, duration: 0.34 });
        this.emitSparkBurst(tx, ty + 1.0, tz, 22, clsVfx.primary, clsVfx.accent);
        for (const m of this.monsters) {
          if (m.alive && Math.hypot(m.x - tx, m.z - tz) <= 4.2) {
            if (sk.element === 'poison') m.poisonTimer = Math.max(m.poisonTimer, 6.0);
            this.damageMonster(m, powerBase * 1.24, true, h.dirX, h.dirZ, 3.8, 1.8, 0.06, visElem, true, false, sk.element);
          }
        }
        return;
      }

      // Mage: Astrolabe Spell Orb + Falling Sky Meteor!
      this.sound.playSkill2Charge();
      this.orbs.push({
        x: h.x + h.dirX * 1.1,
        y: h.y + 1.35,
        z: h.z + h.dirZ * 1.1,
        vx: h.dirX * 15.0,
        vy: 0,
        vz: h.dirZ * 15.0,
        age: 0,
        isMini: false,
        detonated: false,
        stormTimer: 0,
        tickTimer: 0,
        dmg: powerBase,
        roElem: sk.element,
        radiusMult: sk.archetype === 'aoe_burst' ? 1.24 : 1.0,
        chillSec: sk.element === 'water' ? 4.0 : 0,
        ashSec: sk.element === 'fire' ? 5.0 : 0,
        poisonSec: sk.element === 'poison' ? 6.0 : 0,
      });
      if (sk.element === 'fire' || sk.archetype === 'aoe_burst') {
        this.skyMeteors.push({ x: tx, y: getWalkableHeight(tx, tz) + 12.5, z: tz, vy: -18.0, radius: 4.1, hit: false, dmg: powerBase * 0.82, roElem: sk.element });
      }
      return;
    }

    if (sk.archetype === 'clone_rush') {
      h.state = 'skill3';
      h.actionKey = 'skill';
      h.stateTimer = 0;
      h.stateDuration = 0.96;
      h.invulnTimer = 1.0;
      const target = this.findNearestEnemy(h.x, h.z, 12);
      const cx = target ? target.x : h.x + h.dirX * 3.5;
      const cz = target ? target.z : h.z + h.dirZ * 3.5;
      const cy = getWalkableHeight(cx, cz);
      const bonusClones =
        p.affixSet.has('as_shadow_chain') || p.affixSet.has('nj_shadow_dance') ? 2 : 0;
      const cloneCount = 3 + bonusClones;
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
        dmgMult: skillRatio,
        roElem: sk.element,
        isMagic,
      });
      return;
    }

    // Ultimate ('vortex_pillar') — Completely distinct grand finale per job!
    h.state = 'skill4';
    h.actionKey = 'ultimate';
    h.stateTimer = 0;
    h.stateDuration = 1.24;
    h.invulnTimer = 1.3;
    const target = this.findNearestEnemy(h.x, h.z, 12);
    const cx = target ? target.x : h.x + h.dirX * 2.5;
    const cz = target ? target.z : h.z + h.dirZ * 2.5;
    const cy = getWalkableHeight(cx, cz);

    if (h.classId === 'knight') {
      // Knight Ultimate: Royal Bladefall Judgment (Giant Brass-Gold Pillar + Twin 360° Cleaves!)
      this.sound.playSkill4PillarBoom();
      this.events.onCameraImpulse(0.45, 1.1);
      this.pillars.push({ x: cx, y: cy, z: cz, height: 18, radius: 2.35, hex: clsVfx.primary, age: 0, duration: 0.85 });
      this.rings.push({ x: cx, z: cz, r0: 0.6, r1: 8.6, width: 1.15, hex: clsVfx.primary, age: 0, duration: 0.62 });
      this.rings.push({ x: cx, z: cz, r0: 0.4, r1: 6.2, width: 0.85, hex: clsVfx.accent, age: 0, duration: 0.5 });
      for (const tilt of [0.22, -0.22]) {
        this.slashes.push({ cx, cy: cy + 1.4, cz, radius: 6.6, width: 1.65, startAng: 0, sweepAng: Math.PI * 1.98, tiltX: tilt, tiltZ: -tilt * 0.6, innerHex: clsVfx.accent, outerHex: clsVfx.primary, age: 0, duration: 0.46 });
      }
      this.emitSparkBurst(cx, cy + 1.3, cz, 56, clsVfx.primary, clsVfx.accent);
      for (const m of this.monsters) {
        if (!m.alive) continue;
        const d = Math.hypot(m.x - cx, m.z - cz);
        if (d <= 8.2) {
          this.damageMonster(m, powerBase * 1.45, true, (m.x - cx) / (d || 1), (m.z - cz) / (d || 1), 7.2, 5.2, 0.09, visElem, true, false, sk.element);
        }
      }
      return;
    }

    if (h.classId === 'archer') {
      // Archer Ultimate: Sylvan Arrow Tempest + 3 Diving Golden Falcons!
      this.sound.playSkill4Vortex();
      this.arrowRains.push({ x: cx, z: cz, radius: 6.8, timer: 4.5, tickTimer: 0.12, dmg: powerBase * 0.52, roElem: sk.element });
      for (let fIdx = 0; fIdx < 3; fIdx++) {
        const a = (fIdx / 3) * Math.PI * 2;
        this.falconStrikes.push({
          x: cx + Math.cos(a) * 6.5,
          y: cy + 8.5,
          z: cz + Math.sin(a) * 6.5,
          tx: cx + Math.cos(a + 1.1) * 1.8,
          tz: cz + Math.sin(a + 1.1) * 1.8,
          age: 0,
          duration: 0.48 + fIdx * 0.14,
          hit: false,
          dmg: powerBase * 0.95,
        });
      }
      this.rings.push({ x: cx, z: cz, r0: 0.5, r1: 7.4, width: 0.85, hex: clsVfx.primary, age: 0, duration: 0.58 });
      return;
    }

    if (h.classId === 'priest') {
      // Priest Ultimate: Grand Cathedral Sanctuary + Full Squad Heal + Descending Light Column!
      this.sound.playLevelUp();
      this.sound.playSkill4PillarBoom();
      const healVal = Math.round(h.maxHp * 0.42);
      h.hp = Math.min(h.maxHp, h.hp + healVal);
      for (const ally of this.companions) {
        if (!ally.downed) ally.hp = Math.min(ally.maxHp, ally.hp + Math.round(ally.maxHp * 0.45));
      }
      this.sanctuaries.push({ x: cx, z: cz, radius: 7.2, timer: 7.5, maxTimer: 7.5, tickTimer: 0.4, healAmt: Math.round(healVal * 0.35), dmg: powerBase * 0.72 });
      this.pillars.push({ x: cx, y: cy, z: cz, height: 20, radius: 2.2, hex: clsVfx.primary, age: 0, duration: 0.9 });
      this.rings.push({ x: cx, z: cz, r0: 0.6, r1: 8.0, width: 1.0, hex: clsVfx.accent, age: 0, duration: 0.62 });
      this.overlay.spawnDamage(h.x, h.y + 3.0, h.z, healVal, { label: '✦ 聖堂大聖域!', heal: true });
      return;
    }

    if (h.classId === 'assassin') {
      // Assassin Ultimate: Crimson Katar Flurry (5-clone storm + lethal shockwave!)
      this.sound.playSkill3Cast();
      this.cloneStages.push({ cx, cy, cz, timer: 0, step: 0, totalSteps: 10, cloneCount: 5, finished: false, dmgMult: skillRatio * 1.15, roElem: sk.element, isMagic: false });
      this.rings.push({ x: cx, z: cz, r0: 0.5, r1: 6.4, width: 0.78, hex: clsVfx.primary, age: 0, duration: 0.54 });
      return;
    }

    if (h.classId === 'ninja') {
      // Ninja Ultimate: 8-Direction Giant Huuma Shuriken Nova + Twin Vermilion Dragons!
      this.sound.playSkill4PillarBoom();
      for (let k = 0; k < 8; k++) {
        const a = (k / 8) * Math.PI * 2;
        this.spawnProjectile({
          kind: 'shuriken',
          x: h.x + Math.cos(a) * 0.9,
          y: h.y + 1.25,
          z: h.z + Math.sin(a) * 0.9,
          dirX: Math.cos(a),
          dirZ: Math.sin(a),
          speed: 22,
          maxAge: 1.1,
          dmg: powerBase * 0.86,
          heavy: true,
          elem: visElem,
          roElem: sk.element,
          hex: clsVfx.primary,
          coreHex: clsVfx.accent,
          piercing: true,
        });
      }
      this.pillars.push({ x: cx, y: cy, z: cz, height: 15, radius: 1.85, hex: clsVfx.primary, age: 0, duration: 0.72 });
      this.rings.push({ x: cx, z: cz, r0: 0.5, r1: 7.4, width: 0.85, hex: clsVfx.secondary, age: 0, duration: 0.55 });
      return;
    }

    // Mage Ultimate: Astrolabe Meteor Cataclysm + Celestial Vortex!
    this.sound.playSkill4Vortex();
    const expanded = p.affixSet.has('mg_gravity_abyss') || p.affixSet.has('mg_chain_meteor') || p.affixSet.has('mg_frost_shatter') || sk.tier === 3;
    this.vortexes.push({
      cx,
      cz,
      scaleMult: expanded ? 1.32 : 1.05,
      timer: 0,
      tickIdx: 0,
      slammed: false,
      dmgMult: skillRatio,
      roElem: sk.element,
      isMagic: true,
      lingeringField: expanded,
    });
    for (let mIdx = 0; mIdx < 3; mIdx++) {
      const a = (mIdx / 3) * Math.PI * 2;
      this.skyMeteors.push({
        x: cx + Math.cos(a) * 3.2,
        y: cy + 12 + mIdx * 2.5,
        z: cz + Math.sin(a) * 3.2,
        vy: -17.5,
        radius: 4.5,
        hit: false,
        dmg: matkBase * 1.65,
        roElem: sk.element === 'water' ? 'water' : 'fire',
      });
    }
  }

  private updateSkillTimelines(dt: number): void {
    const h = this.hero;
    const p = this.combatProfile;
    const buffTotals = this.getActiveBuffTotals();
    const atkPower = h.atk * (1 + buffTotals.atkPct);
    const matkPower = h.matk * (1 + buffTotals.matkPct);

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

    // 3D Falcon Dive Strikes (Archer Affix)
    for (let i = this.falconStrikes.length - 1; i >= 0; i--) {
      const f = this.falconStrikes[i];
      f.age += dt;
      const t = Math.min(1, f.age / f.duration);
      const curX = f.x + (f.tx - f.x) * t;
      const curZ = f.z + (f.tz - f.z) * t;
      const gy = getWalkableHeight(curX, curZ);
      const curY = gy + (1 - t) * 7.2 + 0.5;
      this.world.glows.put(curX, curY, curZ, 0.72, 0xfef08a, 0.95, 1, 1);
      this.world.glows.put(curX, curY + 0.25, curZ, 1.05, 0x38bdf8, 0.55, 1, 0);
      if (!f.hit && t >= 0.95) {
        f.hit = true;
        this.sound.playSkill1Ding();
        this.rings.push({ x: f.tx, z: f.tz, r0: 0.4, r1: 4.2, width: 0.62, hex: 0x38bdf8, age: 0, duration: 0.36 });
        this.emitSparkBurst(f.tx, gy + 0.8, f.tz, 24, 0xfef08a, 0x38bdf8);
        for (const m of this.monsters) {
          if (!m.alive) continue;
          const d = Math.hypot(m.x - f.tx, m.z - f.tz);
          if (d <= 4.1) {
            this.damageMonster(m, f.dmg, true, (m.x - f.tx) / (d || 1), (m.z - f.tz) / (d || 1), 3.4, 2.8, 0, 'wind', true, false, 'wind');
          }
        }
      }
      if (f.age >= f.duration) this.falconStrikes.splice(i, 1);
    }

    // 3D Star Arrow Rain Fields (Archer)
    for (let i = this.arrowRains.length - 1; i >= 0; i--) {
      const ar = this.arrowRains[i];
      ar.timer -= dt;
      ar.tickTimer -= dt;
      const gy = getWalkableHeight(ar.x, ar.z);
      for (let k = 0; k < 2; k++) {
        const ang = Math.random() * Math.PI * 2;
        const rad = Math.sqrt(Math.random()) * ar.radius;
        this.world.glows.put(ar.x + Math.cos(ang) * rad, gy + 0.3 + Math.random() * 3.8, ar.z + Math.sin(ang) * rad, 0.32, Math.random() < 0.5 ? 0x67f2ff : 0xfef08a, 0.85, 1, 1);
      }
      if (ar.tickTimer <= 0) {
        ar.tickTimer = 0.28;
        this.rings.push({ x: ar.x, z: ar.z, r0: 0.6, r1: ar.radius, width: 0.28, hex: 0x67f2ff, age: 0, duration: 0.24 });
        for (const m of this.monsters) {
          if (!m.alive) continue;
          if (Math.hypot(m.x - ar.x, m.z - ar.z) <= ar.radius) {
            this.damageMonster(m, ar.dmg, false, 0, 0, 0.5, 0.6, 0, roElemToVisualElement(ar.roElem), true, false, ar.roElem);
          }
        }
      }
      if (ar.timer <= 0) this.arrowRains.splice(i, 1);
    }

    // 3D Falling Sky Meteors (Mage Chain Meteor Affix)
    for (let i = this.skyMeteors.length - 1; i >= 0; i--) {
      const mt = this.skyMeteors[i];
      mt.y += mt.vy * dt;
      const gy = getWalkableHeight(mt.x, mt.z);
      this.world.glows.put(mt.x, mt.y, mt.z, 1.3, 0xfb923c, 0.95, 1, 1);
      this.world.addTransientLight(mt.x, mt.y, mt.z, 11, [1.0, 0.52, 0.2], 1.25);
      if (mt.y <= gy + 0.4) {
        mt.hit = true;
        this.sound.playSkill2Detonate();
        this.rings.push({ x: mt.x, z: mt.z, r0: 0.5, r1: mt.radius, width: 0.78, hex: 0xfb923c, age: 0, duration: 0.42 });
        this.pillars.push({ x: mt.x, y: gy, z: mt.z, height: 9.5, radius: 1.0, hex: 0xfb923c, age: 0, duration: 0.36 });
        this.emitSparkBurst(mt.x, gy + 0.9, mt.z, 30, 0xfb923c, 0xfef08a);
        for (const m of this.monsters) {
          if (!m.alive) continue;
          const d = Math.hypot(m.x - mt.x, m.z - mt.z);
          if (d <= mt.radius) {
            m.ashTimer = Math.max(m.ashTimer, 6.0);
            this.damageMonster(m, mt.dmg, true, (m.x - mt.x) / (d || 1), (m.z - mt.z) / (d || 1), 4.2, 3.8, 0, 'fire', true, true, mt.roElem);
          }
        }
        this.skyMeteors.splice(i, 1);
      }
    }

    // 3D Holy Sanctuary Circles (Priest / Eternal Day)
    for (let i = this.sanctuaries.length - 1; i >= 0; i--) {
      const sc = this.sanctuaries[i];
      sc.timer -= dt;
      sc.tickTimer -= dt;
      const gy = getWalkableHeight(sc.x, sc.z);
      this.world.addTransientLight(sc.x, gy + 1.2, sc.z, sc.radius * 1.9, [1.0, 0.92, 0.55], 1.15 * (sc.timer / sc.maxTimer));
      if (Math.random() < 0.75) {
        const a = Math.random() * Math.PI * 2;
        const r = Math.sqrt(Math.random()) * sc.radius;
        this.world.glows.put(sc.x + Math.cos(a) * r, gy + 0.3 + Math.random() * 1.6, sc.z + Math.sin(a) * r, 0.34, 0xfef08a, 0.88, 1, 1);
      }
      if (sc.tickTimer <= 0) {
        sc.tickTimer = 0.65;
        this.rings.push({ x: sc.x, z: sc.z, r0: sc.radius * 0.65, r1: sc.radius, width: 0.32, hex: 0xfef08a, age: 0, duration: 0.48 });
        if (Math.hypot(h.x - sc.x, h.z - sc.z) <= sc.radius + 1.2 && h.hp < h.maxHp) {
          h.hp = Math.min(h.maxHp, h.hp + sc.healAmt);
          this.overlay.spawnDamage(h.x, h.y + 2.4, h.z, sc.healAmt, { heal: true });
        }
        for (const m of this.monsters) {
          if (!m.alive) continue;
          if (Math.hypot(m.x - sc.x, m.z - sc.z) <= sc.radius) {
            this.damageMonster(m, sc.dmg, false, 0, 0, 0.8, 1.0, 0, 'thunder', true, true, 'holy');
          }
        }
      }
      if (sc.timer <= 0) this.sanctuaries.splice(i, 1);
    }

    // 3-Second Homing Cyan Tornadoes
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
          const step = 4.6 * dt;
          const res = resolveWalkableMove(t.x, t.z, t.x + (dx / dist) * step, t.z + (dz / dist) * step, 0.35);
          t.x = res.x;
          t.z = res.z;
          t.y = res.y;
        }
      }
      const roEl = t.roElem ?? 'wind';
      const vEl = roElemToVisualElement(roEl);
      this.world.addTransientLight(t.x, t.y + 1.4, t.z, 9.5, ELEMENT_META[vEl].lightRgb, 0.9);
      if (Math.random() < 0.7) {
        const a = Math.random() * Math.PI * 2;
        this.world.glows.put(t.x + Math.cos(a) * 1.1, t.y + Math.random() * 2.8, t.z + Math.sin(a) * 1.1, 0.32, ELEMENT_META[vEl].hex, 0.85, 1, 1);
      }
      if (t.tickTimer <= 0) {
        t.tickTimer = 0.35;
        for (const m of this.monsters) {
          if (!m.alive) continue;
          const dx = t.x - m.x;
          const dz = t.z - m.z;
          const dist = Math.hypot(dx, dz);
          if (dist <= 2.85) {
            this.damageMonster(m, t.dmg ?? atkPower * 0.65, false, dx / (dist || 1), dz / (dist || 1), 1.8, 1.8, 0, vEl, true, false, roEl);
          }
        }
      }
      if (t.timer <= 0) this.tornadoes.splice(i, 1);
    }

    // Lingering Astral / Storm Fields
    for (let i = this.astralFields.length - 1; i >= 0; i--) {
      const f = this.astralFields[i];
      f.timer -= dt;
      f.tickTimer -= dt;
      const fy = getWalkableHeight(f.x, f.z);
      const roEl = f.roElem ?? 'water';
      const vEl = roElemToVisualElement(roEl);
      this.world.addTransientLight(f.x, fy + 1.1, f.z, f.radius * 1.8, ELEMENT_META[vEl].lightRgb, 1.1 * (f.timer / f.maxTimer));
      if (Math.random() < 0.85) {
        const a = Math.random() * Math.PI * 2;
        const r = Math.sqrt(Math.random()) * f.radius;
        this.world.glows.put(f.x + Math.cos(a) * r, fy + 0.25 + Math.random() * 1.4, f.z + Math.sin(a) * r, 0.34, Math.random() < 0.5 ? ELEMENT_META[vEl].hex : 0xe879f9, 0.9, 1, 1);
      }
      if (f.tickTimer <= 0) {
        f.tickTimer = 0.45;
        for (const m of this.monsters) {
          if (!m.alive) continue;
          if (Math.hypot(m.x - f.x, m.z - f.z) <= f.radius) {
            this.damageMonster(m, f.dmg ?? matkPower * 0.8, false, 0, 0, 0.5, 0.8, 0, vEl, true, true, roEl);
          }
        }
      }
      if (f.timer <= 0) this.astralFields.splice(i, 1);
    }

    // Orbs & Piercing Waves (Skill 2 + Sword Wave)
    for (let i = this.orbs.length - 1; i >= 0; i--) {
      const o = this.orbs[i];
      o.age += dt;
      const roEl = o.roElem ?? 'fire';
      const vEl = roElemToVisualElement(roEl);
      const elemMeta = ELEMENT_META[vEl];

      if (o.piercing) {
        o.x += o.vx * dt;
        o.z += o.vz * dt;
        o.y = getWalkableHeight(o.x, o.z) + 1.1;
        this.world.addTransientLight(o.x, o.y + 0.3, o.z, 9.5, elemMeta.lightRgb, 1.0);
        this.world.glows.put(o.x, o.y, o.z, 0.95, 0x76f6ff, 0.9, 1, 1);
        for (const m of this.monsters) {
          if (!m.alive || o.hitIds?.has(m.id)) continue;
          if (Math.hypot(m.x - o.x, m.z - o.z) <= (m.kind === 'boss' ? 2.6 : 1.75)) {
            o.hitIds?.add(m.id);
            this.damageMonster(m, o.dmg ?? atkPower * 1.25, false, o.vx / 15, o.vz / 15, 2.2, 1.2, 0, vEl, true, false, roEl);
            this.emitSparkBurst(m.x, m.y + 1.0, m.z, 10, 0x76f6ff, elemMeta.hex);
          }
        }
        if (o.age >= 0.72) this.orbs.splice(i, 1);
        continue;
      }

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
        this.world.addTransientLight(o.x, o.y + 0.4, o.z, o.isMini ? 8 : 12, elemMeta.lightRgb, o.isMini ? 0.85 : 1.2);
        this.world.glows.put(o.x, o.y, o.z, sz, elemMeta.hex, 0.92, 1, 1);
        this.world.glows.put(o.x, o.y, o.z, sz * 1.6, 0x6ef6ff, 0.48, 1, 0);

        const hit = !o.isMini
          ? this.monsters.some((m) => m.alive && Math.hypot(m.x - o.x, m.z - o.z) <= (m.kind === 'boss' ? 2.6 : 1.55))
          : o.y <= groundY + 0.35 || o.age >= 0.42;

        if (hit || (!o.isMini && o.age >= 0.58)) {
          o.detonated = true;
          o.y = groundY + 1.1;
          o.stormTimer = o.isMini ? 0.35 : 1.05;
          o.tickTimer = 0.28;
          this.sound.playSkill2Detonate();
          this.events.onCameraImpulse(o.isMini ? 0.1 : 0.2, 0);
          const rMult = o.radiusMult ?? 1.0;
          const blastRad = (o.isMini ? 3.2 : 5.2) * rMult;
          this.rings.push({ x: o.x, z: o.z, r0: 0.4, r1: blastRad, width: o.isMini ? 0.55 : 0.82, hex: elemMeta.hex, age: 0, duration: 0.42 });
          this.emitSparkBurst(o.x, o.y, o.z, o.isMini ? 24 : 55, elemMeta.hex, 0xffe485);

          const baseDmg = o.dmg ?? atkPower * (o.isMini ? 1.45 : 2.65);
          for (const m of this.monsters) {
            if (!m.alive) continue;
            const dx = m.x - o.x;
            const dz = m.z - o.z;
            const dist = Math.hypot(dx, dz);
            if (dist <= blastRad) {
              if (o.chillSec) m.chillTimer = Math.max(m.chillTimer, o.chillSec);
              if (o.ashSec) m.ashTimer = Math.max(m.ashTimer, o.ashSec);
              if (o.poisonSec) m.poisonTimer = Math.max(m.poisonTimer, o.poisonSec);
              this.damageMonster(
                m,
                baseDmg,
                true,
                dist > 0.05 ? dx / dist : 0,
                dist > 0.05 ? dz / dist : 1,
                o.isMini ? 2.8 : 4.2,
                o.isMini ? 3.2 : 5.4,
                o.isMini ? 0.03 : 0.068,
                vEl,
                false,
                vEl === 'fire' || vEl === 'water',
                roEl,
              );
            }
          }

          // Split Sub-Orbs (Mage / Huuma Boomerang / Fire AoE fission)
          if (!o.isMini && (p.affixSet.has('mg_chain_meteor') || p.affixSet.has('nj_huuma_boomerang') || p.affixSet.has('kn_ash_magnum') || h.classId === 'mage')) {
            const baseA = Math.random() * Math.PI * 2;
            for (let k = 0; k < 3; k++) {
              const a = baseA + (k * Math.PI * 2) / 3;
              this.orbs.push({
                x: o.x,
                y: groundY + 1.25,
                z: o.z,
                vx: Math.cos(a) * 8.2,
                vy: 4.8,
                vz: Math.sin(a) * 8.2,
                age: 0,
                isMini: true,
                detonated: false,
                stormTimer: 0,
                tickTimer: 0,
                dmg: baseDmg * 0.52,
                roElem: roEl,
                chillSec: o.chillSec,
                ashSec: o.ashSec,
                poisonSec: o.poisonSec,
              });
            }
          }
        }
      } else {
        o.stormTimer -= dt;
        o.tickTimer -= dt;
        if (!o.isMini) {
          this.world.addTransientLight(o.x, o.y + 0.8, o.z, 15.5, elemMeta.lightRgb, 1.3 * (o.stormTimer / 1.05));
          if (Math.random() < 0.85) {
            const ang = Math.random() * Math.PI * 2;
            const rad = Math.random() * 4.2;
            this.world.glows.put(o.x + Math.cos(ang) * rad, o.y - 0.5 + Math.random() * 3.4, o.z + Math.sin(ang) * rad, 0.38, Math.random() < 0.55 ? elemMeta.hex : 0x6ef6ff, 0.88, 1, 1);
          }
          if (o.tickTimer <= 0 && o.stormTimer > 0.05) {
            o.tickTimer = 0.28;
            for (const m of this.monsters) {
              if (!m.alive) continue;
              const dx = o.x - m.x;
              const dz = o.z - m.z;
              const dist = Math.hypot(dx, dz);
              if (dist <= 5.2) {
                this.damageMonster(m, (o.dmg ?? atkPower) * 0.32, false, dx / (dist || 1), dz / (dist || 1), 2.4, 2.8, 0, vEl, true, vEl === 'fire' || vEl === 'water', roEl);
              }
            }
          }
        }
        if (o.stormTimer <= 0) this.orbs.splice(i, 1);
      }
    }

    // Mirror Clones Rush (Skill 3)
    for (let i = this.cloneStages.length - 1; i >= 0; i--) {
      const s = this.cloneStages[i];
      s.timer += dt;
      const roEl = s.roElem ?? 'shadow';
      const vEl = roElemToVisualElement(roEl);
      const elemMeta = ELEMENT_META[vEl];
      const interval = 0.72 / s.totalSteps;
      while (s.step < s.totalSteps && s.timer >= s.step * interval) {
        const idx = s.step++;
        const cloneIdx = idx % s.cloneCount;
        const ang = (cloneIdx / s.cloneCount) * Math.PI * 2 + (idx >= s.cloneCount ? 0.36 : 0.0);
        const radDist = s.cloneCount >= 5 ? 2.55 : 2.1;
        const gx = s.cx + Math.cos(ang) * radDist;
        const gz = s.cz + Math.sin(ang) * radDist;
        const gy = getWalkableHeight(gx, gz);
        const atkFrames = this.sprites.heroes.getActionSheet(h.classId, 'attack').frames;
        this.ghosts.push({
          x: gx,
          y: gy,
          z: gz,
          facing: Math.cos(ang) > 0 ? -1 : 1,
          rollZ: (idx % 2 === 0 ? 1 : -1) * 0.16,
          scaleX: 1.04,
          scaleY: 1.02,
          classId: h.classId,
          action: 'attack',
          frameIdx: Math.floor(((idx % Math.max(1, atkFrames)) / Math.max(1, atkFrames)) * atkFrames),
          age: 0,
          duration: 0.34,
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
          outerHex: idx % 2 === 0 ? 0xe879f9 : elemMeta.hex,
          age: 0,
          duration: 0.24,
        });
        this.world.addTransientLight(s.cx, gy + 1.2, s.cz, 13, elemMeta.lightRgb, 1.25);

        const baseStat = s.isMagic ? matkPower : atkPower;
        const slashDmg = baseStat * ((s.dmgMult ?? 3.0) * 0.24);
        for (const m of this.monsters) {
          if (!m.alive) continue;
          if (Math.hypot(m.x - s.cx, m.z - s.cz) <= (s.cloneCount >= 5 ? 4.8 : 4.35)) {
            if (roEl === 'poison') m.poisonTimer = Math.max(m.poisonTimer, 6.0);
            this.damageMonster(m, slashDmg, idx % 2 === 1, 0, 0, 0.8, 1.5, 0, vEl, false, Boolean(s.isMagic), roEl);
            this.emitSparkBurst(m.x, m.y + 0.9, m.z, 7, 0xe879f9, 0x7df9ff);
          }
        }
      }

      if (!s.finished && s.timer >= 0.78) {
        s.finished = true;
        const finRes = resolveWalkableMove(h.x, h.z, s.cx, s.cz, 0.45);
        h.x = finRes.x;
        h.z = finRes.z;
        h.y = finRes.y;
        this.sound.playSkill1Ding();
        this.events.onCameraImpulse(0.18, 0);
        this.rings.push({ x: s.cx, z: s.cz, r0: 0.6, r1: s.cloneCount >= 5 ? 5.4 : 4.5, width: 0.72, hex: 0xc084fc, age: 0, duration: 0.38 });
        this.emitSparkBurst(s.cx, h.y + 1.0, s.cz, 34, 0xe879f9, 0x76f6ff);
        const baseStat = s.isMagic ? matkPower : atkPower;
        const finDmg = baseStat * ((s.dmgMult ?? 3.0) * 0.88);
        for (const m of this.monsters) {
          if (!m.alive) continue;
          const dx = m.x - s.cx;
          const dz = m.z - s.cz;
          const dist = Math.hypot(dx, dz);
          if (dist <= (s.cloneCount >= 5 ? 5.2 : 4.6)) {
            this.damageMonster(m, finDmg, true, dx / (dist || 1), dz / (dist || 1), 6.5, 5.2, 0.075, vEl, false, Boolean(s.isMagic), roEl);
          }
        }
        this.cloneStages.splice(i, 1);
      }
    }

    // Galaxy Vortex -> Slow-Mo -> Light Pillar (Skill 4 Ultimate)
    for (let i = this.vortexes.length - 1; i >= 0; i--) {
      const v = this.vortexes[i];
      v.timer += dt;
      const vxY = getWalkableHeight(v.cx, v.cz);
      const roEl = v.roElem ?? 'water';
      const vEl = roElemToVisualElement(roEl);
      const elemMeta = ELEMENT_META[vEl];
      const radMax = 7.8 * v.scaleMult;
      const baseStat = v.isMagic ? matkPower : atkPower;
      this.world.addTransientLight(v.cx, vxY + 1.6, v.cz, 19 * v.scaleMult, elemMeta.lightRgb, 1.48);

      if (v.timer < 0.9) {
        if (v.timer >= 0.62 && this.slowMoTimer <= 0) {
          this.slowMoTimer = 0.24;
        }
        if (v.timer >= v.tickIdx * 0.18) {
          v.tickIdx++;
          for (const m of this.monsters) {
            if (!m.alive) continue;
            const dx = v.cx - m.x;
            const dz = v.cz - m.z;
            const dist = Math.hypot(dx, dz);
            if (dist <= radMax) {
              const pull = dist > 0.6 ? 2.8 : 0;
              if (roEl === 'water') m.chillTimer = Math.max(m.chillTimer, 4.5);
              if (roEl === 'fire') m.ashTimer = Math.max(m.ashTimer, 6.0);
              this.damageMonster(m, baseStat * ((v.dmgMult ?? 4.5) * 0.16), false, dx / (dist || 1), dz / (dist || 1), pull, 2.2, 0, vEl, false, Boolean(v.isMagic), roEl);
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
        this.events.onCameraImpulse(0.32, 1.0);
        this.pillars.push({
          x: v.cx,
          y: slamRes.y,
          z: v.cz,
          height: 14.5,
          radius: 1.85 * v.scaleMult,
          hex: elemMeta.hex,
          age: 0,
          duration: 0.78,
        });
        this.rings.push({ x: v.cx, z: v.cz, r0: 0.8, r1: 8.2 * v.scaleMult, width: 1.05, hex: 0x67f2ff, age: 0, duration: 0.54 });
        this.rings.push({ x: v.cx, z: v.cz, r0: 0.5, r1: 6.4 * v.scaleMult, width: 0.78, hex: elemMeta.hex, age: 0, duration: 0.46 });
        this.emitSparkBurst(v.cx, slamRes.y + 1.2, v.cz, 95, elemMeta.hex, 0x74f5ff);

        if (v.lingeringField || v.scaleMult > 1.1) {
          this.astralFields.push({
            x: v.cx,
            z: v.cz,
            radius: 6.4,
            timer: 4.2,
            maxTimer: 4.2,
            tickTimer: 0.4,
            roElem: roEl,
            dmg: baseStat * 0.85,
          });
        }

        const slamDmg = baseStat * (v.dmgMult ?? 4.5);
        for (const m of this.monsters) {
          if (!m.alive) continue;
          const dx = m.x - v.cx;
          const dz = m.z - v.cz;
          const dist = Math.hypot(dx, dz);
          if (dist <= 8.0 * v.scaleMult) {
            if (roEl === 'water') m.chillTimer = Math.max(m.chillTimer, 5.0);
            if (roEl === 'fire') m.ashTimer = Math.max(m.ashTimer, 6.0);
            if (roEl === 'poison') m.poisonTimer = Math.max(m.poisonTimer, 7.0);
            this.damageMonster(
              m,
              slamDmg,
              true,
              dist > 0.05 ? dx / dist : 0,
              dist > 0.05 ? dz / dist : -1,
              7.8,
              7.4,
              0.095,
              vEl,
              false,
              Boolean(v.isMagic),
              roEl,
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
      if (lz.isMoving && lz.vx !== undefined && lz.vz !== undefined) {
        const mx = Math.max(-94, Math.min(94, lz.x + lz.vx * dt));
        const mz = Math.max(-94, Math.min(94, lz.z + lz.vz * dt));
        if (!this.isInAnySafeSanctuary(mx, mz)) {
          lz.x = mx;
          lz.z = mz;
        }
      }
      const el: RoElementType = lz.elem ?? 'holy';
      const eVis = BOSS_ELEM_VFX[el];
      const zHex = lz.hex ?? eVis.hex;
      const zCore = lz.coreHex ?? eVis.coreHex;

      if (!lz.struck && lz.elapsed >= lz.delay) {
        lz.struck = true;
        lz.lingerTickTimer = 0.65;
        if (el === 'fire' || el === 'earth') {
          this.sound.playSkill2Detonate();
          this.events.onCameraImpulse(0.24, 0.35);
        } else if (el === 'holy' || el === 'neutral') {
          this.sound.playSkill4PillarBoom();
        } else {
          this.sound.playLightningStrike();
        }
        const ly = getWalkableHeight(lz.x, lz.z);
        const pillarH =
          lz.style === 'holy_pillar'
            ? 19
            : lz.style === 'meteor'
              ? 16
              : lz.style === 'poison_pool'
                ? 5.5
                : lz.style === 'quake_spike'
                  ? 7.5
                  : lz.style === 'cyclone'
                    ? 10
                    : 13;
        this.pillars.push({ x: lz.x, y: ly, z: lz.z, height: pillarH, radius: lz.radius * 0.44, hex: zHex, age: 0, duration: 0.42 });
        this.rings.push({ x: lz.x, z: lz.z, r0: 0.35, r1: lz.radius * 1.24, width: 0.56, hex: zCore, age: 0, duration: 0.36 });
        this.emitSparkBurst(lz.x, ly + 0.9, lz.z, lz.style === 'meteor' ? 32 : 24, zHex, zCore);
        this.world.addTransientLight(lz.x, ly + 1.5, lz.z, 12.5, eVis.lightRgb, 1.45);

        const lzDmg = lz.dmg ?? 34;
        if (h.invulnTimer <= 0 && Math.hypot(h.x - lz.x, h.z - lz.z) <= lz.radius) {
          this.damageHero(lzDmg, lz.casterLevel);
        }
        for (const ally of this.companions) {
          if (!ally.downed && Math.hypot(ally.x - lz.x, ally.z - lz.z) <= lz.radius) {
            this.damageCompanion(ally, Math.round(lzDmg * (ally.classId === 'knight' ? 0.65 : 0.85)), lz.casterLevel);
          }
        }
      } else if (lz.struck && (lz.lingerSec ?? 0) > 0 && lz.elapsed < lz.delay + (lz.lingerSec ?? 0)) {
        lz.lingerTickTimer = (lz.lingerTickTimer ?? 0.65) - dt;
        const ly = getWalkableHeight(lz.x, lz.z);
        if (Math.random() < 0.25) {
          this.world.glows.put(
            lz.x + (Math.random() - 0.5) * lz.radius * 1.4,
            ly + 0.3 + Math.random() * 0.9,
            lz.z + (Math.random() - 0.5) * lz.radius * 1.4,
            0.34,
            Math.random() < 0.5 ? zHex : zCore,
            0.78,
            1,
            1,
          );
        }
        if (lz.lingerTickTimer <= 0) {
          lz.lingerTickTimer = 0.78;
          const tickDmg = Math.max(8, Math.round((lz.dmg ?? 34) * 0.34));
          if (h.invulnTimer <= 0 && Math.hypot(h.x - lz.x, h.z - lz.z) <= lz.radius * 0.96) {
            this.damageHero(tickDmg, lz.casterLevel);
          }
          for (const ally of this.companions) {
            if (!ally.downed && Math.hypot(ally.x - lz.x, ally.z - lz.z) <= lz.radius * 0.96) {
              this.damageCompanion(ally, Math.round(tickDmg * 0.75), lz.casterLevel);
            }
          }
        }
      }
      const totalLife = lz.delay + Math.max(0.38, lz.lingerSec ?? 0);
      if (lz.elapsed >= totalLife) {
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
      const cVis = BOSS_ELEM_VFX[cl.elem ?? boss.roDef.element.type];
      const cHex = cl.hex ?? cVis.hex;
      const cCore = cl.coreHex ?? cVis.coreHex;
      if (!cl.charging) {
        if (cl.elapsed >= cl.warnDuration) {
          cl.charging = true;
          cl.chargeProgress = 0;
          if (cl.isBlink) {
            const ox = boss.x;
            const oz = boss.z;
            const dest = resolveWalkableMove(boss.x, boss.z, cl.x0 + cl.dx * cl.length, cl.z0 + cl.dz * cl.length, 1.15);
            boss.x = dest.x;
            boss.z = dest.z;
            boss.y = dest.y;
            this.emitSparkBurst(ox, boss.y + 1.2, oz, 22, cHex, cCore);
            this.emitSparkBurst(boss.x, boss.y + 1.2, boss.z, 28, cHex, cCore);
            this.rings.push({ x: boss.x, z: boss.z, r0: 0.4, r1: 4.2, width: 0.65, hex: cHex, age: 0, duration: 0.36 });
            this.sound.playDodge();
            // Damage anyone standing along the blink line
            const rx = h.x - ox;
            const rz = h.z - oz;
            const along = rx * cl.dx + rz * cl.dz;
            const perp = Math.abs(rx * -cl.dz + rz * cl.dx);
            if (!cl.hitHero && h.invulnTimer <= 0 && along >= -0.5 && along <= cl.length + 1.2 && perp <= (cl.halfW ?? 1.45) + 0.8) {
              cl.hitHero = true;
              this.damageHero(cl.dmg ?? boss.contactDmg, cl.casterLevel ?? boss.roDef.level);
            }
            for (const ally of this.companions) {
              if (ally.downed) continue;
              const arx = ally.x - ox;
              const arz = ally.z - oz;
              const aAlong = arx * cl.dx + arz * cl.dz;
              const aPerp = Math.abs(arx * -cl.dz + arz * cl.dx);
              if (aAlong >= -0.5 && aAlong <= cl.length + 1.2 && aPerp <= (cl.halfW ?? 1.45) + 0.8) {
                this.damageCompanion(ally, Math.round((cl.dmg ?? boss.contactDmg) * 0.72), cl.casterLevel ?? boss.roDef.level);
              }
            }
            this.chargeLanes.splice(i, 1);
            continue;
          }
        }
      } else {
        const dashStep = (cl.dashSpeed ?? 14.0) * dt;
        cl.chargeProgress += dashStep;
        const res = resolveWalkableMove(boss.x, boss.z, boss.x + cl.dx * dashStep, boss.z + cl.dz * dashStep, 1.1);
        boss.x = res.x;
        boss.z = res.z;
        boss.y = res.y;
        this.world.glows.put(boss.x, boss.y + 1.2, boss.z, 1.0, cHex, 0.88, 1, 1);

        if (!cl.hitHero && h.invulnTimer <= 0 && Math.hypot(h.x - boss.x, h.z - boss.z) <= (cl.halfW ?? 1.35) + 1.05) {
          cl.hitHero = true;
          this.damageHero(cl.dmg ?? boss.contactDmg, cl.casterLevel ?? boss.roDef.level);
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
          m.windupTimer = 0;
          m.ashTimer = 0;
          m.poisonTimer = 0;
          m.chillTimer = 0;
          m.poisonTickTimer = 0;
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

      m.hitFlash = Math.max(0, m.hitFlash - dt * 7.8);
      m.attackCd = Math.max(0, m.attackCd - dt);
      m.specialCd = Math.max(0, m.specialCd - dt);
      m.dashCd = Math.max(0, m.dashCd - dt);
      m.ashTimer = Math.max(0, m.ashTimer - dt);
      m.chillTimer = Math.max(0, m.chillTimer - dt);
      m.provokedTimer = Math.max(0, (m.provokedTimer ?? 0) - dt);
      m.lastCombatTimer = Math.max(0, (m.lastCombatTimer ?? 0) - dt);
      if (m.poisonTimer > 0) {
        m.poisonTimer = Math.max(0, m.poisonTimer - dt);
        m.poisonTickTimer -= dt;
        if (m.poisonTickTimer <= 0) {
          m.poisonTickTimer = 0.7;
          this.damageMonster(m, Math.max(18, h.atk * 0.42), false, 0, 0, 0, 0, 0, 'thunder', true, false, 'poison');
          if (!m.alive) continue;
        }
      }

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

      const sc = ZONE_CONFIGS[this.world.zoneId]?.safeCampCenter;
      if (sc && isInSafeCampArea(m.x, m.z)) {
        const odx = m.x - sc.x;
        const odz = m.z - sc.z;
        const od = Math.hypot(odx, odz) || 1;
        const pushR = sc.radius + 1.4;
        const pushed = resolveWalkableMove(
          m.x,
          m.z,
          sc.x + (odx / od) * pushR,
          sc.z + (odz / od) * pushR,
          0.45,
        );
        m.x = pushed.x;
        m.z = pushed.z;
        m.y = pushed.y;
      }

      const heroSafe = this.isInAnySafeSanctuary(h.x, h.z);
      const isPassiveLowLv = m.kind === 'mob' && m.roDef.level <= h.level - 10 && (m.provokedTimer ?? 0) <= 0;
      const knightAlly = !heroSafe && !isPassiveLowLv
        ? this.companions.find(
            (c) => c.classId === 'knight' && !c.downed && c.hp > 0 && Math.hypot(c.x - m.x, c.z - m.z) < 12.0,
          )
        : undefined;
      const distHero = Math.hypot(h.x - m.x, h.z - m.z);
      const distKnight = knightAlly ? Math.hypot(knightAlly.x - m.x, knightAlly.z - m.z) : 999;
      const aggroKnight = Boolean(knightAlly && distKnight * 0.58 < distHero);
      const tx = aggroKnight && knightAlly ? knightAlly.x : h.x;
      const tz = aggroKnight && knightAlly ? knightAlly.z : h.z;
      const dx = tx - m.x;
      const dz = tz - m.z;
      const dist = aggroKnight ? distKnight : distHero;

      if (m.kind === 'mob') {
        const aggroRad = m.elite ? 14.5 : 10.5;
        const leashDist = Math.hypot(m.x - m.spawnX, m.z - m.spawnZ);
        const forcedLeash = leashDist > 26.0 && (m.lastCombatTimer ?? 0) <= 0.1;
        const chasing = !heroSafe && !isPassiveLowLv && !forcedLeash && dist < aggroRad && dist > 1.45;
        m.chasing = chasing;
        if (!chasing && leashDist > 1.8 && m.windupTimer <= 0) {
          const rdx = m.spawnX - m.x;
          const rdz = m.spawnZ - m.z;
          const rd = Math.hypot(rdx, rdz) || 1;
          const returnSpd = Math.max(1.8, m.speed * 0.68);
          const back = resolveWalkableMove(m.x, m.z, m.x + (rdx / rd) * returnSpd * dt, m.z + (rdz / rd) * returnSpd * dt, 0.44);
          m.x = back.x;
          m.z = back.z;
          m.y = back.y;
          m.facing = rdx >= 0 ? 1 : -1;
        }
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
          const diffSpd = DIFFICULTY_META[this.progression.state.difficulty].speedMult;
          const mobPace = m.speed * 0.72 * diffSpd * (m.chillTimer > 0 ? 0.52 : 1.0);
          if (m.windupTimer <= 0) {
            const rx = m.x + (nx * mobPace + sepX * 3.0) * dt;
            const rz = m.z + (nz * mobPace + sepZ * 3.0) * dt;
            const res = resolveWalkableMove(m.x, m.z, rx, rz, 0.44);
            if (!this.isInAnySafeSanctuary(res.x, res.z)) {
              m.x = res.x;
              m.z = res.z;
              m.y = res.y;
            }
            m.facing = nx >= 0 ? 1 : -1;
          }
        }
        if (m.windupTimer > 0) {
          m.windupTimer = Math.max(0, m.windupTimer - dt);
          m.squashX = 1.14;
          m.squashY = 0.86;
          if (m.windupTimer === 0) {
            const wx = m.windupTargetX;
            const wz = m.windupTargetZ;
            const wy = getWalkableHeight(wx, wz);
            const mVis = BOSS_ELEM_VFX[m.roDef.element.type];
            this.rings.push({ x: wx, z: wz, r0: 0.35, r1: m.windupRadius, width: 0.55, hex: mVis.hex, age: 0, duration: 0.32 });
            this.emitSparkBurst(wx, wy + 0.6, wz, m.elite ? 22 : 12, mVis.hex, mVis.coreHex);
            if (!heroSafe && h.invulnTimer <= 0 && Math.hypot(h.x - wx, h.z - wz) <= m.windupRadius) {
              this.damageHero(Math.round(m.contactDmg * (m.elite ? 1.45 : 1.25)), m.roDef.level);
            }
            if (aggroKnight && knightAlly && Math.hypot(knightAlly.x - wx, knightAlly.z - wz) <= m.windupRadius) {
              const tankDmg = Math.max(3, Math.round(m.contactDmg * 0.65));
              this.damageCompanion(knightAlly, tankDmg, m.roDef.level);
            }
            for (const ally of this.companions) {
              if (!ally.downed && ally !== knightAlly && Math.hypot(ally.x - wx, ally.z - wz) <= m.windupRadius) {
                this.damageCompanion(ally, Math.round(m.contactDmg * 0.85), m.roDef.level);
              }
            }
          }
        }
        if (!heroSafe && !isPassiveLowLv && m.elite && dist < 8.5 && m.specialCd <= 0) {
          m.specialCd = 6.2;
          const eType = m.roDef.element.type;
          const eVis = BOSS_ELEM_VFX[eType];
          this.lightningZones.push({
            x: Math.max(-94, Math.min(94, tx)),
            z: Math.max(-94, Math.min(94, tz)),
            radius: 2.15,
            elapsed: 0,
            delay: 1.5,
            struck: false,
            casterLevel: m.roDef.level,
            dmg: Math.round(m.contactDmg * 1.35),
            elem: eType,
            hex: eVis.hex,
            coreHex: eVis.coreHex,
            lingerSec: eType === 'poison' ? 2.4 : eType === 'fire' ? 1.6 : 0,
            spinSeed: Math.random() * 6.28,
          });
        }
        if (!heroSafe && !isPassiveLowLv && m.windupTimer <= 0 && dist <= (m.elite ? 3.2 : m.isTelegrapher ? 2.75 : 1.65) && m.attackCd <= 0) {
          if (m.elite || m.isTelegrapher) {
            m.windupDuration = m.elite ? 0.92 : 0.85;
            m.windupTimer = m.windupDuration;
            m.windupTargetX = tx;
            m.windupTargetZ = tz;
            m.attackCd = m.elite ? 2.85 : 3.2;
          } else {
            m.attackCd = 1.95;
            if (aggroKnight && knightAlly) {
              const tankDmg = Math.max(2, Math.round(m.contactDmg * 0.55));
              this.damageCompanion(knightAlly, tankDmg, m.roDef.level);
            } else if (h.invulnTimer <= 0) {
              this.damageHero(m.contactDmg, m.roDef.level);
            }
          }
        }
        m.hopPhase += dt * (chasing ? 3.8 : 1.65);
        const hop = Math.max(0, Math.sin(m.hopPhase));
        if (m.vy === 0 && m.jumpY <= 0.12) {
          m.jumpY = chasing ? hop * 0.08 : 0;
        }
        m.squashX = 1 + (0.5 - hop) * (chasing ? 0.05 : 0.02);
        m.squashY = 1 - (0.5 - hop) * (chasing ? 0.05 : 0.02);
      } else {
        const bElem = m.roDef.element.type;
        const bVis = BOSS_ELEM_VFX[bElem];
        if (!m.phase2 && m.hp <= m.maxHp * 0.5) {
          m.phase2 = true;
          this.sound.playBossRoar();
          this.events.onCameraImpulse(0.75, 1.6);
          this.events.onBossPhase2?.();
          this.overlay.flashScreen(bVis.color, 0.44, 0.58);
          this.spawnMagicCircle(m.x, m.z, 9.4, bVis.hex, bVis.coreHex, 2.8, -1.8, bElem === 'holy' ? 8 : 6);
          this.rings.push({ x: m.x, z: m.z, r0: 0.8, r1: 9.0, width: 1.08, hex: bVis.hex, age: 0, duration: 0.68 });
          this.emitSparkBurst(m.x, m.y + 2.2, m.z, 64, bVis.hex, bVis.coreHex);
          this.lootBeams.push({ x: m.x, y: m.y, z: m.z, hex: bVis.hex, age: 0, duration: 1.4, width: 0.72 });
          this.overlay.spawnDamage(m.x, m.y + 4.4, m.z, 0, { label: `${m.name} · 狂暴覺醒!!`, color: bVis.color });
        }

        if (m.phase2) {
          this.world.addTransientLight(m.x, m.y + 2.2, m.z, 13.5, bVis.lightRgb, 0.95);
          if (Math.random() < 0.6) {
            const ang = Math.random() * Math.PI * 2;
            const rad = 1.1 + Math.random() * 1.4;
            this.world.glows.put(
              m.x + Math.cos(ang) * rad,
              m.y + 0.8 + Math.random() * 2.8,
              m.z + Math.sin(ang) * rad,
              0.36,
              Math.random() < 0.5 ? bVis.hex : bVis.coreHex,
              0.92,
              1,
              1,
            );
          }
        }

        const chasing = !heroSafe && dist < 21.0 && dist > 2.8 && this.chargeLanes.length === 0;
        m.chasing = chasing;
        if (!heroSafe && dist < 21.0) {
          if (chasing) {
            const speed = (m.phase2 ? m.speed * 1.25 : m.speed) * 0.72 * (m.chillTimer > 0 ? 0.65 : 1.0);
            const res = resolveWalkableMove(
              m.x,
              m.z,
              m.x + (dx / dist) * speed * dt,
              m.z + (dz / dist) * speed * dt,
              1.15,
            );
            if (!isInSafeCampArea(res.x, res.z)) {
              m.x = res.x;
              m.z = res.z;
              m.y = res.y;
            }
            m.facing = dx >= 0 ? 1 : -1;
          }

          if (m.specialCd <= 0) {
            m.specialCd = m.phase2 ? 4.8 : 6.4;
            const pat = (m.patternIdx ?? 0) % 2;
            m.patternIdx = (m.patternIdx ?? 0) + 1;
            this.castBossElementalSkill(m, tx, tz, dx / (dist || 1), dz / (dist || 1), pat);
          } else if (m.dashCd <= 0 && dist < 14.5) {
            m.dashCd = m.phase2 ? 6.8 : 9.0;
            this.sound.playBossWarn();
            const isBlink = bElem === 'shadow' || bElem === 'ghost';
            const halfW = bElem === 'earth' ? 1.85 : bElem === 'wind' ? 1.05 : bElem === 'fire' ? 1.45 : 1.3;
            const dashSpd = bElem === 'wind' ? 18.0 : bElem === 'fire' ? 15.8 : bElem === 'earth' ? 12.0 : 14.2;
            const len = bElem === 'wind' ? 11.5 : isBlink ? Math.min(11.0, Math.max(5.5, dist + 2.2)) : 9.8;
            this.overlay.spawnDamage(m.x, m.y + 4.1, m.z, 0, { label: `⚠ ${bVis.chargeName}!`, color: bVis.color });
            this.chargeLanes.push({
              x0: m.x,
              z0: m.z,
              dx: dx / (dist || 1),
              dz: dz / (dist || 1),
              length: len,
              elapsed: 0,
              warnDuration: bElem === 'wind' ? 0.98 : isBlink ? 1.05 : 1.24,
              charging: false,
              chargeProgress: 0,
              hitHero: false,
              casterLevel: m.roDef.level,
              dmg: Math.round(m.contactDmg * (m.phase2 ? 1.65 : 1.45)),
              elem: bElem,
              hex: bVis.hex,
              coreHex: bVis.coreHex,
              halfW,
              dashSpeed: dashSpd,
              isBlink,
              skillLabel: bVis.chargeName,
            });
          } else if (dist <= 2.85 && m.attackCd <= 0) {
            m.attackCd = 2.15;
            if (aggroKnight && knightAlly) {
              const tankDmg = Math.max(4, Math.round(m.contactDmg * 0.65));
              this.damageCompanion(knightAlly, tankDmg, m.roDef.level);
            } else if (h.invulnTimer <= 0) {
              this.damageHero(m.contactDmg, m.roDef.level);
            }
          }
        }
        m.hopPhase += dt * (chasing ? 2.4 : 1.5);
        const bob = Math.max(0, Math.sin(m.hopPhase));
        if (m.vy === 0 && m.jumpY <= 0.1) {
          m.jumpY = chasing ? bob * 0.06 : 0;
        }
        m.squashX = 1 + (0.5 - bob) * 0.03;
        m.squashY = 1 - (0.5 - bob) * 0.03;
      }
    }
  }

  /** Distinct elemental skill kits for all 42 Bosses (2 unique patterns + elemental charge per element) */
  private castBossElementalSkill(
    m: MonsterUnit,
    tx: number,
    tz: number,
    dirX: number,
    dirZ: number,
    pat: number,
  ): void {
    const el = m.roDef.element.type;
    const vis = BOSS_ELEM_VFX[el];
    const p2 = m.phase2;
    const clampCoord = (v: number): number => Math.max(-94, Math.min(94, v));
    const baseDmg = Math.round(m.contactDmg * (p2 ? 1.42 : 1.25));
    const pushZone = (
      x: number,
      z: number,
      radius: number,
      delay: number,
      style: NonNullable<LightningStrikeZone['style']>,
      extra: Partial<LightningStrikeZone> = {},
    ): void => {
      this.lightningZones.push({
        x: clampCoord(x),
        z: clampCoord(z),
        radius,
        elapsed: 0,
        delay,
        struck: false,
        casterLevel: m.roDef.level,
        dmg: baseDmg,
        elem: el,
        style,
        hex: vis.hex,
        coreHex: vis.coreHex,
        spinSeed: Math.random() * 6.28,
        ...extra,
      });
    };

    this.sound.playBossWarn();
    let label = '';

    if (el === 'fire') {
      if (pat === 0) {
        label = '🔥 炎獄流星雨';
        const cnt = p2 ? 6 : 4;
        for (let k = 0; k < cnt; k++) {
          const ang = (k / cnt) * Math.PI * 2 + Math.random() * 0.5;
          const r = k === 0 ? 0.4 : 2.6 + Math.random() * 3.0;
          pushZone(tx + Math.cos(ang) * r, tz + Math.sin(ang) * r, 2.35, 1.15 + k * 0.16, 'meteor', { lingerSec: 2.8 });
        }
      } else {
        label = '🔥 熔火環爆';
        const cnt = p2 ? 8 : 6;
        for (let k = 0; k < cnt; k++) {
          const ang = (k / cnt) * Math.PI * 2 + (p2 ? 0.25 : 0);
          pushZone(m.x + Math.cos(ang) * 4.8, m.z + Math.sin(ang) * 4.8, 2.45, 1.38, 'meteor', { lingerSec: 2.0 });
        }
      }
    } else if (el === 'water') {
      if (pat === 0) {
        label = '❄ 極寒冰槍陣';
        const cnt = p2 ? 6 : 4;
        for (let k = 1; k <= cnt; k++) {
          pushZone(m.x + dirX * k * 2.55, m.z + dirZ * k * 2.55, 2.1, 0.92 + k * 0.15, 'ice_lance');
        }
        if (p2) {
          const px = -dirZ;
          const pz = dirX;
          for (const sgn of [-1, 1]) {
            pushZone(tx + px * sgn * 3.2, tz + pz * sgn * 3.2, 2.2, 1.3, 'ice_lance');
          }
        }
      } else {
        label = '❄ 暴風雪領域';
        const cnt = p2 ? 4 : 3;
        for (let k = 0; k < cnt; k++) {
          const ang = (k / cnt) * Math.PI * 2 + this.elapsed * 0.6;
          pushZone(tx + Math.cos(ang) * 3.1, tz + Math.sin(ang) * 3.1, 2.7, 1.35, 'frost_nova', { lingerSec: 3.4 });
        }
      }
    } else if (el === 'wind') {
      if (pat === 0) {
        label = '🌪 蒼嵐龍捲';
        const cnt = p2 ? 3 : 2;
        for (let k = 0; k < cnt; k++) {
          const side = (k - (cnt - 1) * 0.5) * 3.2;
          const sx = m.x + (-dirZ) * side;
          const sz = m.z + dirX * side;
          const spd = p2 ? 3.2 : 2.5;
          pushZone(sx, sz, 2.05, 0.95, 'cyclone', { isMoving: true, vx: dirX * spd, vz: dirZ * spd, lingerSec: 3.6 });
        }
      } else {
        label = '⚡ 九天落雷';
        const cnt = p2 ? 6 : 4;
        for (let k = 0; k < cnt; k++) {
          const ang = (k / cnt) * Math.PI * 2 + Math.random() * 0.35;
          const r = k === 0 ? 0.2 : 2.6 + Math.random() * 2.6;
          pushZone(tx + Math.cos(ang) * r, tz + Math.sin(ang) * r, 2.15, 0.98 + k * 0.14, 'storm_bolt');
        }
      }
    } else if (el === 'earth') {
      if (pat === 0) {
        label = '🪨 裂地岩刺';
        const cnt = p2 ? 6 : 4;
        for (let k = 1; k <= cnt; k++) {
          pushZone(m.x + dirX * k * 2.65, m.z + dirZ * k * 2.65, 2.4, 1.0 + k * 0.18, 'quake_spike');
        }
      } else {
        label = '🪨 震嶽坍縮';
        pushZone(m.x, m.z, p2 ? 4.8 : 4.1, 1.5, 'quake_spike');
        const cnt = p2 ? 5 : 3;
        for (let k = 0; k < cnt; k++) {
          const ang = (k / cnt) * Math.PI * 2;
          pushZone(tx + Math.cos(ang) * 3.6, tz + Math.sin(ang) * 3.6, 2.35, 1.65, 'quake_spike');
        }
      }
    } else if (el === 'holy') {
      if (pat === 0) {
        label = '✦ 天罰聖光柱';
        pushZone(tx, tz, 2.25, 1.32, 'holy_pillar');
        const arms = p2 ? 8 : 4;
        for (let k = 0; k < arms; k++) {
          const ang = (k / arms) * Math.PI * 2;
          pushZone(tx + Math.cos(ang) * 3.55, tz + Math.sin(ang) * 3.55, 2.05, 1.32 + (k % 2) * 0.25, 'holy_pillar');
        }
      } else {
        label = '✦ 聖蓮審判陣';
        pushZone(m.x, m.z, 3.6, 1.25, 'holy_pillar');
        for (let k = 0; k < 4; k++) {
          const ang = k * Math.PI * 0.5 + Math.PI * 0.25;
          pushZone(m.x + Math.cos(ang) * 5.2, m.z + Math.sin(ang) * 5.2, 2.45, 1.55, 'holy_pillar');
        }
      }
    } else if (el === 'shadow') {
      if (pat === 0) {
        label = '🌑 暗蝕之環';
        const cnt = p2 ? 5 : 3;
        for (let k = 0; k < cnt; k++) {
          const ang = (k / cnt) * Math.PI * 2;
          pushZone(tx + Math.cos(ang) * (k === 0 ? 0.3 : 3.2), tz + Math.sin(ang) * (k === 0 ? 0.3 : 3.2), 2.7, 1.32, 'shadow_eclipse', { lingerSec: 2.8 });
        }
      } else {
        label = '🌑 魔紋雙爆';
        for (let k = 0; k < 4; k++) {
          const ang = k * Math.PI * 0.5 + this.elapsed * 0.4;
          pushZone(m.x + Math.cos(ang) * 3.2, m.z + Math.sin(ang) * 3.2, 2.25, 1.15, 'shadow_eclipse');
          if (p2) {
            pushZone(m.x + Math.cos(ang + 0.4) * 6.0, m.z + Math.sin(ang + 0.4) * 6.0, 2.35, 1.65, 'shadow_eclipse');
          }
        }
      }
    } else if (el === 'undead') {
      if (pat === 0) {
        label = '💀 亡靈骨陣';
        const cnt = p2 ? 6 : 4;
        for (let k = 0; k < cnt; k++) {
          const ang = (k / cnt) * Math.PI * 2 + Math.PI * 0.25;
          pushZone(tx + Math.cos(ang) * 3.0, tz + Math.sin(ang) * 3.0, 2.2, 1.28 + k * 0.08, 'undead_bone');
        }
      } else {
        label = '💀 冥火禁域';
        const cnt = p2 ? 4 : 3;
        for (let k = 0; k < cnt; k++) {
          const ang = (k / cnt) * Math.PI * 2;
          pushZone(tx + Math.cos(ang) * 2.8, tz + Math.sin(ang) * 2.8, 2.75, 1.3, 'undead_bone', { lingerSec: 3.6 });
        }
      }
    } else if (el === 'poison') {
      if (pat === 0) {
        label = '☣ 劇毒沼澤';
        const cnt = p2 ? 6 : 4;
        for (let k = 0; k < cnt; k++) {
          const ang = (k / cnt) * Math.PI * 2 + Math.random() * 0.35;
          const r = k === 0 ? 0.5 : 2.9 + Math.random() * 1.9;
          pushZone(tx + Math.cos(ang) * r, tz + Math.sin(ang) * r, 2.65, 1.22, 'poison_pool', { lingerSec: 4.5 });
        }
      } else {
        label = '☣ 瘴氣連爆';
        const cnt = p2 ? 5 : 4;
        for (let k = 0; k < cnt; k++) {
          pushZone(tx + (Math.random() - 0.5) * 5.2, tz + (Math.random() - 0.5) * 5.2, 2.25, 1.05 + k * 0.22, 'poison_pool', { lingerSec: 2.2 });
        }
      }
    } else if (el === 'ghost') {
      if (pat === 0) {
        label = '✧ 星界裂隙';
        const cnt = p2 ? 6 : 4;
        for (let k = 0; k < cnt; k++) {
          const ang = this.elapsed + k * 0.85;
          const r = 2.4 + k * 0.72;
          pushZone(m.x + Math.cos(ang) * r, m.z + Math.sin(ang) * r, 2.2, 1.15 + k * 0.14, 'ghost_rift');
        }
      } else {
        label = '✧ 幽魂漫遊';
        const cnt = p2 ? 3 : 2;
        for (let k = 0; k < cnt; k++) {
          const side = (k - (cnt - 1) * 0.5) * 2.8;
          pushZone(m.x + (-dirZ) * side, m.z + dirX * side, 2.35, 1.45, 'ghost_rift', {
            isMoving: true,
            vx: dirX * 2.2,
            vz: dirZ * 2.2,
            lingerSec: 2.4,
          });
        }
      }
    } else {
      if (pat === 0) {
        label = '👑 霸主震地';
        pushZone(m.x, m.z, 3.6, 1.15, 'king_slam');
        pushZone(tx, tz, 2.6, 1.45, 'king_slam');
      } else {
        label = '👑 星芒連擊';
        const cnt = p2 ? 8 : 4;
        for (let k = 0; k < cnt; k++) {
          const ang = (k / cnt) * Math.PI * 2;
          pushZone(tx + Math.cos(ang) * 3.3, tz + Math.sin(ang) * 3.3, 2.15, 1.28, 'king_slam');
        }
      }
    }

    this.overlay.spawnDamage(m.x, m.y + 4.2, m.z, 0, { label: `⚠ ${label}!`, color: vis.color });
  }

  private damageHero(amount: number, attackerLevel?: number): void {
    const h = this.hero;
    if (h.invulnTimer > 0 || this.progression.state.godMode || this.wipeReviveTimer > 0) return;

    const p = this.combatProfile;
    const buffTotals = this.getActiveBuffTotals();

    // Affix: Ninja Cicada Skin Auto-Evade Blink!
    if (p.affixSet.has('nj_cicada_blink') && this.cicadaCd <= 0) {
      this.cicadaCd = 4.2;
      const oldX = h.x;
      const oldY = h.y;
      const oldZ = h.z;
      const res = resolveWalkableMove(h.x, h.z, h.x - h.dirX * 3.2, h.z - h.dirZ * 3.2, 0.45);
      h.x = res.x;
      h.z = res.z;
      h.y = res.y;
      h.invulnTimer = 0.85;
      this.sound.playDodge();
      this.spawnAfterimage([0.45, 0.94, 0.86], 0.55, 'hurt');
      this.rings.push({ x: oldX, z: oldZ, r0: 0.4, r1: 3.4, width: 0.5, hex: 0x5eead4, age: 0, duration: 0.35 });
      this.emitSparkBurst(oldX, oldY + 1.0, oldZ, 22, 0x5eead4, 0xffffff);
      this.overlay.spawnDamage(h.x, h.y + 2.6, h.z, 0, { label: '🪵 空蟬替身瞬移!', color: '#5eead4' });
      return;
    }

    const knightGuardBonus = this.companions.some((c) => c.classId === 'knight' && !c.downed && c.hp > 0) ? 0.15 : 0;
    const gapMult = attackerLevel !== undefined ? this.computeLevelGapDamageTakenMult(h.level, attackerLevel) : 1.0;
    const totalRed = Math.min(0.75, p.dmgRedPct + buffTotals.dmgRedPct + knightGuardBonus);
    let reduced = Math.max(1, Math.round(amount * gapMult * (1 - totalRed)));

    const triggerHolyReflect = (): void => {
      this.rings.push({ x: h.x, z: h.z, r0: 0.5, r1: 4.4, width: 0.72, hex: 0xfef08a, age: 0, duration: 0.42 });
      const healVal = Math.max(15, Math.round(h.maxHp * 0.05));
      h.hp = Math.min(h.maxHp, h.hp + healVal);
      for (const m of this.monsters) {
        if (!m.alive) continue;
        const d = Math.hypot(m.x - h.x, m.z - h.z);
        if (d <= 4.4) {
          this.damageMonster(m, h.matk * 1.95, true, (m.x - h.x) / (d || 1), (m.z - h.z) / (d || 1), 6.2, 3.6, 0.04, 'thunder', true, true, 'holy');
        }
      }
      this.overlay.spawnDamage(h.x, h.y + 2.7, h.z, healVal, { label: '🛡️ 聖盾反震爆破!', color: '#fef08a', heal: true });
    };

    // Kyrie Eleison / Shield absorption & Priest Sanctuary Reflect affix!
    let reflected = false;
    for (const [bid, b] of this.activeBuffs.entries()) {
      if (b.kyrieShield > 0 && reduced > 0) {
        const absorbed = Math.min(b.kyrieShield, reduced);
        b.kyrieShield -= absorbed;
        reduced -= absorbed;
        if (b.kyrieShield <= 0) {
          b.kyrieShield = 0;
          if (p.affixSet.has('pr_holy_reflect') && !reflected) {
            reflected = true;
            triggerHolyReflect();
          }
          if (b.dmgRedPct <= 0.12) {
            this.activeBuffs.delete(bid);
          }
        }
      }
    }

    if (p.affixSet.has('pr_holy_reflect') && !reflected && this.divinePunishCd <= 0) {
      this.divinePunishCd = 2.0;
      triggerHolyReflect();
    }

    if (reduced <= 0) {
      this.overlay.spawnDamage(h.x, h.y + 2.3, h.z, 0, { label: '🛡 格擋!', color: '#bae6fd' });
      h.invulnTimer = 0.45;
      return;
    }

    h.hp = Math.max(0, h.hp - reduced);
    h.invulnTimer = 0.55;
    h.hitFlash = 0.9;
    if (h.hp <= 0) {
      const priestAlly = this.companions.find((c) => c.classId === 'priest' && !c.downed && c.skillCd <= 0);
      if (priestAlly) {
        priestAlly.skillCd = 12.0;
        h.hp = Math.round(h.maxHp * 0.45);
        h.invulnTimer = 1.6;
        this.spawnMagicCircle(h.x, h.z, 4.8, 0x4ade80, 0xffdf00, 1.5, 2.2, 8);
        this.overlay.spawnDamage(h.x, h.y + 2.8, h.z, h.hp, { label: '✦ 神官緊急復活術!', heal: true });
        return;
      }
      this.wipeReviveTimer = 2.6;
      h.invulnTimer = 3.0;
      this.sound.playBossRoar();
      this.overlay.spawnDamage(h.x, h.y + 2.9, h.z, 0, {
        label: '☠ 全隊倒地滅團！即將返回安全點復活…',
        color: '#fda4af',
      });
      return;
    }
    if (h.state === 'idle' || h.state === 'run') {
      h.state = 'hurt';
      h.actionKey = 'hurt';
      h.stateTimer = 0;
      h.stateDuration = 0.3;
    }
    this.events.onCameraImpulse(0.12, 0);
    this.overlay.spawnDamage(h.x, h.y + 2.3, h.z, reduced, { color: '#fb7185' });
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
    isMagicAttack = false,
    roAttackElement?: RoElementType,
    attackerLevel?: number,
  ): void {
    if (!m.alive) return;
    const h = this.hero;
    const p = this.combatProfile;
    const buffTotals = this.getActiveBuffTotals();

    const { multiplier, isCounter, isResist } = roAttackElement
      ? evaluateRoFullElementDamage(roAttackElement, m.roDef.element.type, m.roDef.element.level, p.elemCounterBonus)
      : evaluateRoElementalDamage(attackElement, m.roDef.element.type, m.roDef.element.level, p.elemCounterBonus);

    const isMagical = isMagicAttack || attackElement === 'fire' || attackElement === 'water' || fromChain;
    const effDef = isMagical ? m.roDef.mdef * (1 - p.ignoreMdefPct) : m.roDef.def * (1 - p.ignoreDefPct);
    const defFactor = computeRoDefenseFactor(effDef, isMagical);
    const sizeMod = p.sizeMod[m.roDef.size] ?? 1.0;

    const partyAtkMult = 1 + this.companions.length * 0.05;
    const isPerfectCounter = !fromChain && this.perfectCounterTimer > 0;
    if (isPerfectCounter) {
      this.perfectCounterTimer = 0;
    }
    const weaponBonus = this.progression.getWeaponBonus(h.classId);
    const critRate = Math.min(0.88, (h.crit + buffTotals.critBonus) / 100);
    const isCrit = isPerfectCounter || (!fromChain && (heavy || Math.random() < critRate));
    const bossSizeBonus = p.affixSet.has('kn_bleed_wound') && m.roDef.size === 'large' ? 1.18 : 1.0;
    const weaponBossMult = m.kind === 'boss' ? 1 + weaponBonus.bossDmgPct : 1.0;
    // Elite & Boss Team Synergy: < 2 living teammates takes 40% penalty; Tank(knight)+Healer(priest) grants +20% break bonus!
    const hasTank = h.classId === 'knight' || this.companions.some((c) => c.classId === 'knight' && !c.downed);
    const hasHealer = h.classId === 'priest' || this.companions.some((c) => c.classId === 'priest' && !c.downed);
    const teamCheck = m.kind === 'boss' || Boolean(m.elite);
    const bossTeamMult = teamCheck
      ? this.companions.filter((c) => !c.downed).length < 2
        ? 0.6
        : hasTank && hasHealer
          ? 1.2
          : 1.0
      : 1.0;
    const effAtkLv = attackerLevel ?? h.level;
    const lvGapMult = this.computeLevelGapDamageDealtMult(effAtkLv, m.roDef.level);
    const underLeveled = m.roDef.level - effAtkLv >= 10;
    const counterBonus = isPerfectCounter ? 1.6 : 1.0;
    const critMult = isCrit ? p.critDmgMult + (p.affixSet.has('ar_pierce_gale') ? 0.25 : 0) : 0.94 + Math.random() * 0.14;
    const finalDmg = Math.max(
      1,
      Math.round(rawDmg * lvGapMult * partyAtkMult * sizeMod * bossSizeBonus * weaponBossMult * bossTeamMult * critMult * counterBonus * multiplier * defFactor),
    );
    m.hp -= finalDmg;
    m.hitFlash = 1.0;
    m.provokedTimer = 12.0;
    m.lastCombatTimer = 3.6;
    if (!fromChain) this.selectedMobId = m.id;

    const kbResist = m.kind === 'boss' ? 0.25 : m.elite ? 0.55 : 1.0;
    m.vx += kx * kbStrength * kbResist;
    m.vz += kz * kbStrength * kbResist;
    if (liftY > 0 && m.kind !== 'boss') {
      m.vy = Math.max(m.vy, liftY * (m.elite ? 0.6 : 1.0));
    }

    h.combo++;
    h.comboExpire = 3.6;

    if (hitstopSec > 0) {
      this.hitstopTimer = Math.max(this.hitstopTimer, hitstopSec);
    }
    const hitWeapon: 'blade' | 'arrow' | 'magic' | 'dagger' | 'holy' =
      h.classId === 'archer'
        ? 'arrow'
        : h.classId === 'mage'
          ? 'magic'
          : h.classId === 'priest'
            ? 'holy'
            : h.classId === 'assassin' || h.classId === 'ninja'
              ? 'dagger'
              : 'blade';
    const hitSp = this.computeSpatialAudio(m.x, m.z);
    this.sound.playHit(heavy || isCounter, isCrit || isCounter, h.combo, hitWeapon, hitSp.pan, hitSp.gain);
    if (heavy || isCounter || isCrit) {
      this.sound.playElementHit(attackElement, hitSp.pan, hitSp.gain);
    }

    const sheet = this.sprites.mobSheets.getSheet(m.mobId);
    const textY = m.y + m.jumpY + sheet.worldHeight * (m.elite ? 1.18 : 1.0) + 0.15;
    this.overlay.spawnDamage(m.x, textY, m.z, finalDmg, {
      crit: isCrit && !underLeveled,
      element: attackElement,
      counter: isCounter && !underLeveled,
      resist: isResist || underLeveled,
      label: underLeveled && !fromChain ? `⚠壓制 ${finalDmg}` : undefined,
    });

    if (isCounter) {
      const meta = ELEMENT_META[attackElement];
      this.emitSparkBurst(m.x, m.y + 1.1, m.z, 10, meta.hex, 0xffffff);
      this.world.addTransientLight(m.x, m.y + 1.2, m.z, 8.5, meta.lightRgb, 0.85);
    }

    // Affix: Frost Shatter (Mage) on chilled targets hit by heavy/skill attack!
    if (m.chillTimer > 0 && heavy && !fromChain && p.affixSet.has('mg_frost_shatter')) {
      m.chillTimer = 0;
      this.rings.push({ x: m.x, z: m.z, r0: 0.4, r1: 4.5, width: 0.65, hex: 0x67e8f9, age: 0, duration: 0.36 });
      this.emitSparkBurst(m.x, m.y + 1.1, m.z, 22, 0x67e8f9, 0xffffff);
      for (const o of this.monsters) {
        if (!o.alive) continue;
        if (Math.hypot(o.x - m.x, o.z - m.z) <= 4.5) {
          this.damageMonster(o, h.matk * 1.45, false, 0, 0, 2.2, 2.0, 0, 'water', true, true, 'water');
        }
      }
      this.overlay.spawnDamage(m.x, textY + 0.6, m.z, 0, { label: '❄ 極寒碎裂!', color: '#a5f3fc' });
    }

    // Affix: Archer Sky Falcon Dive on Crit
    if (isCrit && !fromChain && p.affixSet.has('ar_sky_falcon') && this.falconDiveCd <= 0) {
      this.falconDiveCd = 1.6;
      this.falconStrikes.push({
        x: m.x - 4.5,
        y: m.y + 8.5,
        z: m.z - 2.5,
        tx: m.x,
        tz: m.z,
        age: 0,
        duration: 0.34,
        hit: false,
        dmg: h.atk * 1.75 * (1 + buffTotals.atkPct),
      });
    }

    // Affix: Knight Bleed Wound on Crit
    if (isCrit && !fromChain && p.affixSet.has('kn_bleed_wound') && Math.random() < 0.45) {
      const bleedDmg = Math.max(12, Math.round(h.atk * 0.85));
      m.hp -= bleedDmg;
      this.emitSparkBurst(m.x, m.y + 1.0, m.z, 8, 0xfb7185, 0xfef08a);
      this.overlay.spawnDamage(m.x - 0.3, textY + 0.35, m.z, bleedDmg, { label: `🩸撕裂 ${bleedDmg}`, color: '#fb7185' });
    }

    // Affix: Assassin Blood Dance Cross Slash + 6% HP lifesteal on Crit
    if (isCrit && !fromChain && p.affixSet.has('as_blood_dance') && Math.random() < 0.4) {
      const bloodDmg = Math.max(18, Math.round(h.atk * 1.8 * defFactor));
      m.hp -= bloodDmg;
      const steal = Math.round(h.maxHp * 0.06);
      h.hp = Math.min(h.maxHp, h.hp + steal);
      this.rings.push({ x: m.x, z: m.z, r0: 0.3, r1: 2.6, width: 0.45, hex: 0xf43f5e, age: 0, duration: 0.28 });
      this.overlay.spawnDamage(m.x, textY + 0.55, m.z, bloodDmg, { label: `🩸血刃 ${bloodDmg}`, color: '#fb7185' });
    }

    // Assassin Double Attack Passive follow-up hit
    if (!fromChain && p.doubleAttackChance > 0 && !isMagical && Math.random() < p.doubleAttackChance) {
      const doubleDmg = Math.max(1, Math.round(finalDmg * 0.68));
      m.hp -= doubleDmg;
      this.overlay.spawnDamage(m.x + 0.45, textY + 0.45, m.z, doubleDmg, { element: attackElement });
    }

    // 3D Chain Lightning on Crit (Thunder Arc / Meteor / Punish / Elemental Sage)
    if (
      isCrit &&
      !fromChain &&
      this.chainBoltCd <= 0 &&
      (p.affixSet.has('mg_thunder_arc') ||
        p.affixSet.has('mg_chain_meteor') ||
        p.affixSet.has('pr_divine_punish') ||
        p.activeGemSet?.setDef.id === 'elemental_sage')
    ) {
      this.chainBoltCd = 0.36;
      const maxTargets = p.affixSet.has('mg_thunder_arc') ? 3 : 2;
      const others = this.monsters
        .filter((o) => o.alive && o !== m && Math.hypot(o.x - m.x, o.z - m.z) <= 8.2)
        .sort((a, b) => Math.hypot(a.x - m.x, a.z - m.z) - Math.hypot(b.x - m.x, b.z - m.z))
        .slice(0, maxTargets);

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
          this.damageMonster(nextM, (h.atk + h.matk) * 0.52, false, 0, 0, 0.6, 0.8, 0, 'thunder', true, true, 'wind');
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
      m.respawnTimer = m.kind === 'boss' ? 12.0 : m.elite ? 6.5 : 3.4;

      const killHealRatio =
        (p.affixSet.has('as_blood_dance') ? 0.06 : 0) + (p.activeGemSet?.setDef.id === 'unyielding' ? 0.05 : 0);
      if (killHealRatio > 0) {
        const healAmt = Math.round(h.maxHp * killHealRatio);
        h.hp = Math.min(h.maxHp, h.hp + healAmt);
        this.overlay.spawnDamage(h.x, h.y + 2.4, h.z, healAmt, { heal: true });
      }
      if (p.killSpRestorePct > 0) {
        h.sp = Math.min(h.maxSp, h.sp + Math.round(h.maxSp * p.killSpRestorePct));
      }

      // Death Affix: Knight Ash Explosion!
      if ((m.ashTimer > 0 || h.classId === 'knight') && p.affixSet.has('kn_ash_magnum')) {
        this.rings.push({ x: m.x, z: m.z, r0: 0.5, r1: 4.8, width: 0.72, hex: 0xf97316, age: 0, duration: 0.38 });
        this.emitSparkBurst(m.x, m.y + 1.0, m.z, 26, 0xf97316, 0xfef08a);
        for (const o of this.monsters) {
          if (!o.alive || o === m) continue;
          const d = Math.hypot(o.x - m.x, o.z - m.z);
          if (d <= 4.8) {
            this.damageMonster(o, h.atk * 1.35, true, (o.x - m.x) / (d || 1), (o.z - m.z) / (d || 1), 3.6, 2.5, 0, 'fire', true, false, 'fire');
          }
        }
      }

      // Death Affix: Assassin Plague Burst!
      if ((m.poisonTimer > 0 || h.classId === 'assassin') && p.affixSet.has('as_plague_burst')) {
        this.rings.push({ x: m.x, z: m.z, r0: 0.5, r1: 4.6, width: 0.65, hex: 0xc084fc, age: 0, duration: 0.38 });
        this.emitSparkBurst(m.x, m.y + 1.0, m.z, 24, 0xc084fc, 0x4ade80);
        for (const o of this.monsters) {
          if (!o.alive || o === m) continue;
          if (Math.hypot(o.x - m.x, o.z - m.z) <= 4.6) {
            o.poisonTimer = Math.max(o.poisonTimer, 6.0);
            this.damageMonster(o, h.atk * 1.2, false, 0, 0, 1.5, 1.0, 0, 'thunder', true, false, 'poison');
          }
        }
      }

      const rewardMult = 1.0;
      const rawBaseExp = m.roDef.baseExp;
      const rawJobExp = m.roDef.jobExp;
      const rawGold = m.kind === 'boss' ? 320 : m.elite ? 68 : 16 + Math.round(m.roDef.level * 0.9);
      this.progression.addGold(Math.round(rawGold * rewardMult));
      const { firstCodexKill } = this.progression.recordMonsterKill(
        this.world.zoneId,
        m.kind === 'boss',
        m.mobId,
      );
      if (firstCodexKill) {
        this.overlay.spawnDamage(m.x, m.y + 3.25, m.z, 0, {
          label: `📖 圖鑑點亮 · ${m.roDef.name}!`,
          color: '#a5f3fc',
        });
      }

      if (
        this.world.zoneId === 'southwind' &&
        m.elite &&
        (m.name.includes('遺跡') || Math.hypot(m.spawnX - (-38), m.spawnZ - (-16.5)) < 18)
      ) {
        this.progression.recordChapter1EliteKill();
        this.overlay.spawnDamage(m.x, m.y + 3.6, m.z, 0, {
          label: '⚔️ 遺跡守衛擊破! (聖殿之路已開)',
          color: '#fde047',
        });
      }
      if (m.kind === 'boss') {
        this.slowMoTimer = Math.max(this.slowMoTimer, 0.65);
        this.events.onCameraImpulse(0.85, 1.8);
        this.sound.playBossKillFanfare();
        this.overlay.flashScreen('#fde047', 0.42, 0.65);
        this.lootBeams.push({ x: m.x, y: m.y, z: m.z, hex: 0xfacc15, age: 0, duration: 5.5, width: 0.92 });
        if (this.world.zoneId === 'southwind') {
          this.progression.recordChapter1BossKill();
          this.overlay.spawnDamage(m.x, m.y + 3.85, m.z, 0, {
            label: '✦ 聖殿 Boss 淨化! 回營地找艾莉領獎',
            color: '#5eead4',
          });
        } else {
          this.overlay.spawnDamage(m.x, m.y + 3.85, m.z, 0, {
            label: `👑 MVP 擊破 · ${m.name}!`,
            color: '#fde047',
          });
        }
      } else {
        const killSp = this.computeSpatialAudio(m.x, m.z);
        this.sound.playKill(false, killSp.pan, killSp.gain);
      }

      this.grantExp(Math.round(rawBaseExp * rewardMult), Math.round(rawJobExp * rewardMult));

      // Significantly nerfed rare drop rates (no testMode inflation; players purchase consumables at portal sanctuaries)
      let droppedCard = false;
      let matPopShown = false;
      for (const drop of m.roDef.drops) {
        const isCardDrop = drop.isCard || drop.kind === 'card';
        const effRate = isCardDrop
          ? m.kind === 'boss'
            ? 0.045
            : m.elite
              ? 0.008
              : 0.0012
          : drop.kind === 'core'
            ? m.kind === 'boss'
              ? 0.22
              : 0.015
            : Math.min(0.28, drop.rate * 0.45);
        if (Math.random() < effRate) {
          if (isCardDrop) {
            droppedCard = true;
            this.progression.addStarCores(1);
            const isNewCard = this.progression.recordCardDrop(drop.name, m.mobId);
            this.lootBeams.push({ x: m.x, y: m.y, z: m.z, hex: 0xc084fc, age: 0, duration: 5.0, width: 0.56 });
            this.overlay.spawnDamage(m.x, m.y + 2.95, m.z, 0, {
              label: isNewCard ? `🃏 新卡片! ${drop.name} (+1★)` : `🃏 ${drop.name}! (+1★)`,
              color: '#fde047',
            });
          } else if (drop.kind === 'core') {
            this.progression.addStarCores(1);
            this.lootBeams.push({ x: m.x, y: m.y, z: m.z, hex: 0xfde047, age: 0, duration: 4.0, width: 0.44 });
            this.overlay.spawnDamage(m.x, m.y + 2.75, m.z, 0, {
              label: `💎 掉落 · ${drop.name}`,
              color: '#fde047',
            });
          } else if (drop.kind === 'potion_hp') {
            this.progression.addPotionDrop('hp', 1);
            if (!matPopShown && m.kind !== 'boss') {
              matPopShown = true;
              this.overlay.spawnDamage(m.x, m.y + 2.35, m.z, 0, { label: `❤️ +1 ${drop.name}`, color: '#fda4af' });
            }
          } else if (drop.kind === 'potion_sp') {
            this.progression.addPotionDrop('sp', 1);
            if (!matPopShown && m.kind !== 'boss') {
              matPopShown = true;
              this.overlay.spawnDamage(m.x, m.y + 2.35, m.z, 0, { label: `💙 +1 ${drop.name}`, color: '#7dd3fc' });
            }
          } else if (drop.kind === 'potion_awake') {
            this.progression.addPotionDrop('awake', 1);
            if (!matPopShown && m.kind !== 'boss') {
              matPopShown = true;
              this.overlay.spawnDamage(m.x, m.y + 2.35, m.z, 0, { label: `⚡ +1 ${drop.name}`, color: '#fde047' });
            }
          } else {
            this.progression.addMaterial(drop.name, 1);
            if (!matPopShown && m.kind !== 'boss') {
              matPopShown = true;
              this.overlay.spawnDamage(m.x, m.y + 2.35, m.z, 0, {
                label: `🎒 ${drop.name}`,
                color: '#bae6fd',
              });
            }
          }
        }
      }

      if (!droppedCard && m.elite && Math.random() < 0.08) {
        this.progression.addStarCores(1);
        this.overlay.spawnDamage(m.x, m.y + 2.8, m.z, 0, { label: '菁英稀有掉落 +1★星核!', color: '#fde047' });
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
        this.progression.addStarCores(2);
        this.pillars.push({ x: m.x, y: m.y, z: m.z, height: 14, radius: 1.9, hex: 0xffdf78, age: 0, duration: 0.95 });
        this.spawnMagicCircle(m.x, m.z, 8.6, 0xffdf00, 0x00e5ff, 2.5, 1.8, 12);
        this.overlay.spawnDamage(m.x, m.y + 4.5, m.z, 0, {
          label: `MVP 討伐! ${m.roDef.name} (+2★ / +320G)`,
          color: '#fde047',
        });
      }
    }
  }

  private grantExp(baseExp: number, jobExp = 0): void {
    const h = this.hero;
    const s = this.progression.state;
    const diffExp = DIFFICULTY_META[s.difficulty].expMult;
    const partyExp = 1 + this.companions.length * 0.05;
    const expScale = (s.testMode ? 10 : 1) * diffExp * partyExp;
    const gainedBase = Math.max(1, Math.round(baseExp * expScale));
    const gainedJob = Math.max(0, Math.round(jobExp * expScale));
    h.exp += gainedBase;
    s.jobExp += gainedJob;
    this.overlay.note('經驗', `Base +${gainedBase}${gainedJob > 0 ? ` / Job +${gainedJob}` : ''}`);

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
    this.syncStatsFromStore(levelsGained > 0);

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
      classId: h.classId,
      action,
      frameIdx: this.currentHeroFrame,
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

    const keyDir = this.world.env.uKeyDir.value;
    const shLen = Math.hypot(keyDir.x, keyDir.z) || 1;
    const shDirX = -keyDir.x / shLen;
    const shDirZ = -keyDir.z / shLen;
    const shYaw = Math.atan2(shDirX, shDirZ);

    const putShadow = (sx: number, sy: number, sz: number, jumpY: number, rad: number, alpha = 1) => {
      if (shadowCount >= 160) return;
      const shrink = Math.max(0.32, 1 - jumpY * 0.14);
      // 1) Crisp tight foot contact AO directly under boots
      d.position.set(sx, sy + 0.032, sz);
      d.rotation.set(0, 0, 0);
      d.scale.set(rad * 0.92 * shrink, 1, rad * 0.62 * shrink * alpha);
      d.updateMatrix();
      this.shadowMesh.setMatrixAt(shadowCount++, d.matrix);
      // 2) Elongated directional sun-projected cast shadow
      if (shadowCount < 160 && rad >= 1.1) {
        const stretch = rad * 1.48 * shrink;
        const off = stretch * 0.42 + jumpY * 0.35;
        d.position.set(sx + shDirX * off, sy + 0.026, sz + shDirZ * off);
        d.rotation.set(0, shYaw, 0);
        d.scale.set(rad * 0.68 * shrink, 1, stretch * alpha);
        d.updateMatrix();
        this.shadowMesh.setMatrixAt(shadowCount++, d.matrix);
      }
    };

    // 1. Hero Animated 6-Action Sprite Sheet Playback
    const h = this.hero;
    const heroSheet = this.sprites.heroes.getActionSheet(h.classId, h.actionKey);
    if (this.heroBody.mat.uniforms.uActorMap.value !== heroSheet.texture) {
      this.heroBody.mat.uniforms.uActorMap.value = heroSheet.texture;
    }
    this.heroBody.mat.uniforms.uSheetFrames.value = heroSheet.frames;
    const heroAppear = computeAppearanceShaderParams(this.progression.getAppearance(h.classId));
    this.heroBody.mat.uniforms.uHasAppear.value = 1;
    this.heroBody.mat.uniforms.uSkinMul.value.set(heroAppear.skinMul[0], heroAppear.skinMul[1], heroAppear.skinMul[2]);
    this.heroBody.mat.uniforms.uHairTint.value.set(heroAppear.hairTint[0], heroAppear.hairTint[1], heroAppear.hairTint[2]);
    this.heroBody.mat.uniforms.uRimTint.value.set(heroAppear.rimTint[0], heroAppear.rimTint[1], heroAppear.rimTint[2]);

    let heroFrame = 0;
    const isHeroRunning = h.state === 'run' || h.actionKey === 'move';
    if (heroSheet.frames > 1) {
      if (heroSheet.loop) {
        const rateMult = h.state === 'dodge' ? 1.35 : isHeroRunning ? 0.96 : 0.72;
        heroFrame = Math.floor((this.elapsed * heroSheet.fps * rateMult) % heroSheet.frames);
      } else {
        const prog = h.stateDuration > 0 ? Math.min(0.999, h.stateTimer / h.stateDuration) : 0;
        heroFrame = Math.floor(prog * heroSheet.frames);
      }
    }
    this.currentHeroFrame = heroFrame;

    // Grounded, realistic 2.5D motion (no jelly squash/stretch, no cardboard rocking!)
    let hBobY = 0;
    let hLungeX = 0;
    let hLungeZ = 0;
    let hDynSX = 1;
    let hDynSY = 1;
    if (isHeroRunning && h.state !== 'dodge') {
      // Subtle natural vertical passing lift synced directly to the 4-phase hand-drawn frames (1 & 3 are passing!)
      hBobY = heroFrame === 1 || heroFrame === 3 ? 0.032 : 0.0;
      if (heroFrame !== this.lastHeroRunFrame) {
        this.lastHeroRunFrame = heroFrame;
        if (heroFrame === 0 || heroFrame === 2) {
          this.sound.playFootstep(true);
          this.world.glows.put(h.x - h.dirX * 0.35, h.y + 0.14, h.z - h.dirZ * 0.35, 0.32, 0xd8c8a8, 0.34, 0, 1);
        }
      }
    } else {
      this.lastHeroRunFrame = -1;
      if (h.state === 'idle') {
        // Whisper-light chest breath only (secondary cape/hair sway comes smoothly from ActorShader!)
        hDynSY = 1 + Math.sin(this.elapsed * 2.15) * 0.007;
      } else if (h.state === 'attack' || h.state.startsWith('skill')) {
        const prog = h.stateDuration > 0 ? Math.min(1, h.stateTimer / h.stateDuration) : 0;
        const stepEnv = Math.sin(prog * Math.PI);
        const reach = h.state === 'skill4' ? 0.28 : h.state.startsWith('skill') ? 0.22 : 0.16;
        hLungeX = h.dirX * reach * stepEnv;
        hLungeZ = h.dirZ * reach * stepEnv;
        hBobY = h.state === 'skill4' ? stepEnv * 0.22 : 0;
      } else if (h.state === 'hurt') {
        const prog = h.stateDuration > 0 ? Math.min(1, h.stateTimer / h.stateDuration) : 0;
        hLungeX = -h.dirX * 0.18 * (1 - prog);
        hLungeZ = -h.dirZ * 0.18 * (1 - prog);
      }
    }

    const heroVisible = !(h.state === 'skill3' && h.stateTimer < h.stateDuration * 0.7);
    if (heroVisible) {
      this.euler.set(tiltBack, camYaw, h.rollZ, 'YXZ');
      d.quaternion.setFromEuler(this.euler);
      d.position.set(h.x + hLungeX, h.y + h.jumpY + hBobY + groundSeatOffset, h.z + hLungeZ);
      d.scale.set(
        heroSheet.worldWidth * HERO_WORLD_SCALE * h.squashX * hDynSX,
        heroSheet.worldHeight * HERO_WORLD_SCALE * h.squashY * hDynSY,
        1,
      );
      d.updateMatrix();
      this.heroBody.mesh.setMatrixAt(0, d.matrix);
      this.heroBody.dataAttr.setXYZW(
        0,
        heroSheet.naturalFacing * h.facing,
        h.hitFlash,
        1.0,
        h.state.startsWith('skill') ? 0.35 : 0,
      );
      this.heroBody.tintAttr.setXYZ(0, 1, 1, 1);
      this.heroBody.frameAttr.setX(0, heroFrame);
      this.heroBody.mesh.count = 1;
      this.heroBody.mesh.visible = true;
      this.heroBody.mesh.instanceMatrix.needsUpdate = true;
      this.heroBody.dataAttr.needsUpdate = true;
      this.heroBody.tintAttr.needsUpdate = true;
      this.heroBody.frameAttr.needsUpdate = true;
      putShadow(h.x + hLungeX, h.y, h.z + hLungeZ, h.jumpY + hBobY, 1.42);
    } else {
      this.heroBody.mesh.count = 0;
      this.heroBody.mesh.visible = false;
    }

    // 2. Ghosts & Clones (using active Hero Class sprite sheet frames!)
    let ghostCount = 0;
    if (this.ghosts.length > 0) {
      const latest = this.ghosts[this.ghosts.length - 1];
      const ghostSheet = this.sprites.heroes.getActionSheet(latest.classId, latest.action);
      if (this.heroGhosts.mat.uniforms.uActorMap.value !== ghostSheet.texture) {
        this.heroGhosts.mat.uniforms.uActorMap.value = ghostSheet.texture;
      }
      this.heroGhosts.mat.uniforms.uSheetFrames.value = ghostSheet.frames;
      for (const g of this.ghosts) {
        if (ghostCount >= 16) break;
        const a = 1 - g.age / g.duration;
        this.euler.set(tiltBack, camYaw, g.rollZ, 'YXZ');
        d.quaternion.setFromEuler(this.euler);
        d.position.set(g.x, g.y + groundSeatOffset, g.z);
        d.scale.set(
          ghostSheet.worldWidth * HERO_WORLD_SCALE * g.scaleX,
          ghostSheet.worldHeight * HERO_WORLD_SCALE * g.scaleY,
          1,
        );
        d.updateMatrix();
        this.heroGhosts.mesh.setMatrixAt(ghostCount, d.matrix);
        this.heroGhosts.dataAttr.setXYZW(ghostCount, ghostSheet.naturalFacing * g.facing, 0, a * 0.72, 0.9);
        this.heroGhosts.tintAttr.setXYZ(ghostCount, g.tint[0], g.tint[1], g.tint[2]);
        this.heroGhosts.frameAttr.setX(ghostCount, Math.min(ghostSheet.frames - 1, g.frameIdx));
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

    // 2B. AI Party Companions (0..3)
    for (let i = 0; i < 3; i++) {
      const batch = this.companionBatches[i];
      const ally = this.companions[i];
      if (!ally || Math.hypot(ally.x - h.x, ally.z - h.z) > 68) {
        batch.mesh.count = 0;
        batch.mesh.visible = false;
        continue;
      }
      const allySheet = this.sprites.heroes.getActionSheet(ally.classId, ally.action);
      if (batch.mat.uniforms.uActorMap.value !== allySheet.texture) {
        batch.mat.uniforms.uActorMap.value = allySheet.texture;
      }
      batch.mat.uniforms.uSheetFrames.value = allySheet.frames;
      const allyAppear = computeAppearanceShaderParams(this.progression.getAppearance(ally.classId));
      batch.mat.uniforms.uHasAppear.value = 1;
      batch.mat.uniforms.uSkinMul.value.set(allyAppear.skinMul[0], allyAppear.skinMul[1], allyAppear.skinMul[2]);
      batch.mat.uniforms.uHairTint.value.set(allyAppear.hairTint[0], allyAppear.hairTint[1], allyAppear.hairTint[2]);
      batch.mat.uniforms.uRimTint.value.set(allyAppear.rimTint[0], allyAppear.rimTint[1], allyAppear.rimTint[2]);
      let aFrame = 0;
      const isAllyRun = ally.action === 'move' && !ally.downed;
      if (allySheet.frames > 1) {
        if (allySheet.loop) {
          aFrame = Math.floor((this.elapsed * allySheet.fps * (isAllyRun ? 0.94 : 0.72) + i) % allySheet.frames);
        } else {
          const prog = ally.actionDuration > 0 ? Math.min(0.999, 1 - ally.actionTimer / ally.actionDuration) : 0;
          aFrame = Math.floor(Math.max(0, prog) * allySheet.frames);
        }
      }
      let aBobY = 0;
      let aLungeX = 0;
      let aLungeZ = 0;
      let aSY = 1;
      if (!ally.downed) {
        if (isAllyRun) {
          aBobY = aFrame === 1 || aFrame === 3 ? 0.028 : 0.0;
        } else if (ally.action === 'attack' || ally.action === 'skill') {
          const prog = ally.actionDuration > 0 ? Math.min(1, 1 - ally.actionTimer / ally.actionDuration) : 0;
          const stepEnv = Math.sin(prog * Math.PI);
          aLungeX = ally.dirX * (ally.action === 'skill' ? 0.18 : 0.12) * stepEnv;
          aLungeZ = ally.dirZ * (ally.action === 'skill' ? 0.18 : 0.12) * stepEnv;
        } else {
          aSY = 1 + Math.sin(this.elapsed * 2.1 + i * 1.4) * 0.007;
        }
      }
      this.euler.set(tiltBack, camYaw, ally.downed ? -0.35 : 0, 'YXZ');
      d.quaternion.setFromEuler(this.euler);
      const downDrop = ally.downed ? -0.22 : 0;
      d.position.set(ally.x + aLungeX, ally.y + ally.jumpY + aBobY + groundSeatOffset + downDrop, ally.z + aLungeZ);
      d.scale.set(
        allySheet.worldWidth * ALLY_WORLD_SCALE,
        allySheet.worldHeight * ALLY_WORLD_SCALE * (ally.downed ? 0.76 : 1.0) * aSY,
        1,
      );
      d.updateMatrix();
      batch.mesh.setMatrixAt(0, d.matrix);
      batch.dataAttr.setXYZW(
        0,
        allySheet.naturalFacing * ally.facing,
        0,
        ally.downed ? 0.62 : 1.0,
        ally.action === 'skill' && !ally.downed ? 0.3 : 0,
      );
      if (ally.downed) {
        batch.tintAttr.setXYZ(0, 0.45, 0.48, 0.54);
      } else {
        batch.tintAttr.setXYZ(0, 1, 1, 1);
      }
      batch.frameAttr.setX(0, aFrame);
      batch.mesh.count = 1;
      batch.mesh.visible = true;
      batch.mesh.instanceMatrix.needsUpdate = true;
      batch.dataAttr.needsUpdate = true;
      batch.tintAttr.needsUpdate = true;
      batch.frameAttr.needsUpdate = true;
      putShadow(ally.x + aLungeX, ally.y, ally.z + aLungeZ, ally.jumpY + aBobY, ally.downed ? 1.02 : 1.32);
    }

    // 2C. Camp & Portal Sanctuary NPCs (0..6, distance-culled > 48m)
    for (let i = 0; i < this.npcBatches.length; i++) {
      const batch = this.npcBatches[i];
      const npc = this.npcs[i];
      if (!npc || Math.hypot(npc.x - h.x, npc.z - h.z) > 48) {
        batch.mesh.count = 0;
        batch.mesh.visible = false;
        continue;
      }
      const npcSheet = this.sprites.heroes.getActionSheet(npc.classId, 'idle');
      if (batch.mat.uniforms.uActorMap.value !== npcSheet.texture) {
        batch.mat.uniforms.uActorMap.value = npcSheet.texture;
      }
      batch.mat.uniforms.uSheetFrames.value = npcSheet.frames;
      const nFrame =
        npcSheet.frames > 1 ? Math.floor((this.elapsed * npcSheet.fps * 0.65 + i * 2) % npcSheet.frames) : 0;
      const breathe = Math.sin(this.elapsed * 2.2 + i) * 0.01;
      const faceHero = npc.x <= h.x ? 1 : -1;
      this.euler.set(tiltBack, camYaw, 0, 'YXZ');
      d.quaternion.setFromEuler(this.euler);
      d.position.set(npc.x, npc.y + groundSeatOffset, npc.z);
      d.scale.set(
        npcSheet.worldWidth * NPC_WORLD_SCALE,
        npcSheet.worldHeight * NPC_WORLD_SCALE * (1 + breathe),
        1,
      );
      d.updateMatrix();
      batch.mesh.setMatrixAt(0, d.matrix);
      batch.dataAttr.setXYZW(0, npcSheet.naturalFacing * faceHero, 0, 1.0, npc.id === 'merchant' ? 0.24 : npc.id === 'recruiter' ? 0.14 : 0.16);
      batch.mat.uniforms.uPaletteRemap.value = npc.id === 'recruiter' ? 1 : 0;
      if (npc.id === 'merchant') {
        batch.tintAttr.setXYZ(0, 1.08, 1.04, 0.88);
      } else if (npc.id === 'recruiter') {
        batch.tintAttr.setXYZ(0, 1.06, 0.98, 0.92);
      } else {
        batch.tintAttr.setXYZ(0, 1.02, 1.06, 0.98);
      }
      batch.frameAttr.setX(0, nFrame);
      batch.mesh.count = 1;
      batch.mesh.visible = true;
      batch.mesh.instanceMatrix.needsUpdate = true;
      batch.dataAttr.needsUpdate = true;
      batch.tintAttr.needsUpdate = true;
      batch.frameAttr.needsUpdate = true;
      putShadow(npc.x, npc.y, npc.z, 0, 1.32);
    }

    // 3. RO Animated Sprite Sheet Monsters & Regional MVP Bosses (<= 7 species slots active -> < 35 DC!)
    const slotByMobId = new Map<number, number>();
    const slotCounts = new Array<number>(MAX_SPECIES_SLOTS).fill(0);
    let nextSlotIdx = 0;

    for (const m of this.monsters) {
      if (!m.alive) continue;
      if (m.kind !== 'boss' && Math.hypot(m.x - h.x, m.z - h.z) > 66) continue;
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
      const eliteScale = m.elite && m.kind !== 'boss' ? ELITE_WORLD_SCALE : 1.0;

      // Advance looping GIF sprite sheet frame according to calmer combat cadence
      const animRate = (m.chasing ? 0.9 : 0.72) * (m.chillTimer > 0 ? 0.6 : 1.0);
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

      if (m.chillTimer > 0) {
        batch.tintAttr.setXYZ(instIdx, 0.74, 0.95, 1.18);
      } else if (m.poisonTimer > 0) {
        batch.tintAttr.setXYZ(instIdx, 0.98, 0.78, 1.18);
      } else if (m.ashTimer > 0) {
        batch.tintAttr.setXYZ(instIdx, 1.18, 0.86, 0.74);
      } else if (m.kind === 'boss' && m.phase2) {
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
      if (Math.hypot(ch.x - h.x, ch.z - h.z) > 64) continue;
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

    // 5. Breakable 3D Wooden Supply Crates
    let crateCount = 0;
    for (const cr of this.crates) {
      if (!cr.alive || crateCount >= 12) continue;
      if (Math.hypot(cr.x - h.x, cr.z - h.z) > 60) continue;
      d.position.set(cr.x, cr.y + 0.02, cr.z);
      d.rotation.set(0, cr.rotY, 0);
      d.scale.setScalar(1.0);
      d.updateMatrix();
      this.crateMesh.setMatrixAt(crateCount++, d.matrix);
      putShadow(cr.x, cr.y, cr.z, 0, 1.15);
    }
    this.crateMesh.count = crateCount;
    this.crateMesh.visible = crateCount > 0;
    if (crateCount > 0) {
      this.crateMesh.instanceMatrix.needsUpdate = true;
    }

    // 6. Unbalanced Elemental Puzzle Crystals (Chapter 1 NW Ruins)
    let crystalCount = 0;
    for (const cry of this.puzzleCrystals) {
      if (crystalCount >= 3) break;
      if (Math.hypot(cry.x - h.x, cry.z - h.z) > 64) continue;
      const hover = cry.activated ? 0.28 + Math.sin(this.elapsed * 3.8 + cry.idx) * 0.1 : Math.sin(this.elapsed * 2.2 + cry.idx) * 0.05;
      const sc = cry.activated ? 1.16 : 0.96;
      d.position.set(cry.x, cry.y + 0.12 + Math.max(0, hover), cry.z);
      d.rotation.set(0, this.elapsed * (cry.activated ? 1.4 : 0.45) + cry.idx, 0);
      d.scale.setScalar(sc);
      d.updateMatrix();
      this.puzzleCrystalMesh.setMatrixAt(crystalCount++, d.matrix);
      putShadow(cry.x, cry.y, cry.z, 0, 1.35 * sc);
    }
    this.puzzleCrystalMesh.count = crystalCount;
    this.puzzleCrystalMesh.visible = crystalCount > 0;
    if (crystalCount > 0) {
      this.puzzleCrystalMesh.instanceMatrix.needsUpdate = true;
    }

    this.shadowMesh.count = shadowCount;
    this.shadowMesh.instanceMatrix.needsUpdate = true;
  }

  private renderVfxStreams(dt: number, camYaw: number, realCamPos?: THREE.Vector3): void {
    const camPos = realCamPos ?? this.posVec.set(0, 12, 22);
    void camYaw;
    const cfg = ZONE_CONFIGS[this.world.zoneId];

    // 0-LOOT. Rising 3D Loot Beam Pillars (Boss kills, Cards, Star Cores, Phase-2 Awakening)
    for (let i = this.lootBeams.length - 1; i >= 0; i--) {
      const lb = this.lootBeams[i];
      lb.age += dt;
      if (lb.age >= lb.duration) {
        this.lootBeams.splice(i, 1);
        continue;
      }
      const k = lb.age / lb.duration;
      const envA = k < 0.08 ? k / 0.08 : Math.max(0, 1 - Math.pow((k - 0.08) / 0.92, 1.4));
      const beamH = 12.5 + Math.sin(this.elapsed * 4 + i) * 0.8;
      this.addStream.beam3D(
        [lb.x, lb.y + 0.1, lb.z],
        [lb.x, lb.y + beamH, lb.z],
        lb.width * (0.85 + envA * 0.35),
        lb.width * 0.22,
        camPos,
        lb.hex,
        envA * 0.9,
        0xffffff,
        envA * 0.12,
      );
      this.addStream.roleAura3D(
        lb.x,
        lb.z,
        1.15 + Math.sin(this.elapsed * 5 + i) * 0.14,
        lb.hex,
        0xffffff,
        this.elapsed * 1.4 + i,
        envA * 0.88,
        'chest',
        0.11,
      );
      this.world.glows.put(lb.x, lb.y + 0.9, lb.z, 2.2 * envA, lb.hex, envA * 0.55, 1, 1);
    }

    // 0A. 3D Glowing Warp Portals + Biome Safe Sanctuary Sacred Seals (0 extra draw calls!)
    const sanctMeta = getBiomeMerchantMeta(cfg.biome);
    for (const portal of cfg.portals) {
      const py = getWalkableHeight(portal.x, portal.z);
      this.addStream.magicCircle3D(
        portal.x,
        portal.z,
        5.8,
        sanctMeta.ringHex,
        0xffdf00,
        0.58,
        this.elapsed * 0.36,
        0.075,
        8,
      );
      this.addStream.roleAura3D(portal.x, portal.z, 1.66, portal.colorHex, 0xffffff, this.elapsed * 1.2, 0.94, 'portal', 0.15);
      this.addStream.helix3D(
        [portal.x, py + 0.2, portal.z],
        [portal.x, py + 2.8, portal.z],
        1.32,
        0.58,
        1.6,
        0.13,
        camPos,
        portal.colorHex,
        0.78,
        this.elapsed * 3.5,
        18,
      );
      this.world.glows.put(portal.x, py + 1.2, portal.z, 2.5, portal.colorHex, 0.42, 1, 0);
    }

    // 0A-2. Active Dharma / Arcane Geometric Floor Circles (Skills, Blessings, Warps, Boss Phase 2)
    for (let i = this.magicCircles.length - 1; i >= 0; i--) {
      const mc = this.magicCircles[i];
      mc.age += dt;
      if (mc.age >= mc.duration) {
        this.magicCircles.splice(i, 1);
        continue;
      }
      const k = mc.age / mc.duration;
      const expand = k < 0.14 ? 0.55 + (k / 0.14) * 0.45 : 1.0 + (k - 0.14) * 0.12;
      const alpha = k < 0.12 ? (k / 0.12) * 0.96 : Math.max(0, 1 - Math.pow((k - 0.12) / 0.88, 1.5)) * 0.96;
      this.addStream.magicCircle3D(
        mc.x,
        mc.z,
        mc.radius * expand,
        mc.outerHex,
        mc.innerHex,
        alpha,
        mc.age * mc.spinSpeed,
        0.095,
        mc.starPoints,
      );
    }

    // 0B. 3D Golden Chest Sparkle Halos
    for (const ch of this.chests) {
      if (ch.opened) continue;
      this.addStream.roleAura3D(
        ch.x,
        ch.z,
        1.05 + Math.sin(this.elapsed * 3.5 + ch.phase) * 0.08,
        0xfde047,
        0xffffff,
        this.elapsed * 0.9 + ch.phase,
        0.82,
        'chest',
        0.09,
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

    // 0B-2. Subtle Runic Safe Camp Boundary Arcs, Unbalanced Elemental Crystals & Camp NPCs
    if (
      cfg.safeCampCenter &&
      Math.hypot(this.hero.x - cfg.safeCampCenter.x, this.hero.z - cfg.safeCampCenter.z) <= 34
    ) {
      const segs = 12;
      const arcSpan = (Math.PI * 2) / segs * 0.58;
      for (let i = 0; i < segs; i++) {
        this.addStream.groundRing3D(
          cfg.safeCampCenter.x,
          cfg.safeCampCenter.z,
          cfg.safeCampCenter.radius,
          0.2,
          0x6ee7b7,
          0.24 + 0.06 * Math.sin(this.elapsed * 1.8 + i * 0.5),
          0.07,
          (i / segs) * Math.PI * 2 + this.elapsed * 0.03,
          arcSpan,
          6,
        );
      }
    }
    for (const cr of this.puzzleCrystals) {
      if (Math.hypot(cr.x - this.hero.x, cr.z - this.hero.z) > 48) continue;
      if (cr.activated) {
        this.addStream.roleAura3D(cr.x, cr.z, 1.55, 0x5eead4, 0xffffff, this.elapsed * 0.8 + cr.idx, 0.88, 'crystal', 0.1);
        this.addStream.helix3D(
          [cr.x, cr.y + 0.2, cr.z],
          [cr.x, cr.y + 4.8, cr.z],
          0.55,
          0.2,
          2.0,
          0.16,
          camPos,
          0x5eead4,
          0.72,
          this.elapsed * 4.2 + cr.idx,
          18,
        );
        this.world.glows.put(cr.x, cr.y + 1.4, cr.z, 2.0, 0x5eead4, 0.42, 1, 0);
      } else {
        const pulse = 0.72 + Math.sin(this.elapsed * 3.4 + cr.idx) * 0.16;
        this.addStream.roleAura3D(cr.x, cr.z, 1.42, 0xfbbf24, 0xfef08a, -this.elapsed * 0.65 + cr.idx, pulse, 'crystal', 0.1);
        this.world.glows.put(cr.x, cr.y + 1.25, cr.z, 1.65, 0xfbbf24, 0.45, 1, 0);
      }
    }
    for (const npc of this.npcs) {
      if (Math.hypot(npc.x - this.hero.x, npc.z - this.hero.z) > 42) continue;
      this.addStream.roleAura3D(
        npc.x,
        npc.z,
        1.12,
        npc.id === 'ellie' ? 0xfde047 : 0x5eead4,
        0xffffff,
        this.elapsed * 0.45,
        0.68,
        'npc',
        0.065,
      );
    }

    // 0C. Elite Monster Element-Matched Sunburst Crown
    for (const m of this.monsters) {
      if (!m.alive || !m.elite) continue;
      const eVis = BOSS_ELEM_VFX[m.roDef.element.type];
      this.addStream.roleAura3D(m.x, m.z, 1.38, eVis.hex, 0xfde047, this.elapsed * 1.15 + m.animSeed, 0.84, 'elite', 0.08);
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
      this.addStream.elementalSigil3D(t.x, t.z, 1.5, 'wind', 0x5eead4, 0xd9f99d, alpha, 1, this.elapsed * 2.2, 0.1);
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

    // 2D. Tech Star-4: Lingering Elemental Astral Sigil Field!
    for (const f of this.astralFields) {
      const fade = Math.min(1, f.timer / 0.7) * 0.86;
      const fElem = f.roElem ?? 'ghost';
      const fVis = BOSS_ELEM_VFX[fElem];
      this.addStream.elementalSigil3D(
        f.x,
        f.z,
        f.radius,
        fElem,
        fVis.hex,
        fVis.coreHex,
        fade,
        Math.min(1, f.timer / (f.maxTimer || 4.0)),
        this.elapsed * 1.15,
        0.11,
      );
    }

    // 2E. Tech Wind-4: 5-Clone Star Pentagram Ground Array during Skill 3!
    for (const s of this.cloneStages) {
      if (s.cloneCount >= 5) {
        this.addStream.magicCircle3D(s.cx, s.cz, 3.25, 0xe879f9, 0x67f2ff, 0.84, this.elapsed * 1.4, 0.12, 5);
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
      const vVis = BOSS_ELEM_VFX[v.roElem ?? 'water'];
      this.addStream.elementalSigil3D(
        v.cx,
        v.cz,
        7.0 * sm * (0.45 + 0.55 * p),
        v.roElem ?? 'wind',
        vVis.hex,
        0x67f2ff,
        0.88,
        p,
        this.elapsed * 2.2,
        0.13,
      );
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
          vVis.hex,
          0.74,
          28,
        );
      }
    }

    // 5. Boss Phase 2 Element-Matched Aura Sigil + Energy Arcs
    for (const m of this.monsters) {
      if (!m.alive || m.kind !== 'boss' || !m.phase2) continue;
      const bElem = m.roDef.element.type;
      const bVis = BOSS_ELEM_VFX[bElem];
      this.addStream.elementalSigil3D(
        m.x,
        m.z,
        4.9,
        bElem,
        bVis.hex,
        bVis.coreHex,
        0.78,
        0.62 + 0.2 * Math.sin(this.elapsed * 4.5),
        -this.elapsed * 0.95,
        0.085,
      );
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
        const hex = arc % 2 === 0 ? bVis.hex : bVis.coreHex;
        this.addStream.beam3D(p0, pMid, 0.24, 0.18, camPos, hex, 0.85, 0xffffff, 0.75);
        this.addStream.beam3D(pMid, p1, 0.18, 0.12, camPos, 0xffffff, 0.75, hex, 0.5);
      }
    }

    // 6. Ornate Terrain-Conforming Shockwave Bursts (no plain expanding hoops!)
    for (const r of this.rings) {
      const k = r.age / r.duration;
      const rad = r.r0 + (r.r1 - r.r0) * (1 - Math.pow(1 - k, 2.5));
      this.addStream.shockwaveBurst3D(
        r.x,
        r.z,
        rad,
        r.width * (1 - k * 0.45),
        r.hex,
        (1 - k) * 0.92,
        k * 1.8,
        0.11,
      );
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

    // 7B. Clean Segmented Role Emblems (Hero Compass Crest & 3 AI Companion Triad Wings)
    const heroRingHex = this.perfectCounterTimer > 0 ? 0xf5e6c8 : RO_CLASS_VFX[this.hero.classId].primary;
    this.addStream.roleAura3D(
      this.hero.x,
      this.hero.z,
      this.perfectCounterTimer > 0 ? 1.18 : 0.96,
      heroRingHex,
      0xfff8ea,
      this.elapsed * (this.perfectCounterTimer > 0 ? 2.4 : 0.55),
      this.perfectCounterTimer > 0 ? 0.94 : 0.72,
      'hero',
      0.065,
    );
    for (const ally of this.companions) {
      const aVfx = RO_CLASS_VFX[ally.classId];
      this.addStream.roleAura3D(ally.x, ally.z, 0.86, aVfx.primary, aVfx.accent, -this.elapsed * 0.5 + ally.slot * 1.2, 0.66, 'ally', 0.058);
    }

    // 7C. Active 3D Projectiles (Arrows, Arcane Bolts, Holy Spears, Spinning Shurikens)
    for (const pr of this.projectiles) {
      const dirLen = Math.hypot(pr.vx, pr.vz) || 1;
      const nx = pr.vx / dirLen;
      const nz = pr.vz / dirLen;
      if (pr.kind === 'arrow') {
        const tailLen = 2.05;
        this.addStream.beam3D(
          [pr.x - nx * tailLen, pr.y, pr.z - nz * tailLen],
          [pr.x + nx * 0.28, pr.y, pr.z + nz * 0.28],
          0.08,
          0.19,
          camPos,
          pr.hex,
          0.78,
          pr.coreHex,
          0.98,
        );
        this.world.glows.put(pr.x, pr.y, pr.z, 0.42, pr.coreHex, 0.95, 1, 1);
      } else if (pr.kind === 'bolt') {
        const tailLen = 1.65;
        this.addStream.beam3D(
          [pr.x - nx * tailLen, pr.y, pr.z - nz * tailLen],
          [pr.x, pr.y, pr.z],
          0.1,
          0.34,
          camPos,
          pr.hex,
          0.74,
          pr.coreHex,
          0.95,
        );
        this.world.glows.put(pr.x, pr.y, pr.z, pr.heavy ? 1.15 : 0.78, pr.hex, 0.92, 1, 1);
        this.world.glows.put(pr.x, pr.y, pr.z, pr.heavy ? 0.65 : 0.44, pr.coreHex, 0.98, 1, 1);
      } else if (pr.kind === 'holy_spear') {
        const tailLen = 2.4;
        this.addStream.beam3D(
          [pr.x - nx * tailLen, pr.y + 0.85, pr.z - nz * tailLen],
          [pr.x + nx * 0.35, pr.y - 0.15, pr.z + nz * 0.35],
          0.12,
          0.32,
          camPos,
          pr.hex,
          0.86,
          0xffffff,
          1.0,
        );
        this.world.glows.put(pr.x, pr.y, pr.z, 0.85, 0xfef08a, 0.95, 1, 1);
      } else {
        // Spinning 4-point Shuriken Star
        const r = 0.56;
        const c1 = Math.cos(pr.spin);
        const s1 = Math.sin(pr.spin);
        const c2 = Math.cos(pr.spin + Math.PI * 0.5);
        const s2 = Math.sin(pr.spin + Math.PI * 0.5);
        this.addStream.beam3D(
          [pr.x - c1 * r, pr.y, pr.z - s1 * r],
          [pr.x + c1 * r, pr.y, pr.z + s1 * r],
          0.12,
          0.12,
          camPos,
          pr.hex,
          0.92,
          pr.coreHex,
          0.92,
        );
        this.addStream.beam3D(
          [pr.x - c2 * r, pr.y, pr.z - s2 * r],
          [pr.x + c2 * r, pr.y, pr.z + s2 * r],
          0.12,
          0.12,
          camPos,
          pr.coreHex,
          0.92,
          pr.hex,
          0.92,
        );
        this.world.glows.put(pr.x, pr.y, pr.z, 0.48, pr.hex, 0.85, 1, 1);
      }
    }

    // 8. AUTO Combat Tactical Dashed Compass Brackets
    if (this.autoEnabled) {
      const elemHex = ELEMENT_META[this.hero.element].hex;
      this.addStream.roleAura3D(this.hero.x, this.hero.z, 8.2, elemHex, 0xffffff, this.elapsed * 0.45, 0.42, 'auto', 0.06);
    }

    // 8B. Enemy Elemental Windup Telegraph Sigils (Elites & Pack Leaders)
    for (const m of this.monsters) {
      if (!m.alive || m.windupTimer <= 0 || m.windupDuration <= 0) continue;
      const prog = Math.min(1, 1 - m.windupTimer / m.windupDuration);
      const mVis = BOSS_ELEM_VFX[m.roDef.element.type];
      this.normStream.elementalSigil3D(
        m.windupTargetX,
        m.windupTargetZ,
        m.windupRadius,
        m.roDef.element.type,
        mVis.hex,
        mVis.coreHex,
        0.92,
        prog,
        this.elapsed * 1.4 + m.animSeed,
        0.068,
      );
    }

    // 9. Elemental Boss Hazard Sigils, 3D Cyclones, Falling Meteors & Chevron Charge Lanes
    for (const lz of this.lightningZones) {
      const el = lz.elem ?? 'holy';
      const eVis = BOSS_ELEM_VFX[el];
      const zHex = lz.hex ?? eVis.hex;
      const zCore = lz.coreHex ?? eVis.coreHex;
      const prog = Math.min(1, lz.elapsed / lz.delay);
      const lingerTotal = Math.max(0.38, lz.lingerSec ?? 0);
      const alpha = lz.struck
        ? Math.max(0, 1 - Math.max(0, lz.elapsed - lz.delay) / lingerTotal) * (lz.lingerSec ? 0.85 : 0.95)
        : 0.94;
      const spin = this.elapsed * (el === 'wind' ? 2.8 : 1.35) + (lz.spinSeed ?? 0);

      this.normStream.elementalSigil3D(lz.x, lz.z, lz.radius, el, zHex, zCore, alpha, lz.struck ? 1 : prog, spin, 0.072);

      // Signature 3D visual flair per Boss hazard style
      const ly = getWalkableHeight(lz.x, lz.z);
      if (lz.style === 'cyclone' && alpha > 0.08) {
        for (let arm = 0; arm < 2; arm++) {
          this.addStream.helix3D(
            [lz.x, ly + 0.12, lz.z],
            [lz.x, ly + 4.4, lz.z],
            0.35,
            lz.radius * 0.85,
            2.4,
            0.22,
            camPos,
            arm === 0 ? zHex : zCore,
            alpha * 0.86,
            this.elapsed * 14 + arm * Math.PI,
            18,
          );
        }
      } else if (lz.style === 'meteor' && !lz.struck) {
        const dropY = ly + 0.6 + (1 - prog) * 14.0;
        const dropX = lz.x + (1 - prog) * 3.8;
        this.addStream.beam3D(
          [dropX + 0.8, dropY + 2.8, lz.z],
          [dropX, dropY, lz.z],
          0.16,
          0.65,
          camPos,
          zHex,
          0.88,
          zCore,
          0.98,
        );
        this.world.glows.put(dropX, dropY, lz.z, 1.35, zCore, 0.95, 1, 1);
      } else if (lz.style === 'ghost_rift' && alpha > 0.08) {
        this.addStream.helix3D(
          [lz.x, ly + 0.2, lz.z],
          [lz.x, ly + 2.8, lz.z],
          lz.radius * 0.55,
          0.25,
          1.8,
          0.18,
          camPos,
          zCore,
          alpha * 0.8,
          -this.elapsed * 7 + (lz.spinSeed ?? 0),
          14,
        );
      } else if (lz.style === 'holy_pillar' && !lz.struck && prog > 0.35) {
        this.addStream.beam3D(
          [lz.x, ly, lz.z],
          [lz.x, ly + 12.0, lz.z],
          0.22 * prog,
          0.1,
          camPos,
          zHex,
          0.42 * prog,
          zCore,
          0.2,
        );
      }
    }

    for (const cl of this.chargeLanes) {
      if (cl.charging) continue;
      const prog = Math.min(1, cl.elapsed / cl.warnDuration);
      const cVis = BOSS_ELEM_VFX[cl.elem ?? 'neutral'];
      this.normStream.lineTelegraph3D(
        cl.x0,
        cl.z0,
        cl.dx,
        cl.dz,
        cl.length,
        cl.halfW ?? 1.35,
        cl.hex ?? cVis.hex,
        cl.coreHex ?? cVis.coreHex,
        0.92,
        prog,
        this.elapsed,
        0.082,
      );
    }

    this.addStream.finish();
    this.normStream.finish();
  }

  public getHudSnapshot(): HudStateSnapshot {
    const h = this.hero;
    const s = this.progression.state;
    const p = this.combatProfile;
    const buffTotals = this.getActiveBuffTotals();
    const cfg = ZONE_CONFIGS[this.world.zoneId];

    const boss = this.monsters.find((m) => m.kind === 'boss' && m.alive);
    const bossMasked = Boolean(boss && boss.roDef.level >= h.level + 10);
    const showBoss =
      boss && Math.hypot(boss.x - h.x, boss.z - h.z) <= 26
        ? {
            name: boss.name,
            roTag: bossMasked ? '[Lv.???]' : formatRoBossSubTag(boss.roDef),
            hp: boss.hp,
            maxHp: boss.maxHp,
            phase2: boss.phase2,
            masked: bossMasked,
          }
        : null;

    this.minimapMarkers.length = 0;
    if (cfg.safeCampCenter) {
      this.minimapMarkers.push({
        kind: 'camp',
        x: cfg.safeCampCenter.x,
        z: cfg.safeCampCenter.z,
        label: '安全營地',
      });
    }
    for (const pt of cfg.portals) {
      this.minimapMarkers.push({ kind: 'portal', x: pt.x, z: pt.z, label: pt.label, targetZone: pt.targetZone });
    }
    for (const npc of this.npcs) {
      this.minimapMarkers.push({ kind: 'npc', x: npc.x, z: npc.z, label: npc.name });
    }
    for (const cr of this.puzzleCrystals) {
      if (!cr.activated) {
        this.minimapMarkers.push({ kind: 'crystal', x: cr.x, z: cr.z, label: cr.label });
      }
    }

    for (const ally of this.companions) {
      this.minimapMarkers.push({ kind: 'ally', x: ally.x, z: ally.z, label: ally.name });
    }
    for (const m of this.monsters) {
      if (!m.alive) continue;
      if (m.kind === 'boss') {
        this.minimapMarkers.push({ kind: 'boss', x: m.x, z: m.z, label: m.name });
      } else if (m.elite) {
        this.minimapMarkers.push({ kind: 'elite', x: m.x, z: m.z, label: m.name });
      }
    }
    const qSnap = this.progression.getQuestSnapshot();
    if (qSnap.targetPoint && (!qSnap.targetZone || qSnap.targetZone === this.world.zoneId)) {
      this.minimapMarkers.push({
        kind: 'quest_star',
        x: qSnap.targetPoint.x,
        z: qSnap.targetPoint.z,
        label: '主線目標',
      });
    }

    const maxDodgeCharges = this.getEffectiveMaxDodgeCharges();
    const dodgeRemaining =
      h.dodgeCharges >= maxDodgeCharges ? 0 : Math.max(0, h.dodgeMaxCd - h.dodgeRechargeTimer);

    const clsDef = getHeroClassDef(h.classId);
    const jobCfg = RO_JOBS_DB[h.classId];
    const wb = this.progression.getWeaponBonus(h.classId);

    const sageDiscount = p.activeGemSet?.setDef.id === 'elemental_sage' ? 0.8 : 1.0;
    const makeSlot = (slot: SkillId): EquippedSkillHudSlot => {
      const globalIdx = s.activeSkillPage * 5 + (slot - 1);
      const eq = this.getEquippedSkillForSlot(slot);
      if (!eq) {
        return {
          slot,
          globalIdx,
          skillId: null,
          name: '空槽',
          icon: '＋',
          lv: 0,
          element: 'wind',
          spCost: 0,
          remaining: 0,
          total: 1,
        };
      }
      const cd = this.skillCdsById.get(eq.def.id);
      const totalCd = cd ? cd.total : Math.max(1.2, eq.def.cooldown * (1 - p.cdrPct));
      return {
        slot,
        globalIdx,
        skillId: eq.def.id,
        name: eq.def.name,
        icon: eq.def.icon,
        lv: eq.level,
        element: roElemToVisualElement(eq.def.element),
        spCost: Math.max(4, Math.round(eq.def.spCost * sageDiscount)),
        remaining: cd ? cd.remaining : 0,
        total: totalCd,
      };
    };

    const pageSlots: Record<SkillId, EquippedSkillHudSlot> = {
      1: makeSlot(1),
      2: makeSlot(2),
      3: makeSlot(3),
      4: makeSlot(4),
      5: makeSlot(5),
    };

    const potions: PotionHudSlot[] = [
      {
        idx: 0,
        id: 'hp',
        name: '赤紅藥水',
        keyHint: 'Z',
        icon: '❤️',
        count: s.potions.hp,
        cdRemaining: this.potionCds[0],
        cdTotal: 2.5,
      },
      {
        idx: 1,
        id: 'sp',
        name: '湛藍藥水',
        keyHint: 'X',
        icon: '💧',
        count: s.potions.sp,
        cdRemaining: this.potionCds[1],
        cdTotal: 2.5,
      },
      {
        idx: 2,
        id: 'awake',
        name: '覺醒藥水',
        keyHint: 'C',
        icon: '⚡',
        count: s.potions.awake,
        cdRemaining: this.potionCds[2],
        cdTotal: 8.0,
      },
    ];

    const buffs: ActiveBuffBadge[] = [];
    if (this.perfectCounterTimer > 0.05) {
      buffs.push({
        id: 'perfect_counter',
        icon: '💥',
        label: '極限反擊',
        remaining: this.perfectCounterTimer,
        color: '#67e8f9',
      });
    }
    if (s.godMode) {
      buffs.push({
        id: 'gm_god',
        icon: '👑',
        label: 'GM無敵',
        remaining: 0,
        color: '#fde047',
      });
    }

    for (const b of this.activeBuffs.values()) {
      buffs.push({
        id: b.id,
        icon: b.icon,
        label: b.label,
        remaining: b.remaining,
        color: b.color,
      });
    }
    if (p.activeGemSet) {
      buffs.push({
        id: `gem_${p.activeGemSet.setDef.id}`,
        icon: p.activeGemSet.setDef.icon,
        label: p.activeGemSet.bonus.title,
        remaining: 0,
        color: p.activeGemSet.setDef.color,
      });
    }

    const partyMembers: PartyMemberHudInfo[] = this.companions.map((c, idx) => {
      const cDef = getHeroClassDef(c.classId);
      const roleMap: Record<string, string> = {
        knight: '前排坦護 / 仇恨',
        priest: '全隊治癒 / 祝福',
        mage: '範圍魔導 / 元素',
        archer: '遠程狙擊 / 暴擊',
        assassin: '疾風破甲 / 刺殺',
        ninja: '影分身 / 忍術',
      };
      return {
        slot: idx + 1,
        classId: c.classId,
        name: cDef.name,
        roleLabel: roleMap[c.classId] ?? '冒險夥伴',
        avatarUrl: renderAppearancePortraitDataUrl(c.classId, this.progression.getAppearance(c.classId)),
        hp: Math.max(0, Math.round(c.hp)),
        maxHp: Math.max(1, c.maxHp),
        downed: Boolean(c.downed),
        guestActive: Boolean(this.guestInputs[c.slot]),
      };
    });

    const allyCount = this.companions.length;
    const hasTank = h.classId === 'knight' || this.companions.some((c) => c.classId === 'knight');
    const hasHealer = h.classId === 'priest' || this.companions.some((c) => c.classId === 'priest');
    const partySynergyLabel =
      allyCount < 2
        ? `⚠ 人數不足：菁英／首領傷害 -40%（建議組滿3名隊友）`
        : hasTank && hasHealer
          ? `✦ 坦補共鳴（${allyCount + 1}人）：攻+${allyCount * 5}% · 菁英／王+20%破防`
          : `✦ ${allyCount + 1}人同心：攻+${allyCount * 5}% · 經+${allyCount * 5}%`;

    const quest = this.progression.getQuestSnapshot();

    return {
      zoneId: this.world.zoneId,
      zoneName: cfg.name,
      zoneLvText: cfg.badgeText || `Lv.${cfg.minLv}~${cfg.maxLv}`,
      isSafeZone: this.isInAnySafeSanctuary(h.x, h.z),
      heroClass: h.classId,
      heroClassName: clsDef.name,
      heroAvatarUrl: renderAppearancePortraitDataUrl(h.classId, this.progression.getAppearance(h.classId)),
      heroClassLoading: this.classLoading ? this.pendingClassRequest : null,
      level: h.level,
      exp: h.exp,
      expToNext: h.expToNext,
      jobLevel: s.jobLevel,
      jobExp: s.jobExp,
      jobExpToNext: s.jobExpToNext,
      hp: Math.round(h.hp),
      maxHp: h.maxHp,
      sp: Math.round(h.sp),
      maxSp: h.maxSp,
      atk: Math.round(h.atk * (1 + buffTotals.atkPct)),
      matk: Math.round(h.matk * (1 + buffTotals.matkPct)),
      aspd: Math.min(193, Math.round(h.aspd + buffTotals.aspdPct * 40)),
      crit: Math.min(100, Math.round(h.crit + buffTotals.critBonus)),
      weaponName: wb.name,
      weaponBossDmgPct: Math.round(wb.bossDmgPct * 100),
      freeSkillPoints: this.progression.getFreeSkillPoints(h.classId),
      freeStatPoints: this.progression.getFreeStatPoints(h.classId),
      testMode: s.testMode,
      difficulty: s.difficulty,
      godMode: s.godMode,
      kills: s.kills,
      gold: s.gold,
      starCores: s.starCores,
      codexCount: this.progression.getCodexUnlockedCount(),
      combo: h.combo,
      comboRatio: Math.min(1, h.comboExpire / 3.6),
      heroElement: h.element,
      autoEnabled: this.autoEnabled,
      shrineBuffRemaining: this.shrineBuffTimer,
      activeSkillPage: s.activeSkillPage,
      pageSlots,
      potions,
      buffs,
      companionLabel: jobCfg.companionName || null,
      partyMembers,
      partySynergyLabel,
      interactPrompt: this.getActiveInteractPrompt(),
      dodgeCooldown: {
        remaining: dodgeRemaining,
        total: h.dodgeMaxCd,
        charges: h.dodgeCharges,
        maxCharges: maxDodgeCharges,
      },
      boss: showBoss,
      quest,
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
    for (const batch of this.companionBatches) {
      batch.mesh.geometry.dispose();
      batch.mat.dispose();
    }
    for (const batch of this.npcBatches) {
      batch.mesh.geometry.dispose();
      batch.mat.dispose();
    }
    this.crateMesh.geometry.dispose();
    this.puzzleCrystalMesh.geometry.dispose();
    this.chestMesh.geometry.dispose();
    (this.chestMesh.material as THREE.Material).dispose();
    this.shadowMesh.geometry.dispose();
    (this.shadowMesh.material as THREE.Material).dispose();
  }
}
