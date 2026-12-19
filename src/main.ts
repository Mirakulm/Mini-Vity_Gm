import * as THREE from 'three';
import { V3Renderer, type QualityTier } from './core/Renderer';
import { createPastelEnvUniforms, updateAtmosphere } from './shaders/PastelAtmosphere';
import { createTileableNoiseTexture } from './shaders/PastelGroundPainter';
import { SouthwindHighlands } from './world/SouthwindHighlands';
import { ZONE_CONFIGS } from './world/ZoneConfigs';
import { loadActorSprites } from './entities/ActorSprites';
import { CombatOverlay2D } from './vfx/CombatOverlay2D';
import { CombatWorld3D } from './entities/CombatWorld3D';
import { FollowCamera3D } from './camera/FollowCamera3D';
import { InputManager } from './input/InputManager';
import { SoundManager } from './audio/SoundManager';
import { ProgressionStore } from './progression/ProgressionStore';
import { MinimapController } from './ui/MinimapController';
import { JobBuildModal } from './ui/JobBuildModal';
import { HudController } from './ui/HudController';
import { GmPanelController } from './ui/GmPanelController';
import { ClassSelectorController } from './ui/ClassSelectorController';
import { AppearanceModal } from './ui/AppearanceModal';
import { ShopModal } from './ui/ShopModal';
import { DIFFICULTY_META, ELEMENT_META, type SkillId } from './types';

function byId<T extends HTMLElement>(id: string): T {
  const el = document.getElementById(id);
  if (!el) throw new Error(`Missing required element #${id}`);
  return el as T;
}

const QUALITY_LABELS: Record<QualityTier, string> = {
  2: '畫質:高',
  1: '畫質:中',
  0: '畫質:低',
};

