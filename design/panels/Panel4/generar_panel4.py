#!/usr/bin/env python3
# ═══════════════════════════════════════════════════════════════════════════
# Panel 4 vectorial: genera panel4_source.svg calcando la foto (panel_4.jpg)
# ═══════════════════════════════════════════════════════════════════════════
#
# Todas las medidas están en px del panel (760×760, el mismo encuadre que la
# foto y que los mandos de la web) y salen de medir la foto; el cómo, en
# module_research/panel4/fondo_vectorial.md.
#
#   python3 design/panels/Panel4/generar_panel4.py     (necesita fontTools)
#   npm run optimize:svg -- design/panels/Panel4/panel4_source.svg src/assets/panels/panel4_bg.svg
#   (las piezas comunes, en design/panels/piezas_svg.py)
#
# El SVG que sale es el fuente: se puede abrir y retocar en Inkscape. Lo que
# se repite va como un dibujo y clones (<use>): la escala del voltímetro, en
# la caja de cada voltímetro del blueprint (donde gira cada aguja); los
# adornos de los mandos (▼, flechas, −/+, tornillos de los verniers), en el
# centro de cada mando del blueprint. Si se retoca a mano, este script deja
# de ser la referencia y no hay que volver a ejecutarlo encima.
#
# Qué va en el fondo: lo serigrafiado y la placa de arriba. Todos los mandos
# del panel tienen widget en la web (verniers, mandos, selector Retrigger,
# palancas y agujas de los voltímetros, el display del Event Time), así que
# aquí no hay mandos inertes.
#
# Tipos de letra (vistos en la foto):
#   - Placa de arriba: EMS en Eurostile Demi; ELECTRONIC MUSIC STUDIOS y
#     MADE BY… son una palo seco redonda tipo DIN, en Univers; a trazos (la
#     web no carga ninguna de las dos). SYNTHI 100, Microgramma Bold.
#   - Voltímetros: OUTPUT CH. n, Microgramma Bold calada; control voltages /
#     signal levels, Microgramma Medium; las cifras de la escala, una palo
#     seco sencilla: Univers a trazos.
#   - Mitad de abajo: barras en Microgramma Bold calada; rótulos en
#     Microgramma Medium engordada (como el panel 2).

import math
import os
import sys

AQUI = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, os.path.join(AQUI, '..'))
from piezas_svg import (TINTA, TEXTO, f, escape, sin_derivas, texto, texto_en_cajas, trazos, rect, linea,  # noqa: E402
                        arco, triangulo, centradas, capa, documento, barra_titulo,
                        degradado_tornillo, fuente, UNIVERS, MG_MEDIUM)
from piezas_svg import tornillo as _tornillo  # noqa: E402
from fontTools.pens.boundsPen import BoundsPen  # noqa: E402
from fontTools.pens.svgPathPen import SVGPathPen  # noqa: E402
from fontTools.pens.transformPen import TransformPen  # noqa: E402

SALIDA = os.path.join(AQUI, 'panel4_source.svg')
EUROSTILE_DEMI = fuente('eurostile/Eurostile-Demi.ttf')


def tornillo(cx, cy, r):
    return _tornillo(cx, cy, r, 'p4-tornillo')


# ─── Blueprint (src/assets/js/panelBlueprints/panel4.blueprint.js) ────────
# Centros de los mandos en px del panel (caja + x/y del mando). El test
# tests/ui/panel4Background.test.js comprueba que siguen siendo estos.

VOLTIMETROS_X = [45.75, 128.5, 211.25, 294.25, 377, 459, 542.25, 625.75]

OPTION1 = (660.25, 703.0)
SELECTORES = [(189.75, 686.5), (283.75, 686.5)]         # Retrigger

# Rótulos de la mitad de abajo: Microgramma Medium engordada (como el 2).
G = 0.32


# ─── Placa de arriba (metacrilato con las letras detrás) ─────────────────

PLACA = '#e3dfdb'
MUEBLE = '#1f1d1e'
TINTA_PLACA = '#3b3735'
SOMBRA_PLACA = '#bdb7b2'


def ajustado(s, base, alto, fu, x0, x1, relleno, grueso):
    """Rótulo a trazos con el espaciado de la fuente, estirado o encogido en
    horizontal para que la tinta vaya de x0 a x1."""
    tam = alto / fu.cap
    a, b = fu.tinta(s, tam)
    return trazos(s, base, alto, fu, x0=x0 + grueso / 2, estrecho=(x1 - x0 - grueso) / (b - a),
                  relleno=relleno, grueso=grueso)


def letra(c, x0, x1, y0, y1, fu, relleno=TINTA, grueso=0.0):
    """Una letra a trazos con su tinta exactamente en la caja dada."""
    g = fu.glifo(c)
    bp = BoundsPen(fu.gs)
    g.draw(bp)
    a, b, z, t = bp.bounds
    sx = (x1 - x0 - grueso) / (z - a)
    sy = (y1 - y0 - grueso) / (t - b)
    ox = x0 + grueso / 2 - a * sx
    oy = y1 - grueso / 2 + b * sy
    pen = SVGPathPen(fu.gs)
    g.draw(TransformPen(pen, (sx, 0, 0, -sy, ox, oy)))
    estilo = f'fill:{relleno}'
    if grueso:
        estilo += f';stroke:{relleno};stroke-width:{f(grueso)};stroke-linejoin:round'
    return f'<path inkscape:label="{escape(c)}" d="{pen.getCommands()}" style="{estilo}"/>'


