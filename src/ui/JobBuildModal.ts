import { HERO_CLASSES } from '../data/hero_classes';
import {
  RO_GEMS,
  RO_GEM_SETS,
  RO_JOBS_DB,
  SIX_STAT_META,
  SIX_STAT_ORDER,
  computeActiveGemSet,
  getSkillById,
  type GemId,
  type GemTier,
  type RoSkillDef,
  type SixStatKey,
} from '../data/jobs_db';
import { RO_ELEMENT_META } from '../data/mob_db';
import type { ProgressionStore } from '../progression/ProgressionStore';
import { HERO_CLASS_ORDER, type HeroClassId } from '../types';
import { iconSvg, resolveEmojiIcon } from './icons';

export type JobBuildTab = 'skills' | 'schools' | 'gems' | 'stats';

export interface JobModalCallbacks {
  onClassSwitchRequested: (classId: HeroClassId) => void;
  onBuildMutated: (feedbackLabel?: string) => void;
}

export class JobBuildModal {
  private inspectClass: HeroClassId;
  private activeTab: JobBuildTab = 'skills';
  private selectedSkillId: string | null = null;
  private pendingEquipSkillId: string | null = null;
  private draggedSkillId: string | null = null;
  private activeGemSlotIdx: 0 | 1 | 2 = 0;

  private readonly modalEl: HTMLElement;
  private readonly classStripEl: HTMLElement;
  private readonly tabButtons: Map<JobBuildTab, HTMLButtonElement> = new Map();
  private readonly tabBodies: Map<JobBuildTab, HTMLElement> = new Map();
  private readonly pointsPillEl: HTMLElement;
  private readonly closeBtn: HTMLButtonElement;

  // Tab 1: Skill tree elements
  private readonly schoolPresetBtn: HTMLButtonElement;
  private readonly skillRespecBtn: HTMLButtonElement;
  private readonly treeStageEl: HTMLElement;
  private readonly treeSvgEl: SVGSVGElement;
  private readonly hotbarRowEl: HTMLElement;
  private readonly hotbarHintEl: HTMLElement;
  private readonly skillDetailEl: HTMLElement;
  private readonly skillNodeEls = new Map<string, HTMLElement>();

  // Tab 2: Schools, Traits, Size Matrix & Affixes
  private readonly schoolsContainerEl: HTMLElement;

  // Tab 3: Gems
  private readonly gemsContainerEl: HTMLElement;

  // Tab 4: Six Stats
  private readonly statsContainerEl: HTMLElement;

  constructor(
    private readonly store: ProgressionStore,
    private readonly callbacks: JobModalCallbacks,
  ) {
    this.inspectClass = store.state.heroClass;
    this.modalEl = document.getElementById('job-modal')!;
    this.classStripEl = document.getElementById('job-modal-class-strip')!;
    this.pointsPillEl = document.getElementById('job-modal-points')!;
    this.closeBtn = document.getElementById('btn-close-job') as HTMLButtonElement;

    for (const tab of ['skills', 'schools', 'gems', 'stats'] as JobBuildTab[]) {
      const btn = document.getElementById(`job-tab-btn-${tab}`) as HTMLButtonElement;
      const body = document.getElementById(`job-tab-${tab}`)!;
      this.tabButtons.set(tab, btn);
      this.tabBodies.set(tab, body);
      btn.addEventListener('click', () => {
        this.activeTab = tab;
        this.refreshAll();
      });
    }

    this.schoolPresetBtn = document.getElementById('btn-job-auto-skills') as HTMLButtonElement;
    this.skillRespecBtn = document.getElementById('btn-job-respec-skills') as HTMLButtonElement;
    this.treeStageEl = document.getElementById('job-tree-stage')!;
    this.treeSvgEl = document.getElementById('job-tree-svg') as unknown as SVGSVGElement;
    this.hotbarRowEl = document.getElementById('job-hotbar-editor')!;
    this.hotbarHintEl = document.getElementById('job-hotbar-hint')!;
    this.skillDetailEl = document.getElementById('job-skill-detail')!;

    this.schoolsContainerEl = document.getElementById('job-schools-content')!;
    this.gemsContainerEl = document.getElementById('job-gems-content')!;
    this.statsContainerEl = document.getElementById('job-stats-content')!;

    this.bindStaticEvents();
    this.store.subscribe(() => {
      if (this.isOpen()) {
        this.refreshAll();
      }
    });
  }

  public isOpen(): boolean {
    return !this.modalEl.classList.contains('is-hidden');
  }

