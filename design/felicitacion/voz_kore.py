#!/usr/bin/env python3
"""La voz buena: Kore, de Gemini TTS. Un audio por frase de VOZ (guion.mjs), como voz.py y con sus mismos argumentos.

  GEMINI_API_KEY=… <entorno con numpy y faster-whisper>/bin/python voz_kore.py gemini-3.8-flash-tts <carpeta> [textos.json]

Pide TOMAS lecturas seguidas de todas las frases (una petición cada una; el nivel gratuito da 10 al día), las corta en las pausas y se queda, frase
a frase, con la que cabe y dice lo que tiene que decir. Las que no, las vuelve a pedir juntas, más vivas, hasta PETICIONES en total. Lo pedido queda
en <carpeta>/cache y no se pide dos veces. Para elegir a mano: <carpeta>/elegidas.json, {"14": "nombre de candidata"}; se ven con --todas.
--otra=9,18,22 pide esas tres veces más (tal cual, más despacio y más viva), en una sola petición, y las suma a las candidatas.
Whisper: WHISPER_MODELO (small) y WHISPER_MODELOS (la carpeta donde están). Sale con error si algo no cabe; lo oído, para leerlo.
"""
import base64, difflib, hashlib, json, os, re, subprocess, sys, time, unicodedata, urllib.error, urllib.request, wave
import numpy as np
from voz import al_ras, guion

TOMAS, PETICIONES = 2, int(os.environ.get('PETICIONES', 4))
APRIETA = 1.08          # lo más que se acelera un audio, sin cambiar el tono
PAUSA = .16             # a lo que se dejan las pausas de dentro de una frase, si hace falta para que quepa
NIVEL = -20             # dB de la voz (sin contar las pausas), igual en todas
ESTILO = ('Española de Madrid, acento castellano. Cercana y viva, como quien va contando a un amigo lo que hacen unas manos mientras tocan. '
          'Ni tutorial ni anuncio. ')
TONO = [(4, 'Tranquila, con curiosidad, pero ágil.'), (8, 'Con intriga, animándose un poco.'), (13, 'Animada, disfrutando de lo que suena.'),
        (16, 'Más recogida, casi en secreto.'), (17, 'Con expectación, conteniendo la respiración.'), (18, 'Un estallido de alegría, muy corto.'),
        (20, 'Eufórica, riendo casi.'), (21, 'Con mucho cariño, despacio, saboreando cada nombre.'), (22, 'Cálida, sonriendo, sin prisa.')]   # hasta qué frase, y cómo
LECTURA = {'Synthi 100': 'Sinzi cien', 'ITCT': 'i te ce te'}   # con la zeta de Madrid sale la «th»; lo demás, de guion.mjs


def pedir(modelo, items, cache):
    """[(texto, estilo)] → wav en caché. API Interactions: con generateContent el estilo se lee en voz alta."""
    f = f"{cache}/{hashlib.sha1(json.dumps([modelo, items]).encode()).hexdigest()[:12]}.wav"
    if os.path.exists(f): return f
    if pedir.van >= PETICIONES: return None
    cuerpo = {'model': modelo, 'input': [{'type': 'user_input', 'content': [
        {'type': 'text', 'text': t, 'annotations': [{'type': 'speech_metadata', 'style': e}]} for t, e in items]}],
        'response_format': {'type': 'audio', 'mime_type': 'audio/wav', 'sample_rate': 24000},
        'generation_config': {'speech_config': [{'voice': 'Kore'}]}}
    clave = os.environ.get('GEMINI_API_KEY') or sys.exit('Falta GEMINI_API_KEY')
    for _ in range(4):
        q = urllib.request.Request('https://generativelanguage.googleapis.com/v1beta/interactions', json.dumps(cuerpo).encode(),
                                   {'Content-Type': 'application/json', 'x-goog-api-key': clave})
        pedir.van += 1
        try:
            r = json.load(urllib.request.urlopen(q, timeout=600)); break
        except urllib.error.HTTPError as e:
            m = e.read().decode()[:600]
            if e.code not in (429, 500, 503) or 'PerDay' in m: sys.exit(f'Gemini {e.code}: {m}')
            print(f'Gemini {e.code}: espero 40 s', flush=True); time.sleep(40)
    else: sys.exit('Gemini no contesta')
    audio = [c['data'] for s in r['steps'] for c in s.get('content', []) if c.get('type') == 'audio']
    print(f'pedida {os.path.basename(f)}: {len(items)} frases, {len(audio)} audio(s), consumo {json.dumps(r.get("usage", {}))}', flush=True)
    with open(f + '.tmp', 'wb') as w: w.write(base64.b64decode(audio[0]))
    os.replace(f + '.tmp', f)
    return f


pedir.van = 0


def lee(f, fs=24000):
    c = subprocess.run(['ffmpeg', '-v', 'error', '-i', f, '-f', 'f32le', '-ac', '1', '-ar', str(fs), '-'], check=True, capture_output=True).stdout
    return np.frombuffer(c, '<f4').astype(float)


