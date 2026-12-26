// 순위 데이터 → 악보. 화면·소리와 분리된 순수 함수만 둔다. (test/chart.test.mjs)
export const BPM = 116;
export const BEAT = 60 / BPM;
export const BAR = BEAT * 4;
const WEEK = BAR * 2;            // 한 주 = 두 마디
const LEAD = BAR;                // 시작 전 한 마디

/** 그 주에 네 브랜드가 서는 자리. 왼쪽(0)일수록 순위가 높다. */
export function orderOf(brands, week) {
  const idx = brands.map((_, i) => i).sort((a, b) => brands[a].ranks[week] - brands[b].ranks[week]);
  const pos = [];
  idx.forEach((b, p) => { pos[b] = p; });
  return pos;
}

/** 지난주와 이번 주 사이에 누가 누구를 앞질렀나. */
export function overtakes(brands, week) {
  if (week === 0) return [];
  const out = [];
  brands.forEach((x, a) => brands.forEach((y, b) => {
    if (x.ranks[week - 1] > y.ranks[week - 1] && x.ranks[week] < y.ranks[week]) out.push({ week, up: a, down: b });
  }));
  return out;
}

// 뒤로 갈수록 어려워진다: 한 주에 나오는 타일 수, AI 한 마디에 나오는 타일 수, 떨어지는 속도(화면 높이/초)
export const LEVELS = {
  easy: { week: [4, 5, 6, 7, 8, 10, 11, 13], ai: [5, 5, 6, 6, 7, 7], speed: [.3, .54] },
  full: { week: [7, 9, 11, 12, 14, 16, 18, 20], ai: [7, 7, 8, 8, 9, 10], speed: [.36, .7] },
};
export const STAR_EVERY = 5;   // 보통 타일 다섯 개마다 하나가 별 타일

/** 타일 total개를 비중(weights)대로 나눠, 서로 섞인 순서로 돌려준다. */
export function deal(weights, total) {
  const sum = weights.reduce((a, b) => a + b, 0), owed = weights.map(() => 0), out = [];
  if (sum <= 0) return out;
  for (let i = 0; i < total; i++) {
    weights.forEach((w, b) => { owed[b] += w / sum; });
    const b = owed.indexOf(Math.max(...owed));
    owed[b] -= 1; out.push(b);
  }
  return out;
}

/** 순서대로 받은 타일을 칸에 놓는다. 적으면 띄엄띄엄, 칸보다 많으면 두 개를 함께 놓는다. */
function place(seq, slots) {
  const wide = slots.filter((_, i) => i % 2 === 0);
  const base = seq.length <= wide.length ? wide : slots;
  const first = Math.min(seq.length, base.length);
  const at = seq.slice(0, first).map((b, i) => ({ b, s: base[Math.floor((i * base.length) / first)] }));
  seq.slice(first).forEach((b, i) => {
    for (let k = 0; k < slots.length; k++) {
      const s = slots[(i * 2 + 1 + k) % slots.length], here = at.filter(x => x.s === s);
      if (here.length < 2 && here.every(x => x.b !== b)) { at.push({ b, s }); return; }
    }
  });
  return at;
}

/**
 * @param song  data/songs.json의 한 곡
 * @param level 'easy' | 'full'
 */
export function buildChart(song, level = 'easy') {
  const { brands, ais } = song, rule = LEVELS[level];
  const weeks = brands[0].ranks.length, eighth = BEAT / 2;
  const orders = brands[0].ranks.map((_, w) => orderOf(brands, w));
  const notes = [], flips = [], sections = [];

  for (let w = 0; w < weeks; w++) {
    const t0 = LEAD + w * WEEK;
    sections.push({ t: t0, kind: 'week', week: w });
    const moved = overtakes(brands, w);
    moved.forEach(f => flips.push({ ...f, t: t0 }));
    // 첫 박: 이번 주에 누군가를 앞지른 브랜드의 화살표 타일
    [...new Set(moved.map(f => f.up))].slice(0, 2).forEach(b =>
      notes.push({ t: t0, brand: b, lane: orders[w][b], week: w, gold: true }));
    // 점수가 높은 브랜드일수록 타일을 많이 받는다. 마지막 한 박은 자리를 바꾸는 시간이라 비운다.
    const slots = Array.from({ length: 12 }, (_, i) => i + 2);
    place(deal(brands.map(b => b.scores[w]), rule.week[Math.min(w, 7)]), slots).forEach(({ b, s }) =>
      notes.push({ t: t0 + s * eighth, brand: b, lane: orders[w][b], week: w }));
  }

  // 마지막: AI 한 곳이 한 마디씩, 많이 언급한 브랜드를 많이 친다.
  const last = orders[weeks - 1], tail = LEAD + weeks * WEEK;
  ais.forEach((ai, a) => {
    const t0 = tail + a * BAR;
    sections.push({ t: t0, kind: 'ai', ai: a });
    place(deal(ai.cells.map(c => (c.trials ? c.mentions / c.trials : 0)), rule.ai[Math.min(a, 5)]), [0, 1, 2, 3, 4, 5, 6])
      .forEach(({ b, s }) => notes.push({ t: t0 + s * eighth, brand: b, lane: last[b], week: weeks - 1, ai: a }));
  });

  notes.sort((x, y) => x.t - y.t || x.lane - y.lane);
  notes.filter(n => !n.gold).forEach((n, i) => { if (i % STAR_EVERY === STAR_EVERY - 1) n.star = true; });
  return { notes, flips, sections, orders, weekLen: WEEK, lead: LEAD, tail, end: tail + ais.length * BAR, weeks, speed: rule.speed };
}

