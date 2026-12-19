import { getHeroClassDef } from '../data/hero_classes';
import { RO_JOBS_DB } from '../data/jobs_db';
import type { ProgressionStore } from '../progression/ProgressionStore';
import { DIFFICULTY_META, HERO_CLASS_ORDER, type DifficultyMode, type HeroClassId } from '../types';

export interface GmPanelCallbacks {
  onSwitchClass: (cid: HeroClassId) => void;
  onLevelsChanged: () => void;
  onSkillsChanged: () => void;
  onDifficultyChanged: (mode: DifficultyMode) => void;
  onGodModeChanged: (enabled: boolean) => void;
  onFullRestore: () => void;
  onAddWealth: () => void;
  onSpawnBoss: () => void;
  onTestModeChanged: (enabled: boolean) => void;
  onApplyFullLevelPreset?: (lv: number) => void;
  onApplyPartyPreset?: (preset: 'balanced' | 'burst' | 'ranged') => void;
  onOpenAppearance?: () => void;
  onOpenShop?: () => void;
}

const BASE_LV_PRESETS = [1, 30, 60, 99, 150];
const JOB_LV_PRESETS = [1, 20, 50, 99];
const DIFF_ORDER: DifficultyMode[] = ['normal', 'challenge', 'extreme'];

export class GmPanelController {
  private readonly panelEl: HTMLElement;
  private readonly bodyEl: HTMLElement;
  private readonly toggleBtn: HTMLButtonElement;
  private readonly closeBtn: HTMLButtonElement;
  private open = false;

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

  public toggle(): void {
    this.open = !this.open;
    this.syncVisibility();
    if (this.open) this.render();
  }

  public close(): void {
    if (!this.open) return;
    this.open = false;
    this.syncVisibility();
  }

  public refresh(): void {
    if (this.open) this.render();
  }

  private syncVisibility(): void {
    this.panelEl.classList.toggle('is-hidden', !this.open);
    this.panelEl.setAttribute('aria-hidden', String(!this.open));
    this.toggleBtn.classList.toggle('is-active', this.open);
  }

