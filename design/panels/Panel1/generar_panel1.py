#!/usr/bin/env python3
# ═══════════════════════════════════════════════════════════════════════════
# Panel 1 vectorial: genera panel1_source.svg calcando la foto (panel_1.jpg)
# ═══════════════════════════════════════════════════════════════════════════
#
# Todas las medidas están en px del panel (760×760, el mismo encuadre que la
# foto y que los mandos de la web) y salen de medir la foto; el cómo, en
# module_research/panel1/fondo_vectorial.md.
#
#   python3 design/panels/Panel1/generar_panel1.py     (necesita fontTools)
#   npm run optimize:svg -- design/panels/Panel1/panel1_source.svg src/assets/panels/panel1_bg.svg
#   (las piezas comunes, en design/panels/piezas_svg.py)
#
# El SVG que sale es el fuente: se puede abrir y retocar en Inkscape. Lo que
# se repite va como un dibujo y clones (<use>): los adornos de los mandos (▼,
# flechas, −/+, rótulos del selector de modo, símbolo de envolvente), en el
# centro de cada mando del blueprint más el desplazamiento de su serigrafía
# medido en la foto. Si se retoca a mano, este script deja de ser la
# referencia y no hay que volver a ejecutarlo encima.
#
# Qué va en el fondo: lo serigrafiado y la placa de arriba. Los mandos (con su
# escala transparente), el selector de modo de las envolventes, los pulsadores
# de gate y los LEDs los pinta la web.
#
# La foto está algo girada (~0,4°) y no del todo a escuadra: las líneas de los
# marcos van como en la foto, cada una por su recta medida (y las esquinas, en
# sus cruces), porque los mandos del blueprint también siguen la foto. Así la
# distancia de cada rótulo y cada mando a su marco es la de la foto.
#
# Tipos de letra (vistos en la foto):
#   - Placa de arriba («Electronic Music Studios (London) Ltd.»): Microgramma
#     Bold, en mayúsculas y minúsculas.
#   - Barras de título (FILTER n, ENVELOPE SHAPER n…): Microgramma Bold calada.
#   - Rótulos de los mandos (FREQUENCY, DELAY…): Microgramma Bold.
#   - Rótulos pequeños (LOW PASS/RESONATOR/OSC., Low pass, Osc., los modos de
#     las envolventes, GATE, DRY, REVERB, ECHO): Microgramma Medium.

import math
import os
import sys

AQUI = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, os.path.join(AQUI, '..'))
from piezas_svg import (TINTA, TEXTO, f, escape, sin_derivas, texto, rect, capa, documento,  # noqa: E402
                        triangulo, MG_BOLD)

SALIDA = os.path.join(AQUI, 'panel1_source.svg')


# ─── Blueprint (src/assets/js/panelBlueprints/panel1.blueprint.js) ────────
# Centros de los mandos en px del panel (caja + centro del mando). El test
# tests/ui/panel1Background.test.js comprueba que siguen siendo estos.

CENTROS = {
    'flp1.frequency': (53, 122.25), 'flp1.response': (52.5, 208), 'flp1.level': (52.25, 293.5),
    'flp2.frequency': (146, 122.5), 'flp2.response': (145.75, 208.5), 'flp2.level': (145.75, 294.25),
    'flp3.frequency': (239.5, 122.75), 'flp3.response': (239.25, 208.5), 'flp3.level': (239.25, 294.5),
    'flp4.frequency': (333.5, 122.75), 'flp4.response': (333.25, 209), 'flp4.level': (333.25, 295),
    'fhp1.frequency': (427, 123.25), 'fhp1.response': (426.75, 210), 'fhp1.level': (426.5, 295.75),
    'fhp2.frequency': (521, 123.5), 'fhp2.response': (520.5, 210), 'fhp2.level': (520.25, 296),
    'fhp3.frequency': (613.5, 124.25), 'fhp3.response': (613.25, 210.75), 'fhp3.level': (613.5, 296),
    'fhp4.frequency': (707.25, 125.25), 'fhp4.response': (707, 211.5), 'fhp4.level': (707.25, 296.75),
    'envelopeShaper1.mode': (52.25, 397.5), 'envelopeShaper1.delay': (145.25, 396.5),
    'envelopeShaper1.attack': (239.75, 397.25), 'envelopeShaper1.decay': (333, 397.75),
    'envelopeShaper1.sustain': (425.75, 398), 'envelopeShaper1.release': (519.25, 398.5),
    'envelopeShaper1.envelopeLevel': (613, 399), 'envelopeShaper1.signalLevel': (706.5, 399),
    'envelopeShaper1.gate': (95, 427),
    'envelopeShaper2.mode': (51.75, 500.25), 'envelopeShaper2.delay': (144.5, 499),
    'envelopeShaper2.attack': (239, 499.5), 'envelopeShaper2.decay': (332.5, 499.5),
    'envelopeShaper2.sustain': (425.5, 499.75), 'envelopeShaper2.release': (518.75, 500.75),
    'envelopeShaper2.envelopeLevel': (612.75, 501.25), 'envelopeShaper2.signalLevel': (706, 501.25),
    'envelopeShaper2.gate': (94.5, 529.75),
    'envelopeShaper3.mode': (51.25, 603.25), 'envelopeShaper3.delay': (144.25, 601.75),
    'envelopeShaper3.attack': (238.25, 602.75), 'envelopeShaper3.decay': (331.75, 603),
    'envelopeShaper3.sustain': (425.5, 603.5), 'envelopeShaper3.release': (519, 604.5),
    'envelopeShaper3.envelopeLevel': (612.75, 605), 'envelopeShaper3.signalLevel': (705.75, 604.75),
    'envelopeShaper3.gate': (94, 632.5),
    'ringModulator1.level': (59.25, 705.25), 'ringModulator2.level': (165.75, 705.75),
    'ringModulator3.level': (274, 706.5),
    'reverb.mix': (367.25, 706.5), 'reverb.level': (435.25, 706.5),
    'echo.delay': (512.5, 706.5), 'echo.mix': (580.75, 707.25),
    'echo.feedback': (648.5, 706.75), 'echo.level': (716.5, 706.75),
}

