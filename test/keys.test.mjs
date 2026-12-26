import test from 'node:test';
import assert from 'node:assert/strict';
import { DEFAULT, assign, parse, name } from '../js/keys.js';
test('키를 바꾸고, 겹치면 맞바꾼다', () => {
  assert.deepEqual(assign(DEFAULT, 0, 'KeyA'), ['KeyA', 'KeyF', 'KeyJ', 'KeyK']);
  assert.deepEqual(assign(DEFAULT, 0, 'KeyK'), ['KeyK', 'KeyF', 'KeyJ', 'KeyD']);
  assert.deepEqual(assign(DEFAULT, 0, 'Escape'), DEFAULT);
});
test('깨진 저장값은 기본 키', () => { for (const t of [null, 'x', '["KeyA"]', '["KeyA","KeyA","KeyB","KeyC"]', '[1,2,3,4]']) assert.deepEqual(parse(t), DEFAULT); });
test('키 이름', () => assert.deepEqual(['KeyD', 'Digit1', 'ArrowLeft', 'Semicolon'].map(name), ['D', '1', '←', ';']));
