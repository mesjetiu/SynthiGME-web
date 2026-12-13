#!/usr/bin/env python3
# ═══════════════════════════════════════════════════════════════════════════
# Generador del mueble del Synthi 100 (vista general de la web)
# ═══════════════════════════════════════════════════════════════════════════
#
# Dibuja «como los planos» (sin las derivas de las fotos) las tres piezas del
# mueble, en px de la web (un panel = 760 de ancho; el alto, el de su placa):
#
#   src/assets/panels/mueble_armario.svg      tapa, costados con su tramo (canal,
#                                             madera, rendija), franja, huecos de
#                                             los paneles 1–4, separadores, riel
#                                             y regleta de conectores
#   src/assets/panels/mueble_pupitre.svg      el pupitre desplegado, EN UNIDADES
#                                             DE MATRIZ (la web lo escala a
#                                             pupitre.escala): listones, huecos
#                                             de 5, 6 y 7, cuero y bandeja
#   src/assets/panels/mueble_reposabrazos.svg el reposabrazos acolchado, en las
#                                             mismas unidades que el pupitre
#
# y el módulo con las proporciones para la web:
#
#   src/assets/js/utils/muebleProporciones.js
#
# Las proporciones salen de design/mueble/proporciones.json: cuando se mida el
# mueble real, se cambian allí y se vuelve a pasar este script.
#
# Madera vectorial sin filtros (degradados y vetas); la regleta de jacks, en
# regleta_svg.py (medida en las fotos de cerca, rótulos en Microgramma a
# trazos, conectores con <use>): los SVG van como <img> y no suman nodos a la
# página.
#
# Uso (necesita fontTools, que no viene con el Python del sistema: un entorno
# virtual con él, como para los generadores de design/panels/):
#
#   python design/mueble/generar_mueble.py
#
# Estudio: module_research/mueble/estudio.md

import json
import math
import os
import random
import re
import sys

AQUI = os.path.dirname(os.path.abspath(__file__))
RAIZ = os.path.abspath(os.path.join(AQUI, '..', '..'))
sys.path.insert(0, os.path.join(AQUI, '..', 'panels'))
from piezas_svg import f  # noqa: E402
import regleta_svg as RS  # noqa: E402

with open(os.path.join(AQUI, 'proporciones.json'), encoding='utf-8') as fh:
    PR = json.load(fh)

PANEL = PR['panel']             # ancho de todos los paneles (la escala de la web)
ALTOS = PR['altos']             # alto de cada panel: la proporción real de su placa
ARMARIO = ['panel-1', 'panel-2', 'panel-3', 'panel-4']
# Los paneles del armario van arrimados arriba (al riel, como en la 00)
FILA_ARMARIO = max(ALTOS[p] for p in ARMARIO)
COSTADO = PR['costado']
# Junto a cada costado, de fuera adentro: canal negro, madera (con dos
# tornillos plateados) y una rendija hasta la placa (fotos 03 y 12)
T_CANAL = PR['tramoLado']['canal']
T_MADERA = PR['tramoLado']['madera']
T_RENDIJA = PR['tramoLado']['rendija']
LADO = COSTADO + T_CANAL + T_MADERA + T_RENDIJA
SEP_MADERA = PR['separador']['madera']
SEP_CANAL = PR['separador']['canal']
SEP = SEP_MADERA * 2 + SEP_CANAL
PASO = PANEL + SEP
ANCHO = LADO * 2 + PANEL * 4 + SEP * 3
TAPA = PR['tapa']
FRANJA = PR['franja']
RIEL = PR['riel']
REGLETA = PR['regleta']
Y_PANELES = TAPA + FRANJA
Y_RIEL = Y_PANELES + FILA_ARMARIO
Y_REGLETA = Y_RIEL + RIEL
ALTO_ARMARIO = Y_REGLETA + REGLETA
# Tornillos de la madera junto a los costados (foto 03 enderezada por la placa
# 1: a 5 de su canto de fuera, a 86 y 661,5 del canto de arriba de la placa;
# foto 12 enderezada por PAN OUTPUTS: en el centro de la madera, a −99 y 38,5
# de la raya de arriba de los recuadros: el de arriba, medio tapado por el riel)
TORNILLOS_LADO = (86.0, 661.5)
TORNILLOS_LADO_REGLETA = (-99.0, 38.5)

