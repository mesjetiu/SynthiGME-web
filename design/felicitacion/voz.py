#!/usr/bin/env python3
"""La voz provisional, hecha en casa con Piper: un audio por frase de VOZ (guion.mjs) en una carpeta. Mide lo que dura cada una contra lo que cabe.

  <entorno con piper-tts>/bin/python voz.py <modelo.onnx> <carpeta> [textos.json]

Deja 01.wav, 02.wav… en el orden de VOZ, recortados al ras. montar.py solo mira esos nombres: cambiar de voz es darle otra carpeta. Si una frase
no cabe, se dice algo más deprisa, hasta un tope; si ni así, sale con error: hay que acortarla en guion.mjs.
"""
import json, os, re, subprocess, sys, wave
import numpy as np

AQUI = os.path.dirname(os.path.abspath(__file__))
HABLANTE = 1                       # la de mujer, en es_ES-sharvard-medium
RITMOS = [1.0, .95, .9, .85, .8]   # 1 = el suyo; menos, más deprisa. Por debajo de 0,8 se atropella


def guion():
    js = f"import {{VOZ,LECTURA}} from 'file://{AQUI}/guion.mjs'; console.log(JSON.stringify([VOZ,LECTURA]))"
    return json.loads(subprocess.run(['node', '--input-type=module', '-e', js], check=True, capture_output=True, text=True).stdout)


def al_ras(x, fs):
    """Sin el silencio de los extremos, con un respiro de 20 ms delante y 60 detrás."""
    v = int(fs * .01)
    e = np.sqrt(np.convolve(x ** 2, np.ones(v) / v, 'same'))
    d = np.flatnonzero(e > .01 * e.max())
    x = x[max(0, d[0] - fs // 50): d[-1] + fs * 6 // 100].copy()
    f = fs // 100
    x[:f] *= np.linspace(0, 1, f); x[-f:] *= np.linspace(1, 0, f)
    return x


def main():
    from piper_tts import PiperVoice, SynthesisConfig
    modelo, carpeta = sys.argv[1:3]
    os.makedirs(carpeta, exist_ok=True)
    voz = PiperVoice.load(modelo)
    frases, lectura = guion()
    if len(sys.argv) > 3:                 # otro idioma: {"voz": [...], "lectura": {...}, "cartel": {...}}
        o = json.load(open(sys.argv[3])); lectura = o.get('lectura', {})
        frases = [(b, x, cabe) for (b, _, cabe), x in zip(frases, o['voz'], strict=True)]
    mal = 0
    for i, (_, texto, cabe) in enumerate(frases, 1):
        dicho = texto
        for k in sorted(lectura, key=len, reverse=True):
            dicho = dicho.replace(k, lectura[k])
        dicho = dicho.replace('…', '').replace('i-te-ce-te', 'i te ce té').replace('-', ' ')   # así lo lee bien Piper
        for r in RITMOS:
            trozos = list(voz.synthesize(dicho, SynthesisConfig(speaker_id=HABLANTE, length_scale=r)))
            fs = trozos[0].sample_rate
            pausa = np.zeros(int(fs * .22 * r))
            x = np.concatenate([p for t in trozos for p in (al_ras(t.audio_float_array.astype(float), fs), pausa)][:-1])
            dura = len(x) / fs
            if dura <= cabe: break
        x *= .7 / np.abs(x).max()
        with wave.open(f'{carpeta}/{i:02}.wav', 'wb') as w:
            w.setnchannels(1); w.setsampwidth(2); w.setframerate(fs); w.writeframes((x * 32767).astype('<i2').tobytes())
        no = dura > cabe
        mal += no
        print(f"{i:02} {dura:5.2f} de {cabe:4} s  ×{r:<4} {'NO CABE' if no else '       '} {dicho}")
    if mal: sys.exit(f'{mal} frase(s) no caben')


if __name__ == '__main__': main()
