import {
  EYE_COLOR_SWATCHES,
  EYE_STYLE_OPTIONS,
  HAIR_COLOR_SWATCHES,
  HAIR_STYLE_OPTIONS,
  SKIN_TONE_SWATCHES,
  renderAppearancePortraitDataUrl,
  type EyeStyleId,
  type GenderId,
  type HairStyleId,
} from '../data/appearance_db';
import { getHeroClassDef } from '../data/hero_classes';
import type { ProgressionStore } from '../progression/ProgressionStore';
import type { HeroClassId } from '../types';

export interface AppearanceModalCallbacks {
  onAppearanceChanged: () => void;
}

export class AppearanceModal {
  private readonly modalEl: HTMLElement;
  private readonly bodyEl: HTMLElement;
  private readonly closeBtn: HTMLButtonElement;
  private open = false;
  private selectedClass: HeroClassId;

  constructor(
    private readonly store: ProgressionStore,
    private readonly callbacks: AppearanceModalCallbacks,
  ) {
    this.modalEl = document.getElementById('appearance-modal')!;
    this.bodyEl = document.getElementById('appearance-modal-body')!;
    this.closeBtn = document.getElementById('btn-close-appearance') as HTMLButtonElement;
    this.selectedClass = store.state.heroClass;

    this.closeBtn.addEventListener('click', () => this.close());
    this.modalEl.addEventListener('click', (e) => {
      if (e.target === this.modalEl) this.close();
    });
  }

  public isOpen(): boolean {
    return this.open;
  }

  public openModal(classId?: HeroClassId): void {
    this.selectedClass = classId ?? this.store.state.heroClass;
    this.open = true;
    this.modalEl.classList.remove('is-hidden');
    this.modalEl.setAttribute('aria-hidden', 'false');
    this.render();
  }

  public close(): void {
    if (!this.open) return;
    this.open = false;
    this.modalEl.classList.add('is-hidden');
    this.modalEl.setAttribute('aria-hidden', 'true');
  }

