import type { ElementType, SkillId, ZoneId } from '../types';
import {
  GENERATED_RO_MOBS,
  GENERATED_ZONE_RO_MOBS,
} from './ro_world_mobs_generated';

/** Classic Ragnarok Online 10 Elements */
export type RoElementType =
  | 'neutral'
  | 'water'
  | 'earth'
  | 'fire'
  | 'wind'
  | 'poison'
  | 'holy'
  | 'shadow'
  | 'ghost'
  | 'undead';

export type RoElementLevel = 1 | 2 | 3 | 4;

/** Classic Ragnarok Online 10 Races */
export type RoRace =
  | 'formless'
  | 'undead'
  | 'brute'
  | 'plant'
  | 'insect'
  | 'fish'
  | 'demon'
  | 'demihuman'
  | 'angel'
  | 'dragon';

/** Classic Ragnarok Online 3 Monster Sizes */
export type RoSize = 'small' | 'medium' | 'large';

export interface RoMobDrop {
  name: string;
  rate: number; // 0..1 probability
  isCard?: boolean;
  kind?: 'material' | 'potion_hp' | 'potion_sp' | 'potion_awake' | 'core' | 'card';
  sellValue?: number;
}

export interface RoMobRecord {
  id: number; // Matches GIF number / synthetic 9001..9004 & mobs_manifest.json mobId
  name: string;
  level: number;
  hp: number;
  atk: number;
  def: number;
  mdef: number;
  element: {
    type: RoElementType;
    level: RoElementLevel;
  };
  race: RoRace;
  size: RoSize;
  baseExp: number;
  jobExp: number;
  isBoss: boolean;
  drops: RoMobDrop[];
  zone: ZoneId;
  naturalFacing: 1 | -1;
  moveSpeed: number;
}

export interface RoElementVisualMeta {
  label: string;
  color: string;
  stroke: string;
  hex: number;
  lightRgb: [number, number, number];
}

export const RO_ELEMENT_META: Record<RoElementType, RoElementVisualMeta> = {
  neutral: { label: '無', color: '#e2e8f0', stroke: '#334155', hex: 0xcbd5e1, lightRgb: [0.88, 0.9, 0.95] },
  water: { label: '水', color: '#60a5fa', stroke: '#1e3a8a', hex: 0x38bdf8, lightRgb: [0.28, 0.72, 1.0] },
  earth: { label: '地', color: '#a3e635', stroke: '#365314', hex: 0x84cc16, lightRgb: [0.62, 0.85, 0.28] },
  fire: { label: '火', color: '#fb923c', stroke: '#7c2d12', hex: 0xfb923c, lightRgb: [1.0, 0.56, 0.24] },
  wind: { label: '風', color: '#5eead4', stroke: '#0f4c5c', hex: 0x5eead4, lightRgb: [0.35, 0.94, 0.88] },
  poison: { label: '毒', color: '#c084fc', stroke: '#4a044e', hex: 0xa855f7, lightRgb: [0.72, 0.38, 0.95] },
  holy: { label: '聖', color: '#fef08a', stroke: '#854d0e', hex: 0xfde047, lightRgb: [1.0, 0.94, 0.55] },
  shadow: { label: '暗', color: '#a78bfa', stroke: '#2e1065', hex: 0x7c3aed, lightRgb: [0.58, 0.36, 0.92] },
  ghost: { label: '念', color: '#f0abfc', stroke: '#581c87', hex: 0xe879f9, lightRgb: [0.92, 0.62, 1.0] },
  undead: { label: '不死', color: '#94a3b8', stroke: '#1e1b4b', hex: 0x64748b, lightRgb: [0.55, 0.52, 0.78] },
};

export const RO_RACE_LABEL: Record<RoRace, string> = {
  formless: '無形',
  undead: '不死',
  brute: '動物',
  plant: '植物',
  insect: '昆蟲',
  fish: '魚貝',
  demon: '惡魔',
  demihuman: '人形',
  angel: '天使',
  dragon: '龍族',
};

export const RO_SIZE_META: Record<RoSize, { label: string; scaleMultiplier: number }> = {
  small: { label: '小', scaleMultiplier: 0.88 },
  medium: { label: '中', scaleMultiplier: 1.04 },
  large: { label: '大', scaleMultiplier: 1.25 },
};

