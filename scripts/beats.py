"""노래에서 목소리를 떼어 내고, 그 멜로디를 받아 적는다.
  python scripts/beats.py 폴더 이름=후보:기준BPM ...      (후보.lead.wav, 후보.back.wav가 있어야 한다. scripts/split.py)
1) 드럼에서 일정한 빠르기의 격자와 마디 첫 박을 찾는다
2) 목소리에서 음의 시작, 높이, 길이를 받아 적는다(basic-pitch)
3) 멜로디가 가장 꽉 찬 23마디를 골라 반주를 music/에 저장하고, 음들을 js/beats.js에 적는다"""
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

def transcribe(path, onset, bpm, t0):
    """노래 한 줄을 받아 적는다. [(시작, 끝, 음, 세기)]. 겹치면 더 또렷한 음 하나만 남긴다."""
    import basic_pitch
    from basic_pitch.inference import predict
    model = os.path.join(os.path.dirname(basic_pitch.__file__), 'saved_models/icassp_2022/nmp.onnx')
    out = os.dup(1); null = os.open(os.devnull, os.O_WRONLY); os.dup2(null, 1)
    try: _, _, ev = predict(path, model, onset_threshold=.45, frame_threshold=.28, minimum_note_length=75, minimum_frequency=160, maximum_frequency=1200)
    finally: os.dup2(out, 1)
    ev = sorted([float(a), float(b), int(p), float(v)] for a, b, p, v, _ in ev); t = np.arange(len(onset)) * HOP / SR
    hit = lambda a: onset[(t > a - .05) & (t < a + .05)].max(initial=0)
    keep = []
    for n in sorted(ev, key=lambda x: -x[3] * (x[1] - x[0]) ** .3):   # 또렷하고 긴 음부터 자리를 잡는다
        a, b = n[0], n[1]
        for k in keep:
            if k[0] <= a < k[1]: a = k[1] if k[1] - a < .5 * (b - a) else b
            if a < k[0] < b: b = k[0]
        if b - a > .07 and n[3] > .3: keep.append([a, b, n[2], n[3]])
    line = []
    for n in sorted(keep):
        if line and n[2] == line[-1][2] and n[0] - line[-1][1] < .06 and hit(n[0]) < .22: line[-1][1] = n[1]; continue   # 이어진 한 음
        if line and abs(n[2] - line[-1][2]) == 12 and n[1] - n[0] < .15: continue   # 옥타브로 튄 조각
        line.append(n)
    return line

