// Fully procedural Web Audio sound design. No audio files are loaded.

export class AudioEngine {
  constructor() {
    this.ctx = null;
    this.master = null;
    this.comp = null;
    this.noiseBuffer = null;
    this.muted = false;
    this.volume = 0.85;
    this.rumbleGain = null;
    this.windGain = null;
    this.loopsStarted = false;
  }

  init() {
    if (this.ctx) {
      if (this.ctx.state === 'suspended') this.ctx.resume();
      return;
    }
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return;
    try {
      this.ctx = new AC();
    } catch (e) {
      this.ctx = null;
      return;
    }
    this.master = this.ctx.createGain();
    this.master.gain.value = this.muted ? 0 : this.volume;
    this.comp = this.ctx.createDynamicsCompressor();
    this.comp.threshold.value = -16;
    this.comp.knee.value = 18;
    this.comp.ratio.value = 6;
    this.comp.attack.value = 0.004;
    this.comp.release.value = 0.18;
    this.master.connect(this.comp);
    this.comp.connect(this.ctx.destination);

    // 2 second white-noise buffer reused everywhere
    const sr = this.ctx.sampleRate;
    const len = sr * 2;
    const buf = this.ctx.createBuffer(1, len, sr);
    const data = buf.getChannelData(0);
    for (let i = 0; i < len; i++) data[i] = Math.random() * 2 - 1;
    this.noiseBuffer = buf;

    this.startLoops();
    if (this.ctx.state === 'suspended') this.ctx.resume();
  }

  resume() {
    if (this.ctx && this.ctx.state === 'suspended') this.ctx.resume();
  }

  setMuted(muted) {
    this.muted = !!muted;
    if (this.master && this.ctx) {
      const t = this.ctx.currentTime;
      this.master.gain.cancelScheduledValues(t);
      this.master.gain.setTargetAtTime(this.muted ? 0 : this.volume, t, 0.03);
    }
    return this.muted;
  }

  toggleMute() {
    return this.setMuted(!this.muted);
  }

  get now() {
    return this.ctx ? this.ctx.currentTime : 0;
  }

  startLoops() {
    if (this.loopsStarted || !this.ctx) return;
    this.loopsStarted = true;
    // Low train rumble bed
    this.rumbleGain = this.ctx.createGain();
    this.rumbleGain.gain.value = 0;
    this.rumbleGain.connect(this.master);
    const src = this.ctx.createBufferSource();
    src.buffer = this.noiseBuffer;
    src.loop = true;
    const lp = this.ctx.createBiquadFilter();
    lp.type = 'lowpass';
    lp.frequency.value = 130;
    lp.Q.value = 0.8;
    const g = this.ctx.createGain();
    g.gain.value = 1.2;
    src.connect(lp).connect(g).connect(this.rumbleGain);
    src.start();
    const osc = this.ctx.createOscillator();
    osc.type = 'sawtooth';
    osc.frequency.value = 43;
    const olp = this.ctx.createBiquadFilter();
    olp.type = 'lowpass';
    olp.frequency.value = 95;
    const og = this.ctx.createGain();
    og.gain.value = 0.42;
    osc.connect(olp).connect(og).connect(this.rumbleGain);
    osc.start();

    // Wind / rushing air bed
    this.windGain = this.ctx.createGain();
    this.windGain.gain.value = 0;
    this.windGain.connect(this.master);
    const wsrc = this.ctx.createBufferSource();
    wsrc.buffer = this.noiseBuffer;
    wsrc.loop = true;
    const bp = this.ctx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.frequency.value = 620;
    bp.Q.value = 0.55;
    const wg = this.ctx.createGain();
    wg.gain.value = 0.7;
    wsrc.connect(bp).connect(wg).connect(this.windGain);
    wsrc.start();
    const wsrc2 = this.ctx.createBufferSource();
    wsrc2.buffer = this.noiseBuffer;
    wsrc2.loop = true;
    const lp2 = this.ctx.createBiquadFilter();
    lp2.type = 'lowpass';
    lp2.frequency.value = 2300;
    const wg2 = this.ctx.createGain();
    wg2.gain.value = 0.25;
    wsrc2.connect(lp2).connect(wg2).connect(this.windGain);
    wsrc2.start();
  }