# ─── Pupitre, en unidades de matriz (una matriz = 760, como en el DOM) ────
#
# Medido tramo a tramo (module_research/mueble/pupitre-foto.md, «Pupitre: el
# ancho, sin cinta métrica»): listón, rendija, matriz 5, cuero, matriz 6,
# rendija, panel 7 (a escala7 de la matriz) y rendija y listón. Las tres placas,
# enrasadas abajo. La web lo pone a pupitre.escala placas de arriba
# (utils/muebleGeometry.js, que hace la misma cuenta: pupitreEnUnidades).
PU = PR['pupitre']
ESCALA_PUPITRE = PU['escala']
LISTON = PU['liston']
CUERO = PU['cuero']
PUPITRE = ['panel-5', 'panel-6', 'panel-output']
ESCALA_EN_PUPITRE = {'panel-5': 1, 'panel-6': 1, 'panel-output': PU['escala7']}
BORDE_FONDO = PU['bordeFondo']
BORDE_FRENTE = PU['bordeFrente']
FILA_PUPITRE = max(ALTOS[p] * ESCALA_EN_PUPITRE[p] for p in PUPITRE)
Y_ABAJO_PUPITRE = BORDE_FONDO + FILA_PUPITRE


def _huecos_pupitre():
    antes = {'panel-5': LISTON + PU['rendijaIzq'], 'panel-6': CUERO, 'panel-output': PU['rendija67']}
    huecos, x = {}, 0.0
    for p in PUPITRE:
        e = ESCALA_EN_PUPITRE[p]
        x += antes[p]
        huecos[p] = (x, Y_ABAJO_PUPITRE - ALTOS[p] * e, PANEL * e, ALTOS[p] * e)
        x += PANEL * e
    return huecos, x + PU['rendijaDer'] + LISTON


HUECOS_PUPITRE, ANCHO_PUPITRE = _huecos_pupitre()   # (x, y, ancho, alto) de cada panel
ALTO_PUPITRE = Y_ABAJO_PUPITRE + BORDE_FRENTE
X_CUERO = HUECOS_PUPITRE['panel-5'][0] + PANEL
REPOSA = PR['reposabrazos']

# El ancho entero sale igual arriba y abajo (±5: lo que da la medida)
assert abs(ANCHO_PUPITRE * ESCALA_PUPITRE - ANCHO) <= 5, (ANCHO_PUPITRE * ESCALA_PUPITRE, ANCHO)

# Colores (los de la maqueta, que a Carlos le gustaron)
MADERA = '#5b2f1e'
MADERA_CLARA = '#7a4229'
MADERA_OSCURA = '#3b1d13'
NEGRO = '#161413'
HUECO = '#0b0a0a'


def col_x(col):
    """x del borde izquierdo del panel de la columna col (0..3) del armario."""
    return LADO + col * PASO


# ─── Madera ───────────────────────────────────────────────────────────────

