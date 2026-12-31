// 순위 기록을 그리는 HTML·SVG 문자열. 게임 화면과 정적 페이지가 함께 쓴다.
import { orderOf } from './chart.js';
import { COLORS, esc } from './braid.js';
import { brief, plain, place } from './facts.js';

const INK = '#17141c';

/** 사실의 근거: AI별 언급 막대, 또는 두 이름의 8주 순위 맞대결. */
export function proof(fact) {
  if (fact.bars) {
    const top = Math.max(...fact.bars.map(b => b.n));
    return `<ol class="bars">${fact.bars.map(b => `<li${b.n ? '' : ' class="zero"'} style="--n:${(b.n / top).toFixed(3)}"><b>${b.n}</b><i></i><span>${esc(brief(b.ai))}</span></li>`).join('')}</ol>`;
  }
  if (fact.duel) {
    const [a, b] = fact.duel;
    return `<div class="duel">${[a, b].map((x, k) => `<span>${esc(x.name)}</span>${x.ranks.map((r, w) => `<b${r < [b, a][k].ranks[w] ? ' class="win"' : ''}>${r}</b>`).join('')}`).join('')}</div>`;
  }
  return '';
}

/** 화면 폭을 가로지르는 여덟 주의 줄. 게임의 줄을 눕힌 모양이다. */
export function ribbon(song) {
  const n = song.weeks.length, pos = song.weeks.map((_, w) => orderOf(song.brands, w)), X = w => (w / (n - 1)) * 1000;
  const edge = (i, add, back) => {
    const ws = [...Array(n).keys()]; if (back) ws.reverse();
    return ws.map((w, k) => {
      const y = pos[w][i] * 25 + add;
      if (!k) return `${back ? 'L' : 'M'}${X(w)} ${y}`;
      const p = ws[k - 1], m = (X(p) + X(w)) / 2;
      return `C${m} ${pos[p][i] * 25 + add} ${m} ${y} ${X(w)} ${y}`;
    }).join('');
  };
  return `<svg class="ribbon" viewBox="0 0 1000 100" preserveAspectRatio="none" aria-hidden="true">${song.brands.map((_, i) => `<path d="${edge(i, 0)}${edge(i, 25, true)}Z" fill="${COLORS[i]}" stroke="${INK}" stroke-width="3" vector-effect="non-scaling-stroke"/>`).join('')}</svg>`;
}

/** 이름 하나의 8주 순위를 오르내리는 한 줄로 그린다. 위로 갈수록 높은 순위. */
export function climb(ranks, color, labels) {
  const lo = Math.log(Math.min(...ranks)), hi = Math.log(Math.max(...ranks)), X = w => 32 + w * 52, Y = r => 46 + (hi > lo ? (Math.log(r) - lo) / (hi - lo) : .5) * 96;
  let d = `M${X(0)} ${Y(ranks[0])}`;
  for (let w = 1; w < ranks.length; w++) { const m = (X(w - 1) + X(w)) / 2; d += `C${m} ${Y(ranks[w - 1])} ${m} ${Y(ranks[w])} ${X(w)} ${Y(ranks[w])}`; }
  return `<svg class="climb" viewBox="0 0 428 200" role="img" aria-label="8주 순위 ${ranks.join(', ')}위"><path d="${d}" fill="none" stroke="${INK}" stroke-width="22" stroke-linecap="round" stroke-linejoin="round"/><path d="${d}" fill="none" stroke="${color}" stroke-width="15" stroke-linecap="round" stroke-linejoin="round"/>${ranks.map((r, w) => `<text x="${X(w)}" y="${Y(r) - 18}" class="num">${r}</text><text x="${X(w)}" y="193">${esc(labels[w])}</text>`).join('')}</svg>`;
}

/** 고른 질문의 답: 많이 나온 이름 셋. 순위표 1위가 여기 없으면 몇 등인지 아래에 붙인다. */
export function answers(song, q, kept) {
  const { names, trials } = q.said, row = (x, cls, mark) =>
    `<button type="button" data-id="${esc(x.id)}" aria-pressed="${x.id === kept}"${cls ? ` class="${cls}"` : ''} style="--n:${((x.n ?? 0) / trials).toFixed(3)}"><b>${mark}</b><span>${esc(plain(x.name))}</span>${song.first?.id === x.id ? '<em>순위표 1위</em>' : ''}</button>`;
  const top = names.slice(0, 3), f = song.first;
  let out = top.map(x => row(x, '', x.n)).join('');
  if (f && !top.some(x => x.id === f.id)) {
    const p = place(q, f.id), x = names.find(n => n.id === f.id);
    out += row(x ?? { ...f, n: 0 }, 'fell', x ? x.n : `5등 밖`).replace('<em>순위표 1위</em>', `<em>순위표 1위${p ? `, 여기서는 ${p}등` : ''}</em>`);
  }
  return out;
}

/** 이번 주 네 이름. 게임처럼 왼쪽일수록 순위가 높다. 누르면 다음 주에 볼 이름이 된다. */
export function lanes(song, watched) {
  const last = song.weeks.length - 1;
  return orderOf(song.brands, last).map((p, i) => [p, i]).sort((a, b) => a[0] - b[0]).map(([, i]) => {
    const b = song.brands[i], now = b.ranks[last], up = b.ranks[last - 1] - now, on = b.id === watched;
    return `<button type="button" data-i="${i}" aria-pressed="${on}" aria-label="${esc(b.name)} ${now}위, 지난주보다 ${up > 0 ? up + '계단 위' : up < 0 ? -up + '계단 아래' : '그대로'}. 다음 주에 볼 이름으로 고르기" style="--c:${COLORS[i]};--on:${i === 1 ? '#fff' : INK}"><b>${now}위<small>${up > 0 ? '▲' + up : up < 0 ? '▼' + -up : '–'}</small></b><span>${esc(b.name)}</span></button>`;
  }).join('');
}
