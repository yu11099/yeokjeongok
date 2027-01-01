// 네 줄 리본, 타일, 타격 효과를 캔버스에 그린다.
import { laneAt, travel, timeAt, stageAt } from './chart.js';
import { plain } from './facts.js';

export const COLORS = ['#ff5130', '#2f5bff', '#ffc61a', '#12b5a0'];
const INK = '#17141c', WHITE = '#fff', STAR = '#ffe14d', FLIP = '#ff2e93';   // FLIP: 역전 타일에만 쓰는 색
const ON = [INK, WHITE, INK, INK];
const TITLE = '"Gasoek One","IBM Plex Sans KR",sans-serif', BODY = '"IBM Plex Sans KR",sans-serif';
const FULL = '"Gasoek Full","IBM Plex Sans KR",sans-serif';   // 제목 글꼴에서 빠진 글자까지 든 것
const MAX_BITS = 220, FIELD = 520;   // FIELD: 넓은 화면에서 연주하는 폭

export class Stage {
  constructor(canvas, calm) {
    this.cv = canvas; this.g = canvas.getContext('2d'); this.calm = calm; this.keys = null;   // 버튼에 적을 키 이름 네 개
    this.ro = new ResizeObserver(() => this.fit()); this.ro.observe(canvas); this.fit(); this.clear();
  }
  clear() {
    this.bits = []; this.rings = []; this.words = []; this.press = [0, 0, 0, 0]; this.beam = [0, 0, 0, 0];
    this.shake = 0; this.bump = 0; this.wash = 0; this.pain = 0; this.zoom = 0; this.pillar = [0, 0, 0, 0]; this.bad = [0, 0, 0, 0]; this.last = performance.now();
  }
  fit() {
    const d = Math.min(2, devicePixelRatio || 1);
    this.full = this.cv.clientWidth; this.h = this.cv.clientHeight;
    this.cv.width = this.full * d; this.cv.height = this.h * d; this.g.setTransform(d, 0, 0, d, 0, 0); this.frame(this.playing);
  }
  /** 첫 화면은 전체 폭, 연주 중에는 가운데 FIELD 폭만 쓴다. */
  frame(playing) {
    this.playing = playing; this.w = playing ? Math.min(FIELD, this.full) : this.full; this.x0 = (this.full - this.w) / 2;
  }
  laneOf(x) { return Math.max(0, Math.min(3, Math.floor((x - this.x0) / this.col))); }
  get line() { return this.h - Math.min(132, this.h * .19); }
  get col() { return this.w / 4; }

