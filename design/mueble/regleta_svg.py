#!/usr/bin/env python3
# ═══════════════════════════════════════════════════════════════════════════
# La regleta de jacks del Synthi 100 (bajo los paneles 1–4), dibujada como
# los paneles: vectorial, cada recuadro, raya, rótulo y conector en su sitio
# medido. La usa generar_mueble.py, que la mete en mueble_armario.svg.
# ═══════════════════════════════════════════════════════════════════════════
#
# De dónde sale cada número: module_research/mueble/pupitre-foto.md, «Regleta:
# tramo a tramo con las fotos de cerca» y «Regleta: lo medido en px de la web»
# (herramientas en design/mueble/foto/: regleta.py, regleta00.py,
# regleta_web.py). Las tablas de abajo son esas, sin retocar, salvo lo
# normalizado «como los planos» (como los paneles: sin las derivas de la foto):
#
#   - los conectores en fila van a paso fijo y las rayitas de celda, a mitad
#     de camino entre dos conectores (lo medido se desvía ≤ 1,5 px, siempre
#     hacia la derecha: la sombra de las bases);
#   - las piezas de una fila de MAINS, a la misma altura y en el centro de su
#     celda; las dos tomas de OPTION, simétricas respecto a su raya del medio.
#
# Coordenadas de cada placa: x desde su centro (lo impreso sale centrado en
# ella, ±2 px), y desde la raya de arriba de los recuadros de las placas 1–3.
# La placa 4 se midió desde la raya de abajo de sus recuadros (y4), que es la
# misma que la de las demás: y = y4 + 98.
#
# Lo que no se ve en las fotos y se imagina (decisión de Carlos, 13-dic-2026:
# sin clavijas enchufadas, los conectores como los que sí se ven):
#   - OPTION 1 como OPTION 2 (la clavija gris tapa la suya);
#   - DOUBLE KEYBOARD: la base negra, simétrica de lo que asoma a la derecha de
#     la caja metálica (su filo y dos tornillos), con un inserto de contactos;
#   - SUPPLY: la base negra que asoma, con su tornillo de arriba y otro abajo,
#     y una toma redonda de tres contactos.
# Las dos pegatinas (Gabinete y «KEYBOARD B») van como imagen, recortadas de
# la foto enderezada con la luz igualada (foto/regleta_etiquetas.py).

import base64
import math
import os
import re
import sys

AQUI = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, os.path.join(AQUI, '..', 'panels'))
from piezas_svg import MG_BOLD, f, trazos  # noqa: E402

# ─── Medidas generales ────────────────────────────────────────────────────

PLACA = 770.0            # ancho de cada placa (paso del armario 840 − separador 70)
SEP = {'madera': 19.5, 'canal': 31.0}     # separador de la regleta (00): 70 en total
ALTO_RECUADRO = 98.0     # recuadros de las placas 1–3 (97,4–98,7)
ARRIBA = -98.0           # lo que se ve por arriba: un alto de recuadro (el riel tapa el resto)
FILO = 116.0             # filo de abajo de la placa: 18 bajo la raya de abajo
ALTO = FILO - ARRIBA     # tira visible: 214
TORNILLO_SEP = 40.0      # tornillo del canal de cada separador (00: 40 ± 5)

CREMA = '#e9e4d8'
CREMA_RGB = (0xe9, 0xe4, 0xd8)
TINTA = '#1d1b19'
GRUESO = 1.1             # rayas de fuera y de título
FINO = 0.6               # rayas de celdas y rayitas

# Rótulos: alto de mayúscula = alto de tinta medido − 0,25 de borrón
TITULO = 5.4
SUBTITULO = 3.9
NUMERO = 3.6
LADO = 2.3               # LEFT / RIGHT


def _y4(y):
    """y de la placa 4 (medida desde la raya de abajo) a la común."""
    return y + ALTO_RECUADRO


