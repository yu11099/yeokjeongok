import { buildChart, judge, tally, mostSplit, josa, WINDOW } from './chart.js';
import { Score, STARS, BONUS } from './score.js';
import { Band } from './audio.js';
import { Stage, COLORS } from './stage.js';

const $ = id => document.getElementById(id);
const band = new Band();
const calm = matchMedia('(prefers-reduced-motion:reduce)').matches;
const stage = new Stage($('stage'), calm);
const store = {
  get(k) { try { return localStorage.getItem('yj-' + k); } catch { return null; } },
  set(k, v) { try { localStorage.setItem('yj-' + k, v); } catch { /* 저장 불가 환경 */ } },
};

let data, song, chart, mode = 'home', auto = false, score = new Score(), offset = 0, shown = '';
const show = id => ['home', 'hud', 'result', 'paused'].forEach(x => { $(x).hidden = x !== id; });
const day = iso => { const [, m, d] = iso.split('-').map(Number); return `${m}월 ${d}일`; };

// ── 데이터 ─────────────────────────────────────────────
async function load() {
  $('retry').hidden = true;
  $('status').hidden = false;
  $('status').textContent = '곡을 불러오는 중입니다';
  const slow = setTimeout(() => { $('status').textContent = '응답이 늦어지고 있습니다. 조금만 기다려 주세요'; }, 3000);
  const cut = new AbortController();
  const limit = setTimeout(() => cut.abort(), 12000);
  try {
    const r = await fetch('data/songs.json', { signal: cut.signal });
    if (!r.ok) throw new Error('HTTP ' + r.status);
    data = await r.json();
    if (!data.songs?.length) throw new Error('empty');
    $('status').hidden = true;
    ready();
  } catch (e) {
    $('status').textContent = e.message === 'empty'
      ? '이번 주에는 순위가 뒤집힌 곡이 없습니다. 다음 주에 다시 와 주세요'
      : '곡을 불러오지 못했습니다. 인터넷 연결을 확인해 주세요';
    $('retry').hidden = false;
  } finally { clearTimeout(slow); clearTimeout(limit); }
}

function ready() {
  const want = location.hash.slice(1);
  data.songs.forEach((s, i) => {
    const l = document.createElement('label'), inp = document.createElement('input'), sp = document.createElement('span'), sm = document.createElement('small');
    Object.assign(inp, { type: 'radio', name: 'song', value: s.key, id: 'song-' + i });
    inp.checked = s.key === want || (i === 0 && !data.songs.some(x => x.key === want));
    inp.onchange = () => pick(s.key);
    sm.textContent = `역전 ${buildChart(s).flips.length}번`;
    sp.append(s.name, sm); l.append(inp, sp); $('songs').append(l);
    if (inp.checked) pick(s.key, true);
  });
  $('ready').hidden = false;
}

function source(el) {
  el.textContent = '';
  if (data.source !== 'genrank') {
    el.textContent = '지금은 연습용 가상 데이터입니다. 브랜드, 순위, AI 이름이 모두 지어낸 값입니다.';
    return;
  }
  const a = document.createElement('a');
  a.href = song.url; a.textContent = '출처: GenRank.com'; a.rel = 'noopener'; a.target = '_blank';
  const late = (Date.now() - new Date(data.week_start + 'T00:00:00+09:00')) / 864e5 > 9;
  el.append(a, ` · ${day(data.week_start)} 주 측정. AI가 추천한 순위이며 품질이나 판매 순위가 아닙니다. 상위 10개 중 순서가 가장 많이 바뀐 넷을 골랐습니다.`
    + (late ? ' 새 측정값을 아직 받지 못해 지난 데이터로 연주합니다.' : ''));
}

function pick(key, first) {
  song = data.songs.find(s => s.key === key);
  chart = buildChart(song, level());
  if (!first) history.replaceState(null, '', '#' + key);
  source($('source'));
}
const level = () => document.querySelector('[name=level]:checked').value;

// ── 연주 ───────────────────────────────────────────────
async function begin(listen) {
  auto = listen; score = new Score(); shown = '';
  chart = buildChart(song, level());
  try { await band.open(); } catch { /* 소리가 막혀도 아래에서 확인 */ }
  if (band.ctx?.state !== 'running') { $('status').hidden = false; $('status').textContent = '소리를 켤 수 없습니다. 한 번 더 눌러 주세요'; return; }
  band.start(chart);
  if (auto) chart.notes.forEach(n => band.play(n, n.t));
  stage.clear(); mode = 'play'; show('hud'); scrollTo(0, 0);
}

const clock = () => band.now() - offset / 1000;

const buzz = ms => { if (!calm) navigator.vibrate?.(ms); };

