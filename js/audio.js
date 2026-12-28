// 음원 파일 없이 브라우저가 직접 합성한다. 반주는 악보(js/tunes.js)를 읽어 한 마디씩 미리 예약하고,
// 멜로디는 타일을 맞힐 때만 난다.
import { stageAt, chordAt } from './chart.js';

const hz = m => 440 * 2 ** ((m - 69) / 12);
// parts: [파형, 음 높이 배수, 크기, 어긋남(cent)] / cut: 밝기 / a: 시작, d: 줄어드는 시간, s: 남는 크기, r: 여운 / echo: 메아리
const V = {
  // 멜로디
  pluck:  { parts: [['sawtooth', 1, .5, -6], ['square', 1, .35, 6], ['sine', 2, .25, 0]], cut: 3400, a: .003, d: .22, s: .25, r: .1, echo: .22 },
  horn:   { parts: [['sawtooth', 1, .45, -5], ['sawtooth', 1, .45, 5], ['triangle', .5, .5, 0]], cut: 2300, a: .012, d: .5, s: .55, r: .18, echo: .25 },
  glass:  { parts: [['triangle', 1, .8, 0], ['sine', 2, .35, 4], ['sine', 4, .12, 0]], cut: 6000, a: .003, d: .45, s: .3, r: .2, echo: .3 },
  chip:   { parts: [['square', 1, .55, 0], ['square', 2, .12, 0]], cut: 5200, a: .002, d: .16, s: .4, r: .04, echo: .1 },
  saw:    { parts: [['sawtooth', 1, .45, -9], ['sawtooth', 1, .45, 9], ['square', .5, .28, 0]], cut: 4200, a: .003, d: .3, s: .4, r: .12, echo: .3 },
  bell:   { parts: [['sine', 1, .9, 0], ['sine', 3, .22, 0], ['sine', 5.4, .07, 0]], cut: 9000, a: .002, d: 1.1, s: .05, r: .5, echo: .35 },
  // 화음
  clav:   { parts: [['square', 1, .4, 0], ['sawtooth', 1, .3, 5]], cut: 1700, a: .002, d: .1, s: .05, r: .04 },
  strings:{ parts: [['sawtooth', 1, .3, -8], ['sawtooth', 1, .3, 8]], cut: 1100, a: .12, d: .6, s: .8, r: .3 },
  keys:   { parts: [['sine', 1, .7, 0], ['triangle', 2, .22, 3]], cut: 2600, a: .004, d: .5, s: .3, r: .2 },
  blip:   { parts: [['square', 1, .4, 0]], cut: 2400, a: .002, d: .07, s: .05, r: .03 },
  seq:    { parts: [['sawtooth', 1, .45, 0]], cut: 1500, a: .002, d: .1, s: .05, r: .04 },
  pad:    { parts: [['triangle', 1, .5, -5], ['sine', 1, .5, 5]], cut: 1500, a: .2, d: .8, s: .85, r: .5 },
  // 베이스
  round:  { parts: [['triangle', 1, .9, 0], ['sine', 1, .5, 0]], cut: 900, a: .004, d: .3, s: .5, r: .06 },
  square: { parts: [['square', 1, .4, 0], ['triangle', 1, .6, 0]], cut: 800, a: .003, d: .16, s: .3, r: .04 },
  growl:  { parts: [['sawtooth', 1, .5, -5], ['square', 1, .4, 5]], cut: 620, a: .003, d: .16, s: .45, r: .04 },
};
// AI 마디의 음색. AI마다 다르다.
const AIS = ['glass', 'chip', 'horn', 'bell', 'pluck', 'saw'];
const LOUD = { pluck: .3, horn: .24, glass: .34, chip: .3, saw: .3, bell: .32 };
const KIT = {
  tight: { kick: [150, 46, .16, .6], snare: [1800, .12, .26], hat: .1 },
  big:   { kick: [120, 36, .34, .75], snare: [900, .24, .3], hat: .06 },
  soft:  { kick: [110, 44, .18, .5], snare: [2600, .09, .16], hat: .07 },
  club:  { kick: [170, 44, .22, .75], snare: [1500, .16, .28], hat: .09 },
};
const AHEAD = 1.6;   // 이만큼 앞까지 예약한다(초)

export class Band {
  constructor() { this.ctx = null; this.live = new Set(); }

  async open() {
    this.ctx ??= new (window.AudioContext || window.webkitAudioContext)({ latencyHint: 'interactive' });
    if (this.ctx.state !== 'running') await this.ctx.resume();
  }

