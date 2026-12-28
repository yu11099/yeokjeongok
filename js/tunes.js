// 여섯 곡의 음원과, 그 음원에서 잰 박자표(js/beats.js). (test/tunes.test.mjs)
import BEATS from './beats.js';

export const TUNES = BEATS;
/** 음원은 둘로 나뉜다. back은 드럼과 베이스, lead는 멜로디. 둘을 합치면 원래 곡이다. */
export const filesOf = id => [`music/${id}.back.mp3`, `music/${id}.lead.mp3`];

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
 * slot 16분음표 칸, midi 음 높이, len 길이(칸), force 세기(0~1), slip 칸에서 실제로 벗어난 시간(초)
 */
export function read(id) {
  return TUNES[id].notes.map(([slot, midi, len, force, slip]) => ({ slot, bar: Math.floor(slot / 16), step: slot % 16, midi, len, force: force / 9, slip: slip / 1000 }));
}
/** 멜로디가 쉬는 마디에서 대신 칠 드럼 자리(0~1) */
export const drumAt = (id, slot) => Number(TUNES[id].drum[slot] ?? 0) / 9;
