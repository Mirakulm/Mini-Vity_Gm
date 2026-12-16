import type { SoundManager } from '../audio/SoundManager';
import type { Game } from '../game/Game';
import type { HudSnapshot, SkillId, ZoneId } from '../types/game';

export class HudController {
  private readonly heroLevel = document.getElementById('hero-level-pill')!;
  private readonly heroHpFill = document.getElementById('hero-hp-fill')!;
  private readonly heroHpText = document.getElementById('hero-hp-text')!;
  private readonly heroExpFill = document.getElementById('hero-exp-fill')!;
  private readonly heroExpText = document.getElementById('hero-exp-text')!;
  private readonly heroCoins = document.getElementById('hero-coins')!;
  private readonly heroGems = document.getElementById('hero-gems')!;
  private readonly upgradeBadge = document.getElementById('upgrade-badge')!;

  private readonly zoneTag = document.getElementById('zone-tag')!;
  private readonly zoneName = document.getElementById('zone-name')!;
  private readonly warpChips = Array.from(
    document.querySelectorAll<HTMLButtonElement>('#quick-warp-bar .warp-chip')
  );

  private readonly bossBar = document.getElementById('boss-bar')!;
  private readonly bossName = document.getElementById('boss-name')!;
  private readonly bossHpNum = document.getElementById('boss-hp-num')!;
  private readonly bossHpFill = document.getElementById('boss-hp-fill')!;

  private readonly btnAutoToggle = document.getElementById('btn-auto-toggle')!;
  private readonly rangeSlider = document.getElementById('auto-range-slider') as HTMLInputElement;
  private readonly rangeChips = Array.from(
    document.querySelectorAll<HTMLButtonElement>('.range-chip')
  );

  private readonly btnMute = document.getElementById('btn-mute-toggle')!;
  private readonly iconSoundOn = document.getElementById('icon-sound-on')!;
  private readonly iconSoundOff = document.getElementById('icon-sound-off')!;
  private readonly btnSettings = document.getElementById('btn-settings')!;

  private readonly perfPill = document.getElementById('perf-pill')!;
  private readonly perfText = document.getElementById('perf-text')!;
  private readonly comboBanner = document.getElementById('combo-banner')!;
  private readonly comboCount = document.getElementById('combo-count')!;
  private readonly comboDecayFill = document.getElementById('combo-decay-fill')!;
  private readonly toastBanner = document.getElementById('toast-banner')!;

  private readonly dodgeBtn = document.getElementById('btn-dodge')!;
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

  // Settings Modal
  private readonly settingsModal = document.getElementById('settings-modal') as HTMLDialogElement;
  private readonly btnCloseSettings = document.getElementById('btn-close-settings')!;
  private readonly chkScreenShake = document.getElementById('chk-screen-shake') as HTMLInputElement;
  private readonly chkShowPerf = document.getElementById('chk-show-perf') as HTMLInputElement;
  private readonly sliderBgmVol = document.getElementById('slider-bgm-vol') as HTMLInputElement;
  private readonly sliderSfxVol = document.getElementById('slider-sfx-vol') as HTMLInputElement;

  private toastTimer = 0;
  private lastCombo = 0;
  private game!: Game;
  private readonly sound: SoundManager;

  constructor(sound: SoundManager) {
    this.sound = sound;
  }

  bind(game: Game): void {
    this.game = game;

    for (const chip of this.warpChips) {
      chip.addEventListener('click', () => {
        this.sound.unlock();
        const zone = chip.dataset.zone as ZoneId | undefined;
        if (zone) {
          this.game.loadZone(zone);
        }
      });
    }

    this.btnAutoToggle.addEventListener('click', () => {
      this.sound.unlock();
      this.game.toggleAutoMode();
    });

    this.rangeSlider.addEventListener('input', () => {
      this.sound.unlock();
      const val = Number(this.rangeSlider.value);
      this.game.setAutoRange(val);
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
    this.btnEnhanceWeapon.addEventListener('click', () => {
      this.game.enhanceWeapon();
    });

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
    if (this.toastTimer) {
      window.clearTimeout(this.toastTimer);
    }
    this.toastTimer = window.setTimeout(() => {
      this.toastBanner.classList.add('hidden');
    }, 2200);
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

    // Zone bar
    this.zoneName.textContent = snap.zoneName;
    this.zoneTag.textContent = snap.zoneTag;
    this.zoneTag.className = `zone-tag ${snap.zoneTagKind}`;
    for (const chip of this.warpChips) {
      chip.classList.toggle('active', chip.dataset.zone === snap.zoneId);
    }

    // Boss HP Bar
    if (snap.boss.active) {
      this.bossBar.classList.remove('hidden');
      this.bossName.textContent = snap.boss.name;
      this.bossHpNum.textContent = `${Math.max(0, Math.ceil(snap.boss.hp))} / ${snap.boss.maxHp}`;
      const bPct = Math.max(0, Math.min(100, (snap.boss.hp / snap.boss.maxHp) * 100));
      this.bossHpFill.style.width = `${bPct.toFixed(1)}%`;
    } else {
      this.bossBar.classList.add('hidden');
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

    // Action Cooldowns
    this.updateCooldownWheel(this.dodgeBtn, snap.dodgeCooldown, snap.dodgeMaxCooldown);
    for (const sk of snap.skills) {
      const btn = this.skillBtns.get(sk.id);
      if (btn) {
        this.updateCooldownWheel(btn, sk.cooldown, sk.maxCooldown);
      }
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

    const coinCost = 20 + stats.weaponLevel * 15;
    const gemCost = 1 + Math.floor(stats.weaponLevel / 2);
    this.weaponTitle.textContent = `蒼嵐結晶刃 +${stats.weaponLevel}`;
    this.weaponBonus.textContent = `全攻擊倍率：+${stats.weaponLevel * 16}% · 消耗金幣與寶石強化`;
    this.enhanceCost.textContent = `${coinCost}金 + ${gemCost}寶石`;
    this.btnEnhanceWeapon.disabled = stats.coins < coinCost || stats.gems < gemCost;

    // Perf telemetry
    if (this.game?.settings.showPerf) {
      this.perfText.textContent = `${snap.perf.fps} FPS · Pool ${snap.perf.activeVfx}/${snap.perf.totalPool}`;
    }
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
      if (cdText) {
        cdText.classList.add('hidden');
      }
    }
  }
}
