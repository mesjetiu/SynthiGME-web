#!/usr/bin/env python3
# Cuánto mide una placa del pupitre (matriz) en placas de arriba, sin cinta
# métrica: el mueble mide lo mismo de ancho arriba y abajo (los costados bajan
# rectos), así que el ancho entre costados, contado en el plano del armario
# (unidades de placa de arriba, 760) y en el del pupitre (unidades de matriz,
# 760), da el cociente. module_research/mueble/pupitre-foto.md, «Sin cinta
# métrica» y «Pupitre: el ancho, sin cinta métrica».
#
# Cada tramo, de la foto que lo ve mejor: los del centro del pupitre, de la 00
# enderezada por sus placas (pupitre00.py); los de los lados, de las fotos de
# cerca, que lo ven de frente (la 00 los tiene en el borde, donde la distorsión
# del objetivo los encoge).
#
# Uso: python3 ancho_pupitre.py [carpeta_salida]   (imprime el cociente; con
#      carpeta, las láminas para Carlos)
import os
import sys
import numpy as np
from PIL import Image, ImageDraw, ImageFont

AQUI = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, AQUI)

# ─── Armario, en unidades de placa de arriba ─────────────────────────────
# (nombre, ancho, de dónde)
ARMARIO = [
    ('costado', 31, '03: cara de delante a la altura de la placa 1'),
    ('canal', 32, '03'), ('madera', 18, '03'), ('rendija', 4, '03'),
    ('placa 1', 760, ''), ('separador', 80, '03 y 07: 78–86'), ('placa 2', 760, ''),
    ('separador', 80, ''), ('placa 3', 760, ''), ('separador', 80, ''), ('placa 4', 760, ''),
    ('rendija', 4, 'como a la izquierda (la 00 lo da parecido)'), ('madera', 18, ''), ('canal', 32, ''),
    ('costado', 31, ''),
]
# ─── Pupitre, en unidades de matriz (pupitre00.py y las de cerca) ────────
CUERO = 577.5      # 00 enderezada por la 5 y la 6: 576,6–578,4 según la distorsión
RENDIJA_67 = 5.0   # 00: 4,5–5,6 (02 y 10: 3–6)
ANCHO_7 = 0.925 * 760   # 11 (paso de pines de la 6) y 00 (alto del 7 en matrices)
PUPITRE = [
    ('costado', 27, '16: listón de 26–28 (00: 24)'),
    ('rendija', 4, '16: 3–4'),
    ('matriz 5', 760, ''), ('cuero', CUERO, '00'), ('matriz 6', 760, ''),
    ('rendija', RENDIJA_67, '00'), ('panel 7', ANCHO_7, '11 y 00'),
    ('rendija', 15, '11: 12; 00: 19'),
    ('costado', 27, '11: 30; 00: 23'),
]
def DENTRO(tramos):
    """Ancho por dentro de los costados."""
    return sum(t[1] for t in tramos if t[0] != 'costado')

# Lo que pinta la web hoy (mueble_armario.svg y mueble_pupitre.svg)
WEB_ARMARIO = [('costado', 57), ('placa 1', 760), ('separador', 80), ('placa 2', 760), ('separador', 80),
               ('placa 3', 760), ('separador', 80), ('placa 4', 760), ('costado', 57)]
WEB_PUPITRE = [('costado', 57), ('matriz 5', 760), ('junta', 80), ('cuero', 760), ('junta', 80),
               ('matriz 6', 760), ('listón', 80), ('panel 7', 760), ('costado', 57)]


def cociente():
    return DENTRO(ARMARIO) / DENTRO(PUPITRE)


COLOR = {'costado': (122, 66, 41), 'madera': (150, 90, 55), 'canal': (30, 28, 28), 'rendija': (10, 10, 10),
         'separador': (110, 60, 38), 'cuero': (45, 42, 41), 'junta': (70, 66, 64), 'listón': (110, 60, 38)}


def fuente(t):
    return ImageFont.truetype('/usr/share/fonts/truetype/dejavu/DejaVuSans.ttf', t)


def esquema(salida):
    """Las cuatro filas (armario y pupitre, real y web) a la misma escala."""
    s = cociente()
    filas = [
        ('Armario, real (fotos 03, 07, 00)', [(n, a) for n, a, _ in ARMARIO]),
        ('Pupitre, real (00, 16, 11) × %.3f' % s, [(n, a * s) for n, a, _ in PUPITRE]),
        ('Armario, web de hoy', WEB_ARMARIO),
        ('Pupitre, web de hoy', WEB_PUPITRE),
    ]
    esc = 0.5
    W = int(max(sum(a for _, a in f) for _, f in filas) * esc) + 80
    alto_fila = 120
    im = Image.new('RGB', (W, 60 + alto_fila * len(filas) + 30), 'white')
    d = ImageDraw.Draw(im)
    d.text((40, 15), 'Ancho del mueble, en px de la web (una placa de arriba = 760). Matriz = %.3f placas de arriba' % s,
           fill='black', font=fuente(20))
    for i, (titulo, tramos) in enumerate(filas):
        y = 60 + i * alto_fila
        total = sum(a for _, a in tramos)
        x0 = 40 + (W - 80 - total * esc) / 2
        d.text((40, y), titulo + '   (total %.0f; por dentro de los costados %.0f)' % (
            total, total - sum(a for n, a in tramos if n == 'costado')), fill='black', font=fuente(15))
        x = x0
        for n, a in tramos:
            c = COLOR.get(n, (235, 230, 215))
            d.rectangle([x, y + 25, x + a * esc, y + 85], fill=c, outline=(90, 90, 90))
            if a * esc > 40:
                claro = sum(c) > 400
                d.text((x + a * esc / 2, y + 45), n, fill='black' if claro else 'white', font=fuente(13), anchor='mm')
                d.text((x + a * esc / 2, y + 66), '%.0f' % a, fill='black' if claro else 'white', font=fuente(13), anchor='mm')
            x += a * esc
    im.save(os.path.join(salida, 'anchos_arriba_y_abajo.png'))


