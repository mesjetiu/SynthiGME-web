#!/usr/bin/env python3
# ═══════════════════════════════════════════════════════════════════════════
# Generador del mueble del Synthi 100 (vista general de la web)
# ═══════════════════════════════════════════════════════════════════════════
#
# Dibuja «como los planos» (sin las derivas de las fotos) las tres piezas del
# mueble, en px de la web (un panel = 760 de ancho; el alto, el de su placa):
#
#   src/assets/panels/mueble_armario.svg      tapa, costados, franja, huecos de
#                                             los paneles 1–4, separadores, riel
#                                             y regleta de conectores
#   src/assets/panels/mueble_pupitre.svg      el pupitre desplegado: costados,
#                                             huecos de 5, 6 y 7, cuero y bandeja
#   src/assets/panels/mueble_reposabrazos.svg el reposabrazos acolchado
#
# y el módulo con las proporciones para la web:
#
#   src/assets/js/utils/muebleProporciones.js
#
# Las proporciones salen de design/mueble/proporciones.json: cuando se mida el
# mueble real, se cambian allí y se vuelve a pasar este script.
#
# Madera vectorial sin filtros (degradados y vetas), rótulos de la regleta en
# Microgramma a trazos: los SVG van como <img> y no suman nodos a la página.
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
from piezas_svg import MG_BOLD, f, trazos  # noqa: E402

with open(os.path.join(AQUI, 'proporciones.json'), encoding='utf-8') as fh:
    PR = json.load(fh)

PANEL = PR['panel']             # ancho de todos los paneles (la escala de la web)
ALTOS = PR['altos']             # alto de cada panel: la proporción real de su placa
ARMARIO = ['panel-1', 'panel-2', 'panel-3', 'panel-4']
PUPITRE = {'panel-5': 0, 'panel-6': 2, 'panel-output': 3}   # panel → columna
# Cada fila mide lo que el panel más alto; los paneles van arrimados arriba
# (al riel del armario y al fondo del pupitre, como en las fotos 00 y 16).
FILA_ARMARIO = max(ALTOS[p] for p in ARMARIO)
FILA_PUPITRE = max(ALTOS[p] for p in PUPITRE)
COSTADO = PR['costado']
SEP_MADERA = PR['separador']['madera']
SEP_CANAL = PR['separador']['canal']
SEP = SEP_MADERA * 2 + SEP_CANAL
PASO = PANEL + SEP
ANCHO = COSTADO * 2 + PANEL * 4 + SEP * 3
TAPA = PR['tapa']
FRANJA = PR['franja']
RIEL = PR['riel']
REGLETA = PR['regleta']
Y_PANELES = TAPA + FRANJA
Y_RIEL = Y_PANELES + FILA_ARMARIO
Y_REGLETA = Y_RIEL + RIEL
ALTO_ARMARIO = Y_REGLETA + REGLETA
BORDE_FONDO = PR['pupitre']['bordeFondo']
BORDE_FRENTE = PR['pupitre']['bordeFrente']
ALTO_PUPITRE = BORDE_FONDO + FILA_PUPITRE + BORDE_FRENTE
REPOSA = PR['reposabrazos']

# Colores (los de la maqueta, que a Carlos le gustaron)
MADERA = '#5b2f1e'
MADERA_CLARA = '#7a4229'
MADERA_OSCURA = '#3b1d13'
NEGRO = '#161413'
HUECO = '#0b0a0a'
CREMA = '#e9e4d8'
TINTA = '#222222'


def col_x(col):
    """x del borde izquierdo del panel de la columna col (0..3)."""
    return COSTADO + col * PASO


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


def separador(x, y, h, tornillos, semilla):
    """Madera – canal negro – madera, de arriba abajo, con tornillos en el canal."""
    s = tabla(x, y, SEP_MADERA, h, True, semilla)
    s.append(f'<rect x="{f(x + SEP_MADERA)}" y="{f(y)}" width="{f(SEP_CANAL)}" height="{f(h)}" fill="url(#canal)"/>')
    s += [tornillo(x + SEP_MADERA + SEP_CANAL / 2, ty) for ty in tornillos]
    s += tabla(x + SEP_MADERA + SEP_CANAL, y, SEP_MADERA, h, True, semilla + 7)
    return s