def placa():
    p = []
    # El hueco oscuro del mueble donde va la placa, y el riel de debajo
    p.append(rect(0, 0, 760, 147, relleno=MUEBLE))
    p.append(rect(24, 6.5, 741, 126.5, relleno=PLACA))
    p.append(rect(0, 131.5, 760, 133, relleno='#2e2d2d'))
    # EMS, letra a letra (Eurostile Demi)
    # Las letras están detrás del metacrilato: gris oscuro, con su sombra
    # desplazada abajo a la derecha.
    for color, d in ((SOMBRA_PLACA, 0.9), (TINTA_PLACA, 0.0)):
        for c, x0, x1 in (('E', 72.0, 112.8), ('M', 124.5, 183.5), ('S', 196.3, 239.8)):
            p.append(letra(c, x0 + d, x1 + d, 23.8 + d, 77.5 + d, EUROSTILE_DEMI,
                           relleno=color, grueso=1.6))
        for s, x0, x1 in (('ELECTRONIC', 70.5, 139.7), ('MUSIC', 149.3, 184.0),
                          ('STUDIOS', 193.7, 242.1)):
            p.append(ajustado(s, 94.6 + d, 9.1, UNIVERS, x0 + d, x1 + d, color, 0.3))
        for s, x0, x1 in (('MADE', 71.1, 90.4), ('BY', 94.2, 102.6), ('DATANOMICS', 105.8, 152.8),
                          ('LTD', 155.7, 168.0), ('WAREHAM', 171.2, 208.0), ('DORSET', 211.5, 240.7),
                          ('ENGLAND', 243.0, 276.6), ('TEL', 278.9, 292.6), ('(092-95)', 294.7, 327.3),
                          ('63II', 330.8, 344.3), ('TELEX', 346.9, 369.7), ('4I8480', 372.3, 399.4),
                          ('DISCUS', 402.4, 428.6), ('G', 431.5, 435.9)):
            # (los unos del teléfono y del télex están grabados como I)
            p.append(ajustado(s, 112.2 + d * 0.6, 5.6, UNIVERS, x0 + d * 0.6, x1 + d * 0.6, color, 0.15))
    # SYNTHI 100 en su recuadro
    for color, d in ((SOMBRA_PLACA, 0.9), (TINTA_PLACA, 0.0)):
        p.append(f'<rect x="{f(299.8 + d)}" y="{f(21.0 + d)}" width="383.8" height="51.1" '
                 f'style="fill:none;stroke:{color};stroke-width:2"/>')
        p.append(texto('SYNTHI', 63.9 - 0.45 + d, 30.7 - 0.9, 'bold', x0=317.9 + 0.45 + d,
                       x1=538.2 - 0.45 + d, relleno=color, grueso=0.9))
        # El 100, cifra a cifra en su caja de la foto (huecos iguales de ~4 px);
        # encajado por letter-spacing, los dos ceros se tocaban.
        p.extend(texto_en_cajas('100', 63.9 - 0.45 + d, 30.7 - 0.9,
                                ((563.3, 586.9), (591.0, 626.0), (630.4, 665.7)),
                                relleno=color, grueso=0.9, dx=d))
    for x, y in ((37.5, 22.5), (37.5, 110.0), (716.0, 22.0), (716.0, 110.0),
                 (377.5, 15.0), (377.5, 118.5)):
        p.append(tornillo(x, y, 4.6))
    # Tornillos de la chapa
    for x, y in ((210.5, 162.0), (542.5, 161.5), (273.0, 332.0), (480.0, 332.0)):
        p.append(tornillo(x, y, 3.2))
    return p


# ─── Voltímetros ──────────────────────────────────────────────────────────

VX0, VPASO = 46.1, 82.78
VY0, VY_MEDIO, VY1 = 179.1, 218.3, 299.6
ESFERA = '#f7f4f1'
ESC_C = (89.3, 233.0)          # centro de la escala (voltímetro 1)
ESC_RE, ESC_RI = 39.3, 36.7    # arcos exterior e interior
ESC_ANG = 42.0                 # la escala abarca ±42°


def _cifra(s, cx, cy, ang, alto=2.9):
    """Cifra de la escala, centrada en (cx, cy) y girada ang grados."""
    fu = UNIVERS
    tam = alto / fu.cap
    a, b = fu.tinta(s, tam)
    pen = SVGPathPen(fu.gs)
    x = -(a + b) / 2
    k = tam / fu.upm
    for c in s:
        g = fu.glifo(c)
        g.draw(TransformPen(pen, (k, 0, 0, -k, x, alto / 2)))
        x += g.width * k
    return (f'<path inkscape:label="{escape(s)}" d="{pen.getCommands()}" '
            f'transform="translate({f(cx)},{f(cy)}) rotate({f(ang)})" '
            f'style="fill:{TEXTO};stroke:{TEXTO};stroke-width:0.15;stroke-linejoin:round"/>')


def escala_voltimetro():
    """Esfera y escala del voltímetro 1 (las demás son clones)."""
    cx, cy = ESC_C
    e = []
    # Cristal: esfera clara con sombra a los lados
    # Justo la ventana que recorta la aguja (voltmeter.window del blueprint)
    e.append(rect(50.75, 184.0, 123.75, 214.5, relleno=ESFERA))
    e.append(rect(50.75, 184.0, 55.6, 214.5, relleno='url(#p4-sombra-izq)'))
    e.append(rect(118.9, 184.0, 123.75, 214.5, relleno='url(#p4-sombra-der)'))
    e.append(arco(cx, cy, ESC_RE, -ESC_ANG, ESC_ANG, 0.45, color=TEXTO))
    e.append(arco(cx, cy, ESC_RI, -ESC_ANG, ESC_ANG, 0.45, color=TEXTO))
    rayas = []
    for i in range(21):
        ang = -ESC_ANG + i * ESC_ANG / 10
        t = math.radians(ang)
        s, c = math.sin(t), math.cos(t)
        r0, r1 = (ESC_RI - 1.4, ESC_RE + 2.0) if i % 2 == 0 else (ESC_RI, ESC_RE)
        rayas.append(f'M {f(cx + r0 * s)},{f(cy - r0 * c)} L {f(cx + r1 * s)},{f(cy - r1 * c)}')
    e.append(f'<path d="{" ".join(rayas)}" style="fill:none;stroke:{TEXTO};stroke-width:0.4"/>')
    arriba = ['−5', '−4', '−3', '−2', '−1', '0', '+1', '+2', '+3', '+4', '+5']
    for i in range(11):
        ang = -ESC_ANG + i * 2 * ESC_ANG / 10
        t = math.radians(ang)
        s, c = math.sin(t), math.cos(t)
        e.append(_cifra(arriba[i].replace('−', '-'), cx + 44.0 * s, cy - 44.0 * c, ang))
        e.append(_cifra(str(i), cx + 32.5 * s, cy - 32.5 * c, ang))
    return e


