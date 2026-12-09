# ═══════════════════════════════════════════════════════════════════════════
# Tabla de rótulos de las matrices (paneles 5 y 6), sacada una vez del dibujo
# ═══════════════════════════════════════════════════════════════════════════
#
# Los rótulos de las matrices se maquetaron en Inkscape como <text> en la
# sans-serif negrita del sistema (DejaVu Sans Bold en el equipo del dibujo).
# Este script los lee de los fuentes de ANTES de generar los rótulos
# (git show 258cb76c:design/panels/Panel5/panel5_source.svg, ídem el 6) y deja
# la tabla que usa generar_matrices.py:
#
#   rotulos_panel5.json, rotulos_panel6.json
#   [{"s": texto, "clase": …, "cx": u, "cy": u}                       horizontales
#    {"s": texto, "clase": "apilado", "cx": u, "y0": u, "lineas": [[texto, línea], …]}]
#
# Centros: los del dibujo, con las métricas de DejaVu Sans Bold (coinciden
# con la tinta de la foto a ~0,1 u). Normalizados «como los planos»: las
# cifras de las filas y columnas de numeración, al centro de su casilla entre
# sus líneas; las de una misma fila, a la misma altura. Los verticales (en el
# dibujo, girados) pasan a letras apiladas de pie, alineadas arriba, como en
# la chapa: arranque medido en la foto en el 5, por analogía en el 6.
# Todo en unidades del viewBox (210 × 210). Medidas y porqués:
# module_research/matrices/fuente.md.
#
#   python extraer_rotulos.py viejo5.svg viejo6.svg
#
# Necesita fontTools y numpy, y
# DejaVu Sans Bold instalada.

import json
import math
import os
import re
import sys
import xml.etree.ElementTree as ET

import numpy as np
from fontTools.pens.boundsPen import BoundsPen
from fontTools.ttLib import TTFont

AQUI = os.path.dirname(os.path.abspath(__file__))
DEJAVU = '/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf'

_F = TTFont(DEJAVU)
_GS = _F.getGlyphSet()
_CM = _F.getBestCmap()
_UPM = _F['head'].unitsPerEm


def tinta_dejavu(s, fs):
    """caja de tinta (izq, der, arriba, abajo) de s en DejaVu Sans Bold, origen en la línea base."""
    x = 0.0
    L = T = 1e9
    R = B = -1e9
    k = fs / _UPM
    for c in s:
        g = _GS[_CM[ord(c)]]
        bp = BoundsPen(_GS)
        g.draw(bp)
        if bp.bounds:
            a, b, cc, d = bp.bounds
            L, R = min(L, x + a * k), max(R, x + cc * k)
            T, B = min(T, -d * k), max(B, -b * k)
        x += g.width * k
    return L, R, T, B


def matriz(tr):
    M = np.eye(3)
    for nombre, args in re.findall(r'(\w+)\(([^)]*)\)', tr or ''):
        a = [float(v) for v in re.split(r'[ ,]+', args.strip())]
        if nombre == 'translate':
            T = np.array([[1, 0, a[0]], [0, 1, a[1] if len(a) > 1 else 0], [0, 0, 1]])
        elif nombre == 'scale':
            T = np.array([[a[0], 0, 0], [0, a[1] if len(a) > 1 else a[0], 0], [0, 0, 1]])
        elif nombre == 'rotate':
            t = math.radians(a[0])
            T = np.array([[math.cos(t), -math.sin(t), 0], [math.sin(t), math.cos(t), 0], [0, 0, 1]])
        elif nombre == 'matrix':
            T = np.array([[a[0], a[2], a[4]], [a[1], a[3], a[5]], [0, 0, 1]])
        M = M @ T
    return M


def estilo(e):
    return dict(p.split(':', 1) for p in (e.get('style') or '').replace(' ', '').split(';') if ':' in p)


