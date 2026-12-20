#!/usr/bin/env python3
# Maquetas para el hueco de abajo (la puerta del pie y los cajones de los altavoces), para que Carlos
# elija (module_research/mueble/estudio.md, «El hueco de abajo»). No toca la web: saca los añadidos en
# PNG transparentes, y capturar_hueco_pie.mjs los pone sobre la web de verdad.
#
#   A-cajon-izq.png, A-cajon-der.png   rotulado blanco en los cajones, en la lámina de sala_genelec.webp
#   A2-cajon-izq.png, A2-cajon-der.png lo mismo, en chapas blancas con el logo en su color
#   B-puerta.png                       placa de aluminio atornillada en la madera del pie
#   C-puerta.png                       rótulo blanco apoyado en el suelo contra el pie
#   D-cajon-*.png, D-puerta.png        el logo en los cajones y, en la puerta, una placa con el nombre del Gabinete
#
# El logo es de Fuzzy Gab y no se copia aquí: se baja de su web y se pasa como argumento
# (https://fuzzygab.uclm.es/wp-content/uploads/2020/11/fuzzy.png, 850 × 167, negro sobre blanco).
#
# Uso (numpy, pillow y la letra Fira Sans):  python design/mueble/maqueta_hueco_pie.py <fuzzy.png> <salida>
import json
import os
import subprocess
import sys

import numpy as np
from PIL import Image, ImageChops, ImageDraw, ImageFilter, ImageFont

from genelec import ANCHO, CAJON, DENTRO, FONDO, FONDO_Z, MM

LOGO, SAL = sys.argv[1:3]
os.makedirs(SAL, exist_ok=True)
PR = json.load(open(os.path.join(os.path.dirname(os.path.abspath(__file__)), 'proporciones.json'), encoding='utf-8'))
TINTA = (32, 31, 30)          # el negro del logo
azar = np.random.default_rng(4)


def letra(peso, px):
    f = subprocess.run(['fc-match', '-f', '%{file}', f'Fira Sans:style={peso}'], capture_output=True, text=True, check=True).stdout
    if 'Fira' not in f:
        raise SystemExit(f'falta la letra Fira Sans {peso} (fc-match da {f})')
    return ImageFont.truetype(f, round(px))


def logo(ancho, color=TINTA):
    """El logo en un color, sin su fondo blanco y sin deformar. La opacidad sale de lo oscuro que es."""
    g = ImageChops.invert(Image.open(LOGO).convert('L')).point(lambda v: max(0, min(255, round((v - 12) * 255 / 212))))
    g = g.crop(g.getbbox())
    g = g.resize((round(ancho), round(g.height * ancho / g.width)), Image.LANCZOS)
    o = Image.new('RGBA', g.size, (*color, 0))
    o.putalpha(g)
    return o


def texto(d, cx, y, s, fuente, color, aire=0):
    """Centrado en cx, con `aire` px más entre letras."""
    w = sum(d.textlength(c, fuente) for c in s) + aire * (len(s) - 1)
    x = cx - w / 2
    for c in s:
        d.text((x, y), c, font=fuente, fill=color, anchor='ls')
        x += d.textlength(c, fuente) + aire


def opacidad(im, k):
    im.putalpha(im.getchannel('A').point(lambda v: round(v * k)))
    return im


# ─── Los cajones: la cara de delante, en mm × K, y de ahí a la lámina del altavoz ───
K = 4
CARA = (round(ANCHO / MM * K), round(CAJON / MM * K))  # 520 × 880 mm; la raya entre los dos cajones, a la mitad


