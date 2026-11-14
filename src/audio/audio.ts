// All sound is synthesised, so there are no audio files and nothing to license.
// Music is a slow generative drone with a sparse minor figure; it darkens as people die.
import { TOTAL_POP } from '../data/world';

/**
 * The game has no sound for now: the user asked for it to be taken out (2026-11-14) and to stay out
 * until they ask for it again. While this is false no AudioContext is ever created, so every sfx,
 * music and tension call below does nothing.
 */
export const AUDIO_ENABLED = false;

export type SfxName =
  | 'click'
  | 'open'
  | 'close2'
  | 'deny'
  | 'pop'
  | 'popRed'
  | 'popBlue'
  | 'evolve'
  | 'devolve'
  | 'enter'
  | 'close'
  | 'conquest'
  | 'major'
  | 'mutate'
  | 'combo';

class AudioEngine {
  private ctx: AudioContext | null = null;
  private sfxBus: GainNode | null = null;
  private musicBus: GainNode | null = null;
  private delay: DelayNode | null = null;
  private sfxLevel = 0.8;
  private musicLevel = 0.55;
  private musicOn = false;
  private droneNodes: { osc: OscillatorNode; gain: GainNode }[] = [];
  private filter: BiquadFilterNode | null = null;
  private heart: GainNode | null = null;
  private tension = 0;
  private nextNote = 0;
  private nextBeat = 0;
  private timer = 0;
  private lastSfx: Partial<Record<SfxName, number>> = {};

  /** Browsers only allow sound after a user gesture, so call this from one. */
  unlock() {
    if (!AUDIO_ENABLED) return;
    if (!this.ctx) {
      const ctx = new AudioContext();
      this.ctx = ctx;
      this.sfxBus = ctx.createGain();
      this.musicBus = ctx.createGain();
      const limiter = ctx.createDynamicsCompressor();
      limiter.threshold.value = -14;
      limiter.ratio.value = 6;
      this.sfxBus.connect(limiter);
      this.musicBus.connect(limiter);
      limiter.connect(ctx.destination);
      // A long dark echo gives the small sounds a sense of an empty room.
      this.delay = ctx.createDelay(1.5);
      this.delay.delayTime.value = 0.42;
      const feedback = ctx.createGain();
      feedback.gain.value = 0.38;
      const tone = ctx.createBiquadFilter();
      tone.type = 'lowpass';
      tone.frequency.value = 1600;
      this.delay.connect(tone);
      tone.connect(feedback);
      feedback.connect(this.delay);
      tone.connect(this.musicBus);
      this.applyVolumes();
    }
    if (this.ctx.state === 'suspended') void this.ctx.resume();
  }

  setVolumes(sfx: number, music: number) {
    this.sfxLevel = sfx;
    this.musicLevel = music;
    this.applyVolumes();
  }

  private applyVolumes() {
    if (this.sfxBus) this.sfxBus.gain.value = this.sfxLevel * 0.9;
    if (this.musicBus) this.musicBus.gain.value = this.musicLevel * 0.55;
  }

  private tone(freq: number, dur: number, opts: { type?: OscillatorType; gain?: number; to?: number; at?: number; echo?: boolean } = {}) {
    const ctx = this.ctx;
    if (!ctx) return;
    const t = ctx.currentTime + (opts.at ?? 0);
    const osc = ctx.createOscillator();
    osc.type = opts.type ?? 'sine';
    osc.frequency.setValueAtTime(freq, t);
    if (opts.to) osc.frequency.exponentialRampToValueAtTime(opts.to, t + dur);
    const g = ctx.createGain();
    const peak = opts.gain ?? 0.2;
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(peak, t + Math.min(0.012, dur / 4));
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    osc.connect(g);
    g.connect(this.sfxBus!);
    if (opts.echo && this.delay) g.connect(this.delay);
    osc.start(t);
    osc.stop(t + dur + 0.05);
  }

  private noise(dur: number, freq: number, gain: number, at = 0, type: BiquadFilterType = 'bandpass') {
    const ctx = this.ctx;
    if (!ctx) return;
    const t = ctx.currentTime + at;
    const length = Math.ceil(ctx.sampleRate * dur);
    const buffer = ctx.createBuffer(1, length, ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < length; i++) data[i] = Math.random() * 2 - 1;
    const src = ctx.createBufferSource();
    src.buffer = buffer;
    const filter = ctx.createBiquadFilter();
    filter.type = type;
    filter.frequency.value = freq;
    const g = ctx.createGain();
    g.gain.setValueAtTime(gain, t);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    src.connect(filter);
    filter.connect(g);
    g.connect(this.sfxBus!);
    src.start(t);
  }