# ─── Lo impreso y montado en cada placa ───────────────────────────────────
#
# Cada recuadro: caja (x0, y0, x1, y1) de su raya de fuera; rayas interiores
# horizontales (y, x0, x1, grueso) y verticales (x, y0, y1, grueso); rótulos
# (texto, x0, x1, base, alto) o (texto, ('cx', x), base, alto) para un solo
# signo; piezas (símbolo, x, y).

def _fila(x0, paso, n):
    return [x0 + paso * i for i in range(n)]


def _mitades(xs):
    return [(a + b) / 2 for a, b in zip(xs[:-1], xs[1:])]


def _pan():
    x0, x1 = -361.0, -126.7
    paso = (x1 - x0) / 4                         # 4 celdas de 58,6
    xlr = [x0 + paso * (i + 0.5) for i in range(4)]
    bordes = _mitades(xlr)
    return dict(
        id='pan-outputs', caja=(x0, 0, x1, ALTO_RECUADRO),
        h=[(11.0, x0, x1, GRUESO), (25.2, x0, x1, FINO)],
        v=[(bordes[1], 11.0, 25.2, FINO), (bordes[0], 20.5, 25.2, FINO), (bordes[2], 20.5, 25.2, FINO)],
        rotulos=[('PAN', -288.0, -264.5, 8.5, TITULO), ('OUTPUTS', -255.5, -198.5, 8.5, TITULO),
                 ('CHANNELS', -338.5, -290.8, 17.75, SUBTITULO), ('1-4', -282.0, -267.0, 17.75, SUBTITULO),
                 ('CHANNELS', -221.8, -174.5, 17.75, SUBTITULO), ('5-8', -165.5, -150.0, 17.75, SUBTITULO),
                 ('LEFT', -338.0, -323.8, 23.0, LADO), ('RIGHT', -281.8, -266.2, 23.0, LADO),
                 ('LEFT', -221.8, -207.8, 23.0, LADO), ('RIGHT', -164.8, -149.5, 23.0, LADO)],
        piezas=[('xlr-m', x, 61.3) for x in xlr])


def _individual():
    x0, x1 = -104.0, 364.9
    paso = (x1 - x0) / 8                         # 8 celdas de 58,6
    xlr = [x0 + paso * (i + 0.5) for i in range(8)]
    return dict(
        id='individual-channel-outputs', caja=(x0, 0, x1, ALTO_RECUADRO),
        h=[(11.0, x0, x1, GRUESO), (25.2, x0, x1, FINO)],
        v=[(x, 11.0, 25.2, FINO) for x in _mitades(xlr)],
        rotulos=[('INDIVIDUAL', 30.5, 98.5, 8.75, TITULO), ('CHANNEL', 106.2, 163.2, 8.75, TITULO),
                 ('OUTPUTS', 171.8, 227.0, 8.75, TITULO)]
        + [(str(i + 1), ('cx', x), 18.5, NUMERO) for i, x in enumerate(xlr)],
        piezas=[('xlr-m', x, 61.3) for x in xlr])


def _etd():
    x0, x1, div = -286.7, 287.1, -3.0
    paso = 65.2
    izq = _fila((x0 + div) / 2 - paso * 1.5, paso, 4)
    der = _fila((div + x1) / 2 - paso * 1.5, paso, 4)
    return dict(
        id='external-treatment-devices', caja=(x0, 0, x1, ALTO_RECUADRO),
        h=[(11.0, x0, x1, GRUESO), (25.2, x0, x1, FINO)],
        v=[(div, 11.0, ALTO_RECUADRO, GRUESO)]
        + [(x, 20.75, 25.2, FINO) for x in _mitades(izq) + _mitades(der)],
        rotulos=[('EXTERNAL', -103.2, -40.4, 8.5, TITULO), ('TREATMENT', -30.9, 44.0, 8.5, TITULO),
                 ('DEVICES', 52.5, 104.5, 8.5, TITULO),
                 ('SEND', -190.4, -164.9, 17.5, SUBTITULO), ('TO', -155.4, -143.7, 17.5, SUBTITULO),
                 ('DEVICE', -132.9, -98.9, 17.5, SUBTITULO),
                 ('RETURN', 87.2, 123.5, 18.0, SUBTITULO), ('FROM', 131.8, 157.5, 18.0, SUBTITULO),
                 ('DEVICE', 165.2, 199.0, 18.0, SUBTITULO)]
        + [(str(i + 1), ('cx', x), 23.5, NUMERO) for i, x in enumerate(izq)]
        + [(str(i + 1), ('cx', x), 23.5, NUMERO) for i, x in enumerate(der)],
        piezas=[('xlr-m', x, 61.3) for x in izq] + [('xlr-h', x, 62.2) for x in der])


