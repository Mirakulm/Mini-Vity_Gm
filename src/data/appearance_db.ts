import type { HeroClassId } from '../types';

export type GenderId = 'male' | 'female';
export type HairStyleId = 'short' | 'long' | 'twin' | 'ponytail' | 'wavy' | 'spiky';
export type EyeStyleId = 'heroic' | 'gentle' | 'sharp' | 'bright';

export interface HeroAppearance {
  gender: GenderId;
  hairStyle: HairStyleId;
  hairColor: string;
  skinTone: string;
  eyeStyle: EyeStyleId;
  eyeColor: string;
}

export const HAIR_STYLE_OPTIONS: Array<{ id: HairStyleId; label: string }> = [
  { id: 'short', label: '俐落短髮' },
  { id: 'spiky', label: '熱血刺髮' },
  { id: 'ponytail', label: '高束馬尾' },
  { id: 'long', label: '飄逸長髮' },
  { id: 'wavy', label: '精靈微捲' },
  { id: 'twin', label: '活力雙馬尾' },
];

export const HAIR_COLOR_SWATCHES: Array<{ hex: string; label: string }> = [
  { hex: '#23293a', label: '星空黑' },
  { hex: '#f2b84b', label: '琥珀金' },
  { hex: '#f472b6', label: '櫻花粉' },
  { hex: '#38bdf8', label: '蒼嵐藍' },
  { hex: '#34d399', label: '翡翠綠' },
  { hex: '#e2e8f0', label: '銀霜白' },
  { hex: '#ef4444', label: '緋紅' },
  { hex: '#a855f7', label: '幻紫' },
];

export const SKIN_TONE_SWATCHES: Array<{ hex: string; label: string }> = [
  { hex: '#fde6d6', label: '白皙' },
  { hex: '#f5cfa9', label: '象牙' },
  { hex: '#eab78f', label: '暖膚' },
  { hex: '#d1956a', label: '小麥' },
  { hex: '#9f6a44', label: '古銅' },
];

export const EYE_STYLE_OPTIONS: Array<{ id: EyeStyleId; label: string }> = [
  { id: 'heroic', label: '英氣' },
  { id: 'gentle', label: '溫柔' },
  { id: 'sharp', label: '銳利' },
  { id: 'bright', label: '元氣' },
];

export const EYE_COLOR_SWATCHES: Array<{ hex: string; label: string }> = [
  { hex: '#38bdf8', label: '蒼藍' },
  { hex: '#f59e0b', label: '金珀' },
  { hex: '#10b981', label: '翠綠' },
  { hex: '#e11d48', label: '赤瞳' },
  { hex: '#8b5cf6', label: '紫晶' },
  { hex: '#334155', label: '玄墨' },
];

export function createDefaultAppearances(): Record<HeroClassId, HeroAppearance> {
  return {
    knight: { gender: 'male', hairStyle: 'short', hairColor: '#d8c08e', skinTone: '#f5cfa9', eyeStyle: 'heroic', eyeColor: '#5c4b3a' },
    mage: { gender: 'female', hairStyle: 'long', hairColor: '#968da8', skinTone: '#f5cfa9', eyeStyle: 'gentle', eyeColor: '#6d5e7a' },
    archer: { gender: 'female', hairStyle: 'ponytail', hairColor: '#d9be83', skinTone: '#f5cfa9', eyeStyle: 'bright', eyeColor: '#6a5338' },
    assassin: { gender: 'male', hairStyle: 'spiky', hairColor: '#6e493a', skinTone: '#eab78f', eyeStyle: 'sharp', eyeColor: '#5e3d2e' },
    priest: { gender: 'female', hairStyle: 'wavy', hairColor: '#bc8f69', skinTone: '#f5cfa9', eyeStyle: 'gentle', eyeColor: '#7a5a3a' },
    ninja: { gender: 'female', hairStyle: 'ponytail', hairColor: '#453935', skinTone: '#f5cfa9', eyeStyle: 'sharp', eyeColor: '#4a362a' },
  };
}

