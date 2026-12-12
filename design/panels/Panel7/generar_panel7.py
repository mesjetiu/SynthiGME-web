#!/usr/bin/env python3
# ═══════════════════════════════════════════════════════════════════════════
# Panel 7 vectorial: genera panel7_source.svg calcando la foto (panel_7.jpg)
# ═══════════════════════════════════════════════════════════════════════════
#
# Todas las medidas están en px del panel cuadrado (760×760, el encuadre de
# la foto recortada) y salen de medir la foto; el cómo, en
# module_research/panel7/fondo_vectorial.md.
#
# La placa real mide 760 × 814 (fase B de module_research/mueble/
# pupitre-foto.md): la foto recortada quitaba 60 px de margen arriba y 31
# abajo, y estiraba el contenido en vertical (1/0,952). Así que se sigue
# dibujando en lo medido, y cada capa lleva la transformación al panel real,
# y' = Y0 + K·y (la misma que utils/panel7Geometry.js, P7, para los
# mandos de la web). Lo impreso, encogido así, queda como en la chapa; los
# tornillos, que son redondos, se dibujan ya estirados (ry = r/K) para que
# salgan redondos.
#
#   python3 design/panels/Panel7/generar_panel7.py     (necesita fontTools)
#   (las piezas comunes, en design/panels/piezas_svg.py)
#   npm run optimize:svg -- design/panels/Panel7/panel7_source.svg src/assets/panels/panel7_bg.svg
#
# El SVG que sale es el fuente: se puede abrir y retocar en Inkscape. Lo que
# se repite va como un dibujo y clones (<use>): los adornos de cada mando (▼,
# flechas, rótulos) en el centro del mando del blueprint más el
# desplazamiento de su serigrafía medido en la foto, que no va al paso de los
# agujeros. Si se retoca a mano, este script deja de ser la referencia y no
# hay que volver a ejecutarlo encima.
#
# Tipos de letra (vistos en la foto):
#   - Microgramma D Extended (Bold y Medium): casi todo, como en el panel 3.
#     Va como <text>: la web carga esas fuentes (src/assets/fonts/).
#   - Rótulos grabados del secuenciador (RECORD WHEN DOWN, MASTER RESET…):
#     una palo seco redonda, estrecha y gruesa. Lo más parecido que hay en
#     design/fonts/ es Univers 55 estrechada (×0,87) y engordada con un trazo.
#     La web no tiene esa fuente, así que van como trazos (<path>), con el
#     texto en la etiqueta de Inkscape.

import json
import os
import sys

AQUI = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, os.path.join(AQUI, '..'))
from piezas_svg import (TINTA, TEXTO, f, escape, texto, texto_en_cajas, grabado, rect, linea,  # noqa: E402
                        triangulo, flecha_recta, flecha_grabada, flecha_doble, capa,
                        documento, barra_titulo, degradado_tornillo)
from piezas_svg import tornillo as _tornillo  # noqa: E402

SALIDA = os.path.join(AQUI, 'panel7_source.svg')

# Del panel cuadrado (lo medido) al real: y' = Y0 + K·y; el alto, de
# design/mueble/proporciones.json. Los mismos que P7 en utils/panel7Geometry.js
# (lo comprueba tests/ui/panel7Background.test.js).
K, Y0 = 0.952, 60.0
ALTO = json.load(open(os.path.join(AQUI, '..', '..', 'mueble', 'proporciones.json'),
                      encoding='utf-8'))['altos']['panel-output']
AL_PANEL_REAL = f'matrix(1 0 0 {K} 0 {f(Y0)})'


def tornillo(cx, cy, r):
    # redondo una vez encogido con K: estirado antes en vertical
    return _tornillo(cx, cy, r, 'p7-tornillo').replace(
        f'<circle cx="{f(cx)}" cy="{f(cy)}" r="{f(r)}"',
        f'<ellipse cx="{f(cx)}" cy="{f(cy)}" rx="{f(r)}" ry="{r / K:.4f}"', 1)


# ─── Medidas (px del panel; ver module_research/panel7/) ──────────────────

# Marco general
MX0, MX1 = 37.45, 720.9        # verticales exteriores
MY0, MY1 = 88.9, 752.8         # horizontal superior e inferior
MY_CANALES = 331.0             # horizontal sobre los canales
MX_SEQ0, MX_SEQ1 = 252.6, 506.5
SEPARADORES = [123.80, 210.09, 294.56, 379.58, 464.31, 549.92, 635.34]

