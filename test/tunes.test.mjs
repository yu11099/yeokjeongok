import test from 'node:test';
import assert from 'node:assert/strict';
import { TUNES, read, cast, midi, chord } from '../js/tunes.js';

for (const id of Object.keys(TUNES)) test(`악보 ${id}`, () => {
  const { tune, notes, chords } = read(id);
  assert.equal(tune.melody.length, 22); assert.equal(chords.length, 22);
  tune.melody.forEach(line => assert.equal(line.split(' ').length, 4));
  for (let b = 0; b < 16; b += 2) assert.ok(notes.some(n => n.bar === b && n.step === 0), `${b + 1}마디 첫 박에 음이 있다`);
  for (const k of ['k', 's', 'h', 'b', 'c']) tune[k].forEach(r => assert.ok(r === '' || r === 'hold' || r.length === 16, `${k} ${r}`));
  // 센박의 음은 대부분 화음 안에 있다
  const strong = notes.filter(n => n.step % 4 === 0), inside = strong.filter(n => { const c = chords[n.bar]; return c[c.length > 1 && n.step >= 8 ? 1 : 0].notes.some(x => (x - n.midi) % 12 === 0); });
  assert.ok(inside.length / strong.length > .7);
});
test('여섯 곡은 서로 다르다', () => {
  const all = Object.values(TUNES);
  for (const k of ['bpm', 'lead', 'chords']) assert.equal(new Set(all.map(t => t[k])).size, 6, k);
});
test('처음 보는 카테고리에도 겹치지 않게 나눠 준다', () => {
  const songs = cast(['products-food-snacks', 'products-fashion-shoes', 'products-food-coffee', 'products-home-lighting', 'x', 'y'].map(key => ({ key })));
  assert.equal(new Set(songs.map(s => s.tune)).size, 6); assert.equal(songs[1].tune, 'walk');
});
test('음 이름', () => { assert.equal(midi('a4'), 69); assert.equal(midi('bb5'), 82); assert.deepEqual(chord('F#m7').notes.map(n => n % 12), [6, 9, 1, 4]); });
