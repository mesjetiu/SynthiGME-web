#!/usr/bin/env python3
# ═══════════════════════════════════════════════════════════════════════════
# Generador del mueble del Synthi 100 (vista general de la web)
# ═══════════════════════════════════════════════════════════════════════════
#
# Dibuja «como los planos» (sin las derivas de las fotos) las piezas del
# mueble, en px de la web (un panel = 760):
#
#   src/assets/panels/mueble_armario.svg      tapa, costados, franja, huecos de
#                                             los paneles 1–4, separadores, riel
#                                             y regleta de conectores
#   src/assets/panels/mueble_pupitre.svg      el pupitre desplegado: costados,
#                                             huecos de 5, 6 y 7, cuero y bandeja
#   src/assets/panels/mueble_reposabrazos.svg el reposabrazos acolchado
#   src/assets/panels/mueble_pie.svg          el pie, de frente: marco negro,
#                                             madera, dos tiradores y ruedas
#
# y el módulo con las proporciones para la web:
#
#   src/assets/js/utils/muebleProporciones.js
#
# Las proporciones salen de design/mueble/proporciones.json: cuando se mida el
# mueble real, se cambian allí y se vuelve a pasar este script.
#
# Madera y cuero de foto (design/mueble/texturas/, que saca texturas.py de las
# fotos del instrumento), como patrones dentro del SVG con un sombreado
# vectorial encima; sin filtros. Rótulos de la regleta en Microgramma a
# trazos: los SVG van como <img> y no suman nodos a la página.
#
# Uso (necesita fontTools, que no viene con el Python del sistema: un entorno
# virtual con él, como para los generadores de design/panels/):
#
#   python design/mueble/generar_mueble.py
#
# Estudio: module_research/mueble/estudio.md

import base64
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
from PIL import Image  # noqa: E402

TEXTURAS = os.path.join(AQUI, 'texturas')
RES_TEXTURAS = 2  # px de la textura por px de la web (texturas.py)

with open(os.path.join(AQUI, 'proporciones.json'), encoding='utf-8') as fh:
    PR = json.load(fh)

PANEL = PR['panel']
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
Y_RIEL = Y_PANELES + PANEL
Y_REGLETA = Y_RIEL + RIEL
ALTO_ARMARIO = Y_REGLETA + REGLETA
BORDE_FONDO = PR['pupitre']['bordeFondo']
BORDE_FRENTE = PR['pupitre']['bordeFrente']
# El pupitre no va en columnas: matriz 5, cuero, matriz 6, junta y panel 7, de
# costado a costado (proporciones.json, «_pupitre»)
MATRIZ = PR['pupitre']['matriz']
CUERO = PR['pupitre']['cuero']
JUNTA = PR['pupitre']['junta']
PANEL7 = PR['pupitre']['panel7']
assert MATRIZ * 2 + CUERO + JUNTA + PANEL7 == ANCHO - 2 * COSTADO, 'el pupitre no llena el ancho del armario'
X_P5 = COSTADO
X_CUERO = X_P5 + MATRIZ
X_P6 = X_CUERO + CUERO
X_JUNTA = X_P6 + MATRIZ
X_P7 = X_JUNTA + JUNTA
ALTO_PUPITRE = BORDE_FONDO + MATRIZ + BORDE_FRENTE
REPOSA = PR['reposabrazos']
# El pie: de costado a costado por dentro, como el cuero del reposabrazos
PIE = PR['pie']
ANCHO_PIE = ANCHO - 2 * COSTADO
ALTO_PIE = PIE['alto']
ALTO_MADERA_PIE = ALTO_PIE - PIE['cabecero'] - PIE['marco'] - PIE['ruedas']
# La regleta va hundida: un plano a FONDO por detrás de la cara de los paneles,
# visto con la cámara de la web (perspectiva P, mirando al centro del borde de
# atrás del pupitre, que es el punto de fuga) se encoge hacia ese punto
P = PR['perspectiva']
FONDO = PR['regletaFondo']
S_FONDO = P / (P + FONDO)

# Colores (los de la maqueta, que a Carlos le gustaron)
MADERA = '#5b2f1e'
MADERA_CLARA = '#7a4229'
MADERA_OSCURA = '#3b1d13'
NEGRO = '#1e1e20'  # neutro, como el de la foto (los negros de allí no tiran a marrón)
HUECO = '#0b0a0a'
CREMA = '#e9e4d8'
PLACA = '#e8e4e0'  # la de los paneles (--synthi-bg-color)
TINTA = '#222222'


