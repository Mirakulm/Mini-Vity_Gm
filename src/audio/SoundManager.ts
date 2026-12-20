export type BgmTheme = 'haven' | 'combat' | 'boss';

// 32-step lush JRPG fantasy chord progressions (Fmaj7 - G6 - Em7 - Am7 | Dm7 - G7 - Cmaj7 - Cmaj7)
const HAVEN_CHORDS: number[][] = [
  [174.61, 220.0, 261.63, 329.63], // Fmaj7
  [196.0, 246.94, 293.66, 329.63], // G6
  [164.81, 196.0, 246.94, 293.66], // Em7
  [110.0, 164.81, 220.0, 261.63],  // Am7
  [146.83, 174.61, 220.0, 261.63], // Dm7
  [196.0, 246.94, 293.66, 349.23], // G7
  [130.81, 196.0, 246.94, 329.63], // Cmaj7
  [130.81, 196.0, 246.94, 329.63], // Cmaj7
];
const HAVEN_MELODY: number[] = [
  659.25, 0, 783.99, 880.0, 1046.5, 0, 987.77, 783.99,
  659.25, 0, 587.33, 659.25, 783.99, 0, 659.25, 0,
  587.33, 0, 659.25, 698.46, 880.0, 0, 783.99, 698.46,
  659.25, 0, 587.33, 523.25, 587.33, 659.25, 523.25, 0,
];

const COMBAT_CHORDS: number[][] = [
  [110.0, 164.81, 220.0, 261.63],  // Am
  [110.0, 164.81, 220.0, 261.63],
  [174.61, 220.0, 261.63, 349.23], // F
  [196.0, 246.94, 293.66, 392.0],  // G
  [130.81, 196.0, 261.63, 329.63], // C
  [146.83, 220.0, 293.66, 349.23], // Dm
  [164.81, 246.94, 329.63, 392.0], // Em
  [196.0, 246.94, 293.66, 349.23], // G7
];
const COMBAT_LEAD: number[] = [
  523.25, 659.25, 783.99, 1046.5, 987.77, 880.0, 783.99, 659.25,
  880.0, 987.77, 1046.5, 1174.66, 1046.5, 880.0, 783.99, 659.25,
  698.46, 880.0, 1046.5, 1318.51, 1174.66, 1046.5, 987.77, 880.0,
  783.99, 880.0, 987.77, 1174.66, 1318.51, 1174.66, 987.77, 783.99,
];

// Epic D-minor Regional MVP Boss Battle Theme
const BOSS_CHORDS: number[][] = [
  [146.83, 220.0, 261.63, 349.23], // Dm7
  [146.83, 220.0, 261.63, 349.23],
  [116.54, 174.61, 233.08, 293.66], // Bb
  [130.81, 196.0, 261.63, 329.63],  // C
  [146.83, 220.0, 261.63, 349.23], // Dm
  [110.0, 164.81, 220.0, 277.18],  // A7
  [116.54, 174.61, 233.08, 293.66], // Bb
  [110.0, 164.81, 220.0, 329.63],  // A7
];
const BOSS_LEAD: number[] = [
  587.33, 587.33, 698.46, 880.0, 830.61, 698.46, 587.33, 523.25,
  587.33, 698.46, 880.0, 1046.5, 932.33, 880.0, 698.46, 659.25,
  587.33, 880.0, 932.33, 1174.66, 1046.5, 932.33, 880.0, 698.46,
  659.25, 587.33, 554.37, 659.25, 880.0, 659.25, 554.37, 440.0,
];

export class SoundManager {
  private ctx: AudioContext | null = null;
  private masterGain: GainNode | null = null;
  private compressor: DynamicsCompressorNode | null = null;
  private reverbSend: GainNode | null = null;
  private bgmGain: GainNode | null = null;
  private sfxGain: GainNode | null = null;
  private ambientGain: GainNode | null = null;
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

      this.compressor = this.ctx.createDynamicsCompressor();
      this.compressor.threshold.value = -14;
      this.compressor.knee.value = 18;
      this.compressor.ratio.value = 3.5;
      this.compressor.attack.value = 0.004;
      this.compressor.release.value = 0.16;

      this.masterGain = this.ctx.createGain();
      this.bgmGain = this.ctx.createGain();
      this.sfxGain = this.ctx.createGain();
      this.ambientGain = this.ctx.createGain();
      this.reverbSend = this.ctx.createGain();
      this.reverbSend.gain.value = 0.34;

