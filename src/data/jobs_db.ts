import type { HeroClassId } from '../types';
import type { RoElementType, RoSize } from './mob_db';

export type SixStatKey = 'str' | 'agi' | 'vit' | 'int' | 'dex' | 'luk';
export type SixStats = Record<SixStatKey, number>;
export type JobTier = 1 | 2 | 3;
export type GemTier = 1 | 2 | 3;

export const SIX_STAT_ORDER: readonly SixStatKey[] = ['str', 'agi', 'vit', 'int', 'dex', 'luk'] as const;

export const SIX_STAT_META: Record<SixStatKey, { short: string; label: string; desc: string }> = {
  str: { short: 'STR', label: '力量', desc: '提升物理攻擊 ATK 與武器負重威力' },
  agi: { short: 'AGI', label: '敏捷', desc: '大幅提升攻速 ASPD 與閃避迴避率' },
  vit: { short: 'VIT', label: '體質', desc: '大幅提升 MaxHP 上限與物理減傷' },
  int: { short: 'INT', label: '智力', desc: '大幅提升魔法攻擊 MATK、MaxSP 與回魔' },
  dex: { short: 'DEX', label: '靈巧', desc: '提升遠距物理 ATK、技能冷卻縮減與命中' },
  luk: { short: 'LUK', label: '幸運', desc: '提升暴擊率 CRIT% 與小額雙攻加成' },
};

export interface RoJobSchoolDef {
  id: string;
  name: string;
  subtitle: string;
  isRecommended: boolean;
  recommendedTag: string;
  weaponKey: string;
  statWeights: SixStats;
  recommendedSkills: Record<string, number>;
  /** 10 slots: 0..4 = Page 1, 5..9 = Page 2 (null = empty slot) */
  recommendedHotbar: Array<string | null>;
  recommendedAffixes: [string, string];
  recommendedGemSetId: RoGemSetId;
}

export interface RoStatScalingDef {
  strToAtk: number;
  dexToAtk: number;
  intToMatk: number;
  agiToAspdPct: number;
  vitToHp: number;
  vitToDefPct: number;
  dexToCdrPct: number;
  lukToCritPct: number;
  lukToAtk: number;
}

export interface RoWeaponSizeProfile {
  key: string;
  name: string;
  damageNote: string;
  mod: Record<RoSize, number>;
}

export interface RoTraitDef {
  id: string;
  name: string;
  icon: string;
  desc: string;
}

export type SkillArchetype =
  | 'dash'
  | 'projectile'
  | 'aoe_burst'
  | 'clone_rush'
  | 'vortex_pillar'
  | 'heal_sanctuary'
  | 'buff_aura'
  | 'passive';

export interface RoSkillDef {
  id: string;
  name: string;
  tier: JobTier;
  col: 0 | 1 | 2 | 3 | 4;
  icon: string;
  maxLv: number;
  prereq: { skillId: string; lv: number } | null;
  element: RoElementType;
  type: 'active' | 'passive' | 'buff';
  damageKind: 'physical' | 'magical' | 'hybrid';
  archetype: SkillArchetype;
  /** Base Lv.1 % multiplier (180 = 180% ATK/MATK) */
  multiplier: number;
  /** Extra % multiplier added per level above Lv.1 */
  perLvMultiplier: number;
  cooldown: number;
  spCost: number;
  desc: string;
}

export interface RoAffixDef {
  id: string;
  name: string;
  schoolHint: string;
  icon: string;
  color: string;
  desc: string;
}

export type GemId =
  | 'ruby'
  | 'str_gem'
  | 'agi_gem'
  | 'vit_gem'
  | 'int_gem'
  | 'dex_gem'
  | 'luk_gem'
  | 'soul_gem'
  | 'pierce_gem'
  | 'arcane_gem';

export interface RoGemDef {
  id: GemId;
  name: string;
  icon: string;
  color: string;
  desc: string;
  perTierText: [string, string, string];
}

export type RoGemSetId = 'burst_speed' | 'unyielding' | 'fighting_pierce' | 'elemental_sage';

export interface RoGemSetTierBonus {
  tier: GemTier;
  title: string;
  summary: string;
  atkFlat: number;
  matkFlat: number;
  atkPct: number;
  matkPct: number;
  aspdPct: number;
  critPct: number;
  hpPct: number;
  dmgRedPct: number;
  hpRegenPct: number;
  ignoreDefPct: number;
  ignoreMdefPct: number;
  elemBonusPct: number;
  cdrPct: number;
  bonusStats: Partial<SixStats>;
}

export interface RoGemSetDef {
  id: RoGemSetId;
  name: string;
  icon: string;
  color: string;
  requiredGems: [GemId, GemId, GemId];
  tiers: [RoGemSetTierBonus, RoGemSetTierBonus, RoGemSetTierBonus];
}

export interface GemSlotSave {
  gemId: GemId;
  tier: GemTier;
}

export interface ClassBuildSave {
  schoolId: string;
  skillLevels: Record<string, number>;
  hotbar: Array<string | null>;
  affixes: string[];
  gemSlots: [GemSlotSave, GemSlotSave, GemSlotSave];
  stats: SixStats;
}

export interface RoJobConfig {
  id: HeroClassId;
  name: string;
  tierNames: [string, string, string];
  tierTitle: string;
  companionName: string;
  schools: RoJobSchoolDef[];
  statScaling: RoStatScalingDef;
  weaponSizeMod: RoWeaponSizeProfile[];
  traits: [RoTraitDef, RoTraitDef, RoTraitDef, RoTraitDef];
  skillTree: RoSkillDef[];
  affixes: [RoAffixDef, RoAffixDef, RoAffixDef, RoAffixDef];
  gemSets: readonly RoGemSetDef[];
}

export const RO_GEMS: Record<GemId, RoGemDef> = {
  ruby: {
    id: 'ruby',
    name: '紅寶石',
    icon: '♦️',
    color: '#fb7185',
    desc: '基礎物理攻撃強化寶石',
    perTierText: ['ATK +8', 'ATK +18', 'ATK +32'],
  },
  str_gem: {
    id: 'str_gem',
    name: '力量寶石',
    icon: '🔶',
    color: '#f97316',
    desc: '賦予純粹肌肉與斬擊爆發力',
    perTierText: ['STR +3', 'STR +6', 'STR +11'],
  },
  agi_gem: {
    id: 'agi_gem',
    name: '敏捷寶石',
    icon: '🍃',
    color: '#34d399',
    desc: '提升連擊出手節奏與身法速度',
    perTierText: ['AGI +3', 'AGI +6', 'AGI +11'],
  },
  vit_gem: {
    id: 'vit_gem',
    name: '體力寶石',
    icon: '🛡️',
    color: '#4ade80',
    desc: '強化體格、最大生命與抗打擊力',
    perTierText: ['VIT +3', 'VIT +6', 'VIT +11'],
  },
  int_gem: {
    id: 'int_gem',
    name: '智力寶石',
    icon: '🔷',
    color: '#38bdf8',
    desc: '濃縮元素魔力與法術穿透潛能',
    perTierText: ['INT +3', 'INT +6', 'INT +11'],
  },
  dex_gem: {
    id: 'dex_gem',
    name: '靈巧寶石',
    icon: '🎯',
    color: '#2dd4bf',
    desc: '縮減技能冷卻並提升精準詠唱',
    perTierText: ['DEX +3', 'DEX +6', 'DEX +11'],
  },
  luk_gem: {
    id: 'luk_gem',
    name: '幸運寶石',
    icon: '🍀',
    color: '#facc15',
    desc: '牽引幸運星芒提升會心暴擊',
    perTierText: ['LUK +3', 'LUK +6', 'LUK +11'],
  },
  soul_gem: {
    id: 'soul_gem',
    name: '靈魂寶石',
    icon: '💚',
    color: '#10b981',
    desc: '賦予生命再生與不屈護體氣息',
    perTierText: ['MaxHP +6%', 'MaxHP +12%', 'MaxHP +20%'],
  },
  pierce_gem: {
    id: 'pierce_gem',
    name: '神賜貫穿石',
    icon: '⚔️',
    color: '#e11d48',
    desc: '無視部分魔物物理護甲',
    perTierText: ['忽視物防 +6%', '忽視物防 +12%', '忽視物防 +18%'],
  },
  arcane_gem: {
    id: 'arcane_gem',
    name: '奧秘魔晶',
    icon: '🔮',
    color: '#a855f7',
    desc: '純淨魔導晶核，直接增強 MATK',
    perTierText: ['MATK +10', 'MATK +22', 'MATK +38'],
  },
};

export const RO_GEM_SETS: readonly RoGemSetDef[] = [
  {
    id: 'burst_speed',
    name: '爆發速度',
    icon: '⚡',
    color: '#f59e0b',
    requiredGems: ['ruby', 'str_gem', 'luk_gem'],
    tiers: [
      {
        tier: 1,
        title: '爆發速度 I',
        summary: 'ATK +12 · CRIT +4% · ASPD +10%',
        atkFlat: 12,
        matkFlat: 0,
        atkPct: 0.03,
        matkPct: 0,
        aspdPct: 0.1,
        critPct: 0.04,
        hpPct: 0,
        dmgRedPct: 0,
        hpRegenPct: 0,
        ignoreDefPct: 0,
        ignoreMdefPct: 0,
        elemBonusPct: 0,
        cdrPct: 0,
        bonusStats: { luk: 2 },
      },
      {
        tier: 2,
        title: '爆發速度 II',
        summary: 'ATK +26 · CRIT +8% · ASPD +20%',
        atkFlat: 26,
        matkFlat: 0,
        atkPct: 0.06,
        matkPct: 0,
        aspdPct: 0.2,
        critPct: 0.08,
        hpPct: 0,
        dmgRedPct: 0,
        hpRegenPct: 0,
        ignoreDefPct: 0,
        ignoreMdefPct: 0,
        elemBonusPct: 0,
        cdrPct: 0,
        bonusStats: { luk: 4, str: 2 },
      },
      {
        tier: 3,
        title: '爆發速度 III',
        summary: 'ATK +45 · CRIT +14% · ASPD +32% · 物傷 +10%',
        atkFlat: 45,
        matkFlat: 0,
        atkPct: 0.12,
        matkPct: 0,
        aspdPct: 0.32,
        critPct: 0.14,
        hpPct: 0,
        dmgRedPct: 0,
        hpRegenPct: 0,
        ignoreDefPct: 0.08,
        ignoreMdefPct: 0,
        elemBonusPct: 0,
        cdrPct: 0.04,
        bonusStats: { luk: 6, agi: 4 },
      },
    ],
  },
  {
    id: 'unyielding',
    name: '不屈之軀',
    icon: '🛡️',
    color: '#22c55e',
    requiredGems: ['ruby', 'vit_gem', 'soul_gem'],
    tiers: [
      {
        tier: 1,
        title: '不屈之軀 I',
        summary: 'VIT +4 · MaxHP +14% · 減傷 +6% · HP秒回 +1.2%',
        atkFlat: 8,
        matkFlat: 0,
        atkPct: 0.02,
        matkPct: 0,
        aspdPct: 0,
        critPct: 0,
        hpPct: 0.14,
        dmgRedPct: 0.06,
        hpRegenPct: 0.012,
        ignoreDefPct: 0,
        ignoreMdefPct: 0,
        elemBonusPct: 0,
        cdrPct: 0,
        bonusStats: { vit: 4 },
      },
      {
        tier: 2,
        title: '不屈之軀 II',
        summary: 'VIT +8 · MaxHP +26% · 減傷 +12% · HP秒回 +2.4%',
        atkFlat: 16,
        matkFlat: 0,
        atkPct: 0.05,
        matkPct: 0,
        aspdPct: 0,
        critPct: 0,
        hpPct: 0.26,
        dmgRedPct: 0.12,
        hpRegenPct: 0.024,
        ignoreDefPct: 0,
        ignoreMdefPct: 0,
        elemBonusPct: 0,
        cdrPct: 0,
        bonusStats: { vit: 8 },
      },
      {
        tier: 3,
        title: '不屈之軀 III',
        summary: 'VIT +14 · MaxHP +40% · 減傷 +20% · HP秒回 +3.8%',
        atkFlat: 28,
        matkFlat: 0,
        atkPct: 0.09,
        matkPct: 0,
        aspdPct: 0,
        critPct: 0,
        hpPct: 0.4,
        dmgRedPct: 0.2,
        hpRegenPct: 0.038,
        ignoreDefPct: 0,
        ignoreMdefPct: 0,
        elemBonusPct: 0,
        cdrPct: 0.05,
        bonusStats: { vit: 14 },
      },
    ],
  },
  {
    id: 'fighting_pierce',
    name: '鬥志貫穿',
    icon: '⚔️',
    color: '#e11d48',
    requiredGems: ['ruby', 'str_gem', 'pierce_gem'],
    tiers: [
      {
        tier: 1,
        title: '鬥志貫穿 I',
        summary: 'STR +4 · ATK +8% · 忽視物防 +15%',
        atkFlat: 14,
        matkFlat: 0,
        atkPct: 0.08,
        matkPct: 0,
        aspdPct: 0.03,
        critPct: 0.02,
        hpPct: 0,
        dmgRedPct: 0,
        hpRegenPct: 0,
        ignoreDefPct: 0.15,
        ignoreMdefPct: 0,
        elemBonusPct: 0,
        cdrPct: 0,
        bonusStats: { str: 4 },
      },
      {
        tier: 2,
        title: '鬥志貫穿 II',
        summary: 'STR +8 · ATK +15% · 忽視物防 +28%',
        atkFlat: 28,
        matkFlat: 0,
        atkPct: 0.15,
        matkPct: 0,
        aspdPct: 0.06,
        critPct: 0.04,
        hpPct: 0,
        dmgRedPct: 0,
        hpRegenPct: 0,
        ignoreDefPct: 0.28,
        ignoreMdefPct: 0,
        elemBonusPct: 0,
        cdrPct: 0,
        bonusStats: { str: 8 },
      },
      {
        tier: 3,
        title: '鬥志貫穿 III',
        summary: 'STR +14 · ATK +24% · 忽視物防 +45% · 近遠物傷飆升',
        atkFlat: 46,
        matkFlat: 0,
        atkPct: 0.24,
        matkPct: 0,
        aspdPct: 0.1,
        critPct: 0.06,
        hpPct: 0,
        dmgRedPct: 0,
        hpRegenPct: 0,
        ignoreDefPct: 0.45,
        ignoreMdefPct: 0,
        elemBonusPct: 0,
        cdrPct: 0.04,
        bonusStats: { str: 14 },
      },
    ],
  },
  {
    id: 'elemental_sage',
    name: '元素賢者',
    icon: '🔮',
    color: '#8b5cf6',
    requiredGems: ['arcane_gem', 'int_gem', 'dex_gem'],
    tiers: [
      {
        tier: 1,
        title: '元素賢者 I',
        summary: 'INT +4 · MATK +10% · 忽視魔防 +15% · CD縮減 +6%',
        atkFlat: 0,
        matkFlat: 16,
        atkPct: 0,
        matkPct: 0.1,
        aspdPct: 0,
        critPct: 0,
        hpPct: 0,
        dmgRedPct: 0,
        hpRegenPct: 0,
        ignoreDefPct: 0,
        ignoreMdefPct: 0.15,
        elemBonusPct: 0.1,
        cdrPct: 0.06,
        bonusStats: { int: 4 },
      },
      {
        tier: 2,
        title: '元素賢者 II',
        summary: 'INT +8 · MATK +18% · 忽視魔防 +28% · 屬剋 +20% · CD縮減 +12%',
        atkFlat: 0,
        matkFlat: 32,
        atkPct: 0,
        matkPct: 0.18,
        aspdPct: 0,
        critPct: 0,
        hpPct: 0,
        dmgRedPct: 0,
        hpRegenPct: 0,
        ignoreDefPct: 0,
        ignoreMdefPct: 0.28,
        elemBonusPct: 0.2,
        cdrPct: 0.12,
        bonusStats: { int: 8, dex: 3 },
      },
      {
        tier: 3,
        title: '元素賢者 III',
        summary: 'INT +14 · MATK +28% · 忽視魔防 +45% · 屬剋 +32% · CD縮減 +18%',
        atkFlat: 0,
        matkFlat: 54,
        atkPct: 0,
        matkPct: 0.28,
        aspdPct: 0.05,
        critPct: 0,
        hpPct: 0,
        dmgRedPct: 0,
        hpRegenPct: 0,
        ignoreDefPct: 0,
        ignoreMdefPct: 0.45,
        elemBonusPct: 0.32,
        cdrPct: 0.18,
        bonusStats: { int: 14, dex: 6 },
      },
    ],
  },
] as const;

