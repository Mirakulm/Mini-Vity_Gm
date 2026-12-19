export type SkillId = 1 | 2 | 3 | 4 | 5;
export type SkillPageIndex = 0 | 1;
export type PotionSlotIndex = 0 | 1 | 2;

export type ElementType = 'wind' | 'fire' | 'water' | 'thunder';

export type HeroActionKey = 'idle' | 'move' | 'attack' | 'skill' | 'ultimate' | 'hurt';

export type HeroClassId = 'knight' | 'mage' | 'archer' | 'assassin' | 'priest' | 'ninja';

export const HERO_CLASS_ORDER: readonly HeroClassId[] = [
  'knight',
  'mage',
  'archer',
  'assassin',
  'priest',
  'ninja',
] as const;

export type BiomeId =
  | 'prairie'
  | 'forest'
  | 'desert'
  | 'water'
  | 'volcano'
  | 'snow'
  | 'cavern'
  | 'sanctum';

export type ZoneDangerTier = 'normal' | 'dungeon' | 'mvp';

export type ZoneId = string;

export const ZONE_ORDER: readonly ZoneId[] = [
  // Row 0 (Far North — Lv.110..180)
  'frost_village',
  'lutie_snowfield',
  'toy_cavern',
  'thunder_altar',
  'valkyrie_hall',
  'niflheim_abyss',
  'biolab_sanctum',
  // Row 1 (Northern Highlands — Lv.76..160)
  'ice_cave_1',
  'ice_cave_deep',
  'juperos_ruins',
  'juno_plateau',
  'glast_outskirts',
  'glast_chivalry',
  'thanatos_tower',
  // Row 2 (Flame Range — Lv.54..116)
  'einbroch_mine',
  'thor_outskirts',
  'flame_canyon',
  'thor_volcano',
  'geffen_woods',
  'geffen_tower',
  'rachel_sanctum',
  // Row 3 (Central Seas & Sakura — Lv.20..68)
  'umbala_jungle',
  'louyang_grove',
  'emerald_lake',
  'byalan_island',
  'payon_cherry',
  'payon_cave',
  'amatsu_shrine',
  // Row 4 (Southern Fields & Chapter 1 — Lv.1..74)
  'prontera_west',
  'southwind',
  'prontera_north',
  'alberta_bay',
  'turtle_shore',
  'turtle_palace',
  'izlude_arena',
  // Row 5 (Deep South Deserts — Lv.12..145)
  'sograt_west',
  'morroc_oasis',
  'ant_hell',
  'sphinx_tomb',
  'pyramid_deep',
  'veins_canyon',
  'morroc_crack',
] as const;

export type TechBranchId = 'wind' | 'star' | 'survive';

export type TechNodeId =
  | 'wind_1'
  | 'wind_2'
  | 'wind_3'
  | 'wind_4'
  | 'star_1'
  | 'star_2'
  | 'star_3'
  | 'star_4'
  | 'surv_1'
  | 'surv_2'
  | 'surv_3'
  | 'surv_4';

export interface ElementMeta {
  id: ElementType;
  label: string;
  title: string;
  color: string;
  stroke: string;
  hex: number;
  lightRgb: [number, number, number];
  counters: ElementType;
}

export const ELEMENT_ORDER: readonly ElementType[] = ['wind', 'fire', 'water', 'thunder'] as const;

export const ELEMENT_META: Record<ElementType, ElementMeta> = {
  wind: {
    id: 'wind',
    label: '風',
    title: '蒼嵐',
    color: '#5eead4',
    stroke: '#0f4c5c',
    hex: 0x5eead4,
    lightRgb: [0.35, 0.94, 0.88],
    counters: 'thunder',
  },
  fire: {
    id: 'fire',
    label: '火',
    title: '烈焰',
    color: '#fb923c',
    stroke: '#7c2d12',
    hex: 0xfb923c,
    lightRgb: [1.0, 0.56, 0.24],
    counters: 'wind',
  },
  water: {
    id: 'water',
    label: '水',
    title: '霜潮',
    color: '#60a5fa',
    stroke: '#1e3a8a',
    hex: 0x38bdf8,
    lightRgb: [0.28, 0.72, 1.0],
    counters: 'fire',
  },
  thunder: {
    id: 'thunder',
    label: '雷',
    title: '星霆',
    color: '#e879f9',
    stroke: '#4c1d95',
    hex: 0xc084fc,
    lightRgb: [0.82, 0.48, 1.0],
    counters: 'water',
  },
};

export const SKILL_ELEMENT_MAP: Record<SkillId, ElementType> = {
  1: 'wind',
  2: 'fire',
  3: 'thunder',
  4: 'water',
  5: 'wind',
};

export const ELEMENT_COUNTER_MULTIPLIER = 1.35;

/** Blueprint elemental matrix: Fire > Wind > Thunder > Water > Fire */
export function getElementCounterInfo(
  attackElement: ElementType,
  targetElement: ElementType,
  counterMult = ELEMENT_COUNTER_MULTIPLIER,
): { multiplier: number; isCounter: boolean } {
  if (ELEMENT_META[attackElement].counters === targetElement) {
    return { multiplier: counterMult, isCounter: true };
  }
  return { multiplier: 1.0, isCounter: false };
}

