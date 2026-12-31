// 점수, 콤보, 별 게이지, 보너스 타임. 화면·소리와 분리한다. (test/score.test.mjs)

export const STARS = 5;            // 별 타일 다섯 개를 모으면
export const BONUS = 4;            // 보너스 타임(초). 게임에서는 그 곡의 두 마디
const MISS = 50;                   // 놓친 타일 하나에 잃는 점수(단계만큼 곱한다)
export const GRACE = .8;                  // 끝난 직후에는 두드리던 손을 봐준다
export const LIVES = 5;
const SAFE = .7;                   // 목숨을 잃은 직후, 한 번의 실수로 두 개를 잃지 않게

export class Score {
  constructor(bonus = BONUS) {
    Object.assign(this, { span: bonus, lives: LIVES, hurtAt: -9, points: 0, combo: 0, best: 0, stars: 0, from: -9, until: -9, bonuses: 0, drums: 0 });
  }
  get times() { return this.combo >= 50 ? 4 : this.combo >= 25 ? 3 : this.combo >= 10 ? 2 : 1; }
  inBonus(t) { return t >= this.from && t < this.until; }
  left(t) { return this.inBonus(t) ? (this.until - t) / this.span : 0; }

  /** 단계가 높을수록 한 타일의 점수가 크다: 1단계 1배부터 5단계 5배까지. */
  hit(note, t) {
    const before = this.times, bonus = this.inBonus(t);
    this.combo++; this.best = Math.max(this.best, this.combo);
    const gain = (note.hit === 'perfect' ? 100 : 60) * (note.gold ? 3 : 1) * ((note.stage ?? 0) + 1) * this.times * (bonus ? 2 : 1);
    this.points += gain;
    let start = false;
    if (note.star && !bonus && ++this.stars >= STARS) {
      this.stars = 0; this.from = t; this.until = t + this.span; this.bonuses++; start = true;
      this.lives = Math.min(LIVES, this.lives + 1);
    }
    return { gain, start, up: this.times > before };
  }
  /** 보너스 타임에는 타일이 없어도 두드릴 때마다 점수가 오른다. */
  drum(stage = 0) { const gain = 20 * (stage + 1); this.points += gain; this.drums++; return gain; }

  /** 꾹 누르고 있는 동안 반 박마다 오르는 점수 */
  keep(note, t) { const gain = 20 * ((note.stage ?? 0) + 1) * this.times * (this.inBonus(t) ? 2 : 1); this.points += gain; return gain; }

  /** 목숨 하나를 잃는다. 봐주는 시간이면 false. */
  hurt(t) {
    if (this.lives <= 0 || t - this.hurtAt < SAFE || (t >= this.from && t < this.until + GRACE)) return false;
    this.hurtAt = t; this.lives--; this.combo = 0;
    return true;
  }

  /** 지나간 타일. 잃은 점수를 돌려준다. 보너스 타임이면 null이고 콤보도 끊기지 않는다. */
  pass(note, t) {
    if (this.inBonus(note.t) || (t >= this.from && t < this.until + GRACE)) { note.hit = 'free'; return null; }
    note.hit = 'miss'; this.combo = 0;
    const lost = Math.min(this.points, MISS * ((note.stage ?? 0) + 1));
    this.points -= lost;
    return lost;
  }
}
