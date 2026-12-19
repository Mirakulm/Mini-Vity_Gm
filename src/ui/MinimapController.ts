import { getRoMobById, RO_ELEMENT_META, ZONE_RO_MOBS } from '../data/mob_db';
import type { ProgressionStore } from '../progression/ProgressionStore';
import { ELEMENT_META, type HudStateSnapshot, type ZoneId } from '../types';
import {
  BIOME_TEMPLATES,
  WORLD_MAP_ZONES,
  getZoneMeta,
  isZoneUnlockedInOfficialMode,
} from '../world/WorldMapRegistry';
import {
  EAST_BALCONY_X,
  EAST_BALCONY_Z,
  EAST_TERRACE_X,
  EAST_TERRACE_Z,
  SE_POND_RX,
  SE_POND_RZ,
  SE_POND_X,
  SE_POND_Z,
  VILLAGE_CENTER_X,
  VILLAGE_CENTER_Z,
  WATERFALL_L_X,
  WATERFALL_POOL_Z,
  WATERFALL_R_X,
  WEST_BALCONY_X,
  WEST_BALCONY_Z,
  WEST_OUTPOST_X,
  WEST_OUTPOST_Z,
  riverCenterZ,
} from '../world/TerrainHeightmap';
import { ZONE_CONFIGS } from '../world/ZoneConfigs';

const MAP_SPAN = 98.0; // World [-98..+98] inside 220m x 220m mapped onto square minimap radar

