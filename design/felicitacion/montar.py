#!/usr/bin/env python3
"""De una toma al vídeo terminado: voz, mezcla, subtítulos, cartel y las dos salidas.

  <entorno con numpy, scipy y pillow>/bin/python montar.py --toma <carpeta> --voz <carpeta> --salida <video.mp4>
  …                                       --imagen <mp4|png> --sonido <wav> --cero 0.13 --voz … --salida …

`--toma`: carpeta con imagen.mp4, sonido.wav y toma.json, que dice en `cero` el segundo en que suena la primera campana. Si imagen y sonido
no empiezan a la vez, `ceroImagen` y `ceroSonido` por separado. `--voz`: carpeta con 01.wav, 02.wav…, en el orden de VOZ (guion.mjs): cambiar
de voz es dar otra. Salen el vídeo a 1080p60, otro al lado acabado en -whatsapp.mp4 (menos de 16 MB) y la mezcla en .wav.
`--textos`: un JSON con las palabras en otro idioma; sin él, las de guion.mjs. Los subtítulos ocupan lo de más abajo de la imagen, desde el
píxel 900 de 1080: si en una frase hay ahí un rótulo, su número en `arriba` de toma.json ([5, 12]) sube el subtítulo.
`--rapido`: para mirar, no para entregar. `--solo-sonido`: la mezcla y sus medidas.
"""
import argparse, json, math, os, re, subprocess, sys, tempfile
import numpy as np
from scipy.io import wavfile
from scipy.ndimage import minimum_filter1d
from scipy.signal import butter, resample_poly, sosfilt, sosfiltfilt
from PIL import ImageFont

AQUI = os.path.dirname(os.path.abspath(__file__))
LETRAS = os.path.join(AQUI, '..', 'fonts')
FS = 48000
ANTES = .13             # lo que se ve y se oye antes de la primera campana
COLA = 87.2             # segundo en que acaba: la música se ha ido y el cartel se queda un momento
LUFS, PICO = -15, -2.3  # el pico, con holgura: al comprimir a AAC sube (hasta 1 dB en la de WhatsApp)
SOBRE = 9               # dB que la voz saca a la música en lo que da un móvil: mono y de 300 a 5000 Hz
BAJA = (4, 10)          # lo que baja la música bajo la voz, de menos a más, según lo que haga falta
LARGA = 38              # letras a partir de las que un subtítulo se parte por los puntos y, si no basta, por las comas
db = lambda x: 10 * math.log10(float(np.mean(np.square(x))) + 1e-12)
gana = lambda d: 10 ** (d / 20)


def corre(*a, **k):
    r = subprocess.run([str(x) for x in a], capture_output=True, text=True, **k)
    if r.returncode: sys.exit(f"falla ({r.returncode}) {' '.join(map(str, a))[:300]}:\n{r.stderr[-3000:]}")
    return r


def guion(textos=None):
    js = (f"import {{VOZ,CARTEL}} from 'file://{AQUI}/guion.mjs'; import {{segundos}} from 'file://{AQUI}/partitura.mjs';"
          "console.log(JSON.stringify({voz:VOZ.map(([b,texto,cabe])=>({t:segundos(b),texto,cabe})),cartel:{...CARTEL,t:segundos(CARTEL.b)}}))")
    d = json.loads(corre('node', '--input-type=module', '-e', js).stdout)
    if textos:                            # otro idioma: los mismos momentos con otras palabras
        o = json.load(open(textos))
        if len(o['voz']) != len(d['voz']): sys.exit(f"{textos}: hacen falta {len(d['voz'])} frases y hay {len(o['voz'])}")
        for f, x in zip(d['voz'], o['voz']): f['texto'] = x
        d['cartel'].update(o['cartel'])
    return d


