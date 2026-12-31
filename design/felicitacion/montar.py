#!/usr/bin/env python3
"""De una toma al vídeo terminado: voz, mezcla, subtítulos, cartel y las dos salidas.

  <entorno con numpy, scipy y pillow>/bin/python montar.py --toma <carpeta> --voz <carpeta> --salida <video.mp4>
  …                                       --imagen <mp4|png> --sonido <wav> --cero 0.13 --voz … --salida …

`--toma`: carpeta con imagen.mp4, sonido.wav y toma.json, que dice en `cero` el segundo en que suena la primera campana. Si imagen y sonido
no empiezan a la vez, `ceroImagen` y `ceroSonido` por separado. `--voz`: carpeta con 01.wav, 02.wav…, en el orden de VOZ (guion.mjs): cambiar
de voz es dar otra. Salen el vídeo a 1080p60, otro al lado acabado en -whatsapp.mp4 (menos de 16 MB) y la mezcla en .wav.
`--textos`: un JSON con las palabras en otro idioma; sin él, las de guion.mjs. Los subtítulos ocupan lo de más abajo de la imagen, desde el
píxel 900 de 1080: si en una frase hay ahí un rótulo, su número en `arriba` de toma.json ([5, 12]) sube el subtítulo.
`--rapido`: para mirar, no para entregar. `--solo-sonido`: la mezcla y sus medidas. `--cambia-sonido`: la mezcla, y ponerla en los dos vídeos
que ya hay en `--salida` sin tocar la imagen; si no duran lo mismo, lo dice y los deja como estaban.
"""
import argparse, json, math, os, re, subprocess, sys, tempfile
import numpy as np
from scipy.io import wavfile
from scipy.ndimage import minimum_filter1d
from scipy.signal import butter, fftconvolve, lfilter, resample_poly, sosfilt, sosfiltfilt
from PIL import ImageFont

AQUI = os.path.dirname(os.path.abspath(__file__))
LETRAS = os.path.join(AQUI, '..', 'fonts')
FS = 48000
ANTES = .13             # lo que se ve y se oye antes de la primera campana
COLA = 90.2             # segundo en que acaba: el cartel se queda hasta que da tiempo a leerlo
RESUENA = 79.5          # desde aquí el último acorde deja una sala que se apaga bajo el cartel; sin ella, tras la voz no quedaba nada
SALA = -38              # y su nivel, en dB
LUFS, PICO = -14.3, -2.8  # el pico, con holgura: al comprimir a AAC sube cerca de 1 dB
WA = ['-c:a', 'aac', '-b:a', '160k', '-cutoff', 16000]   # a 128k y sin corte, un pico suelto subía 1,8 dB
FUERZA = {'esteroides': 1, 'media': .5}
SOBRE = (15.5, 18.5)    # dB que la voz saca a la música en mono, en el peor trozo de 0,4 s: de 300 a 5000 Hz y de 1 a 4 kHz
ANTES_SOBRE = (4, 5)    # y los que sacaba la primera mezcla, medidos igual: la media se queda a mitad de camino
VOZ_A = -15.9           # nivel de la voz en la banda del móvil
TOPE = 24               # lo más que baja la música en una banda
SEGUIDAS = 1.05         # segundos entre dos frases para que la música no vuelva a subir entre ellas
FUNDE = .25             # segundos de fundido en los cortes de la cámara 2
LARGA = 38              # letras a partir de las que un subtítulo se parte por los puntos y, si no basta, por las comas
db = lambda x: 10 * math.log10(float(np.mean(np.square(x))) + 1e-12)
gana = lambda d: 10 ** (d / 20)


def corre(*a, **k):
    r = subprocess.run([str(x) for x in a], capture_output=True, text=True, **k)
    if r.returncode: sys.exit(f"falla ({r.returncode}) {' '.join(map(str, a))[:300]}:\n{r.stderr[-3000:]}")
    return r


def guion(textos=None):
    js = (f"import {{VOZ,CARTEL,ENTERO}} from 'file://{AQUI}/guion.mjs'; import {{segundos}} from 'file://{AQUI}/partitura.mjs';"
          "console.log(JSON.stringify({voz:VOZ.map(([b,texto,cabe])=>({t:segundos(b),texto,cabe})),cartel:{...CARTEL,t:segundos(CARTEL.b)},entero:ENTERO}))")
    d = json.loads(corre('node', '--input-type=module', '-e', js).stdout)
    if textos:                            # otro idioma: los mismos momentos con otras palabras
        o = json.load(open(textos))
        if len(o['voz']) != len(d['voz']): sys.exit(f"{textos}: hacen falta {len(d['voz'])} frases y hay {len(o['voz'])}")
        for f, x in zip(d['voz'], o['voz']): f['texto'] = x
        falta = set(d['cartel']) - {'b', 't'} - set(o['cartel'])
        if falta: sys.exit(f"{textos}: al cartel le falta {', '.join(sorted(falta))}")
        d['cartel'].update(o['cartel'])
    return d


