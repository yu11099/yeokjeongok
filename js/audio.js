// 음원 파일 없이 브라우저가 직접 합성한다.
import { BEAT, BAR, stageAt } from './chart.js';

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
    this.chart = chart;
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
      const st = stageAt(chart, t);   // 단계마다 악기가 늘고 조가 반음씩 오른다
      for (let q = 0; q < 4; q++) {
        if (bar === 0) { this.tick(q * BEAT, q === 0); continue; }
        const b = t + q * BEAT;
        this.kick(b);
        this.bass(b, root);
        if (st >= 1) this.hat(b + BEAT / 2, .1);
        if (st >= 1 && q % 2) this.snare(b);
        if (st >= 2) this.bass(b + BEAT / 2, root + (q === 3 ? 12 : 0));
        if (st >= 2) { this.hat(b + BEAT / 4, .05); this.hat(b + BEAT * .75, .05); }
        if (st >= 3) this.tone(this.chordAt(t)[q % 3] + 12, b + BEAT / 2, VOICES[4], .05);
        if (st >= 4) this.kick(b + BEAT * .75);
      }
    }
    new Set(chart.flips.map(f => f.t)).forEach(t => this.sweep(t - BEAT));
    chart.steps.slice(1).forEach((t, i) => this.lift(t, i));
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
  chordAt(t) {
    const up = this.chart ? stageAt(this.chart, t) : 0;
    return CHORDS[Math.max(0, Math.floor((t - BAR) / (BAR * 2) + 1e-6)) % 4].map(m => m + up);
  }
  /** 단계가 오르기 직전 한 박: 올라가는 소리, 그리고 심벌 */
  lift(t, i) {
    [0, 4, 7, 12].forEach((d, k) => this.tone(67 + i + d, t - BEAT + k * BEAT / 4, VOICES[1], .2));
    this.sweep(t - BEAT); this.hiss(t, .5, .9, 5000, 'highpass'); this.kick(t);
  }

  /** 순위가 높은 줄일수록 높은 음. AI 마디에서는 AI마다 음색이 다르다. */
  play(note, at, sharp = true) {
    const t = at ?? this.now(), ch = this.chordAt(note.t);
    const midi = [ch[2] + 12, ch[1] + 12, ch[0] + 12, ch[1]][note.lane];
    this.hiss(t, sharp ? .3 : .16, .035, 2600, 'bandpass');          // 때리는 소리
    this.tone(midi, t, VOICES[note.ai ?? 0], .26);
    if (sharp) this.tone(midi + 12, t, VOICES[3], .1);
    if (note.gold) {
      [-12, 0, 4, 7].forEach(d => this.tone(midi + d, t, VOICES[2], .16));
      [0, 7, 12, 19].forEach((d, i) => this.tone(midi + d, t + .05 + i * .05, VOICES[3], .22));
      this.kick(t); this.hiss(t, .45, .6, 5500, 'highpass');
    }
  }
  star(n, t = this.now()) { [0, 4, 7].forEach((d, i) => this.tone(76 + n * 2 + d, t + i * .045, VOICES[3], .22)); }
  /** 보너스 타임: 두 마디 동안 빠른 분산화음을 얹는다. */
  bonus(len, t = this.now()) {
    this.kick(t); this.hat(t, .4, .7);
    const step = BEAT / 4;
    for (let i = 0; i * step < len; i++) {
      const ch = this.chordAt(t + i * step);
      this.tone(ch[i % 3] + (Math.floor(i / 3) % 2 ? 24 : 12), t + i * step, VOICES[1], .07);
    }
  }
  drum(lane, t = this.now()) {
    const ch = this.chordAt(t);
    this.hiss(t, .22, .04, 1800, 'bandpass'); this.tone([ch[0] + 24, ch[2] + 12, ch[1] + 12, ch[0] + 12][lane], t, VOICES[0], .16);
  }
  thud(t = this.now()) { this.hiss(t, .06, .03, 500, 'bandpass'); }
  hurt(soft, t = this.now()) {
    const vol = soft ? .5 : 1;
    const o = this.ctx.createOscillator(), a = this.t0 + t;
    o.type = 'sawtooth'; o.frequency.setValueAtTime(190, a); o.frequency.exponentialRampToValueAtTime(55, a + .28);
    this.shape(o, t, .4 * vol, .3); this.run(o, t, .3); this.hiss(t, .4 * vol, .12, 700, 'lowpass');
  }
  /** 목숨이 다하면 반주가 꺼진다. */
  fail() {
    const now = this.ctx.currentTime;
    this.bus.gain.setValueAtTime(this.bus.gain.value, now); this.bus.gain.linearRampToValueAtTime(.0001, now + .9);
    [0, 1, 2, 3].forEach(i => this.tone(64 - i * 4, this.now() + i * .13, VOICES[2], .5));
  }
  crack(t = this.now()) { const o = this.ctx.createOscillator(); o.type = 'sine'; o.frequency.value = 92; this.shape(o, t, .16, .1); this.run(o, t, .1); }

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
    src.onended = () => this.live.splice(this.live.indexOf(src) >>> 0, 1);
  }
}