FILTROS = ['flp1', 'flp2', 'flp3', 'flp4', 'fhp1', 'fhp2', 'fhp3', 'fhp4']
ENVOLVENTES = ['envelopeShaper1', 'envelopeShaper2', 'envelopeShaper3']


# ─── Marcos ───────────────────────────────────────────────────────────────
# Cada línea, por la recta ajustada a su centro en la foto (y = a + b·x en
# las horizontales, x = a + b·y en las verticales); los extremos, en los
# cruces con las líneas donde acaban.

GROSOR = 1.0
H = {   # horizontales: (a, b)
    'arriba': (49.28, 0.00706),
    'filtros': (338.01, 0.00398),
    'env12': (440.25, 0.00360),
    'env23': (543.17, 0.00305),
    'env3': (648.43, -0.00233),
    'abajo': (747.74, 0.00251),
}
V = {   # verticales: (a, b, desde, hasta)
    'izq': (7.38, -0.00483, 'arriba', 'abajo'),
    'der': (753.82, 0.00158, 'arriba', 'abajo'),
    'f12': (100.46, -0.00518, 'arriba', 'filtros'),
    'f23': (193.92, -0.00478, 'arriba', 'filtros'),
    'f34': (287.34, -0.00276, 'arriba', 'filtros'),
    'f45': (381.05, -0.00430, 'arriba', 'filtros'),
    'f56': (474.67, -0.00670, 'arriba', 'filtros'),
    'f67': (567.32, -0.00380, 'arriba', 'filtros'),
    'f78': (660.69, -0.00281, 'arriba', 'filtros'),
    'rm12': (115.46, -0.00495, 'env3', 'abajo'),
    'rm23': (222.20, -0.00384, 'env3', 'abajo'),
    'rm3rv': (325.89, 0.00241, 'env3', 'abajo'),
    'rvec': (475.25, -0.00201, 'env3', 'abajo'),
}


def cruce(h, v):
    """Punto donde se cruzan la horizontal h y la vertical v."""
    ah, bh = H[h]
    av, bv = V[v][:2]
    # y = ah + bh·x ; x = av + bv·y
    y = (ah + bh * av) / (1 - bh * bv)
    return av + bv * y, y


def marcos():
    m = []
    d = []
    for k, (a, b, h0, h1) in V.items():
        (x0, y0), (x1, y1) = cruce(h0, k), cruce(h1, k)
        d.append(f'M {f(x0)},{f(y0)} L {f(x1)},{f(y1)}')
    for k in H:
        (x0, y0), (x1, y1) = cruce(k, 'izq'), cruce(k, 'der')
        d.append(f'M {f(x0)},{f(y0)} L {f(x1)},{f(y1)}')
    m.append(f'<path d="{" ".join(d)}" style="fill:none;stroke:{TINTA};'
             f'stroke-width:{f(GROSOR)};stroke-linecap:square" inkscape:label="Marcos"/>')
    return m


# ─── Placa de arriba ──────────────────────────────────────────────────────

PLACA_ANG = 0.00625            # pendiente de la placa (está girada como la foto)