  setRumble(level) {
    if (!this.ctx || !this.rumbleGain) return;
    this.rumbleGain.gain.setTargetAtTime(Math.max(0, level) * 0.72, this.ctx.currentTime, 0.16);
  }

  setWind(level) {
    if (!this.ctx || !this.windGain) return;
    this.windGain.gain.setTargetAtTime(Math.max(0, level) * 0.5, this.ctx.currentTime, 0.2);
  }

  // ---------------------------------------------------------------------------
  // Core synth helpers
  // ---------------------------------------------------------------------------
  out(pan = 0) {
    if (!this.ctx) return null;
    if (Math.abs(pan) > 0.01 && this.ctx.createStereoPanner) {
      const p = this.ctx.createStereoPanner();
      p.pan.value = Math.max(-1, Math.min(1, pan));
      p.connect(this.master);
      return p;
    }
    return this.master;
  }

  noise(opts = {}) {
    if (!this.ctx) return;
    const {
      duration = 0.2, filter = 'bandpass', freq = 1200, freqEnd = null, q = 0.9,
      gain = 0.3, attack = 0.003, when = 0, pan = 0, playbackRate = 1
    } = opts;
    const t = this.ctx.currentTime + when;
    const dur = Math.max(0.012, duration);
    const src = this.ctx.createBufferSource();
    src.buffer = this.noiseBuffer;
    src.loop = true;
    src.playbackRate.value = playbackRate;
    let node = src;
    if (filter && filter !== 'none') {
      const f = this.ctx.createBiquadFilter();
      f.type = filter;
      f.Q.value = q;
      f.frequency.setValueAtTime(Math.max(20, freq), t);
      if (freqEnd !== null) f.frequency.exponentialRampToValueAtTime(Math.max(20, freqEnd), t + dur);
      node.connect(f);
      node = f;
    }
    const g = this.ctx.createGain();
    const peak = Math.max(0.0002, gain);
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(peak, t + Math.min(attack, Math.max(0.001, dur * 0.5)));
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    node.connect(g);
    const o = this.out(pan);
    if (o) g.connect(o);
    src.start(t, Math.random() * 1.5);
    src.stop(t + dur + 0.04);
  }

  tone(opts = {}) {
    if (!this.ctx) return;
    const {
      type = 'sine', freq = 440, freqEnd = null, duration = 0.2, gain = 0.2, attack = 0.004,
      when = 0, pan = 0, filter = null, filterFreq = 1200, filterFreqEnd = null, q = 1, detune = 0, vibrato = 0
    } = opts;
    const t = this.ctx.currentTime + when;
    const dur = Math.max(0.015, duration);
    const osc = this.ctx.createOscillator();
    osc.type = type;
    osc.frequency.setValueAtTime(Math.max(20, freq), t);
    osc.detune.value = detune;
    if (freqEnd !== null) osc.frequency.exponentialRampToValueAtTime(Math.max(20, freqEnd), t + dur);
    if (vibrato > 0) {
      const lfo = this.ctx.createOscillator();
      lfo.frequency.value = vibrato;
      const lg = this.ctx.createGain();
      lg.gain.value = freq * 0.035;
      lfo.connect(lg).connect(osc.frequency);
      lfo.start(t);
      lfo.stop(t + dur + 0.03);
    }
    let node = osc;
    if (filter) {
      const f = this.ctx.createBiquadFilter();
      f.type = filter;
      f.Q.value = q;
      f.frequency.setValueAtTime(Math.max(20, filterFreq), t);
      if (filterFreqEnd !== null) f.frequency.exponentialRampToValueAtTime(Math.max(20, filterFreqEnd), t + dur);
      node.connect(f);
      node = f;
    }
    const g = this.ctx.createGain();
    const peak = Math.max(0.0002, gain);
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(peak, t + Math.min(attack, Math.max(0.002, dur * 0.5)));
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    node.connect(g);
    const o = this.out(pan);
    if (o) g.connect(o);
    osc.start(t);
    osc.stop(t + dur + 0.04);
  }

  click(freq = 1800, gain = 0.16, when = 0, pan = 0, duration = 0.03) {
    this.noise({ filter: 'bandpass', freq, q: 2.2, duration, gain, attack: 0.001, when, pan });
    this.tone({ type: 'square', freq: freq * 0.42, freqEnd: freq * 0.25, duration: duration * 0.9, gain: gain * 0.35, when, pan, filter: 'lowpass', filterFreq: 2200 });
  }

