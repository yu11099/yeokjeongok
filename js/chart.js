// 순위 데이터 → 악보. 화면·소리와 분리된 순수 함수만 둔다. (test/chart.test.mjs)
import { TUNES, read, cast } from './tunes.js';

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

// 다섯 단계로 어려워진다: 1~2주, 3~4주, 5~6주, 7~8주, 내 질문.
// part: 멜로디 가운데 직접 치는 음의 몫(단계별), gap: 타일 사이의 가장 짧은 간격(초), two: 두 손으로 치는 몫, speed: 떨어지는 속도(화면 높이/초)
export const LEVELS = {
  easy: { part: [.85, .9, .95, 1], gap: .2, two: [0, 0, 0, 0], speed: [.34, .42, .5, .58, .66] },
  full: { part: [1, 1, 1, 1], gap: .09, two: [.2, .3, .4, .5], speed: [.42, .52, .62, .72, .82] },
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
 * 멜로디에서 직접 칠 음을 고른다. 멜로디가 쉬면 타일도 쉬고, 몰아치면 타일도 몰아친다.
 * 보통은 너무 빠른 음과 덜 들리는 음을 빼고, 어려움은 모든 음을 친다.
 * @param cells 이 구간의 멜로디 음들(t 포함). rest는 치지 않는 자리.
 */
function choose(cells, rule, step, taken = []) {
  const rated = cells.map((c, i) => {
    const prev = cells[i - 1], lone = !prev || c.slot - prev.slot >= 4, leap = prev ? Math.min(1, Math.abs(c.midi - prev.midi) / 7) : 1;
    return { ...c, w: c.force + Math.min(1, c.len / 6) + (lone ? .9 : 0) + leap * .4 + (c.step % 4 === 0 ? .5 : c.step % 2 === 0 ? .25 : 0) };
  }).filter(c => !c.rest).sort((a, b) => b.w - a.w || a.t - b.t);
  const out = [], most = Math.max(1, Math.round(rated.length * rule.part[step]));
  for (const c of rated) {
    if (out.length >= most) break;
    if ([...taken, ...out].every(o => Math.abs(o.t - c.t) >= rule.gap - 1e-6)) out.push(c);
  }
  // 어려움: 강조되는 음은 한 옥타브 아래와 함께 두 손으로 친다.
  const two = Math.round(out.length * rule.two[step]);
  out.filter(c => c.step % 4 === 0).slice(0, two).forEach(c => out.push({ ...c, midi: c.midi - 12, two: true }));
  return out.map(({ t, midi, force, len, two }) => ({ t, midi, force, len, two })).sort((a, b) => a.t - b.t);
}

/**
 * 고른 음을 브랜드에 나눈다. 몇 개씩 받을지는 비중이, 누가 어느 음을 받을지는 음 높이가 정한다.
 * 왼쪽 줄(높은 순위)일수록 높은 음을 받아서, 멜로디가 오르내리는 대로 손이 움직인다.
 */
function share(picked, weights, order, taken) {
  const count = [0, 0, 0, 0];
  deal(weights, picked.length).forEach(b => { count[order[b]]++; });
  const lanes = count.flatMap((n, lane) => Array(n).fill(lane));
  [...picked].sort((a, b) => b.midi - a.midi || a.t - b.t).forEach((n, i) => { n.lane = lanes[i]; });
  // 같은 줄에 너무 붙은 음은 음 높이가 가장 가까운 다른 음과 줄을 바꾼다.
  const crowd = (n, lane, skip) => [...taken, ...picked].some(o => o !== n && o !== skip && o.lane === lane && Math.abs(o.t - n.t) < SAME);
  for (let turn = 0; turn < 3; turn++) for (const n of picked) {
    if (!crowd(n, n.lane)) continue;
    const swap = picked.filter(o => o.lane !== n.lane && Math.abs(o.t - n.t) >= 1e-6 && !crowd(n, o.lane, o) && !crowd(o, n.lane, n))
      .sort((a, b) => Math.abs(a.midi - n.midi) - Math.abs(b.midi - n.midi))[0];
    if (swap) [n.lane, swap.lane] = [swap.lane, n.lane];
  }
  // 그래도 붙어 있으면 치지 않는 음으로 돌린다.
  return picked.filter((n, i) => ![...taken, ...picked.slice(0, i)].some(o => o.lane === n.lane && !o.drop && Math.abs(o.t - n.t) < SAME) || (n.drop = true, false));
}
/** 구절을 이어 주는 끝 박의 음들을 자리를 지키는 줄에 놓는다. 높은 음이 왼쪽, 놓을 곳이 없으면 치지 않는다. */
function pickup(picked, still, taken) {
  const out = [], tones = [...new Set(picked.map(n => n.midi))].sort((a, b) => b - a);
  for (const n of picked) {
    const want = Math.round(tones.indexOf(n.midi) / Math.max(1, tones.length - 1) * (still.length - 1));
    const lane = [...still.keys()].sort((a, b) => Math.abs(a - want) - Math.abs(b - want)).map(i => still[i]).find(l => ![...taken, ...out].some(o => o.lane === l && Math.abs(o.t - n.t) < SAME));
    if (lane !== undefined) out.push({ ...n, lane });
  }
  return out;
}
const SAME = .2;   // 한 줄에서 이어 치는 가장 짧은 간격(초)

/** 연주 끝에 고를 수 있는 질문. 줄마다 하나씩, 많아야 넷 */
export const asksOf = song => (song.questions ?? []).filter(q => q.said?.names.length > 2).slice(0, 4);
/**
 * 고른 질문의 네 줄. 왼쪽부터 많이 나온 이름 셋, 마지막 줄은 순위표 1위다.
 * 순위표 1위가 셋 안에 있으면 네 번째 이름이 들어간다. n이 0이면 5등 밖이라 타일이 하나도 없는 줄이 된다.
 */
export function castOf(song, q) {
  const top = q.said.names.slice(0, 3), f = song.first, rest = q.said.names.slice(3);
  const last = f && !top.some(x => x.id === f.id) ? rest.find(x => x.id === f.id) ?? { ...f, n: 0 } : rest[0];
  return [...top, last ?? { id: '', name: '', n: 0 }].map(x => ({ id: x.id, name: x.name, n: x.n, champ: !!f && x.id === f.id }));
}
const PICK = 2, SAID = 4;   // 질문을 고르는 마디와 그 답을 치는 마디

/**
 * 칠 자리는 음원(music/)의 멜로디가 정하고, 순위 데이터가 누가 어느 줄에서 몇 번 칠지 정한다.
 * 타일 하나가 멜로디의 한 음이다. 긴 음은 꾹 누르는 타일이 되고, 누르고 있는 동안만 소리가 이어진다.
 * @param song  data/songs.json의 한 곡
 * @param level 'easy' | 'full'
 * @param mine  연주 끝에 칠 질문의 번호
 */
export function buildChart(song, level = 'easy', mine = 0) {
  const { brands } = song, asks = asksOf(song), rule = LEVELS[level], id = song.tune ?? cast([{ key: song.key }])[0].tune;
  const tune = TUNES[id], score = read(id), beat = 60 / tune.bpm, bar = beat * 4, lead = bar, weekLen = bar * 2, six = beat / 4;
  const weeks = brands[0].ranks.length, tail = lead + weeks * weekLen;
  const orders = brands[0].ranks.map((_, w) => orderOf(brands, w));
  const notes = [], flips = [], sections = [];
  const cellsOf = (from, n, t0) => score.filter(c => c.bar >= from && c.bar < from + n).map(c => ({ ...c, t: t0 + (c.slot - from * 16) * six }));

  for (let w = 0; w < weeks; w++) {
    const t0 = lead + w * weekLen, step = Math.min(w >> 1, 3), brandAt = lane => orders[w].indexOf(lane);
    sections.push({ t: t0, kind: 'week', week: w });
    const moved = overtakes(brands, w);
    moved.forEach(f => flips.push({ ...f, t: t0 }));
    // 마지막 한 박에는 줄이 자리를 바꾼다. 거기서 시작하는 음은 자리를 지키는 줄에만 놓는다.
    const cells = cellsOf(1 + (w % 8) * 2, 2, t0).map(c => ({ ...c, rest: c.t > t0 + weekLen - beat - 1e-6 }));
    const still = brands.map((_, b) => orders[w][b]).filter(l => w === weeks - 1 || orders[w + 1][brandAt(l)] === l).sort((a, b) => a - b);
    // 첫 박: 이번 주에 누군가를 앞지른 브랜드의 화살표 타일
    const up = [...new Set(moved.map(f => f.up))].slice(0, 2).sort((a, b) => orders[w][a] - orders[w][b]);
    const first = cells.find(c => c.t < t0 + 1e-6), gold = up.map(b => ({ t: t0, lane: orders[w][b], midi: first?.midi ?? null, force: first?.force ?? 1, len: first?.len ?? 0 }));
    if (gold.length) cells.forEach(c => { if (c.t < t0 + 1e-6) c.rest = true; });
    const picked = share(choose(cells, rule, step, gold), brands.map(b => b.scores[w]), orders[w], gold);
    gold.forEach(n => notes.push({ ...n, brand: brandAt(n.lane), week: w, gold: true }));
    picked.push(...pickup(choose(cells.filter(c => c.rest && c.t > t0 + beat).map(c => ({ ...c, rest: false })), { ...rule, two: [0, 0, 0, 0] }, step, [...gold, ...picked]), still, [...gold, ...picked]));
    picked.forEach(n => notes.push({ ...n, brand: brandAt(n.lane), week: w }));
  }

  // 마지막: 두 마디 동안 내 질문을 고르고, 네 마디 동안 그 답을 친다. 많이 나온 이름일수록 많이 친다.
  const last = orders[weeks - 1], open = asks.length > 0, ans = open ? tail + PICK * bar : tail, end = open ? ans + SAID * bar : tail;
  const names = open ? castOf(song, asks[mine] ?? asks[0]) : null, said = names && brands.map((_, b) => names[last[b]].n);
  if (open) {
    sections.push({ t: tail, kind: 'pick' }, { t: ans, kind: 'said' });
    for (let k = 0; k < SAID; k++) share(choose(cellsOf(17 + PICK + k, 1, ans + k * bar).map(c => ({ ...c, rest: c.t > ans + (k + 1) * bar - six * 1.5 })), rule, 3), said, last, [])
      .forEach(n => notes.push({ ...n, brand: last.indexOf(n.lane), week: weeks - 1, said: true }));
  }

  notes.sort((x, y) => x.t - y.t || y.midi - x.midi);
  // 마디 끝 음이 다음 마디의 첫 타일과 너무 붙으면 치지 않는 음으로 돌린다.
  const tight = n => !n.gold && notes.some(o => o !== n && !o.drop && o.t >= n.t && o.t - n.t < (o.lane === n.lane ? SAME : rule.gap) - 1e-6 && o.t - n.t > (o.lane === n.lane ? -1 : 1e-6));
  notes.forEach(n => { n.drop = tight(n); });
  notes.splice(0, notes.length, ...notes.filter(n => !n.drop));
  notes.filter(n => !n.gold).forEach((n, i) => { if (i % STAR_EVERY === STAR_EVERY - 1) n.star = true; });
  // 치지 않는 음은 바로 앞 타일에 딸린다. 그 타일을 놓치면 함께 빈다.
  const heads = notes.filter((n, i) => !i || n.t - notes[i - 1].t > 1e-6), all = score.map(c => ({ ...c, t: lead + (c.slot - 16) * six }));
  heads.forEach((n, i) => {
    const stay = n.said ? end : tail, next = Math.min(heads[i + 1]?.t ?? stay, stay), rest = all.filter(c => c.t > n.t + 1e-6 && c.t < next - 1e-6 && c.t < n.t + bar);
    n.lead = true;
    n.tail = rest.map(c => ({ t: c.t, midi: c.midi, force: c.force, dur: Math.min(c.len * six, next - c.t) }));
    n.dur = Math.min((n.len || 1) * six, (rest[0]?.t ?? next) - n.t);
    // 한 박 넘게 이어지면 꾹 누르는 타일. 다음 타일을 칠 손이 준비되게, 그리고 줄이 자리를 바꾸기 전에 끝난다.
    const stop = rest.length ? Math.max(n.t + n.dur, rest.at(-1).t + six) : n.t + n.dur;
    const swap = !n.said && n.week < weeks - 1 && orders[n.week][n.brand] !== orders[n.week + 1][n.brand] ? lead + (n.week + 1) * weekLen - beat : Infinity;
    const until = Math.min(stop, next - six * 1.5, swap, n.t + bar);
    if (n.midi !== null && until - n.t > beat * .95 && (n.len >= 4 || rest.length > 1)) n.hold = until;
  });

  // 어려움: 한 손으로 긴 음을 누르는 동안, 다른 손은 박마다 같은 음을 한 옥타브 아래에서 친다.
  if (rule.two[0]) for (const n of heads.filter(x => x.hold)) {
    for (let k = Math.floor(n.t / beat + 1e-6) + 1; k * beat < n.hold - six * .5; k++) {
      const t = k * beat, w = n.said ? weeks - 1 : n.week, near = notes.filter(o => Math.abs(o.t - t) < SAME).map(o => o.lane);
      const weigh = n.said ? said : brands.map(b => b.scores[w]);
      const brand = [0, 1, 2, 3].filter(b => orders[w][b] !== n.lane && (n.said || w === weeks - 1 || t < lead + (w + 1) * weekLen - beat - 1e-6 || orders[w + 1][b] === orders[w][b]) && !near.includes(orders[w][b]) && weigh[b] > 0).sort((a, b) => weigh[b] - weigh[a])[k % 2] ?? -1;
      if (brand >= 0 && !near.length) notes.push({ t, midi: n.midi - 12, force: .5, len: 2, two: true, lane: orders[w][brand], brand, week: n.week, ...(n.said ? { said: true } : {}) });
    }
  }
  notes.sort((x, y) => x.t - y.t || y.midi - x.midi);

  // 단계가 바뀌는 시각과, 그때까지 흘러내린 거리
  const steps = [0, 2, 4, 6].map(w => (w ? lead + w * weekLen : 0)).concat(tail);
  const dist = steps.map(() => 0);
  for (let i = 1; i < steps.length; i++) dist[i] = dist[i - 1] + (steps[i] - steps[i - 1]) * rule.speed[i - 1];
  // 질문을 고르는 동안에는 멜로디가 저절로 흐른다.
  const free = all.filter(c => c.t >= tail - 1e-6 && c.t < ans - 1e-6).map(c => ({ t: c.t, midi: c.midi, force: c.force, dur: c.len * six }));
  const chart = { id, tune, beat, bar, notes, flips, sections, orders, weekLen, lead, tail, ans, end, weeks, asks, names, free, mine, level, speed: rule.speed, steps, dist };
  notes.forEach(n => { n.stage = stageAt(chart, n.t); });
  return chart;
}

/** 연주 중에 질문을 고르면 그 뒤의 악보만 바꾼다. 이미 친 타일은 그대로 남는다. */
export function answer(chart, song, mine) {
  const fresh = buildChart(song, chart.level, mine);
  chart.notes.splice(0, chart.notes.length, ...chart.notes.filter(n => !n.said), ...fresh.notes.filter(n => n.said));
  chart.names = fresh.names; chart.mine = mine;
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

/** 탭 하나를 가장 가까운 타일에 맞춘다. lane이 null이면 줄을 가리지 않는다(보너스 타임). early: 얼마나 일찍 쳐도 되는가(초) */
export function judge(notes, lane, t, early = WINDOW.good) {
  let best = null;
  for (const n of notes) {
    if (n.t - t > early) break;
    if (n.hit !== undefined || (lane !== null && n.lane !== lane)) continue;
    const d = Math.abs(n.t - t);
    if ((d <= WINDOW.good || (n.t > t && d <= early)) && (!best || d < Math.abs(best.t - t))) best = n;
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
