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

/** 괄호 속 다른 표기를 뺀 이름, 화면에 짧게 적는 AI 이름, 주격 조사 */
export const plain = name => name.replace(/\s*\(.*?\)/g, '');
export const brief = ai => ai.startsWith('GPT') ? 'GPT' : ai.startsWith('Claude') ? 'Claude' : ai.startsWith('Gemini') ? 'Gemini'
  : ai === 'Google AI Overviews' ? '구글' : ai === 'Naver AI Briefing' ? '네이버 브리핑' : ai === 'Naver AI Tab' ? '네이버 탭' : ai;
/** 이름 뒤에 이나 가를 붙인다. */
export const who = w => { const c = w.charCodeAt(w.length - 1) - 0xac00; return w + (c >= 0 && c < 11172 && c % 28 ? '이' : '가'); };
const bars = (wide, row) => wide.ais.map((a, i) => ({ ai: a.name, n: row.mentions[i], trials: a.trials }));

/** 1위인데 어떤 AI에서는 한 번도 안 나온 이름. */
export function blind(wide) {
  const row = wide.rows.find(r => r.rank === 1);
  if (!row) return null;
  const miss = wide.ais.map((a, i) => ({ ...a, n: row.mentions[i] })).filter(a => a.n === 0 && a.trials >= 20);
  return miss.length === 1 ? { row, miss: miss[0] } : null;
}
/** 한 AI가 가장 많이 말했는데 다른 AI에서는 0번인 이름. */
export function clash(wide) {
  let best = null;
  wide.ais.forEach((a, i) => {
    const [x, y] = [...wide.rows].sort((p, q) => q.mentions[i] - p.mentions[i]);
    if (!y || a.trials < 20 || x.mentions[i] < 5 || x.mentions[i] === y.mentions[i]) return;
    const zeros = wide.ais.filter((b, k) => x.mentions[k] === 0 && b.trials >= 20), share = x.mentions[i] / a.trials;
    if (zeros.length && (!best || share > best.share)) best = { row: x, top: a, zero: zeros[0], zeros: zeros.length, share };
  });
  return best;
}
/** 순위표 1위가 질문 하나하나에서는 몇 등이었나. place: 등수(5등 밖이면 null), 같은 횟수는 같은 등수 */
export function champion(song) {
  const first = song.first, asks = (song.questions ?? []).filter(q => q.said?.names.length);
  if (!first || !asks.length) return null;
  const places = asks.map(q => place(q, first.id));
  return { first, of: asks.length, inside: places.filter(Boolean).length, wins: places.filter(p => p === 1).length };
}
export function place(q, id) {
  const x = q.said.names.find(n => n.id === id);
  return x ? 1 + q.said.names.filter(n => n.n > x.n).length : null;
}
/** 사람이 골라 둔 상식(scripts/pairs.json)과 순위가 거꾸로인 두 이름. 거꾸로일 때만 나온다. */
export function upset(song, wide, pairs) {
  for (const p of pairs) {
    const find = n => song.brands.find(b => b.name === n), a = find(p.up), b = find(p.down);
    if (a && b) {
      const wins = a.ranks.filter((r, w) => r < b.ranks[w]).length;
      if (a.ranks.at(-1) < b.ranks.at(-1)) return { title: p.title, a, b, wins };
    }
  }
  return null;
}

/**
 * 곡마다 의외인 순서로 늘어놓은 사실. 맨 앞 하나가 결과 화면에 나온다.
 * 순위표 1위와 질문별 1등이 다르다는 사실은 근거를 질문 목록이 보여 주므로 그림이 없다.
 * { title, proof, value, bars? | duel?, zero?, name?, slug? }  bars: AI별 언급 수, duel: 두 이름의 8주 순위
 */
export function surprise(song, wide, pairs = []) {
  const list = [], r = rivals(song), u = upset(song, wide, pairs), k = champion(song);
  if (k && k.of > 2 && k.wins < k.of) {
    const who1 = `1위 ${plain(k.first.name)}`;
    list.push({
      value: .97, name: k.first.name, slug: k.first.slug,
      title: !k.inside ? `${who1}, 질문 ${k.of}개 모두 5등 밖` : !k.wins ? `${who1}, 1등인 질문은 없다` : k.inside === 1 ? `${who1}, 질문 하나에서만 5등 안` : `${who1}, 1등인 질문은 ${k.of}개 중 ${k.wins}개`,
      proof: `질문별 1등은 ${[...new Set(song.questions.filter(q => q.said?.names.length).map(q => plain(q.said.names[0].name)))].join(', ')}. 최근 4주`,
    });
  }
  if (u) list.push({ value: 1, title: u.title, proof: `8주 중 ${u.wins}주 앞섰다. 이번 주 ${u.a.ranks.at(-1)}위와 ${u.b.ranks.at(-1)}위`, duel: [u.a, u.b].map(b => ({ name: b.name, ranks: b.ranks })) });
  if (r) list.push({ value: .3 + r.n * .03, title: `${r.a.name} ⇄ ${r.b.name}, 8주 동안 ${r.n}번 자리바꿈`, proof: `${r.a.ranks.join(' ')}위 / ${r.b.ranks.join(' ')}위` });
  if (wide) {
    const l = loner(wide), a = agreed(wide), s = survivors(wide), b = blind(wide), c = clash(wide), others = wide.ais.length - 1;
    const of = row => ({ bars: bars(wide, row), name: row.name, slug: row.slug });
    if (b) list.push({ value: .95, title: `1위 ${plain(b.row.name)}, ${brief(b.miss.name)}에서는 0번`, proof: `AI마다 답변 ${b.miss.trials}개 중 이 이름이 나온 횟수. 최근 4주`, zero: b.miss.name, ...of(b.row) });
    if (c) list.push({ value: .6 + c.share * .5, title: `${who(brief(c.top.name))} 가장 많이 말한 이름, ${c.zeros > 1 ? c.zeros + '곳' : brief(c.zero.name)}에서는 0번`, proof: `${c.row.name}. AI마다 답변 ${c.top.trials}개, 최근 4주`, zero: c.zero.name, ...of(c.row) });
    if (l) list.push({
      value: (l.rest === 0 ? .55 : .4) + l.gap * .4,
      title: l.rest === 0 ? `AI ${wide.ais.length}곳 중 ${brief(l.top.ai)}만 말한 이름, ${l.row.name}` : `${l.row.name}, 거의 ${brief(l.top.ai)}만 말했다`,
      proof: `${l.top.ai} ${l.top.trials}번 중 ${l.top.n}번, 나머지 ${others}곳 ${l.restTrials}번 중 ${l.rest}번. 최근 4주`, ...of(l.row),
    });
    if (a.of >= 30) list.push({
      value: .6 - a.names.length * .05,
      title: `AI ${wide.ais.length}곳이 모두 말한 이름은 ${a.of}개 중 ${a.names.length ? a.names.length + '개뿐' : '하나도 없다'}`,
      proof: a.names.length ? `${a.names.slice(0, 4).map(n => n.name).join(', ')}. 최근 4주` : '최근 4주',
    });
    if (s.of === 10) list.push({ value: .8 - s.stay * .05, title: `8주 전 상위 10개 중 ${s.of - s.stay}개가 밀려났다`, proof: `그대로 남은 이름 ${s.stay}개` });
  }
  return list.sort((x, y) => y.value - x.value);
}
