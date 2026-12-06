const midiToFreq = (midi) => 440 * Math.pow(2, (midi - 69) / 12);

// 每套场景使用不同的和声、节奏与配器，避免整局游戏只有一段循环
const MOOD_CONF = {
  title: {
    bpm: 82, pad: 'triangle', pluck: 'triangle',
    prog: [[60, 64, 67, 71], [57, 60, 64, 67], [53, 57, 60, 64], [55, 59, 62, 65]],
    scale: [0, 2, 4, 7, 9, 12], root: 72,
    rhythm: 'soft', density: 0.55, bass: [0, 3, 6], ambience: 'air'
  },
  grass: {
    bpm: 96, pad: 'triangle', pluck: 'sine',
    prog: [[60, 64, 67], [65, 69, 72], [57, 60, 64], [67, 71, 74]],
    scale: [0, 2, 4, 7, 9, 12], root: 76,
    rhythm: 'light', density: 0.62, bass: [0, 2, 4, 6], ambience: null
  },
  day: {
    bpm: 92, pad: 'triangle', pluck: 'triangle',
    prog: [[60, 64, 67], [57, 60, 64], [53, 57, 60], [55, 59, 62]],
    scale: [0, 2, 4, 7, 9, 12], root: 72,
    rhythm: 'light', density: 0.6, bass: [0, 2, 4, 6], ambience: null
  },
  dusk: {
    bpm: 78, pad: 'sine', pluck: 'triangle',
    prog: [[57, 60, 64, 67], [53, 57, 60, 64], [48, 52, 55, 59], [55, 59, 62, 66]],
    scale: [0, 2, 3, 7, 9, 12], root: 69,
    rhythm: 'dusk', density: 0.44, bass: [0, 3, 6], ambience: 'air'
  },
  night: {
    bpm: 70, pad: 'sine', pluck: 'sine',
    prog: [[52, 55, 59, 64], [48, 52, 55, 59], [45, 48, 52, 55], [50, 53, 57, 60]],
    scale: [0, 2, 3, 7, 9, 12], root: 67,
    rhythm: 'night', density: 0.32, bass: [0, 4], ambience: 'air'
  },
  rain: {
    bpm: 86, pad: 'sine', pluck: 'triangle',
    prog: [[57, 60, 64], [55, 59, 62], [53, 57, 60], [50, 53, 57]],
    scale: [0, 2, 3, 7, 10, 12], root: 69,
    rhythm: 'dusk', density: 0.5, bass: [0, 2, 5], ambience: 'rain'
  },
  storm: {
    bpm: 74, pad: 'sine', pluck: 'triangle',
    prog: [[45, 48, 52], [50, 53, 57], [43, 46, 50], [48, 52, 55]],
    scale: [0, 2, 3, 7, 9, 12], root: 64,
    rhythm: 'storm', density: 0.4, bass: [0, 3, 6], ambience: 'storm'
  },
  legend: {
    bpm: 100, pad: 'triangle', pluck: 'triangle',
    prog: [[60, 64, 67, 71], [65, 69, 72, 76], [57, 60, 64, 67], [55, 59, 62, 66]],
    scale: [0, 2, 4, 7, 9, 12, 14], root: 72,
    rhythm: 'legend', density: 0.66, bass: [0, 2, 4, 6], ambience: 'air'
  }
};

const RHYTHMS = {
  soft: { kick: [0, 4], snare: [2, 6], hat: [0, 2, 4, 6], hatGain: 0.016, hatFreq: 6200 },
  light: { kick: [0, 4], snare: [2, 6], hat: [1, 3, 5, 7], hatGain: 0.022, hatFreq: 7600 },
  dusk: { kick: [0, 5], snare: [3], hat: [0, 2, 4, 6], hatGain: 0.015, hatFreq: 5600 },
  night: { kick: [0], snare: [], hat: [2, 6], hatGain: 0.01, hatFreq: 5200, rim: [3, 7] },
  storm: { kick: [0, 3, 6], snare: [2, 5], hat: [1, 3, 5, 7], hatGain: 0.018, hatFreq: 6800 },
  legend: { kick: [0, 2, 4, 6], snare: [2, 6], hat: [1, 3, 5, 7], hatGain: 0.026, hatFreq: 8200 }
};

