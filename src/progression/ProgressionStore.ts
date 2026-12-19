import {
  RO_GEM_SETS,
  RO_GEMS,
  RO_JOBS_DB,
  allocateStatsByWeights,
  computeJobCombatProfile,
  createDefaultBuildForClass,
  getSkillById,
  type ClassBuildSave,
  type ComputedJobCombatProfile,
  type GemId,
  type GemTier,
  type RoGemSetId,
  type SixStatKey,
  type SixStats,
} from '../data/jobs_db';
import { ALL_RO_MOB_LIST } from '../data/mob_db';
import {
  computeWeaponBonus,
  getAccessoryTierDef,
  getArmorTierDef,
  getWeaponRefineCost,
  getWeaponTierDef,
  recommendGearTierForLevel,
  recommendWeaponForLevel,
  type ComputedWeaponBonus,
  type EquippedWeaponSave,
} from '../data/weapons_db';
import { PartyLab, roster as labRoster, type MemberLabOverride } from './PartyLab';
import {
  createDefaultAppearances,
  EYE_COLOR_SWATCHES,
  EYE_STYLE_OPTIONS,
  HAIR_COLOR_SWATCHES,
  HAIR_STYLE_OPTIONS,
  SKIN_TONE_SWATCHES,
  type HeroAppearance,
} from '../data/appearance_db';
import {
  CAMP_CENTER_X,
  CAMP_CENTER_Z,
  RUINS_CENTER_X,
  RUINS_CENTER_Z,
  ALTAR_X,
  ALTAR_Z,
} from '../world/TerrainHeightmap';
import {
  HERO_CLASS_ORDER,
  ZONE_ORDER,
  type DifficultyMode,
  type HeroClassId,
  type QuestSnapshot,
  type SkillPageIndex,
  type ZoneId,
} from '../types';

export interface HudCollapsedState {
  buffBar: boolean;
  leftPanel: boolean;
  topDrawer: boolean;
  potionBar: boolean;
  gmBar: boolean;
  cleanScreen: boolean;
  leftTab: 'quest' | 'party';
}

export interface PotionInventory {
  hp: number;
  sp: number;
  awake: number;
}

export interface Chapter1StoryState {
  step: 0 | 1 | 2 | 3 | 4 | 5; // 5 = Chapter 1 completed
  crystals: [boolean, boolean, boolean];
  ruinsChestOpened: boolean;
  eliteKilled: boolean;
  bossKilled: boolean;
}

interface QuestStepDef {
  id: string;
  kind: 'kill_any' | 'open_chest' | 'zone_kill' | 'kill_boss';
  title: string;
  target: number;
  rewardExp: number;
  rewardCores: number;
  targetZone?: ZoneId;
}

const STORY_QUESTS: readonly QuestStepDef[] = [
  {
    id: 'q3_emerald_lake',
    kind: 'zone_kill',
    title: '世界遠征 I：於翡翠水境擊退 6 隻魔物',
    target: 6,
    rewardExp: 280,
    rewardCores: 2,
    targetZone: 'emerald_lake',
  },
  {
    id: 'q2_golden_chest',
    kind: 'open_chest',
    title: '尋寶獵人：開啟 2 座 3D 黃金寶箱',
    target: 2,
    rewardExp: 320,
    rewardCores: 2,
  },
  {
    id: 'q4_flame_canyon',
    kind: 'zone_kill',
    title: '世界遠征 II：於烈焰赤谷擊退 8 隻魔物',
    target: 8,
    rewardExp: 440,
    rewardCores: 3,
    targetZone: 'flame_canyon',
  },
  {
    id: 'q5_thunder_boss',
    kind: 'kill_boss',
    title: '星霆王座：討伐高階區域 MVP 首領',
    target: 1,
    rewardExp: 680,
    rewardCores: 4,
    targetZone: 'thunder_altar',
  },
];

export interface PersistedSaveV7 {
  version: 7;
  zoneId: ZoneId;
  heroClass: HeroClassId;
  level: number;
  exp: number;
  expToNext: number;
  jobLevel: number;
  jobExp: number;
  jobExpToNext: number;
  kills: number;
  gold: number;
  starCores: number;
  questIndex: number;
  questProgress: number;
  testMode: boolean;
  difficulty: DifficultyMode;
  godMode: boolean;
  activeSkillPage: SkillPageIndex;
  hudCollapsed: HudCollapsedState;
  potions: PotionInventory;
  collectedCards: string[];
  collectedCardIds: number[];
  materials: Record<string, number>;
  mobKills: Record<number, number>;
  partyCompanions: HeroClassId[];
  visitedZones: ZoneId[];
  chapter1: Chapter1StoryState;
  jobBuilds: Record<HeroClassId, ClassBuildSave>;
  weapons: Record<HeroClassId, EquippedWeaponSave>;
  appearances: Record<HeroClassId, HeroAppearance>;
}

const SAVE_STORAGE_KEY_V7 = 'pastel_stormblade_v3_m7_save';
const SAVE_STORAGE_KEY_V6 = 'pastel_stormblade_v3_m6_save';

// Fast lookup table for exclusive mob material sell values & Codex mapping
const MATERIAL_SELL_PRICE: Record<string, number> = {};
for (const mob of ALL_RO_MOB_LIST) {
  for (const d of mob.drops) {
    if (!d.isCard && d.sellValue) {
      MATERIAL_SELL_PRICE[d.name] = d.sellValue;
    }
  }
}

export function getMaterialSellValue(name: string): number {
  return MATERIAL_SELL_PRICE[name] ?? 24;
}

function createDefaultJobBuilds(): Record<HeroClassId, ClassBuildSave> {
  return {
    knight: createDefaultBuildForClass('knight'),
    mage: createDefaultBuildForClass('mage'),
    archer: createDefaultBuildForClass('archer'),
    assassin: createDefaultBuildForClass('assassin'),
    priest: createDefaultBuildForClass('priest'),
    ninja: createDefaultBuildForClass('ninja'),
  };
}

function createDefaultWeapons(): Record<HeroClassId, EquippedWeaponSave> {
  const mk = (): EquippedWeaponSave => ({ tier: 1, refine: 0, cards: [null, null] });
  return { knight: mk(), mage: mk(), archer: mk(), assassin: mk(), priest: mk(), ninja: mk() };
}

function createDefaultHudState(): HudCollapsedState {
  return {
    buffBar: false,
    leftPanel: false,
    topDrawer: true,
    potionBar: false,
    gmBar: true,
    cleanScreen: false,
    leftTab: 'quest',
  };
}

function createDefaultChapter1(): Chapter1StoryState {
  return {
    step: 0,
    crystals: [false, false, false],
    ruinsChestOpened: false,
    eliteKilled: false,
    bossKilled: false,
  };
}

function createDefaultSave(): PersistedSaveV7 {
  return {
    version: 7,
    zoneId: 'southwind',
    heroClass: 'knight',
    level: 1,
    exp: 0,
    expToNext: 120,
    jobLevel: 1,
    jobExp: 0,
    jobExpToNext: 90,
    kills: 0,
    gold: 600,
    starCores: 2,
    questIndex: 0,
    questProgress: 0,
    testMode: false,
    difficulty: 'challenge',
    godMode: false,
    activeSkillPage: 0,
    hudCollapsed: createDefaultHudState(),
    potions: { hp: 15, sp: 15, awake: 6 },
    collectedCards: [],
    collectedCardIds: [],
    materials: {},
    mobKills: {},
    partyCompanions: ['priest', 'archer', 'mage'],
    visitedZones: ['southwind'],
    chapter1: createDefaultChapter1(),
    jobBuilds: createDefaultJobBuilds(),
    weapons: createDefaultWeapons(),
    appearances: createDefaultAppearances(),
  };
}

