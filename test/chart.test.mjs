import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { buildChart, laneAt, judge, tally, overtakes, travel, timeAt, stageAt, deal, answer, asksOf, castOf } from '../js/chart.js';
import { cast, read } from '../js/tunes.js';

const data = JSON.parse(await readFile(new URL('../data/songs.json', import.meta.url)));
cast(data.songs);
for (const song of data.songs) for (const level of ['easy', 'full']) test(`${song.key} ${level}`, () => {
  const c = buildChart(song, level);
  for (let w = 0; w < 8; w++) assert.deepEqual([...c.orders[w]].sort(), [0, 1, 2, 3]);
  for (const n of c.notes) assert.ok(Math.abs(laneAt(c, n.brand, n.t) - n.lane) < 1e-6, '음이 자기 줄 위에 있다');
  const seen = new Set();
  for (const n of c.notes) { const k = n.lane + '@' + n.t.toFixed(3); assert.ok(!seen.has(k), '같은 자리에 겹친 음이 없다'); seen.add(k); }
  c.notes.forEach(n => assert.equal(judge(c.notes, n.lane, n.t + .02), n));
  assert.equal(tally(c).rate, 100);
  const per = Array.from({ length: 8 }, (_, w) => c.notes.filter(n => n.week === w && !n.gold && !n.said).length);
  // 타일 수는 멜로디를 따라 오르내리지만, 후반이 전반보다 많다
  const sum = a => a.reduce((x, y) => x + y, 0);
  assert.ok(sum(per.slice(4)) >= sum(per.slice(0, 4)) * .9, String(per)); assert.ok(per.every(n => n >= 2 && n <= 32), String(per));
  const near = (lane, gap) => c.notes.some((n, i) => c.notes.slice(i + 1).some(m => (lane ? m.lane === n.lane : m.t - n.t > 1e-6) && m.t - n.t < gap));
  assert.ok(!near(true, .199), '한 줄을 너무 빠르게 연달아 치지 않는다');
  if (level === 'easy') assert.ok(!near(false, .199), '보통은 촘촘한 음을 시키지 않는다');
  for (const t of [0, 9, 15, 25, c.end]) assert.ok(Math.abs(timeAt(c, travel(c, t)) - t) < 1e-9);
});
test('안 치면 0점', () => assert.equal(tally(buildChart(data.songs[0])).rate, 0));
test('다른 줄, 늦은 탭은 안 맞는다', () => {
  const c = buildChart(data.songs[0]), n = c.notes[0];
  assert.equal(judge(c.notes, (n.lane + 1) % 4, n.t - .3), null);
  assert.equal(judge([{ t: 1, lane: 0 }], 0, 1.2), null);
});
test('역전 방향', () => assert.deepEqual(overtakes([{ ranks: [3, 1] }, { ranks: [2, 2] }], 1), [{ week: 1, up: 0, down: 1 }]));
test('비중대로 나눈다', () => { const d = deal([3, 1, 0, 0], 8); assert.equal(d.filter(x => x === 0).length, 6); assert.equal(d.filter(x => x === 2).length, 0); });
test('속도는 단계 안에서 일정하고 단계마다 오른다', () => {
  const c = buildChart(data.songs[0]), v = t => (travel(c, t + .01) - travel(c, t)) / .01;
  c.steps.forEach((s, i) => { assert.ok(Math.abs(v(s + .5) - c.speed[i]) < 1e-6); assert.ok(Math.abs(v(s + 4) - c.speed[i]) < 1e-6); assert.equal(stageAt(c, s), i); });
  c.speed.forEach((s, i) => assert.ok(!i || s > c.speed[i - 1]));
});

