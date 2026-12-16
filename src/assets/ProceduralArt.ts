import { Rectangle, Texture } from 'pixi.js';
import type { PropKey, SpriteKey, ZoneId } from '../types/game';

const OUTLINE = '#35273d';

function makeCanvas(width: number, height: number): [HTMLCanvasElement, CanvasRenderingContext2D] {
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d')!;
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  return [canvas, ctx];
}

export interface VfxAtlasTextures {
  glowOrb: Texture;
  starSpark: Texture;
  spiralArc: Texture;
  haloRing: Texture;
  petal: Texture;
  lightningSpark: Texture;
  ribbonTrail: Texture;
  lightPillar: Texture;
}

export interface WorldPropTextures {
  shadow: Texture;
  treeMint: Texture;
  treeSakura: Texture;
  flowerCluster: Texture;
  fountain: Texture;
  portal: Texture;
  pillar: Texture;
  coin: Texture;
  gem: Texture;
}

/**
 * Generates a pure-white silhouette texture preserving exact alpha from any CanvasImageSource.
 * Enables zero-FBO, 1-draw-call hit-flash overlays for both external PNGs and procedural sprites.
 */
export function createWhiteSilhouetteTexture(
  source: HTMLCanvasElement | HTMLImageElement | ImageBitmap
): Texture {
  const width = 'naturalWidth' in source && source.naturalWidth ? source.naturalWidth : source.width;
  const height =
    'naturalHeight' in source && source.naturalHeight ? source.naturalHeight : source.height;
  const [canvas, ctx] = makeCanvas(Math.max(1, width), Math.max(1, height));
  ctx.drawImage(source, 0, 0);
  ctx.globalCompositeOperation = 'source-in';
  ctx.fillStyle = '#ffffff';
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  return Texture.from(canvas);
}

/**
 * Single 512x512 pre-baked procedural VFX texture atlas so ParticleContainer
 * renders glows, stars, spiral blades, shockwave halos, petals, and sparks in a single batch.
 */