export const RO_JOBS_DB: Record<HeroClassId, RoJobConfig> = {
  // =========================================================================
  // 1. KNIGHT 騎士（劍士 -> 騎士 -> 騎士領主）
  // =========================================================================
  knight: {
    id: 'knight',
    name: '聖殿騎士',
    tierNames: ['劍士', '騎士', '騎士領主'],
    tierTitle: '劍士 → 騎士 → 騎士領主',
    companionName: '蒼嵐大嘴鳥護衛',
    statScaling: {
      strToAtk: 11,
      dexToAtk: 1.5,
      intToMatk: 3,
      agiToAspdPct: 0.85,
      vitToHp: 34,
      vitToDefPct: 0.55,
      dexToCdrPct: 0.42,
      lukToCritPct: 0.42,
      lukToAtk: 0.21,
    },
    weaponSizeMod: [
      { key: '1h_sword', name: '單手劍（均衡型）', damageNote: '輕快揮砍兼顧防禦，對中型魔物無損', mod: { small: 0.75, medium: 1.0, large: 0.75 } },
      { key: '2h_sword', name: '雙手劍（敏劍）', damageNote: '高攻速揮砍與怪物互擊主力，對大型 100%', mod: { small: 0.75, medium: 0.75, large: 1.0 } },
      { key: 'spear', name: '長矛（槍騎）', damageNote: '連刺與螺旋擊刺專用，對大型魔物傷害滿額', mod: { small: 0.75, medium: 0.75, large: 1.0 } },
    ],
    traits: [
      { id: 'kn_t_ride', name: '騎乘術', icon: '🐎', desc: '移動速度 +10%，長矛對中型魔物體型補正由 75% 提升至 100%。' },
      { id: 'kn_t_unbreak', name: '堅不可摧', icon: '🛡️', desc: '最大生命值 +15%，物理受到傷害額外減免 10%。' },
      { id: 'kn_t_power', name: '巨力攻擊', icon: '💥', desc: '所有物理主動技能傷害倍率 +12%。' },
      { id: 'kn_t_veteran', name: '戰鬥老手', icon: '⚔️', desc: '雙手劍對中型魔物體型補正提升至 100%，並提升普攻揮砍範圍 +10%。' },
    ],
    skillTree: [
      // Tier 1: 劍士
      { id: 'kn_bash', name: '狂擊', tier: 1, col: 0, icon: '⚔️', maxLv: 10, prereq: null, element: 'neutral', type: 'active', damageKind: 'physical', archetype: 'dash', multiplier: 210, perLvMultiplier: 26, cooldown: 2.2, spCost: 14, desc: '蓄力沉重斬擊前方目標，對單體與近身敵群造成高倍率物理重擊。' },
      { id: 'kn_magnum', name: '怒爆', tier: 1, col: 1, icon: '🔥', maxLv: 10, prereq: null, element: 'fire', type: 'active', damageKind: 'physical', archetype: 'aoe_burst', multiplier: 235, perLvMultiplier: 28, cooldown: 4.5, spCost: 22, desc: '引爆火屬性衝擊波震飛周圍魔物，並於短時間內賦予武器烈焰共鳴。' },
      { id: 'kn_hprec', name: '快速回復', tier: 1, col: 2, icon: '💚', maxLv: 5, prereq: null, element: 'neutral', type: 'passive', damageKind: 'physical', archetype: 'passive', multiplier: 0, perLvMultiplier: 0, cooldown: 0, spCost: 0, desc: '被動：每秒持續回復 (0.5% × 等級) 最大生命值，並強化紅藥水回復量 +25%。' },
      { id: 'kn_berserk', name: '狂暴狀態', tier: 1, col: 3, icon: '💢', maxLv: 5, prereq: null, element: 'fire', type: 'buff', damageKind: 'physical', archetype: 'buff_aura', multiplier: 0, perLvMultiplier: 0, cooldown: 10, spCost: 20, desc: '點燃鬥氣戰意 12 秒，期間 ATK +22%（每級 +3%）。' },
      { id: 'kn_endure', name: '霸體', tier: 1, col: 4, icon: '🪨', maxLv: 5, prereq: null, element: 'earth', type: 'buff', damageKind: 'physical', archetype: 'buff_aura', multiplier: 0, perLvMultiplier: 0, cooldown: 12, spCost: 18, desc: '開啟 10 秒鋼鐵護體，受到傷害減免 +25% 並免疫擊退僵直。' },
      // Tier 2: 騎士
      { id: 'kn_sword_mast', name: '劍系熟練度', tier: 2, col: 0, icon: '🗡️', maxLv: 10, prereq: null, element: 'neutral', type: 'passive', damageKind: 'physical', archetype: 'passive', multiplier: 0, perLvMultiplier: 0, cooldown: 0, spCost: 0, desc: '被動：精熟雙手劍握法，永久提升面板 ATK +6/級 與雙手劍普攻傷害。' },
      { id: 'kn_quicken', name: '劍攻速提升', tier: 2, col: 1, icon: '⚡', maxLv: 5, prereq: { skillId: 'kn_sword_mast', lv: 2 }, element: 'wind', type: 'buff', damageKind: 'physical', archetype: 'buff_aura', multiplier: 0, perLvMultiplier: 0, cooldown: 11, spCost: 24, desc: '大幅提升揮劍速度 15 秒，ASPD +28%（每級 +4%）。' },
      { id: 'kn_bowling', name: '怪物互擊', tier: 2, col: 2, icon: '🌀', maxLv: 10, prereq: { skillId: 'kn_bash', lv: 3 }, element: 'wind', type: 'active', damageKind: 'physical', archetype: 'clone_rush', multiplier: 310, perLvMultiplier: 36, cooldown: 5.2, spCost: 28, desc: '高速劍風掀起連鎖撞擊旋渦，令範圍敵群互相撞擊造成多段爆發傷害。' },
      { id: 'kn_pierce', name: '連刺攻擊', tier: 2, col: 3, icon: '🔱', maxLv: 10, prereq: { skillId: 'kn_bash', lv: 2 }, element: 'neutral', type: 'active', damageKind: 'physical', archetype: 'dash', multiplier: 295, perLvMultiplier: 34, cooldown: 3.4, spCost: 24, desc: '向前突刺連續貫穿敵陣，對大型 MVP 與 Boss 魔物打出額外 25% 破甲倍傷。' },
      { id: 'kn_charge', name: '衝鋒攻擊', tier: 2, col: 4, icon: '🐎', maxLv: 5, prereq: { skillId: 'kn_endure', lv: 2 }, element: 'wind', type: 'active', damageKind: 'physical', archetype: 'dash', multiplier: 260, perLvMultiplier: 32, cooldown: 4.0, spCost: 20, desc: '化作蒼嵐劍影高速突進衝撞沿途敵人並附帶易傷擊飛。' },
      // Tier 3: 騎士領主
      { id: 'kn_aurablade', name: '靈氣劍', tier: 3, col: 0, icon: '✨', maxLv: 5, prereq: { skillId: 'kn_magnum', lv: 3 }, element: 'holy', type: 'buff', damageKind: 'physical', archetype: 'buff_aura', multiplier: 0, perLvMultiplier: 0, cooldown: 12, spCost: 28, desc: '劍身纏繞聖靈氣場 16 秒，所有普攻與劍技附加 18%（每級+3%）真實聖能傷害。' },
      { id: 'kn_concentrate', name: '集中攻擊', tier: 3, col: 1, icon: '🔥', maxLv: 5, prereq: { skillId: 'kn_quicken', lv: 2 }, element: 'fire', type: 'buff', damageKind: 'physical', archetype: 'buff_aura', multiplier: 0, perLvMultiplier: 0, cooldown: 14, spCost: 30, desc: '進入神貫狀態 14 秒：物理傷害倍率 +20%、CRIT +12%。' },
      { id: 'kn_traumatic', name: '傷害增壓', tier: 3, col: 2, icon: '🩸', maxLv: 5, prereq: { skillId: 'kn_sword_mast', lv: 3 }, element: 'shadow', type: 'active', damageKind: 'physical', archetype: 'clone_rush', multiplier: 360, perLvMultiplier: 42, cooldown: 6.4, spCost: 32, desc: '疾風重斬撕裂敵方防護，造成持續出血流血並提升後續物傷。' },
      { id: 'kn_spiral', name: '螺旋擊刺', tier: 3, col: 3, icon: '🌪️', maxLv: 5, prereq: { skillId: 'kn_pierce', lv: 3 }, element: 'water', type: 'active', damageKind: 'physical', archetype: 'vortex_pillar', multiplier: 520, perLvMultiplier: 65, cooldown: 9.2, spCost: 42, desc: '領主終極奧義：躍起凝結星河螺旋氣柱貫穿目標區域，捲入敵群重擊碾壓！' },
    ],
    affixes: [
      { id: 'kn_ash_magnum', name: '灰燼怒爆', schoolHint: '怒爆流', icon: '🌋', color: '#fb923c', desc: '怒爆與火系攻擊對目標施加【灰燼印記】（火傷 +24%），死亡時在 3D 原地爆開二次烈焰火環！' },
      { id: 'kn_auto_bowling', name: '自動連擊', schoolHint: '敏劍推薦', icon: '🌀', color: '#38bdf8', desc: '普攻命中時有 40% 機率（1 秒冷卻）自動觸發 3D【怪物互擊】雙旋風刀光連擊！' },
      { id: 'kn_sword_wave', name: '劍氣激盪', schoolHint: '靈氣劍推薦', icon: '🌊', color: '#2dd4bf', desc: '普攻疊加劍意持續回復 HP，且有 35% 機率向前射出 12m 直線 3D 青藍貫穿劍氣斬穿 5 敵！' },
      { id: 'kn_bleed_wound', name: '撕裂傷口', schoolHint: '槍騎推薦', icon: '🩸', color: '#fb7185', desc: '造成物理暴擊或穿刺技時，額外引爆破甲出血重擊並提升 18% 對大型 Boss 傷害。' },
    ],
    schools: [
      {
        id: 'agi_sword',
        name: '敏劍連擊',
        subtitle: '超高攻速＋自動互擊＆直線劍氣雙刷圖',
        isRecommended: true,
        recommendedTag: '★ 推薦割草',
        weaponKey: '2h_sword',
        statWeights: { str: 4, agi: 4, vit: 1, int: 0, dex: 1, luk: 2 },
        recommendedSkills: { kn_bash: 3, kn_magnum: 3, kn_berserk: 1, kn_sword_mast: 2, kn_quicken: 3, kn_bowling: 4, kn_pierce: 3, kn_aurablade: 2, kn_concentrate: 2, kn_spiral: 1 },
        recommendedHotbar: ['kn_bash', 'kn_magnum', 'kn_bowling', 'kn_quicken', 'kn_spiral', 'kn_aurablade', 'kn_concentrate', 'kn_berserk', 'kn_pierce', null],
        recommendedAffixes: ['kn_auto_bowling', 'kn_sword_wave'],
        recommendedGemSetId: 'burst_speed',
      },
      {
        id: 'spear_knight',
        name: '螺旋槍騎',
        subtitle: '連刺與螺旋擊刺超高單體／MVP 打王爆發',
        isRecommended: true,
        recommendedTag: '★ 推薦打王',
        weaponKey: 'spear',
        statWeights: { str: 5, agi: 2, vit: 2, int: 0, dex: 2, luk: 1 },
        recommendedSkills: { kn_bash: 3, kn_magnum: 3, kn_endure: 2, kn_berserk: 1, kn_sword_mast: 3, kn_pierce: 4, kn_charge: 2, kn_aurablade: 1, kn_traumatic: 2, kn_spiral: 3 },
        recommendedHotbar: ['kn_charge', 'kn_pierce', 'kn_traumatic', 'kn_aurablade', 'kn_spiral', 'kn_magnum', 'kn_berserk', 'kn_endure', 'kn_bash', null],
        recommendedAffixes: ['kn_bleed_wound', 'kn_ash_magnum'],
        recommendedGemSetId: 'fighting_pierce',
      },
      {
        id: 'vit_knight',
        name: '怒爆體騎',
        subtitle: '高血量霸體坦度＋灰燼怒爆群體清怪',
        isRecommended: false,
        recommendedTag: '高續戰坦',
        weaponKey: '1h_sword',
        statWeights: { str: 3, agi: 1, vit: 5, int: 0, dex: 1, luk: 1 },
        recommendedSkills: { kn_bash: 3, kn_magnum: 4, kn_hprec: 3, kn_berserk: 2, kn_endure: 3, kn_bowling: 3, kn_pierce: 3, kn_charge: 2, kn_aurablade: 1 },
        recommendedHotbar: ['kn_charge', 'kn_magnum', 'kn_bowling', 'kn_endure', 'kn_pierce', 'kn_berserk', 'kn_aurablade', 'kn_bash', null, null],
        recommendedAffixes: ['kn_ash_magnum', 'kn_sword_wave'],
        recommendedGemSetId: 'unyielding',
      },
    ],
    gemSets: RO_GEM_SETS,
  },

  // =========================================================================
  // 2. MAGE 法師（魔法師 -> 巫師 -> 超魔導師）
  // =========================================================================
  mage: {
    id: 'mage',
    name: '星詠魔導',
    tierNames: ['魔法師', '巫師', '超魔導師'],
    tierTitle: '魔法師 → 巫師 → 超魔導師',
    companionName: '星詠魔導書靈',
    statScaling: {
      strToAtk: 2,
      dexToAtk: 2,
      intToMatk: 12,
      agiToAspdPct: 0.5,
      vitToHp: 22,
      vitToDefPct: 0.4,
      dexToCdrPct: 0.72,
      lukToCritPct: 0.3,
      lukToAtk: 0.15,
    },
    weaponSizeMod: [
      { key: '2h_staff', name: '元素雙手魔杖', damageNote: '元素魔法攻擊完全無視目標小／中／大體型懲罰（100%）', mod: { small: 1.0, medium: 1.0, large: 1.0 } },
      { key: '1h_rod', name: '秘術單手短杖', damageNote: '法術 100% 無視體型；近身魔杖敲擊對大型 75%', mod: { small: 1.0, medium: 1.0, large: 0.75 } },
    ],
    traits: [
      { id: 'mg_t_mastery', name: '元素精通', icon: '🔮', desc: '全魔法技能傷害倍率 +15%，屬性相剋倍率額外 +12%。' },
      { id: 'mg_t_cast', name: '快速詠唱', icon: '⏱️', desc: '基礎技能冷卻恢復速度 +14%，DEX 縮減冷卻效益提升。' },
      { id: 'mg_t_surge', name: '魔力湧流', icon: '💧', desc: 'MaxSP +30%，每秒回復 2.5% MaxSP，解決技能耗魔困擾。' },
      { id: 'mg_t_pierce', name: '秘術穿透', icon: '✨', desc: '自動無視敵人 20% MDEF 魔法防禦。' },
    ],
    skillTree: [
      // T1: 魔法師
      { id: 'mg_firebolt', name: '火箭術', tier: 1, col: 0, icon: '🔥', maxLv: 10, prereq: null, element: 'fire', type: 'active', damageKind: 'magical', archetype: 'projectile', multiplier: 215, perLvMultiplier: 26, cooldown: 2.0, spCost: 14, desc: '凝結烈焰螺旋魔矢轟擊敵陣，對火弱點與不死魔物造成猛烈焚燒。' },
      { id: 'mg_coldbolt', name: '冰箭術', tier: 1, col: 1, icon: '❄️', maxLv: 10, prereq: null, element: 'water', type: 'active', damageKind: 'magical', archetype: 'projectile', multiplier: 215, perLvMultiplier: 26, cooldown: 2.0, spCost: 14, desc: '射出極寒冰矢貫穿敵人並附加 2 秒移動減速。' },
      { id: 'mg_lightbolt', name: '雷擊術', tier: 1, col: 2, icon: '⚡', maxLv: 10, prereq: null, element: 'wind', type: 'active', damageKind: 'magical', archetype: 'dash', multiplier: 225, perLvMultiplier: 28, cooldown: 2.2, spCost: 16, desc: '喚動蒼嵐落雷連環轟擊，剋制水系魔物。' },
      { id: 'mg_napalm', name: '心靈爆破', tier: 1, col: 3, icon: '🔮', maxLv: 5, prereq: null, element: 'ghost', type: 'active', damageKind: 'magical', archetype: 'aoe_burst', multiplier: 245, perLvMultiplier: 32, cooldown: 3.2, spCost: 18, desc: '超短冷卻念力爆震，清怪效率極高的泛用範圍念系轟炸。' },
      { id: 'mg_sprec', name: '禪心', tier: 1, col: 4, icon: '💧', maxLv: 5, prereq: null, element: 'neutral', type: 'passive', damageKind: 'magical', archetype: 'passive', multiplier: 0, perLvMultiplier: 0, cooldown: 0, spCost: 0, desc: '被動：強化精神凝集，每秒額外回復 (0.8% × 等級) SP 並提升青藍藥水效果 +30%。' },
      // T2: 巫師
      { id: 'mg_sightrasher', name: '火之獵殺', tier: 2, col: 0, icon: '☄️', maxLv: 10, prereq: { skillId: 'mg_firebolt', lv: 3 }, element: 'fire', type: 'active', damageKind: 'magical', archetype: 'aoe_burst', multiplier: 320, perLvMultiplier: 38, cooldown: 4.8, spCost: 26, desc: '召喚烈火炎環繞身綻放並擊退近身敵群。' },
      { id: 'mg_jupitel', name: '雷鳴術', tier: 2, col: 1, icon: '🌩️', maxLv: 10, prereq: { skillId: 'mg_lightbolt', lv: 3 }, element: 'wind', type: 'active', damageKind: 'magical', archetype: 'dash', multiplier: 310, perLvMultiplier: 36, cooldown: 3.8, spCost: 24, desc: '投射高壓雷球連環電擊目標並將敵陣擊退。' },
      { id: 'mg_stormgust', name: '暴風雪', tier: 2, col: 2, icon: '🌨️', maxLv: 10, prereq: { skillId: 'mg_coldbolt', lv: 3 }, element: 'water', type: 'active', damageKind: 'magical', archetype: 'vortex_pillar', multiplier: 440, perLvMultiplier: 52, cooldown: 7.5, spCost: 38, desc: '在戰場召喚覆蓋大範圍的極寒暴風雪，持續冰凍並重創所有水風弱點魔物。' },
      { id: 'mg_vermilion', name: '怒雷強擊', tier: 2, col: 3, icon: '⛈️', maxLv: 10, prereq: { skillId: 'mg_jupitel', lv: 2 }, element: 'wind', type: 'active', damageKind: 'magical', archetype: 'clone_rush', multiplier: 410, perLvMultiplier: 48, cooldown: 6.8, spCost: 36, desc: '召引高空怒雷星陣對場內多段轟炸，伴隨炫目紫青電弧。' },
      { id: 'mg_meteor', name: '隕石術', tier: 2, col: 4, icon: '🌋', maxLv: 10, prereq: { skillId: 'mg_sightrasher', lv: 2 }, element: 'fire', type: 'active', damageKind: 'magical', archetype: 'vortex_pillar', multiplier: 460, perLvMultiplier: 55, cooldown: 7.8, spCost: 40, desc: '呼喚天外巨型星火隕石轟砸戰場並留下灼燒震波。' },
      // T3: 超魔導師
      { id: 'mg_amplify', name: '魔力增幅', tier: 3, col: 0, icon: '👑', maxLv: 5, prereq: { skillId: 'mg_sprec', lv: 2 }, element: 'neutral', type: 'buff', damageKind: 'magical', archetype: 'buff_aura', multiplier: 0, perLvMultiplier: 0, cooldown: 12, spCost: 26, desc: '詠唱大魔導秘訣 14 秒：MATK +25%（每級+4%）、技能爆發飆升！' },
      { id: 'mg_souldrain', name: '吸魂術', tier: 3, col: 1, icon: '👻', maxLv: 5, prereq: { skillId: 'mg_sprec', lv: 3 }, element: 'ghost', type: 'passive', damageKind: 'magical', archetype: 'passive', multiplier: 0, perLvMultiplier: 0, cooldown: 0, spCost: 0, desc: '被動：擊倒魔物立即吸取 (4% × 等級) MaxSP 並額外提升 MATK。' },
      { id: 'mg_gravity', name: '重力原野', tier: 3, col: 2, icon: '🕳️', maxLv: 5, prereq: { skillId: 'mg_napalm', lv: 3 }, element: 'earth', type: 'active', damageKind: 'magical', archetype: 'vortex_pillar', multiplier: 430, perLvMultiplier: 50, cooldown: 7.0, spCost: 34, desc: '展開重力壓縮結界強力聚怪並對重甲魔物造成真實塌縮傷。' },
      { id: 'mg_comet', name: '毀滅彗星', tier: 3, col: 3, icon: '☄️', maxLv: 5, prereq: { skillId: 'mg_meteor', lv: 2 }, element: 'fire', type: 'active', damageKind: 'magical', archetype: 'vortex_pillar', multiplier: 580, perLvMultiplier: 70, cooldown: 10.0, spCost: 48, desc: '超魔導師禁咒：召喚星界彗星貫穿大地，引發慢動作引力坍縮與大爆炸！' },
    ],
    affixes: [
      { id: 'mg_frost_shatter', name: '極寒碎裂', schoolHint: '冰雷法推薦', icon: '❄️', color: '#60a5fa', desc: '冰水與暴風雪命中敵群凍結減速 45%，並有 50% 機率爆開 3D 極寒冰晶新星碎裂周圍目標！' },
      { id: 'mg_chain_meteor', name: '連環天火', schoolHint: '火地法推薦', icon: '☄️', color: '#fb923c', desc: '火系爆發與星火術炸開後，從高空連續墜落 3 顆 3D 小型天火隕石二次轟炸範圍敵人！' },
      { id: 'mg_thunder_arc', name: '雷鳴連鎖', schoolHint: '控場推薦', icon: '⚡', color: '#e879f9', desc: '技能暴擊或雷系命中時，必然彈跳 3D 紫青連鎖閃電至鄰近 3 隻魔物！' },
      { id: 'mg_gravity_abyss', name: '重力星淵', schoolHint: '念力法', icon: '🌌', color: '#a855f7', desc: '星盤／漩渦大招範圍擴大 40%，落地後殘留 4 秒星淵灼燒結界持續吸引並重創魔物！' },
    ],
    schools: [
      {
        id: 'ice_thunder',
        name: '冰雷控場法',
        subtitle: '暴風雪減速碎冰＋怒雷強擊高速清圖',
        isRecommended: true,
        recommendedTag: '★ 推薦控場',
        weaponKey: '2h_staff',
        statWeights: { str: 0, agi: 1, vit: 1, int: 6, dex: 4, luk: 0 },
        recommendedSkills: { mg_coldbolt: 3, mg_lightbolt: 3, mg_napalm: 3, mg_sprec: 3, mg_jupitel: 3, mg_stormgust: 3, mg_vermilion: 2, mg_amplify: 2, mg_gravity: 2 },
        recommendedHotbar: ['mg_lightbolt', 'mg_jupitel', 'mg_vermilion', 'mg_stormgust', 'mg_amplify', 'mg_coldbolt', 'mg_gravity', 'mg_napalm', null, null],
        recommendedAffixes: ['mg_frost_shatter', 'mg_thunder_arc'],
        recommendedGemSetId: 'elemental_sage',
      },
      {
        id: 'fire_meteor',
        name: '火地爆裂法',
        subtitle: '連環天火隕石＋毀滅彗星極致高傷轟炸',
        isRecommended: false,
        recommendedTag: '高爆焚毀',
        weaponKey: '2h_staff',
        statWeights: { str: 0, agi: 0, vit: 2, int: 6, dex: 4, luk: 0 },
        recommendedSkills: { mg_firebolt: 3, mg_napalm: 3, mg_sprec: 2, mg_sightrasher: 3, mg_meteor: 4, mg_amplify: 3, mg_gravity: 3, mg_comet: 3 },
        recommendedHotbar: ['mg_firebolt', 'mg_sightrasher', 'mg_meteor', 'mg_comet', 'mg_amplify', 'mg_gravity', 'mg_napalm', null, null, null],
        recommendedAffixes: ['mg_chain_meteor', 'mg_gravity_abyss'],
        recommendedGemSetId: 'elemental_sage',
      },
      {
        id: 'psychic_fast',
        name: '超魔念力流',
        subtitle: '極短 CD 心靈爆破與重力原野無限連發',
        isRecommended: false,
        recommendedTag: '短CD快刷',
        weaponKey: '1h_rod',
        statWeights: { str: 0, agi: 2, vit: 1, int: 5, dex: 5, luk: 0 },
        recommendedSkills: { mg_lightbolt: 3, mg_coldbolt: 3, mg_napalm: 4, mg_sprec: 3, mg_jupitel: 2, mg_stormgust: 1, mg_vermilion: 2, mg_amplify: 2, mg_souldrain: 1, mg_gravity: 3 },
        recommendedHotbar: ['mg_napalm', 'mg_gravity', 'mg_vermilion', 'mg_amplify', 'mg_stormgust', 'mg_lightbolt', 'mg_jupitel', 'mg_coldbolt', null, null],
        recommendedAffixes: ['mg_thunder_arc', 'mg_gravity_abyss'],
        recommendedGemSetId: 'elemental_sage',
      },
    ],
    gemSets: RO_GEM_SETS,
  },

  // =========================================================================
  // 3. ARCHER 弓箭手（弓箭手 -> 獵人 -> 神射手）
  // =========================================================================
  archer: {
    id: 'archer',
    name: '疾風遊俠',
    tierNames: ['弓箭手', '獵人', '神射手'],
    tierTitle: '弓箭手 → 獵人 → 神射手',
    companionName: '蒼空黃金獵鷹',
    statScaling: {
      strToAtk: 2,
      dexToAtk: 11,
      intToMatk: 4,
      agiToAspdPct: 0.95,
      vitToHp: 25,
      vitToDefPct: 0.4,
      dexToCdrPct: 0.52,
      lukToCritPct: 0.55,
      lukToAtk: 0.35,
    },
    weaponSizeMod: [
      { key: 'bow', name: '長弓 / 戰弓（ADL 流）', damageNote: '遠距極速射擊，對中小型魔物 100%、大型 75%', mod: { small: 1.0, medium: 1.0, large: 0.75 } },
      { key: 'crossbow', name: '十字巨弩（銳射流）', damageNote: '貫穿大型 Boss 滿額 100%，小型略微減損至 75%', mod: { small: 0.75, medium: 1.0, large: 1.0 } },
    ],
    traits: [
      { id: 'ar_t_eagle', name: '蒼鷹之眼', icon: '👁️', desc: '射程與普攻索敵距離 +22%，基礎攻速 +10%。' },
      { id: 'ar_t_falcon', name: '獵鷹契約', icon: '🦅', desc: '高幸運與攻速聯動黃金獵鷹隨行出擊，普攻自帶俯衝協戰。' },
      { id: 'ar_t_snipe', name: '百步穿楊', icon: '🎯', desc: '暴擊率額外 +8%，暴擊傷害倍率提升 +18%。' },
      { id: 'ar_t_wind', name: '疾風步法', icon: '🍃', desc: '閃避冷卻縮短，移動速度額外 +10%。' },
    ],
    skillTree: [
      // T1: 弓箭手
      { id: 'ar_owl', name: '鶚梟之眼', tier: 1, col: 0, icon: '🦉', maxLv: 5, prereq: null, element: 'neutral', type: 'passive', damageKind: 'physical', archetype: 'passive', multiplier: 0, perLvMultiplier: 0, cooldown: 0, spCost: 0, desc: '被動：永久提升靈巧 DEX +3/級，顯著增強面板 ATK 與命中率。' },
      { id: 'ar_vulture', name: '蒼鷹之眼', tier: 1, col: 1, icon: '🦅', maxLv: 5, prereq: { skillId: 'ar_owl', lv: 2 }, element: 'wind', type: 'passive', damageKind: 'physical', archetype: 'passive', multiplier: 0, perLvMultiplier: 0, cooldown: 0, spCost: 0, desc: '被動：擴大箭矢打擊範圍 +6%/級 並提升遠距傷害。' },
      { id: 'ar_double', name: '二連矢', tier: 1, col: 2, icon: '🏹', maxLv: 10, prereq: null, element: 'wind', type: 'active', damageKind: 'physical', archetype: 'projectile', multiplier: 240, perLvMultiplier: 28, cooldown: 2.0, spCost: 14, desc: '瞬息連發兩支高速貫穿箭矢重創前方敵群。' },
      { id: 'ar_shower', name: '箭雨', tier: 1, col: 3, icon: '🌧️', maxLv: 10, prereq: { skillId: 'ar_double', lv: 3 }, element: 'wind', type: 'active', damageKind: 'physical', archetype: 'aoe_burst', multiplier: 290, perLvMultiplier: 34, cooldown: 4.2, spCost: 22, desc: '向指定區域傾瀉狂風箭矢暴雨，大範圍擊退魔物群。' },
      { id: 'ar_improve', name: '心神凝聚', tier: 1, col: 4, icon: '✨', maxLv: 5, prereq: null, element: 'neutral', type: 'buff', damageKind: 'physical', archetype: 'buff_aura', multiplier: 0, perLvMultiplier: 0, cooldown: 12, spCost: 20, desc: '全神貫注 15 秒：AGI 與 DEX 提升，全面拉高 ATK +16% 與攻速！' },
      // T2: 獵人
      { id: 'ar_falcon', name: '馴鷹術', tier: 2, col: 0, icon: '🪶', maxLv: 5, prereq: { skillId: 'ar_improve', lv: 2 }, element: 'wind', type: 'passive', damageKind: 'hybrid', archetype: 'passive', multiplier: 0, perLvMultiplier: 0, cooldown: 0, spCost: 0, desc: '被動：與蒼空獵鷹建立契約，普攻有機率自動觸發獵鷹俯衝傷害。' },
      { id: 'ar_blitz', name: '閃電衝擊', tier: 2, col: 1, icon: '⚡', maxLv: 10, prereq: { skillId: 'ar_falcon', lv: 2 }, element: 'wind', type: 'active', damageKind: 'hybrid', archetype: 'clone_rush', multiplier: 325, perLvMultiplier: 38, cooldown: 4.5, spCost: 24, desc: '遣出獵鷹化作閃電疾影穿梭俯衝多段撕裂目標區域。' },
      { id: 'ar_blastmine', name: '爆散陷阱', tier: 2, col: 2, icon: '💣', maxLv: 10, prereq: null, element: 'fire', type: 'active', damageKind: 'magical', archetype: 'aoe_burst', multiplier: 330, perLvMultiplier: 40, cooldown: 4.8, spCost: 24, desc: '拋擲高爆火焰陷阱於敵群引爆烈焰風暴。' },
      { id: 'ar_freezetrap', name: '冰霜陷阱', tier: 2, col: 3, icon: '❄️', maxLv: 5, prereq: null, element: 'water', type: 'active', damageKind: 'magical', archetype: 'aoe_burst', multiplier: 260, perLvMultiplier: 35, cooldown: 5.0, spCost: 20, desc: '於地面引爆霜寒結界，造成水屬性傷害並凍結減速周圍敵人 3 秒。' },
      { id: 'ar_steelcrow', name: '鋼製喙', tier: 2, col: 4, icon: '🦅', maxLv: 5, prereq: { skillId: 'ar_blitz', lv: 2 }, element: 'neutral', type: 'passive', damageKind: 'hybrid', archetype: 'passive', multiplier: 0, perLvMultiplier: 0, cooldown: 0, spCost: 0, desc: '被動：大幅強化獵鷹爪喙威力，所有獵鷹協戰與突擊傷害 +10%/級。' },
      // T3: 神射手
      { id: 'ar_windwalk', name: '風之步', tier: 3, col: 0, icon: '💨', maxLv: 5, prereq: { skillId: 'ar_improve', lv: 3 }, element: 'wind', type: 'buff', damageKind: 'physical', archetype: 'buff_aura', multiplier: 0, perLvMultiplier: 0, cooldown: 14, spCost: 26, desc: '駕馭微風 15 秒：移速 +18%、閃避恢復極速化。' },
      { id: 'ar_truesight', name: '狙殺瞄準', tier: 3, col: 1, icon: '🌟', maxLv: 5, prereq: { skillId: 'ar_vulture', lv: 3 }, element: 'holy', type: 'buff', damageKind: 'physical', archetype: 'buff_aura', multiplier: 0, perLvMultiplier: 0, cooldown: 14, spCost: 30, desc: '神射手終極強化：全素質強化，CRIT +15% 且全傷害倍率 +20%。' },
      { id: 'ar_assault', name: '獵鷹突擊', tier: 3, col: 2, icon: '🦅', maxLv: 5, prereq: { skillId: 'ar_steelcrow', lv: 2 }, element: 'wind', type: 'active', damageKind: 'physical', archetype: 'dash', multiplier: 440, perLvMultiplier: 55, cooldown: 6.2, spCost: 34, desc: '與獵鷹合體疾掠衝刺，對沿途魔物發出粉碎護甲的貫穿衝擊！' },
      { id: 'ar_sharpshoot', name: '銳利射擊', tier: 3, col: 3, icon: '💫', maxLv: 5, prereq: { skillId: 'ar_double', lv: 4 }, element: 'wind', type: 'active', damageKind: 'physical', archetype: 'vortex_pillar', multiplier: 510, perLvMultiplier: 65, cooldown: 8.5, spCost: 42, desc: '拉滿星河神弓射出極限會心光矢，捲聚並貫爆全場敵群（高暴擊補正）！' },
    ],
    affixes: [
      { id: 'ar_star_rain', name: '群星箭雨', schoolHint: 'ADL 箭雨流', icon: '🌠', color: '#34d399', desc: '施放箭雨或重擊暴擊時，在目標區降下 3 秒持續切割的 3D 翠綠星芒箭雨陣！' },
      { id: 'ar_sky_falcon', name: '蒼穹鷹擊', schoolHint: 'ADL 鳥獵推薦', icon: '🦅', color: '#fbbf24', desc: '普攻命中時有 45% 機率（0.9 秒冷卻）召喚高空 3D 金翠獵鷹俯衝光束轟炸目標！' },
      { id: 'ar_pierce_gale', name: '貫雲銳射', schoolHint: '銳射流推薦', icon: '🏹', color: '#2dd4bf', desc: '二連矢與銳利射擊射出超長 3D 貫穿風矢光束，暴擊傷害額外 +25%！' },
      { id: 'ar_elem_trap', name: '元素爆破陷', schoolHint: '陷阱獵推薦', icon: '💥', color: '#fb923c', desc: '閃避時在原地留下一座 3D 感應星爆陣，炸飛並灼傷追擊過來的魔物群！' },
    ],
    schools: [
      {
        id: 'adl_falcon',
        name: 'ADL 鳥獵流',
        subtitle: '極限攻速暴擊平射＋蒼穹獵鷹俯衝自動轟炸',
        isRecommended: true,
        recommendedTag: '★ 推薦平射',
        weaponKey: 'bow',
        statWeights: { str: 0, agi: 4, vit: 1, int: 0, dex: 5, luk: 3 },
        recommendedSkills: { ar_owl: 2, ar_vulture: 3, ar_double: 4, ar_shower: 2, ar_improve: 3, ar_falcon: 2, ar_blitz: 2, ar_steelcrow: 2, ar_windwalk: 1, ar_truesight: 2, ar_sharpshoot: 1 },
        recommendedHotbar: ['ar_double', 'ar_shower', 'ar_blitz', 'ar_truesight', 'ar_sharpshoot', 'ar_improve', 'ar_windwalk', null, null, null],
        recommendedAffixes: ['ar_sky_falcon', 'ar_star_rain'],
        recommendedGemSetId: 'burst_speed',
      },
      {
        id: 'sharp_crit',
        name: '銳射狙擊流',
        subtitle: '十字巨弩滿額破甲＋超長貫雲光矢暴擊秒怪',
        isRecommended: false,
        recommendedTag: '穿透高爆',
        weaponKey: 'crossbow',
        statWeights: { str: 0, agi: 2, vit: 1, int: 0, dex: 6, luk: 4 },
        recommendedSkills: { ar_owl: 2, ar_vulture: 3, ar_double: 5, ar_shower: 1, ar_improve: 3, ar_falcon: 2, ar_blitz: 2, ar_steelcrow: 2, ar_truesight: 1, ar_assault: 1, ar_sharpshoot: 2 },
        recommendedHotbar: ['ar_double', 'ar_assault', 'ar_sharpshoot', 'ar_truesight', 'ar_improve', 'ar_shower', 'ar_blitz', null, null, null],
        recommendedAffixes: ['ar_pierce_gale', 'ar_star_rain'],
        recommendedGemSetId: 'fighting_pierce',
      },
      {
        id: 'trap_hunter',
        name: '元素陷阱獵',
        subtitle: '冰火雙陷阱控場＋靈敏閃避雙爆炸群傷',
        isRecommended: false,
        recommendedTag: '範圍控場',
        weaponKey: 'bow',
        statWeights: { str: 0, agi: 2, vit: 2, int: 4, dex: 4, luk: 1 },
        recommendedSkills: { ar_double: 3, ar_shower: 3, ar_improve: 3, ar_falcon: 2, ar_blitz: 2, ar_blastmine: 5, ar_freezetrap: 4, ar_windwalk: 2 },
        recommendedHotbar: ['ar_blastmine', 'ar_freezetrap', 'ar_shower', 'ar_blitz', 'ar_windwalk', 'ar_double', 'ar_improve', null, null, null],
        recommendedAffixes: ['ar_elem_trap', 'ar_star_rain'],
        recommendedGemSetId: 'elemental_sage',
      },
    ],
    gemSets: RO_GEM_SETS,
  },

  // =========================================================================
  // 4. ASSASSIN 刺客（盜賊 -> 刺客 -> 十字刺客）
  // =========================================================================
  assassin: {
    id: 'assassin',
    name: '影襲刺客',
    tierNames: ['盜賊', '刺客', '十字刺客'],
    tierTitle: '盜賊 → 刺客 → 十字刺客',
    companionName: '暗影瞬殺分身',
    statScaling: {
      strToAtk: 10,
      dexToAtk: 2,
      intToMatk: 5,
      agiToAspdPct: 1.0,
      vitToHp: 26,
      vitToDefPct: 0.45,
      dexToCdrPct: 0.48,
      lukToCritPct: 0.6,
      lukToAtk: 0.3,
    },
    weaponSizeMod: [
      { key: 'katar', name: '拳刃（爆爆刺）', damageNote: '自帶暴擊率翻倍機制！對中型 100%、小/大型 75%', mod: { small: 0.75, medium: 1.0, large: 0.75 } },
      { key: 'dual_dagger', name: '雙持短劍（雙刀刺）', damageNote: '高頻二刀連擊，小型 100%、中型 75%、大型 50%', mod: { small: 1.0, medium: 0.75, large: 0.5 } },
    ],
    traits: [
      { id: 'as_t_double', name: '二刀連擊', icon: '⚔️', desc: '普攻時有 35% 機率發動雙刀連擊（雙段傷害跳字！），且短劍對中型升為 100%。' },
      { id: 'as_t_katar', name: '拳刃暴擊翻倍', icon: '💥', desc: '裝備拳刃路線時基礎暴擊率直接翻倍（最高享受 +25% 額外 CRIT）。' },
      { id: 'as_t_evade', name: '殘影閃避', icon: '💨', desc: '閃避速度更快，且移速與閃避恢復率 +12%。' },
      { id: 'as_t_blood', name: '舞動血刃', icon: '🩸', desc: '致命暴擊與毒殺連段可觸發額外穿刺流血。' },
    ],
    skillTree: [
      // T1: 盜賊
      { id: 'as_double', name: '二刀連擊', tier: 1, col: 0, icon: '🗡️', maxLv: 5, prereq: null, element: 'neutral', type: 'passive', damageKind: 'physical', archetype: 'passive', multiplier: 0, perLvMultiplier: 0, cooldown: 0, spCost: 0, desc: '被動：普攻觸發二刀連擊額外多段跳字機率 +6%/級。' },
      { id: 'as_dodge', name: '殘影', tier: 1, col: 1, icon: '💨', maxLv: 5, prereq: null, element: 'wind', type: 'passive', damageKind: 'physical', archetype: 'passive', multiplier: 0, perLvMultiplier: 0, cooldown: 0, spCost: 0, desc: '被動：提升移速 +3%/級 與迴避閃電身法。' },
      { id: 'as_envenom', name: '施毒', tier: 1, col: 2, icon: '☠️', maxLv: 10, prereq: null, element: 'poison', type: 'active', damageKind: 'physical', archetype: 'dash', multiplier: 210, perLvMultiplier: 24, cooldown: 2.2, spCost: 14, desc: '附帶紫毒的迅捷背刺，對目標施加劇毒感染。' },
      { id: 'as_ambush', name: '隱匿突襲', tier: 1, col: 3, icon: '🌑', maxLv: 10, prereq: null, element: 'shadow', type: 'active', damageKind: 'physical', archetype: 'dash', multiplier: 245, perLvMultiplier: 28, cooldown: 3.4, spCost: 18, desc: '化身暗影閃至敵陣打出突襲爆擊並暈眩震退周圍敵人。' },
      { id: 'as_quickslash', name: '利刃連斬', tier: 1, col: 4, icon: '⚡', maxLv: 5, prereq: null, element: 'neutral', type: 'active', damageKind: 'physical', archetype: 'clone_rush', multiplier: 255, perLvMultiplier: 32, cooldown: 3.0, spCost: 16, desc: '快速交叉雙斬前方敵群。' },
      // T2: 刺客
      { id: 'as_katar', name: '拳刃修煉', tier: 2, col: 0, icon: '🦾', maxLv: 10, prereq: null, element: 'neutral', type: 'passive', damageKind: 'physical', archetype: 'passive', multiplier: 0, perLvMultiplier: 0, cooldown: 0, spCost: 0, desc: '被動：精煉拳刃殺人技，永久提升 ATK +7/級 與暴擊傷害。' },
      { id: 'as_sonic', name: '音速投擲', tier: 2, col: 1, icon: '🌪️', maxLv: 10, prereq: { skillId: 'as_katar', lv: 3 }, element: 'shadow', type: 'active', damageKind: 'physical', archetype: 'clone_rush', multiplier: 365, perLvMultiplier: 42, cooldown: 4.5, spCost: 26, desc: '刺客招牌極速 8 連擊暗影斬殺！幻化暗紫分身高速交叉突刺。' },
      { id: 'as_ep', name: '塗毒強化', tier: 2, col: 2, icon: '🧪', maxLv: 5, prereq: { skillId: 'as_envenom', lv: 3 }, element: 'poison', type: 'buff', damageKind: 'physical', archetype: 'buff_aura', multiplier: 0, perLvMultiplier: 0, cooldown: 12, spCost: 22, desc: '武器塗滿猛毒 14 秒：所有物理傷害轉為毒屬性增幅並附加中毒減防。' },
      { id: 'as_grimtooth', name: '無影之牙', tier: 2, col: 3, icon: '🗡️', maxLv: 10, prereq: { skillId: 'as_ambush', lv: 3 }, element: 'shadow', type: 'active', damageKind: 'physical', archetype: 'projectile', multiplier: 300, perLvMultiplier: 36, cooldown: 3.6, spCost: 24, desc: '從暗影地底刺出遠距離暗刃突刺波貫穿敵陣。' },
      { id: 'as_splasher', name: '毒性散播', tier: 2, col: 4, icon: '☣️', maxLv: 5, prereq: { skillId: 'as_ep', lv: 2 }, element: 'poison', type: 'active', damageKind: 'hybrid', archetype: 'aoe_burst', multiplier: 330, perLvMultiplier: 42, cooldown: 5.5, spCost: 28, desc: '引爆毒霧炸裂範圍，令範圍魔物同時染毒爆發。' },
      // T3: 十字刺客
      { id: 'as_advkatar', name: '高階拳刃', tier: 3, col: 0, icon: '💀', maxLv: 5, prereq: { skillId: 'as_katar', lv: 4 }, element: 'shadow', type: 'passive', damageKind: 'physical', archetype: 'passive', multiplier: 0, perLvMultiplier: 0, cooldown: 0, spCost: 0, desc: '被動：暴擊傷害額外 +8%/級 並大幅突破近戰斬殺上限。' },
      { id: 'as_edp', name: '致命塗毒', tier: 3, col: 1, icon: '☠️', maxLv: 5, prereq: { skillId: 'as_ep', lv: 3 }, element: 'poison', type: 'buff', damageKind: 'physical', archetype: 'buff_aura', multiplier: 0, perLvMultiplier: 0, cooldown: 15, spCost: 34, desc: '十字刺客禁藥：開啟 12 秒，面板 ATK 飆升 +42%（每級+6%）！' },
      { id: 'as_sbr', name: '心靈震波', tier: 3, col: 2, icon: '🟣', maxLv: 5, prereq: { skillId: 'as_envenom', lv: 4 }, element: 'ghost', type: 'active', damageKind: 'hybrid', archetype: 'projectile', multiplier: 440, perLvMultiplier: 55, cooldown: 5.0, spCost: 32, desc: '結合 ATK＋MATK 發射貫穿震波彈，專破高物理防禦重甲首領！' },
      { id: 'as_meteorassault', name: '黑暗瞬間', tier: 3, col: 3, icon: '🌑', maxLv: 5, prereq: { skillId: 'as_sonic', lv: 3 }, element: 'shadow', type: 'active', damageKind: 'physical', archetype: 'vortex_pillar', multiplier: 540, perLvMultiplier: 68, cooldown: 9.0, spCost: 42, desc: '奧義：瞬殺結界吸聚全場魔物，暗紫光刃貫天大爆破收尾！' },
    ],
    affixes: [
      { id: 'as_shadow_chain', name: '影刃連攜', schoolHint: '拳刃推薦', icon: '🗡️', color: '#c084fc', desc: '分身連擊技額外增加 +2 具暗紫影分身形成五芒星陣連刺，連擊段數暴增！' },
      { id: 'as_plague_burst', name: '瘟疫爆發', schoolHint: '劇毒流推薦', icon: '☣️', color: '#a855f7', desc: '中毒或毒殺的魔物死亡時，立刻在 3D 原地引爆 4.5m 紫毒新星傳染並炸傷周圍敵人！' },
      { id: 'as_blood_dance', name: '舞動血刃', schoolHint: '爆爆刺推薦', icon: '🩸', color: '#f43f5e', desc: '攻擊暴擊時 40% 機率爆開 3D 紫紅十字血刃重擊（180% ATK），同時吸血回復 6% HP！' },
      { id: 'as_phantom_step', name: '幻影瞬步', schoolHint: '雙刀流', icon: '💨', color: '#38bdf8', desc: '解鎖【二段閃避】（2 層充能），且閃避原地殘留爆發蒼紫毒爆殘影！' },
    ],
    schools: [
      {
        id: 'crit_katar',
        name: '爆爆拳刃刺',
        subtitle: '拳刃翻倍暴擊＋致命塗毒音速連斬秒殺流',
        isRecommended: true,
        recommendedTag: '★ 推薦爆發',
        weaponKey: 'katar',
        statWeights: { str: 4, agi: 4, vit: 1, int: 0, dex: 1, luk: 4 },
        recommendedSkills: { as_double: 1, as_dodge: 2, as_envenom: 3, as_ambush: 2, as_quickslash: 1, as_katar: 4, as_sonic: 3, as_ep: 3, as_advkatar: 2, as_edp: 1, as_meteorassault: 2 },
        recommendedHotbar: ['as_ambush', 'as_sonic', 'as_quickslash', 'as_edp', 'as_meteorassault', 'as_ep', 'as_envenom', null, null, null],
        recommendedAffixes: ['as_shadow_chain', 'as_blood_dance'],
        recommendedGemSetId: 'burst_speed',
      },
      {
        id: 'dual_dagger',
        name: '雙刀連斬刺',
        subtitle: '高速二刀連擊跳字＋幻影雙閃避割草',
        isRecommended: false,
        recommendedTag: '雙段快打',
        weaponKey: 'dual_dagger',
        statWeights: { str: 5, agi: 5, vit: 1, int: 0, dex: 2, luk: 1 },
        recommendedSkills: { as_double: 3, as_dodge: 3, as_envenom: 3, as_ambush: 3, as_quickslash: 3, as_katar: 3, as_sonic: 3, as_ep: 1, as_grimtooth: 1, as_meteorassault: 1 },
        recommendedHotbar: ['as_ambush', 'as_quickslash', 'as_grimtooth', 'as_ep', 'as_meteorassault', 'as_envenom', 'as_sonic', null, null, null],
        recommendedAffixes: ['as_phantom_step', 'as_blood_dance'],
        recommendedGemSetId: 'fighting_pierce',
      },
      {
        id: 'soul_poison',
        name: '心震劇毒刺',
        subtitle: '遠距破防心靈震波＋瘟疫爆破連鎖傳染',
        isRecommended: false,
        recommendedTag: '破防連爆',
        weaponKey: 'dual_dagger',
        statWeights: { str: 4, agi: 2, vit: 2, int: 4, dex: 2, luk: 1 },
        recommendedSkills: { as_envenom: 4, as_ambush: 3, as_ep: 3, as_grimtooth: 1, as_splasher: 3, as_katar: 3, as_sonic: 3, as_edp: 1, as_sbr: 2, as_meteorassault: 1 },
        recommendedHotbar: ['as_envenom', 'as_sbr', 'as_splasher', 'as_edp', 'as_meteorassault', 'as_ep', 'as_grimtooth', 'as_ambush', null, null],
        recommendedAffixes: ['as_plague_burst', 'as_shadow_chain'],
        recommendedGemSetId: 'elemental_sage',
      },
    ],
    gemSets: RO_GEM_SETS,
  },

  // =========================================================================
  // 5. PRIEST 祭司（服事 -> 牧師 -> 神官）
  // =========================================================================
  priest: {
    id: 'priest',
    name: '聖光神官',
    tierNames: ['服事', '牧師', '神官'],
    tierTitle: '服事 → 牧師 → 神官',
    companionName: '熾天使聖光印記',
    statScaling: {
      strToAtk: 7.5,
      dexToAtk: 2,
      intToMatk: 12,
      agiToAspdPct: 0.7,
      vitToHp: 32,
      vitToDefPct: 0.55,
      dexToCdrPct: 0.65,
      lukToCritPct: 0.4,
      lukToAtk: 0.2,
    },
    weaponSizeMod: [
      { key: 'holy_book', name: '聖典神杖（驅魔牧）', damageNote: '神聖魔法傷害無視小／中／大型體型懲罰（100%）', mod: { small: 1.0, medium: 1.0, large: 1.0 } },
      { key: 'holy_mace', name: '神聖鈍器錘（戰牧）', damageNote: '暴力敲擊中型與大型惡魔 100%，小型 75%', mod: { small: 0.75, medium: 1.0, large: 1.0 } },
    ],
    traits: [
      { id: 'pr_t_sanct', name: '神聖庇佑', icon: '✝️', desc: '全治癒與生命回復效果 +25%，受到暗／不死屬性傷害降低 20%。' },
      { id: 'pr_t_exo', name: '驅魔聖裁', icon: '✨', desc: '聖屬性攻擊對惡魔／不死種族及暗屬性魔物傷害額外提升 +25%。' },
      { id: 'pr_t_med', name: '冥想回流', icon: '💧', desc: 'MaxSP 與每秒自然 SP 回復速度提升 35%，永動施法無憂。' },
      { id: 'pr_t_angel', name: '天使之護', icon: '🪽', desc: '最大生命值 +12%，技能冷卻恢復速度 +10%。' },
    ],
    skillTree: [
      // T1: 服事
      { id: 'pr_heal', name: '治癒術', tier: 1, col: 0, icon: '💚', maxLv: 10, prereq: null, element: 'holy', type: 'active', damageKind: 'magical', archetype: 'heal_sanctuary', multiplier: 160, perLvMultiplier: 24, cooldown: 3.0, spCost: 14, desc: '聖光照耀瞬間回復主角 24%（每級+3%）HP，同時淨化傷害周圍不死系。' },
      { id: 'pr_bless', name: '天使之賜福', tier: 1, col: 1, icon: '🌟', maxLv: 5, prereq: null, element: 'holy', type: 'buff', damageKind: 'magical', archetype: 'buff_aura', multiplier: 0, perLvMultiplier: 0, cooldown: 12, spCost: 18, desc: '祝福降臨 16 秒：大幅提升 STR / INT / DEX，雙攻提高 +18%！' },
      { id: 'pr_agi', name: '加速術', tier: 1, col: 2, icon: '🪽', maxLv: 5, prereq: { skillId: 'pr_heal', lv: 2 }, element: 'wind', type: 'buff', damageKind: 'magical', archetype: 'buff_aura', multiplier: 0, perLvMultiplier: 0, cooldown: 12, spCost: 18, desc: '天使清風加持 16 秒：移動速度 +18%、ASPD +22%！' },
      { id: 'pr_holylight', name: '神聖之光', tier: 1, col: 3, icon: '✨', maxLv: 10, prereq: null, element: 'holy', type: 'active', damageKind: 'magical', archetype: 'projectile', multiplier: 235, perLvMultiplier: 30, cooldown: 2.0, spCost: 14, desc: '極短 CD 聖屬性光箭轟擊魔物，對暗／不死高達雙倍剋制傷害！' },
      { id: 'pr_kyrie', name: '霸邪之盾', tier: 1, col: 4, icon: '🛡️', maxLv: 5, prereq: null, element: 'holy', type: 'buff', damageKind: 'magical', archetype: 'buff_aura', multiplier: 0, perLvMultiplier: 0, cooldown: 11, spCost: 22, desc: '構築神聖結界 12 秒，格擋減免 35% 敵方傷害！' },
      // T2: 牧師
      { id: 'pr_mace', name: '鈍器熟練度', tier: 2, col: 0, icon: '🔨', maxLv: 10, prereq: null, element: 'neutral', type: 'passive', damageKind: 'physical', archetype: 'passive', multiplier: 0, perLvMultiplier: 0, cooldown: 0, spCost: 0, desc: '被動：暴牧核心！提升物理 ATK +7/級 與攻速、暴擊率。' },
      { id: 'pr_gloria', name: '幸運之頌歌', tier: 2, col: 1, icon: '🍀', maxLv: 5, prereq: { skillId: 'pr_bless', lv: 2 }, element: 'holy', type: 'buff', damageKind: 'magical', archetype: 'buff_aura', multiplier: 0, perLvMultiplier: 0, cooldown: 12, spCost: 20, desc: '全場高歌祝福 14 秒：LUK 大幅提升，CRIT 暴擊率 +16%！' },
      { id: 'pr_impositio', name: '神威祈福', tier: 2, col: 2, icon: '⚔️', maxLv: 5, prereq: null, element: 'holy', type: 'buff', damageKind: 'physical', archetype: 'buff_aura', multiplier: 0, perLvMultiplier: 0, cooldown: 12, spCost: 20, desc: '賜予武器聖光鋒芒 14 秒：ATK & MATK 同步增加 +20%。' },
      { id: 'pr_holyhammer', name: '淨化之錘', tier: 2, col: 3, icon: '⚡', maxLv: 10, prereq: { skillId: 'pr_mace', lv: 3 }, element: 'holy', type: 'active', damageKind: 'hybrid', archetype: 'dash', multiplier: 360, perLvMultiplier: 44, cooldown: 4.0, spCost: 24, desc: '暴力戰牧招牌！高速猛擊並引動金色聖雷貫地爆震！' },
      { id: 'pr_magnus', name: '十字驅魔攻擊', tier: 2, col: 4, icon: '✝️', maxLv: 10, prereq: { skillId: 'pr_holylight', lv: 3 }, element: 'holy', type: 'active', damageKind: 'magical', archetype: 'vortex_pillar', multiplier: 430, perLvMultiplier: 52, cooldown: 6.5, spCost: 34, desc: '展開莊嚴金色大型聖光十字陣連續制裁範圍所有魔物！' },
      // T3: 神官
      { id: 'pr_meditatio', name: '冥想', tier: 3, col: 0, icon: '💫', maxLv: 5, prereq: { skillId: 'pr_heal', lv: 3 }, element: 'holy', type: 'passive', damageKind: 'magical', archetype: 'passive', multiplier: 0, perLvMultiplier: 0, cooldown: 0, spCost: 0, desc: '被動：大幅提升 MaxSP、MATK 與回血效率 (+6%/級)。' },
      { id: 'pr_assumptio', name: '聖母之祈福', tier: 3, col: 1, icon: '👼', maxLv: 5, prereq: { skillId: 'pr_kyrie', lv: 2 }, element: 'holy', type: 'buff', damageKind: 'magical', archetype: 'buff_aura', multiplier: 0, perLvMultiplier: 0, cooldown: 15, spCost: 28, desc: '神聖天使雙翼庇佑 15 秒：受到所有傷害減半 40% 且持續回復生命！' },
      { id: 'pr_basilica', name: '神聖殿堂', tier: 3, col: 2, icon: '🏛️', maxLv: 5, prereq: { skillId: 'pr_kyrie', lv: 2 }, element: 'holy', type: 'active', damageKind: 'magical', archetype: 'heal_sanctuary', multiplier: 310, perLvMultiplier: 42, cooldown: 7.5, spCost: 32, desc: '開闢金光聖域震退敵群並每秒回復全體狀態。' },
      { id: 'pr_judex', name: '審判天光', tier: 3, col: 3, icon: '☀️', maxLv: 5, prereq: { skillId: 'pr_magnus', lv: 3 }, element: 'holy', type: 'active', damageKind: 'magical', archetype: 'vortex_pillar', multiplier: 560, perLvMultiplier: 70, cooldown: 9.2, spCost: 42, desc: '神官最高神罰：金色聖霆星河降臨聚集敵陣，巨大天光貫穿裁決！' },
    ],
    affixes: [
      { id: 'pr_eternal_sanct', name: '永晝法陣', schoolHint: '驅魔牧推薦', icon: '☀️', color: '#facc15', desc: '十字驅魔與審判落地後殘留 5 秒 3D 金白聖光法陣，持續聖屬灼燒敵人並每秒治療主角 4% HP！' },
      { id: 'pr_divine_punish', name: '神罰連擊', schoolHint: '通用輸出推薦', icon: '⚡', color: '#fde047', desc: '普攻與神聖攻擊有 45% 機率（1 秒冷卻）自天穹降下 3D 金色聖光天雷審判柱轟擊目標！' },
      { id: 'pr_holy_reflect', name: '聖盾反震', schoolHint: '讚美護牧', icon: '🛡️', color: '#38bdf8', desc: '常駐 12% 減傷護佑，受擊時自動爆發 3D 聖光金環震退周圍 4.2m 敵人並回復 5% HP！' },
      { id: 'pr_seraph_grace', name: '熾天使祝禱', schoolHint: '戰牧推薦', icon: '🪽', color: '#fb923c', desc: '施放任何祝福／治癒技時，賦予 10 秒雙倍聖光刀光範圍與技能冷卻速度 +20%！' },
    ],
    schools: [
      {
        id: 'magnus_exo',
        name: '驅魔審判牧',
        subtitle: '十字驅魔＋永晝聖光法陣燒怪＋天罰雷柱',
        isRecommended: true,
        recommendedTag: '★ 推薦聖光',
        weaponKey: 'holy_book',
        statWeights: { str: 0, agi: 0, vit: 2, int: 6, dex: 4, luk: 0 },
        recommendedSkills: { pr_heal: 3, pr_bless: 2, pr_agi: 2, pr_holylight: 4, pr_kyrie: 2, pr_magnus: 4, pr_meditatio: 2, pr_basilica: 2, pr_judex: 3 },
        recommendedHotbar: ['pr_holylight', 'pr_heal', 'pr_magnus', 'pr_bless', 'pr_judex', 'pr_agi', 'pr_kyrie', 'pr_basilica', null, null],
        recommendedAffixes: ['pr_eternal_sanct', 'pr_divine_punish'],
        recommendedGemSetId: 'elemental_sage',
      },
      {
        id: 'battle_mace',
        name: '暴力聖雷戰牧',
        subtitle: '鈍器高攻速暴擊＋淨化之錘＆神威祈福敲爆首領',
        isRecommended: false,
        recommendedTag: '近戰重錘',
        weaponKey: 'holy_mace',
        statWeights: { str: 5, agi: 4, vit: 1, int: 1, dex: 1, luk: 3 },
        recommendedSkills: { pr_heal: 2, pr_bless: 3, pr_agi: 3, pr_mace: 5, pr_gloria: 3, pr_impositio: 3, pr_holyhammer: 5 },
        recommendedHotbar: ['pr_holyhammer', 'pr_agi', 'pr_gloria', 'pr_impositio', 'pr_bless', 'pr_heal', null, null, null, null],
        recommendedAffixes: ['pr_divine_punish', 'pr_seraph_grace'],
        recommendedGemSetId: 'burst_speed',
      },
      {
        id: 'praise_guard',
        name: '讚美聖護牧',
        subtitle: '無限回血＋聖母之祈福超高坦度不死牧師',
        isRecommended: false,
        recommendedTag: '不死神佑',
        weaponKey: 'holy_book',
        statWeights: { str: 0, agi: 1, vit: 5, int: 5, dex: 3, luk: 0 },
        recommendedSkills: { pr_heal: 4, pr_bless: 2, pr_agi: 2, pr_holylight: 3, pr_kyrie: 3, pr_magnus: 3, pr_assumptio: 3, pr_basilica: 2, pr_judex: 2 },
        recommendedHotbar: ['pr_heal', 'pr_holylight', 'pr_basilica', 'pr_assumptio', 'pr_judex', 'pr_kyrie', 'pr_bless', 'pr_agi', null, null],
        recommendedAffixes: ['pr_holy_reflect', 'pr_eternal_sanct'],
        recommendedGemSetId: 'unyielding',
      },
    ],
    gemSets: RO_GEM_SETS,
  },

  // =========================================================================
  // 6. NINJA 忍者（下忍 -> 中上忍 -> 影狼／朧）
  // =========================================================================
  ninja: {
    id: 'ninja',
    name: '蒼嵐忍者',
    tierNames: ['下忍', '中上忍', '影狼／朧'],
    tierTitle: '下忍 → 中上忍 → 影狼／朧',
    companionName: '木葉影替身忍眾',
    statScaling: {
      strToAtk: 8.5,
      dexToAtk: 3,
      intToMatk: 11,
      agiToAspdPct: 0.9,
      vitToHp: 26,
      vitToDefPct: 0.45,
      dexToCdrPct: 0.62,
      lukToCritPct: 0.5,
      lukToAtk: 0.25,
    },
    weaponSizeMod: [
      { key: 'huuma', name: '風魔手裏劍（忍刀/飛鏢）', damageNote: '貫穿大中型強敵 100% 傷害，小型 75%；忍術傷害 100% 無視體型', mod: { small: 0.75, medium: 1.0, large: 1.0 } },
      { key: 'kunai', name: '苦無雙忍（體術流）', damageNote: '輕盈連擲苦無與一閃近戰，小／中型 100%、大型 75%', mod: { small: 1.0, medium: 1.0, large: 0.75 } },
    ],
    traits: [
      { id: 'nj_t_cicada', name: '空蟬幻身', icon: '🪵', desc: '忍者絕學：大幅縮短閃避冷卻並提升 10% 閃避減傷。' },
      { id: 'nj_t_tri', name: '三系忍法印', icon: '☯️', desc: '冰、火、風雷忍法交錯施放時，全元素相剋傷害額外 +15%。' },
      { id: 'nj_t_huuma', name: '風魔精通', icon: '💠', desc: '手裏劍與體術暴擊率 +10%，物理技能 CD -10%。' },
      { id: 'nj_t_clone', name: '影分身極意', icon: '👥', desc: '移動速度 +10%，分身與殘影傷害威力提高 +18%。' },
    ],
    skillTree: [
      // T1: 下忍
      { id: 'nj_mastery', name: '忍法修練', tier: 1, col: 0, icon: '📜', maxLv: 5, prereq: null, element: 'neutral', type: 'passive', damageKind: 'magical', archetype: 'passive', multiplier: 0, perLvMultiplier: 0, cooldown: 0, spCost: 0, desc: '被動：提升基礎 MATK +8/級、MaxSP 並增強所有忍法威力。' },
      { id: 'nj_kunai', name: '投擲苦無', tier: 1, col: 1, icon: '🗡️', maxLv: 10, prereq: null, element: 'neutral', type: 'active', damageKind: 'physical', archetype: 'projectile', multiplier: 215, perLvMultiplier: 26, cooldown: 1.8, spCost: 12, desc: '超短冷卻連發蒼藍忍具苦無，靈敏壓制遠距離目標。' },
      { id: 'nj_windblade', name: '風刃術', tier: 1, col: 2, icon: '💨', maxLv: 10, prereq: null, element: 'wind', type: 'active', damageKind: 'magical', archetype: 'dash', multiplier: 235, perLvMultiplier: 28, cooldown: 2.4, spCost: 15, desc: '疾風凝聚蒼嵐風刃斬向敵陣並推進蒼風忍印。' },
      { id: 'nj_icespear', name: '冰閃槍', tier: 1, col: 3, icon: '❄️', maxLv: 10, prereq: null, element: 'water', type: 'active', damageKind: 'magical', archetype: 'projectile', multiplier: 240, perLvMultiplier: 28, cooldown: 2.6, spCost: 16, desc: '地底刺出尖銳冰槍擊退魔物並附加 2.5 秒緩速。' },
      { id: 'nj_cicada', name: '空蟬', tier: 1, col: 4, icon: '🪵', maxLv: 5, prereq: null, element: 'wind', type: 'buff', damageKind: 'physical', archetype: 'buff_aura', multiplier: 0, perLvMultiplier: 0, cooldown: 10, spCost: 18, desc: '開啟替身奧義 12 秒：獲得 1 次自動免傷閃避替身反擊（搭配詞綴無限觸發）。' },
      // T2: 中上忍
      { id: 'nj_huuma', name: '風魔飛鏢之擲', tier: 2, col: 0, icon: '🌀', maxLv: 10, prereq: { skillId: 'nj_kunai', lv: 3 }, element: 'wind', type: 'active', damageKind: 'physical', archetype: 'projectile', multiplier: 335, perLvMultiplier: 40, cooldown: 4.0, spCost: 24, desc: '拋擲巨型旋轉風魔手裏劍炸開粉彩風暴橫掃範圍魔物！' },
      { id: 'nj_firearray', name: '火炎陣', tier: 2, col: 1, icon: '🔥', maxLv: 10, prereq: { skillId: 'nj_mastery', lv: 2 }, element: 'fire', type: 'active', damageKind: 'magical', archetype: 'aoe_burst', multiplier: 340, perLvMultiplier: 42, cooldown: 4.8, spCost: 26, desc: '於戰場結印引發四周炎陣衝天爆發！' },
      { id: 'nj_kamaitachi', name: '朔風斬', tier: 2, col: 2, icon: '🌪️', maxLv: 10, prereq: { skillId: 'nj_windblade', lv: 3 }, element: 'wind', type: 'active', damageKind: 'magical', archetype: 'dash', multiplier: 350, perLvMultiplier: 42, cooldown: 4.4, spCost: 25, desc: '化作青藍風魔幻影高速瞬閃切割並擊飛路徑敵人。' },
      { id: 'nj_lightcrash', name: '雷擊碎', tier: 2, col: 3, icon: '⚡', maxLv: 10, prereq: { skillId: 'nj_windblade', lv: 3 }, element: 'wind', type: 'active', damageKind: 'magical', archetype: 'clone_rush', multiplier: 360, perLvMultiplier: 44, cooldown: 5.0, spCost: 28, desc: '忍雷電弧伴隨忍眾斬落，大範圍觸電重創水系敵人。' },
      { id: 'nj_aura', name: '念', tier: 2, col: 4, icon: '☯️', maxLv: 5, prereq: { skillId: 'nj_mastery', lv: 3 }, element: 'neutral', type: 'buff', damageKind: 'hybrid', archetype: 'buff_aura', multiplier: 0, perLvMultiplier: 0, cooldown: 13, spCost: 24, desc: '凝練忍宗靈氣 15 秒：STR / INT 雙升，全面提升雙攻 +22%！' },
      // T3: 影狼／朧
      { id: 'nj_shadowclone', name: '幻術・影分身', tier: 3, col: 0, icon: '👥', maxLv: 5, prereq: { skillId: 'nj_cicada', lv: 2 }, element: 'shadow', type: 'active', damageKind: 'hybrid', archetype: 'clone_rush', multiplier: 390, perLvMultiplier: 48, cooldown: 6.0, spCost: 30, desc: '瞬間喚出忍眾分身四方夾擊，高段連擊連跳不停！' },
      { id: 'nj_dragon', name: '爆炎龍', tier: 3, col: 1, icon: '🐉', maxLv: 5, prereq: { skillId: 'nj_firearray', lv: 3 }, element: 'fire', type: 'active', damageKind: 'magical', archetype: 'vortex_pillar', multiplier: 495, perLvMultiplier: 60, cooldown: 8.2, spCost: 38, desc: '結出紅蓮之印召出赤炎巨龍螺旋吞噬戰場！' },
      { id: 'nj_snowflake', name: '冰晶落', tier: 3, col: 2, icon: '💠', maxLv: 5, prereq: { skillId: 'nj_icespear', lv: 3 }, element: 'water', type: 'active', damageKind: 'magical', archetype: 'vortex_pillar', multiplier: 495, perLvMultiplier: 60, cooldown: 8.2, spCost: 38, desc: '自蒼穹垂落巨大冰晶碎裂星陣，凍結敵群並觸發光柱爆破！' },
      { id: 'nj_issen', name: '終極・一閃', tier: 3, col: 3, icon: '💥', maxLv: 5, prereq: { skillId: 'nj_huuma', lv: 3 }, element: 'shadow', type: 'active', damageKind: 'physical', archetype: 'vortex_pillar', multiplier: 600, perLvMultiplier: 74, cooldown: 9.6, spCost: 44, desc: '忍者最強秘奧義：騰空展開星河忍印，以撕裂天地的螺旋閃光貫地一閃！' },
    ],
    affixes: [
      { id: 'nj_shadow_dance', name: '影舞分身', schoolHint: '幻影流推薦', icon: '👥', color: '#2dd4bf', desc: '分身連擊技額外召喚 +2 具蒼嵐忍影分身，並伴隨爆裂煙玉衝擊波！' },
      { id: 'nj_tri_resonance', name: '三系共鳴', schoolHint: '三系忍法推薦', icon: '☯️', color: '#fb923c', desc: '累計施放 3 次忍術（冰/火/風雷）集滿三色忍印，自動引發 3D 冰火蒼嵐大爆破重創敵群！' },
      { id: 'nj_cicada_blink', name: '空蟬瞬移', schoolHint: '空蟬保命推薦', icon: '🪵', color: '#60a5fa', desc: '受擊時（4 秒冷卻自動觸發）：完全免疫該次傷害、原地留替身爆炸殘影並自動瞬移 3.2m 脫險！' },
      { id: 'nj_huuma_boomerang', name: '風魔迴旋', schoolHint: '飛鏢一閃流', icon: '🌀', color: '#38bdf8', desc: '風魔手裏劍與飛鏢炸開後分裂出 3 枚小型旋轉青藍手裏劍對周邊二次爆破切割！' },
    ],
    schools: [
      {
        id: 'ninjutsu_tri',
        name: '忍法三系共鳴',
        subtitle: '冰晶落＋爆炎龍＋雷擊碎集印三色螺旋大爆破',
        isRecommended: true,
        recommendedTag: '★ 推薦群刷',
        weaponKey: 'huuma',
        statWeights: { str: 0, agi: 1, vit: 1, int: 6, dex: 4, luk: 0 },
        recommendedSkills: { nj_mastery: 3, nj_windblade: 3, nj_icespear: 3, nj_firearray: 3, nj_kamaitachi: 2, nj_lightcrash: 2, nj_aura: 2, nj_dragon: 3, nj_snowflake: 3 },
        recommendedHotbar: ['nj_windblade', 'nj_firearray', 'nj_icespear', 'nj_dragon', 'nj_snowflake', 'nj_lightcrash', 'nj_aura', 'nj_kamaitachi', null, null],
        recommendedAffixes: ['nj_tri_resonance', 'nj_cicada_blink'],
        recommendedGemSetId: 'elemental_sage',
      },
      {
        id: 'huuma_issen',
        name: '風魔一閃體術',
        subtitle: '巨型手裏劍分裂切割＋影分身＋終極一閃高爆',
        isRecommended: false,
        recommendedTag: '體術大招',
        weaponKey: 'huuma',
        statWeights: { str: 5, agi: 3, vit: 1, int: 0, dex: 2, luk: 3 },
        recommendedSkills: { nj_mastery: 3, nj_kunai: 3, nj_windblade: 3, nj_cicada: 2, nj_huuma: 4, nj_kamaitachi: 2, nj_aura: 2, nj_shadowclone: 2, nj_issen: 3 },
        recommendedHotbar: ['nj_kunai', 'nj_huuma', 'nj_shadowclone', 'nj_aura', 'nj_issen', 'nj_kamaitachi', 'nj_cicada', null, null, null],
        recommendedAffixes: ['nj_huuma_boomerang', 'nj_shadow_dance'],
        recommendedGemSetId: 'fighting_pierce',
      },
      {
        id: 'cicada_shadow',
        name: '幻影空蟬忍',
        subtitle: '自動空蟬免傷瞬移反爆＋無限五影分身穿梭',
        isRecommended: false,
        recommendedTag: '極限靈動',
        weaponKey: 'kunai',
        statWeights: { str: 3, agi: 5, vit: 1, int: 3, dex: 2, luk: 1 },
        recommendedSkills: { nj_mastery: 3, nj_kunai: 3, nj_windblade: 3, nj_cicada: 3, nj_huuma: 3, nj_kamaitachi: 2, nj_lightcrash: 2, nj_aura: 1, nj_shadowclone: 3, nj_issen: 1 },
        recommendedHotbar: ['nj_kamaitachi', 'nj_cicada', 'nj_shadowclone', 'nj_lightcrash', 'nj_issen', 'nj_kunai', 'nj_aura', null, null, null],
        recommendedAffixes: ['nj_cicada_blink', 'nj_shadow_dance'],
        recommendedGemSetId: 'burst_speed',
      },
    ],
    gemSets: RO_GEM_SETS,
  },
};