def a_la_lamina(cara, lado):
    """La cara del cajón en la lámina (1024 × 2048 × 2). El de la izquierda va del revés en la web: aquí, antes."""
    if lado < 0:
        cara = cara.transpose(Image.FLIP_LEFT_RIGHT)
    G, P = PR['sala']['genelec'], PR['perspectiva']
    W, H = 2048, 4096
    g = np.radians(G['giro'])
    c, s = np.cos(-g), np.sin(-g)
    cx, zf = DENTRO + ANCHO / 2 * np.cos(g) + FONDO * np.sin(g), FONDO_Z + FONDO * np.cos(g) + ANCHO / 2 * np.sin(g)

    def pt(x, alto):
        X, Y, Z = cx + x * c, G['ojos'] - alto, zf - x * s
        k = (P - G['z']) / (P - Z)
        return (X * k - G['x']) * W / G['ancho'], (Y * k - G['ojos'] + G['arriba']) * H / (G['arriba'] + G['abajo'])

    w, h = cara.size
    de = [(0, 0), (w, 0), (w, h), (0, h)]
    a = [pt(-ANCHO / 2, CAJON), pt(ANCHO / 2, CAJON), pt(ANCHO / 2, 0), pt(-ANCHO / 2, 0)]
    M, b = [], []
    for (X, Y), (x, y) in zip(a, de):
        M += [[X, Y, 1, 0, 0, 0, -x * X, -x * Y], [0, 0, 0, X, Y, 1, -y * X, -y * Y]]
        b += [x, y]
    return cara.transform((W, H), Image.PERSPECTIVE, np.linalg.solve(np.array(M), np.array(b)), Image.BICUBIC)


def cajon_rotulado(nombre=True):
    """A: serigrafiado en blanco roto, como los cajones de un estudio: el logo arriba y de quién es abajo
    (sin `nombre`, solo el logo: en la D va en la puerta)."""
    o = Image.new('RGBA', CARA, (206, 204, 198, 0))
    blanco = (206, 204, 198)
    l = logo(400 * K, blanco)
    cx = CARA[0] / 2
    o.alpha_composite(l, (round(cx - l.width / 2), round(220 * K - l.height / 2)))
    d = ImageDraw.Draw(o)
    f = letra('Medium', 25 * K)
    for i, s in enumerate(('GABINETE DE MÚSICA', 'ELECTROACÚSTICA', 'CUENCA') if nombre else ()):
        texto(d, cx, (633 + 38 * i) * K, s, f, (*blanco, 185), 3 * K)
    return opacidad(o, .88)