def voltimetros():
    v = []
    g = 2.0
    v.append(f'<rect x="{f(VX0)}" y="{f(VY0)}" width="{f(VPASO * 8)}" height="{f(VY1 - VY0)}" '
             f'style="fill:none;stroke:{TINTA};stroke-width:{f(g)}"/>')
    v.append(linea(VX0, VY_MEDIO, VX0 + VPASO * 8, VY_MEDIO, g))
    for k in range(1, 8):
        x = VX0 + VPASO * k
        v.append(linea(x, VY0, x, VY1, g))
    v.append('<g id="p4-escala" inkscape:label="Escala del voltímetro 1 (las demás son clones)">'
             + ''.join(escala_voltimetro()) + '</g>')
    for k in range(1, 8):
        dx = VOLTIMETROS_X[k] - VOLTIMETROS_X[0]
        v.append(f'<use href="#p4-escala" transform="translate({f(dx)},0)" '
                 f'inkscape:label="Escala {k + 1}"/>')
    # Serigrafía de cada canal, al paso de los marcos
    serig = [texto('control', 255.9, 2.6, 'medium', x0=57.4, x1=83.8, minus=True, grueso=G),
             texto('voltages', 255.9, 2.6, 'medium', x0=87.4, x1=118.3, minus=True, grueso=G),
             texto('signal', 293.7, 2.6, 'medium', x0=64.8, x1=84.9, minus=True, grueso=G),
             texto('levels', 293.7, 2.6, 'medium', x0=88.6, x1=108.3, minus=True, grueso=G)]
    v.append('<g id="p4-serigrafia-canal" inkscape:label="control voltages / signal levels">'
             + ''.join(serig) + '</g>')
    for k in range(1, 8):
        v.append(f'<use href="#p4-serigrafia-canal" transform="translate({f(VPASO * k)},0)"/>')
    for k in range(8):
        dx = VPASO * k
        v.append(barra_titulo(f'p4-mask-ch{k + 1}', 50.7 + dx, 222.0, 124.2 + dx, 230.5,
                              f'OUTPUT CH. {k + 1}', 228.05, 4.1,
                              palabras=centradas(87.45 + dx, 4.1, [('OUTPUT', 54.3 + dx, 91.6 + dx),
                                                                   ('CH.', 97.3 + dx, 111.6 + dx), (str(k + 1), 115.8 + dx)])))
    return v


# ─── Mitad de abajo: marcos y barras ──────────────────────────────────────

XS = [48.4, 142.9, 236.8, 330.8, 425.8, 519.4, 613.2, 707.7]
Y_ARRIBA, Y_CABECERA, Y_ABAJO = 367.0, 379.5, 747.0


def barra_varias(ident, x0, y0, x1, y1, etiqueta, piezas):
    """Barra negra con varios renglones calados (piezas: SVG en negro)."""
    return (f'<mask id="{ident}" maskUnits="userSpaceOnUse">'
            f'<rect x="{f(x0)}" y="{f(y0)}" width="{f(x1 - x0)}" height="{f(y1 - y0)}" style="fill:#ffffff"/>'
            f'{"".join(piezas)}</mask>'
            f'<rect x="{f(x0)}" y="{f(y0)}" width="{f(x1 - x0)}" height="{f(y1 - y0)}" '
            f'mask="url(#{ident})" style="fill:{TINTA}" inkscape:label="{escape(etiqueta)}"/>')


def _renglon(eje, base, alto, *palabras):
    """Un renglón calado, con la tinta centrada en eje."""
    return [texto(s, base, alto, 'bold', x0=a, x1=b, relleno='#000000') for s, a, b in centradas(eje, alto, palabras)]


