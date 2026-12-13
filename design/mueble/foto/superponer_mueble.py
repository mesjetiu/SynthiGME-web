#!/usr/bin/env python3
# Superposiciones foto contra web del mueble entero, para la revisión que pidió
# Carlos a mitad de la fase B (module_research/mueble/pupitre-foto.md).
#
#   armario: la foto 00 enderezada por las cuatro placas de arriba
#            (armario.py: distorsión del objetivo + homografía), en px de
#            mueble_armario.svg.
#   pupitre: la foto 00 enderezada por la matriz 6 (760 × 722, puesta en su
#            hueco de mueble_pupitre.svg, que va en unidades de matriz), sin
#            distorsión (k1 = 0: con ella casa mejor, pupitre00.py).
#
# Para cada una saca tres imágenes: la foto con las líneas de la web encima
# (<pieza>_foto_y_web.jpg), la web plana con los paneles en su sitio
# (<pieza>_web.jpg) y las dos una encima de otra (<pieza>_comparar.jpg).
#
# Necesita las piezas del mueble pasadas a PNG (rasterizar_svg.mjs) en la
# carpeta de salida: web_armario.png y web_pupitre.png.
#
# Uso: python superponer_mueble.py carpeta_salida   (con fontTools: importa
#      generar_mueble.py para la geometría)
import os
import sys
import numpy as np
from PIL import Image, ImageDraw

AQUI = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, AQUI)
sys.path.insert(0, os.path.join(AQUI, '..'))
import generar_mueble as G  # noqa: E402
from armario import ajustar, enderezar, quitar_distorsion  # noqa: E402
from bordes import homografia  # noqa: E402
from proporciones import medir, FOTOS  # noqa: E402

BASE = os.path.join(AQUI, '..', '..', '..', 'tests', 'visual', 'baseline')
CAPTURA = {'panel-1': 'panel-1', 'panel-2': 'panel-2', 'panel-3': 'panel-3', 'panel-4': 'panel-4',
           'panel-5': 'panel-5', 'panel-6': 'panel-6', 'panel-output': 'panel-output'}
CIAN, AMARILLO, MAGENTA, VERDE = (0, 230, 255), (255, 220, 0), (255, 60, 220), (80, 255, 80)


def web_plana(pieza, salida):
    im = Image.open(os.path.join(salida, 'web_%s.png' % pieza)).convert('RGBA')
    fondo = Image.new('RGBA', im.size, (40, 40, 40, 255))
    fondo.alpha_composite(im)
    if pieza == 'armario':
        sitios = [(p, G.col_x(i), G.Y_PANELES) for i, p in enumerate(G.ARMARIO)]
    else:
        sitios = [(p, G.HUECOS_PUPITRE[p][0], G.HUECOS_PUPITRE[p][1]) for p in G.PUPITRE]
    for p, x, y in sitios:
        cap = Image.open(os.path.join(BASE, CAPTURA[p] + '.png')).convert('RGBA')
        if pieza == 'pupitre' and G.ESCALA_EN_PUPITRE[p] != 1:   # el 7, más pequeño
            _, _, w, h = G.HUECOS_PUPITRE[p]
            cap = cap.resize((round(w), round(h)), Image.LANCZOS)
        fondo.alpha_composite(cap, (round(x), round(y)))
    return fondo.convert('RGB')


def lineas_armario(d):
    """La geometría de mueble_armario.svg: huecos de los paneles (cian),
    separadores, costados y su tramo (amarillo), tapa, franja y riel (verde),
    placas de la regleta (magenta)."""
    for i, p in enumerate(G.ARMARIO):
        x = G.col_x(i)
        d.rectangle([x, G.Y_PANELES, x + G.PANEL, G.Y_PANELES + G.ALTOS[p]], outline=CIAN, width=3)
        xc = x + G.PANEL / 2
        d.rectangle([xc - G.RS.PLACA / 2, G.Y_REGLETA, xc + G.RS.PLACA / 2, G.ALTO_ARMARIO], outline=MAGENTA, width=3)
    for i in range(1, 4):
        x = G.col_x(i) - G.SEP
        for xx in (x, x + G.SEP_MADERA, x + G.SEP_MADERA + G.SEP_CANAL, x + G.SEP):
            d.line([xx, G.TAPA, xx, G.ALTO_ARMARIO], fill=AMARILLO, width=2)
    for xx in (G.COSTADO, G.COSTADO + G.T_CANAL, G.COSTADO + G.T_CANAL + G.T_MADERA):
        for x in (xx, G.ANCHO - xx):
            d.line([x, 0, x, G.ALTO_ARMARIO], fill=AMARILLO, width=2)
    for yy in (G.TAPA, G.Y_PANELES, G.Y_RIEL, G.Y_REGLETA, G.ALTO_ARMARIO):
        d.line([0, yy, G.ANCHO, yy], fill=VERDE, width=2)