  public open(tab?: JobBuildTab): void {
    this.inspectClass = this.store.state.heroClass;
    if (tab) this.activeTab = tab;
    this.pendingEquipSkillId = null;
    this.modalEl.classList.remove('is-hidden');
    this.modalEl.setAttribute('aria-hidden', 'false');
    this.refreshAll();
    requestAnimationFrame(() => this.drawTreeConnections());
  }

  public close(): void {
    this.pendingEquipSkillId = null;
    this.modalEl.classList.add('is-hidden');
    this.modalEl.setAttribute('aria-hidden', 'true');
  }

  public toggle(): void {
    if (this.isOpen()) this.close();
    else this.open();
  }

  private bindStaticEvents(): void {
    this.closeBtn.addEventListener('click', () => this.close());
    this.modalEl.addEventListener('click', (e) => {
      if (e.target === this.modalEl) this.close();
    });

    this.schoolPresetBtn.addEventListener('click', () => {
      const b = this.store.getBuild(this.inspectClass);
      this.store.applySchoolPreset(this.inspectClass, b.schoolId);
      this.callbacks.onBuildMutated('已依流派推薦自動配點!');
      this.refreshAll();
    });

    this.skillRespecBtn.addEventListener('click', () => {
      this.store.respecSkills(this.inspectClass);
      this.pendingEquipSkillId = null;
      this.callbacks.onBuildMutated('技能點已免費重置!');
      this.refreshAll();
    });

    window.addEventListener('resize', () => {
      if (this.isOpen() && this.activeTab === 'skills') {
        requestAnimationFrame(() => this.drawTreeConnections());
      }
    });
  }

  private renderClassStrip(): void {
    this.classStripEl.innerHTML = '';
    for (const cid of HERO_CLASS_ORDER) {
      const cls = HERO_CLASSES[cid];
      const isInspect = cid === this.inspectClass;
      const isLive = cid === this.store.state.heroClass;
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = `job-cls-pill${isInspect ? ' is-selected' : ''}${isLive ? ' is-live' : ''}`;
      btn.style.setProperty('--cls-accent', cls.accentColor);
      btn.innerHTML = `
        <img src="${cls.avatarUrl}" alt="${cls.name}" class="job-cls-avatar" />
        <span>${cls.shortName}</span>
        ${isLive ? '<em class="job-live-dot">出戰</em>' : ''}
      `;
      btn.addEventListener('click', () => {
        this.inspectClass = cid;
        this.selectedSkillId = null;
        this.pendingEquipSkillId = null;
        if (cid !== this.store.state.heroClass) {
          this.callbacks.onClassSwitchRequested(cid);
        }
        this.refreshAll();
      });
      this.classStripEl.appendChild(btn);
    }
  }

  public refreshAll(): void {
    const freeSP = this.store.getFreeSkillPoints(this.inspectClass);
    const freeAP = this.store.getFreeStatPoints(this.inspectClass);
    const job = RO_JOBS_DB[this.inspectClass];
    this.pointsPillEl.textContent = `${job.tierTitle} · 技能點 ${freeSP} · 素質點 ${freeAP}`;

    this.renderClassStrip();

    for (const [tab, btn] of this.tabButtons) {
      btn.classList.toggle('is-active', tab === this.activeTab);
    }
    for (const [tab, body] of this.tabBodies) {
      body.classList.toggle('is-hidden', tab !== this.activeTab);
    }

    if (this.activeTab === 'skills') {
      this.renderSkillTreeTab();
      requestAnimationFrame(() => this.drawTreeConnections());
    } else if (this.activeTab === 'schools') {
      this.renderSchoolsTab();
    } else if (this.activeTab === 'gems') {
      this.renderGemsTab();
    } else {
      this.renderStatsTab();
    }
  }