function sanitizeBuild(classId: HeroClassId, raw: Partial<ClassBuildSave> | undefined): ClassBuildSave {
  const def = createDefaultBuildForClass(classId);
  if (!raw) return def;
  const job = RO_JOBS_DB[classId];
  const validSkills = new Set(job.skillTree.map((s) => s.id));
  const validAffixes = new Set(job.affixes.map((a) => a.id));
  const schoolId = job.schools.some((s) => s.id === raw.schoolId) ? (raw.schoolId as string) : def.schoolId;

  const skillLevels: Record<string, number> = {};
  if (raw.skillLevels && typeof raw.skillLevels === 'object') {
    for (const [k, v] of Object.entries(raw.skillLevels)) {
      if (!validSkills.has(k)) continue;
      const sk = getSkillById(classId, k)!;
      const lv = Math.max(0, Math.min(sk.maxLv, Math.floor(Number(v) || 0)));
      if (lv > 0) skillLevels[k] = lv;
    }
  } else {
    Object.assign(skillLevels, def.skillLevels);
  }

  const hotbar: Array<string | null> = Array.from({ length: 10 }, (_, idx) => {
    const rawId = Array.isArray(raw.hotbar) ? raw.hotbar[idx] : def.hotbar[idx];
    if (!rawId || !validSkills.has(rawId)) return null;
    const sk = getSkillById(classId, rawId)!;
    if (sk.type === 'passive' || (skillLevels[rawId] ?? 0) <= 0) return null;
    return rawId;
  });

  const affixes = Array.isArray(raw.affixes)
    ? raw.affixes.filter((a): a is string => validAffixes.has(a)).slice(0, 2)
    : def.affixes;

  const gemSlots = ([0, 1, 2] as const).map((i) => {
    const sl = Array.isArray(raw.gemSlots) ? raw.gemSlots[i] : def.gemSlots[i];
    const gemId = sl && sl.gemId in RO_GEMS ? (sl.gemId as GemId) : def.gemSlots[i].gemId;
    const tier: GemTier = sl && (sl.tier === 1 || sl.tier === 2 || sl.tier === 3) ? sl.tier : 1;
    return { gemId, tier };
  }) as [ClassBuildSave['gemSlots'][0], ClassBuildSave['gemSlots'][1], ClassBuildSave['gemSlots'][2]];

  const stats: SixStats = {
    str: Math.max(1, Math.min(180, Math.floor(raw.stats?.str ?? def.stats.str))),
    agi: Math.max(1, Math.min(180, Math.floor(raw.stats?.agi ?? def.stats.agi))),
    vit: Math.max(1, Math.min(180, Math.floor(raw.stats?.vit ?? def.stats.vit))),
    int: Math.max(1, Math.min(180, Math.floor(raw.stats?.int ?? def.stats.int))),
    dex: Math.max(1, Math.min(180, Math.floor(raw.stats?.dex ?? def.stats.dex))),
    luk: Math.max(1, Math.min(180, Math.floor(raw.stats?.luk ?? def.stats.luk))),
  };

  return { schoolId, skillLevels, hotbar, affixes, gemSlots, stats };
}

export class ProgressionStore {
  public state: PersistedSaveV7;
  public readonly lab = new PartyLab();
  private official?: PersistedSaveV7;
  private listeners: Array<() => void> = [];

  constructor() {
    this.state = this.loadFromStorage();
  }

  public subscribe(fn: () => void): void {
    this.listeners.push(fn);
  }

  private notify(): void {
    for (const fn of this.listeners) fn();
  }

  private loadFromStorage(): PersistedSaveV7 {
    try {
      const rawV7 = window.localStorage.getItem(SAVE_STORAGE_KEY_V7);
      const raw = rawV7 ?? window.localStorage.getItem(SAVE_STORAGE_KEY_V6);
      if (!raw) return createDefaultSave();
      const parsed = JSON.parse(raw) as Partial<PersistedSaveV7> & { version?: number };
      if (parsed.version !== 7 && parsed.version !== 6) return createDefaultSave();

      const def = createDefaultSave();
      const zoneId = parsed.zoneId && ZONE_ORDER.includes(parsed.zoneId) ? parsed.zoneId : 'southwind';
      const heroClass = HERO_CLASS_ORDER.includes(parsed.heroClass as HeroClassId)
        ? (parsed.heroClass as HeroClassId)
        : 'knight';

      const builds: Record<HeroClassId, ClassBuildSave> = {
        knight: sanitizeBuild('knight', parsed.jobBuilds?.knight),
        mage: sanitizeBuild('mage', parsed.jobBuilds?.mage),
        archer: sanitizeBuild('archer', parsed.jobBuilds?.archer),
        assassin: sanitizeBuild('assassin', parsed.jobBuilds?.assassin),
        priest: sanitizeBuild('priest', parsed.jobBuilds?.priest),
        ninja: sanitizeBuild('ninja', parsed.jobBuilds?.ninja),
      };

      const hc = parsed.hudCollapsed ?? def.hudCollapsed;
      const partyCompanions = Array.isArray(parsed.partyCompanions)
        ? parsed.partyCompanions
            .filter((c): c is HeroClassId => HERO_CLASS_ORDER.includes(c as HeroClassId) && c !== heroClass)
            .filter((c, i, arr) => arr.indexOf(c) === i)
            .slice(0, 3)
        : [];

      const difficulty: DifficultyMode =
        parsed.difficulty === 'normal' || parsed.difficulty === 'challenge' || parsed.difficulty === 'extreme'
          ? parsed.difficulty
          : 'challenge';

      const visitedSet = new Set<string>(['southwind', zoneId]);
      if (Array.isArray(parsed.visitedZones)) {
        for (const z of parsed.visitedZones) {
          if (typeof z === 'string' && ZONE_ORDER.includes(z)) visitedSet.add(z);
        }
      }

      const rawCh1 = parsed.chapter1;
      const ch1StepRaw = rawCh1?.step ?? 0;
      const chapter1: Chapter1StoryState = {
        step: ch1StepRaw >= 0 && ch1StepRaw <= 5 ? (ch1StepRaw as Chapter1StoryState['step']) : 0,
        crystals: Array.isArray(rawCh1?.crystals) && rawCh1.crystals.length === 3
          ? [Boolean(rawCh1.crystals[0]), Boolean(rawCh1.crystals[1]), Boolean(rawCh1.crystals[2])]
          : [false, false, false],
        ruinsChestOpened: Boolean(rawCh1?.ruinsChestOpened),
        eliteKilled: Boolean(rawCh1?.eliteKilled),
        bossKilled: Boolean(rawCh1?.bossKilled),
      };

      const materials: Record<string, number> = {};
      if (parsed.materials && typeof parsed.materials === 'object') {
        for (const [k, v] of Object.entries(parsed.materials)) {
          const n = Math.floor(Number(v) || 0);
          if (n > 0) materials[k] = n;
        }
      }

      const mobKills: Record<number, number> = {};
      if (parsed.mobKills && typeof parsed.mobKills === 'object') {
        for (const [k, v] of Object.entries(parsed.mobKills)) {
          const id = Number(k);
          const n = Math.floor(Number(v) || 0);
          if (Number.isFinite(id) && n > 0) mobKills[id] = n;
        }
      }

      return {
        version: 7,
        zoneId,
        heroClass,
        level: Math.max(1, Math.min(180, Math.floor(parsed.level ?? 1))),
        exp: Math.max(0, Math.floor(parsed.exp ?? 0)),
        expToNext: Math.max(100, Math.floor(parsed.expToNext ?? 120)),
        jobLevel: Math.max(1, Math.min(99, Math.floor(parsed.jobLevel ?? 1))),
        jobExp: Math.max(0, Math.floor(parsed.jobExp ?? 0)),
        jobExpToNext: Math.max(80, Math.floor(parsed.jobExpToNext ?? 90)),
        kills: Math.max(0, Math.floor(parsed.kills ?? 0)),
        gold: Math.max(0, Math.floor(parsed.gold ?? 120)),
        starCores: Math.max(0, Math.floor(parsed.starCores ?? 2)),
        questIndex: Math.max(0, Math.floor(parsed.questIndex ?? 0)),
        questProgress: Math.max(0, Math.floor(parsed.questProgress ?? 0)),
        testMode: false,
        difficulty,
        godMode: Boolean(parsed.godMode),
        activeSkillPage: parsed.activeSkillPage === 1 ? 1 : 0,
        hudCollapsed: {
          buffBar: Boolean(hc.buffBar),
          leftPanel: Boolean(hc.leftPanel),
          topDrawer: hc.topDrawer ?? true,
          potionBar: Boolean(hc.potionBar),
          gmBar: hc.gmBar ?? true,
          cleanScreen: Boolean(hc.cleanScreen),
          leftTab: hc.leftTab === 'party' ? 'party' : 'quest',
        },
        potions: {
          hp: Math.max(0, Math.min(999, Math.floor(parsed.potions?.hp ?? 15))),
          sp: Math.max(0, Math.min(999, Math.floor(parsed.potions?.sp ?? 15))),
          awake: Math.max(0, Math.min(999, Math.floor(parsed.potions?.awake ?? 6))),
        },
        collectedCards: Array.isArray(parsed.collectedCards)
          ? parsed.collectedCards.filter((c): c is string => typeof c === 'string').slice(0, 260)
          : [],
        collectedCardIds: Array.isArray(parsed.collectedCardIds)
          ? parsed.collectedCardIds.filter((n): n is number => typeof n === 'number').slice(0, 260)
          : [],
        materials,
        mobKills,
        partyCompanions,
        visitedZones: [...visitedSet],
        chapter1,
        jobBuilds: builds,
        weapons: (() => {
          const wDef = createDefaultWeapons();
          const rawW = parsed.weapons;
          if (rawW && typeof rawW === 'object') {
            for (const cid of HERO_CLASS_ORDER) {
              const e = rawW[cid];
              if (e && typeof e === 'object') {
                const t = Math.max(1, Math.min(6, Math.round(Number(e.tier) || 1))) as 1 | 2 | 3 | 4 | 5 | 6;
                const ref = Math.max(0, Math.min(15, Math.round(Number(e.refine) || 0)));
                const cards: [number | null, number | null] = [
                  typeof e.cards?.[0] === 'number' ? e.cards[0] : null,
                  typeof e.cards?.[1] === 'number' ? e.cards[1] : null,
                ];
                wDef[cid] = { tier: t, refine: ref, cards };
              }
            }
          }
          return wDef;
        })(),
        appearances: (() => {
          const aDef = createDefaultAppearances();
          const rawA = parsed.appearances;
          if (rawA && typeof rawA === 'object') {
            for (const cid of HERO_CLASS_ORDER) {
              const e = rawA[cid];
              if (e && typeof e === 'object') {
                aDef[cid] = {
                  gender: e.gender === 'male' || e.gender === 'female' ? e.gender : aDef[cid].gender,
                  hairStyle: HAIR_STYLE_OPTIONS.some((o) => o.id === e.hairStyle) ? e.hairStyle : aDef[cid].hairStyle,
                  hairColor: typeof e.hairColor === 'string' ? e.hairColor : aDef[cid].hairColor,
                  skinTone: typeof e.skinTone === 'string' ? e.skinTone : aDef[cid].skinTone,
                  eyeStyle: EYE_STYLE_OPTIONS.some((o) => o.id === e.eyeStyle) ? e.eyeStyle : aDef[cid].eyeStyle,
                  eyeColor: typeof e.eyeColor === 'string' ? e.eyeColor : aDef[cid].eyeColor,
                };
              }
            }
          }
          return aDef;
        })(),
      };
    } catch {
      return createDefaultSave();
    }
  }

