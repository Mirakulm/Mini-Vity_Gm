import {
  TECH_BRANCHES,
  TECH_TREE_NODES,
  type ProgressionStore,
  type TechNodeDef,
} from '../progression/ProgressionStore';
import type { TechBranchId, TechNodeId } from '../types';

export class TechTreeModal {
  private selectedId: TechNodeId = 'wind_1';
  private readonly nodeEls = new Map<TechNodeId, HTMLButtonElement>();
  private rootBadgeEl!: HTMLDivElement;
  private isDragging = false;
  private dragStartX = 0;
  private dragStartY = 0;
  private scrollStartLeft = 0;
  private scrollStartTop = 0;

  constructor(
    private readonly store: ProgressionStore,
    private readonly modalEl: HTMLElement,
    private readonly scrollEl: HTMLElement,
    private readonly stageEl: HTMLElement,
    private readonly svgEl: SVGSVGElement,
    private readonly coresCountEl: HTMLElement,
    private readonly branchTabsEl: HTMLElement,
    private readonly detailTitleEl: HTMLElement,
    private readonly detailDescEl: HTMLElement,
    private readonly unlockBtn: HTMLButtonElement,
    private readonly respecBtn: HTMLButtonElement,
    private readonly closeBtn: HTMLButtonElement,
    private readonly onNodeUnlocked: (node: TechNodeDef) => void,
    private readonly onRespec: (refunded: number) => void,
  ) {
    this.buildDomGraph();
    this.bindEvents();
    this.store.subscribe(() => {
      if (this.isOpen()) this.refreshState();
    });
  }

  public isOpen(): boolean {
    return !this.modalEl.classList.contains('is-hidden');
  }

  public toggle(): void {
    if (this.isOpen()) {
      this.close();
    } else {
      this.open();
    }
  }

  public open(): void {
    this.modalEl.classList.remove('is-hidden');
    this.modalEl.setAttribute('aria-hidden', 'false');
    this.refreshState();
    requestAnimationFrame(() => {
      this.drawSvgConnections();
    });
  }

  public close(): void {
    this.modalEl.classList.add('is-hidden');
    this.modalEl.setAttribute('aria-hidden', 'true');
  }

  private buildDomGraph(): void {
    // 1. Mobile quick branch jump tabs
    this.branchTabsEl.innerHTML = '';
    for (const br of TECH_BRANCHES) {
      const tab = document.createElement('button');
      tab.type = 'button';
      tab.className = 'tech-branch-tab';
      tab.dataset.branchTab = br.id;
      tab.textContent = br.title;
      tab.style.borderColor = br.glowColor;
      tab.addEventListener('click', () => {
        const colEl = this.stageEl.querySelector(`[data-branch-col="${br.id}"]`) as HTMLElement | null;
        if (colEl) {
          this.scrollEl.scrollTo({
            left: Math.max(0, colEl.offsetLeft - 16),
            behavior: 'smooth',
          });
        }
      });
      this.branchTabsEl.appendChild(tab);
    }

    // 2. Astral Root Core + 3 Branch Columns inside #tech-graph-stage
    const rootWrap = document.createElement('div');
    rootWrap.className = 'tech-root-row';
    this.rootBadgeEl = document.createElement('div');
    this.rootBadgeEl.className = 'tech-root-core';
    this.rootBadgeEl.innerHTML = `<span class="root-star">✦</span><span>蒼嵐星核共鳴源</span>`;
    rootWrap.appendChild(this.rootBadgeEl);
    this.stageEl.appendChild(rootWrap);

    const colsWrap = document.createElement('div');
    colsWrap.className = 'tech-columns';

    for (const br of TECH_BRANCHES) {
      const col = document.createElement('div');
      col.className = `tech-col tech-col-${br.id}`;
      col.dataset.branchCol = br.id;

      const header = document.createElement('div');
      header.className = 'tech-col-header';
      header.style.borderColor = br.glowColor;
      header.innerHTML = `
        <div class="tech-col-title" style="color:${br.accentColor}">${br.title}</div>
        <div class="tech-col-sub">${br.subtitle}</div>
      `;
      col.appendChild(header);

      const branchNodes = TECH_TREE_NODES.filter((n) => n.branch === br.id);
      for (const node of branchNodes) {
        const btn = document.createElement('button');
        btn.type = 'button';
        btn.className = `tech-node-card${node.isMorph ? ' is-morph' : ''}`;
        btn.dataset.nodeId = node.id;
        btn.innerHTML = `
          <div class="tech-node-top">
            <span class="tech-node-icon">${node.icon}</span>
            <span class="tech-node-title">${node.title}</span>
            <span class="tech-node-cost">${node.cost}★</span>
          </div>
          <div class="tech-node-short">${node.shortDesc}</div>
          <div class="tech-node-status"></div>
        `;
        btn.addEventListener('click', () => {
          this.selectedId = node.id;
          if (this.store.canUnlock(node.id)) {
            if (this.store.unlockNode(node.id)) {
              this.onNodeUnlocked(node);
            }
          }
          this.refreshState();
        });
        col.appendChild(btn);
        this.nodeEls.set(node.id, btn);
      }

      colsWrap.appendChild(col);
    }

    this.stageEl.appendChild(colsWrap);
  }