      // Algorithmic stereo valley-hall reverb impulse
      const convolver = this.ctx.createConvolver();
      convolver.buffer = this.createReverbImpulse(this.ctx, 2.0, 2.6);
      const revFilter = this.ctx.createBiquadFilter();
      revFilter.type = 'lowpass';
      revFilter.frequency.value = 3600;

      this.bgmGain.connect(this.masterGain);
      this.bgmGain.connect(this.reverbSend);
      this.sfxGain.connect(this.masterGain);
      this.ambientGain.connect(this.masterGain);
      this.reverbSend.connect(convolver);
      convolver.connect(revFilter);
      revFilter.connect(this.masterGain);
      this.masterGain.connect(this.compressor);
      this.compressor.connect(this.ctx.destination);

      this.noiseBuffer = this.createNoiseBuffer(this.ctx);
      this.startAmbientBreeze(this.ctx);
      this.applyVolumes();
      this.startBgmScheduler();
    }
    if (this.ctx && this.ctx.state === 'suspended') {
      void this.ctx.resume();
    }
  }

  private createReverbImpulse(ctx: AudioContext, seconds: number, decay: number): AudioBuffer {
    const len = Math.floor(ctx.sampleRate * seconds);
    const buf = ctx.createBuffer(2, len, ctx.sampleRate);
    for (let ch = 0; ch < 2; ch++) {
      const data = buf.getChannelData(ch);
      for (let i = 0; i < len; i++) {
        const env = Math.pow(1 - i / len, decay);
        data[i] = (Math.random() * 2 - 1) * env;
      }
    }
    return buf;
  }

  private startAmbientBreeze(ctx: AudioContext): void {
    if (!this.noiseBuffer || !this.ambientGain) return;
    const len = Math.floor(ctx.sampleRate * 3.0);
    const windBuf = ctx.createBuffer(1, len, ctx.sampleRate);
    const d = windBuf.getChannelData(0);
    let b0 = 0;
    for (let i = 0; i < len; i++) {
      b0 = b0 * 0.96 + (Math.random() * 2 - 1) * 0.08;
      d[i] = b0 * 2.2;
    }
    const src = ctx.createBufferSource();
    src.buffer = windBuf;
    src.loop = true;

    const filter = ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.value = 520;
    filter.Q.value = 0.8;

    const lfo = ctx.createOscillator();
    const lfoGain = ctx.createGain();
    lfo.frequency.value = 0.14;
    lfoGain.gain.value = 260;
    lfo.connect(lfoGain);
    lfoGain.connect(filter.frequency);

    src.connect(filter);
    filter.connect(this.ambientGain);
    src.start();
    lfo.start();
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

  setTheme(theme: BgmTheme): void {
    if (this.currentTheme !== theme) {
      this.currentTheme = theme;
      this.stepIdx = 0;
    }
  }

  private applyVolumes(): void {
    if (!this.ctx || !this.masterGain || !this.bgmGain || !this.sfxGain || !this.ambientGain) return;
    const now = this.ctx.currentTime;
    this.masterGain.gain.setTargetAtTime(this.muted ? 0 : 1, now, 0.02);
    this.bgmGain.gain.setTargetAtTime(this.bgmVol * 0.28, now, 0.05);
    this.sfxGain.gain.setTargetAtTime(this.sfxVol * 0.72, now, 0.02);
    this.ambientGain.gain.setTargetAtTime(this.bgmVol * 0.09, now, 0.08);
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
    const lookahead = 0.2;
    while (this.nextNoteTime < this.ctx.currentTime + lookahead) {
      this.triggerBgmStep(this.nextNoteTime, this.stepIdx);
      const stepDur =
        this.currentTheme === 'haven' ? 0.275 : this.currentTheme === 'boss' ? 0.165 : 0.195;
      this.nextNoteTime += stepDur;
      this.stepIdx = (this.stepIdx + 1) % 32;
    }
  }

  private triggerBgmStep(time: number, step: number): void {
    if (!this.ctx || !this.bgmGain) return;
    const barIdx = Math.floor(step / 4) % 8;
    const beatInBar = step % 4;

    if (this.currentTheme === 'haven') {
      const chord = HAVEN_CHORDS[barIdx];
      // Warm sustained fantasy string/pad chord at bar start
      if (beatInBar === 0) {
        chord.forEach((f) => {
          this.playTone(this.bgmGain!, 'sine', f, time, 1.35, 0.055);
        });
      }
      // Shimmering harp arpeggio
      const arpNote = chord[beatInBar % chord.length] * 2;
      this.playTone(this.bgmGain, 'triangle', arpNote, time, 0.36, 0.065);

      // Gentle flute/celesta melody
      const mel = HAVEN_MELODY[step % HAVEN_MELODY.length];
      if (mel > 0) {
        this.playTone(this.bgmGain, 'sine', mel, time, 0.42, 0.12);
      }
    } else if (this.currentTheme === 'boss') {
      const chord = BOSS_CHORDS[barIdx];
      // Dramatic brass/low-strings sustain
      if (beatInBar === 0) {
        this.playTone(this.bgmGain, 'sawtooth', chord[0] * 0.5, time, 0.58, 0.068);
        this.playTone(this.bgmGain, 'triangle', chord[1], time, 0.62, 0.055);
        this.playTone(this.bgmGain, 'sine', chord[3], time, 0.62, 0.05);
      }
      // Relentless 16th-feel string ostinato
      const ost = chord[step % chord.length] * 2;
      this.playTone(this.bgmGain, 'sawtooth', ost, time, 0.11, 0.032);
      // Heroic Boss soaring lead
      const lead = BOSS_LEAD[step % BOSS_LEAD.length];
      this.playTone(this.bgmGain, 'triangle', lead, time, 0.19, 0.12);
      // Double-time timpani kick + crisp cymbal/snare
      if (beatInBar === 0 || beatInBar === 2) {
        this.playKick(this.bgmGain, time, 0.22);
      }
      if (beatInBar === 1 || beatInBar === 3) {
        this.playFilteredNoise(this.bgmGain, time, 0.08, 1950, 'bandpass', 0.11);
      }
    } else {
      const chord = COMBAT_CHORDS[barIdx];
      // Warm brass/string chord pad
      if (beatInBar === 0) {
        this.playTone(this.bgmGain, 'triangle', chord[0] * 0.5, time, 0.72, 0.09);
        this.playTone(this.bgmGain, 'sine', chord[1], time, 0.76, 0.05);
        this.playTone(this.bgmGain, 'sine', chord[2], time, 0.76, 0.045);
      }
      // Heroic harp ostinato
      const ost = chord[step % chord.length] * 2;
      this.playTone(this.bgmGain, 'triangle', ost, time, 0.16, 0.05);

      // Bright soaring adventure lead
      const lead = COMBAT_LEAD[step % COMBAT_LEAD.length];
      this.playTone(this.bgmGain, 'triangle', lead, time, 0.22, 0.105);

      // Punchy bass groove
      if (step % 2 === 0) {
        this.playTone(this.bgmGain, 'sawtooth', chord[0] * 0.5, time, 0.16, 0.042);
      }
      // Crisp kick + rimshot/snare + hi-hat pulse
      if (beatInBar === 0 || (step % 8 === 6)) {
        this.playKick(this.bgmGain, time, 0.15);
      } else if (beatInBar === 2) {
        this.playFilteredNoise(this.bgmGain, time, 0.075, 2200, 'bandpass', 0.085);
      } else {
        this.playFilteredNoise(this.bgmGain, time, 0.035, 6200, 'highpass', 0.04);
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
    gain.gain.linearRampToValueAtTime(peakGain, time + 0.016);
    gain.gain.exponentialRampToValueAtTime(0.0001, time + dur);
    osc.connect(gain);
    gain.connect(dest);
    osc.start(time);
    osc.stop(time + dur + 0.03);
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
   * 4-layer juicy ARPG hit SFX: sub-bass chest thump + mid punch meat (phone-audible!)
   * + weapon-flavored crisp transient + pentatonic combo escalation + crit metallic ring.
   */
  playHit(
    heavy = false,
    crit = false,
    combo = 0,
    weapon: 'blade' | 'arrow' | 'magic' | 'dagger' | 'holy' = 'blade',
  ): void {
    if (!this.ctx || !this.sfxGain || this.muted) return;
    const nowMs = performance.now();
    if (nowMs - this.lastHitSfxAt < 28) return;
    this.lastHitSfxAt = nowMs;

    const t = this.ctx.currentTime;
    const jitter = 0.94 + Math.random() * 0.13;
    const pentSteps = [1.0, 1.122, 1.26, 1.498, 1.682, 2.0];
    const comboMult = combo > 0 ? pentSteps[Math.min(combo, 25) % pentSteps.length] * (1 + Math.min(0.18, combo * 0.006)) : 1.0;

    // Layer 1: Sub-bass body thump (meaty weight)
    const sub = this.ctx.createOscillator();
    const subGain = this.ctx.createGain();
    sub.type = 'sine';
    sub.frequency.setValueAtTime((heavy || crit ? 195 : 158) * jitter, t);
    sub.frequency.exponentialRampToValueAtTime(36, t + (heavy || crit ? 0.15 : 0.095));
    subGain.gain.setValueAtTime(crit ? 0.56 : heavy ? 0.48 : 0.34, t);
    subGain.gain.exponentialRampToValueAtTime(0.0001, t + (heavy || crit ? 0.16 : 0.105));
    sub.connect(subGain);
    subGain.connect(this.sfxGain);
    sub.start(t);
    sub.stop(t + 0.17);

    // Layer 2: Mid-range punch meat (cuts cleanly through phone speakers)
    const punch = this.ctx.createOscillator();
    const punchGain = this.ctx.createGain();
    punch.type = weapon === 'magic' || weapon === 'holy' ? 'sine' : 'triangle';
    punch.frequency.setValueAtTime((heavy ? 360 : 310) * jitter, t);
    punch.frequency.exponentialRampToValueAtTime(92, t + 0.068);
    punchGain.gain.setValueAtTime(crit ? 0.30 : 0.22, t);
    punchGain.gain.exponentialRampToValueAtTime(0.0001, t + 0.075);
    punch.connect(punchGain);
    punchGain.connect(this.sfxGain);
    punch.start(t);
    punch.stop(t + 0.085);

    // Layer 3: Weapon-flavored crisp transient snap
    if (weapon === 'arrow') {
      this.playFilteredNoise(this.sfxGain, t, 0.055, 1900 * jitter, 'bandpass', 0.26);
      this.playTone(this.sfxGain, 'triangle', 680 * jitter, t, 0.045, 0.14);
    } else if (weapon === 'dagger') {
      this.playFilteredNoise(this.sfxGain, t, 0.048, 4400 * jitter, 'highpass', 0.28);
      this.playFilteredNoise(this.sfxGain, t + 0.018, 0.04, 3100 * jitter, 'bandpass', 0.18);
    } else if (weapon === 'magic') {
      this.playFilteredNoise(this.sfxGain, t, 0.09, 2800 * jitter, 'bandpass', 0.16);
      this.playTone(this.sfxGain, 'sine', 784 * comboMult * jitter, t, 0.14, 0.12);
    } else if (weapon === 'holy') {
      this.playTone(this.sfxGain, 'triangle', 587.33 * jitter, t, 0.20, 0.14);
      this.playTone(this.sfxGain, 'sine', 1174.66 * jitter, t + 0.01, 0.24, 0.11);
    } else {
      // Heavy steel blade crunch + faint sword ring
      this.playFilteredNoise(this.sfxGain, t, heavy ? 0.085 : 0.055, 2600 * jitter, 'bandpass', heavy ? 0.32 : 0.24);
      this.playTone(this.sfxGain, 'triangle', 1420 * jitter, t, 0.06, 0.09);
    }

    // Layer 4: Juicy Crit / Combo shimmer ring!
    if (crit) {
      const fBase = 1046.5 * Math.min(1.45, 0.96 + Math.min(combo, 18) * 0.022);
      this.playTone(this.sfxGain, 'triangle', fBase, t, 0.14, 0.20);
      this.playTone(this.sfxGain, 'sine', fBase * 1.5, t + 0.018, 0.20, 0.16);
      this.playFilteredNoise(this.sfxGain, t, 0.095, 5200, 'highpass', 0.18);
    } else if (heavy) {
      this.playTone(this.sfxGain, 'sine', 880 * jitter, t, 0.12, 0.12);
    }
  }

  /** Crisp celebratory kill pop / pack clear bell harmonic */
  playKill(isBoss = false): void {
    if (!this.ctx || !this.sfxGain || this.muted) return;
    const t = this.ctx.currentTime;
    if (isBoss) {
      this.playBossKillFanfare();
      return;
    }
    this.playKick(this.sfxGain, t, 0.32);
    this.playFilteredNoise(this.sfxGain, t, 0.09, 3400, 'highpass', 0.14);
    this.playTone(this.sfxGain, 'sine', 987.77, t, 0.14, 0.11);
    this.playTone(this.sfxGain, 'triangle', 1479.98, t + 0.045, 0.19, 0.10);
  }

  /** Subtle warm turf/leather footstep tap synced to running strides */
  playFootstep(running = true): void {
    if (!this.ctx || !this.sfxGain || this.muted) return;
    const t = this.ctx.currentTime;
    const p = 0.88 + Math.random() * 0.24;
    this.playFilteredNoise(this.sfxGain, t, running ? 0.036 : 0.028, (running ? 760 : 580) * p, 'bandpass', running ? 0.065 : 0.04);
  }

  playSlash(comboStep: number): void {
    if (!this.ctx || !this.sfxGain || this.muted) return;
    const t = this.ctx.currentTime;
    const pitch = 0.92 + comboStep * 0.09 + Math.random() * 0.05;
    // Two-stage whistling air whoosh + sharp steel draw sheen
    this.playFilteredNoise(this.sfxGain, t, 0.10, 1750 * pitch, 'bandpass', 0.22);
    this.playFilteredNoise(this.sfxGain, t + 0.025, 0.065, 3800 * pitch, 'highpass', 0.14);
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(620 * pitch, t);
    osc.frequency.exponentialRampToValueAtTime(195 * pitch, t + 0.09);
    gain.gain.setValueAtTime(0.14, t);
    gain.gain.exponentialRampToValueAtTime(0.0001, t + 0.095);
    osc.connect(gain);
    gain.connect(this.sfxGain);
    osc.start(t);
    osc.stop(t + 0.10);
  }

  playDodge(): void {
    if (!this.ctx || !this.sfxGain || this.muted) return;
    const t = this.ctx.currentTime;
    this.playFilteredNoise(this.sfxGain, t, 0.13, 2800, 'bandpass', 0.20);
    this.playTone(this.sfxGain, 'sine', 680, t, 0.09, 0.11);
    this.playTone(this.sfxGain, 'triangle', 1020, t + 0.03, 0.09, 0.06);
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

  playBossRoar(): void {
    if (!this.ctx || !this.sfxGain || this.muted) return;
    const t = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = 'sawtooth';
    osc.frequency.setValueAtTime(145, t);
    osc.frequency.exponentialRampToValueAtTime(48, t + 0.85);
    const filter = this.ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.setValueAtTime(620, t);
    filter.frequency.exponentialRampToValueAtTime(190, t + 0.85);
    gain.gain.setValueAtTime(0.001, t);
    gain.gain.linearRampToValueAtTime(0.45, t + 0.08);
    gain.gain.exponentialRampToValueAtTime(0.0001, t + 0.92);
    osc.connect(filter);
    filter.connect(gain);
    gain.connect(this.sfxGain);
    osc.start(t);
    osc.stop(t + 0.95);
    this.playFilteredNoise(this.sfxGain, t, 0.65, 900, 'bandpass', 0.28);
  }

  playBossKillFanfare(): void {
    if (!this.ctx || !this.sfxGain || this.muted) return;
    const t = this.ctx.currentTime;
    const notes = [523.25, 659.25, 783.99, 1046.5, 1318.51, 1567.98];
    notes.forEach((freq, i) => {
      this.playTone(this.sfxGain!, 'triangle', freq, t + i * 0.08, 0.82, 0.22);
      this.playTone(this.sfxGain!, 'sine', freq * 0.5, t + i * 0.08, 0.9, 0.12);
    });
  }

  playElementHit(element: 'wind' | 'fire' | 'water' | 'thunder'): void {
    if (!this.ctx || !this.sfxGain || this.muted) return;
    const t = this.ctx.currentTime;
    if (element === 'fire') {
      this.playFilteredNoise(this.sfxGain, t, 0.12, 1100, 'lowpass', 0.16);
    } else if (element === 'water') {
      this.playTone(this.sfxGain, 'sine', 1680 + Math.random() * 280, t, 0.12, 0.09);
    } else if (element === 'thunder') {
      this.playFilteredNoise(this.sfxGain, t, 0.09, 4400, 'highpass', 0.16);
    } else {
      this.playFilteredNoise(this.sfxGain, t, 0.085, 2900, 'bandpass', 0.12);
    }
  }
}