  private renderSkillTreeTab(): void {
    const cid = this.inspectClass;
    const job = RO_JOBS_DB[cid];
    const build = this.store.getBuild(cid);
    const freeSP = this.store.getFreeSkillPoints(cid);

    if (!this.selectedSkillId || !getSkillById(cid, this.selectedSkillId)) {
      this.selectedSkillId = job.skillTree[0]?.id ?? null;
    }

    // Preserve SVG layer while rebuilding tier rows
    this.treeStageEl.querySelectorAll('.job-tier-section').forEach((n) => n.remove());
    this.skillNodeEls.clear();

    const tierSubtitles: Record<1 | 2 | 3, string> = {
      1: `一轉｜${job.tierNames[0]}`,
      2: `二轉｜${job.tierNames[1]}`,
      3: `進階二轉｜${job.tierNames[2]}`,
    };

    for (const tier of [1, 2, 3] as const) {
      const sec = document.createElement('section');
      sec.className = 'job-tier-section';
      const head = document.createElement('div');
      head.className = 'job-tier-title';
      head.textContent = tierSubtitles[tier];
      sec.appendChild(head);

      const grid = document.createElement('div');
      grid.className = 'job-tier-grid';
      const cols: Array<RoSkillDef | null> = [null, null, null, null, null];
      for (const sk of job.skillTree) {
        if (sk.tier === tier) cols[sk.col] = sk;
      }

      for (let c = 0; c < 5; c++) {
        const sk = cols[c];
        if (!sk) {
          const spacer = document.createElement('div');
          spacer.className = 'job-skill-spacer';
          grid.appendChild(spacer);
          continue;
        }
        const lv = build.skillLevels[sk.id] ?? 0;
        const prereqOk = this.store.isSkillPrereqMet(cid, sk.id);
        const canUp = this.store.canUnlockOrUpgradeSkill(cid, sk.id);
        const roElem = RO_ELEMENT_META[sk.element];
        const equippedIdx = build.hotbar.indexOf(sk.id);

        const card = document.createElement('div');
        card.className = `job-skill-node${lv > 0 ? ' is-learned' : ''}${!prereqOk ? ' is-locked' : ''}${
          this.selectedSkillId === sk.id ? ' is-selected' : ''
        }${this.pendingEquipSkillId === sk.id ? ' is-equipping' : ''}`;
        card.dataset.skillId = sk.id;
        card.draggable = sk.type !== 'passive' && lv > 0;

        const kindTag = sk.type === 'passive' ? '被動' : sk.type === 'buff' ? '增益' : '主動';
        const equipBadge =
          equippedIdx >= 0
            ? `<span class="skill-slot-badge">${equippedIdx < 5 ? `P1·${equippedIdx + 1}` : `P2·${equippedIdx - 4}`}</span>`
            : '';

        card.innerHTML = `
          <div class="jsn-top">
            <span class="jsn-icon">${resolveEmojiIcon(sk.icon, 'ui-ico-md')}</span>
            <span class="jsn-elem" style="background:${roElem.color};color:#0f172a">${roElem.label}</span>
            ${equipBadge}
          </div>
          <div class="jsn-name">${sk.name}</div>
          <div class="jsn-meta">
            <span class="jsn-kind">${kindTag}</span>
            <span class="jsn-lv">Lv.${lv}/${sk.maxLv}</span>
          </div>
          <div class="jsn-actions">
            <button type="button" class="jsn-step jsn-minus" ${lv <= 0 ? 'disabled' : ''}>－</button>
            ${
              sk.type !== 'passive' && lv > 0
                ? `<button type="button" class="jsn-equip-btn">${this.pendingEquipSkillId === sk.id ? '點下方槽' : '裝配'}</button>`
                : `<span class="jsn-sp-cost">${sk.spCost > 0 ? `SP ${sk.spCost}` : '常駐'}</span>`
            }
            <button type="button" class="jsn-step jsn-plus" ${!canUp ? 'disabled' : ''}>＋</button>
          </div>
        `;

        card.addEventListener('click', (e) => {
          if ((e.target as HTMLElement).closest('button')) return;
          this.selectedSkillId = sk.id;
          this.refreshSkillDetail();
          this.treeStageEl.querySelectorAll('.job-skill-node').forEach((el) => {
            el.classList.toggle('is-selected', (el as HTMLElement).dataset.skillId === sk.id);
          });
        });

        card.addEventListener('dragstart', (e) => {
          if (sk.type === 'passive' || lv <= 0) {
            e.preventDefault();
            return;
          }
          this.draggedSkillId = sk.id;
          e.dataTransfer?.setData('text/plain', sk.id);
        });
        card.addEventListener('dragend', () => {
          this.draggedSkillId = null;
        });

        card.querySelector('.jsn-minus')?.addEventListener('click', () => {
          this.selectedSkillId = sk.id;
          if (!this.store.adjustSkillLevel(cid, sk.id, -1)) {
            this.hotbarHintEl.innerHTML = `${iconSvg('warn', 'ui-ico-xs ui-ico-awake ui-ico-inline')}已有高階前置依賴此技能等級，無法降級`;
            return;
          }
          this.callbacks.onBuildMutated();
          this.refreshAll();
        });

        card.querySelector('.jsn-plus')?.addEventListener('click', () => {
          this.selectedSkillId = sk.id;
          if (this.store.adjustSkillLevel(cid, sk.id, 1)) {
            this.callbacks.onBuildMutated();
            this.refreshAll();
          }
        });

        card.querySelector('.jsn-equip-btn')?.addEventListener('click', () => {
          this.selectedSkillId = sk.id;
          this.pendingEquipSkillId = this.pendingEquipSkillId === sk.id ? null : sk.id;
          this.refreshAll();
        });

        grid.appendChild(card);
        this.skillNodeEls.set(sk.id, card);
      }

      sec.appendChild(grid);
      this.treeStageEl.appendChild(sec);
    }

    this.refreshSkillDetail();
    this.renderHotbarEditor(freeSP);
  }