def defs_madera():
    return [
        # Tabla vertical (costados, separadores): oscuro en los cantos, como un canto redondeado
        f'<linearGradient id="madera-v" x1="0" y1="0" x2="1" y2="0">'
        f'<stop offset="0" stop-color="{MADERA_OSCURA}"/><stop offset="0.35" stop-color="{MADERA_CLARA}"/>'
        f'<stop offset="0.65" stop-color="{MADERA}"/><stop offset="1" stop-color="{MADERA_OSCURA}"/></linearGradient>',
        # Tabla horizontal (tapa)
        f'<linearGradient id="madera-h" x1="0" y1="0" x2="0" y2="1">'
        f'<stop offset="0" stop-color="{MADERA_CLARA}"/><stop offset="0.45" stop-color="{MADERA}"/>'
        f'<stop offset="1" stop-color="{MADERA_OSCURA}"/></linearGradient>',
        # Canal de aluminio negro
        '<linearGradient id="canal" x1="0" y1="0" x2="1" y2="0">'
        '<stop offset="0" stop-color="#0d0c0c"/><stop offset="0.5" stop-color="#262322"/>'
        '<stop offset="1" stop-color="#0d0c0c"/></linearGradient>',
        '<radialGradient id="tornillo" cx="0.35" cy="0.35" r="0.7">'
        '<stop offset="0" stop-color="#eeeeee"/><stop offset="0.6" stop-color="#8a8a8a"/>'
        '<stop offset="1" stop-color="#444444"/></radialGradient>',
        # Sombra dentro de un hueco (más oscuro arriba, donde le tapa la franja)
        '<linearGradient id="hueco" x1="0" y1="0" x2="0" y2="1">'
        '<stop offset="0" stop-color="#050404"/><stop offset="0.12" stop-color="#0d0c0b"/>'
        '<stop offset="1" stop-color="#141211"/></linearGradient>',
    ]


def vetas(x0, y0, w, h, vertical=True, semilla=1, densidad=3.2):
    """Vetas de la madera: trazos finos y algo ondulados, deterministas."""
    rnd = random.Random(semilla)
    largo, ancho = (h, w) if vertical else (w, h)
    n = max(2, int(ancho / densidad))
    trozos = []
    for i in range(n):
        p = (i + 0.5 + rnd.uniform(-0.35, 0.35)) * ancho / n
        amp = rnd.uniform(0.3, 1.6)
        ondas = rnd.randint(2, 5)
        pasos = ondas * 2
        pts = []
        for j in range(pasos + 1):
            t = j / pasos * largo
            d = p + amp * math.sin(j * math.pi / 2 + rnd.uniform(0, 0.6))
            d = min(ancho - 0.3, max(0.3, d))
            pts.append((x0 + d, y0 + t) if vertical else (x0 + t, y0 + d))
        cmd = 'M' + ' L'.join(f'{f(a)},{f(b)}' for a, b in pts)
        oscura = rnd.random() < 0.75
        color = '#000000' if oscura else '#ffffff'
        op = rnd.uniform(0.08, 0.2) if oscura else rnd.uniform(0.03, 0.07)
        trozos.append(f'<path d="{cmd}" fill="none" stroke="{color}" stroke-opacity="{f(op)}" '
                      f'stroke-width="{f(rnd.uniform(0.5, 1.7))}"/>')
    return trozos


def tabla(x, y, w, h, vertical=True, semilla=1, redondeo=''):
    fondo = f'<rect x="{f(x)}" y="{f(y)}" width="{f(w)}" height="{f(h)}" fill="url(#madera-{"v" if vertical else "h"})"{redondeo}/>'
    return [fondo] + vetas(x, y, w, h, vertical, semilla)


def tornillo(cx, cy, r=4.5):
    return f'<circle cx="{f(cx)}" cy="{f(cy)}" r="{f(r)}" fill="url(#tornillo)" stroke="#000000" stroke-opacity="0.6" stroke-width="0.6"/>'


def separador(x, y, h, tornillos, semilla, madera=SEP_MADERA, canal=SEP_CANAL):
    """Madera – canal negro – madera, de arriba abajo, con tornillos en el canal."""
    s = tabla(x, y, madera, h, True, semilla)
    s.append(f'<rect x="{f(x + madera)}" y="{f(y)}" width="{f(canal)}" height="{f(h)}" fill="url(#canal)"/>')
    s += [tornillo(x + madera + canal / 2, ty) for ty in tornillos]
    s += tabla(x + madera + canal, y, madera, h, True, semilla + 7)
    return s


