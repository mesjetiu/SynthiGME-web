"""Nota por nota, a cuántos cents suena el tema: python afinacion-partitura.py <wav> <json: [[parte, s0, s1, hercios]…]>. Se mira el final de
cada nota, en la octava en que más suena, y el pico que haya a menos de medio tono."""
import sys, json, numpy as np
b = open(sys.argv[1], 'rb').read(); x = np.frombuffer(b[44:], '<f4').reshape(-1, 2).mean(1); FS = 48000; por = {}
for parte, s0, s1, f0 in json.load(open(sys.argv[2])):
    m = x[int((s0 + (s1 - s0) * .5) * FS):int((s1 - .02) * FS)]; N = 2 ** 18; e = np.abs(np.fft.rfft(m * np.hanning(len(m)), N)); mejor = (0, 0, 0)
    for o in (1, 2, 4):
        i, j = (int(f0 * o * 2 ** (c / 1200) * N / FS) for c in (-60, 60)); k = i + int(e[i:j].argmax())
        y = np.log(e[k - 1:k + 2] + 1e-9); d = (y[0] - y[2]) / (2 * (y[0] - 2 * y[1] + y[2]) or 1)
        mejor = max(mejor, (float(e[k]), 1200 * np.log2((k + d) * FS / N / (f0 * o)), o))
    por.setdefault(parte, []).append((round(mejor[1]), mejor[2]))
for p, l in por.items(): print(p, 'a menos de 10 cents:', sum(abs(c) < 10 for c, _ in l), 'de', len(l), '|', ' '.join(f'{c:+d}×{o}' for c, o in l))
