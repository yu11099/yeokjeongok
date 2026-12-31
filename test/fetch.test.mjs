import test from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import { spawn } from 'node:child_process';
import { readFile, writeFile, mkdtemp } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

const weeks = Array.from({ length: 8 }, (_, i) => ({ week_start: `2026-1${i < 5 ? 1 : 2}-0${i + 1}`, methodology_version: '7.2' }));
const names = ['가', '나', '다', '라', '마'];
const rank = (e, w) => ((e + (w % 2 && e < 2 ? (e ? -1 : 1) : 0)) + 1);
const meta = { week_start: '2026-12-08', methodology_version: '7.2' };
const history = key => ({ meta, category: { key, name_ko: key }, weeks, entities: names.map((n, i) => ({ id: 'e' + i, slug: n, name: n, current_rank: rank(i, 7) })), points: weeks.flatMap((w, wi) => names.map((_, i) => ({ week_start: w.week_start, entity_id: 'e' + i, rank: rank(i, wi), score: 100 - 10 * rank(i, wi) }))) });
const matrix = { meta, window: {}, surfaces: [{ model_id: 'm1', name: 'A' }], rows: names.map((n, i) => ({ id: 'e' + i, cells: [{ model_id: 'm1', trials: 20, mentions: i }] })) };

const RUNS = status => ({ runs: [{ week_start: weeks[7].week_start, scope: 'national', status }] });
async function run(handler) {
  const srv = http.createServer(handler).listen(0); await new Promise(r => srv.once('listening', r));
  const out = join(await mkdtemp(join(tmpdir(), 'yj-')), 'songs.json'); await writeFile(out, 'OLD');
  const p = spawn(process.execPath, [new URL('../scripts/fetch-genrank.mjs', import.meta.url).pathname], { env: { ...process.env, GENRANK_API_KEY: 'test-only', GENRANK_BASE: `http://127.0.0.1:${srv.address().port}`, GENRANK_GAP_MS: '0', GENRANK_OUT: out, HTTPS_PROXY: '', HTTP_PROXY: '' } });
  const code = await new Promise(r => p.on('close', r)); srv.close();
  return { code, text: await readFile(out, 'utf8') };
}
const send = (res, s, b, h = {}) => { res.writeHead(s, { 'content-type': 'application/json', ...h }); res.end(JSON.stringify(b)); };

test('한 번 503이 나도 다시 물어 저장한다. 값은 그대로다', async () => {
  let failed = false;
  const r = await run((q, res) => {
    assert.equal(q.headers.authorization, 'Bearer test-only');
    if (!failed) { failed = true; return send(res, 503, { code: 'UNAVAILABLE' }, { 'retry-after': '1' }); }
    if (q.url.startsWith('/runs')) return send(res, 200, RUNS('completed'));
    const key = q.url.split('/')[2]; send(res, 200, q.url.includes('/history') ? history(key) : matrix);
  });
  assert.equal(r.code, 0); const d = JSON.parse(r.text);
  assert.equal(d.source, 'genrank'); assert.equal(d.songs.length, 6); assert.equal(d.week_start, '2026-12-08');
  assert.deepEqual(d.songs[0].brands[0].ranks, [1, 2, 1, 2, 1, 2, 1, 2]);
  assert.ok(!r.text.includes('test-only'), '키가 파일에 남지 않는다');
});
test('한도를 다 쓰면 기존 파일을 지킨다', async () => {
  const r = await run((_, res) => send(res, 429, { code: 'QUOTA_EXCEEDED' }));
  assert.equal(r.code, 1); assert.equal(r.text, 'OLD');
});
test('빈 응답이면 기존 파일을 지킨다', async () => {
  const r = await run((q, res) => send(res, 200, q.url.startsWith('/runs') ? RUNS('completed') : { ...history('x'), entities: [], points: [] }));
  assert.equal(r.code, 1); assert.equal(r.text, 'OLD');
});
test('측정이 끝나지 않은 주면 기존 파일을 지킨다', async () => {
  const r = await run((q, res) => send(res, 200, q.url.startsWith('/runs') ? RUNS('running') : q.url.includes('/history') ? history('x') : matrix));
  assert.equal(r.code, 1); assert.equal(r.text, 'OLD');
});
test('비슷한 이름은 한 곡에 함께 나오지 않는다', async () => {
  const { alike } = await import('../scripts/pick.mjs');
  assert.ok(alike('Orion Pocachip Original', '포카칩')); assert.ok(alike('신라면', '신라면 더 레드'));
  assert.ok(!alike('프라다', 'Chanel')); assert.ok(!alike('아디다스 Samba OG', '아식스 젤 카야노'));
});

test('질문별 이름은 AI마다 나온 횟수를 더한 것이다', async () => {
  const { tellSaid } = await import('../scripts/pick.mjs');
  const cell = (model_id, entity_id, mentions) => ({ model_id, entity_id, trials: 4, mentions });
  const r = tellSaid({ entities: ['x', 'y', 'z'].map(id => ({ id, slug: id, name: id })), cells_4w: { cells: [cell('m1', 'x', 1), cell('m2', 'x', 2), cell('m1', 'y', 4), cell('m2', 'z', 0)] } });
  assert.deepEqual([r.trials, r.ais], [8, 2]); assert.deepEqual(r.names.map(n => [n.id, n.n, n.ais]), [['y', 4, 1], ['x', 3, 2]]);
});
