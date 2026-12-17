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
import { TechTreeModal } from './ui/TechTreeModal';
import { ELEMENT_META, type SkillId } from './types';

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

  const heroLvEl = byId<HTMLDivElement>('hero-level');
  const elementBtn = byId<HTMLButtonElement>('btn-element');
  const heroAtkEl = byId<HTMLElement>('hero-atk');
  const heroCoresEl = byId<HTMLElement>('hero-cores');
  const heroGoldEl = byId<HTMLElement>('hero-gold');
  const heroKillsEl = byId<HTMLElement>('hero-kills');
  const hpFillEl = byId<HTMLDivElement>('hp-fill');
  const hpTextEl = byId<HTMLSpanElement>('hp-text');
  const expFillEl = byId<HTMLDivElement>('exp-fill');
  const perfBadgeEl = byId<HTMLElement>('perf-badge');

  const bossBarEl = byId<HTMLDivElement>('boss-bar');
  const bossNameEl = byId<HTMLSpanElement>('boss-name');
  const bossPhaseEl = byId<HTMLSpanElement>('boss-phase');
  const bossHpFillEl = byId<HTMLDivElement>('boss-hp-fill');
  const bossHpTextEl = byId<HTMLSpanElement>('boss-hp-text');

  const techTreeBtn = byId<HTMLButtonElement>('btn-tech-tree');
  const techBtnBadge = byId<HTMLElement>('tech-btn-badge');
  const autoBtn = byId<HTMLButtonElement>('btn-auto');
  const moodBtn = byId<HTMLButtonElement>('btn-mood');
  const qualityBtn = byId<HTMLButtonElement>('btn-quality');
  const muteBtn = byId<HTMLButtonElement>('btn-mute');
  const resetSaveBtn = byId<HTMLButtonElement>('btn-reset-save');

  const questTrackerEl = byId<HTMLElement>('quest-tracker');
  const shrineBuffTagEl = byId<HTMLElement>('shrine-buff-tag');
  const questRewardTagEl = byId<HTMLElement>('quest-reward-tag');
  const questTitleEl = byId<HTMLElement>('quest-title');
  const questFillEl = byId<HTMLDivElement>('quest-progress-fill');
  const questTextEl = byId<HTMLElement>('quest-progress-text');
  const claimQuestBtn = byId<HTMLButtonElement>('btn-claim-quest');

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
    mask: HTMLElement;
    text: HTMLElement;
  }> = ([1, 2, 3, 4] as SkillId[]).map((id) => {
    const btn = byId<HTMLButtonElement>(`btn-skill-${id}`);
    return {
      id,
      btn,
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
    const zCfg = ZONE_CONFIGS[world.zoneId];
    moodBtn.textContent = targetMood > 0.5 ? zCfg.moodAltLabel : zCfg.moodPrimaryLabel;
    moodBtn.classList.toggle('is-active', targetMood > 0.5);
  };
  syncMoodButtonLabel();

  const sprites = await loadActorSprites(initialZone);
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
      updateAtmosphere(env, elapsed, curMood, newZone);
      renderer.bakeSunShadow(world.staticShadowGroup, env, 2048);
      syncMoodButtonLabel();
    },
  });

  // Minimap & 4-Zone Quick Teleport Controller
  const minimap = new MinimapController(
    byId<HTMLElement>('minimap-card'),
    byId<HTMLElement>('minimap-zone-name'),
    byId<HTMLCanvasElement>('minimap-canvas'),
    byId<HTMLElement>('teleport-modal'),
    byId<HTMLElement>('teleport-zone-list'),
    byId<HTMLButtonElement>('btn-close-teleport'),
    (targetZone) => {
      combat.warpToZone(targetZone);
    },
  );

  // Visualized SVG Tech Tree Modal Controller
  const techModal = new TechTreeModal(
    progression,
    byId<HTMLElement>('tech-modal'),
    byId<HTMLElement>('tech-scroll-area'),
    byId<HTMLElement>('tech-graph-stage'),
    document.getElementById('tech-svg') as unknown as SVGSVGElement,
    byId<HTMLElement>('tech-cores-count'),
    byId<HTMLElement>('tech-branch-tabs'),
    byId<HTMLElement>('tech-detail-title'),
    byId<HTMLElement>('tech-detail-desc'),
    byId<HTMLButtonElement>('btn-unlock-node'),
    byId<HTMLButtonElement>('btn-respec-tech'),
    byId<HTMLButtonElement>('btn-close-tech'),
    (node) => {
      sound.playLevelUp();
      combat.syncStatsFromStore(false);
      if (progression.modifiers.maxDodgeCharges > 1) {
        combat.hero.dodgeCharges = progression.modifiers.maxDodgeCharges;
      }
      overlay.spawnDamage(combat.hero.x, combat.hero.y + 3.2, combat.hero.z, 0, {
        label: `科技點亮 · ${node.title}!`,
        color: '#5eead4',
      });
    },
    (refunded) => {
      sound.playSkill1Ding();
      combat.syncStatsFromStore(false);
      overlay.spawnDamage(combat.hero.x, combat.hero.y + 3.1, combat.hero.z, 0, {
        label: `天賦重置 · 退還 ${refunded}★`,
        color: '#fde047',
      });
    },
  );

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

  canvas.addEventListener(
    'wheel',
    (e: WheelEvent) => {
      if (!playing || techModal.isOpen() || minimap.isOpen()) return;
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
    env.uCutaway.value = 1;
    camRig.setMode('combat25d');
    input.setEnabled(true);
    sound.unlock();
    sound.setTheme('combat');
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
      if (techModal.isOpen()) techModal.close();
      if (minimap.isOpen()) minimap.closeTeleportModal();
      return;
    }
    if (e.code === 'KeyT') {
      e.preventDefault();
      if (minimap.isOpen()) minimap.closeTeleportModal();
      techModal.toggle();
      return;
    }
    if (e.code === 'KeyM') {
      e.preventDefault();
      if (techModal.isOpen()) techModal.close();
      if (minimap.isOpen()) minimap.closeTeleportModal();
      else minimap.openTeleportModal(world.zoneId);
      return;
    }
    if (e.code === 'KeyQ' && !techModal.isOpen() && !minimap.isOpen()) {
      e.preventDefault();
      combat.cycleHeroElement();
    }
  });

  techTreeBtn.addEventListener('click', () => {
    if (!playing) return;
    if (minimap.isOpen()) minimap.closeTeleportModal();
    techModal.toggle();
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
    techModal.close();
    minimap.closeTeleportModal();
    combat.resetToFreshSave();
    updateHudDom();
  });

  const projVec = new THREE.Vector3();
  let elapsed = 0;
  let lastTs = performance.now();
  let hudTick = 0;

  const updateHudDom = (): void => {
    const snap = combat.getHudSnapshot();
    heroLvEl.textContent = `Lv.${snap.level}`;
    heroAtkEl.textContent = String(snap.atk);
    heroCoresEl.textContent = String(snap.starCores);
    heroGoldEl.textContent = String(snap.gold);
    heroKillsEl.textContent = String(snap.kills);

    techBtnBadge.textContent = `★${snap.starCores}`;

    const elemMeta = ELEMENT_META[snap.heroElement];
    elementBtn.textContent = elemMeta.label;
    elementBtn.className = `elem-pill elem-${snap.heroElement}`;

    const hpPct = Math.max(0, Math.min(100, (snap.hp / Math.max(1, snap.maxHp)) * 100));
    hpFillEl.style.width = `${hpPct.toFixed(1)}%`;
    hpTextEl.textContent = `${snap.hp} / ${snap.maxHp}`;

    const expPct = Math.max(0, Math.min(100, (snap.exp / Math.max(1, snap.expToNext)) * 100));
    expFillEl.style.width = `${expPct.toFixed(1)}%`;

    if (snap.shrineBuffRemaining > 0.1) {
      shrineBuffTagEl.classList.remove('is-hidden');
      shrineBuffTagEl.textContent = `⚡狂熱 ${Math.ceil(snap.shrineBuffRemaining)}s`;
    } else {
      shrineBuffTagEl.classList.add('is-hidden');
    }

    // Bounty Quest Tracker
    const q = snap.quest;
    questTitleEl.textContent = q.title;
    questRewardTagEl.textContent = `+${q.rewardCores}★`;
    const qPct = Math.max(0, Math.min(100, (q.progress / Math.max(1, q.target)) * 100));
    questFillEl.style.width = `${qPct.toFixed(0)}%`;
    questTextEl.textContent = `${q.progress} / ${q.target}`;
    questTrackerEl.classList.toggle('is-ready', q.completed);
    claimQuestBtn.classList.toggle('is-hidden', !q.completed);

    // Boss HP Bar
    if (snap.boss) {
      bossBarEl.classList.remove('is-hidden');
      bossNameEl.textContent = `${snap.boss.roTag} ${snap.boss.name}`;
      bossPhaseEl.textContent = snap.boss.phase2 ? 'MVP 狂暴' : 'MVP 巡弋';
      bossPhaseEl.classList.toggle('phase2', snap.boss.phase2);
      const bPct = Math.max(0, Math.min(100, (snap.boss.hp / Math.max(1, snap.boss.maxHp)) * 100));
      bossHpFillEl.style.width = `${bPct.toFixed(1)}%`;
      bossHpTextEl.textContent = `${Math.max(0, Math.round(snap.boss.hp))} / ${snap.boss.maxHp}`;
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

    for (const node of skillNodes) {
      const cd = snap.cooldowns[node.id];
      if (cd.remaining > 0.04) {
        const pct = Math.min(100, (cd.remaining / Math.max(0.01, cd.total)) * 100);
        node.mask.style.height = `${pct.toFixed(0)}%`;
        node.text.textContent = cd.remaining.toFixed(1);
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

    minimap.render(snap);

    const stats = renderer.getStats(env);
    const compactHud = window.innerWidth <= 560 || window.innerHeight <= 480;
    perfBadgeEl.textContent = compactHud
      ? `${stats.fps}FPS·${stats.drawCalls}DC`
      : `${stats.fps} FPS · ${stats.drawCalls} DC · DPR ${stats.dpr.toFixed(2)}`;
  };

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

    if (Math.abs(curMood - targetMood) > 0.002) {
      curMood += (targetMood - curMood) * Math.min(1, dt * 2.8);
    } else {
      curMood = targetMood;
    }
    updateAtmosphere(env, elapsed, curMood, world.zoneId);

    let inputSnap = null;
    if (playing) {
      projVec.copy(combat.getFocusVector()).project(camRig.camera);
      const heroScreenX = (projVec.x * 0.5 + 0.5) * window.innerWidth;
      const heroScreenY = (-projVec.y * 0.5 + 0.5) * window.innerHeight;
      inputSnap = input.consumeSnapshot(heroScreenX, heroScreenY);
    }

    combat.update(dt, playing, inputSnap, camRig.yaw, camRig.pitch);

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
