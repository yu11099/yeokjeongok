// 여섯 곡의 음원과, 그 음원에서 잰 박자표(js/beats.js). (test/tunes.test.mjs)
import BEATS from './beats.js';

export const TUNES = BEATS;
/** 반주(드럼, 베이스, 화음). 노래 멜로디는 빠져 있고, 그 자리를 타일이 피아노로 채운다. */
export const fileOf = id => `music/${id}.mp3`;
/** 녹음된 피아노 음. 사이의 음은 가장 가까운 것을 높이거나 낮춰 쓴다. */
export const PIANO = [57, 60, 63, 66, 69, 72, 75, 78, 81, 84, 87, 90];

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
 * 받아 적은 멜로디를 읽는다. 첫 마디(0)는 시작 전 마디다.
 * slot 16분음표 칸, midi 음 높이, len 길이(칸), force 세기(0~1)
 */
export function read(id) {
  return TUNES[id].notes.map(([slot, midi, len, force]) => ({ slot, bar: Math.floor(slot / 16), step: slot % 16, midi, len, force: force / 9 }));
}
