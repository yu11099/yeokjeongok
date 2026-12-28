import test from 'node:test';
import assert from 'node:assert/strict';
import { access } from 'node:fs/promises';
import { TUNES, read, cast, filesOf } from '../js/tunes.js';
import { markOf } from '../js/audio.js';

for (const id of Object.keys(TUNES)) test(`음원과 받아 적은 멜로디 ${id}`, async () => {
  const t = TUNES[id], notes = read(id);
  await Promise.all(filesOf(id).map(f => access(new URL('../' + f, import.meta.url))));
  assert.equal(t.drum.length, 23 * 16);
  assert.ok(t.bpm > 80 && t.bpm < 160 && t.mark >= .09 && t.mark < .5);
  assert.ok(notes.length > 80, '멜로디가 충분히 있다');
  notes.forEach((n, i) => { assert.ok(!i || n.slot > notes[i - 1].slot); assert.ok(n.slot < 23 * 16 && n.midi > 50 && n.midi < 100 && n.len >= 1); });
  const slips = notes.map(n => Math.abs(n.slip)).sort((a, b) => a - b);
  assert.ok(slips[slips.length >> 1] < .025, '멜로디가 드럼 박자 위에 있다');
});
test('여섯 곡이 있다', () => assert.equal(Object.keys(TUNES).length, 6));
test('처음 보는 카테고리에도 겹치지 않게 나눠 준다', () => {
  const songs = cast(['products-food-snacks', 'products-fashion-shoes', 'products-food-coffee', 'products-home-lighting', 'x', 'y'].map(key => ({ key })));
  assert.equal(new Set(songs.map(s => s.tune)).size, 6); assert.equal(songs[1].tune, 'walk');
});
test('소리가 처음 터지는 자리를 찾는다', () => {
  const x = new Float32Array(44100); x[2000] = .1; x[4410] = .9;
  assert.ok(Math.abs(markOf(x, 44100) - .1) < 1e-6);
});
