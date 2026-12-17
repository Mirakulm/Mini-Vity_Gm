import * as THREE from 'three';

export interface LoadedActorSprites {
  heroTex: THREE.Texture;
  slimeTex: THREE.Texture;
  bossTex: THREE.Texture;
  shadowTex: THREE.CanvasTexture;
  bladeTex: THREE.CanvasTexture;
}

function loadImageTexture(url: string, fallbackFn: () => THREE.CanvasTexture): Promise<THREE.Texture> {
  return new Promise((resolve) => {
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => {
      const tex = new THREE.Texture(img);
      tex.colorSpace = THREE.SRGBColorSpace;
      tex.minFilter = THREE.LinearMipMapLinearFilter;
      tex.magFilter = THREE.LinearFilter;
      tex.generateMipmaps = true;
      tex.anisotropy = 4;
      tex.needsUpdate = true;
      resolve(tex);
    };
    img.onerror = () => resolve(fallbackFn());
    img.src = url;
  });
}

function makeCanvasFallback(
  w: number,
  h: number,
  draw: (ctx: CanvasRenderingContext2D, w: number, h: number) => void,
): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d')!;
  draw(ctx, w, h);
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  tex.needsUpdate = true;
  return tex;
}

function drawHeroFallback(): THREE.CanvasTexture {
  return makeCanvasFallback(256, 256, (c) => {
    c.lineJoin = 'round';
    c.strokeStyle = '#35273d';
    c.lineWidth = 6;
    // Scarf
    c.fillStyle = '#38bdf8';
    c.beginPath();
    c.ellipse(90, 145, 36, 16, -0.3, 0, Math.PI * 2);
    c.fill();
    c.stroke();
    // Tunic body
    c.fillStyle = '#f8fafc';
    c.beginPath();
    c.roundRect(96, 134, 64, 68, 22);
    c.fill();
    c.stroke();
    // Head
    c.fillStyle = '#ffe2cc';
    c.beginPath();
    c.arc(128, 96, 46, 0, Math.PI * 2);
    c.fill();
    c.stroke();
    // Hair
    c.fillStyle = '#7c5340';
    c.beginPath();
    c.arc(128, 82, 48, Math.PI * 0.9, Math.PI * 2.1);
    c.fill();
    c.stroke();
    // Eyes
    c.fillStyle = '#0ea5e9';
    c.beginPath();
    c.arc(112, 102, 7, 0, Math.PI * 2);
    c.arc(144, 102, 7, 0, Math.PI * 2);
    c.fill();
  });
}

function drawSlimeFallback(): THREE.CanvasTexture {
  return makeCanvasFallback(192, 192, (c) => {
    c.lineWidth = 6;
    c.strokeStyle = '#4a2538';
    const g = c.createRadialGradient(84, 92, 12, 96, 118, 72);
    g.addColorStop(0, '#ffdbe9');
    g.addColorStop(0.65, '#f472b6');
    g.addColorStop(1, '#db2777');
    c.fillStyle = g;
    c.beginPath();
    c.moveTo(28, 134);
    c.bezierCurveTo(28, 62, 164, 62, 164, 134);
    c.bezierCurveTo(164, 166, 28, 166, 28, 134);
    c.closePath();
    c.fill();
    c.stroke();
    c.fillStyle = '#35273d';
    c.beginPath();
    c.arc(76, 116, 6, 0, Math.PI * 2);
    c.arc(116, 116, 6, 0, Math.PI * 2);
    c.fill();
  });
}

function drawBossFallback(): THREE.CanvasTexture {
  return makeCanvasFallback(256, 256, (c) => {
    c.lineWidth = 7;
    c.strokeStyle = '#2d1c3d';
    c.fillStyle = '#a78bfa';
    c.beginPath();
    c.arc(128, 138, 78, 0, Math.PI * 2);
    c.fill();
    c.stroke();
    c.fillStyle = '#fbbf24';
    c.beginPath();
    c.arc(62, 82, 22, 0, Math.PI * 2);
    c.arc(194, 82, 22, 0, Math.PI * 2);
    c.fill();
    c.stroke();
  });
}

function makeContactShadowTexture(): THREE.CanvasTexture {
  return makeCanvasFallback(128, 128, (c, w, h) => {
    const g = c.createRadialGradient(w / 2, h / 2, 4, w / 2, h / 2, w / 2);
    g.addColorStop(0, 'rgba(30, 36, 68, 0.56)');
    g.addColorStop(0.55, 'rgba(36, 48, 88, 0.28)');
    g.addColorStop(1, 'rgba(36, 48, 88, 0)');
    c.fillStyle = g;
    c.fillRect(0, 0, w, h);
  });
}

function makeEnergyBladeTexture(): THREE.CanvasTexture {
  return makeCanvasFallback(64, 160, (c) => {
    const g = c.createLinearGradient(32, 8, 32, 146);
    g.addColorStop(0, '#ffffff');
    g.addColorStop(0.32, '#7ef7ff');
    g.addColorStop(0.8, '#0ea5e9');
    g.addColorStop(1, '#38bdf8');
    c.fillStyle = g;
    c.beginPath();
    c.moveTo(32, 4);
    c.lineTo(44, 48);
    c.lineTo(39, 128);
    c.lineTo(25, 128);
    c.lineTo(20, 48);
    c.closePath();
    c.fill();
    c.fillStyle = '#fde68a';
    c.fillRect(14, 126, 36, 10);
    c.fillStyle = '#475569';
    c.fillRect(27, 136, 10, 20);
  });
}

export async function loadActorSprites(): Promise<LoadedActorSprites> {
  const [heroTex, slimeTex, bossTex] = await Promise.all([
    loadImageTexture('./assets/sprites/hero.png', drawHeroFallback),
    loadImageTexture('./assets/sprites/monsters/strawberry_slime.png', drawSlimeFallback),
    loadImageTexture('./assets/sprites/monsters/thunder_sheep_king.png', drawBossFallback),
  ]);
  return {
    heroTex,
    slimeTex,
    bossTex,
    shadowTex: makeContactShadowTexture(),
    bladeTex: makeEnergyBladeTexture(),
  };
}
