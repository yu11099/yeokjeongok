// 직접 지은 여섯 곡. 소리·화면과 분리된 악보만 둔다. (test/tunes.test.mjs)
//
// 읽는 법
//   한 줄이 한 마디, 빈칸으로 나눈 네 덩이가 네 박. 한 박 안은 쉼표로 나눈다(두 개면 8분, 네 개면 16분).
//   음 이름은 그 순간 새로 치는 음, '-'는 앞 음을 끌기, 'x'는 쉼.
//   16마디(여덟 주) + 6마디(AI 여섯 곳). 여덟 주는 두 마디씩 A A' A2 A2' B B' C C' 로 자란다.
//   두 마디째의 마지막 박은 줄이 자리를 바꾸는 시간이라 타일이 없다. 거기 적은 음은 앞 타일에 딸려 나온다.
// 반주
//   16칸이 한 마디. k 킥, s 스네어, h 하이햇(o는 열린 소리), b 베이스(r 근음 f 다섯째 o 옥타브), c 화음(x) 또는 분산화음(0~3)
//   배열은 단계 순서다. 비어 있으면 앞 단계를 이어 쓴다.

export const TUNES = {
  // 신발: 걸음에 맞춰 튀는 펑크
  walk: {
    bpm: 112, lead: 'pluck', comp: 'clav', bass: 'round', drums: 'tight',
    chords: 'Am7 D7 Am7 D7,G Am7 D7 Am7 G FM7 G Em7 Am7 FM7 G Am7 D7 Am7 D7 Am7 G FM7,G Am7',
    melody: [
      'e5,- e5,d5 -,c5 d5,-', 'a4,- c5,d5 -,- x',
      'e5,- e5,g5 -,e5 d5,-', 'c5,- d5,a4 -,- g4,a4',
      'e5,e5 -,e5,d5,- -,c5 d5,e5', 'a4,a4 c5,d5 -,c5 x',
      'e5,e5 -,e5,g5,- -,e5 d5,e5', 'g5,e5 d5,c5 a4,- e5,g5',
      'a5,g5 a5,e5 -,f5 g5,a5', 'b5,a5 b5,g5 -,e5,d5,- x',
      'g5,f#5 g5,d5 -,e5 f#5,g5', 'a5,g5 e5,d5 c5,d5 e5,g5',
      'a5,a5,-,g5 a5,-,c6,- a5,g5 e5,g5', 'b5,b5,-,a5 b5,-,d6,- b5,a5 x',
      'c6,c6,-,b5 c6,-,e6,- c6,b5 a5,g5', 'a5,a5,-,g5 a5,-,c6,- d6,- x',
      'e5,e5 d5,c5 d5,e5 a4,-', 'a4,c5 d5,e5 d5,c5 d5,-', 'e5,e5 d5,c5 d5,e5 g5,-',
      'g5,e5 d5,c5 a4,c5 d5,-', 'a5,g5 a5,e5 g5,a5 b5,-', 'a5,g5 e5,d5 c5,d5 a4,-',
    ],
    k: ['x.......x.......', 'x.....x.x.......', 'x..x..x.x.....x.', 'x..x..x.x..x..x.'],
    s: ['', '....x.......x...', '....x.......x..g', '....x..g.g..x..g'],
    h: ['..x...x...x...x.', 'x.x.x.x.x.x.x.x.', 'x.xxx.o.x.xxx.o.', 'xxxxxxo.xxxxxxo.'],
    b: ['r.....r.r.......', 'r..r..o.r....fo.', 'r..r..o.r..r.fo.', 'r.or..o.r.or.fo.'],
    c: ['....x.......x...', '..x..x....x..x..', '..x..x..x.x..x..', 'x.x..x..x.x..x.x'],
  },
  // 산: 넓게 트인 다섯 음의 행진
  ridge: {
    bpm: 96, lead: 'horn', comp: 'strings', bass: 'round', drums: 'big',
    chords: 'D G D A D G D A Bm G D A G D Bm A D G Bm A G,A D',
    melody: [
      'a4,- d5,- e5,f#5 -,e5', 'd5,- b4,- -,a4 x',
      'a4,- d5,- f#5,a5 -,f#5', 'e5,- -,d5 e5,- a4,b4',
      'a4,b4 d5,- e5,f#5 a5,f#5', 'b5,a5 f#5,- e5,d5 x',
      'a4,b4 d5,e5 f#5,- a5,b5', 'a5,f#5 e5,- d5,e5 a5,b5',
      'd6,d6 b5,a5 f#5,a5 b5,-', 'b5,a5 f#5,e5 d5,e5 x',
      'a5,a5 f#5,e5 d5,e5 f#5,-', 'e5,f#5 a5,b5 a5,e5 a5,b5',
      'd6,-,b5,d6 b5,a5 b5,-,a5,b5 a5,f#5', 'a5,-,f#5,a5 f#5,e5 d5,- x',
      'd6,-,b5,d6 e6,d6 b5,-,a5,b5 a5,f#5', 'e5,-,f#5,a5 b5,a5 e5,- a5,b5',
      'a4,d5 e5,f#5 a5,f#5 e5,-', 'd5,e5 d5,b4 a4,b4 d5,-', 'b4,d5 e5,f#5 a5,b5 a5,-',
      'a5,f#5 e5,d5 e5,f#5 e5,-', 'd6,b5 a5,f#5 e5,f#5 a5,-', 'b5,a5 f#5,e5 d5,e5 d5,-',
    ],
    k: ['x.......x.......', 'x.....x.x.......', 'x.....x.x...x.x.', 'x..x..x.x..x..x.'],
    s: ['', '....x.......x...', '....x.......x.xx', '....x..x....x.xx'],
    h: ['', '....x.......x...', 'x...x...x...x...', 'x.x.x.x.x.x.x.x.'],
    b: ['r.......r.......', 'r.......r...f...', 'r...r...r...f...', 'r.r.r.r.r.r.f.o.'],
    c: ['hold'],
  },
  // 핸드백: 밤거리의 시티팝
  city: {
    bpm: 104, lead: 'glass', comp: 'keys', bass: 'round', drums: 'soft',
    chords: 'FM7 Dm7 Gm7 C7 FM7 Dm7 Gm7 C7 BbM7 Am7 Gm7 C7 BbM7 C Am7 Dm7 FM7 Dm7 Gm7 C7 BbM7,C FM7',
    melody: [
      'c5,e5 a5,- -,g5 e5,-', 'f5,- -,e5 c5,- x',
      'd5,f5 a5,- -,g5 f5,-', 'e5,- -,d5 g5,- c5,e5',
      'c5,e5 a5,a5 -,g5 a5,g5', 'f5,e5 -,c5 d5,e5 x',
      'd5,f5 a5,a5 -,g5 a5,bb5', 'a5,g5 -,e5 d5,g5 a5,c6',
      'd6,d6 c6,a5 -,f5 a5,c6', 'c6,b5 a5,g5 -,e5,g5,- x',
      'bb5,bb5 a5,f5 -,d5 f5,a5', 'bb5,a5 g5,e5 g5,bb5 a5,c6',
      'd6,-,c6,d6 -,a5 c6,-,a5,c6 a5,f5', 'e6,-,d6,e6 -,c6 g5,c6 x',
      'c6,-,a5,c6 -,g5 a5,-,g5,a5 g5,e5', 'f5,-,g5,a5 c6,a5 d6,- a5,c6',
      'c5,e5 a5,g5 a5,g5 e5,-', 'f5,e5 c5,d5 e5,f5 a5,-', 'd5,f5 a5,g5 a5,bb5 a5,-',
      'g5,e5 d5,e5 g5,bb5 c6,-', 'd6,c6 a5,f5 g5,a5 c6,-', 'a5,g5 e5,c5 d5,e5 f5,-',
    ],
    k: ['x.........x.....', 'x.....x...x.....', 'x.....xx..x.....', 'x..x..x...x..x..'],
    s: ['', '....x.......x...', '....x.......x...', '....x..g....x.g.'],
    h: ['x...x...x...x...', 'x.x.x.x.x.x.x.x.', 'x.x.x.o.x.x.x.o.', 'xxx.xxo.xxx.xxo.'],
    b: ['r.........f.....', 'r..r....f..r....', 'r..r..o.f..r..o.', 'r.rr..o.f.rr..of'],
    c: ['x...............', 'x..x......x.....', 'x..x..x...x..x..', 'x..x..x...x..x..'],
  },
  // 청소기: 부지런한 기계의 장난스러운 행진
  gadget: {
    bpm: 126, lead: 'chip', comp: 'blip', bass: 'square', drums: 'tight',
    chords: 'C G7 G7 C C G7 G7 C F C D7 G7 C Am F,G7 C C G7 C G7 F,G7 C',
    melody: [
      'g5,- e5,- f5,f#5 g5,-', 'd5,- b4,- g4,- x',
      'f5,- d5,- e5,f5 d5,-', 'e5,- c5,- c5,- g4,b4',
      'g5,g5 e5,e5 f5,f#5 g5,-', 'd5,e5 d5,b4 g4,- x',
      'f5,f5 d5,d5 e5,f5 d5,-', 'e5,g5 e5,c5 c5,- f5,f#5',
      'a5,c6 a5,f5 a5,g5,f5,- a5,-', 'g5,c6 g5,e5 g5,- x',
      'f#5,a5 f#5,d5 f#5,e5,d5,- f#5,-', 'g5,b5 d6,b5 g5,- g5,b5',
      'c6,-,b5,c6 g5,e5 g5,-,f#5,g5 e5,c5', 'a5,-,g#5,a5 e5,c5 a5,- x',
      'f5,-,e5,f5 a5,c6 b5,-,a#5,b5 d6,b5', 'c6,-,g5,e5 c5,e5 c6,- g5,g5',
      'g5,e5 f5,f#5 g5,e5 c5,-', 'd5,b4 c5,d5 f5,d5 b4,-', 'g5,e5 f5,f#5 g5,c6 g5,-',
      'f5,d5 e5,f5 b5,a5 g5,-', 'a5,c6 a5,f5 b5,d6 b5,-', 'c6,g5 e5,g5 b5,b5 c6,-',
    ],
    k: ['x.......x.......', 'x...x...x...x...', 'x...x...x...x...', 'x...x...x..xx...'],
    s: ['', '....x.......x...', '....x.......x...', '..x...x...x...xx'],
    h: ['', '..x...x...x...x.', 'x.x.x.x.x.x.x.x.', 'xxx.xxx.xxx.xxx.'],
    b: ['r.......f.......', 'r...f...r...f...', 'r...f...r...f...', 'r.o.f.o.r.o.f.o.'],
    c: ['....x.......x...', '..x...x...x...x.', '..x...x...x...x.', '..x...x...x...x.'],
  },
  // 키보드: 새벽의 어두운 신스
  night: {
    bpm: 134, lead: 'saw', comp: 'seq', bass: 'growl', drums: 'club',
    chords: 'Em C G D Em C G D C D Am B7 Em C G B7 Em C G D C,D Em',
    melody: [
      'b4,b4 e5,- -,g5 f#5,-', 'e5,- -,d5 e5,- x',
      'b4,b4 d5,- -,g5 a5,-', 'f#5,- -,e5 d5,- b4,d5',
      'e5,b4 e5,g5 -,g5 f#5,e5', 'g5,e5 -,d5 e5,g5 x',
      'g5,d5 g5,b5 -,b5 a5,g5', 'a5,f#5 -,e5 d5,f#5 g5,a5',
      'b5,g5 e5,g5 b5,g5 e5,g5', 'a5,f#5 d5,f#5 a5,- x',
      'c6,a5 e5,a5 c6,a5 e5,a5', 'b5,f#5 d#5,f#5 b5,- b5,d6',
      'e6,-,d6,e6 b5,g5 e6,-,d6,e6 b5,d6', 'e6,-,d6,b5 g5,b5 c6,- x',
      'd6,-,b5,d6 g5,b5 d6,-,b5,d6 g5,a5', 'b5,-,a5,f#5 d#5,f#5 b5,- b4,d#5',
      'b4,e5 g5,f#5 g5,f#5 e5,-', 'e5,g5 b5,a5 g5,d5 e5,-', 'b4,d5 g5,a5 b5,a5 g5,-',
      'a5,f#5 d5,e5 f#5,g5 a5,-', 'g5,e5 g5,c6 a5,f#5 d6,-', 'b5,g5 f#5,e5 b4,d5 e5,-',
    ],
    k: ['x.......x.......', 'x...x...x...x...', 'x...x...x...x...', 'x...x...x...x.x.'],
    s: ['', '....x.......x...', '....x.......x...', '....x.......x..x'],
    h: ['..x...x...x...x.', '..o...o...o...o.', 'x.o.x.o.x.o.x.o.', 'xxoxxxoxxxoxxxox'],
    b: ['r.......r.......', 'r.r.r.r.r.r.r.r.', '..rr..rr..rr..rr', 'r.rrr.rrr.rrr.or'],
    c: ['0.1.2.1.0.1.2.1.', '0.1.2.1.3.1.2.1.', '0121012101210121', '0123012301230123'],
  },
  // 조명: 불을 하나씩 끄는 밤의 오르골
  lamp: {
    bpm: 84, lead: 'bell', comp: 'pad', bass: 'round', drums: 'soft',
    chords: 'AM7 F#m7 DM7 E AM7 F#m7 DM7 E F#m7 C#m7 DM7 E DM7 E C#m7 F#m7 AM7 F#m7 DM7 E DM7,E AM7',
    melody: [
      'e5,- c#5,e5 -,- g#5,a5', 'f#5,- e5,c#5 -,- x',
      'f#5,- d5,f#5 -,- a5,b5', 'g#5,- e5,b4 -,- c#5,d5',
      'e5,a5 g#5,e5 -,c#5 e5,g#5', 'a5,g#5 f#5,- c#5,e5 x',
      'f#5,a5 g#5,f#5 -,d5 f#5,a5', 'b5,a5 g#5,- e5,f#5 g#5,b5',
      'c#6,- b5,a5 g#5,a5 c#6,b5', 'g#5,b5 g#5,e5 c#5,e5 x',
      'a5,- g#5,f#5 e5,f#5 a5,g#5', 'b5,g#5 e5,g#5 b5,d6 c#6,b5',
      'c#6,-,a5,c#6 d6,c#6 a5,-,f#5,a5 b5,a5', 'b5,-,g#5,b5 c#6,b5 e5,- x',
      'b5,-,g#5,b5 c#6,b5 g#5,-,e5,g#5 b5,e6', 'c#6,-,a5,g#5 f#5,a5 c#6,- b5,c#6',
      'e5,a5 g#5,e5 c#5,e5 g#5,-', 'f#5,a5 g#5,f#5 e5,c#5 e5,-', 'f#5,a5 c#6,a5 f#5,e5 f#5,-',
      'g#5,b5 a5,g#5 e5,f#5 g#5,-', 'a5,c#6 b5,a5 g#5,b5 d6,-', 'c#6,b5 a5,e5 c#5,e5 a5,-',
    ],
    k: ['', 'x.........x.....', 'x......x..x.....', 'x......x..x..x..'],
    s: ['', '....x.......x...', '....x.......x...', '....x.......x..g'],
    h: ['', '..x...x...x...x.', 'x.x.x.x.x.x.x.x.', 'x.xxx.x.x.xxx.x.'],
    b: ['r...............', 'r.........f.....', 'r......r..f.....', 'r......r..f..o..'],
    c: ['hold'],
  },
};