# ─── Blueprint (src/assets/js/panelBlueprints/panel7.blueprint.js) ────────
# Centros de los mandos en px del panel. Los de los canales, en el eje de
# cada caja de layout.outputChannels.boxes (paso 85,5); los Range, en los de
# la web. El test tests/ui/panel7Background.test.js comprueba que siguen
# siendo estos.

PASO = 85.5
CX = 80.75                     # eje del canal 1
Y_FILTER, Y_PAN, Y_FADER = 386.0, 469.0, 640.0
EJES = [CX + PASO * k for k in range(8)]
CENTROS = {}
for _k, _x in enumerate(EJES, start=1):
    CENTROS[f'ch{_k}.filter'] = (_x, Y_FILTER)
    CENTROS[f'ch{_k}.pan'] = (_x, Y_PAN)
    CENTROS[f'ch{_k}.fader'] = (_x, Y_FADER)
CENTROS.update({'joyL.v': (89.0, 200.5), 'joyL.h': (89.0, 283.5),
                'joyR.v': (671.0, 200.5), 'joyR.h': (671.0, 283.5)})


# ─── Adornos de los mandos ────────────────────────────────────────────────
# Un dibujo de cada adorno, relativo al centro del mando (en <defs>), puesto
# con <use> en cada mando más el desplazamiento (dx, dy) de su serigrafía
# medido por correlación en la foto: la serigrafía no va al paso de los
# agujeros (los canales 5–8, ~1,7 px a la izquierda). Medidas y método:
# module_research/panel7/fondo_vectorial.md, «Repaso de diciembre».
#
# ▼ y flechas: ajustados a la plantilla común de los 16 mandos de los
# canales (su origen es el Filter del canal 1). FILTER, low y high, a la de
# los Filter; PAN, left y right, a la de los Pan (origen, el Pan del 1).

def adornos_canal_defs():
    d = []
    d.append(f'<g id="p7-tri">{triangulo(0.38, -36.55, -30.7, 6.8)}</g>')
    d.append('<g id="p7-flecha-izq">' + flecha_grabada(
        (-34.97, 11.01), (-33.62, 16.92), (-27.65, 24.96), 54.9, 7.86, (2.47, 2.08), 0.27, 0.58) + '</g>')
    d.append('<g id="p7-flecha-der">' + flecha_grabada(
        (34.98, 11.5), (33.66, 16.73), (28.09, 25.09), 123.0, 7.98, (2.37, 2.31), 0.30, 0.50) + '</g>')
    # Rótulos: tinta medida (x0, x1, arriba, base). Bold, como en la foto.
    d.append('<g id="p7-filter">' + texto('FILTER', -38.85, 4.5, 'bold', x0=-15.0, x1=16.3) + '</g>')
    d.append('<g id="p7-pan">' + texto('PAN', -39.6, 4.6, 'bold', x0=-9.2, x1=10.0) + '</g>')
    # Las minúsculas no son más finas que las mayúsculas: son más pequeñas
    # (x de 2,6). Siguen en Bold.
    for ident, s, x0, x1, base in (('p7-low', 'low', -28.0, -16.5, 30.8),
                                   ('p7-high', 'high', 17.2, 31.1, 30.8),
                                   ('p7-left', 'left', -28.4, -16.4, 31.0),
                                   ('p7-right', 'right', 17.4, 33.0, 31.0)):
        d.append(f'<g id="{ident}">' + texto(s, base, 2.6, 'bold', x0=x0, x1=x1, minus=True) + '</g>')
    return d