def placa():
    p = []
    cx = 211.0

    def g(x, y):   # del marco recto de la placa a la foto
        return x, y + (x - cx) * PLACA_ANG
    # Recuadro de 2 px, con los extremos macizos
    arriba, abajo = 11.32, 39.47
    x0, x1 = 24.75, 397.4
    pts = [g(x0 + 1, arriba), g(x1 - 1, arriba), g(x1 - 1, abajo), g(x0 + 1, abajo)]
    p.append('<path d="M ' + ' L '.join(f'{f(x)},{f(y)}' for x, y in pts) + f' Z" '
             f'style="fill:none;stroke:{TEXTO};stroke-width:2" inkscape:label="Recuadro de la placa"/>')
    for a, b in ((x0, 33.45), (388.1, x1)):
        q = [g(a, arriba - 1), g(b, arriba - 1), g(b, abajo + 1), g(a, abajo + 1)]
        p.append('<path d="M ' + ' L '.join(f'{f(x)},{f(y)}' for x, y in q) + f' Z" style="fill:{TEXTO}"/>')
    for s, a, b, base in (('Electronic', 44.18, 129.76, 29.0), ('Music', 140.35, 186.53, 29.2),
                          ('Studios', 197.12, 258.29, 29.45), ('(London)', 268.0, 340.94, 29.85),
                          ('Ltd.', 349.47, 379.18, 30.3)):
        p.append(texto(s, base, 7.6, 'medium', x0=a, x1=b, grueso=0.5))
    return p


# ─── Barras de título ─────────────────────────────────────────────────────

def barra(ident, x0, y0, x1, y1, etiqueta, piezas):
    """Barra negra con el rótulo calado (piezas: SVG en negro)."""
    return (f'<mask id="{ident}" maskUnits="userSpaceOnUse">'
            f'<rect x="{f(x0)}" y="{f(y0)}" width="{f(x1 - x0)}" height="{f(y1 - y0)}" style="fill:#ffffff"/>'
            f'{"".join(piezas)}</mask>'
            f'<rect x="{f(x0)}" y="{f(y0)}" width="{f(x1 - x0)}" height="{f(y1 - y0)}" '
            f'mask="url(#{ident})" style="fill:{TINTA}" inkscape:label="{escape(etiqueta)}"/>')


def _titulo(x0, x1, base, alto, *palabras):
    """Las palabras de un título, cada una (texto, x0[, x1]) como en la foto, y el conjunto, centrado en la barra."""
    tinta = []
    for s, a, *b in palabras:
        izq, der = MG_BOLD.tinta(s, alto / MG_BOLD.cap)
        tinta += [a, b[0] if b else a + der - izq]
    dx = (x0 + x1) / 2 - (min(tinta) + max(tinta)) / 2
    return [texto(s, base, alto, 'bold', x0=a + dx, x1=b[0] + dx if b else None, relleno='#000000')
            for s, a, *b in palabras]


# Las barras FILTER n: todas de 54,4 × 6,0, en el eje de su mando de Frequency y a la misma altura sobre él (la media
# de la foto, donde se apartan hasta 1,1 px a la derecha y 0,8 de alto). El rótulo, medido en la 7 y la 8.
BARRA_FILTRO = (54.4, 6.0, 67.6)     # ancho, alto, del canto de arriba al centro del mando
BARRAS_ENV = [  # x0, y0, x1, y1, ENVELOPE, SHAPER, cifra (x0)
    (9.47, 341.0, 124.47, 346.9, (16.15, 65.56), (72.33, 109.98), 115.27),
    (9.47, 443.6, 124.76, 449.6, (16.15, 65.86), (72.62, 110.27), 115.27),
    (8.29, 546.4, 123.59, 552.3, (14.98, 64.98), (71.74, 109.39), 114.68),
]
BARRAS_RM = [  # x0, y0, x1, y1, RING, MODULATOR, cifra (x0)
    (8.24, 647.9, 108.53, 654.3, (12.27, 34.92), (39.62, 97.86), 101.98),
    (115.65, 648.4, 215.94, 654.8, (119.39, 141.45), (146.45, 204.68), 208.51),
    (223.06, 649.2, 323.94, 655.6, (226.3, 248.4), (253.0, 311.8), 315.33),
]