/** Formats compact overhead tag e.g. `[風1/小]` or `[暗4/大]` */
export function formatRoAttrSizeTag(mob: Pick<RoMobRecord, 'element' | 'size'>): string {
  const eLabel = RO_ELEMENT_META[mob.element.type].label;
  const sLabel = RO_SIZE_META[mob.size].label;
  return `[${eLabel}${mob.element.level}/${sLabel}]`;
}

/** Formats full Boss bar tag e.g. `[暗4/大 · 不死]` */
export function formatRoBossSubTag(mob: Pick<RoMobRecord, 'element' | 'size' | 'race'>): string {
  const eLabel = RO_ELEMENT_META[mob.element.type].label;
  const sLabel = RO_SIZE_META[mob.size].label;
  const rLabel = RO_RACE_LABEL[mob.race];
  return `[${eLabel}${mob.element.level}/${sLabel}·${rLabel}]`;
}

/**
 * Classic RO Elemental Multiplier Table (Defender Element x Lv 1..4 vs Attacking RO Element).
 * Values are standard Renewal/Classic ratios with single-player floor at 0.35.
 */
const RO_ATTR_MATRIX: Record<
  RoElementType,
  [
    Partial<Record<RoElementType, number>>,
    Partial<Record<RoElementType, number>>,
    Partial<Record<RoElementType, number>>,
    Partial<Record<RoElementType, number>>,
  ]
> = {
  neutral: [{ ghost: 0.7 }, { ghost: 0.5 }, { ghost: 0.4 }, { ghost: 0.35 }],
  water: [
    { water: 0.35, fire: 0.5, wind: 1.75 },
    { water: 0.35, fire: 0.4, wind: 1.85 },
    { water: 0.35, fire: 0.35, wind: 1.95 },
    { water: 0.35, fire: 0.35, wind: 2.0 },
  ],
  earth: [
    { earth: 0.5, wind: 0.5, fire: 1.5 },
    { earth: 0.35, wind: 0.4, fire: 1.75 },
    { earth: 0.35, wind: 0.35, fire: 1.9 },
    { earth: 0.35, wind: 0.35, fire: 2.0 },
  ],
  fire: [
    { fire: 0.35, earth: 0.5, water: 1.5 },
    { fire: 0.35, earth: 0.4, water: 1.75 },
    { fire: 0.35, earth: 0.35, water: 1.9 },
    { fire: 0.35, earth: 0.35, water: 2.0 },
  ],
  wind: [
    { wind: 0.35, water: 0.5, earth: 1.5, fire: 1.25 },
    { wind: 0.35, water: 0.4, earth: 1.75, fire: 1.35 },
    { wind: 0.35, water: 0.35, earth: 1.9, fire: 1.45 },
    { wind: 0.35, water: 0.35, earth: 2.0, fire: 1.5 },
  ],
  poison: [
    { poison: 0.35, holy: 1.25, fire: 1.15 },
    { poison: 0.35, holy: 1.35, fire: 1.25 },
    { poison: 0.35, holy: 1.5, fire: 1.3 },
    { poison: 0.35, holy: 1.75, fire: 1.35 },
  ],
  holy: [
    { holy: 0.35, shadow: 1.25, water: 0.85, fire: 0.85, wind: 0.85 },
    { holy: 0.35, shadow: 1.5, water: 0.75, fire: 0.75, wind: 0.75 },
    { holy: 0.35, shadow: 1.75, water: 0.65, fire: 0.65, wind: 0.65 },
    { holy: 0.35, shadow: 2.0, water: 0.55, fire: 0.55, wind: 0.55 },
  ],
  shadow: [
    { shadow: 0.35, undead: 0.35, holy: 1.25 },
    { shadow: 0.35, undead: 0.35, holy: 1.5 },
    { shadow: 0.35, undead: 0.35, holy: 1.75 },
    { shadow: 0.35, undead: 0.35, holy: 2.0 },
  ],
  ghost: [
    { neutral: 0.7, ghost: 1.25, wind: 1.15, fire: 1.15, water: 1.15, holy: 1.15 },
    { neutral: 0.5, ghost: 1.5, wind: 1.2, fire: 1.2, water: 1.2, holy: 1.2 },
    { neutral: 0.4, ghost: 1.75, wind: 1.25, fire: 1.25, water: 1.25, holy: 1.25 },
    { neutral: 0.35, ghost: 2.0, wind: 1.3, fire: 1.3, water: 1.3, holy: 1.3 },
  ],
  undead: [
    { undead: 0.35, shadow: 0.35, poison: 0.5, fire: 1.25, holy: 1.5 },
    { undead: 0.35, shadow: 0.35, poison: 0.35, fire: 1.5, holy: 1.75 },
    { undead: 0.35, shadow: 0.35, poison: 0.35, fire: 1.75, holy: 1.9 },
    { undead: 0.35, shadow: 0.35, poison: 0.35, fire: 2.0, holy: 2.0 },
  ],
};