# (mando, ▼, flecha izquierda, flecha derecha, rótulo, minúscula izq., der.)
AJUSTE_CANALES = [
    ('ch1.filter', (0, -0.05), (-0.05, -0.05), (0, 0), (0, 0), (0, 0), (0, 0)),
    ('ch1.pan', (-0.2, -0.85), (-0.3, -1.0), (0.2, -1.0), (0, 0), (0, 0), (0, 0)),
    ('ch2.filter', (1.2, 0.45), (0.85, 0.05), (0.3, 0.65), (1.2, 0.6), (1.3, 0.3), (1.1, 0.15)),
    ('ch2.pan', (0.35, -0.65), (0.55, -0.6), (0.25, -0.35), (0.7, 0.3), (0.9, -0.15), (1.15, 0.05)),
    ('ch3.filter', (0.6, 0.85), (1.6, 0.3), (0.1, 0.8), (0.55, 1.25), (1.6, 0.95), (0.8, 0.4)),
    ('ch3.pan', (0.55, -0.6), (1.6, -0.6), (0.15, -0.45), (1.3, 0.5), (1.45, -0.3), (0.6, -0.25)),
    ('ch4.filter', (-0.7, 1.1), (0.25, 0.7), (-1.75, 1.1), (-0.4, 1.4), (-0.2, 1.1), (-0.2, 0.75)),
    ('ch4.pan', (-0.75, -0.35), (0.7, -0.3), (-0.95, -0.35), (-0.25, 0.5), (0.4, -0.35), (0.1, -0.15)),
    ('ch5.filter', (-1.75, 1.4), (-1.0, 0.25), (-2.1, 0.6), (-1.8, 1.65), (-1.0, 1.35), (-1.4, 1.0)),
    ('ch5.pan', (-1.7, -0.15), (-0.35, -0.4), (-2.15, 0.3), (-1.1, 0.9), (-0.7, -0.3), (-0.9, 0.45)),
    ('ch6.filter', (-1.55, 1.5), (-1.7, 0.75), (-2.2, 0.45), (-1.65, 1.6), (-1.9, 1.8), (-1.75, 1.55)),
    ('ch6.pan', (-2.15, 0.25), (-1.35, 0.15), (-1.6, -0.2), (-1.7, 0.9), (-1.2, 0.4), (-0.65, 0.8)),
    ('ch7.filter', (-1.7, 1.3), (-1.5, 0.85), (-1.15, 0.75), (-1.3, 1.35), (-0.7, 2.2), (-1.9, 1.5)),
    ('ch7.pan', (-1.7, 0.35), (-1.1, -0.15), (-0.85, -0.25), (-1.15, 1.1), (-0.95, 0.7), (-1.0, 0.95)),
    ('ch8.filter', (-1.3, 1.0), (-1.25, 0.75), (-1.35, 0.85), (-1.5, 1.0), (-1.5, 2.2), (-1.7, 2.0)),
    ('ch8.pan', (-1.3, 0.4), (-1.0, 0), (-1.3, -0.1), (-0.95, 0.9), (-1.6, 0.5), (-1.0, 1.0)),
]


def _usar(ident, centro, ajuste, etiqueta):
    cx, cy = centro
    return (f'<use href="#{ident}" transform="translate({f(cx + ajuste[0])},{f(cy + ajuste[1])})" '
            f'inkscape:label="{escape(etiqueta)}"/>')


def adornos_canales():
    a = []
    for k, tri, izq, der, rot, mi, md in AJUSTE_CANALES:
        c = CENTROS[k]
        filtro = k.endswith('filter')
        a.append(_usar('p7-tri', c, tri, k + ' ▼'))
        a.append(_usar('p7-flecha-izq', c, izq, k + ' ↘'))
        a.append(_usar('p7-flecha-der', c, der, k + ' ↙'))
        a.append(_usar('p7-filter' if filtro else 'p7-pan', c, rot, k + ' rótulo'))
        a.append(_usar('p7-low' if filtro else 'p7-left', c, mi, k + (' low' if filtro else ' left')))
        a.append(_usar('p7-high' if filtro else 'p7-right', c, md, k + (' high' if filtro else ' right')))
    return a


# ─── Parte baja de cada canal: OFF, LEVEL y la escala del fader ───────────
# Relativas al centro del fader (eje del canal, y 640). OFF y LEVEL,
# medidos en su plantilla (origen, el canal 1); la escala, la de antes (la
# del canal 1 la tapa el fader de la foto: su plantilla correlaciona mal),
# que es la que sigue el fader de la web (outputChannelUI.fader).

Y10, Y0 = 583.7 - Y_FADER, 697.2 - Y_FADER     # rayas del 10 y del 0