def marcos():
    m = []
    g = 2.0
    m.append(f'<rect x="{f(XS[0])}" y="{f(Y_ARRIBA)}" width="{f(XS[-1] - XS[0])}" '
             f'height="{f(Y_ABAJO - Y_ARRIBA)}" style="fill:none;stroke:{TINTA};stroke-width:{f(g)}"/>')
    m.append(linea(XS[1], Y_CABECERA, XS[-1], Y_CABECERA, g))
    for i, x in enumerate(XS[1:-1], start=1):
        y0 = Y_CABECERA if i in (2, 4, 5) else Y_ARRIBA
        m.append(linea(x, y0, x, Y_ABAJO, g))
    m.append(linea(XS[0], 492.4, XS[1], 492.4, g))
    m.append(linea(XS[0], 617.8, XS[1], 617.8, g))
    m.append(linea(XS[3], 645.0, XS[-1], 645.0, g))
    m.append(linea(XS[6], 556.0, XS[-1], 556.0, g))

    # Los títulos, centrados en su barra, y las barras de un solo mando, en el eje de él y todas iguales (en la foto se
    # apartan hasta 1,2 px y miden de 83,5 a 85,5). Las del SEQUENCER y del KEYBOARD, donde están.
    # PITCH ▸ VOLTAGE / CONVERTER: los dos renglones, centrados entre sí
    x = EJES[0]
    pitch, voltage = centradas(x, 4.3, [('PITCH', 56.4, 83.2), ('VOLTAGE', 91.7, 133.4)])
    pico = pitch[2] + 1.4
    m.append(barra_varias('p4-mask-pvc', x - 42.95, 371.0, x + 42.95, 385.9, 'PITCH ▸ VOLTAGE CONVERTER', [
        texto('PITCH', 377.6, 4.3, 'bold', x0=pitch[1], x1=pitch[2], relleno='#000000'),
        f'<path d="M {f(pico)},373.5 L {f(pico + 2.8)},375.45 L {f(pico)},377.4 Z" style="fill:#000000"/>',
        texto('VOLTAGE', 377.6, 4.3, 'bold', x0=voltage[1], x1=voltage[2], relleno='#000000'),
        *_renglon(x, 383.6, 4.3, ('CONVERTER', 62.5, 121.4))]))
    m.append(barra_titulo('p4-mask-kor', 163.7, 369.7, 309.4, 377.0, 'KEYBOARD OUTPUT RANGE', 375.55, 4.4,
                          palabras=centradas(236.55, 4.4, [('KEYBOARD', 170.5, 222.7), ('OUTPUT', 226.9, 264.1),
                                                           ('RANGE', 270.1, 302.1)])))
    m.append(barra_titulo('p4-mask-sor', 445.9, 369.7, 597.0, 377.0, 'SEQUENCER OUTPUT RANGE', 375.55, 4.4,
                          palabras=centradas(521.45, 4.4, [('SEQUENCER', 450.5, 509.9), ('OUTPUT', 516.5, 554.6),
                                                           ('RANGE', 560.5, 593.1)])))
    # La pestaña de SEQUENCER EVENT TIME, bajo el display (que pinta la web)
    m.append(barra_titulo('p4-mask-evt', 307.9, 352.0, 443.3, 363.3, 'SEQUENCER EVENT TIME', 361.0, 4.4,
                          palabras=centradas(375.6, 4.4, [('SEQUENCER', 314.4, 372.4), ('EVENT', 377.7, 408.6),
                                                          ('TIME', 415.7, 438.1)])))
    # ENVELOPE / FOLLOWER y la cifra a la derecha, entre los dos renglones
    for n, cy in enumerate((562.0, 688.0), start=1):
        y0 = cy - 65.6
        (_, a, b), (_, c, _) = centradas(x, 4.4, [('FOLLOWER', 64.4, 116.1), (str(n), 125.15)])
        m.append(barra_varias(f'p4-mask-ef{n}', x - 42.6, y0, x + 42.6, y0 + 14.0, f'ENVELOPE FOLLOWER {n}', [
            texto(s, y0 + base, 4.4, 'bold', x0=x0, x1=x1, relleno='#000000') for s, base, x0, x1 in (
                ('ENVELOPE', 6.35, a, a + 49.25), ('FOLLOWER', 12.05, a, b), (str(n), 9.2, c, None))]))
    for n, x in enumerate(EJES[3:6], start=1):
        m.append(barra_varias(f'p4-mask-slew{n}', x - 42.25, 648.3, x + 42.25, 656.7, f'SLEW LIMITER {n}', _renglon(
            x, 654.6, 4.2, ('SLEW', 0, 25.35), ('LIMITER', 33.9, 69.85), (str(n), 74.55))))
    x = EJES[6]
    m.append(barra_varias('p4-mask-option1', x - 42.25, 648.3, x + 42.25, 656.7, 'OPTION 1',
                          _renglon(x, 654.65, 4.3, ('OPTION', 638.3, 673.3), ('1', 679.0))))
    return m


# ─── Rótulos de la mitad de abajo ─────────────────────────────────────────

