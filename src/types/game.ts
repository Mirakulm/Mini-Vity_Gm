export type ZoneId = 'haven' | 'meadow' | 'woods' | 'altar';

export type SpriteKey =
  | 'hero'
  | 'dummy'
  | 'strawberry_slime'
  | 'shell_chick'
  | 'lilac_bat'
  | 'leaf_spirit'
  | 'polka_ladybug'
  | 'thunder_sheep_king';

export type MonsterKind =
  | 'dummy'
  | 'strawberry_slime'
  | 'shell_chick'
  | 'lilac_bat'
  | 'leaf_spirit'
  | 'polka_ladybug'
  | 'thunder_sheep_king';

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
  weaponLevel: number;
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
  sprites: Record<SpriteKey, ManifestSpriteEntry>;
  props?: Partial<Record<PropKey, ManifestPropEntry>>;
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
  comboCount: number;
  comboRatio: number;
  boss: {
    active: boolean;
    name: string;
    hp: number;
    maxHp: number;
  };
  perf: {
    fps: number;
    activeVfx: number;
    totalPool: number;
  };
}
