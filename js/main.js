import { buildChart, answer, asksOf, judge, tally, stageAt, WINDOW } from './chart.js';
import { cast, read } from './tunes.js';
import { Score, STARS, LIVES } from './score.js';
import { assign, parse, usable, name as keyName } from './keys.js';
import { Band } from './audio.js';
import { Stage } from './stage.js';
import { braid, esc, day, file, COLORS } from './braid.js';
import { lanes, proof, answers } from './draw.js';
import { place, plain } from './facts.js';
import { card } from './card.js';

const $ = id => document.getElementById(id);
const band = new Band();
const calm = matchMedia('(prefers-reduced-motion:reduce)').matches;
const stage = new Stage($('stage'), calm);
const store = {
  get(k) { try { return localStorage.getItem('yj-' + k); } catch { return null; } },
  set(k, v) { try { localStorage.setItem('yj-' + k, v); } catch { /* 저장 불가 환경 */ } },
};

let heard = [-9, -9, -9, -9];   // 줄마다 마지막으로 맞힌 시각
let stopAt = 0;                 // 목숨이 다한 시각
let rung = 0;                   // 지금 단계
let chosen = -1;                // 연주 끝에 고른 질문
let sung = false;               // 질문을 고르는 동안 흐르는 멜로디를 예약했는가
let early = false;              // 순위가 오기 전에 시작을 눌렀는가
let data, index = 0, song, chart, mode = 'home', auto = false, score = new Score(), offset = 0;
const show = id => { document.body.classList.toggle('home', id === 'home'); ['home', 'hud', 'result', 'paused', 'panel'].forEach(x => { $(x).hidden = x !== id; }); };

// ── 데이터 ─────────────────────────────────────────────
async function load() {
  $('retry').hidden = true; $('ready').hidden = false;
  $('status').textContent = '';
  const slow = setTimeout(() => { $('status').textContent = '조금 늦어지고 있습니다'; }, 3000);
  const cut = new AbortController();
  const limit = setTimeout(() => cut.abort(), 12000);
  try {
    const r = await fetch('data/songs.json', { signal: cut.signal });
    if (!r.ok) throw new Error('HTTP ' + r.status);
    data = await r.json();
    if (!data.songs?.length) throw new Error('empty');
    cast(data.songs);
    $('status').textContent = '';
    ready();
  } catch (e) {
    $('status').textContent = e.message === 'empty'
      ? '이번 주에는 뒤집힌 순위가 없습니다'
      : '불러오지 못했습니다';
    $('retry').hidden = false; $('ready').hidden = true; early = false; start();
  } finally { clearTimeout(slow); clearTimeout(limit); }
}

function ready() {
  // 주소에 곡이 있으면 그 곡, 지난주에 고른 이름의 새 순위가 나왔으면 그 곡, 아니면 오늘의 곡을 연다.
  const at = key => data.songs.findIndex(s => s.key === key), w = watching(), asked = location.hash ? at(location.hash.slice(1)) : w && w.week !== data.week_start ? at(w.key) : -1;
  pick(asked >= 0 ? asked : today() % data.songs.length, true);
  const alone = data.songs.length < 2;
  $('prev').disabled = $('next').disabled = alone;
  watch();
  $('set').hidden = false; start();
  if (early) { early = false; begin(false); }
}

// 도전장 주소(?beat=점수#곡)로 왔으면 그 곡에 상대 점수를 보여 준다.
const dare = { key: location.hash.slice(1), points: Math.min(9999999, Math.floor(Number(new URLSearchParams(location.search).get('beat'))) || 0) };

