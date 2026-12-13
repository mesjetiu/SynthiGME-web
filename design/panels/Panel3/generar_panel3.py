#!/usr/bin/env python3
# ═══════════════════════════════════════════════════════════════════════════
# Panel 3 vectorial: genera panel3_source.svg calcando la foto (panel_3.jpg)
# ═══════════════════════════════════════════════════════════════════════════
#
# Todas las medidas están en px del panel (760×760, el mismo encuadre que la
# foto y que los mandos de la web) y salen de medir la foto; el cómo, en
# module_research/panel3/fondo_vectorial.md.
#
#   python3 design/panels/Panel3/generar_panel3.py     (necesita fontTools)
#   npm run optimize:svg -- design/panels/Panel3/panel3_source.svg src/assets/panels/panel3_bg.svg
#   (las piezas comunes, en design/panels/piezas_svg.py)
#
# Sustituye al SVG hecho a mano en Inkscape (design/panels/Panel3/panel_3.svg,
# que se queda como referencia). El SVG que sale es el fuente: se puede abrir
# y retocar en Inkscape (capas; el dibujo de un oscilador y los adornos de
# cada mando de abajo, en <defs>, puestos con <use>). Si se retoca a mano,
# este script deja de ser la referencia y no hay que volver a ejecutarlo encima.
#
# Normalizado «como los planos del constructor» (Carlos, 9-dic; ver
# module_research/repaso_paneles_2026-12.md): la foto tiene perspectiva y
# está rectificada a mano, así que sus derivas de ~1 px no se calcan.
#   - Los 12 osciladores llevan el MISMO dibujo: la plantilla de los 12
#     (media alineada), medida, puesta en el mando 1 de cada oscilador más
#     un desplazamiento común (la media de los 12).
#   - La fila de abajo, igual: un ▼, un quesito y un rótulo por mando, a la
#     misma altura en toda la fila (en la foto la fila sube 1 px hacia la
#     derecha) y centrados en su mando.
#   - Los marcos, rectos (en la foto la junta del centro se tuerce 1,6 px).
#
# Qué va en el fondo: lo serigrafiado en la chapa (marcos, barras de título,
# rótulos, ▼, símbolos, flechas y los «quesitos»: el sector negro de la escala
# que se ve a través de la falda transparente de cada mando). Los mandos, el
# conmutador HI/LO y el vernier los pinta la web.
#
# Tipos de letra: Microgramma D Extended (la web la carga, va como <text>).
#
# A la placa real (module_research/mueble/pupitre-foto.md, «Paneles 3 y 4,
# línea a línea»): la foto recortada dejaba poco margen arriba (19 px, en el
# real 36) y estiraba lo impreso un 1,8 % en vertical. Se sigue dibujando en
# lo medido y cada capa lleva la transformación a la placa real,
# y' = Y0 + KY·y (la misma que P3 en src/assets/js/utils/panelPlaca.js, para
# los mandos de la web; lo comprueba tests/ui/panel3Background.test.js).

import math
import os
import sys

AQUI = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, os.path.join(AQUI, '..'))
from piezas_svg import (TINTA, TEXTO, f, escape, texto, rect, linea,  # noqa: E402
                        polilinea, triangulo, capa, documento, barra_titulo,
                        flecha_grabada, MG_BOLD, MG_MEDIUM)

FUENTE = {'bold': MG_BOLD, 'medium': MG_MEDIUM}

SALIDA = os.path.join(AQUI, 'panel3_source.svg')

# Del panel dibujado (lo medido) a la placa real: y' = Y0 + KY·y.
KY, Y0 = 0.982, 17.24
A_PLACA = f'matrix(1 0 0 {KY} 0 {Y0})'

# Grueso de los rótulos (ver «Gruesos de letra» en module_research/panel3/).
PESO = 'medium'
GRUESO = 0.34


