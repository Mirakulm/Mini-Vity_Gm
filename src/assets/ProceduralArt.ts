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
  energyBlade: Texture;
  crescentWave: Texture;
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
  chestClosed: Texture;
  chestOpen: Texture;
  shrineSpeed: Texture;
  shrineCdr: Texture;
  questBoard: Texture;
  blessingStatue: Texture;
  woodBridge: Texture;
  waterTile: Texture;
  bubbleProj: Texture;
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

  // Standalone Energy Light-Blade Overlay (192x80 anchored near hilt at x~24, y=40)
  const [bladeCanvas, bCtx] = makeCanvas(192, 80);
  const bGrad = bCtx.createLinearGradient(18, 40, 186, 40);
  bGrad.addColorStop(0.0, 'rgba(14, 165, 233, 0.2)');
  bGrad.addColorStop(0.35, 'rgba(103, 232, 249, 0.92)');
  bGrad.addColorStop(0.85, 'rgba(255, 255, 255, 1.0)');
  bGrad.addColorStop(1.0, 'rgba(255, 255, 255, 0.0)');
  bCtx.shadowColor = '#67e8f9';
  bCtx.shadowBlur = 12;
  bCtx.fillStyle = bGrad;
  bCtx.beginPath();
  bCtx.moveTo(20, 40);
  bCtx.quadraticCurveTo(80, 14, 186, 40);
  bCtx.quadraticCurveTo(80, 66, 20, 40);
  bCtx.closePath();
  bCtx.fill();
  bCtx.fillStyle = '#ffffff';
  bCtx.beginPath();
  bCtx.moveTo(28, 40);
  bCtx.quadraticCurveTo(95, 29, 174, 40);
  bCtx.quadraticCurveTo(95, 51, 28, 40);
  bCtx.closePath();
  bCtx.fill();

  // Standalone Sweeping Crescent Slash Wave (256x256 facing +X right)
  const [waveCanvas, wCtx] = makeCanvas(256, 256);
  wCtx.save();
  wCtx.translate(128, 128);
  const wGrad = wCtx.createRadialGradient(-28, 0, 26, 0, 0, 118);
  wGrad.addColorStop(0.0, 'rgba(255, 255, 255, 0)');
  wGrad.addColorStop(0.55, 'rgba(103, 232, 249, 0.68)');
  wGrad.addColorStop(0.82, 'rgba(255, 255, 255, 0.98)');
  wGrad.addColorStop(1.0, 'rgba(56, 189, 248, 0)');
  wCtx.fillStyle = wGrad;
  wCtx.beginPath();
  wCtx.arc(-8, 0, 112, -1.25, 1.25);
  wCtx.arc(-44, 0, 96, 1.15, -1.15, true);
  wCtx.closePath();
  wCtx.fill();
  wCtx.restore();

  return {
    glowOrb: new Texture({ source: src, frame: new Rectangle(0, 0, 128, 128) }),
    starSpark: new Texture({ source: src, frame: new Rectangle(128, 0, 128, 128) }),
    spiralArc: new Texture({ source: src, frame: new Rectangle(256, 0, 128, 128) }),
    haloRing: new Texture({ source: src, frame: new Rectangle(384, 0, 128, 128) }),
    petal: new Texture({ source: src, frame: new Rectangle(0, 128, 128, 128) }),
    lightningSpark: new Texture({ source: src, frame: new Rectangle(128, 128, 128, 128) }),
    ribbonTrail: Texture.from(ribbonCanvas),
    lightPillar: Texture.from(pillarCanvas),
    energyBlade: Texture.from(bladeCanvas),
    crescentWave: Texture.from(waveCanvas),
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
    case 'aqua_slime':
    case 'flame_charger':
      return drawPinkSlime();
    case 'shell_chick':
    case 'lilac_bat':
    case 'leaf_spirit':
    case 'bubble_shooter':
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

  // Golden Treasure Chest (Closed & Open)
  const makeChest = (opened: boolean): Texture => {
    const [c, ctx] = makeCanvas(140, 128);
    ctx.strokeStyle = OUTLINE;
    ctx.lineWidth = 4.5;
    // Lower wooden box
    ctx.fillStyle = '#c27b48';
    ctx.beginPath();
    ctx.roundRect(24, 58, 92, 52, 12);
    ctx.fill();
    ctx.stroke();
    // Gold straps
    ctx.fillStyle = '#facc15';
    ctx.beginPath();
    ctx.roundRect(36, 58, 12, 52, 4);
    ctx.roundRect(92, 58, 12, 52, 4);
    ctx.fill();
    ctx.stroke();

    if (opened) {
      // Glowing golden treasure interior
      ctx.fillStyle = '#fef08a';
      ctx.beginPath();
      ctx.ellipse(70, 56, 38, 14, 0, 0, Math.PI * 2);
      ctx.fill();
      // Open lid tilted back
      ctx.fillStyle = '#d98c54';
      ctx.beginPath();
      ctx.roundRect(22, 18, 96, 36, 14);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = '#fde047';
      ctx.beginPath();
      ctx.roundRect(34, 18, 12, 36, 4);
      ctx.roundRect(94, 18, 12, 36, 4);
      ctx.fill();
      ctx.stroke();
    } else {
      // Rounded lid
      const lidGrad = ctx.createLinearGradient(22, 26, 22, 64);
      lidGrad.addColorStop(0, '#e29d67');
      lidGrad.addColorStop(1, '#b86c39');
      ctx.fillStyle = lidGrad;
      ctx.beginPath();
      ctx.roundRect(22, 30, 96, 38, 16);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = '#fde047';
      ctx.beginPath();
      ctx.roundRect(34, 30, 12, 38, 4);
      ctx.roundRect(94, 30, 12, 38, 4);
      ctx.fill();
      ctx.stroke();
      // Center lock clasp
      ctx.fillStyle = '#facc15';
      ctx.beginPath();
      ctx.roundRect(60, 54, 20, 20, 6);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = '#38bdf8';
      ctx.beginPath();
      ctx.arc(70, 64, 4.5, 0, Math.PI * 2);
      ctx.fill();
    }
    return Texture.from(c);
  };

  // Buff Shrine (Speed / CDR)
  const makeShrine = (gemColor: string, auraColor: string): Texture => {
    const [c, ctx] = makeCanvas(140, 180);
    ctx.strokeStyle = OUTLINE;
    ctx.lineWidth = 4.5;
    // Marble pedestal
    ctx.fillStyle = '#e2e8f0';
    ctx.beginPath();
    ctx.ellipse(70, 152, 46, 18, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = '#f8fafc';
    ctx.beginPath();
    ctx.roundRect(44, 96, 52, 54, 10);
    ctx.fill();
    ctx.stroke();
    // Floating crystal obelisk
    const aura = ctx.createRadialGradient(70, 58, 4, 70, 58, 48);
    aura.addColorStop(0, auraColor);
    aura.addColorStop(1, 'rgba(255,255,255,0)');
    ctx.fillStyle = aura;
    ctx.beginPath();
    ctx.arc(70, 58, 48, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = gemColor;
    ctx.beginPath();
    ctx.moveTo(70, 16);
    ctx.lineTo(96, 58);
    ctx.lineTo(70, 98);
    ctx.lineTo(44, 58);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = 'rgba(255,255,255,0.65)';
    ctx.beginPath();
    ctx.moveTo(70, 22);
    ctx.lineTo(84, 58);
    ctx.lineTo(70, 58);
    ctx.closePath();
    ctx.fill();
    return Texture.from(c);
  };

  // Town Quest Board NPC
  const [qbC, qbCtx] = makeCanvas(160, 180);
  qbCtx.strokeStyle = OUTLINE;
  qbCtx.lineWidth = 4.5;
  qbCtx.fillStyle = '#a46941';
  qbCtx.beginPath();
  qbCtx.roundRect(32, 46, 14, 118, 6);
  qbCtx.roundRect(114, 46, 14, 118, 6);
  qbCtx.fill();
  qbCtx.stroke();
  qbCtx.fillStyle = '#d99b66';
  qbCtx.beginPath();
  qbCtx.roundRect(20, 32, 120, 84, 12);
  qbCtx.fill();
  qbCtx.stroke();
  // Cute parchment notices
  for (const [nx, ny, rot, col] of [
    [46, 72, -0.08, '#fef3c7'],
    [88, 66, 0.06, '#fff1f2'],
    [114, 82, -0.05, '#e0f2fe'],
  ] as const) {
    qbCtx.save();
    qbCtx.translate(nx, ny);
    qbCtx.rotate(rot);
    qbCtx.fillStyle = col;
    qbCtx.beginPath();
    qbCtx.roundRect(-16, -20, 32, 40, 4);
    qbCtx.fill();
    qbCtx.stroke();
    qbCtx.fillStyle = '#fb7185';
    qbCtx.beginPath();
    qbCtx.arc(0, -14, 4, 0, Math.PI * 2);
    qbCtx.fill();
    qbCtx.restore();
  }

  // Haven Blessing Statue
  const [stC, stCtx] = makeCanvas(160, 210);
  stCtx.strokeStyle = OUTLINE;
  stCtx.lineWidth = 4.5;
  stCtx.fillStyle = '#e2e8f0';
  stCtx.beginPath();
  stCtx.ellipse(80, 184, 56, 20, 0, 0, Math.PI * 2);
  stCtx.fill();
  stCtx.stroke();
  stCtx.fillStyle = '#f8fafc';
  stCtx.beginPath();
  stCtx.roundRect(48, 124, 64, 58, 12);
  stCtx.fill();
  stCtx.stroke();
  // Wings
  stCtx.fillStyle = '#e0f2fe';
  for (const side of [-1, 1]) {
    stCtx.beginPath();
    stCtx.ellipse(80 + side * 42, 82, 26, 14, side * -0.45, 0, Math.PI * 2);
    stCtx.fill();
    stCtx.stroke();
  }
  // Angelic marble body & halo
  stCtx.fillStyle = '#f8fafc';
  stCtx.beginPath();
  stCtx.roundRect(60, 68, 40, 60, 16);
  stCtx.fill();
  stCtx.stroke();
  stCtx.beginPath();
  stCtx.arc(80, 48, 20, 0, Math.PI * 2);
  stCtx.fill();
  stCtx.stroke();
  stCtx.strokeStyle = '#facc15';
  stCtx.lineWidth = 4;
  stCtx.beginPath();
  stCtx.ellipse(80, 22, 18, 6, 0, 0, Math.PI * 2);
  stCtx.stroke();

  // Wooden Bridge Segment (256x140)
  const [brC, brCtx] = makeCanvas(256, 140);
  brCtx.strokeStyle = OUTLINE;
  brCtx.lineWidth = 4;
  for (let i = 0; i < 8; i++) {
    const px = 12 + i * 29;
    brCtx.fillStyle = i % 2 === 0 ? '#d99b66' : '#cc8a52';
    brCtx.beginPath();
    brCtx.roundRect(px, 20, 26, 100, 6);
    brCtx.fill();
    brCtx.stroke();
  }
  // Top & Bottom Wooden Side Rails
  for (const ry of [14, 114]) {
    brCtx.fillStyle = '#a46941';
    brCtx.beginPath();
    brCtx.roundRect(8, ry, 240, 14, 6);
    brCtx.fill();
    brCtx.stroke();
  }
  for (const px of [18, 128, 238]) {
    for (const py of [16, 118]) {
      brCtx.fillStyle = '#8b522c';
      brCtx.beginPath();
      brCtx.arc(px, py, 9, 0, Math.PI * 2);
      brCtx.fill();
      brCtx.stroke();
    }
  }

  // Seamless Water Tile (256x256 pastel turquoise lake)
  const [wtC, wtCtx] = makeCanvas(256, 256);
  wtCtx.fillStyle = '#67d4f2';
  wtCtx.fillRect(0, 0, 256, 256);
  wtCtx.strokeStyle = 'rgba(255,255,255,0.48)';
  wtCtx.lineWidth = 3;
  for (let y = 24; y < 256; y += 44) {
    for (let x = 20; x < 256; x += 72) {
      wtCtx.beginPath();
      wtCtx.moveTo(x, y);
      wtCtx.quadraticCurveTo(x + 18, y - 8, x + 36, y);
      wtCtx.stroke();
    }
  }

  // Glossy Bubble Projectile (64x64)
  const [bbC, bbCtx] = makeCanvas(64, 64);
  const bbGrad = bbCtx.createRadialGradient(24, 22, 4, 32, 32, 24);
  bbGrad.addColorStop(0, 'rgba(255,255,255,0.95)');
  bbGrad.addColorStop(0.5, 'rgba(103,232,249,0.8)');
  bbGrad.addColorStop(1, 'rgba(14,165,233,0.95)');
  bbCtx.fillStyle = bbGrad;
  bbCtx.strokeStyle = '#0369a1';
  bbCtx.lineWidth = 3;
  bbCtx.beginPath();
  bbCtx.arc(32, 32, 22, 0, Math.PI * 2);
  bbCtx.fill();
  bbCtx.stroke();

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
    chestClosed: makeChest(false),
    chestOpen: makeChest(true),
    shrineSpeed: makeShrine('#6ee7b7', 'rgba(52, 211, 153, 0.55)'),
    shrineCdr: makeShrine('#f9a8d4', 'rgba(244, 114, 182, 0.55)'),
    questBoard: Texture.from(qbC),
    blessingStatue: Texture.from(stC),
    woodBridge: Texture.from(brC),
    waterTile: Texture.from(wtC),
    bubbleProj: Texture.from(bbC),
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

export function createRecoloredVariantCanvas(
  source: HTMLImageElement,
  tintHex: string,
  hueRotateDeg = 0,
  saturate = 1.15
): HTMLCanvasElement {
  const w = source.naturalWidth || source.width;
  const h = source.naturalHeight || source.height;
  const [canvas, ctx] = makeCanvas(w, h);
  ctx.save();
  ctx.filter = `hue-rotate(${hueRotateDeg}deg) saturate(${saturate})`;
  ctx.drawImage(source, 0, 0);
  ctx.restore();
  ctx.globalCompositeOperation = 'source-atop';
  ctx.fillStyle = tintHex;
  ctx.globalAlpha = 0.24;
  ctx.fillRect(0, 0, w, h);
  ctx.globalCompositeOperation = 'source-over';
  ctx.globalAlpha = 1;
  return canvas;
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
    lake: {
      base: '#d2f4e2',
      patchDark: '#bcead3',
      patchLight: '#e5fbf0',
      blade: '#7fd1b0',
      accent: '#bae6fd',
    },
    canyon: {
      base: '#f6d9b8',
      patchDark: '#ebc59e',
      patchLight: '#fce6cc',
      blade: '#d49d72',
      accent: '#fb923c',
    },
    altar: {
      base: '#e5e1f8',
      patchDark: '#d8d2f2',
      patchLight: '#f1eeff',
      blade: '#b8b0e2',
      accent: '#a5f3fc',
    },
    tower: {
      base: '#e0e7ff',
      patchDark: '#cfd9fb',
      patchLight: '#eef2ff',
      blade: '#a5b4fc',
      accent: '#fde047',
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

  let seed = zoneId.charCodeAt(0) * 131 + zoneId.length * 41 + 17;
  const rand = (): number => {
    seed = (seed * 1664525 + 1013904223) >>> 0;
    return seed / 4294967296;
  };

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
        ctx.ellipse(
          sx - st.w * 0.14,
          sy - st.h * 0.16,
          st.w * 0.22,
          st.h * 0.12,
          0,
          0,
          Math.PI * 2
        );
        ctx.fill();
      }
    }
  }

  return Texture.from(canvas);
}
