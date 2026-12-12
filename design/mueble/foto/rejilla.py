#!/usr/bin/env python3
# Recorte de una foto con una rejilla de coordenadas encima, para leer a ojo
# dónde caen las esquinas y los bordes (en px de la foto de entrada).
#
# Uso: python3 rejilla.py foto.jpg x0 y0 x1 y1 escala paso salida.png
import sys
from PIL import Image, ImageDraw

src, x0, y0, x1, y1, esc, paso, out = sys.argv[1], *map(int, sys.argv[2:6]), float(sys.argv[6]), int(sys.argv[7]), sys.argv[8]
im = Image.open(src).convert('RGB').crop((x0, y0, x1, y1))
im = im.resize((int((x1 - x0) * esc), int((y1 - y0) * esc)))
d = ImageDraw.Draw(im)
for x in range((x0 // paso + 1) * paso, x1, paso):
    X = (x - x0) * esc
    d.line([(X, 0), (X, im.height)], fill=(255, 0, 0) if x % (paso * 5) == 0 else (0, 200, 255))
    d.text((X + 2, 2), str(x), fill=(255, 255, 0))
for y in range((y0 // paso + 1) * paso, y1, paso):
    Y = (y - y0) * esc
    d.line([(0, Y), (im.width, Y)], fill=(255, 0, 0) if y % (paso * 5) == 0 else (0, 200, 255))
    d.text((2, Y + 2), str(y), fill=(255, 255, 0))
im.save(out)