// 곡의 분위기는 카테고리에 붙는다. 여기 없는 카테고리는 이번 주에 쓰이지 않은 곡을 받는다.
const HOME = {
  'products-fashion-shoes': 'walk', 'places-travel-mountains': 'ridge', 'products-fashion-bags': 'city',
  'products-home-vacuums': 'gadget', 'products-electronics-peripherals': 'night', 'products-home-lighting': 'lamp',
};
/** 여러 곡에 서로 다른 멜로디를 나눠 준다. song.tune에 적는다. */
export function cast(songs) {
  const left = new Set(Object.keys(TUNES));
  songs.forEach(s => { s.tune = HOME[s.key]; left.delete(s.tune); });
  songs.filter(s => !s.tune).forEach((s, i) => { s.tune = [...left][0] ?? Object.keys(TUNES)[i % 6]; left.delete(s.tune); });
  return songs;
}

const STEP = { c: 0, d: 2, e: 4, f: 5, g: 7, a: 9, b: 11 };
export const midi = name => {
  const [, n, acc, o] = /^([a-g])([#b]?)(\d)$/.exec(name);
  return STEP[n] + (acc === '#' ? 1 : acc === 'b' ? -1 : 0) + (Number(o) + 1) * 12;
};
const KIND = { '': [0, 4, 7], m: [0, 3, 7], 7: [0, 4, 7, 10], m7: [0, 3, 7, 10], M7: [0, 4, 7, 11] };
/** 'F#m7' → 가온다 언저리의 근음과 구성음 */
export function chord(name) {
  const [, n, acc, kind] = /^([A-G])([#b]?)(.*)$/.exec(name);
  const root = 48 + (STEP[n.toLowerCase()] + (acc === '#' ? 1 : acc === 'b' ? 11 : 0)) % 12;
  return { root, notes: KIND[kind].map(d => root + d) };
}

/** 한 곡을 읽어 [{bar, step, midi, len}]와 마디별 화음으로. step과 len은 16분음표 단위. */
export function read(id) {
  const tune = TUNES[id], notes = [];
  let open = null;
  tune.melody.forEach((line, bar) => line.split(' ').forEach((beat, q) => {
    const parts = beat.split(',');
    parts.forEach((x, i) => {
      const step = q * 4 + (i * 4) / parts.length, at = bar * 16 + step;
      if (x === '-') return;
      if (open) { open.len = at - open.at; open = null; }
      if (x !== 'x') { open = { at, bar, step, midi: midi(x), len: 4 }; notes.push(open); }
    });
  }));
  if (open) open.len = tune.melody.length * 16 - open.at;
  const chords = tune.chords.split(' ').map(b => b.split(',').map(chord));
  return { tune, notes, chords };
}