  public isTestIsolated(): boolean {
    return Boolean(this.state.testMode || this.official);
  }

  public save(): void {
    // Strictly isolate live localStorage from any GM / 4-player test session mutations!
    if (this.state.testMode || this.official) {
      this.notify();
      return;
    }
    try {
      window.localStorage.setItem(SAVE_STORAGE_KEY_V7, JSON.stringify(this.state));
    } catch {
      // Ignore quota errors
    }
    this.notify();
  }

  public resetAll(): void {
    // Never wipe the real save while inside isolated GM test mode
    if (this.official || this.state.testMode) {
      return;
    }
    try {
      window.localStorage.removeItem(SAVE_STORAGE_KEY_V7);
      window.localStorage.removeItem(SAVE_STORAGE_KEY_V6);
    } catch {
      // Ignore
    }
    this.state = createDefaultSave();
    this.save();
  }

  public getBuild(classId: HeroClassId = this.state.heroClass): ClassBuildSave {
    return this.state.jobBuilds[classId];
  }

  public getSkillPointBudget(classId?: HeroClassId): number {
    const jlv = classId ? this.getMemberLoadout(classId).jobLevel : this.state.jobLevel;
    return 10 + (jlv - 1) * 2 + this.state.starCores * 2;
  }

  public getUsedSkillPoints(classId: HeroClassId = this.state.heroClass): number {
    const b = this.getBuild(classId);
    let used = 0;
    for (const v of Object.values(b.skillLevels)) used += v;
    return used;
  }

  public getFreeSkillPoints(classId: HeroClassId = this.state.heroClass): number {
    return Math.max(0, this.getSkillPointBudget(classId) - this.getUsedSkillPoints(classId));
  }

  public getStatPointBudget(): number {
    return 10 + (this.state.level - 1) * 6;
  }

  public getUsedStatPoints(classId: HeroClassId = this.state.heroClass): number {
    const s = this.getBuild(classId).stats;
    return s.str + s.agi + s.vit + s.int + s.dex + s.luk - 6;
  }

  public getFreeStatPoints(classId: HeroClassId = this.state.heroClass): number {
    return Math.max(0, this.getStatPointBudget() - this.getUsedStatPoints(classId));
  }

  public getWeaponSave(classId: HeroClassId = this.state.heroClass): EquippedWeaponSave {
    return this.state.weapons[classId] ?? { tier: 1, refine: 0, cards: [null, null] };
  }

  public getMemberLoadout(classId: HeroClassId = this.state.heroClass): MemberLabOverride {
    const w = this.getWeaponSave(classId);
    const rec = recommendGearTierForLevel(this.state.level);
    return this.lab.read(this.state, classId, w, this.state.testMode ? rec : 1, this.state.testMode ? rec : 1);
  }

  public getWeaponBonus(classId: HeroClassId = this.state.heroClass): ComputedWeaponBonus {
    const kit = this.getMemberLoadout(classId);
    const effectiveWeapon: EquippedWeaponSave = this.state.testMode
      ? { tier: kit.weaponTier, refine: kit.refine, cards: kit.cards }
      : this.getWeaponSave(classId);
    return computeWeaponBonus(classId, effectiveWeapon);
  }

  public getCardCollectionBonus(): { cards: number; atkBonus: number; matkBonus: number; hpBonus: number; critBonusPct: number } {
    const cards = Math.max(this.state.collectedCards.length, this.state.collectedCardIds.length);
    return {
      cards,
      atkBonus: cards * 3,
      matkBonus: cards * 3,
      hpBonus: cards * 22,
      critBonusPct: Math.min(0.18, cards * 0.002),
    };
  }

  public getCodexUnlockedCount(): number {
    return Object.keys(this.state.mobKills).length;
  }

  public getComputedProfile(classId: HeroClassId = this.state.heroClass): ComputedJobCombatProfile {
    const kit = this.getMemberLoadout(classId);
    const prof = computeJobCombatProfile(classId, kit.level, kit.jobLevel, this.getBuild(classId));
    const cardBonus = this.getCardCollectionBonus();
    if (cardBonus.cards > 0) {
      prof.atk += cardBonus.atkBonus;
      prof.matk += cardBonus.matkBonus;
      prof.maxHp += cardBonus.hpBonus;
      prof.critPct = Math.min(0.85, prof.critPct + cardBonus.critBonusPct);
    }
    const wb = this.getWeaponBonus(classId);
    const armor = getArmorTierDef(kit.armorTier);
    const acc = getAccessoryTierDef(kit.accessoryTier);
    prof.atk += wb.atk;
    prof.matk += wb.matk;
    prof.maxHp += wb.maxHp + armor.maxHp;
    prof.critPct = Math.min(0.92, prof.critPct + wb.critPct + acc.critPct);
    prof.aspdMult = Math.min(2.8, prof.aspdMult * (1 + wb.aspdPct + acc.aspdPct));
    prof.dmgRedPct = Math.min(0.75, prof.dmgRedPct + armor.defPct + acc.dmgRedPct);
    return prof;
  }

  public canUnlockOrUpgradeSkill(classId: HeroClassId, skillId: string): boolean {
    const sk = getSkillById(classId, skillId);
    if (!sk) return false;
    const b = this.getBuild(classId);
    const cur = b.skillLevels[skillId] ?? 0;
    if (cur >= sk.maxLv) return false;
    if (this.getFreeSkillPoints(classId) < 1) return false;
    if (sk.prereq && (b.skillLevels[sk.prereq.skillId] ?? 0) < sk.prereq.lv) return false;
    return true;
  }

  public isSkillPrereqMet(classId: HeroClassId, skillId: string): boolean {
    const sk = getSkillById(classId, skillId);
    if (!sk) return false;
    if (!sk.prereq) return true;
    const b = this.getBuild(classId);
    return (b.skillLevels[sk.prereq.skillId] ?? 0) >= sk.prereq.lv;
  }

