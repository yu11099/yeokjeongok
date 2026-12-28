import test from 'node:test';
import assert from 'node:assert/strict';
import { access } from 'node:fs/promises';
import { TUNES, read, cast, chord, fileOf, pitch } from '../js/tunes.js';
import { markOf } from '../js/audio.js';

for (const id of Object.keys(TUNES)) test(`음원과 박자표 ${id}`, async () => {
  const t = TUNES[id];
  await access(new URL('../' + fileOf(id), import.meta.url));
  for (const k of ['kick', 'snap', 'tune', 'high']) assert.equal(t[k].length, 23 * 16, k);
  assert.equal(t.chords.length, 46); t.chords.forEach(chord);
  assert.ok(t.bpm > 80 && t.bpm < 160 && t.mark >= .09 && t.mark < .5);
  // 드럼이 정박에 앉아 있다: 정박의 세기가 16분 틈새보다 뚜렷이 크다
  const cells = read(id), mean = f => { const x = cells.filter(f).map(c => Math.max(c.kick, c.snap)); return x.reduce((a, b) => a + b, 0) / x.length; };
  assert.ok(mean(c => c.step % 4 === 0) > mean(c => c.step % 2 === 1) * 1.6);
});
test('여섯 곡이 있다', () => assert.equal(Object.keys(TUNES).length, 6));
test('처음 보는 카테고리에도 겹치지 않게 나눠 준다', () => {
  const songs = cast(['products-food-snacks', 'products-fashion-shoes', 'products-food-coffee', 'products-home-lighting', 'x', 'y'].map(key => ({ key })));
  assert.equal(new Set(songs.map(s => s.tune)).size, 6); assert.equal(songs[1].tune, 'walk');
});
test('화음 이름', () => { assert.deepEqual(chord('A#m'), [70, 73, 77]); assert.deepEqual(chord('C'), [60, 64, 67]); });
test('소리가 처음 터지는 자리를 찾는다', () => {
  const x = new Float32Array(44100); x[2000] = .1; x[4410] = .9;
  assert.ok(Math.abs(markOf(x, 44100) - .1) < 1e-6);
});

test('타일의 음은 곡의 조 안에 있고 귀에 띄는 높이다', () => Object.keys(TUNES).forEach(id => {
  const key = ['C', 'C#', 'D', 'D#', 'E', 'F', 'F#', 'G', 'G#', 'A', 'A#', 'B'].indexOf(TUNES[id].key), seen = new Set();
  read(id).forEach((c, i) => {
    const m = pitch(id, c.high, chord(TUNES[id].chords[Math.floor(i / 8)]));
    assert.ok([0, 2, 4, 7, 9].includes((m - key + 120) % 12), `${id} ${m}`); assert.ok(m >= 72 && m <= 91); seen.add(m);
  });
  assert.ok(seen.size >= 4, id + ' 음이 여러 가지다');
}));
