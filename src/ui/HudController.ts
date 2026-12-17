import { RO_JOBS_DB } from '../data/jobs_db';
import type { ProgressionStore } from '../progression/ProgressionStore';
import type { HudStateSnapshot, PotionSlotIndex } from '../types';

export interface HudControllerActions {
  onUsePotion: (idx: PotionSlotIndex) => void;
  onToggleSkillPage: () => void;
  onGmAddLevels: () => void;
  onGmAddCores: () => void;
  onGmFullRestore: () => void;
  onGmSpawnBoss: () => void;
  onTestModeChanged: (testMode: boolean) => void;
  onRefillPotions: () => void;
}

export class HudController {
  private readonly hudRoot: HTMLElement;
  private readonly leftPanelEl: HTMLElement;
  private readonly collapseLeftBtn: HTMLButtonElement;
  private readonly tabQuestBtn: HTMLButtonElement;
  private readonly tabPartyBtn: HTMLButtonElement;
  private readonly questBodyEl: HTMLElement;
  private readonly partyBodyEl: HTMLElement;

  private readonly buffWrapEl: HTMLElement;
  private readonly toggleBuffsBtn: HTMLButtonElement;
  private readonly buffListEl: HTMLElement;

  private readonly topDrawerEl: HTMLElement;
  private readonly toggleDrawerBtn: HTMLButtonElement;
  private readonly cleanScreenBtn: HTMLButtonElement;
  private readonly testModeBtn: HTMLButtonElement;
  private readonly gmBarEl: HTMLElement;

  private readonly potionWrapEl: HTMLElement;
  private readonly collapsePotionsBtn: HTMLButtonElement;
  private readonly potionBtns: HTMLButtonElement[];

  private readonly skillPageBtn: HTMLButtonElement;

  private readonly bagBtn: HTMLButtonElement;
  private readonly bagModalEl: HTMLElement;
  private readonly bagBodyEl: HTMLElement;
  private readonly closeBagBtn: HTMLButtonElement;

  constructor(
    private readonly store: ProgressionStore,
    private readonly actions: HudControllerActions,
  ) {
    this.hudRoot = document.getElementById('combat-hud')!;
    this.leftPanelEl = document.getElementById('ro-left-panel')!;
    this.collapseLeftBtn = document.getElementById('btn-collapse-left') as HTMLButtonElement;
    this.tabQuestBtn = document.getElementById('tab-quest') as HTMLButtonElement;
    this.tabPartyBtn = document.getElementById('tab-party') as HTMLButtonElement;
    this.questBodyEl = document.getElementById('left-quest-body')!;
    this.partyBodyEl = document.getElementById('left-party-body')!;

    this.buffWrapEl = document.getElementById('ro-buff-wrap')!;
    this.toggleBuffsBtn = document.getElementById('btn-toggle-buffs') as HTMLButtonElement;
    this.buffListEl = document.getElementById('ro-buff-list')!;

    this.topDrawerEl = document.getElementById('ro-top-drawer')!;
    this.toggleDrawerBtn = document.getElementById('btn-toggle-drawer') as HTMLButtonElement;
    this.cleanScreenBtn = document.getElementById('btn-clean-screen') as HTMLButtonElement;
    this.testModeBtn = document.getElementById('btn-test-mode') as HTMLButtonElement;
    this.gmBarEl = document.getElementById('ro-gm-bar')!;

    this.potionWrapEl = document.getElementById('ro-potion-wrap')!;
    this.collapsePotionsBtn = document.getElementById('btn-collapse-potions') as HTMLButtonElement;
    this.potionBtns = [0, 1, 2].map((i) => document.getElementById(`btn-potion-${i}`) as HTMLButtonElement);

    this.skillPageBtn = document.getElementById('btn-skill-page') as HTMLButtonElement;

    this.bagBtn = document.getElementById('btn-bag') as HTMLButtonElement;
    this.bagModalEl = document.getElementById('bag-modal')!;
    this.bagBodyEl = document.getElementById('bag-modal-body')!;
    this.closeBagBtn = document.getElementById('btn-close-bag') as HTMLButtonElement;

    this.bindEvents();
    this.syncLayoutFromStore();
  }

  public isBagOpen(): boolean {
    return !this.bagModalEl.classList.contains('is-hidden');
  }

  public openBag(): void {
    this.renderBagContent();
    this.bagModalEl.classList.remove('is-hidden');
    this.bagModalEl.setAttribute('aria-hidden', 'false');
  }

  public closeBag(): void {
    this.bagModalEl.classList.add('is-hidden');
    this.bagModalEl.setAttribute('aria-hidden', 'true');
  }

  public toggleBag(): void {
    if (this.isBagOpen()) this.closeBag();
    else this.openBag();
  }

  public toggleCleanScreen(): void {
    this.store.toggleCleanScreen();
    this.syncLayoutFromStore();
  }

