const midiToFreq = (midi) => 440 * Math.pow(2, (midi - 69) / 12);

const MOOD_CONF = {
  title: { step: 0.42, chords: [[60, 64, 67, 71], [57, 60, 64, 67], [53, 57, 60, 64], [55, 59, 62, 65]], scale: [0, 2, 4, 7, 9, 12], root: 72 },
  day: { step: 0.36, chords: [[60, 64, 67], [57, 60, 64], [53, 57, 60], [55, 59, 62]], scale: [0, 2, 4, 7, 9, 12], root: 72 },
  dusk: { step: 0.44, chords: [[57, 60, 64, 67], [53, 57, 60, 64], [48, 52, 55, 59], [55, 59, 62, 66]], scale: [0, 2, 4, 7, 9, 12], root: 69 },
  night: { step: 0.5, chords: [[52, 55, 59, 64], [48, 52, 55, 59], [45, 48, 52, 55], [50, 53, 57, 60]], scale: [0, 2, 3, 7, 9, 12], root: 67 },
  legend: { step: 0.42, chords: [[60, 64, 67, 71], [65, 69, 72, 76], [57, 60, 64, 67], [55, 59, 62, 66]], scale: [0, 2, 4, 7, 9, 12, 14], root: 72 }
};

export class AudioManager {
  constructor(settings) {
    this.settings = settings;
    this.ctx = null;
    this.master = null;
    this.bgmGain = null;
    this.sfxGain = null;
    this.noiseBuffer = null;
    this.bgmTimer = null;
    this.mood = 'title';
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

    this.sfxGain = this.ctx.createGain();
    this.sfxGain.gain.value = this.settings.sfx * 0.7;
    this.sfxGain.connect(this.master);

    const length = this.ctx.sampleRate * 0.6;
    this.noiseBuffer = this.ctx.createBuffer(1, length, this.ctx.sampleRate);
    const data = this.noiseBuffer.getChannelData(0);
    for (let i = 0; i < length; i += 1) data[i] = Math.random() * 2 - 1;

    this.started = true;
    this.startBgm(this.mood);
  }

  setVolumes(bgm, sfx) {
    this.settings.bgm = bgm;
    this.settings.sfx = sfx;
    if (this.bgmGain) this.bgmGain.gain.setTargetAtTime(bgm * 0.32, this.ctx.currentTime, 0.1);
    if (this.sfxGain) this.sfxGain.gain.setTargetAtTime(sfx * 0.7, this.ctx.currentTime, 0.1);
  }

  setMood(mood) {
    const normalized = mood === 'rain' || mood === 'storm' ? 'dusk' : mood;
    const next = MOOD_CONF[normalized] ? normalized : 'day';
    if (this.mood === next && this.bgmTimer) return;
    this.mood = next;
    if (this.ctx) this.startBgm(next);
  }

  startBgm(mood) {
    if (!this.ctx) return;
    if (this.bgmTimer) clearInterval(this.bgmTimer);
    this.conf = MOOD_CONF[mood] || MOOD_CONF.day;
    this.step = 0;
    this.nextTime = this.ctx.currentTime + 0.12;
    this.bgmTimer = setInterval(() => this.schedule(), 220);
    this.schedule();
  }

  schedule() {
    if (!this.ctx || this.paused) return;
    const lookahead = this.ctx.currentTime + 0.65;
    let guard = 0;
    while (this.nextTime < lookahead && guard < 24) {
      const step = this.step;
      const conf = this.conf;
      const t = this.nextTime;
      if (step % 8 === 0) {
        const chord = conf.chords[(step / 8) % conf.chords.length];
        this.pad(chord, conf.step * 8, t);
      }
      if (step % 4 === 0) {
        const bass = conf.chords[(step / 4) % conf.chords.length][0] - 24;
        this.pluck(midiToFreq(bass), t, 0.28, 0.045, 'sine');
      }
      if (step % 2 === 0 && Math.random() < 0.58) {
        const offset = conf.scale[Math.floor(Math.random() * conf.scale.length)];
        this.pluck(midiToFreq(conf.root + offset), t + 0.02, 0.16, 0.026, 'triangle');
      }
      this.nextTime += conf.step;
      this.step += 1;
      guard += 1;
    }
  }

  pad(midis, duration, when) {
    const gain = this.ctx.createGain();
    gain.gain.setValueAtTime(0, when);
    gain.gain.linearRampToValueAtTime(0.05, when + 0.7);
    gain.gain.linearRampToValueAtTime(0.0, when + duration + 0.3);
    const filter = this.ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.setValueAtTime(1100, when);
    filter.connect(gain);
    gain.connect(this.bgmGain);
    for (const midi of midis) {
      const osc = this.ctx.createOscillator();
      osc.type = 'triangle';
      osc.frequency.value = midiToFreq(midi);
      osc.detune.value = (Math.random() - 0.5) * 6;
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
    osc.start(when);
    osc.stop(when + duration + 0.05);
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
    if (this.ctx) this.ctx.resume();
  }
}
