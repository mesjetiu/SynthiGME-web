"""Plantilla ampliada con rejilla de 1 px del panel y, encima, contornos de
candidatos (rojo: lo dibujado ahora; azul: la propuesta)."""
import sys, json, numpy as np
from PIL import Image, ImageDraw
def ver(npy, rx0, ry0, salida, formas=(), z=20, S=10):
    a = np.load(npy)
    im = Image.fromarray(np.clip(a, 0, 255).astype('uint8')).convert('RGB')
    im = im.resize((im.width*z//S, im.height*z//S), Image.BICUBIC)
    d = ImageDraw.Draw(im)
    for i in range(0, im.width, z):
        d.line([(i, 0), (i, im.height)], fill=(170, 200, 170) if (rx0*z+i) % (5*z) else (60, 160, 60), width=1)
    for j in range(0, im.height, z):
        d.line([(0, j), (im.width, j)], fill=(170, 200, 170) if (ry0*z+j) % (5*z) else (60, 160, 60), width=1)
    P = lambda x, y: ((x-rx0)*z, (y-ry0)*z)
    for color, polis in formas:
        for pol in polis:
            d.line([P(*p) for p in pol], fill=color, width=1)
    im.save(salida)
