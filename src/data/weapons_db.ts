import type { BiomeId, HeroClassId } from '../types';
import { getRoMobById } from './mob_db';

export interface WeaponTierDef {
  tier: 1 | 2 | 3 | 4 | 5 | 6;
  name: string;
  unlockLv: number;
  costGold: number;
  atk: number;
  matk: number;
  critPct: number;
  aspdPct: number;
  bossDmgPct: number;
  effectLabel: string;
  color: string;
  elementHex: number;
}

export interface EquippedWeaponSave {
  tier: 1 | 2 | 3 | 4 | 5 | 6;
  refine: number; // 0..15
  cards: [number | null, number | null];
}

export interface ComputedWeaponBonus {
  name: string;
  tier: number;
  refine: number;
  atk: number;
  matk: number;
  maxHp: number;
  critPct: number;
  aspdPct: number;
  bossDmgPct: number;
  effectLabel: string;
  cardNames: string[];
  color: string;
}

const CLASS_WEAPON_NAMES: Record<HeroClassId, [string, string, string, string, string, string]> = {
  knight: ['見習重劍', '精鋼騎士大劍', '秘銀聖殿巨刃', '蒼嵐破曉聖劍', '星骸裁決者', '神話・永恆誓約劍'],
  mage: ['學徒木杖', '湛藍元素法杖', '秘銀星紋權杖', '蒼嵐穹光聖杖', '星骸萬象法典', '神話・真理創世杖'],
  archer: ['練習短弓', '疾風獵手長弓', '秘銀精靈複合弓', '蒼嵐逐風神弓', '星骸貫日星弓', '神話・天穹審判弓'],
  assassin: ['鐵製雙刃', '暗牙淬毒雙匕', '秘銀影殺拳刃', '蒼嵐瞬影裂刃', '星骸虛空雙牙', '神話・無聲終焉刃'],
  priest: ['祈禱木槌', '晨光聖銀權杖', '秘銀祈福圣鎚', '蒼嵐聖諭十字杖', '星骸慈悲輝光', '神話・神聖大涅槃'],
  ninja: ['竹柄苦無', '蒼影疾風短刀', '秘銀風魔手裡劍', '蒼嵐千鳥妖刃', '星骸月讀苦無', '神話・天叢雲神忍刃'],
};

const TIER_BASE: Array<{
  tier: 1 | 2 | 3 | 4 | 5 | 6;
  unlockLv: number;
  costGold: number;
  atk: number;
  matk: number;
  critPct: number;
  aspdPct: number;
  bossDmgPct: number;
  effect: string;
  color: string;
  elementHex: number;
}> = [
  { tier: 1, unlockLv: 1, costGold: 0, atk: 8, matk: 8, critPct: 0.02, aspdPct: 0, bossDmgPct: 0, effect: '基礎兵裝', color: '#cbd5e1', elementHex: 0xcbd5e1 },
  { tier: 2, unlockLv: 15, costGold: 650, atk: 24, matk: 22, critPct: 0.04, aspdPct: 0.04, bossDmgPct: 0.06, effect: '精鍛鋒芒：首領傷害 +6%', color: '#4ade80', elementHex: 0x4ade80 },
  { tier: 3, unlockLv: 35, costGold: 2200, atk: 54, matk: 52, critPct: 0.07, aspdPct: 0.08, bossDmgPct: 0.12, effect: '秘銀共鳴：雙傷提升・首領 +12%', color: '#38bdf8', elementHex: 0x38bdf8 },
  { tier: 4, unlockLv: 60, costGold: 6800, atk: 98, matk: 94, critPct: 0.10, aspdPct: 0.12, bossDmgPct: 0.20, effect: '蒼嵐疾湧：暴擊 +10%・首領 +20%', color: '#c084fc', elementHex: 0xc084fc },
  { tier: 5, unlockLv: 90, costGold: 18500, atk: 162, matk: 158, critPct: 0.14, aspdPct: 0.16, bossDmgPct: 0.30, effect: '星骸破甲：高階共鳴・首領 +30%', color: '#fb923c', elementHex: 0xfb923c },
  { tier: 6, unlockLv: 125, costGold: 42000, atk: 245, matk: 240, critPct: 0.18, aspdPct: 0.22, bossDmgPct: 0.42, effect: '神話覺醒：全能極限・首領 +42%', color: '#fde047', elementHex: 0xfde047 },
];

export function getWeaponTierDef(classId: HeroClassId, tier: number): WeaponTierDef {
  const safeIdx = Math.max(0, Math.min(5, Math.round(tier) - 1));
  const b = TIER_BASE[safeIdx];
  const isMagic = classId === 'mage' || classId === 'priest';
  return {
    tier: b.tier,
    name: CLASS_WEAPON_NAMES[classId][safeIdx],
    unlockLv: b.unlockLv,
    costGold: b.costGold,
    atk: isMagic ? Math.round(b.atk * 0.65) : b.atk,
    matk: isMagic ? Math.round(b.matk * 1.18) : Math.round(b.matk * 0.55),
    critPct: b.critPct,
    aspdPct: b.aspdPct,
    bossDmgPct: b.bossDmgPct,
    effectLabel: b.effect,
    color: b.color,
    elementHex: b.elementHex,
  };
}

