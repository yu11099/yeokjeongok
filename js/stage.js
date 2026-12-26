// 네 줄 리본과 음표를 캔버스에 그린다.
import { laneAt, BEAT } from './chart.js';

export const COLORS = ['#ff5130', '#2f5bff', '#ffc61a', '#12b5a0'];
const INK = '#17141c';
const ON = ['#17141c', '#ffffff', '#17141c', '#17141c'];

export class Stage {
  constructor(canvas) {
    this.cv = canvas; this.g = canvas.getContext('2d');
    this.ro = new ResizeObserver(() => this.fit()); this.ro.observe(canvas); this.fit();
    this.flash = [0, 0, 0, 0]; this.pops = [];
  }
  fit() {
    const d = Math.min(2, devicePixelRatio || 1);
    this.w = this.cv.clientWidth; this.h = this.cv.clientHeight;
    this.cv.width = this.w * d; this.cv.height = this.h * d; this.g.setTransform(d, 0, 0, d, 0, 0);
  }
  get line() { return this.h - Math.min(132, this.h * .19); }

  pop(note, t) { this.pops.push({ note, t }); }

  draw(song, chart, t, playing) {
    const { g, w, h } = this, col = w / 4, line = this.line, speed = h * .4;
    g.fillStyle = INK; g.fillRect(0, 0, w, h);
    const time = y => t + (line - y) / speed;
    const yOf = n => line - (n - t) * speed;

    // 앞지르는 줄이 위로 지나가도록, 곧 올라갈 줄을 나중에 그린다.
    const soon = t + BEAT * 2;
    const by = [0, 1, 2, 3].sort((a, b) =>
      (laneAt(chart, b, soon) - laneAt(chart, b, soon - BEAT * 4)) - (laneAt(chart, a, soon) - laneAt(chart, a, soon - BEAT * 4)));
    for (const b of by) {
      g.beginPath();
      for (let y = h + 10; y >= -10; y -= 8) g.lineTo(laneAt(chart, b, time(y)) * col, y);
      for (let y = -10; y <= h + 10; y += 8) g.lineTo((laneAt(chart, b, time(y)) + 1) * col, y);
      g.closePath(); g.fillStyle = COLORS[b]; g.fill();
      g.lineWidth = 3; g.strokeStyle = INK; g.stroke();
    }

    // 주마다 실제 카테고리 순위를 리본 위에 적는다.
    g.textAlign = 'center'; g.textBaseline = 'middle';
    chart.sections.forEach(s => {
      const y = yOf(s.t);
      if (y < -90 || y > line + 60) return;
      g.fillStyle = INK; g.globalAlpha = .28; g.fillRect(0, y - 1, w, 2); g.globalAlpha = 1;
      if (s.kind !== 'week') return;
      song.brands.forEach((br, b) => {
        g.fillStyle = ON[b]; g.globalAlpha = .5;
        g.font = `400 ${Math.min(34, col * .34)}px "Gasoek One", "IBM Plex Sans KR", sans-serif`;
        g.fillText(br.ranks[s.week] + '위', (chart.orders[s.week][b] + .5) * col, y - BEAT * .5 * speed * .72);
        g.globalAlpha = 1;
      });
    });

    if (playing) {
      const r = Math.min(col * .36, 34);
      for (const n of chart.notes) {
        if (n.hit && n.hit !== 'miss') continue;
        const y = yOf(n.t);
        if (y > h + 40) continue;
        if (y < -40) break;
        const x = (n.lane + .5) * col;
        g.globalAlpha = n.hit === 'miss' ? .3 : 1;
        g.beginPath(); g.ellipse(x, y + 5, r, r * .62, 0, 0, 7); g.fillStyle = INK; g.fill();
        g.beginPath(); g.ellipse(x, y, r, r * .62, 0, 0, 7); g.fillStyle = '#fff'; g.fill();
        g.lineWidth = 3; g.strokeStyle = INK; g.stroke();
        if (n.gold) { // 앞지른 순간: 위쪽 화살표
          g.fillStyle = INK; g.beginPath();
          g.moveTo(x, y - r * .4); g.lineTo(x + r * .5, y + r * .12); g.lineTo(x + r * .2, y + r * .12);
          g.lineTo(x + r * .2, y + r * .4); g.lineTo(x - r * .2, y + r * .4); g.lineTo(x - r * .2, y + r * .12);
          g.lineTo(x - r * .5, y + r * .12); g.fill();
        }
        g.globalAlpha = 1;
      }
    }

    // 치는 자리
    g.fillStyle = INK; g.fillRect(0, line - 3, w, 6);
    const padY = line + 10, padH = h - padY - 10;
    for (const b of by) {
      const x = laneAt(chart, b, t) * col, lane = chart.orders ? Math.round(laneAt(chart, b, t)) : 0;
      const down = Math.max(0, 1 - (t - this.flash[lane]) / .14) * (this.flash[lane] ? 1 : 0);
      g.fillStyle = INK; g.fillRect(x + 4, padY + 4, col - 8, padH);
      g.fillStyle = down > 0 ? '#fff' : COLORS[b]; g.fillRect(x + 4, padY + 4 * down, col - 8, padH - 5);
      g.lineWidth = 3; g.strokeStyle = INK; g.strokeRect(x + 4, padY + 4 * down, col - 8, padH - 5);
      g.fillStyle = down > 0 ? INK : ON[b];
      this.label(song.brands[b].name, x + col / 2, padY + padH / 2, col - 18);
    }

    this.pops = this.pops.filter(p => t - p.t < .35 && t >= p.t);
    for (const p of this.pops) {
      const k = (t - p.t) / .35, x = (p.note.lane + .5) * col;
      g.globalAlpha = 1 - k; g.lineWidth = 6 * (1 - k) + 1; g.strokeStyle = '#fff';
      g.beginPath(); g.ellipse(x, line, col * (.3 + k * .45), col * (.2 + k * .3), 0, 0, 7); g.stroke();
      g.globalAlpha = 1;
    }
  }

  label(text, x, y, max) {
    const g = this.g;
    let size = 17;
    const set = () => { g.font = `700 ${size}px "IBM Plex Sans KR", sans-serif`; };
    set();
    const lines = g.measureText(text).width > max && text.length > 3
      ? (text.includes(' ') ? [text.slice(0, text.indexOf(' ')), text.slice(text.indexOf(' ') + 1)]
        : [text.slice(0, Math.ceil(text.length / 2)), text.slice(Math.ceil(text.length / 2))]) : [text];
    while (size > 12 && lines.some(l => g.measureText(l).width > max)) { size--; set(); }
    lines.forEach((l, i) => {
      while (l.length > 2 && g.measureText(l).width > max) l = l.slice(0, -2) + '…';
      g.fillText(l, x, y + (i - (lines.length - 1) / 2) * (size + 4));
    });
  }
}
