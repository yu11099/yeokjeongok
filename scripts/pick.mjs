// API 응답에서 곡으로 쓸 네 브랜드를 고른다. 값은 고치지 않고 그대로 옮긴다.
const HEAD = 'k k n t t l m p p s s - j j c k t p h'.split(' ');
const TAIL = '- k k k n n n t l k m p l l p l m p p s s - j c k t p h'.split(' ');
/** 한글과 영문을 같은 자음 뼈대로 바꾼다. 포카칩 → pkcp, Pocachip → pkcp */
export function bones(word) {
  let out = '';
  for (const ch of word.toLowerCase().replace(/ch/g, '1')) {
    const c = ch.charCodeAt(0) - 0xac00;
    if (c >= 0 && c < 11172) out += HEAD[Math.floor(c / 588)] + TAIL[c % 28];
    else out += { b: 'p', c: 'k', d: 't', f: 'p', g: 'k', q: 'k', r: 'l', v: 'p', x: 'ks', z: 'j', 1: 'c' }[ch] ?? (/[jklmnpst]/.test(ch) ? ch : '');
  }
  return out.replace(/-/g, '');
}
/** 같은 상품을 가리키는 것으로 보이는 이름인가. */
export function alike(a, b) {
  const flat = s => s.toLowerCase().replace(/[^a-z0-9가-힣]/g, ''), x = flat(a), y = flat(b);
  if (x.includes(y) || y.includes(x)) return true;
  const parts = s => [s, ...s.split(/\s+/)].map(bones).filter(k => k.length >= 4), q = parts(b);
  return parts(a).some(k => q.includes(k));
}

/** skip: 곡에서 뺄 이름(상품이 아닌 유통사, 회사, 원두 등). 순위 값은 바꾸지 않는다. */
export function pickSong(history, matrix, { top = 10, skip = [] } = {}) {
  const weeks = history.weeks;
  const at = new Map(history.points.map(p => [p.entity_id + '|' + p.week_start, p]));
  const pool = history.entities
    .filter(e => e.current_rank && e.current_rank <= top && !skip.includes(e.name))
    .map(e => ({ ...e, pts: weeks.map(w => at.get(e.id + '|' + w.week_start)) }))
    .filter(e => e.pts.every(p => p && p.rank));
  if (weeks.length < 8 || pool.length < 4) return null;

  const flips = (a, b) => weeks.reduce((n, _, w) => n + (w > 0 && (a.pts[w - 1].rank - b.pts[w - 1].rank) * (a.pts[w].rank - b.pts[w].rank) < 0 ? 1 : 0), 0);
  let best = null;
  for (let a = 0; a < pool.length; a++) for (let b = a + 1; b < pool.length; b++)
    for (let c = b + 1; c < pool.length; c++) for (let d = c + 1; d < pool.length; d++) {
      const four = [pool[a], pool[b], pool[c], pool[d]];
      if (four.some((x, i) => four.some((y, j) => j > i && alike(x.name, y.name)))) continue;
      let n = 0;
      for (let i = 0; i < 4; i++) for (let j = i + 1; j < 4; j++) n += flips(four[i], four[j]);
      const sum = four.reduce((s, e) => s + e.current_rank, 0);
      if (!best || n > best.n || (n === best.n && sum < best.sum)) best = { four, n, sum };
    }
  if (!best || best.n < 2) return null;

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

/** 한 질문의 최근 4주 답변에서 이름마다 나온 횟수. trials: AI들이 답한 수, ais: 이름을 말한 AI 수 */
export function tellSaid(result, top = 5) {
  const cells = result.cells_4w.cells, name = new Map(result.entities.map(e => [e.id, e])), sum = new Map(), asked = new Map();
  for (const c of cells) {
    asked.set(c.model_id, Math.max(asked.get(c.model_id) ?? 0, c.trials));
    if (!c.entity_id || !c.mentions) continue;
    const x = sum.get(c.entity_id) ?? { n: 0, ais: 0 };
    x.n += c.mentions; x.ais++; sum.set(c.entity_id, x);
  }
  const names = [...sum].filter(([id]) => name.has(id)).sort((a, b) => b[1].n - a[1].n || b[1].ais - a[1].ais)
    .slice(0, top).map(([id, x]) => ({ id, slug: name.get(id).slug, name: name.get(id).name, ...x }));
  return { trials: [...asked.values()].reduce((a, b) => a + b, 0), ais: asked.size, names };
}