def fader_defs():
    d = []
    d.append('<g id="p7-off">' + texto('OFF', -91.0, 3.7, 'bold', x0=-7.9, x1=6.6) + '</g>')
    d.append('<g id="p7-level">' + texto('LEVEL', -61.45, 3.65, 'medium', x0=-12.0, x1=11.8) + '</g>')
    paso = (Y0 - Y10) / 10
    for ident, lado in (('p7-escala-izq', -1), ('p7-escala-der', 1)):
        e = []
        for n in range(11):
            y = Y0 - n * paso
            if n == 10:
                # la raya del 10 cruza la ranura: cada mitad, con su escala
                e.append(linea(lado * 14.45, y, 0, y, 0.75))
            else:
                e.append(linea(lado * 14.3, y, lado * 5.65, y, 0.7))
            if lado < 0:
                e.append(texto(str(n), y + 1.5, 3.0, 'bold', x1=-16.65))
            else:
                e.append(texto(str(n), y + 1.5, 3.0, 'bold', x0=16.65))
        d.append(f'<g id="{ident}">' + ''.join(e) + '</g>')
    # Ranura, piloto y tornillo: son agujeros de la chapa y van al paso.
    d.append('<g id="p7-agujeros">'
             f'<rect x="-2.25" y="{f(585.9 - Y_FADER)}" width="4.5" height="136.6" rx="2.25" '
             f'style="fill:{TINTA}"/>'
             + tornillo(0, 566.7 - Y_FADER, 4.2) + tornillo(0, 740.6 - Y_FADER, 3.9) + '</g>')
    return d


# (OFF, LEVEL, escala izquierda, escala derecha), respecto al canal 1
AJUSTE_FADER = [
    ((0, 0), (0, 0), (0, 0), (0, 0)),
    ((0.75, -0.1), (0.55, 0.2), (0.5, -0.15), (0.6, 0)),
    ((1.9, -0.55), (0.85, 0.25), (0.8, -0.35), (0.6, -0.1)),
    ((0.1, -0.4), (0.05, -0.1), (0.95, -0.45), (0.3, -0.15)),
    ((-0.4, 0.05), (-0.05, 0.85), (0.05, -0.35), (0, 0.05)),
    ((-0.4, 0.45), (-0.4, 1.35), (-1.0, 0.25), (1.25, 0.65)),
    ((-0.5, 0.5), (-0.2, 1.35), (0.5, 0.4), (0.35, 0.75)),
    ((0.35, 0.35), (0.1, 1.3), (0.25, 0.5), (0.1, 0.85)),
]


def faders():
    a = []
    for k, (off, level, ei, ed) in enumerate(AJUSTE_FADER, start=1):
        c = CENTROS[f'ch{k}.fader']
        a.append(_usar('p7-agujeros', c, (0, 0), f'Canal {k}: ranura, piloto y tornillo'))
        a.append(_usar('p7-off', c, off, f'Canal {k}: OFF'))
        a.append(_usar('p7-level', c, level, f'Canal {k}: LEVEL'))
        a.append(_usar('p7-escala-izq', c, ei, f'Canal {k}: escala izquierda'))
        a.append(_usar('p7-escala-der', c, ed, f'Canal {k}: escala derecha'))
    return a


# ─── Joysticks: RANGE, ▼ y flechas dobles de cada mando Range ─────────────
# Medidos en el joystick izquierdo (plantilla de los dos joysticks, con su
# origen en el izquierdo); el derecho está ~1,2 px más abajo.

def range_defs():
    d = []
    d.append(f'<g id="p7-range-tri">{triangulo(-0.82, -37.18, -30.75, 7.3)}</g>')
    d.append('<g id="p7-range">' + texto('RANGE', -39.6, 4.75, 'bold', x0=-24.25, x1=9.95) + '</g>')
    d.append('<g id="p7-doble-v">' + flecha_doble(
        (22.15, -52.7), (22.06, -32.8), (8.42, 2.10, 0.28), (7.43, 2.31, 0.25), 0.86) + '</g>')
    d.append('<g id="p7-doble-h">' + flecha_doble(
        (12.6, -41.6), (33.09, -41.82), (7.57, 2.09, 0.21), (7.90, 2.14, 0.25), 0.76) + '</g>')
    return d


# (mando, ▼, RANGE, flecha doble); v: el Range de arriba (↕), h: el de abajo (↔)
AJUSTE_RANGE = [
    ('joyL.v', (0, 0), (0, 0), (0, 0)),
    ('joyL.h', (0, 0), (0, 0), (0, 0)),
    ('joyR.v', (0.2, 1.25), (-0.4, 1.25), (-0.25, 1.95)),
    ('joyR.h', (0.05, 1.15), (-0.2, 1.35), (0.55, 1.05)),
]


def joysticks():
    j = []
    for k, tri, rot, fl in AJUSTE_RANGE:
        c = CENTROS[k]
        j.append(_usar('p7-range-tri', c, tri, k + ' ▼'))
        j.append(_usar('p7-range', c, rot, k + ' RANGE'))
        j.append(_usar('p7-doble-v' if k.endswith('.v') else 'p7-doble-h', c, fl, k + ' flecha'))
    return j


