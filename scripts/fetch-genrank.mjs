// GenRank.com API v2 → data/songs.json. 주 1회 실행한다.
//   GENRANK_API_KEY=... node scripts/fetch-genrank.mjs
// 키는 환경 변수로만 읽는다. 하나라도 이상하면 기존 파일을 그대로 둔다.
import { readFile, writeFile, rename } from 'node:fs/promises';
import { pickSong, tellSaid } from './pick.mjs';

const KEY = process.env.GENRANK_API_KEY;
const BASE = process.env.GENRANK_BASE ?? 'https://www.genrank.com/api/v2';
const GAP = Number(process.env.GENRANK_GAP_MS ?? 6500);      // 기본 키 한도: 분당 10회
const OUT = process.env.GENRANK_OUT ?? new URL('../data/songs.json', import.meta.url);
const KEEP = 6;
if (!KEY) { console.error('GENRANK_API_KEY가 없습니다.'); process.exit(1); }

const wait = ms => new Promise(r => setTimeout(r, ms));
let calls = 0;
async function get(path) {
  for (let tries = 0; ; tries++) {
    if (calls++) await wait(GAP);
    const r = await fetch(BASE + path, { headers: { Authorization: `Bearer ${KEY}` }, signal: AbortSignal.timeout(20000) }).catch(e => ({ ok: false, status: 0, e }));
    if (r.ok) return r.json();
    const body = r.json ? await r.json().catch(() => ({})) : {};
    if (body.code === 'QUOTA_EXCEEDED') throw new Error('오늘 호출 한도를 다 썼습니다.');
    if (r.status === 404) return null;
    if (tries >= 2 || (r.status && r.status !== 429 && r.status < 500)) throw new Error(`${path} 실패 (${r.status} ${body.code ?? ''})`);
    await wait(Math.min(60, Number(r.headers?.get?.('retry-after')) || 5) * (GAP ? 1000 : 1));
  }
}

/** 질문마다 최근 4주 동안 AI들이 말한 이름을 센다. 한 번에 물어 분당 한도를 아낀다. 못 받아도 곡은 그대로 만든다. */
async function askAll(songs) {
  const slugs = songs.flatMap(s => s.questions.map(q => q.slug));
  if (!slugs.length) return;
  const r = await get(`/questions/results?slugs=${slugs.map(encodeURIComponent).join(',')}&language=ko`).catch(e => { console.log('질문별 답변 없음', e.message); return null; });
  for (const s of songs) for (const q of s.questions) {
    const x = r?.results?.find(y => y.question.slug === q.slug);
    if (x?.cells_4w?.cells?.length) q.said = tellSaid(x);
  }
}

const list = JSON.parse(await readFile(new URL('./categories.json', import.meta.url), 'utf8'));
try {
  // 측정이 끝난(completed) 주의 수치만 확정값이다. 아직이면 지난 파일을 그대로 둔다.
  const { runs } = await get('/runs?language=ko&weeks=4');
  const done = new Set(runs.filter(r => r.scope === 'national' && r.status === 'completed').map(r => r.week_start));
  runs.forEach(r => console.log('측정', r.week_start, r.scope, r.status));
  const found = [];
  for (const { key, skip } of list) {
    const h = await get(`/categories/${key}/history?language=ko&weeks=8&top=10`);
    const s = h && pickSong(h, null, { skip });
    if (h && !done.has(h.weeks.at(-1).week_start)) throw new Error(`${h.weeks.at(-1).week_start} 주 측정이 아직 끝나지 않았습니다.`);
    console.log(key, s ? `역전 ${s.flips}번` : '건너뜀');
    if (s) found.push({ h, s, skip });
  }
  const songs = [], wide = {};
  for (const { h, s, skip } of found.sort((a, b) => b.s.flips - a.s.flips).slice(0, KEEP)) {
    const m = await get(`/categories/${s.key}/matrix?language=ko&limit=50`);
    if (!m?.surfaces?.length || !m?.rows?.length) continue;
    // 순위가 나온 실제 질문. 못 받아도 곡은 만든다.
    const q = await get(`/categories/${s.key}/questions?language=ko&limit=50`).catch(() => null);
    const questions = (q?.questions ?? []).filter(x => x.status === 'active').sort((a, b) => (b.rank?.score ?? 0) - (a.rank?.score ?? 0)).slice(0, 4).map(x => ({ slug: x.slug, text: x.text }));
    songs.push({ ...pickSong(h, m, { skip }), questions, meta: h.meta });
    // 의외인 사실을 찾을 때 쓰는 상위 50개 이름의 언급 수와, 첫 주와 마지막 주의 상위 10개
    const ten = w => h.points.filter(p => p.week_start === w && p.rank <= 10).map(p => p.entity_id);
    wide[s.key] = {
      ais: m.surfaces.map((a, i) => ({ name: a.name, trials: m.rows[0].cells[i]?.trials ?? 0 })),
      rows: m.rows.map(r => ({ id: r.id, slug: r.slug, name: r.name, rank: r.rank, mentions: r.cells.map(c => c.mentions) })),
      first: ten(h.weeks[0].week_start), last: ten(h.weeks.at(-1).week_start),
      // 주마다의 상위 10개 이름. 1위가 얼마나 자주 바뀌는지 셀 때 쓴다
      tops: h.weeks.map(w => h.points.filter(p => p.week_start === w.week_start && p.rank <= 10).sort((a, b) => a.rank - b.rank).map(p => p.entity_id)),
      names: Object.fromEntries(h.entities.map(e => [e.id, { slug: e.slug, name: e.name }])),
    };
  }
  await askAll(songs);
  if (!songs.length) throw new Error('쓸 수 있는 곡이 없습니다.');
  const weeks = new Set(songs.map(s => s.meta.week_start));
  if (weeks.size !== 1) throw new Error('곡마다 측정 주가 다릅니다. 잠시 뒤 다시 실행하세요.');
  const out = { source: 'genrank', week_start: [...weeks][0], methodology_version: songs[0].meta.methodology_version, generated_at: new Date().toISOString(), songs: songs.map(({ meta, ...s }) => s) };
  const tmp = String(OUT.pathname ? decodeURIComponent(OUT.pathname) : OUT) + '.tmp';
  await writeFile(tmp, JSON.stringify(out, null, 1) + '\n');
  await writeFile(tmp.replace(/songs\.json\.tmp$/, 'wide.json'), JSON.stringify({ week_start: out.week_start, songs: wide }) + '\n');
  await rename(tmp, tmp.slice(0, -4));
  console.log(`${songs.length}곡 저장, API ${calls}회 호출`);
} catch (e) {
  console.error(e.message, '기존 데이터를 유지합니다.');
  process.exit(1);
}