  thump(freqStart, freqEnd, duration, gain, when = 0, pan = 0) {
    this.tone({ type: 'sine', freq: freqStart, freqEnd, duration, gain, when, pan, attack: 0.003 });
  }

  // ---------------------------------------------------------------------------
  // Weapons
  // ---------------------------------------------------------------------------
  shoot(id) {
    if (!this.ctx) return;
    if (id === 'pistol') {
      this.noise({ filter: 'bandpass', freq: 1500, freqEnd: 700, q: 0.55, duration: 0.15, gain: 0.62, attack: 0.0015 });
      this.noise({ filter: 'highpass', freq: 3200, duration: 0.05, gain: 0.3, attack: 0.001 });
      this.tone({ type: 'sine', freq: 190, freqEnd: 56, duration: 0.13, gain: 0.62, attack: 0.002 });
      this.click(2400, 0.08, 0.02, 0, 0.025);
    } else if (id === 'shotgun') {
      this.noise({ filter: 'lowpass', freq: 2800, freqEnd: 220, q: 0.6, duration: 0.32, gain: 0.95, attack: 0.001 });
      this.noise({ filter: 'bandpass', freq: 900, freqEnd: 450, q: 0.5, duration: 0.2, gain: 0.55, attack: 0.002 });
      this.tone({ type: 'sine', freq: 135, freqEnd: 36, duration: 0.27, gain: 0.95, attack: 0.003 });
      this.tone({ type: 'triangle', freq: 310, freqEnd: 80, duration: 0.09, gain: 0.3 });
      // pump rack
      this.click(1300, 0.22, 0.28, 0.1, 0.045);
      this.click(900, 0.24, 0.39, 0.1, 0.055);
      this.noise({ filter: 'lowpass', freq: 240, duration: 0.07, gain: 0.26, when: 0.4 });
    } else if (id === 'smg') {
      this.noise({ filter: 'bandpass', freq: 2100, freqEnd: 1100, q: 0.6, duration: 0.07, gain: 0.42, attack: 0.001 });
      this.noise({ filter: 'highpass', freq: 3800, duration: 0.03, gain: 0.2, attack: 0.001 });
      this.tone({ type: 'sine', freq: 200, freqEnd: 72, duration: 0.07, gain: 0.42, attack: 0.002 });
      this.click(2600, 0.06, 0.012, 0, 0.02);
    } else if (id === 'rail') {
      this.tone({ type: 'sawtooth', freq: 1700, freqEnd: 210, duration: 0.19, gain: 0.24, filter: 'bandpass', filterFreq: 1600, filterFreqEnd: 400, q: 2.2 });
      this.tone({ type: 'sine', freq: 1300, freqEnd: 140, duration: 0.22, gain: 0.24 });
      this.noise({ filter: 'highpass', freq: 1400, duration: 0.11, gain: 0.5, attack: 0.001 });
      this.noise({ filter: 'lowpass', freq: 2200, freqEnd: 200, duration: 0.34, gain: 0.8, attack: 0.002 });
      this.tone({ type: 'sine', freq: 92, freqEnd: 30, duration: 0.34, gain: 0.9, attack: 0.003 });
      this.tone({ type: 'sine', freq: 2450, freqEnd: 620, duration: 0.3, gain: 0.09, when: 0.02 });
      this.click(1900, 0.1, 0.04, 0, 0.03);
    }
  }

  dryFire() {
    this.click(2700, 0.18, 0, 0, 0.022);
    this.tone({ type: 'square', freq: 420, freqEnd: 200, duration: 0.035, gain: 0.06, filter: 'lowpass', filterFreq: 1800 });
  }

  weaponSwap() {
    this.click(1700, 0.13, 0, 0, 0.03);
    this.click(1100, 0.16, 0.09, 0, 0.04);
    this.noise({ filter: 'highpass', freq: 2500, duration: 0.05, gain: 0.07, when: 0.16 });
  }