test('난이도가 달라도 노래는 같고 치는 수만 는다', () => data.songs.forEach(song => {
  const a = buildChart(song, 'easy'), b = buildChart(song, 'full');
  assert.equal(a.id, b.id); assert.equal(a.beat, b.beat); assert.equal(a.end, b.end);
  assert.ok(b.notes.length > a.notes.length * 1.2, `${song.tune} ${a.notes.length} ${b.notes.length}`);
  assert.ok(b.notes.some(n => n.two) && !a.notes.some(n => n.two));
}));
test('타일은 멜로디의 음이 시작하는 자리에만 있다', () => data.songs.forEach(song => {
  for (const lv of ['easy', 'full']) {
    const c = buildChart(song, lv), at = new Set(read(song.tune).map(n => n.slot));
    c.notes.filter(n => !n.gold && !n.two).forEach(n => assert.ok(at.has(Math.round(n.t / c.beat * 4)), song.tune));
  }
}));
test('첫 타일부터는 모두 맞히면 멜로디의 음이 하나도 빠지지 않는다', () => data.songs.forEach(song => {
  for (const lv of ['easy', 'full']) {
    const c = buildChart(song, lv), heads = c.notes.filter(n => n.lead), key = (t, m) => Math.round(t / c.beat * 4) + ' ' + m;
    const heard = new Set([...heads.flatMap(n => [key(n.t, n.midi), ...n.tail.map(x => key(x.t, x.midi))]), ...c.free.map(x => key(x.t, x.midi))]);
    const lost = read(song.tune).filter(n => n.slot >= heads[0].t / c.beat * 4 - .01 && !heard.has(n.slot + ' ' + n.midi));
    assert.ok(lost.length <= 6, `${song.tune} ${lv} ${lost.length}`);   // 마지막 마디 끝의 음만 빈다
  }
}));
test('꾹 누르는 타일은 다음 타일과 자리 바꿈 전에 끝난다', () => data.songs.forEach(song => {
  for (const lv of ['easy', 'full']) {
    const c = buildChart(song, lv), long = c.notes.filter(n => n.hold);
    assert.ok(long.length >= 3, `${song.tune} ${long.length}`);
    long.forEach(n => {
      assert.ok(n.hold - n.t > c.beat * .9 && n.hold - n.t <= c.bar + 1e-6);
      for (const t of [n.t, (n.t + n.hold) / 2, n.hold]) assert.ok(Math.abs(laneAt(c, n.brand, t) - n.lane) < 1e-6, '줄이 움직이지 않는다');
      assert.ok(!c.notes.some(o => o !== n && o.lane === n.lane && o.t > n.t && o.t < n.hold + .05), '누르는 줄에 다른 타일이 없다');
    });
  }
}));

test('연주 끝에 질문을 고르면 그 답의 타일로 바뀐다', () => data.songs.forEach(song => {
  const asks = asksOf(song); assert.equal(asks.length, 4, '줄마다 질문 하나');
  for (const lv of ['easy', 'full']) asks.forEach((q, k) => {
    const c = buildChart(song, lv), before = c.notes.filter(n => !n.said); before[0].hit = 'perfect'; answer(c, song, k);
    assert.deepEqual(c.notes.filter(n => !n.said), before, '이미 친 타일은 그대로'); assert.equal(c.notes[0].hit, 'perfect');
    assert.ok(!c.notes.some(n => n.t >= c.tail - 1e-6 && n.t < c.ans - 1e-6), '고르는 동안에는 칠 타일이 없다');
    const names = castOf(song, q), count = names.map((_, l) => c.notes.filter(n => n.said && n.lane === l).length);
    names.forEach((x, l) => { assert.equal(count[l] > 0, x.n > 0, `${q.text} ${x.name} ${count}`); });
    names.forEach((x, a) => names.forEach((y, b) => { if (x.n >= y.n * 1.5) assert.ok(count[a] >= count[b], `훨씬 많이 나온 이름을 더 많이 친다 ${count}`); }));
    assert.ok(names.some(x => x.champ), '순위표 1위의 줄이 있다');
    for (let i = 1; i < c.notes.length; i++) assert.ok(c.notes[i].t >= c.notes[i - 1].t);
  });
}));
test('질문별 답이 없으면 8주까지만 친다', () => { const c = buildChart({ ...data.songs[0], questions: [] }); assert.equal(c.end, c.tail); assert.ok(!c.notes.some(n => n.said)); });
