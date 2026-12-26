// 8주 동안 네 이름의 앞뒤 순서를 그린 SVG 문자열. 결과 화면과 정적 페이지가 함께 쓴다.
import { orderOf, overtakes } from './chart.js';

export const COLORS = ['#ff5130', '#2f5bff', '#ffc61a', '#12b5a0'];
const INK = '#17141c';
export const esc = s => String(s).replace(/[&<>"']/g, c => `&#${c.charCodeAt(0)};`);
/** 이름 페이지의 폴더 이름 */
export const file = slug => slug.replace(/[^\p{L}\p{N}-]+/gu, '-');
export const day = iso => { const [, m, d] = iso.split('-').map(Number); return `${m}월 ${d}일`; };

/** marks: 역전마다 잡았는지(true/false/null). 없으면 표시하지 않는다. */
export function braid(song, marks) {
  const W = 448, H = 330, pad = 14, n = song.weeks.length, step = (W - 122) / (n - 1), row = H / 4;
  const pos = song.weeks.map((_, w) => orderOf(song.brands, w)), y = (i, w) => (pos[w][i] + .5) * row;
  let out = '';
  song.brands.forEach((b, i) => {
    let d = `M${pad} ${y(i, 0)}`;
    for (let w = 1; w < n; w++) { const x0 = pad + (w - 1) * step, x1 = pad + w * step, m = (x0 + x1) / 2; d += `C${m} ${y(i, w - 1)} ${m} ${y(i, w)} ${x1} ${y(i, w)}`; }
    const name = b.name.length > 7 ? b.name.slice(0, 6) + '…' : b.name;
    out += `<path d="${d}" fill="none" stroke="${INK}" stroke-width="27" stroke-linecap="round"/><path d="${d}" fill="none" stroke="${COLORS[i]}" stroke-width="20" stroke-linecap="round"/><text x="${W - 92}" y="${y(i, n - 1) + 6}" font-size="17" font-weight="700" fill="${INK}">${esc(name)}</text>`;
  });
  if (marks) song.weeks.flatMap((_, w) => overtakes(song.brands, w)).forEach((f, k) => {
    const x = pad + (f.week - .5) * step, a = pos[f.week - 1], b = pos[f.week], cy = ((a[f.up] + b[f.up] + a[f.down] + b[f.down]) / 4 + .5) * row;
    const star = Array.from({ length: 10 }, (_, i) => { const q = -Math.PI / 2 + i * Math.PI / 5, r = i % 2 ? 7 : 15; return `${x + Math.cos(q) * r},${cy + Math.sin(q) * r}`; }).join(' ');
    out += marks[k] ? `<polygon points="${star}" fill="#ffe14d" stroke="${INK}" stroke-width="3" stroke-linejoin="round"/>` : `<circle cx="${x}" cy="${cy}" r="6" fill="#fff" stroke="${INK}" stroke-width="3"/>`;
  });
  return `<svg viewBox="0 0 ${W} ${H}" role="img" aria-label="${esc(song.brands.map(b => b.name).join(', '))}의 8주 순서">${out}</svg>`;
}