COL_SEQ = [269.3 + 31.43 * i for i in range(8)]   # columnas del secuenciador


def secuenciador():
    s = []
    s.append(barra_titulo('p7-mask-seq', 279.9, 103.8, 480.1, 111.4,
                          'SEQUENCER OPERATIONAL CONTROL', 110.4, 4.6, 188.0, 380.0))
    # Hueco del teclado: entre las teclas y bajo ellas se ve oscuro desde
    # y ≈ 215 hasta la regleta de abajo (en la foto, de 215 a 241 en los
    # siete huecos). Las teclas (panel7_tecla.svg) las pinta la web encima.
    s.append('<rect x="255.0" y="214.2" width="250.5" height="27.0" '
             'style="fill:url(#p7-hueco-teclas)"/>')
    # Regletas de rótulos (tiras atornilladas sobre el panel)
    for y0, y1 in ((118.0, 137.5), (176.0, 196.0), (241.0, 261.0)):
        s.append(f'<rect x="254.6" y="{f(y0)}" width="250.4" height="{f(y1 - y0)}" '
                 f'style="fill:none;stroke:#6f6a66;stroke-width:0.7"/>')
    # Regleta de arriba: esquinas, RECORD WHEN DOWN ↓, RUN CLOCK
    s.append(f'<path d="M 268.4,132.0 V 128.6 H 271.6" style="fill:none;stroke:{TEXTO};stroke-width:0.75"/>')
    s.append(f'<path d="M 455.0,128.6 H 458.2 V 132.0" style="fill:none;stroke:{TEXTO};stroke-width:0.75"/>')
    s.append(grabado('RECORD WHEN DOWN', 363.6, 132.0))
    s.append(flecha_recta(399.4, 125.4, 399.4, 135.1))
    s.append(grabado('RUN', 490.6, 128.3))
    s.append(grabado('CLOCK', 490.6, 135.1))
    # Regleta central: lo que hace cada interruptor
    dos = {0: ('A/B+', 'KEY 1'), 2: ('C+', 'KEY 2'), 4: ('E+', 'KEY 3'), 6: (None, 'KEY 4'),
           7: ('STOP', 'CLOCK')}
    for i, x in enumerate(COL_SEQ):
        if i in dos:
            a, b = dos[i]
            if a:
                s.append(grabado(a, x, 185.1))
            s.append(grabado(b, x, 193.0))
    for i, letra in ((1, 'B'), (3, 'D'), (5, 'F')):
        s.append(grabado(letra, COL_SEQ[i], 190.1, alto=6.2, grueso=0.15))
    # Regleta de abajo: lo que hace cada tecla
    teclas = [('MASTER', 'RESET'), ('RUN', 'FORWARD'), ('RUN', 'REVERSE'), (None, 'STOP'),
              ('RESET', 'SEQUENCE'), ('STEP', 'FORWARD'), ('STEP', 'REVERSE'), ('TEST', 'O/P')]
    # Medidas a mano (la regleta está algo torcida: a la derecha queda 1,5 px
    # más alta que a la izquierda).
    col_teclas = [269.1, 300.75, 331.6, 362.8, 395.1, 425.1, 456.6, 488.2]
    for x, (a, b) in zip(col_teclas, teclas):
        dy = -1.5 * (x - 269.1) / 219.1
        if a:
            s.append(grabado(a, x, 252.1 + dy))
        s.append(grabado(b, x, 258.6 + dy))
    # Tornillos / pilotos de las regletas
    for y in (126.6, 184.3, 250.3):
        s.append(tornillo(285.0, y, 4.5))
        s.append(tornillo(475.0, y, 4.5))
    s.append(texto('CLOCK', 285.3, 3.1, 'medium', cx=319.6, ancho=25.7))
    s.append(texto('RATE', 297.9, 3.1, 'medium', cx=319.7, ancho=18.8))
    return s


