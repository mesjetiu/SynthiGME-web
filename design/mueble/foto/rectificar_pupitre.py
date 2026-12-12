#!/usr/bin/env python3
# Endereza el pupitre de module_research/mueble/fotos/00_conjunto.jpg: lo pasa
# a la vista «desplegada» del pupitre que usa la web (px de la web, un panel =
# 760), con una homografía sacada de las cuatro esquinas de la matriz 6,
# supuesta cuadrada y en su hueco (x = 1737, y = 16 del pupitre).
#
# Es el primer paso del generador fotográfico del pupitre (ver
# module_research/mueble/pupitre-foto.md). Sale con un margen de 200 px
# arriba y abajo para ver la bandeja y el borde de delante.
#
# Uso: python3 rectificar_pupitre.py salida.jpg
import os
import sys
import numpy as np
from PIL import Image

AQUI = os.path.dirname(os.path.abspath(__file__))
FOTO = os.path.join(AQUI, '..', '..', '..', 'module_research', 'mueble', 'fotos', '00_conjunto.jpg')

# Esquinas de la matriz 6 en la foto de 1600 px (leídas con rejilla.py sobre el
# original de 4000 px y divididas por 2,5): arriba-izq, arriba-der, abajo-der, abajo-izq
MATRIZ6_FOTO = [(704.0, 793.6), (1085.2, 802.8), (1161.2, 1018.4), (623.2, 998.8)]
X6, Y6, LADO, MARGEN = 1737, 16, 760, 200
ANCHO, ALTO = 3394, 800


def homografia(src, dst):
    """Coeficientes de PIL (salida → entrada) que llevan los puntos dst a src."""
    a, b = [], []
    for (x, y), (u, v) in zip(dst, src):
        a.append([x, y, 1, 0, 0, 0, -u * x, -u * y]); b.append(u)
        a.append([0, 0, 0, x, y, 1, -v * x, -v * y]); b.append(v)
    return np.linalg.solve(np.array(a, float), np.array(b, float))


def rectificar(foto=FOTO, margen=MARGEN):
    im = Image.open(foto).convert('RGB')
    dst = [(X6, Y6 + margen), (X6 + LADO, Y6 + margen), (X6 + LADO, Y6 + LADO + margen), (X6, Y6 + LADO + margen)]
    c = homografia(MATRIZ6_FOTO, dst)
    return im.transform((ANCHO, ALTO + 2 * margen), Image.PERSPECTIVE, tuple(c), Image.BICUBIC)


if __name__ == '__main__':
    rectificar().save(sys.argv[1] if len(sys.argv) > 1 else 'pupitre_rectificado.jpg', quality=90)
