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

export type ZoneId = 'southwind' | 'emerald_lake' | 'flame_canyon' | 'thunder_altar';

export const ZONE_ORDER: readonly ZoneId[] = [
  'southwind',
  'emerald_lake',
  'flame_canyon',
  'thunder_altar',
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
  kind: 'portal' | 'chest' | 'shrine' | 'elite' | 'boss';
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

export interface HudStateSnapshot {
  zoneId: ZoneId;
  zoneName: string;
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
  freeSkillPoints: number;
  freeStatPoints: number;
  testMode: boolean;
  kills: number;
  gold: number;
  starCores: number;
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
  dodgeCooldown: { remaining: number; total: number; charges: number; maxCharges: number };
  boss: { name: string; roTag: string; hp: number; maxHp: number; phase2: boolean } | null;
  quest: QuestSnapshot;
  heroPos: { x: number; z: number; dirX: number; dirZ: number };
  minimapMarkers: MinimapMarker[];
}
