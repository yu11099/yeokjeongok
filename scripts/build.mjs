// data/songs.json → 검색과 공유를 위한 정적 페이지. 데이터를 새로 받을 때마다 다시 만든다.
//   node scripts/build.mjs          페이지, sitemap
//   node scripts/build.mjs --og     공유 그림까지 (@resvg/resvg-js 필요)
import { readFile, writeFile, rm, mkdir } from 'node:fs/promises';
import { overtakes } from '../js/chart.js';
import { esc, day, file, COLORS } from '../js/braid.js';
import { rivals, steady, leap, surprise, champion, place, plain, who } from '../js/facts.js';
import { proof, ribbon, climb, lanes } from '../js/draw.js';

const SITE = 'https://yu11099.github.io/yeokjeongok/', GR = 'https://www.genrank.com/ko-kr/';
const root = new URL('../', import.meta.url), at = p => new URL(p, root);
const data = JSON.parse(await readFile(at('data/songs.json'), 'utf8'));
const wide = await readFile(at('data/wide.json'), 'utf8').then(JSON.parse).catch(() => null);
const pairs = JSON.parse(await readFile(at('scripts/pairs.json'), 'utf8'));
// 이번 주 순위표 1위. 질문별 1등과 견줄 때 쓴다.
data.songs.forEach(s => { const w = wide?.week_start === data.week_start ? wide.songs[s.key] : null, id = w?.tops?.at(-1)[0]; s.first = id && w.names[id] ? { id, ...w.names[id] } : undefined; });
const asked = s => (s.questions ?? []).filter(q => q.said?.names.length);
const found = new Map(data.songs.map(s => [s, surprise(s, wide?.week_start === data.week_start ? wide.songs[s.key] : null, pairs.filter(p => p.key === s.key))]));
// 결과 화면이 읽을 곡별 대표 사실을 songs.json에 함께 적는다.
data.songs.forEach(s => { const { value, ...f } = found.get(s)[0] ?? {}; s.fact = f.title ? f : undefined; });
await writeFile(at('data/songs.json'), JSON.stringify(data, null, 1) + '\n');
const real = data.source === 'genrank';
const short = iso => iso.split('-').slice(1).map(Number).join('.');
const flips = s => s.weeks.reduce((n, _, w) => n + overtakes(s.brands, w).length, 0);
const brandUrl = b => `${GR}e/${encodeURIComponent(b.slug)}`;
const link = b => real ? `<a href="${brandUrl(b)}">${esc(b.name)}</a>` : esc(b.name);
const credit = s => real ? `<a href="${s.url}">출처: GenRank.com ${esc(s.name)}</a> ${day(data.week_start)} 주 측정` : '연습용 가상 데이터';

const askBtn = s => s.questions?.length ? `<button class="ask" data-q="${esc(s.questions[0].text)}">내 AI에게도 묻기<small>${esc(s.questions[0].text)}</small></button>` : '';
const askJs = `<script>document.querySelectorAll('[data-q]').forEach(b=>{b.onclick=async()=>{try{await navigator.clipboard.writeText(b.dataset.q);b.classList.add('done');b.firstChild.data='질문을 복사했습니다'}catch{b.firstChild.data='복사가 막혀 있습니다'}}})</script>`;

/** 대표 사실 아래에 붙는 사실 세 개. 이미 나온 이름은 되풀이하지 않는다. */
function facts(s) {
  const r = rivals(s), l = leap(s), t = steady(s), [first, ...rest] = found.get(s), out = [];
  const seen = new Set([first?.name, ...(first?.duel ?? []).map(d => d.name)]);
  const add = (names, title, text) => { if (out.length < 3 && !names.every(n => seen.has(n))) { names.forEach(n => seen.add(n)); out.push([title, text]); } };
  const other = rest.find(f => f.slug && !seen.has(f.name));
  if (other) add([other.name], esc(other.title), real ? esc(other.proof).replace(esc(other.name), link(other)) + (other.proof.includes(other.name) ? '' : `. ${link(other)}`) : esc(other.proof));
  if (r) add([r.a.name, r.b.name], `${esc(r.a.name)} ⇄ ${esc(r.b.name)}, 8주 동안 ${r.n}번 자리바꿈`, `${link(r.a)} ${r.a.ranks.join(' · ')}위<br>${link(r.b)} ${r.b.ranks.join(' · ')}위`);
  if (l) add([l.brand.name], `${esc(l.brand.name)}, 한 주 만에 ${l.from}위에서 ${l.to}위`, `${day(l.week)} 주. ${link(l.brand)}`);
  if (t) add([t.brand.name], `가장 덜 흔들린 이름은 ${esc(t.brand.name)}`, `8주 내내 ${t.hi}위에서 ${t.lo}위 사이. ${link(t.brand)}`);
  return out;
}