  private refreshSkillDetail(): void {
    const cid = this.inspectClass;
    const sk = this.selectedSkillId ? getSkillById(cid, this.selectedSkillId) : RO_JOBS_DB[cid].skillTree[0];
    if (!sk) return;
    const lv = this.store.getBuild(cid).skillLevels[sk.id] ?? 0;
    const effLv = Math.max(1, lv);
    const mult = sk.multiplier > 0 ? sk.multiplier + (effLv - 1) * sk.perLvMultiplier : 0;
    const prereqText = sk.prereq
      ? `前置：${getSkillById(cid, sk.prereq.skillId)?.name ?? sk.prereq.skillId} Lv.${sk.prereq.lv}`
      : '無前置需求';
    const multText = mult > 0 ? `｜威力 ${mult}%` : '';
    const cdText = sk.cooldown > 0 ? `｜CD ${sk.cooldown}s · SP ${sk.spCost}` : '｜被動常駐';
    this.skillDetailEl.innerHTML = `
      <strong>${resolveEmojiIcon(sk.icon, 'ui-ico-sm ui-ico-inline')}${sk.name}（Lv.${lv}/${sk.maxLv}）</strong>
      <span>${prereqText}${multText}${cdText} — ${sk.desc}</span>
    `;
  }

  private renderHotbarEditor(freeSP: number): void {
    const cid = this.inspectClass;
    const build = this.store.getBuild(cid);
    this.hotbarHintEl.innerHTML = this.pendingEquipSkillId
      ? `${iconSvg('target', 'ui-ico-xs ui-ico-sp ui-ico-inline')}請點擊下方第 1 頁或第 2 頁任一技能槽，裝配【${getSkillById(cid, this.pendingEquipSkillId)?.name ?? ''}】`
      : `剩餘技能點 ${freeSP} · 拖曳或點「裝配」放入戰鬥 1~2 頁技能槽（點擊已裝槽位可卸下）`;

    this.hotbarRowEl.innerHTML = '';
    for (let page = 0; page < 2; page++) {
      const pageWrap = document.createElement('div');
      pageWrap.className = `hotbar-page-group${this.store.state.activeSkillPage === page ? ' is-current' : ''}`;
      pageWrap.innerHTML = `<div class="hotbar-page-lbl">第 ${page + 1} 頁</div>`;

      const slotsWrap = document.createElement('div');
      slotsWrap.className = 'hotbar-slots-5';

      for (let i = 0; i < 5; i++) {
        const gIdx = page * 5 + i;
        const skId = build.hotbar[gIdx];
        const sk = skId ? getSkillById(cid, skId) : undefined;
        const slotEl = document.createElement('button');
        slotEl.type = 'button';
        slotEl.className = `hotbar-slot-btn${sk ? ' is-filled' : ''}${this.pendingEquipSkillId ? ' is-drop-ready' : ''}`;
        slotEl.innerHTML = sk
          ? `<span class="hb-num">${i + 1}</span><span class="hb-ico">${resolveEmojiIcon(sk.icon, 'ui-ico-md')}</span><span class="hb-name">${sk.name}</span>`
          : `<span class="hb-num">${i + 1}</span><span class="hb-empty">空槽</span>`;

        slotEl.addEventListener('click', () => {
          if (this.pendingEquipSkillId) {
            this.store.setHotbarSlot(cid, gIdx, this.pendingEquipSkillId);
            this.pendingEquipSkillId = null;
            this.callbacks.onBuildMutated('已更新戰鬥技能槽!');
            this.refreshAll();
          } else if (skId) {
            this.store.setHotbarSlot(cid, gIdx, null);
            this.callbacks.onBuildMutated();
            this.refreshAll();
          }
        });

        slotEl.addEventListener('dragover', (e) => {
          if (this.draggedSkillId) {
            e.preventDefault();
            slotEl.classList.add('is-drag-over');
          }
        });
        slotEl.addEventListener('dragleave', () => slotEl.classList.remove('is-drag-over'));
        slotEl.addEventListener('drop', (e) => {
          e.preventDefault();
          slotEl.classList.remove('is-drag-over');
          const id = e.dataTransfer?.getData('text/plain') || this.draggedSkillId;
          if (id && this.store.setHotbarSlot(cid, gIdx, id)) {
            this.draggedSkillId = null;
            this.callbacks.onBuildMutated('技能已裝配!');
            this.refreshAll();
          }
        });

        slotsWrap.appendChild(slotEl);
      }

      pageWrap.appendChild(slotsWrap);
      this.hotbarRowEl.appendChild(pageWrap);
    }
  }