export interface ComputedGemSetActive {
  setDef: RoGemSetDef;
  tier: GemTier;
  bonus: RoGemSetTierBonus;
}

export interface ComputedJobCombatProfile {
  classId: HeroClassId;
  school: RoJobSchoolDef;
  totalStats: SixStats;
  atk: number;
  matk: number;
  maxHp: number;
  maxSp: number;
  aspd: number;
  aspdMult: number;
  moveSpeedMult: number;
  slashScaleMult: number;
  critPct: number;
  critDmgMult: number;
  ignoreDefPct: number;
  ignoreMdefPct: number;
  cdrPct: number;
  cdRateMult: number;
  dmgRedPct: number;
  hpRegenPct: number;
  spRegenPct: number;
  elemCounterBonus: number;
  sizeMod: Record<RoSize, number>;
  activeGemSet: ComputedGemSetActive | null;
  affixSet: Set<string>;
  extraDodgeCharges: number;
  doubleAttackChance: number;
  katarDoubleCrit: boolean;
  killSpRestorePct: number;
  potionHealBonus: number;
}

export function getSkillById(classId: HeroClassId, skillId: string): RoSkillDef | undefined {
  return RO_JOBS_DB[classId].skillTree.find((s) => s.id === skillId);
}

export function getDefaultSchool(classId: HeroClassId): RoJobSchoolDef {
  return RO_JOBS_DB[classId].schools[0];
}