function hexToRgbTuple(hex: string): [number, number, number] {
  const clean = hex.replace('#', '');
  const n = parseInt(clean, 16);
  if (!Number.isFinite(n)) return [1, 1, 1];
  return [((n >> 16) & 255) / 255, ((n >> 8) & 255) / 255, (n & 255) / 255];
}

/**
 * Returns subtle RGB tint vectors for live 3D sprite shader personalization so every
 * customized Hero and AI teammate visually shows their skin/hair/gender accent in-world.
 */
export function computeAppearanceShaderParams(appear: HeroAppearance): {
  skinMul: [number, number, number];
  hairTint: [number, number, number];
  rimTint: [number, number, number];
} {
  const skin = hexToRgbTuple(appear.skinTone);
  // Relative to default peach skin (#f5cfa9)
  const skinMul: [number, number, number] = [
    Math.max(0.68, Math.min(1.12, skin[0] / 0.96)),
    Math.max(0.62, Math.min(1.12, skin[1] / 0.81)),
    Math.max(0.55, Math.min(1.18, skin[2] / 0.66)),
  ];
  const hairTint = hexToRgbTuple(appear.hairColor);
  const rimTint: [number, number, number] =
    appear.gender === 'female' ? [0.98, 0.88, 0.72] : [0.82, 0.88, 0.96];
  return { skinMul, hairTint, rimTint };
}