# (texto, x0, x1, base, alto, minúsculas o 'bold')
ROTULOS = [
    # Columna 1
    ('RANGE', 81.8, 109.4, 394.2, 3.7, False),
    ('1V/oct', 86.1, 109.2, 482.4, 3.7, False),
    ('RANGE', 82.1, 109.8, 520.1, 3.8, False),
    ('RANGE', 83.6, 110.4, 645.4, 3.8, False),
    # Columna 2 (upper keyboard)
    ('upper', 160.6, 180.7, 388.4, 2.7, True),
    ('keyboard', 183.0, 215.7, 388.4, 2.7, True),
    ('PITCH', 177.3, 200.1, 396.5, 3.5, False),
    ('V/oct.', 156.4, 177.4, 404.9, 3.5, False),
    ('KEY', 161.3, 175.9, 479.3, 3.6, False),
    ('VELOCITY', 179.6, 219.3, 479.3, 3.6, False),
    ('ENV.CONTROL', 162.1, 220.2, 562.4, 3.7, False),
    ('RETRIGGER', 169.1, 212.9, 655.75, 3.8, False),
    ('KEY', 165.5, 180.4, 663.8, 3.5, False),
    ('RELEASE', 183.6, 217.8, 663.8, 3.5, False),
    ('ON', 164.7, 176.3, 688.7, 4.2, False),
    ('KBD', 204.7, 221.9, 688.4, 4.1, False),
    ('KEY', 159.1, 174.6, 710.05, 3.8, False),
    ('RELEASE', 178.6, 214.3, 710.05, 3.8, False),
    ('or', 157.8, 164.8, 718.05, 2.7, True),
    ('NEW', 168.3, 186.4, 718.05, 3.8, False),
    ('PITCH', 191.1, 215.3, 718.05, 3.8, False),
    # Columna 3 (lower keyboard)
    ('lower', 254.3, 273.8, 388.2, 2.7, True),
    ('keyboard', 276.7, 309.4, 388.2, 2.7, True),
    ('PITCH', 272.6, 295.4, 396.2, 3.5, False),
    ('V/oct.', 251.3, 272.3, 404.9, 3.5, False),
    ('KEY', 254.4, 269.5, 479.6, 3.6, False),
    ('VELOCITY', 273.6, 312.4, 479.6, 3.6, False),
    ('ENV.CONTROL', 255.3, 313.0, 562.8, 3.6, False),
    ('RETRIGGER', 262.8, 305.7, 655.75, 3.6, False),
    ('KEY', 258.2, 273.6, 663.8, 3.5, False),
    ('RELEASE', 277.7, 312.8, 663.8, 3.5, False),
    ('ON', 259.0, 270.3, 688.6, 4.1, False),
    ('KBD', 298.7, 315.9, 688.5, 4.3, False),
    ('KEY', 259.1, 273.4, 710.05, 4.0, False),
    ('RELEASE', 278.0, 313.3, 710.05, 4.0, False),
    ('or', 258.5, 265.5, 718.05, 2.7, True),
    ('NEW', 267.5, 285.6, 718.05, 3.8, False),
    ('PITCH', 289.1, 312.5, 718.05, 3.8, False),
    # Columnas 4 a 6 (sequencer output range)
    ('layer', 366.7, 384.2, 388.2, 2.7, True), ('1', 386.9, 389.8, 388.2, 3.6, False),
    ('layer', 462.0, 479.8, 388.2, 2.7, True), ('2', 482.7, 487.1, 388.2, 3.6, False),
    ('layer', 555.9, 573.1, 388.4, 2.7, True), ('3', 575.4, 579.8, 388.4, 3.6, False),
    ('VOLTAGE', 354.7, 390.9, 396.5, 3.7, False), ('A', 395.9, 400.8, 396.5, 3.7, False),
    ('VOLTAGE', 450.3, 485.6, 396.6, 3.7, False), ('C', 490.0, 494.4, 396.6, 3.7, False),
    ('VOLTAGE', 543.7, 579.9, 396.6, 3.7, False), ('E', 584.0, 587.8, 396.6, 3.7, False),
    ('VOLTAGE', 355.5, 390.8, 479.85, 3.6, False), ('B', 395.6, 399.9, 479.85, 3.6, False),
    ('VOLTAGE', 450.5, 486.1, 479.85, 3.6, False), ('D', 490.8, 495.2, 479.85, 3.6, False),
    ('VOLTAGE', 543.9, 579.4, 479.6, 3.7, False), ('F', 583.9, 587.3, 479.6, 3.7, False),
    ('KEY', 366.7, 381.0, 563.1, 3.4, False), ('1', 384.3, 386.4, 563.1, 3.4, False),
    ('KEY', 461.7, 475.9, 562.85, 3.5, False), ('2', 479.0, 483.0, 562.85, 3.5, False),
    ('KEY', 554.1, 569.0, 562.85, 3.5, False), ('3', 571.7, 575.7, 562.85, 3.5, False),
    # Columna 7
    ('GAIN', 651.7, 669.3, 391.8, 3.5, False),
    ('OFFSET', 646.7, 674.4, 478.6, 3.8, False),
    ('KEY', 648.4, 663.1, 562.8, 3.7, False), ('4', 665.7, 670.0, 562.8, 3.7, False),
    # Slew limiters
    ('SLEW', 353.7, 375.8, 663.25, 3.8, 'bold'), ('RATE', 378.5, 397.9, 663.25, 3.8, 'bold'),
    ('SLEW', 447.6, 469.6, 663.1, 3.9, 'bold'), ('RATE', 472.7, 492.1, 663.1, 3.9, 'bold'),
    ('SLEW', 541.9, 563.6, 663.0, 3.8, 'bold'), ('RATE', 567.0, 586.1, 663.0, 3.8, 'bold'),
]


# Ejes de las columnas (los de los mandos) y lo que no va centrado en ellos.
EJES = (95.5, 189.75, 283.75, 378.25, 472.5, 566.0, 660.25)
FUERA_DEL_EJE = ('1V/oct', 'V/oct.', 'ON', 'KBD')
# Los mandos con rótulo encima: columnas y altura de su centro
MANDOS = [(EJES[0], y) for y in (437.5, 562.0, 688.0)] + [(EJES[6], y) for y in (434.0, 521.0, 605.5)]
MANDOS += [(x, y) for x in EJES[1:6] for y in (437.75, 521.0, 605.5)]
SLEWS = [(x, 703.0) for x in EJES[3:6]]
# De la línea de base del rótulo al centro de su mando: la mediana de los 21 de la foto (de 41,2 a 43,3), y la de los
# SLEW RATE, que tienen también el ▼ más abajo.
ALTURA, ALTURA_SLEW = 42.2, 39.9