# ─── Centros de los mandos de la web ──────────────────────────────────────
# Los del blueprint (panel3.blueprint.js) tal como los coloca la web
# (tests/visual/baseline/panel-3.geom.json): mando 1 de cada oscilador y los
# nueve de abajo.

OSC_PASO_Y = 103.3
OSC_K1 = {}
for _n in range(12):
    OSC_K1[_n + 1] = (32.02 + (375 if _n >= 6 else 0), 93.0 + OSC_PASO_Y * (_n % 6))
FILA_Y = 699.6
FILA = {'n1.colour': 52.75, 'n1.level': 132.75, 'n2.colour': 222.25, 'n2.level': 302.25,
        'r.mean': 394.72, 'r.variance': 472.61, 'r.v1': 550.5, 'r.v2': 628.39, 'r.key': 706.28}


# ─── Un oscilador ─────────────────────────────────────────────────────────
# Coordenadas relativas al centro del mando 1 (Pulse level) de la web, en el
# encuadre de la plantilla (la del oscilador 1). Cada oscilador se pone en su
# mando 1 más el desplazamiento común: la media de los 12 respecto al 1.

OSC_DESPL = (0.55, -0.05)

# Columnas de los seis mandos según la serigrafía (▼ ajustados y ajuste lineal:
# paso 54,117; los mandos de la web van a 54,296).
COL = [-1.01 + 54.117 * k for k in range(6)]

# ▼ (media de los seis ajustados)
TRI_OSC = (-26.84, -21.83, 5.83)          # arriba, punta, ancho
# Quesito: sector del centro del mando real (1,94 por debajo del de la web)
QUESO_OSC = (1.94, 22.6, 36.2)            # centro y, radio, semiángulo (°)

LETRA_FILA1 = (-29.31, 3.96)              # base y altura de mayúscula (LEVEL…)
LETRA_FILA2 = (-37.27, 2.8)               # PULSE, SINE, TRIANGLE, SAWTOOTH


def quesito(cx, cy, r, semi, relleno=TEXTO):
    """Sector de la escala que asoma bajo el mando, con la punta en su centro."""
    a = math.radians(semi)
    xa, ya = cx - r * math.sin(a), cy - r * math.cos(a)
    xb = cx + r * math.sin(a)
    return (f'<path d="M {f(cx)},{f(cy)} L {f(xa)},{f(ya)} A {f(r)},{f(r)} 0 0 1 {f(xb)},{f(ya)} Z" '
            f'style="fill:{relleno}"/>')


def rotulo(s, base, alto, x0=None, x1=None, ancho=None, **kw):
    """Rótulo de la chapa, colocado por la tinta medida en la foto. El trazo
    que lo engorda saca la tinta GRUESO/2 por cada lado: se descuenta."""
    g = GRUESO / 2
    return texto(s, base - g, alto - GRUESO, PESO, grueso=GRUESO,
                 x0=None if x0 is None else x0 + g, x1=None if x1 is None else x1 - g,
                 ancho=None if ancho is None else ancho - GRUESO, **kw)