def col_x(col):
    """x del borde izquierdo del panel de la columna col (0..3)."""
    return COSTADO + col * PASO


# ─── Madera ───────────────────────────────────────────────────────────────

def textura(nombre):
    """(data: URL, ancho, alto) de una textura, en px de la web."""
    ruta = os.path.join(TEXTURAS, f'{nombre}.jpg')
    with Image.open(ruta) as im:
        w, h = im.size
    with open(ruta, 'rb') as fh:
        datos = base64.b64encode(fh.read()).decode('ascii')
    return f'data:image/jpeg;base64,{datos}', w / RES_TEXTURAS, h / RES_TEXTURAS


# Variantes de cada patrón de madera, desplazadas: dos tablas vecinas no se repiten
VARIANTES = 5


def defs_patron(id_, nombre):
    url, w, h = textura(nombre)
    defs = [f'<pattern id="{id_}0" patternUnits="userSpaceOnUse" width="{f(w)}" height="{f(h)}">'
            f'<image href="{url}" width="{f(w)}" height="{f(h)}" preserveAspectRatio="none"/></pattern>']
    for i in range(1, VARIANTES):
        defs.append(f'<pattern id="{id_}{i}" href="#{id_}0" x="{f(w * i * 0.37)}" y="{f(h * i * 0.61)}"/>')
    return defs


def defs_madera():
    return defs_patron('foto-madera-v', 'madera_v') + defs_patron('foto-madera-h', 'madera_h') + [
        # Sombreado de una tabla vertical (costados, separadores): cantos más
        # oscuros y un brillo suave, como un canto redondeado barnizado
        '<linearGradient id="madera-v" x1="0" y1="0" x2="1" y2="0">'
        '<stop offset="0" stop-color="#000000" stop-opacity="0.55"/>'
        '<stop offset="0.25" stop-color="#ffffff" stop-opacity="0.07"/>'
        '<stop offset="0.6" stop-color="#000000" stop-opacity="0"/>'
        '<stop offset="1" stop-color="#000000" stop-opacity="0.5"/></linearGradient>',
        # La tapa: luz arriba, sombra abajo
        '<linearGradient id="madera-h" x1="0" y1="0" x2="0" y2="1">'
        '<stop offset="0" stop-color="#ffffff" stop-opacity="0.12"/>'
        '<stop offset="0.45" stop-color="#000000" stop-opacity="0"/>'
        '<stop offset="1" stop-color="#000000" stop-opacity="0.5"/></linearGradient>',
        # Canal de aluminio negro
        '<linearGradient id="canal" x1="0" y1="0" x2="1" y2="0">'
        '<stop offset="0" stop-color="#121213"/><stop offset="0.5" stop-color="#2c2c2e"/>'
        '<stop offset="1" stop-color="#121213"/></linearGradient>',
        '<radialGradient id="tornillo" cx="0.35" cy="0.35" r="0.7">'
        '<stop offset="0" stop-color="#eeeeee"/><stop offset="0.6" stop-color="#8a8a8a"/>'
        '<stop offset="1" stop-color="#444444"/></radialGradient>',
        # Sombra dentro de un hueco (más oscuro arriba, donde le tapa la franja)
        '<linearGradient id="hueco" x1="0" y1="0" x2="0" y2="1">'
        '<stop offset="0" stop-color="#050404"/><stop offset="0.12" stop-color="#0d0c0b"/>'
        '<stop offset="1" stop-color="#141211"/></linearGradient>',
    ]


def tabla(x, y, w, h, vertical=True, semilla=1, redondeo=''):
    """Una tabla de madera: la textura de foto y su sombreado encima."""
    v = 'v' if vertical else 'h'
    caja = f'x="{f(x)}" y="{f(y)}" width="{f(w)}" height="{f(h)}"'
    return [f'<rect {caja} fill="url(#foto-madera-{v}{semilla % VARIANTES})"{redondeo}/>',
            f'<rect {caja} fill="url(#madera-{v})"{redondeo}/>']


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
ETIQUETA = 124      # ancho de la etiqueta del Gabinete, sobre MAINS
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