  // ── 효과 ──────────────────────────────────────────
  hit(note, lane, bonus) {
    const x = (lane + .5) * this.col, y = this.line, sharp = note.hit === 'perfect';
    this.press[lane] = 1; this.beam[lane] = sharp ? 1 : .6; this.bump = 1;
    if (note.gold) return this.flip(note, lane, x, y);
    this.shatter(x, y, COLORS[note.brand], note.star ? 24 : sharp ? 14 : 8, note.star ? 1.4 : 1, note.star || bonus);
    this.rings.push({ x, y, life: 1, r: note.star ? 1.7 : 1, c: note.star ? STAR : WHITE });
    this.shake = Math.max(this.shake, note.star ? 8 : sharp ? 3 : 0);
    if (sharp) this.words.push({ x, y: y - 46, life: 1, a: '딱!', big: note.star });
  }
  /** 역전 타일: 줄 전체에 기둥이 서고 화면이 한 번 튄다. */
  flip(note, lane, x, y) {
    this.pillar[lane] = 1; this.zoom = 1; this.shake = 14;
    this.shatter(x, y, FLIP, 34, 1.8, false); this.shatter(x, y, COLORS[note.brand], 14, 1.3, false);
    if (!this.calm) for (let i = 0; i < 7; i++) this.bits.push({ x: x + (Math.random() - .5) * this.col, y: y - i * 26, vx: (Math.random() - .5) * 60, vy: -700 - Math.random() * 500, s: 15 + Math.random() * 10, r: 0, vr: 0, life: 1.1, c: WHITE, arrow: true });
    [[1.25, 2, WHITE], [1.5, 3, FLIP], [1.8, 4.2, WHITE]].forEach(([life, r, c]) => this.rings.push({ x, y, life, r, c }));
    this.words.push({ x, y: y - 90, life: 1.5, a: '역전!', flip: true });
  }
  /** 꾹 누르는 동안 튀는 조각과, 끝까지 눌렀을 때의 고리 */
  spark(n, lane) { this.beam[lane] = Math.max(this.beam[lane], .55); this.press[lane] = 1; this.shatter((lane + .5) * this.col, this.line, STAR, 5, .9, false); }
  filled(n, lane) {
    const x = (lane + .5) * this.col, y = this.line; this.press[lane] = 1; this.beam[lane] = 1; this.bump = 1;
    this.shatter(x, y, STAR, 16, 1.3, true); this.rings.push({ x, y, life: 1, r: 1.6, c: STAR });
  }
  drum(lane) {
    const x = (lane + .5) * this.col;
    this.press[lane] = 1; this.beam[lane] = .7;
    this.shatter(x, this.line, STAR, 7, 1, true);
    this.rings.push({ x, y: this.line, life: .8, r: .9, c: STAR });
  }
  empty(lane) { this.press[lane] = 1; }
  /** 목숨을 잃는 효과. 놓쳤을 때(soft)는 잘못 눌렀을 때보다 약하다. */
  hurt(lane, soft) { this.pain = soft ? .5 : 1; this.shake = soft ? 9 : 16; this.bad[lane] = soft ? .65 : 1; }
  miss(lane, lost) {
    this.shake = Math.max(this.shake, 4);
    if (lost) this.words.push({ x: (lane + .5) * this.col, y: this.line - 30, life: .9, a: '-' + lost, lost: true });
  }
  shout(text) { this.words = this.words.filter(r => !r.mid); this.words.push({ x: this.w / 2, y: this.h * .46, life: 1.5, a: text, big: true, mid: true }); this.wash = 1; this.shake = 10; }

  shatter(x, y, color, n, power, stars) {
    if (this.calm) return;
    for (let i = 0; i < n && this.bits.length < MAX_BITS; i++) {
      const a = -Math.PI / 2 + (Math.random() - .5) * 2.5, v = (220 + Math.random() * 420) * power;
      this.bits.push({ x: x + (Math.random() - .5) * this.col * .6, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v, s: 5 + Math.random() * 9, r: Math.random() * 6, vr: (Math.random() - .5) * 16, life: 1, c: i % 3 ? color : WHITE, star: stars && i % 2 === 0 });
    }
  }

  step() {
    const now = performance.now(), dt = Math.min(.05, (now - this.last) / 1000); this.last = now;
    const fade = (k, r) => Math.max(0, k - dt * r);
    this.press = this.press.map(v => fade(v, 7)); this.beam = this.beam.map(v => fade(v, 4.5));
    this.bad = this.bad.map(v => fade(v, 2.2)); this.pain = fade(this.pain, 2.4);
    this.zoom = fade(this.zoom, 4.5); this.pillar = this.pillar.map(v => fade(v, 1.9));
    this.shake = fade(this.shake, 42); this.bump = fade(this.bump, 6); this.wash = fade(this.wash, 2.2);
    for (const b of this.bits) { b.x += b.vx * dt; b.y += b.vy * dt; b.vy += (b.arrow ? 300 : 1500) * dt; b.r += b.vr * dt; b.life -= dt * 1.5; }
    this.bits = this.bits.filter(b => b.life > 0 && b.y < this.h + 20);
    this.rings.forEach(r => { r.life -= dt * 3.2; }); this.rings = this.rings.filter(r => r.life > 0);
    this.words.forEach(r => { r.life -= dt * 1.7; r.y -= dt * (r.mid ? 14 : 62); }); this.words = this.words.filter(r => r.life > 0);
  }

