import { getHeroClassDef } from '../data/hero_classes';
import { RO_JOBS_DB } from '../data/jobs_db';
import {
  ACCESSORY_TIER_DEFS,
  ARMOR_TIER_DEFS,
  getWeaponListForClass,
  recommendGearTierForLevel,
  recommendWeaponForLevel,
} from '../data/weapons_db';
import { fillTeam, roster as labRoster, type MemberLabOverride } from '../progression/PartyLab';
import type { ProgressionStore } from '../progression/ProgressionStore';
import { DIFFICULTY_META, HERO_CLASS_ORDER, type DifficultyMode, type HeroClassId } from '../types';

export interface GmPanelCallbacks {
  onSwitchClass: (cid: HeroClassId) => void;
  onLevelsChanged: (refillOverride?: boolean) => void;
  onSkillsChanged: () => void;
  onDifficultyChanged: (mode: DifficultyMode) => void;
  onGodModeChanged: (enabled: boolean) => void;
  onFullRestore: () => void;
  onRegroup: () => void;
  onAddWealth: () => void;
  onSpawnBoss: () => void;
  onTestModeChanged: (enabled: boolean) => void;
  onExitTest: () => void;
  onApplyFullLevelPreset?: (lv: number) => void;
  onApplyPartyPreset?: (preset: 'balanced' | 'burst' | 'ranged') => void;
  onOpenAppearance?: () => void;
  onOpenShop?: () => void;
  onPauseChanged?: (paused: boolean) => void;
  onAutoRefillChanged?: (autoRefill: boolean) => void;
  onRoomReset?: () => void;
  getRoomStatus?: () => { room: string; connected: number; active: number; hostOk: boolean };
  getGuestActive?: (slot: number) => boolean;
  getMemberDowned?: (slot: number) => boolean;
  captureBattleSnapshot?: () => void;
  restoreBattleSnapshot?: () => boolean;
  hasBattleSnapshot?: () => boolean;
}

const LAB_PRESETS: Array<[number, number, 1 | 2 | 3 | 4 | 5 | 6]> = [
  [10, 5, 1],
  [40, 25, 3],
  [80, 50, 4],
  [150, 90, 6],
];
const DIFF_ORDER: DifficultyMode[] = ['normal', 'challenge', 'extreme'];

export class GmPanelController {
  private readonly panelEl: HTMLElement;
  private readonly bodyEl: HTMLElement;
  private readonly toggleBtn: HTMLButtonElement;
  private readonly closeBtn: HTMLButtonElement;
  private open = false;
  private target: HeroClassId | 'all' = 'all';
  private autoRefill = true;
  private pauseWhileOpen = true;
  private undoFn?: () => void;
  private statusMsg = '';

  constructor(
    private readonly store: ProgressionStore,
    private readonly callbacks: GmPanelCallbacks,
  ) {
    this.panelEl = document.getElementById('gm-panel')!;
    this.bodyEl = document.getElementById('gm-panel-body')!;
    this.toggleBtn = document.getElementById('btn-gm-toggle') as HTMLButtonElement;
    this.closeBtn = document.getElementById('btn-close-gm') as HTMLButtonElement;

    this.toggleBtn.addEventListener('click', () => this.toggle());
    this.closeBtn.addEventListener('click', () => this.close());
    this.syncVisibility();
  }

  public isOpen(): boolean {
    return this.open;
  }

  public isPausedForGm(): boolean {
    return this.open && this.pauseWhileOpen;
  }

  public isAutoRefill(): boolean {
    return this.autoRefill;
  }

  public toggle(): void {
    if (this.open) this.close();
    else this.openPanel();
  }

  public openPanel(): void {
    if (this.open) return;
    if (!this.store.state.testMode) {
      this.store.setTestMode(true);
      this.callbacks.onTestModeChanged(true);
    }
    this.open = true;
    this.target = 'all';
    this.syncVisibility();
    this.callbacks.onPauseChanged?.(this.pauseWhileOpen);
    this.render();
  }

  public close(): void {
    if (!this.open) return;
    this.open = false;
    this.syncVisibility();
    this.callbacks.onPauseChanged?.(false);
  }

  public refresh(): void {
    if (this.open) this.render();
  }

  public clearUndo(): void {
    this.undoFn = undefined;
  }

