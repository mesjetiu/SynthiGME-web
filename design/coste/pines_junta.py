#!/usr/bin/env python3
"""Las fotos de pines.mjs (FOTOS=…) de dos carpetas, juntas: python3 design/coste/pines_junta.py <salida.png> <antes> <después> [standard|audience]
Por columnas, las partes del destello; en cada una, antes, después y en qué se diferencian (la resta, por cuatro)."""
import sys
from PIL import Image, ImageChops, ImageDraw, ImageFont
salida, antes, despues, *resto = sys.argv[1:]
i = resto[0] if resto else 'standard'
L, M = 210, 120
try:
    letra = ImageFont.truetype('DejaVuSans.ttf', 14)
except OSError:
    letra = ImageFont.load_default(14)
filas = [(e, q) for e in ('solo', 'rodeado', 'borde') for q in ('pone', 'quita')]
im = Image.new('RGB', (M + 9 * (L + 4) + 16, 46 + len(filas) * (L + 4)), 'white')
d = ImageDraw.Draw(im)
peor = []
for g, t in enumerate((0, 50, 90)):
    x0 = M + g * (3 * (L + 4) + 8)
    d.text((x0, 4), ('al empezar', 'a la mitad', 'casi al acabar')[g], fill='black', font=letra)
    for k, n in enumerate(('antes', 'después', 'diferencia ×4')):
        d.text((x0 + k * (L + 4), 24), n, fill='black', font=letra)
    for y, (e, q) in enumerate(filas):
        a, b = (Image.open(f'{c}/{i}-{e}-{q}-{t}.png').convert('RGB') for c in (antes, despues))
        r = ImageChops.difference(a, b)
        h = r.convert('L').histogram(); n = sum(h)
        peor.append((e, q, t, max(v for v, c in enumerate(h) if c), sum(v * c for v, c in enumerate(h)) / n, sum(h[11:]) / n * 100))
        for k, f in enumerate((a, b, r.point(lambda v: min(255, v * 4)))):
            im.paste(f.resize((L, L)), (x0 + k * (L + 4), 46 + y * (L + 4)))
        if not g:
            d.text((4, 46 + y * (L + 4) + 90), f'{e},\n{q}', fill='black', font=letra)
im.save(salida)
print('escena | parte % | la mayor diferencia (0-255) | la media | % de puntos que cambian más de 10')
for e, q, t, m, md, pc in peor:
    print(f'{e}, {q} | {t} | {m} | {md:.1f} | {pc:.1f}')
