#!/usr/bin/env python3
"""Niveles de detalle de las imágenes de las páginas de prueba de techo.

Lo llama generar.mjs: de cada PNG (un panel a 2048 px, una pieza del mueble a
4096 px de ancho) saca sus niveles reducidos (Lanczos) y los guarda en WebP.
A la cara del armario (armario y paneles 1-4) le pone antes la luz de Ajustes:
el velo negro de la aplicación, ya pintado en la imagen (un velo de opacidad α
deja 1 − α del valor sRGB), para que las páginas de prueba no necesiten una
capa más.

Uso: convertir.py <carpeta de PNG> <carpeta de destino> '<json de opciones>'
"""
import json
import sys
from pathlib import Path

from PIL import Image

Image.MAX_IMAGE_PIXELS = None
CALIDAD = 80


def con_velo(img, luz):
    """Multiplica el color por lo que deja pasar el velo de esa luz (en %)."""
    deja = (min(1.0, max(0.0, luz / 100.0))) ** (1 / 2.2)
    r, g, b, a = img.split()
    tabla = [round(v * deja) for v in range(256)]
    return Image.merge('RGBA', (r.point(tabla), g.point(tabla), b.point(tabla), a))


def guardar(img, destino):
    # Sin transparencia de verdad, fuera el canal alfa: pesa menos y se pinta sin mezclar
    if img.getextrema()[3][0] == 255:
        img = img.convert('RGB')
    img.save(destino, 'WEBP', quality=CALIDAD, method=6)
    return destino.stat().st_size


def main():
    origen, destino, opciones = Path(sys.argv[1]), Path(sys.argv[2]), json.loads(sys.argv[3])
    destino.mkdir(parents=True, exist_ok=True)
    for viejo in destino.glob('*.webp'):
        viejo.unlink()
    total = 0
    trabajos = [(p, opciones['nivelesPanel']) for p in opciones['paneles']]
    trabajos += [(p, opciones['nivelesMueble']) for p in ('armario', 'pupitre', 'reposabrazos')]
    for nombre, niveles in trabajos:
        img = Image.open(origen / f'{nombre}.png').convert('RGBA')
        if nombre in opciones['conVelo']:
            img = con_velo(img, opciones['luz'])
        for px in niveles:
            alto = round(img.height * px / img.width)
            nivel = img if (px, alto) == img.size else img.resize((px, alto), Image.LANCZOS)
            peso = guardar(nivel, destino / f'{nombre}-{px}.webp')
            total += peso
            print(f'  {nombre}-{px}.webp  {px} × {alto}  {peso / 1024:.0f} KB')
    print(f'  total: {total / 1024 / 1024:.2f} MB')


if __name__ == '__main__':
    main()