def barras():
    b = []
    ancho, alto, altura = BARRA_FILTRO
    for n, m in enumerate(FILTROS, start=1):
        cx, cy = CENTROS[m + '.frequency']
        x0, y0 = cx - ancho / 2, cy - altura
        b.append(barra(f'p1-mask-filtro{n}', x0, y0, x0 + ancho, y0 + alto, f'FILTER {n}', _titulo(
            x0, x0 + ancho, y0 + 5.2, 4.4, ('FILTER', x0 + 6.0, x0 + 38.35), (str(n), x0 + 43.3))))
    for n, (x0, y0, x1, y1, e, s, c) in enumerate(BARRAS_ENV, start=1):
        b.append(barra(f'p1-mask-env{n}', x0, y0, x1, y1, f'ENVELOPE SHAPER {n}', _titulo(
            x0, x1, y1 - 0.7, 4.4, ('ENVELOPE', *e), ('SHAPER', *s), (str(n), c))))
    for n, (x0, y0, x1, y1, r, m, c) in enumerate(BARRAS_RM, start=1):
        b.append(barra(f'p1-mask-rm{n}', x0, y0, x1, y1, f'RING MODULATOR {n}', _titulo(
            x0, x1, y1 - 0.8, 4.6, ('RING', *r), ('MODULATOR', *m), (str(n), c))))
    b.append(barra('p1-mask-reverb', 330.47, 649.8, 429.59, 655.9, 'REVERBERATION 1', _titulo(
        330.47, 429.59, 655.1, 4.4, ('REVERBERATION', 335.6, 411.8), ('1', 418.0))))
    # ECHO A.D.L. va 3,9 px a la derecha del centro en el aparato: más de lo que engaña la foto. Se deja.
    b.append(barra('p1-mask-eco', 482.12, 650.9, 576.82, 656.8, 'ECHO A.D.L.', [
        texto(s, 656.0, 4.6, 'bold', x0=a, x1=z, relleno='#000000')
        for s, a, z in (('ECHO', 494.39, 526.15), ('A.D.L.', 536.15, 572.33))]))
    return b


# ─── Rótulos ──────────────────────────────────────────────────────────────
# Rótulos de los mandos, palabra a palabra: (texto, x0, x1, base) con la tinta
# medida en la foto. Alto de mayúscula común.

ALTO = 3.9
G = 0.32          # la serigrafía es más gruesa que la Microgramma Medium (como en el 2 y el 4)
ROTULOS = [
    ('FREQUENCY', 26.35, 80.47, 81.3), ('RESPONSE', 30.26, 76.44, 167.35), ('LEVEL', 39.13, 66.19, 252.85),
    ('FREQUENCY', 119.94, 174.06, 82.15), ('RESPONSE', 123.81, 169.69, 167.55), ('LEVEL', 132.93, 160.28, 253.6),
    ('FREQUENCY', 213.74, 267.85, 81.8), ('RESPONSE', 217.31, 263.49, 167.55), ('LEVEL', 226.43, 253.78, 253.85),
    ('FREQUENCY', 306.85, 361.26, 81.8), ('RESPONSE', 310.72, 356.60, 168.05), ('LEVEL', 320.13, 347.19, 254.35),
    ('FREQUENCY', 400.35, 454.76, 82.3), ('RESPONSE', 404.22, 450.10, 168.75), ('LEVEL', 413.38, 440.15, 255.1),
    ('FREQUENCY', 494.06, 548.47, 82.85), ('RESPONSE', 497.68, 543.85, 168.75), ('LEVEL', 506.84, 533.90, 255.05),
    ('FREQUENCY', 586.26, 640.68, 83.9), ('RESPONSE', 590.43, 636.60, 169.5), ('LEVEL', 599.79, 626.85, 255.35),
    ('FREQUENCY', 680.01, 734.43, 84.9), ('RESPONSE', 684.18, 730.35, 170.55), ('LEVEL', 693.84, 720.60, 256.1),
    # Envolventes
    ('DELAY', 130.96, 159.49, 355.55), ('ATTACK', 222.81, 256.34, 356.0), ('DECAY', 318.12, 346.65, 356.5),
    ('SUSTAIN', 405.57, 446.16, 355.9), ('RELEASE', 497.60, 539.66, 357.0),
    ('ENVELOPE', 568.59, 620.94, 357.75), ('LEVEL', 628.00, 657.12, 357.75),
    ('SIGNAL', 674.85, 706.03, 358.35), ('LEVEL', 710.44, 736.62, 358.35),
    ('DELAY', 130.50, 159.03, 458.35), ('ATTACK', 221.76, 255.59, 458.25), ('DECAY', 318.50, 347.03, 458.25),
    ('SUSTAIN', 405.32, 446.21, 458.8), ('RELEASE', 497.99, 540.04, 459.5),
    ('ENVELOPE', 568.63, 621.28, 459.75), ('LEVEL', 628.04, 657.16, 459.75),
    ('SIGNAL', 674.65, 705.82, 460.6), ('LEVEL', 710.24, 736.41, 460.6),
    ('DELAY', 130.25, 158.49, 561.1), ('ATTACK', 221.31, 254.84, 561.8), ('DECAY', 317.46, 345.99, 562.05),
    ('SUSTAIN', 405.32, 446.50, 562.25), ('RELEASE', 497.94, 540.00, 563.25),
    ('ENVELOPE', 569.22, 619.22, 563.75), ('LEVEL', 628.04, 657.16, 563.75),
    ('SIGNAL', 674.40, 705.57, 564.1), ('LEVEL', 709.99, 736.16, 564.1),
    # Fila de abajo
    ('LEVEL', 46.13, 73.19, 664.3), ('LEVEL', 152.34, 179.40, 664.25), ('LEVEL', 260.59, 287.35, 665.25),
    ('MIX', 358.13, 374.60, 665.25), ('LEVEL', 422.01, 448.78, 665.25),
    ('DELAY', 497.79, 528.09, 665.0), ('MIX', 571.93, 588.10, 665.7), ('FEEDBACK', 624.03, 673.44, 665.5),
    ('LEVEL', 703.26, 729.74, 665.5),
]

