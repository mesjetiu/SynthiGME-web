#!/usr/bin/env python3
# Endereza el armario (paneles 1–4, separadores, riel y regleta) de
# module_research/mueble/fotos/00_conjunto.jpg a px de la web: la placa del
# panel 1 empieza en (COSTADO, TAPA + FRANJA) de mueble_armario.svg y cada
# placa mide 760 × 760 (fase A: los cuatro son cuadrados).
#
# Revisión pedida por Carlos (module_research/mueble/pupitre-foto.md,
# «Revisión… a mitad de la fase B»): con esto se mide qué hay entre panel y
# panel y a qué distancia, sin suponer el separador.
#
# Modelo: distorsión radial del objetivo con un solo coeficiente k1 (centro en
# el centro de la foto) y una homografía del plano del armario. Incógnitas:
# k1, los tres huecos entre placas (s1, s2, s3) y la homografía; datos: las 16
# esquinas de las cuatro placas (proporciones.py las afina sobre la foto).
# Para cada (k1, s) la homografía sale lineal (DLT); k1 y s, por Nelder-Mead.
#
# Uso: python3 armario.py [salida.jpg]   (imprime el ajuste; con salida, la
#      foto enderezada a escala 1 de la web, sacada del original de 4000 px
#      si está en ORIGINALES, o de la de 1600 de fotos/)
import os
import sys
import numpy as np
from PIL import Image

AQUI = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, AQUI)
from bordes import homografia, aplicar, bil  # noqa: E402
from casar import _nm  # noqa: E402
from proporciones import medir, FOTOS, FOTOS_DIR  # noqa: E402

ORIGINALES = os.environ.get('ORIGINALES', '/mnt/disco1/synthi-mueble')
TAM = (1600, 1200)
C = np.array(TAM, float) / 2
NORMA = 1000.0  # r en unidades de 1000 px de la foto de 1600


def quitar_distorsion(p, k1):
    """Foto (distorsionada) → sin distorsión, con r_d = r_u (1 + k1 r_u²): se invierte por punto fijo."""
    p = np.asarray(p, float); d = (p - C) / NORMA
    u = d.copy()
    for _ in range(20):
        r2 = (u ** 2).sum(-1, keepdims=True)
        u = d / (1 + k1 * r2)
    return C + u * NORMA


def poner_distorsion(p, k1):
    u = (np.asarray(p, float) - C) / NORMA
    r2 = (u ** 2).sum(-1, keepdims=True)
    return C + u * (1 + k1 * r2) * NORMA


def destinos(s, x0, y0, lado=760):
    """Esquinas de las cuatro placas en px de la web, con los huecos s (3)."""
    out = []
    x = x0
    for i in range(4):
        out += [(x, y0), (x + lado, y0), (x + lado, y0 + lado), (x, y0 + lado)]
        x += lado + (s[i] if i < 3 else 0)
    return np.array(out, float)


def esquinas_foto():
    q = []
    for fid in ('p1-00', 'p2-00', 'p3-00', 'p4-00'):
        f = [x for x in FOTOS if x['id'] == fid][0]
        q += medir(f)[0]['esquinas']
    return np.array(q, float)


def ajustar(x0=57, y0=80, k1_fijo=None):
    Q = esquinas_foto()

    def residuos(par):
        k1 = par[0] if k1_fijo is None else k1_fijo
        s = par[-3:]
        U = quitar_distorsion(Q, k1)
        D = destinos(s, x0, y0)
        H = homografia(U, D)
        return aplicar(H, U) - D, H

    def coste(par):
        return float((residuos(par)[0] ** 2).sum())

    p0 = [0.0, 80, 80, 80] if k1_fijo is None else [80, 80, 80]
    paso = [0.02, 5, 5, 5] if k1_fijo is None else [5, 5, 5]
    par, _ = _nm(coste, p0, paso, it=4000, tol=1e-10)
    par, _ = _nm(coste, par, [p / 10 for p in paso], it=4000, tol=1e-12)
    r, H = residuos(par)
    k1 = par[0] if k1_fijo is None else k1_fijo
    return dict(k1=k1, s=par[-3:], H=H, res=r, rms=float(np.sqrt((r ** 2).sum(1).mean())), Q=Q)


def enderezar(aj, caja, escala=1.0):
    """Imagen de la foto enderezada en la caja (x0, y0, x1, y1) de px de la web."""
    x0, y0, x1, y1 = caja
    W, Hh = int((x1 - x0) * escala), int((y1 - y0) * escala)
    xs, ys = np.meshgrid(x0 + (np.arange(W) + 0.5) / escala, y0 + (np.arange(Hh) + 0.5) / escala)
    web = np.stack([xs.ravel(), ys.ravel()], 1)
    U = aplicar(np.linalg.inv(aj['H']), web)
    Dp = poner_distorsion(U, aj['k1'])
    orig = os.path.join(ORIGINALES, '00.jpg')
    if os.path.exists(orig):
        im = Image.open(orig).convert('RGB'); f = im.width / TAM[0]
    else:
        im = Image.open(os.path.join(FOTOS_DIR, '00_conjunto.jpg')).convert('RGB'); f = 1.0
    a = np.asarray(im).astype(float)
    canales = [bil(a[:, :, c], Dp[:, 0] * f - 0.5 * (f - 1), Dp[:, 1] * f - 0.5 * (f - 1)) for c in range(3)]
    out = np.stack(canales, 1).reshape(Hh, W, 3)
    return Image.fromarray(np.clip(out, 0, 255).astype(np.uint8))


if __name__ == '__main__':
    aj = ajustar()
    print('k1 = %.4f   huecos entre placas (px de la web) = %s   rms de las esquinas = %.2f px'
          % (aj['k1'], ' '.join('%.1f' % s for s in aj['s']), aj['rms']))
    for i in range(4):
        print('  panel %d: residuos %s' % (i + 1, ' '.join('(%+.1f %+.1f)' % tuple(r) for r in aj['res'][4 * i:4 * i + 4])))
    aj0 = ajustar(k1_fijo=0.0)
    print('sin distorsión: huecos %s   rms %.2f px' % (' '.join('%.1f' % s for s in aj0['s']), aj0['rms']))
    if len(sys.argv) > 1:
        enderezar(aj, (-120, -200, 3514, 1500)).save(sys.argv[1], quality=90)
