// 순위 데이터 → 악보. 화면·소리와 분리된 순수 함수만 둔다. (test/chart.test.mjs)
import { TUNES, read, cast, chord, pitch } from './tunes.js';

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

// 다섯 단계로 어려워진다: 1~2주, 3~4주, 5~6주, 7~8주, AI 마디.
// week: 한 주에 치는 수, ai: AI 한 마디에 치는 수, gap: 타일 사이의 가장 짧은 간격(초), speed: 떨어지는 속도(화면 높이/초)
// on·off·six: 정박, 엇박, 16분 자리에 주는 덤(-1이면 쓰지 않는다), two: 두 손으로 치는 타일의 몫
export const LEVELS = {
  easy: { week: [5, 7, 9, 12], ai: 6, gap: .2, on: .7, off: .2, six: -1, two: 0, speed: [.34, .42, .5, .58, .66] },
  full: { week: [9, 13, 17, 21], ai: 10, gap: .09, on: .5, off: .3, six: -.1, two: .2, speed: [.42, .52, .62, .72, .82] },
};
export const STAR_EVERY = 7;   // 보통 타일 일곱 개마다 하나가 별 타일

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

/**
 * 음원의 박자표에서 칠 자리를 고른다. 킥과 박수와 멜로디가 센 칸이 먼저고, 정박을 조금 더 쳐준다.
 * 같은 단계 안에서는 두 마디 무늬를 되풀이해서 몸이 박자를 기억하게 한다.
 * @param cells  이 구간의 칸들(t 포함)
 * @param again  같은 단계의 다른 구간들. 칸 순서가 같다.
 */
function choose(cells, again, total, rule, taken = []) {
  const force = c => Math.max(c.kick * .9, c.snap, c.tune * .85) + .25 * (c.kick + c.snap + c.tune) / 3;
  const beat = c => (c.step % 4 === 0 ? rule.on : c.step % 2 === 0 ? rule.off : rule.six);
  const rated = cells.map((c, i) => ({ ...c, w: .65 * again.reduce((a, r) => a + force(r[i]), 0) / again.length + .35 * force(c) + beat(c) }))
    .filter(c => beat(c) > -1 && !c.rest).sort((a, b) => b.w - a.w || a.t - b.t);
  const out = [];
  for (const c of rated) {
    if (out.length >= Math.ceil(total * (1 - rule.two))) break;
    if ([...taken, ...out].every(o => Math.abs(o.t - c.t) >= rule.gap - 1e-6)) out.push(c);
  }
  // 어려움: 남은 수만큼 박수 자리를 두 손으로 친다.
  for (const c of [...out].sort((a, b) => b.snap - a.snap || a.t - b.t)) {
    if (out.length >= total) break;
    if (c.step % 4 === 0) out.push({ ...c, high: c.high - 5, two: true });   // 아래 음을 함께 낸다
  }
  return out.map(c => ({ t: c.t, high: c.high, two: c.two, sound: c.snap >= c.kick && c.snap >= .45 ? 'snap' : c.kick >= .45 ? 'kick' : 'tick' })).sort((a, b) => a.t - b.t);
}

/**
 * 고른 음을 브랜드에 나눈다. 몇 개씩 받을지는 비중이, 누가 어느 음을 받을지는 음 높이가 정한다.
 * 왼쪽 줄(높은 순위)일수록 높은 음을 받아서, 음악이 오르내리는 대로 손이 움직인다.
 */