def pupitre_medido(salida):
    """La 00 enderezada por las placas del pupitre, con lo medido encima."""
    import pupitre00 as P
    aj = P.ajustar(k1=0.0)
    caja = (250, -120, 3330, 860)
    im = P.enderezar(aj, caja, escala=0.5)
    d = ImageDraw.Draw(im)
    X = lambda x: (x - caja[0]) * 0.5  # noqa: E731
    Y = lambda y: (y - caja[1]) * 0.5  # noqa: E731
    x5 = P.X6 - aj['cuero'] - 760
    x7 = P.X6 + 760 + RENDIJA_67
    h7 = ANCHO_7 * 814 / 760
    cajas = [(x5, 16, x5 + 760, 738, (0, 230, 255)), (P.X6, 16, P.X6 + 760, 738, (0, 230, 255)),
             (x7, 738 - h7, x7 + ANCHO_7, 738, (255, 220, 0))]
    for a, b, c, e, col in cajas:
        d.rectangle([X(a), Y(b), X(c), Y(e)], outline=col, width=2)
    for xc in (x5 - 4, x7 + ANCHO_7 + 15):
        d.line([X(xc), Y(-100), X(xc), Y(760)], fill=(255, 60, 220), width=2)
    f = fuente(16)
    d.text((X(x5) + 10, Y(740)), 'matriz 5: 760 × 722', fill=(0, 230, 255), font=f)
    d.text((X(P.X6) + 10, Y(740)), 'matriz 6: 760 × 722', fill=(0, 230, 255), font=f)
    d.text((X(x7) + 10, Y(740)), 'panel 7: %.0f × %.0f' % (ANCHO_7, h7), fill=(255, 220, 0), font=f)
    d.text((X(x5 + 760) + 10, Y(400)), 'cuero %.0f' % aj['cuero'], fill='white', font=f)
    d.text((X(x7) + 10, Y(738 - h7) - 20), 'sobresale %.0f' % (16 - (738 - h7)), fill=(255, 220, 0), font=f)
    d.text((10, 10), 'Foto 00, pupitre enderezado (unidades de matriz: una matriz = 760). Magenta: por dentro de los costados',
           fill='white', font=f)
    im.save(os.path.join(salida, 'pupitre_00_medido.jpg'), quality=88)
    return aj


def costados_de_cerca(salida):
    """Los costados del pupitre en las fotos que los ven de cerca (16 y 11) y el del armario (03)."""
    from armario import ORIGINALES
    piezas = [('16: costado izq. del pupitre (listón 26–28, rendija 3–4)', '16.jpg', (780, 300, 1180, 900)),
              ('11: costado der. del pupitre (rendija 12, madera 30)', '11.jpg', (3100, 200, 3700, 800)),
              ('03: costado izq. del armario (31 + canal 32 + madera 18 + rendija 4)', '03.jpg', (450, 400, 950, 1000))]
    ims = []
    for t, fn, c in piezas:
        a = Image.open(os.path.join(ORIGINALES, fn)).convert('RGB').crop(c)
        a.thumbnail((500, 600))
        ims.append((t, a))
    W = sum(a.width for _, a in ims) + 20 * (len(ims) + 1)
    H = max(a.height for _, a in ims) + 60
    out = Image.new('RGB', (W, H), 'white')
    d = ImageDraw.Draw(out)
    x = 20
    for t, a in ims:
        out.paste(a, (x, 50))
        d.multiline_text((x, 5), t.replace(' (', '\n('), fill='black', font=fuente(14))
        x += a.width + 20
    out.save(os.path.join(salida, 'costados_de_cerca.jpg'), quality=88)


if __name__ == '__main__':
    s = cociente()
    print('por dentro de los costados: armario %.1f (placas de arriba), pupitre %.1f (matrices)' % (
        DENTRO(ARMARIO), DENTRO(PUPITRE)))
    print('una matriz = %.4f placas de arriba (%.1f px de la web si la de arriba mide 760)' % (s, 760 * s))
    for n, a, fuente_ in PUPITRE:
        print('  %-9s %7.1f m.u. = %7.1f px de la web   %s' % (n, a, a * s, fuente_))
    if len(sys.argv) > 1:
        os.makedirs(sys.argv[1], exist_ok=True)
        esquema(sys.argv[1])
        pupitre_medido(sys.argv[1])
        costados_de_cerca(sys.argv[1])
