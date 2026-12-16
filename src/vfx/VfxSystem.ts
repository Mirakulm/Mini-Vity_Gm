import {
  BitmapFont,
  BitmapText,
  Container,
  MeshRope,
  Particle,
  ParticleContainer,
  Point,
  Sprite,
  type Texture,
} from 'pixi.js';
import { ObjectPool } from '../core/ObjectPool';
import type { VfxAtlasTextures } from '../assets/ProceduralArt';

interface ParticleItem {
  particle: Particle;
  additive: boolean;
  vx: number;
  vy: number;
  ax: number;
  ay: number;
  drag: number;
  spin: number;
  startScale: number;
  endScale: number;
  startAlpha: number;
  life: number;
  maxLife: number;
  vortexCx: number;
  vortexCy: number;
  vortexPull: number;
}

interface SpriteFxItem {
  sprite: Sprite;
  layer: Container;
  vx: number;
  vy: number;
  spin: number;
  startScaleX: number;
  startScaleY: number;
  endScaleX: number;
  endScaleY: number;
  startAlpha: number;
  life: number;
  maxLife: number;
}

interface RopeItem {
  rope: MeshRope;
  points: Point[];
  life: number;
  maxLife: number;
  startAlpha: number;
}

interface FloatingTextItem {
  label: BitmapText;
  vx: number;
  vy: number;
  gravity: number;
  baseScale: number;
  life: number;
  maxLife: number;
}

export class VfxSystem {
  readonly groundVfxLayer = new Container();
  readonly worldVfxLayer = new Container();
  readonly textLayer = new Container();

  private readonly vfx: VfxAtlasTextures;
  private readonly additiveContainer: ParticleContainer;
  private readonly normalContainer: ParticleContainer;

  private readonly addPool: ObjectPool<ParticleItem>;
  private readonly normPool: ObjectPool<ParticleItem>;
  private readonly spritePool: ObjectPool<SpriteFxItem>;
  private readonly ropePool: ObjectPool<RopeItem>;
  private readonly textPool: ObjectPool<FloatingTextItem>;

  private readonly activeAdd: ParticleItem[] = [];
  private readonly activeNorm: ParticleItem[] = [];
  private readonly activeSprites: SpriteFxItem[] = [];
  private readonly activeRopes: RopeItem[] = [];
  private readonly activeTexts: FloatingTextItem[] = [];

