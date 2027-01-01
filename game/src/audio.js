// Both teams' sweeping: a band-passed brush-friction loop whose level,
// brightness and stereo side follow who is sweeping and how hard, plus
// short alternating brush scratches. No audio files.
export class RinkAudio {
  constructor() {
    this.ctx = null;
    this.muted = false;
    this.rumbleGain = null;
    this.sweepGain = null;
    this.sweepFilter = null;
    this.sweepPan = null;
    this.scratchSide = 1;
    this.lastSweep = { sweeping: false, team: 0, power: 0 };
  }
  ensure() {
    if (this.ctx || typeof AudioContext === 'undefined') return;
    const ctx = new AudioContext();
    this.ctx = ctx;
    this.master = ctx.createGain();
    this.master.gain.value = 0.9;
    this.master.connect(ctx.destination);
    this.rumbleGain = this.loopNoise(180, 'lowpass', 0);
    const sweep = this.loopNoise(2400, 'bandpass', 0, true);
    this.sweepGain = sweep.gain;
    this.sweepFilter = sweep.filter;
    this.sweepPan = sweep.pan;
    this.noiseBuffer = ctx.createBuffer(1, ctx.sampleRate, ctx.sampleRate);
    const data = this.noiseBuffer.getChannelData(0);
    for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1;
  }
  loopNoise(freq, type, level, panned = false) {
    const ctx = this.ctx;
    const buffer = ctx.createBuffer(1, ctx.sampleRate * 2, ctx.sampleRate);
    const data = buffer.getChannelData(0);
    let last = 0;
    for (let i = 0; i < data.length; i++) {
      const white = Math.random() * 2 - 1;
      last = (last + 0.03 * white) / 1.03; // soften into a rumble
      data[i] = type === 'lowpass' ? last * 3.2 : white * 0.5;
    }
    const source = ctx.createBufferSource();
    source.buffer = buffer;
    source.loop = true;
    const filter = ctx.createBiquadFilter();
    filter.type = type;
    filter.frequency.value = freq;
    if (type === 'bandpass') filter.Q.value = 0.7;
    const gain = ctx.createGain();
    gain.gain.value = level;
    let pan = null;
    if (panned && ctx.createStereoPanner) {
      pan = ctx.createStereoPanner();
      source.connect(filter).connect(gain).connect(pan).connect(this.master);
    } else {
      source.connect(filter).connect(gain).connect(this.master);
    }
    source.start();
    return panned ? { gain, filter, pan } : gain;
  }
  setMuted(muted) {
    this.muted = muted;
    if (this.master) this.master.gain.value = muted ? 0 : 0.9;
  }
  // power 0..1 ramps with how long/hard the brooms work; team 0 (the
  // player's sweepers) sounds brighter and left, team 1 lower and right,
  // so you can hear whose brooms are down without looking.
  slide(speed, sweeping, team = 0, power = 0) {
    this.lastSweep = { sweeping: !!sweeping, team, power };
    if (!this.ctx) return;
    const t = this.ctx.currentTime;
    const rumble = Math.min(0.32, speed / 1400);
    this.rumbleGain.gain.setTargetAtTime(rumble, t, 0.08);
    const level = sweeping ? 0.10 + 0.30 * power : 0;
    this.sweepGain.gain.setTargetAtTime(level, t, 0.045);
    if (this.sweepFilter) {
      const base = team === 0 ? 2700 : 1850;
      const wobble = Math.sin(t * 21) * 420 * power; // brush strokes
      this.sweepFilter.frequency.setTargetAtTime(base + wobble + power * 500, t, 0.05);
    }
    if (this.sweepPan) {
      this.sweepPan.pan.setTargetAtTime(team === 0 ? -0.32 : 0.32, t, 0.08);
    }
  }
  // One short brush scratch, alternating sides like two sweepers trading
  // strokes. Called on a timer while either team sweeps.
  sweepScratch(team = 0, power = 0.5) {
    if (!this.ctx || !this.noiseBuffer) return;
    const ctx = this.ctx;
    const t = ctx.currentTime;
    this.scratchSide *= -1;
    const noise = ctx.createBufferSource();
    noise.buffer = this.noiseBuffer;
    noise.playbackRate.value = team === 0 ? 1.15 : 0.85;
    const filter = ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.setValueAtTime((team === 0 ? 3400 : 2300) + power * 700, t);
    filter.frequency.exponentialRampToValueAtTime(team === 0 ? 2100 : 1500, t + 0.09);
    filter.Q.value = 1.1;
    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0.0001, t);
    gain.gain.exponentialRampToValueAtTime(0.05 + 0.16 * power, t + 0.018);
    gain.gain.exponentialRampToValueAtTime(0.0001, t + 0.11);
    if (ctx.createStereoPanner) {
      const pan = ctx.createStereoPanner();
      pan.pan.value = (team === 0 ? -0.3 : 0.3) + this.scratchSide * 0.22;
      noise.connect(filter).connect(gain).connect(pan).connect(this.master);
    } else {
      noise.connect(filter).connect(gain).connect(this.master);
    }
    noise.start(t, Math.random() * 0.5);
    noise.stop(t + 0.13);
  }
  hush() {
    if (!this.ctx) return;
    const t = this.ctx.currentTime;
    this.rumbleGain.gain.setTargetAtTime(0, t, 0.1);
    this.sweepGain.gain.setTargetAtTime(0, t, 0.05);
  }
  clack(impact) {
    if (!this.ctx) return;
    const ctx = this.ctx;
    const t = ctx.currentTime;
    const strength = Math.min(1, impact / 260);
    const osc = ctx.createOscillator();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(1900 + strength * 900, t);
    osc.frequency.exponentialRampToValueAtTime(620, t + 0.07);
    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0.04 + strength * 0.34, t);
    gain.gain.exponentialRampToValueAtTime(0.0001, t + 0.14 + strength * 0.08);
    osc.connect(gain).connect(this.master);
    osc.start(t);
    osc.stop(t + 0.26);
    if (this.noiseBuffer) {
      const noise = ctx.createBufferSource();
      noise.buffer = this.noiseBuffer;
      const filter = ctx.createBiquadFilter();
      filter.type = 'bandpass';
      filter.frequency.value = 2400 + strength * 1600;
      filter.Q.value = 0.8;
      const noiseGain = ctx.createGain();
      noiseGain.gain.setValueAtTime(0.02 + strength * 0.42, t);
      noiseGain.gain.exponentialRampToValueAtTime(0.0001, t + 0.05 + strength * 0.16);
      noise.connect(filter).connect(noiseGain).connect(this.master);
      noise.start(t);
      noise.stop(t + 0.3);
    }
    if (strength > 0.3) {
      const thump = ctx.createOscillator();
      thump.type = 'sine';
      thump.frequency.setValueAtTime(150, t);
      thump.frequency.exponentialRampToValueAtTime(52, t + 0.16);
      const thumpGain = ctx.createGain();
      thumpGain.gain.setValueAtTime(strength * strength * 0.55, t);
      thumpGain.gain.exponentialRampToValueAtTime(0.0001, t + 0.22);
      thump.connect(thumpGain).connect(this.master);
      thump.start(t);
      thump.stop(t + 0.26);
    }
  }
  release() {
    if (!this.ctx) return;
    const ctx = this.ctx;
    const t = ctx.currentTime;
    const osc = ctx.createOscillator();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(240, t);
    osc.frequency.exponentialRampToValueAtTime(120, t + 0.18);
    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0.12, t);
    gain.gain.exponentialRampToValueAtTime(0.0001, t + 0.22);
    osc.connect(gain).connect(this.master);
    osc.start(t);
    osc.stop(t + 0.24);
  }
  chime(good) {
    if (!this.ctx) return;
    const ctx = this.ctx;
    const notes = good ? [523.25, 659.25, 783.99] : [392, 329.63];
    notes.forEach((freq, i) => {
      const t = ctx.currentTime + i * 0.13;
      const osc = ctx.createOscillator();
      osc.type = 'sine';
      osc.frequency.value = freq;
      const gain = ctx.createGain();
      gain.gain.setValueAtTime(0.0001, t);
      gain.gain.exponentialRampToValueAtTime(0.16, t + 0.02);
      gain.gain.exponentialRampToValueAtTime(0.0001, t + 0.7);
      osc.connect(gain).connect(this.master);
      osc.start(t);
      osc.stop(t + 0.75);
    });
  }
}
