"""Las partes de la obra, comparadas: python partes-partitura.py <wav de sonar-partitura.mjs> <s0,s1,s2…: dónde empieza cada una> [canales]
El tramo de 3 s más fuerte de cada parte, entero y por encima de 300 Hz (potencia de los dos lados), lo que le saca la más fuerte, y el pico.
Con el fichero de CANALES=, qué canal manda en el pico."""
import sys, numpy as np
b = open(sys.argv[1], 'rb').read(); x = np.frombuffer(b[44:], '<f4').reshape(-1, 2).astype(float); FS = 48000
P = [float(v) for v in sys.argv[2].split(',')] + [len(x) / FS]
can = np.fromfile(sys.argv[3], '<f4').reshape(-1, 8) if len(sys.argv) > 3 else None
dB = lambda v: 10 * np.log10(v + 1e-12)
def alto(y, corte=300):
    E = np.fft.rfft(y, axis=0); f = np.fft.rfftfreq(len(y), 1 / FS); E *= np.clip((f - corte * .94) / (corte * .12), 0, 1)[:, None]
    return np.fft.irfft(E, len(y), axis=0)
def tramo(y, a, z):
    c = np.concatenate([[0], np.cumsum((y ** 2).mean(1))]); n = 3 * FS; i = np.arange(int(a * FS), max(int(a * FS) + 1, int(z * FS) - n), FS // 10); i = i[i + n < len(c)]
    v = (c[i + n] - c[i]) / n; k = v.argmax(); return dB(v[k]), i[k] / FS
h = alto(x); filas = []
for i, (a, z) in enumerate(zip(P, P[1:])):
    s = x[int(a * FS):int(z * FS)]; k = np.abs(s).max(1).argmax(); m = s.mean(1); l = (s[:, 0] - s[:, 1]) / 2
    filas.append((i + 1, *tramo(x, a, z), *tramo(h, a, z), np.abs(s).max(), a + k / FS, dB((l ** 2).mean()) - dB((m ** 2).mean()), int(a * FS) + k))
T, H = max(f[1] for f in filas), max(f[3] for f in filas)
for n, t, ta, hh, ha, p, pa, an, k in filas:
    print(f"{n} todo {t:6.1f} ({t - T:+5.1f}) en {ta:5.1f} | >300 {hh:6.1f} ({hh - H:+5.1f}) en {ha:5.1f} | pico {p:4.2f} en {pa:6.2f} | ancho {an:5.1f}" + (' | ' + ' '.join(f'{v:+.2f}' for v in can[k]) if can is not None else ''))
