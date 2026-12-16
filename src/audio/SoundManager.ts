import type { ZoneId } from '../types/game';

export type BgmTheme = 'haven' | 'combat';

const HAVEN_MELODY = [
  659.25, 783.99, 880.0, 1046.5, 987.77, 783.99, 659.25, 587.33,
  523.25, 659.25, 783.99, 880.0, 783.99, 659.25, 587.33, 523.25,
];
const HAVEN_BASS = [261.63, 261.63, 220.0, 220.0, 174.61, 174.61, 196.0, 196.0];

const COMBAT_LEAD = [
  523.25, 659.25, 783.99, 1046.5, 987.77, 880.0, 783.99, 659.25,
  587.33, 698.46, 880.0, 1174.66, 1046.5, 987.77, 880.0, 783.99,
];
const COMBAT_BASS = [130.81, 130.81, 146.83, 146.83, 174.61, 174.61, 196.0, 196.0];

export class SoundManager {
  private ctx: AudioContext | null = null;
  private masterGain: GainNode | null = null;
  private bgmGain: GainNode | null = null;
  private sfxGain: GainNode | null = null;
  private noiseBuffer: AudioBuffer | null = null;

  private muted = false;
  private bgmVol = 0.45;
  private sfxVol = 0.8;
  private currentTheme: BgmTheme = 'haven';
  private stepIdx = 0;
  private nextNoteTime = 0;
  private schedulerId: number | null = null;
  private lastHitSfxAt = 0;

  unlock(): void {
    if (!this.ctx) {
      const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (!AudioCtx) return;
      this.ctx = new AudioCtx();
      this.masterGain = this.ctx.createGain();
      this.bgmGain = this.ctx.createGain();
      this.sfxGain = this.ctx.createGain();

      this.bgmGain.connect(this.masterGain);
      this.sfxGain.connect(this.masterGain);
      this.masterGain.connect(this.ctx.destination);

      this.noiseBuffer = this.createNoiseBuffer(this.ctx);
      this.applyVolumes();
      this.startBgmScheduler();
    }
    if (this.ctx && this.ctx.state === 'suspended') {
      void this.ctx.resume();
    }
  }

  setMuted(muted: boolean): void {
    this.muted = muted;
    this.applyVolumes();
  }

  isMuted(): boolean {
    return this.muted;
  }

  setBgmVolume(vol: number): void {
    this.bgmVol = Math.max(0, Math.min(1, vol));
    this.applyVolumes();
  }

  setSfxVolume(vol: number): void {
    this.sfxVol = Math.max(0, Math.min(1, vol));
    this.applyVolumes();
  }

  setZoneTheme(zoneId: ZoneId): void {
    const target: BgmTheme = zoneId === 'haven' ? 'haven' : 'combat';
    if (this.currentTheme !== target) {
      this.currentTheme = target;
      this.stepIdx = 0;
    }
  }

  private applyVolumes(): void {
    if (!this.ctx || !this.masterGain || !this.bgmGain || !this.sfxGain) return;
    const now = this.ctx.currentTime;
    this.masterGain.gain.setTargetAtTime(this.muted ? 0 : 1, now, 0.02);
    this.bgmGain.gain.setTargetAtTime(this.bgmVol * 0.34, now, 0.03);
    this.sfxGain.gain.setTargetAtTime(this.sfxVol * 0.72, now, 0.02);
  }

  private createNoiseBuffer(ctx: AudioContext): AudioBuffer {
    const length = Math.floor(ctx.sampleRate * 0.4);
    const buffer = ctx.createBuffer(1, length, ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < length; i++) {
      data[i] = Math.random() * 2 - 1;
    }
    return buffer;
  }

  private startBgmScheduler(): void {
    if (this.schedulerId !== null || !this.ctx) return;
    this.nextNoteTime = this.ctx.currentTime + 0.05;
    this.schedulerId = window.setInterval(() => {
      this.scheduleBgmNotes();
    }, 60);
  }