  public quickAction(key: 'up' | 'heal' | 'gather' | 'undo'): void {
    if (!this.store.state.testMode) return;
    if (key === 'heal') {
      this.callbacks.onFullRestore();
      return;
    }
    if (key === 'gather') {
      this.callbacks.onRegroup();
      return;
    }
    if (key === 'undo' && this.undoFn) {
      this.undoFn();
      this.undoFn = undefined;
      this.target = 'all';
      this.callbacks.onLevelsChanged(this.autoRefill);
      this.statusMsg = '已復原上次調整（編隊、等級與裝備）';
      this.refresh();
      return;
    }
    if (key === 'up') {
      this.recordUndo();
      this.store.lab.apply(
        this.store.state,
        'all',
        { level: 5, jobLevel: 3 },
        true,
        (cid) => this.store.getLabFallback(cid),
      );
      this.callbacks.onLevelsChanged(this.autoRefill);
      this.statusMsg = 'Shift+U：全隊 +5 Base / +3 Job';
      this.refresh();
    }
  }

  private syncVisibility(): void {
    this.panelEl.classList.toggle('is-hidden', !this.open);
    this.panelEl.setAttribute('aria-hidden', String(!this.open));
    this.toggleBtn.classList.toggle('is-active', this.open);
    this.toggleBtn.textContent = this.store.state.testMode ? 'GM •' : 'GM';
  }

  private recordUndo(): void {
    const s = this.store.state;
    const snapHeroClass = s.heroClass;
    const backup = {
      level: s.level,
      jobLevel: s.jobLevel,
      exp: s.exp,
      jobExp: s.jobExp,
      expToNext: s.expToNext,
      jobExpToNext: s.jobExpToNext,
      partyCompanions: [...s.partyCompanions],
    };
    const prevLab = this.store.lab.snapshot();
    this.undoFn = () => {
      Object.assign(this.store.state, backup);
      // Ensure cross-class switch never duplicates Hero inside companions
      const clean = this.store.state.partyCompanions
        .filter((c, i, arr) => c !== this.store.state.heroClass && arr.indexOf(c) === i)
        .slice(0, 3);
      if (this.store.state.heroClass !== snapHeroClass) {
        this.store.lab.clear();
      } else {
        this.store.lab.restore(prevLab);
      }
      this.store.state.partyCompanions = clean;
    };
  }

  private computePreviewDelta(cid: HeroClassId, nextOv: MemberLabOverride): {
    dAtk: number;
    dMatk: number;
    dHp: number;
    dRed: number;
  } {
    const before = this.store.getComputedProfile(cid);
    const prevSnap = this.store.lab.snapshot();
    const prevLv = this.store.state.level;
    const prevJobLv = this.store.state.jobLevel;
    this.store.lab.apply(this.store.state, cid, nextOv, false, (id) => this.store.getLabFallback(id));
    const after = this.store.getComputedProfile(cid);
    this.store.lab.restore(prevSnap);
    this.store.state.level = prevLv;
    this.store.state.jobLevel = prevJobLv;
    return {
      dAtk: Math.round(after.atk - before.atk),
      dMatk: Math.round(after.matk - before.matk),
      dHp: Math.round(after.maxHp - before.maxHp),
      dRed: Math.round((after.dmgRedPct - before.dmgRedPct) * 100),
    };
  }