  private drawTreeConnections(): void {
    const cid = this.inspectClass;
    const job = RO_JOBS_DB[cid];
    const build = this.store.getBuild(cid);
    const w = Math.max(this.treeStageEl.scrollWidth, this.treeStageEl.offsetWidth);
    const h = Math.max(this.treeStageEl.scrollHeight, this.treeStageEl.offsetHeight);
    if (w <= 0 || h <= 0) return;

    this.treeSvgEl.setAttribute('width', String(w));
    this.treeSvgEl.setAttribute('height', String(h));
    this.treeSvgEl.setAttribute('viewBox', `0 0 ${w} ${h}`);

    const stageRect = this.treeStageEl.getBoundingClientRect();
    const accent = HERO_CLASSES[cid].accentColor;
    const paths: string[] = [];

    for (const sk of job.skillTree) {
      if (!sk.prereq) continue;
      const childEl = this.skillNodeEls.get(sk.id);
      const parentEl = this.skillNodeEls.get(sk.prereq.skillId);
      if (!childEl || !parentEl) continue;

      const pr = parentEl.getBoundingClientRect();
      const cr = childEl.getBoundingClientRect();
      const x0 = pr.left - stageRect.left + pr.width * 0.5;
      const y0 = pr.bottom - stageRect.top - 2;
      const x1 = cr.left - stageRect.left + cr.width * 0.5;
      const y1 = cr.top - stageRect.top + 2;
      const midY = (y0 + y1) * 0.5;

      const learned = (build.skillLevels[sk.id] ?? 0) > 0;
      const met = (build.skillLevels[sk.prereq.skillId] ?? 0) >= sk.prereq.lv;
      const stroke = learned ? accent : met ? '#38bdf8' : 'rgba(148, 163, 184, 0.5)';
      const width = learned ? 3.2 : met ? 2.4 : 1.6;
      const dash = learned ? '' : 'stroke-dasharray="5 4"';

      const d = `M ${x0.toFixed(1)} ${y0.toFixed(1)} C ${x0.toFixed(1)} ${midY.toFixed(1)}, ${x1.toFixed(1)} ${midY.toFixed(1)}, ${x1.toFixed(1)} ${y1.toFixed(1)}`;
      paths.push(`<path d="${d}" fill="none" stroke="${stroke}" stroke-width="${width}" stroke-linecap="round" ${dash}/>`);
    }

    this.treeSvgEl.innerHTML = paths.join('');
  }

