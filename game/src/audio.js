// Sound from nothing but oscillators: a low engine hum that follows the player's speed, a
// beep for each count, a brighter one for the start, and a small rising figure at the
// finish. Nothing loads, so the game stays fully offline. Sound starts only after the
// player's first key or click, as browsers require, and never in screenshot mode.

export class Sound {
  constructor() {
    this.ctx = null;
    this.engine = null;
    this.gain = null;
  }

  unlock() {
    if (this.ctx) {
      if (this.ctx.state === 'suspended') this.ctx.resume();
      return;
    }
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return;
    this.ctx = new AC();
    this.gain = this.ctx.createGain();
    this.gain.gain.value = 0;
    const filter = this.ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.value = 420;
    this.engine = this.ctx.createOscillator();
    this.engine.type = 'sawtooth';
    this.engine.frequency.value = 55;
    this.engine.connect(filter);
    filter.connect(this.gain);
    this.gain.connect(this.ctx.destination);
    this.engine.start();
  }

  /** ratio: 0 at a standstill, 1 at top speed. Silent while the tab has no race running. */
  engineLevel(ratio, running) {
    if (!this.ctx || !this.engine) return;
    const t = this.ctx.currentTime;
    this.engine.frequency.setTargetAtTime(52 + ratio * 165, t, 0.06);
    this.gain.gain.setTargetAtTime(running ? 0.028 + ratio * 0.05 : 0, t, 0.09);
  }

  tone(freq, at, dur, type = 'square', vol = 0.06) {
    if (!this.ctx) return;
    const t0 = this.ctx.currentTime + at;
    const osc = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    osc.type = type;
    osc.frequency.value = freq;
    g.gain.setValueAtTime(vol, t0);
    g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
    osc.connect(g);
    g.connect(this.ctx.destination);
    osc.start(t0);
    osc.stop(t0 + dur + 0.02);
  }

  beep() { this.tone(440, 0, 0.16); }
  go() { this.tone(880, 0, 0.34); }
  finish() {
    this.tone(523, 0, 0.16, 'triangle', 0.08);
    this.tone(659, 0.13, 0.16, 'triangle', 0.08);
    this.tone(784, 0.26, 0.3, 'triangle', 0.09);
  }
}
