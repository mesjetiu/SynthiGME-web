#!/usr/bin/env python3
"""Lo que ha tardado el sonido, de lo grabado por vuelta.ps1:  vuelta.py <prefijo> [peticiones.json]
Busca el ruido conocido en cada canal de la entrada y dice, por cada petición, cuánto pasó desde que se pidió hasta que la tarjeta grabó su primera muestra.
La hora de cada muestra es un tope: la última de un paquete no pudo grabarse después de que el paquete llegara al programa, y de ahí hacia atrás a 48000 por segundo, con el
paquete que menos tardó de los cien de alrededor. A lo que sale le sobra, pues, solo lo que tarda la propia entrada (conversor, USB y controlador). Las peticiones, del .txt (las de la propia sonda) o de un .json [horas en unidades de 100 ns] (vuelta.mjs)."""
import json
import re
import sys

import numpy as np

HZ, N = 48000, 48000


def ruido():
    r, x = np.empty(N), 1
    for i in range(N):
        x ^= (x << 13) & 0xFFFFFFFF
        x ^= x >> 17
        x ^= (x << 5) & 0xFFFFFFFF
        r[i] = 1.0 if x & 1 else -1.0
    return r


def main(pre, peticiones=None):
    txt = open(pre + ".txt", encoding="utf-8-sig").read()
    can = int(re.search(r"entrada .*?: (\d+) can", txt).group(1))
    paq = np.loadtxt(pre + ".paq", dtype=np.int64, ndmin=2)
    senal = np.fromfile(pre + ".f32", dtype=np.float32).reshape(-1, can)
    ini = np.concatenate([[0], np.cumsum(paq[:, 0])])
    if peticiones:
        pide = [int(p) for p in json.load(open(peticiones))]
    else:
        pide = [int(m) for m in re.findall(r"pide (\d+)", txt)]
    print(txt.split("pide")[0].strip())
    print(f"{len(paq)} paquetes, {np.sum(paq[1:, 4] & 1)} con salto")
    # Llegada de cada paquete menos lo que dura todo lo grabado hasta su final; el mínimo de alrededor quita lo que baila la entrega
    cero = paq[:, 3] - ini[1:] * 1e7 / HZ
    cero = np.array([cero[max(0, j - 50):j + 50].min() for j in range(len(cero))])
    r, nf = ruido(), 1 << 18
    fr = np.conj(np.fft.rfft(r, nf))
    # El fondo no es plano (zumbido de la red, lo grave): se aplana por su espectro, y el ruido buscado se ve 10 dB antes
    plano = []
    for c in range(can):
        t = senal[:len(senal) // 4096 * 4096, c].astype(float).reshape(-1, 4096)
        e = np.sqrt(np.median(np.abs(np.fft.rfft((t - t.mean(1, keepdims=True)) * np.hanning(4096), axis=1)) ** 2, axis=0)) + 1e-9
        g = np.interp(np.linspace(0, 1, nf // 2 + 1), np.linspace(0, 1, 2049), 1 / e)
        plano.append(g / g.mean())
    fuera = {}
    for c in range(can):
        a, sn, niv = [], [], []
        for t in pide:
            k = np.searchsorted(paq[:, 3], t) - 2        # el paquete que se grababa al pedirla, o el de antes
            if k < 0:
                continue
            i0 = int(ini[k])
            x = senal[i0:i0 + N + 48000, c].astype(float)
            if len(x) < N + 4800:
                continue
            co = np.fft.irfft(np.fft.rfft(x - x.mean(), nf) * fr * plano[c], nf)[:len(x) - N] / N
            p = int(np.argmax(np.abs(co)))
            resto = np.delete(co, np.arange(max(0, p - 200), min(len(co), p + 200)))
            m = i0 + p
            j = np.searchsorted(ini, m, side="right") - 1
            a.append((cero[j] + m * 1e7 / HZ - t) / 1e4)
            sn.append(abs(co[p]) / resto.std())
            niv.append(abs(co[p]))
        if not a:
            print("sin peticiones dentro de lo grabado")
            return fuera
        a, sn = map(np.array, (a, sn))
        bien = sn > 8                                    # con ~48000 desfases, el azar no pasa de unas 5 desviaciones
        print(f"canal {c + 1}: {bien.sum()} de {len(a)} encontradas, pico/ruido {np.median(sn):.0f}, llega a {20 * np.log10(np.median(niv) + 1e-12):.0f} dBFS", end="")
        if bien.any():
            v = a[bien]
            print(f"; de pedirla a grabada: {np.median(v):.1f} ms, media {v.mean():.1f} ({v.min():.1f}-{v.max():.1f})", end="")
        print()
        fuera[c + 1] = a[bien]
    return fuera


if __name__ == "__main__":
    main(*sys.argv[1:])