def etiqueta_gabinete(x, y, ancho, sombra=True):
    """La etiqueta de papel del Gabinete, la que lleva el de Cuenca (trazar_etiqueta.py): (x, y) arriba a la izquierda."""
    with open(os.path.join(AQUI, 'etiqueta-gabinete', 'etiqueta.svg'), encoding='utf-8') as fh:
        svg = fh.read()
    w, h = (float(v) for v in re.search(r'viewBox="0 0 (\S+) (\S+)"', svg).groups())
    e = ancho / w
    dentro = svg[svg.index('>') + 1:svg.rindex('</svg>')].strip()
    papel = [f'<rect x="{f(x + 1.8 * e)}" y="{f(y + 1.8 * e)}" width="{f(ancho)}" height="{f(h * e)}" fill="#000000" fill-opacity="0.3"/>'] if sombra else []
    return papel + [f'<g transform="translate({f(x)} {f(y)}) scale({e:.5f})">{dentro}</g>']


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


def regleta(sombra=True):
    """La regleta, en su plano (hundido): fondo, placas y sus separadores.
    Sin `sombra`, con la luz de los paneles (el armario plano del modo zoom)."""
    s = [f'<rect x="{COSTADO}" y="{Y_REGLETA}" width="{ANCHO - 2 * COSTADO}" height="{REGLETA}" fill="#120f0e"/>',
         '<linearGradient id="bahia" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#0a0908"/>'
         '<stop offset="0.3" stop-color="#1e1a18"/><stop offset="1" stop-color="#1a1615"/></linearGradient>']
    # Las placas suben hasta el riel, como las de verdad: lisas por arriba, con los recuadros abajo
    placa_y = Y_REGLETA
    placa_h = 140
    for col, grupos in enumerate(bahias()):
        x = col_x(col)
        s.append(f'<rect x="{f(x)}" y="{Y_REGLETA}" width="{PANEL}" height="{REGLETA}" fill="url(#bahia)"/>')
        px0, px1 = x + 26, x + PANEL - 26
        s.append(f'<rect x="{f(px0 + 1)}" y="{f(placa_y + 2)}" width="{f(px1 - px0)}" height="{placa_h}" rx="2" fill="#000000" fill-opacity="0.55"/>')
        s.append(f'<rect x="{f(px0)}" y="{f(placa_y)}" width="{f(px1 - px0)}" height="{placa_h}" rx="2" fill="{CREMA}"/>')
        s.append(f'<line x1="{f(px0 + 1)}" y1="{f(placa_y + 0.6)}" x2="{f(px1 - 1)}" y2="{f(placa_y + 0.6)}" stroke="#ffffff" stroke-opacity="0.6" stroke-width="1"/>')
        total = sum(g.ancho for g in grupos) + GRUPO_GAP * (len(grupos) - 1)
        gx = px0 + (px1 - px0 - total) / 2
        y0, y1 = placa_y + 36, placa_y + placa_h - 12
        if col == 1:
            # Los dos grupos van bajo un rótulo común
            s.append(trazos('EXTERNAL TREATMENT DEVICES', y0 - 3, ROT_ALTO, MG_BOLD, cx=gx + total / 2, relleno=TINTA))
            y0 += 6
        for g in grupos:
            # Los de la luz y MAINS son más bajos (fotos/13): encima va la etiqueta del Gabinete
            s += dibujar_grupo(g, gx, y0 + (22 if g.rotulo in ('PANEL', 'MAINS') else 0), y1)
            gx += g.ancho + GRUPO_GAP
        if col == 3:
            s += etiqueta_gabinete(gx - GRUPO_GAP - ETIQUETA - 22, placa_y + 7, ETIQUETA)
    # Sus separadores, que se meten con ella
    for i in range(1, 4):
        s += separador(col_x(i) - SEP, Y_REGLETA, REGLETA, [Y_REGLETA + REGLETA / 2], 40 + i)
    if sombra:
        s.append(f'<rect x="{COSTADO}" y="{Y_REGLETA}" width="{ANCHO - 2 * COSTADO}" height="{REGLETA}" fill="url(#sombra-regleta)"/>')
    return s


def hueco_de_la_regleta():
    """La regleta hundida y lo que se ve del hueco: su plano encogido hacia el
    punto de fuga, el techo (la cara de abajo del riel) y los lados de dentro
    de los costados, que fugan al mismo punto."""
    ox, oy = ANCHO / 2, ALTO_ARMARIO
    fondo = lambda x, y: (ox + (x - ox) * S_FONDO, oy + (y - oy) * S_FONDO)
    x0, x1, y0 = COSTADO, ANCHO - COSTADO, Y_REGLETA
    (bx0, by), (bx1, _) = fondo(x0, y0), fondo(x1, y0)
    s = [f'<g transform="translate({f(ox)} {f(oy)}) scale({S_FONDO:.6f}) translate({f(-ox)} {f(-oy)})">']
    s += regleta()
    s.append('</g>')
    # Techo del hueco, en sombra
    s.append(f'<path d="M{f(x0)},{f(y0)} H{f(x1)} L{f(bx1)},{f(by)} H{f(bx0)} Z" fill="#0b0b0c"/>')
    # Lados: la cara de dentro de cada costado, madera en sombra, más oscura al fondo
    for xa, xb, semilla in ((x0, bx0, 707), (x1, bx1, 808)):
        d = f'M{f(xa)},{f(y0)} L{f(xb)},{f(by)} V{f(oy)} H{f(xa)} Z'
        s.append(f'<path d="{d}" fill="url(#foto-madera-v{semilla % VARIANTES})"/>')
        s.append(f'<path d="{d}" fill="url(#{"lado-izq" if xa < ox else "lado-der"})"/>')
    return s