const BIOME_EMOJI: Record<string, string> = {
  prairie: '🌾',
  forest: '🌸',
  desert: '🏜️',
  water: '💧',
  volcano: '🌋',
  snow: '❄️',
  cavern: '🦇',
  sanctum: '⚡',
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
      this.modePillEl.textContent = testMode
        ? '🧪 測試模式 · 全 42 區無限制傳送'
        : `⚔️ 探索模式 · 已探訪 ${visited.length}/42 區`;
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
      `<button type="button" class="wm-filter-btn${this.activeFilter === 'camp' ? ' is-active' : ''}" data-filter="camp">🏕️ 安全營地</button>`,
      `<button type="button" class="wm-filter-btn wm-filter-danger${this.activeFilter === 'mvp' ? ' is-active' : ''}" data-filter="mvp">👑 危險 / MVP</button>`,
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
            <span class="wm-biome-ico">${BIOME_EMOJI[meta.biome] ?? '🗺️'}</span>
            ${dangerBadge}
            ${isCurrent ? '<span class="wm-cur-pin">📍</span>' : !unlocked ? '<span class="wm-lock-pin">🔒</span>' : isVisited ? '<span class="wm-visited-dot">✦</span>' : ''}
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
        return `<span class="wm-mob-chip${isLastBoss ? ' is-boss' : ''}" style="border-color:${mElem.color}">${isLastBoss ? '👑 ' : ''}${mob.name} <em>Lv.${mob.level}</em>${killCount > 0 ? ' ✓' : ''}</span>`;
      })
      .join('');

    const warpBtnLabel = isSelCurrent
      ? '📍 目前所在區域'
      : selUnlocked
        ? `🌀 立即傳送至 ${selMeta.name}`
        : `🔒 需 Base Lv.${Math.max(1, selMeta.minLv - 8)} 或鄰區解鎖`;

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

    // 1. 220m Zone terrain backdrop
    ctx.fillStyle = cfg.minimapBg.land;
    ctx.beginPath();
    ctx.roundRect(1, 1, cssW - 2, cssH - 2, 10);
    ctx.fill();

    // 2. Curving Creek River, SE Lotus Pond, Twin Waterfall Pools, Lagoons / Lava Silhouette
    ctx.strokeStyle = cfg.minimapBg.water;
    ctx.fillStyle = cfg.minimapBg.water;
    ctx.lineWidth = cfg.biome === 'water' ? 8.5 : 6.8;
    ctx.lineCap = 'round';
    ctx.beginPath();
    for (let wx = -MAP_SPAN; wx <= MAP_SPAN; wx += 8) {
      const rx = toX(wx);
      const ry = toY(riverCenterZ(wx));
      if (wx === -MAP_SPAN) ctx.moveTo(rx, ry);
      else ctx.lineTo(rx, ry);
    }
    ctx.stroke();

    // SE Lotus Pond & Twin Waterfall Plunge Pools
    ctx.beginPath();
    ctx.ellipse(
      toX(SE_POND_X),
      toY(SE_POND_Z),
      (SE_POND_RX / (MAP_SPAN * 2)) * (cssW - 10),
      (SE_POND_RZ / (MAP_SPAN * 2)) * (cssH - 10),
      0,
      0,
      Math.PI * 2,
    );
    ctx.fill();
    ctx.beginPath();
    ctx.arc(toX(WATERFALL_L_X), toY(WATERFALL_POOL_Z), 2.5, 0, Math.PI * 2);
    ctx.arc(toX(WATERFALL_R_X), toY(WATERFALL_POOL_Z), 2.5, 0, Math.PI * 2);
    ctx.fill();

    if (cfg.biome === 'water') {
      ctx.beginPath();
      ctx.arc(toX(-18), toY(-4), 7, 0, Math.PI * 2);
      ctx.arc(toX(22), toY(1), 6.5, 0, Math.PI * 2);
      ctx.fill();
    } else if (cfg.biome === 'volcano') {
      ctx.beginPath();
      ctx.ellipse(toX(-24), toY(-5), 3.2, 7.5, 0, 0, Math.PI * 2);
      ctx.ellipse(toX(26), toY(-6), 3.2, 7.5, 0, 0, Math.PI * 2);
      ctx.fill();
    } else if (cfg.biome === 'desert') {
      ctx.beginPath();
      ctx.arc(toX(20.5), toY(34), 4.6, 0, Math.PI * 2);
      ctx.fill();
    }

    // 3. Stone Roads + Safe Camp + Village + West Outpost + East Terrace + Ruins + Boss Sanctuary + Balconies
    ctx.strokeStyle = cfg.minimapBg.road;
    ctx.lineWidth = 2.4;
    ctx.beginPath();
    if (cfg.safeCampCenter) {
      ctx.moveTo(toX(cfg.safeCampCenter.x), toY(cfg.safeCampCenter.z));
      ctx.lineTo(toX(-10), toY(22));
      ctx.moveTo(toX(cfg.safeCampCenter.x), toY(cfg.safeCampCenter.z));
      ctx.lineTo(toX(-52), toY(22));
    } else {
      ctx.moveTo(toX(-10), toY(42));
    }
    ctx.moveTo(toX(-10), toY(31));
    ctx.lineTo(toX(VILLAGE_CENTER_X), toY(VILLAGE_CENTER_Z));
    ctx.lineTo(toX(SE_POND_X - SE_POND_RX), toY(SE_POND_Z + 4));
    ctx.moveTo(toX(-10), toY(22));
    ctx.lineTo(toX(8), toY(4));
    ctx.lineTo(toX(0), toY(-43.5));
    ctx.moveTo(toX(8), toY(4));
    ctx.lineTo(toX(-38), toY(-16.5));
    ctx.lineTo(toX(WEST_OUTPOST_X), toY(WEST_OUTPOST_Z));
    ctx.lineTo(toX(-52), toY(22));
    ctx.moveTo(toX(8), toY(4));
    ctx.lineTo(toX(38), toY(4));
    ctx.lineTo(toX(EAST_TERRACE_X), toY(EAST_TERRACE_Z));
    ctx.moveTo(toX(WEST_BALCONY_X), toY(WEST_BALCONY_Z));
    ctx.lineTo(toX(0), toY(-43.5));
    ctx.lineTo(toX(EAST_BALCONY_X), toY(EAST_BALCONY_Z));
    ctx.stroke();

    ctx.fillStyle = cfg.minimapBg.road;
    const hubs: Array<[number, number, number]> = [
      [8, 4, 4.0],
      [0, -43.5, 5.8],
      [-38, -16.5, 4.0],
      [VILLAGE_CENTER_X, VILLAGE_CENTER_Z, 4.8],
      [WEST_OUTPOST_X, WEST_OUTPOST_Z, 4.0],
      [EAST_TERRACE_X, EAST_TERRACE_Z, 4.2],
      [WEST_BALCONY_X, WEST_BALCONY_Z, 3.8],
      [EAST_BALCONY_X, EAST_BALCONY_Z, 3.8],
    ];
    for (const [hx, hz, hr] of hubs) {
      ctx.beginPath();
      ctx.arc(toX(hx), toY(hz), hr, 0, Math.PI * 2);
      ctx.fill();
    }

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
