import type { SoundManager } from '../audio/SoundManager';
import type { Game } from '../game/Game';
import type { HudSnapshot, MinimapSnapshot, SkillId, ZoneId } from '../types/game';
import { TechTreeModal } from './TechTreeModal';

export class HudController {
  private readonly heroLevel = document.getElementById('hero-level-pill')!;
  private readonly heroHpFill = document.getElementById('hero-hp-fill')!;
  private readonly heroHpText = document.getElementById('hero-hp-text')!;
  private readonly heroExpFill = document.getElementById('hero-exp-fill')!;
  private readonly heroExpText = document.getElementById('hero-exp-text')!;
  private readonly heroCoins = document.getElementById('hero-coins')!;
  private readonly heroGems = document.getElementById('hero-gems')!;
  private readonly upgradeBadge = document.getElementById('upgrade-badge')!;
  private readonly techBadge = document.getElementById('tech-badge')!;

  private readonly zoneTag = document.getElementById('zone-tag')!;
  private readonly zoneName = document.getElementById('zone-name')!;
  private readonly warpChips = Array.from(
    document.querySelectorAll<HTMLButtonElement>('#quick-warp-bar .warp-chip')
  );

  private readonly towerBar = document.getElementById('tower-bar')!;
  private readonly towerWaveNum = document.getElementById('tower-wave-num')!;
  private readonly towerAlive = document.getElementById('tower-alive')!;
  private readonly towerTimer = document.getElementById('tower-timer')!;

  private readonly bossBar = document.getElementById('boss-bar')!;
  private readonly bossName = document.getElementById('boss-name')!;
  private readonly bossPhasePill = document.getElementById('boss-phase-pill')!;
  private readonly bossHpNum = document.getElementById('boss-hp-num')!;
  private readonly bossHpFill = document.getElementById('boss-hp-fill')!;
  private readonly buffRow = document.getElementById('buff-row')!;

  private readonly btnAutoToggle = document.getElementById('btn-auto-toggle')!;
  private readonly rangeSlider = document.getElementById('auto-range-slider') as HTMLInputElement;
  private readonly rangeChips = Array.from(
    document.querySelectorAll<HTMLButtonElement>('.range-chip')
  );

  private readonly minimapCanvas = document.getElementById('minimap-canvas') as HTMLCanvasElement;
  private readonly minimapCtx = this.minimapCanvas.getContext('2d')!;

  private readonly btnMute = document.getElementById('btn-mute-toggle')!;
  private readonly iconSoundOn = document.getElementById('icon-sound-on')!;
  private readonly iconSoundOff = document.getElementById('icon-sound-off')!;
  private readonly btnSettings = document.getElementById('btn-settings')!;

  // Quest Card
  private readonly questTitle = document.getElementById('quest-title')!;
  private readonly questProgText = document.getElementById('quest-prog-text')!;
  private readonly questDesc = document.getElementById('quest-desc')!;
  private readonly questBarFill = document.getElementById('quest-bar-fill')!;
  private readonly btnClaimQuest = document.getElementById('btn-claim-quest')!;
  private readonly questRewardHint = document.getElementById('quest-reward-hint')!;

  private readonly perfPill = document.getElementById('perf-pill')!;
  private readonly perfText = document.getElementById('perf-text')!;
  private readonly comboBanner = document.getElementById('combo-banner')!;
  private readonly comboCount = document.getElementById('combo-count')!;
  private readonly comboDecayFill = document.getElementById('combo-decay-fill')!;
  private readonly toastBanner = document.getElementById('toast-banner')!;

  private readonly dodgeBtn = document.getElementById('btn-dodge')!;
  private readonly dodgeChargeTag = document.getElementById('dodge-charge-tag')!;
  private readonly skillBtns = new Map<SkillId, HTMLElement>([
    [1, document.getElementById('btn-skill-1')!],
    [2, document.getElementById('btn-skill-2')!],
    [3, document.getElementById('btn-skill-3')!],
    [4, document.getElementById('btn-skill-4')!],
  ]);