  public render(): void {
    const s = this.store.state;
    const members = labRoster(s);
    if (this.target !== 'all' && !members.includes(this.target)) {
      this.target = 'all';
    }
    const inspectCid = this.target === 'all' ? s.heroClass : this.target;
    const curOv = this.store.getMemberLoadout(inspectCid);
    const job = RO_JOBS_DB[inspectCid];
    const build = this.store.getBuild(inspectCid);
    const roomInfo = this.callbacks.getRoomStatus?.();
    const presets = this.store.listLabPresets();

    const memberCardsHtml = members
      .map((cid, i) => {
        const def = getHeroClassDef(cid);
        const ov = this.store.getMemberLoadout(cid);
        const guest = i > 0 ? this.callbacks.getGuestActive?.(i - 1) : false;
        const downed = i > 0 ? this.callbacks.getMemberDowned?.(i - 1) : false;
        const ownerTag = i === 0 ? 'P1 隊長' : guest ? `P${i + 1} 真人` : `AI ${i + 1}`;
        const active = this.target === cid ? ' is-active' : '';
        return `
          <button type="button" class="gm-member-card${active}${downed ? ' is-downed' : ''}" data-gm-target="${cid}">
            <div class="gm-m-top"><span>${ownerTag}</span>${downed ? '<em class="gm-down-pill">倒地</em>' : ''}</div>
            <strong>${def.name}</strong>
            <small>Lv.${ov.level} / J.${ov.jobLevel}</small>
            <small>武T${ov.weaponTier}+${ov.refine} · 防T${ov.armorTier} · 飾T${ov.accessoryTier}</small>
          </button>
        `;
      })
      .join('');

    const wOptions = getWeaponListForClass(inspectCid)
      .map((w) => `<option value="${w.tier}"${curOv.weaponTier === w.tier ? ' selected' : ''}>T${w.tier} ${w.name}</option>`)
      .join('');
    const aOptions = ARMOR_TIER_DEFS.map(
      (a) => `<option value="${a.tier}"${curOv.armorTier === a.tier ? ' selected' : ''}>T${a.tier} ${a.name}</option>`,
    ).join('');
    const acOptions = ACCESSORY_TIER_DEFS.map(
      (ac) => `<option value="${ac.tier}"${curOv.accessoryTier === ac.tier ? ' selected' : ''}>T${ac.tier} ${ac.name}</option>`,
    ).join('');

    const presetBtns = LAB_PRESETS.map(
      ([lv, jlv, t], idx) =>
        `<button type="button" class="gm-chip" data-gm-lab-preset="${idx}">四人 Lv.${lv}<small>(J${jlv}·T${t})</small></button>`,
    ).join('');

    const savedSlotBtns = ([0, 1, 2] as const)
      .map((idx) => {
        const meta = presets[idx];
        return `
          <div class="gm-slot-pair">
            <button type="button" class="gm-chip" data-gm-load-slot="${idx}"${meta ? '' : ' disabled'}>${meta ? meta.name : `槽位${idx + 1}（空）`}</button>
            <button type="button" class="gm-mini-step" data-gm-save-slot="${idx}" title="儲存目前隊伍配置至此槽位">存</button>
          </div>
        `;
      })
      .join('');

    const diffBtns = DIFF_ORDER.map((mode) => {
      const meta = DIFFICULTY_META[mode];
      return `<button type="button" class="gm-chip${mode === s.difficulty ? ' is-active' : ''}" data-gm-diff="${mode}" title="${meta.desc}">${meta.label}</button>`;
    }).join('');

    const classBtns = HERO_CLASS_ORDER.map((id) => {
      const def = getHeroClassDef(id);
      return `<button type="button" class="gm-chip${id === s.heroClass ? ' is-active' : ''}" data-gm-class="${id}">${def.name}</button>`;
    }).join('');

    const skillRows = job.skillTree
      .map((sk) => {
        const curLv = build.skillLevels[sk.id] ?? 0;
        const kindTag = sk.type === 'passive' ? '被動' : `T${sk.tier}`;
        return `
          <div class="gm-skill-row">
            <div class="gm-skill-meta">
              <span>${sk.icon}</span>
              <strong>${sk.name}</strong>
              <small>${kindTag}</small>
            </div>
            <div class="gm-skill-ctrl">
              <button type="button" class="gm-mini-step" data-gm-sk-dec="${sk.id}">−</button>
              <span class="gm-skill-lv">${curLv}/${sk.maxLv}</span>
              <button type="button" class="gm-mini-step" data-gm-sk-inc="${sk.id}">＋</button>
            </div>
          </div>
        `;
      })
      .join('');

    const hasSnap = Boolean(this.callbacks.hasBattleSnapshot?.());
    const roomBanner = roomInfo?.room
      ? `區網房號 ${roomInfo.room} · ${roomInfo.connected}/3 連線 (${roomInfo.active} 操作中)${roomInfo.hostOk ? '' : ' · 斷線AI接手'}`
      : '單機隔離測試模式 · 正式存檔已鎖定不受影響';

    this.bodyEl.innerHTML = `
      <div class="gm-isolation-bar">
        <span>🛡 ${roomBanner}</span>
        <div class="gm-row">
          ${roomInfo?.room ? '<button type="button" class="gm-chip" id="gm-room-reset">重開房號</button>' : ''}
          <button type="button" class="gm-chip is-danger" id="gm-exit-test">退出測試（捨棄）</button>
          <button type="button" class="gm-chip is-active" id="gm-return-battle">回戰場</button>
        </div>
      </div>
      ${this.statusMsg ? `<div class="gm-status-toast">${this.statusMsg}</div>` : ''}

      <div class="gm-section">
        <div class="gm-sec-title"><span>一鍵四人套裝預設（不寫入正式存檔）</span></div>
        <div class="gm-row">${presetBtns}</div>
        <div class="gm-row" style="margin-top:5px">
          <button type="button" class="gm-chip is-active" id="gm-oneclick-prep">⚡ 組滿+Lv.${s.level}滿配+集合+回滿</button>
          <button type="button" class="gm-chip" data-gm-party="balanced">🛡️ 均衡4人</button>
          <button type="button" class="gm-chip" data-gm-party="burst">🔥 極限爆發</button>
          <button type="button" class="gm-chip" data-gm-party="ranged">🏹 遠程風箏</button>
        </div>
      </div>

      <div class="gm-section">
        <div class="gm-sec-title">
          <span>選擇調整對象（${members.length}/4）</span>
          <button type="button" class="gm-chip${this.target === 'all' ? ' is-active' : ''}" data-gm-target="all">全隊連動</button>
        </div>
        <div class="gm-member-grid">${memberCardsHtml}</div>
        <div class="gm-lab-fields">
          <label>Base<input id="gm-ov-lv" type="number" min="1" max="180" value="${curOv.level}" /></label>
          <label>Job<input id="gm-ov-jlv" type="number" min="1" max="99" value="${curOv.jobLevel}" /></label>
          <label>精煉<input id="gm-ov-ref" type="number" min="0" max="15" value="${curOv.refine}" /></label>
          <label>武器<select id="gm-ov-wp">${wOptions}</select></label>
          <label>防具<select id="gm-ov-ar">${aOptions}</select></label>
          <label>飾品<select id="gm-ov-ac">${acOptions}</select></label>
        </div>
        <div id="gm-diff-preview" class="gm-diff-preview">調整數值以預覽攻/魔/血/減傷差異</div>
        <div class="gm-row" style="margin-top:5px">
          <button type="button" class="gm-chip is-active" id="gm-apply-ov">${this.target === 'all' ? '套用全隊' : `套用至 ${getHeroClassDef(inspectCid).name}`}</button>
          <button type="button" class="gm-chip" id="gm-fill-4">補滿四人</button>
          <button type="button" class="gm-chip" id="gm-sync-lead">比照隊長</button>
          <button type="button" class="gm-chip" id="gm-up-5">+5Lv/+3J</button>
          <button type="button" class="gm-chip" id="gm-undo-btn"${this.undoFn ? '' : ' disabled'}>復原上次調整</button>
        </div>
      </div>

      <div class="gm-section">
        <div class="gm-sec-title"><span>3 組可儲存測試配置 & 開戰快照</span></div>
        <div class="gm-row">${savedSlotBtns}</div>
        <div class="gm-row" style="margin-top:5px">
          <button type="button" class="gm-chip" id="gm-snap-save">📸 記錄開戰前</button>
          <button type="button" class="gm-chip" id="gm-snap-load"${hasSnap ? '' : ' disabled'}>↩ 回到上次開戰前</button>
          <label class="gm-toggle-inline"><input type="checkbox" id="gm-chk-refill"${this.autoRefill ? ' checked' : ''} /> 調整時自動補滿</label>
          <label class="gm-toggle-inline"><input type="checkbox" id="gm-chk-pause"${this.pauseWhileOpen ? ' checked' : ''} /> 開面板暫停</label>
        </div>
      </div>

      <div class="gm-section">
        <div class="gm-sec-title"><span>戰鬥難度 & 隊長職業</span><span>${DIFFICULTY_META[s.difficulty].shortLabel}</span></div>
        <div class="gm-row">${diffBtns}</div>
        <div class="gm-row" style="margin-top:4px">${classBtns}</div>
      </div>

      <div class="gm-section">
        <div class="gm-sec-title">
          <span>${getHeroClassDef(inspectCid).name} 技能 · 已用 ${this.store.getUsedSkillPoints(inspectCid)}/${this.store.getSkillPointBudget(inspectCid)}（剩 ${this.store.getFreeSkillPoints(inspectCid)} 點 · J.${this.store.getMemberLoadout(inspectCid).jobLevel}）</span>
          <span class="gm-row">
            <button type="button" class="gm-chip" id="gm-sk-max">依點數補滿</button>
            <button type="button" class="gm-chip" id="gm-sk-one">歸一</button>
          </span>
        </div>
        <div class="gm-skill-list">${skillRows}</div>
      </div>

      <div class="gm-section">
        <div class="gm-sec-title"><span>快捷控制（Shift+U 升級 / Shift+R 全補 / Shift+F 集合）</span></div>
        <div class="gm-row">
          <button type="button" class="gm-chip is-danger${s.godMode ? ' is-active' : ''}" id="gm-god-btn">無敵:${s.godMode ? '開' : '關'}</button>
          <button type="button" class="gm-chip" id="gm-full-btn">回滿清CD</button>
          <button type="button" class="gm-chip" id="gm-gather-btn">全隊集合</button>
          <button type="button" class="gm-chip" id="gm-wealth-btn">+10★/+1萬幣</button>
          <button type="button" class="gm-chip" id="gm-boss-btn">重生MVP</button>
          <button type="button" class="gm-chip" id="gm-appear-btn">🎨 造型</button>
          <button type="button" class="gm-chip" id="gm-shop-btn">⚔ 武器店</button>
        </div>
      </div>
    `;

    this.bindEvents(inspectCid);
  }