export function getWeaponListForClass(classId: HeroClassId): WeaponTierDef[] {
  return [1, 2, 3, 4, 5, 6].map((t) => getWeaponTierDef(classId, t));
}

export function getWeaponRefineCost(tier: number, currentRefine: number): number {
  return Math.round((140 + tier * 180) * Math.pow(1.28, currentRefine));
}

export function getCardBonus(mobId: number): { label: string; atk: number; matk: number; maxHp: number; critPct: number; bossDmgPct: number } {
  const mob = getRoMobById(mobId);
  const scale = mob.isBoss ? 2.4 : 1.0;
  const lv = mob.level;
  const atk = Math.round((4 + lv * 0.45) * scale);
  const matk = Math.round((4 + lv * 0.45) * scale);
  const maxHp = Math.round((40 + lv * 8) * scale);
  const critPct = mob.isBoss ? 0.05 : 0.015;
  const bossDmgPct = mob.isBoss ? 0.12 : 0.03;
  return {
    label: `ATK+${atk} / MATK+${matk} / HP+${maxHp}${mob.isBoss ? ' / 首領+12%' : ' / 暴擊+1.5%'}`,
    atk,
    matk,
    maxHp,
    critPct,
    bossDmgPct,
  };
}

export function computeWeaponBonus(classId: HeroClassId, save: EquippedWeaponSave): ComputedWeaponBonus {
  const def = getWeaponTierDef(classId, save.tier);
  const refine = Math.max(0, Math.min(15, Math.round(save.refine)));
  const refMult = 1 + refine * 0.08;
  let atk = Math.round(def.atk * refMult);
  let matk = Math.round(def.matk * refMult);
  let maxHp = Math.round((save.tier - 1) * 45 + refine * 18);
  let critPct = def.critPct + (refine >= 10 ? 0.04 : 0);
  const aspdPct = def.aspdPct + (refine >= 7 ? 0.04 : 0);
  let bossDmgPct = def.bossDmgPct + refine * 0.015;
  const cardNames: string[] = [];

  for (const cardId of save.cards) {
    if (cardId === null) continue;
    const mob = getRoMobById(cardId);
    const cb = getCardBonus(cardId);
    atk += cb.atk;
    matk += cb.matk;
    maxHp += cb.maxHp;
    critPct += cb.critPct;
    bossDmgPct += cb.bossDmgPct;
    cardNames.push(`${mob.name}卡`);
  }

  return {
    name: `${refine > 0 ? `+${refine} ` : ''}${def.name}`,
    tier: def.tier,
    refine,
    atk,
    matk,
    maxHp,
    critPct,
    aspdPct,
    bossDmgPct,
    effectLabel: def.effectLabel,
    cardNames,
    color: def.color,
  };
}

export function recommendWeaponForLevel(lv: number): { tier: 1 | 2 | 3 | 4 | 5 | 6; refine: number } {
  if (lv >= 125) return { tier: 6, refine: 15 };
  if (lv >= 90) return { tier: 5, refine: 12 };
  if (lv >= 60) return { tier: 4, refine: 10 };
  if (lv >= 35) return { tier: 3, refine: 8 };
  if (lv >= 15) return { tier: 2, refine: 5 };
  return { tier: 1, refine: 2 };
}

export interface ShopPotionDef {
  id: 'hp' | 'sp' | 'awake';
  name: string;
  icon: string;
  cost: number;
  amount: number;
  desc: string;
}

export const POTION_SHOP_ITEMS: ShopPotionDef[] = [
  { id: 'hp', name: '赤紅藥水 ×5', icon: '❤️', cost: 100, amount: 5, desc: '回復 42% 最大生命' },
  { id: 'sp', name: '湛藍藥水 ×5', icon: '💧', cost: 120, amount: 5, desc: '回復 55% 最大魔力' },
  { id: 'awake', name: '覺醒藥水 ×3', icon: '⚡', cost: 220, amount: 3, desc: '攻速暴增與爆擊增益' },
];

export interface ShopBlessingDef {
  id: 'bless_might' | 'bless_guard' | 'bless_haste' | 'bless_sanctuary';
  name: string;
  icon: string;
  cost: number;
  durationSec: number;
  color: string;
  desc: string;
}

export const BLESSING_SHOP_ITEMS: ShopBlessingDef[] = [
  { id: 'bless_might', name: '戰神武神祝福', icon: '🔥', cost: 260, durationSec: 180, color: '#fb923c', desc: '全隊攻擊／魔攻 +25%（180s）' },
  { id: 'bless_guard', name: '聖域金剛護佑', icon: '🛡️', cost: 240, durationSec: 180, color: '#fde047', desc: '全隊減傷 +22%（180s）' },
  { id: 'bless_haste', name: '疾風蓮步靈躍', icon: '💨', cost: 280, durationSec: 180, color: '#38bdf8', desc: '攻速 +28%・暴擊 +12%（180s）' },
  { id: 'bless_sanctuary', name: '梵光回春法印', icon: '✨', cost: 220, durationSec: 180, color: '#4ade80', desc: '每秒持續回復生命／魔力（180s）' },
];

