// 음원 파일 없이 브라우저가 직접 합성한다.
import { BEAT, BAR } from './chart.js';

const CHORDS = [[60, 64, 67], [55, 59, 62], [57, 60, 64], [53, 57, 60]]; // C G Am F
const VOICES = [
  { type: 'triangle', cut: 5200, len: .34 }, { type: 'square', cut: 1500, len: .26 },
  { type: 'sawtooth', cut: 1900, len: .3 }, { type: 'sine', cut: 8000, len: .5 },
  { type: 'square', cut: 3200, len: .14 }, { type: 'sawtooth', cut: 950, len: .42 },
];
const hz = m => 440 * 2 ** ((m - 69) / 12);

export class Band {
  constructor() { this.ctx = null; this.live = []; }

  async open() {
    this.ctx ??= new (window.AudioContext || window.webkitAudioContext)({ latencyHint: 'interactive' });
    if (this.ctx.state !== 'running') await this.ctx.resume();
    if (!this.noise) {
      this.noise = this.ctx.createBuffer(1, this.ctx.sampleRate * .3, this.ctx.sampleRate);
      const d = this.noise.getChannelData(0);
      for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
    }
  }

  start(chart) {
    this.stop();
    const c = this.ctx;
    this.bus = c.createGain();
    this.bus.gain.value = .8;
    const comp = c.createDynamicsCompressor();
    this.bus.connect(comp).connect(c.destination);
    this.t0 = c.currentTime + .15;
    const bars = Math.round(chart.end / BAR);
    for (let bar = 0; bar < bars; bar++) {
      const t = bar * BAR;
      const root = this.chordAt(t, chart)[0] - 24;
      for (let q = 0; q < 4; q++) {
        if (bar === 0) { this.tick(q * BEAT, q === 0); continue; }
        this.kick(t + q * BEAT);
        this.hat(t + (q + .5) * BEAT, .1);
        if (q % 2) this.snare(t + q * BEAT);
        this.bass(t + q * BEAT, root); this.bass(t + (q + .5) * BEAT, root + (q === 3 ? 12 : 0));
      }
    }
    new Set(chart.flips.map(f => f.t)).forEach(t => this.sweep(t - BEAT));
    chart.sections.filter(s => s.kind === 'ai').forEach(s => this.hat(s.t, .3, .28));
    this.bass(chart.end, 36, 1.4);
  }

  stop() {
    this.live.forEach(n => { try { n.stop(); } catch { /* 이미 끝난 소리 */ } });
    this.live = [];
    this.bus?.disconnect();
    this.bus = null;
  }

  now() { return this.ctx && this.bus ? this.ctx.currentTime - this.t0 : 0; }
  chordAt(t) { return CHORDS[Math.max(0, Math.floor((t - BAR) / (BAR * 2) + 1e-6)) % 4]; }

  /** 순위가 높은 줄일수록 높은 음. AI 마디에서는 AI마다 음색이 다르다. */
  play(note, at) {
    const ch = this.chordAt(note.t);
    const midi = [ch[2] + 12, ch[1] + 12, ch[0] + 12, ch[1]][note.lane];
    const v = VOICES[note.ai ?? 0];
    this.tone(midi, at ?? this.now(), v, note.gold ? .34 : .24);
    if (note.gold) this.tone(midi + 12, (at ?? this.now()) + .05, VOICES[3], .2);
  }

  tone(midi, t, v, vol) {
    const o = this.ctx.createOscillator(), f = this.ctx.createBiquadFilter();
    o.type = v.type; o.frequency.value = hz(midi);
    f.type = 'lowpass'; f.frequency.value = v.cut;
    this.shape(o.connect(f), t, vol, v.len); this.run(o, t, v.len);
  }
  bass(t, m, len = .2) {
    const o = this.ctx.createOscillator(); o.type = 'triangle'; o.frequency.value = hz(m);
    this.shape(o, t, .3, len); this.run(o, t, len);
  }
  kick(t) {
    const o = this.ctx.createOscillator(), a = this.t0 + t;
    o.frequency.setValueAtTime(150, a); o.frequency.exponentialRampToValueAtTime(42, a + .12);
    this.shape(o, t, .55, .2); this.run(o, t, .2);
  }
  snare(t) { this.hiss(t, .22, .13, 1700, 'highpass'); }
  hat(t, vol, len = .04) { this.hiss(t, vol, len, 7000, 'highpass'); }
  sweep(t) {
    const f = this.hiss(t, .2, BEAT, 500, 'bandpass', true);
    f.frequency.setValueAtTime(400, this.t0 + t); f.frequency.exponentialRampToValueAtTime(5000, this.t0 + t + BEAT);
  }
  tick(t, hi) { this.tone(hi ? 84 : 77, t, VOICES[4], .2); }
  hiss(t, vol, len, cut, type, loop) {
    const s = this.ctx.createBufferSource(), f = this.ctx.createBiquadFilter();
    s.buffer = this.noise; s.loop = !!loop; f.type = type; f.frequency.value = cut;
    this.shape(s.connect(f), t, vol, len); this.run(s, t, len);
    return f;
  }
  shape(node, t, vol, len) {
    const g = this.ctx.createGain(), a = Math.max(this.t0 + t, this.ctx.currentTime);
    g.gain.setValueAtTime(vol, a); g.gain.exponentialRampToValueAtTime(.001, a + len);
    node.connect(g).connect(this.bus);
  }
  run(src, t, len) {
    const a = Math.max(this.t0 + t, this.ctx.currentTime);
    src.start(a); src.stop(a + len + .02); this.live.push(src);
  }
}
