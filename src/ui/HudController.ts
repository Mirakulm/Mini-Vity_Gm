import { getHeroClassDef } from '../data/hero_classes';
import { RO_JOBS_DB } from '../data/jobs_db';
import {
  ALL_RO_MOB_LIST,
  RO_ELEMENT_META,
  RO_RACE_LABEL,
  RO_SIZE_META,
  type RoElementType,
} from '../data/mob_db';
import { getMaterialSellValue, type ProgressionStore } from '../progression/ProgressionStore';
import { HERO_CLASS_ORDER, type HeroClassId, type HudStateSnapshot, type PotionSlotIndex, type ZoneId } from '../types';
import { getZoneMeta, isZoneUnlockedInOfficialMode } from '../world/WorldMapRegistry';
import { iconSvg, resolveEmojiIcon, type UiIconName } from './icons';

export type BagTabId = 'loot' | 'cards' | 'codex';

export interface HudControllerActions {
  onUsePotion: (idx: PotionSlotIndex) => void;
  onToggleSkillPage: () => void;
  onGmAddLevels: () => void;
  onGmAddCores: () => void;
  onGmFullRestore: () => void;
  onGmSpawnBoss: () => void;
  onTestModeChanged: (testMode: boolean) => void;
  onRefillPotions: () => void;
  onMaterialsSold: (res: { itemsSold: number; goldGained: number; bonusCores: number }) => void;
  onPartyChanged: () => void;
  onStoryAcceptedAndPartyChanged: () => void;
  onClaimChapter1TurnIn: () => void;
  onTeleportFromCodex: (zoneId: ZoneId) => void;
  onOpenWorldMap: () => void;
  getHeroAvatarUrl: (cid: HeroClassId) => string;
  getMobSpriteMeta: (mobId: number) => {
    sheetUrl: string;
    frames: number;
    frameWidth: number;
    frameHeight: number;
  };
}

const ALLY_ROLE_META: Record<HeroClassId, { tag: string; desc: string }> = {
  knight: { tag: `${iconSvg('shield', 'ui-ico-xs ui-ico-inline')}坦克扛怪`, desc: '貼近魔物吸引仇恨、施展烈焰迴旋斬，並為主角提供 +15% 全體減傷！' },
  priest: { tag: `${iconSvg('heart', 'ui-ico-xs ui-ico-emerald ui-ico-inline')}神聖補師`, desc: '血量低於 72% 時施放聖光全隊治癒，並以神聖聖光打擊鄰近魔物。' },
  mage: { tag: `${iconSvg('orb', 'ui-ico-xs ui-ico-thunder ui-ico-inline')}元素砲台`, desc: '遠程投擲爆發火球彈與感電法術轟擊大範圍怪物群。' },
  archer: { tag: `${iconSvg('bow', 'ui-ico-xs ui-ico-wind ui-ico-inline')}疾風狙擊`, desc: '遠程疾風箭矢連射，協助清場與高暴擊壓制菁英怪。' },
  assassin: { tag: `${iconSvg('sword', 'ui-ico-xs ui-ico-danger ui-ico-inline')}暗影連擊`, desc: '高速貼近目標發動高頻雙刃斬擊，協助搶殺紅圈外敵人。' },
  ninja: { tag: `${iconSvg('shuriken', 'ui-ico-xs ui-ico-gold ui-ico-inline')}忍法爆發`, desc: '疾風苦無配幻影斬協助全隊壓低首領與菁英怪血線。' },
};