def escribe(f, x, fs=24000):
    with wave.open(f, 'wb') as w:
        w.setnchannels(1); w.setsampwidth(2); w.setframerate(fs); w.writeframes((x * 32767).round().astype('<i2').tobytes())


def llano(s):
    s = re.sub(r'\b100\b', 'cien', s.lower()).replace('2027', 'dos mil veintisiete').replace('12', 'doce')
    return re.sub('[^a-z0-9]', '', unicodedata.normalize('NFD', s))


def whisper(x, idioma):
    if not hasattr(whisper, 'm'):
        from faster_whisper import WhisperModel
        whisper.m = WhisperModel(os.environ.get('WHISPER_MODELO', 'small'), device='cpu', compute_type='int8',
                                 download_root=os.environ.get('WHISPER_MODELOS'))
    x = np.interp(np.arange(0, len(x), 1.5), np.arange(len(x)), np.convolve(x, np.ones(2) / 2, 'same')).astype(np.float32)   # a 16 kHz
    s, _ = whisper.m.transcribe(np.pad(x, 8000), language=idioma, word_timestamps=True, condition_on_previous_text=False)
    return [(w.word, max(0, w.start - .5), w.end - .5) for t in s for w in t.words]


def pausas(x, fs, minimo):
    """Trozos callados: [(desde, hasta)] en muestras."""
    v = fs // 50
    e = np.sqrt(np.convolve(x ** 2, np.ones(v) / v, 'same'))
    c = np.flatnonzero(np.diff(np.r_[0, e < .02 * np.percentile(e, 99), 0]))
    return [(a, b) for a, b in zip(c[::2], c[1::2]) if b - a >= minimo * fs], e


def trocea(x, P, e):
    c = [0, *(a + int(np.argmin(e[a:b])) for a, b in P), len(x)]
    return [x[a:b] for a, b in zip(c, c[1:])]


def cortar(x, textos, idioma, fs=24000):
    """La lectura seguida, en frases. Whisper dice por dónde va cada una; se corta una sola vez por pausa, donde menos suena: nada se repite."""
    P, e = pausas(x, fs, .06)
    P = [(a, b) for a, b in P if a > 0 and b < len(x)]
    if len(P) < len(textos) - 1: sys.exit(f'Solo hay {len(P)} pausas para {len(textos) - 1} cortes')
    if len(set(textos)) < len(textos):    # la misma frase varias veces: Whisper se salta las repeticiones; mandan las pausas más largas
        P = sorted(sorted(P, key=lambda p: p[0] - p[1])[:len(textos) - 1])
        return trocea(x, P, e)
    dicho = ''.join(map(llano, textos)); oido, tiempo = '', []
    for p, a, b in whisper(x, idioma):
        p = llano(p); oido += p; tiempo += list(a + (b - a) * (np.arange(len(p)) + .5) / max(1, len(p)))
    pares = [(m.a + k, tiempo[m.b + k]) for m in difflib.SequenceMatcher(None, dicho, oido, False).get_matching_blocks() for k in range(m.size)]
    xs, ys = zip(*pares)
    cerca = np.interp(np.cumsum([len(llano(t)) for t in textos])[:-1] - .5, [-1, *xs, len(dicho)], [0, *ys, len(x) / fs])
    # En orden, una pausa por frontera: cuanto más cerca de donde dice Whisper y más larga, mejor
    coste = np.array([[abs((a + b) / 2 / fs - t) - 1.5 * min((b - a) / fs, .8) for a, b in P] for t in cerca])
    n, m = coste.shape
    D, de = np.full((n, m), np.inf), np.zeros((n, m), int)
    D[0] = coste[0]
    for i in range(1, n):
        for j in range(i, m):
            k = int(np.argmin(D[i - 1, :j])); D[i, j] = D[i - 1, k] + coste[i, j]; de[i, j] = k
    j = int(np.argmin(D[-1])); js = [j]
    for i in range(n - 1, 0, -1): j = de[i, j]; js.append(j)
    return trocea(x, [P[j] for j in js[::-1]], e)


