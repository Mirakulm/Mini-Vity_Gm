import { getHeroClassDef } from '../data/hero_classes';
import { getRoMobById } from '../data/mob_db';
import {
  BLESSING_SHOP_ITEMS,
  POTION_SHOP_ITEMS,
  getBiomeMerchantMeta,
  getCardBonus,
  getWeaponListForClass,
  getWeaponRefineCost,
  type ShopBlessingDef,
} from '../data/weapons_db';
import type { ProgressionStore } from '../progression/ProgressionStore';
import type { BiomeId, HeroClassId } from '../types';

export interface ShopModalCallbacks {
  onFullRest: () => void;
  onApplyBlessing: (def: ShopBlessingDef) => void;
  onGearChanged: (toastText?: string) => void;
}

export class ShopModal {
  private readonly modalEl: HTMLElement;
  private readonly titleEl: HTMLElement;
  private readonly subEl: HTMLElement;
  private readonly bodyEl: HTMLElement;
  private readonly closeBtn: HTMLButtonElement;
  private open = false;
  private tab: 'supply' | 'weapon' = 'supply';
  private biome: BiomeId = 'prairie';
  private selectedClass: HeroClassId;
  private toastMsg = '';

  constructor(
    private readonly store: ProgressionStore,
    private readonly callbacks: ShopModalCallbacks,
  ) {
    this.modalEl = document.getElementById('shop-modal')!;
    this.titleEl = document.getElementById('shop-modal-title')!;
    this.subEl = document.getElementById('shop-modal-subtitle')!;
    this.bodyEl = document.getElementById('shop-modal-body')!;
    this.closeBtn = document.getElementById('btn-close-shop') as HTMLButtonElement;
    this.selectedClass = store.state.heroClass;

    this.closeBtn.addEventListener('click', () => this.close());
    this.modalEl.addEventListener('click', (e) => {
      if (e.target === this.modalEl) this.close();
    });
  }

  public isOpen(): boolean {
    return this.open;
  }

  public openModal(biome: BiomeId, defaultTab: 'supply' | 'weapon' = 'supply'): void {
    this.biome = biome;
    this.tab = defaultTab;
    this.selectedClass = this.store.state.heroClass;
    this.toastMsg = '';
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
    const merchant = getBiomeMerchantMeta(this.biome);
    this.titleEl.textContent = `🏪 ${merchant.roleTitle} · ${merchant.name}`;
    this.subEl.textContent = merchant.greet;

    const weaponTabHtml = this.renderWeaponTab();
    const supplyTabHtml = this.renderSupplyTab();

    this.bodyEl.innerHTML = `
      <div class="shop-top-bar">
        <div class="shop-tabs">
          <button type="button" class="ap-tab${this.tab === 'supply' ? ' is-active' : ''}" data-shop-tab="supply">🧪 藥水與祝福</button>
          <button type="button" class="ap-tab${this.tab === 'weapon' ? ' is-active' : ''}" data-shop-tab="weapon">⚔ 武器鍛造與插卡</button>
        </div>
        <div class="shop-gold">💰 <strong>${s.gold.toLocaleString()}</strong> G</div>
      </div>
      ${this.toastMsg ? `<div class="shop-toast">${this.toastMsg}</div>` : ''}
      ${this.tab === 'supply' ? supplyTabHtml : weaponTabHtml}
    `;

    this.bodyEl.querySelectorAll<HTMLButtonElement>('[data-shop-tab]').forEach((btn) => {
      btn.addEventListener('click', () => {
        this.tab = btn.dataset.shopTab === 'weapon' ? 'weapon' : 'supply';
        this.toastMsg = '';
        this.render();
      });
    });

    if (this.tab === 'supply') {
      this.bindSupplyEvents();
    } else {
      this.bindWeaponEvents();
    }
  }

