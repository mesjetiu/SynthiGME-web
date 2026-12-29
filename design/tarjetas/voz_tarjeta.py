#!/usr/bin/env python3
"""La voz del Synthi por una tarjeta de verdad: toca en tiempo real la melodía de nativo/melodia.mjs con el programa de nativo/ y graba lo que sale. En Linux, con PipeWire.
   voz_tarjeta.py toca <synthigme-sonido> <prefijo> --tarjeta <trozo, para el programa> --salida <nodo de la tarjeta> [--entrada <su nodo de entrada> --canal 3]
       deja <prefijo>-salida.f32, lo que se le da a la tarjeta (su toma de escucha), y <prefijo>-entrada.f32, lo que se cuela dentro de ella hasta su entrada (a unos -90 dB: vale para la altura, no para oírla)
   voz_tarjeta.py mira <prefijo> <voz-programa.wav> [<wav que escribe>]
       nivel y altura de cada nota frente a la calculada fuera de línea, y los chasquidos y los huecos"""
import argparse, math, os, subprocess, sys, time, wave

import numpy as np

HZ, NIVEL, SEG = 48000, 0.6, 18.5


def melodia():
    """La de melodia.mjs: ([(segundo, orden)], [(segundo, dura, tecla)])."""
    o, notas = [], []
    def nota(n, s, d): o.append((s, f'nota {n} 100')); o.append((s + d, f'fuera {n}')); notas.append((s, d, n))
    for i, n in enumerate([50, 57, 62, 65, 64, 62, 57, 60]): nota(n, .2 + i * .25, .12)
    nota(50, 2.4, 2.6)
    for i in range(41): o.append((2.6 + i * .05, f'corte {4.3 + 2.1 * math.sin(math.pi * i / 40):.4f}'))
    for i, n in enumerate([57, 60, 62, 65, 69]): nota(n, 6 + i * .4, .46 if i < 4 else 1)
    o += [(8.7, 'corte 5.4'), (8.75, 'resonancia 3.4')]
    for i, n in enumerate([62, 74, 69, 65, 62, 57, 53, 50]): o.append((9 + i * .25, f'corte {6 - i * .2:.2f}')); nota(n, 9 + i * .25, .15)
    o += [(11.2, 'resonancia 2'), (11.2, 'corte 5.8')]
    for i, (n, onda) in enumerate([(62, 'pulso'), (60, 'triangulo'), (57, 'seno'), (58, 'sierra')]): o.append((11.4 + i * .7, f'onda {onda}')); nota(n, 11.45 + i * .7, .55)
    nota(38, 14.4, 2.4)
    for i in range(41): o.append((14.5 + i * .06, f'corte {5.8 - 1.7 * i / 40:.4f}'))
    return sorted(o, key=lambda x: x[0]), notas


def toca(a):
    from vuelta_nativo import Programa
    p = Programa([a.programa, '--bloque', str(a.bloque), '--salida', 'jack', '--tarjeta', a.tarjeta])
    p.pide('motor synthi'); p.pide(f'nivel {NIVEL}'); graban = []
    for que, toma in [('salida', f'{a.salida}:monitor_AUX0')] + ([('entrada', f'{a.entrada}:capture_AUX{a.canal - 1}')] if a.entrada else []):
        yo = f'voz-{que}-{os.getpid()}'; f = f'{a.prefijo}-{que}.f32'
        graban.append(subprocess.Popen(['pw-cat', '--record', '--raw', '--target', '0', '--channels', '1', '--format', 'f32', '--rate', str(HZ), '-P', f'{{ node.name={yo} node.autoconnect=false }}', f]))
        time.sleep(1); subprocess.run(['pw-link', toma, f'{yo}:input_MONO'], check=True)
    time.sleep(1); p.pide('cero'); t0 = time.monotonic()
    for s, orden in melodia()[0]:
        time.sleep(max(0, t0 + s - time.monotonic())); p.pide(orden)
    time.sleep(max(0, t0 + SEG - time.monotonic())); c = p.cuentas()
    for g in graban: g.terminate(); g.wait(5)
    p.cierra()
    print(f"{p.listo['tarjeta']}, por {p.listo['por']}: {c['bloques']} bloques, {c['saltos']} saltos ({c['muestras_perdidas']} muestras), {c['tarde']} tarde · gasto {c['gasto_mediana']}, {c['gasto_999']} y {c['gasto_peor']} %")