export class AudioManager {
  constructor(settings) {
    this.settings = settings;
    this.ctx = null;
    this.master = null;
    this.bgmGain = null;
    this.sfxGain = null;
    this.delay = null;
    this.delaySend = null;
    this.noiseBuffer = null;
    this.ambienceBuffer = null;
    this.ambience = null;
    this.ambienceGain = null;
    this.ambienceFilter = null;
    this.bgmTimer = null;
    this.mood = 'title';
    this.conf = MOOD_CONF.title;
    this.rhythm = RHYTHMS[this.conf.rhythm];
    this.step = 0;
    this.nextTime = 0;
    this.started = false;
    this.paused = false;
  }

  unlock() {
    if (this.ctx) {
      if (this.ctx.state === 'suspended') this.ctx.resume();
      return;
    }
    const Ctx = window.AudioContext || window.webkitAudioContext;
    if (!Ctx) return;
    this.ctx = new Ctx();
    this.master = this.ctx.createGain();
    this.master.gain.value = 0.9;
    const limiter = this.ctx.createDynamicsCompressor();
    limiter.threshold.value = -6;
    limiter.knee.value = 6;
    limiter.ratio.value = 8;
    this.master.connect(limiter);
    limiter.connect(this.ctx.destination);

    this.bgmGain = this.ctx.createGain();
    this.bgmGain.gain.value = this.settings.bgm * 0.32;
    this.bgmGain.connect(this.master);

    this.delay = this.ctx.createDelay(0.8);
    this.delay.delayTime.value = 0.27;
    this.delaySend = this.ctx.createGain();
    this.delaySend.gain.value = 0.34;
    const delayFilter = this.ctx.createBiquadFilter();
    delayFilter.type = 'lowpass';
    delayFilter.frequency.value = 2400;
    const delayFeedback = this.ctx.createGain();
    delayFeedback.gain.value = 0.3;
    this.delaySend.connect(this.delay);
    this.delay.connect(delayFilter);
    delayFilter.connect(delayFeedback);
    delayFeedback.connect(this.delay);
    delayFilter.connect(this.bgmGain);

    this.sfxGain = this.ctx.createGain();
    this.sfxGain.gain.value = this.settings.sfx * 0.7;
    this.sfxGain.connect(this.master);

    const length = this.ctx.sampleRate * 0.6;
    this.noiseBuffer = this.ctx.createBuffer(1, length, this.ctx.sampleRate);
    const data = this.noiseBuffer.getChannelData(0);
    for (let i = 0; i < length; i += 1) data[i] = Math.random() * 2 - 1;

    const ambienceLength = this.ctx.sampleRate * 2;
    this.ambienceBuffer = this.ctx.createBuffer(1, ambienceLength, this.ctx.sampleRate);
    const ambienceData = this.ambienceBuffer.getChannelData(0);
    for (let i = 0; i < ambienceLength; i += 1) ambienceData[i] = Math.random() * 2 - 1;

    this.buildAmbience();

    this.started = true;
    this.startBgm(this.mood);
  }

  buildAmbience() {
    const src = this.ctx.createBufferSource();
    src.buffer = this.ambienceBuffer;
    src.loop = true;
    this.ambienceFilter = this.ctx.createBiquadFilter();
    this.ambienceFilter.type = 'lowpass';
    this.ambienceFilter.frequency.value = 900;
    this.ambienceGain = this.ctx.createGain();
    this.ambienceGain.gain.value = 0;
    src.connect(this.ambienceFilter);
    this.ambienceFilter.connect(this.ambienceGain);
    this.ambienceGain.connect(this.master);
    src.start();
    this.ambience = src;
  }

  setAmbience(name) {
    if (!this.ctx || !this.ambienceGain) return;
    const t = this.ctx.currentTime;
    let gain = 0;
    let freq = 900;
    let type = 'lowpass';
    if (name === 'rain') {
      gain = 0.05;
      freq = 1600;
      type = 'bandpass';
    } else if (name === 'storm') {
      gain = 0.09;
      freq = 620;
      type = 'lowpass';
    } else if (name === 'air') {
      gain = 0.02;
      freq = 480;
      type = 'lowpass';
    }
    this.ambienceFilter.type = type;
    this.ambienceFilter.frequency.setTargetAtTime(freq, t, 0.6);
    this.ambienceGain.gain.setTargetAtTime(gain, t, 0.9);
  }

