#!/usr/bin/env python3
# Lo que rodea a cada placa, medido sobre la foto de cerca enderezada por la
# propia placa (760 de ancho, su proporción real de la fase A): costados,
# separadores, franja, riel… en px de la web y con el borde de la placa como
# origen. La escala sale de la placa misma, así que lo de alrededor se mide con
# poco error mientras esté cerca de ella (en el mismo plano).
#
# Revisión pedida por Carlos a mitad de la fase B
# (module_research/mueble/pupitre-foto.md).
#
# Clases de color (sobre la mediana de cada columna o fila, para que los mandos
# no cuenten): C placa crema, M madera, N negro (canal, franja, riel, hueco),
# ? lo demás (sombras, transiciones).
#
# Uso: python3 alrededor.py <id> <alto/ancho> [salida.jpg]
#        imprime los tramos por columnas (a la altura de la placa) y por filas
#        (a lo ancho de la placa), en px de la web desde el borde de la placa.
import os
import sys
import numpy as np

AQUI = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, AQUI)
from proporciones import placa_enderezada  # noqa: E402

MARGEN = 220


def clases(rgb):
    R, G, B = rgb[:, 0], rgb[:, 1], rgb[:, 2]
    L = rgb.mean(1)
    return np.where((R - B > 22) & (L > 35) & (L < 150), 'M',
                    np.where(L < 55, 'N', np.where(L > 125, 'C', '?')))


def tramos(cl, base, minimo=3):
    runs = []
    s = 0
    for i in range(1, len(cl) + 1):
        if i == len(cl) or cl[i] != cl[s]:
            runs.append([cl[s], base + s, base + i]); s = i
    out = []
    for r in runs:
        if r[2] - r[1] < minimo and out:
            out[-1][2] = r[2]
        elif out and out[-1][0] == r[0]:
            out[-1][2] = r[2]
        else:
            out.append(r)
    return out


def texto(ts):
    return ' '.join('%s[%d,%d)%d' % (c, a, b, b - a) for c, a, b in ts)


def perfiles(fid, alto_ancho, desde=0.08, hasta=0.92):
    im = placa_enderezada(fid, alto_ancho, margen=MARGEN)
    a = np.asarray(im).astype(float)
    H = 760 * alto_ancho
    y0, y1 = int(MARGEN + desde * H), int(MARGEN + hasta * H)
    x0, x1 = int(MARGEN + desde * 760), int(MARGEN + hasta * 760)
    col = np.median(a[y0:y1], axis=0)       # una mediana por columna
    fil = np.median(a[:, x0:x1], axis=1)    # una por fila
    return im, tramos(clases(col), -MARGEN), tramos(clases(fil), -MARGEN)


if __name__ == '__main__':
    fid, aa = sys.argv[1], float(sys.argv[2])
    im, cols, fils = perfiles(fid, aa)
    print('%s, por columnas (x desde el borde izquierdo de la placa; la placa acaba en 760):' % fid)
    print('  ' + texto(cols))
    print('%s, por filas (y desde el borde de arriba; la placa acaba en %.1f):' % (fid, 760 * aa))
    print('  ' + texto(fils))
    if len(sys.argv) > 3:
        im.save(sys.argv[3], quality=90)