  // ── 한 장면 ───────────────────────────────────────
  draw(song, chart, t, playing, state = {}) {
    this.step(); this.beat = chart.beat;
    // 매 박에 1로 튀었다가 다음 박까지 가라앉는다. 화면 전체가 이 값으로 박자를 탄다.
    this.pulse = playing && t >= 0 && t < chart.end ? (1 - (t % chart.beat) / chart.beat) ** 2.5 : 0;
    if (this.playing !== playing) this.frame(playing);
    const { g, w, h, col, line } = this, here = travel(chart, t), bonus = state.bonus || 0;
    const yOf = n => line - (travel(chart, n) - here) * h, time = y => timeAt(chart, here + (line - y) / h);
    g.fillStyle = INK; g.fillRect(0, 0, this.full, h);
    g.save(); g.translate(this.x0, 0);
    if (this.x0) { g.beginPath(); g.rect(0, 0, w, h); g.clip(); }
    g.save();
    if (this.shake > .3 && !this.calm) g.translate((Math.random() - .5) * this.shake, (Math.random() - .5) * this.shake);

    if (this.zoom && !this.calm) { const z = 1 + this.zoom * .045; g.translate(w / 2, line); g.scale(z, z); g.translate(-w / 2, -line); }

    // 앞지르는 줄이 위로 지나가도록 나중에 그린다.
    const by = [0, 1, 2, 3], ahead = b => laneAt(chart, b, t + chart.beat * 2) - laneAt(chart, b, t - chart.beat * 2);
    by.sort((a, b) => ahead(b) - ahead(a));
    const ys = []; for (let y = h + 12; y >= -12; y -= 10) ys.push([y, time(y)]);
    for (const b of by) {
      const xs = ys.map(([y, s]) => [laneAt(chart, b, s) * col, y]);
      g.beginPath(); xs.forEach(([x, y]) => g.lineTo(x, y)); xs.reverse().forEach(([x, y]) => g.lineTo(x + col, y)); g.closePath();
      g.fillStyle = COLORS[b]; g.fill(); g.lineWidth = 3; g.strokeStyle = INK; g.stroke();
    }

    if (playing) { this.beats(chart, t, yOf); this.streaks(chart, t, here); }
    if (bonus) this.rays(t);
    g.textAlign = 'center'; g.textBaseline = 'middle';
    if (playing) for (const s of chart.sections) {
      const y = yOf(s.t);
      if (y < -120 || y > line + 60) continue;
      g.globalAlpha = .28; g.fillStyle = INK; g.fillRect(0, y - 1, w, 2);
      if (s.kind === 'week') song.brands.forEach((br, b) => {
        g.globalAlpha = .45; g.fillStyle = ON[b]; g.font = `400 ${Math.min(30, col * .3)}px ${TITLE}`;
        g.fillText(br.ranks[s.week] + '위', (chart.orders[s.week][b] + .5) * col, y - 34);
      });
      g.globalAlpha = 1;
      if (s.kind === 'week') this.tag(state.tag(s), y);
    }

    // 맞힌 줄이 위로 번쩍인다.
    this.beam.forEach((v, i) => {
      if (!v) return;
      const f = g.createLinearGradient(0, line, 0, line - h * .55);
      f.addColorStop(0, `rgba(255,255,255,${.75 * v})`); f.addColorStop(1, 'rgba(255,255,255,0)');
      g.fillStyle = f; g.fillRect(i * col, line - h * .55, col, h * .55);
    });

    this.pillar.forEach((v, i) => {
      if (!v) return;
      const wide = col * (.35 + v * .75), cx = (i + .5) * col;
      g.globalAlpha = Math.min(1, v * 1.4); g.fillStyle = FLIP; g.fillRect(cx - wide / 2, 0, wide, line);
      g.fillStyle = WHITE; g.fillRect(cx - wide * .28, 0, wide * .56, line); g.globalAlpha = 1;
    });

    if (playing && t >= chart.ans - .3 && chart.names) this.counts(chart, t, state);
    if (playing && state.combo >= 5) this.combo(state);
    if (playing) for (const n of chart.notes) {
      if (n.held === 'on') { this.long((n.lane + .5) * col, line, yOf(n.hold), n, t, (t - n.t) / (n.hold - n.t)); continue; }
      if (n.hit === 'perfect' || n.hit === 'good' || n.hit === 'free') continue;
      const y = yOf(n.t);
      if (y > h + 40) continue;
      if (y < -50) break;
      if (n.hold && !bonus) this.long((n.lane + .5) * col, y, yOf(n.hold), n, t);
      if (n.gold && !bonus) this.flipTile((n.lane + .5) * col, y, n, t); else this.tile((n.lane + .5) * col, y, n, bonus);
    }

    if (playing) { g.fillStyle = INK; const thick = 8 + this.pulse * 7; g.fillRect(-20, line - thick / 2, w + 40, thick); this.pads(song, chart, t, by, bonus); this.cards(chart, t, state.chosen); }
    this.effects();
    g.restore();
    if (bonus) { g.lineWidth = 12; g.strokeStyle = STAR; g.strokeRect(0, 0, w, h); }
    const edge = Math.max(this.pain, state.lives === 1 && !bonus ? .45 : 0);
    if (edge > 0) { g.globalAlpha = edge; g.lineWidth = 26; g.strokeStyle = '#d40022'; g.strokeRect(0, 0, w, h); g.globalAlpha = 1; }
    if (this.pain > 0) { g.globalAlpha = this.pain * .3; g.fillStyle = '#d40022'; g.fillRect(0, 0, w, h); g.globalAlpha = 1; }
    if (this.wash > 0) { g.globalAlpha = this.wash * .55; g.fillStyle = STAR; g.fillRect(0, 0, w, h); g.globalAlpha = 1; }
    g.restore();
  }