  private scheduleBgmNotes(): void {
    if (!this.ctx || !this.bgmGain || this.ctx.state !== 'running') return;
    const lookahead = 0.18;
    while (this.nextNoteTime < this.ctx.currentTime + lookahead) {
      this.triggerBgmStep(this.nextNoteTime, this.stepIdx);
      const stepDur = this.currentTheme === 'haven' ? 0.285 : 0.215;
      this.nextNoteTime += stepDur;
      this.stepIdx = (this.stepIdx + 1) % 16;
    }
  }

  private triggerBgmStep(time: number, step: number): void {
    if (!this.ctx || !this.bgmGain) return;
    if (this.currentTheme === 'haven') {
      // Gentle music-box lead
      if (step % 2 === 0 || step % 4 === 3) {
        const freq = HAVEN_MELODY[step % HAVEN_MELODY.length];
        this.playTone(this.bgmGain, 'sine', freq, time, 0.28, 0.14);
      }
      if (step % 2 === 0) {
        const bass = HAVEN_BASS[Math.floor(step / 2) % HAVEN_BASS.length];
        this.playTone(this.bgmGain, 'triangle', bass, time, 0.36, 0.12);
      }
    } else {
      // Energetic adventure synth lead + driving bass
      const lead = COMBAT_LEAD[step % COMBAT_LEAD.length];
      this.playTone(this.bgmGain, 'triangle', lead, time, 0.18, 0.13);
      if (step % 2 === 0) {
        const bass = COMBAT_BASS[Math.floor(step / 2) % COMBAT_BASS.length];
        this.playTone(this.bgmGain, 'sawtooth', bass, time, 0.19, 0.06);
      }
      if (step % 4 === 0) {
        // Light kick pulse
        this.playKick(this.bgmGain, time, 0.14);
      } else if (step % 4 === 2) {
        // Light hi-hat tick
        this.playFilteredNoise(this.bgmGain, time, 0.04, 5200, 'highpass', 0.05);
      }
    }
  }