  public adjustSkillLevel(classId: HeroClassId, skillId: string, delta: 1 | -1): boolean {
    const sk = getSkillById(classId, skillId);
    if (!sk) return false;
    const b = this.getBuild(classId);
    const cur = b.skillLevels[skillId] ?? 0;
    if (delta > 0) {
      if (!this.canUnlockOrUpgradeSkill(classId, skillId)) return false;
      b.skillLevels[skillId] = cur + 1;
      if (cur === 0 && sk.type !== 'passive' && !b.hotbar.includes(skillId)) {
        const emptyIdx = b.hotbar.findIndex((x) => x === null);
        if (emptyIdx !== -1) b.hotbar[emptyIdx] = skillId;
      }
      this.save();
      return true;
    }

    if (cur <= 0) return false;
    const nextLv = cur - 1;
    const job = RO_JOBS_DB[classId];
    for (const child of job.skillTree) {
      if ((b.skillLevels[child.id] ?? 0) > 0 && child.prereq?.skillId === skillId && nextLv < child.prereq.lv) {
        return false;
      }
    }
    if (nextLv === 0) {
      delete b.skillLevels[skillId];
      for (let i = 0; i < b.hotbar.length; i++) {
        if (b.hotbar[i] === skillId) b.hotbar[i] = null;
      }
    } else {
      b.skillLevels[skillId] = nextLv;
    }
    this.save();
    return true;
  }

  public respecSkills(classId: HeroClassId): void {
    const b = this.getBuild(classId);
    b.skillLevels = {};
    b.hotbar = Array(10).fill(null);
    this.save();
  }

  public applySchoolPreset(classId: HeroClassId, schoolId?: string): void {
    const job = RO_JOBS_DB[classId];
    const b = this.getBuild(classId);
    const school = job.schools.find((s) => s.id === (schoolId ?? b.schoolId)) ?? job.schools[0];
    b.schoolId = school.id;

    let budget = this.getSkillPointBudget();
    const nextLevels: Record<string, number> = {};
    for (const tier of [1, 2, 3] as const) {
      for (const sk of job.skillTree) {
        if (sk.tier !== tier) continue;
        const want = school.recommendedSkills[sk.id] ?? 0;
        if (want <= 0 || budget <= 0) continue;
        if (sk.prereq && (nextLevels[sk.prereq.skillId] ?? 0) < sk.prereq.lv) continue;
        const give = Math.min(sk.maxLv, want, budget);
        if (give > 0) {
          nextLevels[sk.id] = give;
          budget -= give;
        }
      }
    }
    b.skillLevels = nextLevels;
    b.hotbar = school.recommendedHotbar.map((sid) => (sid && (nextLevels[sid] ?? 0) > 0 ? sid : null));
    b.affixes = [...school.recommendedAffixes];

    const gemTier = Math.max(b.gemSlots[0].tier, b.gemSlots[1].tier, b.gemSlots[2].tier, 1) as GemTier;
    const setDef = RO_GEM_SETS.find((g) => g.id === school.recommendedGemSetId) ?? RO_GEM_SETS[0];
    b.gemSlots = [
      { gemId: setDef.requiredGems[0], tier: gemTier },
      { gemId: setDef.requiredGems[1], tier: gemTier },
      { gemId: setDef.requiredGems[2], tier: gemTier },
    ];
    b.stats = allocateStatsByWeights(this.getStatPointBudget(), school.statWeights);
    this.save();
  }

  public setHotbarSlot(classId: HeroClassId, globalIdx: number, skillId: string | null): boolean {
    if (globalIdx < 0 || globalIdx >= 10) return false;
    const b = this.getBuild(classId);
    if (skillId === null) {
      b.hotbar[globalIdx] = null;
      this.save();
      return true;
    }
    const sk = getSkillById(classId, skillId);
    if (!sk || sk.type === 'passive' || (b.skillLevels[skillId] ?? 0) <= 0) return false;

    const existingIdx = b.hotbar.indexOf(skillId);
    if (existingIdx !== -1 && existingIdx !== globalIdx) {
      b.hotbar[existingIdx] = b.hotbar[globalIdx];
    }
    b.hotbar[globalIdx] = skillId;
    this.save();
    return true;
  }

  public selectSchoolOnly(classId: HeroClassId, schoolId: string): void {
    const job = RO_JOBS_DB[classId];
    if (!job.schools.some((s) => s.id === schoolId)) return;
    this.getBuild(classId).schoolId = schoolId;
    this.save();
  }

  public toggleAffix(classId: HeroClassId, affixId: string): boolean {
    const job = RO_JOBS_DB[classId];
    if (!job.affixes.some((a) => a.id === affixId)) return false;
    const b = this.getBuild(classId);
    const idx = b.affixes.indexOf(affixId);
    if (idx !== -1) {
      b.affixes.splice(idx, 1);
      this.save();
      return false;
    }
    if (b.affixes.length >= 2) {
      b.affixes.shift();
    }
    b.affixes.push(affixId);
    this.save();
    return true;
  }

  public setGemSlot(classId: HeroClassId, slotIdx: 0 | 1 | 2, gemId: GemId, tier: GemTier): void {
    if (!(gemId in RO_GEMS)) return;
    const b = this.getBuild(classId);
    b.gemSlots[slotIdx] = { gemId, tier };
    this.save();
  }

  public applyGemSetPreset(classId: HeroClassId, setId: RoGemSetId, tier: GemTier): void {
    const setDef = RO_GEM_SETS.find((g) => g.id === setId);
    if (!setDef) return;
    const b = this.getBuild(classId);
    b.gemSlots = [
      { gemId: setDef.requiredGems[0], tier },
      { gemId: setDef.requiredGems[1], tier },
      { gemId: setDef.requiredGems[2], tier },
    ];
    this.save();
  }

  public allocateStat(classId: HeroClassId, key: SixStatKey, delta: number): boolean {
    const b = this.getBuild(classId);
    if (delta > 0) {
      const free = this.getFreeStatPoints(classId);
      const give = Math.min(delta, free, 180 - b.stats[key]);
      if (give <= 0) return false;
      b.stats[key] += give;
      this.save();
      return true;
    }
    if (delta < 0) {
      const take = Math.min(-delta, b.stats[key] - 1);
      if (take <= 0) return false;
      b.stats[key] -= take;
      this.save();
      return true;
    }
    return false;
  }

  public autoAllocateStats(classId: HeroClassId): void {
    const b = this.getBuild(classId);
    const job = RO_JOBS_DB[classId];
    const school = job.schools.find((s) => s.id === b.schoolId) ?? job.schools[0];
    b.stats = allocateStatsByWeights(this.getStatPointBudget(), school.statWeights);
    this.save();
  }

  public respecStats(classId: HeroClassId): void {
    const b = this.getBuild(classId);
    b.stats = { str: 1, agi: 1, vit: 1, int: 1, dex: 1, luk: 1 };
    this.save();
  }

  public setActiveSkillPage(page: SkillPageIndex): void {
    if (this.state.activeSkillPage !== page) {
      this.state.activeSkillPage = page;
      this.save();
    }
  }

  public toggleSkillPage(): SkillPageIndex {
    const next: SkillPageIndex = this.state.activeSkillPage === 0 ? 1 : 0;
    this.setActiveSkillPage(next);
    return next;
  }

  public consumePotion(kind: keyof PotionInventory): boolean {
    if (this.state.potions[kind] <= 0) return false;
    this.state.potions[kind] -= 1;
    this.save();
    return true;
  }

  public addPotionDrop(kind: keyof PotionInventory, count = 1): void {
    this.state.potions[kind] = Math.min(999, this.state.potions[kind] + count);
    this.save();
  }

  public refillAllPotions(): void {
    this.state.potions.hp = Math.max(this.state.potions.hp, 30);
    this.state.potions.sp = Math.max(this.state.potions.sp, 30);
    this.state.potions.awake = Math.max(this.state.potions.awake, 12);
    this.save();
  }

  public addMaterial(matName: string, count = 1): void {
    if (!matName || count <= 0) return;
    this.state.materials[matName] = Math.min(9999, (this.state.materials[matName] ?? 0) + count);
    this.save();
  }

  public sellAllMaterials(): { itemsSold: number; goldGained: number; bonusCores: number } {
    let itemsSold = 0;
    let goldGained = 0;
    for (const [name, cnt] of Object.entries(this.state.materials)) {
      if (cnt <= 0) continue;
      itemsSold += cnt;
      goldGained += cnt * getMaterialSellValue(name);
    }
    if (itemsSold <= 0) return { itemsSold: 0, goldGained: 0, bonusCores: 0 };
    this.state.materials = {};
    this.state.gold += goldGained;
    const bonusCores = itemsSold >= 15 ? Math.floor(itemsSold / 15) : 0;
    this.state.starCores += bonusCores;
    this.save();
    return { itemsSold, goldGained, bonusCores };
  }