export function createVfxTextures(): VfxAtlasTextures {
  const [atlasCanvas, ctx] = makeCanvas(512, 512);

  // 1. (0, 0) Soft Radial Glow Orb (white core -> smooth exponential falloff for additive blending)
  {
    const cx = 64;
    const cy = 64;
    const grad = ctx.createRadialGradient(cx, cy, 2, cx, cy, 60);
    grad.addColorStop(0.0, 'rgba(255, 255, 255, 1.0)');
    grad.addColorStop(0.22, 'rgba(255, 255, 255, 0.92)');
    grad.addColorStop(0.5, 'rgba(255, 255, 255, 0.36)');
    grad.addColorStop(0.78, 'rgba(255, 255, 255, 0.08)');
    grad.addColorStop(1.0, 'rgba(255, 255, 255, 0.0)');
    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.arc(cx, cy, 60, 0, Math.PI * 2);
    ctx.fill();
  }

  // 2. (128, 0) 4-Point Anime Starburst Flare
  {
    const cx = 192;
    const cy = 64;
    const halo = ctx.createRadialGradient(cx, cy, 2, cx, cy, 52);
    halo.addColorStop(0, 'rgba(255, 255, 255, 0.95)');
    halo.addColorStop(0.4, 'rgba(255, 255, 255, 0.25)');
    halo.addColorStop(1, 'rgba(255, 255, 255, 0)');
    ctx.fillStyle = halo;
    ctx.beginPath();
    ctx.arc(cx, cy, 52, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = '#ffffff';
    ctx.beginPath();
    ctx.moveTo(cx, cy - 58);
    ctx.quadraticCurveTo(cx + 8, cy - 8, cx + 58, cy);
    ctx.quadraticCurveTo(cx + 8, cy + 8, cx, cy + 58);
    ctx.quadraticCurveTo(cx - 8, cy + 8, cx - 58, cy);
    ctx.quadraticCurveTo(cx - 8, cy - 8, cx, cy - 58);
    ctx.closePath();
    ctx.fill();
  }

  // 3. (256, 0) Rasengan Spiral Blade Arc (twin curved vortex blades)
  {
    const cx = 320;
    const cy = 64;
    ctx.save();
    ctx.translate(cx, cy);
    for (let arm = 0; arm < 2; arm++) {
      ctx.save();
      ctx.rotate(arm * Math.PI);
      const grad = ctx.createLinearGradient(-46, -24, 46, 24);
      grad.addColorStop(0, 'rgba(255, 255, 255, 0)');
      grad.addColorStop(0.45, 'rgba(255, 255, 255, 0.96)');
      grad.addColorStop(1, 'rgba(255, 255, 255, 0)');
      ctx.fillStyle = grad;
      ctx.beginPath();
      ctx.moveTo(-48, 4);
      ctx.bezierCurveTo(-36, -42, 18, -50, 48, -14);
      ctx.bezierCurveTo(22, -32, -22, -24, -34, 8);
      ctx.closePath();
      ctx.fill();
      ctx.restore();
    }
    const core = ctx.createRadialGradient(0, 0, 2, 0, 0, 26);
    core.addColorStop(0, 'rgba(255,255,255,0.95)');
    core.addColorStop(1, 'rgba(255,255,255,0)');
    ctx.fillStyle = core;
    ctx.beginPath();
    ctx.arc(0, 0, 26, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  // 4. (384, 0) Soft Shockwave Halo Ring
  {
    const cx = 448;
    const cy = 64;
    const ringGrad = ctx.createRadialGradient(cx, cy, 24, cx, cy, 58);
    ringGrad.addColorStop(0.0, 'rgba(255,255,255,0)');
    ringGrad.addColorStop(0.55, 'rgba(255,255,255,0.18)');
    ringGrad.addColorStop(0.76, 'rgba(255,255,255,0.98)');
    ringGrad.addColorStop(0.88, 'rgba(255,255,255,0.45)');
    ringGrad.addColorStop(1.0, 'rgba(255,255,255,0)');
    ctx.fillStyle = ringGrad;
    ctx.beginPath();
    ctx.arc(cx, cy, 58, 0, Math.PI * 2);
    ctx.fill();
  }

  // 5. (0, 128) Rounded Sakura / Breeze Petal
  {
    const cx = 64;
    const cy = 192;
    ctx.save();
    ctx.translate(cx, cy);
    const pGrad = ctx.createLinearGradient(0, -44, 0, 44);
    pGrad.addColorStop(0, 'rgba(255,255,255,0.98)');
    pGrad.addColorStop(1, 'rgba(255,255,255,0.65)');
    ctx.fillStyle = pGrad;
    ctx.beginPath();
    ctx.moveTo(0, 42);
    ctx.bezierCurveTo(-36, 18, -32, -30, -8, -42);
    ctx.quadraticCurveTo(0, -28, 8, -42);
    ctx.bezierCurveTo(32, -30, 36, 18, 0, 42);
    ctx.closePath();
    ctx.fill();
    ctx.restore();
  }

  // 6. (128, 128) Jagged Lightning Streak
  {
    const cx = 192;
    const cy = 192;
    ctx.save();
    ctx.translate(cx, cy);
    ctx.shadowColor = '#ffffff';
    ctx.shadowBlur = 14;
    ctx.strokeStyle = '#ffffff';
    ctx.lineWidth = 8;
    ctx.beginPath();
    ctx.moveTo(-6, -54);
    ctx.lineTo(14, -18);
    ctx.lineTo(-10, 4);
    ctx.lineTo(12, 34);
    ctx.lineTo(-4, 56);
    ctx.stroke();
    ctx.lineWidth = 4;
    ctx.strokeStyle = 'rgba(255,255,255,0.95)';
    ctx.stroke();
    ctx.restore();
  }

  const atlasBase = Texture.from(atlasCanvas);
  const src = atlasBase.source;

  // Standalone Ribbon Trail Texture for MeshRope (256x64 horizontal energy ribbon)
  const [ribbonCanvas, rCtx] = makeCanvas(256, 64);
  const hGrad = rCtx.createLinearGradient(0, 0, 256, 0);
  hGrad.addColorStop(0.0, 'rgba(255, 255, 255, 0.0)');
  hGrad.addColorStop(0.25, 'rgba(255, 255, 255, 0.68)');
  hGrad.addColorStop(0.85, 'rgba(255, 255, 255, 0.96)');
  hGrad.addColorStop(1.0, 'rgba(255, 255, 255, 0.0)');
  const vGrad = rCtx.createLinearGradient(0, 0, 0, 64);
  vGrad.addColorStop(0.0, 'rgba(255, 255, 255, 0.0)');
  vGrad.addColorStop(0.32, 'rgba(255, 255, 255, 0.72)');
  vGrad.addColorStop(0.5, 'rgba(255, 255, 255, 1.0)');
  vGrad.addColorStop(0.68, 'rgba(255, 255, 255, 0.72)');
  vGrad.addColorStop(1.0, 'rgba(255, 255, 255, 0.0)');
  rCtx.fillStyle = vGrad;
  rCtx.fillRect(0, 0, 256, 64);
  rCtx.globalCompositeOperation = 'destination-in';
  rCtx.fillStyle = hGrad;
  rCtx.fillRect(0, 0, 256, 64);

  // Standalone Sky Light Pillar Texture (128x256 vertical soft-edged column)
  const [pillarCanvas, pCtx] = makeCanvas(128, 256);
  const colX = pCtx.createLinearGradient(0, 0, 128, 0);
  colX.addColorStop(0, 'rgba(255,255,255,0)');
  colX.addColorStop(0.25, 'rgba(255,255,255,0.42)');
  colX.addColorStop(0.5, 'rgba(255,255,255,1)');
  colX.addColorStop(0.75, 'rgba(255,255,255,0.42)');
  colX.addColorStop(1, 'rgba(255,255,255,0)');
  pCtx.fillStyle = colX;
  pCtx.fillRect(0, 0, 128, 256);
  const colY = pCtx.createLinearGradient(0, 0, 0, 256);
  colY.addColorStop(0, 'rgba(255,255,255,0)');
  colY.addColorStop(0.18, 'rgba(255,255,255,0.95)');
  colY.addColorStop(0.92, 'rgba(255,255,255,1)');
  colY.addColorStop(1, 'rgba(255,255,255,0)');
  pCtx.globalCompositeOperation = 'destination-in';
  pCtx.fillStyle = colY;
  pCtx.fillRect(0, 0, 128, 256);

  return {
    glowOrb: new Texture({ source: src, frame: new Rectangle(0, 0, 128, 128) }),
    starSpark: new Texture({ source: src, frame: new Rectangle(128, 0, 128, 128) }),
    spiralArc: new Texture({ source: src, frame: new Rectangle(256, 0, 128, 128) }),
    haloRing: new Texture({ source: src, frame: new Rectangle(384, 0, 128, 128) }),
    petal: new Texture({ source: src, frame: new Rectangle(0, 128, 128, 128) }),
    lightningSpark: new Texture({ source: src, frame: new Rectangle(128, 128, 128, 128) }),
    ribbonTrail: Texture.from(ribbonCanvas),
    lightPillar: Texture.from(pillarCanvas),
  };
}

/**
 * Generates smooth, rounded bright-pastel vector Q-version chibi character & monster canvases.
 * Strictly zero pixelation or blocky geometry.
 */
export function drawProceduralSpriteCanvas(key: SpriteKey): HTMLCanvasElement {
  switch (key) {
    case 'hero':
      return drawChibiHero();
    case 'dummy':
      return drawTrainingDummy();
    case 'strawberry_slime':
    case 'polka_ladybug':
      return drawPinkSlime();
    case 'shell_chick':
    case 'lilac_bat':
    case 'leaf_spirit':
      return drawPetalSprite();
    case 'thunder_sheep_king':
      return drawThunderRamKing();
  }
}

function drawChibiHero(): HTMLCanvasElement {
  const [canvas, ctx] = makeCanvas(256, 256);

  // Flowing pastel cyan-mint twin scarf tails behind hero
  ctx.fillStyle = '#67e8f9';
  ctx.strokeStyle = OUTLINE;
  ctx.lineWidth = 5;
  ctx.beginPath();
  ctx.moveTo(92, 146);
  ctx.bezierCurveTo(46, 152, 34, 186, 48, 206);
  ctx.bezierCurveTo(68, 198, 78, 180, 96, 166);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();

  ctx.fillStyle = '#a5f3fc';
  ctx.beginPath();
  ctx.moveTo(158, 146);
  ctx.bezierCurveTo(194, 152, 208, 182, 192, 198);
  ctx.bezierCurveTo(176, 192, 168, 176, 154, 166);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();

  // Stubby cute boots
  for (const bx of [104, 150]) {
    ctx.fillStyle = '#8b5e3c';
    ctx.beginPath();
    ctx.ellipse(bx, 214, 16, 12, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = '#fef3c7';
    ctx.beginPath();
    ctx.ellipse(bx, 205, 13, 6, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
  }

  // Chibi tunic body (sky pastel cyan + warm cream apron)
  const bodyGrad = ctx.createLinearGradient(90, 138, 166, 206);
  bodyGrad.addColorStop(0, '#7dd3fc');
  bodyGrad.addColorStop(1, '#38bdf8');
  ctx.fillStyle = bodyGrad;
  ctx.beginPath();
  ctx.moveTo(92, 148);
  ctx.bezierCurveTo(80, 184, 82, 206, 128, 206);
  ctx.bezierCurveTo(174, 206, 176, 184, 164, 148);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();

  // Cream front bib & gold clasp
  ctx.fillStyle = '#fffaf0';
  ctx.beginPath();
  ctx.moveTo(110, 148);
  ctx.quadraticCurveTo(128, 196, 146, 148);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();

  ctx.fillStyle = '#fde047';
  ctx.beginPath();
  ctx.arc(128, 156, 7, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();

  // Left arm waving happily
  ctx.fillStyle = '#ffe7d9';
  ctx.beginPath();
  ctx.ellipse(84, 166, 12, 10, -0.4, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();

  // Right arm holding glowing cyan-crystal short blade
  ctx.save();
  ctx.translate(174, 164);
  ctx.rotate(-0.45);
  const bladeGrad = ctx.createLinearGradient(0, -56, 16, 0);
  bladeGrad.addColorStop(0, '#ecfeff');
  bladeGrad.addColorStop(0.5, '#67e8f9');
  bladeGrad.addColorStop(1, '#0ea5e9');
  ctx.fillStyle = bladeGrad;
  ctx.beginPath();
  ctx.moveTo(0, -58);
  ctx.quadraticCurveTo(16, -34, 11, 0);
  ctx.lineTo(-11, 0);
  ctx.quadraticCurveTo(-16, -34, 0, -58);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();
  // Crossguard
  ctx.fillStyle = '#fbbf24';
  ctx.beginPath();
  ctx.roundRect(-16, -4, 32, 10, 5);
  ctx.fill();
  ctx.stroke();
  ctx.restore();

  ctx.fillStyle = '#ffe7d9';
  ctx.beginPath();
  ctx.ellipse(172, 168, 12, 10, 0.3, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();

  // Scarf collar around neck
  ctx.fillStyle = '#38bdf8';
  ctx.beginPath();
  ctx.ellipse(128, 144, 34, 12, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();

  // Back hair silhouette
  const hairGrad = ctx.createLinearGradient(64, 32, 188, 152);
  hairGrad.addColorStop(0, '#e0faff');
  hairGrad.addColorStop(0.55, '#93e5ff');
  hairGrad.addColorStop(1, '#38bdf8');
  ctx.fillStyle = hairGrad;
  ctx.beginPath();
  ctx.ellipse(128, 88, 62, 56, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();

  // Soft round chibi face (2-head-tall ratio!)
  ctx.fillStyle = '#fff0e5';
  ctx.beginPath();
  ctx.ellipse(128, 102, 48, 42, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();

  // Cute rosy cheeks
  ctx.fillStyle = 'rgba(251, 113, 133, 0.55)';
  ctx.beginPath();
  ctx.ellipse(98, 113, 9, 5, 0, 0, Math.PI * 2);
  ctx.ellipse(158, 113, 9, 5, 0, 0, Math.PI * 2);
  ctx.fill();

  // Big glossy anime eyes
  for (const ex of [108, 148]) {
    ctx.fillStyle = '#1e293b';
    ctx.beginPath();
    ctx.ellipse(ex, 102, 8.5, 11, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#38bdf8';
    ctx.beginPath();
    ctx.ellipse(ex, 105, 6.5, 6, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#ffffff';
    ctx.beginPath();
    ctx.arc(ex - 2.6, 97, 3.2, 0, Math.PI * 2);
    ctx.arc(ex + 2.5, 105, 1.5, 0, Math.PI * 2);
    ctx.fill();
  }

  // Cheerful tiny smile
  ctx.strokeStyle = OUTLINE;
  ctx.lineWidth = 3.5;
  ctx.beginPath();
  ctx.arc(128, 114, 5, 0.15 * Math.PI, 0.85 * Math.PI);
  ctx.stroke();

  // Fluffy layered bangs + iconic ahoge sprout
  ctx.fillStyle = hairGrad;
  ctx.lineWidth = 5;
  ctx.beginPath();
  ctx.moveTo(72, 98);
  ctx.bezierCurveTo(72, 42, 184, 42, 184, 98);
  ctx.quadraticCurveTo(166, 74, 150, 94);
  ctx.quadraticCurveTo(138, 70, 124, 92);
  ctx.quadraticCurveTo(108, 70, 96, 94);
  ctx.quadraticCurveTo(84, 78, 72, 98);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();

  // Ahoge sprout
  ctx.beginPath();
  ctx.moveTo(128, 42);
  ctx.bezierCurveTo(124, 14, 156, 14, 148, 34);
  ctx.bezierCurveTo(140, 26, 134, 34, 128, 42);
  ctx.fill();
  ctx.stroke();

  // Pastel headband ribbon
  ctx.fillStyle = '#fda4af';
  ctx.beginPath();
  ctx.ellipse(128, 56, 44, 9, 0, Math.PI * 1.08, Math.PI * 1.92);
  ctx.stroke();

  return canvas;
}

function drawTrainingDummy(): HTMLCanvasElement {
  const [canvas, ctx] = makeCanvas(256, 256);
  ctx.strokeStyle = OUTLINE;
  ctx.lineWidth = 5;

  // Wooden stake post
  ctx.fillStyle = '#d99b66';
  ctx.beginPath();
  ctx.roundRect(118, 174, 20, 50, 8);
  ctx.fill();
  ctx.stroke();

  // Stubby padded arms
  ctx.fillStyle = '#fef3c7';
  ctx.beginPath();
  ctx.ellipse(72, 154, 20, 13, -0.35, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();
  ctx.beginPath();
  ctx.ellipse(184, 154, 20, 13, 0.35, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();

  // Plump straw sack body
  const sackGrad = ctx.createRadialGradient(116, 146, 10, 128, 156, 56);
  sackGrad.addColorStop(0, '#fffbeb');
  sackGrad.addColorStop(1, '#fde68a');
  ctx.fillStyle = sackGrad;
  ctx.beginPath();
  ctx.ellipse(128, 158, 44, 40, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();

  // Painted sakura bullseye on belly
  ctx.fillStyle = '#fb7185';
  ctx.beginPath();
  ctx.arc(128, 162, 22, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#fffbeb';
  ctx.beginPath();
  ctx.arc(128, 162, 13, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#fb7185';
  ctx.beginPath();
  ctx.arc(128, 162, 5, 0, Math.PI * 2);
  ctx.fill();

  // Big round chibi sack head
  ctx.fillStyle = sackGrad;
  ctx.beginPath();
  ctx.ellipse(128, 92, 46, 42, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();

  // Cute X ω X face
  ctx.lineWidth = 4;
  for (const ex of [108, 148]) {
    ctx.beginPath();
    ctx.moveTo(ex - 7, 84);
    ctx.lineTo(ex + 7, 96);
    ctx.moveTo(ex + 7, 84);
    ctx.lineTo(ex - 7, 96);
    ctx.stroke();
  }
  ctx.beginPath();
  ctx.arc(123, 104, 5, 0, Math.PI);
  ctx.arc(133, 104, 5, 0, Math.PI);
  ctx.stroke();

  // Mint leaf sprout on head
  ctx.lineWidth = 5;
  ctx.fillStyle = '#6ee7b7';
  ctx.beginPath();
  ctx.ellipse(140, 42, 15, 8, -0.5, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();

  return canvas;
}

function drawPinkSlime(): HTMLCanvasElement {
  const [canvas, ctx] = makeCanvas(256, 256);
  ctx.strokeStyle = OUTLINE;
  ctx.lineWidth = 5.5;

  // Glossy RO Poring-inspired teardrop jelly dome
  const jellyGrad = ctx.createRadialGradient(108, 118, 12, 128, 152, 84);
  jellyGrad.addColorStop(0, '#fff0f5');
  jellyGrad.addColorStop(0.38, '#fda4af');
  jellyGrad.addColorStop(0.85, '#fb7185');
  jellyGrad.addColorStop(1, '#f43f5e');

  ctx.fillStyle = jellyGrad;
  ctx.beginPath();
  ctx.moveTo(128, 64);
  ctx.bezierCurveTo(148, 86, 198, 114, 200, 168);
  ctx.bezierCurveTo(202, 208, 170, 222, 128, 222);
  ctx.bezierCurveTo(86, 222, 54, 208, 56, 168);
  ctx.bezierCurveTo(58, 114, 108, 86, 128, 64);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();

  // Glossy jelly highlight crescent
  ctx.fillStyle = 'rgba(255, 255, 255, 0.72)';
  ctx.beginPath();
  ctx.ellipse(98, 124, 18, 10, -0.65, 0, Math.PI * 2);
  ctx.fill();
  ctx.beginPath();
  ctx.arc(82, 144, 5, 0, Math.PI * 2);
  ctx.fill();

  // Rosy blush
  ctx.fillStyle = 'rgba(225, 29, 72, 0.35)';
  ctx.beginPath();
  ctx.ellipse(92, 168, 10, 6, 0, 0, Math.PI * 2);
  ctx.ellipse(164, 168, 10, 6, 0, 0, Math.PI * 2);
  ctx.fill();

  // Sparkling round eyes + ω mouth
  ctx.fillStyle = OUTLINE;
  for (const ex of [106, 150]) {
    ctx.beginPath();
    ctx.ellipse(ex, 156, 7.5, 9, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#ffffff';
    ctx.beginPath();
    ctx.arc(ex - 2, 152, 2.8, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = OUTLINE;
  }
  ctx.lineWidth = 4;
  ctx.beginPath();
  ctx.arc(123, 168, 5, 0, Math.PI);
  ctx.arc(133, 168, 5, 0, Math.PI);
  ctx.stroke();

  return canvas;
}

function drawPetalSprite(): HTMLCanvasElement {
  const [canvas, ctx] = makeCanvas(256, 256);
  ctx.strokeStyle = OUTLINE;
  ctx.lineWidth = 5;

  // Fluffy pastel peach-pink tail behind
  const tailGrad = ctx.createLinearGradient(44, 132, 102, 198);
  tailGrad.addColorStop(0, '#fbcfe8');
  tailGrad.addColorStop(1, '#fda4af');
  ctx.fillStyle = tailGrad;
  ctx.beginPath();
  ctx.ellipse(66, 174, 34, 22, -0.55, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();

  // Big fluffy pastel fox ears
  for (const side of [-1, 1]) {
    ctx.save();
    ctx.translate(128 + side * 38, 72);
    ctx.rotate(side * 0.36);
    ctx.fillStyle = '#a7f3d0';
    ctx.beginPath();
    ctx.moveTo(0, -44);
    ctx.bezierCurveTo(24, -14, 24, 18, 0, 22);
    ctx.bezierCurveTo(-24, 18, -24, -14, 0, -44);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = '#fbcfe8';
    ctx.beginPath();
    ctx.ellipse(0, -6, 9, 18, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  // Agile chibi body with sakura petal cloak
  ctx.fillStyle = '#6ee7b7';
  ctx.beginPath();
  ctx.ellipse(128, 174, 36, 36, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();

  // Petal collar
  ctx.fillStyle = '#fbcfe8';
  for (let i = -2; i <= 2; i++) {
    ctx.beginPath();
    ctx.ellipse(128 + i * 16, 150, 12, 8, i * 0.25, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
  }

  // Round chibi head
  const headGrad = ctx.createRadialGradient(116, 98, 12, 128, 108, 52);
  headGrad.addColorStop(0, '#fff7ed');
  headGrad.addColorStop(1, '#fed7aa');
  ctx.fillStyle = headGrad;
  ctx.beginPath();
  ctx.ellipse(128, 108, 46, 40, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();

  // Mischievous glowing amber eyes
  for (const ex of [108, 148]) {
    ctx.fillStyle = '#f43f5e';
    ctx.beginPath();
    ctx.ellipse(ex, 108, 8, 9.5, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#ffffff';
    ctx.beginPath();
    ctx.arc(ex - 2.2, 104, 2.8, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.lineWidth = 3.5;
  ctx.beginPath();
  ctx.arc(128, 121, 5, 0.1 * Math.PI, 0.9 * Math.PI);
  ctx.stroke();

  return canvas;
}

function drawThunderRamKing(): HTMLCanvasElement {
  const [canvas, ctx] = makeCanvas(320, 320);
  ctx.strokeStyle = OUTLINE;
  ctx.lineWidth = 6;

  // Royal pastel violet cape behind
  const capeGrad = ctx.createLinearGradient(80, 150, 240, 286);
  capeGrad.addColorStop(0, '#ddd6fe');
  capeGrad.addColorStop(1, '#a78bfa');
  ctx.fillStyle = capeGrad;
  ctx.beginPath();
  ctx.moveTo(86, 166);
  ctx.bezierCurveTo(44, 232, 60, 276, 160, 278);
  ctx.bezierCurveTo(260, 276, 276, 232, 234, 166);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();

  // Curled golden lightning ram horns
  for (const side of [-1, 1]) {
    ctx.save();
    ctx.translate(160 + side * 56, 102);
    ctx.scale(side, 1);
    const hornGrad = ctx.createLinearGradient(0, -40, 48, 40);
    hornGrad.addColorStop(0, '#fef08a');
    hornGrad.addColorStop(1, '#f59e0b');
    ctx.fillStyle = hornGrad;
    ctx.beginPath();
    ctx.moveTo(-8, 10);
    ctx.bezierCurveTo(22, -48, 72, -14, 52, 34);
    ctx.bezierCurveTo(40, 54, 10, 44, 12, 24);
    ctx.bezierCurveTo(24, 30, 36, 14, 28, -2);
    ctx.bezierCurveTo(20, -14, 4, -6, 0, 12);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    ctx.restore();
  }

  // Fluffy cloud-wool chibi body (overlapping soft puffs!)
  const woolGrad = ctx.createRadialGradient(142, 168, 14, 160, 192, 92);
  woolGrad.addColorStop(0, '#ffffff');
  woolGrad.addColorStop(0.75, '#f3e8ff');
  woolGrad.addColorStop(1, '#d8b4fe');
  ctx.fillStyle = woolGrad;
  const puffs = [
    [160, 198, 72, 58],
    [104, 190, 36, 32],
    [216, 190, 36, 32],
    [128, 224, 42, 34],
    [192, 224, 42, 34],
  ];
  ctx.beginPath();
  for (const [px, py, rx, ry] of puffs) {
    ctx.moveTo(px + rx, py);
    ctx.ellipse(px, py, rx, ry, 0, 0, Math.PI * 2);
  }
  ctx.fill();
  ctx.beginPath();
  ctx.ellipse(160, 198, 76, 60, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();

  // Cute hooves
  for (const hx of [122, 198]) {
    ctx.fillStyle = '#6d28d9';
    ctx.beginPath();
    ctx.ellipse(hx, 266, 16, 12, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
  }

  // Chibi face inside fluffy wool mane
  ctx.fillStyle = woolGrad;
  ctx.beginPath();
  ctx.ellipse(160, 120, 62, 54, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();

  ctx.fillStyle = '#fff1e6';
  ctx.beginPath();
  ctx.ellipse(160, 128, 44, 36, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();

  // Golden storm-spark cheeks
  ctx.fillStyle = '#fde047';
  ctx.beginPath();
  ctx.arc(128, 140, 8, 0, Math.PI * 2);
  ctx.arc(192, 140, 8, 0, Math.PI * 2);
  ctx.fill();

  // Fierce-cute glowing cyan/gold eyes
  for (const ex of [142, 178]) {
    ctx.fillStyle = '#312e81';
    ctx.beginPath();
    ctx.ellipse(ex, 126, 8.5, 10, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#fde047';
    ctx.beginPath();
    ctx.arc(ex - 2, 122, 3.2, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.lineWidth = 4;
  ctx.beginPath();
  ctx.arc(160, 142, 7, 1.15 * Math.PI, 1.85 * Math.PI);
  ctx.stroke();

  // Tiny Royal Crown on forehead
  ctx.lineWidth = 5;
  ctx.fillStyle = '#fde047';
  ctx.beginPath();
  ctx.moveTo(136, 66);
  ctx.lineTo(132, 38);
  ctx.lineTo(148, 50);
  ctx.lineTo(160, 30);
  ctx.lineTo(172, 50);
  ctx.lineTo(188, 38);
  ctx.lineTo(184, 66);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();

  ctx.fillStyle = '#38bdf8';
  ctx.beginPath();
  ctx.arc(160, 54, 5.5, 0, Math.PI * 2);
  ctx.fill();

  return canvas;
}

export function createWorldPropTextures(): WorldPropTextures {
  // Soft 2.5D drop shadow
  const [shC, shCtx] = makeCanvas(128, 64);
  const shGrad = shCtx.createRadialGradient(64, 32, 4, 64, 32, 56);
  shGrad.addColorStop(0, 'rgba(53, 39, 61, 0.36)');
  shGrad.addColorStop(0.65, 'rgba(53, 39, 61, 0.16)');
  shGrad.addColorStop(1, 'rgba(53, 39, 61, 0)');
  shCtx.fillStyle = shGrad;
  shCtx.beginPath();
  shCtx.ellipse(64, 32, 56, 26, 0, 0, Math.PI * 2);
  shCtx.fill();

  // Puffy Pastel Trees (Mint & Sakura)
  const makeTree = (c1: string, c2: string): Texture => {
    const [c, ctx] = makeCanvas(220, 260);
    ctx.strokeStyle = OUTLINE;
    ctx.lineWidth = 5;
    // Trunk
    ctx.fillStyle = '#c88d65';
    ctx.beginPath();
    ctx.moveTo(94, 240);
    ctx.quadraticCurveTo(100, 180, 96, 148);
    ctx.lineTo(124, 148);
    ctx.quadraticCurveTo(120, 180, 126, 240);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    // Puffy cloud canopy
    const grad = ctx.createRadialGradient(92, 86, 14, 110, 108, 86);
    grad.addColorStop(0, c1);
    grad.addColorStop(1, c2);
    ctx.fillStyle = grad;
    const blobs = [
      [74, 116, 42],
      [146, 116, 42],
      [110, 74, 50],
      [110, 120, 46],
    ];
    for (const [bx, by, br] of blobs) {
      ctx.beginPath();
      ctx.arc(bx, by, br, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.beginPath();
    ctx.arc(74, 116, 42, 0.55 * Math.PI, 1.55 * Math.PI);
    ctx.arc(110, 74, 50, 1.05 * Math.PI, 1.95 * Math.PI);
    ctx.arc(146, 116, 42, 1.45 * Math.PI, 0.45 * Math.PI);
    ctx.arc(110, 128, 44, 0.1 * Math.PI, 0.9 * Math.PI);
    ctx.stroke();

    // Highlight dots
    ctx.fillStyle = 'rgba(255,255,255,0.45)';
    ctx.beginPath();
    ctx.ellipse(94, 64, 18, 10, -0.35, 0, Math.PI * 2);
    ctx.fill();
    return Texture.from(c);
  };

  // Flower cluster
  const [flC, flCtx] = makeCanvas(96, 64);
  const petals = [
    [28, 34, '#fbcfe8'],
    [48, 26, '#fde68a'],
    [66, 38, '#bae6fd'],
  ] as const;
  for (const [fx, fy, col] of petals) {
    flCtx.fillStyle = '#86efac';
    flCtx.beginPath();
    flCtx.ellipse(fx, fy + 8, 12, 5, 0, 0, Math.PI * 2);
    flCtx.fill();
    flCtx.fillStyle = col;
    for (let i = 0; i < 5; i++) {
      const a = (i * Math.PI * 2) / 5;
      flCtx.beginPath();
      flCtx.arc(fx + Math.cos(a) * 6, fy + Math.sin(a) * 5, 4.5, 0, Math.PI * 2);
      flCtx.fill();
    }
    flCtx.fillStyle = '#facc15';
    flCtx.beginPath();
    flCtx.arc(fx, fy, 3.5, 0, Math.PI * 2);
    flCtx.fill();
  }

  // Healing Fountain
  const [fnC, fnCtx] = makeCanvas(220, 200);
  fnCtx.strokeStyle = OUTLINE;
  fnCtx.lineWidth = 5;
  fnCtx.fillStyle = '#f8fafc';
  fnCtx.beginPath();
  fnCtx.ellipse(110, 148, 86, 40, 0, 0, Math.PI * 2);
  fnCtx.fill();
  fnCtx.stroke();
  const waterGrad = fnCtx.createRadialGradient(110, 144, 8, 110, 144, 72);
  waterGrad.addColorStop(0, '#ecfeff');
  waterGrad.addColorStop(1, '#38bdf8');
  fnCtx.fillStyle = waterGrad;
  fnCtx.beginPath();
  fnCtx.ellipse(110, 144, 70, 29, 0, 0, Math.PI * 2);
  fnCtx.fill();
  fnCtx.stroke();
  // Fountain pedestal + upper basin
  fnCtx.fillStyle = '#f1f5f9';
  fnCtx.beginPath();
  fnCtx.roundRect(96, 86, 28, 60, 10);
  fnCtx.fill();
  fnCtx.stroke();
  fnCtx.beginPath();
  fnCtx.ellipse(110, 84, 42, 18, 0, 0, Math.PI * 2);
  fnCtx.fill();
  fnCtx.stroke();
  fnCtx.fillStyle = '#7dd3fc';
  fnCtx.beginPath();
  fnCtx.ellipse(110, 81, 30, 11, 0, 0, Math.PI * 2);
  fnCtx.fill();

  // Warp Portal Pad
  const [ptC, ptCtx] = makeCanvas(180, 120);
  const ptGrad = ptCtx.createRadialGradient(90, 60, 8, 90, 60, 76);
  ptGrad.addColorStop(0, 'rgba(255, 255, 255, 0.96)');
  ptGrad.addColorStop(0.45, 'rgba(103, 232, 249, 0.85)');
  ptGrad.addColorStop(0.8, 'rgba(56, 189, 248, 0.35)');
  ptGrad.addColorStop(1, 'rgba(56, 189, 248, 0)');
  ptCtx.fillStyle = ptGrad;
  ptCtx.beginPath();
  ptCtx.ellipse(90, 60, 76, 44, 0, 0, Math.PI * 2);
  ptCtx.fill();
  ptCtx.strokeStyle = '#ffffff';
  ptCtx.lineWidth = 3;
  ptCtx.beginPath();
  ptCtx.ellipse(90, 60, 54, 28, 0, 0, Math.PI * 2);
  ptCtx.stroke();

  // Altar Rune Pillar
  const [plC, plCtx] = makeCanvas(128, 220);
  plCtx.strokeStyle = OUTLINE;
  plCtx.lineWidth = 5;
  plCtx.fillStyle = '#ede9fe';
  plCtx.beginPath();
  plCtx.roundRect(38, 44, 52, 152, 14);
  plCtx.fill();
  plCtx.stroke();
  plCtx.fillStyle = '#c4b5fd';
  plCtx.beginPath();
  plCtx.ellipse(64, 46, 32, 14, 0, 0, Math.PI * 2);
  plCtx.fill();
  plCtx.stroke();
  plCtx.fillStyle = '#38bdf8';
  plCtx.beginPath();
  plCtx.arc(64, 108, 10, 0, Math.PI * 2);
  plCtx.fill();

  // Gold Coin
  const [cnC, cnCtx] = makeCanvas(64, 64);
  cnCtx.strokeStyle = '#92400e';
  cnCtx.lineWidth = 4;
  const cGrad = cnCtx.createRadialGradient(24, 24, 4, 32, 32, 22);
  cGrad.addColorStop(0, '#fef9c3');
  cGrad.addColorStop(0.6, '#facc15');
  cGrad.addColorStop(1, '#d97706');
  cnCtx.fillStyle = cGrad;
  cnCtx.beginPath();
  cnCtx.arc(32, 32, 20, 0, Math.PI * 2);
  cnCtx.fill();
  cnCtx.stroke();
  cnCtx.fillStyle = '#fffbeb';
  cnCtx.beginPath();
  cnCtx.roundRect(29, 21, 6, 22, 3);
  cnCtx.fill();

  // Enhancement Gem
  const [gmC, gmCtx] = makeCanvas(64, 64);
  gmCtx.strokeStyle = '#0369a1';
  gmCtx.lineWidth = 4;
  const gGrad = gmCtx.createLinearGradient(14, 10, 50, 54);
  gGrad.addColorStop(0, '#e0f2fe');
  gGrad.addColorStop(0.5, '#38bdf8');
  gGrad.addColorStop(1, '#f472b6');
  gmCtx.fillStyle = gGrad;
  gmCtx.beginPath();
  gmCtx.moveTo(32, 8);
  gmCtx.lineTo(54, 32);
  gmCtx.lineTo(32, 56);
  gmCtx.lineTo(10, 32);
  gmCtx.closePath();
  gmCtx.fill();
  gmCtx.stroke();
  gmCtx.fillStyle = 'rgba(255,255,255,0.68)';
  gmCtx.beginPath();
  gmCtx.moveTo(32, 13);
  gmCtx.lineTo(42, 32);
  gmCtx.lineTo(32, 32);
  gmCtx.closePath();
  gmCtx.fill();

  return {
    shadow: Texture.from(shC),
    treeMint: makeTree('#bbf7d0', '#4ade80'),
    treeSakura: makeTree('#ffe4e6', '#f9a8d4'),
    flowerCluster: Texture.from(flC),
    fountain: Texture.from(fnC),
    portal: Texture.from(ptC),
    pillar: Texture.from(plC),
    coin: Texture.from(cnC),
    gem: Texture.from(gmC),
  };
}

export function createFallbackPropTexture(key: PropKey, props: WorldPropTextures): Texture {
  switch (key) {
    case 'tree_green':
      return props.treeMint;
    case 'tree_sakura':
      return props.treeSakura;
    case 'fountain':
      return props.fountain;
    case 'warp_portal':
      return props.portal;
    case 'flower_bush':
      return props.flowerCluster;
    default:
      return props.pillar;
  }
}

export function createSeamlessGrassTexture(zoneId: ZoneId): Texture {
  const size = 256;
  const [canvas, ctx] = makeCanvas(size, size);

  const palettes: Record<
    ZoneId,
    { base: string; patchDark: string; patchLight: string; blade: string; accent: string }
  > = {
    haven: {
      base: '#ddf3cf',
      patchDark: '#cee8bd',
      patchLight: '#eaf9dc',
      blade: '#a6d68c',
      accent: '#fff3c4',
    },
    meadow: {
      base: '#d5f2c6',
      patchDark: '#c3e7b2',
      patchLight: '#e5f9d8',
      blade: '#98cf80',
      accent: '#fbcfe8',
    },
    woods: {
      base: '#d9edd2',
      patchDark: '#c7e0bf',
      patchLight: '#e8f5e1',
      blade: '#9bc48e',
      accent: '#f9a8d4',
    },
    altar: {
      base: '#e5e1f8',
      patchDark: '#d8d2f2',
      patchLight: '#f1eeff',
      blade: '#b8b0e2',
      accent: '#a5f3fc',
    },
  };

  const pal = palettes[zoneId];
  ctx.fillStyle = pal.base;
  ctx.fillRect(0, 0, size, size);

  const wrapDraw = (drawFn: (ox: number, oy: number) => void): void => {
    for (let dx = -size; dx <= size; dx += size) {
      for (let dy = -size; dy <= size; dy += size) {
        drawFn(dx, dy);
      }
    }
  };

  // Deterministic pseudo-random helper so tiles look crisp and uniform
  let seed = zoneId.charCodeAt(0) * 131 + 17;
  const rand = (): number => {
    seed = (seed * 1664525 + 1013904223) >>> 0;
    return seed / 4294967296;
  };

  // Soft dappled meadow patches
  for (let i = 0; i < 16; i++) {
    const px = rand() * size;
    const py = rand() * size;
    const rx = 24 + rand() * 34;
    const ry = 16 + rand() * 24;
    const color = i % 2 === 0 ? pal.patchDark : pal.patchLight;
    ctx.fillStyle = color;
    ctx.globalAlpha = 0.55;
    wrapDraw((ox, oy) => {
      ctx.beginPath();
      ctx.ellipse(px + ox, py + oy, rx, ry, 0.2, 0, Math.PI * 2);
      ctx.fill();
    });
  }
  ctx.globalAlpha = 1;

  // Soft grass blade tufts & clover arcs
  ctx.strokeStyle = pal.blade;
  ctx.lineWidth = 2.4;
  for (let i = 0; i < 28; i++) {
    const bx = rand() * size;
    const by = rand() * size;
    wrapDraw((ox, oy) => {
      const x = bx + ox;
      const y = by + oy;
      ctx.beginPath();
      ctx.moveTo(x, y);
      ctx.quadraticCurveTo(x - 4, y - 7, x - 6, y - 10);
      ctx.moveTo(x + 3, y + 1);
      ctx.quadraticCurveTo(x + 5, y - 6, x + 7, y - 9);
      ctx.stroke();
    });
  }

  // Tiny scattered pastel wildflower / fallen petal flecks
  ctx.fillStyle = pal.accent;
  for (let i = 0; i < 14; i++) {
    const fx = rand() * size;
    const fy = rand() * size;
    const r = 2.2 + rand() * 2.2;
    wrapDraw((ox, oy) => {
      ctx.beginPath();
      ctx.ellipse(fx + ox, fy + oy, r * 1.3, r, i * 0.4, 0, Math.PI * 2);
      ctx.fill();
    });
  }

  return Texture.from(canvas);
}

export function createSeamlessCobbleTexture(): Texture {
  const size = 192;
  const [canvas, ctx] = makeCanvas(size, size);
  ctx.fillStyle = '#e5d6c3';
  ctx.fillRect(0, 0, size, size);

  const stones = [
    { x: 24, y: 20, w: 46, h: 30, c: '#fbf4e9' },
    { x: 84, y: 18, w: 54, h: 32, c: '#f6ebd9' },
    { x: 152, y: 22, w: 44, h: 28, c: '#f2e3cd' },
    { x: 48, y: 62, w: 54, h: 32, c: '#f6ebd9' },
    { x: 118, y: 60, w: 48, h: 30, c: '#fbf4e9' },
    { x: 180, y: 62, w: 44, h: 30, c: '#f4e5cf' },
    { x: 20, y: 106, w: 50, h: 30, c: '#f3e3cc' },
    { x: 86, y: 104, w: 48, h: 32, c: '#fbf4e9' },
    { x: 148, y: 106, w: 52, h: 30, c: '#f7ecda' },
    { x: 50, y: 150, w: 50, h: 30, c: '#fbf4e9' },
    { x: 114, y: 148, w: 54, h: 32, c: '#f3e4cd' },
    { x: 178, y: 150, w: 46, h: 30, c: '#f8efdf' },
  ];

  for (const st of stones) {
    for (let dx = -size; dx <= size; dx += size) {
      for (let dy = -size; dy <= size; dy += size) {
        const sx = st.x + dx;
        const sy = st.y + dy;
        ctx.fillStyle = st.c;
        ctx.strokeStyle = '#cab7a0';
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.roundRect(sx - st.w / 2, sy - st.h / 2, st.w, st.h, 11);
        ctx.fill();
        ctx.stroke();

        ctx.fillStyle = 'rgba(255,255,255,0.45)';
        ctx.beginPath();
        ctx.ellipse(sx - st.w * 0.14, sy - st.h * 0.16, st.w * 0.22, st.h * 0.12, 0, 0, Math.PI * 2);
        ctx.fill();
      }
    }
  }

  return Texture.from(canvas);
}