// 오늘의 곡: 날짜마다 한 곡씩 돌아간다. 날마다 치면 며칠째인지 센다.
const today = () => Math.floor((Date.now() + 9 * 36e5) / 864e5);   // 한국 시각의 날짜
const streak = () => { const [last, n] = (store.get('days') ?? '').split(',').map(Number); return last >= today() - 1 ? { n, done: last === today() } : { n: 0, done: false }; };
function start() {
  const s = streak(), mine = data?.songs?.length && index === today() % data.songs.length;
  $('go').textContent = !mine ? '시작' : s.done ? `오늘의 곡 한 번 더` : s.n ? `오늘의 곡, ${s.n + 1}일째` : '오늘의 곡 시작';
}

function pick(i, first) {
  index = (i + data.songs.length) % data.songs.length;
  song = data.songs[index];
  chart = buildChart(song, level()); tune = 0; start();
  band.ready(song.tune).catch(() => {});   // 음원을 미리 받아 둔다. 실패하면 시작할 때 다시 받는다
  $('name').textContent = song.name;
  const beat = song.key === dare.key && dare.points > 0;
  $('rival').hidden = !beat; $('rival').textContent = beat ? `도전 ${dare.points.toLocaleString('ko-KR')}` : '';
  $('lanes').innerHTML = lanes(song, starred());
  record();
  if (!first) history.replaceState(null, '', '#' + song.key);
  source();
}

const bestKey = () => `pt2-${data.week_start}-${song.key}-${level()}`;
const best = () => Number(store.get(bestKey())) || 0;
function record() {
  $('best').hidden = !best();
  $('best').lastChild.textContent = best().toLocaleString('ko-KR');
}

function source() {
  const real = data.source === 'genrank';
  const next = new Date(Date.parse(data.week_start) + 8 * 864e5).toISOString().slice(0, 10);   // 갱신하는 월요일
  const late = real && (Date.now() - new Date(data.week_start + 'T00:00:00+09:00')) / 864e5 > 9;
  document.querySelectorAll('.source').forEach(p => {
    if (!real) { p.textContent = '연습용 가상 데이터'; return; }
    const a = document.createElement('a');
    Object.assign(a, { href: song.url, textContent: '출처: GenRank.com', target: '_blank', rel: 'noopener' });
    p.replaceChildren(a, ` ${day(data.week_start)} 주${late ? ' (갱신 지연)' : `, 다음 곡 ${day(next)}`}`);
  });
  $('about').textContent = real
    ? 'AI가 추천한 순위이며 품질이나 판매 순위가 아닙니다. 상위 10개 중 순서가 많이 바뀐 넷을 골랐고, 비슷한 이름과 유통사는 뺐습니다.'
    : '브랜드, 순위, AI 이름은 모두 지어낸 값입니다.';
}
const level = () => document.querySelector('[name=level]:checked').value;

// ── 연주 ───────────────────────────────────────────────
let wait = 0;   // 음원을 기다리는 동안 다른 곡을 고르면 앞의 시작은 버린다
async function begin(listen) {
  const turn = ++wait, on = song, from = mode;
  try { await band.open(); } catch { /* 소리가 막혀도 아래에서 확인 */ }
  if (band.ctx?.state !== 'running') { $('status').textContent = '한 번 더 눌러 주세요'; return; }
  $('status').textContent = '';
  let music; document.fonts.load('400 40px "Gasoek Full"', '내 질문은? 5등 밖 0123456789번').catch(() => {});
  const slow = setTimeout(() => { $('go').textContent = '불러오는 중'; }, 150);
  try { music = await band.ready(on.tune); } catch { if (turn === wait) { if (mode === 'result') home(); $('status').textContent = '음악을 불러오지 못했습니다. 다시 눌러 주세요'; } return; }
  finally { clearTimeout(slow); start(); }
  if (turn !== wait || on !== song || mode !== from) return;
  auto = listen; heard = [-9, -9, -9, -9]; rung = 0;
  chart = buildChart(song, level(), asked()); score = new Score(chart.bar * 2); chosen = -1; sung = false;
  band.start(chart, music); held.clear(); fingers.clear();
  stage.clear(); hearts(true); mode = 'play'; show('hud'); document.activeElement?.blur(); scrollTo(0, 0);
}