  constructor(vfx: VfxAtlasTextures, dpr: number) {
    this.vfx = vfx;

    BitmapFont.install({
      name: 'CombatDamageFont',
      chars: '0123456789+-!xXCRIT暴擊閃避治療升級LvUP★✦星核神盾寶箱疾風劍波連斬塔第 ',
      resolution: Math.min(dpr, 2),
      padding: 8,
      dynamicFill: true,
      style: {
        fontFamily: "'Nunito', 'Noto Sans TC', sans-serif",
        fontSize: 44,
        fontWeight: '900',
        fill: 0xffffff,
        stroke: { color: '#000000', width: 6, join: 'round' },
      },
    });

    this.additiveContainer = new ParticleContainer({
      dynamicProperties: {
        position: true,
        vertex: true,
        rotation: true,
        uvs: true,
        color: true,
      },
      blendMode: 'add',
    });

    this.normalContainer = new ParticleContainer({
      dynamicProperties: {
        position: true,
        vertex: true,
        rotation: true,
        uvs: true,
        color: true,
      },
      blendMode: 'normal',
    });

    this.worldVfxLayer.addChild(this.normalContainer, this.additiveContainer);

    this.addPool = new ObjectPool<ParticleItem>(
      () => ({
        particle: new Particle({
          texture: this.vfx.glowOrb,
          anchorX: 0.5,
          anchorY: 0.5,
          alpha: 0,
        }),
        additive: true,
        vx: 0,
        vy: 0,
        ax: 0,
        ay: 0,
        drag: 1,
        spin: 0,
        startScale: 1,
        endScale: 0,
        startAlpha: 1,
        life: 0,
        maxLife: 1,
        vortexCx: 0,
        vortexCy: 0,
        vortexPull: 0,
      }),
      (item) => {
        item.life = 0;
        item.vortexPull = 0;
        item.particle.alpha = 0;
      },
      900
    );

    this.normPool = new ObjectPool<ParticleItem>(
      () => ({
        particle: new Particle({
          texture: this.vfx.petal,
          anchorX: 0.5,
          anchorY: 0.5,
          alpha: 0,
        }),
        additive: false,
        vx: 0,
        vy: 0,
        ax: 0,
        ay: 0,
        drag: 1,
        spin: 0,
        startScale: 1,
        endScale: 0,
        startAlpha: 1,
        life: 0,
        maxLife: 1,
        vortexCx: 0,
        vortexCy: 0,
        vortexPull: 0,
      }),
      (item) => {
        item.life = 0;
        item.vortexPull = 0;
        item.particle.alpha = 0;
      },
      220
    );

    this.spritePool = new ObjectPool<SpriteFxItem>(
      () => {
        const sprite = new Sprite(this.vfx.haloRing);
        sprite.anchor.set(0.5);
        sprite.visible = false;
        return {
          sprite,
          layer: this.worldVfxLayer,
          vx: 0,
          vy: 0,
          spin: 0,
          startScaleX: 1,
          startScaleY: 1,
          endScaleX: 1,
          endScaleY: 1,
          startAlpha: 1,
          life: 0,
          maxLife: 1,
        };
      },
      (item) => {
        item.sprite.visible = false;
        item.sprite.removeFromParent();
        item.sprite.tint = 0xffffff;
        item.sprite.rotation = 0;
        item.sprite.blendMode = 'add';
      },
      96
    );

    this.ropePool = new ObjectPool<RopeItem>(
      () => {
        const points = Array.from({ length: 14 }, () => new Point(0, 0));
        const rope = new MeshRope({
          texture: this.vfx.ribbonTrail,
          points,
          textureScale: 0,
        });
        rope.blendMode = 'add';
        rope.visible = false;
        return {
          rope,
          points,
          life: 0,
          maxLife: 1,
          startAlpha: 1,
        };
      },
      (item) => {
        item.rope.visible = false;
        item.rope.removeFromParent();
        item.rope.alpha = 0;
      },
      10
    );

    this.textPool = new ObjectPool<FloatingTextItem>(
      () => {
        const label = new BitmapText({
          text: '0',
          style: { fontFamily: 'CombatDamageFont', fontSize: 30 },
        });
        label.anchor.set(0.5);
        label.visible = false;
        return {
          label,
          vx: 0,
          vy: 0,
          gravity: 540,
          baseScale: 1,
          life: 0,
          maxLife: 0.7,
        };
      },
      (item) => {
        item.label.visible = false;
        item.label.removeFromParent();
        item.label.tint = 0xffffff;
      },
      80
    );
  }

  get activeCount(): number {
    return (
      this.activeAdd.length +
      this.activeNorm.length +
      this.activeSprites.length +
      this.activeRopes.length +
      this.activeTexts.length
    );
  }

  get totalPoolCount(): number {
    return (
      this.addPool.totalAllocated +
      this.normPool.totalAllocated +
      this.spritePool.totalAllocated +
      this.ropePool.totalAllocated +
      this.textPool.totalAllocated
    );
  }

  clearAll(): void {
    while (this.activeAdd.length > 0) {
      const it = this.activeAdd.pop()!;
      this.additiveContainer.removeParticle(it.particle);
      this.addPool.release(it);
    }
    while (this.activeNorm.length > 0) {
      const it = this.activeNorm.pop()!;
      this.normalContainer.removeParticle(it.particle);
      this.normPool.release(it);
    }
    while (this.activeSprites.length > 0) {
      this.spritePool.release(this.activeSprites.pop()!);
    }
    while (this.activeRopes.length > 0) {
      this.ropePool.release(this.activeRopes.pop()!);
    }
    while (this.activeTexts.length > 0) {
      this.textPool.release(this.activeTexts.pop()!);
    }
  }

