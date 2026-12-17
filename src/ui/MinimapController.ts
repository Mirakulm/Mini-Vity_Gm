import { ELEMENT_META, ZONE_ORDER, type HudStateSnapshot, type ZoneId } from '../types';
import { ZONE_CONFIGS } from '../world/ZoneConfigs';

const MAP_SPAN = 35.0; // World [-35..+35] mapped to radar

export class MinimapController {
  private readonly ctx: CanvasRenderingContext2D;
  private pulse = 0;

  constructor(
    private readonly cardEl: HTMLElement,
    private readonly zoneLabelEl: HTMLElement,
    private readonly canvas: HTMLCanvasElement,
    private readonly modalEl: HTMLElement,
    private readonly listEl: HTMLElement,
    private readonly closeBtn: HTMLButtonElement,
    private readonly onTeleport: (zoneId: ZoneId) => void,
  ) {
    const context = canvas.getContext('2d');
    if (!context) throw new Error('Unable to create 2D context for minimap');
    this.ctx = context;

    this.cardEl.addEventListener('click', () => {
      this.openTeleportModal();
    });

    this.closeBtn.addEventListener('click', () => {
      this.closeTeleportModal();
    });

    this.modalEl.addEventListener('click', (e) => {
      if (e.target === this.modalEl) {
        this.closeTeleportModal();
      }
    });
  }

  public isOpen(): boolean {
    return !this.modalEl.classList.contains('is-hidden');
  }

  public openTeleportModal(currentZone?: ZoneId): void {
    this.renderZoneCards(currentZone);
    this.modalEl.classList.remove('is-hidden');
    this.modalEl.setAttribute('aria-hidden', 'false');
  }

  public closeTeleportModal(): void {
    this.modalEl.classList.add('is-hidden');
    this.modalEl.setAttribute('aria-hidden', 'true');
  }

  private renderZoneCards(activeZone?: ZoneId): void {
    this.listEl.innerHTML = '';
    for (const zid of ZONE_ORDER) {
      const cfg = ZONE_CONFIGS[zid];
      const elem = ELEMENT_META[cfg.themeElement];
      const isCurrent = zid === activeZone;

      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = `tp-zone-card${isCurrent ? ' is-current' : ''}`;
      btn.dataset.zone = zid;
      btn.innerHTML = `
        <div class="tp-zone-top">
          <span class="tp-elem-tag" style="background:${elem.stroke};color:${elem.color}">${elem.label}境</span>
          <span class="tp-zone-name">${cfg.name}</span>
          <span class="tp-zone-lv">${isCurrent ? '目前所在' : cfg.badgeText}</span>
        </div>
        <div class="tp-zone-sub">${cfg.subtitle}</div>
      `;
      btn.addEventListener('click', () => {
        this.closeTeleportModal();
        if (!isCurrent) {
          this.onTeleport(zid);
        }
      });
      this.listEl.appendChild(btn);
    }
  }

  public render(snap: HudStateSnapshot): void {
    this.pulse += 0.14;
    this.zoneLabelEl.textContent = snap.zoneName;

    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const cssW = this.canvas.clientWidth || 108;
    const cssH = this.canvas.clientHeight || 96;
    const targetW = Math.round(cssW * dpr);
    const targetH = Math.round(cssH * dpr);
    if (this.canvas.width !== targetW || this.canvas.height !== targetH) {
      this.canvas.width = targetW;
      this.canvas.height = targetH;
    }

    const ctx = this.ctx;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, cssW, cssH);

    const cfg = ZONE_CONFIGS[snap.zoneId];
    const toX = (wx: number) => ((wx + MAP_SPAN) / (MAP_SPAN * 2)) * (cssW - 12) + 6;
    const toY = (wz: number) => ((wz + MAP_SPAN) / (MAP_SPAN * 2)) * (cssH - 12) + 6;

    // 1. Zone terrain backdrop
    ctx.fillStyle = cfg.minimapBg.land;
    ctx.beginPath();
    ctx.roundRect(1, 1, cssW - 2, cssH - 2, 10);
    ctx.fill();