export interface InputSnapshot {
  moveX: number;
  moveY: number;
  attackPressed: boolean;
  attackHeld: boolean;
  dodgePressed: boolean;
  skillPressed: SkillId | null;
  potionPressed: PotionSlotIndex | null;
  pageTogglePressed: boolean;
  aimDirX: number;
  aimDirY: number;
  hasAimOverride: boolean;
  isManualMoving: boolean;
}

export interface MinimapMarker {
  kind: 'portal' | 'chest' | 'shrine' | 'elite' | 'boss' | 'npc' | 'crystal' | 'quest_star' | 'ally' | 'camp';
  x: number;
  z: number;
  label?: string;
  targetZone?: ZoneId;
}

export interface QuestSnapshot {
  id: string;
  title: string;
  progress: number;
  target: number;
  completed: boolean;
  rewardExp: number;
  rewardCores: number;
  targetZone?: ZoneId;
  chapterTitle?: string;
  guideHint?: string;
  targetPoint?: { x: number; z: number } | null;
}

export interface ActiveBuffBadge {
  id: string;
  icon: string;
  label: string;
  remaining: number;
  color: string;
}

export interface EquippedSkillHudSlot {
  slot: SkillId;
  globalIdx: number;
  skillId: string | null;
  name: string;
  icon: string;
  lv: number;
  element: ElementType;
  spCost: number;
  remaining: number;
  total: number;
}

export interface PotionHudSlot {
  idx: PotionSlotIndex;
  id: 'hp' | 'sp' | 'awake';
  name: string;
  keyHint: string;
  icon: string;
  count: number;
  cdRemaining: number;
  cdTotal: number;
}

export interface WorldInteractPrompt {
  kind: 'npc_ellie' | 'npc_recruiter' | 'npc_merchant' | 'crystal' | 'portal';
  label: string;
  subHint: string;
  crystalIdx?: number;
  targetZone?: ZoneId;
}

export interface PartyMemberHudInfo {
  slot: number;
  classId: HeroClassId;
  name: string;
  roleLabel: string;
  avatarUrl: string;
  hp: number;
  maxHp: number;
  downed?: boolean;
  guestActive?: boolean;
}

export type DifficultyMode = 'normal' | 'challenge' | 'extreme';

export const DIFFICULTY_META: Record<
  DifficultyMode,
  { label: string; shortLabel: string; hpMult: number; atkMult: number; expMult: number; speedMult: number; desc: string }
> = {
  normal: {
    label: '標準 1×',
    shortLabel: '標準',
    hpMult: 1.0,
    atkMult: 1.0,
    expMult: 1.0,
    speedMult: 1.0,
    desc: '輕鬆體驗',
  },
  challenge: {
    label: '挑戰 2.6×',
    shortLabel: '挑戰',
    hpMult: 2.6,
    atkMult: 1.38,
    expMult: 1.3,
    speedMult: 1.12,
    desc: '推薦！耐打連段與團隊配合',
  },
  extreme: {
    label: '極限 5×',
    shortLabel: '極限',
    hpMult: 5.0,
    atkMult: 1.9,
    expMult: 1.85,
    speedMult: 1.24,
    desc: '四人組隊高壓共鬥挑戰',
  },
};

export interface HudStateSnapshot {
  zoneId: ZoneId;
  zoneName: string;
  zoneLvText: string;
  isSafeZone: boolean;
  heroClass: HeroClassId;
  heroClassName: string;
  heroAvatarUrl: string;
  heroClassLoading: HeroClassId | null;
  level: number;
  exp: number;
  expToNext: number;
  jobLevel: number;
  jobExp: number;
  jobExpToNext: number;
  hp: number;
  maxHp: number;
  sp: number;
  maxSp: number;
  atk: number;
  matk: number;
  aspd: number;
  crit: number;
  weaponName: string;
  weaponBossDmgPct: number;
  freeSkillPoints: number;
  freeStatPoints: number;
  testMode: boolean;
  difficulty: DifficultyMode;
  godMode: boolean;
  kills: number;
  gold: number;
  starCores: number;
  codexCount: number;
  combo: number;
  comboRatio: number;
  heroElement: ElementType;
  autoEnabled: boolean;
  shrineBuffRemaining: number;
  activeSkillPage: SkillPageIndex;
  pageSlots: Record<SkillId, EquippedSkillHudSlot>;
  potions: PotionHudSlot[];
  buffs: ActiveBuffBadge[];
  companionLabel: string | null;
  partyMembers: PartyMemberHudInfo[];
  partySynergyLabel: string | null;
  interactPrompt: WorldInteractPrompt | null;
  dodgeCooldown: { remaining: number; total: number; charges: number; maxCharges: number };
  boss: { name: string; roTag: string; hp: number; maxHp: number; phase2: boolean; masked?: boolean } | null;
  quest: QuestSnapshot;
  heroPos: { x: number; z: number; dirX: number; dirZ: number };
  minimapMarkers: MinimapMarker[];
}
