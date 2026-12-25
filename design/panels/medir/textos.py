#!/usr/bin/env python3
"""Los textos de un fondo ya optimizado, por su tinta y sin navegador, en px del panel (760×760):
cada rótulo contra el mando que tiene debajo, y cada título calado contra su barra negra.

    python3 design/panels/medir/textos.py [tabla.csv] [umbral]        (necesita fontTools)

Los centros de los mandos los lee de la última tabla de pagina.mjs (mandos-*.csv). Columnas de la tabla:
  rótulo:  dx = centro de la tinta − eje del mando;  alto = centro del mando − línea de base;  dy = lo que
           ese alto se aparta del de los rótulos iguales de su panel (su mediana)
  título:  dx = centro de la tinta − centro de la barra;  alto = aire bajo las letras;  dy = lo que el centro
           de las mayúsculas se aparta del de la barra (+ abajo)"""
import csv
import glob
import os
import re
import sys
from statistics import median
import xml.etree.ElementTree as ET

AQUI = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, os.path.join(AQUI, '..'))
from piezas_svg import MG_BOLD, MG_MEDIUM  # noqa: E402

RAIZ = os.path.join(AQUI, '../../..')


def leer(n):
    """(textos, barras) de un panel: textos {s, x0, x1, base, cap} y barras con sus textos dentro."""
    svg = open(os.path.join(RAIZ, f'src/assets/panels/panel{n}_bg.svg'), encoding='utf-8').read()
    raiz = ET.fromstring(svg)
    for e in raiz.iter():
        e.tag = re.sub(r'\{.*?\}', '', e.tag)
    clases = {c: dict(p.split(':', 1) for p in r.split(';') if ':' in p)
              for c, r in re.findall(r'\.([\w-]+)\{([^}]*)\}', svg)}
    ids = {e.get('id'): e for e in raiz.iter() if e.get('id')}

    def estilo(e, h):
        h = dict(h)
        for c in (e.get('class') or '').split():
            h.update(clases.get(c, {}))
        h.update({k: v for k, v in e.attrib.items() if k in ('font-size', 'font-weight', 'letter-spacing')})
        h.update(dict(p.split(':', 1) for p in (e.get('style') or '').split(';') if ':' in p))
        return h

    def tinta(e, h, m):
        s = ''.join(e.itertext())
        px = lambda k: float(re.sub('px', '', h.get(k, '0')) or 0)  # noqa: E731
        fu = MG_BOLD if h.get('font-weight') in ('bold', '700') else MG_MEDIUM
        a, b = fu.tinta(s, px('font-size'), px('letter-spacing'))
        x, y = float(e.get('x', 0)), float(e.get('y', 0))
        ex, tx, ey, ty = m
        return {'s': s, 'x0': (x + a) * ex + tx, 'x1': (x + b) * ex + tx, 'base': y * ey + ty, 'cap': fu.cap * px('font-size') * ey}

    def mover(m, t):
        ex, tx, ey, ty = m
        for op, v in re.findall(r'(\w+)\(([^)]*)\)', t or ''):
            v = [float(q) for q in re.findall(r'-?\d*\.?\d+', v)]
            if op == 'translate':
                tx, ty = tx + ex * v[0], ty + ey * (v[1] if len(v) > 1 else 0)
            elif op == 'scale':
                ex, ey = ex * v[0], ey * (v[1] if len(v) > 1 else v[0])
            else:
                return None   # girados o inclinados: no se miden
        return ex, tx, ey, ty

    textos, barras = [], []

    def andar(e, h, m):
        h, m = estilo(e, h), mover(m, e.get('transform'))
        if m is None or e.tag in ('defs', 'mask', 'style'):
            return
        if e.tag == 'text':
            textos.append(tinta(e, h, m))
        elif e.tag == 'use':
            otro = ids[e.get('href', e.get('{http://www.w3.org/1999/xlink}href', ''))[1:]]
            andar(otro, h, mover(m, f"translate({e.get('x', 0)},{e.get('y', 0)})"))
        elif e.tag == 'rect' and e.get('mask'):
            x, y, w, a = (float(e.get(k, 0)) for k in ('x', 'y', 'width', 'height'))
            dentro = [tinta(t, estilo(t, {}), (1, 0, 1, 0)) for t in ids[e.get('mask')[5:-1]].iter('text')]
            ex, tx, ey, ty = m
            for t in dentro:
                t.update(x0=t['x0'] * ex + tx, x1=t['x1'] * ex + tx, base=t['base'] * ey + ty)
            barras.append({'x0': x * ex + tx, 'x1': (x + w) * ex + tx, 'y0': y * ey + ty, 'y1': (y + a) * ey + ty, 'textos': dentro})
        for hijo in e:
            andar(hijo, h, m)
    andar(raiz, {}, (1, 0, 1, 0))
    return textos, barras


