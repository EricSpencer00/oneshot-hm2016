/** audio.js — all sound is synthesised: effects, night ambience and a small generative score. */
export class Audio {
  constructor() { this.ctx = null; this.level = 0; this.muted = false; }
  start() {
    if (this.ctx) { this.ctx.resume(); return; }
    const C = window.AudioContext || window.webkitAudioContext; if (!C) return; const c = this.ctx = new C();
    this.out = c.createGain(); this.out.gain.value = 0.7; const comp = c.createDynamicsCompressor(); this.out.connect(comp).connect(c.destination);
    this.buf = c.createBuffer(1, c.sampleRate, c.sampleRate); const d = this.buf.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
    const wind = c.createBufferSource(); wind.buffer = this.buf; wind.loop = true; const f = c.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = 260; const g = c.createGain(); g.gain.value = 0.05; wind.connect(f).connect(g).connect(this.out); wind.start();
    this.next = c.currentTime + 0.3; this.beat = 0;
  }
  mute() { this.muted = !this.muted; if (this.ctx) this.out.gain.value = this.muted ? 0 : 0.7; return this.muted; }
  pause(on) { if (this.ctx) on ? this.ctx.suspend() : this.ctx.resume(); }
  tone(f, t = 0.1, v = 0.1, type = 'sine', to = f, at = 0, a = 0.005) { const c = this.ctx; if (!c) return; const s = c.currentTime + at, o = c.createOscillator(), g = c.createGain(); o.type = type; o.frequency.setValueAtTime(f, s); o.frequency.exponentialRampToValueAtTime(Math.max(20, to), s + t); g.gain.setValueAtTime(0.0001, s); g.gain.linearRampToValueAtTime(v, s + a); g.gain.exponentialRampToValueAtTime(0.0001, s + t); o.connect(g).connect(this.out); o.start(s); o.stop(s + t + 0.02); }
  hiss(t = 0.1, v = 0.1, f = 1000, type = 'lowpass', at = 0) { const c = this.ctx; if (!c) return; const s = c.currentTime + at, b = c.createBufferSource(), q = c.createBiquadFilter(), g = c.createGain(); b.buffer = this.buf; b.loop = true; q.type = type; q.frequency.value = f; g.gain.setValueAtTime(v, s); g.gain.exponentialRampToValueAtTime(0.0001, s + t); b.connect(q).connect(g).connect(this.out); b.start(s, Math.random() * 0.8); b.stop(s + t); }
  tension(l) { this.level = l; }

  /** Schedules the score a little ahead of time. Whole-tone figures drift when calm and tighten with danger. */
  update() {
    const c = this.ctx; if (!c || c.state !== 'running') return; if (this.next < c.currentTime) this.next = c.currentTime + 0.05;
    while (this.next < c.currentTime + 0.3) {
      const at = this.next - c.currentTime, b = this.beat++, L = this.level, scale = [0, 2, 4, 6, 8, 10], root = 73.4 * 2 ** ([0, 0, -2, 2][(b >> 5) & 3] / 12), n = (k) => root * 2 ** (scale[((k % 6) + 6) % 6] / 12 + Math.floor(k / 6));
      if (b % 32 === 0) for (const k of [0, 2, 4]) this.tone(n(k), 7.5, 0.035, 'triangle', n(k), at, 2);
      if (L === 0 && Math.random() < 0.28) this.tone(n(12 + ((Math.random() * 9) | 0)), 1.8, 0.022, 'sine', undefined, at, 0.02);
      if (L > 0 && b % 2 === 0) this.tone(n(b % 8 === 6 ? 1 : 0), 0.3, 0.09, 'triangle', undefined, at);
      if (L > 1) { this.hiss(0.05, 0.035, 5000, 'highpass', at); if (b % 4 === 0) this.tone(95, 0.2, 0.26, 'sine', 38, at); if (b % 3 === 0) this.tone(n(12 + (b % 5)), 0.16, 0.035, 'sawtooth', undefined, at); }
      this.next += L > 1 ? 0.17 : L ? 0.23 : 0.26;
    }
  }
  step(v) { this.hiss(0.07, 0.09 * v, 420); }
  shot(quiet, d) { const k = 1 / (1 + d * 0.07); if (quiet) { this.hiss(0.09, 0.22 * k, 2400, 'bandpass'); this.tone(320, 0.06, 0.12 * k, 'square', 90); } else { this.hiss(0.32, 0.6 * k, 1500); this.tone(170, 0.22, 0.45 * k, 'triangle', 36); } }
  hurt() { this.tone(150, 0.2, 0.3, 'triangle', 60); this.hiss(0.1, 0.15, 700); }
  thud() { this.tone(110, 0.22, 0.3, 'sine', 42); this.hiss(0.1, 0.12, 300); }
  cloth() { this.hiss(0.28, 0.12, 2600, 'bandpass'); this.hiss(0.22, 0.09, 1800, 'bandpass', 0.18); }
  pick() { this.tone(660, 0.1, 0.07, 'triangle'); this.tone(990, 0.16, 0.06, 'triangle', undefined, 0.07); }
  click() { this.tone(900, 0.03, 0.05, 'square', 500); }
  empty() { this.tone(210, 0.05, 0.06, 'square'); }
  reload() { this.tone(500, 0.04, 0.07, 'square', 300, 0.1); this.tone(700, 0.04, 0.08, 'square', 380, 0.9); }
  whoosh() { this.hiss(0.18, 0.09, 1500, 'bandpass'); }
  marble() { for (let i = 0; i < 4; i++) this.tone(2300 + i * 130, 0.06, 0.1 / (i + 1), 'sine', undefined, i * 0.13 * (1 - i * 0.12)); }
  glass() { for (let i = 0; i < 6; i++) this.tone(2000 + Math.random() * 3500, 0.2, 0.04, 'triangle', undefined, Math.random() * 0.15); this.hiss(0.15, 0.14, 4000, 'highpass'); }
  crash() { this.thud(); this.hiss(0.8, 0.5, 900); for (let i = 0; i < 16; i++) this.tone(1500 + Math.random() * 4500, 0.35, 0.05, 'triangle', undefined, Math.random() * 0.6); }
  splash() { this.hiss(0.9, 0.35, 800); this.hiss(0.5, 0.15, 2800, 'bandpass', 0.1); }
  power() { this.tone(120, 0.7, 0.16, 'sawtooth', 28); }
  sting(k) { this.tone(k ? 311 : 415, 0.5, 0.1, 'sawtooth', k ? 293 : 415); this.tone(k ? 440 : 523, 0.5, 0.08, 'triangle', undefined, 0.02); }
  alarm() { for (let i = 0; i < 3; i++) { this.tone(740, 0.16, 0.08, 'square', undefined, i * 0.36); this.tone(554, 0.16, 0.08, 'square', undefined, i * 0.36 + 0.18); } }
  success() { [0, 4, 6, 12].forEach((k, i) => this.tone(293.7 * 2 ** (k / 12), 1.3, 0.09, 'triangle', undefined, i * 0.13)); }
  fail() { [6, 4, 1].forEach((k, i) => this.tone(146.8 * 2 ** (k / 12), 1.4, 0.12, 'triangle', undefined, i * 0.24)); }
}