def oscilador_defs():
    """El dibujo común de los 12 osciladores (sin la barra de título, que
    lleva el número de cada uno)."""
    o = []
    arriba, punta_y, ancho = TRI_OSC
    cy, r, semi = QUESO_OSC
    for x in COL:
        o.append(quesito(x, cy, r, semi))
        o.append(triangulo(x, arriba, punta_y, ancho, relleno=TEXTO))
    # Rótulos de los mandos (tinta medida en la plantilla)
    base, alto = LETRA_FILA1
    o.append(rotulo('LEVEL', base, alto, cx=COL[0], ancho=29.0))
    o.append(rotulo('SHAPE', base, alto, x0=37.6, x1=68.0))
    o.append(rotulo('LEVEL', base, alto, cx=COL[2], ancho=29.0))
    o.append(rotulo('SYMMETRY', base, alto, x0=134.3, x1=181.1))
    o.append(rotulo('LEVEL', base, alto, cx=COL[4], ancho=29.0))
    o.append(rotulo('LEVEL', base, alto, cx=COL[5], ancho=29.0))
    base, alto = LETRA_FILA2
    o.append(rotulo('PULSE', base, alto, x0=15.48, x1=36.28))
    o.append(rotulo('SINE', base, alto, x0=126.98, x1=141.28))
    o.append(rotulo('TRIANGLE', base, alto, x0=199.2, x1=231.9))
    o.append(rotulo('SAWTOOTH', base, alto, x0=249.7, x1=289.4))
    # Corchetes de PULSE y SINE: la pata baja sobre el ▼ de cada mando
    y, fin, g = -38.46, -35.88, 0.66
    for col, interior in ((COL[0], 11.91), (COL[1], 40.19), (COL[2], 123.18), (COL[3], 145.19)):
        o.append(polilinea([(interior, y), (col, y), (col, fin)], g, TEXTO))
    # Símbolos de pulso a los lados de SHAPE: palos horizontales de 1,40 y
    # verticales de 0,56
    H0, H1, B0, B1, V = -24.44, -23.04, -19.65, -18.25, 0.56
    for x0, x1, x2, ya, yb in ((27.40, 30.28, 37.65, -21.18, -21.52),     # ┌┐ estrecho arriba
                               (68.71, 76.59, 78.95, -21.03, -21.54)):    # ┌──┐ ancho arriba
        o.append(f'<path d="M {f(x0)},{f(ya)} L {f(x0)},{f(H0)} L {f(x1)},{f(H0)} L {f(x1)},{f(B0)} '
                 f'L {f(x2)},{f(B0)} L {f(x2)},{f(yb)} L {f(x2 - V)},{f(yb)} L {f(x2 - V)},{f(B1)} '
                 f'L {f(x1 - V)},{f(B1)} L {f(x1 - V)},{f(H1)} L {f(x0 + V)},{f(H1)} L {f(x0 + V)},{f(ya)} Z" '
                 f'style="fill:{TINTA}"/>')
    # Símbolos de simetría a los lados de SYMMETRY: dos medias elipses
    rx, ry, g = 3.0, 2.55, 0.68
    for c1, c2, cy_s, abajo in ((137.77, 144.27, -22.58, True), (178.56, 185.04, -20.63, False)):
        barrido = 0 if abajo else 1
        d = ' '.join(f'M {f(c - rx)},{f(cy_s)} A {f(rx)},{f(ry)} 0 0 {barrido} {f(c + rx)},{f(cy_s)}'
                     for c in (c1, c2))
        o.append(f'<path d="{d}" style="fill:none;stroke:{TINTA};stroke-width:{f(g)};stroke-linecap:round"/>')
    # RANGE, HI, LO (el conmutador lo pinta la web)
    o.append(rotulo('RANGE', -55.55, 3.95, x0=34.5, x1=67.0))
    o.append(rotulo('HI', -65.73, 2.6, x0=93.08, x1=99.78))
    o.append(rotulo('LO', -46.75, 2.72, x0=93.16, x1=101.07))
    # FREQUENCY, − + y la flecha doble curva (dos flechas grabadas desde lo
    # alto del arco; ajustadas a la plantilla y hechas simétricas). La
    # comprobación por correlación con la foto, oscilador a oscilador, las
    # dejó corridas de media (−0,25; +0,25) el rótulo y (−0,45; +0,23) los
    # signos y la flecha: corregido aquí.
    o.append(rotulo('FREQUENCY', -62.08, 3.9, x0=286.35, x1=342.55))
    mx, my = -0.45, 0.23
    o.append(rect(295.95 + mx - 2.3, -51.13 + my - 0.395, 295.95 + mx + 2.3, -51.13 + my + 0.395, relleno=TEXTO))
    o.append(rect(334.35 + mx - 2.315, -51.13 + my - 0.46, 334.35 + mx + 2.315, -51.13 + my + 0.46, relleno=TEXTO))
    o.append(rect(334.35 + mx - 0.46, -51.13 + my - 2.315, 334.35 + mx + 0.46, -51.13 + my + 2.315, relleno=TEXTO))
    eje, alto_cola, alto_ctl, semi_fl, alto_v = 315.02 + mx, -53.9 + my, -53.8 + my, 11.39, -51.4 + my
    o.append(flecha_grabada((eje, alto_cola), (eje - 6.07, alto_ctl), (eje - semi_fl, alto_v),
                            161.5, 4.53, (1.06, 0.88), 0.24, 0.38))
    o.append(flecha_grabada((eje, alto_cola), (eje + 6.07, alto_ctl), (eje + semi_fl, alto_v),
                            18.5, 4.53, (0.88, 1.06), 0.24, 0.38))
    return '<g id="p3-oscilador">' + ''.join(o) + '</g>'