# ─── Las tres piezas ──────────────────────────────────────────────────────

def usadas(defs, cuerpo):
    """Sólo las definiciones a las que se llega desde el cuerpo: las texturas
    pesan, y cada pieza usa unas pocas."""
    ids = {d: m.group(1) for d in defs if (m := re.search(r' id="([^"]+)"', d))}
    vivas, texto = set(), cuerpo
    while True:
        nuevas = {d for d, i in ids.items() if d not in vivas and (f'#{i})' in texto or f'"#{i}"' in texto)}
        if not nuevas:
            return [d for d in defs if d in vivas or d not in ids]
        vivas |= nuevas
        texto += ''.join(nuevas)


def documento(nombre, ancho, alto, defs, cuerpo):
    # Los rótulos de piezas_svg llevan inkscape:label, que aquí sobra (y sin
    # declarar el espacio de nombres el SVG no carga como <img>)
    cuerpo = [re.sub(r' inkscape:label="[^"]*"', '', c) for c in cuerpo]
    defs = usadas(defs, '\n'.join(cuerpo))
    return (f'<?xml version="1.0" encoding="UTF-8"?>\n'
            f'<!-- Mueble del Synthi 100 ({nombre}). Generado por design/mueble/generar_mueble.py: no editar a mano. -->\n'
            f'<svg xmlns="http://www.w3.org/2000/svg" width="{f(ancho)}" height="{f(alto)}" viewBox="0 0 {f(ancho)} {f(alto)}">\n'
            f'<defs>{"".join(defs)}</defs>\n' + '\n'.join(cuerpo) + '\n</svg>\n')


def armario(plano=False):
    """El armario con la regleta. Con `plano`, la del modo zoom (design/zoom-general/
    ESTUDIO.md): la regleta de frente, sin hundir ni sombra, sin nada en fuga."""
    c = []
    # Fondo negro del armario y huecos de los paneles
    c.append(f'<rect x="0" y="{TAPA}" width="{ANCHO}" height="{ALTO_ARMARIO - TAPA}" fill="{NEGRO}"/>')
    c.append(f'<rect x="{COSTADO}" y="{TAPA}" width="{ANCHO - 2 * COSTADO}" height="{FRANJA}" fill="url(#franja)"/>')
    for col in range(4):
        c.append(hueco(col_x(col), Y_PANELES, PANEL, PANEL))
    c += regleta(sombra=False) if plano else hueco_de_la_regleta()
    # Separadores: acaban en el riel, que pasa por delante de costado a costado
    for i in range(1, 4):
        x = col_x(i) - SEP
        c += separador(x, TAPA, Y_REGLETA - TAPA,
                       [Y_PANELES + 44, Y_PANELES + PANEL / 2, Y_PANELES + PANEL - 44], 10 * i)
    c.append(f'<rect x="{COSTADO}" y="{Y_RIEL}" width="{ANCHO - 2 * COSTADO}" height="{RIEL}" fill="url(#riel)"/>')
    c.append(f'<line x1="{COSTADO}" y1="{Y_RIEL + 0.5}" x2="{ANCHO - COSTADO}" y2="{Y_RIEL + 0.5}" stroke="#000000"/>')
    c += tabla(0, TAPA, COSTADO, ALTO_ARMARIO - TAPA, True, 101)
    c += tabla(ANCHO - COSTADO, TAPA, COSTADO, ALTO_ARMARIO - TAPA, True, 202)
    # Tapa, con las esquinas de arriba redondeadas
    c += tabla(0, 0, ANCHO, TAPA, False, 303, redondeo=' rx="6"')
    c.append(f'<rect x="0" y="{TAPA - 1}" width="{ANCHO}" height="1.2" fill="#000000" fill-opacity="0.5"/>')
    defs = defs_madera() + [
        '<linearGradient id="franja" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#101011"/><stop offset="1" stop-color="#252527"/></linearGradient>',
        '<linearGradient id="riel" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#38383a"/><stop offset="1" stop-color="#1a1a1b"/></linearGradient>',
        # La regleta, hundida bajo el riel, en sombra (en la foto sus placas están
        # a la mitad de brillo que los paneles); más oscura arriba, bajo el riel
        '<linearGradient id="sombra-regleta" x1="0" y1="0" x2="0" y2="1">'
        '<stop offset="0" stop-color="#000000" stop-opacity="0.62"/>'
        '<stop offset="1" stop-color="#000000" stop-opacity="0.4"/></linearGradient>',
        # Los lados de dentro de los costados: oscuros, más hacia el fondo
        '<linearGradient id="lado-izq" x1="0" y1="0" x2="1" y2="0">'
        '<stop offset="0" stop-color="#000000" stop-opacity="0.55"/>'
        '<stop offset="1" stop-color="#000000" stop-opacity="0.85"/></linearGradient>',
        '<linearGradient id="lado-der" x1="1" y1="0" x2="0" y2="0">'
        '<stop offset="0" stop-color="#000000" stop-opacity="0.55"/>'
        '<stop offset="1" stop-color="#000000" stop-opacity="0.85"/></linearGradient>',
    ]
    return documento('armario y regleta' + (' (plano)' if plano else ''), ANCHO, ALTO_ARMARIO, defs, c)