  private renderSupplyTab(): string {
    const potCards = POTION_SHOP_ITEMS.map((item) => {
      const held = this.store.state.potions[item.id];
      const canBuy = this.store.state.gold >= item.cost;
      return `
        <div class="shop-card">
          <div class="shop-card-icon">${item.icon}</div>
          <div class="shop-card-info">
            <div class="shop-card-name">${item.name}</div>
            <div class="shop-card-desc">${item.desc} · 持有 ${held}</div>
          </div>
          <button type="button" class="shop-buy-btn${canBuy ? '' : ' is-disabled'}" data-buy-pot="${item.id}">${item.cost} G</button>
        </div>
      `;
    }).join('');

    const blessCards = BLESSING_SHOP_ITEMS.map((b) => {
      const canBuy = this.store.state.gold >= b.cost;
      return `
        <div class="shop-card">
          <div class="shop-card-icon">${b.icon}</div>
          <div class="shop-card-info">
            <div class="shop-card-name" style="color:${b.color}">${b.name}</div>
            <div class="shop-card-desc">${b.desc}</div>
          </div>
          <button type="button" class="shop-buy-btn${canBuy ? '' : ' is-disabled'}" data-buy-bless="${b.id}">${b.cost} G</button>
        </div>
      `;
    }).join('');

    return `
      <div class="shop-rest-banner">
        <div>
          <strong>🔥 驛站安全休憩</strong>
          <div class="shop-card-desc">於傳送安全點免費恢復全隊生命、魔力與冷卻時間</div>
        </div>
        <button type="button" class="ap-action-btn" id="shop-rest-btn">免費休憩回滿</button>
      </div>
      <div class="shop-sec-title">補給藥水</div>
      <div class="shop-grid">${potCards}</div>
      <div class="shop-sec-title">限時法陣祝福（全隊生效）</div>
      <div class="shop-grid">${blessCards}</div>
    `;
  }

  private renderWeaponTab(): string {
    const s = this.store.state;
    const roster: Array<{ cid: HeroClassId; role: string }> = [
      { cid: s.heroClass, role: '主角' },
      ...s.partyCompanions.map((cid, idx) => ({ cid, role: `隊友${idx + 1}` })),
    ];
    if (!roster.some((r) => r.cid === this.selectedClass)) {
      this.selectedClass = s.heroClass;
    }

    const cid = this.selectedClass;
    const wSave = this.store.getWeaponSave(cid);
    const wb = this.store.getWeaponBonus(cid);
    const refCost = getWeaponRefineCost(wSave.tier, wSave.refine);
    const weapons = getWeaponListForClass(cid);

    const charTabs = roster
      .map((r) => `<button type="button" class="ap-chip${r.cid === cid ? ' is-active' : ''}" data-wp-char="${r.cid}">${r.role}・${getHeroClassDef(r.cid).name}</button>`)
      .join('');

    const slotHtml = ([0, 1] as const)
      .map((slotIdx) => {
        const cardMobId = wSave.cards[slotIdx];
        const cardOptions = s.collectedCardIds
          .map((mid) => {
            const mob = getRoMobById(mid);
            const cb = getCardBonus(mid);
            return `<option value="${mid}"${cardMobId === mid ? ' selected' : ''}>${mob.name}卡（${cb.label}）</option>`;
          })
          .join('');
        const label = cardMobId !== null ? `${getRoMobById(cardMobId).name}卡` : '空卡槽';
        return `
          <div class="shop-card-slot">
            <div class="shop-slot-title">卡槽 ${slotIdx + 1}：<strong>${label}</strong></div>
            <div class="shop-slot-ctrl">
              <select class="shop-select" data-card-slot="${slotIdx}">
                <option value="">-- 選擇已獲得卡片 --</option>
                ${cardOptions}
              </select>
              ${cardMobId !== null ? `<button type="button" class="ap-chip" data-unsocket="${slotIdx}">卸下</button>` : ''}
            </div>
          </div>
        `;
      })
      .join('');

    const tierCards = weapons
      .map((w) => {
        const owned = wSave.tier >= w.tier;
        const locked = s.level < w.unlockLv && !s.testMode;
        const affordable = s.gold >= w.costGold;
        const btnText = wSave.tier === w.tier ? '裝備中' : owned ? '已超越' : locked ? `需 Lv.${w.unlockLv}` : `${w.costGold} G`;
        return `
          <div class="shop-card${wSave.tier === w.tier ? ' is-equipped' : ''}">
            <div class="shop-card-info">
              <div class="shop-card-name" style="color:${w.color}">T${w.tier} · ${w.name}</div>
              <div class="shop-card-desc">ATK +${w.atk} / MATK +${w.matk} · 暴擊 +${Math.round(w.critPct * 100)}% · 攻速 +${Math.round(w.aspdPct * 100)}%</div>
              <div class="shop-card-effect">${w.effectLabel}</div>
            </div>
            <button type="button" class="shop-buy-btn${owned || locked || !affordable ? ' is-disabled' : ''}" data-buy-wp="${w.tier}">${btnText}</button>
          </div>
        `;
      })
      .join('');

    return `
      <div class="ap-row" style="margin-bottom:8px">${charTabs}</div>
      <div class="shop-equipped-box">
        <div>
          <div class="shop-equipped-name" style="color:${wb.color}">${wb.name}（T${wb.tier}）</div>
          <div class="shop-card-desc">ATK +${wb.atk} · MATK +${wb.matk} · HP +${wb.maxHp} · 暴擊 +${Math.round(wb.critPct * 100)}% · 首領傷 +${Math.round(wb.bossDmgPct * 100)}%</div>
          <div class="shop-card-effect">${wb.effectLabel}${wb.cardNames.length ? ` · 鑲嵌：${wb.cardNames.join(' / ')}` : ''}</div>
        </div>
        <button type="button" class="ap-action-btn${wSave.refine >= 15 || s.gold < refCost ? ' is-disabled' : ''}" id="shop-refine-btn">
          ${wSave.refine >= 15 ? '已達 +15' : `精煉 +1（${refCost} G）`}
        </button>
      </div>
      <div class="shop-sec-title">武器卡片鑲嵌（已收集 ${s.collectedCardIds.length} 張稀有卡片）</div>
      <div class="shop-slots-grid">${slotHtml}</div>
      <div class="shop-sec-title">鍛造與更換武器</div>
      <div class="shop-grid">${tierCards}</div>
    `;
  }