# Subtítulo de cada filtro, en tres trozos (x0, x1) relativos al centro del
# mando de Frequency, y su base (relativa también).
SUB_PASO_BAJO = [('LOW', -40.29, -29.12), ('PASS', -26.18, -12.65), ('/RESONATOR/OSC.', -10.88, 37.65)]
SUB_PASO_ALTO = [('HIGH', -40.88, -28.82), ('PASS', -25.88, -12.35), ('/RESONATOR/OSC.', -10.59, 38.82)]
SUB_BASE, SUB_ALTO = -53.55, 2.6
# Bajo el mando de Response: Low pass / High pass a la izquierda y Osc. a la
# derecha (relativos al centro del mando)
LP_PASO_BAJO = ('Low pass', -39.8, -17.7)
LP_PASO_ALTO = ('High pass', -40.5, -18.4)
OSC = ('Osc.', 17.7, 27.8)
LP_BASE, LP_ALTO = 30.8, 2.5


# De la línea de base de un rótulo al centro de su mando (la mediana de los 54 de la foto)
ALTURA = 40.95


def centrados(rotulos):
    """Cada renglón (una o varias palabras), centrado en el eje de su mando y a la misma altura sobre él; los que
    dicen lo mismo, con el mismo ancho. Lo que en la foto se aparta uno de otro (hasta 1,3 px a lo ancho y 1,2 de
    alto) es de la toma, como en los ▼: ver sin_derivas(). Salen en el orden de la tabla."""
    renglones = {}
    for i, r in enumerate(rotulos):
        cerca = [m for m, (x, y) in CENTROS.items() if 38 < y - r[3] < 44]
        mando = min(cerca, key=lambda m: abs(CENTROS[m][0] - (r[1] + r[2]) / 2))
        renglones.setdefault(mando, []).append((i, r))
    # Los iguales: el mismo texto y en el mismo tipo de módulo (el DELAY del eco es más ancho que los otros)
    iguales = {}
    for m, palabras in renglones.items():
        clave = ('filtro' if m[:3] in ('flp', 'fhp') else m.split('.')[0].rstrip('0123456789'), ' '.join(r[0] for _, r in palabras))
        iguales.setdefault(clave, []).append((m, palabras))
    salen = {}
    for grupo in iguales.values():
        ini = [min(r[1] for _, r in ps) for _, ps in grupo]
        n = len(grupo)
        # Cada palabra, donde cae de media contando desde el principio de su renglón
        medias = [(sum(ps[k][1][1] - a for (_, ps), a in zip(grupo, ini)) / n,
                   sum(ps[k][1][2] - a for (_, ps), a in zip(grupo, ini)) / n) for k in range(len(grupo[0][1]))]
        ancho = medias[-1][1]
        for m, ps in grupo:
            x, y = CENTROS[m]
            for (i, r), (a, b) in zip(ps, medias):
                salen[i] = (r[0], x - ancho / 2 + a, x - ancho / 2 + b, y - ALTURA)
    return [salen[i] for i in range(len(rotulos))]


def rotulos():
    # ENVELOPE LEVEL y el DELAY y el FEEDBACK del eco son más finos en la foto
    # que el resto: sin engordar.
    r = []
    for i, (s, x0, x1, base) in enumerate(centrados(ROTULOS)):
        fino = (s in ('ENVELOPE', 'FEEDBACK') or (s == 'LEVEL' and ROTULOS[i - 1][0] == 'ENVELOPE')
                or (s == 'DELAY' and x0 > 400))
        r.append(texto(s, base, ALTO, 'medium', x0=x0, x1=x1, grueso=0 if fino else G))
    return r


def rotulos_filtros():
    r = []
    for m in FILTROS:
        bajo = m.startswith('flp')
        cx, cy = CENTROS[m + '.frequency']
        sub = SUB_PASO_BAJO if bajo else SUB_PASO_ALTO
        cx -= (sub[0][1] + sub[-1][2]) / 2      # el renglón entero, en el eje del mando
        for s, a, b in sub:
            r.append(texto(s, cy + SUB_BASE, SUB_ALTO, 'medium', x0=cx + a, x1=cx + b))
        cx, cy = CENTROS[m + '.response']
        for s, a, b in ((LP_PASO_BAJO if bajo else LP_PASO_ALTO), OSC):
            r.append(texto(s, cy + LP_BASE, LP_ALTO, 'medium', x0=cx + a, x1=cx + b, minus=False))
    return r


# ─── Adornos de los mandos ────────────────────────────────────────────────

