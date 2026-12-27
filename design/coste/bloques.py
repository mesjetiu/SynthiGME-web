#!/usr/bin/env python3
"""Los números de lo que graba bloques.mjs. Pide numpy.

  bloques.py lazo <carpeta> <caso…>     nivel, picos del espectro y primera vuelta (autocorrelación), con cada bloque
  bloques.py igual <carpeta> <caso…>    nivel y tercios de octava, contra la media de los de 128; y lo que bailan los de 128 entre sí
  bloques.py golpes <carpeta> <caso…>   flancos: cada cuánto, cuánto tardan en subir, y la altura en los primeros milisegundos
"""
import sys, glob, os, re
import numpy as np


def leer(f):
    b = open(f, 'rb').read()
    fs = int.from_bytes(b[24:28], 'little')
    return fs, np.frombuffer(b[44:], '<f4').reshape(-1, 2).astype(float)


def potencia(x, fs, n=32768):
    """La densidad de potencia (Welch), sumadas las dos orejas."""
    v = np.hanning(n)
    p = 0
    k = 0
    for i in range(0, len(x) - n + 1, n // 2):
        t = x[i:i + n]
        p = p + (np.abs(np.fft.rfft((t - t.mean(0)) * v[:, None], axis=0)) ** 2).sum(1)
        k += 1
    return np.fft.rfftfreq(n, 1 / fs), p / k / (v ** 2).sum() / fs * 2


def db(x):
    return 10 * np.log10(np.maximum(x, 1e-20))


def nivel(x):
    return db(((x - x.mean(0)) ** 2).mean())


def picos(f, p, cuantos=6):
    s = db(p)
    m = [i for i in range(3, len(s) - 3) if s[i] == s[i - 3:i + 4].max() and f[i] > 20]
    m = sorted(m, key=lambda i: -s[i])[:cuantos]
    alto = s[m[0]] if m else 0
    return ' '.join(f'{f[i]:.0f}({s[i] - alto:.0f})' for i in m)


def separacion(f, p):
    """Cada cuántos hercios se repiten los picos del espectro, entre 60 y 6000 Hz: lo que deja una vuelta corta."""
    q = db(p)[(f > 60) & (f < 6000)]
    q = q - np.convolve(q, np.ones(801) / 801, 'same')
    a = np.fft.irfft(np.abs(np.fft.rfft(q, 4 * len(q))) ** 2)[:len(q)]
    a /= a[0]
    paso = f[1]
    d, h = int(30 / paso), int(1500 / paso)
    baja = next((i for i in range(1, h) if a[i] < 0), d)
    i = max(d, baja) + np.argmax(a[max(d, baja):h])
    return i * paso, a[i]


def vuelta(x, fs, desde=0.001, hasta=0.4):
    n = 2 ** int(np.ceil(np.log2(2 * len(x))))
    m = x.mean(1) - x.mean()
    a = np.fft.irfft(np.abs(np.fft.rfft(m, n)) ** 2)
    a /= a[0]
    s, t = a[int(desde * fs):int(hasta * fs)], int(desde * fs)
    i = np.argmax(np.abs(s)) + t
    return i / fs * 1000, a[i]


def tercios(f, p):
    c = 1000 * 2.0 ** (np.arange(-15, 13) / 3)
    return c, np.array([p[(f >= k * 2 ** (-1 / 6)) & (f < k * 2 ** (1 / 6))].sum() * f[1] for k in c])


def flancos(m, fs):
    e = np.sqrt(np.convolve(m ** 2, np.ones(int(.002 * fs)) / int(.002 * fs), 'full')[:len(m)])
    tope = np.percentile(e, 99.5)
    r, i, bajo = [], 0, False
    paso = 16
    for i in range(0, len(e), paso):
        if e[i] < .08 * tope:
            bajo = True
        elif bajo and e[i] > .25 * tope:
            r.append(i)
            bajo = False
    return np.array(r), e, tope


def ficheros(carpeta, caso):
    l = [(int(m[1]), m[2], f) for f in glob.glob(os.path.join(carpeta, f'{caso}-*.wav')) if (m := re.fullmatch(re.escape(caso) + r'-(\d+)-(\w+)\.wav', os.path.basename(f)))]
    return sorted(l)


if __name__ == '__main__':
    que, carpeta, *casos = sys.argv[1:]
    for caso in casos:
        print(f'== {caso}')
        l = ficheros(carpeta, caso)
        if que == 'igual':
            datos = {}
            for b, v, f in l:
                fs, x = leer(f)
                fr, p = potencia(x, fs)
                c, t = tercios(fr, p)
                datos[(b, v)] = nivel(x), db(t)
            base = [d for (b, _), d in datos.items() if b == 128]
            n0, t0 = np.mean([d[0] for d in base]), np.mean([d[1] for d in base], 0)
            suena = t0 > t0.max() - 50
            for (b, v), (n, t) in datos.items():
                d = (t - t0)[suena]
                k = np.argmax(np.abs(d))
                print(f'  {b} {v}: nivel {n:.2f} dB ({n - n0:+.2f}); por tercios, {np.sqrt((d ** 2).mean()):.2f} dB de media y {d[k]:+.2f} en {c[suena][k]:.0f} Hz')
        for b, v, f in l if que != 'igual' else []:
            fs, x = leer(f)
            if que == 'lazo':
                fr, p = potencia(x, fs)
                s, cs = separacion(fr, p)
                t, ct = vuelta(x, fs)
                print(f'  {b} {v}: nivel {nivel(x):.1f} dB, pico {np.abs(x).max():.2f}; picos {picos(fr, p)}; se repiten cada {s:.0f} Hz ({cs:.2f}); se parece a sí mismo a los {t:.2f} ms ({ct:.2f})')
            else:
                m = x.mean(1) - x.mean()
                r, e, tope = flancos(m, fs)
                r = r[(r > .05 * fs) & (r < len(m) - .2 * fs)]
                d = np.diff(r) / fs * 1000
                # La altura: pasos por cero de cada golpe, y la media entre golpes
                alt = []
                for i in r:
                    t = m[i - int(.01 * fs):i + int(.15 * fs)]
                    z = np.flatnonzero((t[:-1] < 0) & (t[1:] >= 0))
                    z = z + t[z] / (t[z] - t[z + 1])
                    if len(z) > 6:
                        alt.append(fs / np.diff(z)[:6])
                sube = [(np.argmax(e[i - int(.01 * fs):i + int(.06 * fs)] > .9 * e[i:i + int(.06 * fs)].max())) / fs * 1000 - 10 for i in r]
                fuerza = [db((m[i:i + int(.1 * fs)] ** 2).mean()) for i in r]
                paso = np.min(d) if len(d) else np.nan
                fuera = d - np.round(d / paso) * paso if len(d) else np.array([0])
                print(f'  {b} {v}: {len(r)} golpes, el más corto cada {paso:.2f} ms (se salen {fuera.std():.2f}); suben en {np.median(sube):.1f} ms; nivel {np.mean(fuerza):.2f} dB ± {np.std(fuerza):.2f}'
                      + (f'; altura de las seis primeras vueltas: {" ".join(f"{a:.0f}" for a in np.median(alt, 0))} Hz' if alt else ''))