def _input_amplifiers():
    x0, x1 = -337.4, 335.2
    xlr = _fila(-293.5, 65.95, 10)               # 8 de INPUT AMPLIFIERS y 2 de MIC AMP
    rayitas = _mitades(xlr)
    celdas = [x0] + rayitas[:8]                   # la primera celda, más ancha
    centros = [(a + b) / 2 for a, b in zip(celdas[:-1], celdas[1:])]
    return dict(
        id='input-amplifiers', caja=(x0, 0, x1, ALTO_RECUADRO),
        h=[(11.0, x0, x1, GRUESO), (25.2, x0, x1, FINO)],
        v=[(x, 11.0, 25.2, FINO) for x in rayitas[:8]] + [(rayitas[8], 18.25, 25.2, FINO)],
        rotulos=[('INPUT', -59.7, -23.3, 8.1, TITULO), ('AMPLIFIERS', -14.5, 64.4, 8.1, TITULO),
                 ('MIC', 250.4, 266.5, 17.1, SUBTITULO), ('AMP', 274.1, 294.5, 17.1, SUBTITULO),
                 ('1', ('cx', 237.4), 21.75, NUMERO), ('2', ('cx', 309.2), 21.75, NUMERO)]
        + [(str(i + 1), ('cx', x), 19.3, NUMERO) for i, x in enumerate(centros)],
        piezas=[('xlr-h', x, 62.2) for x in xlr[:8]] + [('xlr-h5', x, 62.2) for x in xlr[8:]])


# Placa 4 (fotos 18 y 13), en y4

def _option():
    x0, x1 = -355.2, -204.0
    medio = (x0 + x1) / 2                          # la rayita del medio (medida −279,2)
    toma = 31.6                                    # de la raya del medio a cada toma (30,6 y 32,6)
    return dict(
        id='option', caja=(x0, _y4(-100.7), x1, _y4(0)),
        h=[(_y4(-89.9), x0, x1, GRUESO), (_y4(-76.3), x0, x1, FINO)],
        v=[(medio, _y4(-89.9), _y4(-76.3), FINO)],
        rotulos=[('OPTION', -302.0, -254.5, _y4(-93.2), 4.6),
                 ('2', ('cx', -247.6), _y4(-81.15), 3.5)],
        piezas=[('option', medio - toma, _y4(-40.2)), ('option', medio + toma, _y4(-40.2))])


def _control_patchboard():
    x0, x1 = -188.7, -28.2
    return dict(
        id='control-patchboard', caja=(x0, _y4(-169.8), x1, _y4(0)),
        h=[(_y4(-159.9), x0, x1, GRUESO), (_y4(-149.5), x0, x1, FINO)],
        v=[((x0 + x1) / 2, _y4(-159.9), _y4(-149.5), FINO)],
        rotulos=[('CONTROL', -183.0, -126.0, _y4(-162.1), 5.1), ('PATCHBOARD', -115.8, -35.5, _y4(-162.1), 5.1),
                 ('INPUTS', -164.0, -131.0, _y4(-152.4), 3.9), ('OUTPUTS', -90.0, -48.0, _y4(-152.4), 3.9)],
        # los peines no van simétricos en el recuadro: 22 de margen a la
        # izquierda y 18 a la derecha (fotos 18 y su análisis, dos maneras)
        piezas=[('peine-in', -144.45, _y4(-76.5)), ('peine-out', -68.85, _y4(-76.5)),
                ('tornillo', -144.45, _y4(-146.2)), ('tornillo', -68.85, _y4(-146.2)),
                ('tornillo', -144.45, _y4(-7.0)), ('tornillo', -68.85, _y4(-7.0))])