def flecha_grabada(cola, control, vertice, ang, largo, ancho, muesca, grosor=0.55):
    """Flecha grabada: tallo curvo (Bézier cuadrática cola → control → fondo
    de la muesca) y punta cóncava con las barbas separadas del tallo (la
    misma pieza que en el panel 4; ver generar_panel4.py). ang, en grados, es
    el eje de la punta; ancho, la distancia de cada barba al eje."""
    a = math.radians(ang)
    ux, uy = math.cos(a), math.sin(a)
    nx, ny = -uy, ux
    vx, vy = vertice
    bx, by = vx - ux * largo, vy - uy * largo
    b1 = (bx + nx * ancho[0], by + ny * ancho[0])
    b2 = (bx - nx * ancho[1], by - ny * ancho[1])
    q = (vx - ux * largo * (1 - muesca), vy - uy * largo * (1 - muesca))
    fin = (q[0] + (vx - q[0]) * 0.3, q[1] + (vy - q[1]) * 0.3)
    return (f'<path d="M {f(cola[0])},{f(cola[1])} Q {f(control[0])},{f(control[1])} '
            f'{f(fin[0])},{f(fin[1])}" style="fill:none;stroke:{TINTA};stroke-width:{f(grosor)}"/>'
            f'<path d="M {f(vx)},{f(vy)} L {f(b1[0])},{f(b1[1])} L {f(q[0])},{f(q[1])} '
            f'L {f(b2[0])},{f(b2[1])} Z" style="fill:{TINTA}"/>')


# Cada mando, con el desplazamiento (dx, dy) de su serigrafía respecto al
# dibujo común, medido por correlación en la foto (±0,25 px).
# Con flechas: (mando, ▼, flecha izquierda, flecha derecha).
AJUSTE_FLECHAS = [
    ('flp1.frequency', (0.0, -0.15), (-0.05, -0.1), (0.05, 0.0)),
    ('flp2.frequency', (0.35, 0.25), (0.4, 0.45), (0.55, 0.1)),
    ('flp3.frequency', (0.8, -0.25), (0.3, -0.35), (0.8, -0.15)),
    ('flp4.frequency', (0.05, -0.2), (-0.2, -0.15), (0.25, 0.15)),
    ('fhp1.frequency', (0.0, -0.1), (0.35, 0.35), (-0.2, 0.7)),     # ▼ gastado: el de sus vecinos
    ('fhp2.frequency', (-0.1, -0.1), (-0.15, 0.35), (-0.55, 0.7)),
    ('fhp3.frequency', (-0.2, -0.1), (0.05, 0.15), (-0.65, 0.9)),
    ('fhp4.frequency', (-0.15, -0.05), (0.2, 0.1), (-0.65, 0.7)),
    ('flp1.response', (0.15, -0.1), (-0.25, -0.5), (0.25, -0.2)),
    ('flp2.response', (0.35, -0.1), (0.0, -0.4), (0.8, -0.15)),
    ('flp3.response', (0.4, -0.3), (-0.2, -0.6), (0.9, 0.2)),
    ('flp4.response', (0.05, -0.35), (-0.4, -0.55), (0.4, 0.3)),
    ('fhp1.response', (0.0, -0.2), (-0.2, -0.5), (-0.4, 0.35)),
    ('fhp2.response', (0.0, -0.1), (-0.5, -0.4), (-0.25, 0.1)),
    ('fhp3.response', (-0.1, -0.25), (-0.3, -0.95), (-0.2, -0.15)),
    ('fhp4.response', (0.0, -0.05), (-0.05, -1.0), (-0.35, 0.15)),
    ('envelopeShaper1.delay', (0.05, 0.1), (0.0, 0.05), (0.55, 1.0)),
    ('envelopeShaper1.attack', (-0.15, -0.05), (-0.3, -0.55), (0.7, -0.05)),
    ('envelopeShaper1.decay', (-0.2, -0.1), (0.35, -0.65), (-0.3, -0.05)),
    ('envelopeShaper1.sustain', (0.1, 0.05), (1.0, -0.65), (-0.05, -0.05)),
    ('envelopeShaper1.release', (-0.25, -0.1), (0.45, -0.4), (-0.05, -0.15)),
    ('envelopeShaper1.envelopeLevel', (0.1, -0.1), (0.5, -0.3), (0.05, 0.2)),
    ('envelopeShaper2.delay', (0.1, 0.15), (-0.05, -0.2), (0.3, 0.55)),
    ('envelopeShaper2.attack', (-0.2, -0.1), (0.05, -0.1), (0.0, 0.25)),
    ('envelopeShaper2.decay', (-0.1, 0.0), (-0.4, -0.1), (0.15, 0.45)),
    ('envelopeShaper2.sustain', (-0.1, 0.2), (0.25, 0.25), (-0.55, 0.4)),
    ('envelopeShaper2.release', (-0.05, -0.15), (0.85, -0.2), (0.4, 0.2)),
    ('envelopeShaper2.envelopeLevel', (0.1, 0.15), (0.65, 0.1), (-0.1, 0.45)),
    ('envelopeShaper3.delay', (-0.05, 0.45), (1.1, 0.5), (0.2, 0.85)),
    ('envelopeShaper3.attack', (-0.2, 0.15), (-0.4, -0.2), (0.2, 0.75)),
    ('envelopeShaper3.decay', (0.0, 0.2), (-0.55, 0.75), (0.2, 1.1)),
    ('envelopeShaper3.sustain', (-0.2, 0.2), (0.05, 0.3), (-0.3, 0.7)),
    ('envelopeShaper3.release', (-0.1, -0.1), (0.55, 0.15), (0.3, -0.15)),
    ('envelopeShaper3.envelopeLevel', (-0.1, 0.2), (0.3, -0.05), (-0.45, 0.15)),
    ('reverb.mix', (-0.25, 0.25), (-0.5, 0.45), (-0.5, 0.8)),
    ('echo.mix', (-0.15, -0.15), (-0.35, 0.1), (-0.75, 0.15)),
]
# Solo el ▼ (medidos contra su propia plantilla; el +0,14/+0,29 la lleva a la
# del grupo de las flechas, que es la del dibujo común).
AJUSTE_TRIANGULO = [
    ('flp1.level', (-0.05, -0.1)), ('flp2.level', (0.15, -0.15)), ('flp3.level', (0.2, -0.25)),
    ('flp4.level', (-0.05, -0.1)), ('fhp1.level', (-0.15, -0.3)), ('fhp2.level', (-0.2, -0.35)),
    ('fhp3.level', (-0.4, -0.2)), ('fhp4.level', (-0.25, -0.15)),
    ('envelopeShaper1.signalLevel', (-0.2, -0.3)), ('envelopeShaper2.signalLevel', (-0.1, -0.05)),
    ('envelopeShaper3.signalLevel', (-0.1, 0.05)),
    ('ringModulator1.level', (-0.15, -0.3)), ('ringModulator2.level', (-0.35, -0.6)),
    ('ringModulator3.level', (-0.25, -0.25)),
    ('reverb.level', (-0.2, -0.25)), ('echo.delay', (0.0, -0.2)), ('echo.feedback', (-0.25, -0.2)),
    ('echo.level', (-0.25, -0.25)),
]
DESFASE_TRIANGULO = (0.14, 0.29)