  public recordCardDrop(cardName: string, mobId?: number): boolean {
    let added = false;
    if (!this.state.collectedCards.includes(cardName)) {
      this.state.collectedCards.push(cardName);
      added = true;
    }
    if (mobId !== undefined && !this.state.collectedCardIds.includes(mobId)) {
      this.state.collectedCardIds.push(mobId);
      added = true;
    }
    if (added) this.save();
    return added;
  }

  public setPartyCompanions(companions: HeroClassId[]): void {
    const clean = companions
      .filter((c, i, arr) => c !== this.state.heroClass && arr.indexOf(c) === i)
      .slice(0, 3);
    this.state.partyCompanions = clean;
    this.save();
  }

  public setDifficulty(mode: DifficultyMode): void {
    if (this.state.difficulty !== mode) {
      this.state.difficulty = mode;
      this.save();
    }
  }

  public setGodMode(enabled: boolean): void {
    if (this.state.godMode !== enabled) {
      this.state.godMode = enabled;
      this.save();
    }
  }

  public gmSetBaseLevel(lv: number): void {
    const clamped = Math.max(1, Math.min(180, Math.round(lv)));
    this.state.level = clamped;
    this.state.exp = 0;
    this.state.expToNext = Math.max(120, Math.round(120 * Math.pow(1.16, Math.min(clamped - 1, 60))));
    this.save();
  }

  public gmSetJobLevel(lv: number): void {
    const clamped = Math.max(1, Math.min(99, Math.round(lv)));
    this.state.jobLevel = clamped;
    this.state.jobExp = 0;
    this.state.jobExpToNext = Math.max(90, Math.round(90 * Math.pow(1.15, Math.min(clamped - 1, 55))));
    this.save();
  }

  /**
   * Allocates skill points strictly within the character's Job Level budget, respecting prerequisites.
   * Prioritizes the active school's recommended skills first, then fills tier 1 -> 2 -> 3 until budget runs out.
   */
  private fillSkillsWithinBudget(
    classId: HeroClassId,
    resetFirst: boolean,
  ): { used: number; budget: number } {
    const job = RO_JOBS_DB[classId];
    const b = this.getBuild(classId);
    const school = job.schools.find((s) => s.id === b.schoolId) ?? job.schools[0];
    b.schoolId = school.id;
    const budget = this.getSkillPointBudget(classId);

    const nextLevels: Record<string, number> = {};
    let used = 0;

    if (!resetFirst) {
      for (const tier of [1, 2, 3] as const) {
        for (const sk of job.skillTree) {
          if (sk.tier !== tier) continue;
          const cur = Math.max(0, Math.min(sk.maxLv, b.skillLevels[sk.id] ?? 0));
          if (cur <= 0 || used >= budget) continue;
          if (sk.prereq && (nextLevels[sk.prereq.skillId] ?? 0) < sk.prereq.lv) continue;
          const keep = Math.min(cur, budget - used);
          nextLevels[sk.id] = keep;
          used += keep;
        }
      }
    }

    // Pass 1: Raise school-recommended skills up to their target (within remaining budget)
    let remaining = Math.max(0, budget - used);
    let progressed = true;
    while (remaining > 0 && progressed) {
      progressed = false;
      for (const tier of [1, 2, 3] as const) {
        for (const sk of job.skillTree) {
          if (sk.tier !== tier || remaining <= 0) continue;
          const want = school.recommendedSkills[sk.id] ?? 0;
          const cur = nextLevels[sk.id] ?? 0;
          if (want <= cur || cur >= sk.maxLv) continue;
          if (sk.prereq && (nextLevels[sk.prereq.skillId] ?? 0) < sk.prereq.lv) continue;
          const add = Math.min(sk.maxLv - cur, want - cur, remaining);
          if (add > 0) {
            nextLevels[sk.id] = cur + add;
            remaining -= add;
            used += add;
            progressed = true;
          }
        }
      }
    }

    // Pass 2: Spend any remaining budget on prereq-unlocked skills tier 1 -> 2 -> 3 up to maxLv
    progressed = true;
    while (remaining > 0 && progressed) {
      progressed = false;
      for (const tier of [1, 2, 3] as const) {
        for (const sk of job.skillTree) {
          if (sk.tier !== tier || remaining <= 0) continue;
          const cur = nextLevels[sk.id] ?? 0;
          if (cur >= sk.maxLv) continue;
          if (sk.prereq && (nextLevels[sk.prereq.skillId] ?? 0) < sk.prereq.lv) continue;
          const add = Math.min(sk.maxLv - cur, remaining);
          if (add > 0) {
            nextLevels[sk.id] = cur + add;
            remaining -= add;
            used += add;
            progressed = true;
          }
        }
      }
    }

    b.skillLevels = nextLevels;
    b.hotbar = b.hotbar.map((sid) => (sid && (nextLevels[sid] ?? 0) > 0 ? sid : null));
    for (const sid of school.recommendedHotbar) {
      if (sid && (nextLevels[sid] ?? 0) > 0 && !b.hotbar.includes(sid)) {
        const emptyIdx = b.hotbar.findIndex((x) => x === null);
        if (emptyIdx !== -1) b.hotbar[emptyIdx] = sid;
      }
    }
    for (const sk of job.skillTree) {
      if (sk.type !== 'passive' && (nextLevels[sk.id] ?? 0) > 0 && !b.hotbar.includes(sk.id)) {
        const emptyIdx = b.hotbar.findIndex((x) => x === null);
        if (emptyIdx !== -1) b.hotbar[emptyIdx] = sk.id;
      }
    }
    return { used, budget };
  }

  public gmSetSkillLevel(classId: HeroClassId, skillId: string, lv: number): boolean {
    const sk = getSkillById(classId, skillId);
    if (!sk) return false;
    const b = this.getBuild(classId);
    const cur = b.skillLevels[skillId] ?? 0;
    const desired = Math.max(0, Math.min(sk.maxLv, Math.round(lv)));
    if (desired > cur) {
      const free = this.getFreeSkillPoints(classId);
      if (free <= 0) return false;
      const clamped = Math.min(desired, cur + free);
      if (clamped === cur) return false;
      b.skillLevels[skillId] = clamped;
      if (cur === 0 && sk.type !== 'passive' && !b.hotbar.includes(skillId)) {
        const emptyIdx = b.hotbar.findIndex((x) => x === null);
        if (emptyIdx !== -1) b.hotbar[emptyIdx] = skillId;
      }
      this.save();
      return true;
    }
    if (desired === 0) {
      delete b.skillLevels[skillId];
      for (let i = 0; i < b.hotbar.length; i++) {
        if (b.hotbar[i] === skillId) b.hotbar[i] = null;
      }
    } else {
      b.skillLevels[skillId] = desired;
    }
    this.save();
    return true;
  }

  public gmMaxAllSkills(classId: HeroClassId): { used: number; budget: number } {
    const res = this.fillSkillsWithinBudget(classId, false);
    this.save();
    return res;
  }

  public gmResetSkillsToOne(classId: HeroClassId): void {
    const job = RO_JOBS_DB[classId];
    const b = this.getBuild(classId);
    for (const sk of job.skillTree) {
      if ((b.skillLevels[sk.id] ?? 0) > 1) {
        b.skillLevels[sk.id] = 1;
      } else if (sk.type !== 'passive' && sk.tier === 1) {
        b.skillLevels[sk.id] = 1;
      }
    }
    // Keep within budget after resetting to Lv.1 baselines
    const budget = this.getSkillPointBudget(classId);
    let used = this.getUsedSkillPoints(classId);
    if (used > budget) {
      for (let i = job.skillTree.length - 1; i >= 0 && used > budget; i--) {
        const sid = job.skillTree[i].id;
        if ((b.skillLevels[sid] ?? 0) > 0) {
          used -= b.skillLevels[sid];
          delete b.skillLevels[sid];
          for (let h = 0; h < b.hotbar.length; h++) {
            if (b.hotbar[h] === sid) b.hotbar[h] = null;
          }
        }
      }
    }
    this.save();
  }

