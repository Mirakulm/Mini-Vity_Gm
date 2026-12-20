import { HERO_CLASSES } from '../data/hero_classes';
import { HERO_CLASS_ORDER, type ElementType, type HeroClassId } from '../types';
import { resolveEmojiIcon } from './icons';

const ELEM_LABEL_MAP: Record<ElementType, string> = {
  wind: '風屬',
  fire: '火屬',
  water: '水屬',
  thunder: '雷屬',
};

export class ClassSelectorController {
  private readonly titleButtons = new Map<HeroClassId, HTMLButtonElement>();
  private readonly modalButtons = new Map<HeroClassId, HTMLButtonElement>();
  private currentClass: HeroClassId;
  private loadingClass: HeroClassId | null = null;

  constructor(
    initialClass: HeroClassId,
    private readonly titleBarEl: HTMLElement,
    private readonly modalEl: HTMLElement,
    private readonly modalGridEl: HTMLElement,
    private readonly avatarTriggerBtn: HTMLButtonElement,
    private readonly closeBtn: HTMLButtonElement,
    private readonly getAvatarUrl: (classId: HeroClassId) => string,
    private readonly isClassReady: (classId: HeroClassId) => boolean,
    private readonly onSelectClass: (classId: HeroClassId) => void,
  ) {
    this.currentClass = initialClass;
    this.buildTitleBar();
    this.buildModalGrid();
    this.bindEvents();
    this.syncSelection(initialClass, null);
  }

  public isOpen(): boolean {
    return !this.modalEl.classList.contains('is-hidden');
  }

  public openModal(): void {
    this.refreshModalStatus();
    this.modalEl.classList.remove('is-hidden');
    this.modalEl.setAttribute('aria-hidden', 'false');
  }

  public closeModal(): void {
    this.modalEl.classList.add('is-hidden');
    this.modalEl.setAttribute('aria-hidden', 'true');
  }

  public toggleModal(): void {
    if (this.isOpen()) this.closeModal();
    else this.openModal();
  }

  public syncSelection(activeClass: HeroClassId, loadingClass: HeroClassId | null): void {
    this.currentClass = activeClass;
    this.loadingClass = loadingClass;

    for (const cid of HERO_CLASS_ORDER) {
      const tb = this.titleButtons.get(cid);
      if (tb) {
        tb.classList.toggle('is-active', cid === activeClass);
        tb.classList.toggle('is-loading', cid === loadingClass);
        tb.setAttribute('aria-checked', cid === activeClass ? 'true' : 'false');
      }
    }
    this.refreshModalStatus();
  }

  private refreshModalStatus(): void {
    for (const cid of HERO_CLASS_ORDER) {
      const card = this.modalButtons.get(cid);
      if (!card) continue;
      const isActive = cid === this.currentClass;
      const isLoading = cid === this.loadingClass;
      const isReady = this.isClassReady(cid);
      card.classList.toggle('is-active', isActive);
      card.classList.toggle('is-loading', isLoading);

      const badge = card.querySelector('.class-card-state') as HTMLElement | null;
      if (badge) {
        if (isLoading) {
          badge.textContent = '載入中...';
        } else if (isActive) {
          badge.textContent = '出戰中';
        } else if (isReady) {
          badge.textContent = '已快取 · 切換';
        } else {
          badge.textContent = '點擊換職';
        }
      }
    }
  }

  private buildTitleBar(): void {
    this.titleBarEl.innerHTML = '';
    for (const cid of HERO_CLASS_ORDER) {
      const cls = HERO_CLASSES[cid];
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'title-class-chip';
      btn.dataset.classId = cid;
      btn.setAttribute('role', 'radio');
      btn.setAttribute('aria-checked', 'false');
      btn.style.setProperty('--cls-accent', cls.accentColor);
      btn.style.setProperty('--cls-glow', cls.glowColor);
      btn.innerHTML = `
        <img class="title-class-avatar" src="${this.getAvatarUrl(cid)}" alt="${cls.name}" loading="lazy" />
        <span class="title-class-name">${cls.shortName}</span>
      `;
      btn.addEventListener('click', () => {
        this.onSelectClass(cid);
      });
      this.titleBarEl.appendChild(btn);
      this.titleButtons.set(cid, btn);
    }
  }

  private buildModalGrid(): void {
    this.modalGridEl.innerHTML = '';
    for (const cid of HERO_CLASS_ORDER) {
      const cls = HERO_CLASSES[cid];
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'class-modal-card';
      btn.dataset.classId = cid;
      btn.style.setProperty('--cls-accent', cls.accentColor);
      btn.style.setProperty('--cls-glow', cls.glowColor);
      btn.innerHTML = `
        <div class="class-card-head">
          <img class="class-card-avatar" src="${this.getAvatarUrl(cid)}" alt="${cls.name}" loading="lazy" />
          <div class="class-card-titles">
            <div class="class-card-name">${resolveEmojiIcon(cls.icon, 'ui-ico-sm ui-ico-inline')}${cls.name}</div>
            <div class="class-card-meta">
              <span class="class-elem-tag">${ELEM_LABEL_MAP[cls.defaultElement]}</span>
              <span class="class-en-tag">${cls.enName}</span>
            </div>
          </div>
          <span class="class-card-state">切換</span>
        </div>
        <div class="class-card-perk">${cls.perkSummary}</div>
      `;
      btn.addEventListener('click', () => {
        this.onSelectClass(cid);
      });
      this.modalGridEl.appendChild(btn);
      this.modalButtons.set(cid, btn);
    }
  }

  private bindEvents(): void {
    this.avatarTriggerBtn.addEventListener('click', () => this.openModal());
    this.closeBtn.addEventListener('click', () => this.closeModal());
    this.modalEl.addEventListener('click', (e) => {
      if (e.target === this.modalEl) this.closeModal();
    });
  }
}
