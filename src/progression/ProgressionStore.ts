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
import {
  HERO_CLASS_ORDER,
  ZONE_ORDER,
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
    id: 'q1_southwind_hunt',
    kind: 'kill_any',
    title: '南風試煉：擊退 6 隻原野魔物',
    target: 6,
    rewardExp: 140,
    rewardCores: 2,
    targetZone: 'southwind',
  },
  {
    id: 'q2_golden_chest',
    kind: 'open_chest',
    title: '尋寶獵人：開啟 1 座 3D 黃金寶箱',
    target: 1,
    rewardExp: 180,
    rewardCores: 2,
  },
  {
    id: 'q3_emerald_lake',
    kind: 'zone_kill',
    title: '霜潮探秘：於翡翠水境擊退 6 隻魔物',
    target: 6,
    rewardExp: 250,
    rewardCores: 2,
    targetZone: 'emerald_lake',
  },
  {
    id: 'q4_flame_canyon',
    kind: 'zone_kill',
    title: '赤谷遠征：於烈焰赤谷擊退 8 隻魔物',
    target: 8,
    rewardExp: 340,
    rewardCores: 2,
    targetZone: 'flame_canyon',
  },
  {
    id: 'q5_thunder_boss',
    kind: 'kill_boss',
    title: '星霆王座：討伐區域 MVP 首領魔物',
    target: 1,
    rewardExp: 560,
    rewardCores: 3,
    targetZone: 'thunder_altar',
  },
];

export interface PersistedSaveV6 {
  version: 6;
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
  activeSkillPage: SkillPageIndex;
  hudCollapsed: HudCollapsedState;
  potions: PotionInventory;
  collectedCards: string[];
  jobBuilds: Record<HeroClassId, ClassBuildSave>;
}

const SAVE_STORAGE_KEY = 'pastel_stormblade_v3_m6_save';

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

function createDefaultSave(): PersistedSaveV6 {
  return {
    version: 6,
    zoneId: 'southwind',
    heroClass: 'knight',
    level: 1,
    exp: 0,
    expToNext: 120,
    jobLevel: 1,
    jobExp: 0,
    jobExpToNext: 90,
    kills: 0,
    gold: 0,
    starCores: 2,
    questIndex: 0,
    questProgress: 0,
    testMode: false,
    activeSkillPage: 0,
    hudCollapsed: createDefaultHudState(),
    potions: { hp: 15, sp: 15, awake: 6 },
    collectedCards: [],
    jobBuilds: createDefaultJobBuilds(),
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
    str: Math.max(1, Math.min(120, Math.floor(raw.stats?.str ?? def.stats.str))),
    agi: Math.max(1, Math.min(120, Math.floor(raw.stats?.agi ?? def.stats.agi))),
    vit: Math.max(1, Math.min(120, Math.floor(raw.stats?.vit ?? def.stats.vit))),
    int: Math.max(1, Math.min(120, Math.floor(raw.stats?.int ?? def.stats.int))),
    dex: Math.max(1, Math.min(120, Math.floor(raw.stats?.dex ?? def.stats.dex))),
    luk: Math.max(1, Math.min(120, Math.floor(raw.stats?.luk ?? def.stats.luk))),
  };

  return { schoolId, skillLevels, hotbar, affixes, gemSlots, stats };
}

export class ProgressionStore {
  public state: PersistedSaveV6;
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

  private loadFromStorage(): PersistedSaveV6 {
    try {
      const raw = window.localStorage.getItem(SAVE_STORAGE_KEY);
      if (!raw) return createDefaultSave();
      const parsed = JSON.parse(raw) as Partial<PersistedSaveV6>;
      if (parsed.version !== 6) return createDefaultSave();
      const def = createDefaultSave();
      const zoneId = ZONE_ORDER.includes(parsed.zoneId as ZoneId) ? (parsed.zoneId as ZoneId) : 'southwind';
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

      return {
        version: 6,
        zoneId,
        heroClass,
        level: Math.max(1, Math.min(99, Math.floor(parsed.level ?? 1))),
        exp: Math.max(0, Math.floor(parsed.exp ?? 0)),
        expToNext: Math.max(100, Math.floor(parsed.expToNext ?? 120)),
        jobLevel: Math.max(1, Math.min(70, Math.floor(parsed.jobLevel ?? 1))),
        jobExp: Math.max(0, Math.floor(parsed.jobExp ?? 0)),
        jobExpToNext: Math.max(80, Math.floor(parsed.jobExpToNext ?? 90)),
        kills: Math.max(0, Math.floor(parsed.kills ?? 0)),
        gold: Math.max(0, Math.floor(parsed.gold ?? 0)),
        starCores: Math.max(0, Math.floor(parsed.starCores ?? 2)),
        questIndex: Math.max(0, Math.floor(parsed.questIndex ?? 0)),
        questProgress: Math.max(0, Math.floor(parsed.questProgress ?? 0)),
        testMode: Boolean(parsed.testMode),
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
          ? parsed.collectedCards.filter((c): c is string => typeof c === 'string').slice(0, 60)
          : [],
        jobBuilds: builds,
      };
    } catch {
      return createDefaultSave();
    }
  }

  public save(): void {
    try {
      window.localStorage.setItem(SAVE_STORAGE_KEY, JSON.stringify(this.state));
    } catch {
      // Ignore storage quota errors in private browsing
    }
    this.notify();
  }

