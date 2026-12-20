#!/usr/bin/env python3
"""Mandos del osciloscopio Gould OS300 (panel 2), vistos de frente.

Copiados de las fotos del aparato (repo de investigación, fotos/gould_os300/):
tapa lisa gris caqui, faldón estriado que asoma por debajo y, en los selectores,
una aleta a cada lado; la que apunta lleva una ranura clara.

Aquí va solo lo que gira. El brillo de la tapa no gira con el mando: es un
degradado aparte (.gould-knob .knob-center, en la hoja de estilos).

    python3 design/knobs/generar_mandos_gould.py
"""

import math
import os

AQUI = os.path.dirname(os.path.abspath(__file__))
SALIDA = os.path.join(AQUI, '..', '..', 'src', 'assets', 'knobs')

TAPA, CANTO = '#978d7c', '#c3bbad'
FALDON, SURCO, CRESTA, BORDE = '#7b6c57', '#54473a', '#9a8b74', '#3a3026'
MARCA = '#f1ece0'


def p(r, grados):
    """Punto a `r` del centro; 0° arriba, a derechas."""
    a = math.radians(grados)
    return f'{r * math.sin(a):.2f} {-r * math.cos(a):.2f}'


def festoneado(r, hondo, estrias, por_estria=8):
    """Contorno del faldón: cresta redonda, surco más estrecho."""
    n = estrias * por_estria
    puntos = []
    for i in range(n):
        fase = 2 * math.pi * i / por_estria
        puntos.append(p(r - hondo * (0.5 - 0.5 * math.cos(fase)) ** 1.6, 360 * i / n))
    return 'M ' + ' L '.join(puntos) + ' Z'


def sector(r0, r1, desde, hasta):
    return f'M {p(r0, desde)} L {p(r1, desde)} L {p(r1, hasta)} L {p(r0, hasta)} Z'


def mando(faldon, tapa, estrias, aletas=False):
    paso = 360 / estrias
    s = []
    if aletas:
        ancho = 7.5
        # La lisa, abajo, y la que apunta, con su ranura clara
        s.append(f'<path d="M {-ancho} 20 V 47.5 Q 0 49.6 {ancho} 47.5 V 20 Z" fill="{FALDON}" '
                 f'stroke="{BORDE}" stroke-width="1"/>')
        s.append(f'<path d="M {-ancho} -20 V -47.5 Q 0 -49.6 {ancho} -47.5 V -20 Z" fill="{CRESTA}" '
                 f'stroke="{BORDE}" stroke-width="1"/>')
    s.append(f'<path d="{festoneado(faldon, faldon * 0.07, estrias)}" fill="{FALDON}" '
             f'stroke="{BORDE}" stroke-width="1"/>')
    surcos = ' '.join(sector(tapa - 1, faldon * 0.94, (k + 0.5) * paso - paso * 0.16,
                             (k + 0.5) * paso + paso * 0.16) for k in range(estrias))
    crestas = ' '.join(sector(tapa - 1, faldon * 0.97, k * paso - paso * 0.12,
                              k * paso + paso * 0.12) for k in range(estrias))
    s.append(f'<path d="{surcos}" fill="{SURCO}"/><path d="{crestas}" fill="{CRESTA}"/>')
    if aletas:
        s.append(f'<path d="M -5.5 -{tapa - 2} V -47 M 5.5 -{tapa - 2} V -47" stroke="{BORDE}" stroke-width="0.8"/>')
        s.append(f'<path d="M -2.7 -{tapa - 2} V -47.4 M 2.7 -{tapa - 2} V -47.4" stroke="{MARCA}" stroke-width="3"/>')
    s.append(f'<circle r="{tapa}" fill="{TAPA}" stroke="{CANTO}" stroke-width="1.2"/>')
    return ('<svg xmlns="http://www.w3.org/2000/svg" viewBox="-50 -50 100 100">'
            + ''.join(s) + '</svg>\n')


for nombre, svg in (('gould-small', mando(48.5, 34, 12)),
                    ('gould-mode', mando(43.5, 33, 12, aletas=True)),
                    ('gould-range', mando(43.5, 35.5, 14, aletas=True))):
    with open(os.path.join(SALIDA, f'{nombre}.svg'), 'w', encoding='utf-8') as fh:
        fh.write(svg)
    print('escrito', f'{nombre}.svg', len(svg), 'bytes')