  public buyOrEquipWeapon(classId: HeroClassId, tier: 1 | 2 | 3 | 4 | 5 | 6): { ok: boolean; reason?: string } {
    const cur = this.getWeaponSave(classId);
    if (cur.tier >= tier) {
      return { ok: false, reason: '已裝備同階或更高階武器' };
    }
    const def = getWeaponTierDef(classId, tier);
    if (this.state.level < def.unlockLv && !this.state.testMode) {
      return { ok: false, reason: `需要 Base Lv.${def.unlockLv}` };
    }
    if (this.state.gold < def.costGold) {
      return { ok: false, reason: `金幣不足（需要 ${def.costGold} G）` };
    }
    this.state.gold -= def.costGold;
    this.state.weapons[classId] = {
      tier,
      refine: Math.min(15, cur.refine),
      cards: [...cur.cards] as [number | null, number | null],
    };
    this.save();
    return { ok: true };
  }

  public refineWeapon(classId: HeroClassId): { ok: boolean; refine?: number; cost?: number; reason?: string } {
    const cur = this.getWeaponSave(classId);
    if (cur.refine >= 15) return { ok: false, reason: '已達最高精煉 +15' };
    const cost = getWeaponRefineCost(cur.tier, cur.refine);
    if (this.state.gold < cost) return { ok: false, reason: `金幣不足（需要 ${cost} G）` };
    this.state.gold -= cost;
    cur.refine += 1;
    this.state.weapons[classId] = cur;
    this.save();
    return { ok: true, refine: cur.refine, cost };
  }

  public socketWeaponCard(classId: HeroClassId, slotIdx: 0 | 1, mobId: number): boolean {
    if (!this.state.collectedCardIds.includes(mobId)) return false;
    const cur = this.getWeaponSave(classId);
    cur.cards[slotIdx] = mobId;
    this.state.weapons[classId] = cur;
    this.save();
    return true;
  }

  public unsocketWeaponCard(classId: HeroClassId, slotIdx: 0 | 1): void {
    const cur = this.getWeaponSave(classId);
    cur.cards[slotIdx] = null;
    this.state.weapons[classId] = cur;
    this.save();
  }

  public getAppearance(classId: HeroClassId = this.state.heroClass): HeroAppearance {
    return this.state.appearances[classId] ?? createDefaultAppearances()[classId];
  }

  public setAppearance(classId: HeroClassId, patch: Partial<HeroAppearance>): void {
    const cur = this.getAppearance(classId);
    this.state.appearances[classId] = { ...cur, ...patch };
    this.save();
  }

  public randomizeAppearance(classId: HeroClassId): HeroAppearance {
    const pick = <T,>(arr: T[]): T => arr[Math.floor(Math.random() * arr.length)];
    const next: HeroAppearance = {
      gender: Math.random() < 0.5 ? 'male' : 'female',
      hairStyle: pick(HAIR_STYLE_OPTIONS).id,
      hairColor: pick(HAIR_COLOR_SWATCHES).hex,
      skinTone: pick(SKIN_TONE_SWATCHES).hex,
      eyeStyle: pick(EYE_STYLE_OPTIONS).id,
      eyeColor: pick(EYE_COLOR_SWATCHES).hex,
    };
    this.state.appearances[classId] = next;
    this.save();
    return next;
  }

  public spendGold(amount: number): boolean {
    const cost = Math.max(0, Math.round(amount));
    if (this.state.gold < cost) return false;
    this.state.gold -= cost;
    this.save();
    return true;
  }

  public buyPotionBundle(kind: keyof PotionInventory, amount: number, cost: number): boolean {
    if (this.state.gold < cost) return false;
    this.state.gold -= cost;
    this.state.potions[kind] = Math.min(999, this.state.potions[kind] + amount);
    this.save();
    return true;
  }

  /**
   * GM One-click full build setup: sets Base/Job Lv, full level-scaled stats & school skills,
   * gem tier, recommended weapon tier + refine, unlocks level-matched cards, and sockets top 2 cards
   * across Hero AND active squad companions so the team immediately reflects that power bracket.
   */
  public gmApplyFullLevelPreset(lv: number): {
    level: number;
    jobLevel: number;
    weaponName: string;
    unlockedCards: number;
  } {
    const clampedLv = Math.max(1, Math.min(180, Math.round(lv)));
    const clampedJobLv = Math.max(1, Math.min(99, Math.round(clampedLv * 0.65)));
    this.state.level = clampedLv;
    this.state.exp = 0;
    this.state.expToNext = Math.max(120, Math.round(120 * Math.pow(1.16, Math.min(clampedLv - 1, 60))));
    this.state.jobLevel = clampedJobLv;
    this.state.jobExp = 0;
    this.state.jobExpToNext = Math.max(90, Math.round(90 * Math.pow(1.15, Math.min(clampedJobLv - 1, 55))));
    this.state.gold = Math.max(this.state.gold, 2500 + clampedLv * 450);
    this.state.starCores = Math.max(this.state.starCores, Math.min(30, 2 + Math.floor(clampedLv / 8)));
    this.state.potions = {
      hp: Math.max(this.state.potions.hp, 30),
      sp: Math.max(this.state.potions.sp, 30),
      awake: Math.max(this.state.potions.awake, 15),
    };

    const gemTier: GemTier = clampedLv >= 80 ? 3 : clampedLv >= 30 ? 2 : 1;
    const recWeapon = recommendWeaponForLevel(clampedLv);

    // Unlock up to 8 level-matched cards (including at least 1 Boss card when lv >= 25)
    const maxCardLv = Math.max(15, clampedLv + 5);
    const eligible = ALL_RO_MOB_LIST.filter((m) => m.level <= maxCardLv)
      .sort((a, b) => (b.isBoss ? 1 : 0) - (a.isBoss ? 1 : 0) || b.level - a.level);
    const chosenCards = eligible.slice(0, clampedLv >= 60 ? 10 : clampedLv >= 25 ? 6 : 4);
    for (const mob of chosenCards) {
      const cardName = `${mob.name}卡`;
      if (!this.state.collectedCards.includes(cardName)) this.state.collectedCards.push(cardName);
      if (!this.state.collectedCardIds.includes(mob.id)) this.state.collectedCardIds.push(mob.id);
    }
    const topTwo: [number | null, number | null] = [
      chosenCards[0]?.id ?? null,
      chosenCards[1]?.id ?? null,
    ];

    // Apply full scaled build, gem tier, weapon & socketed cards to ALL 6 classes so party sync & switching stay consistent
    for (const cid of HERO_CLASS_ORDER) {
      const job = RO_JOBS_DB[cid];
      const b = this.getBuild(cid);
      const school = job.schools.find((s) => s.id === b.schoolId) ?? job.schools[0];
      b.schoolId = school.id;

      this.fillSkillsWithinBudget(cid, true);
      b.affixes = [...school.recommendedAffixes];
      const setDef = RO_GEM_SETS.find((g) => g.id === school.recommendedGemSetId) ?? RO_GEM_SETS[0];
      b.gemSlots = [
        { gemId: setDef.requiredGems[0], tier: gemTier },
        { gemId: setDef.requiredGems[1], tier: gemTier },
        { gemId: setDef.requiredGems[2], tier: gemTier },
      ];
      b.stats = allocateStatsByWeights(this.getStatPointBudget(), school.statWeights);

      this.state.weapons[cid] = {
        tier: recWeapon.tier,
        refine: recWeapon.refine,
        cards: [...topTwo] as [number | null, number | null],
      };
    }

    this.save();
    return {
      level: clampedLv,
      jobLevel: clampedJobLv,
      weaponName: this.getWeaponBonus(this.state.heroClass).name,
      unlockedCards: chosenCards.length,
    };
  }