def centrados(rotulos):
    """Cada renglón (una o varias palabras), centrado en el eje de su columna, y los de encima de un mando, todos a la
    misma altura sobre él. Los renglones que dicen lo mismo (VOLTAGE A…F, KEY 1…4, los dos teclados), con las mismas
    medidas: lo que en la foto se aparta uno de otro es de la toma, ver sin_derivas()."""
    renglones = {}
    for r in rotulos:
        eje = min(EJES, key=lambda e: abs(e - (r[1] + r[2]) / 2))
        renglones.setdefault((eje, r[3], r[0] in FUERA_DEL_EJE and r[0]), []).append(r)
    iguales = {}
    for (eje, base, fuera), ps in renglones.items():
        suyo = [y - h for x, y, h in [(*m, ALTURA) for m in MANDOS] + [(*m, ALTURA_SLEW) for m in SLEWS]
                if x == eje and abs(y - h - base) < 2.5]
        dice = ' '.join('n' if len(p[0]) == 1 else p[0] for p in ps)
        # Fuera de los mandos, iguales son los del mismo renglón de dos columnas (KEY RELEASE sale dos veces en cada una)
        iguales.setdefault((dice, None if suyo else round(base / 4)), []).append((eje, suyo[0] if suyo else None, fuera, ps))
    for grupo in iguales.values():
        n = len(grupo)
        media = lambda que: sum(que(g) for g in grupo) / n  # noqa: E731
        base_media = media(lambda g: g[3][0][3])
        # Cada palabra, donde cae de media: contada desde el principio del renglón, o desde el eje si no va centrado
        desde = [0 if g[2] else g[3][0][1] - g[0] for g in grupo]
        medidas = [tuple(sum(g[3][k][c] - g[0] - d for g, d in zip(grupo, desde)) / n for c in (1, 2))
                   + (media(lambda g: g[3][k][4]),) for k in range(len(grupo[0][3]))]
        for eje, base, fuera, ps in grupo:
            piezas = []
            for (s, _, _, _, _, minus), (x0, x1, alto) in zip(ps, medidas):
                if len(s) == 1:     # una cifra o una letra suelta no se estira: lo que mida
                    izq, der = MG_MEDIUM.tinta(s, alto / MG_MEDIUM.cap)
                    x1 = x0 + der - izq
                piezas.append((s, x0, x1, base or base_media, alto, minus))
            dx = eje if fuera else eje - (piezas[0][1] + piezas[-1][2]) / 2
            yield from ((s, x0 + dx, x1 + dx, *resto) for s, x0, x1, *resto in piezas)


def rotulos():
    # La sexta columna: True = minúsculas (alto de la x), 'bold' = Microgramma
    # Bold sin engordar (SLEW RATE, más gruesa en la foto).
    r = [texto(s, base, alto, 'bold', x0=x0, x1=x1) if minus == 'bold' else
         texto(s, base, alto, 'medium', x0=x0, x1=x1, minus=minus, grueso=G)
         for s, x0, x1, base, alto, minus in centrados(ROTULOS)]
    # INVERTOR/BUFFER: sin barra, más fino y gris
    r.append(texto('INVERTOR/BUFFER', 375.5, 4.2, 'medium', x0=622.2, x1=697.7, relleno='#5c5753'))
    return r


# ─── Adornos de los mandos ────────────────────────────────────────────────

def flecha_grabada(cola, control, vertice, ang, largo, ancho, muesca, grosor=0.6):
    """Flecha como las grabadas en la placa: tallo curvo y punta larga y
    cóncava, con las barbas separadas del tallo.

    El tallo es una Bézier cuadrática cola → control → Q, donde Q es el fondo
    de la muesca, a largo·(1 − muesca) del vértice; la punta va de vértice a
    las dos barbas (ancho = sus distancias al eje, que en la foto no siempre
    son iguales) y a Q. ang, en grados, es el eje de la punta (hacia donde
    apunta). Medidas ajustando este mismo modelo, rasterizado y desenfocado
    como la foto, a la plantilla promediada de cada flecha."""
    a = math.radians(ang)
    ux, uy = math.cos(a), math.sin(a)
    nx, ny = -uy, ux
    vx, vy = vertice
    bx, by = vx - ux * largo, vy - uy * largo
    b1 = (bx + nx * ancho[0], by + ny * ancho[0])
    b2 = (bx - nx * ancho[1], by - ny * ancho[1])
    q = (vx - ux * largo * (1 - muesca), vy - uy * largo * (1 - muesca))
    # el tallo entra un poco en la punta para que no quede rendija
    fin = (q[0] + (vx - q[0]) * 0.3, q[1] + (vy - q[1]) * 0.3)
    return (f'<path d="M {f(cola[0])},{f(cola[1])} Q {f(control[0])},{f(control[1])} '
            f'{f(fin[0])},{f(fin[1])}" style="fill:none;stroke:{TINTA};stroke-width:{f(grosor)}"/>'
            f'<path d="M {f(vx)},{f(vy)} L {f(b1[0])},{f(b1[1])} L {f(q[0])},{f(q[1])} '
            f'L {f(b2[0])},{f(b2[1])} Z" style="fill:{TINTA}"/>')


def adornos_defs():
    """Un dibujo de cada adorno, relativo al centro del mando del mando de
    referencia (van en <defs> y se ponen con <use> en cada mando). Medidos
    en plantillas promediadas y en el mando de referencia de cada tipo."""
    d = []
    # Bipolar (referencia: Key Velocity del upper keyboard): el ▼, las dos
    # flechas, el − y el + van aparte, porque cada uno se desplaza por su
    # cuenta de un mando a otro.
    d.append(f'<g id="p4-bipolar-tri">{triangulo(0, -40.8, -34.8, 7.6)}</g>')
    # Las flechas son curvas (arcos alrededor del mando), y la de la derecha,
    # la simétrica de la izquierda.
    izq = flecha_grabada((-35.15, 10.3), (-32.3, 17.6), (-26.05, 24.5), 50.2, 8.25, (2.5, 2.45), 0.31)
    der = flecha_grabada((35.15, 10.3), (32.3, 17.6), (26.05, 24.5), 129.8, 8.25, (2.45, 2.5), 0.31)
    d.append(f'<g id="p4-bipolar-izq">{izq}</g>')
    d.append(f'<g id="p4-bipolar-der">{der}</g>')
    d.append(f'<g id="p4-bipolar-menos">{rect(-23.6, 28.05, -18.8, 28.75)}</g>')
    d.append(f'<g id="p4-bipolar-mas">{rect(18.8, 28.05, 23.6, 28.75)}{rect(20.85, 26.0, 21.55, 30.8)}</g>')
    # Unipolar (referencia: Voltage B): solo el ▼
    d.append(f'<g id="p4-unipolar-tri">{triangulo(0, -39.2, -32.6, 8.0)}</g>')
    # Slew limiter (referencia: el 1)
    sl = [triangulo(0, -39.0, -32.2, 7.4)]
    sl.append(flecha_grabada((-35.05, 10.95), (-32.25, 17.95), (-26.3, 25.0), 51.5, 8.4, (2.5, 2.5), 0.30))
    sl.append(flecha_grabada((35.05, 10.95), (32.25, 17.95), (26.3, 25.0), 128.5, 8.4, (2.5, 2.5), 0.30))
    sl.append(texto('1mS', 32.3, 3.9, 'medium', x0=-32.2, x1=-18.0, grueso=0.4))
    sl.append(texto('1S', 32.3, 3.9, 'medium', x0=22.3, x1=30.2, grueso=0.4))
    d.append(f'<g id="p4-slew">{"".join(sl)}</g>')
    # Vernier (referencia: el del PVC): agujero de arriba y los dos de abajo
    d.append(f'<g id="p4-vernier-arriba">{_agujero(0, -36.6, 3.9)}</g>')
    d.append(f'<g id="p4-vernier-abajo">{_agujero(-26.65, 25.4, 3.8)}{_agujero(26.65, 25.4, 3.8)}</g>')
    return d


