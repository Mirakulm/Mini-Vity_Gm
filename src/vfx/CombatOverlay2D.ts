import * as THREE from 'three';
import { ELEMENT_META, type ElementType } from '../types';

interface FloatingText {
  active: boolean;
  wx: number;
  wy: number;
  wz: number;
  lane: number;
  burst: boolean;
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
  isAlly?: boolean;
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

export interface EdgeWaypoint {
  wx: number;
  wy: number;
  wz: number;
  label: string;
  color: string;
}

const _projVec = new THREE.Vector3();

export class CombatOverlay2D {
  private readonly ctx: CanvasRenderingContext2D;
  private readonly pool: FloatingText[] = [];
  private width = 1280;
  private height = 720;
  private flashColor = '#fde047';
  private flashAlpha = 0;
  private flashAge = 0;
  private flashDur = 0.25;
  private readonly log = typeof document !== 'undefined' ? document.getElementById('field-lines') : null;
  private lastNote = '';
  private lastTime = 0;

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
        lane: 0,
        burst: false,
        text: '',
        color: '#ffffff',
        stroke: '#35273d',
        scale: 1,
        age: 0,
        duration: 0.74,
      });
    }
  }

  public flashScreen(color: string, alpha = 0.36, duration = 0.32): void {
    this.flashColor = color;
    this.flashAlpha = Math.max(this.flashAlpha, alpha);
    this.flashAge = 0;
    this.flashDur = Math.max(0.08, duration);
  }

  public resize(width: number, height: number): void {
    this.width = Math.max(1, width);
    this.height = Math.max(1, height);
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    this.canvas.width = Math.round(this.width * dpr);
    this.canvas.height = Math.round(this.height * dpr);
    this.ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  }

  public clearLog(): void {
    this.log?.replaceChildren();
    this.lastNote = '';
  }

  public note(channel: string, message: string): void {
    const logEl = this.log ?? (typeof document !== 'undefined' ? document.getElementById('field-lines') : null);
    if (!logEl) return;
    const now = performance.now();
    if (channel === '系統' && this.lastNote === message && now - this.lastTime < 850) return;
    this.lastTime = now;
    this.lastNote = message;
    const row = document.createElement('div');
    const key = document.createElement('b');
    key.textContent = channel;
    row.dataset.kind = channel;
    row.append(key, document.createTextNode(message));
    logEl.append(row);
    if (logEl.childElementCount > 60) logEl.firstElementChild?.remove();
    if (logEl.parentElement?.classList.contains('expanded')) logEl.scrollTop = logEl.scrollHeight;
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
      channel?: string;
    } = {},
  ): void {
    if (options.label) {
      let ch = options.channel ?? '系統';
      if (!options.channel) {
        if (/圖鑑/.test(options.label)) ch = '圖鑑';
        else if (/掉落|寶箱|售出|卡片|🎒|💎|🃏|❤️|💙|⚡/.test(options.label)) ch = '獲得';
        else if (/Base Lv|Job Level|經驗|升級/.test(options.label)) ch = '經驗';
        else if (/極限閃避|空蟬|聖盾|狂暴|覺醒/.test(options.label)) ch = '極限';
      }
      this.note(ch, options.label.replace(/^[\p{Extended_Pictographic}\uFE0F\u200D\s]+/u, '').trim() || options.label);
    }
    if (amount <= 0 && options.label) return;
    // Stack nearby hits by lane so rapid multi-hit combos read cleanly like Gema 2.
    const slot =
      this.pool.find((p) => !p.active) ??
      this.pool.reduce((old, item) => (item.age > old.age ? item : old));
    for (const other of this.pool) {
      if (!other.active || other === slot || Math.hypot(other.wx - wx, other.wz - wz) > 1.35) continue;
      if (++other.lane > 3) other.active = false;
    }
    slot.active = true;
    slot.wx = wx;
    slot.wy = wy;
    slot.wz = wz;
    slot.lane = 0;
    slot.age = 0;
    slot.burst = !!(options.crit || options.counter);
    slot.duration = slot.burst ? 0.88 : 0.74;
    slot.scale = slot.burst ? 1.24 : options.resist ? 0.87 : 1;
    slot.text = options.heal ? `+${Math.max(0, Math.round(amount))}` : String(Math.max(0, Math.round(amount)));
    slot.color = options.heal
      ? '#70ff93'
      : slot.burst
        ? '#ffdf25'
        : options.resist
          ? '#cfdae3'
          : (options.color ?? '#fffef5');
    slot.stroke = options.heal ? '#14361f' : slot.burst ? '#582011' : '#291f29';
  }

  public updateAndRender(
    dt: number,
    camera: THREE.Camera,
    bars: OverheadBar[],
    tags: WorldPromptTag[] = [],
    edgeWaypoints: EdgeWaypoint[] = [],
  ): void {
    const ctx = this.ctx;
    ctx.clearRect(0, 0, this.width, this.height);

    // Subtle full-screen impact / Boss Phase-2 / Victory radial vignette flash
    if (this.flashAlpha > 0.005) {
      this.flashAge += dt;
      const ft = Math.min(1, this.flashAge / this.flashDur);
      const curA = this.flashAlpha * (1 - ft) * (1 - ft);
      if (ft >= 1 || curA <= 0.004) {
        this.flashAlpha = 0;
      } else {
        ctx.save();
        const grad = ctx.createRadialGradient(
          this.width * 0.5,
          this.height * 0.5,
          this.width * 0.14,
          this.width * 0.5,
          this.height * 0.5,
          this.width * 0.72,
        );
        grad.addColorStop(0, 'rgba(255,255,255,0)');
        grad.addColorStop(1, this.flashColor);
        ctx.globalAlpha = curA;
        ctx.fillStyle = grad;
        ctx.fillRect(0, 0, this.width, this.height);
        ctx.restore();
      }
    }

    // Off-screen directional quest/boss waypoint chevrons cleanly hugging screen edges
    const margin = 42;
    const cx = this.width * 0.5;
    const cy = this.height * 0.5;
    for (let i = 0; i < edgeWaypoints.length; i++) {
      const wp = edgeWaypoints[i];
      _projVec.set(wp.wx, wp.wy, wp.wz).project(camera);
      const behind = _projVec.z > 1;
      let nx = _projVec.x;
      let ny = -_projVec.y;
      if (behind) {
        nx = -nx;
        ny = -ny;
      }
      if (!behind && Math.abs(nx) < 0.88 && Math.abs(ny) < 0.84) continue;
      const ang = Math.atan2(ny, nx);
      const maxX = cx - margin;
      const maxY = cy - margin - 18;
      const ca = Math.cos(ang);
      const sa = Math.sin(ang);
      const tx = Math.abs(ca) > 0.001 ? maxX / Math.abs(ca) : 1e6;
      const ty = Math.abs(sa) > 0.001 ? maxY / Math.abs(sa) : 1e6;
      const scale = Math.min(tx, ty);
      const px = cx + ca * scale;
      const py = cy + sa * scale;

      ctx.save();
      ctx.translate(px, py);
      ctx.rotate(ang);
      ctx.fillStyle = wp.color;
      ctx.strokeStyle = 'rgba(15, 23, 42, 0.9)';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(11, 0);
      ctx.lineTo(-7, -7);
      ctx.lineTo(-3, 0);
      ctx.lineTo(-7, 7);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      ctx.restore();

      ctx.save();
      ctx.font = '800 9.5px "Noto Sans TC", "PingFang TC", system-ui, sans-serif';
      ctx.textAlign = 'center';
      ctx.strokeStyle = 'rgba(15, 23, 42, 0.92)';
      ctx.lineWidth = 3;
      const ly = py + (sa > 0 ? -13 : 14);
      ctx.strokeText(wp.label, px, ly);
      ctx.fillStyle = wp.color;
      ctx.fillText(wp.label, px, ly);
      ctx.restore();
    }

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

      ctx.font = '800 11px "Noto Sans TC", "PingFang TC", "Microsoft JhengHei", system-ui, sans-serif';
      const padX = 9;
      const tw = ctx.measureText(tag.text).width + padX * 2;
      const th = 22;
      ctx.fillStyle = tag.bgColor;
      ctx.strokeStyle = tag.borderColor;
      ctx.lineWidth = 1.6;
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
        ctx.font = `${b.isElite ? 900 : 800} ${b.isElite ? '10.5px' : '9.5px'} "Noto Sans TC", "PingFang TC", "Microsoft JhengHei", system-ui, sans-serif`;
        ctx.strokeStyle = b.isElite ? '#3b0764' : b.isAlly ? 'rgba(9, 28, 25, 0.94)' : 'rgba(15, 23, 42, 0.92)';
        ctx.lineWidth = 3;
        ctx.strokeText(b.roHeaderTag, sx, y - 9);
        ctx.fillStyle = b.isElite ? '#fde047' : b.isAlly ? '#bbf7d0' : '#f8fafc';
        ctx.fillText(b.roHeaderTag, sx, y - 9);
      }

      ctx.fillStyle = b.isElite ? 'rgba(42, 18, 56, 0.88)' : b.isAlly ? 'rgba(12, 34, 30, 0.88)' : 'rgba(18, 26, 36, 0.82)';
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
        ctx.font = '900 8.5px "Noto Sans TC", "PingFang TC", "Microsoft JhengHei", system-ui, sans-serif';
        ctx.fillText(bLabel, bx, sy + 0.5);
      }
    }

    // 2. Gema 2 clean screen-space lane-stacked digit rows + jagged red starburst crits
    const em = Math.max(16, Math.min(27, this.height * 0.037, this.width * 0.047));
    for (let i = 0; i < this.pool.length; i++) {
      const f = this.pool[i];
      if (!f.active) continue;
      f.age += dt;
      if (f.age >= f.duration) {
        f.active = false;
        continue;
      }
      _projVec.set(f.wx, f.wy, f.wz).project(camera);
      if (Math.abs(_projVec.z) > 1) continue;
      const t = f.age / f.duration;
      const x = (0.5 + _projVec.x * 0.5) * this.width;
      const y = (0.5 - _projVec.y * 0.5) * this.height;
      if (y < -em || y > this.height + em) continue;
      const rise = 1.18 * (1 - (1 - t) ** 3);
      const pop = 1 + 0.22 * Math.sin(Math.PI * Math.min(1, t / 0.24));
      const size = em * f.scale * pop;
      ctx.save();
      ctx.translate(Math.round(x), Math.round(Math.max(em, y - 16 - em * (0.63 + rise + f.lane * 1.14))));
      ctx.globalAlpha = Math.min(1, (1 - t) * 4) * (1 - f.lane * 0.13);
      ctx.font = `1000 ${size}px "Arial Black", "DejaVu Sans", "Noto Sans TC", sans-serif`;
      if (f.burst && t < 0.33) {
        const r = ctx.measureText(f.text).width * 0.55 + size * 0.72;
        ctx.fillStyle = `rgba(169,40,17,${0.89 * (1 - t / 0.33)})`;
        ctx.beginPath();
        for (let s = 0; s < 24; s++) {
          const a = (Math.PI * s) / 12;
          const k = s % 2 ? 0.55 : s % 3 ? 0.85 : 1.15;
          ctx.lineTo(Math.cos(a) * k * r, Math.sin(a) * k * size * 1.09);
        }
        ctx.closePath();
        ctx.fill();
      }
      ctx.lineWidth = size * 0.16;
      ctx.strokeStyle = f.stroke;
      ctx.strokeText(f.text, 0, 1);
      ctx.fillStyle = f.color;
      ctx.fillText(f.text, 0, 0);
      ctx.restore();
    }
  }
}