def tramos(d):
    """segmentos rectos de un trazado (M, L, H, V, Z y la cuerda de las C)."""
    toks = re.findall(r'[A-Za-z]|-?(?:\d+\.?\d*|\.\d+)(?:e-?\d+)?', d)
    i, cmd, x, y, sx, sy, out = 0, None, 0.0, 0.0, 0.0, 0.0, []

    def num():
        nonlocal i
        i += 1
        return float(toks[i - 1])
    while i < len(toks):
        if toks[i].isalpha():
            cmd = toks[i]
            i += 1
        c = cmd
        if c in 'Mm':
            a, b = num(), num()
            if c == 'm':
                a, b = a + x, b + y
            x, y, sx, sy = a, b, a, b
            cmd = 'l' if c == 'm' else 'L'
        elif c in 'Ll':
            a, b = num(), num()
            if c == 'l':
                a, b = a + x, b + y
            out.append((x, y, a, b))
            x, y = a, b
        elif c in 'Hh':
            a = num() + (x if c == 'h' else 0)
            out.append((x, y, a, y))
            x = a
        elif c in 'Vv':
            b = num() + (y if c == 'v' else 0)
            out.append((x, y, x, b))
            y = b
        elif c in 'Zz':
            out.append((x, y, sx, sy))
            x, y = sx, sy
        elif c in 'Cc':
            v = [num() for _ in range(6)]
            if c == 'c':
                v = [v[0] + x, v[1] + y, v[2] + x, v[3] + y, v[4] + x, v[5] + y]
            out.append((x, y, v[4], v[5]))
            x, y = v[4], v[5]
        else:
            raise ValueError(c)
    return out


def leer(fichero):
    """textos (con su centro de tinta y giro) y líneas rectas del fuente."""
    s = re.sub(r'data:image/[^"]*', '', open(fichero, encoding='utf-8').read())
    raiz = ET.fromstring(s.encode())
    textos, V, H = [], [], []

    def recorrer(e, M):
        tag = e.tag.split('}')[1]
        M = M @ matriz(e.get('transform'))
        st = estilo(e)
        if tag == 'text':
            for t in [c for c in e if c.tag.endswith('tspan')] or [e]:
                ts = {**st, **estilo(t)}
                txt = ''.join(t.itertext())
                if not txt.strip() or 'Nubolts' in ts.get('font-family', ''):
                    continue
                fs = float(ts['font-size'].replace('px', ''))
                x, y = float(t.get('x') or e.get('x')), float(t.get('y') or e.get('y'))
                L, R, T, B = tinta_dejavu(txt, fs)
                c = M @ np.array([x + (L + R) / 2, y + (T + B) / 2, 1])
                textos.append(dict(s=txt, cx=c[0], cy=c[1], fs=fs, largo=R - L,
                                   ang=math.degrees(math.atan2(M[1, 0], M[0, 0]))))
            return
        if tag == 'path' and 'font-family' not in st:
            for x0, y0, x1, y1 in tramos(e.get('d')):
                p, q = M @ np.array([x0, y0, 1]), M @ np.array([x1, y1, 1])
                if abs(p[0] - q[0]) < 0.05 and abs(p[1] - q[1]) > 0.05:
                    V.append(((p[0] + q[0]) / 2, min(p[1], q[1]), max(p[1], q[1])))
                elif abs(p[1] - q[1]) < 0.05 and abs(p[0] - q[0]) > 0.05:
                    H.append(((p[1] + q[1]) / 2, min(p[0], q[0]), max(p[0], q[0])))
            return
        for k in e:
            recorrer(k, M)
    recorrer(raiz, np.eye(3))
    return textos, V, H


def casilla(V, H, cx, cy):
    """centro de la casilla (entre las líneas más cercanas) que contiene (cx, cy)."""
    izq = max(v for v, a, b in V if v < cx and a <= cy <= b)
    der = min(v for v, a, b in V if v > cx and a <= cy <= b)
    arr = max(h for h, a, b in H if h < cy and a <= cx <= b)
    aba = min(h for h, a, b in H if h > cy and a <= cx <= b)
    return (izq + der) / 2, (arr + aba) / 2