const clock = () => band.heard() - offset / 1000;

const buzz = ms => { if (!calm) navigator.vibrate?.(ms); };

// 꾹 누르는 타일: 줄마다 지금 누르고 있는 타일과 다음 점수가 오를 시각
const held = new Map(), fingers = new Map();   // fingers: 손가락이나 키 → 줄
function hold(n, lane, t) { if (n.hold && t < n.hold) { n.held = 'on'; held.set(lane, { n, tick: n.t + chart.beat / 2 }); } }
function letGo(finger) {
  const lane = fingers.get(finger);
  if (lane === undefined) return;
  fingers.delete(finger);
  if ([...fingers.values()].includes(lane)) return;   // 같은 줄에 다른 손가락이 남아 있다
  const h = held.get(lane);
  if (!h) return;
  held.delete(lane);
  if (h.n.hold - clock() < .15) { done(h.n, lane); return; }   // 끝나기 직전에 뗀 손은 끝까지 누른 것으로 친다
  h.n.held = 'cut'; band.release(h.n);
}
function done(n, lane) { n.held = 'done'; score.keep(n, n.hold); score.keep(n, n.hold); stage.filled(n, lane); buzz(18); }
function holding(t) {
  held.forEach((h, lane) => {
    while (h.tick < Math.min(t, h.n.hold)) { score.keep(h.n, t); stage.spark(h.n, lane); h.tick += chart.beat / 2; }
    if (t >= h.n.hold) { held.delete(lane); done(h.n, lane); }
  });
}

function press(lane) {
  if (mode !== 'play' || auto) return;
  const t = clock(), bonus = score.inBonus(t);
  if (chart.asks.length && t >= chart.tail && t < chart.ans - chart.beat * .6) { choose(lane); return; }
  const n = judge(chart.notes, bonus ? null : lane, t, bonus ? chart.beat * .6 : undefined);   // 보너스 타임에는 두드리는 대로 다음 음이 난다
  if (n) { heard[lane] = t; band.play(n, n.hit === 'perfect'); strike(n, lane, t); if (!bonus) hold(n, lane, t); return; }
  if (bonus) { score.drum(stageAt(chart, t)); band.drum(lane); stage.drum(lane); buzz(8); return; }
  stage.empty(lane); band.thud();
  // 첫 타일이 오기 전, 마지막 타일 뒤, 방금 맞힌 줄의 떨린 손은 봐준다.
  const idle = t < chart.notes[0].t - .6 || t > chart.notes.at(-1).t + .3 || t - heard[lane] < .16;
  if (!idle) hurt(lane, t);
}

/** 지난번에 고른 질문. 처음이면 첫 질문 */
const asked = () => Math.max(0, asksOf(song).findIndex(q => q.slug === store.get('ask-' + song.key)));
/** 연주 끝에 질문을 고른다. 그 뒤의 타일과 줄 이름이 그 질문의 답으로 바뀐다. */
function choose(i) {
  if (!chart.asks[i] || i === chosen) return;
  chosen = i; if (i !== chart.mine) answer(chart, song, i);
  if (!auto) store.set('ask-' + song.key, chart.asks[i].slug);
  stage.picked(i); band.pick(); buzz([20, 20, 40]);
}

/** 목숨 하나를 잃는다. soft: 타일을 놓쳤을 때. 봐주는 시간이면 false. */
function hurt(lane, t, soft = false) {
  if (!score.hurt(t)) return false;
  stage.hurt(lane, soft); band.hurt(soft); hearts(); buzz(soft ? 40 : [60, 30, 60]);
  if (score.lives > 0) return true;
  mode = 'over'; stopAt = t; band.fail();
  chart.notes.forEach(n => { n.hit ??= n.t < t ? 'miss' : 'rest'; });
  setTimeout(() => { if (mode === 'over') finish(true); }, 1100);
  return true;
}

