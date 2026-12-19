import type { ElementType, HeroClassId } from '../types';

export interface HeroClassPerks {
  hpMult: number;
  atkMult: number;
  atkSpeedMult: number;
  moveSpeedMult: number;
  slashScaleMult: number;
  skillDmgMult: number;
  critBonus: number;
  cdRateMult: number;
  hpRegenPerSec: number;
  counterBonus: number;
}

export interface HeroClassDef {
  id: HeroClassId;
  name: string;
  shortName: string;
  enName: string;
  icon: string;
  defaultElement: ElementType;
  accentColor: string;
  glowColor: string;
  perkSummary: string;
  avatarUrl: string;
  perks: HeroClassPerks;
}

export const HERO_CLASSES: Record<HeroClassId, HeroClassDef> = {
  knight: {
    id: 'knight',
    name: '聖殿騎士',
    shortName: '騎士',
    enName: 'Knight',
    icon: '🛡️',
    defaultElement: 'wind',
    accentColor: '#0284c7',
    glowColor: '#38bdf8',
    perkSummary: 'HP +15% · 普攻揮砍範圍 +8%',
    avatarUrl: './assets/heroes/knight_avatar.webp',
    perks: {
      hpMult: 1.15,
      atkMult: 1.04,
      atkSpeedMult: 1.0,
      moveSpeedMult: 1.0,
      slashScaleMult: 1.08,
      skillDmgMult: 1.0,
      critBonus: 0,
      cdRateMult: 1.0,
      hpRegenPerSec: 0,
      counterBonus: 0,
    },
  },
  mage: {
    id: 'mage',
    name: '星詠魔導',
    shortName: '魔導',
    enName: 'Mage',
    icon: '🪄',
    defaultElement: 'fire',
    accentColor: '#ea580c',
    glowColor: '#fb923c',
    perkSummary: '技能 1~4 爆發威力 +15%',
    avatarUrl: './assets/heroes/mage_avatar.webp',
    perks: {
      hpMult: 0.96,
      atkMult: 1.0,
      atkSpeedMult: 1.0,
      moveSpeedMult: 1.0,
      slashScaleMult: 1.05,
      skillDmgMult: 1.15,
      critBonus: 0.04,
      cdRateMult: 1.04,
      hpRegenPerSec: 0,
      counterBonus: 0.05,
    },
  },
  archer: {
    id: 'archer',
    name: '疾風遊俠',
    shortName: '遊俠',
    enName: 'Archer',
    icon: '🏹',
    defaultElement: 'wind',
    accentColor: '#059669',
    glowColor: '#34d399',
    perkSummary: '攻速 +12% · 跑速 +8%',
    avatarUrl: './assets/heroes/archer_avatar.webp',
    perks: {
      hpMult: 1.0,
      atkMult: 1.02,
      atkSpeedMult: 1.12,
      moveSpeedMult: 1.08,
      slashScaleMult: 1.06,
      skillDmgMult: 1.04,
      critBonus: 0.06,
      cdRateMult: 1.0,
      hpRegenPerSec: 0,
      counterBonus: 0,
    },
  },
  assassin: {
    id: 'assassin',
    name: '影襲刺客',
    shortName: '刺客',
    enName: 'Assassin',
    icon: '🗡️',
    defaultElement: 'thunder',
    accentColor: '#7c3aed',
    glowColor: '#c084fc',
    perkSummary: '暴擊率 +12% · 閃避突襲靈敏',
    avatarUrl: './assets/heroes/assassin_avatar.webp',
    perks: {
      hpMult: 0.98,
      atkMult: 1.06,
      atkSpeedMult: 1.08,
      moveSpeedMult: 1.06,
      slashScaleMult: 1.0,
      skillDmgMult: 1.04,
      critBonus: 0.12,
      cdRateMult: 1.0,
      hpRegenPerSec: 0,
      counterBonus: 0,
    },
  },
  priest: {
    id: 'priest',
    name: '聖光神官',
    shortName: '神官',
    enName: 'Priest',
    icon: '✝️',
    defaultElement: 'thunder',
    accentColor: '#d97706',
    glowColor: '#facc15',
    perkSummary: '每秒緩回 2% HP · 聖雷破魔 +10%',
    avatarUrl: './assets/heroes/priest_avatar.webp',
    perks: {
      hpMult: 1.08,
      atkMult: 1.0,
      atkSpeedMult: 1.0,
      moveSpeedMult: 1.0,
      slashScaleMult: 1.0,
      skillDmgMult: 1.06,
      critBonus: 0,
      cdRateMult: 1.06,
      hpRegenPerSec: 0.02,
      counterBonus: 0.1,
    },
  },
  ninja: {
    id: 'ninja',
    name: '蒼嵐忍者',
    shortName: '忍者',
    enName: 'Ninja',
    icon: '🌀',
    defaultElement: 'water',
    accentColor: '#0d9488',
    glowColor: '#2dd4bf',
    perkSummary: '技能冷卻恢復 +12% · 跑速 +6%',
    avatarUrl: './assets/heroes/ninja_avatar.webp',
    perks: {
      hpMult: 1.0,
      atkMult: 1.04,
      atkSpeedMult: 1.06,
      moveSpeedMult: 1.06,
      slashScaleMult: 1.04,
      skillDmgMult: 1.06,
      critBonus: 0.05,
      cdRateMult: 1.12,
      hpRegenPerSec: 0,
      counterBonus: 0,
    },
  },
};

export function getHeroClassDef(classId: HeroClassId): HeroClassDef {
  return HERO_CLASSES[classId] ?? HERO_CLASSES.knight;
}
