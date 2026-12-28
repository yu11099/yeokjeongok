// 음원(music/*.mp3)을 틀고, 손끝에서 나는 북소리와 효과음은 브라우저가 합성해 얹는다.
import { chordAt } from './chart.js';
import { fileOf } from './tunes.js';

const hz = m => 440 * 2 ** ((m - 69) / 12);

/** 소리가 처음 터지는 시각(초). mp3를 풀 때 기기마다 앞에 붙는 빈 시간이 달라서, 이 자리로 박자를 맞춘다. */
export function markOf(pcm, rate) {
  const n = Math.min(pcm.length, Math.floor(rate * .5));
  let top = 0;
  for (let i = 0; i < n; i++) top = Math.max(top, Math.abs(pcm[i]));
  for (let i = 0; i < n; i++) if (Math.abs(pcm[i]) > top * .3) return i / rate;
  return 0;
}

export class Band {
  constructor() { this.ctx = null; this.live = new Set(); this.songs = new Map(); }

  async open() {
    this.ctx ??= new (window.AudioContext || window.webkitAudioContext)({ latencyHint: 'interactive' });
    if (this.ctx.state !== 'running') await this.ctx.resume();
  }

  /** 음원을 미리 받아 풀어 둔다. 실패하면 다음에 다시 받는다. */
  ready(id) {
    if (!this.songs.has(id)) {
      const job = (async () => {
        const r = await fetch(fileOf(id));
        if (!r.ok) throw new Error('HTTP ' + r.status);
        const raw = await r.arrayBuffer(), Off = window.OfflineAudioContext || window.webkitOfflineAudioContext;
        return new Off(1, 1, 44100).decodeAudioData(raw);
      })();
      this.songs.set(id, job);
      job.catch(() => this.songs.delete(id));
    }
    return this.songs.get(id);
  }

  start(chart, music) {
    this.stop();
    const c = this.ctx;
    this.chart = chart; this.grid = new Set();
    if (!this.noise) {
      this.noise = c.createBuffer(1, c.sampleRate, c.sampleRate);
      const d = this.noise.getChannelData(0);
      for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
    }
    const gain = (v, to) => { const g = c.createGain(); g.gain.value = v; g.connect(to); return g; };
    const comp = c.createDynamicsCompressor(); comp.threshold.value = -12; comp.knee.value = 4; comp.ratio.value = 8; comp.attack.value = .002; comp.release.value = .1; comp.connect(gain(.66, c.destination));
    this.bus = gain(1.15, comp);
    this.fx = gain(1.5, this.bus);
    // 음원 → 거름망(놓치면 먹먹해진다) → 비켜서기(치는 순간 작아진다) → 음량
    this.vol = gain(.75, this.bus);
    this.mute = c.createBiquadFilter(); this.mute.type = 'lowpass'; this.mute.frequency.value = 20000; this.duck = gain(1, this.vol); this.mute.connect(this.duck);
    const src = c.createBufferSource(), t0 = c.currentTime + .12;
    src.buffer = music; src.connect(this.mute);
    const skip = markOf(music.getChannelData(0), music.sampleRate) - chart.tune.mark;   // 이 기기에서 앞에 붙은 빈 시간
    src.start(t0, Math.max(0, chart.tune.start + skip)); this.keep(src);
    this.t0 = t0;
    this.vol.gain.setValueAtTime(.75, t0 + chart.end); this.vol.gain.linearRampToValueAtTime(.0001, t0 + chart.end + .9);
    chart.steps.slice(1).forEach(s => this.lift(s));
    this.lag = 0; this.sense();
  }
  stop() {
    this.live.forEach(n => { try { n.stop(); } catch { /* 이미 끝난 소리 */ } });
    this.live.clear();
    this.bus?.disconnect();
    this.bus = null;
  }