/** 점수가 깎이는 순간 숫자가 붉게 눌린다. */
function dip() { $('points').getAnimations().forEach(a => a.cancel()); if (!calm) $('points').animate([{ color: '#ff5130', scale: .8 }, {}], 350); }

function hearts(reset) {
  const box = $('lives');
  if (reset) box.innerHTML = '<svg><use href="#i-heart"/></svg>'.repeat(LIVES);
  [...box.children].forEach((h, i) => {
    const off = i >= score.lives;
    if (!reset && !off && h.classList.contains('off')) h.classList.add('pop');
    h.classList.toggle('off', off);
  });
  box.classList.toggle('last', score.lives === 1);
  box.setAttribute('aria-label', `목숨 ${score.lives}개`);
}

/** 타일을 맞힌 뒤의 점수와 효과. 듣기만 할 때도 같은 길을 지난다. */
function strike(n, lane, t) {
  const bonus = score.inBonus(t), r = score.hit(n, t);
  stage.hit(n, lane, bonus);
  buzz(n.gold ? [30, 20, 70] : n.star ? 25 : 12);
  if (n.star && !bonus) band.star();
  if (r.start) { hearts(); band.bonus(); stage.shout('마구 두드려!'); buzz([40, 40, 80]); }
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
  const view = t => ({ bonus: score.left(t), combo: score.combo, times: score.times, lives: score.lives, tag, chosen });
  if (mode === 'over') { stage.draw(song, chart, stopAt, true, view(stopAt)); return; }
  const t = clock();
  if (chart.asks.length && t >= chart.tail - .1) {
    if (!sung) { sung = true; chart.free.forEach(x => band.key(Math.max(band.now(), x.t), x.midi, x.dur, .42)); }
    if (chosen < 0 && t >= chart.ans - chart.beat * .6) choose(chart.mine);   // 고르지 않으면 지난번 질문으로 친다
  }
  for (const n of chart.notes) {
    if (n.t > t + .01) break;
    if (n.hit) continue;
    if (auto) { n.hit = 'perfect'; band.play(n); strike(n, n.lane, t); hold(n, n.lane, t); }
    else if (t - n.t > WINDOW.good) {
      const lost = score.pass(n, t);
      if (lost === null) continue;
      stage.miss(n.lane, lost); if (lost) dip();
      if (!hurt(n.lane, t, true)) band.crack();
      if (mode !== 'play') return;
    }
  }
  holding(t);
  const next = stageAt(chart, t + chart.beat * .5);
  if (next > rung) { rung = next; stage.shout(`${rung + 1}단계`); buzz([20, 30, 20, 30, 60]); }
  stage.draw(song, chart, t, true, view(t));
  hud(t);
  if (t > chart.end + 1) finish();
}

const tag = s => (s.kind === 'week' ? day(song.weeks[s.week].week_start) : `${chart.asks[chart.mine].text} AI 답변 ${chart.asks[chart.mine].said.trials}개 중`);

function hud(t) {
  $('bar').style.transform = `scaleX(${Math.max(0, Math.min(1, t / chart.end))})`;
  $('bar').parentNode.dataset.stage = rung + 1;
  $('points').textContent = score.points.toLocaleString('ko-KR');
  const full = score.left(t);
  $('gauge').style.setProperty('--full-w', full || score.stars / STARS);
  $('gauge').classList.toggle('hot', full > 0);
  $('gauge').setAttribute('aria-label', full ? '보너스 타임' : `별 ${score.stars}개, ${STARS}개를 모으면 보너스 타임`);
}

function home() { band.stop(); mode = 'home'; $('lanes').innerHTML = lanes(song, starred()); chart = buildChart(song, level()); record(); start(); watch(); show('home'); }

