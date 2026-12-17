import type { TechBranchId, TechNodeId, QuestSnapshot, ZoneId } from '../types';

export interface TechNodeDef {
  id: TechNodeId;
  branch: TechBranchId;
  tier: 1 | 2 | 3 | 4;
  title: string;
  icon: string;
  cost: number;
  isMorph: boolean;
  shortDesc: string;
  detailDesc: string;
  requires: TechNodeId | null;
}

export interface TechBranchMeta {
  id: TechBranchId;
  title: string;
  subtitle: string;
  accentColor: string;
  glowColor: string;
}

export const TECH_BRANCHES: readonly TechBranchMeta[] = [
  {
    id: 'wind',
    title: '疾風連擊線',
    subtitle: '極速刀光 · 風爆殘影 · 追蹤龍捲 · 五影殺陣',
    accentColor: '#14b8a6',
    glowColor: '#5eead4',
  },
  {
    id: 'star',
    title: '星爆奧義線',
    subtitle: '屬性破界 · 三星裂變 · 連鎖落雷 · 星河領域',
    accentColor: '#9333ea',
    glowColor: '#e879f9',
  },
  {
    id: 'survive',
    title: '冒險生存線',
    subtitle: '擊殺吸血 · 二段閃避 · 豐饒掉寶 · 智慧巡航',
    accentColor: '#ea580c',
    glowColor: '#fbbf24',
  },
] as const;

export const TECH_TREE_NODES: readonly TechNodeDef[] = [
  // Branch 1: 疾風連擊線
  {
    id: 'wind_1',
    branch: 'wind',
    tier: 1,
    title: '疾風迅刃',
    icon: '⚔️',
    cost: 1,
    isMorph: false,
    shortDesc: '普攻攻速 +25%、3 段刀光擴大',
    detailDesc: '普攻連擊揮砍速度提升 25%，且 3 段 3D 弧形青藍刀光半徑與判定範圍擴大 28%。',
    requires: null,
  },
  {
    id: 'wind_2',
    branch: 'wind',
    tier: 2,
    title: '蒼嵐風爆影',
    icon: '💨',
    cost: 1,
    isMorph: true,
    shortDesc: '【質變】閃避原地留 3D 風爆殘影',
    detailDesc: '施放閃避時在原地留下半透明蒼嵐殘影並引爆 3D 螺旋風環，炸傷並擊退周圍敵人。',
    requires: 'wind_1',
  },
  {
    id: 'wind_3',
    branch: 'wind',
    tier: 3,
    title: '追蹤蒼嵐龍捲',
    icon: '🌪️',
    cost: 2,
    isMorph: true,
    shortDesc: '【質變】蒼嵐閃命中生 3 秒追蹤龍捲',
    detailDesc: '技能 1「蒼嵐閃影」命中時生成 1 道自動追蹤敵人的 3D 小型青藍龍捲風（持續 3 秒連續切割牽引）。',
    requires: 'wind_2',
  },
  {
    id: 'wind_4',
    branch: 'wind',
    tier: 4,
    title: '五影鏡華殺陣',
    icon: '✨',
    cost: 2,
    isMorph: true,
    shortDesc: '【質變】鏡華分影 +2 分身（共 5 影）',
    detailDesc: '技能 3「鏡華分影」額外增加 +2 個分身（共 5 影五芒星高速交叉突刺），連擊段數大幅暴增。',
    requires: 'wind_3',
  },

  // Branch 2: 星爆奧義線
  {
    id: 'star_1',
    branch: 'star',
    tier: 1,
    title: '元素破界',
    icon: '🔮',
    cost: 1,
    isMorph: false,
    shortDesc: '屬性相剋倍率提升至 1.65×',
    detailDesc: '火剋風 → 風剋雷 → 雷剋水 → 水剋火的屬性相剋傷害倍率由 1.35× 大幅強化至 1.65×。',
    requires: null,
  },
  {
    id: 'star_2',
    branch: 'star',
    tier: 2,
    title: '三星裂變螺旋',
    icon: '🔥',
    cost: 1,
    isMorph: true,
    shortDesc: '【質變】螺旋破分裂 3 顆子彈二次爆炸',
    detailDesc: '技能 2「星花螺旋破」主球炸開後呈 120° 分裂拋出 3 顆小型能量球，落地引發三次 3D 烈焰爆破。',
    requires: 'star_1',
  },
  {
    id: 'star_3',
    branch: 'star',
    tier: 3,
    title: '紫青連鎖落雷',
    icon: '⚡',
    cost: 2,
    isMorph: true,
    shortDesc: '【質變】暴擊觸發 3D 連鎖閃電彈跳 2 敵',
    detailDesc: '攻擊暴擊時觸發 3D 紫青折線閃電，自動在附近最多 2 隻敵人之間彈跳感電並點亮地面。',
    requires: 'star_2',
  },
  {
    id: 'star_4',
    branch: 'star',
    tier: 4,
    title: '星河灼雷領域',
    icon: '☄️',
    cost: 2,
    isMorph: true,
    shortDesc: '【質變】星河崩擴大 40%＋4 秒發光領域',
    detailDesc: '技能 4「星河螺旋崩」範圍擴大 40%，貫地後殘留 4 秒 3D 發光灼燒／感電星陣持續重創敵群。',
    requires: 'star_3',
  },

  // Branch 3: 冒險生存線
  {
    id: 'surv_1',
    branch: 'survive',
    tier: 1,
    title: '星泉汲取',
    icon: '💚',
    cost: 1,
    isMorph: false,
    shortDesc: '擊殺回復 8% 最大生命值',
    detailDesc: '每擊敗一隻魔物立即回復 8% 最大生命值，在烈焰赤谷高密度怪群中續戰無憂。',
    requires: null,
  },
  {
    id: 'surv_2',
    branch: 'survive',
    tier: 2,
    title: '流雲二段閃避',
    icon: '🪽',
    cost: 1,
    isMorph: true,
    shortDesc: '【質變】解鎖「二段閃避」（2 層充能）',
    detailDesc: '閃避上限提升為 2 層獨立充能，可連續施展二段翻滾瞬移與雙重風爆殘影。',
    requires: 'surv_1',
  },
  {
    id: 'surv_3',
    branch: 'survive',
    tier: 3,
    title: '豐饒星運',
    icon: '💎',
    cost: 2,
    isMorph: false,
    shortDesc: '寶箱與擊殺星幣／經驗 +40%',
    detailDesc: '擊殺魔物與開啟 3D 黃金寶箱獲得的經驗值與星石金幣提升 40%，並提高寶箱雙倍星核機率。',
    requires: 'surv_2',
  },
  {
    id: 'surv_4',
    branch: 'survive',
    tier: 4,
    title: '星靈智慧巡航',
    icon: '🧭',
    cost: 2,
    isMorph: true,
    shortDesc: '【質變】AUTO 智慧躲招＋自動尋寶開箱',
    detailDesc: 'AUTO 模式升級：自動預判閃避紅圈與衝鋒軌道，並優先自動導航拾取附近的黃金寶箱與增益神殿。',
    requires: 'surv_3',
  },
] as const;