function press(lane) {
  if (mode !== 'play' || auto) return;
  const t = clock(), bonus = score.inBonus(t);
  const n = judge(chart.notes, bonus ? null : lane, t);
  if (n) { band.play(n, undefined, n.hit === 'perfect'); strike(n, lane, t); return; }
  if (bonus) { score.drum(); band.drum(lane); stage.drum(lane); buzz(8); return; }
  stage.empty(lane); band.thud();
}

/** 타일을 맞힌 뒤의 점수와 효과. 듣기만 할 때도 같은 길을 지난다. */
function strike(n, lane, t) {
  const bonus = score.inBonus(t), r = score.hit(n, t);
  stage.hit(n, lane, { gain: r.gain, bonus });
  buzz(n.gold ? 35 : n.star ? 25 : 12);
  if (n.star && !bonus) band.star(r.start ? STARS : score.stars);
  if (r.start) { band.bonus(BONUS); stage.shout('보너스 타임'); buzz([40, 40, 80]); }
  else if (r.up) stage.shout(`점수 ${score.times}배`);
}

function frame() {
  requestAnimationFrame(frame);
  if (!chart || mode === 'result' || mode === 'paused') return;
  if (mode === 'home') {
    const from = Math.max(0, (chart.flips[0]?.t ?? 6) - 2.4);
    const t = calm ? from : from + (performance.now() / 1000 * .6) % (chart.tail - from);
    stage.draw(song, chart, t, false);
    return;
  }
  const t = clock();
  for (const n of chart.notes) {
    if (n.t > t + .01) break;
    if (n.hit) continue;
    if (auto) { n.hit = 'perfect'; strike(n, n.lane, t); }
    else if (t - n.t > WINDOW.good && score.pass(n, t)) { stage.miss(); band.crack(); }
  }
  stage.draw(song, chart, t, true, { bonus: score.left(t), combo: score.combo, times: score.times });
  hud(t);
  if (t > chart.end + .8) finish();
}

function hud(t) {
  $('bar').style.transform = `scaleX(${Math.max(0, Math.min(1, t / chart.end))})`;
  $('points').textContent = score.points.toLocaleString('ko-KR');
  const full = score.left(t);
  $('gauge').style.setProperty('--full', full || score.stars / STARS);
  $('gauge').classList.toggle('hot', full > 0);
  $('gauge').setAttribute('aria-label', full ? '보너스 타임' : `별 ${score.stars}개, ${STARS}개를 모으면 보너스 타임`);
  const s = chart.sections.findLast(x => x.t <= t + .05) ?? chart.sections[0];
  $('where').textContent = s.kind === 'week' ? `${day(song.weeks[s.week].week_start)} 주` : `${song.ais[s.ai].name}의 한 마디`;
  let say = '';
  const f = chart.flips.filter(x => t > x.t - .5 && t < x.t + 1.5);
  if (full) say = '아무 줄이나 마구 두드리세요';
  else if (f.length) say = `${josa(song.brands[f[0].up].name, '이', '가')} ${josa(song.brands[f[0].down].name, '을', '를')} 앞질렀다`;
  else if (t < chart.lead) say = auto ? '듣기만 하는 중입니다' : '준비';
  else if (s.kind === 'ai' && t - s.t < 1.4) {
    const c = song.ais[s.ai].cells, m = Math.max(...c.map(x => x.mentions));
    say = m ? `가장 많이 언급: ${song.brands[c.findIndex(x => x.mentions === m)].name}` : '네 브랜드 모두 언급 없음';
  }
  if (say !== shown) { shown = say; if (say) $('call').textContent = say; $('call').classList.toggle('on', !!say); }
}

function home() { band.stop(); mode = 'home'; chart = buildChart(song, level()); show('home'); }

// ── 결과 ───────────────────────────────────────────────
function finish() {
  band.stop();
  if (auto) return home();
  mode = 'result'; show('result'); scrollTo(0, 0);
  const r = tally(chart), key = `pt-${data.week_start}-${song.key}-${level()}`, best = Number(store.get(key)) || 0;
  if (score.points > best) store.set(key, score.points);
  $('rTitle').textContent = song.name;
  $('rScore').textContent = score.points.toLocaleString('ko-KR');
  $('rCount').textContent = `정확도 ${r.rate}%, 최고 ${score.best}콤보, 보너스 타임 ${score.bonuses}번` + (best ? (score.points > best ? `. 최고 기록을 넘었습니다` : `. 최고 기록 ${best.toLocaleString('ko-KR')}점`) : '');
  $('flips').replaceChildren(...r.flips.map(f => {
    const li = document.createElement('li'), a = document.createElement('span'), b = document.createElement('b');
    const u = song.brands[f.up], d = song.brands[f.down];
    a.textContent = `${day(song.weeks[f.week].week_start)}, ${josa(u.name, '이', '가')} ${josa(d.name, '을', '를')} 앞질렀다 (${u.ranks[f.week]}위, ${d.ranks[f.week]}위)`;
    b.textContent = f.caught === null ? '보너스' : f.caught ? '잡음' : '놓침';
    li.append(a, b); return li;
  }));
  const s = mostSplit(song);
  $('split').textContent = s && s.gap > 0
    ? `${josa(s.brand, '은', '는')} ${s.hi.name}에서 답변 ${s.hi.trials}개 중 ${s.hi.mentions}번, ${s.lo.name}에서는 ${s.lo.trials}개 중 ${s.lo.mentions}번 언급됐습니다. 최근 4주 기준입니다.`
    : '최근 4주 동안 AI마다 언급 수가 비슷했습니다.';
  braid(); source($('rSource')); $('copy').textContent = '결과 복사하기';
}

