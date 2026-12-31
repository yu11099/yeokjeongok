import test from 'node:test';
import assert from 'node:assert/strict';
import { rivals, steady, leap, split, surprise, blind, clash, upset, champion, place } from '../js/facts.js';
import { lanes, answers } from '../js/draw.js';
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
test('이름은 글자로만 그려진다', () => assert.ok(!braid(song, [true, false]).includes('<b>') && !lanes(song).includes('<span><b>')));
const wide = {
  ais: ['A', 'B', 'C'].map(name => ({ name, trials: 20 })),
  rows: [{ name: '일등 (First)', rank: 1, mentions: [4, 3, 0] }, { name: '몰표', rank: 7, mentions: [9, 0, 1] }, { name: '혼자', rank: 9, mentions: [0, 6, 0] }, { name: '모두', rank: 3, mentions: [2, 2, 1] },
    ...Array.from({ length: 28 }, (_, i) => ({ name: 'n' + i, rank: 10 + i, mentions: [1, 1, 0] }))],
  first: [...'abcdefghij'], last: [...'abcdefghiz'],
};
test('1위인데 한 AI에서만 0번인 이름을 찾는다', () => {
  const f = surprise(song, wide)[0];
  assert.equal(f.title, '1위 일등, C에서는 0번'); assert.deepEqual(f.bars.map(b => b.n), [4, 3, 0]);
  const two = structuredClone(wide); two.rows[0].mentions = [4, 0, 0];
  assert.equal(blind(two), null, '두 곳이 빠뜨렸으면 쓰지 않는다');
});
test('한 AI의 최다 이름이 다른 AI에서 0번이면 찾는다', () => { const c = clash(wide); assert.deepEqual([c.row.name, c.top.name, c.zero.name], ['몰표', 'A', 'B']); });
test('상식과 거꾸로인 두 이름은 거꾸로일 때만 나온다', () => {
  const p = [{ up: '가', down: '나', title: '가가 나보다 위' }];
  const u = upset(song, null, p); assert.equal(u.wins, 2); assert.equal(surprise(song, wide, p)[0].title, '가가 나보다 위');
  assert.equal(upset(song, null, [{ up: '나', down: '가', title: 'x' }]), null);
});
test('한 AI만 말한 이름과 모두 말한 이름을 센다', () => {
  const t = surprise(song, wide).map(f => f.title + ' | ' + f.proof);
  assert.ok(t.some(x => x.includes('32개 중 1개뿐') && x.includes('모두')));
  assert.ok(t.some(x => x.includes('10개 중 1개가 밀려났다')));
});
test('이번 주 네 이름은 순위 순서로 놓이고 변화가 맞다', () => {
  const h = lanes(song, undefined); assert.ok(h.indexOf('data-i="0"') < h.indexOf('data-i="1"') && h.indexOf('data-i="1"') < h.indexOf('data-i="2"'));
  assert.ok(h.includes('▲1') && h.includes('▼1') && h.includes('–')); assert.ok(!h.includes('<span><b>'));
});

const said = list => ({ trials: 24, ais: 6, names: list.map(([id, n]) => ({ id, slug: id, name: id, n, ais: 2 })) });
const asked = { ...song, first: { id: '일등', slug: '일등', name: '일등 (First)' }, questions: [
  { slug: 'a', text: '가성비?', said: said([['가', 9], ['나', 9], ['일등', 4], ['다', 2]]) },
  { slug: 'b', text: '선물?', said: said([['다', 8], ['가', 7], ['나', 6], ['일등', 2]]) },
  { slug: 'c', text: '입문용?', said: said([['나', 5], ['다', 3]]) }] };
test('순위표 1위가 질문마다 몇 등인지 센다. 같은 횟수는 같은 등수', () => {
  assert.deepEqual(asked.questions.map(q => place(q, '일등')), [3, 4, null]); assert.equal(place(asked.questions[0], '나'), 1);
  const c = champion(asked); assert.deepEqual([c.of, c.inside, c.wins], [3, 2, 0]);
  assert.equal(surprise(asked, wide)[0].title, '1위 일등, 1등인 질문은 없다');
  const out = structuredClone(asked); out.questions.forEach(q => { q.said.names = q.said.names.filter(n => n.id !== '일등'); });
  assert.equal(surprise(out, wide)[0].title, '1위 일등, 질문 3개 모두 5등 밖');
  const win = structuredClone(out); win.questions.forEach(q => q.said.names.unshift({ id: '일등', slug: 'x', name: '일등', n: 20, ais: 6 }));
  assert.ok(!surprise(win, wide).some(f => f.title.startsWith('1위 일등, 1등')), '어디서나 1등이면 뜻밖이 아니다');
  assert.equal(champion(song), null, '질문별 답이 없으면 만들지 않는다');
});
test('질문의 답 셋 아래에 순위표 1위의 자리가 붙는다', () => {
  const n = h => h.split('<button').length - 1, [a, b, c] = asked.questions.map(q => answers(asked, q));
  assert.equal(n(a), 3); assert.equal(n(b), 4); assert.ok(b.includes('여기서는 4등')); assert.ok(c.includes('5등 밖'));
});