  spawnAdditiveParticle(opts: {
    texture: Texture;
    x: number;
    y: number;
    vx?: number;
    vy?: number;
    ax?: number;
    ay?: number;
    drag?: number;
    spin?: number;
    rotation?: number;
    startScale?: number;
    endScale?: number;
    tint?: number;
    alpha?: number;
    life?: number;
    vortexCx?: number;
    vortexCy?: number;
    vortexPull?: number;
  }): void {
    const it = this.addPool.acquire();
    const p = it.particle;
    p.texture = opts.texture;
    p.x = opts.x;
    p.y = opts.y;
    p.rotation = opts.rotation ?? Math.random() * Math.PI * 2;
    p.tint = opts.tint ?? 0x67e8f9;
    it.startScale = opts.startScale ?? 0.45;
    it.endScale = opts.endScale ?? 0.04;
    it.startAlpha = opts.alpha ?? 0.95;
    p.scaleX = it.startScale;
    p.scaleY = it.startScale;
    p.alpha = it.startAlpha;

    it.vx = opts.vx ?? 0;
    it.vy = opts.vy ?? 0;
    it.ax = opts.ax ?? 0;
    it.ay = opts.ay ?? 0;
    it.drag = opts.drag ?? 0.92;
    it.spin = opts.spin ?? 0;
    it.maxLife = opts.life ?? 0.45;
    it.life = it.maxLife;
    it.vortexCx = opts.vortexCx ?? 0;
    it.vortexCy = opts.vortexCy ?? 0;
    it.vortexPull = opts.vortexPull ?? 0;

    this.additiveContainer.addParticle(p);
    this.activeAdd.push(it);
  }

  spawnNormalParticle(opts: {
    texture: Texture;
    x: number;
    y: number;
    vx?: number;
    vy?: number;
    ax?: number;
    ay?: number;
    drag?: number;
    spin?: number;
    startScale?: number;
    endScale?: number;
    tint?: number;
    alpha?: number;
    life?: number;
  }): void {
    const it = this.normPool.acquire();
    const p = it.particle;
    p.texture = opts.texture;
    p.x = opts.x;
    p.y = opts.y;
    p.rotation = Math.random() * Math.PI * 2;
    p.tint = opts.tint ?? 0xfbcfe8;
    it.startScale = opts.startScale ?? 0.25;
    it.endScale = opts.endScale ?? 0.06;
    it.startAlpha = opts.alpha ?? 0.85;
    p.scaleX = it.startScale;
    p.scaleY = it.startScale;
    p.alpha = it.startAlpha;

    it.vx = opts.vx ?? 0;
    it.vy = opts.vy ?? 0;
    it.ax = opts.ax ?? 0;
    it.ay = opts.ay ?? 0;
    it.drag = opts.drag ?? 0.96;
    it.spin = opts.spin ?? 3;
    it.maxLife = opts.life ?? 1.2;
    it.life = it.maxLife;
    it.vortexPull = 0;

    this.normalContainer.addParticle(p);
    this.activeNorm.push(it);
  }

  spawnSparkBurst(
    x: number,
    y: number,
    count: number,
    tint = 0x67e8f9,
    speed = 260,
    scale = 0.42
  ): void {
    for (let i = 0; i < count; i++) {
      const ang = Math.random() * Math.PI * 2;
      const spd = speed * (0.35 + Math.random() * 0.85);
      const useStar = i % 3 === 0;
      this.spawnAdditiveParticle({
        texture: useStar ? this.vfx.starSpark : this.vfx.glowOrb,
        x,
        y,
        vx: Math.cos(ang) * spd,
        vy: Math.sin(ang) * spd * 0.72 - 40 * Math.random(),
        ay: 140,
        drag: 0.9,
        spin: useStar ? 8 : 0,
        startScale: scale * (0.6 + Math.random() * 0.6),
        endScale: 0.02,
        tint,
        alpha: 0.95,
        life: 0.24 + Math.random() * 0.24,
      });
    }
  }

  spawnGroundRing(
    x: number,
    y: number,
    tint: number,
    startScale: number,
    endScale: number,
    life = 0.36,
    spin = 2.5
  ): void {
    const item = this.spritePool.acquire();
    const s = item.sprite;
    s.texture = this.vfx.haloRing;
    s.anchor.set(0.5);
    s.blendMode = 'add';
    s.tint = tint;
    s.position.set(x, y);
    s.rotation = Math.random() * Math.PI * 2;
    s.visible = true;
    item.layer = this.groundVfxLayer;
    this.groundVfxLayer.addChild(s);

    item.vx = 0;
    item.vy = 0;
    item.spin = spin;
    item.startScaleX = startScale;
    item.startScaleY = startScale * 0.56;
    item.endScaleX = endScale;
    item.endScaleY = endScale * 0.56;
    item.startAlpha = 0.92;
    item.life = life;
    item.maxLife = life;
    s.scale.set(item.startScaleX, item.startScaleY);
    s.alpha = item.startAlpha;
    this.activeSprites.push(item);
  }