# Barra OSCILLATOR n: tinta de la barra y de OSCILLATOR en la plantilla; el
# número, en cada oscilador (empieza en 222,68 si es de una cifra y en 221,77
# si es de dos; las de dos, con su anchura medida).
BARRA_OSC = (151.35, -66.07, 236.76, -59.2)
CIFRAS_DOS = {10: 10.1, 11: 8.4, 12: 9.8}


def barra_oscilador(n):
    x, y = OSC_K1[n]
    dx, dy = x + OSC_DESPL[0], y + OSC_DESPL[1]
    x0, y0, x1, y1 = BARRA_OSC
    base, alto = -60.28 + dy, 4.85
    palabras = [('OSCILLATOR', 158.3 + dx, 218.2 + dx)]   # +0,8 tras la correlación con la foto
    if n < 10:
        palabras.append((str(n), 222.68 + dx, None))
    else:
        palabras.append((str(n), 221.77 + dx, 221.77 + CIFRAS_DOS[n] + dx))
    t = ''.join(texto(p, base, alto, 'bold', x0=a, x1=b, relleno='#000000') for p, a, b in palabras)
    ident = f'p3-mascara-osc{n}'
    return (f'<mask id="{ident}" maskUnits="userSpaceOnUse">'
            f'<rect x="{f(x0 + dx)}" y="{f(y0 + dy)}" width="{f(x1 - x0)}" height="{f(y1 - y0)}" style="fill:#ffffff"/>'
            f'{t}</mask>'
            f'<rect x="{f(x0 + dx)}" y="{f(y0 + dy)}" width="{f(x1 - x0)}" height="{f(y1 - y0)}" '
            f'mask="url(#{ident})" style="fill:{TINTA}" inkscape:label="OSCILLATOR {n}"/>')


def osciladores():
    o = []
    for n in range(1, 13):
        x, y = OSC_K1[n]
        o.append(f'<use href="#p3-oscilador" transform="translate({f(x + OSC_DESPL[0])},{f(y + OSC_DESPL[1])})" '
                 f'inkscape:label="oscilador {n}"/>')
        o.append(barra_oscilador(n))
    return o


# ─── Fila de abajo: Noise Generators y Random Control Voltage ─────────────
# Relativo al centro de cada mando de la web. ▼ y quesito: plantilla de los
# nueve, puesta a la altura media de la fila (en la foto sube 1 px hacia la
# derecha). Los rótulos, todos a la misma altura y apartados de su ▼ lo
# medido para cada rótulo (COLOUR va +0,5 en los dos generadores de ruido:
# es del diseño); VOLTAGE 1 y 2, la media de los dos.

FILA_DX = -0.08                           # serigrafía media de la fila respecto a los mandos
TRI_FILA = (-40.16, -33.70, 7.21)
QUESO_FILA = (-1.33, 30.56, 38.4)         # el centro del mando real, 1,33 por encima
LETRA_FILA = (-42.42, 3.93)
ROTULOS = {   # rótulo, anchura de tinta, centro respecto al ▼
    'n1.colour': ('COLOUR', 36.8, 0.55), 'n1.level': ('LEVEL', 27.5, 0.12),
    'n2.colour': ('COLOUR', 36.8, 0.55), 'n2.level': ('LEVEL', 27.5, 0.12),
    'r.mean': ('MEAN', 26.6, -0.05), 'r.variance': ('VARIANCE', 44.7, 1.7),
    'r.v1': ('VOLTAGE 1', None, 0.27), 'r.v2': ('VOLTAGE 2', None, 0.27), 'r.key': ('KEY', 17.4, -0.5)}