  setVolumes(bgm, sfx) {
    this.settings.bgm = bgm;
    this.settings.sfx = sfx;
    if (this.bgmGain) this.bgmGain.gain.setTargetAtTime(bgm * 0.32, this.ctx.currentTime, 0.1);
    if (this.sfxGain) this.sfxGain.gain.setTargetAtTime(sfx * 0.7, this.ctx.currentTime, 0.1);
  }

  setMood(mood) {
    const next = MOOD_CONF[mood] ? mood : 'day';
    if (this.mood === next && this.bgmTimer) return;
    this.mood = next;
    if (this.ctx) this.startBgm(next);
  }

  startBgm(mood) {
    if (!this.ctx) return;
    if (this.bgmTimer) clearInterval(this.bgmTimer);
    this.conf = MOOD_CONF[mood] || MOOD_CONF.day;
    this.rhythm = RHYTHMS[this.conf.rhythm] || RHYTHMS.light;
    this.step = 0;
    this.nextTime = this.ctx.currentTime + 0.12;
    this.setAmbience(this.conf.ambience);
    this.bgmTimer = setInterval(() => this.schedule(), 200);
    this.schedule();
  }

  schedule() {
    if (!this.ctx || this.paused) return;
    const lookahead = this.ctx.currentTime + 0.8;
    const stepDur = 60 / this.conf.bpm / 2;
    let guard = 0;
    while (this.nextTime < lookahead && guard < 24) {
      const step = this.step;
      const t = this.nextTime;
      const bar = step % 8;
      const barIndex = Math.floor(step / 8);
      const conf = this.conf;
      const rhythm = this.rhythm;

      if (bar === 0) {
        const chord = conf.prog[barIndex % conf.prog.length];
        this.pad(chord, stepDur * 8, t);
      }

      if (conf.bass.includes(bar)) {
        const chord = conf.prog[barIndex % conf.prog.length];
        const bass = chord[0] - 24;
        this.pluck(midiToFreq(bass), t, 0.34, 0.05, 'sine');
      }

      if (rhythm.kick.includes(bar)) this.kick(t);
      if (rhythm.snare.includes(bar)) this.snare(t);
      if (rhythm.hat.includes(bar)) this.hat(t, rhythm.hatGain, rhythm.hatFreq);
      if (rhythm.rim?.includes(bar)) this.rim(t);

      if (bar % 2 === 1 && Math.random() < conf.density) {
        const chord = conf.prog[barIndex % conf.prog.length];
        const useChordTone = Math.random() < 0.5;
        const midi = useChordTone
          ? chord[Math.floor(Math.random() * chord.length)] + 12
          : conf.root + conf.scale[Math.floor(Math.random() * conf.scale.length)];
        this.pluck(midiToFreq(midi), t + 0.01, 0.2, 0.03, conf.pluck);
      }

      if (bar === 4 && Math.random() < conf.density * 0.8) {
        const midi = conf.root + 12 + conf.scale[Math.floor(Math.random() * conf.scale.length)];
        this.pluck(midiToFreq(midi), t, 0.3, 0.022, conf.pad);
      }

      this.nextTime += stepDur;
      this.step += 1;
      guard += 1;
    }
  }

  pad(midis, duration, when) {
    const gain = this.ctx.createGain();
    gain.gain.setValueAtTime(0, when);
    gain.gain.linearRampToValueAtTime(0.045, when + 0.8);
    gain.gain.linearRampToValueAtTime(0.0, when + duration + 0.3);
    const filter = this.ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.setValueAtTime(900, when);
    filter.frequency.linearRampToValueAtTime(1400, when + duration * 0.5);
    filter.connect(gain);
    gain.connect(this.bgmGain);
    for (const midi of midis) {
      const osc = this.ctx.createOscillator();
      osc.type = this.conf.pad;
      osc.frequency.value = midiToFreq(midi);
      osc.detune.value = (Math.random() - 0.5) * 8;
      osc.connect(filter);
      osc.start(when);
      osc.stop(when + duration + 0.4);
    }
  }

  pluck(freq, when, duration, volume, type) {
    const osc = this.ctx.createOscillator();
    osc.type = type;
    osc.frequency.value = freq;
    const gain = this.ctx.createGain();
    gain.gain.setValueAtTime(0, when);
    gain.gain.linearRampToValueAtTime(volume, when + 0.015);
    gain.gain.exponentialRampToValueAtTime(0.0001, when + duration);
    osc.connect(gain);
    gain.connect(this.bgmGain);
    if (this.delaySend) gain.connect(this.delaySend);
    osc.start(when);
    osc.stop(when + duration + 0.05);
  }