function page({ path, title, desc, og, body }) {
  const up = '../'.repeat(path.split('/').length - 1), url = SITE + path.split('/').map(encodeURIComponent).join('/');
  return `<!DOCTYPE html>
<html lang="ko">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1,viewport-fit=cover">
<meta name="theme-color" content="#17141c">
<title>${esc(title)}</title>
<meta name="description" content="${esc(desc)}">
<link rel="canonical" href="${url}">
<meta property="og:type" content="website">
<meta property="og:title" content="${esc(title)}">
<meta property="og:description" content="${esc(desc)}">
<meta property="og:url" content="${url}">
<meta property="og:image" content="${SITE}og/${og}.png">
<meta name="twitter:card" content="summary_large_image">
<link rel="icon" href="${up}icon.svg">
<link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=IBM+Plex+Sans+KR:wght@500;700&display=swap">
<link rel="stylesheet" href="${up}css/style.css">
<link rel="stylesheet" href="${up}css/page.css">
</head>
<body class="doc">
${body(up)}
</body>
</html>
`;
}
const save = async (path, text) => { await mkdir(at(path + '/'), { recursive: true }); await writeFile(at(path + '/index.html'), text); };

const urls = [''];
await rm(at('s/'), { recursive: true, force: true });
for (const s of data.songs) {
  const f = facts(s), n = flips(s), base = `s/${s.key}`, names = s.brands.map(b => b.name).join(', ');
  urls.push(base + '/');
  await save(base, page({
    path: base + '/', og: s.key, title: `${s.name} AI 추천 순위 8주, 역전 ${n}번 | 역전곡`,
    desc: `${names}. 8주 동안 AI 추천 순위가 ${n}번 뒤집혔습니다. ${s.fact?.title ?? ''}. 리듬게임으로 쳐 보세요.`,
    body: up => `<header><a class="logo" href="${up}">역전곡</a></header>
<div class="hero"><h1>${esc(s.name)}</h1><p class="lead">8주 동안 ${n}번 뒤집혔다</p></div>
${ribbon(s)}
<main class="paper">
<div class="two"><a class="btn main" href="${up}#${s.key}">이 곡 치기</a>${askBtn(s)}</div>
<div class="cols">
<div>
${s.fact ? `<section><h2>${esc(s.fact.title)}</h2>${proof(s.fact)}<p class="proof">${s.fact.slug ? (s.fact.proof.includes(s.fact.name) ? esc(s.fact.proof).replace(esc(s.fact.name), link(s.fact)) : `${esc(s.fact.proof)}. ${link(s.fact)}`) : esc(s.fact.proof)}</p>
<dl>${f.map(([a, b]) => `<dt>${a}</dt><dd>${b}</dd>`).join('')}</dl></section>` : ''}
</div>
<div>
<section><h2>8주 순위</h2>
<table><thead><tr><th>주</th>${s.weeks.map((w, k) => `<th>${k && w.week_start.slice(5, 7) === s.weeks[k - 1].week_start.slice(5, 7) ? Number(w.week_start.slice(8)) : short(w.week_start)}</th>`).join('')}</tr></thead><tbody>
${s.brands.map((b, i) => `<tr><th><i style="background:${COLORS[i]}"></i><a href="${file(b.slug)}/">${esc(b.name)}</a></th>${b.ranks.map(r => `<td${r === Math.min(...b.ranks) ? ' class="hit"' : ''}>${r}</td>`).join('')}</tr>`).join('\n')}
</tbody></table></section>
${asked(s).length ? `<section><h2>질문을 바꾸면 1등도 바뀐다</h2><ul class="asks">${asked(s).map(q => `<li><a href="${file(q.slug)}/">${esc(q.text)}</a><strong>${esc(plain(q.said.names[0].name))}</strong><b>${q.said.names[0].n}</b></li>`).join('')}</ul><p class="proof">AI 답변 ${asked(s)[0].said.trials}개 중 가장 많이 나온 이름과 횟수. 최근 4주</p></section>` : ''}
</div>
</div>
<p class="src">${credit(s)}. AI가 추천한 순위이며 품질이나 판매 순위가 아닙니다.</p>
<nav>${data.songs.filter(o => o !== s).map(o => `<a href="../${o.key}/">${esc(o.name)}</a>`).join('')}</nav>
</main>
${askJs}`,
  }));

  // 질문마다 열리는 페이지: 그 질문에서 AI가 많이 말한 이름
  for (const q of asked(s)) {
    const path = `${base}/${file(q.slug)}`, { names: said, trials, ais } = q.said, top = said[0], p = s.first && place(q, s.first.id);
    urls.push(path + '/');
    await save(path, page({
      path: path + '/', og: s.key, title: `${q.text} AI는 ${plain(top.name)} | 역전곡`,
      desc: `"${q.text}" AI ${ais}곳의 답변 ${trials}개 중 ${top.n}개에 ${who(plain(top.name))} 나왔습니다. ${said.slice(1, 4).map(n => plain(n.name)).join(', ')} 순. ${day(data.week_start)} 주까지 4주.`,
      body: up => `<header><a class="logo" href="${up}">역전곡</a></header>
<div class="hero"><p class="crumb"><a href="../">${esc(s.name)}</a></p><h1 class="ask-title">${esc(q.text)}</h1></div>
<main class="paper">
<ol class="said">${said.map(n => `<li style="--n:${(n.n / trials).toFixed(3)}"><b>${n.n}</b><a href="${brandUrl(n)}">${esc(plain(n.name))}</a>${n.id === s.first?.id ? '<em>순위표 1위</em>' : ''}</li>`).join('')}${s.first && !p ? `<li class="fell"><b>5등 밖</b><a href="${brandUrl(s.first)}">${esc(plain(s.first.name))}</a><em>순위표 1위</em></li>` : ''}</ol>
<p class="proof">AI ${ais}곳의 답변 ${trials}개 중 이름이 나온 횟수. 최근 4주</p>
<div class="two"><button class="ask main" data-q="${esc(q.text)}">내 AI에게 묻기</button><a class="btn" href="${GR}q/${encodeURIComponent(q.slug)}">AI 답변 보기</a></div>
<p class="src">${credit(s)}. AI가 추천한 이름이며 품질이나 판매 순위가 아닙니다.</p>
<nav><a href="${up}#${s.key}">${esc(s.name)} 치기</a>${asked(s).filter(o => o !== q).map(o => `<a href="../${file(o.slug)}/">${esc(o.text)}</a>`).join('')}</nav>
</main>
${askJs}`,
    }));
  }

  for (const [i, b] of s.brands.entries()) {
    const path = `${base}/${file(b.slug)}`, hi = Math.min(...b.ranks), lo = Math.max(...b.ranks), last = b.ranks.at(-1), prev = b.ranks.at(-2);
    const beat = s.weeks.flatMap((w, k) => overtakes(s.brands, k).filter(o => o.up === i || o.down === i).map(o => ({ w: w.week_start, up: o.up === i, who: s.brands[o.up === i ? o.down : o.up] })));
    const top = s.ais.map(a => ({ name: a.name, ...a.cells[i] })).sort((x, y) => y.mentions - x.mentions);
    urls.push(path + '/');
    await save(path, page({
      path: path + '/', og: s.key, title: `${b.name} AI 추천 순위 ${last}위 (${s.name}) | 역전곡`,
      desc: `${b.name}, ${day(data.week_start)} 주 ${s.name} AI 추천 ${last}위. 8주 동안 ${hi}위에서 ${lo}위 사이를 오갔고 다른 이름과 ${beat.length}번 자리를 바꿨습니다.`,
      body: up => `<header><a class="logo" href="${up}">역전곡</a></header>
<div class="hero"><p class="crumb"><a href="../">${esc(s.name)}</a></p><h1>${esc(b.name)}</h1><p class="lead">이번 주 ${last}위, 지난주 ${prev}위</p></div>
<main class="paper">
${climb(b.ranks, COLORS[i], s.weeks.map(w => short(w.week_start)))}
<div class="two">${real ? `<a class="btn main" href="${brandUrl(b)}">AI 답변 보기</a>` : ''}${askBtn(s)}</div>
<div class="cols">
<section><h2>AI ${top.length}곳 중 ${top.filter(a => a.mentions).length}곳이 말했다</h2>${proof({ bars: s.ais.map(a => ({ ai: a.name, n: a.cells[i].mentions, trials: a.cells[i].trials })) })}<p class="proof">AI마다 답변 ${s.ais[0].cells[i].trials}개 중 나온 횟수. 최근 4주</p></section>
<section><h2>자리를 바꾼 순간</h2><ul>${beat.length ? beat.map(o => `<li>${day(o.w)}, ${o.up ? `${esc(o.who.name)} 앞으로` : `${esc(o.who.name)} 뒤로`}</li>`).join('') : '<li>8주 동안 없음</li>'}</ul></section>
</div>
<p class="src">${credit(s)}. AI가 추천한 순위이며 품질이나 판매 순위가 아닙니다.</p>
<nav><a href="${up}#${s.key}">${esc(s.name)} 치기</a>${s.brands.filter(o => o !== b).map(o => `<a href="../${file(o.slug)}/">${esc(o.name)}</a>`).join('')}</nav>
</main>
${askJs}`,
    }));
  }
}

