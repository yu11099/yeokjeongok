"""음원을 반주와 멜로디로 나눈 뒤 멜로디를 받아 적는다.
  python scripts/beats.py 폴더 이름=후보:기준BPM ...      (후보.lead.wav, 후보.back.wav가 있어야 한다. scripts/split.py)
1) 드럼에서 일정한 빠르기의 격자와 마디 첫 박을 찾는다
2) 멜로디에서 음의 시작, 높이, 길이를 받아 적는다(basic-pitch)
3) 멜로디가 가장 꽉 찬 23마디를 골라 music/에 저장하고, 음들을 js/beats.js에 적는다"""
import json, os, re, subprocess, sys, warnings
warnings.filterwarnings('ignore')
import numpy as np, librosa, soundfile as sf

SR, HOP, BARS, PAD = 44100, 256, 23, .1
ROOT = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..')

def flux(y, lo, hi):
    S = np.abs(librosa.stft(y, n_fft=2048, hop_length=HOP)); f = librosa.fft_frequencies(sr=SR, n_fft=2048)
    L = np.log1p(30 * S / (np.percentile(S, 99.5) + 1e-9)); v = np.concatenate([[0], np.maximum(0, np.diff(L[(f >= lo) & (f < hi)], axis=1)).mean(0)])
    return v / (np.percentile(v, 99) + 1e-9)

def grid(e, near):
    t = np.arange(len(e)) * HOP / SR; x = e - e.mean(); best = (-1, near)
    for span, n in ((.03, 241), (.0015, 121)):
        for b in np.linspace(best[1] * (1 - span), best[1] * (1 + span), n):
            v = sum(abs((x * np.exp(-2j * np.pi * t * b * k / 60)).sum()) for k in (1, 2))
            if v > best[0]: best = (v, b)
    p = 60 / best[1]; at = lambda ph: np.interp(np.arange(ph, t[-1], p), t, e).mean()
    ph = max(np.arange(0, p, .001), key=at)
    return best[1], ph, at(ph) / np.mean([at((ph + p * k) % p) for k in (.25, .5, .75)])

def transcribe(path, onset):
    """[(시작, 끝, 음, 세기)]. 함께 울리는 음들 가운데 맨 위의 또렷한 음을 멜로디로 본다."""
    import basic_pitch
    from basic_pitch.inference import predict
    model = os.path.join(os.path.dirname(basic_pitch.__file__), 'saved_models/icassp_2022/nmp.onnx')
    out = os.dup(1); null = os.open(os.devnull, os.O_WRONLY); os.dup2(null, 1)
    try: _, _, ev = predict(path, model, onset_threshold=.5, frame_threshold=.3, minimum_note_length=60, minimum_frequency=200, maximum_frequency=2400)
    finally: os.dup2(out, 1)
    ev = sorted((float(a), float(b), int(p), float(v)) for a, b, p, v, _ in ev); groups = []
    for n in ev:
        if groups and n[0] - groups[-1][0][0] < .05: groups[-1].append(n)
        else: groups.append([n])
    t = np.arange(len(onset)) * HOP / SR; line = []
    for g in groups:
        top = max(x[3] for x in g); best = max((x for x in g if x[3] >= .72 * top), key=lambda x: x[2]); a = best[0]
        w = (t > a - .045) & (t < a + .045)
        if not w.any(): continue
        a = t[w][onset[w].argmax()]; line.append((a, best[1], best[2], best[3] * (.4 + min(1, onset[w].max())), len(g)))
    return line

