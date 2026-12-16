import type { SkillId } from '../types/game';

export interface SkillMeta {
  id: SkillId;
  name: string;
  cooldown: number;
}

export const SKILL_METAS: Record<SkillId, SkillMeta> = {
  1: { id: 1, name: '蒼嵐閃影', cooldown: 3.5 },
  2: { id: 2, name: '星花螺旋破', cooldown: 5.5 },
  3: { id: 3, name: '鏡華分影', cooldown: 7.5 },
  4: { id: 4, name: '星河螺旋崩', cooldown: 12.0 },
};

export interface SpiralOrbProjectile {
  x: number;
  y: number;
  vx: number;
  vy: number;
  age: number;
  duration: number;
  radius: number;
  spin: number;
  damage: number;
  pulledTick: number;
}

export interface MirrorCloneSlash {
  x: number;
  y: number;
  startX: number;
  startY: number;
  endX: number;
  endY: number;
  delay: number;
  elapsed: number;
  duration: number;
  hitDone: boolean;
  trailSent: boolean;
  tint: number;
}

export interface Skill4VortexState {
  active: boolean;
  x: number;
  y: number;
  elapsed: number;
  pullEnd: number;
  slowEnd: number;
  detonated: boolean;
  slowMoApplied: boolean;
  tickAccum: number;
  damageMultiplier: number;
}