function share(picked, weights, order, taken) {
  const count = [0, 0, 0, 0];
  deal(weights, picked.length).forEach(b => { count[order[b]]++; });
  const lanes = count.flatMap((n, lane) => Array(n).fill(lane));
  [...picked].sort((a, b) => b.high - a.high || a.t - b.t).forEach((n, i) => { n.lane = lanes[i]; });
  // 같은 줄에 너무 붙은 음은 음 높이가 가장 가까운 다른 음과 줄을 바꾼다.
  const crowd = (n, lane, skip) => [...taken, ...picked].some(o => o !== n && o !== skip && o.lane === lane && Math.abs(o.t - n.t) < SAME);
  for (let turn = 0; turn < 3; turn++) for (const n of picked) {
    if (!crowd(n, n.lane)) continue;
    const swap = picked.filter(o => o.lane !== n.lane && Math.abs(o.t - n.t) >= 1e-6 && !crowd(n, o.lane, o) && !crowd(o, n.lane, n))
      .sort((a, b) => Math.abs(a.high - n.high) - Math.abs(b.high - n.high))[0];
    if (swap) [n.lane, swap.lane] = [swap.lane, n.lane];
  }
  // 그래도 붙어 있으면 치지 않는 음으로 돌린다.
  return picked.filter((n, i) => ![...taken, ...picked.slice(0, i)].some(o => o.lane === n.lane && !o.drop && Math.abs(o.t - n.t) < SAME) || (n.drop = true, false));
}
const SAME = .2;   // 한 줄에서 이어 치는 가장 짧은 간격(초)

/**
 * 음원(music/)의 박자는 정해져 있고, 순위 데이터가 누가 어느 줄에서 몇 번 칠지 정한다.
 * 난이도는 같은 노래에서 치는 자리의 수만 바꾼다.
 * @param song  data/songs.json의 한 곡
 * @param level 'easy' | 'full'
 */
export function buildChart(song, level = 'easy') {
  const { brands, ais } = song, rule = LEVELS[level], id = song.tune ?? cast([{ key: song.key }])[0].tune;
  const tune = TUNES[id], score = read(id), beat = 60 / tune.bpm, bar = beat * 4, lead = bar, weekLen = bar * 2;
  const weeks = brands[0].ranks.length, tail = lead + weeks * weekLen;
  const orders = brands[0].ranks.map((_, w) => orderOf(brands, w));
  const notes = [], flips = [], sections = [];
  const cellsOf = (from, n, t0) => score.slice(from * 16, (from + n) * 16).map((c, i) => ({ ...c, t: t0 + i * beat / 4 }));
  const fold = w => w % 8;   // 주 수가 달라져도 음원 안에서 고른다

  for (let w = 0; w < weeks; w++) {
    const t0 = lead + w * weekLen, step = Math.min(w >> 1, 3), brandAt = lane => orders[w].indexOf(lane);
    sections.push({ t: t0, kind: 'week', week: w });
    const moved = overtakes(brands, w);
    moved.forEach(f => flips.push({ ...f, t: t0 }));
    // 첫 박: 이번 주에 누군가를 앞지른 브랜드의 화살표 타일
    const up = [...new Set(moved.map(f => f.up))].slice(0, 2).sort((a, b) => orders[w][a] - orders[w][b]);
    const gold = up.map(b => ({ t: t0, lane: orders[w][b], sound: 'kick', high: score[(1 + fold(w) * 2) * 16].high }));
    // 마지막 한 박은 자리를 바꾸는 시간이라 비운다.
    const cells = cellsOf(1 + fold(w) * 2, 2, t0).map((c, i) => ({ ...c, rest: i >= 28 || (gold.length && i === 0) }));
    const pair = [fold(w) & ~1, fold(w) | 1].map(k => cellsOf(1 + k * 2, 2, 0));
    const picked = share(choose(cells, pair, rule.week[step], rule, gold), brands.map(b => b.scores[w]), orders[w], gold);
    gold.forEach(n => notes.push({ ...n, brand: brandAt(n.lane), week: w, gold: true }));
    picked.forEach(n => notes.push({ ...n, brand: brandAt(n.lane), week: w }));
  }

  // 마지막: AI 한 곳이 한 마디씩, 많이 언급한 브랜드를 많이 친다.
  const last = orders[weeks - 1];
  ais.forEach((ai, a) => {
    const t0 = tail + a * bar, cells = cellsOf(17 + (a % 6), 1, t0).map((c, i) => ({ ...c, rest: i >= 14 }));
    sections.push({ t: t0, kind: 'ai', ai: a });
    const weights = ai.cells.map(c => (c.trials ? c.mentions / c.trials : 0));
    const again = [a % 6 & ~1, a % 6 | 1].map(k => cellsOf(17 + k, 1, 0));
    if (weights.some(x => x > 0)) share(choose(cells, again, rule.ai, rule), weights, last, [])
      .forEach(n => notes.push({ ...n, brand: last.indexOf(n.lane), week: weeks - 1, ai: a }));
  });

  notes.sort((x, y) => x.t - y.t || x.lane - y.lane);
  notes.filter(n => !n.gold).forEach((n, i) => { if (i % STAR_EVERY === STAR_EVERY - 1) n.star = true; });

  // 단계가 바뀌는 시각과, 그때까지 흘러내린 거리
  const steps = [0, 2, 4, 6].map(w => (w ? lead + w * weekLen : 0)).concat(tail);
  const dist = steps.map(() => 0);
  for (let i = 1; i < steps.length; i++) dist[i] = dist[i - 1] + (steps[i] - steps[i - 1]) * rule.speed[i - 1];
  const chart = { id, tune, beat, bar, notes, flips, sections, orders, weekLen, lead, tail, end: tail + ais.length * bar, weeks, speed: rule.speed, steps, dist };
  notes.forEach(n => { n.stage = stageAt(chart, n.t); n.midi = pitch(id, n.high, chordAt(chart, n.t)); });
  return chart;
}