def hueco(x, y, w, h):
    return f'<rect x="{f(x)}" y="{f(y)}" width="{f(w)}" height="{f(h)}" fill="url(#hueco)"/>'


# ─── Regleta de conectores ────────────────────────────────────────────────
#
# Las cuatro placas, una por panel, medidas en las fotos de cerca
# (regleta_svg.py). Entre placa y placa, el separador de la regleta
# (madera–canal–madera, 70: más estrecho que el del armario, 80), centrado en
# el mismo sitio, con su tornillo en el canal.

assert REGLETA == RS.ALTO, f'proporciones.json: regleta {REGLETA}, y lo medido es {RS.ALTO}'


def tramo_lado(y, h, tornillos, semilla, derecha=False, dx_tornillo=None):
    """Junto a un costado: canal negro y madera con sus tornillos plateados
    (la rendija hasta la placa es el fondo negro). A la derecha, en espejo."""
    xc = ANCHO - COSTADO - T_CANAL if derecha else COSTADO
    xm = ANCHO - COSTADO - T_CANAL - T_MADERA if derecha else COSTADO + T_CANAL
    dx = T_MADERA / 2 if dx_tornillo is None else dx_tornillo
    xt = xm + T_MADERA - dx if derecha else xm + dx
    s = [f'<rect x="{f(xc)}" y="{f(y)}" width="{f(T_CANAL)}" height="{f(h)}" fill="url(#canal)"/>']
    s += tabla(xm, y, T_MADERA, h, True, semilla)
    s += [tornillo(xt, ty) for ty in tornillos]
    return s


def regleta():
    centros = [col_x(c) + PANEL / 2 for c in range(4)]
    s = [f'<rect x="{COSTADO}" y="{Y_REGLETA}" width="{ANCHO - 2 * COSTADO}" height="{REGLETA}" fill="{NEGRO}"/>']
    s += RS.regleta(centros, Y_REGLETA)
    sep_r = RS.SEP['madera'] * 2 + RS.SEP['canal']
    for i in range(1, 4):
        x = col_x(i) - SEP / 2 - sep_r / 2
        s += separador(x, Y_REGLETA, REGLETA, [Y_REGLETA - RS.ARRIBA + RS.TORNILLO_SEP], 50 + 10 * i,
                       madera=RS.SEP['madera'], canal=RS.SEP['canal'])
    # A los lados, canal y madera hasta la placa (foto 12), con sus dos
    # tornillos; el de arriba asoma a medias bajo el riel (recortado)
    ys = [Y_REGLETA - RS.ARRIBA + t for t in TORNILLOS_LADO_REGLETA]
    s.append(f'<g clip-path="url(#clip-regleta)">')
    s += tramo_lado(Y_REGLETA, REGLETA, ys, 61)
    s += tramo_lado(Y_REGLETA, REGLETA, ys, 62, derecha=True)
    s.append('</g>')
    return s


# ─── Las tres piezas ──────────────────────────────────────────────────────

def documento(nombre, ancho, alto, defs, cuerpo):
    # Los rótulos de piezas_svg llevan inkscape:label, que aquí sobra (y sin
    # declarar el espacio de nombres el SVG no carga como <img>)
    cuerpo = [re.sub(r' inkscape:label="[^"]*"', '', c) for c in cuerpo]
    return (f'<?xml version="1.0" encoding="UTF-8"?>\n'
            f'<!-- Mueble del Synthi 100 ({nombre}). Generado por design/mueble/generar_mueble.py: no editar a mano. -->\n'
            f'<svg xmlns="http://www.w3.org/2000/svg" width="{f(ancho)}" height="{f(alto)}" viewBox="0 0 {f(ancho)} {f(alto)}">\n'
            f'<defs>{"".join(defs)}</defs>\n' + '\n'.join(cuerpo) + '\n</svg>\n')


