import test from 'node:test';
import assert from 'node:assert/strict';
import { Score, STARS, BONUS } from '../js/score.js';
const star = () => ({ hit: 'perfect', star: true });

test('별을 다 모으면 보너스 타임이 열리고 끝난다', () => {
  const s = new Score();
  for (let i = 0; i < STARS - 1; i++) assert.equal(s.hit(star(), i).start, false);
  assert.equal(s.hit(star(), 10).start, true);
  assert.ok(s.inBonus(10.1)); assert.ok(!s.inBonus(10 + BONUS)); assert.equal(s.stars, 0);
});
test('보너스 타임에는 2배, 별은 안 쌓이고, 놓쳐도 콤보가 산다', () => {
  const s = new Score(); s.from = 0; s.until = BONUS; s.combo = 3;
  assert.equal(s.hit(star(), 1).gain, 200); assert.equal(s.stars, 0);
  const n = { t: 1 }; assert.equal(s.pass(n, 1.2), false); assert.equal(n.hit, 'free'); assert.equal(s.combo, 4);
});
test('평소에 놓치면 콤보가 끊긴다', () => { const s = new Score(); s.combo = 30; assert.equal(s.pass({ t: 5 }, 5.2), true); assert.equal(s.combo, 0); });
test('콤보 배수와 화살표 3배', () => { const s = new Score(); s.combo = 9; const r = s.hit({ hit: 'perfect', gold: true }, 0); assert.equal(r.gain, 600); assert.ok(r.up); });