def ajustar(x, cabe, fs=24000):
    """Al ras y, si no cabe, primero menos pausa por dentro y luego algo más deprisa. → audio, cuánto se ha acelerado."""
    x = al_ras(x, fs)
    if len(x) > cabe * fs:
        P, _ = pausas(x, fs, PAUSA + .02)
        for a, b in reversed(P):
            if a == 0 or b == len(x): continue
            q = min(b - a - int(PAUSA * fs), len(x) - int(cabe * fs)); f = fs // 200
            if q <= 0: continue
            i = (a + b - q) // 2; r = np.linspace(0, 1, f)
            x = np.r_[x[:i], x[i:i + f] * (1 - r) + x[i + q:i + q + f] * r, x[i + q + f:]]
    v = 1.0
    if len(x) > cabe * fs:
        v = min(APRIETA, len(x) / (cabe * fs - 480))
        x = np.frombuffer(subprocess.run(['ffmpeg', '-v', 'error', '-f', 'f32le', '-ar', str(fs), '-ac', '1', '-i', '-', '-af', f'atempo={v:.4f}',
                          '-f', 'f32le', '-'], input=x.astype('<f4').tobytes(), check=True, capture_output=True).stdout, '<f4').astype(float)
    if 0 < len(x) - int(cabe * fs) < fs // 50:      # le sobra menos que el respiro del final
        x = x[:int(cabe * fs)].copy(); x[-fs // 100:] *= np.linspace(1, 0, fs // 100)
    e = np.sqrt(np.convolve(x ** 2, np.ones(480) / 480, 'same')); suena = e > .1 * e.max()
    x = x * 10 ** (NIVEL / 20) / np.sqrt(np.mean(x[suena] ** 2))
    return x * min(1, .95 / np.abs(x).max()), v


def main():
    todas = '--todas' in sys.argv
    otra = [int(n) - 1 for a in sys.argv if a.startswith('--otra=') for n in a[7:].split(',')]
    modelo, carpeta, *otro = [a for a in sys.argv[1:] if not a.startswith('--')]
    cache = f'{carpeta}/cache'; os.makedirs(cache, exist_ok=True)
    frases, lectura = guion(); lectura = {**lectura, **LECTURA}; estilo, tonos, idioma = ESTILO, TONO, 'es'
    if otro:                              # además de lo de voz.py: "idioma" (el código, para Whisper) y "estilo" (acento y manera, en una frase)
        o = json.load(open(otro[0])); lectura = o.get('lectura', {}); idioma = o['idioma']; estilo = o['estilo'] + ' '
        frases = [(b, x, cabe) for (b, _, cabe), x in zip(frases, o['voz'], strict=True)]
    dichos = []
    for _, t, _ in frases:
        for k in sorted(lectura, key=len, reverse=True): t = t.replace(k, lectura[k])
        dichos.append(t)
    tono = [next(e for n, e in tonos if i < n) for i in range(len(frases))]
    cand = {i: [] for i in range(len(frases))}

    def suma(f, cuales):
        g = f + '.' + hashlib.sha1(json.dumps([cuales, dichos]).encode()).hexdigest()[:6] + '.json'
        trozos = cortar(lee(f), [dichos[i] for i in cuales], idioma)
        oidos = json.load(open(g)) if os.path.exists(g) else [''.join(p for p, _, _ in whisper(al_ras(x, 24000), idioma)).strip() for x in trozos]
        json.dump(oidos, open(g, 'w'), ensure_ascii=False)
        for k, (i, x, oido) in enumerate(zip(cuales, trozos, oidos)):
            y, v = ajustar(x, frases[i][2])
            igual = difflib.SequenceMatcher(None, llano(dichos[i]), llano(oido), False).ratio()
            cand[i].append({'n': f'{os.path.basename(f)[:4]}-{k + 1}', 'x': y, 'v': v, 'igual': igual, 'oido': oido,
                            'cabe': len(y) <= frases[i][2] * 24000, 'pena': (1 - igual) * 2 + (v - 1) * 3 + 5 * max(0, len(y) / 24000 / frases[i][2] - 1)})
        for i in set(cuales): cand[i].sort(key=lambda c: c['pena'])

    for n in range(TOMAS):                # el espacio del final solo distingue una toma de otra en la caché
        f = pedir(modelo, [(t, estilo + e + ' ' * n) for t, e in zip(dichos, tono)], cache)
        if f: suma(f, list(range(len(frases))))
    if otra:
        cuales = [i for i in otra for _ in range(3)]
        f = pedir(modelo, [(dichos[i], estilo + tono[i] + ['', ' Más despacio, dejando que respire.', ' Más viva y enérgica.'][k % 3])
                           for k, i in enumerate(cuales)], cache)
        if f: suma(f, cuales)
    for ronda in range(2):
        faltan = [i for i, c in cand.items() if not c or not c[0]['cabe'] or c[0]['igual'] < .6]
        if not faltan: break
        cuales = [i for i in faltan for _ in range(3)]
        f = pedir(modelo, [(dichos[i], f"{estilo}{tono[i]} {['Rápida y viva.', 'Muy rápida, de un golpe.', 'Rapidísima, casi atropellada, sin ninguna pausa.'][k % 3]}{' ' * ronda}")
                           for k, i in enumerate(cuales)], cache)
        if f: suma(f, cuales)

    manda = f'{carpeta}/elegidas.json'; manda = json.load(open(manda)) if os.path.exists(manda) else {}
    mal = 0
    for i, (_, texto, cabe) in enumerate(frases):
        c = next(c for c in cand[i] if manda.get(str(i + 1), c['n']) == c['n'])
        escribe(f'{carpeta}/{i + 1:02}.wav', c['x']); mal += not c['cabe']
        for d in cand[i] if todas else [c]:
            print(f"{'*' if d is c else ' '}{i + 1:02} {len(d['x']) / 24000:5.2f} de {cabe:4} s  ×{d['v']:.2f} {'' if d['cabe'] else 'NO CABE '}{d['n']}  {d['igual']:.2f}  {texto}  →  {d['oido']}")
    print(f'{pedir.van} petición(es) ahora')
    if mal: sys.exit(f'{mal} frase(s) no caben')


if __name__ == '__main__': main()