// ── 결과 ───────────────────────────────────────────────
function finish(out = false) {
  band.stop();
  if (auto) return home();
  mode = 'result'; show('result'); scrollTo(0, 0);
  const r = tally(chart), before = best(), beat = score.points > before;
  if (beat) store.set(bestKey(), score.points);
  const s = streak(); if (!s.done) store.set('days', `${today()},${s.n + 1}`);
  document.querySelector('.score').classList.toggle('out', out);
  $('rTitle').textContent = song.name;
  $('rScore').textContent = score.points.toLocaleString('ko-KR');
  $('rBest').hidden = !(before && beat);
  $('rLine').textContent = `${r.rate}% · ${score.best}콤보 · 역전 ${r.flips.filter(f => f.caught).length}/${r.flips.length}`;
  $('found').innerHTML = song.fact ? `<h2>${esc(song.fact.title)}</h2>${proof(song.fact)}<small${proof(song.fact) ? '' : ' class="same"'}>${esc(song.fact.proof)}</small>` : '';
  $('braid').innerHTML = braid(song, r.flips.map(f => f.caught), 116);
  asks();
  $('copy').querySelector('use').setAttribute('href', '#i-copy');
}

// 지켜볼 이름 하나를 기억해 두고, 새 주가 나오면 첫 화면에서 순위 변화를 보여 준다.
const nextDay = () => day(new Date(Date.parse(data.week_start) + 8 * 864e5).toISOString().slice(0, 10));   // 갱신하는 월요일
function watching() { try { const w = JSON.parse(store.get('watch')); return w && w.id && w.name ? w : null; } catch { return null; } }
const starred = () => { const w = watching(); return w?.q ? null : w?.id; };   // 질문에서 고른 이름은 네 칸에 표시하지 않는다
function remember(w) { store.set('watch', w ? JSON.stringify({ key: song.key, week: data.week_start, ...w }) : ''); }
// 첫 화면의 네 이름 가운데 하나를 고른다.
$('lanes').onclick = e => {
  const x = e.target.closest('button');
  if (!x || !data) return;
  const b = song.brands[x.dataset.i];
  remember(x.getAttribute('aria-pressed') === 'true' ? null : { id: b.id, name: b.name, slug: b.slug, rank: b.ranks.at(-1) });
  $('lanes').innerHTML = lanes(song, starred()); watch(); $('lanes').querySelector(`[data-i="${x.dataset.i}"]`).focus({ focusVisible: false });
};

// 결과: 내 상황에 맞는 질문을 고르면 그 질문에서 AI가 많이 말한 이름이 나온다. 이름을 고르면 다음 주에 다시 보여 준다.
let mine = null;   // 고른 질문
function asks() {
  const list = asksOf(song);
  $('mine').hidden = !list.length;
  $('asks').innerHTML = list.map((q, i) => `<label><input type="radio" name="mine" value="${i}"><span>${esc(q.text)}</span></label>`).join('');
  mine = list[chart.mine] ?? song.questions?.[0] ?? null;   // 연주에서 고른 질문이 먼저 열린다
  $('asks').querySelectorAll('input').forEach((x, i) => { x.checked = list[i] === mine; x.onchange = () => { mine = list[i]; said(); }; });
  said();
}
function said() {
  const w = watching(), here = w && w.q === mine?.slug ? w : null;
  $('ask').hidden = !mine; $('ask').textContent = '내 AI에게 묻기';
  if (!mine?.said) return;
  $('said').innerHTML = answers(song, mine, here?.id);
  $('saidNote').innerHTML = `<span>${here ? `${nextDay()} 예상 1등, ${esc(here.name)}` : `${nextDay()}에는 누가 1등? 눌러서 맞히기`}</span><a href="s/${song.key}/${file(mine.slug)}/">기록 보기</a>`;
}
$('said').onclick = e => {
  const x = e.target.closest('button');
  if (!x) return;
  const n = mine.said.names.find(y => y.id === x.dataset.id) ?? song.first;
  remember(x.getAttribute('aria-pressed') === 'true' ? null : { id: n.id, name: plain(n.name), slug: n.slug, rank: place(mine, n.id), q: mine.slug });
  said(); watch(); $('said').querySelector(`[data-id="${CSS.escape(x.dataset.id)}"]`).focus({ focusVisible: false });
};
// AI들이 받은 질문을 그대로 복사해, 쓰는 AI에게 물어보게 한다.
$('ask').onclick = async () => {
  try { await navigator.clipboard.writeText(mine.text); $('ask').textContent = '질문을 복사했습니다'; } catch { $('ask').textContent = '복사가 막혀 있습니다'; }
};