def hueco(x, y, w, h):
    return f'<rect x="{f(x)}" y="{f(y)}" width="{f(w)}" height="{f(h)}" fill="url(#hueco)"/>'


# ─── Regleta de conectores ────────────────────────────────────────────────

TOMA = 30          # ancho de un XLR
TOMA_GAP = 9
GRUPO_PAD = 8
GRUPO_GAP = 16
ROT_ALTO = 6.2     # altura de mayúscula de los rótulos de grupo
NUM_ALTO = 4.6     # y de los números


def ancho_rotulo(s, alto):
    tam = alto / MG_BOLD.cap
    a, b = MG_BOLD.tinta(s, tam)
    return (b - a) if a is not None else 0


def xlr(x, y, pines=3):
    """Base XLR cuadrada, negra, con su toma redonda, la pestaña y dos tornillos."""
    cx, cy = x + TOMA / 2, y + 17
    s = [f'<rect x="{f(x)}" y="{f(y)}" width="{TOMA}" height="34" rx="2.5" fill="#1b1a1a" stroke="#000000" stroke-width="0.6"/>',
         f'<circle cx="{f(cx)}" cy="{f(cy)}" r="10.5" fill="#0a0909" stroke="#2c2a29" stroke-width="0.8"/>',
         f'<rect x="{f(cx - 3)}" y="{f(y + 3)}" width="6" height="3.2" rx="0.8" fill="#a5a5a5"/>',
         f'<circle cx="{f(x + 4)}" cy="{f(y + 4)}" r="1.5" fill="#5a5856"/>',
         f'<circle cx="{f(x + TOMA - 4)}" cy="{f(y + 30)}" r="1.5" fill="#5a5856"/>']
    for k in range(pines):
        ang = -math.pi / 2 + k * 2 * math.pi / pines
        s.append(f'<circle cx="{f(cx + 5 * math.cos(ang))}" cy="{f(cy + 5 * math.sin(ang) + 1)}" r="1.7" fill="#3a3837"/>')
    return s


def peine(x, y, w=34, h=56):
    """Conector de peine (CONTROL PATCHBOARD): rejilla de contactos."""
    s = [f'<rect x="{f(x)}" y="{f(y)}" width="{w}" height="{h}" rx="1.5" fill="#0e0e0e" stroke="#000000" stroke-width="0.6"/>']
    for fila in range(int((h - 6) / 5)):
        for c in range(3):
            s.append(f'<circle cx="{f(x + 9 + c * 8)}" cy="{f(y + 5 + fila * 5)}" r="1.1" fill="#6a6a6a"/>')
    return s


def caja_metal(x, y, w=44, h=46):
    """Caja del conector del teclado doble (DOUBLE KEYBOARD)."""
    return [f'<linearGradient id="metal-{int(x)}" x1="0" y1="0" x2="1" y2="0">'
            '<stop offset="0" stop-color="#8c8c8c"/><stop offset="0.4" stop-color="#d6d6d6"/>'
            f'<stop offset="1" stop-color="#7c7c7c"/></linearGradient>',
            f'<rect x="{f(x)}" y="{f(y)}" width="{w}" height="{h}" rx="3" fill="url(#metal-{int(x)})" stroke="#555555" stroke-width="0.6"/>']


def redondo(cx, cy, r, oscuro=False):
    if oscuro:
        return [f'<circle cx="{f(cx)}" cy="{f(cy)}" r="{f(r)}" fill="#141414" stroke="#000000" stroke-width="0.6"/>',
                f'<circle cx="{f(cx)}" cy="{f(cy)}" r="{f(r * 0.45)}" fill="#2a2a2a"/>']
    return [f'<circle cx="{f(cx)}" cy="{f(cy)}" r="{f(r)}" fill="#bdbdbd" stroke="#555555" stroke-width="0.8"/>',
            f'<rect x="{f(cx - 1.2)}" y="{f(cy - r * 0.7)}" width="2.4" height="{f(r * 1.4)}" fill="#555555"/>']