export interface TechModifiers {
  atkSpeedMult: number;
  slashScaleMult: number;
  dodgeWindBlast: boolean;
  skill1Tornado: boolean;
  skill3ExtraClones: number;
  counterMult: number;
  skill2SplitOrbs: boolean;
  critChainLightning: boolean;
  skill4ExpandedField: boolean;
  killHealRatio: number;
  maxDodgeCharges: number;
  rewardMult: number;
  smartAutoLoot: boolean;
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

export interface PersistedSaveV3 {
  version: 5;
  zoneId: ZoneId;
  level: number;
  exp: number;
  expToNext: number;
  jobLevel: number;
  jobExp: number;
  jobExpToNext: number;
  kills: number;
  gold: number;
  starCores: number;
  unlockedTechs: TechNodeId[];
  questIndex: number;
  questProgress: number;
}

const SAVE_STORAGE_KEY = 'pastel_stormblade_v3_m5_save';

function createDefaultSave(): PersistedSaveV3 {
  return {
    version: 5,
    zoneId: 'southwind',
    level: 1,
    exp: 0,
    expToNext: 120,
    jobLevel: 1,
    jobExp: 0,
    jobExpToNext: 90,
    kills: 0,
    gold: 0,
    starCores: 2, // Start with 2 Star Cores so players can test Tech Tree morphs right away!
    unlockedTechs: [],
    questIndex: 0,
    questProgress: 0,
  };
}

export class ProgressionStore {
  public state: PersistedSaveV3;
  private readonly unlockedSet = new Set<TechNodeId>();
  public modifiers: TechModifiers;
  private listeners: Array<() => void> = [];

  constructor() {
    this.state = this.loadFromStorage();
    for (const id of this.state.unlockedTechs) {
      this.unlockedSet.add(id);
    }
    this.modifiers = this.computeModifiers();
  }