def adornos_defs():
    """Un dibujo de cada adorno, relativo al centro del mando (van en <defs>
    y se ponen con <use> en cada mando). Medidos ajustando un modelo,
    rasterizado y desenfocado como la foto, a la plantilla promediada de
    todos los mandos de su tipo."""
    d = []
    d.append(f'<g id="p1-tri">{triangulo(0, -38.83, -32.58, 7.1)}</g>')
    d.append('<g id="p1-flecha-izq">' + flecha_grabada(
        (-35.77, 11.97), (-33.68, 18.64), (-28.06, 25.4), 53.1, 3.72, (0.91, 0.76), 0.53) + '</g>')
    d.append('<g id="p1-flecha-der">' + flecha_grabada(
        (35.77, 11.97), (33.68, 18.64), (28.06, 25.4), 126.9, 3.72, (0.76, 0.91), 0.53) + '</g>')
    return d


def _usar(ident, cx, cy, ajuste, etiqueta):
    return (f'<use href="#{ident}" transform="translate({f(cx + ajuste[0])},{f(cy + ajuste[1])})" '
            f'inkscape:label="{escape(etiqueta)}"/>')


def adornos():
    a = []
    for k, tri, izq, der in sin_derivas(AJUSTE_FLECHAS, [(2, 3)]):
        cx, cy = CENTROS[k]
        a.append(_usar('p1-tri', cx, cy, tri, k + ' ▼'))
        a.append(_usar('p1-flecha-izq', cx, cy, izq, k + ' ↘'))
        a.append(_usar('p1-flecha-der', cx, cy, der, k + ' ↙'))
    for k, tri in sin_derivas(AJUSTE_TRIANGULO):
        cx, cy = CENTROS[k]
        a.append(_usar('p1-tri', cx, cy, (0, tri[1] + DESFASE_TRIANGULO[1]), k + ' ▼'))
    return a


# ─── Envolventes: selector de modo, GATE, símbolo, −/+ ────────────────────
# Relativos al centro del selector de modo (los rótulos) o del mando de
# Envelope Level (símbolo y signos), medidos en la envolvente 1.

def _cuadradito(x, y, lado=1.5):
    return rect(x - lado / 2, y - lado / 2, x + lado / 2, y + lado / 2, relleno=TEXTO)


