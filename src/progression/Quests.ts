import type { BountyQuestSnapshot, ZoneId } from '../types/game';

interface QuestDef {
  id: string;
  title: string;
  desc: string;
  kind: 'kill_zone' | 'open_chest' | 'use_shrine' | 'kill_elite' | 'kill_boss' | 'tower_wave' | 'kill_any';
  zoneFilter?: ZoneId;
  target: number;
  rewardExp: number;
  rewardTech: number;
  rewardCoins: number;
  rewardGems: number;
}

const STORY_QUESTS: QuestDef[] = [
  {
    id: 'q_meadow_slime',
    title: '草原初陣',
    desc: '前往「1·草原」擊殺 15 隻草原魔物',
    kind: 'kill_zone',
    zoneFilter: 'meadow',
    target: 15,
    rewardExp: 110,
    rewardTech: 1,
    rewardCoins: 45,
    rewardGems: 3,
  },
  {
    id: 'q_find_chests',
    title: '尋寶啟程',
    desc: '在野外尋找並開啟 2 個黃金寶箱',
    kind: 'open_chest',
    target: 2,
    rewardExp: 140,
    rewardTech: 1,
    rewardCoins: 70,
    rewardGems: 5,
  },
  {
    id: 'q_woods_elites',
    title: '櫻林獵影',
    desc: '在「2·櫻林」擊敗 15 隻魔物或菁英',
    kind: 'kill_zone',
    zoneFilter: 'woods',
    target: 15,
    rewardExp: 220,
    rewardTech: 1,
    rewardCoins: 90,
    rewardGems: 6,
  },
  {
    id: 'q_shrine_buff',
    title: '神殿祝福',
    desc: '觸碰任意野外臨時增益神殿或城內祈福雕像',
    kind: 'use_shrine',
    target: 1,
    rewardExp: 180,
    rewardTech: 1,
    rewardCoins: 80,
    rewardGems: 5,
  },
  {
    id: 'q_lake_clear',
    title: '翡翠湖畔清剿',
    desc: '渡過木橋在「3·湖畔」擊殺 18 隻水系魔物',
    kind: 'kill_zone',
    zoneFilter: 'lake',
    target: 18,
    rewardExp: 310,
    rewardTech: 2,
    rewardCoins: 120,
    rewardGems: 8,
  },
  {
    id: 'q_canyon_hunt',
    title: '烈焰峽谷破陣',
    desc: '在「4·峽谷」擊破 20 隻炙熱魔物',
    kind: 'kill_zone',
    zoneFilter: 'canyon',
    target: 20,
    rewardExp: 440,
    rewardTech: 2,
    rewardCoins: 160,
    rewardGems: 10,
  },
  {
    id: 'q_boss_ram',
    title: '討伐雷雲羊王',
    desc: '前往「5·祭壇王」擊敗雷雲羊王 · 奧拉',
    kind: 'kill_boss',
    target: 1,
    rewardExp: 650,
    rewardTech: 3,
    rewardCoins: 300,
    rewardGems: 16,
  },
  {
    id: 'q_tower_trial',
    title: '無盡星塔試煉',
    desc: '在「6·星塔」完成 3 波割草挑戰',
    kind: 'tower_wave',
    target: 3,
    rewardExp: 720,
    rewardTech: 3,
    rewardCoins: 360,
    rewardGems: 20,
  },
];

export class QuestManager {
  private questIdx = 0;
  private loopCounter = 0;
  private progress = 0;

  private getCurrentDef(): QuestDef {
    if (this.questIdx < STORY_QUESTS.length) {
      return STORY_QUESTS[this.questIdx];
    }
    const loopTypes: QuestDef[] = [
      {
        id: `loop_kill_${this.loopCounter}`,
        title: `星界懸賞 #${this.loopCounter + 1}`,
        desc: '在任意戰鬥區擊敗 25 隻魔物',
        kind: 'kill_any',
        target: 25,
        rewardExp: 520,
        rewardTech: 2,
        rewardCoins: 240,
        rewardGems: 12,
      },
      {
        id: `loop_elite_${this.loopCounter}`,
        title: `菁英狩獵 #${this.loopCounter + 1}`,
        desc: '擊敗 3 隻發光菁英怪或 Boss',
        kind: 'kill_elite',
        target: 3,
        rewardExp: 640,
        rewardTech: 2,
        rewardCoins: 280,
        rewardGems: 14,
      },
      {
        id: `loop_chest_${this.loopCounter}`,
        title: `秘寶尋蹤 #${this.loopCounter + 1}`,
        desc: '開啟 2 個黃金寶箱',
        kind: 'open_chest',
        target: 2,
        rewardExp: 480,
        rewardTech: 2,
        rewardCoins: 220,
        rewardGems: 12,
      },
    ];
    return loopTypes[this.loopCounter % loopTypes.length];
  }

  onMonsterKill(zoneId: ZoneId, isElite: boolean, isBoss: boolean): boolean {
    const def = this.getCurrentDef();
    if (this.progress >= def.target) return false;
    let inc = 0;
    if (def.kind === 'kill_zone' && def.zoneFilter === zoneId) inc = 1;
    else if (def.kind === 'kill_any') inc = 1;
    else if (def.kind === 'kill_elite' && (isElite || isBoss)) inc = 1;
    else if (def.kind === 'kill_boss' && isBoss) inc = 1;

    if (inc > 0) {
      this.progress = Math.min(def.target, this.progress + inc);
      return this.progress >= def.target;
    }
    return false;
  }

  onChestOpen(): boolean {
    const def = this.getCurrentDef();
    if (def.kind === 'open_chest' && this.progress < def.target) {
      this.progress = Math.min(def.target, this.progress + 1);
      return this.progress >= def.target;
    }
    return false;
  }

  onShrineUse(): boolean {
    const def = this.getCurrentDef();
    if (def.kind === 'use_shrine' && this.progress < def.target) {
      this.progress = Math.min(def.target, this.progress + 1);
      return this.progress >= def.target;
    }
    return false;
  }

  onTowerWaveClear(): boolean {
    const def = this.getCurrentDef();
    if (def.kind === 'tower_wave' && this.progress < def.target) {
      this.progress = Math.min(def.target, this.progress + 1);
      return this.progress >= def.target;
    }
    return false;
  }

  claim(): { exp: number; techPoints: number; coins: number; gems: number } | null {
    const def = this.getCurrentDef();
    if (this.progress < def.target) return null;
    const reward = {
      exp: def.rewardExp,
      techPoints: def.rewardTech,
      coins: def.rewardCoins,
      gems: def.rewardGems,
    };
    this.progress = 0;
    if (this.questIdx < STORY_QUESTS.length) {
      this.questIdx++;
    } else {
      this.loopCounter++;
    }
    return reward;
  }

  getSnapshot(): BountyQuestSnapshot {
    const def = this.getCurrentDef();
    return {
      id: def.id,
      title: def.title,
      desc: def.desc,
      progress: this.progress,
      target: def.target,
      completed: this.progress >= def.target,
      rewardExp: def.rewardExp,
      rewardTech: def.rewardTech,
      rewardCoins: def.rewardCoins,
      rewardGems: def.rewardGems,
    };
  }
}