def pupitre():
    # Toda la superficie es cuero (de foto), algo más oscuro que la zona del medio
    c = [f'<rect x="0" y="0" width="{ANCHO}" height="{ALTO_PUPITRE}" fill="url(#foto-cuero0)"/>',
         f'<rect x="0" y="0" width="{ANCHO}" height="{ALTO_PUPITRE}" fill="#000000" fill-opacity="0.15"/>']
    y = BORDE_FONDO
    c.append(hueco(X_P5, y, MATRIZ, MATRIZ))
    c.append(hueco(X_P6, y, MATRIZ, MATRIZ))
    # El 7 es tan alto como las matrices y más estrecho: el panel (cuadrado) va
    # abajo, y arriba sigue su placa lisa
    c.append(hueco(X_P7, y + MATRIZ - PANEL7, PANEL7, PANEL7))
    c.append(f'<rect x="{f(X_P7)}" y="{y}" width="{PANEL7}" height="{MATRIZ - PANEL7}" fill="{PLACA}"/>')
    c.append(f'<rect x="{f(X_P7)}" y="{y}" width="{PANEL7}" height="1.5" fill="#ffffff" fill-opacity="0.5"/>')
    # Junta entre el 6 y el 7: una ranura oscura, sin madera
    c.append(f'<rect x="{f(X_JUNTA)}" y="{y}" width="{JUNTA}" height="{MATRIZ}" fill="{HUECO}"/>')
    # Cuero entre las matrices, con la bandeja honda al fondo
    c.append(f'<rect x="{f(X_CUERO)}" y="{y}" width="{CUERO}" height="{MATRIZ}" fill="url(#foto-cuero1)"/>')
    c.append(f'<rect x="{f(X_CUERO)}" y="{y}" width="{CUERO}" height="84" fill="url(#bandeja)"/>')
    c.append(f'<rect x="{f(X_CUERO)}" y="{y + 84}" width="{CUERO}" height="2" fill="#393433"/>')
    c.append(f'<rect x="{f(X_CUERO)}" y="{y}" width="{CUERO}" height="12" fill="#000000" fill-opacity="0.45"/>')
    # Costados
    c += tabla(0, 0, COSTADO, ALTO_PUPITRE, True, 505)
    c += tabla(ANCHO - COSTADO, 0, COSTADO, ALTO_PUPITRE, True, 606)
    c = ['<g clip-path="url(#esquinas)">', *c, '</g>']
    w, h, e = ANCHO, ALTO_PUPITRE, PUNTA['esquina']
    defs = defs_madera() + defs_patron('foto-cuero', 'cuero') + [
        # La esquina de delante de cada costado, redondeada; la acaba la punta (reposabrazos)
        f'<clipPath id="esquinas"><path d="M0,0 H{w} V{h - 70} Q{w},{h - 24} {w - e},{h} '
        f'H{e} Q0,{h - 24} 0,{h - 70} Z"/></clipPath>',
        '<linearGradient id="bandeja" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#060505"/>'
        '<stop offset="0.7" stop-color="#1a1716"/><stop offset="1" stop-color="#2b2726"/></linearGradient>',
    ]
    return documento('pupitre desplegado', ANCHO, ALTO_PUPITRE, defs, c)