function watch() {
  const w = watching(), s = w && data.songs.find(x => x.key === w.key), fresh = w && w.week !== data.week_start;
  $('watch').hidden = !w;
  if (!w) return;
  const q = w.q && s?.questions?.find(x => x.slug === w.q && x.said), i = s && !w.q ? s.brands.findIndex(b => b.id === w.id) : -1;
  const say = n => (n ? n + (w.q ? '등' : '위') : '5등 밖'), now = q ? place(q, w.id) : i < 0 ? null : s.brands[i].ranks.at(-1), known = q || i >= 0;
  $('watch').firstChild.style.background = i < 0 ? '#fff' : COLORS[i];
  const top = q && plain(q.said.names[0].name);
  $('watch').lastChild.textContent = q ? (!fresh ? `${nextDay()} 예상 1등, ${w.name}` : now === 1 ? `맞혔습니다! ${w.name} 1등` : `빗나갔습니다. ${q.text} 1등은 ${top}`) : !known ? `${w.name}, 이번 주 순위 보기` : !fresh ? `${w.name} ${say(now)}, ${nextDay()}에 다시` : `${q ? q.text + ' ' : ''}${w.name} ${say(w.rank)} → ${say(now)}`;
  $('watch').href = !known ? `https://www.genrank.com/ko-kr/e/${encodeURIComponent(w.slug)}` : `s/${w.key}/${file(q ? q.slug : w.slug)}/`;
}

// 첫 화면의 줄은 그대로 건반이다. 빈 곳을 누르면 이번 곡의 멜로디가 한 음씩 난다.
let tune = 0;
$('home').addEventListener('pointerdown', async e => {
  if (mode !== 'home' || !song || e.target.closest('button,a,label,.dock')) return;
  stage.tap(e.clientX, e.clientY); buzz(8);
  try { await band.open(); } catch { return; }
  const notes = read(song.tune).filter(n => n.bar > 0); band.touch(notes[tune++ % notes.length].midi);
});

// ── 입력 ───────────────────────────────────────────────
$('stage').addEventListener('pointerdown', e => { e.preventDefault(); const lane = stage.laneOf(e.clientX); fingers.set(e.pointerId, lane); press(lane); });
for (const x of ['pointerup', 'pointercancel']) addEventListener(x, e => letGo(e.pointerId));
$('stage').addEventListener('contextmenu', e => e.preventDefault());   // 꾹 눌러도 메뉴가 뜨지 않게
addEventListener('keyup', e => letGo(e.code));
let keys = parse(store.get('keys')), asking = -1;   // asking: 새 키를 기다리는 줄
let board = matchMedia('(hover:hover) and (pointer:fine)').matches;   // 글자판이 있는 기기인가

function showKeys() {
  stage.keys = board ? keys.map(keyName) : null;
  $('keys').hidden = !board;
  [...$('keys').children].forEach((b, i) => {
    b.textContent = i === asking ? '' : keyName(keys[i]);
    b.classList.toggle('ask', i === asking);
    b.setAttribute('aria-label', i === asking ? '새 키를 누르세요' : `${i + 1}번째 줄 키: ${keyName(keys[i])}. 눌러서 바꾸기`);
  });
}
keys.forEach((_, i) => {
  const b = document.createElement('button');
  b.id = 'key-' + i;
  b.onclick = () => { asking = asking === i ? -1 : i; showKeys(); };
  $('keys').append(b);
});
showKeys();

