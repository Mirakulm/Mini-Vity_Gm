import type { Game } from '../game/Game';
import {
  canUnlockNode,
  TECH_BRANCH_META,
  TECH_CENTER,
  TECH_NODE_MAP,
  TECH_NODES,
} from '../progression/TechTree';
import type { TechNodeId } from '../types/game';

export class TechTreeModal {
  private readonly dialog = document.getElementById('tech-tree-modal') as HTMLDialogElement;
  private readonly btnOpen = document.getElementById('btn-open-tech')!;
  private readonly btnClose = document.getElementById('btn-close-tech')!;
  private readonly pointsDisplay = document.getElementById('tech-points-display')!;
  private readonly btnReset = document.getElementById('btn-reset-tech') as HTMLButtonElement;

  private readonly stage = document.getElementById('tech-stage')!;
  private readonly canvas = document.getElementById('tech-canvas')!;
  private readonly linesSvg = document.getElementById('tech-lines-svg')!;
  private readonly btnZoomIn = document.getElementById('btn-tech-zoom-in')!;
  private readonly btnZoomOut = document.getElementById('btn-tech-zoom-out')!;
  private readonly btnRecenter = document.getElementById('btn-tech-recenter')!;

  private readonly inspectorBranch = document.getElementById('tech-insp-branch')!;
  private readonly inspectorName = document.getElementById('tech-insp-name')!;
  private readonly inspectorDesc = document.getElementById('tech-insp-desc')!;
  private readonly btnUnlock = document.getElementById('btn-unlock-tech') as HTMLButtonElement;

  private readonly nodeEls = new Map<TechNodeId, HTMLButtonElement>();
  private readonly lineEls: Array<{
    fromId: TechNodeId | 'center';
    toId: TechNodeId;
    el: SVGPathElement;
    color: string;
  }> = [];

  private selectedId: TechNodeId = 'gale_1';
  private panX = 0;
  private panY = 0;
  private zoom = 0.78;
  private dragging = false;
  private dragPointerId: number | null = null;
  private dragStartX = 0;
  private dragStartY = 0;
  private panStartX = 0;
  private panStartY = 0;

  private game!: Game;
  private lastUnlocked: TechNodeId[] = [];
  private lastTechPts = -1;

  bind(game: Game): void {
    this.game = game;
    this.buildGraphDom();
    this.bindInteractions();
  }

  private buildGraphDom(): void {
    this.linesSvg.innerHTML = '';
    this.lineEls.length = 0;

    // Remove previously created node buttons (preserve SVG and center core)
    for (const el of this.nodeEls.values()) el.remove();
    this.nodeEls.clear();

    const ns = 'http://www.w3.org/2000/svg';
    for (const node of TECH_NODES) {
      const color = TECH_BRANCH_META[node.branch].color;
      const parents: Array<TechNodeId | 'center'> =
        node.requires.length > 0 ? node.requires : ['center'];

      for (const pid of parents) {
        const pCoords = pid === 'center' ? TECH_CENTER : TECH_NODE_MAP.get(pid)!;
        const path = document.createElementNS(ns, 'path');
        const mx = (pCoords.x + node.x) * 0.5;
        const my = (pCoords.y + node.y) * 0.5 - 12;
        path.setAttribute('d', `M ${pCoords.x} ${pCoords.y} Q ${mx} ${my} ${node.x} ${node.y}`);
        path.setAttribute('fill', 'none');
        path.setAttribute('stroke', '#cbd5e1');
        path.setAttribute('stroke-width', '5');
        path.setAttribute('stroke-linecap', 'round');
        this.linesSvg.appendChild(path);
        this.lineEls.push({ fromId: pid, toId: node.id, el: path, color });
      }

      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = `tech-node branch-${node.branch}`;
      btn.dataset.nodeId = node.id;
      btn.style.left = `${node.x}px`;
      btn.style.top = `${node.y}px`;
      btn.innerHTML = `
        <span class="node-badge">${node.badge}</span>
        <span class="node-title">${node.name}</span>
        <span class="node-cost">${node.cost}★</span>
      `;
      btn.addEventListener('click', (e) => {
        e.stopPropagation();
        this.selectedId = node.id;
        this.refresh();
      });
      this.canvas.appendChild(btn);
      this.nodeEls.set(node.id, btn);
    }
  }

