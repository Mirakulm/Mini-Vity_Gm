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

      const bgmTone = this.ctx.createBiquadFilter();
      bgmTone.type = 'lowpass';
      bgmTone.frequency.value = 1650;
      bgmTone.Q.value = 0.65;

      const sfxWarm = this.ctx.createWaveShaper();
      const curve = new Float32Array(256);
      for (let i = 0; i < 256; i++) {
        const x = (i / 127.5) - 1;
        curve[i] = Math.tanh(x * 1.45) / Math.tanh(1.45);
      }
      sfxWarm.curve = curve;
      sfxWarm.oversample = '2x';

      const sfxConvolver = this.ctx.createConvolver();
      sfxConvolver.buffer = this.createReverbImpulse(this.ctx, 0.54, 3.2);
      const sfxRevFilter = this.ctx.createBiquadFilter();
      sfxRevFilter.type = 'lowpass';
      sfxRevFilter.frequency.value = 3100;
      const sfxRevSend = this.ctx.createGain();
      sfxRevSend.gain.value = 0.28;

      this.bgmGain.connect(bgmTone);
      bgmTone.connect(this.masterGain);
      bgmTone.connect(this.reverbSend);
      this.sfxGain.connect(sfxWarm);
      sfxWarm.connect(this.masterGain);
      sfxWarm.connect(sfxRevSend);
      sfxRevSend.connect(sfxConvolver);
      sfxConvolver.connect(sfxRevFilter);
      sfxRevFilter.connect(this.masterGain);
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

      // Gentle flute/celesta melody (warm register)
      const mel = HAVEN_MELODY[step % HAVEN_MELODY.length];
      if (mel > 0) {
        this.playTone(this.bgmGain, 'sine', mel * 0.5, time, 0.44, 0.11);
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
      const ost = chord[step % chord.length];
      this.playTone(this.bgmGain, 'sawtooth', ost, time, 0.11, 0.032);
      // Heroic Boss soaring horn/string lead
      const lead = BOSS_LEAD[step % BOSS_LEAD.length] * 0.5;
      this.playTone(this.bgmGain, 'triangle', lead, time, 0.21, 0.13);
      // Double-time timpani kick + crisp cymbal/snare
      if (beatInBar === 0 || beatInBar === 2) {
        this.playKick(this.bgmGain, time, 0.24);
      }
      if (beatInBar === 1 || beatInBar === 3) {
        this.playFilteredNoise(this.bgmGain, time, 0.08, 1650, 'bandpass', 0.11);
      }
    } else {
      const chord = COMBAT_CHORDS[barIdx];
      // Warm brass/string chord pad
      if (beatInBar === 0) {
        this.playTone(this.bgmGain, 'triangle', chord[0] * 0.5, time, 0.72, 0.09);
        this.playTone(this.bgmGain, 'sine', chord[1], time, 0.76, 0.05);
        this.playTone(this.bgmGain, 'sine', chord[2], time, 0.76, 0.045);
      }
      // Warm rhythmic string ostinato
      const ost = chord[step % chord.length];
      this.playTone(this.bgmGain, 'triangle', ost, time, 0.16, 0.048);

      // Adventure lead in rich mid-range register (no shrill arcade beep)
      const lead = COMBAT_LEAD[step % COMBAT_LEAD.length] * 0.5;
      this.playTone(this.bgmGain, 'triangle', lead, time, 0.24, 0.11);

      // Punchy bass groove
      if (step % 2 === 0) {
        this.playTone(this.bgmGain, 'sawtooth', chord[0] * 0.5, time, 0.16, 0.042);
      }
      // Crisp kick + snare + soft hi-hat pulse
      if (beatInBar === 0 || (step % 8 === 6)) {
        this.playKick(this.bgmGain, time, 0.16);
      } else if (beatInBar === 2) {
        this.playFilteredNoise(this.bgmGain, time, 0.075, 1650, 'bandpass', 0.085);
      } else {
        this.playFilteredNoise(this.bgmGain, time, 0.032, 4200, 'highpass', 0.032);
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

  private playSweptNoise(
    dest: AudioNode,
    time: number,
    dur: number,
    freqStart: number,
    freqEnd: number,
    filterType: BiquadFilterType,
    q: number,
    peakGain: number,
    attack = 0.004,
  ): void {
    if (!this.ctx || !this.noiseBuffer) return;
    const src = this.ctx.createBufferSource();
    src.buffer = this.noiseBuffer;
    const filter = this.ctx.createBiquadFilter();
    filter.type = filterType;
    filter.Q.value = q;
    filter.frequency.setValueAtTime(Math.max(60, freqStart), time);
    filter.frequency.exponentialRampToValueAtTime(Math.max(60, freqEnd), time + dur);
    const gain = this.ctx.createGain();
    gain.gain.setValueAtTime(0.0001, time);
    gain.gain.linearRampToValueAtTime(peakGain, time + attack);
    gain.gain.exponentialRampToValueAtTime(0.0001, time + dur);
    src.connect(filter);
    filter.connect(gain);
    gain.connect(dest);
    src.start(time);
    src.stop(time + dur + 0.025);
  }

  private playLowBody(
    dest: AudioNode,
    type: OscillatorType,
    freqStart: number,
    freqEnd: number,
    time: number,
    dur: number,
    peakGain: number,
    cutoffHz = 900,
  ): void {
    if (!this.ctx) return;
    const osc = this.ctx.createOscillator();
    osc.type = type;
    osc.frequency.setValueAtTime(freqStart, time);
    osc.frequency.exponentialRampToValueAtTime(Math.max(22, freqEnd), time + dur);
    const filter = this.ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.value = cutoffHz;
    const gain = this.ctx.createGain();
    gain.gain.setValueAtTime(peakGain, time);
    gain.gain.exponentialRampToValueAtTime(0.0001, time + dur);
    osc.connect(filter);
    filter.connect(gain);
    gain.connect(dest);
    osc.start(time);
    osc.stop(time + dur + 0.025);
  }

  private createSpatialBus(pan = 0, gainScale = 1): AudioNode {
    if (!this.ctx || !this.sfxGain) return this.sfxGain!;
    const g = this.ctx.createGain();
    g.gain.value = Math.max(0.18, Math.min(1.25, gainScale));
    if (typeof this.ctx.createStereoPanner === 'function') {
      const p = this.ctx.createStereoPanner();
      p.pan.value = Math.max(-0.88, Math.min(0.88, pan));
      g.connect(p);
      p.connect(this.sfxGain);
    } else {
      g.connect(this.sfxGain);
    }
    return g;
  }

  /**
   * Classic Ragnarok Online-inspired 3D stereo combat hit acoustics:
   * Crisp snappy impact transient + solid chest pop + stereo weapon tail + room reverb air.
   * Panned left/right in screen space with zero casino coin bells!
   */
  playHit(
    heavy = false,
    crit = false,
    _combo = 0,
    weapon: 'blade' | 'arrow' | 'magic' | 'dagger' | 'holy' = 'blade',
    pan = 0,
    gainScale = 1,
  ): void {
    if (!this.ctx || !this.sfxGain || this.muted) return;
    const nowMs = performance.now();
    if (nowMs - this.lastHitSfxAt < 30) return;
    this.lastHitSfxAt = nowMs;

    const bus = this.createSpatialBus(pan, gainScale);
    const t = this.ctx.currentTime;
    const jitter = 0.93 + Math.random() * 0.14;

    // Layer 1: Tight RO-style snappy punch body (crisp pop, never muddy boom)
    this.playLowBody(
      bus,
      'sine',
      (crit ? 190 : heavy ? 172 : 185) * jitter,
      crit ? 42 : 56,
      t,
      crit ? 0.125 : heavy ? 0.105 : 0.075,
      crit ? 0.56 : heavy ? 0.44 : 0.34,
      620,
    );

    // Layer 2: Crisp tactile armor/leather bite (gives unmistakable RO hit readability!)
    this.playSweptNoise(
      bus,
      t,
      heavy || crit ? 0.058 : 0.044,
      (crit ? 2400 : 1950) * jitter,
      680,
      'bandpass',
      1.35,
      crit ? 0.38 : 0.28,
      0.002,
    );

    // Layer 3: Distinct classic RO weapon character with subtle stereo spread
    if (weapon === 'arrow') {
      // Iconic RO Bow: tight string "THWIP" -> leather/wood "TOK!"
      const L = this.createSpatialBus(pan - 0.10, gainScale);
      const R = this.createSpatialBus(pan + 0.10, gainScale);
      this.playSweptNoise(L, t, 0.04, 2900 * jitter, 1250, 'bandpass', 2.0, 0.26, 0.001);
      this.playSweptNoise(R, t + 0.018, 0.052, 1380 * jitter, 460, 'bandpass', 1.9, 0.34, 0.002);
      this.playLowBody(R, 'triangle', 260 * jitter, 98, t + 0.016, 0.048, 0.22, 820);
    } else if (weapon === 'dagger') {
      // Iconic RO Katar/Dagger: razor-fast L/R stereo twin "TSK-TSK!"
      const L = this.createSpatialBus(pan - 0.24, gainScale);
      const R = this.createSpatialBus(pan + 0.24, gainScale);
      this.playSweptNoise(L, t, 0.036, 3200 * jitter, 1350, 'bandpass', 2.2, 0.32, 0.001);
      this.playSweptNoise(R, t + 0.028, 0.040, 2850 * jitter, 1150, 'bandpass', 2.1, 0.28, 0.001);
      this.playLowBody(bus, 'triangle', 280 * jitter, 90, t, 0.045, 0.16, 760);
    } else if (weapon === 'magic') {
      // Wide stereo elemental crackle & pressure pop (wraps around ears!)
      const L = this.createSpatialBus(pan - 0.28, gainScale);
      const R = this.createSpatialBus(pan + 0.28, gainScale);
      this.playSweptNoise(L, t, 0.11, 2100 * jitter, 520, 'bandpass', 1.4, 0.26, 0.003);
      this.playSweptNoise(R, t + 0.012, 0.13, 1650 * jitter, 380, 'bandpass', 1.3, 0.26, 0.004);
      this.playLowBody(bus, 'sawtooth', 220 * jitter, 72, t, 0.095, 0.18, 720);
    } else if (weapon === 'holy') {
      // Warm cathedral Mace/Holy THOCK + low resonant fourth-chord breath
      const L = this.createSpatialBus(pan - 0.16, gainScale);
      const R = this.createSpatialBus(pan + 0.16, gainScale);
      this.playLowBody(L, 'triangle', 261.63 * jitter, 240, t, 0.18, 0.14, 780);
      this.playLowBody(R, 'triangle', 349.23 * jitter, 320, t + 0.01, 0.19, 0.12, 820);
      this.playSweptNoise(bus, t, 0.075, 1650 * jitter, 620, 'bandpass', 1.5, 0.28, 0.002);
    } else {
      // Classic RO Sword / Bash: crisp "THWACK-CHIK" + tight damped steel tail
      const L = this.createSpatialBus(pan - 0.12, gainScale);
      const R = this.createSpatialBus(pan + 0.12, gainScale);
      this.playSweptNoise(L, t, heavy ? 0.075 : 0.055, 2250 * jitter, 780, 'bandpass', 1.6, heavy ? 0.36 : 0.29, 0.002);
      this.playSweptNoise(R, t + 0.008, heavy ? 0.07 : 0.05, 3150 * jitter, 1450, 'bandpass', 3.1, heavy ? 0.24 : 0.18, 0.002);
      this.playLowBody(bus, 'sawtooth', 320 * jitter, 128, t, 0.055, 0.14, 880);
    }

    // Layer 4: Iconic RO Critical Hit armor-pierce "KRAK-TSING!" (stereo crisp steel shear, NOT coin ding!)
    if (crit) {
      const L = this.createSpatialBus(pan - 0.30, gainScale);
      const R = this.createSpatialBus(pan + 0.30, gainScale);
      this.playSweptNoise(L, t, 0.075, 3400 * jitter, 1200, 'bandpass', 2.4, 0.36, 0.001);
      this.playSweptNoise(R, t + 0.014, 0.095, 2750 * jitter, 920, 'bandpass', 2.0, 0.34, 0.001);
      this.playSweptNoise(bus, t, 0.08, 4200 * jitter, 1900, 'highpass', 1.1, 0.18, 0.001);
      this.playLowBody(bus, 'sawtooth', 165 * jitter, 46, t, 0.12, 0.24, 620);
    } else if (heavy) {
      this.playSweptNoise(bus, t + 0.01, 0.065, 1180 * jitter, 420, 'bandpass', 1.2, 0.22);
    }
  }

  /** Crisp RO monster defeat pop-thud with subtle stereo dust puff */
  playKill(isBoss = false, pan = 0, gainScale = 1): void {
    if (!this.ctx || !this.sfxGain || this.muted) return;
    const t = this.ctx.currentTime;
    if (isBoss) {
      this.playBossKillFanfare();
      return;
    }
    const L = this.createSpatialBus(pan - 0.22, gainScale);
    const R = this.createSpatialBus(pan + 0.22, gainScale);
    this.playLowBody(L, 'sine', 148, 36, t, 0.14, 0.44, 480);
    this.playSweptNoise(L, t, 0.12, 1650, 380, 'bandpass', 1.2, 0.30, 0.002);
    this.playSweptNoise(R, t + 0.025, 0.15, 2250, 520, 'bandpass', 1.4, 0.24, 0.004);
  }

  /** Subtle warm turf/leather footstep tap synced to running strides */
  playFootstep(running = true): void {
    if (!this.ctx || !this.sfxGain || this.muted) return;
    const t = this.ctx.currentTime;
    const p = 0.88 + Math.random() * 0.24;
    this.playSweptNoise(this.sfxGain, t, running ? 0.042 : 0.032, (running ? 560 : 420) * p, 190, 'bandpass', 1.1, running ? 0.09 : 0.05);
  }

  playSlash(comboStep: number, pan = 0): void {
    if (!this.ctx || !this.sfxGain || this.muted) return;
    const bus = this.createSpatialBus(pan, 1);
    const t = this.ctx.currentTime;
    const pitch = 0.92 + comboStep * 0.08 + Math.random() * 0.06;
    // Crisp RO air-cut whoosh + subtle edge sheen
    this.playSweptNoise(bus, t, 0.105, 1780 * pitch, 520, 'bandpass', 1.5, 0.29, 0.003);
    this.playSweptNoise(bus, t + 0.018, 0.065, 3400 * pitch, 1550, 'highpass', 0.9, 0.12, 0.002);
    this.playLowBody(bus, 'triangle', 330 * pitch, 108, t, 0.08, 0.14, 680);
  }

  playDodge(): void {
    if (!this.ctx || !this.sfxGain || this.muted) return;
    const t = this.ctx.currentTime;
    // Cloth rustle & brisk wind step (no high sine chime)
    this.playSweptNoise(this.sfxGain, t, 0.15, 1650, 560, 'bandpass', 1.2, 0.26);
    this.playLowBody(this.sfxGain, 'sine', 165, 68, t, 0.09, 0.16, 420);
  }

  /** Skill 1 dash & crisp steel-parry/latch snap (replaces shrill 1568/2349Hz ding!) */
  playSkill1Dash(): void {
    if (!this.ctx || !this.sfxGain || this.muted) return;
    const t = this.ctx.currentTime;
    this.playSweptNoise(this.sfxGain, t, 0.18, 1950, 520, 'bandpass', 1.3, 0.30);
    this.playLowBody(this.sfxGain, 'sawtooth', 190, 92, t, 0.15, 0.16, 520);
  }

  playSkill1Ding(): void {
    if (!this.ctx || !this.sfxGain || this.muted) return;
    const t = this.ctx.currentTime;
    // Crisp tactile blade-snap / wooden-latch click (never a coin bell!)
    this.playSweptNoise(this.sfxGain, t, 0.06, 1850, 880, 'bandpass', 2.4, 0.24);
    this.playLowBody(this.sfxGain, 'triangle', 280, 115, t, 0.055, 0.18, 620);
  }

  /** Skill 2: Energy gathering hum + heavy earth detonation */
  playSkill2Charge(): void {
    if (!this.ctx || !this.sfxGain || this.muted) return;
    const t = this.ctx.currentTime;
    this.playLowBody(this.sfxGain, 'sawtooth', 120, 310, t, 0.28, 0.16, 780);
    this.playSweptNoise(this.sfxGain, t, 0.26, 480, 1450, 'bandpass', 1.4, 0.18);
  }

  playSkill2Detonate(): void {
    if (!this.ctx || !this.sfxGain || this.muted) return;
    const t = this.ctx.currentTime;
    this.playLowBody(this.sfxGain, 'sine', 105, 25, t, 0.32, 0.56, 320);
    this.playSweptNoise(this.sfxGain, t, 0.30, 1280, 210, 'lowpass', 0.8, 0.42);
    this.playSweptNoise(this.sfxGain, t, 0.14, 1850, 620, 'bandpass', 1.2, 0.24);
  }

  /** Skill 3: Smoke burst + rapid multi-slash wind cuts */
  playSkill3Cast(): void {
    if (!this.ctx || !this.sfxGain || this.muted) return;
    const t = this.ctx.currentTime;
    this.playSweptNoise(this.sfxGain, t, 0.14, 1250, 360, 'lowpass', 0.9, 0.28);
    for (let i = 0; i < 4; i++) {
      this.playSweptNoise(this.sfxGain, t + 0.04 + i * 0.065, 0.07, 1750 + i * 160, 640, 'bandpass', 1.6, 0.22);
    }
  }

  /** Skill 4: Deep vortex suction hum + cinematic shockwave boom */
  playSkill4Vortex(): void {
    if (!this.ctx || !this.sfxGain || this.muted) return;
    const t = this.ctx.currentTime;
    this.playSweptNoise(this.sfxGain, t, 0.62, 340, 1180, 'bandpass', 1.5, 0.26, 0.08);
    const osc = this.ctx.createOscillator();
    const filter = this.ctx.createBiquadFilter();
    const gain = this.ctx.createGain();
    osc.type = 'sawtooth';
    osc.frequency.setValueAtTime(98, t);
    osc.frequency.exponentialRampToValueAtTime(210, t + 0.42);
    osc.frequency.exponentialRampToValueAtTime(56, t + 0.66);
    filter.type = 'lowpass';
    filter.frequency.setValueAtTime(420, t);
    filter.frequency.exponentialRampToValueAtTime(960, t + 0.42);
    gain.gain.setValueAtTime(0.001, t);
    gain.gain.linearRampToValueAtTime(0.22, t + 0.08);
    gain.gain.exponentialRampToValueAtTime(0.0001, t + 0.68);
    osc.connect(filter);
    filter.connect(gain);
    gain.connect(this.sfxGain);
    osc.start(t);
    osc.stop(t + 0.7);
  }

  playSkill4PillarBoom(): void {
    if (!this.ctx || !this.sfxGain || this.muted) return;
    const t = this.ctx.currentTime;
    this.playLowBody(this.sfxGain, 'sine', 96, 24, t, 0.45, 0.64, 280);
    this.playLowBody(this.sfxGain, 'sawtooth', 142, 42, t, 0.36, 0.22, 460);
    this.playSweptNoise(this.sfxGain, t, 0.44, 1400, 180, 'lowpass', 0.85, 0.46);
  }

  playLoot(isGem: boolean): void {
    if (!this.ctx || !this.sfxGain || this.muted) return;
    const t = this.ctx.currentTime;
    // Soft leather pouch pickup rustle (no loud casino ding)
    this.playSweptNoise(this.sfxGain, t, 0.08, 1200, 480, 'bandpass', 1.2, 0.14);
    if (isGem) {
      this.playLowBody(this.sfxGain, 'triangle', 440, 523.25, t + 0.02, 0.16, 0.11, 900);
    }
  }

  playLevelUp(): void {
    if (!this.ctx || !this.sfxGain || this.muted) return;
    const t = this.ctx.currentTime;
    // Warm heroic low-mid brass chord swell
    const notes = [261.63, 329.63, 392.0, 523.25];
    notes.forEach((n, idx) => {
      this.playLowBody(this.sfxGain!, 'sawtooth', n, n, t + idx * 0.06, 0.48, 0.075, 980);
      this.playLowBody(this.sfxGain!, 'triangle', n, n, t + idx * 0.06, 0.45, 0.08, 1100);
    });
  }

  playPortal(): void {
    if (!this.ctx || !this.sfxGain || this.muted) return;
    const t = this.ctx.currentTime;
    this.playSweptNoise(this.sfxGain, t, 0.34, 480, 1400, 'bandpass', 1.5, 0.20, 0.05);
    const notes = [261.63, 329.63, 392.0];
    notes.forEach((n, idx) => {
      this.playLowBody(this.sfxGain!, 'triangle', n, n * 1.01, t + idx * 0.055, 0.28, 0.085, 880);
    });
  }

  playBossWarn(): void {
    if (!this.ctx || !this.sfxGain || this.muted) return;
    const t = this.ctx.currentTime;
    this.playLowBody(this.sfxGain, 'sawtooth', 146.83, 138.59, t, 0.32, 0.18, 520);
    this.playLowBody(this.sfxGain, 'sawtooth', 110.0, 103.83, t + 0.18, 0.42, 0.20, 480);
  }

  playLightningStrike(): void {
    if (!this.ctx || !this.sfxGain || this.muted) return;
    const t = this.ctx.currentTime;
    this.playLowBody(this.sfxGain, 'sine', 108, 28, t, 0.24, 0.48, 340);
    this.playSweptNoise(this.sfxGain, t, 0.24, 3400, 460, 'bandpass', 1.1, 0.36);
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
    this.playSweptNoise(this.sfxGain, t, 0.65, 920, 260, 'bandpass', 1.1, 0.30, 0.05);
  }

  playBossKillFanfare(): void {
    if (!this.ctx || !this.sfxGain || this.muted) return;
    const t = this.ctx.currentTime;
    // Deep dramatic timpani hit + heroic low-mid brass chord progression
    this.playLowBody(this.sfxGain, 'sine', 96, 26, t, 0.55, 0.52, 260);
    const notes = [196.0, 246.94, 293.66, 392.0, 493.88];
    notes.forEach((freq, i) => {
      this.playLowBody(this.sfxGain!, 'sawtooth', freq, freq, t + i * 0.09, 0.85, 0.095, 960);
      this.playLowBody(this.sfxGain!, 'triangle', freq * 0.5, freq * 0.5, t + i * 0.09, 0.9, 0.11, 700);
    });
  }

  playElementHit(element: 'wind' | 'fire' | 'water' | 'thunder', pan = 0, gainScale = 1): void {
    if (!this.ctx || !this.sfxGain || this.muted) return;
    const bus = this.createSpatialBus(pan, gainScale);
    const t = this.ctx.currentTime;
    if (element === 'fire') {
      this.playSweptNoise(bus, t, 0.14, 1080, 260, 'lowpass', 0.9, 0.24);
    } else if (element === 'water') {
      this.playSweptNoise(bus, t, 0.13, 1480, 420, 'bandpass', 1.4, 0.22);
    } else if (element === 'thunder') {
      this.playSweptNoise(bus, t, 0.10, 3100, 780, 'bandpass', 1.6, 0.22);
    } else {
      this.playSweptNoise(bus, t, 0.10, 2250, 720, 'bandpass', 1.5, 0.18);
    }
  }
}