  private bindEvents(): void {
    this.collapseLeftBtn.addEventListener('click', () => {
      this.store.setHudCollapsed('leftPanel', !this.store.state.hudCollapsed.leftPanel);
      this.syncLayoutFromStore();
    });

    this.tabQuestBtn.addEventListener('click', () => {
      this.store.setHudCollapsed('leftTab', 'quest');
      this.syncLayoutFromStore();
    });
    this.tabPartyBtn.addEventListener('click', () => {
      this.store.setHudCollapsed('leftTab', 'party');
      this.syncLayoutFromStore();
    });

    this.toggleBuffsBtn.addEventListener('click', () => {
      this.store.setHudCollapsed('buffBar', !this.store.state.hudCollapsed.buffBar);
      this.syncLayoutFromStore();
    });

    this.toggleDrawerBtn.addEventListener('click', () => {
      this.store.setHudCollapsed('topDrawer', !this.store.state.hudCollapsed.topDrawer);
      this.syncLayoutFromStore();
    });

    this.cleanScreenBtn.addEventListener('click', () => {
      this.toggleCleanScreen();
    });

    this.testModeBtn.addEventListener('click', () => {
      const next = !this.store.state.testMode;
      this.store.setTestMode(next);
      this.actions.onTestModeChanged(next);
      this.syncLayoutFromStore();
    });

    this.collapsePotionsBtn.addEventListener('click', () => {
      this.store.setHudCollapsed('potionBar', !this.store.state.hudCollapsed.potionBar);
      this.syncLayoutFromStore();
    });

    this.potionBtns.forEach((btn, idx) => {
      btn.addEventListener('pointerdown', (e) => {
        e.preventDefault();
        e.stopPropagation();
        this.actions.onUsePotion(idx as PotionSlotIndex);
      });
    });

    this.skillPageBtn.addEventListener('click', () => {
      this.actions.onToggleSkillPage();
    });

    document.getElementById('btn-gm-lv')?.addEventListener('click', () => this.actions.onGmAddLevels());
    document.getElementById('btn-gm-cores')?.addEventListener('click', () => this.actions.onGmAddCores());
    document.getElementById('btn-gm-full')?.addEventListener('click', () => this.actions.onGmFullRestore());
    document.getElementById('btn-gm-boss')?.addEventListener('click', () => this.actions.onGmSpawnBoss());

    this.bagBtn.addEventListener('click', () => this.toggleBag());
    this.closeBagBtn.addEventListener('click', () => this.closeBag());
    this.bagModalEl.addEventListener('click', (e) => {
      if (e.target === this.bagModalEl) this.closeBag();
    });
  }

  public syncLayoutFromStore(): void {
    const hc = this.store.state.hudCollapsed;
    const clean = hc.cleanScreen;

    this.hudRoot.classList.toggle('is-clean-screen', clean);

    const leftCollapsed = clean || hc.leftPanel;
    this.leftPanelEl.classList.toggle('is-collapsed', leftCollapsed);
    this.collapseLeftBtn.textContent = leftCollapsed ? '›' : '‹';

    this.tabQuestBtn.classList.toggle('is-active', hc.leftTab === 'quest');
    this.tabPartyBtn.classList.toggle('is-active', hc.leftTab === 'party');
    this.questBodyEl.classList.toggle('is-hidden', hc.leftTab !== 'quest');
    this.partyBodyEl.classList.toggle('is-hidden', hc.leftTab !== 'party');

    const buffCollapsed = clean || hc.buffBar;
    this.buffWrapEl.classList.toggle('is-collapsed', buffCollapsed);
    this.toggleBuffsBtn.textContent = buffCollapsed ? '▾ Buff' : '▴';

    const drawerCollapsed = clean || hc.topDrawer;
    this.topDrawerEl.classList.toggle('is-collapsed', drawerCollapsed);
    this.toggleDrawerBtn.textContent = drawerCollapsed ? '◂' : '▸';

    const potionCollapsed = clean || hc.potionBar;
    this.potionWrapEl.classList.toggle('is-collapsed', potionCollapsed);
    this.collapsePotionsBtn.textContent = potionCollapsed ? '◂' : '▸';

    this.cleanScreenBtn.classList.toggle('is-active', clean);
    this.cleanScreenBtn.textContent = clean ? '恢復' : '清屏';

    const isTest = this.store.state.testMode;
    this.testModeBtn.textContent = isTest ? '🧪測試:10×' : '⚔️正式:1×';
    this.testModeBtn.classList.toggle('is-active', isTest);
    this.gmBarEl.classList.toggle('is-hidden', clean || !isTest);
  }