  private bindInteractions(): void {
    this.btnOpen.addEventListener('click', () => {
      this.dialog.showModal();
      this.recenter();
      this.refresh();
    });
    this.btnClose.addEventListener('click', () => this.dialog.close());
    this.dialog.addEventListener('click', (e) => {
      if (e.target === this.dialog) this.dialog.close();
    });

    this.stage.addEventListener('pointerdown', (e) => {
      if ((e.target as HTMLElement).closest('button')) return;
      this.dragging = true;
      this.dragPointerId = e.pointerId;
      this.dragStartX = e.clientX;
      this.dragStartY = e.clientY;
      this.panStartX = this.panX;
      this.panStartY = this.panY;
      this.stage.setPointerCapture(e.pointerId);
    });

    this.stage.addEventListener('pointermove', (e) => {
      if (!this.dragging || e.pointerId !== this.dragPointerId) return;
      this.panX = Math.max(-360, Math.min(360, this.panStartX + (e.clientX - this.dragStartX)));
      this.panY = Math.max(-260, Math.min(260, this.panStartY + (e.clientY - this.dragStartY)));
      this.applyTransform();
    });

    const endDrag = (e: PointerEvent): void => {
      if (e.pointerId === this.dragPointerId) {
        this.dragging = false;
        this.dragPointerId = null;
      }
    };
    this.stage.addEventListener('pointerup', endDrag);
    this.stage.addEventListener('pointercancel', endDrag);

    this.stage.addEventListener(
      'wheel',
      (e) => {
        e.preventDefault();
        const delta = e.deltaY > 0 ? -0.09 : 0.09;
        this.zoom = Math.max(0.45, Math.min(1.45, this.zoom + delta));
        this.applyTransform();
      },
      { passive: false }
    );

    this.btnZoomIn.addEventListener('click', () => {
      this.zoom = Math.min(1.45, this.zoom + 0.14);
      this.applyTransform();
    });
    this.btnZoomOut.addEventListener('click', () => {
      this.zoom = Math.max(0.45, this.zoom - 0.14);
      this.applyTransform();
    });
    this.btnRecenter.addEventListener('click', () => this.recenter());

    this.btnUnlock.addEventListener('click', () => {
      if (this.game.unlockTechNode(this.selectedId)) {
        this.refresh();
      }
    });

    this.btnReset.addEventListener('click', () => {
      this.game.resetTechTree();
      this.refresh();
    });
  }

  private recenter(): void {
    const rect = this.stage.getBoundingClientRect();
    const fitW = rect.width > 0 ? rect.width / 880 : 0.72;
    const fitH = rect.height > 0 ? rect.height / 620 : 0.72;
    this.zoom = Math.max(0.48, Math.min(0.95, Math.min(fitW, fitH) * 1.15));
    this.panX = (rect.width - 880 * this.zoom) * 0.5;
    this.panY = (rect.height - 620 * this.zoom) * 0.5;
    this.applyTransform();
  }

  private applyTransform(): void {
    this.canvas.style.transform = `translate(${this.panX.toFixed(1)}px, ${this.panY.toFixed(1)}px) scale(${this.zoom.toFixed(3)})`;
  }

  syncIfOpen(unlocked: TechNodeId[], techPoints: number): void {
    if (!this.dialog.open) return;
    if (
      techPoints !== this.lastTechPts ||
      unlocked.length !== this.lastUnlocked.length
    ) {
      this.lastTechPts = techPoints;
      this.lastUnlocked = unlocked;
      this.refresh();
    }
  }

  refresh(): void {
    if (!this.game) return;
    const unlocked = this.game.unlockedTechs;
    const pts = this.game.stats.techPoints;
    this.pointsDisplay.textContent = String(pts);
    this.btnReset.disabled = unlocked.size === 0;

    for (const line of this.lineEls) {
      const parentOk = line.fromId === 'center' || unlocked.has(line.fromId);
      const childOk = unlocked.has(line.toId);
      if (parentOk && childOk) {
        line.el.setAttribute('stroke', line.color);
        line.el.setAttribute('stroke-width', '6');
        line.el.setAttribute('opacity', '1');
      } else if (parentOk) {
        line.el.setAttribute('stroke', line.color);
        line.el.setAttribute('stroke-width', '4');
        line.el.setAttribute('opacity', '0.45');
      } else {
        line.el.setAttribute('stroke', '#cbd5e1');
        line.el.setAttribute('stroke-width', '4');
        line.el.setAttribute('opacity', '0.6');
      }
    }

    for (const node of TECH_NODES) {
      const btn = this.nodeEls.get(node.id);
      if (!btn) continue;
      const isUnlocked = unlocked.has(node.id);
      const isAvailable = canUnlockNode(node.id, unlocked, pts);
      const isSelected = this.selectedId === node.id;

      btn.classList.toggle('unlocked', isUnlocked);
      btn.classList.toggle('available', isAvailable);
      btn.classList.toggle('locked', !isUnlocked && !isAvailable);
      btn.classList.toggle('selected', isSelected);
    }

    const sel = TECH_NODE_MAP.get(this.selectedId)!;
    const branchMeta = TECH_BRANCH_META[sel.branch];
    this.inspectorBranch.textContent = branchMeta.label;
    this.inspectorBranch.style.background = branchMeta.color;
    this.inspectorName.textContent = `${sel.name} (${sel.cost} 星核)`;
    this.inspectorDesc.textContent = sel.desc;

    if (unlocked.has(sel.id)) {
      this.btnUnlock.textContent = '✓ 已習得';
      this.btnUnlock.disabled = true;
    } else if (canUnlockNode(sel.id, unlocked, pts)) {
      this.btnUnlock.textContent = `解鎖 (${sel.cost} 星核)`;
      this.btnUnlock.disabled = false;
    } else {
      const reqOk =
        sel.requires.length === 0 || sel.requires.some((r) => unlocked.has(r));
      this.btnUnlock.textContent = reqOk ? `星核不足 (${sel.cost})` : '需先解鎖前置';
      this.btnUnlock.disabled = true;
    }
  }
}