def _agujero(x, y, r):
    return f'<circle cx="{f(x)}" cy="{f(y)}" r="{f(r)}" style="fill:url(#p4-agujero)"/>'


# Cada mando, con el desplazamiento (dx, dy) de su serigrafía respecto a la
# del mando de referencia, medido por correlación en la foto (±0,25 px).
AJUSTE_BIPOLARES = [
    # (centro, ▼, flecha y − de la izquierda, flecha y + de la derecha)
    ((189.75, 521.0), (0.0, 0.0), (0.0, 0.0), (0.0, 0.0)),          # Key Velocity (upper), referencia
    ((283.75, 521.0), (-0.25, 0.5), (-0.5, 0.5), (-0.25, 0.5)),     # Key Velocity (lower)
    ((189.75, 605.5), (0.75, -1.25), (0.75, -1.0), (0.25, -1.0)),   # Env. Control (upper)
    ((283.75, 605.5), (0.25, -0.75), (-0.25, -1.0), (0.0, -1.0)),   # Env. Control (lower)
    ((378.25, 605.5), (0.5, -0.25), (-0.25, -0.25), (-0.25, -0.5)), # Key 1
    ((472.5, 605.5), (1.25, -0.25), (0.5, -0.25), (1.0, -0.75)),    # Key 2
    ((566.0, 605.5), (1.0, -0.5), (-0.25, -0.5), (1.0, -1.0)),      # Key 3
    ((660.25, 434.0), (1.0, -0.75), (1.25, 2.25), (-1.25, 1.0)),    # Gain
    ((660.25, 521.0), (0.0, -0.5), (1.25, 1.75), (-1.25, 0.25)),    # Offset
    ((660.25, 605.5), (0.25, -0.5), (-0.5, 0.0), (0.0, 0.0)),       # Key 4
    ((95.5, 564.0), (0.75, -1.75), (0.75, -1.5), (0.75, -1.75)),    # Envelope Follower 1
    ((95.5, 690.0), (1.75, -2.5), (2.0, -1.5), (1.5, -2.5)),        # Envelope Follower 2
]
# El − y el + van con su flecha, salvo en la columna 7, donde están más
# cerca del mando (medidos uno a uno): {centro: (−, +)}.
AJUSTE_SIGNOS = {
    (660.25, 434.0): ((6.35, 2.25), (-4.95, 2.0)),     # Gain
    (660.25, 521.0): ((6.35, 1.45), (-4.95, 1.35)),    # Offset
    (660.25, 605.5): ((1.7, -0.55), (0.0, 0.0)),       # Key 4 (el + lo tapa el mando)
}
# Gain y Offset llevan las flechas y los signos más cerca del mando.
ESTRECHOS = [(660.25, 434.0), (660.25, 521.0)]
AJUSTE_UNIPOLARES = [((378.25, 521.0), (0.0, 0.0)),   # Voltage B, referencia
                     ((472.5, 521.0), (1.25, 0.0)),   # Voltage D
                     ((566.0, 521.0), (1.0, -0.5))]   # Voltage F
AJUSTE_SLEWS = [((378.25, 703.0), (0.0, 0.0)),        # Slew limiter 1, referencia
                ((472.5, 703.0), (0.6, 0.25)),
                ((566.0, 703.0), (0.4, 0.9))]
AJUSTE_VERNIERS = [
    ((95.5, 437.5), (0.0, 0.0), (0.0, 0.0)),          # PVC, referencia
    ((189.75, 437.75), (-0.75, 0.25), (-0.4, 0.4)),   # Pitch (upper)
    ((283.75, 437.75), (-0.25, -0.25), (-0.4, 0.5)),  # Pitch (lower)
    ((378.25, 437.75), (-0.25, -0.5), (-0.5, 0.25)),  # Voltage A
    ((472.5, 437.75), (-0.25, -0.5), (-0.1, 0.1)),    # Voltage C
    ((566.0, 437.75), (1.0, -0.25), (0.6, -0.4)),     # Voltage E
]


def _usar(ident, cx, cy, ajuste, etiqueta):
    return (f'<use href="#{ident}" transform="translate({f(cx + ajuste[0])},{f(cy + ajuste[1])})" '
            f'inkscape:label="{escape(etiqueta)}"/>')