export function createDefaultBuildForClass(classId: HeroClassId): ClassBuildSave {
  const job = RO_JOBS_DB[classId];
  const school = job.schools[0];
  const gemSet = RO_GEM_SETS.find((g) => g.id === school.recommendedGemSetId) ?? RO_GEM_SETS[0];
  const stats = allocateStatsByWeights(10, school.statWeights);
  return {
    schoolId: school.id,
    skillLevels: { ...school.recommendedSkills },
    hotbar: [...school.recommendedHotbar],
    affixes: [...school.recommendedAffixes],
    gemSlots: [
      { gemId: gemSet.requiredGems[0], tier: 1 },
      { gemId: gemSet.requiredGems[1], tier: 1 },
      { gemId: gemSet.requiredGems[2], tier: 1 },
    ],
    stats,
  };
}

export function allocateStatsByWeights(budget: number, weights: SixStats): SixStats {
  const res: SixStats = { str: 1, agi: 1, vit: 1, int: 1, dex: 1, luk: 1 };
  let totalW = 0;
  for (const k of SIX_STAT_ORDER) totalW += Math.max(0, weights[k]);
  if (totalW <= 0 || budget <= 0) return res;

  let rem = budget;
  for (const k of SIX_STAT_ORDER) {
    const share = Math.floor((budget * Math.max(0, weights[k])) / totalW);
    res[k] += share;
    rem -= share;
  }
  const sortedKeys = [...SIX_STAT_ORDER].sort((a, b) => weights[b] - weights[a]);
  let idx = 0;
  while (rem > 0) {
    res[sortedKeys[idx % sortedKeys.length]] += 1;
    rem--;
    idx++;
  }
  return res;
}