def armario():
    c = []
    # Fondo negro del armario y huecos de los paneles
    c.append(f'<rect x="0" y="{TAPA}" width="{ANCHO}" height="{ALTO_ARMARIO - TAPA}" fill="{NEGRO}"/>')
    c.append(f'<rect x="{COSTADO}" y="{TAPA}" width="{ANCHO - 2 * COSTADO}" height="{FRANJA}" fill="url(#franja)"/>')
    for col, p in enumerate(ARMARIO):
        c.append(hueco(col_x(col), Y_PANELES, PANEL, ALTOS[p]))
    c.append(f'<rect x="{COSTADO}" y="{Y_RIEL}" width="{ANCHO - 2 * COSTADO}" height="{RIEL}" fill="url(#riel)"/>')
    c.append(f'<line x1="{COSTADO}" y1="{Y_RIEL + 0.5}" x2="{ANCHO - COSTADO}" y2="{Y_RIEL + 0.5}" stroke="#000000"/>')
    # Junto a los costados (foto 03): el canal baja de la tapa al riel; la
    # madera, del canto de arriba de las placas (−12) al riel (+14)
    y0, y1 = Y_PANELES - 12, Y_RIEL + 14
    tt = [Y_PANELES + t for t in TORNILLOS_LADO]
    for derecha, sem in ((False, 71), (True, 72)):
        c += tramo_lado(TAPA, Y_REGLETA - TAPA, [], sem, derecha)[:1]
        c += tramo_lado(y0, y1 - y0, tt, sem, derecha, dx_tornillo=5)[1:]
    c += regleta()
    # Separadores del armario (bajan hasta la regleta, que lleva los suyos) y costados
    for i in range(1, 4):
        x = col_x(i) - SEP
        c += separador(x, TAPA, Y_REGLETA - TAPA,
                       [Y_PANELES + 44, Y_PANELES + FILA_ARMARIO / 2, Y_PANELES + FILA_ARMARIO - 44], 10 * i)
    c += tabla(0, TAPA, COSTADO, ALTO_ARMARIO - TAPA, True, 101)
    c += tabla(ANCHO - COSTADO, TAPA, COSTADO, ALTO_ARMARIO - TAPA, True, 202)
    # Tapa, con las esquinas de arriba redondeadas
    c += tabla(0, 0, ANCHO, TAPA, False, 303, redondeo=' rx="6"')
    c.append(f'<rect x="0" y="{TAPA - 1}" width="{ANCHO}" height="1.2" fill="#000000" fill-opacity="0.5"/>')
    defs = defs_madera() + RS.defs() + [
        '<linearGradient id="franja" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#0c0b0b"/><stop offset="1" stop-color="#1d1a19"/></linearGradient>',
        '<linearGradient id="riel" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#232020"/><stop offset="1" stop-color="#0d0c0c"/></linearGradient>',
        f'<clipPath id="clip-regleta"><rect x="0" y="{Y_REGLETA}" width="{ANCHO}" height="{REGLETA}"/></clipPath>',
    ]
    return documento('armario y regleta', ANCHO, ALTO_ARMARIO, defs, c)