def lineas_pupitre(d):
    """mueble_pupitre.svg, en unidades de matriz: huecos de 5, 6 y 7 (cian),
    bordes del cuero (verde), listones (amarillo)."""
    for p in G.PUPITRE:
        x, y, w, h = G.HUECOS_PUPITRE[p]
        d.rectangle([x, y, x + w, y + h], outline=CIAN, width=3)
    y0, y1 = G.BORDE_FONDO, G.Y_ABAJO_PUPITRE
    for xx in (G.X_CUERO, G.X_CUERO + G.CUERO):
        d.line([xx, y0, xx, y1], fill=VERDE, width=2)
    for xx in (G.LISTON, G.ANCHO_PUPITRE - G.LISTON):
        d.line([xx, 0, xx, G.ALTO_PUPITRE], fill=AMARILLO, width=2)


def foto_pupitre(k1=0.0):
    f = [x for x in FOTOS if x['id'] == 'p6-00'][0]
    Q = np.array(medir(f)[0]['esquinas'])
    x6, y6, w6, h6 = G.HUECOS_PUPITRE['panel-6']
    dst = [(x6, y6), (x6 + w6, y6), (x6 + w6, y6 + h6), (x6, y6 + h6)]
    return dict(H=homografia(quitar_distorsion(Q, k1), dst), k1=k1)


def guardar(foto, web, lineas, nombre, salida, rotulo):
    con = foto.copy()
    lineas(ImageDraw.Draw(con))
    reducir = lambda im: im.resize((im.width // 2, im.height // 2), Image.LANCZOS)  # noqa: E731
    con.save(os.path.join(salida, '%s_foto_y_web.jpg' % nombre), quality=88)
    reducir(web).save(os.path.join(salida, '%s_web.jpg' % nombre), quality=88)
    a, b = reducir(con), reducir(web)
    junto = Image.new('RGB', (a.width, a.height + b.height + 40), (255, 255, 255))
    junto.paste(a, (0, 0)); junto.paste(b, (0, a.height + 40))
    ImageDraw.Draw(junto).text((10, a.height + 12), rotulo, fill=(0, 0, 0))
    junto.save(os.path.join(salida, '%s_comparar.jpg' % nombre), quality=88)


def main(salida):
    aj = ajustar()
    print('armario: k1 = %.4f, huecos %s, rms %.1f px' % (aj['k1'], ' '.join('%.1f' % s for s in aj['s']), aj['rms']))
    foto = enderezar(aj, (0, 0, G.ANCHO, G.ALTO_ARMARIO))
    guardar(foto, web_plana('armario', salida), lineas_armario, 'armario', salida,
            'Arriba: foto 00 enderezada por las placas 1-4, con la geometría de la web encima '
            '(cian: huecos de los paneles; amarillo: separadores y costados; verde: tapa, franja, riel, regleta; '
            'magenta: placas de la regleta). Abajo: la web.')
    pj = foto_pupitre()
    foto = enderezar(pj, (0, 0, round(G.ANCHO_PUPITRE), round(G.ALTO_PUPITRE)))
    guardar(foto, web_plana('pupitre', salida), lineas_pupitre, 'pupitre', salida,
            'Arriba: foto 00 enderezada por la matriz 6 (760 x 722 en su hueco, unidades de matriz), con la geometria '
            'de la web encima (cian: huecos de 5, 6 y 7; verde: bordes del cuero; amarillo: listones). Abajo: la web.')


if __name__ == '__main__':
    main(sys.argv[1])