  public render(): void {
    const s = this.store.state;
    const cid = s.heroClass;
    const job = RO_JOBS_DB[cid];
    const build = this.store.getBuild(cid);
    const wb = this.store.getWeaponBonus(cid);

    const classBtns = HERO_CLASS_ORDER.map((id) => {
      const def = getHeroClassDef(id);
      return `<button type="button" class="gm-chip${id === cid ? ' is-active' : ''}" data-gm-class="${id}">${def.name}</button>`;
    }).join('');

    const diffBtns = DIFF_ORDER.map((mode) => {
      const meta = DIFFICULTY_META[mode];
      return `<button type="button" class="gm-chip${mode === s.difficulty ? ' is-active' : ''}" data-gm-diff="${mode}" title="${meta.desc}">${meta.label}</button>`;
    }).join('');

    const basePresetBtns = BASE_LV_PRESETS.map(
      (lv) => `<button type="button" class="gm-chip${s.level === lv ? ' is-active' : ''}" data-gm-base="${lv}">Lv.${lv}</button>`,
    ).join('');

    const jobPresetBtns = JOB_LV_PRESETS.map(
      (lv) => `<button type="button" class="gm-chip${s.jobLevel === lv ? ' is-active' : ''}" data-gm-job="${lv}">J.${lv}</button>`,
    ).join('');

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

    this.bodyEl.innerHTML = `
      <div class="gm-section">
        <div class="gm-sec-title"><span>角色職業切換</span><span>${getHeroClassDef(cid).name} · ${wb.name}</span></div>
        <div class="gm-row">${classBtns}</div>
      </div>

      <div class="gm-section">
        <div class="gm-sec-title"><span>一鍵全套配置（技能／配點／寶石／武器／卡片／全隊同步）</span></div>
        <div class="gm-row">
          <button type="button" class="gm-chip is-active" id="gm-full-preset-cur">⚡ 套用 Lv.${s.level} 滿配</button>
          <button type="button" class="gm-chip" data-gm-full-lv="30">Lv.30 全套</button>
          <button type="button" class="gm-chip" data-gm-full-lv="60">Lv.60 全套</button>
          <button type="button" class="gm-chip" data-gm-full-lv="99">Lv.99 全套</button>
        </div>
        <div class="gm-sec-title" style="margin-top:6px"><span>隊伍一鍵同步陣型</span><span>${s.partyCompanions.length}/3 隊友</span></div>
        <div class="gm-row">
          <button type="button" class="gm-chip" data-gm-party="balanced">🛡️ 均衡4人(坦補雙輸出)</button>
          <button type="button" class="gm-chip" data-gm-party="burst">🔥 極限爆發</button>
          <button type="button" class="gm-chip" data-gm-party="ranged">🏹 遠程風箏</button>
        </div>
      </div>

      <div class="gm-section">
        <div class="gm-sec-title"><span>戰鬥難度（怪物耐打與傷害倍率）</span><span>${DIFFICULTY_META[s.difficulty].shortLabel}</span></div>
        <div class="gm-row">${diffBtns}</div>
      </div>

      <div class="gm-section">
        <div class="gm-sec-title"><span>等級即時調整</span><span>Base ${s.level} / Job ${s.jobLevel}</span></div>
        <div class="gm-slider-row">
          <span>Base</span>
          <button type="button" class="gm-mini-step" id="gm-base-dec">−</button>
          <input id="gm-base-slider" type="range" min="1" max="180" value="${s.level}" />
          <button type="button" class="gm-mini-step" id="gm-base-inc">＋</button>
          <strong id="gm-base-val">${s.level}</strong>
        </div>
        <div class="gm-row">${basePresetBtns}</div>
        <div class="gm-slider-row">
          <span>Job</span>
          <button type="button" class="gm-mini-step" id="gm-job-dec">−</button>
          <input id="gm-job-slider" type="range" min="1" max="99" value="${s.jobLevel}" />
          <button type="button" class="gm-mini-step" id="gm-job-inc">＋</button>
          <strong id="gm-job-val">${s.jobLevel}</strong>
        </div>
        <div class="gm-row">${jobPresetBtns}</div>
      </div>

      <div class="gm-section">
        <div class="gm-sec-title">
          <span>${getHeroClassDef(cid).name} 全部技能調整</span>
          <span class="gm-row">
            <button type="button" class="gm-chip" id="gm-sk-max">一鍵全滿</button>
            <button type="button" class="gm-chip" id="gm-sk-one">一鍵歸一</button>
          </span>
        </div>
        <div class="gm-skill-list">${skillRows}</div>
      </div>

      <div class="gm-section">
        <div class="gm-sec-title"><span>測試快捷開關與外觀</span></div>
        <div class="gm-row">
          <button type="button" class="gm-chip is-danger${s.godMode ? ' is-active' : ''}" id="gm-god-btn">
            無敵:${s.godMode ? '開' : '關'}
          </button>
          <button type="button" class="gm-chip${s.testMode ? ' is-active' : ''}" id="gm-test-btn">
            全42區:${s.testMode ? '開' : '關'}
          </button>
          <button type="button" class="gm-chip" id="gm-full-btn">滿血魔清CD</button>
          <button type="button" class="gm-chip" id="gm-wealth-btn">+10★/+1萬幣</button>
          <button type="button" class="gm-chip" id="gm-boss-btn">重生MVP</button>
          <button type="button" class="gm-chip" id="gm-appear-btn">🎨 角色造型</button>
          <button type="button" class="gm-chip" id="gm-shop-btn">⚔ 武器商店</button>
        </div>
      </div>
    `;

    this.bodyEl.querySelectorAll<HTMLButtonElement>('[data-gm-class]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const next = btn.dataset.gmClass as HeroClassId;
        if (next && next !== s.heroClass) {
          this.callbacks.onSwitchClass(next);
        }
      });
    });

    const applyFull = (lv: number): void => {
      this.callbacks.onApplyFullLevelPreset?.(lv);
      this.render();
    };
    this.bodyEl.querySelector('#gm-full-preset-cur')?.addEventListener('click', () => applyFull(s.level));
    this.bodyEl.querySelectorAll<HTMLButtonElement>('[data-gm-full-lv]').forEach((btn) => {
      btn.addEventListener('click', () => applyFull(Number(btn.dataset.gmFullLv)));
    });
    this.bodyEl.querySelectorAll<HTMLButtonElement>('[data-gm-party]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const preset = btn.dataset.gmParty as 'balanced' | 'burst' | 'ranged';
        this.callbacks.onApplyPartyPreset?.(preset);
        this.render();
      });
    });

    this.bodyEl.querySelectorAll<HTMLButtonElement>('[data-gm-diff]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const mode = btn.dataset.gmDiff as DifficultyMode;
        this.store.setDifficulty(mode);
        this.callbacks.onDifficultyChanged(mode);
        this.render();
      });
    });

    const baseSlider = this.bodyEl.querySelector('#gm-base-slider') as HTMLInputElement;
    const baseVal = this.bodyEl.querySelector('#gm-base-val')!;
    const setBase = (lv: number, rerender = true): void => {
      this.store.gmSetBaseLevel(lv);
      this.callbacks.onLevelsChanged();
      if (rerender) this.render();
    };
    baseSlider.addEventListener('input', () => {
      baseVal.textContent = baseSlider.value;
    });
    baseSlider.addEventListener('change', () => setBase(Number(baseSlider.value)));
    this.bodyEl.querySelector('#gm-base-dec')?.addEventListener('click', () => setBase(s.level - 1));
    this.bodyEl.querySelector('#gm-base-inc')?.addEventListener('click', () => setBase(s.level + 1));
    this.bodyEl.querySelectorAll<HTMLButtonElement>('[data-gm-base]').forEach((btn) => {
      btn.addEventListener('click', () => setBase(Number(btn.dataset.gmBase)));
    });

    const jobSlider = this.bodyEl.querySelector('#gm-job-slider') as HTMLInputElement;
    const jobVal = this.bodyEl.querySelector('#gm-job-val')!;
    const setJob = (lv: number, rerender = true): void => {
      this.store.gmSetJobLevel(lv);
      this.callbacks.onLevelsChanged();
      if (rerender) this.render();
    };
    jobSlider.addEventListener('input', () => {
      jobVal.textContent = jobSlider.value;
    });
    jobSlider.addEventListener('change', () => setJob(Number(jobSlider.value)));
    this.bodyEl.querySelector('#gm-job-dec')?.addEventListener('click', () => setJob(s.jobLevel - 1));
    this.bodyEl.querySelector('#gm-job-inc')?.addEventListener('click', () => setJob(s.jobLevel + 1));
    this.bodyEl.querySelectorAll<HTMLButtonElement>('[data-gm-job]').forEach((btn) => {
      btn.addEventListener('click', () => setJob(Number(btn.dataset.gmJob)));
    });

    this.bodyEl.querySelectorAll<HTMLButtonElement>('[data-gm-sk-dec]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const sid = btn.dataset.gmSkDec!;
        const cur = build.skillLevels[sid] ?? 0;
        this.store.gmSetSkillLevel(cid, sid, cur - 1);
        this.callbacks.onSkillsChanged();
        this.render();
      });
    });

    this.bodyEl.querySelectorAll<HTMLButtonElement>('[data-gm-sk-inc]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const sid = btn.dataset.gmSkInc!;
        const cur = build.skillLevels[sid] ?? 0;
        this.store.gmSetSkillLevel(cid, sid, cur + 1);
        this.callbacks.onSkillsChanged();
        this.render();
      });
    });

    this.bodyEl.querySelector('#gm-sk-max')?.addEventListener('click', () => {
      this.store.gmMaxAllSkills(cid);
      this.callbacks.onSkillsChanged();
      this.render();
    });

    this.bodyEl.querySelector('#gm-sk-one')?.addEventListener('click', () => {
      this.store.gmResetSkillsToOne(cid);
      this.callbacks.onSkillsChanged();
      this.render();
    });

    this.bodyEl.querySelector('#gm-god-btn')?.addEventListener('click', () => {
      const next = !this.store.state.godMode;
      this.store.setGodMode(next);
      this.callbacks.onGodModeChanged(next);
      this.render();
    });

    this.bodyEl.querySelector('#gm-test-btn')?.addEventListener('click', () => {
      const next = !this.store.state.testMode;
      this.store.setTestMode(next);
      this.callbacks.onTestModeChanged(next);
      this.render();
    });

    this.bodyEl.querySelector('#gm-full-btn')?.addEventListener('click', () => {
      this.callbacks.onFullRestore();
    });

    this.bodyEl.querySelector('#gm-wealth-btn')?.addEventListener('click', () => {
      this.callbacks.onAddWealth();
      this.render();
    });

    this.bodyEl.querySelector('#gm-boss-btn')?.addEventListener('click', () => {
      this.callbacks.onSpawnBoss();
    });

    this.bodyEl.querySelector('#gm-appear-btn')?.addEventListener('click', () => {
      this.callbacks.onOpenAppearance?.();
    });

    this.bodyEl.querySelector('#gm-shop-btn')?.addEventListener('click', () => {
      this.callbacks.onOpenShop?.();
    });
  }
}
