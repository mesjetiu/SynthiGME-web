# Cuánta vida hay dentro del sonido, segundo a segundo: `vivo-partitura.py <segundos> <fichero>…` (wav o mp3). Una fila por cifra:
#   nivel   eficaz, en dB
#   mueve   cuánto cambia el espectro: la media, en dB, de lo que se mueve cada tercio de octava de una décima a la siguiente, quitado lo
#           que sube o baja todo a la vez (un fader no cuenta); solo los que están a menos de 40 dB del mayor
#   llenas  cuántos tercios de octava, de 29, están a menos de 30 dB del mayor: el cuerpo
#   ancho   los lados contra el centro, en dB
# y al final la media de los segundos que suenan, y qué parte del tiempo está a más de 50 dB por debajo del máximo: el silencio
import sys, subprocess, numpy as np
FS = 48000; N = 4800; f = np.fft.rfftfreq(4 * N, 1 / FS); C = 40 * 2 ** (np.arange(29) / 3); C = C[C < 16000]
B = [(f >= c * 2 ** (-1 / 6)) & (f < c * 2 ** (1 / 6)) for c in C]
for q in sys.argv[2:]:
    b = subprocess.run(['ffmpeg', '-v', 'error', '-t', sys.argv[1], '-i', q, '-f', 'f32le', '-ar', str(FS), '-ac', '2', '-'], capture_output=True, check=True).stdout
    x = np.frombuffer(b, '<f4').reshape(-1, 2).astype(float); m, l = x.mean(1), (x[:, 0] - x[:, 1]) / 2
    def bandas(v): return np.array([[(e[k] ** 2).sum() for k in B] for e in (np.abs(np.fft.rfft(v[i:i + 4 * N] * np.hanning(4 * N))) / N for i in range(0, len(v) - 4 * N, N))])
    E = bandas(x[:, 0]) + bandas(x[:, 1]); D = 10 * np.log10(E + 1e-12); alto = D.max(); T = 10 * np.log10(E.sum(1) + 1e-12); filas = {k: [] for k in ('nivel', 'mueve', 'llenas', 'ancho')}; suena = []
    for s in range(0, len(D) - 9, 10):
        d = D[s:s + 11]; si = T[s:s + 10] > T.max() - 45; suena.append(si.mean() > .5); c = []
        for i in range(len(d) - 1):
            k = d[i:i + 2].max(0) > max(d[i:i + 2].max() - 40, alto - 60)
            if k.sum() > 1 and si[min(i, 9)]: r = (d[i + 1] - d[i])[k]; c.append(np.abs(r - np.median(r)).mean())
        a = slice(s * N, (s + 10) * N); filas['nivel'].append(10 * np.log10((x[a] ** 2).mean() + 1e-12)); filas['mueve'].append(np.mean(c) if c else 0)
        filas['llenas'].append((E[s:s + 10].mean(0) > E[s:s + 10].mean(0).max() / 1000).sum() if suena[-1] else 0); filas['ancho'].append(10 * np.log10(((l[a] ** 2).mean() + 1e-12) / ((m[a] ** 2).mean() + 1e-12)))
    print(q.split('/')[-1], '· silencio %.0f %%' % (100 * (T < T.max() - 50).mean()))
    for k, v in filas.items(): print('  %-6s' % k, ' '.join('%4.*f' % (k == 'mueve', y) for y in v), '| media %.1f' % np.mean(np.array(v)[suena]))
