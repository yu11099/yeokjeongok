// data/songs.json → 검색과 공유를 위한 정적 페이지. 데이터를 새로 받을 때마다 다시 만든다.
//   node scripts/build.mjs          페이지, sitemap
//   node scripts/build.mjs --og     공유 그림까지 (@resvg/resvg-js 필요)
import { readFile, writeFile, rm, mkdir } from 'node:fs/promises';
import { overtakes } from '../js/chart.js';
import { braid, esc, day, file, COLORS } from '../js/braid.js';
import { rivals, steady, leap, split, surprise } from '../js/facts.js';

const SITE = 'https://yu11099.github.io/yeokjeongok/', GR = 'https://www.genrank.com/ko-kr/';
const root = new URL('../', import.meta.url), at = p => new URL(p, root);
const data = JSON.parse(await readFile(at('data/songs.json'), 'utf8'));
const wide = await readFile(at('data/wide.json'), 'utf8').then(JSON.parse).catch(() => null);
const found = new Map(data.songs.map(s => [s, surprise(s, wide?.week_start === data.week_start ? wide.songs[s.key] : null)]));
// 결과 화면이 읽을 곡별 대표 사실을 songs.json에 함께 적는다.
data.songs.forEach(s => { const f = found.get(s)[0]; s.fact = f && { title: f.title, proof: f.proof }; });
await writeFile(at('data/songs.json'), JSON.stringify(data, null, 1) + '\n');
const real = data.source === 'genrank';
const short = iso => iso.split('-').slice(1).map(Number).join('.');
const flips = s => s.weeks.reduce((n, _, w) => n + overtakes(s.brands, w).length, 0);
const brandUrl = b => `${GR}e/${encodeURIComponent(b.slug)}`;
const link = b => real ? `<a href="${brandUrl(b)}">${esc(b.name)}</a>` : esc(b.name);
const credit = s => real ? `<a href="${s.url}">출처: GenRank.com ${esc(s.name)}</a> ${day(data.week_start)} 주 측정` : '연습용 가상 데이터';

/** 사실 한 줄과 그 근거. */
function facts(s) {
  const r = rivals(s), l = leap(s), p = split(s), t = steady(s), out = found.get(s).filter(x => !x.title.includes('⇄')).slice(0, 3).map(x => [esc(x.title), esc(x.proof)]);
  if (r) out.push([`${esc(r.a.name)} ⇄ ${esc(r.b.name)}, 8주 동안 ${r.n}번 자리바꿈`, `${link(r.a)} ${r.a.ranks.join(' · ')}위<br>${link(r.b)} ${r.b.ranks.join(' · ')}위`]);
  if (p) out.push([`AI마다 가장 갈린 이름은 ${esc(p.brand.name)}`, `${esc(p.hi.name)} 답변 ${p.hi.trials}개 중 ${p.hi.mentions}번, ${esc(p.lo.name)} 답변 ${p.lo.trials}개 중 ${p.lo.mentions}번. 최근 4주. ${link(p.brand)}`]);
  if (l) out.push([`${esc(l.brand.name)}, 한 주 만에 ${l.from}위에서 ${l.to}위`, `${day(l.week)} 주. ${link(l.brand)}`]);
  if (t) out.push([`가장 덜 흔들린 이름은 ${esc(t.brand.name)}`, `8주 내내 ${t.hi}위에서 ${t.lo}위 사이. ${link(t.brand)}`]);
  return out;
}

