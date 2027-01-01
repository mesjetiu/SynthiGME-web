"""Compara dos tomas de una demo, por tramos de 3 s: las casa por el ataque, quita la ganancia de conjunto y dice los tramos que se
apartan más de 1,5 dB. Entran .raw (s16le, 48 kHz, estéreo) o lo que lea ffmpeg. `parecido.py <de referencia> <grabada> [duración]`"""
import subprocess, sys
import numpy as np
FS = 48000
def leer(f):
    a = ['-f', 's16le', '-ar', '48000', '-ac', '2'] if f.endswith('.raw') else []
    return np.frombuffer(subprocess.run(['ffmpeg', '-v', 'error', *a, '-i', f, '-f', 'f32le', '-ac', '2', '-ar', '48000', '-'], capture_output=True, check=True).stdout, '<f4').reshape(-1, 2)
def envolvente(x, n=480):
    m = (x[:len(x) // n * n] ** 2).mean(1).reshape(-1, n).mean(1)
    return 10 * np.log10(m + 1e-9)
r, g = leer(sys.argv[1]), leer(sys.argv[2])
er, eg = envolvente(r), envolvente(g)
# El corrimiento que mejor casa las dos envolventes, de centésima en centésima
c = np.maximum(er, -60) - np.maximum(er, -60).mean(); d = np.maximum(eg, -60) - np.maximum(eg, -60).mean()
n = len(c) + len(d); k = np.fft.irfft(np.fft.rfft(d, n) * np.conj(np.fft.rfft(c, n)), n)
s = int(np.argmax(k)); s = s - n if s > n // 2 else s
p = s * 480
g = g[p:] if p >= 0 else np.vstack([np.zeros((-p, 2), 'f4'), g])
L = min(len(r), len(g)); T = 3 * FS
nivel = lambda x: np.array([10 * np.log10(((x[i:i + T] - x[i:i + T].mean(0)) ** 2).mean() + 1e-12) for i in range(0, L - T // 2, T)])
a, b = nivel(r), nivel(g)
fuerte = a > a.max() - 45
gan = np.median((b - a)[fuerte]); dif = b - a - gan
print(f'corrida {p / FS:.2f} s, ganancia {gan:+.1f} dB, tramos {len(a)}: {np.sum(np.abs(dif[fuerte]) <= 1.5)} de {fuerte.sum()} a menos de 1,5 dB; el peor, {dif[fuerte][np.argmax(np.abs(dif[fuerte]))]:+.1f}')
for i in range(len(a)):
    if abs(dif[i]) > 1.5: print(f'  {i * 3:4d} s  referencia {a[i]:6.1f}  {dif[i]:+5.1f} dB' + ('' if fuerte[i] else '  (muy flojo)'))
# Huecos: más de 3 ms de ceros exactos con sonido a los dos lados
z = np.all(np.abs(g) < 1.5 / 32768, 1); q = np.flatnonzero(np.diff(np.r_[0, z, 0])); h = []
for u, v in zip(q[::2], q[1::2]):
    if v - u > 144 and u > 480 and v + 480 < L:
        lados = [np.sqrt((y ** 2).mean()) for y in (g[u - 480:u], g[v:v + 480])]
        if min(lados) > 0.003: h.append((u / FS, (v - u) / 48))
print('huecos', len(h), ' '.join(f'{t:.2f}s({m:.0f}ms)' for t, m in h[:20]))