  // Upgrade Drawer
  private readonly upgradeDrawer = document.getElementById('upgrade-drawer') as HTMLDialogElement;
  private readonly btnOpenUpgrade = document.getElementById('btn-open-upgrade')!;
  private readonly btnCloseUpgrade = document.getElementById('btn-close-upgrade')!;
  private readonly statPointsLeft = document.getElementById('stat-points-left')!;
  private readonly chkAutoAllocate = document.getElementById('chk-auto-allocate') as HTMLInputElement;
  private readonly valStr = document.getElementById('val-str')!;
  private readonly valInt = document.getElementById('val-int')!;
  private readonly valAgi = document.getElementById('val-agi')!;
  private readonly btnAddStr = document.getElementById('btn-add-str') as HTMLButtonElement;
  private readonly btnAddInt = document.getElementById('btn-add-int') as HTMLButtonElement;
  private readonly btnAddAgi = document.getElementById('btn-add-agi') as HTMLButtonElement;
  private readonly weaponTitle = document.getElementById('weapon-title')!;
  private readonly weaponBonus = document.getElementById('weapon-bonus')!;
  private readonly enhanceCost = document.getElementById('enhance-cost')!;
  private readonly btnEnhanceWeapon = document.getElementById('btn-enhance-weapon') as HTMLButtonElement;
  private readonly amuletTitle = document.getElementById('amulet-title')!;
  private readonly amuletBonus = document.getElementById('amulet-bonus')!;
  private readonly amuletCost = document.getElementById('amulet-cost')!;
  private readonly btnEnhanceAmulet = document.getElementById('btn-enhance-amulet') as HTMLButtonElement;

  // Settings Modal
  private readonly settingsModal = document.getElementById('settings-modal') as HTMLDialogElement;
  private readonly btnCloseSettings = document.getElementById('btn-close-settings')!;
  private readonly chkScreenShake = document.getElementById('chk-screen-shake') as HTMLInputElement;
  private readonly chkShowPerf = document.getElementById('chk-show-perf') as HTMLInputElement;
  private readonly sliderBgmVol = document.getElementById('slider-bgm-vol') as HTMLInputElement;
  private readonly sliderSfxVol = document.getElementById('slider-sfx-vol') as HTMLInputElement;

  private readonly techTreeModal = new TechTreeModal();
  private toastTimer = 0;
  private lastCombo = 0;
  private lastBuffSig = '';
  private game!: Game;
  private readonly sound: SoundManager;

  constructor(sound: SoundManager) {
    this.sound = sound;
  }

  bind(game: Game): void {
    this.game = game;
    this.techTreeModal.bind(game);

    for (const chip of this.warpChips) {
      chip.addEventListener('click', () => {
        this.sound.unlock();
        const zone = chip.dataset.zone as ZoneId | undefined;
        if (zone) this.game.loadZone(zone);
      });
    }

    this.btnAutoToggle.addEventListener('click', () => {
      this.sound.unlock();
      this.game.toggleAutoMode();
    });

    this.rangeSlider.addEventListener('input', () => {
      this.sound.unlock();
      this.game.setAutoRange(Number(this.rangeSlider.value));
    });

    for (const chip of this.rangeChips) {
      chip.addEventListener('click', () => {
        this.sound.unlock();
        const val = Number(chip.dataset.range || 380);
        this.rangeSlider.value = String(val);
        this.game.setAutoRange(val);
      });
    }

    this.btnMute.addEventListener('click', () => {
      this.sound.unlock();
      const next = !this.sound.isMuted();
      this.sound.setMuted(next);
      this.game.settings.muted = next;
      this.btnMute.classList.toggle('muted', next);
      this.iconSoundOn.classList.toggle('hidden', next);
      this.iconSoundOff.classList.toggle('hidden', !next);
    });

    this.btnClaimQuest.addEventListener('click', () => {
      this.sound.unlock();
      this.game.claimQuestReward();
    });

    this.btnOpenUpgrade.addEventListener('click', () => {
      this.sound.unlock();
      this.upgradeDrawer.showModal();
    });
    this.btnCloseUpgrade.addEventListener('click', () => this.upgradeDrawer.close());
    this.upgradeDrawer.addEventListener('click', (e) => {
      if (e.target === this.upgradeDrawer) this.upgradeDrawer.close();
    });

    this.btnAddStr.addEventListener('click', () => this.game.allocateStat('str'));
    this.btnAddInt.addEventListener('click', () => this.game.allocateStat('int'));
    this.btnAddAgi.addEventListener('click', () => this.game.allocateStat('agi'));
    this.chkAutoAllocate.addEventListener('change', () => {
      this.game.setAutoAllocate(this.chkAutoAllocate.checked);
    });
    this.btnEnhanceWeapon.addEventListener('click', () => this.game.enhanceWeapon());
    this.btnEnhanceAmulet.addEventListener('click', () => this.game.enhanceAmulet());

    this.btnSettings.addEventListener('click', () => {
      this.sound.unlock();
      this.settingsModal.showModal();
    });
    this.btnCloseSettings.addEventListener('click', () => this.settingsModal.close());
    this.settingsModal.addEventListener('click', (e) => {
      if (e.target === this.settingsModal) this.settingsModal.close();
    });

    this.chkScreenShake.addEventListener('change', () => {
      this.game.settings.screenShake = this.chkScreenShake.checked;
    });
    this.chkShowPerf.addEventListener('change', () => {
      this.game.settings.showPerf = this.chkShowPerf.checked;
      this.perfPill.classList.toggle('hidden', !this.chkShowPerf.checked);
    });
    this.sliderBgmVol.addEventListener('input', () => {
      const v = Number(this.sliderBgmVol.value);
      this.game.settings.bgmVolume = v;
      this.sound.setBgmVolume(v);
    });
    this.sliderSfxVol.addEventListener('input', () => {
      const v = Number(this.sliderSfxVol.value);
      this.game.settings.sfxVolume = v;
      this.sound.setSfxVolume(v);
    });
  }

