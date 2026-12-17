export type SkillId = 1 | 2 | 3 | 4;

export interface InputSnapshot {
  moveX: number;
  moveY: number;
  attackPressed: boolean;
  attackHeld: boolean;
  dodgePressed: boolean;
  skillPressed: SkillId | null;
  aimDirX: number;
  aimDirY: number;
  hasAimOverride: boolean;
  isManualMoving: boolean;
}

export interface HudStateSnapshot {
  level: number;
  exp: number;
  expToNext: number;
  hp: number;
  maxHp: number;
  atk: number;
  kills: number;
  combo: number;
  comboRatio: number;
  autoEnabled: boolean;
  cooldowns: Record<SkillId, { remaining: number; total: number }>;
  dodgeCooldown: { remaining: number; total: number };
  boss: { name: string; hp: number; maxHp: number; phase2: boolean } | null;
}
