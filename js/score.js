// 점수, 콤보, 별 게이지, 보너스 타임. 화면·소리와 분리한다. (test/score.test.mjs)
import { BAR } from './chart.js';

export const STARS = 4;            // 별 타일 네 개를 모으면
export const BONUS = BAR * 2;      // 두 마디 동안 보너스 타임
const GRACE = .35;                 // 끝난 직후에는 놓쳐도 봐준다

export class Score {
  constructor() {
    Object.assign(this, { points: 0, combo: 0, best: 0, stars: 0, from: -9, until: -9, bonuses: 0, drums: 0 });
  }
  get times() { return this.combo >= 50 ? 4 : this.combo >= 25 ? 3 : this.combo >= 10 ? 2 : 1; }
  inBonus(t) { return t >= this.from && t < this.until; }
  left(t) { return this.inBonus(t) ? (this.until - t) / BONUS : 0; }

  hit(note, t) {
    const before = this.times, bonus = this.inBonus(t);
    this.combo++; this.best = Math.max(this.best, this.combo);
    const gain = (note.hit === 'perfect' ? 100 : 60) * (note.gold ? 3 : 1) * this.times * (bonus ? 2 : 1);
    this.points += gain;
    let start = false;
    if (note.star && !bonus && ++this.stars >= STARS) {
      this.stars = 0; this.from = t; this.until = t + BONUS; this.bonuses++; start = true;
    }
    return { gain, start, up: this.times > before };
  }
  /** 보너스 타임에는 타일이 없어도 두드릴 때마다 점수가 오른다. */
  drum() { this.points += 20; this.drums++; return 20; }

  /** 지나간 타일. 보너스 타임이면 콤보가 끊기지 않는다. */
  pass(note, t) {
    if (this.inBonus(note.t) || (t >= this.from && t < this.until + GRACE)) { note.hit = 'free'; return false; }
    note.hit = 'miss'; this.combo = 0; return true;
  }
}