  sfx(name: SfxName) {
    if (!this.ctx) return;
    const now = this.ctx.currentTime;
    if (now - (this.lastSfx[name] ?? -1) < 0.05) return;
    this.lastSfx[name] = now;
    switch (name) {
      case 'click':
        this.tone(900, 0.05, { type: 'triangle', gain: 0.08, to: 600 });
        break;
      case 'open':
        this.tone(320, 0.16, { type: 'sine', gain: 0.1, to: 520 });
        this.noise(0.1, 2400, 0.03);
        break;
      case 'close2':
        this.tone(480, 0.14, { type: 'sine', gain: 0.08, to: 280 });
        break;
      case 'deny':
        this.tone(170, 0.14, { type: 'square', gain: 0.05, to: 130 });
        break;
      case 'pop':
        this.tone(620, 0.09, { type: 'sine', gain: 0.2, to: 1250 });
        this.noise(0.05, 3200, 0.05);
        break;
      case 'popRed':
        this.tone(420, 0.12, { type: 'sine', gain: 0.22, to: 940 });
        this.tone(630, 0.14, { type: 'triangle', gain: 0.1, to: 1400, at: 0.05 });
        break;
      case 'popBlue':
        this.tone(800, 0.1, { type: 'sine', gain: 0.18, to: 1600 });
        this.tone(1200, 0.16, { type: 'sine', gain: 0.08, at: 0.06, echo: true });
        break;
      case 'evolve':
        [220, 330, 440, 660].forEach((f, i) => this.tone(f, 0.28, { type: 'triangle', gain: 0.12, at: i * 0.055, echo: true }));
        this.noise(0.25, 1400, 0.03, 0.05);
        break;
      case 'devolve':
        [440, 330, 220].forEach((f, i) => this.tone(f, 0.22, { type: 'triangle', gain: 0.09, at: i * 0.06 }));
        break;
      case 'enter':
        this.tone(110, 0.7, { type: 'sawtooth', gain: 0.1, to: 55 });
        this.tone(233, 0.5, { type: 'sine', gain: 0.1, at: 0.06, echo: true });
        break;
      case 'close':
        this.tone(150, 0.12, { type: 'square', gain: 0.06 });
        this.noise(0.14, 700, 0.09, 0.02, 'lowpass');
        break;
      case 'conquest':
        this.tone(82, 1.5, { type: 'sawtooth', gain: 0.14, to: 41 });
        this.noise(1.1, 300, 0.12, 0, 'lowpass');
        break;
      case 'major':
        this.tone(349, 0.5, { type: 'triangle', gain: 0.1, echo: true });
        this.tone(466, 0.5, { type: 'triangle', gain: 0.08, at: 0.15, echo: true });
        break;
      case 'mutate':
        this.tone(300, 0.3, { type: 'sawtooth', gain: 0.05, to: 900 });
        this.tone(900, 0.3, { type: 'sawtooth', gain: 0.04, to: 300, at: 0.1 });
        break;
      case 'combo':
        [523, 659, 784, 1046].forEach((f, i) => this.tone(f, 0.35, { type: 'sine', gain: 0.1, at: i * 0.08, echo: true }));
        break;
    }
  }

  // -------------------------------------------------------------------------------------------
  // Music
  // -------------------------------------------------------------------------------------------
  startMusic() {
    this.unlock();
    const ctx = this.ctx;
    if (!ctx || this.musicOn) return;
    this.musicOn = true;
    this.filter = ctx.createBiquadFilter();
    this.filter.type = 'lowpass';
    this.filter.frequency.value = 500;
    this.filter.connect(this.musicBus!);
    for (const [freq, type, gain] of [
      [55, 'sine', 0.3],
      [82.4, 'sine', 0.13],
      [110.3, 'triangle', 0.08],
      [164.2, 'triangle', 0.04],
    ] as [number, OscillatorType, number][]) {
      const osc = ctx.createOscillator();
      osc.type = type;
      osc.frequency.value = freq;
      const g = ctx.createGain();
      g.gain.value = 0.0001;
      g.gain.exponentialRampToValueAtTime(gain, ctx.currentTime + 5);
      osc.connect(g);
      g.connect(this.filter);
      osc.start();
      this.droneNodes.push({ osc, gain: g });
    }
    this.heart = ctx.createGain();
    this.heart.gain.value = 0;
    this.heart.connect(this.musicBus!);
    this.nextNote = ctx.currentTime + 3;
    this.nextBeat = ctx.currentTime + 1;
    this.timer = window.setInterval(() => this.schedule(), 300);
  }