addEventListener('keydown', e => {
  if (!board) { board = true; showKeys(); }
  if (asking >= 0) {
    e.preventDefault();
    if (e.code === 'Escape') asking = -1;
    else if (usable(e.code)) { keys = assign(keys, asking, e.code); store.set('keys', JSON.stringify(keys)); asking = -1; }
    showKeys();
    return;
  }
  const i = keys.indexOf(e.code);
  if (mode === 'play' && i >= 0) { e.preventDefault(); if (!e.repeat) { fingers.set(e.code, i); press(i); } return; }
  if ((e.code === 'Enter' || e.code === 'Space') && !e.repeat && document.activeElement === document.body && $('panel').hidden) {
    e.preventDefault();
    if (mode === 'home' && data?.songs?.length) begin(false); else if (mode === 'result') begin(false); else if (mode === 'paused') $('resume').onclick();
  }
  if (mode === 'home' && document.activeElement === document.body && song && $('panel').hidden) { if (e.code === 'ArrowLeft') pick(index - 1); if (e.code === 'ArrowRight') pick(index + 1); }
  if (e.code === 'Escape') { if (mode === 'play') halt(); else if (!$('panel').hidden) $('close').onclick(); }
});
async function halt() { if (mode !== 'play') return; mode = 'paused'; [...fingers.keys()].forEach(letGo); await band.ctx.suspend(); $('paused').hidden = false; }
document.addEventListener('visibilitychange', () => { if (document.hidden) halt(); });
$('resume').onclick = async () => { await band.ctx.resume(); $('paused').hidden = true; mode = 'play'; };
$('leave').onclick = home; $('pause').onclick = halt;
$('prev').onclick = () => pick(index - 1); $('next').onclick = () => pick(index + 1);
$('set').onclick = () => { $('panel').hidden = false; $('close').focus(); };
$('close').onclick = () => { asking = -1; showKeys(); $('panel').hidden = true; $('set').focus(); };
$('panel').onclick = e => { if (e.target === $('panel')) $('close').onclick(); };
$('other').onclick = home;
$('play').onclick = () => {
  if (song) return begin(false);
  early = true; $('go').textContent = '불러오는 중'; band.open().catch(() => {});   // 소리는 누른 순간에만 열 수 있다
};
$('again').onclick = () => begin(false); $('listen').onclick = () => begin(true);
$('retry').onclick = load;
document.querySelectorAll('[name=level]').forEach(x => { x.onchange = () => { if (!song) return; chart = buildChart(song, level()); record(); }; });
offset = Number(store.get('off')) || 0; $('off').value = offset; $('offOut').textContent = offset;
$('off').oninput = e => { offset = Number(e.target.value); $('offOut').textContent = offset; store.set('off', offset); };
// 공유: 휴대폰에서는 내가 친 기록을 그림으로, 그림을 못 보내는 기기에서는 도전장 글을 복사한다.
$('copy').onclick = async () => {
  const url = `${location.href.split(/[?#]/)[0]}?beat=${score.points}#${song.key}`, text = `${song.name} ${score.points.toLocaleString('ko-KR')}점. 이길 수 있어?`;
  const mark = id => $('copy').querySelector('use').setAttribute('href', id);
  if (!board && navigator.canShare) try {
    const file = await card({ song, marks: tally(chart).flips.map(f => f.caught), points: score.points, line: $('rLine').textContent, ask: mine, link: location.host + location.pathname.replace(/\/$/, ''), week: day(data.week_start) });
    if (navigator.canShare({ files: [file] })) { await navigator.share({ files: [file], text: `${text}\n${url}` }); mark('#i-done'); return; }
  } catch (e) { if (e.name === 'AbortError') return; }
  try { await navigator.clipboard.writeText(`${text}\n${url}`); mark('#i-done'); } catch { mark('#i-close'); }
};

load(); frame();