def altura(t):
    """Hz, por la autocorrelación, afinada con una parábola."""
    t = t - t.mean(); n = len(t); f = np.fft.rfft(t, 4 * n); r = np.fft.irfft(f * np.conj(f))[:n // 2] / np.arange(n, n - n // 2, -1)
    a, b = HZ // 1300, min(HZ // 40, len(r) - 2); k = a + int(np.argmax(r[a:b])); cerca = [i for i in range(a, k + 1) if r[i] > .93 * r[k] and r[i] >= r[i - 1] and r[i] >= r[i + 1]]
    k = cerca[0] if cerca else k; y0, y1, y2 = r[k - 1], r[k], r[k + 1]
    return HZ / (k + .5 * (y0 - y2) / (y0 - 2 * y1 + y2 or 1))


db = lambda v: 20 * math.log10(max(v, 1e-12))
rms = lambda t: float(np.sqrt(np.mean(t ** 2)))


def bordes(x):
    """El salto más grande de la segunda diferencia frente a lo corriente a su alrededor (10 ms): un chasquido o un hueco lo disparan."""
    d = np.abs(np.diff(x, 2)); m = len(d) // 480; d = d[:m * 480].reshape(m, 480); alto = rms(x) * .05
    return d.max(1), alto


def planos(t, largo=48):
    """Los sitios (s) donde, dentro de una nota, la onda se queda quieta 1 ms o más: un hueco de los que se rellenan con ceros o con lo último."""
    sitios = []
    for s, dura, _ in melodia()[1]:
        i, j = int((s + .045) * HZ), int((s + dura - .005) * HZ); q = np.concatenate([[0], (np.abs(np.diff(t[i:j])) < 1e-6).astype(int), [0]]); b = np.flatnonzero(np.diff(q))
        sitios += [round((i + a) / HZ, 3) for a, z in zip(b[::2], b[1::2]) if z - a >= largo]
    return sitios


def mira(a):
    with wave.open(a.referencia) as w: ref = np.frombuffer(w.readframes(w.getnframes()), '<i2') / 32767.
    x = np.fromfile(f'{a.prefijo}-salida.f32', '<f4').astype(float)
    m = HZ // 100; env = lambda t: np.sqrt(np.mean(t[:len(t) // m * m].reshape(-1, m) ** 2, axis=1)); ex, er = env(x), env(ref)
    c = np.correlate(ex, er, 'full'); d = (int(np.argmax(c)) - len(er) + 1) * m
    x = np.concatenate([np.zeros(max(0, -d)), x[max(0, d):]])[:len(ref)]; x = np.concatenate([x, np.zeros(len(ref) - len(x))])
    print(f'pico {db(np.abs(x).max()):.1f} dB (la calculada, {db(np.abs(ref).max()):.1f}); media {db(rms(x)):.1f} ({db(rms(ref)):.1f})')
    peor_n = peor_c = 0
    for s, dura, n in melodia()[1]:
        i, j = int((s + .045) * HZ), int((s + dura - .005) * HZ); fx, fr = altura(x[i:j]), altura(ref[i:j]); nivel = db(rms(x[i:j])) - db(rms(ref[i:j])); cents = 1200 * math.log2(fx / fr)
        peor_n = max(peor_n, abs(nivel)); peor_c = max(peor_c, abs(cents))
        if a.todo: print(f'  tecla {n} en {s:.2f} s: {fx:.2f} Hz (la calculada, {fr:.2f}: {cents:+.1f} centésimas), nivel {nivel:+.2f} dB')
    print(f'{len(melodia()[1])} notas: lo que más se aparta la altura, {peor_c:.1f} centésimas; el nivel, {peor_n:.2f} dB')
    for nombre, t in [('grabada', x), ('calculada', ref)]:
        b, alto = bordes(t); vecinos = np.array([np.median(b[max(0, i - 5):i + 6]) for i in range(len(b))]); raros = np.flatnonzero((b > 3 * vecinos) & (b > alto))
        print(f'{nombre}: quiebros {len(raros)} {[round(float(i) / 100, 2) for i in raros[:12]]}; tramos planos dentro de una nota, {planos(t)}')
    e = f'{a.prefijo}-entrada.f32'
    if os.path.exists(e):
        y = np.fromfile(e, '<f4').astype(float); y = np.concatenate([np.zeros(max(0, -d)), y[max(0, d):]]); s, dura, n = 14.4, 2.4, 38
        i = int((s + .3) * HZ); t = y[i:i + int(2 * HZ)] * np.hanning(2 * HZ); f = np.abs(np.fft.rfft(t, 8 * len(t))); base = 440 * 2 ** ((n - 69) / 12); k = lambda h: int(h * len(t) * 8 / HZ)
        z = f[k(base * .9):k(base * 1.1)]; p = (k(base * .9) + int(np.argmax(z))) * HZ / (8 * len(t)); print(f'por la entrada, la nota larga ({base:.1f} Hz temperados): lo más fuerte, en {p:.2f} Hz, {db(z.max() / np.median(z)):.0f} dB por encima de lo de alrededor; todo, a {db(rms(y)):.0f} dBFS')
    if a.wav:
        with wave.open(a.wav, 'wb') as w: w.setnchannels(1); w.setsampwidth(2); w.setframerate(HZ); w.writeframes(np.round(np.clip(x, -1, 1) * 32767).astype('<i2').tobytes())


def main():
    a = argparse.ArgumentParser(); s = a.add_subparsers(dest='que', required=True)
    t = s.add_parser('toca'); t.add_argument('programa'); t.add_argument('prefijo'); t.add_argument('--tarjeta', required=True); t.add_argument('--salida', required=True); t.add_argument('--entrada'); t.add_argument('--canal', type=int, default=3); t.add_argument('--bloque', type=int, default=128)
    v = s.add_parser('mira'); v.add_argument('prefijo'); v.add_argument('referencia'); v.add_argument('wav', nargs='?'); v.add_argument('--todo', action='store_true')
    o = a.parse_args(); (toca if o.que == 'toca' else mira)(o)


if __name__ == '__main__': main()
