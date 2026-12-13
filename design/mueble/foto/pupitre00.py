#!/usr/bin/env python3
# El pupitre de la foto 00 enderezado por sus tres placas (matriz 5, matriz 6
# y panel 7), con la distorsión del objetivo quitada (la k1 de armario.py), en
# unidades de matriz (la matriz 6 mide 760 × 722 y está en x 1737–2497,
# y 16–738, como en mueble_pupitre.svg).
#
# Revisión del pupitre (module_research/mueble/pupitre-foto.md, «Revisión: lo
# medido» y «Sin cinta métrica»): además de la matriz 6, que fija el plano,
# entra la matriz 5 (igual que la 6: solo se busca su x, es decir, el cuero).
# El canto izquierdo del 7 se lee después en el plano enderezado: la rendija
# entre la 6 y el 7, y dónde quedan su arriba y su abajo. Con k1 = 0 casa
# mejor (rms 1,3) que con la k1 del armario (4,4); el cuero apenas cambia.
#
# Uso: python3 pupitre00.py [salida.jpg]   (imprime el ajuste; con salida, la
#      foto enderezada a escala 1, del original de 4000 px si está en
#      ORIGINALES)
import os
import sys
import numpy as np
from PIL import Image

AQUI = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, AQUI)
from bordes import gris, borde, corte, homografia, aplicar, bil  # noqa: E402
from casar import _nm  # noqa: E402
from proporciones import medir, FOTOS, FOTOS_DIR  # noqa: E402
from armario import ajustar as ajustar_armario, quitar_distorsion, poner_distorsion, ORIGINALES, TAM  # noqa: E402

X6, Y6, M, MH = 1737.0, 16.0, 760.0, 722.0
FOTO00 = os.path.join(FOTOS_DIR, '00_conjunto.jpg')

# Bordes aproximados en la foto de 1600 (leídos con rejilla.py): (P, Q, punto
# de dentro, modo). Los afina bordes.borde.
BORDES = {
    'm5_arriba': ((100, 777), (410, 784), (300, 880), 'exterior'),
    'm5_der': ((418, 784), (232, 981), (200, 880), 'exterior'),
    'm5_abajo': ((220, 981), (30, 978), (200, 880), 'exterior'),
    'p7_arriba': ((1110, 798), (1470, 801), (1300, 900), 'exterior'),
    'p7_izq': ((1093, 798), (1168, 1020), (1300, 900), 'hueco'),
    'p7_abajo': ((1180, 1021), (1580, 1024), (1300, 900), 'exterior'),
}


def bordes_foto():
    g = gris(FOTO00)
    return {k: borde(g, P, Q, modo=m, dentro=c, alcance=8) for k, (P, Q, c, m) in BORDES.items()}


def puntos(E):
    """Esquinas de la foto (distorsionadas) y lo que se sabe de cada una."""
    m6 = medir([x for x in FOTOS if x['id'] == 'p6-00'][0])[0]['esquinas']
    return dict(
        m6=np.array(m6, float),
        m5=np.array([corte(E['m5_arriba'], E['m5_der']), corte(E['m5_der'], E['m5_abajo'])]),
        p7=np.array([corte(E['p7_izq'], E['p7_arriba']), corte(E['p7_izq'], E['p7_abajo'])]),
    )


def destinos(cuero):
    """Esquinas de la matriz 6 (las cuatro) y de la 5 (arriba y abajo a la
    derecha), en unidades de matriz, con el cuero entre las dos."""
    xm5 = X6 - cuero
    return np.array([(X6, Y6), (X6 + M, Y6), (X6 + M, Y6 + MH), (X6, Y6 + MH),
                     (xm5, Y6), (xm5, Y6 + MH)])


def ajustar(k1=None):
    aj_a = ajustar_armario()
    k1 = aj_a['k1'] if k1 is None else k1
    E = bordes_foto()
    P = puntos(E)
    Q = quitar_distorsion(np.vstack([P['m6'], P['m5'], P['p7']]), k1)
    # El plano, con la matriz 6 y la 5 (4 + 2 esquinas); el 7 (sus esquinas de
    # la izquierda) se lee después en el plano enderezado.
    Q6 = Q[:6]

    def coste(par):
        D = destinos(par[0])
        H = homografia(Q6, D)
        return float(((aplicar(H, Q6) - D) ** 2).sum())

    par, _ = _nm(coste, [590.0], [20.0], it=2000, tol=1e-12)
    D = destinos(par[0])
    H = homografia(Q6, D)
    res = aplicar(H, Q6) - D
    return dict(k1=k1, H=H, cuero=float(par[0]), res=res, E=E, P=P, Q=Q,
                p7=aplicar(H, Q[6:8]), aj_armario=aj_a)


def a_plano(aj, pts):
    """Puntos de la foto de 1600 (distorsionados) → unidades de matriz."""
    return aplicar(aj['H'], quitar_distorsion(np.asarray(pts, float), aj['k1']))


def enderezar(aj, caja, escala=1.0):
    """Imagen del plano del pupitre en la caja (x0, y0, x1, y1) de unidades de matriz."""
    x0, y0, x1, y1 = caja
    W, Hh = int((x1 - x0) * escala), int((y1 - y0) * escala)
    xs, ys = np.meshgrid(x0 + (np.arange(W) + 0.5) / escala, y0 + (np.arange(Hh) + 0.5) / escala)
    U = aplicar(np.linalg.inv(aj['H']), np.stack([xs.ravel(), ys.ravel()], 1))
    Dp = poner_distorsion(U, aj['k1'])
    orig = os.path.join(ORIGINALES, '00.jpg')
    if os.path.exists(orig):
        im = Image.open(orig).convert('RGB'); f = im.width / TAM[0]
    else:
        im = Image.open(FOTO00).convert('RGB'); f = 1.0
    a = np.asarray(im).astype(float)
    canales = [bil(a[:, :, c], Dp[:, 0] * f - 0.5 * (f - 1), Dp[:, 1] * f - 0.5 * (f - 1)) for c in range(3)]
    return Image.fromarray(np.clip(np.stack(canales, 1).reshape(Hh, W, 3), 0, 255).astype(np.uint8))


if __name__ == '__main__':
    aj = ajustar()
    print('k1 = %.4f   cuero = %.1f   residuos (m6 ×4, m5 ×2): %s' % (
        aj['k1'], aj['cuero'], ' '.join('(%+.1f %+.1f)' % tuple(r) for r in aj['res'])))
    for k, e in aj['E'].items():
        print('  %-10s rms %.2f  n %d' % (k, e['rms'], e['n']))
    print('  canto izq. del 7, arriba y abajo:', np.round(aj['p7'], 1).tolist())
    if len(sys.argv) > 1:
        enderezar(aj, (-200, -150, 3600, 900)).save(sys.argv[1], quality=90)