class Grupo:
    """Un recuadro de la placa: rótulo arriba, celdas numeradas y lo que va dentro."""

    def __init__(self, rotulo, celdas, dibujar, ancho_celda=TOMA + TOMA_GAP, rotulo2=None):
        self.rotulo = rotulo          # una o dos líneas (rotulo2)
        self.rotulo2 = rotulo2
        self.celdas = celdas          # textos de las celdas (o [] si no hay)
        self.dibujar = dibujar        # fn(x, y, ancho) -> [svg], y = arriba de la zona de piezas
        self.ancho_celda = ancho_celda
        contenido = len(celdas) * ancho_celda if celdas else ancho_celda
        rot = max(ancho_rotulo(rotulo, ROT_ALTO), ancho_rotulo(rotulo2 or '', ROT_ALTO))
        self.ancho = max(contenido, rot + 14) + GRUPO_PAD * 2 - (TOMA_GAP if celdas else 0)


def dibujar_grupo(g, x, y0, y1):
    """y0: borde de arriba del recuadro; y1: borde de abajo."""
    s = []
    lineas = 2 if g.rotulo2 else 1
    y_tit = y0 + 4 + ROT_ALTO
    s.append(trazos(g.rotulo, y_tit, ROT_ALTO, MG_BOLD, cx=x + g.ancho / 2, relleno=TINTA))
    if g.rotulo2:
        s.append(trazos(g.rotulo2, y_tit + ROT_ALTO + 4, ROT_ALTO, MG_BOLD, cx=x + g.ancho / 2, relleno=TINTA))
    y_linea = y0 + 4 + lineas * (ROT_ALTO + 4) + 1
    s.append(f'<rect x="{f(x)}" y="{f(y0)}" width="{f(g.ancho)}" height="{f(y1 - y0)}" fill="none" stroke="{TINTA}" stroke-width="1.3"/>')
    s.append(f'<line x1="{f(x)}" y1="{f(y_linea)}" x2="{f(x + g.ancho)}" y2="{f(y_linea)}" stroke="{TINTA}" stroke-width="1.1"/>')
    y_piezas = y_linea + 6
    if g.celdas:
        n = len(g.celdas)
        x_c = x + (g.ancho - n * g.ancho_celda) / 2
        for i, txt in enumerate(g.celdas):
            cx = x_c + (i + 0.5) * g.ancho_celda
            if txt:
                s.append(trazos(txt, y_linea + 4 + NUM_ALTO, NUM_ALTO, MG_BOLD, cx=cx, relleno=TINTA))
            if i > 0:
                xs = x_c + i * g.ancho_celda
                s.append(f'<line x1="{f(xs)}" y1="{f(y_linea)}" x2="{f(xs)}" y2="{f(y_linea + 11)}" stroke="{TINTA}" stroke-width="0.9"/>')
        y_piezas = y_linea + 14
    s += g.dibujar(x, y_piezas, g.ancho)
    return s


def tomas(n, pines=3):
    def dib(x, y, ancho):
        x0 = x + (ancho - (n * TOMA + (n - 1) * TOMA_GAP)) / 2
        out = []
        for i in range(n):
            out += xlr(x0 + i * (TOMA + TOMA_GAP), y, pines)
        return out
    return dib


def centrado(fn_piezas, ancho_piezas):
    def dib(x, y, ancho):
        return fn_piezas(x + (ancho - ancho_piezas) / 2, y)
    return dib