def _double_keyboard():
    x0, x1 = -12.4, 84.7
    return dict(
        id='double-keyboard', caja=(x0, _y4(-127.0), x1, _y4(0)),
        h=[(_y4(-107.5), x0, x1, GRUESO)],
        v=[],
        rotulos=[('DOUBLE', 10.1, 58.1, _y4(-118.75), 5.25), ('KEYBOARD', 3.6, 67.6, _y4(-110.25), 5.25)],
        piezas=[('teclado', (x0 + x1) / 2, _y4(-54.6))])


def _mains():
    x0, x1, div = 139.0, 351.6, 192.7
    r1, r2 = 244.2, 297.7
    y = _y4(-38.2)                                 # piloto −38,0; llave −38,5; fusible −38,1; SUPPLY −38,1
    return dict(
        id='panel-lights-mains', caja=(x0, _y4(-99.25), x1, _y4(0)),
        h=[(_y4(-87.15), div, x1, FINO), (_y4(-75.05), x0, x1, GRUESO)],
        v=[(div, _y4(-99.25), _y4(0), GRUESO), (r1, _y4(-87.15), _y4(-75.05), FINO),
           (r2, _y4(-87.15), _y4(-75.05), FINO)],
        rotulos=[('PANEL', 152.0, 182.0, _y4(-88.45), 4.25), ('LIGHTS', 151.8, 183.5, _y4(-79.1), 3.85),
                 ('MAINS', 250.0, 294.0, _y4(-90.7), 4.75),
                 ('POWER', 202.8, 234.2, _y4(-79.1), 3.85), ('FUSE', 252.0, 273.8, _y4(-79.1), 3.85),
                 ('5A.', 279.5, 292.5, _y4(-79.1), 3.85), ('SUPPLY', 308.8, 341.8, _y4(-79.1), 3.85)],
        piezas=[('piloto', (x0 + div) / 2, y), ('llave', (div + r1) / 2, y),
                ('fusible', (r1 + r2) / 2, y), ('supply', (r2 + x1) / 2, y)])


def placas():
    """Los recuadros de cada placa, de izquierda a derecha."""
    return {1: [_pan(), _individual()], 2: [_etd()], 3: [_input_amplifiers()],
            4: [_option(), _control_patchboard(), _double_keyboard(), _mains()]}


# Pegatinas, como imagen: caja (x0, y0, x1, y1) en y común; foto de donde salen
ETIQUETAS = {
    'gabinete': dict(placa=4, foto='13', caja=(130.75, _y4(-200.5), 303.0, _y4(-139.25))),
    'keyboard_b': dict(placa=4, foto='18', caja=(-352.1, _y4(-90.2), -283.0, _y4(-74.3))),
}


# ─── Símbolos (una vez en <defs>, puestos con <use>) ──────────────────────

def _c(cx, cy, r, extra):
    return f'<circle cx="{f(cx)}" cy="{f(cy)}" r="{f(r)}" {extra}/>'


def _r(x, y, w, h, extra, rx=0):
    redondeo = f' rx="{f(rx)}"' if rx else ''
    return f'<rect x="{f(x)}" y="{f(y)}" width="{f(w)}" height="{f(h)}"{redondeo} {extra}/>'


def _cruz(cx, cy, r, color='#050505', grueso=0.9):
    a = r * 0.62
    return (f'<path d="M{f(cx - a)},{f(cy - a * 0.35)} L{f(cx + a)},{f(cy + a * 0.35)} '
            f'M{f(cx + a * 0.35)},{f(cy - a)} L{f(cx - a * 0.35)},{f(cy + a)}" '
            f'stroke="{color}" stroke-width="{f(grueso)}" fill="none"/>')


