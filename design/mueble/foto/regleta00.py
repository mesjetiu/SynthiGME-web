#!/usr/bin/env python3
# Reparto de las cuatro placas de la regleta en la foto 00 (la única que las
# enseña enteras): la regleta enderezada por el armario (armario.py) a escala 3,
# y en ella, con perfiles locales, los filos de cada placa y los lados de cada
# recuadro impreso. Las cifras salen en fracción del ancho de cada placa, que no
# dependen de la escala (la regleta está más adentro que el armario: en la foto
# sale encogida, pero mide lo mismo de ancho; Carlos, 12-dic-2026).
#
# Las x de partida se leyeron a ojo en la imagen enderezada; cada una se afina
# en ±12 px (escala 3) con la raya más oscura ('raya') o el salto de claridad más
# fuerte ('filo').
#
# Uso: python3 regleta00.py [salida.png]   (con salida, guarda la imagen x3)
import os
import sys
import numpy as np

AQUI = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, AQUI)
import armario  # noqa: E402

ESC = 3.0
CAJA = (300, 880, 3300, 1080)   # px de la web del armario

# (nombre, x leída en la imagen x3, filas y0–y1 del perfil, tipo, sube)
TRAMOS = {
    1: [('placa_izq', 181, 120, 200, 'filo', True), ('pan_izq', 215, 300, 420, 'raya', 0),
        ('pan_der', 800, 300, 420, 'raya', 0), ('ind_izq', 856, 300, 420, 'raya', 0),
        ('ind_der', 2025, 300, 420, 'raya', 0), ('placa_der', 2052, 120, 200, 'filo', False)],
    2: [('placa_izq', 2238, 120, 200, 'filo', True), ('etd_izq', 2492, 300, 420, 'raya', 0),
        ('etd_div', 3201, 320, 420, 'raya', 0), ('etd_der', 3927, 300, 420, 'raya', 0),
        ('placa_der', 4179, 120, 200, 'filo', False)],
    3: [('placa_izq', 4355, 120, 200, 'filo', True), ('ia_izq', 4482, 300, 420, 'raya', 0),
        ('ia_der', 6156, 300, 420, 'raya', 0), ('placa_der', 6270, 120, 200, 'filo', False)],
    4: [('placa_izq', 6445, 150, 200, 'filo', True), ('op_izq', 6510, 300, 420, 'raya', 0),
        ('op_der', 6880, 300, 420, 'raya', 0), ('cp_izq', 6926, 300, 420, 'raya', 0),
        ('cp_der', 7318, 300, 420, 'raya', 0), ('dk_izq', 7353, 300, 420, 'raya', 0),
        ('dk_der', 7597, 300, 420, 'raya', 0), ('ma_izq', 7724, 300, 420, 'raya', 0),
        ('pl_div', 7857, 300, 420, 'raya', 0), ('ma_der', 8248, 300, 420, 'raya', 0),
        ('placa_der', 8330, 150, 250, 'filo', False)],
}


def imagen():
    return armario.enderezar(armario.ajustar(), CAJA, escala=ESC)


def _sub(s, p, i):
    if 0 < i < len(p) - 1:
        a, b, c = p[i - 1], p[i], p[i + 1]
        d = a - 2 * b + c
        return float(s[i] + (0.5 * (a - c) / d if d != 0 else 0))
    return float(s[i])


def vertical(g, x, y0, y1, tipo, sube, r=12):
    xs = np.arange(int(x - r), int(x + r) + 1)
    p = np.median(g[int(y0):int(y1), xs[0]:xs[-1] + 1], axis=0)
    if tipo == 'raya':
        return _sub(xs, p, int(np.argmin(p)))
    gr = np.gradient(np.convolve(p, np.ones(3) / 3, mode='same'))
    gr[:2] = gr[-2:] = 0
    return float(xs[int(np.argmax(gr if sube else -gr))])


def medir(im=None):
    im = im or imagen()
    g = np.asarray(im.convert('L')).astype(float)
    out = {}
    for t, lista in TRAMOS.items():
        pos = {n: vertical(g, x, a, b, tipo, sube) for n, x, a, b, tipo, sube in lista}
        out[t] = pos
    return out


if __name__ == '__main__':
    im = imagen()
    if len(sys.argv) > 1:
        im.save(sys.argv[1])
    m = medir(im)
    ant = None
    for t, pos in m.items():
        a, b = pos['placa_izq'], pos['placa_der']
        print('placa %d: ancho %.1f px de la imagen x3%s' % (
            t, b - a, '' if ant is None else ';  separador anterior %.1f, paso %.1f' % (a - ant[1], a - ant[0])))
        print('   ' + '  '.join('%s %.4f' % (n, (v - a) / (b - a)) for n, v in pos.items()))
        ant = (a, b)