def clase(t):
    """clase de tamaño del rótulo (las medidas de cada una, en generar_matrices.py)."""
    s, cx, cy, fs = t['s'], t['cx'], t['cy'], t['fs']
    if abs(t['ang']) > 5:
        return 'apilado'
    if fs < 1.0:
        return 'peq'            # Sine/Saw, Pulse/Triangle, Voltage A, Pitch…
    if fs < 1.2:
        return 'med'            # Key 4, Clock
    if s.isdigit():
        if 21.5 < cy < 23.5 or cy > 193:
            return 'col'        # numeración de columnas, arriba y abajo
        if cy > 24 and (22 < cx < 24 or 194 < cx < 195.5):
            return 'fila'       # numeración de filas, izquierda y derecha
        if cy > 24 and cx < 20:
            return 'subnum'     # 1…8 de cada grupo, junto a la numeración de filas
        return 'sub'            # subrótulos de la cabecera (1, 2, 3…)
    if cy < 20 and len(s.strip('[]().')) <= 1:
        return 'sub'            # A, B, Y, [X], ·
    return 'cab'                # cabeceras y nombres de los módulos


# ─── Verticales apilados ──────────────────────────────────────────────────
#
# Arranque (y de la parte de arriba de la primera letra) medido en la foto
# del 5 con medir/ajustar_rotulos.py; las letras, centradas en el x del dibujo.
# Lo que no sigue la regla de «una letra por línea y un espacio, una línea en
# blanco», con sus líneas (en pasos) medidas en la foto.

ARRANQUE_5 = {
    'REVERB': 1.86, 'ECHO A D L': 1.86, 'FILTER BANK': 1.69,
    'ENVELOPE': 3.23, 'FOLLOWER': 3.23, 'PITCH TO VOLTAGE': 1.68,
    'CLOCK': 11.02, 'RESET': 11.02, 'FORWARD': 11.02, 'REVERSE': 11.02, 'STOP': 11.02,
    'FREQUENCY METER': 1.64, 'OSCILLOSCOPE': 0.59,
}
LINEAS_ESPECIALES = {
    # E C H O, una en blanco y A D L más espaciadas (1,4 pasos)
    'ECHO A D L': [['E', 0], ['C', 1], ['H', 2], ['O', 3], ['A', 5], ['D', 6.4], ['L', 7.8]],
    # «TO» en horizontal, a medio camino entre PITCH y VOLTAGE
    'PITCH TO VOLTAGE': [[c, i] for i, c in enumerate('PITCH')] + [['TO', 5.5]]
                        + [[c, 7 + i] for i, c in enumerate('VOLTAGE')],
    # en el 6, sin foto: la barra entre las dos palabras, en su línea
    'BUFFER / INVERTOR': [[c, i] for i, c in enumerate('BUFFER/INVERTOR')],
}


def lineas_apiladas(s):
    if s in LINEAS_ESPECIALES:
        return LINEAS_ESPECIALES[s]
    out, n = [], 0
    for c in s:
        if c != ' ':
            out.append([c, n])
        n += 1
    return out