  /** 소리를 예약하는 시각 */
  now() { return this.ctx && this.bus ? this.ctx.currentTime - this.t0 : 0; }
  /** 귀에 들리는 시각. 기기가 알려 주는 출력 지연만큼 늦다. */
  heard() { this.sense(); return this.now() - this.lag; }
  sense() {
    const l = Math.min(.3, this.ctx.outputLatency || this.ctx.baseLatency || 0);
    this.lag = this.lag ? this.lag + (l - this.lag) * .02 : l;
  }

  /** 단계가 오르기 직전 한 박: 음악이 물속에 잠겼다가 첫 박에 터져 나온다. */
  lift(t) {
    const f = this.mute.frequency, a = this.t0 + t, b = this.chart.beat;
    f.setValueAtTime(20000, a - b); f.exponentialRampToValueAtTime(420, a - b * .15); f.setValueAtTime(20000, a);
    this.rise(t - b, b); this.boom(t, .8); this.hiss(t, .3, 1.1, 5000, 'highpass');
  }

  /**
   * 타일을 맞힌 소리. 그 순간의 멜로디 음을 또렷하게 튕기고, 그 자리의 드럼(북, 박수, 스틱)을 얹는다.
   * 음악은 잠깐 비켜선다. 그래야 내가 낸 소리가 앞에 들린다.
   */
  play(note, sharp = true) {
    const t = this.now(), v = sharp ? 1 : .7;
    this.step(note.gold ? .3 : .45);
    this.pluck(t, note.midi, v);
    if (note.gold) return this.burst(t);
    if (note.sound === 'kick') this.boom(t, .5 * v);
    else if (note.sound === 'snap') { this.hiss(t, .3 * v, .08, 1700, 'bandpass'); this.hiss(t + .012, .18 * v, .05, 2600, 'bandpass'); }
    else this.hiss(t, .2 * v, .03, 6000, 'highpass');
  }
  /** 실로폰처럼 튕기는 음. 앞머리의 '딱' 소리가 손끝과 맞물린다. */
  pluck(t, m, v) {
    this.hiss(t, .5 * v, .012, 3200, 'bandpass');
    this.ping(t, m, .32, .34 * v, 'triangle'); this.ping(t, m, .12, .13 * v, 'square'); this.ping(t, m + 12, .16, .13 * v, 'sine');
  }
  /** 음악을 to만큼 줄였다가 되돌린다. */
  step(to) {
    const g = this.duck.gain, a = this.ctx.currentTime;
    g.cancelScheduledValues(a); g.setValueAtTime(to, a); g.setValueAtTime(to, a + .06); g.linearRampToValueAtTime(1, a + .2);
  }
  /** 역전: 북과 심벌, 그 순간의 화음이 한꺼번에 터진다. */
  burst(t) {
    this.boom(t, .7); this.hiss(t, .24, .8, 5000, 'highpass'); this.hiss(t, .26, .12, 1500, 'bandpass');
    chordAt(this.chart, t).forEach((m, i) => { this.ping(t, m, .5, .1, 'sawtooth'); this.ping(t + .03 * i, m + 12, .4, .08, 'square'); });
  }
  /** 별: 그 순간의 화음을 높은 자리에서 반짝인다. */
  star(n) {
    const t = this.now(), s = this.chart.beat / 4, ch = chordAt(this.chart, t);
    [0, 1, 2].forEach(i => this.ping(t + i * s * .5, ch[(n + i) % 3] + 24, .16, .13, 'sine'));
  }
  bonus() {
    const t = this.now();
    this.hiss(t, .4, 1, 5000, 'highpass'); this.boom(t, .9);
    chordAt(this.chart, t).forEach((m, i) => this.ping(t + i * .05, m + 12, .5, .14, 'square'));
  }
  /** 보너스 타임의 두드림. 어디를 눌러도 그 순간의 화음 안에서 울린다. */
  drum(lane) {
    const t = this.now(), ch = chordAt(this.chart, t);
    this.step(.6); this.pluck(t, [ch[0] + 24, ch[2] + 12, ch[1] + 12, ch[0] + 12][lane], .7);
    if (lane % 2) this.hiss(t, .28, .06, 1700, 'bandpass'); else this.boom(t, .4);
  }
  thud(t = this.now()) { this.hiss(t, .12, .04, 400, 'bandpass'); }
  /** 놓치거나 잘못 누르면 음악이 잠깐 먹먹해진다. */
  muffle(len) {
    const f = this.mute.frequency, t = this.ctx.currentTime, x = this.now() + this.chart.beat;
    if (this.chart.steps.some(s => x > s - .1 && x < s + this.chart.beat + len)) return;   // 단계가 바뀌는 연출은 건드리지 않는다
    f.setValueAtTime(380, t); f.setValueAtTime(380, t + len * .5); f.exponentialRampToValueAtTime(20000, t + len);
  }
  hurt(soft) {
    const t = this.now(), vol = soft ? .2 : .42;
    this.slide(t, 150, 48, .2, vol, 'sawtooth'); this.hiss(t, vol, .1, 700, 'lowpass');
    this.muffle(soft ? .3 : .5);
  }
  crack() { this.thud(); this.muffle(.22); }
  /** 목숨이 다하면 음악이 가라앉으며 꺼진다. */
  fail() {
    const now = this.ctx.currentTime, t = this.now(), f = this.mute.frequency, g = this.vol.gain;
    f.cancelScheduledValues(now); f.setValueAtTime(3000, now); f.exponentialRampToValueAtTime(120, now + .8);
    g.cancelScheduledValues(now); g.setValueAtTime(.75, now); g.linearRampToValueAtTime(.0001, now + 1);
    [0, 1, 2, 3].forEach(i => this.ping(t + i * .13, 64 - i * 4, .22, .24, 'square'));
  }

