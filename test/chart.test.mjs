import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { buildChart, laneAt, judge, tally, overtakes, travel, timeAt, stageAt, deal } from '../js/chart.js';
import { cast } from '../js/tunes.js';

const data = JSON.parse(await readFile(new URL('../data/songs.json', import.meta.url)));
cast(data.songs);
for (const song of data.songs) for (const level of ['easy', 'full']) test(`${song.key} ${level}`, () => {
  const c = buildChart(song, level);
  for (let w = 0; w < 8; w++) assert.deepEqual([...c.orders[w]].sort(), [0, 1, 2, 3]);
  for (const n of c.notes) assert.ok(Math.abs(laneAt(c, n.brand, n.t) - n.lane) < 1e-6, '음이 자기 줄 위에 있다');
  const seen = new Set();
  for (const n of c.notes) { const k = n.lane + '@' + n.t.toFixed(3); assert.ok(!seen.has(k), '같은 자리에 겹친 음이 없다'); seen.add(k); }
  for (const f of c.flips) assert.ok(!c.notes.some(n => n.t > f.t - c.beat + 1e-6 && n.t < f.t - 1e-6), '자리를 바꾸는 동안 음이 없다');
  c.notes.forEach(n => assert.equal(judge(c.notes, n.lane, n.t + .02), n));
  assert.equal(tally(c).rate, 100);
  const per = Array.from({ length: 8 }, (_, w) => c.notes.filter(n => n.week === w && !n.gold && n.ai === undefined).length);
  per.forEach((n, w) => assert.ok(!w || n >= per[w - 1] - 1, '타일이 줄지 않는다 ' + per)); assert.ok(per[7] >= per[0] * 2, '끝은 처음의 두 배 이상 ' + per);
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
  assert.ok(b.notes.length > a.notes.length * 1.4);
  assert.ok(b.notes.some(n => n.two), '두 손으로 치는 타일이 있다');
}));
test('타일은 모두 16분음표 자리에 있고, 보통은 8분음표보다 잘지 않다', () => data.songs.forEach(song => {
  for (const [lv, unit] of [['easy', 2], ['full', 4]]) { const c = buildChart(song, lv); c.notes.forEach(n => { const x = n.t / c.beat * unit; assert.ok(Math.abs(x - Math.round(x)) < 1e-6); }); }
}));
test('보통은 절반 넘게 정박을 친다', () => data.songs.forEach(song => {
  const c = buildChart(song, 'easy'), on = c.notes.filter(n => Math.abs(n.t / c.beat - Math.round(n.t / c.beat)) < 1e-6);
  assert.ok(on.length > c.notes.length / 2);
}));