/** 시각 t까지 악보가 흘러내린 거리(화면 높이 단위). 속도가 일정하게 빨라진다. */
export function travel(chart, t) {
  const [v0, v1] = chart.speed, k = (v1 - v0) / chart.end;
  return v0 * t + k * t * t / 2;
}
/** travel의 역함수. */
export function timeAt(chart, d) {
  const [v0, v1] = chart.speed, k = (v1 - v0) / chart.end;
  return (-v0 + Math.sqrt(Math.max(0, v0 * v0 + 2 * k * d))) / k;
}

/** 시각 t에 브랜드 b의 줄이 어디 있나(0~3, 소수 가능). 주가 바뀌기 직전 한 박 동안 미끄러진다. */
export function laneAt(chart, b, t) {
  const w = Math.max(0, Math.min(chart.weeks - 1, Math.floor((t - chart.lead) / chart.weekLen)));
  const now = chart.orders[w][b];
  if (w >= chart.weeks - 1) return now;
  const next = chart.lead + (w + 1) * chart.weekLen;
  const p = (t - (next - BEAT)) / BEAT;
  if (p <= 0) return now;
  const e = p >= 1 ? 1 : p * p * (3 - 2 * p);
  return now + (chart.orders[w + 1][b] - now) * e;
}

export const WINDOW = { perfect: 0.06, good: 0.125 };

/** 탭 하나를 가장 가까운 타일에 맞춘다. lane이 null이면 줄을 가리지 않는다(보너스 타임). */
export function judge(notes, lane, t) {
  let best = null;
  for (const n of notes) {
    if (n.t - t > WINDOW.good) break;
    if (n.hit !== undefined || (lane !== null && n.lane !== lane)) continue;
    const d = Math.abs(n.t - t);
    if (d <= WINDOW.good && (!best || d < Math.abs(best.t - t))) best = n;
  }
  if (!best) return null;
  best.hit = Math.abs(best.t - t) <= WINDOW.perfect ? 'perfect' : 'good';
  return best;
}

/** 정확도와 역전 순간. 보너스 타임에 지나간 타일('free')은 세지 않는다. */
export function tally(chart) {
  const count = { perfect: 0, good: 0, miss: 0 };
  chart.notes.forEach(n => { if (n.hit !== 'free') count[n.hit ?? 'miss']++; });
  const all = count.perfect + count.good + count.miss;
  const flips = chart.flips.map(f => {
    const g = chart.notes.find(n => n.gold && n.week === f.week && n.brand === f.up);
    return { ...f, caught: g && g.hit !== 'free' ? g.hit === 'perfect' || g.hit === 'good' : null };
  });
  return { rate: all ? Math.round(((count.perfect + count.good * .6) / all) * 100) : 0, count, flips };
}

/** AI마다 언급률 차이가 가장 큰 브랜드. */
export function mostSplit(song) {
  let best = null;
  song.brands.forEach((brand, b) => {
    const r = song.ais.map(ai => ({ name: ai.name, ...ai.cells[b] })).filter(c => c.trials > 0);
    if (r.length < 2) return;
    r.sort((x, y) => y.mentions / y.trials - x.mentions / x.trials);
    const hi = r[0], lo = r[r.length - 1];
    const gap = hi.mentions / hi.trials - lo.mentions / lo.trials;
    if (!best || gap > best.gap) best = { brand: brand.name, hi, lo, gap };
  });
  return best;
}

export function josa(word, withFinal, without) {
  const c = word.charCodeAt(word.length - 1);
  if (c >= 0xac00 && c <= 0xd7a3) return word + ((c - 0xac00) % 28 ? withFinal : without);
  if (/[0-9]$/.test(word)) return word + ('013678'.includes(word.at(-1)) ? withFinal : without);
  return word + (/[lmnr]$/i.test(word) ? withFinal : without);
}