  private playTone(
    dest: AudioNode,
    type: OscillatorType,
    freq: number,
    time: number,
    dur: number,
    peakGain: number
  ): void {
    if (!this.ctx) return;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, time);
    gain.gain.setValueAtTime(0.0001, time);
    gain.gain.linearRampToValueAtTime(peakGain, time + 0.012);
    gain.gain.exponentialRampToValueAtTime(0.0001, time + dur);
    osc.connect(gain);
    gain.connect(dest);
    osc.start(time);
    osc.stop(time + dur + 0.02);
  }

  private playKick(dest: AudioNode, time: number, gainAmt: number): void {
    if (!this.ctx) return;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(118, time);
    osc.frequency.exponentialRampToValueAtTime(42, time + 0.09);
    gain.gain.setValueAtTime(gainAmt, time);
    gain.gain.exponentialRampToValueAtTime(0.0001, time + 0.12);
    osc.connect(gain);
    gain.connect(dest);
    osc.start(time);
    osc.stop(time + 0.13);
  }

  private playFilteredNoise(
    dest: AudioNode,
    time: number,
    dur: number,
    freq: number,
    filterType: BiquadFilterType,
    peakGain: number
  ): void {
    if (!this.ctx || !this.noiseBuffer) return;
    const src = this.ctx.createBufferSource();
    src.buffer = this.noiseBuffer;
    const filter = this.ctx.createBiquadFilter();
    filter.type = filterType;
    filter.frequency.setValueAtTime(freq, time);
    const gain = this.ctx.createGain();
    gain.gain.setValueAtTime(peakGain, time);
    gain.gain.exponentialRampToValueAtTime(0.0001, time + dur);
    src.connect(filter);
    filter.connect(gain);
    gain.connect(dest);
    src.start(time);
    src.stop(time + dur + 0.02);
  }

  /**
   * Dual-layer hit SFX: low-frequency thump + high-frequency transient crisp snap
   * with slight random pitch variation (0.92~1.09) to eliminate listener fatigue.
   */
  playHit(heavy = false, crit = false): void {
    if (!this.ctx || !this.sfxGain || this.muted) return;
    const nowMs = performance.now();
    if (nowMs - this.lastHitSfxAt < 26) return;
    this.lastHitSfxAt = nowMs;

    const t = this.ctx.currentTime;
    const pitch = 0.92 + Math.random() * 0.17;

    // Layer 1: Low-frequency impact punch
    const low = this.ctx.createOscillator();
    const lowGain = this.ctx.createGain();
    low.type = heavy ? 'triangle' : 'sine';
    low.frequency.setValueAtTime((heavy ? 185 : 150) * pitch, t);
    low.frequency.exponentialRampToValueAtTime(40, t + (heavy ? 0.13 : 0.08));
    lowGain.gain.setValueAtTime(heavy ? 0.42 : 0.28, t);
    lowGain.gain.exponentialRampToValueAtTime(0.0001, t + (heavy ? 0.14 : 0.09));
    low.connect(lowGain);
    lowGain.connect(this.sfxGain);
    low.start(t);
    low.stop(t + 0.15);

    // Layer 2: High-frequency crisp transient snap
    this.playFilteredNoise(
      this.sfxGain,
      t,
      heavy ? 0.08 : 0.045,
      2600 * pitch,
      'bandpass',
      heavy ? 0.26 : 0.18
    );

    if (crit || heavy) {
      this.playTone(this.sfxGain, 'sine', (crit ? 1380 : 980) * pitch, t, 0.11, 0.14);
    }
  }

  playSlash(comboStep: number): void {
    if (!this.ctx || !this.sfxGain || this.muted) return;
    const t = this.ctx.currentTime;
    const pitch = 0.94 + comboStep * 0.07 + Math.random() * 0.05;
    this.playFilteredNoise(this.sfxGain, t, 0.085, 1900 * pitch, 'bandpass', 0.16);
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(520 * pitch, t);
    osc.frequency.exponentialRampToValueAtTime(210 * pitch, t + 0.08);
    gain.gain.setValueAtTime(0.11, t);
    gain.gain.exponentialRampToValueAtTime(0.0001, t + 0.085);
    osc.connect(gain);
    gain.connect(this.sfxGain);
    osc.start(t);
    osc.stop(t + 0.09);
  }

  playDodge(): void {
    if (!this.ctx || !this.sfxGain || this.muted) return;
    const t = this.ctx.currentTime;
    this.playFilteredNoise(this.sfxGain, t, 0.11, 3000, 'highpass', 0.15);
    this.playTone(this.sfxGain, 'sine', 660, t, 0.08, 0.09);
  }

  /** Skill 1: Wind dash + crisp crystalline "叮！" chime on impact */
  playSkill1Dash(): void {
    if (!this.ctx || !this.sfxGain || this.muted) return;
    const t = this.ctx.currentTime;
    this.playFilteredNoise(this.sfxGain, t, 0.16, 2600, 'bandpass', 0.24);
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(420, t);
    osc.frequency.exponentialRampToValueAtTime(1180, t + 0.12);
    gain.gain.setValueAtTime(0.22, t);
    gain.gain.exponentialRampToValueAtTime(0.0001, t + 0.14);
    osc.connect(gain);
    gain.connect(this.sfxGain);
    osc.start(t);
    osc.stop(t + 0.15);
  }

  playSkill1Ding(): void {
    if (!this.ctx || !this.sfxGain || this.muted) return;
    const t = this.ctx.currentTime;
    this.playTone(this.sfxGain, 'sine', 1567.98, t, 0.34, 0.25);
    this.playTone(this.sfxGain, 'triangle', 2349.32, t, 0.24, 0.14);
  }

  /** Skill 2: Rasengan spinning hum + pastel burst boom */
  playSkill2Charge(): void {
    if (!this.ctx || !this.sfxGain || this.muted) return;
    const t = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = 'sawtooth';
    osc.frequency.setValueAtTime(220, t);
    osc.frequency.exponentialRampToValueAtTime(660, t + 0.28);
    const filter = this.ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.setValueAtTime(1400, t);
    gain.gain.setValueAtTime(0.14, t);
    gain.gain.exponentialRampToValueAtTime(0.0001, t + 0.3);
    osc.connect(filter);
    filter.connect(gain);
    gain.connect(this.sfxGain);
    osc.start(t);
    osc.stop(t + 0.32);
  }

  playSkill2Detonate(): void {
    if (!this.ctx || !this.sfxGain || this.muted) return;
    const t = this.ctx.currentTime;
    this.playKick(this.sfxGain, t, 0.45);
    this.playFilteredNoise(this.sfxGain, t, 0.26, 1500, 'bandpass', 0.32);
    this.playTone(this.sfxGain, 'sine', 1046.5, t, 0.25, 0.16);
  }

  /** Skill 3: Clone poof + rapid multi-slash chimes */
  playSkill3Cast(): void {
    if (!this.ctx || !this.sfxGain || this.muted) return;
    const t = this.ctx.currentTime;
    this.playFilteredNoise(this.sfxGain, t, 0.1, 1800, 'lowpass', 0.22);
    for (let i = 0; i < 6; i++) {
      const f = 780 + i * 115;
      this.playTone(this.sfxGain, 'triangle', f, t + 0.05 + i * 0.055, 0.08, 0.12);
    }
  }

  /** Skill 4: Galaxy Vortex suction + slow-mo drop + pillar detonation */
  playSkill4Vortex(): void {
    if (!this.ctx || !this.sfxGain || this.muted) return;
    const t = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(180, t);
    osc.frequency.exponentialRampToValueAtTime(760, t + 0.45);
    osc.frequency.exponentialRampToValueAtTime(110, t + 0.65);
    gain.gain.setValueAtTime(0.24, t);
    gain.gain.exponentialRampToValueAtTime(0.0001, t + 0.68);
    osc.connect(gain);
    gain.connect(this.sfxGain);
    osc.start(t);
    osc.stop(t + 0.7);
  }

  playSkill4PillarBoom(): void {
    if (!this.ctx || !this.sfxGain || this.muted) return;
    const t = this.ctx.currentTime;
    this.playKick(this.sfxGain, t, 0.55);
    this.playFilteredNoise(this.sfxGain, t, 0.38, 1200, 'lowpass', 0.36);
    this.playTone(this.sfxGain, 'triangle', 523.25, t, 0.45, 0.18);
    this.playTone(this.sfxGain, 'sine', 1046.5, t + 0.03, 0.5, 0.16);
  }

  playLoot(isGem: boolean): void {
    if (!this.ctx || !this.sfxGain || this.muted) return;
    const t = this.ctx.currentTime;
    if (isGem) {
      this.playTone(this.sfxGain, 'sine', 1174.66, t, 0.16, 0.16);
      this.playTone(this.sfxGain, 'sine', 1567.98, t + 0.05, 0.22, 0.18);
    } else {
      this.playTone(this.sfxGain, 'sine', 1318.5, t, 0.11, 0.12);
    }
  }

  playLevelUp(): void {
    if (!this.ctx || !this.sfxGain || this.muted) return;
    const t = this.ctx.currentTime;
    const notes = [523.25, 659.25, 783.99, 1046.5, 1174.66];
    notes.forEach((n, idx) => {
      this.playTone(this.sfxGain!, 'triangle', n, t + idx * 0.065, 0.38, 0.18);
    });
  }

  playPortal(): void {
    if (!this.ctx || !this.sfxGain || this.muted) return;
    const t = this.ctx.currentTime;
    const notes = [659.25, 783.99, 987.77, 1318.5];
    notes.forEach((n, idx) => {
      this.playTone(this.sfxGain!, 'sine', n, t + idx * 0.045, 0.22, 0.14);
    });
  }

  playBossWarn(): void {
    if (!this.ctx || !this.sfxGain || this.muted) return;
    const t = this.ctx.currentTime;
    this.playTone(this.sfxGain, 'triangle', 440, t, 0.16, 0.14);
    this.playTone(this.sfxGain, 'triangle', 554.37, t + 0.12, 0.18, 0.14);
  }

  playLightningStrike(): void {
    if (!this.ctx || !this.sfxGain || this.muted) return;
    const t = this.ctx.currentTime;
    this.playKick(this.sfxGain, t, 0.42);
    this.playFilteredNoise(this.sfxGain, t, 0.22, 3400, 'bandpass', 0.34);
  }
}
