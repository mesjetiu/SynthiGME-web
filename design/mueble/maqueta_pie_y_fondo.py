#!/usr/bin/env python3
# Maquetas del mueble hasta el suelo y de la sala de fondo, para que Carlos elija
# (module_research/mueble/estudio.md, «Hasta el suelo y con la sala detrás»). No toca la web.
#
# Compone, con la cámara de la web (perspectiva P desde el borde de atrás del pupitre), tres planos:
#   - el mueble tal como se ve hoy: una captura de la web (grande.png, con todo a la vista, dpr 2);
#   - el pie, dibujado con la madera y el cuero de design/mueble/texturas;
#   - la pared y la moqueta, sacadas de fotos/04 y fotos/16.
#
# Uso: python design/mueble/maqueta_pie_y_fondo.py <carpeta con las capturas> <salida>
#   capturas: grande.png (1900×1010, dpr 2), movil-ui.png y tableta-ui.png (solo los botones)
import json
import os
import sys

import numpy as np
from PIL import Image, ImageDraw, ImageFilter

AQUI = os.path.dirname(os.path.abspath(__file__))
RAIZ = os.path.abspath(os.path.join(AQUI, '..', '..'))
FOTOS = os.path.join(RAIZ, 'module_research', 'mueble', 'fotos')
TEX = os.path.join(AQUI, 'texturas')
ENT, SAL = sys.argv[1], sys.argv[2]
PR = json.load(open(os.path.join(AQUI, 'proporciones.json'), encoding='utf-8'))

ANCHO = 3394
P = PR['perspectiva']
Y0 = 1060                      # borde de atrás del pupitre: la altura de los ojos de la web
CM = ANCHO / 200.7             # px de la web por cm (79 in de largo)
A = np.radians(40)
ALTO_P = 930
ZF = ALTO_P * np.sin(A)
K = P / (P - ZF)
MX = ANCHO / 2 * (K - 1)
FRENTE = Y0 + ALTO_P * np.cos(A) * K
BAJO_REPOSA = FRENTE + PR['reposabrazos'] * K
# El pie: 76,2 cm (30 in) del suelo a la base del mueble; la base, a la altura del reposabrazos
SUELO = ALTO_P * np.cos(A) + PR['reposabrazos'] + 76.2 * CM   # por debajo de los ojos
Z_PIE = 250                    # cara del pie: metida un 22 % del fondo respecto al frente (foto de perfil)
Z_PARED = -1050                # detrás del armario: lo que queda de fondo del mueble y un palmo

R = 0.9583                     # px de la maqueta por px de la web (los de grande.png)
CX, ANCHO_E, ALTO_E = 4400, 8800, 4300  # la escena: x=0 del centro en CX
ARRIBA = 420                   # lo que se ve por encima de la tapa


def esc(z):
    return P / (P - z)


def pt(x, y, z=0):
    """Del mundo (x desde el centro, y desde los ojos, z hacia quien mira) a la maqueta."""
    k = esc(z)
    return ((CX + x * k) * R, (ARRIBA + Y0 + y * k) * R)


W, H = int(ANCHO_E * R), int(ALTO_E * R)


def aplanar(a, r):
    """Quita la luz de una foto: la divide por su desenfoque grande."""
    im = Image.fromarray(a.astype(np.uint8))
    suave = np.asarray(im.filter(ImageFilter.GaussianBlur(r)), float)
    return np.clip(a / np.maximum(suave, 1), 0.5, 1.6)