def bahias():
    """Lo que hay bajo cada panel, como en el Synthi del GME (estudio, «Qué es el mueble»)."""
    nums = lambda n: [str(i + 1) for i in range(n)]  # noqa: E731
    mains = lambda x, y: (  # noqa: E731
        redondo(x + 20, y + 16, 10) + redondo(x + 70, y + 16, 9, oscuro=True)
        + [f'<rect x="{f(x + 106)}" y="{f(y)}" width="26" height="32" rx="2" fill="#141414" stroke="#000000" stroke-width="0.6"/>'])
    return [
        [Grupo('PAN OUTPUTS', ['1-4 L', 'R', '5-8 L', 'R'], tomas(4)),
         Grupo('INDIVIDUAL CHANNEL OUTPUTS', nums(8), tomas(8))],
        [Grupo('SEND TO DEVICE', nums(4), tomas(4)),
         Grupo('RETURN FROM DEVICE', nums(4), tomas(4))],
        [Grupo('INPUT AMPLIFIERS', nums(8), tomas(8)),
         Grupo('MIC AMP', nums(2), tomas(2, pines=5))],
        [Grupo('OPTION', nums(2), tomas(2)),
         Grupo('CONTROL PATCHBOARD', ['INPUTS', 'OUTPUTS'], lambda x, y, a: (
             peine(x + a / 2 - 52, y) + peine(x + a / 2 + 18, y)), ancho_celda=70),
         Grupo('DOUBLE', [], centrado(lambda x, y: caja_metal(x, y), 44), rotulo2='KEYBOARD'),
         Grupo('PANEL', [], centrado(lambda x, y: redondo(x + 6, y + 14, 4, oscuro=True), 12), rotulo2='LIGHTS'),
         Grupo('MAINS', ['POWER', 'FUSE 5A.', 'SUPPLY'], centrado(mains, 132), ancho_celda=50)],
    ]


def regleta():
    s = [f'<rect x="{COSTADO}" y="{Y_REGLETA}" width="{ANCHO - 2 * COSTADO}" height="{REGLETA}" fill="#120f0e"/>',
         '<linearGradient id="bahia" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#0a0908"/>'
         '<stop offset="0.3" stop-color="#1e1a18"/><stop offset="1" stop-color="#1a1615"/></linearGradient>']
    placa_y = Y_REGLETA + 22
    placa_h = 118
    for col, grupos in enumerate(bahias()):
        x = col_x(col)
        s.append(f'<rect x="{f(x)}" y="{Y_REGLETA}" width="{PANEL}" height="{REGLETA}" fill="url(#bahia)"/>')
        px0, px1 = x + 26, x + PANEL - 26
        s.append(f'<rect x="{f(px0 + 1)}" y="{f(placa_y + 2)}" width="{f(px1 - px0)}" height="{placa_h}" rx="2" fill="#000000" fill-opacity="0.55"/>')
        s.append(f'<rect x="{f(px0)}" y="{f(placa_y)}" width="{f(px1 - px0)}" height="{placa_h}" rx="2" fill="{CREMA}"/>')
        s.append(f'<line x1="{f(px0 + 1)}" y1="{f(placa_y + 0.6)}" x2="{f(px1 - 1)}" y2="{f(placa_y + 0.6)}" stroke="#ffffff" stroke-opacity="0.6" stroke-width="1"/>')
        total = sum(g.ancho for g in grupos) + GRUPO_GAP * (len(grupos) - 1)
        gx = px0 + (px1 - px0 - total) / 2
        y0, y1 = placa_y + 14, placa_y + placa_h - 12
        if col == 1:
            # Los dos grupos van bajo un rótulo común
            s.append(trazos('EXTERNAL TREATMENT DEVICES', y0 - 3, ROT_ALTO, MG_BOLD, cx=gx + total / 2, relleno=TINTA))
            y0 += 6
        for g in grupos:
            s += dibujar_grupo(g, gx, y0, y1)
            gx += g.ancho + GRUPO_GAP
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
    c += regleta()
    # Separadores (bajan del armario por la regleta) y costados
    for i in range(1, 4):
        x = col_x(i) - SEP
        c += separador(x, TAPA, ALTO_ARMARIO - TAPA,
                       [Y_PANELES + 44, Y_PANELES + FILA_ARMARIO / 2, Y_PANELES + FILA_ARMARIO - 44, Y_REGLETA + REGLETA / 2], 10 * i)
    c += tabla(0, TAPA, COSTADO, ALTO_ARMARIO - TAPA, True, 101)
    c += tabla(ANCHO - COSTADO, TAPA, COSTADO, ALTO_ARMARIO - TAPA, True, 202)
    # Tapa, con las esquinas de arriba redondeadas
    c += tabla(0, 0, ANCHO, TAPA, False, 303, redondeo=' rx="6"')
    c.append(f'<rect x="0" y="{TAPA - 1}" width="{ANCHO}" height="1.2" fill="#000000" fill-opacity="0.5"/>')
    defs = defs_madera() + [
        '<linearGradient id="franja" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#0c0b0b"/><stop offset="1" stop-color="#1d1a19"/></linearGradient>',
        '<linearGradient id="riel" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#232020"/><stop offset="1" stop-color="#0d0c0c"/></linearGradient>',
    ]
    return documento('armario y regleta', ANCHO, ALTO_ARMARIO, defs, c)


