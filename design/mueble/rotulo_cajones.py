#!/usr/bin/env python3
# Los rótulos de los cajones de los altavoces: el logo de Fuzzy Gab y el nombre del Gabinete, en blanco (la maqueta A de
# maqueta_hueco_pie.py, aprobada por Carlos el 20-dic-2026). Cada cajón lleva el suyo, porque el altavoz de la izquierda es el
# de la derecha del revés y el rótulo no puede salir del revés.
#
#   src/assets/panels/sala_rotulo_izq.webp, sala_rotulo_der.webp   solo el trozo de la lámina de sala_genelec.webp con letras
#
# Dice qué trozo es: va en proporciones.json (sala.genelec.rotulo), en partes de la lámina. El logo no se copia aquí: se baja de
# su web (https://fuzzygab.uclm.es/wp-content/uploads/2020/11/fuzzy.png).
#
# Uso (numpy, pillow y la letra Fira Sans):  python design/mueble/rotulo_cajones.py <fuzzy.png>
import os
import sys
import tempfile

from PIL import Image, ImageChops

AQUI = os.path.dirname(os.path.abspath(__file__))
SALIDA = os.path.join(AQUI, '..', '..', 'src', 'assets', 'panels')
ESCALA = .5                             # de los 2048 × 4096 de la lámina doble
sys.argv = [sys.argv[0], sys.argv[1], tempfile.mkdtemp()]
import maqueta_hueco_pie as maqueta     # noqa: E402  (hace sus maquetas en ese directorio)

laminas = {'izq': maqueta.a_la_lamina(maqueta.cajon_rotulado(), -1), 'der': maqueta.a_la_lamina(maqueta.cajon_rotulado(), 1)}
x0, y0, x1, y1 = ImageChops.lighter(*(im.getchannel('A') for im in laminas.values())).getbbox()
W, H = laminas['izq'].size
x0, y0, x1, y1 = (x0 - 8) // 16 * 16, (y0 - 8) // 16 * 16, -(-(x1 + 8) // 16) * 16, -(-(y1 + 8) // 16) * 16
for lado, im in laminas.items():
    t = im.crop((x0, y0, x1, y1))
    # Un solo color, también donde no hay letra: si no, los bordes salen oscuros al reducirla
    liso = Image.new('RGBA', t.size, (206, 204, 198, 0))
    liso.putalpha(t.getchannel('A'))
    liso = liso.resize((round(t.width * ESCALA), round(t.height * ESCALA)), Image.LANCZOS)
    ruta = os.path.join(SALIDA, f'sala_rotulo_{lado}.webp')
    liso.save(ruta, quality=80, alpha_quality=90, method=6, exact=True)
    print(os.path.basename(ruta), liso.size, f'{os.path.getsize(ruta) / 1024:.1f} KB')
print(f'"rotulo": {{ "x": {x0 / W:g}, "y": {y0 / H:g}, "ancho": {(x1 - x0) / W:g}, "alto": {(y1 - y0) / H:g} }}')