  // ── 소리 만들기 ───────────────────────────────────
  at(t) { return Math.max(this.t0 + t, this.ctx.currentTime); }
  ping(t, m, len, vol, type) {
    const o = this.ctx.createOscillator(); o.type = type; o.frequency.value = hz(m);
    this.shape(o, this.at(t), len, vol);
  }
  slide(t, hi, lo, len, vol, type = 'sine') {
    const o = this.ctx.createOscillator(), a = this.at(t); o.type = type;
    o.frequency.setValueAtTime(hi, a); o.frequency.exponentialRampToValueAtTime(lo, a + len * .6);
    this.shape(o, a, len, vol);
  }
  /** 북. 휴대폰 스피커에서도 들리게 100Hz 위쪽 소리를 섞는다. */
  boom(t, vol) { this.slide(t, 190, 55, .2, vol * .8); this.slide(t, 520, 150, .09, vol * .8, 'triangle'); }
  hiss(t, vol, len, cut, type) {
    const s = this.ctx.createBufferSource(), f = this.ctx.createBiquadFilter();
    s.buffer = this.noise; s.loop = true; f.type = type; f.frequency.value = cut; s.connect(f);
    this.shape(s, this.at(t), len, vol, f);
  }
  rise(t, len) {
    const s = this.ctx.createBufferSource(), f = this.ctx.createBiquadFilter(), g = this.ctx.createGain(), a = this.at(t);
    s.buffer = this.noise; s.loop = true; f.type = 'bandpass'; f.frequency.setValueAtTime(400, a); f.frequency.exponentialRampToValueAtTime(5000, a + len);
    g.gain.setValueAtTime(.001, a); g.gain.exponentialRampToValueAtTime(.22, a + len); s.connect(f).connect(g).connect(this.fx); s.start(a); s.stop(a + len); this.keep(s);
  }
  shape(src, a, len, vol, from = src) {
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(vol, a); g.gain.exponentialRampToValueAtTime(.001, a + len);
    from.connect(g).connect(this.fx); src.start(a); src.stop(a + len + .02); this.keep(src);
  }
  keep(src) { this.live.add(src); src.onended = () => this.live.delete(src); }
}