# ── El sonido ───────────────────────────────────────────────────────────────
def lee(f):
    fs, x = wavfile.read(f)
    x = x / float(np.iinfo(x.dtype).max) if x.dtype.kind == 'i' else x.astype(float)
    if fs != FS:
        g = math.gcd(fs, FS); x = resample_poly(x, FS // g, fs // g, axis=0)
    return x


MOVIL = butter(4, [300, 5000], 'bandpass', fs=FS, output='sos')
movil = lambda x: sosfilt(MOVIL, x if x.ndim == 1 else x.mean(1))


def viste(x):
    """La voz, puesta para que se entienda sobre la música: sin retumbe, más presencia y pareja de nivel."""
    x = sosfilt(butter(2, 110, 'highpass', fs=FS, output='sos'), x)
    x = x + .45 * sosfiltfilt(butter(1, [2200, 5000], 'bandpass', fs=FS, output='sos'), x)
    e = np.sqrt(np.maximum(sosfiltfilt(butter(1, 12, fs=FS, output='sos'), x ** 2), 1e-9))
    u = .35 * e.max()
    return x * np.where(e > u, (u / e) ** .6, 1)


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
    return float(re.search(r'I:\s+(-?[\d.]+)', r)[1]), float(re.search(r'Peak:\s+(-?[\d.]+)', r)[1])


def mezcla(sonido, cero, frases, carpeta, salida):
    n = int((COLA + ANTES) * FS)
    m = lee(sonido)
    if m.ndim == 1: m = np.repeat(m[:, None], 2, 1)
    a = round((cero - ANTES) * FS)
    m = np.pad(m[max(0, a):], ((max(0, -a), 0), (0, 0)))[:n]
    m = np.pad(m, ((0, n - len(m)), (0, 0)))
    m[:480] *= np.linspace(0, 1, 480)[:, None]; m[-9600:] *= np.linspace(1, 0, 9600)[:, None]
    mm = movil(m)
    voz, baja, mal = np.zeros(n), np.zeros(n), []
    t = np.arange(n) / FS + -ANTES
    print(' n  segundo   dura / cabe   música  voz   sobre ella')
    for i, f in enumerate(frases, 1):
        x = lee(f'{carpeta}/{i:02}.wav')
        if x.ndim > 1: x = x.mean(1)
        x = viste(x)
        f['dura'] = len(x) / FS; f['audio'] = x
        k = round((f['t'] + ANTES) * FS); fin = min(n, k + len(x))
        musica = db(mm[k:fin])
        b = movil(x); activa = np.abs(b) > .05 * np.abs(b).max()
        # La voz, siempre parecida: -17 dB en la banda del móvil, algo más fuerte donde la música aprieta. Lo que falte lo baja la música.
        nivel = min(-14, max(-19, musica - BAJA[0] + SOBRE))
        cuanto = min(BAJA[1], max(BAJA[0], musica + SOBRE - nivel))
        x *= gana(nivel - db(b[activa]))
        voz[k:fin] += x[:fin - k]
        T0, T1 = f['t'], f['t'] + f['dura']
        sube = np.clip((t - T0 + .22) / .2, 0, 1) * np.clip((T1 + .6 - t) / .55, 0, 1)
        baja = np.maximum(baja, cuanto * (.5 - .5 * np.cos(np.pi * sube)))
        saca = nivel - (musica - cuanto)
        aviso = ''
        if f['dura'] > f['cabe'] + .1: aviso += '  NO CABE'
        if saca < 6: aviso += '  TAPADA'
        if aviso: mal.append(i)
        print(f"{i:2} {f['t']:7.1f} {f['dura']:7.2f} / {f['cabe']:<4} {musica:7.1f} {nivel:6.1f} {saca:6.1f}   baja {cuanto:.1f}{aviso}")
    y = m * gana(-baja)[:, None] + voz[:, None]
    g = 0
    for _ in range(4):                    # el volumen se acerca en unas vueltas, porque el limitador quita un poco
        z = limita(y * gana(g), gana(PICO))
        wavfile.write(salida, FS, (z * 32767).round().astype('<i2'))
        I, p = sonoridad(salida)
        if abs(I - LUFS) < .15: break
        g += LUFS - I
    mono = db(z.mean(1)) - db(z)
    print(f'mezcla: {I} LUFS, pico real {p} dBFS, {g:+.1f} dB; en mono, {mono:+.1f} dB; en un móvil quedan {db(movil(z)) - db(z):+.1f} dB')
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
    c, fin, medio = d['cartel'], COLA + 9, H / 2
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
    open(salida, 'w').write(f'[Script Info]\nScriptType: v4.00+\nPlayResX: {W}\nPlayResY: {H}\nWrapStyle: 2\nScaledBorderAndShadow: yes\nYCbCr Matrix: TV.709\n\n'
        '[V4+ Styles]\nFormat: Name, Fontname, Fontsize, PrimaryColour, OutlineColour, BackColour, Bold, BorderStyle, Outline, Shadow, Alignment, MarginL, MarginR, MarginV\n'
        'Style: L,Eurostile Demi,60,&H00FFFFFF,&H00000000,&H00000000,0,1,0,0,5,0,0,0\n\n[Events]\nFormat: Layer, Start, End, Style, Name, MarginL, MarginR, MarginV, Effect, Text\n' + '\n'.join(ev) + '\n')


# ── El vídeo ────────────────────────────────────────────────────────────────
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
    filtro = (f"[0:v]setpts=PTS-STARTPTS,fps=60,scale={W}:{H}:force_original_aspect_ratio=increase:flags=lanczos,crop={W}:{H},setsar=1,"
              f"tpad=stop_mode=clone:stop_duration=20,trim=0:{total:.3f},split[v][q];"
              # En dos tramos y pegados: con un solo overlay, ffmpeg guardaría en memoria todo lo de antes del cartel.
              f"[v]trim=0:{c:.3f},setpts=PTS-STARTPTS[a];[q]trim={c:.3f},setpts=PTS-STARTPTS,split[n][m];"
              f"[m]gblur=sigma={4 * min(W, H) / 1080:.1f},colorchannelmixer=rr=.24:gg=.24:bb=.27,vignette=PI/4.5,format=yuva420p,fade=in:d=1:alpha=1[o];"
              f"[n][o]overlay=shortest=1,format=yuv420p[b];[a]format=yuv420p[a1];[a1][b]concat,ass={ass}:fontsdir={dirl}[s]")
    color = ['-pix_fmt', 'yuv420p', '-color_primaries', 'bt709', '-color_trc', 'bt709', '-colorspace', 'bt709', '-movflags', '+faststart']
    hilos = ['-threads', a.hilos]
    base = ['nice', '-n', 15, 'ffmpeg', '-y', '-hide_banner', '-v', 'error', '-filter_complex_threads', 2]
    corre(*base, *entra, '-i', wav, '-filter_complex', filtro, '-map', '[s]', '-map', '1:a', '-t', f'{total:.3f}', *hilos,
          '-c:v', 'libx264', '-preset', 'veryfast' if a.rapido else 'slow', '-crf', 21 if a.rapido else 16, '-g', 120, *color, '-c:a', 'aac', '-b:a', '256k', a.salida)
    wa = re.sub(r'\.mp4$', '', a.salida) + '-whatsapp.mp4'
    kb = int(15.0e6 * 8 / total / 1000 - 128 - 12)
    esc = 'fps=30,scale=1280:-2:flags=lanczos' if W > H else 'fps=30,scale=720:-2:flags=lanczos'
    for vuelta in (1, 2):
        corre(*base, '-i', a.salida, '-vf', esc, *hilos, '-c:v', 'libx264', '-preset', 'fast' if a.rapido else 'slower', '-b:v', f'{kb}k', '-maxrate', f'{kb * 2}k', '-bufsize', f'{kb * 4}k',
              '-pass', vuelta, '-passlogfile', f'{tmp}/dos', *color, *(['-an', '-f', 'null', '-'] if vuelta == 1 else ['-c:a', 'aac', '-b:a', '128k', wa]))
    for f in (a.salida, wa):
        I, p = sonoridad(f)
        mb = os.path.getsize(f) / 1e6
        print(f'{f}: {mb:.1f} MB, {I} LUFS, pico real {p} dBFS')
        dura = float(corre('ffprobe', '-v', 'error', '-select_streams', 'v:0', '-show_entries', 'stream=duration', '-of', 'csv=p=0', f).stdout)
        if abs(dura - total) > .1: sys.exit(f'la imagen dura {dura:.1f} s y tenían que ser {total:.1f}')
        if p > -1 or not -16 <= I <= -14: sys.exit('el volumen se sale de lo pedido')
    if mb >= 16: sys.exit('la de WhatsApp pasa de 16 MB')


def main():
    p = argparse.ArgumentParser()
    for x in ('toma', 'imagen', 'sonido', 'voz', 'salida', 'textos'): p.add_argument('--' + x)
    p.add_argument('--cero', type=float); p.add_argument('--hilos', type=int, default=4)
    p.add_argument('--rapido', action='store_true'); p.add_argument('--solo-sonido', action='store_true')
    a = p.parse_args()
    j = {}
    if a.toma:
        j = json.load(open(f'{a.toma}/toma.json'))
        a.imagen, a.sonido = a.imagen or f'{a.toma}/imagen.mp4', a.sonido or f'{a.toma}/sonido.wav'
    cero = a.cero if a.cero is not None else j.get('cero')
    a.ceroImagen, a.ceroSonido = j.get('ceroImagen', cero), j.get('ceroSonido', cero)
    if None in (a.ceroImagen, a.ceroSonido): sys.exit('falta el segundo de la primera campana: `cero` en toma.json, o --cero')
    d = guion(a.textos)
    d['arriba'] = set(j.get('arriba', []))
    wav = re.sub(r'\.mp4$', '', a.salida) + '-mezcla.wav'
    mal = mezcla(a.sonido, a.ceroSonido, d['voz'], a.voz, wav)
    if not a.solo_sonido:
        with tempfile.TemporaryDirectory() as tmp: video(a, d, wav, tmp)
    if mal: sys.exit(1)


main()