  public render(): void {
    const s = this.store.state;
    const roster: Array<{ cid: HeroClassId; role: string }> = [
      { cid: s.heroClass, role: '主角' },
      ...s.partyCompanions.map((cid, idx) => ({ cid, role: `隊友${idx + 1}` })),
    ];
    if (!roster.some((r) => r.cid === this.selectedClass)) {
      this.selectedClass = s.heroClass;
    }

    const cid = this.selectedClass;
    const clsDef = getHeroClassDef(cid);
    const appear = this.store.getAppearance(cid);
    const portraitUrl = renderAppearancePortraitDataUrl(cid, appear);

    const tabsHtml = roster
      .map((r) => {
        const d = getHeroClassDef(r.cid);
        return `<button type="button" class="ap-tab${r.cid === cid ? ' is-active' : ''}" data-ap-char="${r.cid}">${r.role}・${d.name}</button>`;
      })
      .join('');

    const genderBtns: Array<{ id: GenderId; label: string }> = [
      { id: 'male', label: '♂ 男生' },
      { id: 'female', label: '♀ 女生' },
    ];

    const hairStylesHtml = HAIR_STYLE_OPTIONS.map(
      (h) => `<button type="button" class="ap-chip${appear.hairStyle === h.id ? ' is-active' : ''}" data-ap-hair="${h.id}">${h.label}</button>`,
    ).join('');

    const hairColorsHtml = HAIR_COLOR_SWATCHES.map(
      (sw) =>
        `<button type="button" class="ap-swatch${appear.hairColor.toLowerCase() === sw.hex.toLowerCase() ? ' is-active' : ''}" data-ap-haircol="${sw.hex}" style="background:${sw.hex}" title="${sw.label}"></button>`,
    ).join('');

    const skinColorsHtml = SKIN_TONE_SWATCHES.map(
      (sw) =>
        `<button type="button" class="ap-swatch${appear.skinTone.toLowerCase() === sw.hex.toLowerCase() ? ' is-active' : ''}" data-ap-skin="${sw.hex}" style="background:${sw.hex}" title="${sw.label}"></button>`,
    ).join('');

    const eyeStylesHtml = EYE_STYLE_OPTIONS.map(
      (e) => `<button type="button" class="ap-chip${appear.eyeStyle === e.id ? ' is-active' : ''}" data-ap-eyestyle="${e.id}">${e.label}</button>`,
    ).join('');

    const eyeColorsHtml = EYE_COLOR_SWATCHES.map(
      (sw) =>
        `<button type="button" class="ap-swatch${appear.eyeColor.toLowerCase() === sw.hex.toLowerCase() ? ' is-active' : ''}" data-ap-eyecol="${sw.hex}" style="background:${sw.hex}" title="${sw.label}"></button>`,
    ).join('');

    this.bodyEl.innerHTML = `
      <div class="ap-tabs">${tabsHtml}</div>
      <div class="ap-layout">
        <div class="ap-preview-col">
          <div class="ap-portrait-frame">
            <img src="${portraitUrl}" alt="${clsDef.name}" />
          </div>
          <div class="ap-preview-name">${clsDef.name}</div>
          <div class="ap-preview-meta">${appear.gender === 'female' ? '♀ 女' : '♂ 男'} · 3D 角色髮色／膚色／輪廓同步套用</div>
          <button type="button" class="ap-action-btn" id="ap-random-btn">🎲 隨機造型</button>
        </div>
        <div class="ap-controls-col">
          <div class="ap-group">
            <div class="ap-label">性別</div>
            <div class="ap-row">
              ${genderBtns.map((g) => `<button type="button" class="ap-chip${appear.gender === g.id ? ' is-active' : ''}" data-ap-gender="${g.id}">${g.label}</button>`).join('')}
            </div>
          </div>
          <div class="ap-group">
            <div class="ap-label">髮型（6款）</div>
            <div class="ap-row">${hairStylesHtml}</div>
          </div>
          <div class="ap-group">
            <div class="ap-label">髮色</div>
            <div class="ap-swatch-row">${hairColorsHtml}</div>
          </div>
          <div class="ap-group">
            <div class="ap-label">膚色</div>
            <div class="ap-swatch-row">${skinColorsHtml}</div>
          </div>
          <div class="ap-group">
            <div class="ap-label">眼型</div>
            <div class="ap-row">${eyeStylesHtml}</div>
          </div>
          <div class="ap-group">
            <div class="ap-label">瞳色</div>
            <div class="ap-swatch-row">${eyeColorsHtml}</div>
          </div>
        </div>
      </div>
    `;

    const applyAndRefresh = (patch: Partial<typeof appear>): void => {
      this.store.setAppearance(cid, patch);
      this.callbacks.onAppearanceChanged();
      this.render();
    };

    this.bodyEl.querySelectorAll<HTMLButtonElement>('[data-ap-char]').forEach((btn) => {
      btn.addEventListener('click', () => {
        this.selectedClass = btn.dataset.apChar as HeroClassId;
        this.render();
      });
    });
    this.bodyEl.querySelectorAll<HTMLButtonElement>('[data-ap-gender]').forEach((btn) => {
      btn.addEventListener('click', () => applyAndRefresh({ gender: btn.dataset.apGender as GenderId }));
    });
    this.bodyEl.querySelectorAll<HTMLButtonElement>('[data-ap-hair]').forEach((btn) => {
      btn.addEventListener('click', () => applyAndRefresh({ hairStyle: btn.dataset.apHair as HairStyleId }));
    });
    this.bodyEl.querySelectorAll<HTMLButtonElement>('[data-ap-haircol]').forEach((btn) => {
      btn.addEventListener('click', () => applyAndRefresh({ hairColor: btn.dataset.apHaircol! }));
    });
    this.bodyEl.querySelectorAll<HTMLButtonElement>('[data-ap-skin]').forEach((btn) => {
      btn.addEventListener('click', () => applyAndRefresh({ skinTone: btn.dataset.apSkin! }));
    });
    this.bodyEl.querySelectorAll<HTMLButtonElement>('[data-ap-eyestyle]').forEach((btn) => {
      btn.addEventListener('click', () => applyAndRefresh({ eyeStyle: btn.dataset.apEyestyle as EyeStyleId }));
    });
    this.bodyEl.querySelectorAll<HTMLButtonElement>('[data-ap-eyecol]').forEach((btn) => {
      btn.addEventListener('click', () => applyAndRefresh({ eyeColor: btn.dataset.apEyecol! }));
    });
    this.bodyEl.querySelector('#ap-random-btn')?.addEventListener('click', () => {
      this.store.randomizeAppearance(cid);
      this.callbacks.onAppearanceChanged();
      this.render();
    });
  }
}