  /** auto: 멜로디까지 스스로 연주한다(듣기). */
  start(chart, auto = false) {
    this.stop();
    const c = this.ctx;
    this.chart = chart; this.tune = chart.tune; this.auto = auto; this.bar = 0; this.grid = new Set();
    if (!this.noise) {
      this.noise = c.createBuffer(1, c.sampleRate, c.sampleRate);
      const d = this.noise.getChannelData(0);
      for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
    }
    const gain = (v, to) => { const g = c.createGain(); g.gain.value = v; g.connect(to); return g; };
    const comp = c.createDynamicsCompressor(); comp.threshold.value = -9; comp.knee.value = 4; comp.ratio.value = 14; comp.attack.value = .002; comp.release.value = .12; comp.connect(c.destination);
    this.bus = gain(.62, comp);
    this.back = gain(.8, this.bus);      // 화음과 베이스. 킥이 칠 때마다 살짝 비킨다
    this.beat = gain(.62, this.bus);     // 드럼
    this.lead = gain(1.3, this.bus);      // 멜로디
    const echo = c.createDelay(2), wet = c.createBiquadFilter(), loop = gain(.32, echo);
    echo.delayTime.value = chart.beat * .75; wet.type = 'lowpass'; wet.frequency.value = 2600;
    this.echo = gain(1, echo); echo.connect(wet).connect(loop); wet.connect(this.bus);
    this.t0 = c.currentTime + .15;
    this.pump(); this.timer = setInterval(() => this.pump(), 200);
  }

  /** 앞으로 연주할 마디를 예약한다. */
  pump(until = this.now() + AHEAD) {
    if (!this.bus) return;
    const { chart } = this, bars = Math.round(chart.end / chart.bar);
    while (this.bar <= bars && this.bar * chart.bar < until) {
      const i = this.bar++, t = i * chart.bar;
      if (i === bars) { this.last(t); break; }
      if (i === 0) this.count(); else this.play16(t);
      const inBar = n => n.t >= t - 1e-6 && n.t < t + chart.bar - 1e-6;
      chart.lone.filter(inBar).forEach(s => this.sound(s, s.t));
      if (this.auto) chart.notes.filter(inBar).forEach(n => this.sing(n));
      chart.steps.slice(1).filter(s => Math.abs(s - chart.bar - t) < 1e-3).forEach(s => this.lift(s));
    }
  }

  /** 반주 한 마디. 순위가 뒤집히기 직전 한 박은 비워 두고, 뒤집히는 순간 한꺼번에 들어온다. */
  play16(t) {
    const { chart, tune } = this, six = chart.beat / 4, st = stageAt(chart, t + 1e-3);
    const row = k => { const a = tune[k]; let r = ''; for (let i = 0; i <= Math.min(st, a.length - 1); i++) r = a[i] || r; return r; };
    const [k, s, h, b, c] = ['k', 's', 'h', 'b', 'c'].map(row), kit = KIT[tune.drums];
    const flip = chart.flips.some(f => Math.abs(f.t - t - chart.bar) < 1e-3), drop = flip ? 12 : 16;
    if (chart.flips.some(f => Math.abs(f.t - t) < 1e-3)) this.hiss(t, .2, .9, 5200, 'highpass', this.beat);
    if (flip) this.sweep(t + 12 * six, chart.beat);
    for (let i = 0; i < 16; i++) {
      const at = t + i * six, ch = chordAt(chart, at + 1e-3);
      if (i < drop) {
        if (k[i] === 'x') { this.kick(at, kit.kick); this.duck(at); }
        if (s[i] === 'x' || s[i] === 'g') this.snare(at, kit.snare, s[i] === 'g' ? .3 : 1);
        if (h[i] === 'x' || h[i] === 'o') this.hiss(at, kit.hat * (i % 4 ? .7 : 1), h[i] === 'o' ? .16 : .035, 7500, 'highpass', this.beat);
      }
      if (b[i] && b[i] !== '.' && i < drop) {
        let n = 1; while (i + n < drop && b[i + n] === '.') n++;
        this.tone(ch.root - 12 + { r: 0, f: 7, o: 12 }[b[i]], at, Math.min(n, 6) * six * .9, V[tune.bass], .34, this.back);
      }
      if (c === 'hold') { if (i % 8 === 0) this.chordHit(ch, at, 8 * six, .2); }
      else if (c[i] === 'x') this.chordHit(ch, at, six * 1.6, .26);
      else if (c[i] && c[i] !== '.') this.tone([...ch.notes, ch.root + 12][c[i]] + 12, at, six, V[tune.comp], .3, this.back);
    }
  }
  chordHit(ch, t, len, vol) { ch.notes.forEach(m => this.tone(m < 55 ? m + 12 : m, t, len, V[this.tune.comp], vol, this.back)); }
  /** 시작 전 한 마디: 네 번 세어 빠르기를 알려 준다. */
  count() { for (let q = 0; q < 4; q++) this.hiss(q * this.chart.beat, q ? .28 : .42, .05, 3200, 'bandpass', this.beat); }
  /** 단계가 오르기 직전 한 박: 북이 몰아친다. */
  lift(t) {
    const six = this.chart.beat / 4, kit = KIT[this.tune.drums];
    for (let i = 0; i < 4; i++) this.snare(t - (4 - i) * six, kit.snare, .45 + i * .2);
    this.hiss(t, .32, 1.1, 5000, 'highpass', this.beat);
  }
  last(t) { const c = this.chart.chords.at(-1)[0]; this.chordHit(c, t, 1.2, .3); this.tone(c.root - 12, t, 1.4, V[this.tune.bass], .4, this.back); this.kick(t, KIT[this.tune.drums].kick); }

