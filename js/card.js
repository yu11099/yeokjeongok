// 내가 친 기록을 그림 한 장으로 만든다. 휴대폰의 공유 창에 그대로 실린다.
import { braid } from './braid.js';
import { plain } from './facts.js';

const INK = '#17141c', W = 1080, H = 1350, SHOW = '"Gasoek Full","IBM Plex Sans KR",sans-serif', BODY = '"IBM Plex Sans KR",sans-serif';

/** 글자를 폭에 맞춰 줄이고, 그래도 길면 두 줄로 나눈다. */
function fit(g, text, x, y, max, size, face, least = 44) {
  let lines = [text];
  const set = () => { g.font = `${face === BODY ? 700 : 400} ${size}px ${face}`; }, wide = () => Math.max(...lines.map(l => g.measureText(l).width)) > max;
  set();
  while (wide() && size > least) { size -= 2; set(); }
  if (wide() && text.includes(' ')) { const w = text.split(' '), k = Math.ceil(w.length / 2); lines = [w.slice(0, k).join(' '), w.slice(k).join(' ')]; while (wide() && size > 24) { size -= 2; set(); } }
  lines.forEach((l, i) => g.fillText(l, x, y + (i - (lines.length - 1) / 2) * size * 1.15));
}

/** @returns {Promise<File>} */
export async function card({ song, marks, points, line, ask, link, week }) {
  const cv = document.createElement('canvas'), g = cv.getContext('2d'); cv.width = W; cv.height = H;
  await Promise.all([document.fonts.load(`400 80px ${SHOW}`, '역전'), document.fonts.load(`700 40px ${BODY}`, '역전')]);
  const box = (x, y, w, h, c) => { g.fillStyle = c; g.fillRect(x, y, w, h); g.lineWidth = 9; g.strokeStyle = INK; g.strokeRect(x, y, w, h); };
  g.fillStyle = '#fff'; g.fillRect(0, 0, W, H); box(-10, -10, W + 20, 470, '#ffc61a');
  g.fillStyle = INK; g.textAlign = 'center';
  fit(g, song.name, W / 2, 110, 900, 52, BODY); fit(g, points.toLocaleString('ko-KR'), W / 2, 300, 960, 200, SHOW); fit(g, line, W / 2, 400, 960, 46, BODY);
  const pic = new Image(); pic.src = 'data:image/svg+xml,' + encodeURIComponent(braid(song, marks, 150).replace('<svg ', '<svg xmlns="http://www.w3.org/2000/svg" width="960" height="321" ')); await pic.decode();
  g.drawImage(pic, 60, 495);
  if (ask?.said) {
    const top = ask.said.names[0]; box(60, 860, 960, 290, '#ffe14d'); g.fillStyle = INK;
    fit(g, ask.text, W / 2, 922, 880, 44, BODY, 36); fit(g, plain(top.name), W / 2, 1036, 880, 84, SHOW, 50); g.font = `700 34px ${BODY}`; g.fillText(`AI 답변 ${ask.said.trials}개 중 ${top.n}개`, W / 2, 1122);
  } else if (song.fact) fit(g, song.fact.title, W / 2, 980, 940, 70, SHOW, 50);
  g.font = `400 62px ${SHOW}`; g.fillText('역전곡', W / 2, 1238); g.font = `700 30px ${BODY}`; g.fillText(`${link}   출처: GenRank.com ${week} 주`, W / 2, 1302);
  const blob = await new Promise(r => cv.toBlob(r, 'image/png'));
  return new File([blob], 'yeokjeongok.png', { type: 'image/png' });
}