  reload(id, phase = 'start') {
    if (!this.ctx) return;
    if (phase === 'start') {
      if (id === 'shotgun') {
        this.click(1500, 0.16, 0.02, 0, 0.035);
        this.click(900, 0.2, 0.12, 0, 0.05);
      } else if (id === 'rail') {
        this.tone({ type: 'sine', freq: 640, freqEnd: 240, duration: 0.28, gain: 0.12 });
        this.click(1200, 0.18, 0.06, 0, 0.05);
        this.click(700, 0.22, 0.26, 0, 0.07);
      } else {
        this.click(1800, 0.17, 0.03, 0, 0.03);
        this.click(950, 0.22, 0.16, 0, 0.055);
        this.noise({ filter: 'bandpass', freq: 600, duration: 0.08, gain: 0.14, when: 0.17 });
      }
    } else if (phase === 'shell') {
      this.click(1400, 0.17, 0, 0, 0.03);
      this.tone({ type: 'square', freq: 520, freqEnd: 240, duration: 0.045, gain: 0.09, filter: 'lowpass', filterFreq: 1600, when: 0.02 });
      this.noise({ filter: 'lowpass', freq: 420, duration: 0.06, gain: 0.16, when: 0.03 });
      this.click(1000, 0.1, 0.11, 0, 0.03);
    } else if (phase === 'finish') {
      if (id === 'shotgun') {
        this.click(1350, 0.24, 0.0, 0, 0.045);
        this.click(950, 0.26, 0.11, 0, 0.055);
        this.noise({ filter: 'lowpass', freq: 260, duration: 0.08, gain: 0.26, when: 0.11 });
      } else if (id === 'rail') {
        this.tone({ type: 'sine', freq: 220, freqEnd: 880, duration: 0.26, gain: 0.14 });
        this.click(1600, 0.2, 0.06, 0, 0.04);
        this.tone({ type: 'triangle', freq: 1200, freqEnd: 1600, duration: 0.16, gain: 0.06, when: 0.2 });
      } else {
        this.click(1900, 0.2, 0.0, 0, 0.03);
        this.click(1300, 0.22, 0.08, 0, 0.04);
        this.noise({ filter: 'lowpass', freq: 340, duration: 0.06, gain: 0.2, when: 0.08 });
      }
    } else if (phase === 'cancel') {
      this.click(1100, 0.13, 0, 0, 0.035);
    }
  }

  hit(kind = 'body') {
    if (kind === 'kill') {
      this.tone({ type: 'triangle', freq: 900, freqEnd: 500, duration: 0.07, gain: 0.13 });
      this.click(2400, 0.14, 0, 0, 0.022);
    } else if (kind === 'head') {
      this.tone({ type: 'triangle', freq: 1900, freqEnd: 1500, duration: 0.055, gain: 0.15 });
      this.click(3200, 0.13, 0, 0, 0.018);
    } else {
      this.click(1700, 0.12, 0, 0, 0.022);
    }
  }

  // ---------------------------------------------------------------------------
  // Zombies
  // ---------------------------------------------------------------------------
  zombieGroan(type = 'shambler', pan = 0, dist = 8) {
    if (!this.ctx) return;
    const vol = Math.max(0.04, 1 / (1 + dist * 0.085));
    const base = type === 'brute' ? 58 : type === 'runner' ? 148 : 92;
    const f = base * (0.84 + Math.random() * 0.32);
    const dur = type === 'brute' ? 1.25 : type === 'runner' ? 0.42 : 0.9;
    const g = 0.22 * vol;
    this.tone({ type: 'sawtooth', freq: f, freqEnd: f * 0.72, duration: dur, gain: g, attack: 0.12, pan, filter: 'bandpass', filterFreq: f * 4.2, filterFreqEnd: f * 2.6, q: 3.2 });
    this.tone({ type: 'square', freq: f * 0.5, freqEnd: f * 0.4, duration: dur * 0.9, gain: g * 0.35, attack: 0.1, pan, filter: 'lowpass', filterFreq: 420 });
    if (type === 'runner') {
      this.noise({ filter: 'bandpass', freq: 1300, freqEnd: 700, q: 1.6, duration: 0.38, gain: 0.07 * vol, attack: 0.05, pan });
    } else {
      this.noise({ filter: 'lowpass', freq: 520, freqEnd: 300, duration: dur * 0.9, gain: 0.08 * vol, attack: 0.1, pan });
    }
  }