# La punta de los costados, vista de frente (estudio.md, «El remate de los costados»): la esquina
# de arriba redondeada, el canto a plomo, y el final antes que el cuero
PUNTA = {'esquina': 5, 'alto': 0.87}


def punta(derecha):
    """El remate de un costado, junto al reposabrazos."""
    e, b = PUNTA['esquina'], REPOSA * PUNTA['alto']
    x = (lambda v: ANCHO - v) if derecha else (lambda v: v)   # v: desde el borde de fuera
    lado = 'der' if derecha else 'izq'
    contorno = (f'M{f(x(e))},0 V{f(b - 4)} Q{f(x(e))},{f(b)} {f(x(e + 4))},{f(b)} '
                f'H{f(x(COSTADO + 40))} V0 Z')
    s = [f'<clipPath id="punta-{lado}"><path d="{contorno}"/></clipPath>',
         f'<g clip-path="url(#punta-{lado})">',
         # La cara de dentro, en sombra: asoma por donde el cuero se redondea
         f'<rect x="{f(min(x(COSTADO - 4), x(COSTADO + 40)))}" y="0" width="44" height="{f(b)}" fill="{MADERA_OSCURA}"/>',
         f'<rect x="{f(min(x(COSTADO - 4), x(COSTADO + 40)))}" y="0" width="44" height="{f(b)}" fill="#000000" fill-opacity="0.55"/>']
    s += tabla(ANCHO - COSTADO if derecha else 0, 0, COSTADO, REPOSA, True, 808 if derecha else 707)
    # El doblez, que coge la luz, y la sombra del final
    s.append(f'<rect x="{f(min(x(0), x(COSTADO + 40)))}" y="0" width="{COSTADO + 40}" height="{f(b)}" fill="url(#luz-punta)"/>')
    s.append('</g>')
    return s


def reposabrazos():
    x0, x1 = COSTADO, ANCHO - COSTADO
    h = REPOSA
    # El cojín: redondo por los extremos, más abierto por abajo, y por debajo de la madera
    contorno = (f'M{x0 + 34},0 H{x1 - 34} C{x1 - 10},0 {x1},8 {x1},26 V{f(h * 0.62)} '
                f'C{x1},{f(h * 0.88)} {x1 - 40},{h} {x1 - 110},{h} H{x0 + 110} '
                f'C{x0 + 40},{h} {x0},{f(h * 0.88)} {x0},{f(h * 0.62)} V26 C{x0},8 {x0 + 10},0 {x0 + 34},0 Z')
    c = punta(False) + punta(True)
    c.append(f'<path d="{contorno}" fill="url(#foto-cuero0)"/>')
    c.append(f'<path d="{contorno}" fill="url(#acolchado)"/>')
    # El bulto del cojín se vuelve también hacia los lados
    c.append(f'<path d="{contorno}" fill="url(#extremos)"/>')
    c.append(f'<rect x="{x0 + 30}" y="0" width="{x1 - x0 - 60}" height="3" fill="#ffffff" fill-opacity="0.08"/>')
    defs = defs_madera() + defs_patron('foto-cuero', 'cuero') + [
        '<linearGradient id="luz-punta" x1="0" y1="0" x2="0" y2="1">'
        '<stop offset="0" stop-color="#ffd9b8" stop-opacity="0.22"/>'
        '<stop offset="0.07" stop-color="#ffd9b8" stop-opacity="0.12"/>'
        '<stop offset="0.3" stop-color="#ffd9b8" stop-opacity="0"/>'
        '<stop offset="0.75" stop-color="#000000" stop-opacity="0"/>'
        '<stop offset="1" stop-color="#000000" stop-opacity="0.4"/></linearGradient>',
        f'<linearGradient id="extremos" gradientUnits="userSpaceOnUse" x1="{x0}" y1="0" x2="{x1}" y2="0">'
        f'<stop offset="0" stop-color="#000000" stop-opacity="0.6"/>'
        f'<stop offset="{40 / (x1 - x0):.4f}" stop-color="#000000" stop-opacity="0"/>'
        f'<stop offset="{1 - 40 / (x1 - x0):.4f}" stop-color="#000000" stop-opacity="0"/>'
        f'<stop offset="1" stop-color="#000000" stop-opacity="0.6"/></linearGradient>',
        # El acolchado: brillo arriba, el bulto que se oscurece hacia el canto
        '<linearGradient id="acolchado" x1="0" y1="0" x2="0" y2="1">'
        '<stop offset="0" stop-color="#ffffff" stop-opacity="0.10"/>'
        '<stop offset="0.3" stop-color="#ffffff" stop-opacity="0.16"/>'
        '<stop offset="0.55" stop-color="#ffffff" stop-opacity="0.04"/>'
        '<stop offset="1" stop-color="#000000" stop-opacity="0.5"/></linearGradient>',
    ]
    return documento('reposabrazos', ANCHO, REPOSA, defs, c)