  /** One-click party formation & gear sync (balanced / burst / ranged) */
  public gmApplyPartyPreset(preset: 'balanced' | 'burst' | 'ranged'): HeroClassId[] {
    const desiredOrder: HeroClassId[] =
      preset === 'balanced'
        ? ['knight', 'priest', 'archer', 'mage']
        : preset === 'burst'
          ? ['knight', 'assassin', 'mage', 'ninja']
          : ['priest', 'archer', 'mage', 'ninja'];
    const companions = desiredOrder.filter((c) => c !== this.state.heroClass).slice(0, 3);
    if (companions.length < 3) {
      for (const fallback of HERO_CLASS_ORDER) {
        if (fallback !== this.state.heroClass && !companions.includes(fallback)) {
          companions.push(fallback);
          if (companions.length >= 3) break;
        }
      }
    }
    this.state.partyCompanions = companions;

    // Sync teammate weapons & gem tiers to hero level so the whole squad scales together
    const rec = recommendWeaponForLevel(this.state.level);
    const heroCards = this.getWeaponSave(this.state.heroClass).cards;
    const gemTier: GemTier = this.state.level >= 80 ? 3 : this.state.level >= 30 ? 2 : 1;
    for (const cid of companions) {
      const job = RO_JOBS_DB[cid];
      const b = this.getBuild(cid);
      const school = job.schools.find((s) => s.id === b.schoolId) ?? job.schools[0];
      const setDef = RO_GEM_SETS.find((g) => g.id === school.recommendedGemSetId) ?? RO_GEM_SETS[0];
      b.gemSlots = [
        { gemId: setDef.requiredGems[0], tier: gemTier },
        { gemId: setDef.requiredGems[1], tier: gemTier },
        { gemId: setDef.requiredGems[2], tier: gemTier },
      ];
      b.stats = allocateStatsByWeights(this.getStatPointBudget(), school.statWeights);
      this.state.weapons[cid] = {
        tier: Math.max(this.state.weapons[cid]?.tier ?? 1, rec.tier) as 1 | 2 | 3 | 4 | 5 | 6,
        refine: Math.max(this.state.weapons[cid]?.refine ?? 0, rec.refine),
        cards: [...heroCards] as [number | null, number | null],
      };
    }

    this.save();
    return companions;
  }

  public getLabFallback(cid: HeroClassId): {
    weapon: EquippedWeaponSave;
    armor: 1 | 2 | 3 | 4 | 5 | 6;
    accessory: 1 | 2 | 3 | 4 | 5 | 6;
  } {
    const rec = recommendGearTierForLevel(this.state.level);
    return {
      weapon: this.getWeaponSave(cid),
      armor: this.state.testMode ? rec : 1,
      accessory: this.state.testMode ? rec : 1,
    };
  }

  public setTestMode(enabled: boolean): void {
    if (enabled === this.state.testMode && Boolean(this.official) === enabled) return;
    if (enabled) {
      if (!this.official) {
        this.official = structuredClone(this.state);
      }
      this.state = structuredClone(this.official);
      this.state.testMode = true;
      this.state.hudCollapsed.gmBar = false;
      this.notify();
    } else {
      this.exitTestMode();
    }
  }

  public exitTestMode(): void {
    this.lab.clear();
    if (this.official) {
      this.state = structuredClone(this.official);
      this.official = undefined;
    }
    this.state.testMode = false;
    this.state.hudCollapsed.gmBar = true;
    this.notify();
  }

  public saveLabPreset(slotIdx: 0 | 1 | 2): void {
    const key = 'southwind_gm_presets_v1';
    let list: Array<{
      name: string;
      heroClass: HeroClassId;
      partyCompanions: HeroClassId[];
      level: number;
      jobLevel: number;
      overrides: Array<[HeroClassId, MemberLabOverride]>;
    } | null> = [null, null, null];
    try {
      const raw = window.localStorage.getItem(key);
      if (raw) {
        const parsed = JSON.parse(raw);
        if (Array.isArray(parsed)) list = [parsed[0] ?? null, parsed[1] ?? null, parsed[2] ?? null];
      }
      const members = labRoster(this.state);
      list[slotIdx] = {
        name: `配置${slotIdx + 1} · Lv.${this.state.level} (${members.length}人)`,
        heroClass: this.state.heroClass,
        partyCompanions: [...this.state.partyCompanions],
        level: this.state.level,
        jobLevel: this.state.jobLevel,
        overrides: members.map((cid) => [cid, this.getMemberLoadout(cid)]),
      };
      window.localStorage.setItem(key, JSON.stringify(list));
    } catch {
      // Ignore storage errors
    }
  }

  public listLabPresets(): Array<{ slot: 0 | 1 | 2; name: string } | null> {
    try {
      const raw = window.localStorage.getItem('southwind_gm_presets_v1');
      if (!raw) return [null, null, null];
      const parsed = JSON.parse(raw);
      return ([0, 1, 2] as const).map((i) =>
        parsed?.[i]?.name ? { slot: i, name: String(parsed[i].name) } : null,
      );
    } catch {
      return [null, null, null];
    }
  }

  public loadLabPreset(slotIdx: 0 | 1 | 2): boolean {
    if (!this.state.testMode) this.setTestMode(true);
    try {
      const raw = window.localStorage.getItem('southwind_gm_presets_v1');
      if (!raw) return false;
      const parsed = JSON.parse(raw);
      const p = parsed?.[slotIdx];
      if (!p || !HERO_CLASS_ORDER.includes(p.heroClass)) return false;
      this.state.heroClass = p.heroClass;
      this.state.partyCompanions = Array.isArray(p.partyCompanions)
        ? p.partyCompanions
            .filter((c: unknown): c is HeroClassId => HERO_CLASS_ORDER.includes(c as HeroClassId) && c !== p.heroClass)
            .filter((c: HeroClassId, i: number, a: HeroClassId[]) => a.indexOf(c) === i)
            .slice(0, 3)
        : [];
      this.state.level = Math.max(1, Math.min(180, Math.round(Number(p.level) || 1)));
      this.state.jobLevel = Math.max(1, Math.min(99, Math.round(Number(p.jobLevel) || 1)));
      this.lab.clear();
      if (Array.isArray(p.overrides)) {
        const map = new Map<HeroClassId, MemberLabOverride>();
        for (const [cid, ov] of p.overrides) {
          if (HERO_CLASS_ORDER.includes(cid) && ov && typeof ov === 'object') {
            map.set(cid, ov as MemberLabOverride);
          }
        }
        this.lab.restore(map);
      }
      this.notify();
      return true;
    } catch {
      return false;
    }
  }

  public setHudCollapsed<K extends keyof HudCollapsedState>(key: K, value: HudCollapsedState[K]): void {
    this.state.hudCollapsed[key] = value;
    this.save();
  }

  public toggleCleanScreen(): boolean {
    const next = !this.state.hudCollapsed.cleanScreen;
    this.state.hudCollapsed.cleanScreen = next;
    this.save();
    return next;
  }

  public addStarCores(amount: number): void {
    if (amount <= 0) return;
    this.state.starCores += amount;
    this.save();
  }

  public addGold(amount: number): void {
    if (amount <= 0) return;
    this.state.gold += Math.round(amount);
    this.save();
  }

  public setZone(zoneId: ZoneId): void {
    if (!this.state.visitedZones.includes(zoneId)) {
      this.state.visitedZones.push(zoneId);
    }
    if (this.state.zoneId !== zoneId) {
      this.state.zoneId = zoneId;
    }
    this.save();
  }

  public setHeroClass(classId: HeroClassId): void {
    if (this.state.heroClass !== classId) {
      this.state.heroClass = classId;
      // Ensure no duplicate companion matches active Hero class
      const clean = this.state.partyCompanions
        .filter((c, i, arr) => c !== classId && arr.indexOf(c) === i)
        .slice(0, 3);
      if (clean.length < this.state.partyCompanions.length) {
        const replacement = HERO_CLASS_ORDER.find((c) => c !== classId && !clean.includes(c));
        if (replacement) clean.push(replacement);
      }
      this.state.partyCompanions = clean.slice(0, 3);
      this.save();
    }
  }

  // ==========================================================
  // Chapter 1 Main Story Progression: 《星核裂隙・序章》
  // ==========================================================
  public acceptChapter1FromEllie(): boolean {
    if (this.state.chapter1.step === 0) {
      this.state.chapter1.step = 1;
      // Auto-help solo newcomers form a duo if they have 0 teammates when setting out
      if (this.state.partyCompanions.length === 0) {
        const firstAlly = HERO_CLASS_ORDER.find((c) => c !== this.state.heroClass && c === 'priest')
          ?? HERO_CLASS_ORDER.find((c) => c !== this.state.heroClass)
          ?? 'priest';
        this.state.partyCompanions = [firstAlly];
      }
      this.save();
      return true;
    }
    return false;
  }

  public activateChapter1Crystal(idx: number): { activated: boolean; allDone: boolean } {
    if (idx < 0 || idx > 2) return { activated: false, allDone: false };
    const ch1 = this.state.chapter1;
    if (ch1.step === 0) {
      ch1.step = 1;
    }
    if (ch1.crystals[idx]) {
      return { activated: false, allDone: ch1.crystals.every(Boolean) };
    }
    ch1.crystals[idx] = true;
    const allDone = ch1.crystals.every(Boolean);
    if (allDone && ch1.step < 2) {
      ch1.step = 2;
    }
    this.save();
    return { activated: true, allDone };
  }