def _simbolos():
    s = []
    # Tornillos de cabeza en cruz: negros (XLR, peines, OPTION) y plateados (SUPPLY)
    s.append('<g id="rg-tornillo">' + _c(0, 0, 4.0, 'fill="url(#rg-tornillo-n)" stroke="#000" stroke-width="0.4"')
             + _cruz(0, 0, 4.0) + '</g>')
    s.append('<g id="rg-tornillo-p">' + _c(0, 0, 3.6, 'fill="url(#rg-cromo)" stroke="#3a3632" stroke-width="0.4"')
             + _cruz(0, 0, 3.6, '#3a3632', 0.7) + '</g>')

    # XLR macho (fotos 12, 17, 15): base 37,7 × 62,5, tornillos arriba y abajo
    s.append('<g id="rg-xlr-m">'
             + _r(-18.85, -31.25, 37.7, 62.5, 'fill="#1b1b1d" stroke="#000" stroke-width="0.5"', 2.2)
             + _c(0, -0.2, 13.75, 'fill="#0c0c0d"')
             + _c(0, -0.2, 11.9, 'fill="#19191b" stroke="#050505" stroke-width="0.6"')
             + _r(-4.8, -10.6, 9.6, 1.3, 'fill="url(#rg-metal)"')
             + ''.join(_c(x, y, 1.8, 'fill="url(#rg-pin)"') for x, y in ((-6.5, -0.2), (6.5, -0.2), (0, 5.9)))
             + '<use href="#rg-tornillo" y="-23"/><use href="#rg-tornillo" y="23"/></g>')

    # XLR hembra (fotos 08, 05, 06): base 46,7 × 62,5, tornillos en diagonal,
    # pestaña metálica arriba; en las otras dos esquinas, las marcas de la base
    def hembra(ident, agujeros, r):
        return (f'<g id="{ident}">'
                + _r(-23.35, -31.25, 46.7, 62.5, 'fill="#1b1b1d" stroke="#000" stroke-width="0.5"', 2.4)
                + _c(15, -22.8, 3.9, 'fill="none" stroke="#2c2c2e" stroke-width="0.5"')
                + _r(-20.3, 23.2, 18.7, 4.4, 'fill="none" stroke="#2c2c2e" stroke-width="0.5"', 1.2)
                + _c(0, 0.7, 16.9, 'fill="#0c0c0d"')
                + _c(0, 0.7, 13.1, 'fill="#1e1e20" stroke="#070707" stroke-width="0.6"')
                + ''.join(_c(x, y, r, 'fill="#040404"') for x, y in agujeros)
                + _r(-6.5, -21.8, 13, 3.2, 'fill="url(#rg-metal)"', 0.6)
                + '<use href="#rg-tornillo" x="-15" y="-22.8"/><use href="#rg-tornillo" x="15" y="22.8"/></g>')
    s.append(hembra('rg-xlr-h', ((-7.2, 1.95), (7.2, 1.95), (0, 9.1)), 2.6))
    s.append(hembra('rg-xlr-h5', ((-7.2, -1.4), (7.2, -1.4), (-6.1, 4.9), (6.1, 4.9), (0, 7.4)), 1.35))

    # OPTION: inserto negro de 8 contactos (32,4 × 54), un tornillo a cada lado
    cav = []
    for fila, y in enumerate((-16.9, -5.6, 5.6, 16.9)):
        w, h = (9.5, 5.5) if fila < 2 else (8.0, 7.5)
        for x in (-5.5, 5.5):
            cav.append(_r(x - w / 2, y - h / 2, w, h, 'fill="#070707"', 0.8))
            cav.append(_r(x - 2, y + h / 2 - 1.6, 4, 0.8, 'fill="#5d5850"'))
    s.append('<g id="rg-option">'
             + _r(-16.2, -27, 32.4, 54, 'fill="#141416" stroke="#000" stroke-width="0.5"', 2.0)
             + _r(-13.6, -24.6, 27.2, 49.2, 'fill="#1b1b1d"', 2.5) + ''.join(cav)
             + '<use href="#rg-tornillo" x="-22.7"/><use href="#rg-tornillo" x="22.7"/></g>')

    # Peines del CONTROL PATCHBOARD (44,3 × 127): cuerpo negro, chapas de
    # latón arriba y abajo con dos lengüetas, 4 columnas × 18 filas
    def peine(ident, salidas):
        filas = [-54.3 + i * 108.3 / 17 for i in range(18)]
        cols = (-16.0, -5.33, 5.33, 16.0)
        d = []
        for y in filas:
            for x in cols:
                if salidas:
                    d.append(_r(x - 1.3, y - 1.8, 2.6, 3.6, 'fill="#000"'))
                    d.append(_r(x - 0.7, y - 1.6, 1.4, 3.2, 'fill="url(#rg-pin)"'))
                else:
                    d.append(_r(x - 1.3, y - 1.5, 2.6, 3.0, 'fill="#000"'))
            if not salidas:
                d += [_c(x, y, 0.45, 'fill="#3c3c3e"') for x in (-10.67, 0, 10.67)]
        chapas = []
        for y in (-63.5, 59.5):
            chapas.append(_r(-22.15, y, 44.3, 4, 'fill="url(#rg-laton)"'))
            chapas += [_r(x, y + 0.5, 9.5, 3, 'fill="#ddd3b7" stroke="#8f8468" stroke-width="0.3"', 0.6)
                       for x in (-14.6, 5.4)]
        return (f'<g id="{ident}">' + _r(-22.15, -63.5, 44.3, 127, 'fill="#111113" stroke="#000" stroke-width="0.5"')
                + ''.join(d) + ''.join(chapas) + '</g>')
    s.append(peine('rg-peine-in', False))
    s.append(peine('rg-peine-out', True))

    # DOUBLE KEYBOARD, sin la caja metálica: base negra 55,5 × 83,2 (su filo y
    # sus dos tornillos de la derecha asoman en la foto 13; la izquierda,
    # simétrica) con un inserto de contactos
    cav = []
    for y in [-24.5 + 7 * i for i in range(8)]:
        for x in (-6.0, 6.0):
            cav.append(_r(x - 3.5, y - 2.4, 7, 4.8, 'fill="#070707"', 0.7))
            cav.append(_r(x - 1.6, y + 0.9, 3.2, 0.7, 'fill="#5d5850"'))
    s.append('<g id="rg-teclado">'
             + _r(-27.75, -41.6, 55.5, 83.2, 'fill="#161618" stroke="#000" stroke-width="0.5"', 2.5)
             + _r(-17.5, -31, 35, 62, 'fill="#1d1d1f" stroke="#0a0a0a" stroke-width="0.5"', 2.5) + ''.join(cav)
             + ''.join(_c(x, y, 4.0, 'fill="url(#rg-tornillo-n)" stroke="#000" stroke-width="0.4"')
                       for x in (-33.35, 33.35) for y in (-26.3, 26.3)) + '</g>')

    # PANEL LIGHTS: interruptor de palanca, tuerca hexagonal cromada (13,8 × 12)
    hexa = ' '.join(f'{f(6.9 * math.cos(math.radians(a)))},{f(6.9 * math.sin(math.radians(a)))}'
                    for a in range(0, 360, 60))
    s.append('<g id="rg-piloto">'
             f'<polygon points="{hexa}" fill="url(#rg-cromo)" stroke="#4a4744" stroke-width="0.5"/>'
             + _c(0, 0, 4.3, 'fill="url(#rg-cromo2)" stroke="#3a3836" stroke-width="0.5"')
             + _c(0, -0.6, 2.4, 'fill="#f4f2ee" stroke="#7a7672" stroke-width="0.4"') + '</g>')

    # MAINS POWER: cerradura de llave (Ø 36,8)
    s.append('<g id="rg-llave">'
             + _c(0, 0, 18.4, 'fill="url(#rg-cromo)" stroke="#2d2b29" stroke-width="0.6"')
             + _c(0, 0, 15.6, 'fill="#2a2826"')
             + _c(0, 0, 14.4, 'fill="url(#rg-cromo2)" stroke="#555250" stroke-width="0.4"')
             + '<path d="M-6.5,9 L0,-11 L6.5,9" fill="none" stroke="#6f6b67" stroke-width="0.9"/>'
             + _r(-1.7, -7.5, 3.4, 15, 'fill="#1a1918"', 0.8) + '</g>')

    # FUSE 5A.: portafusibles negro (Ø 32,2) con su tapa ranurada
    muescas = ''.join(
        f'<path d="M{f(16.1 * math.cos(math.radians(a - 6)))},{f(16.1 * math.sin(math.radians(a - 6)))} '
        f'L{f(13.6 * math.cos(math.radians(a)))},{f(13.6 * math.sin(math.radians(a)))} '
        f'L{f(16.1 * math.cos(math.radians(a + 6)))},{f(16.1 * math.sin(math.radians(a + 6)))} Z" fill="{CREMA}"/>'
        for a in (-150, -30, 90))
    s.append('<g id="rg-fusible">'
             + _c(0, 0, 16.1, 'fill="#121213" stroke="#000" stroke-width="0.5"') + muescas
             + _c(0, 0, 11.6, 'fill="#1b1b1c" stroke="#050505" stroke-width="0.7"')
             + '<path d="M-7.5,5.5 L7.5,-5.5" stroke="#040404" stroke-width="1.6"/>' + '</g>')

    # SUPPLY: base negra 37,2 × 62,2 con tornillos arriba y abajo y toma redonda
    s.append('<g id="rg-supply">'
             + _r(-18.6, -31.1, 37.2, 62.2, 'fill="#141416" stroke="#000" stroke-width="0.5"', 3)
             + _c(0, 0, 13.0, 'fill="#0b0b0c" stroke="#2a2a2c" stroke-width="0.8"')
             + _c(0, 0, 10.2, 'fill="#1c1c1e"')
             + ''.join(_c(x, y, 2.2, 'fill="#040404"') for x, y in ((-5.5, -2), (5.5, -2), (0, 5.5)))
             + '<use href="#rg-tornillo-p" y="-24.4"/><use href="#rg-tornillo-p" y="24.4"/></g>')
    return s


