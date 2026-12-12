#!/usr/bin/env python3
# Las dos pegatinas de la regleta que se dibujan como imagen (decisión de
# Carlos, 13-dic-2026): la etiqueta del Gabinete de Música Electroacústica
# (1983–2006, placa 4, foto 13) y la de «KEYBOARD B» sobre OPTION 1 (placa 4,
# foto 18). Se recortan de la foto enderezada en px de la web (regleta_web.py)
# y se igualan de luz:
#
#   1. el papel (lo claro de la pegatina, sin la tinta) se ajusta a un plano
#      por canal, y la pegatina se divide por él: el papel queda parejo;
#   2. se vuelve a iluminar con el color del papel relativo al crema de la
#      placa que lo rodea en la misma foto, por el crema de la web: así la
#      pegatina guarda su tono (más blanca que la placa) bajo la luz del dibujo.
#
# Salida: design/mueble/regleta_<nombre>.jpg, que generar_mueble.py (por
# regleta_svg.py) mete en el SVG. Necesita las fotos originales (ORIGINALES).
#
# Uso: CACHE00=…/e00x3.png python3 regleta_etiquetas.py
import os
import sys

import numpy as np
from PIL import Image

AQUI = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, AQUI)
sys.path.insert(0, os.path.join(AQUI, '..'))
import regleta_web as W  # noqa: E402
import regleta_svg as RS  # noqa: E402

ESCALA = 4      # px de imagen por px de la web al recortar
SALIDA = 3      # y en el fichero


def plano(xs, ys, vs):
    """Ajuste v ≈ a + b·x + c·y por mínimos cuadrados."""
    A = np.c_[np.ones_like(xs), xs, ys]
    k, *_ = np.linalg.lstsq(A, vs, rcond=None)
    return k


def igualar(F, caja, foto_caja):
    """Recorte de la caja (x0, y0, x1, y1, en coordenadas de su foto) con la luz
    igualada; foto_caja: la misma caja con un margen de placa alrededor."""
    m = 5.0
    x0, y0, x1, y1 = foto_caja
    a = np.asarray(F.imagen((x0 - m, y0 - m, x1 + m, y1 + m), ESCALA)).astype(float)
    h, w, _ = a.shape
    yy, xx = np.mgrid[0:h, 0:w].astype(float)
    dentro = (xx >= m * ESCALA + 2) & (xx < w - m * ESCALA - 2) & (yy >= m * ESCALA + 2) & (yy < h - m * ESCALA - 2)
    fuera = (xx < m * ESCALA - 3) | (xx >= w - m * ESCALA + 3) | (yy < m * ESCALA - 3) | (yy >= h - m * ESCALA + 3)
    gris = a.mean(2)
    papel = dentro & (gris > np.percentile(gris[dentro], 45))
    crema = fuera & (gris > np.percentile(gris[fuera], 30))    # sin rayas ni sombras
    out = np.empty_like(a)
    for c in range(3):
        kp = plano(xx[papel], yy[papel], a[..., c][papel])
        luz = kp[0] + kp[1] * xx + kp[2] * yy
        relativo = np.median(a[..., c][papel]) / np.median(a[..., c][crema])
        objetivo = RS.CREMA_RGB[c] * relativo
        out[..., c] = a[..., c] / luz * objetivo
    out = np.clip(out, 0, 255).astype(np.uint8)
    i0, j0 = int(round((caja[1] - y0 + m) * ESCALA)), int(round((caja[0] - x0 + m) * ESCALA))
    i1, j1 = int(round((caja[3] - y0 + m) * ESCALA)), int(round((caja[2] - x0 + m) * ESCALA))
    im = Image.fromarray(out[i0:i1, j0:j1])
    return im.resize((round((caja[2] - caja[0]) * SALIDA), round((caja[3] - caja[1]) * SALIDA)), Image.LANCZOS)


def principal():
    m00 = W.medidas00()
    for nombre, e in RS.ETIQUETAS.items():
        F = W.Foto(e['foto'], m00)
        # la caja de la etiqueta, en las coordenadas de su foto (la placa 4 se
        # mide desde la raya de abajo: y − 98)
        x0, y0, x1, y1 = e['caja']
        dy = -RS.ALTO_RECUADRO
        caja = (x0, y0 + dy, x1, y1 + dy)
        im = igualar(F, caja, caja)
        ruta = os.path.join(AQUI, '..', 'regleta_%s.jpg' % nombre)
        im.save(ruta, quality=88, optimize=True, progressive=False)
        print(os.path.relpath(ruta, os.path.join(AQUI, '..', '..', '..')), im.size, os.path.getsize(ruta) // 1024, 'KB')


if __name__ == '__main__':
    principal()
