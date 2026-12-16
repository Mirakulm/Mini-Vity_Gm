import type { TechBranch, TechNodeId } from '../types/game';

export interface TechNodeDef {
  id: TechNodeId;
  branch: TechBranch;
  name: string;
  cost: number;
  requires: TechNodeId[];
  x: number;
  y: number;
  badge: string;
  desc: string;
}

export const TECH_CENTER = { x: 440, y: 310 };

export const TECH_BRANCH_META: Record<TechBranch, { label: string; color: string; glow: string }> = {
  gale: { label: '疾風連擊線', color: '#0ea5e9', glow: 'rgba(14, 165, 233, 0.35)' },
  star: { label: '星爆奧義線', color: '#f43f5e', glow: 'rgba(244, 63, 94, 0.35)' },
  surv: { label: '冒險生存線', color: '#10b981', glow: 'rgba(16, 185, 129, 0.35)' },
};

export const TECH_NODES: TechNodeDef[] = [
  // ==================== 疾風連擊線 (Top-Left / West Branch) ====================
  {
    id: 'gale_1',
    branch: 'gale',
    name: '疾風迅刃',
    cost: 1,
    requires: [],
    x: 300,
    y: 235,
    badge: '刃',
    desc: '普攻攻速大幅提升 +35%，弧形光刃揮砍範圍擴大 +25%。',
  },
  {
    id: 'gale_2',
    branch: 'gale',
    name: '爆裂殘影',
    cost: 1,
    requires: ['gale_1'],
    x: 205,
    y: 170,
    badge: '爆',
    desc: '疾風閃避會在起點留下青藍能量殘影，0.55 秒後引爆造成範圍傷害與擊飛。',
  },
  {
    id: 'gale_3',
    branch: 'gale',
    name: '蒼嵐龍捲',
    cost: 2,
    requires: ['gale_2'],
    x: 110,
    y: 105,
    badge: '風',
    desc: '蒼嵐閃影命中敵人後，額外生成 2 道小型追蹤青藍龍捲風捲擊周圍敵人！',
  },
  {
    id: 'gale_4',
    branch: 'gale',
    name: '五重鏡影',
    cost: 2,
    requires: ['gale_2'],
    x: 110,
    y: 235,
    badge: '影',
    desc: '鏡華分影額外增加 +2 個分身（5 名分身輪番突刺），並縮短冷卻 1.5 秒。',
  },
  {
    id: 'gale_5',
    branch: 'gale',
    name: '極速劍嵐',
    cost: 2,
    requires: ['gale_3', 'gale_4'],
    x: 215,
    y: 78,
    badge: '嵐',
    desc: '連擊達 15 Combo 以上時，每第 3 段普攻額外射出遠距穿透青藍劍氣波！',
  },

  // ==================== 星爆奧義線 (Top-Right / East Branch) ====================
  {
    id: 'star_1',
    branch: 'star',
    name: '星核增幅',
    cost: 1,
    requires: [],
    x: 580,
    y: 235,
    badge: '星',
    desc: '所有招牌技能傷害 +30%，暴擊率提升 +12%。',
  },
  {
    id: 'star_2',
    branch: 'star',
    name: '連鎖落雷',
    cost: 1,
    requires: ['star_1'],
    x: 675,
    y: 170,
    badge: '雷',
    desc: '觸發暴擊時喚下金色連鎖閃電，額外電擊周圍最多 3 名敵人！',
  },
  {
    id: 'star_3',
    branch: 'star',
    name: '星花分裂',
    cost: 2,
    requires: ['star_2'],
    x: 770,
    y: 105,
    badge: '裂',
    desc: '星花螺旋破炸開後分裂成 3 顆小型粉彩螺旋球，彈跳造成二次連環大爆炸！',
  },
  {
    id: 'star_4',
    branch: 'star',
    name: '星河灼燒',
    cost: 2,
    requires: ['star_2'],
    x: 770,
    y: 235,
    badge: '炎',
    desc: '星河螺旋崩吸附半徑擴大 +50%，光柱落地後留下持續 4 秒的星焰灼燒領域。',
  },
  {
    id: 'star_5',
    branch: 'star',
    name: '奧義迴響',
    cost: 2,
    requires: ['star_3', 'star_4'],
    x: 665,
    y: 78,
    badge: '響',
    desc: '施放星河螺旋崩立即刷新其他技能 50% 冷卻，並附帶 3 秒減傷星盾！',
  },

  // ==================== 冒險生存線 (Bottom / South Branch) ====================
  {
    id: 'surv_1',
    branch: 'surv',
    name: '生機汲取',
    cost: 1,
    requires: [],
    x: 440,
    y: 418,
    badge: '吸',
    desc: '擊殺敵人立即回復 4% 最大生命，普攻命中時附帶微量生命偷取。',
  },
  {
    id: 'surv_2',
    branch: 'surv',
    name: '雙段閃避',
    cost: 1,
    requires: ['surv_1'],
    x: 345,
    y: 500,
    badge: '雙',
    desc: '解鎖 2 層閃避充能（可連續閃避兩次），閃避無敵時間延長 +35%。',
  },
  {
    id: 'surv_3',
    branch: 'surv',
    name: '尋寶獵人',
    cost: 2,
    requires: ['surv_2'],
    x: 245,
    y: 560,
    badge: '寶',
    desc: '金幣與強化星石掉落數量加倍（2x），並大幅擴張戰利品磁吸範圍 +80%。',
  },
  {
    id: 'surv_4',
    branch: 'surv',
    name: '智慧戰魂',
    cost: 2,
    requires: ['surv_1'],
    x: 535,
    y: 500,
    badge: '智',
    desc: 'AUTO 自動戰鬥 AI 進化：自動開寶箱、吃神殿、優先鎖定菁英與閃避危險紅圈！',
  },
  {
    id: 'surv_5',
    branch: 'surv',
    name: '不滅星護',
    cost: 2,
    requires: ['surv_3', 'surv_4'],
    x: 635,
    y: 560,
    badge: '護',
    desc: '最大生命 +40%；遭受致命傷時觸發星光免死回血 60% 並震飛周圍敵人（30 秒冷卻）。',
  },
];

export const TECH_NODE_MAP = new Map<TechNodeId, TechNodeDef>(TECH_NODES.map((n) => [n.id, n]));

export function canUnlockNode(
  nodeId: TechNodeId,
  unlocked: Set<TechNodeId>,
  techPoints: number
): boolean {
  if (unlocked.has(nodeId)) return false;
  const def = TECH_NODE_MAP.get(nodeId);
  if (!def || techPoints < def.cost) return false;
  if (def.requires.length === 0) return true;
  // Unlockable if at least one prerequisite path is satisfied
  return def.requires.some((req) => unlocked.has(req));
}
