"""음원에서 박자표를 만든다.  python3 scripts/beats.py 폴더 이름=파일.wav:기준BPM ...
1) 일정한 빠르기의 격자를 찾고(어긋남이 크면 버린다) 2) 마디의 첫 박과 네 마디 악절을 찾고
3) 게임 길이(23마디)만큼 잘라 music/<이름>.mp3로 저장하고 4) 16분음표 칸마다 킥·박수·멜로디의 세기를 js/beats.js에 적는다."""
import json, os, re, subprocess, sys
import numpy as np, librosa, soundfile as sf
from scipy.signal import find_peaks

SR, HOP, BARS, PAD = 44100, 256, 23, .1
ROOT = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..')

def flux(y):
    S = np.abs(librosa.stft(y, n_fft=2048, hop_length=HOP)); f = librosa.fft_frequencies(sr=SR, n_fft=2048)
    L = np.log1p(30 * S / np.percentile(S, 99.5))
    b = lambda lo, hi: np.concatenate([[0], np.maximum(0, np.diff(L[(f >= lo) & (f < hi)], axis=1)).mean(0)])
    return b(30, 120), b(1500, 5000), b(250, 1500)

def grid(e, near):
    """박자가 가장 또렷해지는 빠르기와 첫 박의 시각"""
    t = np.arange(len(e)) * HOP / SR; x = e - e.mean(); best = (-1, near)
    for span, n in ((.03, 241), (.0015, 121)):
        for b in np.linspace(best[1] * (1 - span), best[1] * (1 + span), n):
            v = sum(abs((x * np.exp(-2j * np.pi * t * b * k / 60)).sum()) for k in (1, 2))
            if v > best[0]: best = (v, b)
    p = 60 / best[1]; at = lambda ph: np.interp(np.arange(ph, t[-1], p), t, e).mean()
    ph = max(np.arange(0, p, .001), key=at)
    return best[1], ph, at(ph) / np.mean([at((ph + p * k) % p) for k in (.25, .5, .75)])

def analyse(path, near):
    y2, _ = librosa.load(path, sr=SR, mono=False); y = y2.mean(0) if y2.ndim > 1 else y2
    kick, snap, tune = flux(y); n = lambda v: v / (np.percentile(v, 99) + 1e-9)
    e = n(kick) + n(snap); bpm, ph, clear = grid(e, near); p = 60 / bpm; t = np.arange(len(e)) * HOP / SR
    # 구간마다 격자에서 얼마나 밀리는가
    d = np.arange(-.05, .0501, .002)
    slip = [d[np.argmax([np.interp(a + x + np.arange(16) * p, t, e).mean() for x in d])] for a in np.arange(ph, t[-1] - 16 * p, 8 * p)]
    beats = np.arange(ph, len(y) / SR - .05, p); at = lambda v, w=.03: np.array([v[(t >= b - w) & (t <= b + w)].max(initial=0) for b in beats])
    harm = librosa.effects.harmonic(y, margin=3); C = librosa.feature.chroma_cqt(y=harm, sr=SR, hop_length=1024)
    cb = np.stack([C[:, int(b * SR / 1024):max(int(b * SR / 1024) + 1, int((b + p) * SR / 1024))].mean(1) for b in beats], 1)
    cb = cb / (np.linalg.norm(cb, axis=0) + 1e-9); turn = np.concatenate([[0], 1 - (cb[:, 1:] * cb[:, :-1]).sum(0)])
    k, s = at(n(kick)), at(n(snap)); i = np.arange(len(beats)); z = lambda v: (v - v.mean()) / (v.std() + 1e-9)
    down = max(range(4), key=lambda q: z(turn)[i % 4 == q].mean() * 1.2 + z(k)[i % 4 == q].mean() * .8 + z(k)[i % 4 == (q + 2) % 4].mean() * .4 + z(s)[i % 4 == (q + 1) % 4].mean() * .6 + z(s)[i % 4 == (q + 3) % 4].mean() * .6)
    first = beats[down]; bar = 4 * p; count = int((len(y) / SR - first) / bar)
    seg = [y[int((first + b * bar) * SR):int((first + (b + 1) * bar) * SR)] for b in range(count)]
    loud = np.array([20 * np.log10(np.sqrt((x ** 2).mean()) + 1e-6) for x in seg])
    M = np.stack([np.concatenate([librosa.feature.mfcc(y=x, sr=SR, n_mfcc=13).mean(1)[:13] / 20, C[:, int((first + b * bar) * SR / 1024):int((first + (b + 1) * bar) * SR / 1024)].mean(1)]) for b, x in enumerate(seg)])
    news = np.concatenate([[0], np.linalg.norm(np.diff(M, axis=0), axis=1)]); j = np.arange(count)
    phrase = max(range(4), key=lambda q: news[(j % 4 == q) & (j > 0) & (j < count - 2)].mean() if ((j % 4 == q) & (j > 0)).any() else -1)
    kb = np.array([k[down + b * 4:down + b * 4 + 4].mean() for b in range(count)])
    # 시작 마디: 다음 마디가 악절의 첫 마디이고, 내내 드럼이 있고, 뒤로 갈수록 커지는 곳
    def worth(b):
        w = slice(b, b + BARS); return np.percentile(kb[w], 15) * 2 + kb[w].mean() + (loud[b + 13:b + BARS].mean() - loud[b + 1:b + 9].mean()) * .06 + min(0, loud[w].min() - np.median(loud) + 9) * .2 + (.35 if (b + 1) % 4 == phrase else 0)
    starts = [b for b in range(0, count - BARS + 1)]
    if not starts: return None
    start = max(starts, key=worth)
    return dict(y=y2, bpm=bpm, clear=clear, slip=np.array(slip) * 1000, first=first, bar=bar, start=start, worth=worth(start), count=count, loud=loud[start:start + BARS], phrase=phrase, kick=kick, snap=snap, tune=tune, harm=harm, C=C, t=t)

