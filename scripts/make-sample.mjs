// 연습용 가상 데이터. 실제 브랜드, 실제 순위, 실제 AI가 아니다.
import { writeFile } from 'node:fs/promises';
const start = Date.UTC(2026, 10, 1);
const weeks = Array.from({ length: 8 }, (_, i) => ({ week_start: new Date(start + i * 6048e5).toISOString().slice(0, 10), methodology_version: 'sample' }));
const make = (key, name, rows, seed) => ({
  key, name, url: '', weeks,
  brands: rows.map(([n, ranks], i) => ({ id: key + i, slug: n, name: n, ranks, scores: ranks.map(r => Math.round((150 - r * 13) * 10) / 10) })),
  ais: Array.from({ length: 6 }, (_, a) => ({ id: 'sample-' + a, name: `연습 AI ${a + 1}`, cells: rows.map((_, b) => ({ trials: 20, mentions: (seed * (a + 2) * (b + 3) + a * 5) % 19 })) })),
});
const songs = [
  make('sample-noodle', '가상 라면', [['구름면', [4, 4, 3, 2, 2, 1, 1, 1]], ['번개탕', [1, 1, 1, 1, 3, 3, 2, 3]], ['돌담라면', [2, 3, 4, 4, 1, 2, 4, 2]], ['호롱면', [6, 5, 5, 5, 5, 4, 3, 5]]], 7),
  make('sample-headphone', '가상 헤드폰', [['소리결', [1, 2, 2, 1, 1, 3, 3, 2]], ['먹먹', [3, 1, 1, 2, 4, 2, 1, 1]], ['온음', [5, 5, 3, 3, 2, 1, 2, 4]], ['귓속말', [7, 6, 6, 4, 3, 5, 5, 3]]], 5),
  make('sample-snack', '가상 과자', [['바삭산', [2, 2, 1, 1, 1, 1, 2, 1]], ['달곰이', [1, 1, 2, 3, 3, 2, 1, 2]], ['콩알단', [4, 3, 3, 2, 2, 4, 4, 3]], ['소금별', [5, 6, 5, 5, 4, 3, 3, 4]]], 11),
];
await writeFile(new URL('../data/songs.json', import.meta.url), JSON.stringify({ source: 'sample', week_start: weeks[7].week_start, songs }, null, 1) + '\n');