  zombieSnarl(type = 'shambler', pan = 0) {
    if (!this.ctx) return;
    const base = type === 'brute' ? 74 : type === 'runner' ? 190 : 118;
    this.tone({ type: 'sawtooth', freq: base, freqEnd: base * 1.5, duration: 0.32, gain: type === 'brute' ? 0.28 : 0.2, attack: 0.03, pan, filter: 'bandpass', filterFreq: base * 5, filterFreqEnd: base * 7, q: 2.6 });
    this.noise({ filter: 'bandpass', freq: 1100, freqEnd: 1900, q: 1.2, duration: 0.3, gain: type === 'brute' ? 0.16 : 0.11, attack: 0.04, pan });
  }

  zombieAttack(type = 'shambler', pan = 0) {
    if (!this.ctx) return;
    const low = type === 'brute' ? 74 : 130;
    this.noise({ filter: 'bandpass', freq: 520, freqEnd: 1300, q: 1.0, duration: 0.19, gain: type === 'brute' ? 0.26 : 0.18, attack: 0.025, pan });
    this.tone({ type: 'sawtooth', freq: low, freqEnd: low * 0.62, duration: 0.24, gain: type === 'brute' ? 0.22 : 0.12, attack: 0.02, pan, filter: 'lowpass', filterFreq: 600 });
    this.thump(type === 'brute' ? 105 : 140, 45, type === 'brute' ? 0.25 : 0.13, type === 'brute' ? 0.5 : 0.24);
  }

  zombieMiss(type = 'shambler', pan = 0) {
    if (!this.ctx) return;
    this.noise({ filter: 'bandpass', freq: 420, freqEnd: 1150, q: 1.3, duration: 0.2, gain: 0.15, attack: 0.03, pan });
    this.tone({ type: 'sawtooth', freq: type === 'brute' ? 80 : 140, freqEnd: 70, duration: 0.18, gain: 0.07, attack: 0.03, pan, filter: 'lowpass', filterFreq: 500 });
  }

  windowScratch(pan = 0) {
    if (!this.ctx) return;
    this.noise({ filter: 'bandpass', freq: 2600, freqEnd: 1900, q: 5.5, duration: 0.16, gain: 0.055, attack: 0.02, pan });
    this.tone({ type: 'sawtooth', freq: 1900, freqEnd: 1500, duration: 0.13, gain: 0.022, attack: 0.02, pan, filter: 'bandpass', filterFreq: 2400, q: 5 });
  }

  glassBreak(pan = 0) {
    if (!this.ctx) return;
    this.noise({ filter: 'highpass', freq: 1900, duration: 0.4, gain: 0.5, attack: 0.002, pan });
    this.noise({ filter: 'bandpass', freq: 3600, freqEnd: 2600, q: 1.2, duration: 0.3, gain: 0.34, pan });
    for (let i = 0; i < 7; i++) {
      const when = 0.02 + Math.random() * 0.28;
      this.tone({ type: 'triangle', freq: 2100 + Math.random() * 3200, freqEnd: 1500 + Math.random() * 1200, duration: 0.09 + Math.random() * 0.1, gain: 0.055, attack: 0.002, when, pan });
    }
    this.thump(150, 55, 0.16, 0.34);
  }

  // ---------------------------------------------------------------------------
  // Player / world
  // ---------------------------------------------------------------------------
  footstep(sprinting = false, train = false) {
    if (!this.ctx) return;
    const g = sprinting ? 0.17 : 0.12;
    this.noise({ filter: 'lowpass', freq: 240, freqEnd: 110, duration: 0.075, gain: g, attack: 0.004, pan: train ? -0.05 : 0.02 });
    this.thump(sprinting ? 92 : 82, 48, 0.065, g * 0.9);
    if (!train) this.click(1100, 0.026, 0, 0, 0.02);
  }

  jump() {
    this.noise({ filter: 'bandpass', freq: 380, freqEnd: 680, q: 0.8, duration: 0.09, gain: 0.1, attack: 0.008, pan: 0.05 });
  }

  land(strength = 1) {
    this.thump(110, 42, 0.14, 0.32 * strength);
    this.noise({ filter: 'lowpass', freq: 260, duration: 0.09, gain: 0.16 * strength });
  }