VOLTAGE = (38.55, 3.65)                   # anchura de VOLTAGE y hueco hasta la cifra

# Flechas curvas a los lados (ajustadas a la plantilla de las cinco de la
# izquierda y las cuatro de la derecha, y hechas simétricas): vértice, y la
# cola y el control relativos a él (los de la izquierda; la derecha, en espejo).
FL_COLA, FL_CTL = (-8.25, -13.75), (-5.98, -7.2)
FL_PUNTA = dict(largo=3.94, muesca=0.31, ancho=(1.17, 1.29), grosor=0.55)   # ancho: (fuera, dentro)
# Vértices medidos: en los ruidos son simétricos; en el Random, la de la
# derecha va más alta (en MEAN y en VARIANCE por igual).
FL_RUIDO = ((-27.65, 26.19), (27.65, 26.19))
FL_RANDOM = ((-26.97, 25.63), (27.91, 24.48))
# Low / High (minúsculas) y − / + (signos de los bipolares)
LH = dict(base=30.6, alto=1.6, low_x0=-27.65, high_x1=27.65)
SIGNOS = dict(y=30.5, menos_x=-20.84, menos_largo=5.85, mas_x=22.3, mas_largo=4.6, grosor=1.0)


def fila_defs():
    d = []
    arriba, punta_y, ancho = TRI_FILA
    cy, r, semi = QUESO_FILA
    d.append(f'<g id="p3-tri-fila">{triangulo(FILA_DX, arriba, punta_y, ancho, relleno=TEXTO)}</g>')
    d.append(f'<g id="p3-quesito-fila">{quesito(FILA_DX, cy, r, semi)}</g>')
    base, alto = LETRA_FILA
    hechos = set()
    for clave, (s, ancho_r, dx) in ROTULOS.items():
        ident = f'p3-rotulo-{clave.split(".")[1]}'
        if ident in hechos:
            continue
        hechos.add(ident)
        if s.startswith('VOLTAGE'):
            cifra = s[-1]
            fu = FUENTE[PESO]
            a, b = fu.tinta(cifra, alto / fu.cap)
            total = VOLTAGE[0] + VOLTAGE[1] + (b - a)
            x0 = FILA_DX + dx - total / 2
            t = (rotulo('VOLTAGE', base, alto, x0=x0, x1=x0 + VOLTAGE[0])
                 + rotulo(cifra, base, alto, x0=x0 + VOLTAGE[0] + VOLTAGE[1]))
        else:
            t = rotulo(s, base, alto, cx=FILA_DX + dx, ancho=ancho_r)
        d.append(f'<g id="{ident}">{t}</g>')
    # Flechas: un dibujo por módulo y lado
    for nombre, ((xi, yi), (xd, yd)) in (('ruido', FL_RUIDO), ('random', FL_RANDOM)):
        fuera, dentro = FL_PUNTA['ancho']
        d.append(f'<g id="p3-flecha-{nombre}-izq">' + flecha_grabada(
            (xi + FL_COLA[0], yi + FL_COLA[1]), (xi + FL_CTL[0], yi + FL_CTL[1]), (xi, yi), 49.9,
            FL_PUNTA['largo'], (fuera, dentro), FL_PUNTA['muesca'], FL_PUNTA['grosor']) + '</g>')
        d.append(f'<g id="p3-flecha-{nombre}-der">' + flecha_grabada(
            (xd - FL_COLA[0], yd + FL_COLA[1]), (xd - FL_CTL[0], yd + FL_CTL[1]), (xd, yd), 130.1,
            FL_PUNTA['largo'], (dentro, fuera), FL_PUNTA['muesca'], FL_PUNTA['grosor']) + '</g>')
    # Low y High (Microgramma Bold minúscula; alto = altura de la x)
    d.append('<g id="p3-low">' + texto('Low', LH['base'], LH['alto'], 'bold', x0=LH['low_x0'],
                                       minus=True) + '</g>')
    d.append('<g id="p3-high">' + texto('High', LH['base'], LH['alto'], 'bold', x1=LH['high_x1'],
                                        minus=True) + '</g>')
    s = SIGNOS
    g2 = s['grosor'] / 2
    d.append('<g id="p3-menos">' + rect(s['menos_x'] - s['menos_largo'] / 2, s['y'] - g2,
                                        s['menos_x'] + s['menos_largo'] / 2, s['y'] + g2, relleno=TEXTO) + '</g>')
    m = s['mas_largo'] / 2
    d.append('<g id="p3-mas">' + rect(s['mas_x'] - m, s['y'] - g2, s['mas_x'] + m, s['y'] + g2, relleno=TEXTO)
             + rect(s['mas_x'] - g2, s['y'] - m, s['mas_x'] + g2, s['y'] + m, relleno=TEXTO) + '</g>')
    return d


