import type { HeroClassId } from '../types';

export const PARTY_PRIORITY: HeroClassId[] = ['knight', 'priest', 'archer', 'mage', 'assassin', 'ninja'];

export interface MemberLabOverride {
  level: number;
  jobLevel: number;
  weaponTier: 1 | 2 | 3 | 4 | 5 | 6;
  refine: number; // 0..15
  armorTier: 1 | 2 | 3 | 4 | 5 | 6;
  accessoryTier: 1 | 2 | 3 | 4 | 5 | 6;
  cards: [number | null, number | null];
}

export interface PartyTeamLike {
  heroClass: HeroClassId;
  partyCompanions: HeroClassId[];
  level: number;
  jobLevel: number;
  exp: number;
  expToNext: number;
  jobExp: number;
  jobExpToNext: number;
  testMode: boolean;
}

export function roster(s: Pick<PartyTeamLike, 'heroClass' | 'partyCompanions'>): HeroClassId[] {
  const unique = new Set<HeroClassId>([s.heroClass]);
  for (const cid of s.partyCompanions) {
    if (cid !== s.heroClass) unique.add(cid);
    if (unique.size >= 4) break;
  }
  return [...unique];
}

export function fillTeam(s: Pick<PartyTeamLike, 'heroClass' | 'partyCompanions'>): void {
  const seen = new Set<HeroClassId>([s.heroClass]);
  const next: HeroClassId[] = [];
  for (const cid of [...s.partyCompanions, ...PARTY_PRIORITY]) {
    if (seen.has(cid)) continue;
    seen.add(cid);
    next.push(cid);
    if (next.length >= 3) break;
  }
  s.partyCompanions = next;
}

function expCost(base: number, ratio: number, level: number): number {
  const capped = Math.min(level - 1, 60);
  return Math.max(base, Math.round(base * Math.pow(ratio, Math.max(0, capped))));
}

function clampInt(n: number, min: number, max: number): number {
  if (!Number.isFinite(n)) throw new Error('請填寫有效數字');
  return Math.min(max, Math.max(min, Math.trunc(n)));
}

/**
 * Isolated per-member test overrides active ONLY inside GM / test mode.
 * Normal gameplay leaves overrides unused so companions cleanly track the leader.
 */
export class PartyLab {
  private overrides = new Map<HeroClassId, MemberLabOverride>();

  public read(
    s: PartyTeamLike,
    id: HeroClassId,
    fallbackWeapon?: { tier: 1 | 2 | 3 | 4 | 5 | 6; refine: number; cards: [number | null, number | null] },
    fallbackArmor: 1 | 2 | 3 | 4 | 5 | 6 = 1,
    fallbackAccessory: 1 | 2 | 3 | 4 | 5 | 6 = 1,
  ): MemberLabOverride {
    const own = s.testMode ? this.overrides.get(id) : undefined;
    return {
      level: id === s.heroClass ? s.level : (own?.level ?? s.level),
      jobLevel: id === s.heroClass ? s.jobLevel : (own?.jobLevel ?? s.jobLevel),
      weaponTier: own?.weaponTier ?? fallbackWeapon?.tier ?? 1,
      refine: own?.refine ?? fallbackWeapon?.refine ?? 0,
      armorTier: own?.armorTier ?? fallbackArmor,
      accessoryTier: own?.accessoryTier ?? fallbackAccessory,
      cards: own ? ([own.cards[0], own.cards[1]] as [number | null, number | null]) : (fallbackWeapon ? [fallbackWeapon.cards[0], fallbackWeapon.cards[1]] : [null, null]),
    };
  }

  public apply(
    s: PartyTeamLike,
    target: HeroClassId | 'all',
    patch: Partial<MemberLabOverride>,
    relative = false,
    getFallback?: (id: HeroClassId) => {
      weapon?: { tier: 1 | 2 | 3 | 4 | 5 | 6; refine: number; cards: [number | null, number | null] };
      armor?: 1 | 2 | 3 | 4 | 5 | 6;
      accessory?: 1 | 2 | 3 | 4 | 5 | 6;
    },
  ): void {
    if (!s.testMode) throw new Error('請先啟動 GM 測試模式');
    const members = roster(s);
    if (target !== 'all' && !members.includes(target)) throw new Error('目標不在目前隊伍中');

    const rows = members.map((id) => {
      const fb = getFallback?.(id);
      const old = this.read(s, id, fb?.weapon, fb?.armor ?? 1, fb?.accessory ?? 1);
      if (target !== 'all' && id !== target) return [id, old] as const;

      const nextNum = (k: 'level' | 'jobLevel' | 'weaponTier' | 'refine' | 'armorTier' | 'accessoryTier'): number =>
        patch[k] === undefined ? old[k] : (patch[k] as number) + (relative ? old[k] : 0);

      const merged: MemberLabOverride = {
        level: clampInt(nextNum('level'), 1, 180),
        jobLevel: clampInt(nextNum('jobLevel'), 1, 99),
        weaponTier: clampInt(nextNum('weaponTier'), 1, 6) as 1 | 2 | 3 | 4 | 5 | 6,
        refine: clampInt(nextNum('refine'), 0, 15),
        armorTier: clampInt(nextNum('armorTier'), 1, 6) as 1 | 2 | 3 | 4 | 5 | 6,
        accessoryTier: clampInt(nextNum('accessoryTier'), 1, 6) as 1 | 2 | 3 | 4 | 5 | 6,
        cards: patch.cards ? ([patch.cards[0], patch.cards[1]] as [number | null, number | null]) : [old.cards[0], old.cards[1]],
      };
      return [id, merged] as const;
    });

    for (const [id, data] of rows) {
      this.overrides.set(id, data);
    }
    const leader = rows[0][1];
    if (leader.level !== s.level) {
      s.level = leader.level;
      s.exp = 0;
      s.expToNext = expCost(120, 1.16, s.level);
    }
    if (leader.jobLevel !== s.jobLevel) {
      s.jobLevel = leader.jobLevel;
      s.jobExp = 0;
      s.jobExpToNext = expCost(90, 1.15, s.jobLevel);
    }
  }

  public grow(s: PartyTeamLike, baseDelta: number, jobDelta: number): void {
    if (!s.testMode) return;
    for (const id of s.partyCompanions) {
      if (id === s.heroClass) continue;
      const old = this.overrides.get(id);
      if (old) {
        old.level = clampInt(old.level + baseDelta, 1, 180);
        old.jobLevel = clampInt(old.jobLevel + jobDelta, 1, 99);
      } else {
        this.overrides.set(id, {
          level: clampInt(s.level + baseDelta, 1, 180),
          jobLevel: clampInt(s.jobLevel + jobDelta, 1, 99),
          weaponTier: 1,
          refine: 0,
          armorTier: 1,
          accessoryTier: 1,
          cards: [null, null],
        });
      }
    }
  }

  public hasOverride(id: HeroClassId): boolean {
    return this.overrides.has(id);
  }

  public snapshot(): Map<HeroClassId, MemberLabOverride> {
    const out = new Map<HeroClassId, MemberLabOverride>();
    for (const [k, v] of this.overrides.entries()) {
      out.set(k, { ...v, cards: [v.cards[0], v.cards[1]] });
    }
    return out;
  }

  public restore(data: Map<HeroClassId, MemberLabOverride>): void {
    this.overrides = new Map();
    for (const [k, v] of data.entries()) {
      this.overrides.set(k, { ...v, cards: [v.cards[0], v.cards[1]] });
    }
  }

  public clear(): void {
    this.overrides.clear();
  }
}