/** High-definition inline SVG portrait reflecting exact gender, hair, skin, and eye choices */
export function renderAppearancePortraitDataUrl(classId: HeroClassId, appear: HeroAppearance): string {
  const outfitMap: Record<HeroClassId, { main: string; trim: string; bgA: string; bgB: string }> = {
    knight: { main: '#1e3a8a', trim: '#facc15', bgA: '#133a5e', bgB: '#0f2338' },
    mage: { main: '#581c87', trim: '#f0abfc', bgA: '#311a5c', bgB: '#1a1236' },
    archer: { main: '#065f46', trim: '#6ee7b7', bgA: '#0c3f36', bgB: '#0e2326' },
    assassin: { main: '#1e1b4b', trim: '#f43f5e', bgA: '#281632', bgB: '#111424' },
    priest: { main: '#f8fafc', trim: '#fbbf24', bgA: '#284552', bgB: '#192a38' },
    ninja: { main: '#0f172a', trim: '#38bdf8', bgA: '#0c3248', bgB: '#0d1b2a' },
  };
  const o = outfitMap[classId];
  const hc = appear.hairColor;
  const sc = appear.skinTone;
  const ec = appear.eyeColor;

  let hairBack = '';
  if (appear.hairStyle === 'long') {
    hairBack = `<path d="M18 46 Q14 82 22 96 L78 96 Q86 82 82 46 Z" fill="${hc}"/>`;
  } else if (appear.hairStyle === 'twin') {
    hairBack = `<ellipse cx="16" cy="58" rx="9" ry="22" transform="rotate(14 16 58)" fill="${hc}"/><ellipse cx="84" cy="58" rx="9" ry="22" transform="rotate(-14 84 58)" fill="${hc}"/>`;
  } else if (appear.hairStyle === 'ponytail') {
    hairBack = `<path d="M62 24 Q88 30 90 66 Q80 62 74 42 Z" fill="${hc}"/>`;
  } else if (appear.hairStyle === 'wavy') {
    hairBack = `<path d="M18 44 Q12 62 20 76 Q14 86 24 94 L76 94 Q86 86 80 76 Q88 62 82 44 Z" fill="${hc}"/>`;
  }

  let hairFront = `<path d="M22 44 Q24 14 50 14 Q76 14 78 44 Q68 30 58 40 Q50 28 40 42 Q32 30 22 44 Z" fill="${hc}"/>`;
  if (appear.hairStyle === 'spiky') {
    hairFront = `<path d="M20 46 L24 22 L36 32 L46 12 L56 30 L68 18 L76 34 L82 46 Q68 32 54 42 Q42 32 20 46 Z" fill="${hc}"/>`;
  } else if (appear.hairStyle === 'short') {
    hairFront = `<path d="M22 44 Q24 16 50 16 Q76 16 78 44 Q68 32 54 38 Q44 28 34 38 Q26 32 22 44 Z" fill="${hc}"/>`;
  }

  const lash = appear.gender === 'female' ? `<path d="M32 51 Q38 48 44 52" stroke="#1e293b" stroke-width="2.1" fill="none"/><path d="M56 52 Q62 48 68 51" stroke="#1e293b" stroke-width="2.1" fill="none"/>` : '';
  const eyeRy = appear.eyeStyle === 'sharp' ? 3.5 : appear.eyeStyle === 'bright' ? 5.6 : appear.eyeStyle === 'gentle' ? 4.8 : 4.2;
  const browTilt = appear.eyeStyle === 'heroic' || appear.eyeStyle === 'sharp' ? 2.5 : -1;
  const mouth = appear.eyeStyle === 'bright' ? `<path d="M44 68 Q50 74 56 68" stroke="#9f1239" stroke-width="1.8" fill="none" stroke-linecap="round"/>` : `<path d="M45 69 Q50 72 55 69" stroke="#7c2d12" stroke-width="1.6" fill="none" stroke-linecap="round"/>`;
  const blush = appear.gender === 'female' ? `<ellipse cx="34" cy="63" rx="4.5" ry="2.2" fill="#f472b6" opacity="0.38"/><ellipse cx="66" cy="63" rx="4.5" ry="2.2" fill="#f472b6" opacity="0.38"/>` : '';
  const ribbon = appear.gender === 'female' ? `<path d="M41 20 L50 25 L59 20 L56 15 L50 20 L44 15 Z" fill="${o.trim}" stroke="#fff" stroke-width="0.8"/>` : `<path d="M24 38 Q50 32 76 38" stroke="${o.trim}" stroke-width="3" fill="none"/>`;

  const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100">
    <defs><linearGradient id="bg" x1="0" y1="0" x2="1" y2="1"><stop offset="0%" stop-color="${o.bgA}"/><stop offset="100%" stop-color="${o.bgB}"/></linearGradient></defs>
    <rect width="100" height="100" fill="url(#bg)"/>
    <circle cx="50" cy="50" r="44" fill="none" stroke="${o.trim}" stroke-width="2" opacity="0.45"/>
    ${hairBack}
    <path d="M18 100 Q26 76 50 76 Q74 76 82 100 Z" fill="${o.main}" stroke="${o.trim}" stroke-width="2.2"/>
    <rect x="43" y="69" width="14" height="14" rx="4" fill="${sc}"/>
    <ellipse cx="50" cy="52" rx="23" ry="25" fill="${sc}" stroke="#4a3123" stroke-width="1.4"/>
    ${blush}
    <path d="M33 ${47 - browTilt} L44 ${47 + browTilt * 0.4}" stroke="${hc}" stroke-width="2.2" stroke-linecap="round"/>
    <path d="M67 ${47 - browTilt} L56 ${47 + browTilt * 0.4}" stroke="${hc}" stroke-width="2.2" stroke-linecap="round"/>
    <ellipse cx="38" cy="55" rx="4.6" ry="${eyeRy}" fill="${ec}"/>
    <ellipse cx="62" cy="55" rx="4.6" ry="${eyeRy}" fill="${ec}"/>
    <circle cx="36.5" cy="53.3" r="1.6" fill="#fff"/>
    <circle cx="60.5" cy="53.3" r="1.6" fill="#fff"/>
    ${lash}
    ${mouth}
    ${hairFront}
    ${ribbon}
  </svg>`;
  return `data:image/svg+xml;utf8,${encodeURIComponent(svg)}`;
}