  public recordChapter1RuinsChest(): void {
    const ch1 = this.state.chapter1;
    if (ch1.ruinsChestOpened) return;
    ch1.ruinsChestOpened = true;
    if (ch1.step >= 1 && ch1.ruinsChestOpened && ch1.eliteKilled && ch1.step < 3) {
      ch1.step = 3;
    }
    this.save();
  }

  public recordChapter1EliteKill(): void {
    const ch1 = this.state.chapter1;
    if (ch1.eliteKilled) return;
    ch1.eliteKilled = true;
    if (ch1.step >= 1 && ch1.ruinsChestOpened && ch1.eliteKilled && ch1.step < 3) {
      ch1.step = 3;
    }
    this.save();
  }

  public recordChapter1BossKill(): void {
    const ch1 = this.state.chapter1;
    ch1.bossKilled = true;
    if (ch1.step >= 1 && ch1.step < 4) {
      ch1.step = 4;
    }
    this.save();
  }

  public completeChapter1TurnIn(): { rewardExp: number; rewardCores: number; rewardGold: number } | null {
    const ch1 = this.state.chapter1;
    if (ch1.step !== 4) return null;
    ch1.step = 5;
    this.state.starCores += 4;
    this.state.gold += 350;
    this.save();
    return { rewardExp: 480, rewardCores: 4, rewardGold: 350 };
  }

  private getCurrentQuestDef(): QuestStepDef {
    const idx = this.state.questIndex;
    if (idx < STORY_QUESTS.length) {
      return STORY_QUESTS[idx];
    }
    const cycle = idx - STORY_QUESTS.length;
    if (cycle % 2 === 0) {
      return {
        id: `loop_hunt_${cycle}`,
        kind: 'kill_any',
        title: `大世界巡獵 #${cycle + 1}：擊退 12 隻領域魔物`,
        target: 12,
        rewardExp: 420 + cycle * 60,
        rewardCores: 2,
      };
    }
    return {
      id: `loop_chest_${cycle}`,
      kind: 'open_chest',
      title: `秘寶搜查 #${cycle + 1}：開啟 2 座黃金寶箱`,
      target: 2,
      rewardExp: 440 + cycle * 60,
      rewardCores: 2,
    };
  }

  public getQuestSnapshot(): QuestSnapshot {
    const ch1 = this.state.chapter1;
    if (ch1.step < 5) {
      const crystalCount = ch1.crystals.filter(Boolean).length;
      if (ch1.step === 0) {
        return {
          id: 'ch1_step0',
          chapterTitle: '第一章：星核裂隙・序章',
          title: '與營地「巡林官艾莉」對話接案 (按F)',
          guideHint: '可順便向組隊招募官挑選 2 名 AI 隊友！',
          progress: 0,
          target: 1,
          completed: false,
          rewardExp: 0,
          rewardCores: 1,
          targetZone: 'southwind',
          targetPoint: { x: CAMP_CENTER_X + 3.6, z: CAMP_CENTER_Z - 3.2 },
        };
      }
      if (ch1.step === 1) {
        const crystalCoords: Array<[number, number]> = [
          [-46.5, -9.5],
          [-40.5, -27.5],
          [-26.5, -15.5],
        ];
        const nextIdx = ch1.crystals.findIndex((c) => !c);
        const pt = nextIdx >= 0 ? crystalCoords[nextIdx] : [RUINS_CENTER_X, RUINS_CENTER_Z];
        return {
          id: 'ch1_step1',
          chapterTitle: '第一章：星核裂隙・序章',
          title: '啟動西北風之遺跡 3 座失衡水晶',
          guideHint: '跨過石橋往西北方向走，啟動水晶將引出伏擊！',
          progress: crystalCount,
          target: 3,
          completed: false,
          rewardExp: 160,
          rewardCores: 2,
          targetZone: 'southwind',
          targetPoint: { x: pt[0], z: pt[1] },
        };
      }
      if (ch1.step === 2) {
        const p2 = (ch1.ruinsChestOpened ? 1 : 0) + (ch1.eliteKilled ? 1 : 0);
        return {
          id: 'ch1_step2',
          chapterTitle: '第一章：星核裂隙・序章',
          title: '開啟遺跡隱藏寶箱並擊敗遺跡菁英守衛',
          guideHint: '遺跡中央已現身金色寶箱與守衛！',
          progress: p2,
          target: 2,
          completed: false,
          rewardExp: 240,
          rewardCores: 2,
          targetZone: 'southwind',
          targetPoint: { x: RUINS_CENTER_X, z: RUINS_CENTER_Z },
        };
      }
      if (ch1.step === 3) {
        return {
          id: 'ch1_step3',
          chapterTitle: '第一章：星核裂隙・序章',
          title: '前往北方雷雲聖殿高台淨化 Boss',
          guideHint: '由中央廣場沿大石階北上進入聖殿王房！',
          progress: ch1.bossKilled ? 1 : 0,
          target: 1,
          completed: false,
          rewardExp: 360,
          rewardCores: 3,
          targetZone: 'southwind',
          targetPoint: { x: ALTAR_X, z: ALTAR_Z },
        };
      }
      return {
        id: 'ch1_step4',
        chapterTitle: '第一章：星核裂隙・序章',
        title: '返回營地向「巡林官艾莉」回報領獎',
        guideHint: '艾莉正在西南營火旁等你！',
        progress: 1,
        target: 1,
        completed: true,
        rewardExp: 480,
        rewardCores: 4,
        targetZone: 'southwind',
        targetPoint: { x: CAMP_CENTER_X + 3.6, z: CAMP_CENTER_Z - 3.2 },
      };
    }

    const def = this.getCurrentQuestDef();
    const prog = Math.min(def.target, this.state.questProgress);
    return {
      id: def.id,
      chapterTitle: 'RO 大世界遠征委託',
      title: def.title,
      progress: prog,
      target: def.target,
      completed: prog >= def.target,
      rewardExp: def.rewardExp,
      rewardCores: def.rewardCores,
      targetZone: def.targetZone,
    };
  }

  public recordMonsterKill(zoneId: ZoneId, isBoss: boolean, mobId?: number): { firstCodexKill: boolean } {
    this.state.kills++;
    let firstCodexKill = false;
    if (mobId !== undefined) {
      const prev = this.state.mobKills[mobId] ?? 0;
      if (prev === 0) firstCodexKill = true;
      this.state.mobKills[mobId] = prev + 1;
    }

    if (this.state.chapter1.step >= 5) {
      const def = this.getCurrentQuestDef();
      if (def.kind === 'kill_any' && this.state.questProgress < def.target) {
        this.state.questProgress = Math.min(def.target, this.state.questProgress + 1);
      } else if (def.kind === 'zone_kill' && def.targetZone === zoneId && this.state.questProgress < def.target) {
        this.state.questProgress = Math.min(def.target, this.state.questProgress + 1);
      } else if (def.kind === 'kill_boss' && isBoss && this.state.questProgress < def.target) {
        this.state.questProgress = Math.min(def.target, this.state.questProgress + 1);
      }
    }

    if (firstCodexKill || isBoss || this.state.kills % 3 === 0) {
      this.save();
    } else {
      this.notify();
    }
    return { firstCodexKill };
  }

  public recordChestOpened(): void {
    const def = this.getCurrentQuestDef();
    if (this.state.chapter1.step >= 5 && def.kind === 'open_chest' && this.state.questProgress < def.target) {
      this.state.questProgress = Math.min(def.target, this.state.questProgress + 1);
    }
    this.save();
  }

  public claimCompletedQuest(): { rewardExp: number; rewardCores: number; nextTitle: string } | null {
    if (this.state.chapter1.step === 4) {
      const res = this.completeChapter1TurnIn();
      if (!res) return null;
      return {
        rewardExp: res.rewardExp,
        rewardCores: res.rewardCores,
        nextTitle: this.getQuestSnapshot().title,
      };
    }
    const snap = this.getQuestSnapshot();
    if (!snap.completed) return null;
    this.state.starCores += snap.rewardCores;
    this.state.questIndex++;
    this.state.questProgress = 0;
    this.save();
    return {
      rewardExp: snap.rewardExp,
      rewardCores: snap.rewardCores,
      nextTitle: this.getQuestSnapshot().title,
    };
  }
}