  stop() {
    clearInterval(this.timer);
    this.live.forEach(n => { try { n.stop(); } catch { /* 이미 끝난 소리 */ } });
    this.live.clear();
    this.bus?.disconnect();
    this.bus = null;
  }

  now() { return this.ctx && this.bus ? this.ctx.currentTime - this.t0 : 0; }
  /** 지금부터 가장 가까운 다음 16분음표 자리 */
  snap(t) { const s = this.chart.beat / 4; return Math.ceil(t / s - .08) * s; }

  sound(s, t) {
    const name = s.ai === undefined ? this.tune.lead : AIS[s.ai % AIS.length];
    this.tone(s.midi, t, Math.max(.09, Math.min(s.dur, 1.6) * .92), V[name], LOUD[name] * (s.harm ? .45 : 1), this.lead, true);
  }
  /** 타일이 맡은 멜로디. 조금 일찍 쳤으면 제 박자에 맞춰 나고, 딸린 음이 뒤따른다. */
  sing(note) {
    if (note.sung) return;
    note.sung = true;
    const now = this.now();
    note.sounds.forEach(s => this.sound(s, Math.max(now, s.t)));
  }
  /** 타일을 맞힌 소리. 멜로디가 앞에 서도록 손끝 소리는 작다. */
  play(note, sharp = true) {
    const t = this.now();
    this.hiss(t, sharp ? .09 : .05, .025, 2600, 'bandpass', this.beat);
    this.sing(note);
    if (note.gold) this.burst(Math.max(t, note.t));
  }
  /** 역전: 곡의 화음이 한꺼번에 터진다. */
  burst(t) {
    const ch = chordAt(this.chart, t + 1e-3);
    ch.notes.forEach(m => this.tone(m + 12, t, this.chart.beat * 1.5, V[this.tune.lead], .1, this.lead, true));
    this.kick(t, KIT.big.kick); this.hiss(t, .3, .7, 5500, 'highpass', this.beat);
  }
  /** 별: 그 순간의 화음을 높은 자리에서 두 번 반짝인다. */
  star(n, note) {
    const s = this.chart.beat / 4, t = Math.max(this.now(), note.t), ch = chordAt(this.chart, t + 1e-3).notes;
    [1, 2].forEach(i => this.tone(ch[(n + i) % 3] + 36, t + i * s, .12, V.bell, .1, this.lead, true));
  }
  /** 보너스 타임: 멜로디는 저절로 흐르고, 그 위를 마음껏 두드린다. */
  bonus(len, notes) {
    const s = this.chart.beat / 4, from = this.snap(this.now());
    notes.forEach(n => this.sing(n));
    this.hiss(from, .3, .7, 5500, 'highpass', this.beat);
    for (let i = 0; i * s < len - s; i += 2) this.tone(chordAt(this.chart, from + i * s).notes[(i / 2) % 3] + 24, from + i * s, s, V.bell, .07, this.lead, true);
  }
  /** 보너스 타임의 빈 두드림. 어디를 눌러도 화음 안의 음이 다음 박자 자리에 난다. */
  drum(lane) {
    const t = this.snap(this.now()), key = lane + '@' + t.toFixed(3);
    this.hiss(this.now(), .07, .025, 2600, 'bandpass', this.beat);
    if (this.grid.has(key)) return;
    this.grid.add(key);
    const ch = chordAt(this.chart, t + 1e-3).notes;
    this.tone([ch[0] + 24, ch[2] + 12, ch[1] + 12, ch[0] + 12][lane], t, .14, V[this.tune.lead], .11, this.lead, true);
  }
  thud(t = this.now()) { this.hiss(t, .06, .03, 500, 'bandpass', this.beat); }
  hurt(soft) {
    const o = this.ctx.createOscillator(), t = this.now(), a = this.t0 + t, vol = soft ? .16 : .34;
    o.type = 'sawtooth'; o.frequency.setValueAtTime(150, a); o.frequency.exponentialRampToValueAtTime(48, a + .2);
    this.fade(o, t, vol, .22, this.beat); this.run(o, t, .22); this.hiss(t, vol, .1, 700, 'lowpass', this.beat);
  }
  /** 목숨이 다하면 반주가 꺼진다. */
  fail() {
    clearInterval(this.timer);
    const now = this.ctx.currentTime, t = this.now();
    this.bus.gain.setValueAtTime(this.bus.gain.value, now); this.bus.gain.linearRampToValueAtTime(.0001, now + .9);
    [0, 1, 2, 3].forEach(i => this.tone(64 - i * 4, t + i * .13, .2, V.saw, .4, this.beat));
  }
  crack() { this.thud(); }