  private renderSchoolsTab(): void {
    const cid = this.inspectClass;
    const job = RO_JOBS_DB[cid];
    const build = this.store.getBuild(cid);
    const profile = this.store.getComputedProfile(cid);

    this.schoolsContainerEl.innerHTML = `
      <div class="job-section-block">
        <div class="job-block-title">選擇戰鬥流派（點擊切換流派 / 一鍵套用推薦技能＋素質＋寶石方案）</div>
        <div class="schools-grid" id="schools-grid-inner"></div>
      </div>

      <div class="schools-split-row">
        <div class="job-section-block">
          <div class="job-block-title">職業四大特質（常駐生效）</div>
          <div class="traits-list">
            ${job.traits
              .map(
                (t) => `
              <div class="trait-row">
                <span class="trait-ico">${resolveEmojiIcon(t.icon, 'ui-ico-md')}</span>
                <div>
                  <div class="trait-name">${t.name}</div>
                  <div class="trait-desc">${t.desc}</div>
                </div>
              </div>`,
              )
              .join('')}
          </div>
        </div>

        <div class="job-section-block">
          <div class="job-block-title">武器體型傷害補正表（連動魔物小/中/大型）</div>
          <div class="size-mod-list">
            ${job.weaponSizeMod
              .map(
                (w) => `
              <div class="size-mod-card${profile.school.weaponKey === w.key ? ' is-active' : ''}">
                <div class="sm-head">
                  <strong>${w.name}</strong>
                  ${profile.school.weaponKey === w.key ? '<span class="sm-cur">當前</span>' : ''}
                </div>
                <div class="sm-ratios">
                  <span>小型 <b>${Math.round(w.mod.small * 100)}%</b></span>
                  <span>中型 <b>${Math.round(w.mod.medium * 100)}%</b></span>
                  <span>大型 <b>${Math.round(w.mod.large * 100)}%</b></span>
                </div>
                <div class="sm-note">${w.damageNote}</div>
              </div>`,
              )
              .join('')}
            <div class="sm-live-note">
              實戰已計入特質修正：目前小/中/大對敵物傷倍率為
              <b>${Math.round(profile.sizeMod.small * 100)}%</b> /
              <b>${Math.round(profile.sizeMod.medium * 100)}%</b> /
              <b>${Math.round(profile.sizeMod.large * 100)}%</b>
            </div>
          </div>
        </div>
      </div>

      <div class="job-section-block">
        <div class="job-block-title">流派專屬 3D 質變詞綴（已啟用 ${build.affixes.length} / 2 個 · 點擊即時切換實戰特效）</div>
        <div class="affixes-grid" id="affixes-grid-inner"></div>
      </div>
    `;

    const scGrid = this.schoolsContainerEl.querySelector('#schools-grid-inner')!;
    for (const sc of job.schools) {
      const active = build.schoolId === sc.id;
      const card = document.createElement('div');
      card.className = `school-card${active ? ' is-active' : ''}`;
      card.innerHTML = `
        <div class="sc-top">
          <strong>${sc.name}</strong>
          <span class="sc-tag${sc.isRecommended ? ' is-rec' : ''}">${sc.recommendedTag}</span>
        </div>
        <div class="sc-sub">${sc.subtitle}</div>
        <div class="sc-btns">
          <button type="button" class="sc-use-btn">${active ? `${iconSvg('check', 'ui-ico-xs ui-ico-inline')}當前流派` : '設為流派'}</button>
          <button type="button" class="sc-apply-btn">一鍵推薦配點</button>
        </div>
      `;
      card.querySelector('.sc-use-btn')?.addEventListener('click', () => {
        this.store.selectSchoolOnly(cid, sc.id);
        this.callbacks.onBuildMutated(`切換流派 · ${sc.name}`);
        this.refreshAll();
      });
      card.querySelector('.sc-apply-btn')?.addEventListener('click', () => {
        this.store.applySchoolPreset(cid, sc.id);
        this.callbacks.onBuildMutated(`已套用 ${sc.name} 完整方案!`);
        this.refreshAll();
      });
      scGrid.appendChild(card);
    }

    const afGrid = this.schoolsContainerEl.querySelector('#affixes-grid-inner')!;
    for (const af of job.affixes) {
      const active = build.affixes.includes(af.id);
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = `affix-card${active ? ' is-active' : ''}`;
      btn.style.setProperty('--affix-col', af.color);
      btn.innerHTML = `
        <div class="af-head">
          <span class="af-ico">${resolveEmojiIcon(af.icon, 'ui-ico-md')}</span>
          <strong class="af-name">${af.name}</strong>
          <span class="af-hint">${af.schoolHint}</span>
          <span class="af-state">${active ? `${iconSvg('check', 'ui-ico-xs ui-ico-inline')}已啟用` : '點擊啟用'}</span>
        </div>
        <div class="af-desc">${af.desc}</div>
      `;
      btn.addEventListener('click', () => {
        const added = this.store.toggleAffix(cid, af.id);
        this.callbacks.onBuildMutated(added ? `啟用詞綴 · ${af.name}` : `卸下詞綴 · ${af.name}`);
        this.refreshAll();
      });
      afGrid.appendChild(btn);
    }
  }