// 첫 화면 아래에 붙는 이번 주 기록. 표시(<!--week-->) 사이만 바꾼다.
const all = data.songs.map(champion).filter(Boolean), wins = all.reduce((n, c) => n + c.wins, 0), of = all.reduce((n, c) => n + c.of, 0);
const week = `<!--week-->
<section id="week">
<h2>답이 바뀌면 줄도 바뀐다</h2>
<p>AI에게 뭘 살지 물었는데 지난주와 답이 달랐던 저녁에. 누르는 타일마다 피아노가 울리고, 순위가 뒤집히면 치던 줄이 자리를 바꿉니다.</p>
${of ? `<p>8주를 치고 나면 질문 네 개가 내려옵니다. 내 질문의 줄을 누르면 그 답이 다음 타일이 됩니다. 그때 순위표 1위가 1등으로 남는 질문은 <strong>${of}개 중 ${wins}개</strong>뿐이고, 5등 밖으로 밀려난 1위의 줄에는 타일이 하나도 내려오지 않습니다.</p>` : ''}
<ol>
${data.songs.map(s => `<li>${ribbon(s)}<h3><a href="s/${s.key}/">${esc(s.name)}</a><b>역전 ${flips(s)}</b></h3><p>${s.fact ? `<strong>${esc(s.fact.title)}</strong>` : ''}</p><p class="src">${s.brands.map(link).join(', ')}<br>${real ? `<a href="${s.url}">출처: GenRank.com</a> ${day(data.week_start)} 주` : '가상 데이터'}</p></li>`).join('\n')}
</ol>
</section>
<!--/week-->`;
const home = await readFile(at('index.html'), 'utf8');
if (!home.includes('<!--week-->')) throw new Error('index.html에 week 표시가 없습니다.');
await writeFile(at('index.html'), home.replace(/<!--week-->[\s\S]*<!--\/week-->/, () => week).replace(/<!--first-->[\s\S]*?<!--\/first-->/, () => `<!--first-->${esc(data.songs[0].name)}<!--/first-->`)
  .replace(/<!--lanes-->[\s\S]*?<!--\/lanes-->/, () => `<!--lanes-->${lanes(data.songs[0])}<!--/lanes-->`)
  .replace(/<!--source-->[\s\S]*?<!--\/source-->/, () => `<!--source-->${real ? `<a href="${data.songs[0].url}">출처: GenRank.com</a> ${day(data.week_start)} 주, 다음 곡 ${day(new Date(Date.parse(data.week_start) + 8 * 864e5).toISOString().slice(0, 10))}` : '연습용 가상 데이터'}<!--/source-->`));