  playerHurt(amount = 10) {
    if (!this.ctx) return;
    const k = Math.min(1.6, 0.65 + amount / 35);
    this.thump(105, 38, 0.26, 0.62 * k);
    this.noise({ filter: 'lowpass', freq: 1100, freqEnd: 280, duration: 0.22, gain: 0.3 * k, attack: 0.003 });
    this.tone({ type: 'sawtooth', freq: 180, freqEnd: 70, duration: 0.24, gain: 0.12 * k, filter: 'lowpass', filterFreq: 600 });
    this.noise({ filter: 'bandpass', freq: 1900, q: 2.5, duration: 0.08, gain: 0.2, attack: 0.002 });
  }

  heartbeat() {
    if (!this.ctx) return;
    this.thump(62, 42, 0.11, 0.3);
    this.thump(56, 38, 0.13, 0.22, 0.16);
  }

  pickup(kind = 'ammo') {
    if (!this.ctx) return;
    const notes = kind === 'med' ? [523, 659, 880] : [440, 587, 740];
    notes.forEach((f, i) => {
      this.tone({ type: 'triangle', freq: f, duration: 0.14, gain: 0.12, when: i * 0.065, attack: 0.006 });
      this.tone({ type: 'sine', freq: f * 2, duration: 0.09, gain: 0.035, when: i * 0.065, attack: 0.004 });
    });
    this.click(2200, 0.09, 0, 0, 0.03);
  }

  denied() {
    this.tone({ type: 'square', freq: 190, freqEnd: 140, duration: 0.12, gain: 0.07, filter: 'lowpass', filterFreq: 700 });
  }

  waveStart(wave, total) {
    if (!this.ctx) return;
    this.tone({ type: 'triangle', freq: 392, duration: 0.26, gain: 0.11, attack: 0.008 });
    this.tone({ type: 'triangle', freq: 523.25, duration: 0.32, gain: 0.11, attack: 0.008, when: 0.16 });
    this.thump(88, 44, 0.35, 0.28, 0.16);
    this.noise({ filter: 'lowpass', freq: 380, freqEnd: 140, duration: 0.45, gain: 0.12, when: 0.1 });
  }

  waveClear() {
    if (!this.ctx) return;
    this.tone({ type: 'triangle', freq: 659.25, duration: 0.2, gain: 0.1 });
    this.tone({ type: 'triangle', freq: 880, duration: 0.34, gain: 0.1, when: 0.13 });
    this.tone({ type: 'sine', freq: 1318.5, duration: 0.3, gain: 0.04, when: 0.13 });
  }

  stationChime() {
    if (!this.ctx) return;
    // PA ding-dong
    this.tone({ type: 'sine', freq: 659.25, duration: 0.75, gain: 0.11, attack: 0.012, filter: 'lowpass', filterFreq: 2600 });
    this.tone({ type: 'sine', freq: 523.25, duration: 1.05, gain: 0.11, attack: 0.012, when: 0.34, filter: 'lowpass', filterFreq: 2400 });
    this.tone({ type: 'sine', freq: 1046.5, duration: 0.5, gain: 0.025, when: 0.34 });
  }

  trainHorn(long = true) {
    if (!this.ctx) return;
    const dur = long ? 1.7 : 0.9;
    const chord = [220, 277.18, 329.63];
    chord.forEach((f, i) => {
      this.tone({
        type: 'sawtooth', freq: f, duration: dur, gain: 0.125, attack: 0.09, when: i * 0.015,
        filter: 'lowpass', filterFreq: 1250, filterFreqEnd: 850, q: 0.9
      });
      this.tone({
        type: 'square', freq: f * 0.5, duration: dur, gain: 0.045, attack: 0.1, when: i * 0.015,
        filter: 'lowpass', filterFreq: 500
      });
    });
    this.noise({ filter: 'bandpass', freq: 620, q: 0.7, duration: dur * 0.9, gain: 0.05, attack: 0.12 });
  }