export function evaluateRoElementalDamage(
  heroAttackElem: ElementType,
  targetElem: RoElementType,
  targetLevel: RoElementLevel,
  techCounterBonusMult = 1.35,
): { multiplier: number; isCounter: boolean; isResist: boolean } {
  const row = RO_ATTR_MATRIX[targetElem][targetLevel - 1];
  let baseMult = 1.0;

  if (heroAttackElem === 'thunder') {
    const asWind = row.wind ?? 1.0;
    const asHoly = row.holy ?? 1.0;
    baseMult = Math.max(asWind, asHoly);
  } else {
    const roAtk: RoElementType = heroAttackElem;
    baseMult = row[roAtk] ?? 1.0;
  }

  const techBoost = techCounterBonusMult / 1.35;
  const isCounter = baseMult > 1.1;
  const isResist = baseMult < 0.88;
  const finalMult = isCounter ? Number((baseMult * techBoost).toFixed(3)) : baseMult;

  return {
    multiplier: finalMult,
    isCounter,
    isResist,
  };
}

export function roElemToVisualElement(roElem: RoElementType): ElementType {
  switch (roElem) {
    case 'fire':
    case 'earth':
      return 'fire';
    case 'water':
      return 'water';
    case 'holy':
    case 'shadow':
    case 'poison':
    case 'ghost':
    case 'undead':
      return 'thunder';
    case 'wind':
    case 'neutral':
    default:
      return 'wind';
  }
}

export function evaluateRoFullElementDamage(
  atkRoElem: RoElementType,
  targetElem: RoElementType,
  targetLevel: RoElementLevel,
  bonusCounterMult = 1.35,
): { multiplier: number; isCounter: boolean; isResist: boolean; visualElem: ElementType } {
  const row = RO_ATTR_MATRIX[targetElem][targetLevel - 1];
  const baseMult = row[atkRoElem] ?? 1.0;
  const techBoost = bonusCounterMult / 1.35;
  const isCounter = baseMult > 1.1;
  const isResist = baseMult < 0.88;
  const finalMult = isCounter ? Number((baseMult * techBoost).toFixed(3)) : baseMult;
  return {
    multiplier: finalMult,
    isCounter,
    isResist,
    visualElem: roElemToVisualElement(atkRoElem),
  };
}

/** Classic RO Renewal smooth DEF / MDEF damage reduction curve */
export function computeRoDefenseFactor(defValue: number, isMagical = false): number {
  const safeDef = Math.max(0, defValue);
  if (isMagical) {
    return (1000 + safeDef) / (1000 + safeDef * 8);
  }
  return (4000 + safeDef) / (4000 + safeDef * 10);
}

/** Chooses the optimal Hero Skill (1..4) against an RO monster's element */
export function getBestSkillAgainstRoMob(mob: Pick<RoMobRecord, 'element'>): SkillId {
  const candidates: Array<{ skill: SkillId; elem: ElementType }> = [
    { skill: 1, elem: 'wind' },
    { skill: 2, elem: 'fire' },
    { skill: 3, elem: 'thunder' },
    { skill: 4, elem: 'water' },
  ];
  let bestSkill: SkillId = 1;
  let bestMult = -1;
  for (const c of candidates) {
    const { multiplier } = evaluateRoElementalDamage(c.elem, mob.element.type, mob.element.level);
    if (multiplier > bestMult) {
      bestMult = multiplier;
      bestSkill = c.skill;
    }
  }
  return bestSkill;
}

/** All 259 RO Monsters imported from WebP sprite sheets across 42 World Map zones */
export const RO_MOB_DB: Record<number, RoMobRecord> = GENERATED_RO_MOBS as Record<number, RoMobRecord>;

export const ALL_RO_MOB_LIST: readonly RoMobRecord[] = Object.values(RO_MOB_DB).sort(
  (a, b) => a.level - b.level || a.id - b.id,
);

export const ZONE_RO_MOBS: Record<ZoneId, number[]> = GENERATED_ZONE_RO_MOBS;

export function getRoMobById(mobId: number): RoMobRecord {
  return RO_MOB_DB[mobId] ?? RO_MOB_DB[1062] ?? ALL_RO_MOB_LIST[0];
}