export function getBiomeMerchantMeta(biome: BiomeId): { name: string; roleTitle: string; ringHex: number; greet: string } {
  switch (biome) {
    case 'water':
      return { name: '汐語補給官', roleTitle: '碧海安全驛站', ringHex: 0x00e5ff, greet: '歡迎抵達碧海驛站，請補給靈藥與護身法陣。' };
    case 'volcano':
      return { name: '赤焰鍛造商', roleTitle: '熔岩安全驛站', ringHex: 0xff5e1a, greet: '前路熾熱兇險，強化兵裝與護盾後再前進吧！' };
    case 'snow':
      return { name: '雪域商隊', roleTitle: '霜原安全驛站', ringHex: 0x7dd3fc, greet: '暴風雪正盛，來點溫熱靈藥與祝福暖身。' };
    case 'desert':
      return { name: '沙海旅商', roleTitle: '綠洲安全驛站', ringHex: 0xfacc15, greet: '綠洲是唯一的庇護，補充水分與裝備吧。' };
    case 'cavern':
    case 'sanctum':
      return { name: '星穹巡禮官', roleTitle: '聖域結界驛站', ringHex: 0xd500f9, greet: '古老結界守護此處，整備完畢即可挑戰首領。' };
    case 'forest':
      return { name: '森語旅商', roleTitle: '密林安全驛站', ringHex: 0x34d399, greet: '林間魔物兇猛，先補給藥水與祝福再沿大道前進！' };
    default:
      return { name: '驛站補給官', roleTitle: '風格安全驛站', ringHex: 0x00ff88, greet: '歡迎來到沿途安全驛站，可購買藥水、祝福與武器。' };
  }
}

export interface ArmorTierDef {
  tier: 1 | 2 | 3 | 4 | 5 | 6;
  name: string;
  maxHp: number;
  defPct: number; // flat dmg reduction bonus 0..0.32
  mdefPct: number;
  color: string;
}

export const ARMOR_TIER_DEFS: readonly ArmorTierDef[] = [
  { tier: 1, name: '見習旅衣', maxHp: 0, defPct: 0.0, mdefPct: 0.0, color: '#cbd5e1' },
  { tier: 2, name: '精鋼鎖子甲', maxHp: 320, defPct: 0.06, mdefPct: 0.05, color: '#4ade80' },
  { tier: 3, name: '秘銀聖紋鎧', maxHp: 780, defPct: 0.12, mdefPct: 0.10, color: '#38bdf8' },
  { tier: 4, name: '蒼嵐護界戰袍', maxHp: 1450, defPct: 0.18, mdefPct: 0.15, color: '#c084fc' },
  { tier: 5, name: '星骸不滅重甲', maxHp: 2400, defPct: 0.24, mdefPct: 0.20, color: '#fb923c' },
  { tier: 6, name: '神話・天穹聖衣', maxHp: 3650, defPct: 0.30, mdefPct: 0.26, color: '#fde047' },
];

export interface AccessoryTierDef {
  tier: 1 | 2 | 3 | 4 | 5 | 6;
  name: string;
  critPct: number;
  aspdPct: number;
  dmgRedPct: number;
  color: string;
}

export const ACCESSORY_TIER_DEFS: readonly AccessoryTierDef[] = [
  { tier: 1, name: '木雕護符', critPct: 0.0, aspdPct: 0.0, dmgRedPct: 0.0, color: '#cbd5e1' },
  { tier: 2, name: '疾風指環', critPct: 0.03, aspdPct: 0.04, dmgRedPct: 0.02, color: '#4ade80' },
  { tier: 3, name: '秘銀共鳴鍊', critPct: 0.06, aspdPct: 0.08, dmgRedPct: 0.04, color: '#38bdf8' },
  { tier: 4, name: '蒼嵐雙子墜', critPct: 0.09, aspdPct: 0.12, dmgRedPct: 0.06, color: '#c084fc' },
  { tier: 5, name: '星骸洞察印', critPct: 0.13, aspdPct: 0.16, dmgRedPct: 0.08, color: '#fb923c' },
  { tier: 6, name: '神話・永恆星戒', critPct: 0.18, aspdPct: 0.22, dmgRedPct: 0.12, color: '#fde047' },
];

export function getArmorTierDef(tier: number): ArmorTierDef {
  const idx = Math.max(0, Math.min(5, Math.round(tier) - 1));
  return ARMOR_TIER_DEFS[idx];
}

export function getAccessoryTierDef(tier: number): AccessoryTierDef {
  const idx = Math.max(0, Math.min(5, Math.round(tier) - 1));
  return ACCESSORY_TIER_DEFS[idx];
}

export function recommendGearTierForLevel(lv: number): 1 | 2 | 3 | 4 | 5 | 6 {
  if (lv >= 125) return 6;
  if (lv >= 90) return 5;
  if (lv >= 60) return 4;
  if (lv >= 35) return 3;
  if (lv >= 15) return 2;
  return 1;
}
