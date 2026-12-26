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