const CODEX_ELEM_FILTERS: Array<{ id: string; label: string; icon?: UiIconName }> = [
  { id: 'all', label: '全部' },
  { id: 'unlocked', label: '已點亮' },
  { id: 'boss', label: 'MVP首領', icon: 'crown' },
  { id: 'wind', label: '風' },
  { id: 'water', label: '水' },
  { id: 'fire', label: '火' },
  { id: 'earth', label: '地' },
  { id: 'poison', label: '毒' },
  { id: 'holy', label: '聖' },
  { id: 'shadow', label: '暗' },
  { id: 'ghost', label: '念' },
  { id: 'undead', label: '不死' },
  { id: 'neutral', label: '無' },
];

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
  private readonly bagTabBtns: Record<BagTabId, HTMLButtonElement>;

  private readonly npcModalEl: HTMLElement;
  private readonly npcTitleEl: HTMLElement;
  private readonly npcBodyEl: HTMLElement;
  private readonly npcActionsEl: HTMLElement;
  private readonly closeNpcBtn: HTMLButtonElement;

  private readonly partyModalEl: HTMLElement;
  private readonly partyBodyModalEl: HTMLElement;
  private readonly closePartyBtn: HTMLButtonElement;

  private activeBagTab: BagTabId = 'loot';
  private codexQuery = '';
  private codexFilter = 'all';
  private lastBagSig = '';
  private lastPartySig = '';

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
    this.bagTabBtns = {
      loot: document.getElementById('bag-tab-loot') as HTMLButtonElement,
      cards: document.getElementById('bag-tab-cards') as HTMLButtonElement,
      codex: document.getElementById('bag-tab-codex') as HTMLButtonElement,
    };

    this.npcModalEl = document.getElementById('npc-modal')!;
    this.npcTitleEl = document.getElementById('npc-modal-title')!;
    this.npcBodyEl = document.getElementById('npc-modal-body')!;
    this.npcActionsEl = document.getElementById('npc-modal-actions')!;
    this.closeNpcBtn = document.getElementById('btn-close-npc') as HTMLButtonElement;

    this.partyModalEl = document.getElementById('party-modal')!;
    this.partyBodyModalEl = document.getElementById('party-modal-body')!;
    this.closePartyBtn = document.getElementById('btn-close-party') as HTMLButtonElement;

    this.bindEvents();
    this.syncLayoutFromStore();
  }

  public isBagOpen(): boolean {
    return !this.bagModalEl.classList.contains('is-hidden');
  }

  public isNpcOpen(): boolean {
    return !this.npcModalEl.classList.contains('is-hidden');
  }

  public isPartyOpen(): boolean {
    return !this.partyModalEl.classList.contains('is-hidden');
  }

  public closeAllHudModals(): void {
    this.closeBag();
    this.closeNpcModal();
    this.closePartyModal();
  }

  public openBag(tab?: BagTabId): void {
    if (tab) this.activeBagTab = tab;
    this.lastBagSig = '';
    this.syncBagTabButtons();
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

  public closeNpcModal(): void {
    this.npcModalEl.classList.add('is-hidden');
    this.npcModalEl.setAttribute('aria-hidden', 'true');
  }

  public openPartyModal(): void {
    this.closeBag();
    this.closeNpcModal();
    this.renderPartyModal();
    this.partyModalEl.classList.remove('is-hidden');
    this.partyModalEl.setAttribute('aria-hidden', 'false');
  }

  public closePartyModal(): void {
    this.partyModalEl.classList.add('is-hidden');
    this.partyModalEl.setAttribute('aria-hidden', 'true');
  }

  public toggleCleanScreen(): void {
    this.store.toggleCleanScreen();
    this.syncLayoutFromStore();
  }

  public openNpcDialog(npcId: 'ellie' | 'recruiter'): void {
    if (npcId === 'recruiter') {
      this.openPartyModal();
      return;
    }
    this.closeBag();
    this.closePartyModal();

    const ch1 = this.store.state.chapter1;
    const step = ch1.step;
    const crystalCount = ch1.crystals.filter(Boolean).length;
    const heroClsName = getHeroClassDef(this.store.state.heroClass).name;

    this.npcTitleEl.innerHTML = `${iconSvg('chat', 'ui-ico-md ui-ico-sp ui-ico-inline')}巡林官艾莉 · 南風營地哨長`;

    let portraitHint = '「星核的波動正讓西北遺跡失衡⋯⋯冒險者，我們需要可靠的夥伴一起出發！」';
    let bodyLines: string[] = [];
    let actionButtonsHtml = '';

    if (step === 0) {
      portraitHint = `「歡迎來到南風安全營地，${heroClsName}！營火旁很安全，魔物不敢靠近。」`;
      bodyLines = [
        '近期西南邊界外圍與西北「古代風之遺跡」出現異動，三座風元素水晶正在過載共鳴，連帶驚動了北方聖殿高台的雷雲首領。',
        '接下序章委託後，別忘了找營火左側的【組隊招募官・雷恩】挑 2 位 AI 冒險夥伴（例如聖殿騎士坦護＋大主教補血），一起橫渡溪橋展開探索！',
      ];
      actionButtonsHtml = `
        <button type="button" id="npc-act-accept" class="npc-primary-btn ui-ico-btn">${iconSvg('sparkles', 'ui-ico-sm')}接受《星核裂隙・序章》並整編出發</button>
        <button type="button" id="npc-act-party" class="npc-secondary-btn ui-ico-btn">${iconSvg('party', 'ui-ico-sm')}先去挑選 AI 夥伴</button>
      `;
    } else if (step === 1) {
      portraitHint = `「失衡風晶共振進度：${crystalCount} / 3 座」`;
      bodyLines = [
        '從營地向東北跨過木橋來到微風廣場，再沿著石道往西北方向即可抵達「古代風之遺跡」。',
        '靠近紫色水晶點擊或揮砍（按 F）即可共鳴校準——請注意，水晶激活時會吸引遺跡伏兵包圍，記得注意閃避！',
      ];
      actionButtonsHtml = `
        <button type="button" id="npc-act-ok" class="npc-primary-btn">知道了，繼續探索風之遺跡</button>
        <button type="button" id="npc-act-party" class="npc-secondary-btn ui-ico-btn">${iconSvg('party', 'ui-ico-sm')}調整 AI 隊伍 (${this.store.state.partyCompanions.length}/2)</button>
      `;
    } else if (step === 2) {
      const doneChest = ch1.ruinsChestOpened ? `${iconSvg('check', 'ui-ico-xs ui-ico-emerald ui-ico-inline')}已開啟` : `${iconSvg('orb', 'ui-ico-xs ui-ico-slate ui-ico-inline')}未開啟`;
      const doneElite = ch1.eliteKilled ? `${iconSvg('check', 'ui-ico-xs ui-ico-emerald ui-ico-inline')}已擊破` : `${iconSvg('orb', 'ui-ico-xs ui-ico-slate ui-ico-inline')}未擊破`;
      portraitHint = '「三座元素水晶已完全共鳴！遺跡中央封印剛解開！」';
      bodyLines = [
        `遺跡黃金秘寶箱：${doneChest}　｜　遺跡菁英守衛：${doneElite}`,
        '請打開遺跡核心寶箱並擊敗出現的菁英守衛，即可打通前往北方雷雲聖殿高台的最後防線！',
      ];
      actionButtonsHtml = `
        <button type="button" id="npc-act-ok" class="npc-primary-btn">前往處理遺跡秘寶與守衛</button>
      `;
    } else if (step === 3) {
      portraitHint = '「幹得好！最後的威脅就在北方寬闊石階上的【雷雲聖殿高台】！」';
      bodyLines = [
        '沿著中軸大石階一路向北登上聖殿王座高台（高台地形十分開闊），與 AI 隊友合力躲開紅圈落雷並淨化區域 Boss！',
        '擊敗首領後記得回到營火旁找我領取《序章》星核獎勵與星幣！',
      ];
      actionButtonsHtml = `
        <button type="button" id="npc-act-ok" class="npc-primary-btn">前往北方聖殿高台討伐</button>
      `;
    } else if (step === 4) {
      portraitHint = '「太震撼了！高台上的雷暴裂隙已經平息！」';
      bodyLines = [
        '多虧你與夥伴們的團隊合作，整個南風高地再度恢復了粉彩晴空與和平。',
        '接下來點擊右上角小地圖（或按 M）即可前往盧恩米德加茲 42 區大世界自由探險、蒐集 259 隻魔物卡片與材料！',
      ];
      actionButtonsHtml = `
        <button type="button" id="npc-act-turnin" class="npc-primary-btn npc-gold-btn ui-ico-btn">${iconSvg('chest', 'ui-ico-sm')}完成序章回報 (+480 EXP · +4★ · +350 星幣)</button>
      `;
    } else {
      portraitHint = '「南風高地的序章只是旅途起點——42 區大陸正等著你探索！」';
      bodyLines = [
        '你已成功完成《第一章：星核裂隙・序章》！目前已有超過 259 種 RO 魔物與 BOSS 棲息於世界各地圖（翡翠海灣、斐揚粉櫻林、夢羅克大漠、托爾熔心窟與奧丁神殿等）。',
        '在行囊圖鑑（按 B）中可以隨時查看怪物掉落卡片與一鍵售出戰利品材料；若在測試模式下（右上抽屜），更可直接瞬移 42 區任意位置。',
      ];
      actionButtonsHtml = `
        <button type="button" id="npc-act-worldmap" class="npc-primary-btn ui-ico-btn">${iconSvg('map', 'ui-ico-sm')}開啟 42 區大世界地圖</button>
        <button type="button" id="npc-act-party" class="npc-secondary-btn ui-ico-btn">${iconSvg('party', 'ui-ico-sm')}更換 AI 夥伴陣容</button>
      `;
    }

    this.npcBodyEl.innerHTML = `
      <div class="npc-profile-banner">
        <img class="npc-avatar" src="${this.actions.getHeroAvatarUrl('archer')}" alt="巡林官艾莉" />
        <div class="npc-quote">${portraitHint}</div>
      </div>
      <div class="npc-story-paras">
        ${bodyLines.map((line) => `<p>${line}</p>`).join('')}
      </div>
    `;
    this.npcActionsEl.innerHTML = actionButtonsHtml;

    this.npcActionsEl.querySelector('#npc-act-accept')?.addEventListener('click', () => {
      this.store.acceptChapter1FromEllie();
      this.actions.onStoryAcceptedAndPartyChanged();
      this.closeNpcModal();
    });
    this.npcActionsEl.querySelector('#npc-act-turnin')?.addEventListener('click', () => {
      this.actions.onClaimChapter1TurnIn();
      this.closeNpcModal();
    });
    this.npcActionsEl.querySelector('#npc-act-party')?.addEventListener('click', () => {
      this.openPartyModal();
    });
    this.npcActionsEl.querySelector('#npc-act-worldmap')?.addEventListener('click', () => {
      this.closeNpcModal();
      this.actions.onOpenWorldMap();
    });
    this.npcActionsEl.querySelector('#npc-act-ok')?.addEventListener('click', () => {
      this.closeNpcModal();
    });

    this.npcModalEl.classList.remove('is-hidden');
    this.npcModalEl.setAttribute('aria-hidden', 'false');
  }

  private renderPartyModal(): void {
    const heroCid = this.store.state.heroClass;
    const heroDef = getHeroClassDef(heroCid);
    const activeAllies = this.store.state.partyCompanions;
    const candidates = HERO_CLASS_ORDER.filter((cid) => cid !== heroCid);

    const activeChipsHtml = [
      `<span class="party-slot-pill is-leader">${iconSvg('crown', 'ui-ico-xs ui-ico-inline')}隊長：${heroDef.name}</span>`,
      ...[0, 1].map((slot) => {
        const cid = activeAllies[slot];
        if (!cid) return `<span class="party-slot-pill is-empty">＋ 空位 ${slot + 1}</span>`;
        const cDef = getHeroClassDef(cid);
        return `<span class="party-slot-pill is-filled">${iconSvg('party', 'ui-ico-xs ui-ico-inline')}${cDef.name} · ${ALLY_ROLE_META[cid].tag}</span>`;
      }),
    ].join('');

    const cardsHtml = candidates
      .map((cid) => {
        const cDef = getHeroClassDef(cid);
        const role = ALLY_ROLE_META[cid];
        const recruited = activeAllies.includes(cid);
        const full = !recruited && activeAllies.length >= 2;
        return `
          <button
            type="button"
            class="party-recruit-card${recruited ? ' is-recruited' : ''}${full ? ' is-full' : ''}"
            data-cid="${cid}"
          >
            <div class="prc-head">
              <img class="prc-avatar" src="${this.actions.getHeroAvatarUrl(cid)}" alt="${cDef.name}" />
              <div class="prc-titles">
                <div class="prc-name">${cDef.name} <small>${RO_JOBS_DB[cid].tierTitle}</small></div>
                <div class="prc-role">${role.tag}</div>
              </div>
              <span class="prc-badge">${recruited ? `${iconSvg('check', 'ui-ico-xs ui-ico-inline')}出戰中` : full ? '已滿員' : '＋招募'}</span>
            </div>
            <div class="prc-desc">${role.desc}</div>
          </button>
        `;
      })
      .join('');

    this.partyBodyModalEl.innerHTML = `
      <div class="party-active-strip">
        <div class="party-strip-title">當前冒險小隊編制（點擊下方職業即可上陣／替換，AI 夥伴會主動跟隨、施放技能與躲避紅圈）</div>
        <div class="party-slots-row">${activeChipsHtml}</div>
      </div>
      <div class="party-recruit-grid">${cardsHtml}</div>
      <div class="party-modal-footer">
        <button type="button" id="btn-party-dismiss-all" class="modal-sub-btn">解散所有夥伴（單人挑戰）</button>
        <button type="button" id="btn-party-recommended" class="npc-primary-btn ui-ico-btn">${iconSvg('thunder', 'ui-ico-sm')}一鍵推薦：坦克+補師組合</button>
      </div>
    `;

    this.partyBodyModalEl.querySelectorAll<HTMLButtonElement>('.party-recruit-card').forEach((btn) => {
      btn.addEventListener('click', () => {
        const cid = btn.dataset.cid as HeroClassId;
        if (!cid) return;
        const cur = [...this.store.state.partyCompanions];
        const idx = cur.indexOf(cid);
        if (idx !== -1) {
          cur.splice(idx, 1);
        } else if (cur.length < 2) {
          cur.push(cid);
        } else {
          cur.shift();
          cur.push(cid);
        }
        this.store.setPartyCompanions(cur);
        this.actions.onPartyChanged();
        this.renderPartyModal();
      });
    });

    this.partyBodyModalEl.querySelector('#btn-party-dismiss-all')?.addEventListener('click', () => {
      this.store.setPartyCompanions([]);
      this.actions.onPartyChanged();
      this.renderPartyModal();
    });

    this.partyBodyModalEl.querySelector('#btn-party-recommended')?.addEventListener('click', () => {
      const prefOrder: HeroClassId[] = ['knight', 'priest', 'archer', 'mage'];
      const rec = prefOrder.filter((c) => c !== heroCid).slice(0, 2);
      this.store.setPartyCompanions(rec);
      this.actions.onPartyChanged();
      this.renderPartyModal();
    });
  }

  private syncBagTabButtons(): void {
    (Object.keys(this.bagTabBtns) as BagTabId[]).forEach((t) => {
      this.bagTabBtns[t]?.classList.toggle('is-active', this.activeBagTab === t);
    });
    const unlocked = this.store.getCodexUnlockedCount();
    this.bagTabBtns.codex.innerHTML = `${iconSvg('book', 'ui-ico-sm')}魔物圖鑑 (${unlocked}/${ALL_RO_MOB_LIST.length})`;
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

    (Object.keys(this.bagTabBtns) as BagTabId[]).forEach((t) => {
      this.bagTabBtns[t]?.addEventListener('click', () => {
        this.activeBagTab = t;
        this.syncBagTabButtons();
        this.renderBagContent();
      });
    });

    this.closeNpcBtn.addEventListener('click', () => this.closeNpcModal());
    this.npcModalEl.addEventListener('click', (e) => {
      if (e.target === this.npcModalEl) this.closeNpcModal();
    });

    this.closePartyBtn.addEventListener('click', () => this.closePartyModal());
    this.partyModalEl.addEventListener('click', (e) => {
      if (e.target === this.partyModalEl) this.closePartyModal();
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
    this.testModeBtn.innerHTML = isTest
      ? `${iconSvg('flask', 'ui-ico-xs')}測試:10×`
      : `${iconSvg('sword', 'ui-ico-xs')}正式:1×`;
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
          return `<span class="ro-buff-chip" style="border-color:${b.color}"><i>${resolveEmojiIcon(b.icon, 'ui-ico-xs')}</i><em>${b.label}</em><b>${timeText}</b></span>`;
        })
        .join('');
    }

    // 2. Left Party Tab (Hero + Live 0..2 AI Companion HP bars + Recruit CTA)
    const partySig = `${snap.heroClass}:${snap.level}:${snap.hp}/${snap.maxHp}|` +
      snap.partyMembers.map((m) => `${m.classId}:${m.hp}/${m.maxHp}`).join(',');
    if (partySig !== this.lastPartySig) {
      this.lastPartySig = partySig;
      const heroHpPct = Math.max(0, Math.min(100, (snap.hp / Math.max(1, snap.maxHp)) * 100));
      const alliesHtml =
        snap.partyMembers.length > 0
          ? snap.partyMembers
              .map((m) => {
                const mPct = Math.max(0, Math.min(100, (m.hp / Math.max(1, m.maxHp)) * 100));
                return `
                  <div class="party-member-row">
                    <img class="pm-avatar" src="${m.avatarUrl}" alt="${m.name}" />
                    <div class="pm-info">
                      <div class="pm-head"><strong>${m.name}</strong><span>${m.roleLabel}</span></div>
                      <div class="pm-hp-track"><div class="pm-hp-fill" style="width:${mPct.toFixed(0)}%"></div></div>
                    </div>
                  </div>
                `;
              })
              .join('')
          : `<div class="party-empty-note">尚未招募隊友（最多 2 名 AI 協戰）</div>`;

      this.partyBodyEl.innerHTML = `
        <div class="party-member-row is-leader">
          <img class="pm-avatar" src="${snap.heroAvatarUrl}" alt="${snap.heroClassName}" />
          <div class="pm-info">
            <div class="pm-head"><strong>${iconSvg('crown', 'ui-ico-xs ui-ico-gold')}${snap.heroClassName}</strong><span>Lv.${snap.level}</span></div>
            <div class="pm-hp-track"><div class="pm-hp-fill" style="width:${heroHpPct.toFixed(0)}%"></div></div>
          </div>
        </div>
        ${alliesHtml}
        <button type="button" id="btn-open-party-modal" class="party-manage-btn ui-ico-btn">
          ${iconSvg('party', 'ui-ico-xs')}編隊 / 招募 (${snap.partyMembers.length}/2)
        </button>
      `;

      this.partyBodyEl.querySelector('#btn-open-party-modal')?.addEventListener('click', () => {
        this.openPartyModal();
      });
    }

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

    // 5. Only refresh Bag Loot/Cards when counts actually changed (never clobber Codex scroll/input!)
    if (this.isBagOpen() && this.activeBagTab !== 'codex') {
      const matTotal = Object.values(this.store.state.materials).reduce((a, b) => a + b, 0);
      const sig = `${this.activeBagTab}:${snap.gold}:${snap.starCores}:${matTotal}:${this.store.state.collectedCards.length}:${this.store.state.potions.hp},${this.store.state.potions.sp},${this.store.state.potions.awake}`;
      if (sig !== this.lastBagSig) {
        this.lastBagSig = sig;
        this.renderBagContent();
      }
    }
  }

  private renderBagContent(): void {
    this.syncBagTabButtons();
    const s = this.store.state;

    if (this.activeBagTab === 'loot') {
      const p = s.potions;
      const matEntries = Object.entries(s.materials)
        .filter(([, cnt]) => cnt > 0)
        .sort((a, b) => getMaterialSellValue(b[0]) * b[1] - getMaterialSellValue(a[0]) * a[1]);
      let totalSellGold = 0;
      let totalMatCount = 0;
      for (const [name, cnt] of matEntries) {
        totalMatCount += cnt;
        totalSellGold += getMaterialSellValue(name) * cnt;
      }

      this.bagBodyEl.innerHTML = `
        <div class="bag-currency-row">
          <span class="bag-pill">${iconSvg('coin', 'ui-ico-xs ui-ico-gold ui-ico-inline')}Zeny / 星幣：<strong>${s.gold}</strong></span>
          <span class="bag-pill">${iconSvg('star', 'ui-ico-xs ui-ico-gold ui-ico-inline')}星核點數：<strong>${s.starCores}</strong></span>
          <span class="bag-pill">${iconSvg('book', 'ui-ico-xs ui-ico-sp ui-ico-inline')}圖鑑點亮：<strong>${this.store.getCodexUnlockedCount()} / ${ALL_RO_MOB_LIST.length}</strong></span>
        </div>

        <div class="bag-section-title">補給藥水庫存（支援戰鬥中按 Z / X / C 使用）</div>
        <div class="bag-potion-grid">
          <div class="bag-item-card">
            <div class="bi-head"><span class="ui-ico-btn">${iconSvg('potionHp', 'ui-ico-sm ui-ico-hp')}赤紅藥水</span><b>×${p.hp}</b></div>
            <div class="bi-desc">瞬間回復 35% MaxHP（受快速回復與神聖庇佑加成）。</div>
          </div>
          <div class="bag-item-card">
            <div class="bi-head"><span class="ui-ico-btn">${iconSvg('potionSp', 'ui-ico-sm ui-ico-sp')}湛藍藥水</span><b>×${p.sp}</b></div>
            <div class="bi-desc">瞬間回復 40% MaxSP，續航放招不斷魔。</div>
          </div>
          <div class="bag-item-card">
            <div class="bi-head"><span class="ui-ico-btn">${iconSvg('potionAwake', 'ui-ico-sm ui-ico-awake')}覺醒藥水</span><b>×${p.awake}</b></div>
            <div class="bi-desc">25 秒內攻擊速度 +22%、移動速度 +12%。</div>
          </div>
        </div>
        <div class="bag-actions-row">
          <button type="button" id="btn-bag-refill" class="modal-sub-btn ui-ico-btn">${iconSvg('sparkles', 'ui-ico-xs ui-ico-sp')}冒險補給站：免費補滿藥水</button>
          <button
            type="button"
            id="btn-bag-sell-all"
            class="modal-sub-btn bag-sell-btn ui-ico-btn"
            ${totalMatCount <= 0 ? 'disabled' : ''}
          >
            ${iconSvg('coin', 'ui-ico-xs ui-ico-gold')}一鍵售出全部材料 (${totalMatCount} 件 → +${totalSellGold} 星幣${totalMatCount >= 15 ? ` +${Math.floor(totalMatCount / 15)}★` : ''})
          </button>
        </div>

        <div class="bag-section-title">魔物專屬戰利品材料（共 ${matEntries.length} 種 / ${totalMatCount} 件，每滿 15 件加贈 1★星核）</div>
        <div class="bag-materials-grid">
          ${
            matEntries.length > 0
              ? matEntries
                  .map(
                    ([name, cnt]) => `
                    <div class="bag-mat-chip">
                      <span class="bm-name">${iconSvg('chest', 'ui-ico-xs ui-ico-gold ui-ico-inline')}${name}</span>
                      <span class="bm-meta"><b>×${cnt}</b> · ${iconSvg('coin', 'ui-ico-xs ui-ico-gold')}${getMaterialSellValue(name)}/件</span>
                    </div>
                  `,
                  )
                  .join('')
              : '<span class="bag-empty-hint">尚未拾獲專屬材料，前往世界各區擊殺魔物或打破營外木箱收集戰利品！</span>'
          }
        </div>
      `;

      this.bagBodyEl.querySelector('#btn-bag-refill')?.addEventListener('click', () => {
        this.actions.onRefillPotions();
        this.lastBagSig = '';
        this.renderBagContent();
      });
      this.bagBodyEl.querySelector('#btn-bag-sell-all')?.addEventListener('click', () => {
        const res = this.store.sellAllMaterials();
        if (res.itemsSold > 0) {
          this.actions.onMaterialsSold(res);
          this.lastBagSig = '';
          this.renderBagContent();
        }
      });
      return;
    }

    if (this.activeBagTab === 'cards') {
      const cardBonus = this.store.getCardCollectionBonus();
      const prof = this.store.getComputedProfile(s.heroClass);
      this.bagBodyEl.innerHTML = `
        <div class="cards-bonus-banner">
          <div class="cbb-title">${iconSvg('card', 'ui-ico-sm ui-ico-gold ui-ico-inline')}魔物卡片常駐共鳴加成（已收集 ${cardBonus.cards} / ${ALL_RO_MOB_LIST.length} 張）</div>
          <div class="cbb-stats">
            <span class="ui-ico-btn">${iconSvg('sword', 'ui-ico-xs ui-ico-gold')}ATK +${cardBonus.atkBonus}</span>
            <span class="ui-ico-btn">${iconSvg('orb', 'ui-ico-xs ui-ico-thunder')}MATK +${cardBonus.matkBonus}</span>
            <span class="ui-ico-btn">${iconSvg('heart', 'ui-ico-xs ui-ico-hp')}MaxHP +${cardBonus.hpBonus}</span>
            <span class="ui-ico-btn">${iconSvg('burst', 'ui-ico-xs ui-ico-fire')}CRIT +${(cardBonus.critBonusPct * 100).toFixed(1)}%</span>
            <span class="ui-ico-btn">${iconSvg('gem', 'ui-ico-xs ui-ico-sp')}寶石套裝：${prof.activeGemSet?.bonus.title ?? '未成套'}</span>
          </div>
        </div>
        <div class="bag-section-title">已解鎖魔物卡片（擊倒魔物／MVP 獨立機率掉落，每張加贈 +1★星核）</div>
        <div class="bag-cards-grid">
          ${
            s.collectedCards.length > 0
              ? s.collectedCards.map((c) => `<span class="bag-card-chip">${iconSvg('card', 'ui-ico-xs ui-ico-gold ui-ico-inline')}${c}</span>`).join('')
              : '<span class="bag-empty-hint">尚未獲得魔物卡片，前往 42 區大世界討伐魔物與 MVP 首領吧！</span>'
          }
        </div>
      `;
      return;
    }

    // Tab 3: Full 259-Mob RO Codex with WebP Frame-0 sprite previews & search/filters
    const q = this.codexQuery.trim().toLowerCase();
    const filtered = ALL_RO_MOB_LIST.filter((mob) => {
      const kills = s.mobKills[mob.id] ?? 0;
      if (this.codexFilter === 'unlocked' && kills <= 0) return false;
      if (this.codexFilter === 'boss' && !mob.isBoss) return false;
      if (
        this.codexFilter !== 'all' &&
        this.codexFilter !== 'unlocked' &&
        this.codexFilter !== 'boss' &&
        mob.element.type !== (this.codexFilter as RoElementType)
      ) {
        return false;
      }
      if (!q) return true;
      const zMeta = getZoneMeta(mob.zone);
      return (
        mob.name.toLowerCase().includes(q) ||
        String(mob.id).includes(q) ||
        zMeta.name.toLowerCase().includes(q) ||
        RO_RACE_LABEL[mob.race].includes(q) ||
        mob.drops.some((d) => d.name.toLowerCase().includes(q))
      );
    });

    const filterBtnsHtml = CODEX_ELEM_FILTERS.map(
      (f) =>
        `<button type="button" class="codex-filter-btn ui-ico-btn${this.codexFilter === f.id ? ' is-active' : ''}" data-filter="${f.id}">${f.icon ? iconSvg(f.icon, 'ui-ico-xs') : ''}${f.label}</button>`,
    ).join('');

    const cardsHtml = filtered
      .map((mob) => {
        const kills = s.mobKills[mob.id] ?? 0;
        const unlocked = kills > 0;
        const eMeta = RO_ELEMENT_META[mob.element.type];
        const zMeta = getZoneMeta(mob.zone);
        const spr = this.actions.getMobSpriteMeta(mob.id);
        const scale = Math.min(54 / Math.max(1, spr.frameWidth), 54 / Math.max(1, spr.frameHeight));
        const drawW = Math.max(18, Math.round(spr.frameWidth * scale));
        const drawH = Math.max(18, Math.round(spr.frameHeight * scale));
        const canWarp =
          s.testMode || isZoneUnlockedInOfficialMode(mob.zone, s.level, s.visitedZones);

        const dropsHtml = mob.drops
          .map((d) => {
            const hasCard = d.isCard && s.collectedCards.includes(d.name);
            const dropIcon = d.isCard ? 'card' : d.kind === 'core' ? 'gem' : 'chest';
            return `<span class="cd-drop${d.isCard ? ' is-card' : ''}${hasCard ? ' is-owned' : ''}">${iconSvg(dropIcon, 'ui-ico-xs ui-ico-inline')}${d.name} <em>${(d.rate * 100).toFixed(d.rate < 0.05 ? 1 : 0)}%</em></span>`;
          })
          .join('');

        return `
          <article class="codex-mob-card${unlocked ? ' is-unlocked' : ' is-silhouette'}${mob.isBoss ? ' is-boss' : ''}">
            <div class="cd-thumb-box">
              <div
                class="codex-sprite"
                style="width:${drawW}px;height:${drawH}px;background-image:url('${spr.sheetUrl}');background-size:${spr.frames * 100}% 100%"
              ></div>
              <span class="cd-elem-dot" style="background:${eMeta.stroke};color:${eMeta.color}">${eMeta.label}${mob.element.level}</span>
            </div>
            <div class="cd-body">
              <div class="cd-title-row">
                <strong>${mob.isBoss ? iconSvg('crown', 'ui-ico-xs ui-ico-gold ui-ico-inline') : ''}${mob.name}</strong>
                <span class="cd-id">Lv.${mob.level} · #${mob.id}</span>
              </div>
              <div class="cd-sub-row">
                <span>${RO_RACE_LABEL[mob.race]} / ${RO_SIZE_META[mob.size].label}型</span>
                <span>棲息：<b>${zMeta.name}</b></span>
                <span class="cd-kills">${unlocked ? `已討伐 ${kills} 隻` : '尚未遭遇'}</span>
              </div>
              <div class="cd-drops-row">${dropsHtml}</div>
            </div>
            <button
              type="button"
              class="cd-warp-btn ui-ico-btn${canWarp ? '' : ' is-locked'}"
              data-warp="${mob.zone}"
              ${canWarp ? '' : 'disabled'}
              title="${canWarp ? `立即前往 ${zMeta.name}` : `需探索解鎖或開啟測試模式`}"
            >${canWarp ? `${iconSvg('portal', 'ui-ico-xs')}前往` : `${iconSvg('lock', 'ui-ico-xs')}未解鎖`}</button>
          </article>
        `;
      })
      .join('');

    this.bagBodyEl.innerHTML = `
      <div class="codex-toolbar">
        <input
          id="bag-codex-search"
          type="search"
          class="codex-search-input"
          value="${this.codexQuery.replace(/"/g, '&quot;')}"
          placeholder="搜尋 259 隻魔物名稱 / 編號 / 地圖 / 掉落材料與卡片..."
        />
        <div class="codex-count-pill">符合：<strong>${filtered.length}</strong> / ${ALL_RO_MOB_LIST.length} 種</div>
      </div>
      <div class="codex-filter-strip">${filterBtnsHtml}</div>
      <div class="codex-grid">${cardsHtml || '<div class="bag-empty-hint">找不到符合條件的魔物，請試試其他關鍵字。</div>'}</div>
    `;

    const searchInput = this.bagBodyEl.querySelector('#bag-codex-search') as HTMLInputElement | null;
    if (searchInput) {
      searchInput.addEventListener('input', () => {
        this.codexQuery = searchInput.value;
        const pos = searchInput.selectionStart ?? searchInput.value.length;
        this.renderBagContent();
        const fresh = this.bagBodyEl.querySelector('#bag-codex-search') as HTMLInputElement | null;
        if (fresh) {
          fresh.focus();
          fresh.setSelectionRange(pos, pos);
        }
      });
    }

    this.bagBodyEl.querySelectorAll<HTMLButtonElement>('.codex-filter-btn').forEach((btn) => {
      btn.addEventListener('click', () => {
        this.codexFilter = btn.dataset.filter ?? 'all';
        this.renderBagContent();
      });
    });

    this.bagBodyEl.querySelectorAll<HTMLButtonElement>('.cd-warp-btn').forEach((btn) => {
      btn.addEventListener('click', () => {
        const zid = btn.dataset.warp;
        if (!zid) return;
        this.closeBag();
        this.actions.onTeleportFromCodex(zid);
      });
    });
  }
}
