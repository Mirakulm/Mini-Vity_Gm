import * as THREE from 'three';
import { ELEMENT_META, type ElementType } from '../types';

interface FloatingText {
  active: boolean;
  wx: number;
  wy: number;
  wz: number;
  vy: number;
  vx: number;
  text: string;
  color: string;
  stroke: string;
  scale: number;
  age: number;
  duration: number;
}

export interface OverheadBar {
  wx: number;
  wy: number;
  wz: number;
  ratio: number;
  widthPx: number;
  fillColor: string;
  element?: ElementType;
  badgeLabel?: string;
  badgeColor?: string;
  badgeStroke?: string;
  roHeaderTag?: string; // e.g. `[風1/小] 蜂兵` or `👑 [聖4/中] 天使波利`
  isElite?: boolean;
}

export interface WorldPromptTag {
  wx: number;
  wy: number;
  wz: number;
  text: string;
  bgColor: string;
  borderColor: string;
  textColor: string;
}

const _projVec = new THREE.Vector3();

export class CombatOverlay2D {
  private readonly ctx: CanvasRenderingContext2D;
  private readonly pool: FloatingText[] = [];
  private width = 1280;
  private height = 720;

  constructor(private readonly canvas: HTMLCanvasElement, poolSize = 128) {
    const context = canvas.getContext('2d');
    if (!context) throw new Error('Unable to obtain 2D context for combat overlay');
    this.ctx = context;

    for (let i = 0; i < poolSize; i++) {
      this.pool.push({
        active: false,
        wx: 0,
        wy: 0,
        wz: 0,
        vy: 0,
        vx: 0,
        text: '',
        color: '#ffffff',
        stroke: '#35273d',
        scale: 1,
        age: 0,
        duration: 0.65,
      });
    }
  }

  public resize(width: number, height: number): void {
    this.width = Math.max(1, width);
    this.height = Math.max(1, height);
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    this.canvas.width = Math.round(this.width * dpr);
    this.canvas.height = Math.round(this.height * dpr);
    this.ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  }

  public spawnDamage(
    wx: number,
    wy: number,
    wz: number,
    amount: number,
    options: {
      crit?: boolean;
      heal?: boolean;
      label?: string;
      color?: string;
      element?: ElementType;
      counter?: boolean;
      resist?: boolean;
    } = {},
  ): void {
    let slot = this.pool.find((p) => !p.active);
    if (!slot) {
      slot = this.pool[0];
    }
    slot.active = true;
    slot.wx = wx + (Math.random() - 0.5) * 0.55;
    slot.wy = wy + (options.counter ? 0.35 : 0.15);
    slot.wz = wz + (Math.random() - 0.5) * 0.55;
    slot.vx = (Math.random() - 0.5) * 1.5;
    slot.vy = options.counter ? 4.6 : options.crit ? 4.2 : 3.2;
    slot.age = 0;
    slot.duration = options.label ? 1.1 : options.counter ? 0.88 : options.crit ? 0.78 : 0.62;
    slot.scale = options.label ? 1.24 : options.counter ? 1.44 : options.crit ? 1.32 : options.resist ? 0.92 : 1.0;

    if (options.label) {
      slot.text = options.label;
      slot.color = options.color ?? '#fde047';
      slot.stroke = '#35273d';
    } else if (options.heal) {
      slot.text = `+${Math.round(amount)}`;
      slot.color = '#4ade80';
      slot.stroke = '#14532d';
    } else if (options.counter && options.element) {
      const meta = ELEMENT_META[options.element];
      slot.text = `${meta.label}剋 ${Math.round(amount)}!`;
      slot.color = meta.color;
      slot.stroke = meta.stroke;
    } else if (options.resist) {
      slot.text = `抵抗 ${Math.round(amount)}`;
      slot.color = '#cbd5e1';
      slot.stroke = '#1e293b';
    } else if (options.crit) {
      const meta = options.element ? ELEMENT_META[options.element] : null;
      slot.text = `${Math.round(amount)}!`;
      slot.color = meta ? meta.color : '#fde047';
      slot.stroke = meta ? meta.stroke : '#9f1239';
    } else {
      const meta = options.element ? ELEMENT_META[options.element] : null;
      slot.text = `${Math.round(amount)}`;
      slot.color = options.color ?? (meta ? '#f8fafc' : '#ffffff');
      slot.stroke = meta ? meta.stroke : '#35273d';
    }
  }