  trainBrakes() {
    if (!this.ctx) return;
    // Long metal screech + air release
    this.tone({ type: 'sawtooth', freq: 1340, freqEnd: 760, duration: 2.5, gain: 0.055, attack: 0.35, filter: 'bandpass', filterFreq: 1900, filterFreqEnd: 1200, q: 4.5, vibrato: 11 });
    this.tone({ type: 'square', freq: 1820, freqEnd: 1040, duration: 2.1, gain: 0.022, attack: 0.3, filter: 'bandpass', filterFreq: 2400, q: 6, vibrato: 8 });
    this.noise({ filter: 'highpass', freq: 1500, freqEnd: 900, q: 0.6, duration: 2.6, gain: 0.13, attack: 0.3 });
    this.noise({ filter: 'bandpass', freq: 2800, q: 0.8, duration: 1.6, gain: 0.11, attack: 0.04, when: 1.9 });
    this.thump(72, 40, 0.8, 0.25, 1.8);
  }

  doorOpen() {
    if (!this.ctx) return;
    this.noise({ filter: 'highpass', freq: 2200, freqEnd: 1200, q: 0.8, duration: 0.75, gain: 0.24, attack: 0.03 });
    this.noise({ filter: 'lowpass', freq: 260, duration: 0.3, gain: 0.16, attack: 0.01, when: 0.02 });
    this.click(1100, 0.17, 0.02, 0, 0.045);
    this.tone({ type: 'sine', freq: 880, duration: 0.24, gain: 0.07, when: 0.16 });
    this.tone({ type: 'sine', freq: 1174.7, duration: 0.4, gain: 0.07, when: 0.32 });
  }

  doorClose() {
    if (!this.ctx) return;
    this.noise({ filter: 'bandpass', freq: 1600, freqEnd: 800, q: 0.7, duration: 1.15, gain: 0.1, attack: 0.3 });
    this.click(1300, 0.2, 0.95, 0, 0.05);
    this.thump(128, 46, 0.22, 0.4, 1.02);
    this.noise({ filter: 'highpass', freq: 2000, duration: 0.4, gain: 0.2, attack: 0.02, when: 1.1 });
    // departure beeps
    for (let i = 0; i < 3; i++) {
      this.tone({ type: 'square', freq: 880, duration: 0.09, gain: 0.045, when: 0.12 + i * 0.19, filter: 'lowpass', filterFreq: 2200 });
    }
  }

  transitClack(intensity = 1) {
    if (!this.ctx) return;
    const g = 0.12 * intensity;
    this.noise({ filter: 'bandpass', freq: 950 + Math.random() * 250, q: 1.6, duration: 0.055, gain: g, attack: 0.002, pan: -0.15 });
    this.noise({ filter: 'bandpass', freq: 720 + Math.random() * 180, q: 1.7, duration: 0.065, gain: g * 0.85, when: 0.085, pan: 0.15 });
    this.thump(88, 44, 0.085, 0.3 * intensity);
    this.noise({ filter: 'lowpass', freq: 190, duration: 0.14, gain: 0.18 * intensity });
  }

  doorBell() {
    if (!this.ctx) return;
    this.tone({ type: 'sine', freq: 1174.7, duration: 0.2, gain: 0.08 });
    this.tone({ type: 'sine', freq: 1174.7, duration: 0.28, gain: 0.08, when: 0.24 });
  }

  gameOver() {
    if (!this.ctx) return;
    this.setRumble(0);
    this.setWind(0);
    this.tone({ type: 'sawtooth', freq: 146.8, freqEnd: 55, duration: 2.6, gain: 0.2, attack: 0.05, filter: 'lowpass', filterFreq: 700, filterFreqEnd: 180 });
    this.tone({ type: 'sine', freq: 110, freqEnd: 41, duration: 3.2, gain: 0.3, attack: 0.05 });
    this.noise({ filter: 'lowpass', freq: 420, freqEnd: 90, duration: 2.8, gain: 0.2, attack: 0.08 });
    this.click(900, 0.12, 0.5, 0, 0.08);
  }

  uiClick() {
    if (!this.ctx) return;
    this.tone({ type: 'triangle', freq: 680, freqEnd: 900, duration: 0.07, gain: 0.08, attack: 0.004 });
    this.click(2100, 0.08, 0, 0, 0.025);
  }

  pauseToggle(open = true) {
    if (!this.ctx) return;
    this.tone({ type: 'triangle', freq: open ? 520 : 400, freqEnd: open ? 390 : 560, duration: 0.12, gain: 0.07 });
  }
}
