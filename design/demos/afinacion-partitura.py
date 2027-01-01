"""Nota por nota, a cuántos cents suena el tema y si se puede seguir: python afinacion-partitura.py <canales de sonar-partitura.mjs> <json> [wav]
json: [[parte, s0, s1, hercios, canal]…]. Por cada parte y canal, en la segunda mitad de cada nota (en la campana, en la primera: la cola se tuerce adrede): cents×octava del parcial que da la altura.
Con el wav, en mono y por encima de 300 Hz: qué armónico de la nota (del 1 al 6, el 8 o el 16) es el parcial más fuerte de la mezcla (·, si no es de ella, y cuál manda)."""
import sys, json, numpy as np
C = np.fromfile(sys.argv[1], '<f4').reshape(-1, 8); FS = 48000; N = 2 ** 18; por = {}; seg = {}
W = np.frombuffer(open(sys.argv[3], 'rb').read()[44:], '<f4').reshape(-1, 2).mean(1) if len(sys.argv) > 3 else None
def espectro(m):   # alisado unos 12 cents: un filtro cantando con ruido tiene la cima rota
    return np.sqrt(np.convolve(np.abs(np.fft.rfft(m * np.hanning(len(m)), N)) ** 2, np.hanning(33), 'same'))
def afina(e, k):
    y = np.log(e[k - 1:k + 2] + 1e-12); return (k + np.clip((y[0] - y[2]) / (2 * (y[0] - 2 * y[1] + y[2]) or 1), -.5, .5)) * FS / N   # en el borde no hay cima que ajustar
for parte, s0, s1, f0, c in json.load(open(sys.argv[2])):
    u, v = (.06, .48) if 'campana' in parte else (.45, .98); a, z = int((s0 + (s1 - s0) * u) * FS), int((s0 + (s1 - s0) * v) * FS); e = espectro(C[a:z, c - 1]); mejor = (0, 0, 0)
    for o in (.5, 1, 2, 4, 8):
        i, j = (int(f0 * o * 2 ** (q / 1200) * N / FS) for q in (-70, 70)); k = i + int(e[i:j].argmax()); mejor = max(mejor, (float(e[k]), 1200 * np.log2(afina(e, k) / (f0 * o)), o))
    por.setdefault(f'{parte} c{c}', []).append((round(mejor[1]), mejor[2]))
    if W is not None and f'{parte}' not in seg.setdefault('_' + parte, {c: 1}) and c in seg['_' + parte]:
        e = espectro(W[a:z]); i0 = int(300 * N / FS); f = afina(e, i0 + int(e[i0:].argmax())); k = max(1, round(f / f0)); q = 1200 * np.log2(f / (f0 * k))
        seg.setdefault(parte, []).append(f'{k:g}' if abs(q) < 30 and k in (1, 2, 3, 4, 5, 6, 8, 16) else f'·{f:.0f}')
for p, l in por.items(): print(p, 'a menos de 10 cents:', sum(abs(c) < 10 for c, _ in l), 'de', len(l), '|', ' '.join(f'{c:+d}×{o:g}' for c, o in l))
for p, l in seg.items():
    if p[0] != '_': print('se sigue', p, sum(v[0] != '·' for v in l), 'de', len(l), '|', ' '.join(l))