  private bindEvents(): void {
    this.closeBtn.addEventListener('click', () => this.close());
    this.modalEl.addEventListener('click', (e) => {
      if (e.target === this.modalEl) this.close();
    });

    this.unlockBtn.addEventListener('click', () => {
      const node = TECH_TREE_NODES.find((n) => n.id === this.selectedId);
      if (!node) return;
      if (this.store.unlockNode(node.id)) {
        this.onNodeUnlocked(node);
        this.refreshState();
      }
    });

    this.respecBtn.addEventListener('click', () => {
      const refunded = this.store.respecTechTree();
      if (refunded > 0) {
        this.onRespec(refunded);
        this.refreshState();
      }
    });

    // Smooth mouse drag-to-pan for desktop convenience (touch uses native momentum scrolling)
    this.scrollEl.addEventListener('pointerdown', (e) => {
      if (e.pointerType !== 'mouse' || e.button !== 0) return;
      if ((e.target as HTMLElement).closest('button')) return;
      this.isDragging = true;
      this.dragStartX = e.clientX;
      this.dragStartY = e.clientY;
      this.scrollStartLeft = this.scrollEl.scrollLeft;
      this.scrollStartTop = this.scrollEl.scrollTop;
    });

    window.addEventListener('pointermove', (e) => {
      if (!this.isDragging) return;
      this.scrollEl.scrollLeft = this.scrollStartLeft - (e.clientX - this.dragStartX);
      this.scrollEl.scrollTop = this.scrollStartTop - (e.clientY - this.dragStartY);
    });

    window.addEventListener('pointerup', () => {
      this.isDragging = false;
    });

    window.addEventListener('resize', () => {
      if (this.isOpen()) {
        requestAnimationFrame(() => this.drawSvgConnections());
      }
    });
  }