  /** 마디 선에 붙는 날짜나 AI 이름 */
  tag(text, y) {
    const { g, w } = this; g.font = `700 13px ${BODY}`;
    const wide = g.measureText(text).width + 18;
    g.fillStyle = INK; g.fillRect(w / 2 - wide / 2, y - 12, wide, 24); g.fillStyle = WHITE; g.fillText(text, w / 2, y + 1);
  }

  /** 꾹 누르는 타일의 몸통. 누르는 동안 아래부터 차오르며 줄어든다. */
  long(x, y, top, n, t, part = -1) {
    const { g, col } = this, w = col * .82, on = part >= 0, late = n.hit === 'miss', tall = Math.max(4, y - top), L = x - w / 2;
    g.globalAlpha = late ? .25 : 1;
    g.fillStyle = INK; g.fillRect(L, top + 6, w, tall);
    g.fillStyle = on ? STAR : n.gold ? '#ffd3e8' : '#fffdf4'; g.fillRect(L, top, w, tall);
    g.lineWidth = 3; g.strokeStyle = INK; g.strokeRect(L, top, w, tall);
    const thin = on ? w * (.34 + (this.calm ? 0 : Math.sin(t * 30) * .04)) : w * .2;   // 가운데 줄: 끝까지 누르라는 길
    g.fillStyle = on ? WHITE : COLORS[n.brand]; g.fillRect(x - thin / 2, top + 12, thin, Math.max(0, tall - 12));
    g.fillStyle = INK; g.fillRect(L + w * .2, top + 5, w * .6, 4);
    if (on) { g.fillStyle = WHITE; g.fillRect(L - 4, y - 11, w + 8, 22); g.strokeRect(L - 4, y - 11, w + 8, 22); }
    g.globalAlpha = 1;
  }
  tile(x, y, n, bonus) {
    const { g, col } = this, w = col * .82, h = 40, L = x - w / 2, T = y - h / 2, late = n.hit === 'miss';
    g.globalAlpha = late ? .25 : 1;
    g.fillStyle = INK; g.fillRect(L, T + 6, w, h);
    g.fillStyle = bonus ? STAR : n.star ? INK : WHITE; g.fillRect(L, T, w, h);
    g.lineWidth = 3; g.strokeStyle = n.star && !bonus ? STAR : INK; g.strokeRect(L, T, w, h);
    if (n.star || bonus) { g.fillStyle = bonus ? INK : STAR; this.star(x, y, 14); }
    g.globalAlpha = 1;
  }
  /** 역전 타일: 더 크고, 좌우로 흔들리고, 화살표가 위로 흐른다. */
  flipTile(x, y, n, t) {
    const { g, col } = this, late = n.hit === 'miss', still = this.calm || late;
    const w = col * .94, h = 60, beat = (t % this.beat) / this.beat, puff = still ? 1 : 1.07 - beat * .07;
    g.save(); g.translate(x, y);
    if (!still) { g.rotate(Math.sin(t * 15) * .085); g.scale(puff, puff); }
    g.globalAlpha = late ? .25 : 1;
    if (!still) { const o = 5 + 5 * (1 - beat); g.fillStyle = WHITE; g.fillRect(-w / 2 - o, -h / 2 - o, w + o * 2, h + o * 2); }
    g.fillStyle = INK; g.fillRect(-w / 2 - 3, -h / 2 - 3, w + 6, h + 13);
    g.fillStyle = FLIP; g.fillRect(-w / 2, -h / 2, w, h);
    g.beginPath(); g.rect(-w / 2, -h / 2, w, h); g.clip();
    g.lineWidth = 9; g.lineJoin = 'miter'; g.strokeStyle = WHITE;
    const move = still ? 0 : (t * 70) % 26;
    for (let k = -2; k < 4; k++) { const cy = k * 26 - move; g.beginPath(); g.moveTo(-22, cy + 12); g.lineTo(0, cy - 7); g.lineTo(22, cy + 12); g.stroke(); }
    g.restore(); g.globalAlpha = 1;
  }
  /** 박자선: 한 박마다 한 줄, 마디 첫 박은 굵게. 판정선에 닿는 순간이 정박이다. */
  beats(chart, t, yOf) {
    const { g, w, h, line } = this;
    if (this.pulse > .02 && !this.calm) {   // 정박에 바닥이 밝아진다
      const f = g.createLinearGradient(0, line, 0, line - h * .4);
      f.addColorStop(0, `rgba(255,255,255,${this.pulse * .32})`); f.addColorStop(1, 'rgba(255,255,255,0)');
      g.fillStyle = f; g.fillRect(0, line - h * .4, w, h * .4);
    }
    g.fillStyle = INK;
    for (let i = Math.max(0, Math.ceil(t / chart.beat)); i * chart.beat <= chart.end + .001; i++) {
      const y = yOf(i * chart.beat);
      if (y < 0) break;
      const bar = i % 4 === 0; g.globalAlpha = bar ? .34 : .16; g.fillRect(0, y - (bar ? 2 : 1), w, bar ? 4 : 2);
    }
    g.globalAlpha = 1;
  }
  /** 단계가 오를수록 길고 많은 속도선 */
  streaks(chart, t, here) {
    const { g, h, col } = this, n = stageAt(chart, t);
    if (!n || this.calm) return;
    g.globalAlpha = .16 + n * .03; g.fillStyle = WHITE;
    for (let i = 0; i < n * 5; i++) {
      const long = 40 + n * 26, y = ((here * 1.7 * h + i * 137.5) % (h + long)) - long;
      g.fillRect(((i * .618) % 1) * col * 4, y, 3, long);
    }
    g.globalAlpha = 1;
  }
  star(x, y, r, turn = 0) {
    const { g } = this; g.beginPath();
    for (let i = 0; i < 10; i++) { const a = turn - Math.PI / 2 + i * Math.PI / 5, q = i % 2 ? r * .45 : r; g.lineTo(x + Math.cos(a) * q, y + Math.sin(a) * q); }
    g.closePath(); g.fill();
  }
  rays(t) {
    const { g, w, line } = this, cx = w / 2, turn = this.calm ? 0 : t * .5;
    g.save(); g.beginPath(); g.rect(0, 0, w, line); g.clip(); g.globalAlpha = .26; g.fillStyle = WHITE;
    for (let i = 0; i < 12; i++) { const a = turn + i * Math.PI / 6; g.beginPath(); g.moveTo(cx, line); g.lineTo(cx + Math.cos(a) * 1600, line + Math.sin(a) * 1600); g.lineTo(cx + Math.cos(a + .24) * 1600, line + Math.sin(a + .24) * 1600); g.fill(); }
    g.restore();
  }
  combo({ combo, times }) {
    const { g, w, h } = this, size = Math.min(110, w * .26) * (1 + this.bump * .12 + this.pulse * .1);
    g.globalAlpha = .34 + this.bump * .3; g.lineJoin = 'round';
    this.outlined(String(combo), w / 2, h * .3, `400 ${size}px ${TITLE}`, 12);
    if (times > 1) this.outlined(`×${times}`, w / 2, h * .3 + size * .7, `700 26px ${BODY}`, 6);
    g.globalAlpha = 1;
  }
  outlined(text, x, y, font, width, fill = WHITE) {
    const { g } = this; g.font = font; g.lineJoin = 'round'; g.lineWidth = width; g.strokeStyle = INK; g.strokeText(text, x, y); g.fillStyle = fill; g.fillText(text, x, y);
  }