def pupitre():
    c = [f'<rect x="0" y="0" width="{ANCHO}" height="{ALTO_PUPITRE}" fill="#181615"/>']
    y = BORDE_FONDO
    for p, col in PUPITRE.items():
        c.append(hueco(col_x(col), y, PANEL, ALTOS[p]))
    # Juntas a los lados del cuero
    c.append(f'<rect x="{f(col_x(0) + PANEL)}" y="{y}" width="{SEP}" height="{FILA_PUPITRE}" fill="#1f1c1b"/>')
    c.append(f'<rect x="{f(col_x(1) + PANEL)}" y="{y}" width="{SEP}" height="{FILA_PUPITRE}" fill="#1f1c1b"/>')
    # Cuero (punteado de un patrón, sin filtros) y bandeja honda al fondo
    xc = col_x(1)
    c.append(f'<rect x="{f(xc)}" y="{y}" width="{PANEL}" height="{FILA_PUPITRE}" fill="#272423"/>')
    c.append(f'<rect x="{f(xc)}" y="{y}" width="{PANEL}" height="{FILA_PUPITRE}" fill="url(#cuero)"/>')
    c.append(f'<rect x="{f(xc)}" y="{y}" width="{PANEL}" height="84" fill="url(#bandeja)"/>')
    c.append(f'<rect x="{f(xc)}" y="{y + 84}" width="{PANEL}" height="2" fill="#393433"/>')
    c.append(f'<rect x="{f(xc)}" y="{y}" width="{PANEL}" height="12" fill="#000000" fill-opacity="0.45"/>')
    # Separador entre el 6 y el 7, y costados
    c += separador(col_x(3) - SEP, 0, ALTO_PUPITRE, [], 404)
    c += tabla(0, 0, COSTADO, ALTO_PUPITRE, True, 505)
    c += tabla(ANCHO - COSTADO, 0, COSTADO, ALTO_PUPITRE, True, 606)
    defs = defs_madera() + [
        '<pattern id="cuero" width="6" height="6" patternUnits="userSpaceOnUse">'
        '<circle cx="1.5" cy="1.5" r="0.9" fill="#ffffff" fill-opacity="0.04"/>'
        '<circle cx="4.5" cy="4" r="1" fill="#000000" fill-opacity="0.25"/></pattern>',
        '<linearGradient id="bandeja" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#060505"/>'
        '<stop offset="0.7" stop-color="#1a1716"/><stop offset="1" stop-color="#2b2726"/></linearGradient>',
    ]
    return documento('pupitre desplegado', ANCHO, ALTO_PUPITRE, defs, c)


def reposabrazos():
    c = []
    r = 46
    x0, x1 = COSTADO, ANCHO - COSTADO
    c.append(f'<path d="M{x0},0 H{x1} V{f(REPOSA - r)} Q{x1},{REPOSA} {f(x1 - r * 1.3)},{REPOSA} '
             f'H{f(x0 + r * 1.3)} Q{x0},{REPOSA} {x0},{f(REPOSA - r)} Z" fill="url(#acolchado)"/>')
    c.append(f'<rect x="{x0}" y="0" width="{x1 - x0}" height="3" fill="#ffffff" fill-opacity="0.08"/>')
    c += tabla(0, 0, COSTADO, REPOSA, True, 707)
    c += tabla(ANCHO - COSTADO, 0, COSTADO, REPOSA, True, 808)
    defs = defs_madera() + [
        '<linearGradient id="acolchado" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#3a3636"/>'
        '<stop offset="0.35" stop-color="#1c1a1a"/><stop offset="0.9" stop-color="#0b0a0a"/></linearGradient>',
    ]
    return documento('reposabrazos', ANCHO, REPOSA, defs, c)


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