  kick(when) {
    const osc = this.ctx.createOscillator();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(132, when);
    osc.frequency.exponentialRampToValueAtTime(46, when + 0.16);
    const gain = this.ctx.createGain();
    gain.gain.setValueAtTime(0.18, when);
    gain.gain.exponentialRampToValueAtTime(0.0001, when + 0.2);
    osc.connect(gain);
    gain.connect(this.bgmGain);
    osc.start(when);
    osc.stop(when + 0.22);
  }

  snare(when) {
    const src = this.ctx.createBufferSource();
    src.buffer = this.noiseBuffer;
    const filter = this.ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.value = 1900;
    filter.Q.value = 0.8;
    const gain = this.ctx.createGain();
    gain.gain.setValueAtTime(0.05, when);
    gain.gain.exponentialRampToValueAtTime(0.0001, when + 0.12);
    src.connect(filter);
    filter.connect(gain);
    gain.connect(this.bgmGain);
    src.start(when);
    src.stop(when + 0.14);
    const body = this.ctx.createOscillator();
    body.type = 'triangle';
    body.frequency.setValueAtTime(190, when);
    const bodyGain = this.ctx.createGain();
    bodyGain.gain.setValueAtTime(0.035, when);
    bodyGain.gain.exponentialRampToValueAtTime(0.0001, when + 0.08);
    body.connect(bodyGain);
    bodyGain.connect(this.bgmGain);
    body.start(when);
    body.stop(when + 0.1);
  }

  hat(when, volume, freq) {
    const src = this.ctx.createBufferSource();
    src.buffer = this.noiseBuffer;
    const filter = this.ctx.createBiquadFilter();
    filter.type = 'highpass';
    filter.frequency.value = freq || 7000;
    const gain = this.ctx.createGain();
    gain.gain.setValueAtTime(volume, when);
    gain.gain.exponentialRampToValueAtTime(0.0001, when + 0.045);
    src.connect(filter);
    filter.connect(gain);
    gain.connect(this.bgmGain);
    src.start(when);
    src.stop(when + 0.06);
  }

  rim(when) {
    const osc = this.ctx.createOscillator();
    osc.type = 'triangle';
    osc.frequency.value = 1150;
    const gain = this.ctx.createGain();
    gain.gain.setValueAtTime(0.022, when);
    gain.gain.exponentialRampToValueAtTime(0.0001, when + 0.05);
    osc.connect(gain);
    gain.connect(this.bgmGain);
    osc.start(when);
    osc.stop(when + 0.06);
  }