  pads(song, chart, t, by, bonus) {
    const { g, h, col, line } = this, top = line + 12, tall = h - top - 10, slim = tall < 80, keys = slim ? null : this.keys;   // 낮은 화면에서는 이름만 적는다
    for (const b of by) {
      const at = laneAt(chart, b, t), x = at * col, p = this.press[Math.round(at)], sink = p * 7 - (this.calm ? 0 : this.pulse * 6 * (1 - p)), sq = p * 4;
      g.fillStyle = INK; g.fillRect(x + 4, top + 8, col - 8, tall - 6);
      g.fillStyle = COLORS[b]; g.fillRect(x + 4 + sq, top + sink, col - 8 - sq * 2, tall - 8);
      if (p) { g.globalAlpha = p * .8; g.fillStyle = bonus ? STAR : WHITE; g.fillRect(x + 4 + sq, top + sink, col - 8 - sq * 2, tall - 8); g.globalAlpha = 1; }
      const bad = this.bad[Math.round(at)];
      if (bad) { g.globalAlpha = Math.min(1, bad * 1.6); g.fillStyle = INK; g.fillRect(x + 4, top + sink, col - 8, tall - 8); g.globalAlpha = 1; }
      g.lineWidth = 3; g.strokeStyle = INK; g.strokeRect(x + 4 + sq, top + sink, col - 8 - sq * 2, tall - 8);
      if (bad > .3) { // 잘못 누른 줄
        const cx = x + col / 2, cy = top + sink + tall / 2 - 4;
        g.lineWidth = 9; g.strokeStyle = COLORS[0];
        g.beginPath(); g.moveTo(cx - 17, cy - 17); g.lineTo(cx + 17, cy + 17); g.moveTo(cx + 17, cy - 17); g.lineTo(cx - 17, cy + 17); g.stroke();
        continue;
      }
      g.fillStyle = p > .4 ? INK : ON[b];
      const mid = top + sink + tall / 2 - 4;
      const now = t >= chart.tail && chart.names ? (t >= chart.ans - chart.beat || this.chosen ? chart.names[Math.round(at)] : null) : song.brands[b];
      if (now) this.label(plain(now.name), x + col / 2, keys ? mid + 18 : mid, col - 18);
      if (now?.champ && !slim) { g.fillStyle = FLIP; g.fillRect(x + 7 + sq, top + sink + 3, col - 14 - sq * 2, 20); g.fillStyle = INK; g.font = `700 12px ${BODY}`; g.fillText('순위표 1위', x + col / 2, top + sink + 14); }
      if (keys) { g.font = `700 26px ${BODY}`; g.fillText(keys[Math.round(at)], x + col / 2, mid - 16); }
    }
  }

