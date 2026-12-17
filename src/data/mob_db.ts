import type { ElementType, SkillId, ZoneId } from '../types';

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
}

export interface RoMobRecord {
  id: number; // Matches GIF number & mobs_manifest.json mobId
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
 * Values are standard Renewal/Classic ratios (1.0 = 100%, 1.5 = 150%, 2.0 = 200%), with
 * single-player ARPG floor at 0.35 so no mob is completely immune to solo builds.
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

/**
 * Evaluates Hero stance/skill element (`wind` / `fire` / `water` / `thunder`)
 * against a target's RO Element + Level (1..4).
 * Hero's `thunder` (星霆聖雷) carries dual Wind + Holy astral resonance so it
 * counters Water as well as Shadow / Undead / Poison targets.
 */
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
    const roAtk: RoElementType = heroAttackElem; // 'wind' | 'fire' | 'water'
    baseMult = row[roAtk] ?? 1.0;
  }

  // Scale super-effective multiplier further if Tech Star-1 (`元素破界`, 1.35 -> 1.65) is unlocked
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

/**
 * Curated 28 Classic RO Monsters across 4 Elemental 3D Zones
 * (7 per zone = 6 field/elite mobs + 1 large Regional MVP Boss)
 */
export const RO_MOB_DB: Record<number, RoMobRecord> = {
  // =========================================================
  // Zone 1: 南風高地 (Southwind Highlands) — Prairie / Sakura / Wind & Holy
  // =========================================================
  1062: {
    id: 1062,
    name: '聖誕波利',
    level: 2,
    hp: 210,
    atk: 11,
    def: 12,
    mdef: 10,
    element: { type: 'holy', level: 1 },
    race: 'plant',
    size: 'medium',
    baseExp: 34,
    jobExp: 22,
    isBoss: false,
    drops: [
      { name: '蘋果汁', rate: 0.35 },
      { name: '拐杖糖', rate: 0.18 },
      { name: '聖誕波利卡片', rate: 0.05, isCard: true },
    ],
    zone: 'southwind',
    naturalFacing: -1,
    moveSpeed: 2.55,
  },
  1004: {
    id: 1004,
    name: '蜂兵',
    level: 3,
    hp: 225,
    atk: 13,
    def: 15,
    mdef: 8,
    element: { type: 'wind', level: 1 },
    race: 'insect',
    size: 'small',
    baseExp: 38,
    jobExp: 26,
    isBoss: false,
    drops: [
      { name: '蜂針', rate: 0.38 },
      { name: '蜂蜜', rate: 0.16 },
      { name: '風靈原石', rate: 0.1 },
      { name: '蜂兵卡片', rate: 0.05, isCard: true },
    ],
    zone: 'southwind',
    naturalFacing: -1,
    moveSpeed: 3.35,
  },
  1010: {
    id: 1010,
    name: '樹精',
    level: 4,
    hp: 265,
    atk: 14,
    def: 24,
    mdef: 12,
    element: { type: 'earth', level: 2 },
    race: 'plant',
    size: 'medium',
    baseExp: 42,
    jobExp: 28,
    isBoss: false,
    drops: [
      { name: '古樹枝', rate: 0.34 },
      { name: '樹脂', rate: 0.2 },
      { name: '樹精卡片', rate: 0.05, isCard: true },
    ],
    zone: 'southwind',
    naturalFacing: -1,
    moveSpeed: 2.4,
  },
  1060: {
    id: 1060,
    name: '大腳熊',
    level: 6,
    hp: 340,
    atk: 17,
    def: 32,
    mdef: 10,
    element: { type: 'earth', level: 1 },
    race: 'brute',
    size: 'large',
    baseExp: 52,
    jobExp: 34,
    isBoss: false,
    drops: [
      { name: '熊掌', rate: 0.35 },
      { name: '蜂蜜罐', rate: 0.18 },
      { name: '大腳熊卡片', rate: 0.05, isCard: true },
    ],
    zone: 'southwind',
    naturalFacing: -1,
    moveSpeed: 2.75,
  },
  1096: {
    id: 1096,
    name: '天使波利',
    level: 8,
    hp: 620,
    atk: 20,
    def: 38,
    mdef: 45,
    element: { type: 'holy', level: 4 },
    race: 'angel',
    size: 'medium',
    baseExp: 98,
    jobExp: 72,
    isBoss: false,
    drops: [
      { name: '天使髮圈', rate: 0.14 },
      { name: '白色藥水', rate: 0.32 },
      { name: '天使波利卡片', rate: 0.06, isCard: true },
    ],
    zone: 'southwind',
    naturalFacing: -1,
    moveSpeed: 3.1,
  },
  1059: {
    id: 1059,
    name: '蜂后',
    level: 10,
    hp: 690,
    atk: 22,
    def: 40,
    mdef: 48,
    element: { type: 'wind', level: 4 },
    race: 'insect',
    size: 'small',
    baseExp: 112,
    jobExp: 84,
    isBoss: false,
    drops: [
      { name: '蜂后皇冠', rate: 0.15 },
      { name: '皇家蜂王乳', rate: 0.3 },
      { name: '蜂后卡片', rate: 0.06, isCard: true },
    ],
    zone: 'southwind',
    naturalFacing: -1,
    moveSpeed: 3.55,
  },
  3810: {
    id: 3810,
    name: '波利之王',
    level: 12,
    hp: 2600,
    atk: 26,
    def: 48,
    mdef: 35,
    element: { type: 'neutral', level: 3 },
    race: 'plant',
    size: 'large',
    baseExp: 310,
    jobExp: 220,
    isBoss: true,
    drops: [
      { name: '波利王聖劍', rate: 0.35 },
      { name: '神之金屬', rate: 0.55 },
      { name: '波利之王卡片', rate: 0.12, isCard: true },
    ],
    zone: 'southwind',
    naturalFacing: -1,
    moveSpeed: 2.75,
  },

  // =========================================================
  // Zone 2: 翡翠水境 (Emerald Lake) — Shallow Lagoons / Crystal / Water & Frost
  // =========================================================
  1120: {
    id: 1120,
    name: '幽靈波利',
    level: 11,
    hp: 340,
    atk: 19,
    def: 25,
    mdef: 45,
    element: { type: 'ghost', level: 4 },
    race: 'demon',
    size: 'medium',
    baseExp: 64,
    jobExp: 44,
    isBoss: false,
    drops: [
      { name: '幽靈布料', rate: 0.3 },
      { name: '藍色魔力礦石', rate: 0.25 },
      { name: '幽靈波利卡片', rate: 0.05, isCard: true },
    ],
    zone: 'emerald_lake',
    naturalFacing: -1,
    moveSpeed: 3.05,
  },
  1065: {
    id: 1065,
    name: '海神史特盧夫',
    level: 13,
    hp: 390,
    atk: 21,
    def: 36,
    mdef: 32,
    element: { type: 'water', level: 3 },
    race: 'fish',
    size: 'large',
    baseExp: 68,
    jobExp: 48,
    isBoss: false,
    drops: [
      { name: '人魚三叉戟', rate: 0.18 },
      { name: '水靈原石', rate: 0.26 },
      { name: '史特盧夫卡片', rate: 0.05, isCard: true },
    ],
    zone: 'emerald_lake',
    naturalFacing: -1,
    moveSpeed: 2.85,
  },
  1312: {
    id: 1312,
    name: '烏龜將軍',
    level: 14,
    hp: 460,
    atk: 22,
    def: 68,
    mdef: 28,
    element: { type: 'earth', level: 2 },
    race: 'brute',
    size: 'large',
    baseExp: 74,
    jobExp: 52,
    isBoss: false,
    drops: [
      { name: '堅硬龜殼', rate: 0.35 },
      { name: '鋁', rate: 0.24 },
      { name: '烏龜將軍卡片', rate: 0.05, isCard: true },
    ],
    zone: 'emerald_lake',
    naturalFacing: -1,
    moveSpeed: 2.45,
  },
  1630: {
    id: 1630,
    name: '白素貞',
    level: 15,
    hp: 410,
    atk: 23,
    def: 34,
    mdef: 52,
    element: { type: 'wind', level: 3 },
    race: 'demihuman',
    size: 'large',
    baseExp: 78,
    jobExp: 56,
    isBoss: false,
    drops: [
      { name: '仙女羽衣', rate: 0.2 },
      { name: '天地樹芽', rate: 0.25 },
      { name: '白素貞卡片', rate: 0.05, isCard: true },
    ],
    zone: 'emerald_lake',
    naturalFacing: -1,
    moveSpeed: 3.0,
  },
  20774: {
    id: 20774,
    name: '聖泉祈福天使',
    level: 16,
    hp: 430,
    atk: 24,
    def: 38,
    mdef: 54,
    element: { type: 'holy', level: 2 },
    race: 'angel',
    size: 'medium',
    baseExp: 82,
    jobExp: 60,
    isBoss: false,
    drops: [
      { name: '聖水', rate: 0.34 },
      { name: '天使之羽', rate: 0.22 },
      { name: '祈福天使卡片', rate: 0.05, isCard: true },
    ],
    zone: 'emerald_lake',
    naturalFacing: 1,
    moveSpeed: 3.15,
  },
  1252: {
    id: 1252,
    name: '冰晶狼王·卡崙',
    level: 18,
    hp: 940,
    atk: 27,
    def: 52,
    mdef: 42,
    element: { type: 'water', level: 4 },
    race: 'brute',
    size: 'large',
    baseExp: 145,
    jobExp: 105,
    isBoss: false,
    drops: [
      { name: '卡崙之牙', rate: 0.28 },
      { name: '冰晶寶石', rate: 0.32 },
      { name: '卡崙卡片', rate: 0.07, isCard: true },
    ],
    zone: 'emerald_lake',
    naturalFacing: -1,
    moveSpeed: 3.3,
  },
  2529: {
    id: 2529,
    name: '深淵巨蟒女王',
    level: 20,
    hp: 3600,
    atk: 31,
    def: 58,
    mdef: 48,
    element: { type: 'poison', level: 3 },
    race: 'insect',
    size: 'large',
    baseExp: 380,
    jobExp: 270,
    isBoss: true,
    drops: [
      { name: '巨蟒女王蛇皮', rate: 0.42 },
      { name: '濃縮鋁', rate: 0.5 },
      { name: '巨蟒女王卡片', rate: 0.12, isCard: true },
    ],
    zone: 'emerald_lake',
    naturalFacing: -1,
    moveSpeed: 2.9,
  },

  // =========================================================
  // Zone 3: 烈焰赤谷 (Flame Canyon) — Lava Trenches / Fire, Demon & Dragon
  // =========================================================
  1101: {
    id: 1101,
    name: '小巴風特',
    level: 19,
    hp: 420,
    atk: 25,
    def: 34,
    mdef: 26,
    element: { type: 'shadow', level: 1 },
    race: 'demon',
    size: 'small',
    baseExp: 84,
    jobExp: 60,
    isBoss: false,
    drops: [
      { name: '惡魔角', rate: 0.35 },
      { name: '伊克德拉希爾樹葉', rate: 0.22 },
      { name: '小巴風特卡片', rate: 0.05, isCard: true },
    ],
    zone: 'flame_canyon',
    naturalFacing: -1,
    moveSpeed: 3.55,
  },
  1385: {
    id: 1385,
    name: '火焰畢帝特飛龍',
    level: 21,
    hp: 460,
    atk: 27,
    def: 42,
    mdef: 32,
    element: { type: 'fire', level: 2 },
    race: 'dragon',
    size: 'small',
    baseExp: 90,
    jobExp: 65,
    isBoss: false,
    drops: [
      { name: '龍之鱗片', rate: 0.34 },
      { name: '火靈原石', rate: 0.24 },
      { name: '飛龍卡片', rate: 0.05, isCard: true },
    ],
    zone: 'flame_canyon',
    naturalFacing: -1,
    moveSpeed: 3.3,
  },
  1366: {
    id: 1366,
    name: '熔岩巨石',
    level: 22,
    hp: 580,
    atk: 29,
    def: 76,
    mdef: 24,
    element: { type: 'fire', level: 4 },
    race: 'formless',
    size: 'large',
    baseExp: 98,
    jobExp: 70,
    isBoss: false,
    drops: [
      { name: '燃燒心臟', rate: 0.38 },
      { name: '神之金屬原石', rate: 0.28 },
      { name: '熔岩巨石卡片', rate: 0.05, isCard: true },
    ],
    zone: 'flame_canyon',
    naturalFacing: -1,
    moveSpeed: 2.35,
  },
  1283: {
    id: 1283,
    name: '奇美拉',
    level: 24,
    hp: 620,
    atk: 31,
    def: 52,
    mdef: 36,
    element: { type: 'fire', level: 3 },
    race: 'brute',
    size: 'large',
    baseExp: 108,
    jobExp: 78,
    isBoss: false,
    drops: [
      { name: '奇美拉之爪', rate: 0.3 },
      { name: '紅寶石', rate: 0.24 },
      { name: '奇美拉卡片', rate: 0.05, isCard: true },
    ],
    zone: 'flame_canyon',
    naturalFacing: -1,
    moveSpeed: 3.15,
  },
  1098: {
    id: 1098,
    name: '安畢斯',
    level: 25,
    hp: 650,
    atk: 32,
    def: 54,
    mdef: 48,
    element: { type: 'undead', level: 2 },
    race: 'demihuman',
    size: 'large',
    baseExp: 118,
    jobExp: 86,
    isBoss: false,
    drops: [
      { name: '神官權杖', rate: 0.2 },
      { name: '天地樹果實', rate: 0.24 },
      { name: '安畢斯卡片', rate: 0.05, isCard: true },
    ],
    zone: 'flame_canyon',
    naturalFacing: -1,
    moveSpeed: 3.05,
  },
  1039: {
    id: 1039,
    name: '魔神巴風特',
    level: 27,
    hp: 1250,
    atk: 35,
    def: 62,
    mdef: 56,
    element: { type: 'shadow', level: 3 },
    race: 'demon',
    size: 'large',
    baseExp: 185,
    jobExp: 135,
    isBoss: false,
    drops: [
      { name: '巴風特山羊角', rate: 0.26 },
      { name: '死神大鐮', rate: 0.16 },
      { name: '巴風特卡片', rate: 0.07, isCard: true },
    ],
    zone: 'flame_canyon',
    naturalFacing: -1,
    moveSpeed: 3.35,
  },
  1719: {
    id: 1719,
    name: '紅蓮魔龍·迪塔勒',
    level: 30,
    hp: 4600,
    atk: 38,
    def: 72,
    mdef: 64,
    element: { type: 'fire', level: 4 },
    race: 'dragon',
    size: 'large',
    baseExp: 460,
    jobExp: 340,
    isBoss: true,
    drops: [
      { name: '魔龍逆鱗', rate: 0.45 },
      { name: '濃縮神之金屬', rate: 0.52 },
      { name: '迪塔勒魔龍卡片', rate: 0.12, isCard: true },
    ],
    zone: 'flame_canyon',
    naturalFacing: -1,
    moveSpeed: 2.95,
  },

  // =========================================================
  // Zone 4: 雷雲祭壇 (Thunder Altar) — Twilight Storm Ruins / Undead, Angel & MVP
  // =========================================================
  1509: {
    id: 1509,
    name: '萬聖魔靈·魯德',
    level: 28,
    hp: 540,
    atk: 31,
    def: 42,
    mdef: 46,
    element: { type: 'undead', level: 1 },
    race: 'undead',
    size: 'small',
    baseExp: 115,
    jobExp: 84,
    isBoss: false,
    drops: [
      { name: '南瓜提燈', rate: 0.34 },
      { name: '暗影寶珠', rate: 0.22 },
      { name: '魯德卡片', rate: 0.05, isCard: true },
    ],
    zone: 'thunder_altar',
    naturalFacing: -1,
    moveSpeed: 3.25,
  },
  1191: {
    id: 1191,
    name: '遠古魔書寶箱',
    level: 29,
    hp: 590,
    atk: 33,
    def: 66,
    mdef: 52,
    element: { type: 'neutral', level: 3 },
    race: 'formless',
    size: 'medium',
    baseExp: 122,
    jobExp: 90,
    isBoss: false,
    drops: [
      { name: '古老神秘紫箱', rate: 0.3 },
      { name: '黃金', rate: 0.25 },
      { name: '魔書寶箱卡片', rate: 0.06, isCard: true },
    ],
    zone: 'thunder_altar',
    naturalFacing: 1,
    moveSpeed: 3.4,
  },
  1131: {
    id: 1131,
    name: '幻影魔卡·小丑',
    level: 31,
    hp: 660,
    atk: 34,
    def: 48,
    mdef: 60,
    element: { type: 'wind', level: 4 },
    race: 'demihuman',
    size: 'large',
    baseExp: 132,
    jobExp: 96,
    isBoss: false,
    drops: [
      { name: '命運塔羅牌', rate: 0.28 },
      { name: '風靈礦石', rate: 0.24 },
      { name: '小丑卡片', rate: 0.05, isCard: true },
    ],
    zone: 'thunder_altar',
    naturalFacing: -1,
    moveSpeed: 3.2,
  },
  20844: {
    id: 20844,
    name: '星霆審判天使',
    level: 33,
    hp: 710,
    atk: 36,
    def: 56,
    mdef: 68,
    element: { type: 'holy', level: 3 },
    race: 'angel',
    size: 'medium',
    baseExp: 142,
    jobExp: 104,
    isBoss: false,
    drops: [
      { name: '聖堂光羽', rate: 0.3 },
      { name: '天地樹果實', rate: 0.24 },
      { name: '審判天使卡片', rate: 0.05, isCard: true },
    ],
    zone: 'thunder_altar',
    naturalFacing: -1,
    moveSpeed: 3.15,
  },
  1219: {
    id: 1219,
    name: '深淵騎士',
    level: 35,
    hp: 860,
    atk: 38,
    def: 78,
    mdef: 56,
    element: { type: 'shadow', level: 4 },
    race: 'demihuman',
    size: 'large',
    baseExp: 165,
    jobExp: 120,
    isBoss: false,
    drops: [
      { name: '深淵騎槍', rate: 0.24 },
      { name: '神之金屬', rate: 0.35 },
      { name: '深淵騎士卡片', rate: 0.07, isCard: true },
    ],
    zone: 'thunder_altar',
    naturalFacing: -1,
    moveSpeed: 3.1,
  },
  1751: {
    id: 1751,
    name: '巴基力·蘭特克莉斯',
    level: 38,
    hp: 1580,
    atk: 42,
    def: 74,
    mdef: 82,
    element: { type: 'holy', level: 4 },
    race: 'angel',
    size: 'large',
    baseExp: 240,
    jobExp: 180,
    isBoss: false,
    drops: [
      { name: '巴基力之盾', rate: 0.22 },
      { name: '女武神羽冠', rate: 0.25 },
      { name: '蘭特克莉斯卡片', rate: 0.08, isCard: true },
    ],
    zone: 'thunder_altar',
    naturalFacing: -1,
    moveSpeed: 3.4,
  },
  1373: {
    id: 1373,
    name: '死靈騎士·冥淵領主',
    level: 42,
    hp: 5800,
    atk: 45,
    def: 84,
    mdef: 76,
    element: { type: 'shadow', level: 4 },
    race: 'undead',
    size: 'large',
    baseExp: 560,
    jobExp: 420,
    isBoss: true,
    drops: [
      { name: '死靈騎士破滅槍', rate: 0.45 },
      { name: '冥王頭盔', rate: 0.38 },
      { name: '死靈騎士卡片', rate: 0.14, isCard: true },
    ],
    zone: 'thunder_altar',
    naturalFacing: -1,
    moveSpeed: 3.05,
  },
};

export const ZONE_RO_MOBS: Record<ZoneId, number[]> = {
  southwind: [1062, 1004, 1010, 1060, 1096, 1059, 3810],
  emerald_lake: [1120, 1065, 1312, 1630, 20774, 1252, 2529],
  flame_canyon: [1101, 1385, 1366, 1283, 1098, 1039, 1719],
  thunder_altar: [1509, 1191, 1131, 20844, 1219, 1751, 1373],
};

export function getRoMobById(mobId: number): RoMobRecord {
  const rec = RO_MOB_DB[mobId];
  if (!rec) {
    return RO_MOB_DB[1062];
  }
  return rec;
}