  public refreshState(): void {
    this.coresCountEl.textContent = String(this.store.state.starCores);

    for (const node of TECH_TREE_NODES) {
      const el = this.nodeEls.get(node.id);
      if (!el) continue;
      const unlocked = this.store.isUnlocked(node.id);
      const canUnlock = this.store.canUnlock(node.id);
      const prereqMet = !node.requires || this.store.isUnlocked(node.requires);

      el.classList.toggle('is-unlocked', unlocked);
      el.classList.toggle('is-available', canUnlock);
      el.classList.toggle('is-selected', node.id === this.selectedId);

      const statusEl = el.querySelector('.tech-node-status') as HTMLElement;
      if (unlocked) {
        statusEl.textContent = '✓ 已點亮生效';
      } else if (canUnlock) {
        statusEl.textContent = '✦ 點擊立即點亮';
      } else if (!prereqMet) {
        statusEl.textContent = '🔒 需先點亮上層';
      } else {
        statusEl.textContent = `需 ${node.cost}★ 星核`;
      }
    }

    const sel = TECH_TREE_NODES.find((n) => n.id === this.selectedId) ?? TECH_TREE_NODES[0];
    this.detailTitleEl.textContent = `${sel.icon} ${sel.title}（${sel.cost}★）`;
    this.detailDescEl.textContent = sel.detailDesc;

    if (this.store.isUnlocked(sel.id)) {
      this.unlockBtn.disabled = true;
      this.unlockBtn.textContent = '已點亮';
    } else if (this.store.canUnlock(sel.id)) {
      this.unlockBtn.disabled = false;
      this.unlockBtn.textContent = `點亮 (${sel.cost}★)`;
    } else {
      this.unlockBtn.disabled = true;
      this.unlockBtn.textContent = !sel.requires || this.store.isUnlocked(sel.requires) ? '星核不足' : '需前置節點';
    }

    this.drawSvgConnections();
  }

  private getCenterRelativeToStage(el: HTMLElement): { x: number; y: number; top: number; bottom: number } {
    const stageRect = this.stageEl.getBoundingClientRect();
    const r = el.getBoundingClientRect();
    return {
      x: r.left - stageRect.left + r.width * 0.5,
      y: r.top - stageRect.top + r.height * 0.5,
      top: r.top - stageRect.top,
      bottom: r.bottom - stageRect.top,
    };
  }

  private drawSvgConnections(): void {
    const w = Math.max(this.stageEl.scrollWidth, this.stageEl.offsetWidth);
    const h = Math.max(this.stageEl.scrollHeight, this.stageEl.offsetHeight);
    if (w <= 0 || h <= 0) return;

    this.svgEl.setAttribute('width', String(w));
    this.svgEl.setAttribute('height', String(h));
    this.svgEl.setAttribute('viewBox', `0 0 ${w} ${h}`);

    const branchColors: Record<TechBranchId, string> = {
      wind: '#2dd4bf',
      star: '#d946ef',
      survive: '#f59e0b',
    };

    const paths: string[] = [];
    const rootPos = this.getCenterRelativeToStage(this.rootBadgeEl);

    for (const node of TECH_TREE_NODES) {
      const childEl = this.nodeEls.get(node.id);
      if (!childEl) continue;
      const childPos = this.getCenterRelativeToStage(childEl);
      const active = this.store.isUnlocked(node.id);
      const available = this.store.canUnlock(node.id);
      const stroke = active ? branchColors[node.branch] : available ? '#7dd3fc' : 'rgba(148, 163, 184, 0.45)';
      const width = active ? 4 : available ? 2.8 : 2;
      const dash = active ? '' : 'stroke-dasharray="6 5"';

      let x0: number;
      let y0: number;
      if (node.requires) {
        const parentEl = this.nodeEls.get(node.requires);
        if (!parentEl) continue;
        const pPos = this.getCenterRelativeToStage(parentEl);
        x0 = pPos.x;
        y0 = pPos.bottom - 2;
      } else {
        x0 = rootPos.x;
        y0 = rootPos.bottom;
      }

      const x1 = childPos.x;
      const y1 = childPos.top + 2;
      const midY = (y0 + y1) * 0.5;
      const d = `M ${x0.toFixed(1)} ${y0.toFixed(1)} C ${x0.toFixed(1)} ${midY.toFixed(1)}, ${x1.toFixed(1)} ${midY.toFixed(1)}, ${x1.toFixed(1)} ${y1.toFixed(1)}`;
      paths.push(
        `<path d="${d}" fill="none" stroke="${stroke}" stroke-width="${width}" stroke-linecap="round" ${dash} />`,
      );
    }

    this.svgEl.innerHTML = paths.join('');
  }
}