  /** 답을 치는 동안 줄마다 이름이 나온 횟수를 걸어 둔다. 5등 밖으로 밀려난 순위표 1위의 줄은 글자만 남고 빈다. */
  counts(chart, t, state) {
    const { g, h, col, line } = this, top = Math.max(118, h * .16), k = this.calm ? 1 : Math.min(1, (t - chart.ans + .3) / .3);
    chart.names.forEach((x, i) => {
      if (!x.id) return;
      const at = (i + .5) * col;
      if (!x.n) { g.globalAlpha = .5; g.fillStyle = INK; g.fillRect(i * col + 2, 0, col - 4, line); g.globalAlpha = 1; ['5등', '밖'].forEach((w, j) => this.outlined(w, at, line * .48 + j * 46, `400 ${Math.min(40, col * .4) * (1 + this.pulse * .06)}px ${FULL}`, 8, '#ff9ccb')); return; }
      this.outlined(x.n + '번', at, top, `400 ${Math.min(34, col * .32) * (2 - k)}px ${FULL}`, 8);
    });
    this.tag(state.tag({ kind: 'said' }), top - 34);
  }
  /** 질문 네 장이 줄마다 내려온다. 줄 어디를 눌러도 그 질문을 고른다. 고르면 나머지는 떨어진다. */
  cards(chart, t, chosen = -1) {
    this.chosen = t >= chart.tail && chosen >= 0;
    if (!chart.asks.length || t < chart.tail || t >= chart.ans + .3) return;
    const { g, h, col, line } = this, tall = Math.min(line * .46, 260), rest = line * .53, out = Math.max(0, t - chart.ans + .25) / .5;
    chart.asks.forEach((q, i) => {
      const k = Math.min(1, Math.max(0, (t - chart.tail - i * .05) / .28)), drop = this.calm ? 1 : 1 - (1 - k) ** 3 * (1 + Math.sin(k * 9) * .15);
      const on = i === chosen, off = this.chosen && !on, y = (rest + tall) * drop - tall + (this.calm ? 0 : this.pulse * 6) + out ** 2 * h, x = (i + .5) * col, w = col * .92;
      g.globalAlpha = off ? .28 : 1;
      g.fillStyle = INK; g.fillRect(x - w / 2, y - tall / 2 + 8, w, tall);
      g.fillStyle = on ? STAR : WHITE; g.fillRect(x - w / 2, y - tall / 2, w, tall);
      g.lineWidth = on ? 6 : 3; g.strokeStyle = INK; g.strokeRect(x - w / 2, y - tall / 2, w, tall);
      g.fillStyle = INK; this.wrap(q.text, x, y, w - 14, tall - 16);
      g.globalAlpha = 1;
    });
    if (!this.chosen && rest - tall / 2 > 130) this.outlined('내 질문은?', this.w / 2, rest - tall / 2 - 36, `400 ${Math.min(46, this.w * .115)}px ${FULL}`, 10, STAR);
  }
  /** 낱말 단위로 줄을 바꿔 상자 안에 넣는다. 넘치면 글자를 줄인다. */
  wrap(text, x, y, max, tall) {
    const { g } = this;
    for (let size = Math.min(20, max * .24); ; size--) {
      g.font = `700 ${size}px ${BODY}`;
      const lines = [];
      for (const word of text.split(' ')) { const next = lines.length ? lines.at(-1) + ' ' + word : word; if (lines.length && g.measureText(next).width <= max) lines[lines.length - 1] = next; else lines.push(word); }
      if (size > 11 && (lines.some(l => g.measureText(l).width > max) || lines.length * size * 1.3 > tall)) continue;
      lines.forEach((l, i) => g.fillText(l, x, y + (i - (lines.length - 1) / 2) * size * 1.3)); return;
    }
  }
  /** 질문을 골랐다 */
  picked(lane) { const x = (lane + .5) * this.col; this.beam[lane] = 1; this.pillar[lane] = .5; this.shake = 10; this.shatter(x, this.line * .5, STAR, 24, 1.5, true); this.rings.push({ x, y: this.line * .5, life: 1.2, r: 2.2, c: STAR }); }
  /** 첫 화면에서 줄을 누르면 그 자리에서 튄다. */
  tap(x, y) { const at = x - this.x0, lane = this.laneOf(x); this.beam[lane] = 1; this.shake = 4; this.shatter(at, y, COLORS[lane], 14, 1.1, true); this.rings.push({ x: at, y, life: 1, r: 1, c: WHITE }); }

