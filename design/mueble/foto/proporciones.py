#!/usr/bin/env python3
# Proporciones reales de cada placa del Synthi 100, medidas sobre las fotos
# del mueble (module_research/mueble/fotos/, 1600 px). Resultado y método:
# module_research/mueble/pupitre-foto.md, «Fase A».
#
# Para cada foto de la tabla FOTOS:
#   1. afina los cuatro bordes de un rectángulo de la placa (la placa visible
#      o un recuadro impreso) a partir de unas esquinas leídas a ojo
#      (bordes.py: perfiles perpendiculares y recta robusta);
#   2. endereza ese rectángulo a un cuadrado de 760 (homografía);
#   3. busca los capuchones de color de los mandos (círculos de verdad) y mide
#      su ancho / alto en el cuadrado: como el cuadrado estira x en 760/W e y
#      en 760/H, un círculo sale con ancho / alto = H / W. Esa es la
#      proporción real del rectángulo. El capuchón está unos centímetros por
#      encima de la placa, pero la proyección entre planos paralelos es una
#      homotecia: sigue saliendo redondo, y la medida no se sesga.
#
# Uso: python3 proporciones.py [carpeta_salida]   (enderezados y máscaras)
import os
import sys
import json
import numpy as np
from PIL import Image, ImageDraw

AQUI = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, AQUI)
from bordes import gris, borde, corte, homografia, aplicar, enderezar  # noqa: E402
from capuchones import capuchones  # noqa: E402

FOTOS_DIR = os.path.join(AQUI, '..', '..', '..', 'module_research', 'mueble', 'fotos')
LADO = 760

# Esquinas aproximadas (arriba-izq, arriba-der, abajo-der, abajo-izq), en px de
# la foto de 1600, leídas a ojo con rejilla.py; los bordes los afina bordes.py.
# 'que': qué rectángulo es ('placa' = lo visible de la placa dentro del marco).
FOTOS = json.load(open(os.path.join(AQUI, 'proporciones.json')))


def medir(f, salida=None):
    foto = os.path.join(FOTOS_DIR, f['foto'])
    g = gris(foto)
    q = f['esquinas']
    c = np.mean(q, 0)
    modos = f.get('modos', ['exterior'] * 4)
    tramos = f.get('tramos', [[0.1, 0.9]] * 4)  # qué parte de cada lado se ve
    E = [borde(g, q[i], q[(i + 1) % 4], modo=modos[i], dentro=c,
               alcance=f.get('alcance', 10), t0=tramos[i][0], t1=tramos[i][1]) for i in range(4)]
    Q = [corte(E[3], E[0]), corte(E[0], E[1]), corte(E[1], E[2]), corte(E[2], E[3])]
    # se endereza a la proporción aparente (alto/ancho en la foto) y luego se
    # corrige con los capuchones: lo medido es a0 · (ancho/alto del capuchón)
    Qa = np.array(Q)
    a0 = float((np.linalg.norm(Qa[3] - Qa[0]) + np.linalg.norm(Qa[2] - Qa[1])) /
               (np.linalg.norm(Qa[1] - Qa[0]) + np.linalg.norm(Qa[2] - Qa[3])))
    im, H = enderezar(foto, Q, LADO, LADO * a0, margen=0)
    caps = capuchones(im, rmin=f.get('rmin', 6), rmax=f.get('rmax', 40), excluir=f.get('excluir', []))
    rat = a0 * np.array([k['wh'] for k in caps])
    med = float(np.median(rat)) if len(rat) else float('nan')
    # error de la mediana: 1,253·σ/√n (con σ robusta, de la MAD)
    sig = 1.4826 * float(np.median(np.abs(rat - med))) if len(rat) else float('nan')
    err = 1.253 * sig / np.sqrt(max(len(rat), 1))
    r = dict(id=f['id'], foto=f['foto'], que=f['que'], esquinas=np.round(Q, 1).tolist(),
             bordes=[dict(rms=round(e['rms'], 2), flecha=round(e['flecha'], 2), n=e['n']) for e in E],
             n=len(caps), alto_ancho=round(med, 4), error=round(err, 4), dispersion=round(sig, 4))
    if salida:
        os.makedirs(salida, exist_ok=True)
        d = ImageDraw.Draw(im)
        for k in caps:
            d.ellipse([k['x'] - k['rx'], k['y'] - k['ry'], k['x'] + k['rx'], k['y'] + k['ry']], outline=(0, 255, 0))
            d.text((k['x'] + k['rx'] + 2, k['y'] - 6), '%.3f' % k['wh'], fill=(255, 0, 255))
        im.save(os.path.join(salida, '%s.jpg' % f['id']), quality=88)
    return r, caps


def placa_enderezada(fid, alto_ancho, margen=40):
    """La placa de la foto fid enderezada a 760 de ancho y su proporción real,
    con un margen alrededor (la placa empieza en (margen, margen))."""
    f = [x for x in FOTOS if x['id'] == fid][0]
    r, _ = medir(f)
    return enderezar(os.path.join(FOTOS_DIR, f['foto']), r['esquinas'], LADO, LADO * alto_ancho, margen=margen)[0]


if __name__ == '__main__':
    salida = sys.argv[1] if len(sys.argv) > 1 else None
    solo = sys.argv[2].split(',') if len(sys.argv) > 2 else None
    for f in FOTOS:
        if solo and f['id'] not in solo:
            continue
        r, caps = medir(f, salida)
        print('%-10s %-28s %-12s n=%3d  alto/ancho=%.4f ± %.4f (σ %.3f)  bordes rms %s' % (
            r['id'], r['foto'], r['que'], r['n'], r['alto_ancho'], r['error'], r['dispersion'],
            ' '.join('%.1f' % b['rms'] for b in r['bordes'])))