def _usar(ident, clave, etiqueta):
    return (f'<use href="#{ident}" transform="translate({f(FILA[clave])},{f(FILA_Y)})" '
            f'inkscape:label="{escape(etiqueta)}"/>')


# Qué lleva cada mando de abajo, además de ▼, quesito y rótulo
EXTRAS = {
    'n1.colour': ['p3-flecha-ruido-izq', 'p3-flecha-ruido-der', 'p3-low', 'p3-high'],
    'n2.colour': ['p3-flecha-ruido-izq', 'p3-flecha-ruido-der', 'p3-low', 'p3-high'],
    'r.mean': ['p3-flecha-random-izq', 'p3-flecha-random-der', 'p3-menos', 'p3-mas'],
    'r.variance': ['p3-flecha-random-izq', 'p3-flecha-random-der', 'p3-menos', 'p3-mas'],
    # KEY: en la foto el «+» no se ve (lo tapa el mando o no está); la flecha
    # de la derecha asoma bajo él.
    'r.key': ['p3-flecha-random-izq', 'p3-flecha-random-der', 'p3-menos'],
}


def fila():
    o = []
    for clave in FILA:
        o.append(_usar('p3-quesito-fila', clave, f'{clave} quesito'))
        o.append(_usar('p3-tri-fila', clave, f'{clave} ▼'))
        o.append(_usar(f'p3-rotulo-{clave.split(".")[1]}', clave, f'{clave} rótulo'))
        for e in EXTRAS.get(clave, []):
            o.append(_usar(e, clave, f'{clave} {e[3:]}'))
    return o


# Barras de título de abajo (tinta medida; a la altura media de las tres, que
# en la foto suben 0,7 px hacia la derecha). El rótulo, palabra a palabra.
BARRA_Y = (642.14, 649.06)
BASE_BARRA, ALTO_BARRA = 649.06 - 1.08, 4.85


