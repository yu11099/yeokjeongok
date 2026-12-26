// 순위표 한 장으로는 안 보이는 사실을 8주 기록에서 찾는다. 화면과 정적 페이지가 함께 쓴다. (test/facts.test.mjs)

/** 앞뒤가 가장 많이 바뀐 두 이름. */
export function rivals(song) {
  let best = null;
  song.brands.forEach((x, a) => song.brands.slice(a + 1).forEach(y => {
    let n = 0;
    for (let w = 1; w < x.ranks.length; w++) if ((x.ranks[w - 1] - y.ranks[w - 1]) * (x.ranks[w] - y.ranks[w]) < 0) n++;
    const close = x.ranks.reduce((s, r, w) => s + Math.abs(r - y.ranks[w]), 0);
    if (n && (!best || n > best.n || (n === best.n && close < best.close))) best = { a: x, b: y, n, close };
  }));
  return best;
}
/** 순위가 오르내린 폭이 가장 작은 이름. */
export function steady(song) {
  return song.brands.map(b => ({ brand: b, hi: Math.min(...b.ranks), lo: Math.max(...b.ranks) }))
    .sort((x, y) => (x.lo - x.hi) - (y.lo - y.hi) || x.lo - y.lo)[0];
}
/** 한 주 만에 가장 많이 오른 이름. */
export function leap(song) {
  let best = null;
  song.brands.forEach(b => b.ranks.forEach((r, w) => {
    const up = w ? b.ranks[w - 1] - r : 0;
    if (up > 0 && (!best || up > best.up)) best = { brand: b, up, from: b.ranks[w - 1], to: r, week: song.weeks[w].week_start };
  }));
  return best;
}
/** AI마다 언급 비율 차이가 가장 큰 이름. 최근 4주. */
export function split(song) {
  let best = null;
  song.brands.forEach((brand, i) => {
    const c = song.ais.map(ai => ({ name: ai.name, ...ai.cells[i] })).filter(x => x.trials >= 8)
      .sort((x, y) => y.mentions / y.trials - x.mentions / x.trials);
    if (c.length < 2) return;
    const hi = c[0], lo = c.at(-1), gap = hi.mentions / hi.trials - lo.mentions / lo.trials;
    if (gap > 0 && (!best || gap > best.gap)) best = { brand, hi, lo, gap };
  });
  return best;
}

// ── 상위 50개 이름까지 넓혀 본 사실 (data/wide.json, 빌드할 때만 쓴다) ──

/** 한 AI만 유독 많이 말한 이름. */
export function loner(wide) {
  let best = null;
  for (const r of wide.rows) {
    const m = r.mentions.map((n, i) => ({ n, ai: wide.ais[i].name, trials: wide.ais[i].trials })).filter(x => x.trials >= 8).sort((a, b) => b.n / b.trials - a.n / a.trials);
    if (m.length < 3 || m[0].n < 4) continue;
    const gap = m[0].n / m[0].trials - m[1].n / m[1].trials;
    if (!best || gap > best.gap) best = { row: r, top: m[0], next: m[1], rest: m.slice(1).reduce((s, x) => s + x.n, 0), restTrials: m.slice(1).reduce((s, x) => s + x.trials, 0), gap };
  }
  return best;
}
/** 모든 AI가 한 번이라도 말한 이름들. */
export const agreed = wide => ({ names: wide.rows.filter(r => r.mentions.every(n => n > 0)), of: wide.rows.length });
/** 8주 전 상위 10개 가운데 지금도 상위 10개인 이름 수. */
export const survivors = wide => ({ stay: wide.first.filter(id => wide.last.includes(id)).length, of: wide.first.length });

/** 곡마다 가장 의외인 사실 하나. { title, proof, value } */
export function surprise(song, wide) {
  const list = [], r = rivals(song);
  if (r) list.push({ value: .3 + r.n * .03, title: `${r.a.name} ⇄ ${r.b.name}, 8주 동안 ${r.n}번 자리바꿈`, proof: `${r.a.ranks.join(' ')}위 / ${r.b.ranks.join(' ')}위` });
  if (wide) {
    const l = loner(wide), a = agreed(wide), s = survivors(wide), others = wide.ais.length - 1;
    if (l) list.push({
      value: (l.rest === 0 ? .9 : .5) + l.gap * .4,
      title: l.rest === 0 ? `AI ${wide.ais.length}곳 중 ${l.top.ai}만 말한 이름, ${l.row.name}` : `${l.row.name}, 거의 ${l.top.ai}만 말했다`,
      proof: `${l.top.ai} ${l.top.trials}번 중 ${l.top.n}번, 나머지 ${others}곳 ${l.restTrials}번 중 ${l.rest}번. 최근 4주`,
    });
    if (a.of >= 30) list.push({
      value: 1.05 - a.names.length * .08,
      title: `AI ${wide.ais.length}곳이 모두 말한 이름은 ${a.of}개 중 ${a.names.length ? a.names.length + '개뿐' : '하나도 없다'}`,
      proof: a.names.length ? `${a.names.slice(0, 4).map(n => n.name).join(', ')}. 최근 4주` : '최근 4주',
    });
    if (s.of === 10) list.push({ value: 1 - s.stay * .06, title: `8주 전 상위 10개 중 ${s.of - s.stay}개가 밀려났다`, proof: `그대로 남은 이름 ${s.stay}개` });
  }
  return list.sort((x, y) => y.value - x.value);
}
