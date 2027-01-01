// 반주(드럼, 베이스, 화음)는 계속 흐르고, 멜로디는 타일을 누를 때만 피아노로 난다. 놓치면 그 음만 빈다.
// 북과 심벌 같은 효과음은 브라우저가 합성한다.
import { fileOf, PIANO } from './tunes.js';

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
  load(file) {
    if (!this.songs.has(file)) {
      const Off = window.OfflineAudioContext || window.webkitOfflineAudioContext, off = new Off(1, 1, 44100);
      const job = fetch(file).then(r => { if (!r.ok) throw new Error('HTTP ' + r.status); return r.arrayBuffer(); }).then(x => off.decodeAudioData(x));
      this.songs.set(file, job);
      job.catch(() => this.songs.delete(file));
    }
    return this.songs.get(file);
  }
  async ready(id) {
    const [back, ...keys] = await Promise.all([fileOf(id), ...PIANO.map(m => `music/piano/${m}.mp3`)].map(f => this.load(f)));
    this.piano ??= keys.map((buffer, i) => ({ midi: PIANO[i], buffer, skip: Math.max(0, markOf(buffer.getChannelData(0), buffer.sampleRate) - .004) }));
    return back;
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
    // 음원 → 거름망(잘못 누르면 먹먹해진다) → 음량
    this.vol = gain(.82, this.bus);
    this.mute = c.createBiquadFilter(); this.mute.type = 'lowpass'; this.mute.frequency.value = 20000; this.mute.connect(this.vol);
    const src = c.createBufferSource(), t0 = c.currentTime + .12;
    src.buffer = music; src.connect(this.mute);
    const skip = chart.tune.start + markOf(music.getChannelData(0), music.sampleRate) - chart.tune.mark;   // 이 기기에서 앞에 붙은 빈 시간
    src.start(t0, Math.max(0, skip)); this.keep(src);
    this.t0 = t0;
    // 피아노. 작은 울림을 섞어 반주와 같은 공간에 놓는다.
    this.keysOut = gain(1.2, this.bus);
    const echo = c.createDelay(1), back = gain(.28, echo), soft = c.createBiquadFilter();
    echo.delayTime.value = chart.beat * .5; soft.type = 'lowpass'; soft.frequency.value = 2400;
    this.room = gain(.16, echo); echo.connect(soft).connect(back); soft.connect(this.keysOut);
    this.vol.gain.setValueAtTime(.82, t0 + chart.end); this.vol.gain.linearRampToValueAtTime(.0001, t0 + chart.end + .9);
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

  /** 피아노 한 음. dur가 지나면 건반을 놓는다. 돌려주는 값으로 일찍 놓을 수 있다. */
  key(t, midi, dur, vol) {
    const c = this.ctx, a = this.at(t), k = this.piano.reduce((x, y) => (Math.abs(y.midi - midi) < Math.abs(x.midi - midi) ? y : x));
    const s = c.createBufferSource(), g = c.createGain(), end = a + Math.max(dur, .16);
    s.buffer = k.buffer; s.playbackRate.value = 2 ** ((midi - k.midi) / 12);
    g.gain.setValueAtTime(vol, a); g.gain.setTargetAtTime(.0001, end, .09);
    s.connect(g); g.connect(this.keysOut); g.connect(this.room);
    s.start(a, k.skip); s.stop(end + .6); this.keep(s);
    return { a, s, g };
  }
  /** 첫 화면에서 줄을 누를 때 나는 피아노 한 음. 연주를 시작하지 않아도 난다. */
  touch(midi) {
    if (!this.piano || this.ctx?.state !== 'running' || this.bus) return;
    const c = this.ctx, k = this.piano.reduce((x, y) => (Math.abs(y.midi - midi) < Math.abs(x.midi - midi) ? y : x)), s = c.createBufferSource(), g = c.createGain();
    s.buffer = k.buffer; s.playbackRate.value = 2 ** ((midi - k.midi) / 12); g.gain.value = .8; g.gain.setTargetAtTime(.0001, c.currentTime + .5, .2);
    s.connect(g).connect(c.destination); s.start(0, k.skip); s.stop(c.currentTime + 1.8);
  }
  /**
   * 타일을 맞힌 소리 = 멜로디의 그 음. 누르는 순간 난다. 많이 일찍 눌렀으면 제 박자 가까이까지만 기다린다.
   * 딸린 음은 제 박자에 뒤따르고, 꾹 누르는 타일은 손을 떼면(release) 거기서 멈춘다.
   */
  play(note, sharp = true) {
    const t = this.now(), at = Math.max(t, note.t - .04), v = (.62 + .38 * (note.force ?? 1)) * (sharp ? 1 : .85);
    this.hiss(t, .05, .012, 3200, 'bandpass');
    if (note.gold && note.lead) { this.boom(t, .7); this.hiss(t, .26, .9, 5000, 'highpass'); }
    if (note.midi === null || note.midi === undefined || (note.gold && !note.lead)) return;
    if (note.two) { this.key(at, note.midi, .3, v * .7); return; }
    const end = note.t + note.dur;
    note.keys = [this.key(at, note.midi, end - at + .05, v)];
    if (note.gold) note.keys.push(this.key(at, note.midi + 12, end - at, v * .5));
    note.tail?.forEach(x => note.keys.push(this.key(Math.max(at, x.t), x.midi, x.dur + .05, .55 + .3 * x.force)));
  }
  /** 꾹 누르던 손을 일찍 뗐다. 울리던 음은 멎고, 남은 음은 나지 않는다. */
  release(note) {
    const now = this.ctx.currentTime;
    note.keys?.forEach(({ a, s, g }) => {
      if (a > now + .01) { try { s.stop(); } catch { /* 이미 끝난 소리 */ } return; }
      g.gain.cancelScheduledValues(now); g.gain.setTargetAtTime(.0001, now, .05); try { s.stop(now + .4); } catch { /* 이미 끝난 소리 */ }
    });
  }
  clap(t, v) { this.hiss(t, .34 * v, .09, 1700, 'bandpass'); this.hiss(t + .012, .2 * v, .06, 2600, 'bandpass'); }
  /** 별: 음 높이가 없는 반짝임이라 멜로디와 부딪히지 않는다. */
  star() { const t = this.now(), s = this.chart.beat / 4; [0, 1, 2].forEach(i => this.hiss(t + i * s, .16 - i * .04, .07, 9000, 'highpass')); }
  /** 질문을 골랐을 때의 북과 심벌 */
  pick() { const t = this.now(); this.boom(t, .8); this.hiss(t, .3, .7, 5000, 'highpass'); }
  bonus() { const t = this.now(); this.boom(t, .9); this.hiss(t, .4, 1, 5000, 'highpass'); }
  /** 보너스 타임에 칠 음이 없을 때의 두드림. 다음 16분음표 자리에 맞춘 가벼운 박수와 하이햇. */
  drum(lane) {
    const s = this.chart.beat / 4, now = this.now(), t = Math.max(now, Math.ceil(now / s - .35) * s), key = lane % 2 + '@' + Math.round(t / s);
    if (this.grid.has(key)) return;
    this.grid.add(key);
    if (lane % 2) this.clap(t, .6); else this.hiss(t, .2, .04, 7000, 'highpass');
  }
  thud(t = this.now()) { this.hiss(t, .12, .04, 400, 'bandpass'); }
  /** 잘못 누르면 음악이 잠깐 먹먹해진다. */
  muffle(len) {
    const f = this.mute.frequency, t = this.ctx.currentTime, x = this.now() + this.chart.beat;
    if (this.chart.steps.some(s => x > s - .1 && x < s + this.chart.beat + len)) return;   // 단계가 바뀌는 연출은 건드리지 않는다
    f.setValueAtTime(380, t); f.setValueAtTime(380, t + len * .5); f.exponentialRampToValueAtTime(20000, t + len);
  }
  hurt(soft) {
    const t = this.now(), vol = soft ? .12 : .42;
    this.slide(t, 150, 48, .2, vol, 'sawtooth'); this.hiss(t, vol, .1, 700, 'lowpass');
    if (!soft) this.muffle(.4);   // 놓쳤을 때는 반주를 건드리지 않는다. 멜로디만 빈다
  }
  crack() { this.thud(); }
  /** 목숨이 다하면 음악이 가라앉으며 꺼진다. */
  fail() {
    const now = this.ctx.currentTime, t = this.now(), f = this.mute.frequency, g = this.vol.gain;
    f.cancelScheduledValues(now); f.setValueAtTime(3000, now); f.exponentialRampToValueAtTime(120, now + .8);
    g.cancelScheduledValues(now); g.setValueAtTime(.82, now); g.linearRampToValueAtTime(.0001, now + 1); this.keysOut.gain.setTargetAtTime(.0001, now, .1);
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