  private renderGemsTab(): void {
    const cid = this.inspectClass;
    const build = this.store.getBuild(cid);
    const activeSet = computeActiveGemSet(build.gemSlots);

    this.gemsContainerEl.innerHTML = `
      <div class="job-section-block">
        <div class="job-block-title">裝備鑲嵌槽（3 顆寶石啟動 I / II / III 階共鳴套裝，點選插槽後於下方更換）</div>
        <div class="gem-sockets-row" id="gem-sockets-row"></div>
        <div class="gem-set-banner ${activeSet ? 'is-active' : ''}">
          ${
            activeSet
              ? `${resolveEmojiIcon(activeSet.setDef.icon, 'ui-ico-sm ui-ico-inline')}已啟動套裝共鳴：<strong>${activeSet.bonus.title}</strong> — ${activeSet.bonus.summary}`
              : '尚未湊齊同一套裝所需 3 顆寶石（可點右側套裝卡片一鍵鑲嵌）'
          }
        </div>
      </div>

      <div class="gems-split-row">
        <div class="job-section-block">
          <div class="job-block-title">四大附魔寶石套裝（點擊一鍵鑲嵌 I / II / III 階）</div>
          <div class="gem-sets-grid" id="gem-sets-grid"></div>
        </div>
        <div class="job-section-block">
          <div class="job-block-title">單顆寶石庫存（鑲入目前選取的第 ${this.activeGemSlotIdx + 1} 號槽）</div>
          <div class="gem-picker-grid" id="gem-picker-grid"></div>
        </div>
      </div>
    `;

    const sockRow = this.gemsContainerEl.querySelector('#gem-sockets-row')!;
    ([0, 1, 2] as const).forEach((idx) => {
      const slot = build.gemSlots[idx];
      const def = RO_GEMS[slot.gemId];
      const el = document.createElement('div');
      el.className = `gem-socket-card${this.activeGemSlotIdx === idx ? ' is-selected' : ''}`;
      el.style.setProperty('--gem-col', def.color);
      el.innerHTML = `
        <div class="gs-top"><span>插槽 ${idx + 1}</span><span class="gs-tier">Lv.${slot.tier}</span></div>
        <div class="gs-main">${resolveEmojiIcon(def.icon, 'ui-ico-sm ui-ico-inline')}<strong>${def.name}</strong></div>
        <div class="gs-val">${def.perTierText[slot.tier - 1]}</div>
        <div class="gs-tier-btns">
          ${([1, 2, 3] as GemTier[])
            .map(
              (t) =>
                `<button type="button" class="gs-t-btn${slot.tier === t ? ' is-on' : ''}" data-t="${t}">${
                  t === 1 ? 'I' : t === 2 ? 'II' : 'III'
                }</button>`,
            )
            .join('')}
        </div>
      `;
      el.addEventListener('click', (e) => {
        const tBtn = (e.target as HTMLElement).closest('.gs-t-btn') as HTMLElement | null;
        if (tBtn) {
          const t = Number(tBtn.dataset.t) as GemTier;
          this.store.setGemSlot(cid, idx, slot.gemId, t);
          this.callbacks.onBuildMutated(`插槽 ${idx + 1} 升為 ${t} 階!`);
          this.refreshAll();
          return;
        }
        this.activeGemSlotIdx = idx;
        this.refreshAll();
      });
      sockRow.appendChild(el);
    });

    const setsGrid = this.gemsContainerEl.querySelector('#gem-sets-grid')!;
    for (const gs of RO_GEM_SETS) {
      const isActive = activeSet?.setDef.id === gs.id;
      const card = document.createElement('div');
      card.className = `gem-set-card${isActive ? ' is-active' : ''}`;
      card.style.setProperty('--gem-col', gs.color);
      card.innerHTML = `
        <div class="gsc-head">
          <strong>${resolveEmojiIcon(gs.icon, 'ui-ico-sm ui-ico-inline')}${gs.name}</strong>
          <span class="gsc-reqs">${gs.requiredGems.map((id) => RO_GEMS[id].name).join(' + ')}</span>
        </div>
        <div class="gsc-tiers">
          ${gs.tiers
            .map(
              (tb) => `
            <button type="button" class="gsc-tier-apply${isActive && activeSet?.tier === tb.tier ? ' is-on' : ''}" data-tier="${tb.tier}">
              <b>${tb.tier === 1 ? 'I 階' : tb.tier === 2 ? 'II 階' : 'III 階'}</b>
              <span>${tb.summary}</span>
            </button>`,
            )
            .join('')}
        </div>
      `;
      card.querySelectorAll('.gsc-tier-apply').forEach((btn) => {
        btn.addEventListener('click', () => {
          const t = Number((btn as HTMLElement).dataset.tier) as GemTier;
          this.store.applyGemSetPreset(cid, gs.id, t);
          this.callbacks.onBuildMutated(`套用寶石套裝 · ${gs.tiers[t - 1].title}`);
          this.refreshAll();
        });
      });
      setsGrid.appendChild(card);
    }

    const picker = this.gemsContainerEl.querySelector('#gem-picker-grid')!;
    const curTier = build.gemSlots[this.activeGemSlotIdx].tier;
    for (const gem of Object.values(RO_GEMS)) {
      const equippedHere = build.gemSlots[this.activeGemSlotIdx].gemId === gem.id;
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = `gem-pick-btn${equippedHere ? ' is-active' : ''}`;
      btn.innerHTML = `<span>${resolveEmojiIcon(gem.icon, 'ui-ico-xs ui-ico-inline')}${gem.name}</span><em>${gem.perTierText[curTier - 1]}</em>`;
      btn.addEventListener('click', () => {
        this.store.setGemSlot(cid, this.activeGemSlotIdx, gem.id as GemId, curTier);
        this.callbacks.onBuildMutated();
        this.refreshAll();
      });
      picker.appendChild(btn);
    }
  }