  effects() {
    const { g, col } = this;
    for (const r of this.rings) {
      const k = 1 - Math.min(1, r.life), s = r.r * col * (.35 + k * .7);
      g.globalAlpha = Math.min(1, r.life); g.lineWidth = 2 + 9 * r.life; g.strokeStyle = r.c; g.strokeRect(r.x - s, r.y - s * .5, s * 2, s);
    }
    for (const b of this.bits) {
      g.globalAlpha = Math.min(1, b.life * 2); g.fillStyle = b.c;
      if (b.arrow) {
        g.lineJoin = 'miter'; g.beginPath(); g.moveTo(b.x - b.s, b.y + b.s * .8); g.lineTo(b.x, b.y); g.lineTo(b.x + b.s, b.y + b.s * .8);
        g.lineWidth = 13; g.strokeStyle = INK; g.stroke(); g.lineWidth = 7; g.strokeStyle = WHITE; g.stroke(); continue;
      }
      if (b.star) { g.fillStyle = INK; this.star(b.x, b.y, b.s * 1.35, b.r); g.fillStyle = STAR; this.star(b.x, b.y, b.s, b.r); continue; }
      g.save(); g.translate(b.x, b.y); g.rotate(b.r); g.lineWidth = 2; g.strokeStyle = INK; g.strokeRect(-b.s / 2, -b.s / 2, b.s, b.s); g.fillRect(-b.s / 2, -b.s / 2, b.s, b.s); g.restore();
    }
    for (const r of this.words) {
      g.globalAlpha = Math.min(1, r.life * 1.6);
      const size = r.flip ? 38 + Math.max(0, r.life - 1.2) * 50 : r.mid ? Math.min(52, this.w * .13) : r.big ? 26 : 20;
      const x = Math.max(size * 1.6, Math.min(this.w - size * 1.6, r.x));
      this.outlined(r.a, x, r.y, `700 ${size}px ${BODY}`, 7, r.lost ? '#ff8a80' : r.flip ? '#ff9ccb' : r.big ? STAR : WHITE);
    }
    g.globalAlpha = 1;
  }

  label(text, x, y, max) {
    const { g } = this;
    let size = 17;
    const set = () => { g.font = `700 ${size}px ${BODY}`; };
    set();
    const gaps = [...text.matchAll(/ /g)].map(m => m.index), cut = gaps.length ? gaps.reduce((a, b) => (Math.abs(b - text.length / 2) < Math.abs(a - text.length / 2) ? b : a)) : Math.ceil(text.length / 2);
    const lines = g.measureText(text).width > max && text.length > 3 ? [text.slice(0, cut), text.slice(cut).trim()] : [text];
    while (size > 12 && lines.some(l => g.measureText(l).width > max)) { size--; set(); }
    lines.forEach((l, i) => {
      while (l.length > 2 && g.measureText(l).width > max) l = l.slice(0, -2) + '…';
      g.fillText(l, x, y + (i - (lines.length - 1) / 2) * (size + 4));
    });
  }
}
