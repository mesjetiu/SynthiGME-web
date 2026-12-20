#!/usr/bin/env python3
# La etiqueta del Gabinete (logo, nombre y años), de la foto al vectorial.
#
#   python design/mueble/trazar_etiqueta.py <foto 13 de la regleta, a tamaño original> <salida.svg>
#
# Endereza la etiqueta que hay sobre MAINS, iguala la luz y sigue los contornos del logo (potrace). Las
# letras se componen a la medida de la foto. Necesita opencv-python-headless, potracer, numpy, pillow y fonttools (un entorno de fuera del repo).
import sys

import cv2
import numpy as np
import potrace
from fontTools.pens.boundsPen import BoundsPen
from fontTools.pens.svgPathPen import SVGPathPen
from fontTools.pens.transformPen import TransformPen
from fontTools.ttLib import TTFont
from PIL import Image, ImageOps

ANCHO, ALTO = 2640, 980                 # la etiqueta enderezada: 10 por unidad del SVG
ESQUINAS = [(1426, 246), (2750, 286), (2717, 774), (1430, 735)]
GIRO = .62                              # lo impreso va algo torcido en el papel: se pone a nivel
CORTE = 1010                            # a la izquierda, el logo; a la derecha, las letras

# Las letras, tan finas, se pierden en la foto: van compuestas, con su sitio medido (x, x, alto de la mayúscula, renglón)
MODERNA = '/usr/share/texmf/fonts/opentype/public/lm/lmroman10-regular.otf'
ROMANA = '/usr/share/texmf/fonts/opentype/public/tex-gyre/texgyretermes-regular.otf'
RENGLONES = [('GABINETE', MODERNA, 1066, 1581, 207, 278), ('MUSICA', MODERNA, 1070, 1464, 381, 452), ('ELECTROACUSTICA', MODERNA, 1070, 2031, 538, 609),
             ('Cuenca', MODERNA, 1070, 1388, 681, 750), ('1983 \u2013 2006', ROMANA, 1292, 1805, 862, 938)]


def rectificar(foto):
    a = np.asarray(ImageOps.exif_transpose(Image.open(foto)).convert('L'))
    m = cv2.getPerspectiveTransform(np.float32(ESQUINAS), np.float32([[0, 0], [ANCHO, 0], [ANCHO, ALTO], [0, ALTO]]))
    g = cv2.warpPerspective(a, m, (ANCHO, ALTO), flags=cv2.INTER_CUBIC)
    luz = cv2.morphologyEx(cv2.medianBlur(g, 5), cv2.MORPH_CLOSE, np.ones((181, 181)))
    g = np.clip(g / cv2.GaussianBlur(luz.astype(np.float32), (0, 0), 40) * 255, 0, 255).astype(np.uint8)
    r = cv2.getRotationMatrix2D((ANCHO / 2, ALTO / 2), -GIRO, 1)
    return cv2.warpAffine(g, r, (ANCHO, ALTO), flags=cv2.INTER_CUBIC, borderValue=245)


def trazo(mascara, escala, limpia, suave=1.1):
    q = lambda p: f'{p.x / escala / 10:.1f} {p.y / escala / 10:.1f}'  # noqa: E731
    d = ''
    for c in potrace.Bitmap(~np.asarray(mascara, bool)).trace(turdsize=limpia, alphamax=suave, opttolerance=1.5):
        d += f'M{q(c.start_point)}'
        for s in c.segments:
            d += f'L{q(s.c)}L{q(s.end_point)}' if s.is_corner else f'C{q(s.c1)} {q(s.c2)} {q(s.end_point)}'
        d += 'Z'
    return d


def renglon(texto, fuente, x0, x1, arriba, abajo):
    """Un renglón compuesto con `fuente`, a la medida que tiene en la foto."""
    f = TTFont(fuente)
    glifos, cmap = f.getGlyphSet(), f.getBestCmap()
    d, x, caja = [], 0, [1e9, 1e9, -1e9, -1e9]
    for letra in texto:
        g = glifos[cmap[ord(letra)]]
        bp = BoundsPen(glifos)
        g.draw(bp)
        if bp.bounds:
            caja = [min(caja[0], x + bp.bounds[0]), min(caja[1], bp.bounds[1]), max(caja[2], x + bp.bounds[2]), max(caja[3], bp.bounds[3])]
        d.append((g, x))
        x += g.width + (90 if texto.isupper() else 25)     # las mayúsculas van espaciadas
    ex, ey = (x1 - x0) / (caja[2] - caja[0]) / 10, (abajo - arriba) / (caja[3] - caja[1]) / 10
    svg = SVGPathPen(glifos, ntos=lambda v: f'{v:.2f}'.rstrip('0').rstrip('.'))
    for g, gx in d:
        g.draw(TransformPen(svg, (ex, 0, 0, -ey, x0 / 10 + (gx - caja[0]) * ex, abajo / 10 + caja[1] * ey)))
    return svg.getCommands()


def main(foto, salida):
    g = rectificar(foto)
    logo = cv2.GaussianBlur(cv2.resize(g[:, :CORTE], None, fx=3, fy=3, interpolation=cv2.INTER_CUBIC), (0, 0), 8)
    poli = lambda *q: 'M' + 'L'.join(f'{x / 10:g} {y / 10:g}' for x, y in q) + 'Z'  # noqa: E731
    # Las dos teclas negras, a mano sobre la foto: su fondo, la cara gris y el brillo del canto
    oscuro = np.zeros_like(logo)
    cv2.fillPoly(oscuro, [np.int32([(500, 544), (678, 332), (846, 392), (648, 592)]) * 3], 1)
    masa = ((logo < 134) | (oscuro > 0)).astype(np.float32)
    negro = trazo(cv2.resize(masa, None, fx=.5, fy=.5, interpolation=cv2.INTER_AREA) > .5, 1.5, 300, 1.2)
    caras = poli((505, 545), (533, 553), (716, 357), (678, 337)) + poli((588, 567), (632, 581), (819, 393), (777, 375))
    cantos = poli((503, 546), (509, 547), (676, 341), (674, 339)) + poli((585, 568), (593, 570), (766, 388), (763, 386))
    letras = ''.join(renglon(*r) for r in RENGLONES)
    with open(salida, 'w') as s:
        s.write(f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 {ANCHO / 10:g} {ALTO / 10:g}">\n'
                f'<rect width="{ANCHO / 10:g}" height="{ALTO / 10:g}" fill="#eeedea"/>\n'
                f'<path fill="#1b1b1c" d="{negro}"/>\n<path fill="#545455" d="{caras}"/>\n'
                f'<path fill="#a9a9a8" d="{cantos}"/>\n<path fill="#2b2b2d" d="{letras}"/>\n</svg>\n')


if __name__ == '__main__':
    main(*sys.argv[1:3])
