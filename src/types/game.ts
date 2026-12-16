export type ZoneId =
  | 'haven'
  | 'meadow'
  | 'woods'
  | 'lake'
  | 'canyon'
  | 'altar'
  | 'tower';

export type MonsterKind =
  | 'dummy'
  | 'strawberry_slime'
  | 'shell_chick'
  | 'lilac_bat'
  | 'leaf_spirit'
  | 'polka_ladybug'
  | 'aqua_slime'
  | 'bubble_shooter'
  | 'flame_charger'
  | 'thunder_sheep_king';

export type SpriteKey = 'hero' | MonsterKind;

export type PropKey =
  | 'tree_green'
  | 'tree_sakura'
  | 'town_house'
  | 'fountain'
  | 'signpost'
  | 'warp_portal'
  | 'water_well'
  | 'wood_fence'
  | 'flower_bush'
  | 'mossy_rock'
  | 'wood_barrel'
  | 'street_lamp';

export type SkillId = 1 | 2 | 3 | 4;

export type TechBranch = 'gale' | 'star' | 'surv';

export type TechNodeId =
  | 'gale_1'
  | 'gale_2'
  | 'gale_3'
  | 'gale_4'
  | 'gale_5'
  | 'star_1'
  | 'star_2'
  | 'star_3'
  | 'star_4'
  | 'star_5'
  | 'surv_1'
  | 'surv_2'
  | 'surv_3'
  | 'surv_4'
  | 'surv_5';

export interface HeroStats {
  level: number;
  exp: number;
  expToNext: number;
  hp: number;
  maxHp: number;
  str: number;
  int: number;
  agi: number;
  statPoints: number;
  techPoints: number;
  weaponLevel: number;
  amuletLevel: number;
  coins: number;
  gems: number;
  autoAllocate: boolean;
}

export interface SkillState {
  id: SkillId;
  name: string;
  cooldown: number;
  maxCooldown: number;
}

export interface GameSettings {
  screenShake: boolean;
  showPerf: boolean;
  muted: boolean;
  bgmVolume: number;
  sfxVolume: number;
}

export interface InputSnapshot {
  moveX: number;
  moveY: number;
  attackPressed: boolean;
  attackHeld: boolean;
  dodgePressed: boolean;
  skillPressed: SkillId | null;
  aimDirX: number;
  aimDirY: number;
  hasAimOverride: boolean;
  isManualMoving: boolean;
}

export interface ManifestSpriteEntry {
  idle: string;
  anchor?: [number, number];
  scale?: number;
  naturalFacing?: 1 | -1;
}

export interface ManifestPropEntry {
  idle: string;
  anchor?: [number, number];
  scale?: number;
  shadowScale?: number;
  colliderRadius?: number;
}

export interface AssetManifest {
  version: number;
  fallbackMode: string;
  sprites: Partial<Record<SpriteKey, ManifestSpriteEntry>>;
  props?: Partial<Record<PropKey, ManifestPropEntry>>;
}

export interface ActiveBuffSnapshot {
  id: 'speed' | 'cdr' | 'shield';
  label: string;
  remaining: number;
  duration: number;
}

export interface BountyQuestSnapshot {
  id: string;
  title: string;
  desc: string;
  progress: number;
  target: number;
  completed: boolean;
  rewardExp: number;
  rewardTech: number;
  rewardCoins: number;
  rewardGems: number;
}

export interface MinimapSnapshot {
  halfW: number;
  halfH: number;
  heroX: number;
  heroY: number;
  portals: Array<{ x: number; y: number; tint: number }>;
  chests: Array<{ x: number; y: number; opened: boolean }>;
  shrines: Array<{ x: number; y: number; active: boolean; kind: 'speed' | 'cdr' }>;
  elites: Array<{ x: number; y: number; isBoss: boolean }>;
  npcs: Array<{ x: number; y: number }>;
  waters: Array<{ x: number; y: number; w: number; h: number }>;
  bridges: Array<{ x: number; y: number; w: number; h: number }>;
}

export interface TowerSnapshot {
  active: boolean;
  wave: number;
  aliveCount: number;
  timer: number;
}

export interface HudSnapshot {
  stats: HeroStats;
  zoneId: ZoneId;
  zoneName: string;
  zoneTag: string;
  zoneTagKind: 'safe' | 'combat' | 'boss';
  autoMode: boolean;
  autoRange: number;
  skills: SkillState[];
  dodgeCooldown: number;
  dodgeMaxCooldown: number;
  dodgeCharges: number;
  maxDodgeCharges: number;
  comboCount: number;
  comboRatio: number;
  unlockedTechs: TechNodeId[];
  quest: BountyQuestSnapshot;
  buffs: ActiveBuffSnapshot[];
  minimap: MinimapSnapshot;
  tower: TowerSnapshot;
  boss: {
    active: boolean;
    name: string;
    hp: number;
    maxHp: number;
    phase2: boolean;
  };
  perf: {
    fps: number;
    activeVfx: number;
    totalPool: number;
  };
}
