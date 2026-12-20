import { getRoMobById, RO_ELEMENT_META, ZONE_RO_MOBS } from '../data/mob_db';
import type { ProgressionStore } from '../progression/ProgressionStore';
import { ELEMENT_META, type HudStateSnapshot, type ZoneId } from '../types';
import {
  BIOME_TEMPLATES,
  WORLD_MAP_ZONES,
  getZoneMeta,
  isZoneUnlockedInOfficialMode,
} from '../world/WorldMapRegistry';
import { ZONE_CONFIGS } from '../world/ZoneConfigs';
import { iconSvg, type UiIconName } from './icons';

const MAP_SPAN = 63.0; // World [-63..+63] inside 140m x 140m mapped onto square minimap radar

const BIOME_ICON: Record<string, UiIconName> = {
  prairie: 'wheat',
  forest: 'flower',
  desert: 'desert',
  water: 'water',
  volcano: 'volcano',
  snow: 'snow',
  cavern: 'bat',
  sanctum: 'thunder',
};

export class MinimapController {
  private readonly ctx: CanvasRenderingContext2D;
  private readonly modePillEl: HTMLElement | null;
  private pulse = 0;
  private currentZone: ZoneId = 'southwind';
  private selectedZone: ZoneId = 'southwind';
  private activeFilter = 'all';