await writeFile(at('robots.txt'), `User-agent: *\nAllow: /\nSitemap: ${SITE}sitemap.xml\n`);
await writeFile(at('sitemap.xml'), `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${urls.map(u => `<url><loc>${SITE}${u.split('/').map(encodeURIComponent).join('/')}</loc><lastmod>${data.week_start}</lastmod></url>`).join('\n')}\n</urlset>\n`);

if (process.argv.includes('--og')) {
  const { Resvg } = await import('@resvg/resvg-js');
  const font = { fontFiles: [new URL('fonts/GasoekOne.ttf', root).pathname], loadSystemFonts: false, defaultFontFamily: 'Gasoek One' };
  const band = (a, b, c) => { const x = a * 300, y = b * 300; return `<path d="M${x} -10V250C${x} 340 ${y} 340 ${y} 430V640H${y + 300}V430C${y + 300} 340 ${x + 300} 340 ${x + 300} 250V-10Z" fill="${c}" stroke="#17141c" stroke-width="8"/>`; };
  const text = (t, y, size, fill) => `<text x="600" y="${y}" font-family="Gasoek One" font-size="${size}" text-anchor="middle" fill="${fill}" stroke="#17141c" stroke-width="${size * .2}" stroke-linejoin="round" paint-order="stroke">${esc(t)}</text>`;
  await rm(at('og/'), { recursive: true, force: true }); await mkdir(at('og/'));
  const draw = (name, big, small) => {
    const size = Math.min(210, 1050 / [...big].reduce((n, c) => n + (c === ' ' || c === ',' ? .35 : .95), 0));
    const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="1200" height="630"><rect width="1200" height="630" fill="#17141c"/>${band(0, 1, COLORS[2])}${band(1, 2, COLORS[3])}${band(2, 3, COLORS[1])}${band(3, 0, COLORS[0])}${text(big, 330, size, '#fff')}${text(small, 520, 110, '#ffe14d')}</svg>`;
    return writeFile(at(`og/${name}.png`), new Resvg(svg, { font }).render().asPng());
  };
  await draw('home', '역전곡', '순위가 뒤집혔다');
  for (const s of data.songs) await draw(s.key, s.name, `역전 ${flips(s)}번`);
}
console.log(`페이지 ${urls.length}개`);