  spawnSpiralVortex(
    x: number,
    y: number,
    tint: number,
    startScale: number,
    endScale: number,
    life = 0.6,
    spin = 12,
    flatten25D = true
  ): void {
    const item = this.spritePool.acquire();
    const s = item.sprite;
    s.texture = this.vfx.spiralArc;
    s.anchor.set(0.5);
    s.blendMode = 'add';
    s.tint = tint;
    s.position.set(x, y);
    s.rotation = Math.random() * Math.PI * 2;
    s.visible = true;
    item.layer = flatten25D ? this.groundVfxLayer : this.worldVfxLayer;
    item.layer.addChild(s);

    item.vx = 0;
    item.vy = 0;
    item.spin = spin;
    item.startScaleX = startScale;
    item.startScaleY = flatten25D ? startScale * 0.58 : startScale;
    item.endScaleX = endScale;
    item.endScaleY = flatten25D ? endScale * 0.58 : endScale;
    item.startAlpha = 0.95;
    item.life = life;
    item.maxLife = life;
    s.scale.set(item.startScaleX, item.startScaleY);
    s.alpha = item.startAlpha;
    this.activeSprites.push(item);
  }

  spawnSkyPillar(
    x: number,
    y: number,
    tint: number,
    widthScale: number,
    heightScale: number,
    life = 0.65
  ): void {
    const item = this.spritePool.acquire();
    const s = item.sprite;
    s.texture = this.vfx.lightPillar;
    s.anchor.set(0.5, 0.98);
    s.blendMode = 'add';
    s.tint = tint;
    s.position.set(x, y);
    s.rotation = 0;
    s.visible = true;
    item.layer = this.worldVfxLayer;
    this.worldVfxLayer.addChild(s);

    item.vx = 0;
    item.vy = 0;
    item.spin = 0;
    item.startScaleX = widthScale;
    item.startScaleY = heightScale;
    item.endScaleX = widthScale * 0.15;
    item.endScaleY = heightScale * 1.15;
    item.startAlpha = 0.98;
    item.life = life;
    item.maxLife = life;
    s.scale.set(item.startScaleX, item.startScaleY);
    s.alpha = item.startAlpha;
    this.activeSprites.push(item);
  }

  spawnAfterimage(
    texture: Texture,
    x: number,
    y: number,
    scaleX: number,
    scaleY: number,
    anchorX: number,
    anchorY: number,
    tint = 0x67e8f9,
    life = 0.24,
    startAlpha = 0.68,
    rotation = 0
  ): void {
    const item = this.spritePool.acquire();
    const s = item.sprite;
    s.texture = texture;
    s.anchor.set(anchorX, anchorY);
    s.blendMode = 'add';
    s.tint = tint;
    s.position.set(x, y);
    s.rotation = rotation;
    s.visible = true;
    item.layer = this.worldVfxLayer;
    this.worldVfxLayer.addChild(s);

    item.vx = 0;
    item.vy = 0;
    item.spin = 0;
    item.startScaleX = scaleX;
    item.startScaleY = scaleY;
    item.endScaleX = scaleX * 1.05;
    item.endScaleY = scaleY * 1.05;
    item.startAlpha = startAlpha;
    item.life = life;
    item.maxLife = life;
    s.scale.set(scaleX, scaleY);
    s.alpha = startAlpha;
    this.activeSprites.push(item);
  }