def tabla(fichero, panel, gemelos=None, paso=None, CLASES=None, desplazamiento=(0, 0)):
    textos, V, H = leer(fichero)
    # el 6 tenía las capas desplazadas respecto a lo publicado (ver
    # generar_matrices.normalizar_6): todo a las coordenadas publicadas
    dx, dy = desplazamiento
    for t in textos:
        t['cx'] -= dx
        t['cy'] -= dy
    V = [(v - dx, a - dy, b - dy) for v, a, b in V]
    H = [(h - dy, a - dx, b - dx) for h, a, b in H]
    filas = []                  # (y del dibujo, y del centro de la casilla) de cada fila
    res = []
    for t in textos:
        c = clase(t)
        e = dict(s=t['s'], clase=c)
        if c in ('col', 'fila'):
            e['cx'], e['cy'] = casilla(V, H, t['cx'], t['cy'])
            if c == 'fila':
                filas.append((t['cy'], e['cy']))
        elif c == 'apilado':
            e['cx'] = t['cx']
            e['lineas'] = lineas_apiladas(t['s'])
            e['_pie'] = t['cy'] + t['largo'] / 2      # donde acaba por abajo
        else:
            e['cx'], e['cy'] = t['cx'], t['cy']
            if c == 'cab' and t['cx'] < 22 and t['cy'] > 24:
                # nombres de la columna izquierda: en la chapa (y en el dibujo)
                # van alineados a la izquierda, no centrados
                e['x0'] = t['cx'] - t['largo'] / 2
        res.append(e)
    # columna de nombres: dos márgenes (los nombres largos, más a la izquierda);
    # cada uno, a la mediana de los suyos, como en un plano
    for margen in ((0, 2.5), (2.5, 6)):
        g = [e for e in res if 'x0' in e and margen[0] <= e['x0'] < margen[1]]
        m = float(np.median([e['x0'] for e in g]))
        for e in g:
            e['x0'] = m
    # subnum: a la altura de la casilla de su fila
    for e in res:
        if e['clase'] == 'subnum':
            e['cy'] = min(filas, key=lambda f: abs(f[0] - e['cy']))[1]
    # subrótulos de la cabecera: los de una misma fila, a la misma altura
    sub = [e for e in res if e['clase'] == 'sub']
    for e in sub:
        vecinos = [o['cy'] for o in sub if abs(o['cy'] - e['cy']) < 0.4]
        e['cy'] = float(np.median(vecinos))
    # apilados: arranque
    for e in res:
        if e['clase'] != 'apilado':
            continue
        if panel == 5:
            e['y0'] = ARRANQUE_5[e['s']]
        else:
            g = [o for o in gemelos if o['s'] == e['s'] and abs(o['cx'] - e['cx']) < 1.5]
            if g:
                e['y0'] = g[0]['y0']                    # la misma columna que en el 5
    if panel == 6:
        # sin foto, por analogía con el 5 (module_research/matrices/fuente.md):
        # - los de los envolventes (debajo de REVERB, ECHO y los tres ENVELOPE
        #   SHAPERS), todos con el mismo arranque, el que deja el más largo
        #   terminando donde terminaba en el dibujo (encima de la fila de casillas);
        # - KEY, junto a las columnas A·C·E y B·D·F, arriba con ellas;
        # - los demás (SEQUENCER, OSCILLOSCOPE, BUFFER / INVERTOR), arriba, a
        #   1 u del marco: a 0,59 (el OSCILLOSCOPE del 5) tocan el marco, y a
        #   1,64 (FREQUENCY METER) SEQUENCER se come VOLTAGE INPUT.
        alto = CLASES['apilado'][0]
        resto = [e for e in res if e['clase'] == 'apilado' and 'y0' not in e]
        env = [e for e in resto if e['cx'] < 80]
        y0 = min(e['_pie'] - e['lineas'][-1][1] * paso - alto for e in env)
        for e in env:
            e['y0'] = y0
        for e in resto:
            if e in env:
                continue
            junto = [o['cy'] for o in res if o['clase'] == 'sub' and abs(o['cx'] - e['cx']) < 4
                     and e['s'] == 'KEY']
            e['y0'] = (min(junto) - CLASES['sub'][0] / 2) if junto else 1.0
    for e in res:
        e.pop('_pie', None)
    for e in res:
        for k in ('cx', 'cy', 'y0', 'x0'):
            if k in e:
                e[k] = round(float(e[k]), 3)
    res.sort(key=lambda e: (e['clase'], e.get('cy', e.get('y0')), e['cx']))
    return res


if __name__ == '__main__':
    sys.path.insert(0, AQUI)
    from generar_matrices import CLASES, DESPLAZAMIENTO_6, PASO_APILADO
    t5 = tabla(sys.argv[1], 5)
    t6 = tabla(sys.argv[2], 6, gemelos=t5, paso=PASO_APILADO, CLASES=CLASES,
               desplazamiento=DESPLAZAMIENTO_6)
    for n, t in ((5, t5), (6, t6)):
        with open(os.path.join(AQUI, f'rotulos_panel{n}.json'), 'w', encoding='utf-8') as fh:
            fh.write('[\n' + ',\n'.join(json.dumps(e, ensure_ascii=False) for e in t) + '\n]\n')
        print(n, len(t), 'rótulos')