def medir(n, mandos):
    textos, barras = leer(n)
    filas = []
    for nombre, x, y in mandos:
        cand = [t for t in textos if 33 < y - t['base'] < 47 and t['x1'] > x - 36 and t['x0'] < x + 36
                and t['x1'] - t['x0'] < 60 and t['cap'] > 3]
        if not cand:
            continue
        base = max(t['base'] for t in cand)
        r = sorted((t for t in cand if abs(t['base'] - base) < 1.5), key=lambda t: t['x0'])
        # Solo las palabras seguidas a la que cruza el eje: un rótulo del mando de al lado no es suyo
        i = min(range(len(r)), key=lambda k: max(r[k]['x0'] - x, x - r[k]['x1'], 0))
        a = z = i
        while a and r[a]['x0'] - r[a - 1]['x1'] < 9:
            a -= 1
        while z < len(r) - 1 and r[z + 1]['x0'] - r[z]['x1'] < 9:
            z += 1
        r = r[a:z + 1]
        filas.append(['rótulo', ' '.join(t['s'] for t in r), nombre, x, y, (r[0]['x0'] + r[-1]['x1']) / 2 - x, y - r[i - a]['base']])
    alto = median(f[6] for f in filas) if filas else 0
    filas = [f + [f[6] - alto] for f in filas]
    for b in barras:
        t = sorted(b['textos'], key=lambda t: (round(t['base']), t['x0']))
        if not t:
            continue
        cx, cy = (b['x0'] + b['x1']) / 2, (b['y0'] + b['y1']) / 2
        arriba, abajo = min(q['base'] - q['cap'] for q in t), max(q['base'] for q in t)
        filas.append(['título', ' '.join(q['s'] for q in t), f"barra de {b['x1'] - b['x0']:.1f} × {b['y1'] - b['y0']:.1f}", cx, cy,
                      (min(q['x0'] for q in t) + max(q['x1'] for q in t)) / 2 - cx, b['y1'] - abajo, (arriba + abajo) / 2 - cy])
    return filas


if __name__ == '__main__':
    tabla = sys.argv[1] if len(sys.argv) > 1 else None
    umbral = float(sys.argv[2]) if len(sys.argv) > 2 else 0.3
    ultima = sorted(glob.glob(os.path.join(AQUI, 'mandos-*.csv')))[-1]
    mandos = {}
    for f in csv.DictReader(open(ultima, encoding='utf-8')):
        n = {'panel-output': 7}.get(f['panel']) or int(f['panel'][-1])
        mandos.setdefault(n, []).append((f['mando'], float(f['x']), float(f['y'])))
    salida = [['panel', 'que', 'texto', 'de', 'x', 'y', 'dx', 'alto', 'dy']]
    for n in (1, 2, 3, 4, 7):
        filas = medir(n, mandos.get(n, []))
        salida += [[n] + [f'{v:.2f}' if isinstance(v, float) else v for v in f] for f in filas]
        for que in ('rótulo', 'título'):
            de = [f for f in filas if f[0] == que]
            print(f"panel {n}, {len(de)} {que}s: peor dx {max((abs(f[5]) for f in de), default=0):.2f}; peor dy {max((abs(f[7]) for f in de), default=0):.2f}")
            if '-v' in sys.argv:
                for f in de:
                    if max(abs(f[5]), abs(f[7])) > umbral:
                        print(f"   {f[1]:24} {f[2]:42} dx {f[5]:6.2f}  alto {f[6]:6.2f}  dy {f[7]:6.2f}")
    if tabla:
        csv.writer(open(tabla, 'w', newline='', encoding='utf-8'), lineterminator='\n').writerows(salida)