async function bootstrap(): Promise<void> {
  const gameRoot = byId<HTMLDivElement>('game-root');
  const canvas = byId<HTMLCanvasElement>('game-canvas');
  const overlayCanvas = byId<HTMLCanvasElement>('combat-overlay');

  const titleOverlay = byId<HTMLElement>('title-overlay');
  const combatHud = byId<HTMLDivElement>('combat-hud');
  const startBtn = byId<HTMLButtonElement>('btn-start-game');

  const heroLvEl = byId<HTMLElement>('hero-level');
  const heroAvatarBtn = byId<HTMLButtonElement>('btn-hero-avatar');
  const heroAvatarImgEl = byId<HTMLImageElement>('hero-avatar-img');
  const heroClassNameEl = byId<HTMLElement>('hero-class-name');
  const titleClassBarEl = byId<HTMLElement>('title-class-bar');
  const classModalEl = byId<HTMLElement>('class-modal');
  const classModalGridEl = byId<HTMLElement>('class-modal-grid');
  const closeClassModalBtn = byId<HTMLButtonElement>('btn-close-class');
  const elementBtn = byId<HTMLButtonElement>('btn-element');
  const safeZonePillEl = byId<HTMLElement>('safe-zone-pill');
  const heroAtkEl = byId<HTMLElement>('hero-atk');
  const hpFillEl = byId<HTMLDivElement>('hp-fill');
  const hpTextEl = byId<HTMLSpanElement>('hp-text');
  const spFillEl = byId<HTMLDivElement>('sp-fill');
  const spTextEl = byId<HTMLSpanElement>('sp-text');
  const expFillEl = byId<HTMLDivElement>('exp-fill');
  const jobExpFillEl = byId<HTMLDivElement>('job-exp-fill');
  const expMetaTextEl = byId<HTMLElement>('exp-meta-text');
  const perfBadgeEl = byId<HTMLElement>('perf-badge');

  const bossBarEl = byId<HTMLDivElement>('boss-bar');
  const bossNameEl = byId<HTMLSpanElement>('boss-name');
  const bossPhaseEl = byId<HTMLSpanElement>('boss-phase');
  const bossHpFillEl = byId<HTMLDivElement>('boss-hp-fill');
  const bossHpTextEl = byId<HTMLSpanElement>('boss-hp-text');

  const techTreeBtn = byId<HTMLButtonElement>('btn-tech-tree');
  const techBtnBadge = byId<HTMLElement>('tech-btn-badge');
  const zoomPresetBtn = byId<HTMLButtonElement>('btn-zoom-preset');
  const fieldLogEl = document.getElementById('field-log');
  const fieldToggleBtn = document.getElementById('field-toggle');
  const autoBtn = byId<HTMLButtonElement>('btn-auto');
  const moodBtn = byId<HTMLButtonElement>('btn-mood');
  const qualityBtn = byId<HTMLButtonElement>('btn-quality');
  const muteBtn = byId<HTMLButtonElement>('btn-mute');
  const resetSaveBtn = byId<HTMLButtonElement>('btn-reset-save');

  const leftQuestCardEl = document.querySelector('#ro-left-panel .ro-left-card') as HTMLElement;
  const questChapterTagEl = byId<HTMLElement>('quest-chapter-tag');
  const questRewardTagEl = byId<HTMLElement>('quest-reward-tag');
  const questTitleEl = byId<HTMLElement>('quest-title');
  const questFillEl = byId<HTMLDivElement>('quest-progress-fill');
  const questTextEl = byId<HTMLElement>('quest-progress-text');
  const claimQuestBtn = byId<HTMLButtonElement>('btn-claim-quest');
  const questGuideHintEl = byId<HTMLElement>('quest-guide-hint');

  const worldInteractBtn = byId<HTMLButtonElement>('btn-world-interact');
  const interactBtnLabelEl = byId<HTMLElement>('interact-btn-label');
  const interactBtnSubEl = byId<HTMLElement>('interact-btn-sub');

  const comboBadgeEl = byId<HTMLDivElement>('combo-badge');
  const comboCountEl = byId<HTMLSpanElement>('combo-count');
  const comboTimerFillEl = byId<HTMLDivElement>('combo-timer-fill');

  const joystickZone = byId<HTMLDivElement>('joystick-zone');
  const joystickBase = byId<HTMLDivElement>('joystick-base');
  const joystickKnob = byId<HTMLDivElement>('joystick-knob');
  const joystickHint = byId<HTMLDivElement>('joystick-hint');

  const attackBtn = byId<HTMLButtonElement>('btn-attack');
  const dodgeBtn = byId<HTMLButtonElement>('btn-dodge');
  const dodgeChargeBadge = byId<HTMLElement>('dodge-charge-badge');
  const skillNodes: Array<{
    id: SkillId;
    btn: HTMLButtonElement;
    icon: HTMLElement;
    lvTag: HTMLElement;
    label: HTMLElement;
    mask: HTMLElement;
    text: HTMLElement;
  }> = ([1, 2, 3, 4, 5] as SkillId[]).map((id) => {
    const btn = byId<HTMLButtonElement>(`btn-skill-${id}`);
    return {
      id,
      btn,
      icon: btn.querySelector('.skill-icon') as HTMLElement,
      lvTag: btn.querySelector('.skill-lv-tag') as HTMLElement,
      label: btn.querySelector('.btn-label') as HTMLElement,
      mask: btn.querySelector('.cd-mask') as HTMLElement,
      text: btn.querySelector('.cd-text') as HTMLElement,
    };
  });
  const dodgeMask = dodgeBtn.querySelector('.cd-mask') as HTMLElement;
  const dodgeText = dodgeBtn.querySelector('.cd-text') as HTMLElement;

  const progression = new ProgressionStore();
  const initialZone = progression.state.zoneId;

  const isMobileLikely =
    window.innerWidth <= 900 || (typeof navigator !== 'undefined' && navigator.maxTouchPoints > 0);
  const initialQuality: QualityTier = isMobileLikely ? 1 : 2;
  qualityBtn.textContent = QUALITY_LABELS[initialQuality];

  const renderer = new V3Renderer(canvas, initialQuality);
  const noiseTex = createTileableNoiseTexture(2026, 256);
  const env = createPastelEnvUniforms(noiseTex);
  env.uCutaway.value = 0;

  let curMood = 0;
  let targetMood = 0;
  updateAtmosphere(env, 0, curMood, initialZone);

  const world = new SouthwindHighlands(env, initialZone);
  renderer.bakeSunShadow(world.staticShadowGroup, env, 2048);

  const syncMoodButtonLabel = (): void => {
    const zCfg = ZONE_CONFIGS[world.zoneId] ?? ZONE_CONFIGS.southwind;
    moodBtn.textContent = targetMood > 0.5 ? zCfg.moodAltLabel : zCfg.moodPrimaryLabel;
    moodBtn.classList.toggle('is-active', targetMood > 0.5);
  };
  syncMoodButtonLabel();

  const sprites = await loadActorSprites(initialZone, progression.state.heroClass);
  const overlay = new CombatOverlay2D(overlayCanvas, 112);
  const sound = new SoundManager();
  const camRig = new FollowCamera3D(window.innerWidth / Math.max(1, window.innerHeight));

  const combat = new CombatWorld3D(world, env, sprites, overlay, sound, progression, {
    onCameraImpulse: (power, fovKick) => {
      camRig.addImpulse(power, fovKick);
    },
    onZoneChanged: (newZone) => {
      targetMood = 0;
      curMood = 0;
      lastBakedMood = 0;
      updateAtmosphere(env, elapsed, curMood, newZone);
      renderer.bakeSunShadow(world.staticShadowGroup, env, 2048);
      syncMoodButtonLabel();
    },
    onInteractNpc: (npcId) => {
      sound.unlock();
      if (jobModal.isOpen()) jobModal.close();
      if (minimap.isOpen()) minimap.closeTeleportModal();
      if (classSelector.isOpen()) classSelector.closeModal();
      if (npcId === 'merchant') {
        appearanceModal.close();
        shopModal.openModal(ZONE_CONFIGS[world.zoneId].biome, 'supply');
        return;
      }
      hudCtrl.openNpcDialog(npcId);
    },
    onBossPhase2: () => {
      targetMood = 1;
      syncMoodButtonLabel();
    },
  });

  // 140m Minimap Radar & 42-Zone Continent World Map Controller
  const minimap = new MinimapController(
    byId<HTMLElement>('minimap-card'),
    byId<HTMLElement>('minimap-zone-name'),
    byId<HTMLCanvasElement>('minimap-canvas'),
    byId<HTMLElement>('teleport-modal'),
    byId<HTMLElement>('teleport-zone-list'),
    byId<HTMLButtonElement>('btn-close-teleport'),
    progression,
    (targetZone) => {
      combat.warpToZone(targetZone);
    },
  );

  // 4-Tab RO World Job Build Modal Controller
  const jobModal = new JobBuildModal(progression, {
    onClassSwitchRequested: (cid) => {
      sound.unlock();
      if (combat.hero.classId === cid && !combat.getHudSnapshot().heroClassLoading) {
        updateHudDom();
        return;
      }
      void combat.switchHeroClass(cid).then(() => {
        jobModal.refreshAll();
        updateHudDom();
      });
    },
    onBuildMutated: (feedbackLabel) => {
      sound.playSkill1Ding();
      combat.syncStatsFromStore(false);
      const prof = progression.getComputedProfile(combat.hero.classId);
      if (prof.extraDodgeCharges > combat.hero.dodgeCharges) {
        combat.hero.dodgeCharges = prof.extraDodgeCharges;
      }
      if (feedbackLabel) {
        overlay.spawnDamage(combat.hero.x, combat.hero.y + 3.1, combat.hero.z, 0, {
          label: feedbackLabel,
          color: '#5eead4',
        });
      }
      updateHudDom();
    },
  });

  // RO Collapsible HUD, NPC Story, AI Party & 3-Tab Bag/Codex Controller
  const hudCtrl = new HudController(progression, {
    onUsePotion: (idx) => {
      sound.unlock();
      if (combat.usePotion(idx)) {
        updateHudDom();
      }
    },
    onToggleSkillPage: () => {
      sound.unlock();
      combat.toggleSkillPage();
      updateHudDom();
    },
    onGmAddLevels: () => {
      combat.gmAddLevels();
      if (jobModal.isOpen()) jobModal.refreshAll();
      updateHudDom();
    },
    onGmAddCores: () => {
      progression.addStarCores(5);
      sound.playLevelUp();
      overlay.spawnDamage(combat.hero.x, combat.hero.y + 3.2, combat.hero.z, 0, {
        label: 'GM +5★ 星核點數!',
        color: '#fde047',
      });
      if (jobModal.isOpen()) jobModal.refreshAll();
      updateHudDom();
    },
    onGmFullRestore: () => {
      combat.gmFullRestore();
      updateHudDom();
    },
    onGmSpawnBoss: () => {
      combat.gmSpawnOrRespawnBoss();
      updateHudDom();
    },
    onTestModeChanged: (testMode) => {
      sound.playSkill1Ding();
      overlay.spawnDamage(combat.hero.x, combat.hero.y + 3.1, combat.hero.z, 0, {
        label: testMode ? '🧪 測試模式啟動 (10× EXP + 42區全開)' : '⚔️ 切換至正式模式 (1× 原始倍率)',
        color: testMode ? '#fde047' : '#bae6fd',
      });
      updateHudDom();
    },
    onRefillPotions: () => {
      sound.playLevelUp();
      overlay.spawnDamage(combat.hero.x, combat.hero.y + 3.0, combat.hero.z, 0, {
        label: '✨ 冒險藥水補給完成!',
        color: '#4ade80',
      });
      updateHudDom();
    },
    onMaterialsSold: (res) => {
      sound.playLevelUp();
      const coreNote = res.bonusCores > 0 ? ` +${res.bonusCores}★` : '';
      overlay.spawnDamage(combat.hero.x, combat.hero.y + 3.1, combat.hero.z, 0, {
        label: `💰 售出 ${res.itemsSold} 材料 → +${res.goldGained}幣${coreNote}`,
        color: '#fde047',
      });
      updateHudDom();
    },
    onPartyChanged: () => {
      sound.playSkill1Ding();
      combat.syncPartyFromStore();
      updateHudDom();
    },
    onStoryAcceptedAndPartyChanged: () => {
      sound.playLevelUp();
      combat.syncPartyFromStore();
      overlay.spawnDamage(combat.hero.x, combat.hero.y + 3.25, combat.hero.z, 0, {
        label: '📜 序章接案! 前往西北風之遺跡探索',
        color: '#fde047',
      });
      updateHudDom();
    },
    onClaimChapter1TurnIn: () => {
      combat.claimActiveQuest();
      updateHudDom();
    },
    onTeleportFromCodex: (zoneId) => {
      hudCtrl.closeAllHudModals();
      combat.warpToZone(zoneId);
    },
    onOpenWorldMap: () => {
      hudCtrl.closeAllHudModals();
      minimap.openTeleportModal(world.zoneId);
    },
    getHeroAvatarUrl: (cid) => sprites.heroes.getAvatarUrl(cid),
    getMobSpriteMeta: (mobId) => {
      const m = sprites.mobSheets.getManifestEntry(mobId);
      return {
        sheetUrl: m?.sheetUrl ?? `./assets/mobs/${mobId}_sheet.webp`,
        frames: m?.frames ?? 1,
        frameWidth: m?.frameWidth ?? 96,
        frameHeight: m?.frameHeight ?? 96,
      };
    },
  });

  // Six Classes Switcher & Lazy Loader Controller
  const classSelector = new ClassSelectorController(
    progression.state.heroClass,
    titleClassBarEl,
    classModalEl,
    classModalGridEl,
    heroAvatarBtn,
    closeClassModalBtn,
    (cid) => sprites.heroes.getAvatarUrl(cid),
    (cid) => sprites.heroes.isClassReady(cid),
    (cid) => {
      sound.unlock();
      if (combat.hero.classId === cid && !combat.getHudSnapshot().heroClassLoading) {
        if (classSelector.isOpen()) classSelector.closeModal();
        return;
      }
      void combat.switchHeroClass(cid).then(() => {
        if (jobModal.isOpen()) jobModal.refreshAll();
        updateHudDom();
        if (classSelector.isOpen()) classSelector.closeModal();
      });
      updateHudDom();
    },
  );
  heroAvatarBtn.addEventListener('click', () => {
    if (jobModal.isOpen()) jobModal.close();
    hudCtrl.closeAllHudModals();
    if (minimap.isOpen()) minimap.closeTeleportModal();
  });

  let playing = false;

  const input = new InputManager({
    stageEl: canvas,
    joystickZone,
    joystickBase,
    joystickKnob,
    joystickHint,
    attackBtn,
    dodgeBtn,
    skillBtns: skillNodes.map((n) => ({ id: n.id, el: n.btn })),
    onFirstInteract: () => {
      sound.unlock();
    },
    onStageTap: (clientX, clientY) => {
      if (!playing) return false;
      return combat.tryInteractAtScreenPoint(
        clientX,
        clientY,
        camRig.camera,
        window.innerWidth,
        window.innerHeight,
      );
    },
  });
  input.setEnabled(false);

  const syncSize = (): void => {
    window.scrollTo(0, 0);
    const w = Math.max(1, window.innerWidth);
    const h = Math.max(1, window.innerHeight);
    renderer.resize(w, h);
    overlay.resize(w, h);
    camRig.resize(w, h);
  };
  syncSize();
  window.addEventListener('resize', syncSize);

  const anyModalOpen = (): boolean =>
    jobModal.isOpen() ||
    hudCtrl.isBagOpen() ||
    hudCtrl.isNpcOpen() ||
    hudCtrl.isPartyOpen() ||
    minimap.isOpen() ||
    classSelector.isOpen() ||
    appearanceModal.isOpen() ||
    shopModal.isOpen();

  canvas.addEventListener(
    'wheel',
    (e: WheelEvent) => {
      if (!playing || anyModalOpen()) return;
      e.preventDefault();
      camRig.zoomBy(e.deltaY);
    },
    { passive: false },
  );

  const startAdventure = (): void => {
    if (playing) return;
    playing = true;
    gameRoot.classList.add('is-playing');
    titleOverlay.setAttribute('aria-hidden', 'true');
    combatHud.setAttribute('aria-hidden', 'false');
    fieldLogEl?.classList.remove('is-hidden');
    env.uCutaway.value = 1;
    camRig.setMode('combat25d');
    input.setEnabled(true);
    sound.unlock();
    sound.setTheme('combat');
    overlay.note('系統', `已進入${ZONE_CONFIGS[world.zoneId].name} · 難度：${DIFFICULTY_META[progression.state.difficulty].label}`);
  };

  startBtn.addEventListener('click', startAdventure);
  window.addEventListener('keydown', (e: KeyboardEvent) => {
    if (!playing && (e.code === 'Enter' || e.code === 'Space')) {
      e.preventDefault();
      startAdventure();
      return;
    }
    if (!playing || e.repeat) return;

    if (e.code === 'Escape') {
      if (jobModal.isOpen()) jobModal.close();
      hudCtrl.closeAllHudModals();
      if (minimap.isOpen()) minimap.closeTeleportModal();
      if (classSelector.isOpen()) classSelector.closeModal();
      if (appearanceModal.isOpen()) appearanceModal.close();
      if (shopModal.isOpen()) shopModal.close();
      if (gmPanel.isOpen()) gmPanel.close();
      return;
    }
    if (e.code === 'KeyG') {
      e.preventDefault();
      gmPanel.toggle();
      return;
    }
    if (e.shiftKey && progression.state.testMode) {
      if (e.code === 'KeyU') {
        e.preventDefault();
        gmPanel.quickAction('up');
        updateHudDom();
        return;
      }
      if (e.code === 'KeyR') {
        e.preventDefault();
        gmPanel.quickAction('heal');
        updateHudDom();
        return;
      }
      if (e.code === 'KeyF') {
        e.preventDefault();
        gmPanel.quickAction('gather');
        updateHudDom();
        return;
      }
    }
    if (e.code === 'KeyF' && !anyModalOpen()) {
      e.preventDefault();
      sound.unlock();
      if (combat.triggerPrimaryWorldInteraction()) {
        updateHudDom();
      }
      return;
    }
    if (e.code === 'KeyV') {
      e.preventDefault();
      if (jobModal.isOpen()) jobModal.close();
      hudCtrl.closeAllHudModals();
      if (minimap.isOpen()) minimap.closeTeleportModal();
      classSelector.toggleModal();
      return;
    }
    if (e.code === 'KeyT') {
      e.preventDefault();
      hudCtrl.closeAllHudModals();
      if (minimap.isOpen()) minimap.closeTeleportModal();
      if (classSelector.isOpen()) classSelector.closeModal();
      jobModal.toggle();
      return;
    }
    if (e.code === 'KeyB') {
      e.preventDefault();
      if (jobModal.isOpen()) jobModal.close();
      if (hudCtrl.isNpcOpen()) hudCtrl.closeNpcModal();
      if (hudCtrl.isPartyOpen()) hudCtrl.closePartyModal();
      if (minimap.isOpen()) minimap.closeTeleportModal();
      if (classSelector.isOpen()) classSelector.closeModal();
      hudCtrl.toggleBag();
      return;
    }
    if (e.code === 'KeyH') {
      e.preventDefault();
      hudCtrl.toggleCleanScreen();
      return;
    }
    if (e.code === 'KeyM') {
      e.preventDefault();
      if (jobModal.isOpen()) jobModal.close();
      hudCtrl.closeAllHudModals();
      if (classSelector.isOpen()) classSelector.closeModal();
      if (minimap.isOpen()) minimap.closeTeleportModal();
      else minimap.openTeleportModal(world.zoneId);
      return;
    }
    if (e.code === 'KeyQ' && !anyModalOpen()) {
      e.preventDefault();
      combat.cycleHeroElement();
    }
  });

  worldInteractBtn.addEventListener('pointerdown', (e) => {
    e.preventDefault();
    e.stopPropagation();
    if (!playing) return;
    sound.unlock();
    if (combat.triggerPrimaryWorldInteraction()) {
      updateHudDom();
    }
  });

  techTreeBtn.addEventListener('click', () => {
    if (!playing) return;
    hudCtrl.closeAllHudModals();
    if (minimap.isOpen()) minimap.closeTeleportModal();
    if (classSelector.isOpen()) classSelector.closeModal();
    jobModal.toggle();
  });

  claimQuestBtn.addEventListener('click', () => {
    combat.claimActiveQuest();
    updateHudDom();
  });

  elementBtn.addEventListener('click', () => {
    if (!playing) return;
    combat.cycleHeroElement();
  });

  autoBtn.addEventListener('click', () => {
    combat.autoEnabled = !combat.autoEnabled;
    autoBtn.classList.toggle('is-active', combat.autoEnabled);
    autoBtn.textContent = combat.autoEnabled ? 'AUTO 開' : 'AUTO 關';
  });

  moodBtn.addEventListener('click', () => {
    targetMood = targetMood < 0.5 ? 1 : 0;
    syncMoodButtonLabel();
  });

  qualityBtn.addEventListener('click', () => {
    const nextTier: QualityTier = renderer.qualityTier === 2 ? 1 : renderer.qualityTier === 1 ? 0 : 2;
    renderer.setQuality(nextTier);
    qualityBtn.textContent = QUALITY_LABELS[nextTier];
  });

  muteBtn.addEventListener('click', () => {
    sound.unlock();
    const muted = !sound.isMuted();
    sound.setMuted(muted);
    muteBtn.textContent = muted ? '靜音' : '音效';
    muteBtn.classList.toggle('is-muted', muted);
  });

  // Non-blocking 2-tap Reset Save confirmation (works cleanly on mobile WebViews & headless QA)
  let resetConfirmTimer = 0;
  resetSaveBtn.addEventListener('click', () => {
    if (resetConfirmTimer <= 0) {
      resetConfirmTimer = 3.2;
      resetSaveBtn.classList.add('is-confirming');
      resetSaveBtn.textContent = '確認?';
      return;
    }
    resetConfirmTimer = 0;
    resetSaveBtn.classList.remove('is-confirming');
    resetSaveBtn.textContent = '重置';
    jobModal.close();
    hudCtrl.closeAllHudModals();
    minimap.closeTeleportModal();
    classSelector.closeModal();
    combat.resetToFreshSave();
    hudCtrl.syncLayoutFromStore();
    updateHudDom();
  });

  zoomPresetBtn.textContent = `視距:${camRig.getZoomPresetLabel()}`;
  zoomPresetBtn.addEventListener('click', () => {
    const next = camRig.cycleZoomPreset();
    zoomPresetBtn.textContent = `視距:${next.label}`;
    overlay.note('系統', `鏡頭視距切換：${next.label} (${Math.round(next.dist)}m)`);
  });

  if (fieldLogEl && fieldToggleBtn) {
    fieldToggleBtn.addEventListener('click', () => {
      fieldLogEl.classList.toggle('expanded');
      const lines = document.getElementById('field-lines');
      if (lines && fieldLogEl.classList.contains('expanded')) {
        lines.scrollTop = lines.scrollHeight;
      }
    });
  }

  const appearanceModal = new AppearanceModal(progression, {
    onAppearanceChanged: () => {
      updateHudDom();
    },
  });

  const shopModal = new ShopModal(progression, {
    onFullRest: () => {
      combat.gmFullRestore();
      updateHudDom();
    },
    onApplyBlessing: (def) => {
      combat.applyShopBlessing(def);
      updateHudDom();
    },
    onGearChanged: (toastText) => {
      combat.gmSyncLevelsAndStats();
      if (toastText) overlay.note('鍛造', toastText);
      if (jobModal.isOpen()) jobModal.refreshAll();
      updateHudDom();
    },
  });

  byId<HTMLButtonElement>('btn-appearance').addEventListener('click', () => {
    sound.unlock();
    shopModal.close();
    if (jobModal.isOpen()) jobModal.close();
    hudCtrl.closeAllHudModals();
    appearanceModal.openModal();
  });

  byId<HTMLButtonElement>('btn-shop').addEventListener('click', () => {
    sound.unlock();
    appearanceModal.close();
    if (jobModal.isOpen()) jobModal.close();
    hudCtrl.closeAllHudModals();
    shopModal.openModal(ZONE_CONFIGS[world.zoneId].biome, 'supply');
  });

  let battleSnap: {
    zoneId: string;
    heroClass: string;
    level: number;
    jobLevel: number;
    heroHp: number;
    heroSp: number;
    companions: string[];
    labMap: ReturnType<typeof progression.lab.snapshot>;
  } | null = null;

  let lanToken = '';
  let lanRoom = '';
  let lanConnected = 0;
  let lanActive = 0;
  let lanHostOk = false;
  const HOST_SESSION_KEY = 'southwind_coop_host_token_v1';
  const hashToken = new URLSearchParams(window.location.hash.slice(1)).get('host');
  if (hashToken && /^[a-f0-9]{32}$/.test(hashToken)) {
    lanToken = hashToken;
    try { window.sessionStorage.setItem(HOST_SESSION_KEY, hashToken); } catch {}
    window.history.replaceState(null, '', window.location.pathname + window.location.search);
  } else {
    try {
      const savedTok = window.sessionStorage.getItem(HOST_SESSION_KEY);
      if (savedTok && /^[a-f0-9]{32}$/.test(savedTok)) lanToken = savedTok;
    } catch {}
  }

  const gmPanel = new GmPanelController(progression, {
    onSwitchClass: (cid) => {
      sound.unlock();
      void combat.switchHeroClass(cid).then(() => {
        if (jobModal.isOpen()) jobModal.refreshAll();
        gmPanel.refresh();
        updateHudDom();
      });
      updateHudDom();
    },
    onLevelsChanged: (refillOverride) => {
      combat.gmSyncLevelsAndStats(refillOverride);
      if (jobModal.isOpen()) jobModal.refreshAll();
      updateHudDom();
    },
    onSkillsChanged: () => {
      combat.gmSyncLevelsAndStats(gmPanel.isAutoRefill());
      if (jobModal.isOpen()) jobModal.refreshAll();
      updateHudDom();
    },
    onDifficultyChanged: (mode) => {
      combat.gmApplyDifficulty(mode);
      overlay.note('系統', `難度切換：${DIFFICULTY_META[mode].label} · ${DIFFICULTY_META[mode].desc}`);
      updateHudDom();
    },
    onGodModeChanged: (enabled) => {
      overlay.note('系統', enabled ? 'GM 無敵模式：開啟' : 'GM 無敵模式：關閉');
      updateHudDom();
    },
    onFullRestore: () => {
      combat.gmFullRestore();
      updateHudDom();
    },
    onRegroup: () => {
      combat.labRegroup();
      updateHudDom();
    },
    onAddWealth: () => {
      progression.addStarCores(10);
      progression.addGold(10000);
      sound.playLevelUp();
      overlay.note('獲得', 'GM 補給 +10★星核 / +10000幣');
      if (jobModal.isOpen()) jobModal.refreshAll();
      updateHudDom();
    },
    onSpawnBoss: () => {
      combat.gmSpawnOrRespawnBoss();
      updateHudDom();
    },
    onTestModeChanged: (enabled) => {
      hudCtrl.syncLayoutFromStore();
      overlay.note('系統', enabled ? '進入隔離測試模式（不寫入正式存檔）' : '已離開測試模式，還原正式存檔');
      updateHudDom();
    },
    onExitTest: () => {
      combat.guestInputs = [];
      combat.gmSyncLevelsAndStats(true);
      hudCtrl.syncLayoutFromStore();
      overlay.note('系統', '已捨棄本次測試變更並還原正式存檔');
      updateHudDom();
    },
    onApplyFullLevelPreset: (lv) => {
      const res = progression.gmApplyFullLevelPreset(lv);
      combat.gmSyncLevelsAndStats(gmPanel.isAutoRefill());
      if (gmPanel.isAutoRefill()) combat.gmFullRestore(true);
      sound.playLevelUp();
      overlay.note(
        'GM',
        `一鍵套用 Lv.${res.level}/J.${res.jobLevel} 全套配置：${res.weaponName} · 已解鎖 ${res.unlockedCards} 張卡片並同步全隊`,
      );
      if (jobModal.isOpen()) jobModal.refreshAll();
      updateHudDom();
    },
    onApplyPartyPreset: (preset) => {
      progression.gmApplyPartyPreset(preset);
      combat.gmSyncLevelsAndStats(gmPanel.isAutoRefill());
      const label = preset === 'balanced' ? '均衡4人(坦補雙輸出)' : preset === 'burst' ? '極限爆發' : '遠程風箏';
      overlay.note('隊伍', `已一鍵同步陣型與裝備：${label}`);
      updateHudDom();
    },
    onOpenAppearance: () => {
      shopModal.close();
      appearanceModal.openModal();
    },
    onOpenShop: () => {
      appearanceModal.close();
      shopModal.openModal(ZONE_CONFIGS[world.zoneId].biome, 'weapon');
    },
    onPauseChanged: (paused) => {
      input.setEnabled(playing && !paused);
    },
    onAutoRefillChanged: (autoRefill) => {
      combat.gmAutoRefill = autoRefill;
    },
    onRoomReset: () => {
      if (!lanToken) return;
      void fetch('/room/reset', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${lanToken}` },
        body: '{}',
      })
        .then((r) => (r.ok ? r.json() : null))
        .then((data) => {
          if (data?.room) {
            lanRoom = String(data.room);
            combat.guestInputs = [];
            overlay.note('區網', `已重開房間，新房號：${lanRoom}`);
            gmPanel.refresh();
          }
        })
        .catch(() => {});
    },
    getRoomStatus: () => ({ room: lanRoom, connected: lanConnected, active: lanActive, hostOk: lanHostOk }),
    getGuestActive: (slot) => Boolean(combat.guestInputs[slot]),
    getMemberDowned: (slot) => Boolean(combat.getHudSnapshot().partyMembers[slot]?.downed),
    captureBattleSnapshot: () => {
      const s = progression.state;
      battleSnap = {
        zoneId: world.zoneId,
        heroClass: s.heroClass,
        level: s.level,
        jobLevel: s.jobLevel,
        heroHp: combat.hero.hp,
        heroSp: combat.hero.sp,
        companions: [...s.partyCompanions],
        labMap: progression.lab.snapshot(),
      };
    },
    restoreBattleSnapshot: () => {
      if (!battleSnap) return false;
      const s = progression.state;
      s.level = battleSnap.level;
      s.jobLevel = battleSnap.jobLevel;
      s.partyCompanions = [...battleSnap.companions] as typeof s.partyCompanions;
      progression.lab.restore(battleSnap.labMap);
      combat.gmSyncLevelsAndStats(false);
      combat.hero.hp = Math.max(1, Math.min(combat.hero.maxHp, battleSnap.heroHp));
      combat.hero.sp = Math.max(0, Math.min(combat.hero.maxSp, battleSnap.heroSp));
      updateHudDom();
      return true;
    },
    hasBattleSnapshot: () => Boolean(battleSnap),
  });

  if (lanToken) {
    let lanBusy = false;
    window.setInterval(() => {
      if (lanBusy) return;
      lanBusy = true;
      void fetch('/room/host', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${lanToken}` },
        body: JSON.stringify(
          progression.state.testMode ? { ...combat.labView(), paused: gmPanel.isPausedForGm() } : null,
        ),
        signal: AbortSignal.timeout(1200),
      })
        .then((r) => {
          if (!r.ok) throw new Error(String(r.status));
          return r.json();
        })
        .then((data) => {
          lanHostOk = true;
          lanRoom = String(data.room || '');
          combat.guestInputs = Array.isArray(data.inputs) ? data.inputs : [];
          lanConnected = Array.isArray(data.seats) ? data.seats.filter((it: { connected: boolean }) => it.connected).length : 0;
          lanActive = combat.guestInputs.filter(Boolean).length;
        })
        .catch(() => {
          lanHostOk = false;
          combat.guestInputs = [];
          lanConnected = 0;
          lanActive = 0;
        })
        .finally(() => {
          lanBusy = false;
        });
    }, 100);
  }

  const projVec = new THREE.Vector3();
  let elapsed = 0;
  let lastTs = performance.now();
  let hudTick = 0;

  const updateHudDom = (): void => {
    const snap = combat.getHudSnapshot();
    zoomPresetBtn.textContent = `視距:${camRig.getZoomPresetLabel()}`;
    heroLvEl.textContent = `Lv.${snap.level}`;
    heroClassNameEl.textContent = snap.heroClassName;
    if (heroAvatarImgEl.dataset.src !== snap.heroAvatarUrl) {
      heroAvatarImgEl.dataset.src = snap.heroAvatarUrl;
      heroAvatarImgEl.src = snap.heroAvatarUrl;
    }
    heroAvatarBtn.classList.toggle('is-loading', snap.heroClassLoading !== null);
    classSelector.syncSelection(snap.heroClass, snap.heroClassLoading);

    heroAtkEl.textContent = String(snap.atk);
    safeZonePillEl.classList.toggle('is-hidden', !snap.isSafeZone);
    techBtnBadge.textContent = snap.freeSkillPoints > 0 ? `+${snap.freeSkillPoints}` : `★${snap.starCores}`;

    const elemMeta = ELEMENT_META[snap.heroElement];
    elementBtn.textContent = elemMeta.label;
    elementBtn.className = `elem-pill elem-${snap.heroElement}`;

    const hpPct = Math.max(0, Math.min(100, (snap.hp / Math.max(1, snap.maxHp)) * 100));
    hpFillEl.style.width = `${hpPct.toFixed(1)}%`;
    hpTextEl.textContent = `${snap.hp} / ${snap.maxHp}`;

    const spPct = Math.max(0, Math.min(100, (snap.sp / Math.max(1, snap.maxSp)) * 100));
    spFillEl.style.width = `${spPct.toFixed(1)}%`;
    spTextEl.textContent = `${snap.sp} / ${snap.maxSp}`;

    const expPct = Math.max(0, Math.min(100, (snap.exp / Math.max(1, snap.expToNext)) * 100));
    const jExpPct = Math.max(0, Math.min(100, (snap.jobExp / Math.max(1, snap.jobExpToNext)) * 100));
    expFillEl.style.width = `${expPct.toFixed(1)}%`;
    jobExpFillEl.style.width = `${jExpPct.toFixed(1)}%`;
    expMetaTextEl.textContent = `Base Lv.${snap.level} (${Math.round(expPct)}%) · Job Lv.${snap.jobLevel} (${Math.round(jExpPct)}%)`;

    // Chapter 1 Story / Bounty Quest Tracker
    const q = snap.quest;
    questChapterTagEl.textContent = q.chapterTitle ?? 'RO 大世界遠征委託';
    questTitleEl.textContent = q.title;
    questRewardTagEl.textContent = `+${q.rewardCores}★`;
    const qPct = Math.max(0, Math.min(100, (q.progress / Math.max(1, q.target)) * 100));
    questFillEl.style.width = `${qPct.toFixed(0)}%`;
    questTextEl.textContent = `${q.progress} / ${q.target}`;
    leftQuestCardEl.classList.toggle('is-ready', q.completed);
    claimQuestBtn.classList.toggle('is-hidden', !q.completed);
    questGuideHintEl.textContent = q.guideHint ?? '';
    questGuideHintEl.classList.toggle('is-hidden', !q.guideHint);

    // Contextual World Interaction Pill (NPC / Crystal / Nearby Portal)
    if (playing && snap.interactPrompt && !anyModalOpen()) {
      worldInteractBtn.classList.remove('is-hidden');
      worldInteractBtn.dataset.kind = snap.interactPrompt.kind;
      interactBtnLabelEl.textContent = snap.interactPrompt.label;
      interactBtnSubEl.textContent = snap.interactPrompt.subHint;
    } else {
      worldInteractBtn.classList.add('is-hidden');
    }

    // Boss HP Bar
    if (snap.boss) {
      bossBarEl.classList.remove('is-hidden');
      bossNameEl.textContent = snap.boss.masked ? `☠ [Lv.???] 未知強敵 ${snap.boss.name}` : `${snap.boss.roTag} ${snap.boss.name}`;
      bossPhaseEl.textContent = snap.boss.phase2 ? 'MVP 狂暴' : 'MVP 巡弋';
      bossPhaseEl.classList.toggle('phase2', snap.boss.phase2);
      const bPct = Math.max(0, Math.min(100, (snap.boss.hp / Math.max(1, snap.boss.maxHp)) * 100));
      bossHpFillEl.style.width = `${bPct.toFixed(1)}%`;
      bossHpTextEl.textContent = snap.boss.masked ? '??? / ???' : `${Math.max(0, Math.round(snap.boss.hp))} / ${snap.boss.maxHp}`;
    } else {
      bossBarEl.classList.add('is-hidden');
    }

    if (snap.combo >= 2) {
      comboBadgeEl.classList.remove('is-hidden');
      comboCountEl.textContent = String(snap.combo);
      comboTimerFillEl.style.width = `${(snap.comboRatio * 100).toFixed(1)}%`;
    } else {
      comboBadgeEl.classList.add('is-hidden');
    }

    // 5-Slot Active Skill Page Wheel
    for (const node of skillNodes) {
      const slotData = snap.pageSlots[node.id];
      node.icon.textContent = slotData.icon;
      node.lvTag.textContent = slotData.lv > 0 ? `Lv.${slotData.lv}` : '';
      node.label.textContent = slotData.name.length <= 5 ? slotData.name : slotData.name.slice(0, 4);
      node.btn.dataset.elem = slotData.element;
      node.btn.classList.toggle('is-empty', !slotData.skillId);
      const isCooling = slotData.remaining > 0.04;
      const noSp = Boolean(slotData.skillId) && slotData.spCost > 0 && snap.sp < slotData.spCost;
      node.btn.classList.toggle('is-cooling', isCooling);
      node.btn.classList.toggle('is-no-sp', !isCooling && noSp);
      if (isCooling) {
        const pct = Math.min(100, (slotData.remaining / Math.max(0.01, slotData.total)) * 100);
        node.mask.style.height = `${pct.toFixed(0)}%`;
        node.text.textContent = slotData.remaining.toFixed(1);
      } else if (noSp) {
        node.mask.style.height = '0%';
        node.text.textContent = 'SP';
      } else {
        node.mask.style.height = '0%';
        node.text.textContent = '';
      }
    }

    const dcd = snap.dodgeCooldown;
    if (dcd.maxCharges > 1) {
      dodgeChargeBadge.classList.remove('is-hidden');
      dodgeChargeBadge.textContent = `×${dcd.charges}`;
    } else {
      dodgeChargeBadge.classList.add('is-hidden');
    }

    if (dcd.charges === 0 && dcd.remaining > 0.04) {
      const pct = Math.min(100, (dcd.remaining / Math.max(0.01, dcd.total)) * 100);
      dodgeMask.style.height = `${pct.toFixed(0)}%`;
      dodgeText.textContent = dcd.remaining.toFixed(1);
    } else {
      dodgeMask.style.height = '0%';
      dodgeText.textContent = '';
    }

    hudCtrl.renderDynamicHud(snap);
    minimap.render(snap);

    const stats = renderer.getStats(env);
    const compactHud = window.innerWidth <= 560 || window.innerHeight <= 480;
    const diffTag = DIFFICULTY_META[snap.difficulty].shortLabel;
    perfBadgeEl.textContent = compactHud
      ? `${stats.fps}FPS·${stats.drawCalls}DC · ${diffTag} · ★${snap.starCores}`
      : `${stats.fps} FPS · ${stats.drawCalls} DC · ${diffTag} · 🪙${snap.gold} · ★${snap.starCores}`;
  };

  let lastBakedMood = 0;

  const tick = (now: number): void => {
    requestAnimationFrame(tick);
    if (renderer.lostContext) return;

    const dt = Math.min(0.05, Math.max(0.001, (now - lastTs) / 1000));
    lastTs = now;
    elapsed += dt;

    if (resetConfirmTimer > 0) {
      resetConfirmTimer = Math.max(0, resetConfirmTimer - dt);
      if (resetConfirmTimer === 0) {
        resetSaveBtn.classList.remove('is-confirming');
        resetSaveBtn.textContent = '重置';
      }
    }

    const zoomDist = camRig.getZoomDistance();
    const fogScale = 1.0 + Math.max(0, (zoomDist - 18.0) / 24.0) * 0.52;

    if (Math.abs(curMood - targetMood) > 0.002) {
      curMood += (targetMood - curMood) * Math.min(1, dt * 2.8);
    } else {
      curMood = targetMood;
      if (Math.abs(lastBakedMood - curMood) > 0.45) {
        lastBakedMood = curMood;
        updateAtmosphere(env, elapsed, curMood, world.zoneId, fogScale);
        renderer.bakeSunShadow(world.staticShadowGroup, env, 2048);
      }
    }
    updateAtmosphere(env, elapsed, curMood, world.zoneId, fogScale);

    const gmPaused = gmPanel.isPausedForGm();
    let inputSnap = null;
    if (playing) {
      projVec.copy(combat.getFocusVector()).project(camRig.camera);
      const heroScreenX = (projVec.x * 0.5 + 0.5) * window.innerWidth;
      const heroScreenY = (-projVec.y * 0.5 + 0.5) * window.innerHeight;
      const consumed = input.consumeSnapshot(heroScreenX, heroScreenY);
      inputSnap = anyModalOpen() || gmPaused ? null : consumed;
    }

    combat.update(dt, playing && !gmPaused, inputSnap, camRig.yaw, camRig.pitch, camRig.camera.position);

    const leadX = playing ? combat.hero.dirX * 0.85 : 0;
    const leadZ = playing ? combat.hero.dirZ * 0.85 : 0;
    const focus = combat.getFocusVector();
    camRig.update(dt, elapsed, focus, leadX, leadZ);

    world.update(dt, elapsed, focus, camRig.camera.position);
    renderer.recordFrameDelta(dt);
    renderer.render(world.scene, camRig.camera);

    if (playing) {
      combat.renderOverlay(dt, camRig.camera);
    }

    hudTick += dt;
    if (hudTick >= 0.05) {
      hudTick = 0;
      if (playing) {
        const snap = combat.getHudSnapshot();
        sound.setTheme(snap.boss ? 'boss' : snap.isSafeZone ? 'haven' : 'combat');
      }
      updateHudDom();
    }
  };

  updateHudDom();
  requestAnimationFrame(tick);
}

if (/\/v3\/?$/.test(window.location.pathname)) {
  const target =
    window.location.pathname.replace(/\/v3\/?$/, '/') + window.location.search + window.location.hash;
  window.location.replace(target);
} else {
  bootstrap().catch((err) => {
    console.error('[PastelStormblade3D] Bootstrap error:', err);
  });
}
