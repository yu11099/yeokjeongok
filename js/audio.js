// 음원은 둘이다. 반주(드럼과 베이스)는 계속 흐르고, 멜로디는 타일을 칠 때 그 음이 있는 자리만 열린다.
// 북과 심벌 같은 효과음만 브라우저가 합성한다.
import { filesOf } from './tunes.js';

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
      const Off = window.OfflineAudioContext || window.webkitOfflineAudioContext, off = new Off(1, 1, 44100);
      const job = Promise.all(filesOf(id).map(async file => {
        const r = await fetch(file);
        if (!r.ok) throw new Error('HTTP ' + r.status);
        return off.decodeAudioData(await r.arrayBuffer());
      })).then(([back, lead]) => ({ back, lead }));
      this.songs.set(id, job);
      job.catch(() => this.songs.delete(id));
    }
    return this.songs.get(id);
  }

  start(chart, music, whole = false) {   // whole: 멜로디까지 저절로 연주한다(듣기)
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
    // 음원 → 거름망(놓치면 먹먹해진다) → 음량
    this.vol = gain(.7, this.bus);
    this.mute = c.createBiquadFilter(); this.mute.type = 'lowpass'; this.mute.frequency.value = 20000; this.mute.connect(this.vol);
    const src = c.createBufferSource(), t0 = c.currentTime + .12;
    src.buffer = music.back; src.connect(this.mute);
    this.skip = chart.tune.start + markOf(music.back.getChannelData(0), music.back.sampleRate) - chart.tune.mark;   // 이 기기에서 앞에 붙은 빈 시간
    src.start(t0, Math.max(0, this.skip)); this.keep(src);
    this.t0 = t0; this.tune = music.lead; this.whole = whole;
    this.solo = gain(1.25, this.bus);
    this.slice(0, 0, whole ? chart.end + chart.bar : chart.opening);
    this.vol.gain.setValueAtTime(.7, t0 + chart.end); this.vol.gain.linearRampToValueAtTime(.0001, t0 + chart.end + .9);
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

  /** 멜로디 음원의 [from, to) 구간을 시각 t에 낸다. */
  slice(t, from, to) {
    const len = to - from;
    if (len < .02) return;
    const c = this.ctx, s = c.createBufferSource(), g = c.createGain(), pre = .012, a = this.at(t - pre), cut = a - (this.t0 + t - pre);   // cut: 이미 지나간 만큼은 음원에서도 건너뛴다
    s.buffer = this.tune; s.connect(g).connect(this.solo);
    g.gain.setValueAtTime(.0001, a); g.gain.linearRampToValueAtTime(1, a + .004);
    g.gain.setValueAtTime(1, a + Math.max(.005, len - cut - .006)); g.gain.linearRampToValueAtTime(.0001, a + Math.max(.006, len - cut));
    s.start(a, Math.max(0, from + this.skip - pre + cut), len + .03); this.keep(s);
  }
  /**
   * 타일을 맞힌 소리 = 곡에서 떼어 둔 바로 그 멜로디 음.
   * 일찍 쳤으면 제 박자에, 늦게 쳤으면 친 순간에 나고, 딸린 음부터는 다시 제 박자로 흐른다.
   */
  play(note, sharp = true) {
    const t = this.now();
    this.hiss(t, sharp ? .16 : .09, .018, 3200, 'bandpass');
    if (note.two) this.clap(t, .5);
    if (note.gold) { this.boom(t, .8); this.hiss(t, .3, .9, 5000, 'highpass'); this.clap(t, .8); }
    if (note.from === undefined || note.sung || this.whole) return;
    note.sung = true;
    // 소리가 늦게 나오는 기기에서도 멜로디가 밀리지 않게, 0.06초 넘게 늦은 만큼은 음의 앞머리를 건너뛴다.
    const late = Math.max(0, t - note.from), skip = late < .025 ? late : Math.max(0, late - .06);
    this.slice(note.from + late, note.from + skip, note.mid - late + skip);
    if (note.mid < note.to) this.slice(note.mid, note.mid, note.to);
  }
  clap(t, v) { this.hiss(t, .34 * v, .09, 1700, 'bandpass'); this.hiss(t + .012, .2 * v, .06, 2600, 'bandpass'); }
  /** 별: 음 높이가 없는 반짝임이라 멜로디와 부딪히지 않는다. */
  star() { const t = this.now(), s = this.chart.beat / 4; [0, 1, 2].forEach(i => this.hiss(t + i * s, .16 - i * .04, .07, 9000, 'highpass')); }
  /** 보너스 타임: 멜로디가 크게 저절로 흐르고, 두드림은 그 위의 드럼 연주가 된다. */
  bonus(notes, until) {
    const t = this.now(), free = notes.filter(n => n.from !== undefined && !n.sung && n.t > t - .2 && n.t < until);
    this.boom(t, .9); this.hiss(t, .4, 1, 5000, 'highpass');
    if (free.length) { this.slice(free[0].from, free[0].from, free.at(-1).to); free.forEach(n => { n.sung = true; }); }
    this.solo.gain.setValueAtTime(1.6, this.at(t)); this.solo.gain.setValueAtTime(1.25, this.at(until));
  }
  /** 보너스 타임의 두드림. 다음 16분음표 자리에 맞춰 북, 하이햇, 박수, 큰북이 난다. */
  drum(lane) {
    const s = this.chart.beat / 4, now = this.now(), t = Math.max(now, Math.ceil(now / s - .35) * s), key = lane + '@' + Math.round(t / s);
    this.hiss(now, .1, .015, 3200, 'bandpass');
    if (this.grid.has(key)) return;
    this.grid.add(key);
    if (lane === 0) this.boom(t, .7); else if (lane === 1) this.hiss(t, .3, .05, 7000, 'highpass'); else if (lane === 2) this.clap(t, 1); else this.slide(t, 300, 110, .16, .5, 'triangle');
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
    g.cancelScheduledValues(now); g.setValueAtTime(.7, now); g.linearRampToValueAtTime(.0001, now + 1); this.solo.gain.setTargetAtTime(.0001, now, .1);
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