def defs():
    """Degradados y símbolos de la regleta (van en <defs>)."""
    return [
        '<radialGradient id="rg-tornillo-n" cx="0.38" cy="0.35" r="0.75">'
        '<stop offset="0" stop-color="#4a4846"/><stop offset="1" stop-color="#121212"/></radialGradient>',
        '<radialGradient id="rg-cromo" cx="0.35" cy="0.3" r="0.8">'
        '<stop offset="0" stop-color="#f6f6f4"/><stop offset="0.55" stop-color="#a9a7a3"/>'
        '<stop offset="1" stop-color="#4f4d4a"/></radialGradient>',
        '<radialGradient id="rg-cromo2" cx="0.6" cy="0.65" r="0.8">'
        '<stop offset="0" stop-color="#d9d8d5"/><stop offset="0.6" stop-color="#8e8c88"/>'
        '<stop offset="1" stop-color="#3f3d3b"/></radialGradient>',
        '<linearGradient id="rg-metal" x1="0" y1="0" x2="0" y2="1">'
        '<stop offset="0" stop-color="#e2dfd8"/><stop offset="1" stop-color="#8a867f"/></linearGradient>',
        '<radialGradient id="rg-pin" cx="0.4" cy="0.35" r="0.7">'
        '<stop offset="0" stop-color="#e8e3da"/><stop offset="1" stop-color="#857f75"/></radialGradient>',
        '<linearGradient id="rg-laton" x1="0" y1="0" x2="0" y2="1">'
        '<stop offset="0" stop-color="#d6ccb0"/><stop offset="1" stop-color="#a99d7e"/></linearGradient>',
        f'<clipPath id="rg-placa"><rect x="{f(-PLACA / 2)}" y="{f(ARRIBA)}" width="{f(PLACA)}" height="{f(ALTO)}"/></clipPath>',
    ] + _simbolos()


