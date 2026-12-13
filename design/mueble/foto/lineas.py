#!/usr/bin/env python3
# Paneles 3 y 4, línea a línea (cuaderno module_research/mueble/pupitre-foto.md,
# «Sin medir aún»). casar_todos.py da una sola transformación por panel
# (x' = sx·x + tx, y' = sy·y + ty); aquí se mira si cada línea impresa larga
# de la web cae donde la de la foto o si hay filas y columnas desplazadas.
#
# Por cada segmento horizontal largo de la web (trazo fino de ≥ LARGO px), se
# lleva su tramo a la foto enderezada con la transformación global y se busca,
# a ±BUSCA px, la fila de la foto donde más trazo hay en ese tramo (pico con
# afinado parabólico). Igual con los verticales. Luego se ajusta una recta
# y_foto = a·y_web + b con todas y se dan los residuos: lo que se salga del
# ruido (±2 px) es una línea mal colocada en la web.
#
# Uso: python3 lineas.py [panel 3|panel 4|panel 3:p3-00 ...]   (px de la web,
# ancho 760; tras «:», otra foto de proporciones.json para el mismo panel)
import os
import sys
import numpy as np
from PIL import Image

AQUI = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, AQUI)
from casar import casar, trazos  # noqa: E402
from proporciones import placa_enderezada  # noqa: E402
from casar_todos import CASOS, BASE, M  # noqa: E402

LARGO = 90    # px de la web: segmento mínimo
UMBRAL = 3    # trazo (en desviaciones típicas) que cuenta
BUSCA = 8     # px de la foto, a cada lado de donde lo pone la transformación (con
              # más, coge la línea vecina: la cabecera del 4 tiene dos a 12 px)


def segmentos(t, largo=LARGO, umbral=UMBRAL):
    """Segmentos horizontales de t (filas): [(y, x0, x1)], con las filas
    contiguas del mismo trazo juntadas en su centro."""
    m = t > umbral
    crudos = []
    for y in range(m.shape[0]):
        f = np.concatenate([[0], m[y].astype(int), [0]])
        d = np.diff(f)
        for x0, x1 in zip(np.where(d == 1)[0], np.where(d == -1)[0]):
            if x1 - x0 >= largo:
                crudos.append((y, x0, x1))
    # juntar los de filas contiguas que se solapan en x
    grupos = []
    for y, x0, x1 in crudos:
        for g in grupos:
            if y - g['y1'] <= 1 and min(x1, g['x1']) - max(x0, g['x0']) > 0.5 * (x1 - x0):
                g['ys'].append(y); g['y1'] = y
                g['x0'] = min(g['x0'], x0); g['x1'] = max(g['x1'], x1)
                break
        else:
            grupos.append(dict(ys=[y], y1=y, x0=x0, x1=x1))
    return [(float(np.mean(g['ys'])), g['x0'], g['x1']) for g in grupos]


def pico(perfil):
    i = int(np.argmax(perfil))
    if 0 < i < len(perfil) - 1:
        a, b, c = perfil[i - 1], perfil[i], perfil[i + 1]
        den = a - 2 * b + c
        return i + (0.5 * (a - c) / den if den else 0), b
    return float(i), perfil[i]


def medir(tw, tf, p, eje):
    """eje 'y': líneas horizontales; 'x': verticales (se trasponen)."""
    sx, sy, tx, ty = p
    if eje == 'x':
        tw, tf = tw.T, tf.T
        sx, sy, tx, ty = sy, sx, ty, tx
    out = []
    for y, x0, x1 in segmentos(tw):
        fx0, fx1 = int(round(sx * x0 + tx)) + 3, int(round(sx * x1 + tx)) - 3
        yc = sy * y + ty
        y0 = int(round(yc)) - BUSCA
        if fx1 - fx0 < 20 or y0 < 0 or y0 + 2 * BUSCA + 1 > tf.shape[0]:
            continue
        perf = np.nanmean(tf[y0:y0 + 2 * BUSCA + 1, fx0:fx1], axis=1)
        i, v = pico(perf)
        fondo = np.nanmedian(perf)
        out.append(dict(web=y, x0=x0, x1=x1, foto=y0 + i, prev=yc,
                        fuerza=(v - fondo) / (np.nanstd(perf) + 1e-9)))
    return out


def ajustar(lin, minf=2.0):
    ok = [l for l in lin if l['fuerza'] >= minf]
    if len(ok) < 3:
        return None, ok
    w = np.array([l['web'] for l in ok]); f = np.array([l['foto'] for l in ok])
    # recta robusta: dos pasadas, fuera lo que se aparte más de 3 px
    a, b = np.polyfit(w, f, 1)
    buenos = np.abs(f - (a * w + b)) < 3
    if buenos.sum() >= 3:
        a, b = np.polyfit(w[buenos], f[buenos], 1)
    return (a, b), ok


def main(pedidos):
    casos = {c[0]: c for c in CASOS}
    for pedido in pedidos:
        nombre, _, otra = pedido.partition(':')
        _, fid, a, captura, p0 = casos[nombre]
        fid = otra or fid
        foto = placa_enderezada(fid, a, margen=M)
        web = Image.open(os.path.join(BASE, captura + '.png'))
        p, v = casar(web, foto, p0)
        sx, sy, tx, ty = p
        print('\n== %s (foto %s, NCC %.2f): sx %.4f sy %.4f tx %.1f ty %.1f' % (nombre, fid, v, sx, sy, tx, ty))
        tw = trazos(web); tf = trazos(foto)
        for eje, s, t in (('y', sy, ty), ('x', sx, tx)):
            lin = medir(tw, tf, p, eje)
            rec, ok = ajustar(lin)
            print('-- líneas %s (%d, %d con pico claro)' % ('horizontales' if eje == 'y' else 'verticales',
                                                         len(lin), len(ok)))
            if rec is None:
                continue
            ra, rb = rec
            print('   recta: %s_foto = %.4f·%s_web + %.1f  (global: %.4f, %.1f)' % (eje, ra, eje, rb, s, t))
            print('   (foto: px desde el filo de la placa, enderezada a 760 de ancho)')
            print('   %8s %9s %7s %7s %6s %s' % ('web', 'tramo', 'foto', 'resid', 'fuerza', 'vs global'))
            for l in sorted(lin, key=lambda l: l['web']):
                r = l['foto'] - (ra * l['web'] + rb)
                g = l['foto'] - l['prev']
                marca = ' <<' if abs(r) > 2 and l['fuerza'] >= 2 else ''
                print('   %8.1f %4d–%-4d %7.1f %+7.1f %6.1f %+7.1f%s' % (
                    l['web'], l['x0'], l['x1'], l['foto'] - M, r, l['fuerza'], g, marca))


if __name__ == '__main__':
    main(sys.argv[1:] or ['panel 3', 'panel 4'])