  private bindSupplyEvents(): void {
    this.bodyEl.querySelector('#shop-rest-btn')?.addEventListener('click', () => {
      this.callbacks.onFullRest();
      this.toastMsg = '✦ 全隊已在安全驛站恢復滿血、滿魔與技能冷卻！';
      this.render();
    });
    this.bodyEl.querySelectorAll<HTMLButtonElement>('[data-buy-pot]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const id = btn.dataset.buyPot as 'hp' | 'sp' | 'awake';
        const item = POTION_SHOP_ITEMS.find((p) => p.id === id);
        if (!item) return;
        if (this.store.buyPotionBundle(item.id, item.amount, item.cost)) {
          this.toastMsg = `已購買 ${item.name}！`;
          this.callbacks.onGearChanged();
        } else {
          this.toastMsg = `金幣不足（需要 ${item.cost} G）`;
        }
        this.render();
      });
    });
    this.bodyEl.querySelectorAll<HTMLButtonElement>('[data-buy-bless]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const def = BLESSING_SHOP_ITEMS.find((b) => b.id === btn.dataset.buyBless);
        if (!def) return;
        if (this.store.spendGold(def.cost)) {
          this.callbacks.onApplyBlessing(def);
          this.toastMsg = `已獲得全隊祝福「${def.name}」(${def.durationSec}s)！`;
        } else {
          this.toastMsg = `金幣不足（需要 ${def.cost} G）`;
        }
        this.render();
      });
    });
  }

  private bindWeaponEvents(): void {
    const cid = this.selectedClass;
    this.bodyEl.querySelectorAll<HTMLButtonElement>('[data-wp-char]').forEach((btn) => {
      btn.addEventListener('click', () => {
        this.selectedClass = btn.dataset.wpChar as HeroClassId;
        this.toastMsg = '';
        this.render();
      });
    });
    this.bodyEl.querySelectorAll<HTMLButtonElement>('[data-buy-wp]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const tier = Number(btn.dataset.buyWp) as 1 | 2 | 3 | 4 | 5 | 6;
        const res = this.store.buyOrEquipWeapon(cid, tier);
        if (res.ok) {
          this.toastMsg = `已鍛造並裝備 T${tier} 武器！`;
          this.callbacks.onGearChanged(this.toastMsg);
        } else {
          this.toastMsg = res.reason ?? '無法購買';
        }
        this.render();
      });
    });
    this.bodyEl.querySelector('#shop-refine-btn')?.addEventListener('click', () => {
      const res = this.store.refineWeapon(cid);
      if (res.ok) {
        this.toastMsg = `精煉成功！武器升至 +${res.refine}`;
        this.callbacks.onGearChanged(this.toastMsg);
      } else {
        this.toastMsg = res.reason ?? '無法精煉';
      }
      this.render();
    });
    this.bodyEl.querySelectorAll<HTMLSelectElement>('[data-card-slot]').forEach((sel) => {
      sel.addEventListener('change', () => {
        const slotIdx = Number(sel.dataset.cardSlot) as 0 | 1;
        if (!sel.value) {
          this.store.unsocketWeaponCard(cid, slotIdx);
          this.toastMsg = `已卸下卡槽 ${slotIdx + 1} 卡片`;
        } else {
          this.store.socketWeaponCard(cid, slotIdx, Number(sel.value));
          this.toastMsg = `已於卡槽 ${slotIdx + 1} 鑲嵌卡片！`;
        }
        this.callbacks.onGearChanged(this.toastMsg);
        this.render();
      });
    });
    this.bodyEl.querySelectorAll<HTMLButtonElement>('[data-unsocket]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const slotIdx = Number(btn.dataset.unsocket) as 0 | 1;
        this.store.unsocketWeaponCard(cid, slotIdx);
        this.toastMsg = `已卸下卡槽 ${slotIdx + 1} 卡片`;
        this.callbacks.onGearChanged(this.toastMsg);
        this.render();
      });
    });
  }
}