def sala(luz):
    """Pared y moqueta. luz: 1 = como en la foto; menos, la sala en penumbra."""
    f4 = np.asarray(Image.open(os.path.join(FOTOS, '04_panel4_placa_ems.jpg')).convert('RGB'), float)
    tira = f4[10:250, 330:680]               # la junta, vertical y enfocada
    perfil = np.median(tira, axis=0)
    base = np.median(np.concatenate([perfil[:60], perfil[-60:]]), axis=0)
    perfil = perfil / base
    borde = np.clip(np.minimum(np.arange(350), 349 - np.arange(350)) / 90, 0, 1)[:, None]
    perfil = 1 + (perfil - 1) * borde
    # En la foto 04, el panel (760 px) ocupa unos 1010: 1,33 px de foto por px de la web, en su plano
    ancho_j = int(350 / 1.33 * 1.12 * esc(Z_PARED) * R)
    perfil = np.stack([np.interp(np.linspace(0, 349, ancho_j), np.arange(350), perfil[:, c]) for c in range(3)], 1)
    liso = aplanar(f4[5:265, 700:1180], 25)   # el grano de la pared, sin juntas
    g = np.concatenate([liso, liso[:, ::-1]], 1)
    g = np.concatenate([g, g[::-1]], 0)
    grano = np.tile(g, (H // g.shape[0] + 1, W // g.shape[1] + 1, 1))[:H, :W]
    color = np.array([217, 211, 207]) * luz
    pared = grano * color
    # Luz del techo: más clara arriba y hacia el centro
    yy = np.linspace(0, 1, H)[:, None, None]
    xx = np.abs(np.linspace(-1, 1, W))[None, :, None]
    pared *= (1.05 - 0.22 * yy) * (1.02 - 0.16 * xx ** 2)
    # Juntas a 1881 px (1,11 m): donde caen en fotos/00
    for n in range(-3, 4):
        x = int(pt(-870 + 1881 * n, 0, Z_PARED)[0]) - ancho_j // 2
        if 0 <= x < W - ancho_j:
            pared[:, x:x + ancho_j] *= perfil[None]
    # Moqueta
    f16 = np.asarray(Image.open(os.path.join(FOTOS, '16_matriz_pupitre_2.jpg')).convert('RGB'), float)
    m = f16[460:610, 220:320]
    m = aplanar(m, 18)
    m = np.concatenate([m, m[:, ::-1]], 1)
    m = np.concatenate([m, m[::-1]], 0)
    y_linea = int(pt(0, SUELO, Z_PARED)[1])
    filas = np.arange(y_linea, H)
    k = (filas / R - ARRIBA - Y0) / SUELO
    z = P - P / k
    xs = (np.arange(W) / R - CX)[None, :] / k[:, None]
    u = (xs / 1.5).astype(int) % m.shape[1]
    v = (np.repeat(z[:, None], W, 1) / 1.5).astype(int) % m.shape[0]
    suelo = m[v, u] * np.array([74, 73, 78]) * (0.35 + 0.65 * luz)
    suelo *= (0.8 + 0.35 * np.linspace(0, 1, len(filas)))[:, None, None]
    pared[y_linea:] = suelo
    esc_ = Image.fromarray(np.clip(pared, 0, 255).astype(np.uint8))
    # Encuentro de pared y suelo: solo la sombra (el rodapié, si lo hay, no sale en las fotos)
    som = Image.new('L', (W, H), 0)
    d = ImageDraw.Draw(som)
    d.rectangle([0, y_linea - 5, W, y_linea + 7], fill=150)
    # La sombra del mueble en la pared y bajo él
    d.rectangle([*pt(-1780, -960, Z_PARED), *pt(1900, SUELO, Z_PARED)], fill=110)
    d.polygon([pt(-1720, SUELO, -700), pt(1720, SUELO, -700), pt(1800, SUELO, 420), pt(-1800, SUELO, 420)], fill=190)
    som = som.filter(ImageFilter.GaussianBlur(60 * R))
    nitida = Image.new('L', (W, H), 0)
    ImageDraw.Draw(nitida).rectangle([0, y_linea - 3, W, y_linea + 4], fill=140)
    esc_.paste((0, 0, 0), mask=som)
    esc_.paste((0, 0, 0), mask=nitida.filter(ImageFilter.GaussianBlur(2)))
    return esc_


# ─── Las piezas del pie ───────────────────────────────────────────────────
_tex = {}


def textura(nombre, w, h, dx=0):
    if nombre not in _tex:
        im = Image.open(os.path.join(TEX, nombre + '.jpg')).convert('RGB')
        if nombre == 'madera_h':
            # Para superficies altas: sin el canto de la tapa y en tablas corridas, cada una con su veta
            a = np.asarray(im)[16:62]
            a = np.concatenate([a, a[:, ::-1]], 1)
            im = Image.fromarray(np.concatenate([np.roll(b, 331 * i, 1) for i, b in
                                                 enumerate([a, a[::-1]] * 4)], 0))
        _tex[nombre] = im.resize((int(im.width * R / 2), int(im.height * R / 2)), Image.LANCZOS)
    t = np.asarray(_tex[nombre])
    t = np.roll(t, (dx * 37, dx * 53), (0, 1))
    return Image.fromarray(np.tile(t, (h // t.shape[0] + 1, w // t.shape[1] + 1, 1))[:h, :w])


def pieza(img, puntos, tex, luz=1.0, luz_abajo=None, dx=0, canto=True):
    """Un polígono de la maqueta con su textura y su luz (de arriba abajo)."""
    xs, ys = [p[0] for p in puntos], [p[1] for p in puntos]
    x0, y0, x1, y1 = int(min(xs)), int(min(ys)), int(max(xs)) + 1, int(max(ys)) + 1
    w, h = max(1, x1 - x0), max(1, y1 - y0)
    if isinstance(tex, str):
        t = np.asarray(textura(tex, w, h, dx), float)
    else:
        t = np.ones((h, w, 3)) * np.array(tex, float)
    l1 = luz if luz_abajo is None else luz_abajo
    t = t * np.linspace(luz, l1, h)[:, None, None]
    m = Image.new('L', (w * 2, h * 2), 0)
    ImageDraw.Draw(m).polygon([((x - x0) * 2, (y - y0) * 2) for x, y in puntos], fill=255)
    img.paste(Image.fromarray(np.clip(t, 0, 255).astype(np.uint8)), (x0, y0), m.resize((w, h), Image.BOX))
    if canto:
        d = ImageDraw.Draw(img, 'RGBA')
        d.line([*puntos, puntos[0]], fill=(0, 0, 0, 120), width=2)


def rect(x0, y0, x1, y1, z):
    return [pt(x0, y0, z), pt(x1, y0, z), pt(x1, y1, z), pt(x0, y1, z)]


ALTO_PIE = SUELO - 76.2 * CM


def sombra_bajo(img):
    """La que echa el reposabrazos, que vuela por delante, sobre el pie."""
    s = Image.new('L', (W, H), 0)
    d = ImageDraw.Draw(s)
    y = (ARRIBA + BAJO_REPOSA) * R
    alto = 420 * R
    for i in range(int(alto)):
        d.line([(pt(-1645, 0, Z_PIE)[0], y + i), (pt(1645, 0, Z_PIE)[0], y + i)], fill=int(165 * (1 - i / alto) ** 1.6))
    img.paste((0, 0, 0), mask=s)


def pie_cuenca(img):
    """Lo que asoma en fotos/00 a los dos lados del teclado, seguido hasta el suelo: costados negros,
    frente de madera y dos tiras negras. El centro (lo tapa el teclado) y la base son propuesta."""
    z = Z_PIE
    for s in (-1, 1):
        pieza(img, rect(s * 1360, ALTO_PIE, s * 1530, SUELO, z - 60), (22, 23, 25))
        pieza(img, rect(s * 1500, ALTO_PIE, s * 1640, SUELO, z), 'cuero', 1.0, 0.8, dx=s + 2)
    zocalo = 95
    pieza(img, rect(-1360, ALTO_PIE, 1360, SUELO - zocalo, z - 60), 'madera_v', 0.8, 0.62, dx=3)
    for s in (-1, 1):
        pieza(img, rect(s * 1206, ALTO_PIE, s * 1246, SUELO - zocalo, z - 55), (24, 25, 27))
    pieza(img, rect(-1500, SUELO - zocalo, 1500, SUELO, z - 75), (19, 19, 21))
    sombra_bajo(img)


def pie_ems(img):
    """El pie de EMS de la figura 18 de la nominación de Melbourne: dos montantes con zapata hacia
    delante, un estante, divisoria en medio y un faldón abajo. Todo de madera."""
    z, zt = Z_PIE, Z_PIE - 850
    alto = SUELO - ALTO_PIE
    y_e0, y_e1 = ALTO_PIE + alto * .42, ALTO_PIE + alto * .42 + 70
    y_f = SUELO - 190
    pieza(img, rect(-1480, ALTO_PIE, 1480, SUELO - 60, zt), (15, 15, 17))                       # fondo
    for s in (-1, 1):                                                                           # caras de dentro
        pieza(img, [pt(s * 1480, ALTO_PIE, z), pt(s * 1480, ALTO_PIE, zt), pt(s * 1480, y_f, zt), pt(s * 1480, y_f, z)], 'madera_v', .33, .42)
    pieza(img, [pt(-1480, y_f, zt), pt(1480, y_f, zt), pt(1480, y_f, z), pt(-1480, y_f, z)], 'madera_h', .3, .75, dx=2)   # suelo del mueble
    pieza(img, [pt(-1480, y_e0, zt), pt(1480, y_e0, zt), pt(1480, y_e0, z - 40), pt(-1480, y_e0, z - 40)], 'madera_h', .2, .5, dx=4)
    pieza(img, rect(-1480, y_e0, 1480, y_e1, z - 40), 'madera_h', .85, dx=1)                    # estante
    pieza(img, rect(-22, ALTO_PIE, 22, y_f, z - 30), 'madera_v', .85)                           # divisoria
    pieza(img, rect(-1480, y_f, 1480, SUELO - 25, z), 'madera_h', .88, .8, dx=5)              # faldón
    for s in (-1, 1):
        pieza(img, rect(s * 1480, ALTO_PIE, s * 1640, SUELO, z), 'madera_v', .88, .8, dx=s + 2)
        zz, hz, hp = 640, 150, 235
        a, b = s * 1480, s * 1640
        pieza(img, [pt(a, SUELO - hp, z), pt(a, SUELO - hz, zz), pt(a, SUELO, zz), pt(a, SUELO, z)], 'madera_h', .6)
        pieza(img, [pt(a, SUELO - hp, z), pt(b, SUELO - hp, z), pt(b, SUELO - hz, zz), pt(a, SUELO - hz, zz)], 'madera_h', 1.25)
        pieza(img, rect(a, SUELO - hz, b, SUELO, zz), 'madera_h', .9, .8, dx=7)
    sombra_bajo(img)


def poner_mueble(img, scale, ox, oy):
    """La captura de la web, recortada por su silueta."""
    g = Image.open(os.path.join(ENT, 'grande.png')).convert('RGB')
    q = 2 * scale
    quiero = R / q
    g = g.resize((round(g.width * quiero), round(g.height * quiero)), Image.LANCZOS) if abs(quiero - 1) > 1e-3 else g
    dx = (CX - ANCHO / 2 - MX) * R - ox * 2 * quiero
    dy = ARRIBA * R - oy * 2 * quiero
    m = Image.new('L', g.size, 0)
    d = ImageDraw.Draw(m)
    v = lambda x, y: ((x * R + ox * 2 * quiero), (y * R + oy * 2 * quiero))
    T = 2 * MX + ANCHO
    d.polygon([v(MX, 2), v(MX + ANCHO, 2), v(MX + ANCHO, Y0), v(T, FRENTE), v(T, BAJO_REPOSA), v(0, BAJO_REPOSA), v(0, FRENTE), v(MX, Y0)], fill=255)
    img.paste(g, (round(dx), round(dy)), m.filter(ImageFilter.GaussianBlur(.7)))


def encuadre(img, w, h, dpr, s, cx, cy, ui, nombre):
    """La ventana de w×h (px CSS) con el punto (cx, cy) del mueble en el centro, a escala s."""
    an, al = w / s * R, h / s * R
    x0 = (CX + cx) * R - an / 2
    y0 = (ARRIBA + cy) * R - al / 2
    o = img.transform((w * dpr, h * dpr), Image.AFFINE, (an / (w * dpr), 0, x0, 0, al / (h * dpr), y0), Image.BICUBIC) \
        if an / (w * dpr) < 1.2 else img.resize((w * dpr, h * dpr), Image.LANCZOS, box=(x0, y0, x0 + an, y0 + al), reducing_gap=3)
    if ui:
        b = Image.open(os.path.join(ENT, ui)).convert('RGBA')
        o.paste(b, (0, 0), b)
    o.save(os.path.join(SAL, nombre + '.jpg'), quality=90)
    print(nombre, f'escala {s:.4f}')


if __name__ == '__main__':
    esca, ox, oy = 0.4791666667, 47, 31.5
    s0 = 0.1558                                   # la de hoy en el móvil, con todo a la vista
    c0 = (324 / 2 - 8) / s0
    fin = Y0 + SUELO * esc(640)
    for tono, luz in (('claro', 1.0), ('tenue', .5)):
        fondo = sala(luz)
        for pie, fn in (('cuenca', pie_cuenca), ('ems', pie_ems)):
            e = fondo.copy()
            fn(e)
            poner_mueble(e, esca, ox, oy)
            if pie == 'cuenca':
                encuadre(e, 764, 324, 3, s0, 0, c0, 'movil-ui.png', f'movil-{tono}-al-abrir')
            encuadre(e, 764, 324, 3, s0, 0, fin + 60 - 162 / s0, 'movil-ui.png', f'movil-{tono}-bajando-{pie}')
            s1 = 312 / (fin + 120)
            encuadre(e, 764, 324, 3, s1, 0, (fin + 60) / 2, 'movil-ui.png', f'movil-{tono}-entero-{pie}')
            s2 = 324 / (BAJO_REPOSA + 450)
            encuadre(e, 764, 324, 3, s2, 0, 162 / s2 - 50, 'movil-ui.png', f'movil-{tono}-asoma-{pie}')
            s3 = min(1240 / (ANCHO + 2 * MX), 780 / (fin + 120))
            encuadre(e, 1280, 800, 2, s3, 0, (fin + 60) / 2, 'tableta-ui.png', f'tableta-{tono}-entero-{pie}')