def modo_defs():
    cx, cy = CENTROS['envelopeShaper1.mode']
    al = 2.3
    r = []
    for s, x0, x1, base in (('GATED', 44.0, 60.5, 361.5), ('FREE', 21.0, 33.5, 365.8),
                            ('RUN', 21.0, 29.5, 369.5), ('TRIGGERED', 72.9, 102.7, 369.5),
                            ('GATED', 10.4, 27.1, 377.7), ('F/R', 10.4, 20.5, 381.4),
                            ('HOLD', 84.4, 98.3, 381.4)):
        r.append(texto(s, base - cy, al, 'medium', x0=x0 - cx, x1=x1 - cx, grueso=0.3))
    for x, y in ((52.3, 364.15), (36.3, 368.4), (68.2, 368.4), (24.95, 380.25), (80.2, 380.4)):
        r.append(_cuadradito(x - cx, y - cy))
    # GATE, junto al pulsador
    r.append(texto('GATE', 435.2 - cy, 2.4, 'medium', x0=73.5 - cx, x1=84.7 - cx, grueso=0.3))
    return [f'<g id="p1-modo">{"".join(r)}</g>']


def envolvente_defs():
    cx, cy = CENTROS['envelopeShaper1.envelopeLevel']
    pts = lambda *p: ' '.join(f'{f(x - cx)},{f(y - cy)}' for x, y in p)  # noqa: E731
    s = (f'<path d="M {pts((604.9, 350.2))} C {pts((606.6, 347.4), (609.6, 343.6), (611.7, 343.05))} '
         f'L {pts((612.45, 343.25))} L {pts((614.1, 346.2))} C {pts((615.3, 346.75), (617.0, 346.6), (618.1, 347.1))} '
         f'L {pts((620.3, 350.3))}" style="fill:none;stroke:{TINTA};stroke-width:0.55;'
         f'stroke-linejoin:round;stroke-linecap:round"/>')
    menos = rect(588.6 - cx, 428.85 - cy, 594.6 - cx, 429.55 - cy, relleno=TINTA)
    mas = (rect(632.4 - cx, 429.45 - cy, 638.0 - cx, 430.15 - cy, relleno=TINTA)
           + rect(634.85 - cx, 427.0 - cy, 635.55 - cx, 432.6 - cy, relleno=TINTA))
    return [f'<g id="p1-envolvente">{s}</g>', f'<g id="p1-env-signos">{menos}{mas}</g>']


def envolventes():
    e = []
    for n in ENVOLVENTES:
        cx, cy = CENTROS[n + '.mode']
        e.append(_usar('p1-modo', cx, cy, (0, 0), n + ': modos y GATE'))
        cx, cy = CENTROS[n + '.envelopeLevel']
        e.append(_usar('p1-envolvente', cx, cy, (0, 0), n + ': símbolo'))
        e.append(_usar('p1-env-signos', cx, cy, (0, 0), n + ': − +'))
    return e


# ─── Fila de abajo: DRY / REVERB / ECHO, y el − + del eco ─────────────────

def abajo():
    a = []
    for s, x0, x1 in (('DRY', 337.3, 348.0), ('REVERB', 383.0, 405.1), ('DRY', 551.6, 562.3), ('ECHO', 596.6, 611.6)):
        a.append(texto(s, 740.6, 2.3, 'medium', x0=x0, x1=x1, grueso=0.25))
    a.append(rect(491.2, 673.1, 495.6, 673.8, relleno=TINTA))
    a.append(rect(529.4, 673.9, 533.8, 674.6, relleno=TINTA) + rect(531.25, 672.05, 531.95, 676.45, relleno=TINTA))
    return a


def main():
    defs = adornos_defs() + modo_defs() + envolvente_defs()
    svg = documento(
        'p1', 'Panel 1 del Synthi 100 de Cuenca: filtros, envolventes, moduladores de anillo,\n'
        '     reverberación y eco.\n'
        '     Calcado de design/panels/Panel1/panel_1.jpg; generado por generar_panel1.py.', defs,
        [capa('p1-capa-placa', 'Placa de arriba', placa()),
         capa('p1-capa-marcos', 'Marcos y barras', marcos() + barras()),
         capa('p1-capa-rotulos', 'Rótulos', rotulos() + rotulos_filtros()),
         capa('p1-capa-adornos', 'Adornos de los mandos', adornos() + envolventes() + abajo())])
    # Sin esto Chrome separa las letras pequeñas algo más de lo que dicen las
    # métricas de la fuente, y los rótulos, colocados por su tinta medida en
    # la foto, se descuadran (ver el panel 4).
    svg = svg.replace('viewBox="0 0 760 760"', 'viewBox="0 0 760 760" text-rendering="geometricPrecision"', 1)
    with open(SALIDA, 'w', encoding='utf-8') as fh:
        fh.write(svg)
    print('escrito', os.path.relpath(SALIDA), len(svg), 'bytes')


if __name__ == '__main__':
    main()