function braid() {
  const W = 520, H = 190, pad = 12, step = (W - 130) / (song.weeks.length - 1), row = (H - 40) / 4;
  const NS = 'http://www.w3.org/2000/svg', el = (n, a, t) => { const e = document.createElementNS(NS, n); Object.entries(a).forEach(([k, v]) => e.setAttribute(k, v)); if (t) e.textContent = t; return e; };
  const svg = el('svg', { viewBox: `0 0 ${W} ${H}`, role: 'img', 'aria-label': '8주 동안 네 브랜드의 앞뒤 순서' });
  song.brands.forEach((b, i) => {
    const y = w => 14 + chart.orders[w][i] * row + row / 2;
    let d = `M${pad} ${y(0)}`;
    for (let w = 1; w < song.weeks.length; w++) { const x0 = pad + (w - 1) * step, x1 = pad + w * step, m = (x0 + x1) / 2; d += `C${m} ${y(w - 1)} ${m} ${y(w)} ${x1} ${y(w)}`; }
    svg.append(el('path', { d, fill: 'none', stroke: '#17141c', 'stroke-width': 19, 'stroke-linecap': 'round' }), el('path', { d, fill: 'none', stroke: COLORS[i], 'stroke-width': 13, 'stroke-linecap': 'round' }));
    const name = b.name.length > 7 ? b.name.slice(0, 6) + '…' : b.name;
    svg.append(el('text', { x: W - 102, y: y(song.weeks.length - 1) + 6, 'font-size': 17, 'font-weight': 700, fill: '#17141c' }, name));
  });
  svg.append(el('text', { x: 2, y: H - 4, 'font-size': 15, fill: '#17141c' }, day(song.weeks[0].week_start)), el('text', { x: pad + step * 7, y: H - 4, 'font-size': 15, 'text-anchor': 'end', fill: '#17141c' }, day(song.weeks.at(-1).week_start)));
  $('braid').replaceChildren(svg);
}

// ── 입력 ───────────────────────────────────────────────
$('stage').addEventListener('pointerdown', e => { e.preventDefault(); press(Math.max(0, Math.min(3, Math.floor(e.clientX / stage.w * 4)))); });
addEventListener('keydown', e => {
  const i = ['KeyD', 'KeyF', 'KeyJ', 'KeyK'].indexOf(e.code);
  if (i >= 0 && !e.repeat) press(i);
  if (e.code === 'Escape' && mode === 'play') pause();
});
async function pause() { if (mode !== 'play') return; mode = 'paused'; await band.ctx.suspend(); $('paused').hidden = false; }
document.addEventListener('visibilitychange', () => { if (document.hidden) pause(); });
$('resume').onclick = async () => { await band.ctx.resume(); $('paused').hidden = true; mode = 'play'; };
$('leave').onclick = home; $('quit').onclick = home; $('other').onclick = home;
$('play').onclick = () => begin(false); $('again').onclick = () => begin(false); $('listen').onclick = () => begin(true);
$('retry').onclick = load;
document.querySelectorAll('[name=level]').forEach(x => { x.onchange = () => { chart = buildChart(song, level()); }; });
offset = Number(store.get('off')) || 0; $('off').value = offset; $('offOut').textContent = offset;
$('off').oninput = e => { offset = Number(e.target.value); $('offOut').textContent = offset; store.set('off', offset); };
$('copy').onclick = async () => {
  const r = tally(chart);
  const text = `역전곡 「${song.name}」 ${score.points.toLocaleString('ko-KR')}점, 정확도 ${r.rate}%, 역전 ${r.flips.filter(f => f.caught).length}번 잡음\n${location.href.split('#')[0]}#${song.key}` + (data.source === 'genrank' ? '\n출처: GenRank.com' : '');
  try { await navigator.clipboard.writeText(text); $('copy').textContent = '복사했습니다'; } catch { $('copy').textContent = '복사가 막혀 있습니다. 화면을 캡처해 주세요'; }
};

load(); frame();