def analyse(folder, name, near):
    back, _ = librosa.load(f'{folder}/{name}.back.wav', sr=SR, mono=False); lead, _ = librosa.load(f'{folder}/{name}.lead.wav', sr=SR, mono=False)
    b, l = back.mean(0), lead.mean(0); kick, snap = flux(b, 30, 120), flux(b, 1500, 5000); e = kick + snap
    bpm, ph, clear = grid(e, near); p = 60 / bpm; bar = 4 * p; six = bar / 16; t = np.arange(len(e)) * HOP / SR
    beats = np.arange(ph, len(b) / SR - .05, p); at = lambda v: np.array([v[(t >= q - .03) & (t <= q + .03)].max(initial=0) for q in beats]); k, s, i = at(kick), at(snap), np.arange(len(beats))
    line = transcribe(f'{folder}/{name}.lead.wav', flux(l, 250, 6000), bpm, ph)
    c = np.zeros(12); [c.__setitem__(x[2] % 12, c[x[2] % 12] + (x[1] - x[0])) for x in line]
    key = max(range(12), key=lambda r: sum(c[(r + d) % 12] for d in (0, 2, 4, 5, 7, 9, 11)) + .5 * sum(c[(r + d) % 12] for d in (0, 2, 4, 7, 9))); scale = {(key + d) % 12 for d in (0, 2, 4, 5, 7, 9, 11)}
    fit = sum(c[k_] for k_ in scale) / (c.sum() + 1e-9)
    st = np.array([x[0] for x in line]); fo = np.array([x[3] for x in line])
    z = lambda v: (v - v.mean()) / (v.std() + 1e-9)
    strong = np.array([fo[np.abs(st - q) < .05].sum() for q in beats])   # 멜로디가 첫 박에 힘을 준다
    down = max(range(4), key=lambda q: z(k)[i % 4 == q].mean() * .8 + z(k)[i % 4 == (q + 2) % 4].mean() * .4 + z(s)[i % 4 == (q + 1) % 4].mean() * .7 + z(s)[i % 4 == (q + 3) % 4].mean() * .7 + z(strong)[i % 4 == q].mean() * .4)
    first = beats[down]; count = int((len(b) / SR - first) / bar)
    pos = (st - first) / six; r = np.round(pos); lag = float(np.median((pos - r)))   # 목소리는 드럼보다 조금 늦거나 빠르다. 그 버릇을 빼고 칸에 맞춘다
    pos = pos - lag; near16, near8 = np.round(pos), np.round(pos / 2) * 2; slot = np.where(np.abs(pos - near8) <= .72, near8, near16).astype(int); slip = (pos - slot) * six; lag = 0
    per = np.array([((slot // 16) == q).sum() for q in range(count)]); db = lambda x: 20 * np.log10(np.sqrt((x ** 2).mean()) + 1e-6)
    cut = lambda y, q: y[int((first + q * bar) * SR):int((first + (q + 1) * bar) * SR)]
    kb = np.array([k[down + q * 4:down + q * 4 + 4].mean() for q in range(count)])
    def worth(q):
        w = per[q + 1:q + BARS]; pair = w[:22].reshape(11, 2).sum(1)   # 두 마디마다 멜로디가 고르게 있는가
        grow = np.log((w[12:].mean() + 1) / (w[:8].mean() + 1))
        return np.clip(pair / 8, 0, 1).mean() * 3 - (pair < 4).sum() * .5 + np.clip(grow, -1, .5) + np.percentile(kb[q:q + BARS], 15) * .7 + (.25 if q % 4 == 3 else 0)
    starts = range(0, count - BARS + 1)
    if not len(starts): return None
    start = max(starts, key=worth); keep = (slot >= start * 16) & (slot < (start + BARS) * 16)
    mid = lambda y: librosa.effects.preemphasis(y, coef=.9)
    y0, y1 = int((first + start * bar) * SR), int((first + (start + BARS) * bar) * SR)
    # 두 마디 무늬가 얼마나 되풀이되는가
    pat = np.zeros((BARS, 16)); [pat.__setitem__((q // 16 - start, q % 16), 1) for q in slot[keep]]; two = pat[1:23].reshape(11, 32); same = np.mean([max((two[a] * two[b_]).sum() / max(1, np.maximum(two[a], two[b_]).sum()) for b_ in range(11) if b_ != a) for a in range(11)])
    return dict(back=back, lead=lead, bpm=bpm, clear=clear, first=first, bar=bar, start=start, count=count, line=line, slot=slot, slip=slip, lag=lag, keep=keep, scale=scale, per=per[start:start + BARS], kick=kick, snap=snap, t=t,
                info=dict(또렷=round(float(clear), 1), 멜로디dB=round(db(mid(l[y0:y1])) - db(mid(b[y0:y1])), 1), 마디당=round(float(per[start + 1:start + BARS].mean()), 1), 빈마디=int((per[start + 1:start + BARS] < 1).sum()), 성긴곳=int((per[start + 1:start + 23].reshape(11, 2).sum(1) < 5).sum()), 벗어남ms=round(float(np.median(np.abs(slip[keep] - lag))) * 1000), 음역=int(np.ptp([x[2] for x, q in zip(line, keep) if q])), 긴음=round(float(np.mean([x[1] - x[0] > p for x, q in zip(line, keep) if q])), 2), 조=round(float(fit), 2), 되풀이=round(float(same), 2), 음종류=len({x[2] for x, q in zip(line, keep) if q})))

def export(name, a):
    six = a['bar'] / 16; t0 = a['first'] + a['start'] * a['bar']; best = {}
    for (s, e, m, v), q, k in zip(a['line'], a['slot'], a['keep']):
        q = int(q) - a['start'] * 16
        if k and (q not in best or best[q][1] - best[q][0] < e - s): best[q] = (s, e, m, v)
    # 조에서 벗어난 짧은 음은 미끄러지는 목소리다. 가까운 조 안의 음으로 옮긴다.
    fix = lambda m, d: m if m % 12 in a['scale'] or d > 60 / a['bpm'] * .9 else min((m - 1, m + 1), key=lambda x: (x % 12 not in a['scale'], -x))
    up = 12 * max(0, round((77 - np.median([x[2] for x in best.values()])) / 12)); order = sorted(best); notes = []   # 피아노의 밝은 자리(파5 언저리)로 옮긴다
    # 옥타브가 튄 음은 둘레 음들 가까이로 되돌린다
    raw = [best[q][2] for q in order]
    for i, q in enumerate(order):
        mid = np.median(raw[max(0, i - 6):i + 7]); s, e, m, v = best[q]
        while m - mid > 9: m -= 12
        while mid - m > 9: m += 12
        best[q] = (s, e, m, v)
    for i, q in enumerate(order):
        s, e, m, v = best[q]; nxt = order[i + 1] if i + 1 < len(order) else q + 8; n = max(1, round((e - s) / six))
        if nxt - q - n <= 1: n = nxt - q   # 이어 부른 음은 이어 준다
        notes.append([q, fix(m, e - s) + up, int(min(n, nxt - q, 16)), int(np.clip(round((v - .25) * 14), 2, 9))])
    y = a['back'][:, int(t0 * SR):int((t0 + (BARS + 1) * a['bar']) * SR)].copy()
    # 휴대폰 스피커는 저음을 못 낸다. 저음을 덜고 중고음을 올리되, 피아노가 설 자리(700~2500Hz)는 조금 비워 둔다.
    n = y.shape[1]; f = np.fft.rfftfreq(n, 1 / SR); eq = 10 ** ((-6 / (1 + (f / 180) ** 2) + 3.5 / (1 + (700 / np.maximum(f, 1)) ** 2) - 3 * np.exp(-(np.log2(np.maximum(f, 1) / 1300) / .8) ** 2) - 30 / (1 + (f / 28) ** 6)) / 20)
    y = np.fft.irfft(np.fft.rfft(y, axis=1) * eq, n, axis=1); loud = np.sqrt(np.percentile(librosa.feature.rms(y=y.mean(0), frame_length=4096, hop_length=2048)[0], 80) ** 2 + 1e-9)
    y = np.tanh(y * 10 ** (-14 / 20) / loud * 1.1) * .93; y[:, :150] *= np.linspace(0, 1, 150); y = np.concatenate([np.zeros((2, int(PAD * SR))), y], 1)
    head = np.abs(y[0][:int(SR * .5)]); mark = float(np.argmax(head > head.max() * .3) / SR)
    os.makedirs(f'{ROOT}/music', exist_ok=True); sf.write(f'/tmp/{name}.wav', y.T, SR); subprocess.run(['ffmpeg', '-v', 'error', '-y', '-i', f'/tmp/{name}.wav', '-b:a', '128k', f'{ROOT}/music/{name}.mp3'], check=True)
    return dict(bpm=round(a['bpm'], 3), start=PAD, mark=round(mark, 4), notes=notes)

if __name__ == '__main__':
    out, folder = f'{ROOT}/js/beats.js', sys.argv[1]; rank = sys.argv[2] == 'rank'; old = {}
    if not rank and os.path.exists(out):
        old = {k: v for k, v in json.loads(re.search(r'export default (.*);', open(out).read(), re.S).group(1)).items() if 'notes' in v}
    for arg in sys.argv[3 if rank else 2:]:
        name, rest = arg.split('=') if '=' in arg else (None, arg); cand, near = rest.rsplit(':', 1); a = analyse(folder, cand, float(near))
        if a is None: print(cand, '짧음'); continue
        print(cand, round(a['bpm'], 1), a['info'], '마디별', ''.join(format(min(15, x), 'x') for x in a['per']), flush=True)
        if not rank: old[name] = export(name, a)
    if not rank: open(out, 'w').write('// scripts/beats.py가 음원에서 받아 적은 값. 손으로 고치지 않는다.\n// notes: [16분음표 칸, 음 높이, 길이(칸), 세기(1~9)]\nexport default ' + re.sub(r'\[\s+(\d+),\s+(\d+),\s+(\d+),\s+(\d+)\s+\]', r'[\1,\2,\3,\4]', json.dumps(old, ensure_ascii=False, indent=1)) + ';\n')