  public resetAll(): void {
    try {
      window.localStorage.removeItem(SAVE_STORAGE_KEY);
    } catch {
      // Ignore
    }
    this.state = createDefaultSave();
    this.save();
  }

  public getBuild(classId: HeroClassId = this.state.heroClass): ClassBuildSave {
    return this.state.jobBuilds[classId];
  }

  public getSkillPointBudget(): number {
    return 24 + (this.state.jobLevel - 1) * 2 + this.state.starCores * 2;
  }

  public getUsedSkillPoints(classId: HeroClassId = this.state.heroClass): number {
    const b = this.getBuild(classId);
    let used = 0;
    for (const v of Object.values(b.skillLevels)) used += v;
    return used;
  }

  public getFreeSkillPoints(classId: HeroClassId = this.state.heroClass): number {
    return Math.max(0, this.getSkillPointBudget() - this.getUsedSkillPoints(classId));
  }

  public getStatPointBudget(): number {
    return 40 + (this.state.level - 1) * 6;
  }

  public getUsedStatPoints(classId: HeroClassId = this.state.heroClass): number {
    const s = this.getBuild(classId).stats;
    return s.str + s.agi + s.vit + s.int + s.dex + s.luk - 6;
  }

  public getFreeStatPoints(classId: HeroClassId = this.state.heroClass): number {
    return Math.max(0, this.getStatPointBudget() - this.getUsedStatPoints(classId));
  }

  public getComputedProfile(classId: HeroClassId = this.state.heroClass): ComputedJobCombatProfile {
    return computeJobCombatProfile(classId, this.state.level, this.state.jobLevel, this.getBuild(classId));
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
      // Auto-fill first empty hotbar slot when unlocking an active/buff skill from Lv.0 -> Lv.1
      if (cur === 0 && sk.type !== 'passive' && !b.hotbar.includes(skillId)) {
        const emptyIdx = b.hotbar.findIndex((x) => x === null);
        if (emptyIdx !== -1) b.hotbar[emptyIdx] = skillId;
      }
      this.save();
      return true;
    }

    if (cur <= 0) return false;
    const nextLv = cur - 1;
    // Check if any learned dependent skill requires >= cur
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

    // Respect current skill budget while applying recommended skills in tier order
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
      // Swap cleanly between slots so existing slot doesn't vanish unexpectedly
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
      const give = Math.min(delta, free, 120 - b.stats[key]);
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

  public recordCardDrop(cardName: string): boolean {
    if (this.state.collectedCards.includes(cardName)) return false;
    this.state.collectedCards.push(cardName);
    this.save();
    return true;
  }

  public setTestMode(enabled: boolean): void {
    this.state.testMode = enabled;
    if (!enabled) {
      this.state.hudCollapsed.gmBar = true;
    } else {
      this.state.hudCollapsed.gmBar = false;
    }
    this.save();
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
    if (this.state.zoneId !== zoneId) {
      this.state.zoneId = zoneId;
      this.save();
    }
  }

  public setHeroClass(classId: HeroClassId): void {
    if (this.state.heroClass !== classId) {
      this.state.heroClass = classId;
      this.save();
    }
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
        title: `四境巡獵 #${cycle + 1}：擊退 12 隻元素魔物`,
        target: 12,
        rewardExp: 360 + cycle * 45,
        rewardCores: 2,
      };
    }
    return {
      id: `loop_chest_${cycle}`,
      kind: 'open_chest',
      title: `秘寶搜查 #${cycle + 1}：開啟 2 座黃金寶箱`,
      target: 2,
      rewardExp: 380 + cycle * 45,
      rewardCores: 2,
    };
  }

  public getQuestSnapshot(): QuestSnapshot {
    const def = this.getCurrentQuestDef();
    const prog = Math.min(def.target, this.state.questProgress);
    return {
      id: def.id,
      title: def.title,
      progress: prog,
      target: def.target,
      completed: prog >= def.target,
      rewardExp: def.rewardExp,
      rewardCores: def.rewardCores,
      targetZone: def.targetZone,
    };
  }

  public recordMonsterKill(zoneId: ZoneId, isBoss: boolean): void {
    this.state.kills++;
    const def = this.getCurrentQuestDef();
    let changed = false;
    if (def.kind === 'kill_any' && this.state.questProgress < def.target) {
      this.state.questProgress = Math.min(def.target, this.state.questProgress + 1);
      changed = true;
    } else if (def.kind === 'zone_kill' && def.targetZone === zoneId && this.state.questProgress < def.target) {
      this.state.questProgress = Math.min(def.target, this.state.questProgress + 1);
      changed = true;
    } else if (def.kind === 'kill_boss' && isBoss && this.state.questProgress < def.target) {
      this.state.questProgress = Math.min(def.target, this.state.questProgress + 1);
      changed = true;
    }
    if (changed || isBoss || this.state.kills % 4 === 0) {
      this.save();
    } else {
      this.notify();
    }
  }

  public recordChestOpened(): void {
    const def = this.getCurrentQuestDef();
    if (def.kind === 'open_chest' && this.state.questProgress < def.target) {
      this.state.questProgress = Math.min(def.target, this.state.questProgress + 1);
    }
    this.save();
  }

  public claimCompletedQuest(): { rewardExp: number; rewardCores: number; nextTitle: string } | null {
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