  public updateAndRender(
    dt: number,
    camera: THREE.Camera,
    bars: OverheadBar[],
    tags: WorldPromptTag[] = [],
  ): void {
    const ctx = this.ctx;
    ctx.clearRect(0, 0, this.width, this.height);

    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.lineJoin = 'round';

    // 0. Render 3D World Landmark Tags (Warp Portals, Golden Chests, Blessing Shrines)
    for (let i = 0; i < tags.length; i++) {
      const tag = tags[i];
      _projVec.set(tag.wx, tag.wy, tag.wz).project(camera);
      if (_projVec.z < -1 || _projVec.z > 1) continue;
      const sx = (_projVec.x * 0.5 + 0.5) * this.width;
      const sy = (-_projVec.y * 0.5 + 0.5) * this.height;
      if (sx < -80 || sx > this.width + 80 || sy < -40 || sy > this.height + 40) continue;

      ctx.font = '800 11px "PingFang TC", "Microsoft JhengHei", system-ui, sans-serif';
      const padX = 8;
      const tw = ctx.measureText(tag.text).width + padX * 2;
      const th = 20;
      ctx.fillStyle = tag.bgColor;
      ctx.strokeStyle = tag.borderColor;
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.roundRect(sx - tw * 0.5, sy - th * 0.5, tw, th, 999);
      ctx.fill();
      ctx.stroke();

      ctx.fillStyle = tag.textColor;
      ctx.fillText(tag.text, sx, sy + 0.5);
    }

    // 1. Render RO monster overhead `[屬性/體型]` tag + HP bar + RO element pill
    for (let i = 0; i < bars.length; i++) {
      const b = bars[i];
      _projVec.set(b.wx, b.wy, b.wz).project(camera);
      if (_projVec.z < -1 || _projVec.z > 1) continue;
      const sx = (_projVec.x * 0.5 + 0.5) * this.width;
      const sy = (-_projVec.y * 0.5 + 0.5) * this.height;
      if (sx < -90 || sx > this.width + 90 || sy < -50 || sy > this.height + 50) continue;

      const w = b.widthPx;
      const h = b.isElite ? 7 : 6;
      const bLabel = b.badgeLabel ?? (b.element ? ELEMENT_META[b.element].label : '');
      const bColor = b.badgeColor ?? (b.element ? ELEMENT_META[b.element].color : '#e2e8f0');
      const bStroke = b.badgeStroke ?? (b.element ? ELEMENT_META[b.element].stroke : '#1e293b');
      const badgeW = bLabel ? 18 : 0;
      const totalW = w + badgeW;
      const x = sx - totalW * 0.5 + badgeW;
      const y = sy - h * 0.5;

      if (b.roHeaderTag) {
        ctx.font = `${b.isElite ? 900 : 800} ${b.isElite ? '10.5px' : '9.5px'} "PingFang TC", "Microsoft JhengHei", system-ui, sans-serif`;
        ctx.strokeStyle = b.isElite ? '#3b0764' : 'rgba(15, 23, 42, 0.92)';
        ctx.lineWidth = 3;
        ctx.strokeText(b.roHeaderTag, sx, y - 9);
        ctx.fillStyle = b.isElite ? '#fde047' : '#f8fafc';
        ctx.fillText(b.roHeaderTag, sx, y - 9);
      }

      ctx.fillStyle = b.isElite ? 'rgba(42, 18, 56, 0.88)' : 'rgba(24, 24, 42, 0.8)';
      ctx.beginPath();
      ctx.roundRect(x - 1.5, y - 1.5, w + 3, h + 3, 4);
      ctx.fill();

      ctx.fillStyle = b.fillColor;
      const fillW = Math.max(2, w * Math.max(0, Math.min(1, b.ratio)));
      ctx.beginPath();
      ctx.roundRect(x, y, fillW, h, 3);
      ctx.fill();

      if (bLabel) {
        const bx = x - badgeW * 0.5 - 2;
        ctx.fillStyle = bStroke;
        ctx.beginPath();
        ctx.roundRect(bx - 9, sy - 7, 18, 14, 7);
        ctx.fill();
        ctx.strokeStyle = b.isElite ? '#fde047' : bColor;
        ctx.lineWidth = 1.4;
        ctx.stroke();
        ctx.fillStyle = bColor;
        ctx.font = '900 8.5px "PingFang TC", "Microsoft JhengHei", system-ui, sans-serif';
        ctx.fillText(bLabel, bx, sy + 0.5);
      }
    }

    // 2. Render pooled bouncy floating RO damage, elemental counter/resist & drop numbers
    for (let i = 0; i < this.pool.length; i++) {
      const f = this.pool[i];
      if (!f.active) continue;
      f.age += dt;
      if (f.age >= f.duration) {
        f.active = false;
        continue;
      }

      f.wx += f.vx * dt;
      f.wy += f.vy * dt;
      f.vy -= 9.5 * dt;

      _projVec.set(f.wx, f.wy, f.wz).project(camera);
      if (_projVec.z < -1 || _projVec.z > 1) continue;
      const sx = (_projVec.x * 0.5 + 0.5) * this.width;
      const sy = (-_projVec.y * 0.5 + 0.5) * this.height;

      const t = f.age / f.duration;
      const pop = t < 0.16 ? 0.65 + (t / 0.16) * 0.65 : Math.max(0.85, 1.3 - (t - 0.16) * 0.45);
      const alpha = t > 0.7 ? Math.max(0, (1 - t) / 0.3) : 1;

      ctx.save();
      ctx.globalAlpha = alpha;
      ctx.translate(sx, sy);
      ctx.scale(f.scale * pop, f.scale * pop);
      ctx.font = '900 22px "PingFang TC", "Microsoft JhengHei", system-ui, sans-serif';
      ctx.lineWidth = 5;
      ctx.strokeStyle = f.stroke;
      ctx.strokeText(f.text, 0, 0);
      ctx.fillStyle = f.color;
      ctx.fillText(f.text, 0, 0);
      ctx.restore();
    }
  }
}