def adornos():
    a = []
    tri = sin_derivas(AJUSTE_BIPOLARES)[0][1]
    estrechos = [m for m in AJUSTE_BIPOLARES if m[0] in ESTRECHOS]
    anchos = [m for m in AJUSTE_BIPOLARES if m[0] not in ESTRECHOS]
    signos = sin_derivas([(c, *AJUSTE_SIGNOS[c]) for c in ESTRECHOS], [(1, 2)])[0][1:]
    for (cx, cy), _, izq, der in sin_derivas(anchos, [(2, 3)]) + sin_derivas(estrechos, [(2, 3)]):
        a.append(_usar('p4-bipolar-tri', cx, cy, tri, 'bipolar ▼'))
        menos, mas = signos if (cx, cy) in ESTRECHOS else (izq, der)
        a.append(_usar('p4-bipolar-izq', cx, cy, izq, 'bipolar ↘'))
        a.append(_usar('p4-bipolar-der', cx, cy, der, 'bipolar ↙'))
        a.append(_usar('p4-bipolar-menos', cx, cy, menos, 'bipolar −'))
        a.append(_usar('p4-bipolar-mas', cx, cy, mas, 'bipolar +'))
    for (cx, cy), aj in sin_derivas(AJUSTE_UNIPOLARES):
        a.append(_usar('p4-unipolar-tri', cx, cy, aj, 'unipolar ▼'))
    for (cx, cy), aj in sin_derivas(AJUSTE_SLEWS):
        a.append(_usar('p4-slew', cx, cy, aj, 'slew'))
    for (cx, cy), arriba, abajo in sin_derivas(AJUSTE_VERNIERS):
        a.append(_usar('p4-vernier-arriba', cx, cy, arriba, 'vernier, agujero de arriba'))
        a.append(_usar('p4-vernier-abajo', cx, cy, abajo, 'vernier, tornillos'))
    # Option 1: su ▼ propio
    a.append(triangulo(OPTION1[0], OPTION1[1] - 38.1, OPTION1[1] - 30.9, 8.4))
    # Pitch: ↗ junto a V/oct.
    for dx in (0.0, 94.0):
        a.append(flecha_grabada((153.55 + dx, 424.1), (155.7 + dx, 416.85), (162.4 + dx, 409.15),
                                -51.7, 7.9, (2.2, 2.35), 0.33))
    # PVC: ← sobre 1V/oct
    a.append(flecha_grabada((103.5, 471.55), (93.35, 473.05), (86.0, 471.35), 187.8, 6.85, (1.6, 2.1), 0.19))
    # Selector Retrigger: ▲ y ▽ huecos, y la raya bajo Env. Control
    for cx, cy in SELECTORES:
        a.append(f'<path d="M {f(cx - 2.4)},{f(cy - 12.2)} L {f(cx)},{f(cy - 17.6)} '
                 f'L {f(cx + 2.4)},{f(cy - 12.2)} Z M {f(cx)},{f(cy - 12.2)} V {f(cy - 9.0)} '
                 f'M {f(cx - 2.4)},{f(cy + 12.2)} L {f(cx)},{f(cy + 17.6)} '
                 f'L {f(cx + 2.4)},{f(cy + 12.2)} Z M {f(cx)},{f(cy + 12.2)} V {f(cy + 9.0)}" '
                 f'style="fill:none;stroke:{TINTA};stroke-width:0.5;stroke-linejoin:miter"/>')
        a.append(linea(cx - 0.75, 638.0, cx - 0.75, 648.0, 0.6))
    return a


def main():
    defs = [degradado_tornillo('p4-tornillo'),
            '<linearGradient id="p4-sombra-izq" x1="0" y1="0" x2="1" y2="0">'
            '<stop offset="0" style="stop-color:#2a2522"/>'
            '<stop offset="0.75" style="stop-color:#3a3430"/>'
            '<stop offset="1" style="stop-color:#3a3430;stop-opacity:0"/></linearGradient>',
            '<linearGradient id="p4-sombra-der" x1="1" y1="0" x2="0" y2="0">'
            '<stop offset="0" style="stop-color:#2a2522"/>'
            '<stop offset="0.75" style="stop-color:#3a3430"/>'
            '<stop offset="1" style="stop-color:#3a3430;stop-opacity:0"/></linearGradient>']
    defs.append('<radialGradient id="p4-agujero" cx="0.45" cy="0.4" r="0.6">'
                '<stop offset="0" style="stop-color:#2a2421"/>'
                '<stop offset="0.8" style="stop-color:#1a1512"/>'
                '<stop offset="1" style="stop-color:#3a332e"/></radialGradient>')
    defs += adornos_defs()

    svg = documento(
        'p4', 'Panel 4 del Synthi 100 de Cuenca: placa EMS, voltímetros, Sequencer Event Time,\n'
        '     Keyboard / Sequencer Output Range, Envelope Followers, Slew Limiters.\n'
        '     Calcado de design/panels/Panel4/panel_4.jpg; generado por generar_panel4.py.', defs,
        [capa('p4-capa-placa', 'Placa EMS y tornillos', placa()),
         capa('p4-capa-voltimetros', 'Voltímetros', voltimetros()),
         capa('p4-capa-marcos', 'Marcos y barras', marcos()),
         capa('p4-capa-rotulos', 'Rótulos', rotulos()),
         capa('p4-capa-adornos', 'Adornos de los mandos', adornos())])
    # Sin esto Chrome separa las letras pequeñas algo más de lo que dicen las
    # métricas de la fuente (hasta 1,5 px en una palabra de 7 letras), y los
    # rótulos, colocados por su tinta medida en la foto, se descuadran.
    svg = svg.replace('viewBox="0 0 760 760"', 'viewBox="0 0 760 760" text-rendering="geometricPrecision"', 1)
    with open(SALIDA, 'w', encoding='utf-8') as fh:
        fh.write(svg)
    print('escrito', os.path.relpath(SALIDA), len(svg), 'bytes')


if __name__ == '__main__':
    main()