def cajon_con_chapa():
    """A2: una chapa blanca atornillada, con el logo en su color."""
    o = Image.new('RGBA', CARA, (0, 0, 0, 0))
    w, h = 420 * K, 112 * K
    x, y = (CARA[0] - w) // 2, 220 * K - h // 2
    o.alpha_composite(chapa(w, h, (214, 212, 207), 4 * K, 9 * K, 2.4 * K), (x, y))
    l = logo(350 * K)
    o.alpha_composite(l, (x + (w - l.width) // 2, y + (h - l.height) // 2))
    return o


def chapa(w, h, color, radio, tornillo_a, tornillo_r, cepillado=0):
    a = np.ones((h, w, 3)) * np.array(color, float)
    a *= np.linspace(1.05, .93, h)[:, None, None]
    if cepillado:
        r = azar.normal(0, 1, (h, w + 160))
        r = np.cumsum(r, 1)
        a *= 1 + cepillado * ((r[:, 160:] - r[:, :-160]) / 12.6)[..., None]
    im = Image.fromarray(np.clip(a, 0, 255).astype(np.uint8)).convert('RGBA')
    m = Image.new('L', (w * 2, h * 2), 0)
    ImageDraw.Draw(m).rounded_rectangle((0, 0, w * 2 - 1, h * 2 - 1), radio * 2, fill=255)
    im.putalpha(m.resize((w, h), Image.BOX))
    d = ImageDraw.Draw(im)
    r = tornillo_r
    for cx in (tornillo_a, w - tornillo_a):
        for cy in (tornillo_a, h - tornillo_a):
            d.ellipse((cx - r, cy - r, cx + r, cy + r), fill=(112, 110, 106, 255), outline=(60, 58, 56, 255), width=max(1, round(r / 5)))
            d.line((cx - r * .6, cy - r * .6, cx + r * .6, cy + r * .6), fill=(45, 43, 42, 255), width=max(1, round(r / 3)))
    return im


# ─── La puerta: en px del pie (3280 × 1289), a E px por px, con 211 px más por debajo para el suelo ───
E = 1.5
PIE_W, PIE_H = 3280, 1500
MADERA = 158 + 853 / 2        # el centro de la madera


def lienzo_puerta():
    return Image.new('RGBA', (round(PIE_W * E), round(PIE_H * E)), (0, 0, 0, 0))


def sombra(o, caja, r, alfa, dx=0, dy=0):
    s = Image.new('RGBA', o.size, (0, 0, 0, 0))
    x0, y0, x1, y1 = caja
    ImageDraw.Draw(s).rectangle(tuple(v * E for v in (x0 + dx, y0 + dy, x1 + dx, y1 + dy)), fill=(0, 0, 0, alfa))
    o.alpha_composite(s.filter(ImageFilter.GaussianBlur(r * E)))


ALUMINIO = (146, 144, 139)


def puerta_con_nombre():
    """D: placa más pequeña, de 47 × 13 cm, sin logo: solo de quién es el instrumento."""
    o = lienzo_puerta()
    w, h = 800, 214
    x, y = (PIE_W - w) / 2, MADERA - h / 2
    sombra(o, (x, y, x + w, y + h), 7, 190, 5, 8)
    p = chapa(round(w * E), round(h * E), ALUMINIO, 10 * E, 24 * E, 8 * E, .035)
    d = ImageDraw.Draw(p)
    texto(d, p.width / 2, 92 * E, 'GABINETE DE MÚSICA', letra('SemiBold', 50 * E), (*TINTA, 255), 4 * E)
    texto(d, p.width / 2, 158 * E, 'ELECTROACÚSTICA · CUENCA', letra('Medium', 42 * E), (*TINTA, 255), 3 * E)
    o.alpha_composite(p, (round(x * E), round(y * E)))
    return o


def puerta_con_placa():
    """B: placa de aluminio cepillado de 59 × 17 cm, en el centro de la madera."""
    o = lienzo_puerta()
    w, h = 1000, 290
    x, y = (PIE_W - w) / 2, MADERA - h / 2
    sombra(o, (x, y, x + w, y + h), 7, 190, 5, 8)
    p = chapa(round(w * E), round(h * E), ALUMINIO, 10 * E, 26 * E, 9 * E, .035)
    l = logo(700 * E)
    p.alpha_composite(l, ((p.width - l.width) // 2, round(54 * E)))
    texto(ImageDraw.Draw(p), p.width / 2, 244 * E, 'GABINETE DE MÚSICA ELECTROACÚSTICA · CUENCA', letra('Medium', 30 * E), (*TINTA, 255), 2.2 * E)
    o.alpha_composite(p, (round(x * E), round(y * E)))
    return o


def puerta_con_rotulo():
    """C: rótulo de cartón pluma blanco, de 83 × 23 cm, de pie en el suelo y apoyado en el marco."""
    o = lienzo_puerta()
    w, h, base = 1400, 390, 1325
    x, y = (PIE_W - w) / 2, base - h
    sombra(o, (x + 10, y + 30, x + w + 20, base), 26, 150, 8, -10)
    sombra(o, (x - 6, base - 14, x + w + 12, base + 16), 12, 200)
    a = np.ones((round(h * E), round(w * E), 3)) * np.array((206, 203, 198), float)
    a *= np.linspace(1.0, .86, a.shape[0])[:, None, None]
    p = Image.fromarray(a.astype(np.uint8)).convert('RGBA')
    ImageDraw.Draw(p).rectangle((0, 0, p.width, 7 * E), fill=(232, 230, 226, 255))  # el canto
    l = logo(1090 * E)
    p.alpha_composite(l, ((p.width - l.width) // 2, (p.height - l.height) // 2))
    o.alpha_composite(p, (round(x * E), round(y * E)))
    return o


for nombre, cara in (('A', cajon_rotulado()), ('A2', cajon_con_chapa()), ('D', cajon_rotulado(False))):
    for lado, que in ((-1, 'izq'), (1, 'der')):
        a_la_lamina(cara, lado).save(os.path.join(SAL, f'{nombre}-cajon-{que}.png'))
puerta_con_placa().save(os.path.join(SAL, 'B-puerta.png'))
puerta_con_nombre().save(os.path.join(SAL, 'D-puerta.png'))
puerta_con_rotulo().save(os.path.join(SAL, 'C-puerta.png'))