def analyse(folder, name, near):
    back, _ = librosa.load(f'{folder}/{name}.back.wav', sr=SR, mono=False); lead, _ = librosa.load(f'{folder}/{name}.lead.wav', sr=SR, mono=False)
    b, l = back.mean(0), lead.mean(0); kick, snap = flux(b, 30, 120), flux(b, 1500, 5000); e = kick + snap
    bpm, ph, clear = grid(e, near); p = 60 / bpm; bar = 4 * p; six = bar / 16; t = np.arange(len(e)) * HOP / SR
    beats = np.arange(ph, len(b) / SR - .05, p); at = lambda v: np.array([v[(t >= q - .03) & (t <= q + .03)].max(initial=0) for q in beats]); k, s, i = at(kick), at(snap), np.arange(len(beats))
    line = transcribe(f'{folder}/{name}.lead.wav', flux(l, 250, 6000))
    st = np.array([x[0] for x in line]); fo = np.array([x[3] for x in line])
    z = lambda v: (v - v.mean()) / (v.std() + 1e-9)
    strong = np.array([fo[np.abs(st - q) < .05].sum() for q in beats])   # 멜로디가 첫 박에 힘을 준다
    down = max(range(4), key=lambda q: z(k)[i % 4 == q].mean() * .8 + z(k)[i % 4 == (q + 2) % 4].mean() * .4 + z(s)[i % 4 == (q + 1) % 4].mean() * .7 + z(s)[i % 4 == (q + 3) % 4].mean() * .7 + z(strong)[i % 4 == q].mean() * .4)
    first = beats[down]; count = int((len(b) / SR - first) / bar)
    pos = (st - first) / six; slot = np.round(pos).astype(int); slip = (pos - slot) * six
    lag = float(np.median(slip)) if len(slip) else 0
    per = np.array([((slot // 16) == q).sum() for q in range(count)]); db = lambda x: 20 * np.log10(np.sqrt((x ** 2).mean()) + 1e-6)
    cut = lambda y, q: y[int((first + q * bar) * SR):int((first + (q + 1) * bar) * SR)]
    kb = np.array([k[down + q * 4:down + q * 4 + 4].mean() for q in range(count)])
    def worth(q):
        w = per[q + 1:q + BARS]; full = np.clip(w / 5, 0, 1).mean(); grow = np.log((w[12:].mean() + 1) / (w[:8].mean() + 1))
        return full * 3 + np.clip(grow, -1, .6) + np.percentile(kb[q:q + BARS], 15) + (.3 if q % 4 == 3 else 0)
    starts = range(0, count - BARS + 1)
    if not len(starts): return None
    start = max(starts, key=worth); keep = (slot >= start * 16) & (slot < (start + BARS) * 16)
    mid = lambda y: librosa.effects.preemphasis(y, coef=.9)
    c = np.zeros(12); [c.__setitem__(x[2] % 12, c[x[2] % 12] + x[3]) for x, q in zip(line, keep) if q]; c /= c.sum() + 1e-9
    fit = max(sum(c[(r + d) % 12] for d in (0, 2, 4, 5, 7, 9, 11)) for r in range(12))
    y0, y1 = int((first + start * bar) * SR), int((first + (start + BARS) * bar) * SR)
    # 두 마디 무늬가 얼마나 되풀이되는가
    pat = np.zeros((BARS, 16)); [pat.__setitem__((q // 16 - start, q % 16), 1) for q in slot[keep]]; two = pat[1:23].reshape(11, 32); same = np.mean([max((two[a] * two[b_]).sum() / max(1, np.maximum(two[a], two[b_]).sum()) for b_ in range(11) if b_ != a) for a in range(11)])
    return dict(back=back, lead=lead, bpm=bpm, clear=clear, first=first, bar=bar, start=start, count=count, line=line, slot=slot, slip=slip, lag=lag, keep=keep, per=per[start:start + BARS], kick=kick, snap=snap, t=t,
                info=dict(또렷=round(float(clear), 1), 멜로디dB=round(db(mid(l[y0:y1])) - db(mid(b[y0:y1])), 1), 마디당=round(float(per[start + 1:start + BARS].mean()), 1), 빈마디=int((per[start + 1:start + BARS] < 2).sum()), 벗어남ms=round(float(np.median(np.abs(slip[keep] - lag))) * 1000), 겹음=round(float(np.mean([x[4] for x, q in zip(line, keep) if q])), 1), 조=round(float(fit), 2), 되풀이=round(float(same), 2), 음종류=len({x[2] for x, q in zip(line, keep) if q})))

def export(name, a):
    six = a['bar'] / 16; t0 = a['first'] + a['start'] * a['bar']; best = {}
    for (s, e, m, v, _), q, k in zip(a['line'], a['slot'], a['keep']):
        q -= a['start'] * 16
        if k and (q not in best or best[q][3] < v): best[q] = (s, e, m, v)
    top = np.percentile([x[3] for x in best.values()], 95); notes = []; order = sorted(best)
    for i, q in enumerate(order):
        s, e, m, v = best[q]; nxt = order[i + 1] if i + 1 < len(order) else q + 8
        notes.append([int(q), m, int(max(1, min(nxt - q, round((e - s) / six) or 1))), int(np.clip(round(v / top * 9), 1, 9)), round((s - t0 - q * six) * 1000)])
    e = np.maximum(a['kick'], a['snap']); slots = t0 + np.arange(BARS * 16) * six
    drum = ''.join(str(int(np.clip(round(e[(a['t'] >= s - .03) & (a['t'] <= s + .035)].max(initial=0) * 9), 0, 9))) for s in slots)
    i0, i1 = int(t0 * SR), int((t0 + (BARS + 1) * a['bar']) * SR); two = [a[k][:, i0:i1].copy() for k in ('back', 'lead')]
    # 휴대폰 스피커는 저음을 못 낸다. 저음을 덜고 중고음을 올린다. 멜로디는 반주보다 앞에 선다.
    n = two[0].shape[1]; f = np.fft.rfftfreq(n, 1 / SR); eq = 10 ** ((-6 / (1 + (f / 180) ** 2) + 4 / (1 + (700 / np.maximum(f, 1)) ** 2) - 30 / (1 + (f / 28) ** 6)) / 20)
    back, lead = (np.fft.irfft(np.fft.rfft(y, axis=1) * eq, n, axis=1) for y in two)
    # 멜로디의 크기는 음이 울리는 순간들로 잰다
    loud = lambda y: np.sqrt(np.percentile(librosa.feature.rms(y=y.mean(0), frame_length=4096, hop_length=2048)[0], 80) ** 2 + 1e-9)
    back = np.tanh(back * 10 ** (-15 / 20) / loud(back) * 1.1) * .93; lead = np.tanh(lead * 10 ** (-13 / 20) / loud(lead) * 1.1) * .93
    ramp = np.linspace(0, 1, 150); back[:, :150] *= ramp; pad = np.zeros((2, int(PAD * SR))); os.makedirs(f'{ROOT}/music', exist_ok=True)
    back, lead = np.concatenate([pad, back], 1), np.concatenate([pad, lead], 1)
    head = np.abs(back[0][:int(SR * .5)]); mark = float(np.argmax(head > head.max() * .3) / SR)
    for kind, y in (('back', back), ('lead', lead)):
        sf.write(f'/tmp/{name}.wav', y.T, SR); subprocess.run(['ffmpeg', '-v', 'error', '-y', '-i', f'/tmp/{name}.wav', '-b:a', '112k', f'{ROOT}/music/{name}.{kind}.mp3'], check=True)
    return dict(bpm=round(a['bpm'], 3), start=PAD, mark=round(mark, 4), drum=drum, notes=notes)

if __name__ == '__main__':
    out, folder = f'{ROOT}/js/beats.js', sys.argv[1]; rank = sys.argv[2] == 'rank'; old = {}
    if not rank and os.path.exists(out):
        old = {k: v for k, v in json.loads(re.search(r'export default (.*);', open(out).read(), re.S).group(1)).items() if 'notes' in v}
    for arg in sys.argv[3 if rank else 2:]:
        name, rest = arg.split('=') if '=' in arg else (None, arg); cand, near = rest.rsplit(':', 1); a = analyse(folder, cand, float(near))
        if a is None: print(cand, '짧음'); continue
        print(cand, round(a['bpm'], 1), a['info'], '마디별', ''.join(format(min(15, x), 'x') for x in a['per']), flush=True)
        if not rank: old[name] = export(name, a)
    if not rank: open(out, 'w').write('// scripts/beats.py가 음원에서 받아 적은 값. 손으로 고치지 않는다.\n// notes: [16분음표 칸, 음 높이, 길이(칸), 세기(1~9), 칸에서 벗어난 시간(ms)]\nexport default ' + re.sub(r'\[\s+(-?\d+),\s+(\d+),\s+(\d+),\s+(\d+),\s+(-?\d+)\s+\]', r'[\1,\2,\3,\4,\5]', json.dumps(old, ensure_ascii=False, indent=1)) + ';\n')