  public renderDynamicHud(snap: HudStateSnapshot): void {
    // 1. Buff row badges
    if (snap.buffs.length === 0) {
      this.buffListEl.innerHTML = `<span class="buff-empty">無增益</span>`;
    } else {
      this.buffListEl.innerHTML = snap.buffs
        .map((b) => {
          const timeText = b.remaining > 0 ? `${Math.ceil(b.remaining)}s` : '常駐';
          return `<span class="ro-buff-chip" style="border-color:${b.color}"><i>${b.icon}</i><em>${b.label}</em><b>${timeText}</b></span>`;
        })
        .join('');
    }

    // 2. Left Party Tab summary (Active Job School + Companion + Stats)
    const job = RO_JOBS_DB[snap.heroClass];
    const prof = this.store.getComputedProfile(snap.heroClass);
    this.partyBodyEl.innerHTML = `
      <div class="party-line"><strong>${job.tierTitle}</strong> · ${prof.school.name}</div>
      <div class="party-line">${snap.companionLabel ? `🐾 協戰：${snap.companionLabel}` : `💠 套裝：${prof.activeGemSet?.bonus.title ?? '未成套'}`}</div>
      <div class="party-stats-mini">
        <span>ATK <b>${snap.atk}</b></span>
        <span>MATK <b>${snap.matk}</b></span>
        <span>ASPD <b>${snap.aspd}</b></span>
        <span>CRIT <b>${snap.crit}%</b></span>
      </div>
    `;

    // 3. Right Potion Slots
    snap.potions.forEach((p, idx) => {
      const btn = this.potionBtns[idx];
      if (!btn) return;
      const countEl = btn.querySelector('.pot-count') as HTMLElement | null;
      const cdMask = btn.querySelector('.cd-mask') as HTMLElement | null;
      if (countEl) countEl.textContent = String(p.count);
      btn.classList.toggle('is-empty', p.count <= 0);
      if (cdMask) {
        const pct = p.cdRemaining > 0 && p.cdTotal > 0 ? (p.cdRemaining / p.cdTotal) * 100 : 0;
        cdMask.style.height = `${pct.toFixed(1)}%`;
      }
    });

    // 4. Bottom-Right Skill Page Indicator
    this.skillPageBtn.textContent = `頁 ${snap.activeSkillPage + 1}/2`;
    this.skillPageBtn.dataset.page = String(snap.activeSkillPage + 1);

    if (this.isBagOpen()) {
      this.renderBagContent();
    }
  }

  private renderBagContent(): void {
    const s = this.store.state;
    const p = s.potions;
    const prof = this.store.getComputedProfile(s.heroClass);
    this.bagBodyEl.innerHTML = `
      <div class="bag-currency-row">
        <span class="bag-pill">🪙 Zeny / 星幣：<strong>${s.gold}</strong></span>
        <span class="bag-pill">★ 星核點數：<strong>${s.starCores}</strong></span>
        <span class="bag-pill">📖 技能點/素質點：<strong>${this.store.getFreeSkillPoints()} / ${this.store.getFreeStatPoints()}</strong></span>
      </div>

      <div class="bag-section-title">補給藥水庫存（支援戰鬥中按 Z / X / C 使用）</div>
      <div class="bag-potion-grid">
        <div class="bag-item-card">
          <div class="bi-head"><span>❤️ 赤紅藥水</span><b>×${p.hp}</b></div>
          <div class="bi-desc">瞬間回復 35% MaxHP（受快速回復與神聖庇佑加成）。</div>
        </div>
        <div class="bag-item-card">
          <div class="bi-head"><span>💧 湛藍藥水</span><b>×${p.sp}</b></div>
          <div class="bi-desc">瞬間回復 40% MaxSP，續航放招不斷魔。</div>
        </div>
        <div class="bag-item-card">
          <div class="bi-head"><span>⚡ 覺醒藥水</span><b>×${p.awake}</b></div>
          <div class="bi-desc">25 秒內攻擊速度 +22%、移動速度 +12%。</div>
        </div>
      </div>
      <div class="bag-actions-row">
        <button type="button" id="btn-bag-refill" class="modal-sub-btn">✨ 冒險補給站：免費補滿藥水</button>
        <span class="bag-gem-note">當前寶石套裝：<b>${prof.activeGemSet?.bonus.title ?? '未啟動'}</b></span>
      </div>

      <div class="bag-section-title">魔物卡片圖鑑收藏（${s.collectedCards.length} 張，擊倒 MVP／魔物機率掉落）</div>
      <div class="bag-cards-grid">
        ${
          s.collectedCards.length > 0
            ? s.collectedCards.map((c) => `<span class="bag-card-chip">🃏 ${c}</span>`).join('')
            : '<span class="bag-empty-hint">尚未獲得魔物卡片，前往四境討伐魔物與 MVP 吧！</span>'
        }
      </div>
    `;

    this.bagBodyEl.querySelector('#btn-bag-refill')?.addEventListener('click', () => {
      this.actions.onRefillPotions();
      this.renderBagContent();
    });
  }
}