    // 2. Stylised Waterway / Lagoons / Lava Fissures silhouette
    ctx.fillStyle = cfg.minimapBg.water;
    const ry = toY(17.2);
    ctx.fillRect(3, ry - 5, cssW - 6, 10);
    if (snap.zoneId === 'emerald_lake') {
      ctx.beginPath();
      ctx.arc(toX(-11.8), toY(-3.2), 11, 0, Math.PI * 2);
      ctx.arc(toX(13.8), toY(1.8), 10, 0, Math.PI * 2);
      ctx.fill();
    } else if (snap.zoneId === 'flame_canyon') {
      ctx.beginPath();
      ctx.ellipse(toX(-15.2), toY(-3.5), 5, 11, 0, 0, Math.PI * 2);
      ctx.ellipse(toX(15.6), toY(-6.5), 5, 11, 0, 0, Math.PI * 2);
      ctx.fill();
    }

    // 3. Central Stone Path, Plaza & North Sanctuary
    ctx.strokeStyle = cfg.minimapBg.road;
    ctx.lineWidth = 4.5;
    ctx.beginPath();
    ctx.moveTo(toX(-2), toY(28));
    ctx.lineTo(toX(2.4), toY(-1.5));
    ctx.lineTo(toX(-1.5), toY(-27.5));
    ctx.stroke();

    ctx.fillStyle = cfg.minimapBg.road;
    ctx.beginPath();
    ctx.arc(toX(2.45), toY(-1.5), snap.zoneId === 'thunder_altar' ? 10 : 7, 0, Math.PI * 2);
    ctx.arc(toX(-1.5), toY(-27.5), 7, 0, Math.PI * 2);
    ctx.fill();

    // 4. Markers: Portals, Shrines, Unopened Chests, Elites, Boss
    for (const m of snap.minimapMarkers) {
      const mx = toX(m.x);
      const my = toY(m.z);

      if (m.kind === 'portal') {
        ctx.strokeStyle = '#38bdf8';
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.arc(mx, my, 4.2 + Math.sin(this.pulse) * 0.7, 0, Math.PI * 2);
        ctx.stroke();
        ctx.fillStyle = '#e0f2fe';
        ctx.beginPath();
        ctx.arc(mx, my, 2.0, 0, Math.PI * 2);
        ctx.fill();
      } else if (m.kind === 'chest') {
        ctx.save();
        ctx.translate(mx, my);
        ctx.rotate(Math.PI / 4);
        ctx.fillStyle = '#fde047';
        ctx.strokeStyle = '#78350f';
        ctx.lineWidth = 1.2;
        ctx.fillRect(-3.2, -3.2, 6.4, 6.4);
        ctx.strokeRect(-3.2, -3.2, 6.4, 6.4);
        ctx.restore();
      } else if (m.kind === 'shrine') {
        ctx.fillStyle = '#4ade80';
        ctx.strokeStyle = '#064e3b';
        ctx.lineWidth = 1.2;
        ctx.beginPath();
        ctx.arc(mx, my, 3.4, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
      } else if (m.kind === 'elite') {
        ctx.fillStyle = '#fb923c';
        ctx.strokeStyle = '#ffffff';
        ctx.lineWidth = 1.3;
        ctx.beginPath();
        ctx.arc(mx, my, 4.0, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
      } else if (m.kind === 'boss') {
        const r = 5.4 + Math.sin(this.pulse * 1.3) * 0.8;
        ctx.fillStyle = '#f43f5e';
        ctx.strokeStyle = '#fde047';
        ctx.lineWidth = 1.8;
        ctx.beginPath();
        ctx.arc(mx, my, r, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
      }
    }

    // 5. Hero Directional Arrow
    const hx = toX(snap.heroPos.x);
    const hy = toY(snap.heroPos.z);
    const ang = Math.atan2(snap.heroPos.dirZ, snap.heroPos.dirX);
    ctx.save();
    ctx.translate(hx, hy);
    ctx.rotate(ang);
    ctx.fillStyle = '#ffffff';
    ctx.strokeStyle = '#0284c7';
    ctx.lineWidth = 1.8;
    ctx.beginPath();
    ctx.moveTo(5.8, 0);
    ctx.lineTo(-4.2, -3.8);
    ctx.lineTo(-2.4, 0);
    ctx.lineTo(-4.2, 3.8);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    ctx.restore();
  }
}