  public subscribe(fn: () => void): void {
    this.listeners.push(fn);
  }

  private notify(): void {
    for (const fn of this.listeners) fn();
  }

  private loadFromStorage(): PersistedSaveV3 {
    try {
      const raw = window.localStorage.getItem(SAVE_STORAGE_KEY);
      if (!raw) return createDefaultSave();
      const parsed = JSON.parse(raw) as Partial<PersistedSaveV3>;
      if (parsed.version !== 5) return createDefaultSave();
      const validZones: ZoneId[] = ['southwind', 'emerald_lake', 'flame_canyon', 'thunder_altar'];
      const validNodes = new Set(TECH_TREE_NODES.map((n) => n.id));
      const zoneId = validZones.includes(parsed.zoneId as ZoneId) ? (parsed.zoneId as ZoneId) : 'southwind';
      const unlockedTechs = Array.isArray(parsed.unlockedTechs)
        ? parsed.unlockedTechs.filter((id): id is TechNodeId => validNodes.has(id as TechNodeId))
        : [];
      return {
        version: 5,
        zoneId,
        level: Math.max(1, Math.min(99, Math.floor(parsed.level ?? 1))),
        exp: Math.max(0, Math.floor(parsed.exp ?? 0)),
        expToNext: Math.max(100, Math.floor(parsed.expToNext ?? 120)),
        jobLevel: Math.max(1, Math.min(70, Math.floor(parsed.jobLevel ?? 1))),
        jobExp: Math.max(0, Math.floor(parsed.jobExp ?? 0)),
        jobExpToNext: Math.max(80, Math.floor(parsed.jobExpToNext ?? 90)),
        kills: Math.max(0, Math.floor(parsed.kills ?? 0)),
        gold: Math.max(0, Math.floor(parsed.gold ?? 0)),
        starCores: Math.max(0, Math.floor(parsed.starCores ?? 2)),
        unlockedTechs,
        questIndex: Math.max(0, Math.floor(parsed.questIndex ?? 0)),
        questProgress: Math.max(0, Math.floor(parsed.questProgress ?? 0)),
      };
    } catch {
      return createDefaultSave();
    }
  }

  public save(): void {
    try {
      this.state.unlockedTechs = Array.from(this.unlockedSet);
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
    this.unlockedSet.clear();
    this.modifiers = this.computeModifiers();
    this.save();
  }

  public isUnlocked(id: TechNodeId): boolean {
    return this.unlockedSet.has(id);
  }

  public canUnlock(id: TechNodeId): boolean {
    if (this.unlockedSet.has(id)) return false;
    const def = TECH_TREE_NODES.find((n) => n.id === id);
    if (!def) return false;
    if (def.requires && !this.unlockedSet.has(def.requires)) return false;
    return this.state.starCores >= def.cost;
  }

  public unlockNode(id: TechNodeId): boolean {
    if (!this.canUnlock(id)) return false;
    const def = TECH_TREE_NODES.find((n) => n.id === id)!;
    this.state.starCores -= def.cost;
    this.unlockedSet.add(id);
    this.modifiers = this.computeModifiers();
    this.save();
    return true;
  }

  public respecTechTree(): number {
    let refunded = 0;
    for (const id of this.unlockedSet) {
      const def = TECH_TREE_NODES.find((n) => n.id === id);
      if (def) refunded += def.cost;
    }
    if (refunded === 0) return 0;
    this.unlockedSet.clear();
    this.state.starCores += refunded;
    this.modifiers = this.computeModifiers();
    this.save();
    return refunded;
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

  private computeModifiers(): TechModifiers {
    const has = (id: TechNodeId) => this.unlockedSet.has(id);
    return {
      atkSpeedMult: has('wind_1') ? 1.25 : 1.0,
      slashScaleMult: has('wind_1') ? 1.28 : 1.0,
      dodgeWindBlast: has('wind_2'),
      skill1Tornado: has('wind_3'),
      skill3ExtraClones: has('wind_4') ? 2 : 0,
      counterMult: has('star_1') ? 1.65 : 1.35,
      skill2SplitOrbs: has('star_2'),
      critChainLightning: has('star_3'),
      skill4ExpandedField: has('star_4'),
      killHealRatio: has('surv_1') ? 0.08 : 0,
      maxDodgeCharges: has('surv_2') ? 2 : 1,
      rewardMult: has('surv_3') ? 1.4 : 1.0,
      smartAutoLoot: has('surv_4'),
    };
  }
}