  tone(m, t, len, v, vol, out, echo) {
    const c = this.ctx, a = Math.max(this.t0 + t, c.currentTime), f = c.createBiquadFilter(), g = c.createGain(), end = a + Math.max(len, v.a + .02);
    f.type = 'lowpass'; f.frequency.setValueAtTime(Math.min(v.cut * 1.6, 16000), a); f.frequency.exponentialRampToValueAtTime(v.cut, a + .08);
    g.gain.setValueAtTime(.0001, a); g.gain.exponentialRampToValueAtTime(vol, a + v.a);
    g.gain.setTargetAtTime(vol * v.s, a + v.a, v.d / 3); g.gain.setTargetAtTime(.0001, end, v.r / 3);
    f.connect(g).connect(out);
    if (echo && v.echo) { const w = c.createGain(); w.gain.value = v.echo; g.connect(w).connect(this.echo); }
    v.parts.forEach(([type, ratio, amp, off]) => {
      const o = c.createOscillator(), p = c.createGain();
      o.type = type; o.frequency.value = hz(m) * ratio; o.detune.value = off; p.gain.value = amp;
      o.connect(p).connect(f); o.start(a); o.stop(end + v.r * 1.6); this.keep(o);
    });
  }
  kick(t, [hi, lo, len, vol]) {
    const o = this.ctx.createOscillator(), a = Math.max(this.t0 + t, this.ctx.currentTime);
    o.frequency.setValueAtTime(hi, a); o.frequency.exponentialRampToValueAtTime(lo, a + len * .6);
    this.fade(o, t, vol, len, this.beat); this.run(o, t, len);
  }
  duck(t) {
    const g = this.back.gain, a = this.t0 + t;
    if (a < this.ctx.currentTime) return;
    g.setValueAtTime(.5, a); g.linearRampToValueAtTime(.8, a + this.chart.beat * .45);
  }
  snare(t, [cut, len, vol], k = 1) { this.hiss(t, vol * k, len, cut, 'highpass', this.beat); this.hiss(t, vol * k * .7, len * .5, 420, 'bandpass', this.beat); }
  sweep(t, len) {
    const f = this.hiss(t, .16, len, 500, 'bandpass', this.beat, true);
    f.frequency.setValueAtTime(400, this.t0 + t); f.frequency.exponentialRampToValueAtTime(5000, this.t0 + t + len);
  }
  hiss(t, vol, len, cut, type, out, rise) {
    const s = this.ctx.createBufferSource(), f = this.ctx.createBiquadFilter();
    s.buffer = this.noise; s.loop = true; f.type = type; f.frequency.value = cut;
    this.fade(s.connect(f), t, vol, len, out, rise); this.run(s, t, len);
    return f;
  }
  fade(node, t, vol, len, out, rise) {
    const g = this.ctx.createGain(), a = Math.max(this.t0 + t, this.ctx.currentTime);
    g.gain.setValueAtTime(rise ? .001 : vol, a); g.gain.exponentialRampToValueAtTime(rise ? vol : .001, a + len);
    node.connect(g).connect(out);
  }
  run(src, t, len) { const a = Math.max(this.t0 + t, this.ctx.currentTime); src.start(a); src.stop(a + len + .02); this.keep(src); }
  keep(src) { this.live.add(src); src.onended = () => this.live.delete(src); }
}
