// 여섯 곡의 음원과, 그 음원에서 잰 박자표(js/beats.js). (test/tunes.test.mjs)
import BEATS from './beats.js';

export const TUNES = BEATS;
export const fileOf = id => `music/${id}.mp3`;

// 곡의 분위기는 카테고리에 붙는다. 여기 없는 카테고리는 이번 주에 쓰이지 않은 곡을 받는다.
const HOME = {
  'products-fashion-shoes': 'walk', 'places-travel-mountains': 'ridge', 'products-fashion-bags': 'city',
  'products-home-vacuums': 'gadget', 'products-electronics-peripherals': 'night', 'products-home-lighting': 'lamp',
};
/** 여러 카테고리에 서로 다른 곡을 나눠 준다. song.tune에 적는다. */
export function cast(songs) {
  const all = Object.keys(TUNES), left = new Set(all);
  songs.forEach(s => { s.tune = HOME[s.key]; left.delete(s.tune); });
  songs.filter(s => !s.tune).forEach((s, i) => { s.tune = [...left][0] ?? all[i % all.length]; left.delete(s.tune); });
  return songs;
}

/**
 * 박자표를 16분음표 칸으로 읽는다. 첫 마디(0)는 시작 전 마디다.
 * kick 킥, snap 스네어와 박수, tune 멜로디가 새로 울리는 세기(0~1), high 그 칸의 음 높이(0~35)
 */
export function read(id) {
  const tune = TUNES[id], n = tune.kick.length;
  return Array.from({ length: n }, (_, i) => ({
    bar: Math.floor(i / 16), step: i % 16,
    kick: Number(tune.kick[i]) / 9, snap: Number(tune.snap[i]) / 9, tune: Number(tune.tune[i]) / 9, high: parseInt(tune.high[i], 36),
  }));
}

const NOTE = { C: 0, D: 2, E: 4, F: 5, G: 7, A: 9, B: 11 };
/** 'F#m' → 가온다 언저리의 세 음 */
export function chord(name) {
  const [, n, acc, minor] = /^([A-G])(#?)(m?)$/.exec(name), root = 60 + NOTE[n] + (acc ? 1 : 0);
  return [root, root + (minor ? 3 : 4), root + 7];
}

const FIVE = [0, 2, 4, 7, 9];
/** 타일이 낼 음: 그 순간의 멜로디 음을 귀에 잘 띄는 자리(미5~미6)로 옮긴다. 조에서 튀는 음은 화음 음으로 바꾼다. */
export function pitch(id, high, chord) {
  const key = NOTE[TUNES[id].key[0]] + (TUNES[id].key[1] ? 1 : 0), ok = m => FIVE.includes((m - key + 120) % 12);
  let m = 76 + (((60 + high - 76) % 12) + 12) % 12;
  if (!ok(m)) { const near = chord.flatMap(c => [c, c + 12, c + 24]).filter(ok); m = near.reduce((a, b) => (Math.abs(b - m) < Math.abs(a - m) ? b : a), near[0] ?? m); }
  return m;
}