  showToast(msg: string): void {
    this.toastBanner.textContent = msg;
    this.toastBanner.classList.remove('hidden');
    if (this.toastTimer) window.clearTimeout(this.toastTimer);
    this.toastTimer = window.setTimeout(() => {
      this.toastBanner.classList.add('hidden');
    }, 2400);
  }

  render(snap: HudSnapshot): void {
    const { stats } = snap;
    this.heroLevel.textContent = `Lv.${stats.level}`;
    const hpPct = Math.max(0, Math.min(100, (stats.hp / stats.maxHp) * 100));
    this.heroHpFill.style.width = `${hpPct.toFixed(1)}%`;
    this.heroHpText.textContent = `${Math.ceil(stats.hp)} / ${stats.maxHp}`;

    const expPct = Math.max(0, Math.min(100, (stats.exp / stats.expToNext) * 100));
    this.heroExpFill.style.width = `${expPct.toFixed(1)}%`;
    this.heroExpText.textContent = `EXP ${Math.floor(expPct)}%`;

    this.heroCoins.textContent = String(stats.coins);
    this.heroGems.textContent = String(stats.gems);

    if (stats.statPoints > 0) {
      this.upgradeBadge.textContent = String(stats.statPoints);
      this.upgradeBadge.classList.remove('hidden');
    } else {
      this.upgradeBadge.classList.add('hidden');
    }

    if (stats.techPoints > 0) {
      this.techBadge.textContent = String(stats.techPoints);
      this.techBadge.classList.remove('hidden');
    } else {
      this.techBadge.classList.add('hidden');
    }

    // Zone bar
    this.zoneName.textContent = snap.zoneName;
    this.zoneTag.textContent = snap.zoneTag;
    this.zoneTag.className = `zone-tag ${snap.zoneTagKind}`;
    for (const chip of this.warpChips) {
      chip.classList.toggle('active', chip.dataset.zone === snap.zoneId);
    }

    // Tower HUD
    if (snap.tower.active) {
      this.towerBar.classList.remove('hidden');
      this.towerWaveNum.textContent = `第 ${snap.tower.wave} 波`;
      this.towerAlive.textContent = String(snap.tower.aliveCount);
      this.towerTimer.textContent = `${Math.ceil(snap.tower.timer)}s`;
    } else {
      this.towerBar.classList.add('hidden');
    }

    // Boss HP Bar
    if (snap.boss.active) {
      this.bossBar.classList.remove('hidden');
      this.bossName.textContent = snap.boss.name;
      this.bossPhasePill.classList.toggle('hidden', !snap.boss.phase2);
      this.bossHpNum.textContent = `${Math.max(0, Math.ceil(snap.boss.hp))} / ${snap.boss.maxHp}`;
      const bPct = Math.max(0, Math.min(100, (snap.boss.hp / snap.boss.maxHp) * 100));
      this.bossHpFill.style.width = `${bPct.toFixed(1)}%`;
    } else {
      this.bossBar.classList.add('hidden');
    }

    // Buff pills
    const buffSig = snap.buffs.map((b) => `${b.id}:${Math.ceil(b.remaining)}`).join('|');
    if (buffSig !== this.lastBuffSig) {
      this.lastBuffSig = buffSig;
      if (snap.buffs.length > 0) {
        this.buffRow.classList.remove('hidden');
        this.buffRow.innerHTML = snap.buffs
          .map((b) => `<span class="buff-pill ${b.id}">${b.label} ${Math.ceil(b.remaining)}s</span>`)
          .join('');
      } else {
        this.buffRow.classList.add('hidden');
        this.buffRow.innerHTML = '';
      }
    }

    // AUTO controls
    this.btnAutoToggle.classList.toggle('active', snap.autoMode);
    this.btnAutoToggle.setAttribute('aria-pressed', String(snap.autoMode));
    if (Number(this.rangeSlider.value) !== snap.autoRange) {
      this.rangeSlider.value = String(snap.autoRange);
    }
    const activePreset = snap.autoRange <= 260 ? 220 : snap.autoRange >= 650 ? 900 : 380;
    for (const chip of this.rangeChips) {
      chip.classList.toggle('active', Number(chip.dataset.range) === activePreset);
    }

    // Quest Card
    const q = snap.quest;
    this.questTitle.textContent = q.title;
    this.questProgText.textContent = `${q.progress} / ${q.target}`;
    this.questDesc.textContent = q.desc;
    this.questBarFill.style.width = `${Math.min(100, (q.progress / q.target) * 100).toFixed(1)}%`;
    if (q.completed) {
      this.btnClaimQuest.textContent = `領取 +${q.rewardTech}★`;
      this.btnClaimQuest.classList.remove('hidden');
      this.questRewardHint.classList.add('hidden');
    } else {
      this.btnClaimQuest.classList.add('hidden');
      this.questRewardHint.textContent = `+${q.rewardTech}星核`;
      this.questRewardHint.classList.remove('hidden');
    }

    // Combo Banner
    if (snap.comboCount >= 2 && snap.comboRatio > 0) {
      this.comboBanner.classList.remove('hidden');
      this.comboCount.textContent = String(snap.comboCount);
      this.comboDecayFill.style.width = `${(snap.comboRatio * 100).toFixed(1)}%`;
      if (snap.comboCount !== this.lastCombo) {
        this.lastCombo = snap.comboCount;
        this.comboBanner.classList.add('pop');
        window.setTimeout(() => this.comboBanner.classList.remove('pop'), 85);
      }
    } else {
      this.comboBanner.classList.add('hidden');
      this.lastCombo = 0;
    }

    // Action Cooldowns & Dodge Charges
    this.dodgeChargeTag.textContent =
      snap.maxDodgeCharges > 1 ? `${snap.dodgeCharges}/${snap.maxDodgeCharges}` : 'SP';
    this.updateCooldownWheel(this.dodgeBtn, snap.dodgeCooldown, snap.dodgeMaxCooldown);
    for (const sk of snap.skills) {
      const btn = this.skillBtns.get(sk.id);
      if (btn) this.updateCooldownWheel(btn, sk.cooldown, sk.maxCooldown);
    }

    // Upgrade modal values
    this.statPointsLeft.textContent = String(stats.statPoints);
    this.valStr.textContent = String(stats.str);
    this.valInt.textContent = String(stats.int);
    this.valAgi.textContent = String(stats.agi);
    this.chkAutoAllocate.checked = stats.autoAllocate;
    const noPts = stats.statPoints <= 0;
    this.btnAddStr.disabled = noPts;
    this.btnAddInt.disabled = noPts;
    this.btnAddAgi.disabled = noPts;

    const wCoinCost = 20 + stats.weaponLevel * 15;
    const wGemCost = 1 + Math.floor(stats.weaponLevel / 2);
    this.weaponTitle.textContent = `蒼嵐結晶刃 +${stats.weaponLevel}`;
    this.weaponBonus.textContent = `全攻擊倍率：+${stats.weaponLevel * 16}% · 消耗金幣與強化星石`;
    this.enhanceCost.textContent = `${wCoinCost}金 + ${wGemCost}星石`;
    this.btnEnhanceWeapon.disabled = stats.coins < wCoinCost || stats.gems < wGemCost;

    const aCoinCost = 18 + stats.amuletLevel * 14;
    const aGemCost = 1 + Math.floor(stats.amuletLevel / 2);
    this.amuletTitle.textContent = `星辰守護符 +${stats.amuletLevel}`;
    this.amuletBonus.textContent = `減傷：${Math.min(55, stats.amuletLevel * 5)}% · 額外生命 +${stats.amuletLevel * 45}`;
    this.amuletCost.textContent = `${aCoinCost}金 + ${aGemCost}星石`;
    this.btnEnhanceAmulet.disabled = stats.coins < aCoinCost || stats.gems < aGemCost;

    // Live Minimap & Tech Tree sync
    this.drawMinimap(snap.minimap);
    this.techTreeModal.syncIfOpen(snap.unlockedTechs, stats.techPoints);

    if (this.game?.settings.showPerf) {
      this.perfText.textContent = `${snap.perf.fps} FPS · Pool ${snap.perf.activeVfx}/${snap.perf.totalPool}`;
    }
  }