# ─── Dibujo ───────────────────────────────────────────────────────────────

def _rotulo(r):
    texto, a, b, base, alto = (r[0], r[1], None, r[2], r[3]) if isinstance(r[1], tuple) else r
    if isinstance(a, tuple):
        p = trazos(texto, base, alto, MG_BOLD, cx=a[1], relleno=TINTA)
    else:
        p = trazos(texto, base, alto, MG_BOLD, x0=a, x1=b, relleno=TINTA)
    # números cortos (centésimas de px bastan) y la etiqueta de Inkscape, como
    # data-texto (los tests buscan cada rótulo)
    p = re.sub(r'-?\d+\.\d+', lambda m: (f'{float(m.group()):.2f}'.rstrip('0').rstrip('.')), p)
    return re.sub(r' inkscape:label="([^"]*)"', r' data-texto="\1"', p)


def _recuadro(rq):
    x0, y0, x1, y1 = rq['caja']
    grueso, fino = [], []
    for y, a, b, g in rq['h']:
        (grueso if g >= 1 else fino).append(f'M{f(a)},{f(y)} H{f(b)}')
    for x, a, b, g in rq['v']:
        (grueso if g >= 1 else fino).append(f'M{f(x)},{f(a)} V{f(b)}')
    s = [f'<g id="rq-{rq["id"]}">',
         f'<rect x="{f(x0)}" y="{f(y0)}" width="{f(x1 - x0)}" height="{f(y1 - y0)}" fill="none" '
         f'stroke="{TINTA}" stroke-width="{f(GRUESO)}"/>']
    if grueso:
        s.append(f'<path d="{" ".join(grueso)}" stroke="{TINTA}" stroke-width="{f(GRUESO)}" fill="none"/>')
    if fino:
        s.append(f'<path d="{" ".join(fino)}" stroke="{TINTA}" stroke-width="{f(FINO)}" fill="none"/>')
    s += [_rotulo(r) for r in rq['rotulos']]
    s += [f'<use href="#rg-{p}" x="{f(x)}" y="{f(y)}"/>' for p, x, y in rq['piezas']]
    s.append('</g>')
    return s