/** 시각 t의 화음(세 음). */
export function chordAt(chart, t) {
  const { chords } = chart.tune, i = Math.floor(t / chart.bar * 2 + 1e-6);   // 반 마디마다 하나
  return chord(chords[Math.max(0, Math.min(chords.length - 1, i))]);
}

/** 시각 t의 단계(0~4). */
export function stageAt(chart, t) {
  let i = chart.steps.length - 1;
  while (i > 0 && t < chart.steps[i] - 1e-6) i--;
  return i;
}
/** 시각 t까지 악보가 흘러내린 거리(화면 높이 단위). 단계마다 속도가 뚝 오른다. */
export function travel(chart, t) {
  const i = stageAt(chart, t);
  return chart.dist[i] + (t - chart.steps[i]) * chart.speed[i];
}
/** travel의 역함수. */
export function timeAt(chart, d) {
  let i = chart.steps.length - 1;
  while (i > 0 && d < chart.dist[i]) i--;
  return chart.steps[i] + (d - chart.dist[i]) / chart.speed[i];
}

/** 시각 t에 브랜드 b의 줄이 어디 있나(0~3, 소수 가능). 주가 바뀌기 직전 한 박 동안 미끄러진다. */
export function laneAt(chart, b, t) {
  const w = Math.max(0, Math.min(chart.weeks - 1, Math.floor((t - chart.lead) / chart.weekLen)));
  const now = chart.orders[w][b];
  if (w >= chart.weeks - 1) return now;
  const next = chart.lead + (w + 1) * chart.weekLen;
  const p = (t - (next - chart.beat)) / chart.beat;
  if (p <= 0) return now;
  const e = p >= 1 ? 1 : p * p * (3 - 2 * p);
  return now + (chart.orders[w + 1][b] - now) * e;
}

export const WINDOW = { perfect: 0.07, good: 0.145 };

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

/** 정확도와 역전 순간. 보너스 타임에 지나간 타일('free')과 도달하지 못한 타일('rest')은 세지 않는다. */
export function tally(chart) {
  const count = { perfect: 0, good: 0, miss: 0 };
  chart.notes.forEach(n => { if (n.hit !== 'free' && n.hit !== 'rest') count[n.hit ?? 'miss']++; });
  const all = count.perfect + count.good + count.miss;
  const flips = chart.flips.map(f => {
    const g = chart.notes.find(n => n.gold && n.week === f.week && n.brand === f.up);
    return { ...f, caught: g && g.hit !== 'free' && g.hit !== 'rest' ? g.hit === 'perfect' || g.hit === 'good' : null };
  });
  return { rate: all ? Math.round(((count.perfect + count.good * .6) / all) * 100) : 0, count, flips };
}
