// API 응답에서 곡으로 쓸 네 브랜드를 고른다. 값은 고치지 않고 그대로 옮긴다.
export function pickSong(history, matrix, top = 10) {
  const weeks = history.weeks;
  const at = new Map(history.points.map(p => [p.entity_id + '|' + p.week_start, p]));
  const pool = history.entities
    .filter(e => e.current_rank && e.current_rank <= top)
    .map(e => ({ ...e, pts: weeks.map(w => at.get(e.id + '|' + w.week_start)) }))
    .filter(e => e.pts.every(p => p && p.rank));
  if (weeks.length < 8 || pool.length < 4) return null;

  const flips = (a, b) => weeks.reduce((n, _, w) => n + (w > 0 && (a.pts[w - 1].rank - b.pts[w - 1].rank) * (a.pts[w].rank - b.pts[w].rank) < 0 ? 1 : 0), 0);
  let best = null;
  for (let a = 0; a < pool.length; a++) for (let b = a + 1; b < pool.length; b++)
    for (let c = b + 1; c < pool.length; c++) for (let d = c + 1; d < pool.length; d++) {
      const four = [pool[a], pool[b], pool[c], pool[d]];
      let n = 0;
      for (let i = 0; i < 4; i++) for (let j = i + 1; j < 4; j++) n += flips(four[i], four[j]);
      const sum = four.reduce((s, e) => s + e.current_rank, 0);
      if (!best || n > best.n || (n === best.n && sum < best.sum)) best = { four, n, sum };
    }
  if (best.n < 2) return null;

  const song = {
    key: history.category.key, name: history.category.name_ko,
    url: 'https://www.genrank.com/ko-kr/c/' + history.category.key,
    flips: best.n, weeks,
    brands: best.four.map(e => ({ id: e.id, slug: e.slug, name: e.name, ranks: e.pts.map(p => p.rank), scores: e.pts.map(p => p.score) })),
  };
  if (matrix) {
    const row = new Map(matrix.rows.map(r => [r.id, r]));
    song.window = matrix.window;
    song.ais = matrix.surfaces.map(s => ({
      id: s.model_id, name: s.name,
      cells: best.four.map(e => {
        const c = row.get(e.id)?.cells.find(x => x.model_id === s.model_id);
        return { trials: c?.trials ?? 0, mentions: c?.mentions ?? 0 };
      }),
    }));
  }
  return song;
}
