import test from 'node:test';
import assert from 'node:assert/strict';
import { access } from 'node:fs/promises';
import { TUNES, PIANO, read, cast, fileOf } from '../js/tunes.js';
import { markOf } from '../js/audio.js';

for (const id of Object.keys(TUNES)) test(`반주와 받아 적은 멜로디 ${id}`, async () => {
  const t = TUNES[id], notes = read(id);
  await access(new URL('../' + fileOf(id), import.meta.url));
  assert.ok(t.bpm > 80 && t.bpm < 160 && t.mark >= .09 && t.mark < .5);
  assert.ok(notes.length >= 70, `멜로디가 충분히 있다 ${notes.length}`);
  notes.forEach((n, i) => {
    assert.ok(n.slot < 23 * 16 && n.midi >= 57 && n.midi <= 96 && n.len >= 1);
    if (i) assert.ok(n.slot >= notes[i - 1].slot + notes[i - 1].len, '한 번에 한 음');
  });
});
test('피아노 음원이 모두 있다', () => Promise.all(PIANO.map(m => access(new URL(`../music/piano/${m}.mp3`, import.meta.url)))));
test('여섯 곡이 있다', () => assert.equal(Object.keys(TUNES).length, 6));
test('처음 보는 카테고리에도 겹치지 않게 나눠 준다', () => {
  const songs = cast(['products-food-snacks', 'products-fashion-shoes', 'products-food-coffee', 'products-home-lighting', 'x', 'y'].map(key => ({ key })));
  assert.equal(new Set(songs.map(s => s.tune)).size, 6); assert.equal(songs[1].tune, 'walk');
});
test('소리가 처음 터지는 자리를 찾는다', () => {
  const x = new Float32Array(44100); x[2000] = .1; x[4410] = .9;
  assert.ok(Math.abs(markOf(x, 44100) - .1) < 1e-6);
});
