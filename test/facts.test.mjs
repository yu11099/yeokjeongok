import test from 'node:test';
import assert from 'node:assert/strict';
import { rivals, steady, leap, split, surprise } from '../js/facts.js';
import { braid } from '../js/braid.js';
const song = {
  weeks: [{ week_start: '2026-12-06' }, { week_start: '2026-12-13' }, { week_start: '2026-12-20' }],
  brands: [['가', [1, 2, 1]], ['나', [2, 1, 2]], ['다', [9, 4, 3]], ['<b>', [5, 5, 5]]].map(([name, ranks]) => ({ name, slug: name, ranks })),
  ais: [{ name: 'A', cells: [[10, 9], [10, 5], [10, 5], [10, 5]] }, { name: 'B', cells: [[10, 1], [10, 5], [10, 5], [10, 5]] }].map(a => ({ name: a.name, cells: a.cells.map(([trials, mentions]) => ({ trials, mentions })) })),
};
test('사실은 원래 순위에서 그대로 나온다', () => {
  const r = rivals(song); assert.deepEqual([r.a.name, r.b.name, r.n], ['가', '나', 2]);
  assert.equal(steady(song).brand.name, '<b>');
  const l = leap(song); assert.deepEqual([l.brand.name, l.from, l.to, l.week], ['다', 9, 4, '2026-12-13']);
  const s = split(song); assert.deepEqual([s.brand.name, s.hi.name, s.lo.name], ['가', 'A', 'B']);
});
test('이름은 글자로만 그려진다', () => assert.ok(!braid(song, [true, false]).includes('<b>')));
test('한 AI만 말한 이름과 모두 말한 이름을 센다', () => {
  const wide = { ais: ['A', 'B', 'C'].map(name => ({ name, trials: 20 })), rows: [{ name: '혼자', mentions: [6, 0, 0] }, { name: '모두', mentions: [2, 2, 1] }, ...Array.from({ length: 28 }, (_, i) => ({ name: 'n' + i, mentions: [1, 1, 0] }))], first: [...'abcdefghij'], last: [...'abcdefghiz'] };
  const t = surprise(song, wide).map(f => f.title + ' | ' + f.proof);
  assert.ok(t.some(x => x.includes('A만 말한 이름, 혼자') && x.includes('20번 중 6번') && x.includes('40번 중 0번')));
  assert.ok(t.some(x => x.includes('30개 중 1개뿐') && x.includes('모두')));
  assert.ok(t.some(x => x.includes('10개 중 1개가 밀려났다')));
});