  private bindEvents(inspectCid: HeroClassId): void {
    const s = this.store.state;
    const readForm = (): MemberLabOverride => ({
      level: Math.max(1, Math.min(180, Math.round(Number((this.bodyEl.querySelector('#gm-ov-lv') as HTMLInputElement).value) || 1))),
      jobLevel: Math.max(1, Math.min(99, Math.round(Number((this.bodyEl.querySelector('#gm-ov-jlv') as HTMLInputElement).value) || 1))),
      refine: Math.max(0, Math.min(15, Math.round(Number((this.bodyEl.querySelector('#gm-ov-ref') as HTMLInputElement).value) || 0))),
      weaponTier: Math.max(1, Math.min(6, Math.round(Number((this.bodyEl.querySelector('#gm-ov-wp') as HTMLSelectElement).value) || 1))) as 1 | 2 | 3 | 4 | 5 | 6,
      armorTier: Math.max(1, Math.min(6, Math.round(Number((this.bodyEl.querySelector('#gm-ov-ar') as HTMLSelectElement).value) || 1))) as 1 | 2 | 3 | 4 | 5 | 6,
      accessoryTier: Math.max(1, Math.min(6, Math.round(Number((this.bodyEl.querySelector('#gm-ov-ac') as HTMLSelectElement).value) || 1))) as 1 | 2 | 3 | 4 | 5 | 6,
      cards: this.store.getMemberLoadout(inspectCid).cards,
    });

    const previewEl = this.bodyEl.querySelector('#gm-diff-preview');
    const updatePreview = (): void => {
      if (!previewEl) return;
      const d = this.computePreviewDelta(inspectCid, readForm());
      const fmt = (n: number, unit = '') => (n === 0 ? `0${unit}` : `${n > 0 ? '+' : ''}${n}${unit}`);
      previewEl.textContent = `預期差異（${getHeroClassDef(inspectCid).name}）：ATK ${fmt(d.dAtk)} · MATK ${fmt(d.dMatk)} · HP ${fmt(d.dHp)} · 減傷 ${fmt(d.dRed, '%')}`;
    };
    this.bodyEl.querySelectorAll('#gm-ov-lv,#gm-ov-jlv,#gm-ov-ref,#gm-ov-wp,#gm-ov-ar,#gm-ov-ac').forEach((el) => {
      el.addEventListener('input', updatePreview);
      el.addEventListener('change', updatePreview);
    });
    updatePreview();

    this.bodyEl.querySelector('#gm-return-battle')?.addEventListener('click', () => this.close());
    this.bodyEl.querySelector('#gm-exit-test')?.addEventListener('click', () => {
      this.undoFn = undefined;
      this.open = false;
      this.store.exitTestMode();
      this.callbacks.onExitTest();
      this.syncVisibility();
      this.callbacks.onPauseChanged?.(false);
    });
    this.bodyEl.querySelector('#gm-room-reset')?.addEventListener('click', () => this.callbacks.onRoomReset?.());

    this.bodyEl.querySelectorAll<HTMLButtonElement>('[data-gm-target]').forEach((btn) => {
      btn.addEventListener('click', () => {
        this.target = btn.dataset.gmTarget as HeroClassId | 'all';
        this.render();
      });
    });

    this.bodyEl.querySelectorAll<HTMLButtonElement>('[data-gm-lab-preset]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const [lv, jlv, tier] = LAB_PRESETS[Number(btn.dataset.gmLabPreset)];
        this.recordUndo();
        fillTeam(s);
        this.store.lab.apply(
          s,
          'all',
          { level: lv, jobLevel: jlv, weaponTier: tier, refine: recommendWeaponForLevel(lv).refine, armorTier: tier, accessoryTier: tier },
          false,
          (cid) => this.store.getLabFallback(cid),
        );
        this.callbacks.onLevelsChanged(this.autoRefill);
        this.statusMsg = `已套用四人 Lv.${lv} / J.${jlv} · T${tier} 套裝`;
        this.render();
      });
    });

    this.bodyEl.querySelector('#gm-oneclick-prep')?.addEventListener('click', () => {
      this.recordUndo();
      fillTeam(s);
      this.callbacks.onApplyFullLevelPreset?.(s.level);
      this.callbacks.onRegroup();
      this.callbacks.onFullRestore();
      this.statusMsg = `組滿 + Lv.${s.level} 滿配 + 集合 + 回滿完成`;
      this.render();
    });

    this.bodyEl.querySelectorAll<HTMLButtonElement>('[data-gm-party]').forEach((btn) => {
      btn.addEventListener('click', () => {
        this.recordUndo();
        this.callbacks.onApplyPartyPreset?.(btn.dataset.gmParty as 'balanced' | 'burst' | 'ranged');
        this.render();
      });
    });

    this.bodyEl.querySelector('#gm-apply-ov')?.addEventListener('click', () => {
      this.recordUndo();
      const next = readForm();
      this.store.lab.apply(s, this.target, next, false, (cid) => this.store.getLabFallback(cid));
      this.callbacks.onLevelsChanged(this.autoRefill);
      this.statusMsg = this.target === 'all' ? '已連動更新全隊數值與裝備' : `已單獨更新 ${getHeroClassDef(inspectCid).name}`;
      this.render();
    });

    this.bodyEl.querySelector('#gm-fill-4')?.addEventListener('click', () => {
      this.recordUndo();
      fillTeam(s);
      this.callbacks.onLevelsChanged(this.autoRefill);
      this.statusMsg = '已補滿 4 人（保留原隊員）';
      this.render();
    });

    this.bodyEl.querySelector('#gm-sync-lead')?.addEventListener('click', () => {
      this.recordUndo();
      const lead = this.store.getMemberLoadout(s.heroClass);
      this.store.lab.apply(s, 'all', lead, false, (cid) => this.store.getLabFallback(cid));
      this.callbacks.onLevelsChanged(this.autoRefill);
      this.statusMsg = '已同步全隊比照隊長等級與裝備階數';
      this.render();
    });

    this.bodyEl.querySelector('#gm-up-5')?.addEventListener('click', () => this.quickAction('up'));
    this.bodyEl.querySelector('#gm-undo-btn')?.addEventListener('click', () => this.quickAction('undo'));

    this.bodyEl.querySelectorAll<HTMLButtonElement>('[data-gm-save-slot]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const idx = Number(btn.dataset.gmSaveSlot) as 0 | 1 | 2;
        this.store.saveLabPreset(idx);
        this.statusMsg = `已儲存至配置槽位 ${idx + 1}`;
        this.render();
      });
    });

    this.bodyEl.querySelectorAll<HTMLButtonElement>('[data-gm-load-slot]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const idx = Number(btn.dataset.gmLoadSlot) as 0 | 1 | 2;
        this.recordUndo();
        if (this.store.loadLabPreset(idx)) {
          this.callbacks.onLevelsChanged(this.autoRefill);
          this.statusMsg = `已讀取配置槽位 ${idx + 1}`;
        }
        this.render();
      });
    });

    this.bodyEl.querySelector('#gm-snap-save')?.addEventListener('click', () => {
      this.callbacks.captureBattleSnapshot?.();
      this.statusMsg = '已記錄「上次開戰前」隊伍狀態快照';
      this.render();
    });
    this.bodyEl.querySelector('#gm-snap-load')?.addEventListener('click', () => {
      if (this.callbacks.restoreBattleSnapshot?.()) {
        this.statusMsg = '已回到上次開戰前狀態';
        this.render();
      }
    });

    this.bodyEl.querySelector('#gm-chk-refill')?.addEventListener('change', (e) => {
      this.autoRefill = (e.target as HTMLInputElement).checked;
      this.callbacks.onAutoRefillChanged?.(this.autoRefill);
    });
    this.bodyEl.querySelector('#gm-chk-pause')?.addEventListener('change', (e) => {
      this.pauseWhileOpen = (e.target as HTMLInputElement).checked;
      this.callbacks.onPauseChanged?.(this.open && this.pauseWhileOpen);
    });

    this.bodyEl.querySelectorAll<HTMLButtonElement>('[data-gm-diff]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const mode = btn.dataset.gmDiff as DifficultyMode;
        this.store.setDifficulty(mode);
        this.callbacks.onDifficultyChanged(mode);
        this.render();
      });
    });

    this.bodyEl.querySelectorAll<HTMLButtonElement>('[data-gm-class]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const next = btn.dataset.gmClass as HeroClassId;
        if (next && next !== s.heroClass) {
          this.undoFn = undefined; // Guard against stale cross-class undo restore
          this.callbacks.onSwitchClass(next);
        }
      });
    });

    const build = this.store.getBuild(inspectCid);
    this.bodyEl.querySelectorAll<HTMLButtonElement>('[data-gm-sk-dec]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const sid = btn.dataset.gmSkDec!;
        this.store.gmSetSkillLevel(inspectCid, sid, (build.skillLevels[sid] ?? 0) - 1);
        this.callbacks.onSkillsChanged();
        this.render();
      });
    });
    this.bodyEl.querySelectorAll<HTMLButtonElement>('[data-gm-sk-inc]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const sid = btn.dataset.gmSkInc!;
        const ok = this.store.gmSetSkillLevel(inspectCid, sid, (build.skillLevels[sid] ?? 0) + 1);
        if (!ok) {
          this.statusMsg = `已達 Job Lv.${this.store.getMemberLoadout(inspectCid).jobLevel} 可用技能點上限（${this.store.getSkillPointBudget(inspectCid)} 點）`;
        }
        this.callbacks.onSkillsChanged();
        this.render();
      });
    });
    this.bodyEl.querySelector('#gm-sk-max')?.addEventListener('click', () => {
      const res = this.store.gmMaxAllSkills(inspectCid);
      this.statusMsg = `已依 Job Lv.${this.store.getMemberLoadout(inspectCid).jobLevel} 點數補滿：${res.used}/${res.budget} 點`;
      this.callbacks.onSkillsChanged();
      this.render();
    });
    this.bodyEl.querySelector('#gm-sk-one')?.addEventListener('click', () => {
      this.store.gmResetSkillsToOne(inspectCid);
      this.callbacks.onSkillsChanged();
      this.render();
    });

    this.bodyEl.querySelector('#gm-god-btn')?.addEventListener('click', () => {
      const next = !this.store.state.godMode;
      this.store.setGodMode(next);
      this.callbacks.onGodModeChanged(next);
      this.render();
    });
    this.bodyEl.querySelector('#gm-full-btn')?.addEventListener('click', () => this.callbacks.onFullRestore());
    this.bodyEl.querySelector('#gm-gather-btn')?.addEventListener('click', () => this.callbacks.onRegroup());
    this.bodyEl.querySelector('#gm-wealth-btn')?.addEventListener('click', () => {
      this.callbacks.onAddWealth();
      this.render();
    });
    this.bodyEl.querySelector('#gm-boss-btn')?.addEventListener('click', () => this.callbacks.onSpawnBoss());
    this.bodyEl.querySelector('#gm-appear-btn')?.addEventListener('click', () => this.callbacks.onOpenAppearance?.());
    this.bodyEl.querySelector('#gm-shop-btn')?.addEventListener('click', () => this.callbacks.onOpenShop?.());
    void recommendGearTierForLevel;
  }
}