function page({ path, title, desc, og, body }) {
  const up = '../'.repeat(path.split('/').length - 1), url = SITE + path.split('/').map(encodeURIComponent).join('/');
  return `<!DOCTYPE html>
<html lang="ko">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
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
    desc: `${names}. 8주 동안 AI 추천 순위가 ${n}번 뒤집혔습니다. ${f[0]?.[0] ?? ''}. 리듬게임으로 쳐 보세요.`,
    body: up => `<header><a class="logo" href="${up}">역전곡</a></header>
<main class="paper">
<h1>${esc(s.name)}</h1>
<p class="lead">8주 동안 ${n}번 뒤집혔다</p>
<figure>${braid(s)}</figure>
<a class="btn main" href="${up}#${s.key}">이 곡 치기</a>
<section><h2>순위표에 없는 사실</h2>
${f.map(([a, b]) => `<article><h3>${a}</h3><p>${b}</p></article>`).join('\n')}
</section>
<section><h2>8주 순위</h2>
<table><thead><tr><th>주</th>${s.weeks.map(w => `<th>${short(w.week_start)}</th>`).join('')}</tr></thead><tbody>
${s.brands.map((b, i) => `<tr><th><i style="background:${COLORS[i]}"></i><a href="${file(b.slug)}/">${esc(b.name)}</a></th>${b.ranks.map(r => `<td>${r}</td>`).join('')}</tr>`).join('\n')}
</tbody></table></section>
<section><h2>AI마다 언급한 횟수</h2>
<table><thead><tr><th>최근 4주</th>${s.brands.map(b => `<th>${esc(b.name)}</th>`).join('')}</tr></thead><tbody>
${s.ais.map(a => `<tr><th>${esc(a.name)}</th>${a.cells.map(c => `<td>${c.mentions}/${c.trials}</td>`).join('')}</tr>`).join('\n')}
</tbody></table></section>
${s.questions?.length ? `<section><h2>AI가 받은 질문</h2><ul>${s.questions.map(q => `<li><a href="${GR}q/${encodeURIComponent(q.slug)}">${esc(q.text)}</a></li>`).join('')}</ul></section>` : ''}
<p class="src">${credit(s)}. AI가 추천한 순위이며 품질이나 판매 순위가 아닙니다.</p>
<nav>${data.songs.filter(o => o !== s).map(o => `<a href="../${o.key}/">${esc(o.name)}</a>`).join('')}</nav>
</main>`,
  }));

  for (const [i, b] of s.brands.entries()) {
    const path = `${base}/${file(b.slug)}`, hi = Math.min(...b.ranks), lo = Math.max(...b.ranks), last = b.ranks.at(-1), prev = b.ranks.at(-2);
    const beat = s.weeks.flatMap((w, k) => overtakes(s.brands, k).filter(o => o.up === i || o.down === i).map(o => ({ w: w.week_start, up: o.up === i, who: s.brands[o.up === i ? o.down : o.up] })));
    const top = s.ais.map(a => ({ name: a.name, ...a.cells[i] })).sort((x, y) => y.mentions - x.mentions);
    urls.push(path + '/');
    await save(path, page({
      path: path + '/', og: s.key, title: `${b.name} AI 추천 순위 ${last}위 (${s.name}) | 역전곡`,
      desc: `${b.name}, ${day(data.week_start)} 주 ${s.name} AI 추천 ${last}위. 8주 동안 ${hi}위에서 ${lo}위 사이를 오갔고 다른 이름과 ${beat.length}번 자리를 바꿨습니다.`,
      body: up => `<header><a class="logo" href="${up}">역전곡</a></header>
<main class="paper">
<p class="crumb"><a href="../">${esc(s.name)}</a></p>
<h1>${esc(b.name)}</h1>
<p class="lead">이번 주 ${last}위, 지난주 ${prev}위</p>
<div class="run">${b.ranks.map((r, k) => `<span style="background:${r === hi ? COLORS[i] : '#fff'}"><b>${r}</b><small>${short(s.weeks[k].week_start)}</small></span>`).join('')}</div>
<a class="btn main" href="${up}#${s.key}">${esc(s.name)} 치기</a>
<section><h2>자리를 바꾼 순간</h2><ul>${beat.length ? beat.map(o => `<li>${day(o.w)}, ${o.up ? `${esc(o.who.name)} 앞으로` : `${esc(o.who.name)} 뒤로`}</li>`).join('') : '<li>8주 동안 없음</li>'}</ul></section>
<section><h2>언급한 AI</h2><ul>${top.map(a => `<li>${esc(a.name)} ${a.mentions}/${a.trials}</li>`).join('')}</ul></section>
${real ? `<a class="btn" href="${brandUrl(b)}">GenRank.com에서 AI 답변 보기</a>` : ''}
<p class="src">${credit(s)}. AI가 추천한 순위이며 품질이나 판매 순위가 아닙니다.</p>
</main>`,
    }));
  }
}

// 첫 화면 아래에 붙는 이번 주 기록. 표시(<!--week-->) 사이만 바꾼다.
const week = `<!--week-->
<section id="week">
<h2>지난주와 다른 답</h2>
<p>AI에게 뭘 살지 물었는데 지난주와 답이 달랐다면. ${real ? day(data.week_start) + ' 주까지 ' : ''}8주 동안 뒤집힌 순간입니다.</p>
${data.songs.map((s, i) => { return `<article style="--c:${COLORS[i % 4]}"><h3><a href="s/${s.key}/">${esc(s.name)}</a><b>${flips(s)}</b></h3><p>${s.fact ? `<strong>${esc(s.fact.title)}</strong><br>${esc(s.fact.proof)}` : ''}</p><p class="src">${real ? `<a href="${s.url}">출처: GenRank.com</a> ${day(data.week_start)} 주` : '가상 데이터'}</p></article>`; }).join('\n')}
</section>
<!--/week-->`;
const home = await readFile(at('index.html'), 'utf8');
if (!home.includes('<!--week-->')) throw new Error('index.html에 week 표시가 없습니다.');
await writeFile(at('index.html'), home.replace(/<!--week-->[\s\S]*<!--\/week-->/, () => week).replace(/<!--first-->[\s\S]*?<!--\/first-->/, () => `<!--first-->${esc(data.songs[0].name)}<!--/first-->`));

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