  private drawMinimap(m: MinimapSnapshot): void {
    const ctx = this.minimapCtx;
    const cw = this.minimapCanvas.width;
    const ch = this.minimapCanvas.height;
    ctx.clearRect(0, 0, cw, ch);

    ctx.fillStyle = '#e8f6df';
    ctx.fillRect(0, 0, cw, ch);

    const toX = (wx: number): number => ((wx + m.halfW) / (m.halfW * 2)) * (cw - 8) + 4;
    const toY = (wy: number): number => ((wy + m.halfH) / (m.halfH * 2)) * (ch - 8) + 4;

    // Water & Bridges
    ctx.fillStyle = '#67d4f2';
    for (const w of m.waters) {
      const x = toX(w.x);
      const y = toY(w.y);
      const rw = Math.max(2, (w.w / (m.halfW * 2)) * (cw - 8));
      const rh = Math.max(2, (w.h / (m.halfH * 2)) * (ch - 8));
      ctx.fillRect(x, y, rw, rh);
    }
    ctx.fillStyle = '#d99b66';
    for (const b of m.bridges) {
      const x = toX(b.x);
      const y = toY(b.y);
      const rw = Math.max(2, (b.w / (m.halfW * 2)) * (cw - 8));
      const rh = Math.max(2, (b.h / (m.halfH * 2)) * (ch - 8));
      ctx.fillRect(x, y, rw, rh);
    }

    // Portals (Cyan rings)
    for (const p of m.portals) {
      ctx.fillStyle = '#0ea5e9';
      ctx.beginPath();
      ctx.arc(toX(p.x), toY(p.y), 3.6, 0, Math.PI * 2);
      ctx.fill();
    }

    // NPCs (Emerald)
    for (const n of m.npcs) {
      ctx.fillStyle = '#10b981';
      ctx.fillRect(toX(n.x) - 2, toY(n.y) - 2, 4, 4);
    }

    // Unopened Chests (Gold squares)
    for (const c of m.chests) {
      if (c.opened) continue;
      ctx.fillStyle = '#f59e0b';
      ctx.fillRect(toX(c.x) - 2.5, toY(c.y) - 2.5, 5, 5);
    }

    // Active Shrines (Pink diamonds)
    for (const s of m.shrines) {
      if (!s.active) continue;
      ctx.fillStyle = '#ec4899';
      ctx.beginPath();
      ctx.arc(toX(s.x), toY(s.y), 3, 0, Math.PI * 2);
      ctx.fill();
    }

    // Elites & Boss (Red/Violet)
    for (const e of m.elites) {
      ctx.fillStyle = e.isBoss ? '#e11d48' : '#a855f7';
      ctx.beginPath();
      ctx.arc(toX(e.x), toY(e.y), e.isBoss ? 4.4 : 3.1, 0, Math.PI * 2);
      ctx.fill();
    }

    // Player Dot (Bright white-bordered sky dot)
    const hx = toX(m.heroX);
    const hy = toY(m.heroY);
    ctx.fillStyle = '#ffffff';
    ctx.beginPath();
    ctx.arc(hx, hy, 4.2, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#0284c7';
    ctx.beginPath();
    ctx.arc(hx, hy, 2.8, 0, Math.PI * 2);
    ctx.fill();
  }

  private updateCooldownWheel(btn: HTMLElement, cd: number, maxCd: number): void {
    const cdText = btn.querySelector<HTMLElement>('.cd-text');
    if (cd > 0.04) {
      const ratio = Math.min(1, cd / maxCd);
      btn.style.setProperty('--cd-deg', `${(ratio * 360).toFixed(1)}deg`);
      btn.classList.add('on-cd');
      if (cdText) {
        cdText.textContent = cd >= 1 ? `${Math.ceil(cd)}` : cd.toFixed(1);
        cdText.classList.remove('hidden');
      }
    } else {
      btn.style.setProperty('--cd-deg', '0deg');
      btn.classList.remove('on-cd');
      if (cdText) cdText.classList.add('hidden');
    }
  }
}