def rueda(cx, y, alto):
    """Una rueda giratoria vista de frente: la horquilla y el canto de la rueda."""
    w = alto * 0.5
    return [f'<rect x="{f(cx - w * 0.9)}" y="{f(y)}" width="{f(w * 1.8)}" height="{f(alto * 0.34)}" rx="3" fill="#232325"/>',
            f'<rect x="{f(cx - w / 2)}" y="{f(y + alto * 0.16)}" width="{f(w)}" height="{f(alto * 0.84)}" rx="{f(w * 0.42)}" fill="url(#rueda)"/>']


def pie():
    """El pie de Cuenca, de frente (estudio.md, «Fotos de Cuenca en internet»): la madera corrida,
    con la veta vertical, dentro de un marco negro; un tirador vertical cerca de cada extremo; y
    debajo, las ruedas. Sin junta en el centro: cómo se abre no se sabe. Va en sombra, bajo el
    reposabrazos, que vuela por delante."""
    marco, cabecero, ruedas = PIE['marco'], PIE['cabecero'], PIE['ruedas']
    tir = PIE['tirador']
    w, h = ANCHO_PIE, ALTO_PIE
    y_base = h - ruedas
    mx0, mx1, my0, my1 = marco, w - marco, cabecero, cabecero + ALTO_MADERA_PIE
    c = []
    # Las ruedas, detrás del marco; las de atrás, más adentro y en sombra
    for cx in (marco * 0.55, w - marco * 0.55):
        c += rueda(cx, y_base - 6, ruedas + 6)
    c.append(f'<rect x="0" y="{f(y_base)}" width="{f(w)}" height="{f(ruedas)}" fill="url(#bajo-el-pie)"/>')
    # El marco: negro mate, con el escalón de los montantes
    c.append(f'<rect x="0" y="0" width="{f(w)}" height="{f(y_base)}" fill="#19191b"/>')
    escalon = marco * 0.3
    for x, lado in ((0, 1), (w, -1)):
        c.append(f'<rect x="{f(min(x, x + lado * escalon))}" y="0" width="{f(escalon)}" height="{f(y_base)}" fill="#202023"/>')
        c.append(f'<rect x="{f(x + lado * escalon - 1)}" y="0" width="2" height="{f(y_base)}" fill="#000000" fill-opacity="0.6"/>')
    c.append(f'<rect x="0" y="{f(y_base - 3)}" width="{f(w)}" height="3" fill="#000000" fill-opacity="0.55"/>')
    # La madera: dos vetas de distinto paso, una sobre otra, para que no se vea el dibujo repetido,
    # y hojas de chapa de anchos y tonos distintos
    caja = f'x="{f(mx0)}" y="{f(my0)}" width="{f(mx1 - mx0)}" height="{f(my1 - my0)}"'
    c.append(f'<rect {caja} fill="url(#foto-madera-v0)"/>')
    c.append(f'<rect {caja} fill="url(#foto-madera-pie)" fill-opacity="0.5"/>')
    azar = random.Random(1977)
    x = mx0
    while x < mx1 - 1:
        ancho_hoja = min(mx1 - x, azar.uniform(170, 330))
        tono = azar.uniform(-0.06, 0.05)
        c.append(f'<rect x="{f(x)}" y="{f(my0)}" width="{f(ancho_hoja)}" height="{f(my1 - my0)}" '
                 f'fill="{"#000000" if tono < 0 else "#ffffff"}" fill-opacity="{abs(tono):.3f}"/>')
        x += ancho_hoja
    # Hundida en el marco: la sombra del canto de arriba y de los lados
    c.append(f'<rect {caja} fill="url(#luz-madera-pie)"/>')
    c.append(f'<rect x="{f(mx0)}" y="{f(my0)}" width="{f(mx1 - mx0)}" height="14" fill="#000000" fill-opacity="0.55"/>')
    for x in (mx0, mx1 - 6):
        c.append(f'<rect x="{f(x)}" y="{f(my0)}" width="6" height="{f(my1 - my0)}" fill="#000000" fill-opacity="0.45"/>')
    c.append(f'<rect x="{f(mx0)}" y="{f(my1 - 2)}" width="{f(mx1 - mx0)}" height="2" fill="#ffffff" fill-opacity="0.06"/>')
    # Los tiradores: negros, en relieve y de puntas redondeadas
    ty = my0 + (ALTO_MADERA_PIE - tir['largo']) / 2
    for cx in (mx0 + tir['alBorde'], mx1 - tir['alBorde']):
        tx, r = cx - tir['grueso'] / 2, tir['grueso'] / 2
        c.append(f'<rect x="{f(tx + 7)}" y="{f(ty + 6)}" width="{tir["grueso"]}" height="{tir["largo"]}" rx="{f(r)}" fill="#000000" fill-opacity="0.45"/>')
        c.append(f'<rect x="{f(tx)}" y="{f(ty)}" width="{tir["grueso"]}" height="{tir["largo"]}" rx="{f(r)}" fill="url(#tirador)"/>')
    # La sombra del reposabrazos sobre todo el frente: más oscuro arriba
    c.append(f'<rect x="0" y="0" width="{f(w)}" height="{f(y_base)}" fill="url(#sombra-pie)"/>')
    url, tw, th = textura('madera_v')
    defs = defs_patron('foto-madera-v', 'madera_v') + [
        # La misma veta, más ancha y más larga: otro paso (64 × 230 px frente a 45 × 121)
        f'<pattern id="foto-madera-pie" patternUnits="userSpaceOnUse" width="{f(tw)}" height="{f(th)}" '
        f'patternTransform="translate(17 40) scale(1.43 1.9)"><image href="{url}" width="{f(tw)}" height="{f(th)}" preserveAspectRatio="none"/></pattern>',
        '<linearGradient id="luz-madera-pie" x1="0" y1="0" x2="0" y2="1">'
        '<stop offset="0" stop-color="#000000" stop-opacity="0.14"/>'
        '<stop offset="1" stop-color="#000000" stop-opacity="0.34"/></linearGradient>',
        '<linearGradient id="sombra-pie" x1="0" y1="0" x2="0" y2="1">'
        '<stop offset="0" stop-color="#000000" stop-opacity="0.65"/>'
        '<stop offset="0.08" stop-color="#000000" stop-opacity="0.41"/>'
        '<stop offset="0.16" stop-color="#000000" stop-opacity="0.21"/>'
        '<stop offset="0.25" stop-color="#000000" stop-opacity="0.07"/>'
        '<stop offset="0.34" stop-color="#000000" stop-opacity="0"/></linearGradient>',
        '<linearGradient id="tirador" x1="0" y1="0" x2="1" y2="0">'
        '<stop offset="0" stop-color="#2c2c2f"/><stop offset="0.35" stop-color="#151516"/>'
        '<stop offset="1" stop-color="#070707"/></linearGradient>',
        '<linearGradient id="rueda" x1="0" y1="0" x2="1" y2="0">'
        '<stop offset="0" stop-color="#0c0c0d"/><stop offset="0.4" stop-color="#2e2e31"/>'
        '<stop offset="1" stop-color="#0a0a0b"/></linearGradient>',
        # Bajo la base no llega la luz
        '<linearGradient id="bajo-el-pie" x1="0" y1="0" x2="0" y2="1">'
        '<stop offset="0" stop-color="#000000" stop-opacity="0.85"/>'
        '<stop offset="1" stop-color="#000000" stop-opacity="0.35"/></linearGradient>',
    ]
    return documento('pie', w, h, defs, c)


def modulo_js():
    datos = {k: v for k, v in PR.items() if not k.startswith('_')}
    return ('// Generado por design/mueble/generar_mueble.py desde design/mueble/proporciones.json.\n'
            '// No editar a mano: cambiar la tabla y volver a pasar el generador.\n'
            '// Proporciones del mueble del Synthi 100 en px de la web (un panel = 760).\n\n'
            f'export const PROPORCIONES_MUEBLE = Object.freeze({json.dumps(datos, indent=2, ensure_ascii=False)});\n')


def main():
    salida = os.path.join(RAIZ, 'src', 'assets', 'panels')
    for nombre, svg in (('mueble_armario.svg', armario()), ('mueble_armario_plano.svg', armario(plano=True)),
                        ('mueble_pupitre.svg', pupitre()),
                        ('mueble_reposabrazos.svg', reposabrazos()), ('mueble_pie.svg', pie())):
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
