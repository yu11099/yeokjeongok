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

/** 칸(slots)에 n개를 고르게 놓는다. 이미 찬 칸이면 다음 빈 칸으로 민다. */
function spread(n, slots, taken, offset) {
  const got = [];
  for (let k = 0; k < n; k++) {
    let i = Math.round(offset + (k * slots.length) / n) % slots.length;
    for (let tries = 0; tries < slots.length && taken.has(slots[i]); tries++) i = (i + 1) % slots.length;
    if (taken.has(slots[i])) break;
    taken.add(slots[i]);
    got.push(slots[i]);
  }
  return got;
}

/**
 * @param song  data/songs.json의 한 곡
 * @param level 'easy' | 'full'
 */
export function buildChart(song, level = 'easy') {
  const { brands, ais } = song;
  const weeks = brands[0].ranks.length;
  const full = level === 'full';
  const eighth = BEAT / 2;
  const orders = brands[0].ranks.map((_, w) => orderOf(brands, w));
  const notes = [];
  const flips = [];
  const sections = [];

  for (let w = 0; w < weeks; w++) {
    const t0 = LEAD + w * WEEK;
    sections.push({ t: t0, kind: 'week', week: w });
    const taken = new Set();
    const moved = overtakes(brands, w);
    moved.forEach(f => flips.push({ ...f, t: t0 }));

    // 첫 박: 이번 주에 누군가를 앞지른 브랜드의 금색 음
    [...new Set(moved.map(f => f.up))].slice(0, 2).forEach(b => {
      notes.push({ t: t0, brand: b, lane: orders[w][b], week: w, gold: true });
      taken.add(0);
    });

    // 점수가 높을수록 음이 많다. 마지막 한 박(14·15)은 자리를 바꾸는 시간이라 비운다.
    const top = Math.max(...brands.map(b => b.scores[w]));
    const slots = [];
    for (let s = 2; s < 14; s += full ? 1 : 2) slots.push(s);
    const byRank = brands.map((_, i) => i).sort((a, b) => orders[w][a] - orders[w][b]);
    byRank.forEach((b, i) => {
      const ratio = top > 0 ? brands[b].scores[w] / top : 0;
      const n = 1 + Math.round(ratio * (full ? 2 : 1));
      spread(n, slots, taken, i + w).forEach(s =>
        notes.push({ t: t0 + s * eighth, brand: b, lane: orders[w][b], week: w }));
    });
  }

  // 마지막 여섯 마디: AI 한 곳이 한 마디씩, 많이 언급한 브랜드를 많이 친다.
  const last = orders[weeks - 1];
  const tail = LEAD + weeks * WEEK;
  ais.forEach((ai, a) => {
    const t0 = tail + a * BAR;
    sections.push({ t: t0, kind: 'ai', ai: a });
    const taken = new Set();
    const slots = full ? [0, 1, 2, 3, 4, 5, 6] : [0, 2, 4, 6];
    ai.cells
      .map((c, b) => ({ b, rate: c.trials ? c.mentions / c.trials : 0 }))
      .sort((x, y) => y.rate - x.rate)
      .forEach(({ b, rate }, i) =>
        spread(Math.round(rate * (full ? 4 : 2.6)), slots, taken, i).forEach(s =>
          notes.push({ t: t0 + s * eighth, brand: b, lane: last[b], week: weeks - 1, ai: a })));
  });

  notes.sort((x, y) => x.t - y.t || x.lane - y.lane);
  return { notes, flips, sections, orders, weekLen: WEEK, lead: LEAD, tail, end: tail + ais.length * BAR, weeks };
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

/** 탭 하나를 가장 가까운 음에 맞춘다. 맞은 음이 없으면 null. */
export function judge(notes, lane, t) {
  let best = null;
  for (const n of notes) {
    if (n.hit !== undefined || n.lane !== lane) continue;
    const d = Math.abs(n.t - t);
    if (n.t - t > WINDOW.good) break;
    if (d <= WINDOW.good && (!best || d < Math.abs(best.t - t))) best = n;
  }
  if (!best) return null;
  best.hit = Math.abs(best.t - t) <= WINDOW.perfect ? 'perfect' : 'good';
  return best;
}

const VALUE = { perfect: 1, good: 0.6, miss: 0 };
export function tally(chart) {
  let got = 0, all = 0;
  const count = { perfect: 0, good: 0, miss: 0 };
  for (const n of chart.notes) {
    const w = n.gold ? 3 : 1;
    all += w;
    got += w * (VALUE[n.hit] ?? 0);
    count[n.hit ?? 'miss']++;
  }
  const flips = chart.flips.map(f => {
    const g = chart.notes.find(n => n.gold && n.week === f.week && n.brand === f.up);
    return { ...f, caught: g ? g.hit === 'perfect' || g.hit === 'good' : null };
  });
  return { score: all ? Math.round((got / all) * 100) : 0, count, flips };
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
