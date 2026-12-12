#!/usr/bin/env python3
# Fase A del cuaderno module_research/mueble/pupitre-foto.md: casa cada panel
# de la web (tests/visual/baseline/panel-N.png, 760 de ancho y su alto) con su placa real
# enderezada (proporciones.py) y saca, por panel, cuánto recorta o añade la web
# en cada lado y cuánto estira el contenido en vertical.
#
# Uso: python3 casar_todos.py [carpeta_para_las_superposiciones]
#
# Convenios: la placa enderezada tiene 760 de ancho y empieza en (40, 40);
# casar() da x_foto = sx·x_web + tx, y_foto = sy·y_web + ty. Todo se expresa en
# fracción del ancho de la placa (760 px = 1). «Recorta» > 0: la web deja
# fuera esa franja de la placa real; < 0: la web enseña más que la placa.
import os
import sys
import numpy as np
from PIL import Image

AQUI = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, AQUI)
from casar import casar, superponer, trazos  # noqa: E402
from proporciones import placa_enderezada  # noqa: E402

BASE = os.path.join(AQUI, '..', '..', '..', 'tests', 'visual', 'baseline')
M = 40  # margen alrededor de la placa enderezada

# id de proporciones.json, alto/ancho del rectángulo medido con la cámara
# (tabla del cuaderno), captura de la web y punto de partida de casar (las
# matrices, con su rejilla periódica, necesitan partir cerca).
CASOS = [
    ('panel 1', 'p1-03', 0.998, 'panel-1', (1, 1, 40, 40)),
    ('panel 2', 'p2-00', 0.996, 'panel-2', (1, 1, 40, 40)),
    ('panel 3', 'p3-14', 1.002, 'panel-3', (1, 1, 40, 40)),
    ('panel 4', 'p4-04', 0.993, 'panel-4', (1, 1, 40, 40)),
    ('matriz 5', 'p5-16', 0.879, 'panel-5', (1, 1, 40, 40)),
    ('matriz 6', 'p6-02', 0.950, 'panel-6', (1, 1, 40, 40)),
    ('panel 7', 'p7-11', 1.021, 'panel-output', (1, 1, 40, 40)),
]
# Rectángulos que no son la placa entera: la placa entera, en alto/ancho.
#  - matriz 5 (foto 16): la foto no enseña el borde de abajo; se toma el de la
#    matriz 6 en coordenadas de la web (las dos placas casan igual en lo demás).
#  - panel 7 (foto 11): hasta la línea de abajo del recuadro; por debajo quedan
#    0,094 veces la altura de los canales (foto 10): la placa, 760 × 814.
PANEL7_ALTO = 814 / 760


def externos(web, umbral=3, fraccion=0.15):
    """Filas y columnas extremas con trazos largos en la web (las líneas y
    recuadros impresos más de fuera)."""
    t = trazos(web) > umbral

    def ext(v):
        i = np.where(v > fraccion)[0]
        return (int(i[0]), int(i[-1])) if len(i) else None
    return ext(t.mean(1)), ext(t.mean(0))


def main(salida=None):
    res = {}
    for nombre, fid, a, captura, p0 in CASOS:
        foto = placa_enderezada(fid, a, margen=M)
        web = Image.open(os.path.join(BASE, captura + '.png'))
        p, v = casar(web, foto, p0)
        res[nombre] = dict(fid=fid, a=a, p=p, ncc=v, web=web, foto=foto)
    # la placa entera
    s6 = res['matriz 6']['p']
    y_abajo_web = (M + 760 * 0.950 - s6[3]) / s6[1]
    s5 = res['matriz 5']['p']
    res['matriz 5']['a'] = (s5[3] + s5[1] * y_abajo_web - M) / 760
    res['panel 7']['a'] = PANEL7_ALTO

    print('%-9s %-6s %6s %5s %6s %6s | %-27s | %s' % (
        'panel', 'foto', 'alto/', 'NCC', 'escala', 'estira', 'la web recorta (arr ab izq der)',
        'márgenes hasta lo impreso, real (web)'))
    for nombre, r in res.items():
        sx, sy, tx, ty = r['p']
        a = r['a']
        alto_web = r['web'].height  # 760, o el alto propio del panel tras la fase B (722, 814)
        rec = [ty - M, (M + 760 * a) - (ty + alto_web * sy), tx - M, (M + 760) - (tx + 760 * sx)]
        filas, cols = externos(r['web'])
        marg = ''
        if filas and nombre != 'panel 2':  # en el 2, el osciloscopio no da líneas
            marg += 'arr %.3f (%.3f) ab %.3f (%.3f) ' % (
                (ty + sy * filas[0] - M) / 760, filas[0] / 760,
                (M + 760 * a - ty - sy * filas[1]) / 760, (alto_web - filas[1]) / 760)
        if cols:
            marg += 'izq %.3f (%.3f) der %.3f (%.3f)' % (
                (tx + sx * cols[0] - M) / 760, cols[0] / 760,
                (M + 760 - tx - sx * cols[1]) / 760, (760 - cols[1]) / 760)
        print('%-9s %-6s %6.3f %5.2f %6.3f %6.3f | %s | %s' % (
            nombre, r['fid'], a, r['ncc'], 1 / sx, sx / sy,
            ' '.join('%+.3f' % (x / 760) for x in rec), marg))
        if salida:
            os.makedirs(salida, exist_ok=True)
            foto = r['foto']
            alto = int(round(M + 760 * a + M))
            if foto.height < alto:  # que se vea dónde cae el borde que la foto no enseña
                lienzo = Image.new(foto.mode, (foto.width, alto))
                lienzo.paste(foto, (0, 0))
                foto = lienzo
            im = superponer(r['web'], foto, r['p'], (M, M, M + 760, M + 760 * a))
            im.save(os.path.join(salida, 'casado_%s.png' % nombre.replace(' ', '')))
    return res


if __name__ == '__main__':
    main(sys.argv[1] if len(sys.argv) > 1 else None)