NAMES = ['C', 'C#', 'D', 'D#', 'E', 'F', 'F#', 'G', 'G#', 'A', 'A#', 'B']

def peaks(harm):
    """또렷한 봉우리만 음으로 센다. [(시각, [(음, 크기), ...]), ...]"""
    S = np.abs(librosa.stft(harm, n_fft=16384, win_length=8192, hop_length=1024)); f = SR / 16384; lo, hi = int(180 / f), int(2100 / f); out = []
    for col in S.T:
        x = 20 * np.log10(col[:hi] + 1e-6); p, _ = find_peaks(x, prominence=15); p = p[p >= lo]; p = p[np.argsort(-col[p])[:7]]
        m = 69 + 12 * np.log2(np.maximum(p, 1) * f / 440); out.append([(int(round(a)), float(col[q]) ** .5) for a, q in zip(m, p) if abs(a - round(a)) < .35])
    return out

def tones(frames, a, b):
    c = np.zeros(12)
    for fr in frames[int(a * SR / 1024):max(int(a * SR / 1024) + 1, int(b * SR / 1024))]:
        for m, v in fr: c[m % 12] += v
    return c

def export(name, a):
    six = a['bar'] / 16; t0 = a['first'] + a['start'] * a['bar']; slots = t0 + np.arange(BARS * 16) * six
    def level(v):
        x = np.array([v[(a['t'] >= s - .03) & (a['t'] <= s + .035)].max(initial=0) for s in slots]); x = x - np.percentile(x, 15)
        return ''.join(str(int(q)) for q in np.clip(np.round(x / np.percentile(x, 95) * 9), 0, 9))
    # 조: 일곱 음 안에 가장 많이 들어가는 곳(비슷하면 다섯 음으로 가른다). 화음과 멜로디는 이 조 안에서만 고른다.
    frames = peaks(a['harm']); end = t0 + BARS * a['bar']; whole = tones(frames, t0, end); whole /= whole.sum()
    scale = lambda r, x: [(r + d) % 12 for d in x]; SEVEN, FIVE = (0, 2, 4, 5, 7, 9, 11), (0, 2, 4, 7, 9)
    key = max(range(12), key=lambda r: whole[scale(r, SEVEN)].sum() + .5 * whole[scale(r, FIVE)].sum()); fit = whole[scale(key, SEVEN)].sum()
    triads = [((key + d) % 12, m) for d, m in ((0, 0), (2, 1), (4, 1), (5, 0), (7, 0), (9, 1))]; chords = []
    for h in range(BARS * 2):
        c = tones(frames, t0 + h * a['bar'] / 2, t0 + (h + 1) * a['bar'] / 2)
        r, m = max(triads, key=lambda q: c[[q[0], (q[0] + 3 + (1 - q[1])) % 12, (q[0] + 7) % 12]] @ np.array([1.2, 1, 1])); chords.append(NAMES[r] + ('m' if m else ''))
    high, prev = [], 12
    for s in slots:
        v = {}
        for fr in frames[int((s + .02) * SR / 1024):int((s + max(six, .12)) * SR / 1024) + 1]:
            for m, x in fr:
                if 60 <= m < 96 and m % 12 in scale(key, SEVEN): v[m - 60] = v.get(m - 60, 0) + x
        prev = max(v, key=v.get) if v else prev; high.append(np.base_repr(prev, 36).lower())
    high = ''.join(high); print(name, '조', NAMES[key], '조 안의 음 %.0f%%' % (fit * 100))
    y = a['y'] if a['y'].ndim > 1 else np.stack([a['y']] * 2)
    cut = y[:, int(t0 * SR):int((t0 + (BARS + 1) * a['bar']) * SR)].copy()
    # 휴대폰 스피커는 저음을 못 낸다. 저음을 덜고 중고음을 올려, 같은 크기에서 멜로디와 박수가 들리게 한다.
    F = np.fft.rfft(cut, axis=1); f = np.fft.rfftfreq(cut.shape[1], 1 / SR); db = -6 / (1 + (f / 180) ** 2) + 4 / (1 + (700 / np.maximum(f, 1)) ** 2) - 30 / (1 + (f / 28) ** 6)
    cut = np.fft.irfft(F * 10 ** (db / 20), cut.shape[1], axis=1)
    cut = np.tanh(cut * 10 ** (-13.5 / 20) / np.sqrt((cut ** 2).mean()) * 1.15) * .93
    f = np.linspace(0, 1, 150); cut[:, :150] *= f; cut = np.concatenate([np.zeros((2, int(PAD * SR))), cut], 1)
    head = np.abs(cut[0][:int(SR * .5)]); mark = float(np.argmax(head > head.max() * .3) / SR)
    os.makedirs(f'{ROOT}/music', exist_ok=True); tmp = f'/tmp/{name}.wav'; sf.write(tmp, cut.T, SR)
    subprocess.run(['ffmpeg', '-v', 'error', '-y', '-i', tmp, '-b:a', '128k', f'{ROOT}/music/{name}.mp3'], check=True)
    return dict(bpm=round(a['bpm'], 3), start=PAD, mark=round(mark, 4), kick=level(a['kick']), snap=level(a['snap']), tune=level(a['tune']), high=high, key=NAMES[key], chords=chords)

if __name__ == '__main__':
    out, folder = f'{ROOT}/js/beats.js', sys.argv[1]
    old = json.loads(re.search(r'export default (.*);', open(out).read(), re.S).group(1)) if os.path.exists(out) else {}
    for arg in sys.argv[2:]:
        name, rest = arg.split('='); f, near = rest.rsplit(':', 1); a = analyse(os.path.join(folder, f), float(near)); old[name] = export(name, a)
        print(name, round(a['bpm'], 2), '밀림', np.abs(a['slip']).max())
    open(out, 'w').write('// scripts/beats.py가 음원에서 잰 값. 손으로 고치지 않는다. 한 칸이 16분음표, 16칸이 한 마디.\nexport default ' + json.dumps(old, ensure_ascii=False, indent=1) + ';\n')