  private renderStatsTab(): void {
    const cid = this.inspectClass;
    const job = RO_JOBS_DB[cid];
    const build = this.store.getBuild(cid);
    const freeAP = this.store.getFreeStatPoints(cid);
    const profile = this.store.getComputedProfile(cid);
    const sc = job.statScaling;

    this.statsContainerEl.innerHTML = `
      <div class="stats-toolbar">
        <span>可用素質點數：<strong>${freeAP}</strong> / 總計 ${this.store.getStatPointBudget()}</span>
        <div class="stats-toolbar-btns">
          <button type="button" id="btn-stat-auto" class="modal-sub-btn">依流派自動配點</button>
          <button type="button" id="btn-stat-respec" class="modal-sub-btn">免費洗點</button>
        </div>
      </div>

      <div class="stats-split">
        <div class="stats-rows" id="stats-rows-list"></div>
        <div class="stats-summary-card">
          <div class="ssc-title">${iconSvg('sword', 'ui-ico-sm ui-ico-gold ui-ico-inline')}即時戰鬥屬性面板（${profile.school.name}）</div>
          <div class="ssc-grid">
            <div><span>物理 ATK</span><strong>${profile.atk}</strong></div>
            <div><span>魔法 MATK</span><strong>${profile.matk}</strong></div>
            <div><span>最大生命 MaxHP</span><strong>${profile.maxHp}</strong></div>
            <div><span>最大魔力 MaxSP</span><strong>${profile.maxSp}</strong></div>
            <div><span>攻擊速度 ASPD</span><strong>${profile.aspd} (${Math.round(profile.aspdMult * 100)}%)</strong></div>
            <div><span>暴擊機率 CRIT</span><strong>${Math.round(profile.critPct * 100)}%${profile.katarDoubleCrit ? ' (拳刃×2)' : ''}</strong></div>
            <div><span>物理 / 魔法穿透</span><strong>${Math.round(profile.ignoreDefPct * 100)}% / ${Math.round(profile.ignoreMdefPct * 100)}%</strong></div>
            <div><span>冷卻縮減 / 減傷</span><strong>-${Math.round(profile.cdrPct * 100)}% / -${Math.round(profile.dmgRedPct * 100)}%</strong></div>
          </div>
          <div class="ssc-formula">
            職業換算倍率：1 STR = ATK+${sc.strToAtk} · 1 DEX = ATK+${sc.dexToAtk} · 1 INT = MATK+${sc.intToMatk} · 1 LUK = CRIT+${sc.lukToCritPct}%
          </div>
        </div>
      </div>
    `;

    this.statsContainerEl.querySelector('#btn-stat-auto')?.addEventListener('click', () => {
      this.store.autoAllocateStats(cid);
      this.callbacks.onBuildMutated('素質已依流派權重配點!');
      this.refreshAll();
    });

    this.statsContainerEl.querySelector('#btn-stat-respec')?.addEventListener('click', () => {
      this.store.respecStats(cid);
      this.callbacks.onBuildMutated('素質已重置!');
      this.refreshAll();
    });

    const listEl = this.statsContainerEl.querySelector('#stats-rows-list')!;
    for (const k of SIX_STAT_ORDER) {
      const meta = SIX_STAT_META[k];
      const baseVal = build.stats[k];
      const totalVal = profile.totalStats[k];
      const bonusVal = totalVal - baseVal;

      const row = document.createElement('div');
      row.className = 'stat-alloc-row';
      row.innerHTML = `
        <div class="sar-info">
          <div class="sar-name"><strong>${meta.short}</strong> <span>${meta.label}</span></div>
          <div class="sar-desc">${meta.desc}</div>
        </div>
        <div class="sar-val">
          <b>${baseVal}</b>
          ${bonusVal > 0 ? `<em class="sar-bonus">+${bonusVal}</em>` : ''}
        </div>
        <div class="sar-btns">
          <button type="button" class="sar-btn" data-d="-5" ${baseVal <= 1 ? 'disabled' : ''}>-5</button>
          <button type="button" class="sar-btn" data-d="-1" ${baseVal <= 1 ? 'disabled' : ''}>-</button>
          <button type="button" class="sar-btn is-add" data-d="1" ${freeAP < 1 ? 'disabled' : ''}>+1</button>
          <button type="button" class="sar-btn is-add" data-d="5" ${freeAP < 1 ? 'disabled' : ''}>+5</button>
        </div>
      `;
      row.querySelectorAll('.sar-btn').forEach((btn) => {
        btn.addEventListener('click', () => {
          const d = Number((btn as HTMLElement).dataset.d);
          if (this.store.allocateStat(cid, k as SixStatKey, d)) {
            this.callbacks.onBuildMutated();
            this.refreshAll();
          }
        });
      });
      listEl.appendChild(row);
    }
  }
}
