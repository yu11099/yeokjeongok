import test from 'node:test';
import assert from 'node:assert/strict';
import { Score, STARS, BONUS, LIVES } from '../js/score.js';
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
  const n = { t: 1 }; s.points = 500; assert.equal(s.pass(n, 1.2), null); assert.equal(s.points, 500); assert.equal(n.hit, 'free'); assert.equal(s.combo, 4);
});
test('평소에 놓치면 콤보가 끊긴다', () => { const s = new Score(); s.combo = 30; s.pass({ t: 5 }, 5.2); assert.equal(s.combo, 0); });
test('콤보 배수와 화살표 3배', () => { const s = new Score(); s.combo = 9; const r = s.hit({ hit: 'perfect', gold: true }, 0); assert.equal(r.gain, 600); assert.ok(r.up); });
test('잘못 누르면 목숨과 콤보를 잃고, 바로 이어진 실수는 봐준다', () => {
  const s = new Score(); s.combo = 12;
  assert.equal(s.hurt(1), true); assert.equal(s.lives, LIVES - 1); assert.equal(s.combo, 0);
  assert.equal(s.hurt(1.3), false); assert.equal(s.hurt(2), true); assert.equal(s.lives, LIVES - 2);
});
test('보너스 타임과 직후에는 목숨을 잃지 않고, 보너스를 열면 하나 돌아온다', () => {
  const s = new Score(); s.hurt(0); s.stars = STARS - 1; s.hit(star(), 5);
  assert.equal(s.lives, LIVES); assert.equal(s.hurt(6), false); assert.equal(s.hurt(5 + BONUS + .5), false); assert.equal(s.hurt(5 + BONUS + 1), true);
});
test('목숨은 0 아래로 내려가지 않는다', () => { const s = new Score(); for (let i = 0; i < 9; i++) s.hurt(i); assert.equal(s.lives, 0); });
test('단계가 높을수록 점수가 크다', () => { const p = stage => new Score().hit({ hit: 'perfect', stage }, 0).gain; assert.deepEqual([0, 1, 4].map(p), [100, 200, 500]); });
test('놓치면 단계만큼 점수를 잃지만 0 아래로는 안 간다', () => { const s = new Score(); s.points = 300; assert.equal(s.pass({ t: 5, stage: 3 }, 5.2), 200); assert.equal(s.points, 100); assert.equal(s.pass({ t: 6, stage: 3 }, 6.2), 100); assert.equal(s.points, 0); });

test('꾹 누르는 동안 점수가 오른다', () => { const s = new Score(); assert.equal(s.keep({ stage: 2 }, 5), 60); assert.equal(s.points, 60); assert.equal(s.combo, 0); });