def _imagen(nombre, e):
    ruta = os.path.join(AQUI, f'regleta_{nombre}.jpg')
    with open(ruta, 'rb') as fh:
        datos = base64.b64encode(fh.read()).decode('ascii')
    x0, y0, x1, y1 = e['caja']
    return (f'<image id="rg-{nombre.replace("_", "-")}" x="{f(x0)}" y="{f(y0)}" width="{f(x1 - x0)}" '
            f'height="{f(y1 - y0)}" preserveAspectRatio="none" clip-path="url(#rg-placa)" '
            f'href="data:image/jpeg;base64,{datos}"/>')


def placa(n):
    """Una placa en sus coordenadas (x desde su centro, y desde la raya de arriba)."""
    s = [f'<rect x="{f(-PLACA / 2)}" y="{f(ARRIBA)}" width="{f(PLACA)}" height="{f(ALTO)}" fill="{CREMA}"/>']
    for rq in placas()[n]:
        s += _recuadro(rq)
    s += [_imagen(k, e) for k, e in ETIQUETAS.items() if e['placa'] == n]
    return s


def regleta(centros, y_arriba):
    """Las cuatro placas: centros, la x de cada una en el dibujo; y_arriba, la y
    del dibujo donde empieza lo visible (el filo de abajo del riel)."""
    s = []
    for n, cx in enumerate(centros, 1):
        s.append(f'<g id="regleta-placa-{n}" transform="translate({f(cx)},{f(y_arriba - ARRIBA)})">')
        s += placa(n)
        s.append('</g>')
    return s