  constructor(
    private readonly cardEl: HTMLElement,
    private readonly zoneLabelEl: HTMLElement,
    private readonly canvas: HTMLCanvasElement,
    private readonly modalEl: HTMLElement,
    private readonly listEl: HTMLElement,
    private readonly closeBtn: HTMLButtonElement,
    private readonly store: ProgressionStore,
    private readonly onTeleport: (zoneId: ZoneId) => void,
  ) {
    const context = canvas.getContext('2d');
    if (!context) throw new Error('Unable to create 2D context for minimap');
    this.ctx = context;
    this.modePillEl = document.getElementById('worldmap-mode-pill');

    this.cardEl.addEventListener('click', () => {
      this.openTeleportModal(this.currentZone);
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
    const active = currentZone ?? this.currentZone;
    this.currentZone = active;
    this.selectedZone = active;
    this.renderWorldMapModal();
    this.modalEl.classList.remove('is-hidden');
    this.modalEl.setAttribute('aria-hidden', 'false');
  }

  public closeTeleportModal(): void {
    this.modalEl.classList.add('is-hidden');
    this.modalEl.setAttribute('aria-hidden', 'true');
  }

  private renderWorldMapModal(): void {
    const testMode = this.store.state.testMode;
    const heroLv = this.store.state.level;
    const visited = this.store.state.visitedZones;

    if (this.modePillEl) {
      this.modePillEl.innerHTML = testMode
        ? `${iconSvg('flask', 'ui-ico-xs ui-ico-inline')}測試模式 · 全 42 區無限制傳送`
        : `${iconSvg('sword', 'ui-ico-xs ui-ico-inline')}探索模式 · 已探訪 ${visited.length}/42 區`;
    }

    const regions = Array.from(new Set(WORLD_MAP_ZONES.map((z) => z.regionTag)));
    const matchesFilter = (meta: (typeof WORLD_MAP_ZONES)[number]): boolean => {
      if (this.activeFilter === 'all') return true;
      if (this.activeFilter === 'mvp') return meta.dangerTier === 'mvp' || meta.dangerTier === 'dungeon';
      if (this.activeFilter === 'camp') return meta.safeCamp;
      return meta.regionTag === this.activeFilter;
    };

    const filterBtnsHtml = [
      `<button type="button" class="wm-filter-btn${this.activeFilter === 'all' ? ' is-active' : ''}" data-filter="all">全部大陸 (42)</button>`,
      `<button type="button" class="wm-filter-btn ui-ico-btn${this.activeFilter === 'camp' ? ' is-active' : ''}" data-filter="camp">${iconSvg('camp', 'ui-ico-xs')}安全營地</button>`,
      `<button type="button" class="wm-filter-btn wm-filter-danger ui-ico-btn${this.activeFilter === 'mvp' ? ' is-active' : ''}" data-filter="mvp">${iconSvg('crown', 'ui-ico-xs')}危險 / MVP</button>`,
      ...regions.map(
        (reg) =>
          `<button type="button" class="wm-filter-btn${this.activeFilter === reg ? ' is-active' : ''}" data-filter="${reg}">${reg}</button>`,
      ),
    ].join('');

    const tilesHtml = WORLD_MAP_ZONES.map((meta) => {
      const elem = ELEMENT_META[meta.themeElement];
      const biomeTpl = BIOME_TEMPLATES[meta.biome];
      const isCurrent = meta.id === this.currentZone;
      const isSelected = meta.id === this.selectedZone;
      const unlocked =
        testMode || isZoneUnlockedInOfficialMode(meta.id, heroLv, visited);
      const isVisited = visited.includes(meta.id);
      const match = matchesFilter(meta);
      const dangerCls =
        meta.dangerTier === 'mvp' ? ' is-mvp' : meta.dangerTier === 'dungeon' ? ' is-dungeon' : '';
      const dangerBadge =
        meta.dangerTier === 'mvp'
          ? '<span class="wm-danger-tag">MVP</span>'
          : meta.dangerTier === 'dungeon'
            ? '<span class="wm-danger-tag">險域</span>'
            : meta.safeCamp
              ? '<span class="wm-camp-tag">營地</span>'
              : '';

      return `
        <button
          type="button"
          class="wm-tile${isCurrent ? ' is-current' : ''}${isSelected ? ' is-selected' : ''}${unlocked ? '' : ' is-locked'}${match ? '' : ' is-dimmed'}${dangerCls}"
          style="grid-column:${meta.gridCol + 1};grid-row:${meta.gridRow + 1};--wm-elem:${elem.color};--wm-bg:${biomeTpl.minimapBg.land}"
          data-zone="${meta.id}"
        >
          <div class="wm-tile-top">
            <span class="wm-biome-ico">${iconSvg(BIOME_ICON[meta.biome] ?? 'map', 'ui-ico-xs')}</span>
            ${dangerBadge}
            ${isCurrent ? `<span class="wm-cur-pin">${iconSvg('pin', 'ui-ico-xs')}</span>` : !unlocked ? `<span class="wm-lock-pin">${iconSvg('lock', 'ui-ico-xs')}</span>` : isVisited ? `<span class="wm-visited-dot">${iconSvg('sparkles', 'ui-ico-xs')}</span>` : ''}
          </div>
          <div class="wm-tile-name">${meta.name}</div>
          <div class="wm-tile-lv">Lv.${meta.minLv}~${meta.maxLv}</div>
        </button>
      `;
    }).join('');

    const selMeta = getZoneMeta(this.selectedZone);
    const selElem = ELEMENT_META[selMeta.themeElement];
    const selBiome = BIOME_TEMPLATES[selMeta.biome];
    const selUnlocked =
      testMode || isZoneUnlockedInOfficialMode(selMeta.id, heroLv, visited);
    const isSelCurrent = selMeta.id === this.currentZone;
    const mobIds = ZONE_RO_MOBS[selMeta.id] ?? [];
    const mobChipsHtml = mobIds
      .map((mid, idx) => {
        const mob = getRoMobById(mid);
        if (!mob) return '';
        const isLastBoss = idx === mobIds.length - 1 || mob.isBoss;
        const mElem = RO_ELEMENT_META[mob.element.type];
        const killCount = this.store.state.mobKills[mid] ?? 0;
        return `<span class="wm-mob-chip${isLastBoss ? ' is-boss' : ''}" style="border-color:${mElem.color}">${isLastBoss ? iconSvg('crown', 'ui-ico-xs ui-ico-inline') : ''}${mob.name} <em>Lv.${mob.level}</em>${killCount > 0 ? ` ${iconSvg('check', 'ui-ico-xs')}` : ''}</span>`;
      })
      .join('');

    const warpBtnLabel = isSelCurrent
      ? `${iconSvg('pin', 'ui-ico-sm ui-ico-inline')}目前所在區域`
      : selUnlocked
        ? `${iconSvg('portal', 'ui-ico-sm ui-ico-inline')}立即傳送至 ${selMeta.name}`
        : `${iconSvg('lock', 'ui-ico-sm ui-ico-inline')}需 Base Lv.${Math.max(1, selMeta.minLv - 8)} 或鄰區解鎖`;

    this.listEl.innerHTML = `
      <div class="wm-filter-bar">${filterBtnsHtml}</div>
      <div class="wm-grid-scroll">
        <div class="ro-worldmap-grid">${tilesHtml}</div>
      </div>
      <div class="wm-detail-panel">
        <div class="wm-detail-info">
          <div class="wm-detail-head">
            <span class="tp-elem-tag" style="background:${selElem.stroke};color:${selElem.color}">${selElem.label} · ${selBiome.label}</span>
            <strong class="wm-detail-title">${selMeta.name}</strong>
            <span class="wm-detail-code">${selMeta.mapCode} · Lv.${selMeta.minLv}~${selMeta.maxLv}</span>
            ${selMeta.dangerTier !== 'normal' ? `<span class="wm-detail-danger">${selMeta.dangerTier === 'mvp' ? 'MVP 危險禁區' : '洞穴高危區'}</span>` : ''}
          </div>
          <div class="wm-detail-sub">${selMeta.subtitle}</div>
          <div class="wm-detail-mobs">${mobChipsHtml}</div>
        </div>
        <button
          type="button"
          id="btn-wm-warp-selected"
          class="wm-warp-cta${isSelCurrent ? ' is-current' : ''}${selUnlocked ? '' : ' is-locked'}"
          ${isSelCurrent || !selUnlocked ? 'disabled' : ''}
        >${warpBtnLabel}</button>
      </div>
    `;

    this.listEl.querySelectorAll<HTMLButtonElement>('.wm-filter-btn').forEach((btn) => {
      btn.addEventListener('click', () => {
        this.activeFilter = btn.dataset.filter ?? 'all';
        this.renderWorldMapModal();
      });
    });

    this.listEl.querySelectorAll<HTMLButtonElement>('.wm-tile').forEach((tile) => {
      tile.addEventListener('click', () => {
        const zid = tile.dataset.zone;
        if (!zid) return;
        if (this.selectedZone === zid && zid !== this.currentZone) {
          const canWarp = testMode || isZoneUnlockedInOfficialMode(zid, heroLv, visited);
          if (canWarp) {
            this.closeTeleportModal();
            this.onTeleport(zid);
            return;
          }
        }
        this.selectedZone = zid;
        this.renderWorldMapModal();
      });
    });

    this.listEl.querySelector('#btn-wm-warp-selected')?.addEventListener('click', () => {
      if (isSelCurrent || !selUnlocked) return;
      this.closeTeleportModal();
      this.onTeleport(selMeta.id);
    });
  }

  public render(snap: HudStateSnapshot): void {
    this.pulse += 0.14;
    this.currentZone = snap.zoneId;
    this.zoneLabelEl.textContent = `${snap.zoneName}`;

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

    const cfg = ZONE_CONFIGS[snap.zoneId] ?? ZONE_CONFIGS.southwind;
    const toX = (wx: number) => ((wx + MAP_SPAN) / (MAP_SPAN * 2)) * (cssW - 10) + 5;
    const toY = (wz: number) => ((wz + MAP_SPAN) / (MAP_SPAN * 2)) * (cssH - 10) + 5;

    // 1. 140m Zone terrain backdrop
    ctx.fillStyle = cfg.minimapBg.land;
    ctx.beginPath();
    ctx.roundRect(1, 1, cssW - 2, cssH - 2, 10);
    ctx.fill();

    // 2. Creek River / Lagoons / Lava Silhouette (140m positions)
    ctx.fillStyle = cfg.minimapBg.water;
    const ry = toY(22.5);
    ctx.fillRect(2, ry - 4, cssW - 4, 8);
    if (cfg.biome === 'water') {
      ctx.beginPath();
      ctx.arc(toX(-18), toY(-4), 10, 0, Math.PI * 2);
      ctx.arc(toX(22), toY(1), 9, 0, Math.PI * 2);
      ctx.fill();
    } else if (cfg.biome === 'volcano') {
      ctx.beginPath();
      ctx.ellipse(toX(-24), toY(-5), 4.5, 11, 0, 0, Math.PI * 2);
      ctx.ellipse(toX(26), toY(-6), 4.5, 11, 0, 0, Math.PI * 2);
      ctx.fill();
    }

    // 3. Stone Roads + Safe Camp Circle + Ruins Ring + North Boss Sanctuary
    ctx.strokeStyle = cfg.minimapBg.road;
    ctx.lineWidth = 3.2;
    ctx.beginPath();
    if (cfg.safeCampCenter) {
      ctx.moveTo(toX(cfg.safeCampCenter.x), toY(cfg.safeCampCenter.z));
      ctx.lineTo(toX(-10), toY(22));
    } else {
      ctx.moveTo(toX(-10), toY(42));
    }
    ctx.lineTo(toX(8), toY(4));
    ctx.lineTo(toX(0), toY(-43.5));
    ctx.moveTo(toX(8), toY(4));
    ctx.lineTo(toX(-38), toY(-16.5));
    ctx.stroke();

    ctx.fillStyle = cfg.minimapBg.road;
    ctx.beginPath();
    ctx.arc(toX(8), toY(4), 5.5, 0, Math.PI * 2);
    ctx.arc(toX(0), toY(-43.5), 7.5, 0, Math.PI * 2);
    ctx.arc(toX(-38), toY(-16.5), 5.5, 0, Math.PI * 2);
    ctx.fill();

    // 4. Markers: Camp, Portals, NPCs, Crystals, Chests, Shrines, Allies, Elites, Boss, Quest Beacon
    for (const m of snap.minimapMarkers) {
      const mx = toX(m.x);
      const my = toY(m.z);

      if (m.kind === 'camp') {
        ctx.strokeStyle = '#4ade80';
        ctx.fillStyle = 'rgba(74, 222, 128, 0.16)';
        ctx.lineWidth = 1.3;
        ctx.beginPath();
        ctx.arc(mx, my, 9.5, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
      } else if (m.kind === 'portal') {
        ctx.strokeStyle = '#38bdf8';
        ctx.lineWidth = 1.7;
        ctx.beginPath();
        ctx.arc(mx, my, 3.6 + Math.sin(this.pulse) * 0.5, 0, Math.PI * 2);
        ctx.stroke();
      } else if (m.kind === 'npc') {
        ctx.fillStyle = '#fde047';
        ctx.strokeStyle = '#0f172a';
        ctx.lineWidth = 1;
        ctx.beginPath();
        ctx.arc(mx, my, 2.7, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
      } else if (m.kind === 'crystal') {
        ctx.save();
        ctx.translate(mx, my);
        ctx.rotate(Math.PI / 4);
        ctx.fillStyle = '#c084fc';
        ctx.strokeStyle = '#ffffff';
        ctx.lineWidth = 1;
        ctx.fillRect(-2.6, -2.6, 5.2, 5.2);
        ctx.strokeRect(-2.6, -2.6, 5.2, 5.2);
        ctx.restore();
      } else if (m.kind === 'ally') {
        ctx.fillStyle = '#5eead4';
        ctx.strokeStyle = '#0f172a';
        ctx.lineWidth = 1;
        ctx.beginPath();
        ctx.arc(mx, my, 2.6, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
      } else if (m.kind === 'chest') {
        ctx.save();
        ctx.translate(mx, my);
        ctx.rotate(Math.PI / 4);
        ctx.fillStyle = '#fde047';
        ctx.strokeStyle = '#78350f';
        ctx.lineWidth = 1;
        ctx.fillRect(-2.5, -2.5, 5, 5);
        ctx.strokeRect(-2.5, -2.5, 5, 5);
        ctx.restore();
      } else if (m.kind === 'shrine') {
        ctx.fillStyle = '#4ade80';
        ctx.strokeStyle = '#064e3b';
        ctx.lineWidth = 1;
        ctx.beginPath();
        ctx.arc(mx, my, 2.8, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
      } else if (m.kind === 'elite') {
        ctx.fillStyle = '#fb923c';
        ctx.strokeStyle = '#ffffff';
        ctx.lineWidth = 1;
        ctx.beginPath();
        ctx.arc(mx, my, 3.2, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
      } else if (m.kind === 'boss') {
        const r = 4.4 + Math.sin(this.pulse * 1.3) * 0.7;
        ctx.fillStyle = '#f43f5e';
        ctx.strokeStyle = '#fde047';
        ctx.lineWidth = 1.5;
        ctx.beginPath();
        ctx.arc(mx, my, r, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
      } else if (m.kind === 'quest_star') {
        const rOuter = 5.0 + Math.sin(this.pulse * 1.4) * 0.9;
        ctx.strokeStyle = '#fde047';
        ctx.lineWidth = 1.4;
        ctx.beginPath();
        ctx.arc(mx, my, rOuter, 0, Math.PI * 2);
        ctx.stroke();
        ctx.fillStyle = '#facc15';
        ctx.beginPath();
        ctx.arc(mx, my, 2.3, 0, Math.PI * 2);
        ctx.fill();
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
    ctx.lineWidth = 1.7;
    ctx.beginPath();
    ctx.moveTo(5.2, 0);
    ctx.lineTo(-3.8, -3.4);
    ctx.lineTo(-2.1, 0);
    ctx.lineTo(-3.8, 3.4);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    ctx.restore();
  }
}