def barras_fila():
    b = []
    y0, y1 = BARRA_Y
    for n, caja_x in ((1, 5.0), (2, 174.5)):
        x0 = caja_x + 8.6
        b.append(barra_titulo(f'p3-mascara-ruido{n}', x0, y0, caja_x + 120.8, y1, f'NOISE GENERATOR {n}',
                              BASE_BARRA, ALTO_BARRA,
                              palabras=[('NOISE', x0 + 5.85, x0 + 34.9), ('GENERATOR', x0 + 40.0, x0 + 97.5)]))
        # la cifra, a su sitio (sin forzar su anchura)
        b[-1] = b[-1].replace('</mask>', texto(str(n), BASE_BARRA, ALTO_BARRA, 'bold', x0=x0 + 102.5,
                                               relleno='#000000') + '</mask>', 1)
    b.append(barra_titulo('p3-mascara-random', 352.6, y0, 563.0, y1, 'RANDOM CONTROL VOLTAGE GENERATOR',
                          BASE_BARRA, ALTO_BARRA,
                          palabras=[('RANDOM', 358.29, 400.59), ('CONTROL', 405.99, 450.39),
                                    ('VOLTAGE', 454.49, 496.29), ('GENERATOR', 501.49, 559.0)]))
    # Rótulos de la regleta de abajo: Microgramma Medium pequeña y muy espaciada
    for s, x0, x1 in (('TIME', 386.8, 397.9), ('BETWEEN', 406.9, 435.11), ('SELECTIONS', 443.21, 480.41),
                      ('OUTPUT', 604.3, 626.5), ('RANGE', 634.61, 654.11)):
        b.append(texto(s, 741.55, 2.45, 'medium', x0=x0, x1=x1))
    return b


# ─── Marcos ───────────────────────────────────────────────────────────────
# Juntas entre chapas: rayas de 1,2 px. Rectas, por su posición media en la
# foto; las horizontales de los osciladores, al paso de las cajas del
# blueprint (103,3) y 0,85 por debajo de su borde.
GROSOR_MARCO = 1.2
MARCO_X0, MARCO_X1 = 5.5, 754.0
FILAS_Y = [18.3 + 0.85 + OSC_PASO_Y * k for k in range(7)]
MARCO_Y1 = 746.0
X_CENTRO = 380.8
X_RUIDOS, X_RANDOM = 178.19, 344.19
Y_REGLETA, X_REGLETA = 734.85, 510.6


def marcos():
    g = GROSOR_MARCO
    m = []
    for y in FILAS_Y + [MARCO_Y1]:
        m.append(linea(MARCO_X0 - g / 2, y, MARCO_X1 + g / 2, y, g))
    for x in (MARCO_X0, MARCO_X1):
        m.append(linea(x, FILAS_Y[0], x, MARCO_Y1, g))
    m.append(linea(X_CENTRO, FILAS_Y[0], X_CENTRO, FILAS_Y[-1], g))
    for x in (X_RUIDOS, X_RANDOM):
        m.append(linea(x, FILAS_Y[-1], x, MARCO_Y1, g))
    m.append(linea(X_RANDOM, Y_REGLETA, MARCO_X1, Y_REGLETA, g))
    m.append(linea(X_REGLETA, Y_REGLETA, X_REGLETA, MARCO_Y1, g))
    return m


def main():
    defs = [oscilador_defs()] + fila_defs()
    svg = documento(
        'p3', 'Panel 3 del Synthi 100 de Cuenca: 12 osciladores, 2 generadores de ruido y el\n'
        '     generador de voltaje aleatorio. Calcado de design/panels/Panel3/panel_3.jpg;\n'
        '     generado por generar_panel3.py.', defs,
        [capa('p3-capa-marcos', 'Marcos', marcos()),
         capa('p3-capa-osciladores', 'Osciladores', osciladores()),
         capa('p3-capa-barras', 'Barras de abajo', barras_fila()),
         capa('p3-capa-fila', 'Ruido y Random CV', fila())])
    # cada capa, del panel dibujado (lo medido) a la placa real
    svg = svg.replace('inkscape:groupmode="layer" id="p3-capa-',
                      f'inkscape:groupmode="layer" transform="{A_PLACA}" id="p3-capa-')
    # Sin esto Chrome separa las letras pequeñas algo más de lo que dicen las
    # métricas de la fuente (ver el panel 4).
    svg = svg.replace('viewBox="0 0 760 760"', 'viewBox="0 0 760 760" text-rendering="geometricPrecision"', 1)
    with open(SALIDA, 'w', encoding='utf-8') as fh:
        fh.write(svg)
    print('escrito', os.path.relpath(SALIDA), len(svg), 'bytes')


if __name__ == '__main__':
    main()