  spawnCrescentWave(
    x: number,
    y: number,
    angle: number,
    tint = 0x67e8f9,
    startScale = 0.55,
    endScale = 0.85,
    vx = 0,
    vy = 0,
    life = 0.2,
    spin = 0
  ): void {
    const item = this.spritePool.acquire();
    const s = item.sprite;
    s.texture = this.vfx.crescentWave;
    s.anchor.set(0.5);
    s.blendMode = 'add';
    s.tint = tint;
    s.position.set(x, y);
    s.rotation = angle;
    s.visible = true;
    item.layer = this.worldVfxLayer;
    this.worldVfxLayer.addChild(s);

    item.vx = vx;
    item.vy = vy;
    item.spin = spin;
    item.startScaleX = startScale;
    item.startScaleY = startScale;
    item.endScaleX = endScale;
    item.endScaleY = endScale;
    item.startAlpha = 0.96;
    item.life = life;
    item.maxLife = life;
    s.scale.set(startScale);
    s.alpha = item.startAlpha;
    this.activeSprites.push(item);
  }

  spawnRopeTrail(coords: Array<{ x: number; y: number }>, tint = 0x67e8f9, life = 0.22): void {
    if (coords.length < 2) return;
    const item = this.ropePool.acquire();
    const n = item.points.length;
    for (let i = 0; i < n; i++) {
      const t = i / (n - 1);
      const srcIdx = Math.min(coords.length - 1, Math.floor(t * (coords.length - 1)));
      const nextIdx = Math.min(coords.length - 1, srcIdx + 1);
      const localT = t * (coords.length - 1) - srcIdx;
      const px = coords[srcIdx].x + (coords[nextIdx].x - coords[srcIdx].x) * localT;
      const py = coords[srcIdx].y + (coords[nextIdx].y - coords[srcIdx].y) * localT;
      item.points[i].set(px, py);
    }
    item.rope.tint = tint;
    item.rope.alpha = 0.92;
    item.rope.visible = true;
    item.startAlpha = 0.92;
    item.life = life;
    item.maxLife = life;
    this.worldVfxLayer.addChild(item.rope);
    this.activeRopes.push(item);
  }

  spawnDamageText(
    x: number,
    y: number,
    text: string,
    tint = 0xffffff,
    scaleBoost = 1
  ): void {
    const item = this.textPool.acquire();
    const lbl = item.label;
    lbl.text = text;
    lbl.tint = tint;
    lbl.position.set(x + (Math.random() - 0.5) * 26, y - 16);
    lbl.alpha = 1;
    lbl.visible = true;
    item.baseScale = 0.72 * scaleBoost;
    lbl.scale.set(item.baseScale * 1.55);

    item.vx = (Math.random() - 0.5) * 95;
    item.vy = -195 - Math.random() * 55;
    item.gravity = 560;
    item.maxLife = 0.72;
    item.life = item.maxLife;
    this.textLayer.addChild(lbl);
    this.activeTexts.push(item);
  }

  spawnLevelUpPillar(x: number, y: number): void {
    this.spawnSkyPillar(x, y, 0xfde047, 1.35, 2.2, 0.95);
    this.spawnSkyPillar(x, y, 0xffffff, 0.65, 2.4, 0.75);
    this.spawnGroundRing(x, y, 0xfacc15, 0.4, 2.4, 0.7, 3.5);
    this.spawnSparkBurst(x, y - 28, 36, 0xfde047, 240, 0.52);
    this.spawnDamageText(x, y - 72, 'Lv UP! ★', 0xfde047, 1.35);
  }