  private schedule() {
    const ctx = this.ctx;
    if (!ctx || !this.musicOn) return;
    const horizon = ctx.currentTime + 0.5;

    // A sparse figure in A minor with a flat second, which is what makes it feel unwell.
    const scale = [220, 233.1, 261.6, 293.7, 329.6, 349.2, 392, 440, 466.2, 523.3];
    while (this.nextNote < horizon) {
      const low = Math.random() < 0.5;
      const freq = scale[Math.floor(Math.random() * (low ? 5 : scale.length))] * (Math.random() < 0.2 ? 0.5 : 1);
      this.musicNote(freq, this.nextNote);
      const pace = 5.2 - this.tension * 3.2;
      this.nextNote += pace + Math.random() * pace;
    }

    // A heartbeat creeps in as the world gets worse, and thins out near the end.
    if (this.tension > 0.12) {
      while (this.nextBeat < horizon) {
        const level = Math.min(0.5, this.tension * 0.7);
        this.beat(this.nextBeat, level);
        this.beat(this.nextBeat + 0.24, level * 0.65);
        this.nextBeat += 1.25 - Math.min(0.45, this.tension * 0.5);
      }
    } else {
      this.nextBeat = horizon + 1;
    }
  }

  private musicNote(freq: number, at: number) {
    const ctx = this.ctx!;
    const osc = ctx.createOscillator();
    osc.type = 'triangle';
    osc.frequency.value = freq;
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, at);
    g.gain.exponentialRampToValueAtTime(0.09, at + 0.05);
    g.gain.exponentialRampToValueAtTime(0.0001, at + 3.2);
    const lp = ctx.createBiquadFilter();
    lp.type = 'lowpass';
    lp.frequency.value = 900;
    osc.connect(lp);
    lp.connect(g);
    g.connect(this.musicBus!);
    g.connect(this.delay!);
    osc.start(at);
    osc.stop(at + 3.4);
  }

  private beat(at: number, level: number) {
    const ctx = this.ctx!;
    const osc = ctx.createOscillator();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(70, at);
    osc.frequency.exponentialRampToValueAtTime(38, at + 0.18);
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, at);
    g.gain.exponentialRampToValueAtTime(level, at + 0.012);
    g.gain.exponentialRampToValueAtTime(0.0001, at + 0.24);
    osc.connect(g);
    g.connect(this.musicBus!);
    osc.start(at);
    osc.stop(at + 0.3);
  }

  /** Called every game day with world totals. */
  setTension(customers: number, loyal: number) {
    const buzz = Math.min(1, Math.pow(customers / TOTAL_POP, 0.4));
    const died = Math.min(1, Math.pow(loyal / TOTAL_POP, 0.5));
    this.tension = Math.min(1, buzz * 0.5 + died * 0.7);
    if (this.filter && this.ctx) this.filter.frequency.setTargetAtTime(420 + this.tension * 900 - died * 500, this.ctx.currentTime, 2);
  }

  stopMusic() {
    if (!this.musicOn || !this.ctx) return;
    this.musicOn = false;
    window.clearInterval(this.timer);
    const t = this.ctx.currentTime;
    for (const { osc, gain } of this.droneNodes) {
      gain.gain.cancelScheduledValues(t);
      gain.gain.setValueAtTime(Math.max(0.0001, gain.gain.value), t);
      gain.gain.exponentialRampToValueAtTime(0.0001, t + 2.5);
      osc.stop(t + 2.6);
    }
    this.droneNodes = [];
    this.tension = 0;
  }

  /** Winning ends in silence and a single low note; losing ends on a hopeful open fifth. */
  endMusic(won: boolean) {
    this.stopMusic();
    if (!this.ctx) return;
    if (won) {
      this.tone(55, 4.5, { type: 'sine', gain: 0.25 });
      this.tone(110, 4, { type: 'triangle', gain: 0.07, echo: true });
    } else {
      [220, 330, 440, 660].forEach((f, i) => this.tone(f, 3, { type: 'sine', gain: 0.08, at: i * 0.25, echo: true }));
    }
  }
}

export const audio = new AudioEngine();