  tone(freq, duration = 0.2, options = {}) {
    if (!this.ctx) return;
    const {
      type = 'sine', gain = 0.12, delay = 0, slideTo = null, when = null
    } = options;
    const t = when ?? this.ctx.currentTime + delay;
    const osc = this.ctx.createOscillator();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, t);
    if (slideTo) osc.frequency.exponentialRampToValueAtTime(Math.max(30, slideTo), t + duration);
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(0.0001, t);
    g.gain.linearRampToValueAtTime(gain, t + 0.012);
    g.gain.exponentialRampToValueAtTime(0.0001, t + duration);
    osc.connect(g);
    g.connect(this.sfxGain);
    osc.start(t);
    osc.stop(t + duration + 0.03);
  }

  noise(duration = 0.2, freq = 1200, gain = 0.08, delay = 0) {
    if (!this.ctx) return;
    const t = this.ctx.currentTime + delay;
    const src = this.ctx.createBufferSource();
    src.buffer = this.noiseBuffer;
    const filter = this.ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.setValueAtTime(freq, t);
    filter.frequency.exponentialRampToValueAtTime(Math.max(120, freq * 0.25), t + duration);
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(0.0001, t);
    g.gain.linearRampToValueAtTime(gain, t + 0.015);
    g.gain.exponentialRampToValueAtTime(0.0001, t + duration);
    src.connect(filter);
    filter.connect(g);
    g.connect(this.sfxGain);
    src.start(t);
    src.stop(t + duration + 0.02);
  }

  play(name, data = {}) {
    if (!this.ctx || this.paused) return;
    switch (name) {
      case 'tap':
        this.tone(820, 0.07, { type: 'triangle', gain: 0.06, slideTo: 640 });
        break;
      case 'slide':
        this.noise(0.14, 900, 0.035);
        break;
      case 'invalid':
        this.tone(120, 0.16, { type: 'sine', gain: 0.1, slideTo: 70 });
        this.noise(0.1, 500, 0.02);
        break;
      case 'spawn':
        this.tone(420, 0.09, { type: 'triangle', gain: 0.035, slideTo: 300 });
        break;
      case 'merge': {
        const tier = data.tier || 1;
        const base = 430 * Math.pow(2, Math.min(tier, 20) / 26);
        this.tone(base, 0.22, { type: 'sine', gain: 0.09 });
        this.tone(base * 1.25, 0.26, { type: 'sine', gain: 0.07, delay: 0.05 });
        this.tone(base * 1.5, 0.32, { type: 'triangle', gain: 0.05, delay: 0.1 });
        if (tier >= 13) this.tone(base * 0.5, 0.4, { type: 'sine', gain: 0.08 });
        if (tier >= 17) this.tone(base * 2, 0.5, { type: 'triangle', gain: 0.03, delay: 0.14 });
        break;
      }
      case 'combo':
        this.tone(660, 0.16, { type: 'triangle', gain: 0.07 });
        this.tone(990, 0.2, { type: 'triangle', gain: 0.05, delay: 0.08 });
        break;
      case 'target':
        [523, 659, 784, 1046].forEach((f, i) => this.tone(f, 0.36, { type: 'sine', gain: 0.07, delay: i * 0.07 }));
        break;
      case 'coin':
        this.tone(920, 0.1, { type: 'square', gain: 0.04 });
        this.tone(1240, 0.14, { type: 'square', gain: 0.035, delay: 0.08 });
        break;
      case 'star':
        [659, 784, 1046].forEach((f, i) => this.tone(f, 0.3, { type: 'triangle', gain: 0.06, delay: i * 0.1 }));
        break;
      case 'achieve':
        [523, 659, 784, 1046].forEach((f, i) => this.tone(f, 0.28, { type: 'triangle', gain: 0.06, delay: i * 0.08 }));
        this.tone(1568, 0.4, { type: 'sine', gain: 0.035, delay: 0.34 });
        this.noise(0.3, 5200, 0.015, 0.05);
        break;
      case 'win':
        [523, 659, 784, 1046, 1318].forEach((f, i) => this.tone(f, 0.5, { type: 'triangle', gain: 0.07, delay: i * 0.1 }));
        break;
      case 'fail':
        this.tone(220, 0.5, { type: 'sine', gain: 0.08, slideTo: 160 });
        this.tone(164, 0.7, { type: 'sine', gain: 0.06, delay: 0.12, slideTo: 110 });
        this.noise(0.5, 600, 0.02);
        break;
      case 'undo':
        this.tone(700, 0.32, { type: 'triangle', gain: 0.06, slideTo: 180 });
        break;
      case 'hammer':
        this.noise(0.16, 1600, 0.09);
        this.tone(160, 0.22, { type: 'sine', gain: 0.1, slideTo: 80 });
        break;
      case 'shuffle':
        for (let i = 0; i < 4; i += 1) this.noise(0.12, 1800 - i * 200, 0.05, i * 0.07);
        break;
      case 'hourglass':
        this.tone(880, 0.4, { type: 'sine', gain: 0.04 });
        this.tone(1320, 0.5, { type: 'triangle', gain: 0.03, delay: 0.12 });
        this.noise(0.4, 3200, 0.02);
        break;
      case 'legendary':
        [392, 523, 659, 784, 1046, 1318].forEach((f, i) => this.tone(f, 0.6, { type: 'triangle', gain: 0.06, delay: i * 0.12 }));
        this.tone(98, 1.2, { type: 'sine', gain: 0.08 });
        break;
      default:
        break;
    }
  }

  pause() {
    this.paused = true;
    if (this.ctx) this.ctx.suspend();
  }

  resume() {
    this.paused = false;
    if (!this.ctx) return;
    this.ctx.resume();
    if (this.nextTime < this.ctx.currentTime) this.nextTime = this.ctx.currentTime + 0.12;
  }
}
