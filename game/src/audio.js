// Synthesised rink sounds with WebAudio: stone rumble, the clack of granite,
// sweeping swish and a small chime when an end is scored. No audio files.

export class RinkAudio {
  constructor() {
    this.ctx = null;
    this.muted = false;
    this.rumbleGain = null;
    this.sweepGain = null;
  }

  ensure() {
    if (this.ctx || typeof AudioContext === 'undefined') return;
    const ctx = new AudioContext();
    this.ctx = ctx;
    this.master = ctx.createGain();
    this.master.gain.value = 0.9;
    this.master.connect(ctx.destination);
    this.rumbleGain = this.loopNoise(180, 'lowpass', 0);
    this.sweepGain = this.loopNoise(2400, 'bandpass', 0);
    // Shared white-noise buffer for collision bursts.
    this.noiseBuffer = ctx.createBuffer(1, ctx.sampleRate, ctx.sampleRate);
    const data = this.noiseBuffer.getChannelData(0);
    for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1;
  }

  loopNoise(freq, type, level) {
    const ctx = this.ctx;
    const buffer = ctx.createBuffer(1, ctx.sampleRate * 2, ctx.sampleRate);
    const data = buffer.getChannelData(0);
    let last = 0;
    for (let i = 0; i < data.length; i++) {
      const white = Math.random() * 2 - 1;
      last = (last + 0.03 * white) / 1.03; // soften into a rumble
      data[i] = type === 'lowpass' ? last * 3.2 : white * 0.35;
    }
    const source = ctx.createBufferSource();
    source.buffer = buffer;
    source.loop = true;
    const filter = ctx.createBiquadFilter();
    filter.type = type;
    filter.frequency.value = freq;
    const gain = ctx.createGain();
    gain.gain.value = level;
    source.connect(filter).connect(gain).connect(this.master);
    source.start();
    return gain;
  }

  setMuted(muted) {
    this.muted = muted;
    if (this.master) this.master.gain.value = muted ? 0 : 0.9;
  }

  // Called every frame while a stone slides.
  slide(speed, sweeping) {
    if (!this.ctx) return;
    const t = this.ctx.currentTime;
    const rumble = Math.min(0.32, speed / 1400);
    this.rumbleGain.gain.setTargetAtTime(rumble, t, 0.08);
    this.sweepGain.gain.setTargetAtTime(sweeping ? 0.16 : 0, t, 0.05);
  }

  hush() {
    if (!this.ctx) return;
    const t = this.ctx.currentTime;
    this.rumbleGain.gain.setTargetAtTime(0, t, 0.1);
    this.sweepGain.gain.setTargetAtTime(0, t, 0.05);
  }

  // Layered granite clack: a bright ping, a noise burst of ice spray, and
  // — only on firm hits — a low thump you feel more than hear. A light tap
  // is a quiet tick; a takeout cracks.
  clack(impact) {
    if (!this.ctx) return;
    const ctx = this.ctx;
    const t = ctx.currentTime;
    const strength = Math.min(1, impact / 260);
    // Ping.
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
    // Ice-spray noise burst.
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
    // Low thump, heavy hits only.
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