def logo():
    l = []
    l.append(rect(349.1, 6.6, 355.3, 66.8))       # lateral izquierdo
    l.append(rect(714.8, 6.6, 721.6, 66.8))       # lateral derecho
    l.append(rect(349.1, 6.6, 721.6, 8.9))        # arriba
    l.append(rect(349.1, 64.2, 721.6, 66.8))      # abajo
    l.append(rect(355.3, 53.6, 714.8, 55.5))      # separador
    # Las palabras van sueltas: en la foto los espacios entre palabras no
    # guardan proporción con el espaciado entre letras.
    l.append(texto('SYNTHI', 43.5 - 0.45, 26.0 - 0.9, 'bold', x0=375.0 + 0.45, x1=579.0 - 0.45,
                   relleno=TINTA, grueso=0.9))
    # El 100, cifra a cifra en su caja de la foto: la Microgramma tiene el 0
    # más ancho que la chapa, y encajada por letter-spacing juntaba los ceros
    # (en la foto, huecos iguales de ~6 px).
    l.extend(texto_en_cajas('100', 43.5 - 0.45, 26.0 - 0.9,
                            ((603.1, 623.9), (630.0, 661.5), (668.1, 699.5)),
                            relleno=TINTA, grueso=0.9))
    for palabra, x0, x1 in (('ELECTRONIC', 413.0, 472.0), ('MUSIC', 483.0, 513.0),
                            ('STUDIOS', 525.0, 566.0), ('(LONDON)', 576.0, 623.0),
                            ('LTD', 635.0, 652.0)):
        l.append(texto(palabra, 62.4, 4.4, 'medium', x0=x0, x1=x1, relleno=TINTA))
    return l


def marcos():
    m = []
    g = 2.1
    m.append(f'<rect x="{f(MX0)}" y="{f(MY0)}" width="{f(MX1 - MX0)}" height="{f(MY1 - MY0)}" '
             f'style="fill:none;stroke:{TINTA};stroke-width:{f(g)}"/>')
    m.append(linea(MX0, MY_CANALES, MX1, MY_CANALES, 3.0))
    m.append(linea(MX_SEQ0, MY0, MX_SEQ0, MY_CANALES, g))
    m.append(linea(MX_SEQ1, MY0, MX_SEQ1, MY_CANALES, g))
    # Separadores de los canales: cada uno en su x medida (se apartan del
    # paso hasta 1,4 px, como la serigrafía).
    for x in SEPARADORES:
        m.append(linea(x, MY_CANALES, x, MY1, 2.0))
    return m


def main():
    defs = [degradado_tornillo('p7-tornillo'),
            '<linearGradient id="p7-hueco-teclas" x1="0" y1="0" x2="0" y2="1">'
            '<stop offset="0" style="stop-color:#1d1a1e;stop-opacity:0"/>'
            '<stop offset="0.07" style="stop-color:#1d1a1e"/>'
            '<stop offset="1" style="stop-color:#18151a"/></linearGradient>']

    defs += adornos_canal_defs() + fader_defs() + range_defs()
    titulos = [barra_titulo(f'p7-mask-ch{k + 1}', CX + PASO * k - 41.3, 334.3,
                            CX + PASO * k + 41.3, 341.5, f'OUTPUT CH.{k + 1}',
                            340.2, 3.9, 71.6, CX + PASO * k) for k in range(8)]

    svg = documento(
        'p7', 'Panel 7 del Synthi 100 de Cuenca: joysticks, secuenciador y 8 canales de salida.\n'
        '     Calcado de design/panels/Panel7/panel_7.jpg; generado por generar_panel7.py.', defs,
        [capa('p7-capa-marcos', 'Marcos', marcos()),
         capa('p7-capa-logo', 'Logo', logo()),
         capa('p7-capa-joysticks', 'Joysticks', joysticks()),
         capa('p7-capa-secuenciador', 'Secuenciador', secuenciador()),
         capa('p7-capa-canales', 'Canales de salida', titulos + adornos_canales() + faders())],
        alto=ALTO)
    # cada capa, del panel cuadrado (lo medido) al real
    svg = svg.replace('inkscape:groupmode="layer" id="p7-capa-',
                      f'inkscape:groupmode="layer" transform="{AL_PANEL_REAL}" id="p7-capa-')
    # Sin esto Chrome separa las letras pequeñas algo más de lo que dicen las
    # métricas de la fuente, y los rótulos, colocados por su tinta medida en
    # la foto, se descuadran (ver el panel 4).
    svg = svg.replace(f'viewBox="0 0 760 {ALTO}"', f'viewBox="0 0 760 {ALTO}" text-rendering="geometricPrecision"', 1)
    with open(SALIDA, 'w', encoding='utf-8') as fh:
        fh.write(svg)
    print('escrito', os.path.relpath(SALIDA), len(svg), 'bytes')


if __name__ == '__main__':
    main()