export function computeActiveGemSet(gemSlots: readonly GemSlotSave[]): ComputedGemSetActive | null {
  for (const setDef of RO_GEM_SETS) {
    const req = setDef.requiredGems;
    const usedIndices = new Set<number>();
    let minTier: GemTier = 3;
    let matched = 0;
    for (const needId of req) {
      const idx = gemSlots.findIndex((s, i) => !usedIndices.has(i) && s.gemId === needId);
      if (idx === -1) break;
      usedIndices.add(idx);
      matched++;
      if (gemSlots[idx].tier < minTier) {
        minTier = gemSlots[idx].tier;
      }
    }
    if (matched === 3) {
      return {
        setDef,
        tier: minTier,
        bonus: setDef.tiers[minTier - 1],
      };
    }
  }
  return null;
}

export function computeJobCombatProfile(
  classId: HeroClassId,
  baseLv: number,
  jobLv: number,
  build: ClassBuildSave,
): ComputedJobCombatProfile {
  const job = RO_JOBS_DB[classId];
  const school = job.schools.find((s) => s.id === build.schoolId) ?? job.schools[0];
  const affixSet = new Set(build.affixes);
  const lv = (sid: string): number => build.skillLevels[sid] ?? 0;

  // Base Weapon Size Profile
  const weapon = job.weaponSizeMod.find((w) => w.key === school.weaponKey) ?? job.weaponSizeMod[0];
  const sizeMod: Record<RoSize, number> = { ...weapon.mod };

  // Traits size lifts
  if (classId === 'knight') {
    if (school.weaponKey === '2h_sword') sizeMod.medium = 1.0; // 戰鬥老手
    if (school.weaponKey === 'spear') sizeMod.medium = 1.0; // 騎乘術
  } else if (classId === 'assassin' && school.weaponKey === 'dual_dagger') {
    sizeMod.medium = 1.0; // 二刀連擊
  }

  // Sum stats + gem flat stats
  const totalStats: SixStats = { ...build.stats };
  let gemAtkFlat = 0;
  let gemMatkFlat = 0;
  let gemHpPct = 0;
  let gemIgnoreDef = 0;

  for (const slot of build.gemSlots) {
    const t = slot.tier;
    const statBump = t === 1 ? 3 : t === 2 ? 6 : 11;
    switch (slot.gemId) {
      case 'ruby':
        gemAtkFlat += t === 1 ? 8 : t === 2 ? 18 : 32;
        break;
      case 'str_gem':
        totalStats.str += statBump;
        break;
      case 'agi_gem':
        totalStats.agi += statBump;
        break;
      case 'vit_gem':
        totalStats.vit += statBump;
        break;
      case 'int_gem':
        totalStats.int += statBump;
        break;
      case 'dex_gem':
        totalStats.dex += statBump;
        break;
      case 'luk_gem':
        totalStats.luk += statBump;
        break;
      case 'soul_gem':
        gemHpPct += t === 1 ? 0.06 : t === 2 ? 0.12 : 0.2;
        break;
      case 'pierce_gem':
        gemIgnoreDef += t === 1 ? 0.06 : t === 2 ? 0.12 : 0.18;
        break;
      case 'arcane_gem':
        gemMatkFlat += t === 1 ? 10 : t === 2 ? 22 : 38;
        break;
    }
  }

  // Passive skill stat bumps
  if (classId === 'archer') {
    totalStats.dex += lv('ar_owl') * 3;
  }

  const activeGemSet = computeActiveGemSet(build.gemSlots);
  if (activeGemSet) {
    for (const k of SIX_STAT_ORDER) {
      totalStats[k] += activeGemSet.bonus.bonusStats[k] ?? 0;
    }
  }

  const sc = job.statScaling;
  // Balanced scaling: Lv.1 starts modest (~45-65 ATK), scaling noticeably with level, job, stats & weapons
  const rawAtk =
    20 +
    (baseLv - 1) * 5.2 +
    (jobLv - 1) * 2.4 +
    totalStats.str * sc.strToAtk * 0.72 +
    totalStats.dex * sc.dexToAtk * 0.72 +
    totalStats.luk * sc.lukToAtk * 0.72 +
    gemAtkFlat * 0.7 +
    (activeGemSet?.bonus.atkFlat ?? 0) * 0.65 +
    (classId === 'knight' ? lv('kn_sword_mast') * 4.5 : 0) +
    (classId === 'assassin' ? lv('as_katar') * 5.2 : 0) +
    (classId === 'priest' ? lv('pr_mace') * 5.0 : 0);

  const rawMatk =
    18 +
    (baseLv - 1) * 4.8 +
    (jobLv - 1) * 2.3 +
    totalStats.int * sc.intToMatk * 0.72 +
    totalStats.luk * 0.18 +
    gemMatkFlat * 0.7 +
    (activeGemSet?.bonus.matkFlat ?? 0) * 0.65 +
    (classId === 'mage' ? lv('mg_souldrain') * 4.8 : 0) +
    (classId === 'priest' ? lv('pr_meditatio') * 4.8 : 0) +
    (classId === 'ninja' ? lv('nj_mastery') * 5.5 : 0);

  const atk = Math.round(rawAtk * (1 + (activeGemSet?.bonus.atkPct ?? 0)));
  const matk = Math.round(rawMatk * (1 + (activeGemSet?.bonus.matkPct ?? 0)));

  const baseHp = 290 + (baseLv - 1) * 74 + (jobLv - 1) * 16 + totalStats.vit * sc.vitToHp;
  const traitHpMult = classId === 'knight' ? 1.22 : classId === 'priest' ? 1.14 : 1.0;
  const maxHp = Math.round(baseHp * traitHpMult * (1 + gemHpPct + (activeGemSet?.bonus.hpPct ?? 0)));

  const baseSp = 135 + (baseLv - 1) * 18 + totalStats.int * 6;
  const traitSpMult = classId === 'mage' ? 1.32 : classId === 'priest' ? 1.38 : 1.0;
  const maxSp = Math.round(baseSp * traitSpMult * (1 + (classId === 'priest' ? lv('pr_meditatio') * 0.06 : 0)));

  const aspdBonusPct =
    totalStats.agi * sc.agiToAspdPct +
    (classId === 'archer' ? 10 : 0) +
    (activeGemSet?.bonus.aspdPct ?? 0) * 100;
  const aspdMult = Math.min(2.35, 1 + aspdBonusPct / 100);
  const aspd = Math.min(193, Math.round(135 + aspdBonusPct * 0.45));

  const moveSpeedMult =
    1.0 +
    (classId === 'knight' || classId === 'archer' || classId === 'ninja' ? 0.1 : 0) +
    (classId === 'assassin' ? 0.12 + lv('as_dodge') * 0.03 : 0);

  const katarDoubleCrit = classId === 'assassin' && school.weaponKey === 'katar';
  let critPct =
    0.06 +
    (totalStats.luk * sc.lukToCritPct) / 100 +
    (activeGemSet?.bonus.critPct ?? 0) +
    (classId === 'archer' ? 0.08 : 0) +
    (classId === 'ninja' ? 0.1 : 0);
  if (katarDoubleCrit) critPct = Math.min(0.85, critPct * 1.9 + 0.1);
  critPct = Math.min(0.88, critPct);

  const critDmgMult =
    1.5 +
    (classId === 'archer' ? 0.18 : 0) +
    (classId === 'assassin' ? lv('as_advkatar') * 0.08 : 0);

  const cdrPct = Math.min(
    0.48,
    (totalStats.dex * sc.dexToCdrPct) / 100 +
      (classId === 'mage' ? 0.14 : classId === 'priest' || classId === 'ninja' ? 0.1 : 0) +
      (activeGemSet?.bonus.cdrPct ?? 0),
  );
  const cdRateMult = 1 / Math.max(0.5, 1 - cdrPct);

  const dmgRedPct = Math.min(
    0.58,
    (totalStats.vit * sc.vitToDefPct) / 100 +
      (classId === 'knight' ? 0.1 : 0) +
      (affixSet.has('pr_holy_reflect') ? 0.12 : 0) +
      (activeGemSet?.bonus.dmgRedPct ?? 0),
  );

  const hpRegenPct =
    (classId === 'knight' ? lv('kn_hprec') * 0.005 : 0) + (activeGemSet?.bonus.hpRegenPct ?? 0);
  const spRegenPct =
    0.018 +
    (classId === 'mage' ? 0.025 + lv('mg_sprec') * 0.008 : 0) +
    (classId === 'priest' ? 0.02 + lv('pr_meditatio') * 0.006 : 0);

  const elemCounterBonus =
    1.35 +
    (classId === 'mage' ? 0.12 : 0) +
    (classId === 'priest' ? 0.15 : 0) +
    (classId === 'ninja' ? 0.15 : 0) +
    (activeGemSet?.bonus.elemBonusPct ?? 0);

  const doubleAttackChance =
    classId === 'assassin' ? Math.min(0.65, 0.3 + lv('as_double') * 0.06) : 0;

  return {
    classId,
    school,
    totalStats,
    atk,
    matk,
    maxHp,
    maxSp,
    aspd,
    aspdMult,
    moveSpeedMult,
    slashScaleMult: classId === 'knight' ? 1.12 : classId === 'archer' ? 1 + lv('ar_vulture') * 0.06 : 1.0,
    critPct,
    critDmgMult,
    ignoreDefPct: Math.min(0.75, gemIgnoreDef + (activeGemSet?.bonus.ignoreDefPct ?? 0)),
    ignoreMdefPct: Math.min(0.75, (classId === 'mage' ? 0.2 : 0) + (activeGemSet?.bonus.ignoreMdefPct ?? 0)),
    cdrPct,
    cdRateMult,
    dmgRedPct,
    hpRegenPct,
    spRegenPct,
    elemCounterBonus,
    sizeMod,
    activeGemSet,
    affixSet,
    extraDodgeCharges: affixSet.has('as_phantom_step') ? 2 : 1,
    doubleAttackChance,
    katarDoubleCrit,
    killSpRestorePct: classId === 'mage' ? lv('mg_souldrain') * 0.04 : 0.03,
    potionHealBonus:
      1 +
      (classId === 'knight' ? lv('kn_hprec') * 0.05 : 0) +
      (classId === 'priest' ? 0.25 : 0) +
      (classId === 'mage' ? lv('mg_sprec') * 0.06 : 0),
  };
}