def pupitre():
    """En unidades de matriz: la web le pone la escala del pupitre."""
    W, H = ANCHO_PUPITRE, ALTO_PUPITRE
    c = [f'<rect x="0" y="0" width="{f(W)}" height="{f(H)}" fill="#181615"/>']
    for p in PUPITRE:
        c.append(hueco(*HUECOS_PUPITRE[p]))
    # Cuero entre las dos matrices (punteado de un patrón, sin filtros), con la
    # bandeja honda al fondo; a los lados, las matrices, sin juntas
    y, h = BORDE_FONDO, FILA_PUPITRE
    c.append(f'<rect x="{f(X_CUERO)}" y="{f(y)}" width="{f(CUERO)}" height="{f(h)}" fill="#272423"/>')
    c.append(f'<rect x="{f(X_CUERO)}" y="{f(y)}" width="{f(CUERO)}" height="{f(h)}" fill="url(#cuero)"/>')
    c.append(f'<rect x="{f(X_CUERO)}" y="{f(y)}" width="{f(CUERO)}" height="70" fill="url(#bandeja)"/>')
    c.append(f'<rect x="{f(X_CUERO)}" y="{f(y + 70)}" width="{f(CUERO)}" height="1.7" fill="#393433"/>')
    c.append(f'<rect x="{f(X_CUERO)}" y="{f(y)}" width="{f(CUERO)}" height="10" fill="#000000" fill-opacity="0.45"/>')
    # Listones de los lados (entre la 6 y el 7 no hay: solo la rendija)
    c += tabla(0, 0, LISTON, H, True, 505)
    c += tabla(W - LISTON, 0, LISTON, H, True, 606)
    defs = defs_madera() + [
        '<pattern id="cuero" width="5" height="5" patternUnits="userSpaceOnUse">'
        '<circle cx="1.25" cy="1.25" r="0.75" fill="#ffffff" fill-opacity="0.04"/>'
        '<circle cx="3.75" cy="3.33" r="0.83" fill="#000000" fill-opacity="0.25"/></pattern>',
        '<linearGradient id="bandeja" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#060505"/>'
        '<stop offset="0.7" stop-color="#1a1716"/><stop offset="1" stop-color="#2b2726"/></linearGradient>',
    ]
    return documento('pupitre desplegado, en unidades de matriz', W, H, defs, c)


def reposabrazos():
    c = []
    # En las unidades del pupitre (la web le pone su escala), entre sus listones
    r = 38
    W = ANCHO_PUPITRE
    x0, x1 = LISTON, W - LISTON
    c.append(f'<path d="M{f(x0)},0 H{f(x1)} V{f(REPOSA - r)} Q{f(x1)},{REPOSA} {f(x1 - r * 1.3)},{REPOSA} '
             f'H{f(x0 + r * 1.3)} Q{f(x0)},{REPOSA} {f(x0)},{f(REPOSA - r)} Z" fill="url(#acolchado)"/>')
    c.append(f'<rect x="{f(x0)}" y="0" width="{f(x1 - x0)}" height="2.5" fill="#ffffff" fill-opacity="0.08"/>')
    c += tabla(0, 0, LISTON, REPOSA, True, 707)
    c += tabla(W - LISTON, 0, LISTON, REPOSA, True, 808)
    defs = defs_madera() + [
        '<linearGradient id="acolchado" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#3a3636"/>'
        '<stop offset="0.35" stop-color="#1c1a1a"/><stop offset="0.9" stop-color="#0b0a0a"/></linearGradient>',
    ]
    return documento('reposabrazos, en unidades de matriz', ANCHO_PUPITRE, REPOSA, defs, c)


def modulo_js():
    datos = {k: v for k, v in PR.items() if not k.startswith('_')}
    return ('// Generado por design/mueble/generar_mueble.py desde design/mueble/proporciones.json.\n'
            '// No editar a mano: cambiar la tabla y volver a pasar el generador.\n'
            '// Proporciones del mueble del Synthi 100 en px de la web (un panel = 760).\n\n'
            f'export const PROPORCIONES_MUEBLE = Object.freeze({json.dumps(datos, indent=2, ensure_ascii=False)});\n')


def main():
    salida = os.path.join(RAIZ, 'src', 'assets', 'panels')
    for nombre, svg in (('mueble_armario.svg', armario()), ('mueble_pupitre.svg', pupitre()),
                        ('mueble_reposabrazos.svg', reposabrazos())):
        ruta = os.path.join(salida, nombre)
        with open(ruta, 'w', encoding='utf-8') as fh:
            fh.write(svg)
        print(f'{os.path.relpath(ruta, RAIZ)}: {len(svg) // 1024} KB')
    ruta = os.path.join(RAIZ, 'src', 'assets', 'js', 'utils', 'muebleProporciones.js')
    with open(ruta, 'w', encoding='utf-8') as fh:
        fh.write(modulo_js())
    print(os.path.relpath(ruta, RAIZ))


if __name__ == '__main__':
    main()