# ── El sonido ───────────────────────────────────────────────────────────────
def lee(f):
    fs, x = wavfile.read(f)
    x = x / float(np.iinfo(x.dtype).max) if x.dtype.kind == 'i' else x.astype(float)
    if fs != FS:
        g = math.gcd(fs, FS); x = resample_poly(x, FS // g, fs // g, axis=0)
    return x


pasa = lambda x, a, b, n=4: sosfilt(butter(n, [a, b], 'bandpass', fs=FS, output='sos'), x)
bajos = lambda x, f, n=2: sosfiltfilt(butter(n, f, fs=FS, output='sos'), x, axis=0)
MOVIL, PALABRA = (300, 5000), (1000, 4000)   # lo que da un móvil, y donde se distinguen las consonantes
BLOQUE = 48                                  # las ganancias se calculan cada milésima y se unen con rectas


def nivel(x, seg):
    """dB de cada bloque, con la energía promediada en `seg` segundos a los dos lados: sin retraso."""
    e = np.square(x) if x.ndim == 1 else np.square(x).mean(1)
    e = np.pad(e, (0, -len(e) % BLOQUE)).reshape(-1, BLOQUE).mean(1)
    v = np.hanning(max(1, round(seg * FS / BLOQUE)) + 2)[1:-1]
    return 10 * np.log10(np.convolve(np.pad(e, len(v), mode='edge'), v / v.sum(), 'same')[len(v):-len(v)] + 1e-9)


def aplica(x, g):
    g = gana(np.interp(np.arange(len(x)), np.arange(len(g)) * BLOQUE + BLOQUE / 2, g))
    return x * (g if x.ndim == 1 else g[:, None])


def ataque(g, sube, baja):
    """La ganancia (en dB, negativa) llega en `sube` segundos y se va en `baja`; mira 3 ms por delante, para no dejar pasar el golpe."""
    k, r = [math.exp(-BLOQUE / FS / s) for s in (sube, baja)], np.empty(len(g))
    y = 0.
    for i, v in enumerate(np.append(g[3:], [0, 0, 0])[:len(g)]):
        q = k[0] if v < y else k[1]
        y = r[i] = q * y + (1 - q) * v
    return r


def comprime(x, umbral, razon, sube, baja): return aplica(x, ataque(np.minimum(0, umbral - nivel(x, .006)) * (1 - 1 / razon), sube, baja))


def campana(x, f, dB, q=1.):
    """Ecualizador de campana (el de siempre, de Bristow-Johnson)."""
    A, w = 10 ** (dB / 40), 2 * math.pi * f / FS
    c, h = -2 * math.cos(w), math.sin(w) / (2 * q)
    return sosfilt([[(1 + h * A) / (1 + h / A), c / (1 + h / A), (1 - h * A) / (1 + h / A), 1, c / (1 + h / A), (1 - h / A) / (1 + h / A)]], x, axis=0)


def viste(x, k):
    """La voz, pegada a la cara: densa, pareja, con cuerpo y presencia. Sale a -20 dB en la banda del móvil, contando solo donde habla."""
    def iguala(x):
        n = nivel(pasa(x, *MOVIL), .02)
        return x * gana(-20 - 10 * np.log10(np.mean(10 ** (n[n > n.max() - 25] / 10))))
    x = np.pad(x, (0, int(.03 * FS)))
    x = iguala(sosfilt(butter(4, 95, 'highpass', fs=FS, output='sos'), x))
    x = campana(campana(campana(x, 190, 1.5 * k), 420, -2.5 * k), 2800, 3 + 3 * k, .7)
    x = x + (gana(2.5 * k) - 1) * (x - bajos(x, 7000, 1))
    s = x - bajos(x, 5200)                                                 # las eses: solo su banda, y solo cuando manda sobre lo demás
    x = x - s + aplica(s, ataque(np.minimum(0, nivel(x - s, .12) - 5 - nivel(s, .008)) * .75, .001, .04))
    n, g = nivel(x, .06), nivel(bajos(x, 900), .06)                        # la respiración de antes de hablar no es voz: se baja, y nada de lo que sigue la sube
    sorda = np.clip((g.max() - 20 - g) / 6, 0, 1)
    x = aplica(x, -20 * np.convolve(sorda * np.clip((n.max() - 14 - n) / 6, 0, 1), np.ones(30) / 30, 'same'))
    x = comprime(iguala(x), -20, 2 + 2 * k, .002, .07)                     # la primera coge los golpes
    n = nivel(x, .18)                                                      # a mano, sílaba a sílaba: las flojas suben, el silencio no
    n = np.where(n > n.max() - 22, np.clip(np.median(n[n > n.max() - 22]) - n, -6, 7) * (.35 + .4 * k) * (1 - sorda), 0)
    v = np.hanning(122)[1:-1]
    x = aplica(x, np.convolve(np.pad(n, 120, mode='edge'), v / v.sum(), 'same')[120:-120])
    x = comprime(iguala(x), -21, 2 + k, .012, .16)                         # la segunda, lenta, la deja quieta
    w = bajos(x, 4600) - bajos(x, 950)                                     # y la zona de la palabra, por su cuenta: en una «u» o una «n» también se la oye
    q = nivel(w, .12) - nivel(x, .12)
    x = x + aplica(w, np.where(nivel(x, .12) > -42, np.clip(-6 - q, 0, 9) * k * (1 - sorda), 0)) - w
    x = iguala(x)
    if k:                                                                  # un punto de saturación, a cuatro veces la frecuencia para que no pliegue
        y = resample_poly(x, 4, 1) * 2.6
        x = x + .5 * k * (resample_poly(np.tanh(y + .12) - math.tanh(.12), 1, 4)[:len(x)] / 2.6 - x)
    x = limita(iguala(x)[:, None], gana(-20 + 12 - 2.5 * k))[:, 0]
    r = np.ones(len(x)); r[:192] = np.linspace(0, 1, 192); r[-960:] = .5 + .5 * np.cos(np.linspace(0, np.pi, 960))
    return iguala(sosfilt(butter(2, 80, 'highpass', fs=FS, output='sos'), x) * r)


def engorda(m, k):
    """La música, más grande cuando está sola: peso, brillo, pegada y anchura. En centro y lados: en mono, los lados se van y no se anula nada."""
    c, l = m.mean(1), (m[:, 0] - m[:, 1]) / 2
    lento = nivel(m, 3)
    crece = np.interp(lento, [-27, -14], [.45, 1])                         # todo esto crece con la pieza
    mas = lambda x, dB: x * np.interp(np.arange(len(x)), np.arange(len(crece)) * BLOQUE, gana(dB * k * crece))
    b = bajos(c, 150); b, medio = b + .35 * k * (np.tanh(4 * b) / 4 - b), c - b   # con armónicos, para que el bajo exista en un móvil
    aire = medio - bajos(medio, 6000, 1)
    c = mas(b, 4) + medio + mas(aire, 4.5) - aire
    eco = medio                                                            # el centro, revuelto y solo a los lados: ancho sin tocar el mono
    for d, g in ((149, .6), (263, -.55), (431, .5)): eco = lfilter(np.r_[g, np.zeros(d - 1), 1], np.r_[1, np.zeros(d - 1), g], eco)
    l = l - bajos(l, 180); eco = eco - bajos(eco, 350)
    l = mas(l, 6) + eco * np.interp(np.arange(len(l)), np.arange(len(crece)) * BLOQUE, .6 * k * crece)
    y = np.stack([c + l, c - l], 1)
    # Pegada: se comprime lo que sobresale de su propia media de 3 segundos, así que la pieza sigue creciendo igual. Por bandas, para que el bombo no arrastre lo demás.
    y = aplica(y, k * np.interp(lento, [-24, -20, -16], [3.6, 3, 1.8]))   # lo de antes de la subida, algo más cerca; de ahí al final sigue habiendo un salto
    g, a = bajos(y, 160), y - bajos(y, 3500)
    return sum(aplica(x, ataque(np.minimum(0, nivel(x, 3) + 1 - nivel(x, .01)) * .5 * k, s, .12)) for x, s in ((g, .02), (y - g - a, .012), (a, .006)))


def resuena(m):
    """La sala del último acorde: ruido que se apaga, los agudos antes, distinto a cada lado. Llega callada al final."""
    n, a = len(m), round((RESUENA + ANTES) * FS)
    x = m[a:].mean(1) * np.clip(np.arange(n - a) / FS, 0, 1)
    t, r = np.arange(n - a) / FS, np.random.default_rng(2027)
    y = np.zeros((n - a, 2))
    for q in (0, 1):
        for f0, f1, rt in ((130, 500, 9), (500, 2000, 7), (2000, 6000, 4)):            # rt: segundos en bajar 60 dB
            s = pasa(r.standard_normal(n - a), f0, f1, 1) * 10 ** (-3 * t / rt) * np.clip(t / .03, 0, 1)
            y[:, q] += fftconvolve(x, s)[:n - a]
    y *= gana(SALA)
    y[-2 * FS:] *= (.5 + .5 * np.cos(np.linspace(0, np.pi, 2 * FS)))[:, None]
    return np.r_[m[:a], m[a:] + y]


def limita(x, techo):
    """Limitador de pico real: mira entre muestras (×4) y baja 4 ms antes de que llegue."""
    p = np.abs(resample_poly(x, 4, 1, axis=0)).max(1)[:len(x) * 4].reshape(-1, 4).max(1)
    g = np.minimum(1, techo / np.maximum(p, 1e-9))
    v = int(.004 * FS) | 1
    g = minimum_filter1d(g, 2 * v)
    h = np.hanning(v + 2)[1:-1]
    return x * np.convolve(np.pad(g, v, mode='edge'), h / h.sum(), 'same')[v:-v, None]


def sonoridad(f):
    r = corre('ffmpeg', '-hide_banner', '-nostats', '-i', f, '-map', '0:a', '-af', 'ebur128=peak=true', '-f', 'null', '-').stderr.split('Summary:')[1]
    return tuple(float(re.search(p, r)[1]) for p in (r'I:\s+(-?[\d.]+)', r'Peak:\s+(-?[\d.]+)', r'LRA:\s+(-?[\d.]+)'))


def saca(voz, bandas, k0, k1):
    """Cuántos dB saca la voz a la música en mono, en trozos de 0,4 s cada 0,1 y solo donde habla más de la mitad. Devuelve una función:
    dadas las bajadas de cada banda de la música, el peor trozo en [móvil, palabra]."""
    n, w, a = nivel(pasa(voz[k0:k1], *MOVIL), .02), 400, max(0, k0 - FS)
    habla = n > n.max() - 25
    ts = [i for i in range(0, max(1, len(n) - w + 1), 100) if habla[i:i + w].mean() > .5]
    trozo = lambda x: np.array([np.square(x[i * BLOQUE:(i + w) * BLOQUE]).mean() for i in ts]) + 1e-12
    v = [trozo(pasa(voz[k0:k1], *b)) for b in (MOVIL, PALABRA)]
    m = [[pasa(x[a:k1], *b)[k0 - a:] for x in bandas] for b in (MOVIL, PALABRA)]
    return lambda baja: np.array([10 * np.log10(q / trozo(sum(x * gana(-g) for x, g in zip(z, baja)))).min() for q, z in zip(v, m)])


def mezcla(sonido, cero, frases, carpeta, salida, fuerza, pistas=False):
    k = FUERZA[fuerza]
    n = int((COLA + ANTES) * FS)
    m = lee(sonido)
    if m.ndim == 1: m = np.repeat(m[:, None], 2, 1)
    a = round((cero - ANTES) * FS)
    m = np.pad(m[max(0, a):], ((max(0, -a), 0), (0, 0)))[:n]
    m[:480] *= np.linspace(0, 1, 480)[:, None]; m[-FS:] *= np.linspace(1, 0, FS)[:, None]   # se apaga donde acaba la toma, que puede ser antes
    m = np.pad(m, ((0, n - len(m)), (0, 0)))
    m = resuena(engorda(m, k))
    # La música, en centro y lados y en cuatro bandas que suman lo mismo: graves, cuerpo, palabra y aire.
    c, l = m.mean(1), (m[:, 0] - m[:, 1]) / 2
    parte = lambda x: np.diff([np.zeros(n)] + [bajos(x, f, q) for f, q in ((230, 2), (850, 3), (4600, 2))] + [x], axis=0)
    C, L = parte(c), parte(l)
    quiere = np.array([a + k * (b - a) for a, b in zip(ANTES_SOBRE, SOBRE)])
    voz, mal, puntos = np.zeros(n), [], []
    for i, f in enumerate(frases, 1):
        x = lee(f'{carpeta}/{i:02}.wav')
        if x.ndim > 1: x = x.mean(1)
        x = viste(x, k)
        f['dura'] = len(x) / FS - .03; f['audio'] = x
        k0 = round((f['t'] + ANTES) * FS); k1 = min(n, k0 + len(x))
        # La voz, siempre parecida: algo más fuerte donde la música aprieta. Lo que falte lo baja la música, y lo de la palabra, más.
        suya = db(pasa(c, *MOVIL)[k0:k1])
        x = x * gana(20 + VOZ_A + min(2.5, max(-1, .4 * (suya + 21))))
        voz[k0:k1] += x[:k1 - k0]
        baja = np.array([2., 4, 5, 3]) * (.6 + .4 * k)                     # lo mínimo: graves, cuerpo, palabra y aire
        mide = saca(voz, C, k0, k1)
        falta = lambda b: np.maximum(0, quiere - mide(b)).sum()
        while (hay := falta(baja)) > 0:                                    # medio dB cada vez, en la banda donde más se gana
            prueba = [baja + .5 * np.eye(4)[q] for q in range(4) if baja[q] < (8, TOPE, TOPE, TOPE)[q]]
            da = [falta(b) for b in prueba]
            if not da or hay - min(da) < .01: break
            baja = prueba[int(np.argmin(da))]
        baja[0] = max(baja[0], min(6, .35 * baja[1])); baja[3] = max(baja[3], .5 * baja[2])
        f['baja'] = baja
    t = np.arange(0, n, BLOQUE) / FS - ANTES
    g = np.zeros((4, len(t)))
    for i, f in enumerate(frases):                                         # llega antes que la voz y se va suave; entre dos frases seguidas, no vuelve
        T0, T1 = f['t'], f['t'] + f['dura']
        sube = np.clip((t - T0 + .26) / .24, 0, 1) * np.clip((T1 + .62 - t) / .57, 0, 1)
        g = np.maximum(g, f['baja'][:, None] * (.5 - .5 * np.cos(np.pi * sube)))
        s = frases[i + 1] if i + 1 < len(frases) else None
        if s and s['t'] - T1 < SEGUIDAS:
            e = np.clip((t - T1) / (s['t'] - T1), 0, 1); en = (t >= T1) & (t <= s['t'])
            g = np.where(en, np.maximum(g, f['baja'][:, None] + (s['baja'] - f['baja'])[:, None] * (.5 - .5 * np.cos(np.pi * e))), g)
    c = sum(aplica(x, -q) for x, q in zip(C, g))
    l = sum(aplica(x, -q * p) for x, q, p in zip(L, g, (1, .6, .5, .5)))   # los lados bajan la mitad: la música sigue ahí, alrededor de la voz
    print(' n  segundo   dura / cabe   voz sobre la música, en el peor trozo: móvil  palabra   baja: graves cuerpo palabra aire')
    for i, f in enumerate(frases, 1):
        k0 = round((f['t'] + ANTES) * FS); r = saca(voz, [c], k0, min(n, k0 + len(f['audio'])))([0])
        aviso = ('  NO CABE' if f['dura'] > f['cabe'] + .1 else '') + ('  TAPADA' if r[0] < quiere[0] - .5 or r[1] < quiere[1] - .5 else '')
        if aviso: mal.append(i)
        print(f"{i:2} {f['t']:7.1f} {f['dura']:7.2f} / {f['cabe']:<4} {r[0]:42.1f} {r[1]:8.1f}        " + ' '.join(f'{q:6.1f}' for q in f['baja']) + aviso)
    m = np.stack([c + l, c - l], 1)
    y = m + voz[:, None]
    v = 0
    for _ in range(6):                    # el volumen se acerca en unas vueltas, porque el limitador quita un poco
        z = limita(y * gana(v), gana(PICO))
        wavfile.write(salida, FS, (z * 32767).round().astype('<i2'))
        I, p, lra = sonoridad(salida)
        if abs(I - LUFS) < .1: break
        v += LUFS - I
    if pistas:
        for x, q in ((voz, 'voz'), (m, 'musica')): wavfile.write(salida[:-4] + f'-{q}.wav', FS, (x * gana(v)).astype('<f4'))
    quita = nivel(y * gana(v), .05) - nivel(z, .05)
    print(f'mezcla {fuerza}: {I} LUFS, LRA {lra}, pico real {p} dBFS, {v:+.1f} dB; el limitador quita {quita.max():.1f} dB en lo peor; '
          f'en mono, {db(z.mean(1)) - db(z):+.1f} dB; en un móvil quedan {db(pasa(z.mean(1), *MOVIL)) - db(z):+.1f} dB')
    if mal: print('OJO, frases:', mal)
    return mal


# ── Las letras ──────────────────────────────────────────────────────────────
# Las del propio instrumento. Se miden con el fichero, para que la pastilla de detrás ajuste.
F = {'sub': ('Eurostile Demi', 'eurostile/Eurostile-Demi.ttf', 0), 'lema': ('Microgramma D Extended', 'microgramma/Microgramma D Extended Bold.otf', 1),
     'pie': ('Eurostile Demi', 'eurostile/Eurostile-Demi.ttf', 0)}
hms = lambda s: f'{int(max(0, s) // 3600)}:{int(max(0, s) // 60 % 60):02}:{max(0, s) % 60:05.2f}'


class Letra:
    """Una letra a un cuerpo: libass da el cuerpo por el alto de la línea; PIL, por el cuadratín. Aquí se iguala."""
    def __init__(s, cual, px):
        s.nombre, f, s.negra = F[cual]
        s.f = ImageFont.truetype(os.path.join(LETRAS, f), 1000)
        from fontTools.ttLib import TTFont
        t = TTFont(os.path.join(LETRAS, f)); o = t['OS/2']
        s.px, s.fs = px, px * (o.usWinAscent + o.usWinDescent) / t['head'].unitsPerEm
        s.tag = f'\\fn{s.nombre}\\fs{s.fs:.1f}\\b{s.negra}'
    def ancho(s, x, sep=0): return s.f.getlength(x) * s.px / 1000 + sep * len(x)


def pastilla(w, h, r):
    c = r * .4477
    return (f'm {r:.0f} 0 l {w - r:.0f} 0 b {w - c:.0f} 0 {w:.0f} {c:.0f} {w:.0f} {r:.0f} l {w:.0f} {h - r:.0f} b {w:.0f} {h - c:.0f} {w - c:.0f} {h:.0f} {w - r:.0f} {h:.0f} '
            f'l {r:.0f} {h:.0f} b {c:.0f} {h:.0f} 0 {h - c:.0f} 0 {h - r:.0f} l 0 {r:.0f} b 0 {c:.0f} {c:.0f} 0 {r:.0f} 0')


def trozos(texto):
    p = [texto]
    for corte in (r'(?<=\.) ', r'(?<=,) '): p = [y for x in p for y in (re.split(corte, x) if len(x) > LARGA else [x])]
    return [x.strip(' ,') for x in p]


def tiempos(f):
    """Cuándo empieza cada trozo: por lo largo que es, y de ahí a la pausa más callada que haya cerca."""
    p, x, r = trozos(f['texto']), f['audio'], [0]
    e = np.convolve(x ** 2, np.ones(FS // 12) / (FS // 12), 'same')
    for i in range(1, len(p)):
        c = int(len(x) * sum(map(len, p[:i])) / sum(map(len, p)))
        a, b = max(0, c - int(.55 * FS)), min(len(x), c + int(.55 * FS))
        r.append((a + int(np.argmin(e[a:b]))) / FS + .04)
    return list(zip(p, r, r[1:] + [f['dura']]))


def partida(l, texto, tope):
    if l.ancho(texto) <= tope: return [texto]
    q = texto.split(' ')
    k = min(range(1, len(q)), key=lambda k: abs(l.ancho(' '.join(q[:k])) - l.ancho(' '.join(q[k:]))))
    return partida(l, ' '.join(q[:k]), tope) + partida(l, ' '.join(q[k:]), tope)


def letras(d, W, H, salida):
    e = min(W, H) / 1080
    L = Letra('sub', 66 * e)
    ev = []
    pon = lambda capa, a, b, x: ev.append(f'Dialogue: {capa},{hms(a + ANTES)},{hms(b + ANTES)},L,,0,0,0,,{x}')
    subs = [(i, x, f['t'] + a, f['t'] + b) for i, f in enumerate(d['voz'], 1) if d['cartel']['texto'] not in f['texto'] for x, a, b in tiempos(f)]
    for j, (i, x, a, b) in enumerate(subs):
        sig = subs[j + 1][2] if j + 1 < len(subs) else d['cartel']['t'] - .3
        a, b = a - .05, min(max(b + .35, a + 1.3), sig - .05)
        ls = partida(L, re.sub(r'(?<!\.)\.$', '', x), .9 * W)
        alto = L.px * 1.22
        w, h = max(map(L.ancho, ls)) + 68 * e, alto * len(ls) + 34 * e
        y = 56 * e if i in d['arriba'] else H - 52 * e - h
        pega = '\\fad(90,140)' if sig - b > .1 else '\\fad(60,0)'
        pon(0, a, b, f'{{\\an7\\pos({(W - w) / 2:.0f},{y:.0f})\\p1\\bord0\\shad0\\1c&H14100C&\\1a&H38&{pega}}}{pastilla(w, h, 20 * e)}')
        for k, l in enumerate(ls):
            pon(1, a, b, f'{{\\an5\\pos({W / 2:.0f},{y + 17 * e + alto * (k + .5):.0f}){L.tag}\\bord0\\shad0\\1c&HF4FAFF&{pega}}}{l}')
    # El cartel: entra por partes y se queda.
    c, fin = d['cartel'], COLA + 9
    medio = H / 2 - 125 * e
    ancho = min(W * .86, 1560 * e)
    def cabe(cual, x, px, sep):
        l = Letra(cual, px * e); w = l.ancho(x, sep * e)
        return Letra(cual, px * e * min(1, ancho / w))
    def linea(x, l, y, t0, color, sep=0, brillo=False):
        mueve = lambda: f'\\an5\\move({W / 2:.0f},{y + 14 * e:.0f},{W / 2:.0f},{y:.0f},0,900)\\fad(700,0){l.tag}\\fsp{sep * e:.1f}\\shad0'
        if brillo: pon(5, t0, fin, f'{{{mueve()}\\bord{3 * e:.1f}\\blur{26 * e:.0f}\\1a&H60&\\3a&H60&\\1c&H4FA8FF&\\3c&H4FA8FF&}}{x}')
        pon(6, t0, fin, f'{{{mueve()}\\bord0\\1c{color}}}{x}')
    lema = cabe('lema', c['texto'], 178, 2)
    linea(c['texto'], lema, medio - 105 * e, c['t'] + .4, '&HE6F6FF&', 2, True)
    r = 330 * e
    pon(6, c['t'] + 1, fin, f'{{\\an7\\pos({W / 2 - r:.0f},{medio + 36 * e:.0f})\\p1\\bord0\\shad0\\1c&H4FA8FF&\\fscx0\\t(0,900,0.5,\\fscx100)\\fad(200,0)}}m 0 0 l {2 * r:.0f} 0 {2 * r:.0f} {max(2, 4 * e):.0f} 0 {max(2, 4 * e):.0f}')
    y, t0 = medio + 118 * e, c['t'] + 1.3
    for k, x in enumerate(c['pie']):
        l = Letra('pie', (62, 52)[min(k, 1)] * e)
        for q in partida(l, x, ancho):
            linea(q, l, y, t0, ('&HF4FAFF&', '&HD8E0E6&')[min(k, 1)], 1)
            y += l.px * 1.4
        t0 += .5
    y, t0 = y + 52 * e, t0 + .5            # y la aplicación, aparte y después
    for x, px, color in zip(c['app'], (70, 84), ('&HE6F6FF&', '&H4FA8FF&')):
        l = Letra('pie', px * e)
        for q in partida(l, x, ancho):
            linea(q, l, y, t0, color, 1)
            y += l.px * 1.35
        t0 += .5
    open(salida, 'w').write(f'[Script Info]\nScriptType: v4.00+\nPlayResX: {W}\nPlayResY: {H}\nWrapStyle: 2\nScaledBorderAndShadow: yes\nYCbCr Matrix: TV.709\n\n'
        '[V4+ Styles]\nFormat: Name, Fontname, Fontsize, PrimaryColour, OutlineColour, BackColour, Bold, BorderStyle, Outline, Shadow, Alignment, MarginL, MarginR, MarginV\n'
        'Style: L,Eurostile Demi,60,&H00FFFFFF,&H00000000,&H00000000,0,1,0,0,5,0,0,0\n\n[Events]\nFormat: Layer, Start, End, Style, Name, MarginL, MarginR, MarginV, Effect, Text\n' + '\n'.join(ev) + '\n')


# ── El vídeo ────────────────────────────────────────────────────────────────
de_whatsapp = lambda f: re.sub(r'\.mp4$', '', f) + '-whatsapp.mp4'
duracion = lambda f, que: float(corre('ffprobe', '-v', 'error', '-select_streams', f'{que}:0', '-show_entries', 'stream=duration', '-of', 'csv=p=0', f).stdout)


def comprueba(f, total, tope=None):
    (I, p, _), mb = sonoridad(f), os.path.getsize(f) / 1e6
    print(f'{f}: {mb:.1f} MB, {I} LUFS, pico real {p} dBFS')
    if abs(duracion(f, 'v') - total) > .1: sys.exit(f"la imagen dura {duracion(f, 'v'):.1f} s y tenían que ser {total:.1f}")
    if p > -1 or not -16 <= I <= -14: sys.exit('el volumen se sale de lo pedido')
    if tope and mb >= tope: sys.exit(f'pasa de {tope} MB')


def cambia_sonido(salida, wav):
    """Otra mezcla en los dos vídeos, con la imagen copiada tal cual. No se cambia ninguno hasta que los dos están bien."""
    total, hechos = duracion(wav, 'a'), []
    try:
        for f, audio, tope in ((salida, ['-c:a', 'aac', '-b:a', '256k'], None), (de_whatsapp(salida), WA, 16)):
            dura = duracion(f, 'v')
            if abs(dura - total) > .1: sys.exit(f'{f} dura {dura:.2f} s y la mezcla {total:.2f}: no se ha cambiado nada; hay que montar el vídeo entero')
            hechos.append((f[:-4] + '-nuevo.mp4', f))
            corre('ffmpeg', '-y', '-v', 'error', '-i', f, '-i', wav, '-map', '0:v', '-map', '1:a', '-c:v', 'copy', *audio, '-movflags', '+faststart', hechos[-1][0])
            comprueba(hechos[-1][0], total, tope)
        for x, f in hechos: os.replace(x, f)
        print('sonido cambiado en los dos; la imagen, la misma')
    finally:
        for x, _ in hechos: os.path.exists(x) and os.remove(x)


def fotogramas(f, desde, n, w, h):
    """n fotogramas de f desde el número `desde`, en RGB."""
    r = subprocess.run(['ffmpeg', '-v', 'error', '-ss', f'{max(0, desde / 60 - .004):.4f}', '-i', f, '-frames:v', str(n), '-vf', f'scale={w}:{h}:in_color_matrix=bt709:in_range=tv,format=rgb24', '-f', 'rawvideo', '-'], capture_output=True, check=True)
    return np.frombuffer(r.stdout, np.uint8).reshape(-1, h, w, 3)


def corte(f, t):
    """El fotograma en que la imagen salta, cerca del segundo t."""
    k = max(1, round(t * 60) - 8)
    x = fotogramas(f, k, 20, 96, 54).astype(int)
    salto = np.abs(np.diff(x, axis=0)).mean((1, 2, 3))
    n = int(np.flatnonzero(salto > .3 * salto.max())[0])
    if salto[n] < 3: sys.exit(f'cerca del segundo {t:.2f} de la imagen tenía que haber un corte y no lo hay')
    return k + n + 1


def plano_pequeno(entero, zona, sitio, ruta):
    """El instrumento entero, en pequeño, con lo que se ve marcado y lo demás en penumbra."""
    from PIL import Image, ImageDraw
    w, h, B = sitio['w'], sitio['h'], 3                      # B: se dibuja al triple y se reduce, para que las líneas salgan limpias
    im = Image.fromarray(entero).resize((w * B, h * B), Image.LANCZOS)
    x, y, zw, zh = (v * m * B for v, m in zip(zona, (w, h, w, h)))
    marco = [max(4, x), max(4, y), min(w * B - 5, x + zw), min(h * B - 5, y + zh)]
    luz = Image.new('L', im.size, 95); ImageDraw.Draw(luz).rounded_rectangle(marco, 9, fill=255)
    im = Image.composite(im, Image.new('RGB', im.size, (12, 10, 8)), luz)
    ImageDraw.Draw(im).rounded_rectangle(marco, 9, outline=(255, 181, 32), width=9)
    alfa = Image.new('L', im.size, 0); ImageDraw.Draw(alfa).rounded_rectangle([0, 0, w * B - 1, h * B - 1], 30, fill=245)
    ImageDraw.Draw(im).rounded_rectangle([0, 0, w * B - 1, h * B - 1], 30, outline=(235, 225, 210), width=5)
    im.putalpha(alfa); im.resize((w, h), Image.LANCZOS).save(ruta)


def acompana(a, d, ini, W, H, tmp, primera):
    """Sin cortes: el plano pequeño, en una sola película, con el marco moviéndose a la vez que la cámara. Si se va al entero o se viene de él, se apaga o se enciende por el camino."""
    from PIL import Image
    s, planos, png = d['entero'], a.planos, f'{tmp}/esquina.png'
    entero, TODO, hechos = fotogramas(a.imagen, round(ini * 60), 1, 1920, 1080)[0], [0, 0, 1, 1], {}
    sale = subprocess.Popen([str(x) for x in ('ffmpeg', '-y', '-v', 'error', '-f', 'rawvideo', '-pix_fmt', 'rgba', '-s', f"{s['w']}x{s['h']}", '-r', 60, '-i', '-', '-c:v', 'qtrle', f'{tmp}/esquina.mov')], stdin=subprocess.PIPE)
    for n in range(round((COLA + ANTES) * 60)):
        t = n / 60 + ini
        k = max(i for i, p in enumerate(planos) if i == 0 or t >= p['t'])
        p, q = planos[k], planos[max(0, k - 1)]
        x = min(1, (t - p['t']) / p['viaje']) if k else 1
        de, a_ = q['zona'] or TODO, p['zona'] or TODO
        e, r = x ** 3 * (x * (6 * x - 15) + 10), a_[2] / de[2]             # la misma cuenta que `recto`, en camara.mjs
        u = e if abs(r - 1) < 1e-3 else (r ** e - 1) / (r - 1)
        # Se enciende al salir del entero y se apaga al llegar a él, en medio segundo
        ve = 1 if q['zona'] and p['zona'] else min(1, x * p['viaje'] / .5) if p['zona'] else min(1, (1 - x) * p['viaje'] / .5) if q['zona'] and k else 0
        zona = tuple(round(m + (o - m) * u, 4) for m, o in zip(de, a_))
        if not ve: sale.stdin.write(bytes(s['w'] * s['h'] * 4)); continue
        if zona not in hechos:
            hechos.clear(); plano_pequeno(entero, zona, s, png); hechos[zona] = np.array(Image.open(png))
        im = hechos[zona].copy(); im[..., 3] = im[..., 3] * ve
        sale.stdin.write(im.tobytes())
    sale.stdin.close()
    if sale.wait(): sys.exit('no sale el plano pequeño')
    return ['-i', f'{tmp}/esquina.mov'], f"[{primera}:v]scale=out_color_matrix=bt709:out_range=tv,format=yuva420p,setpts=PTS-STARTPTS[pq];[v0][pq]overlay={s['x']}:{s['y']}:eof_action=pass[v1];"


def orienta(a, d, ini, W, H, tmp, primera):
    """Los fundidos de un plano a otro y el plano pequeño de la esquina: las entradas de ffmpeg y el trozo de filtro, de [v0] a [v1]."""
    from PIL import Image
    if all(p['viaje'] for p in a.planos[1:]): return acompana(a, d, ini, W, H, tmp, primera)
    planos, entra, filtro, n, va = a.planos, [], '', primera, 'v0'
    entero = fotogramas(a.imagen, round(ini * 60), 1, 1920, 1080)[0]
    def pon(png, t, dura, funde, x, y):
        nonlocal filtro, n, va
        entra.extend(['-loop', 1, '-framerate', 60, '-t', f'{dura:.4f}', '-i', png])
        filtro += f'[{n}:v]scale=out_color_matrix=bt709:out_range=tv,format=yuva420p,{funde},setpts=PTS+{t:.5f}/TB[p{n}];[{va}][p{n}]overlay={x}:{y}:eof_action=pass[w{n}];'
        va, n = f'w{n}', n + 1
    cuando = [0 if k == 0 else p['t'] if p['viaje'] else corte(a.imagen, p['t']) / 60 for k, p in enumerate(planos)]
    for k, p in enumerate(planos):                           # el último fotograma de lo de antes, que se va
        if k and not p['viaje']:
            f = f'{tmp}/antes{k}.png'; Image.fromarray(fotogramas(a.imagen, round(cuando[k] * 60) - 1, 1, 1920, 1080)[0]).resize((W, H)).save(f)
            pon(f, cuando[k] - ini, FUNDE, f'fade=out:d={FUNDE}:alpha=1', 0, 0)
    for k, p in enumerate(planos):
        if not p['zona']: continue
        f, s = f'{tmp}/entero{k}.png', d['entero']; plano_pequeno(entero, p['zona'], s, f)
        dura = (cuando[k + 1] if k + 1 < len(planos) else COLA + ini) - cuando[k] + FUNDE
        pon(f, cuando[k] - ini, dura, f'fade=in:d={FUNDE}:alpha=1,fade=out:st={dura - FUNDE:.4f}:d={FUNDE}:alpha=1', s['x'], s['y'])
    return entra, filtro + f'[{va}]null[v1];'


def video(a, d, wav, tmp):
    fija = a.imagen.lower().endswith(('.png', '.jpg'))
    s = json.loads(corre('ffprobe', '-v', 'error', '-select_streams', 'v:0', '-show_entries', 'stream=width,height', '-of', 'json', a.imagen).stdout)['streams'][0]
    W, H = (1920, 1080) if s['width'] >= s['height'] else (1080, 1920)
    ass, dirl = f'{tmp}/letras.ass', f'{tmp}/letras'
    letras(d, W, H, ass)
    os.makedirs(dirl)
    for _, f, _ in F.values(): os.path.exists(f'{dirl}/{os.path.basename(f)}') or os.symlink(os.path.realpath(os.path.join(LETRAS, f)), f'{dirl}/{os.path.basename(f)}')
    total, c = COLA + ANTES, d['cartel']['t'] + ANTES
    ini = a.ceroImagen - ANTES
    if not fija:
        dura = float(corre('ffprobe', '-v', 'error', '-show_entries', 'format=duration', '-of', 'csv=p=0', a.imagen).stdout) - ini
        if dura < total: print(f'la toma acaba {total - dura:.1f} s antes que el cartel: se congela el último fotograma')
    if ini < 0 and not fija: sys.exit('la imagen empieza demasiado tarde: hace falta un poco antes de la primera campana')
    entra = ['-loop', 1, '-framerate', 60, '-i', a.imagen] if fija else ['-ss', f'{ini:.4f}', '-i', a.imagen]
    mas, orden = orienta(a, d, ini, W, H, tmp, 2) if a.planos and not fija and W > H else ([], '[v0]null[v1];')
    filtro = (f"[0:v]setpts=PTS-STARTPTS,fps=60,scale={W}:{H}:force_original_aspect_ratio=increase:flags=lanczos,crop={W}:{H},setsar=1[v0];{orden}[v1]"
              f"tpad=stop_mode=clone:stop_duration=20,trim=0:{total:.3f},split[v][q];"
              # En dos tramos y pegados: con un solo overlay, ffmpeg guardaría en memoria todo lo de antes del cartel.
              f"[v]trim=0:{c:.3f},setpts=PTS-STARTPTS[a];[q]trim={c:.3f},setpts=PTS-STARTPTS,split[n][m];"
              f"[m]gblur=sigma={4 * min(W, H) / 1080:.1f},colorchannelmixer=rr=.24:gg=.24:bb=.27,vignette=PI/4.5,format=yuva420p,fade=in:d=1:alpha=1[o];"
              f"[n][o]overlay=shortest=1,format=yuv420p[b];[a]format=yuv420p[a1];[a1][b]concat,ass={ass}:fontsdir={dirl}[s]")
    color = ['-pix_fmt', 'yuv420p', '-color_primaries', 'bt709', '-color_trc', 'bt709', '-colorspace', 'bt709', '-movflags', '+faststart']
    hilos = ['-threads', a.hilos]
    base = ['nice', '-n', 15, 'ffmpeg', '-y', '-hide_banner', '-v', 'error', '-filter_complex_threads', 2]
    corre(*base, *entra, '-i', wav, *mas, '-filter_complex', filtro, '-map', '[s]', '-map', '1:a', '-t', f'{total:.3f}', *hilos,
          '-c:v', 'libx264', '-preset', 'veryfast' if a.rapido else 'slow', '-crf', 21 if a.rapido else 16, '-g', 120, *color, '-c:a', 'aac', '-b:a', '256k', a.salida)
    wa = de_whatsapp(a.salida)
    kb = int(15.0e6 * 8 / total / 1000 - 160 - 12)
    esc = 'fps=30,scale=1280:-2:flags=lanczos' if W > H else 'fps=30,scale=720:-2:flags=lanczos'
    for vuelta in (1, 2):                 # el sonido, de la mezcla: comprimido dos veces, el pico subía más de 2 dB
        corre(*base, '-i', a.salida, '-i', wav, '-map', '0:v', '-map', '1:a', '-vf', esc, *hilos, '-c:v', 'libx264', '-preset', 'fast' if a.rapido else 'slower', '-b:v', f'{kb}k', '-maxrate', f'{kb * 2}k', '-bufsize', f'{kb * 4}k',
              '-pass', vuelta, '-passlogfile', f'{tmp}/dos', *color, *(['-an', '-f', 'null', '-'] if vuelta == 1 else [*WA, wa]))
    comprueba(a.salida, total)
    comprueba(wa, total, 16)


def main():
    p = argparse.ArgumentParser()
    for x in ('toma', 'imagen', 'sonido', 'voz', 'salida', 'textos'): p.add_argument('--' + x)
    p.add_argument('--cero', type=float); p.add_argument('--hilos', type=int, default=4)
    p.add_argument('--rapido', action='store_true'); p.add_argument('--solo-sonido', action='store_true')
    p.add_argument('--cambia-sonido', action='store_true')
    p.add_argument('--mezcla', choices=FUERZA, default='esteroides'); p.add_argument('--pistas', action='store_true')
    a = p.parse_args()
    j = {}
    if a.toma:
        j = json.load(open(f'{a.toma}/toma.json'))
        a.imagen, a.sonido = a.imagen or f'{a.toma}/imagen.mp4', a.sonido or f'{a.toma}/sonido.wav'
    cero = a.cero if a.cero is not None else j.get('cero')
    a.ceroImagen, a.ceroSonido = j.get('ceroImagen', cero), j.get('ceroSonido', cero)
    if None in (a.ceroImagen, a.ceroSonido): sys.exit('falta el segundo de la primera campana: `cero` en toma.json, o --cero')
    d = guion(a.textos)
    a.planos = j.get('planos')
    d['arriba'] = set(j.get('arriba', []))
    wav = re.sub(r'\.mp4$', '', a.salida) + '-mezcla.wav'
    mal = mezcla(a.sonido, a.ceroSonido, d['voz'], a.voz, wav, a.mezcla, a.pistas)
    if a.cambia_sonido: cambia_sonido(a.salida, wav)
    elif not a.solo_sonido:
        with tempfile.TemporaryDirectory() as tmp: video(a, d, wav, tmp)
    if mal: sys.exit(1)


main()