  /** Always driven by unfrozen rawDt so particles & floats never stutter during Hitstop. */
  update(rawDt: number): void {
    // 1. Additive ParticleContainer pool
    for (let i = this.activeAdd.length - 1; i >= 0; i--) {
      const it = this.activeAdd[i];
      it.life -= rawDt;
      if (it.life <= 0) {
        this.additiveContainer.removeParticle(it.particle);
        this.addPool.release(it);
        this.activeAdd[i] = this.activeAdd[this.activeAdd.length - 1];
        this.activeAdd.pop();
        continue;
      }

      const p = it.particle;
      if (it.vortexPull !== 0) {
        const dx = it.vortexCx - p.x;
        const dy = it.vortexCy - p.y;
        const dist = Math.hypot(dx, dy) + 1;
        // Tangential swirl + inward pull
        const nx = dx / dist;
        const ny = dy / dist;
        p.x += (-ny * it.vortexPull * 1.6 + nx * it.vortexPull) * rawDt;
        p.y += (nx * it.vortexPull * 1.6 + ny * it.vortexPull * 0.72) * rawDt;
      } else {
        const dragPow = Math.pow(it.drag, rawDt * 60);
        it.vx = it.vx * dragPow + it.ax * rawDt;
        it.vy = it.vy * dragPow + it.ay * rawDt;
        p.x += it.vx * rawDt;
        p.y += it.vy * rawDt;
      }
      p.rotation += it.spin * rawDt;

      const t = 1 - it.life / it.maxLife;
      const s = it.startScale + (it.endScale - it.startScale) * t;
      p.scaleX = s;
      p.scaleY = s;
      p.alpha = it.startAlpha * (1 - t * t);
    }

    // 2. Normal ParticleContainer pool
    for (let i = this.activeNorm.length - 1; i >= 0; i--) {
      const it = this.activeNorm[i];
      it.life -= rawDt;
      if (it.life <= 0) {
        this.normalContainer.removeParticle(it.particle);
        this.normPool.release(it);
        this.activeNorm[i] = this.activeNorm[this.activeNorm.length - 1];
        this.activeNorm.pop();
        continue;
      }
      const p = it.particle;
      const dragPow = Math.pow(it.drag, rawDt * 60);
      it.vx = it.vx * dragPow + it.ax * rawDt;
      it.vy = it.vy * dragPow + it.ay * rawDt;
      p.x += it.vx * rawDt;
      p.y += it.vy * rawDt;
      p.rotation += it.spin * rawDt;
      const t = 1 - it.life / it.maxLife;
      const s = it.startScale + (it.endScale - it.startScale) * t;
      p.scaleX = s;
      p.scaleY = s;
      p.alpha = it.startAlpha * (1 - t);
    }

    // 3. Pooled Sprite VFX (rings, vortices, pillars, afterimages)
    for (let i = this.activeSprites.length - 1; i >= 0; i--) {
      const it = this.activeSprites[i];
      it.life -= rawDt;
      if (it.life <= 0) {
        this.spritePool.release(it);
        this.activeSprites[i] = this.activeSprites[this.activeSprites.length - 1];
        this.activeSprites.pop();
        continue;
      }
      const t = 1 - it.life / it.maxLife;
      const easeOut = 1 - (1 - t) * (1 - t);
      it.sprite.x += it.vx * rawDt;
      it.sprite.y += it.vy * rawDt;
      it.sprite.rotation += it.spin * rawDt;
      it.sprite.scale.set(
        it.startScaleX + (it.endScaleX - it.startScaleX) * easeOut,
        it.startScaleY + (it.endScaleY - it.startScaleY) * easeOut
      );
      it.sprite.alpha = it.startAlpha * (1 - t * t);
    }

    // 4. Pooled MeshRope Trails
    for (let i = this.activeRopes.length - 1; i >= 0; i--) {
      const it = this.activeRopes[i];
      it.life -= rawDt;
      if (it.life <= 0) {
        this.ropePool.release(it);
        this.activeRopes[i] = this.activeRopes[this.activeRopes.length - 1];
        this.activeRopes.pop();
        continue;
      }
      const t = 1 - it.life / it.maxLife;
      it.rope.alpha = it.startAlpha * (1 - t);
    }

    // 5. Pooled BitmapText Damage Numbers
    for (let i = this.activeTexts.length - 1; i >= 0; i--) {
      const it = this.activeTexts[i];
      it.life -= rawDt;
      if (it.life <= 0) {
        this.textPool.release(it);
        this.activeTexts[i] = this.activeTexts[this.activeTexts.length - 1];
        this.activeTexts.pop();
        continue;
      }
      const t = 1 - it.life / it.maxLife;
      it.vy += it.gravity * rawDt;
      it.label.x += it.vx * rawDt;
      it.label.y += it.vy * rawDt;
      // Elastic overshoot pop-in on first 20% of life
      const pop = t < 0.2 ? 1.55 - (t / 0.2) * 0.55 : 1 - Math.max(0, t - 0.65) * 0.6;
      it.label.scale.set(it.baseScale * pop);
      it.label.alpha = t > 0.68 ? Math.max(0, (1 - t) / 0.32) : 1;
    }
  }
}
