#!/usr/bin/env python3
# Cuánto sobresalen los mandos del panel 7, sacado de fotos/11 (desde encima) y fotos/00 (de frente).
# Estudio: module_research/mueble/estudio.md, «El panel 7 en relieve».
#
# Ajusta la cámara de cada foto con el marco serigrafiado, cuyos puntos se conocen en px del panel de
# la web, y busca para cada mando la altura a la que su punta cae donde se ve. Con una carpeta, deja
# además las dos fotos con las piezas (mandos_panel7.json) dibujadas encima, para comprobarlas a ojo.
#
# Uso (numpy y pillow):  python design/mueble/medir_mandos_panel7.py [carpeta]
import json
import os
import sys

import numpy as np

AQUI = os.path.dirname(os.path.abspath(__file__))
CENTRO = np.array([800., 600.])   # las fotos, de 1600 × 1200, no están recortadas
X8 = (81, 166, 252, 337, 423, 508, 594, 679)

# Por foto: cruces del marco, (x, y) en el panel → (x, y) en la foto; y capuchones de las perillas
FOTOS = {
    '11_panel7_entero': dict(
        marco=[
            (38, 89, 427, 271), (253, 89, 697, 270), (507, 89, 1016, 267), (721, 89, 1283, 264),
            (38, 330, 403, 546), (253, 330, 696, 545), (507, 330, 1037, 542), (721, 330, 1325, 539),
            (38, 752.5, 347, 1157), (124, 752.5, 483, 1152), (210, 752.5, 619, 1150), (295.5, 752.5, 752, 1147),
            (380.5, 752.5, 886, 1145), (465.5, 752.5, 1021, 1143), (550, 752.5, 1155, 1141), (636, 752.5, 1287, 1139),
            (721, 752.5, 1419, 1137)],
        capuchones=[(89, 201, 470.5, 373.2), (89, 284, 463, 472.2), (671, 201, 1249.5, 368.5), (671, 284, 1261.9, 465.3)]
        + [(x, 386, *p) for x, p in zip(X8, ((444, 603.2), (567.7, 602.5), (689.4, 601), (810.1, 600.5), (930.2, 598.9), (1050.8, 597.2), (1173, 596.8), (1295.7, 595.6)))],
        puntas=dict(reloj=[(380.5, 289.5, 866.5, 473.5)], teclas=[(269.3, 223.5, 717, 405.5), (363.6, 223.5, 843, 404), (300.7, 223.5, 759, 405)],
                    joystick=[(185, 242, 577, 431)], interruptor=[(269.3, 152.5, 717, 323), (300.7, 152.5, 758, 323), (332.1, 152.5, 799, 322)]),
        q0=[1300, 1, -.3, .01, .01, 0, 0, 950, 30]),
    '00_conjunto': dict(
        marco=[
            (38, 89, 1121.7, 828.3), (253, 89, 1227.7, 831), (507, 89, 1355.7, 833.3), (721, 89, 1465, 835.7),
            (38, 330, 1145.3, 882.3), (124, 330, 1190.7, 883.3), (210, 330, 1238.3, 885), (295.5, 330, 1285, 886.7),
            (380.5, 330, 1330.7, 887.7), (465.5, 330, 1377.3, 888.7), (550, 330, 1425, 890), (636, 330, 1473.3, 891),
            (38, 752.5, 1195, 1007.3), (124, 752.5, 1250.7, 1009), (210, 752.5, 1307.3, 1011), (295.5, 752.5, 1365, 1013),
            (380.5, 752.5, 1422.7, 1015.3), (465.5, 752.5, 1481, 1017.3), (550, 752.5, 1540, 1019.7), (636, 752.5, 1598.3, 1021.7)],
        capuchones=[(89, 201, 1157.7, 837), (89, 284, 1166.7, 855), (671, 201, 1465, 844), (671, 284, 1484.7, 863.3)]
        + [(x, 386, *p) for x, p in zip(X8, ((1174.3, 881), (1222, 882.7), (1270, 884.3), (1318, 885), (1366.7, 886), (1416, 887.3), (1465.7, 889), (1516, 890)))],
        puntas=dict(reloj=[(380.5, 289.5, 1324.5, 857)], joystick=[(185, 242, 1213.6, 847), (575, 242, 1422.5, 852)],
                    interruptor=[(300.7, 152.5, 1260.5, 837), (363.6, 152.5, 1292.5, 837.5), (426.5, 152.5, 1325, 838.5)]),
        q0=[1300, 1, -1, .01, .01, 900, 500, 2400, 30]),
}


def giro(r):
    t = np.linalg.norm(r)
    k = r / t
    K = np.array([[0, -k[2], k[1]], [k[2], 0, -k[0]], [-k[1], k[0], 0]])
    return np.eye(3) + np.sin(t) * K + (1 - np.cos(t)) * K @ K


def proyectar(q, x, y, h):
    """q: focal, alto del panel real entre el de la web, giro, posición y altura. h sale hacia quien mira."""
    p = np.stack([np.asarray(x) - 380., (np.asarray(y) - 380.) * q[1], -np.asarray(h, float) * np.ones(len(x))])
    c = giro(q[2:5]) @ p + q[5:8, None]
    return (CENTRO[:, None] + q[0] * c[:2] / c[2]).T


def ajustar(f, q, vueltas=600):
    lam, r = 1e-2, f(q)
    for _ in range(vueltas):
        J = np.stack([(f(q + d) - r) / d.sum() for d in np.diag(np.maximum(1e-6, np.abs(q) * 1e-6))], 1)
        A = J.T @ J
        paso = np.linalg.solve(A + lam * np.diag(np.diag(A) + 1e-12), -J.T @ r)
        r2 = f(q + paso)
        q, r, lam = (q + paso, r2, lam * .3) if r2 @ r2 < r @ r else (q, r, min(lam * 5, 1e8))
    return q, r


def camara(foto):
    m, c = np.array(foto['marco'], float), np.array(foto['capuchones'], float)

    def residuo(q):
        return np.concatenate([(proyectar(q, m[:, 0], m[:, 1], 0) - m[:, 2:]).ravel(),
                               (proyectar(q, c[:, 0], c[:, 1], q[8]) - c[:, 2:]).ravel()])
    q, r = ajustar(residuo, np.array(foto['q0'], float))
    n = 2 * len(m)
    print(f'  focal {q[0]:.0f} px · alto real del panel {q[1]:.3f} · error: marco {np.sqrt(np.mean(r[:n]**2)):.2f} px, capuchones {np.sqrt(np.mean(r[n:]**2)):.2f} px')
    print(f'  perillas: {q[8]:.1f}')
    return q


def altura(q, x, y, u, v):
    hs = np.linspace(-20, 120, 2801)
    d = np.hypot(*(proyectar(q, np.full_like(hs, x), np.full_like(hs, y), hs) - (u, v)).T)
    return hs[d.argmin()], d.min()


def poner_piezas(q, foto, carpeta):
    """Las piezas, en alambre, sobre la foto."""
    from PIL import Image, ImageDraw
    with open(os.path.join(AQUI, 'mandos_panel7.json'), encoding='utf-8') as fh:
        mandos = json.load(fh)
    k = 3
    im = Image.open(os.path.join(AQUI, '../../module_research/mueble/fotos', f'{foto}.jpg')).convert('RGB')
    im = im.resize((im.width * k, im.height * k), Image.LANCZOS)
    d = ImageDraw.Draw(im)

    def linea(pts, color, cerrada=True):
        p = [tuple(a * k) for a in proyectar(q, *np.array(pts, float).T)]
        d.line(p + p[:1] if cerrada else p, fill=color, width=2)
    a = np.linspace(0, 2 * np.pi, 48, endpoint=False)
    for tipo, sitios in mandos['sitios'].items():
        for x, y, *_ in sitios:
            for paso in mandos['perfiles'][tipo]:
                h, r = paso['h'], paso.get('r')
                if r is not None:
                    linea([(x + r * np.cos(t), y + r * np.sin(t), h) for t in a], (255, 0, 200))
                else:
                    x0, y0, x1, y1 = paso['caja']
                    linea([(x + x0, y + y0, h), (x + x1, y + y0, h), (x + x1, y + y1, h), (x + x0, y + y1, h)], (0, 190, 0))
    us = np.array([p[2:] for p in FOTOS[foto]['marco']])
    (x0, y0), (x1, y1) = us.min(0) - 20, us.max(0) + 20
    im.crop((int(x0 * k), int(y0 * k), int(min(1600, x1) * k), int(y1 * k))).save(os.path.join(carpeta, f'encima_{foto[:2]}.png'))


if __name__ == '__main__':
    for nombre, foto in FOTOS.items():
        print(nombre)
        q = camara(foto)
        for que, puntos in foto['puntas'].items():
            print(f'  {que}:', ', '.join('{:.1f} (a {:.1f} px)'.format(*altura(q, *p)) for p in puntos))
        if len(sys.argv) > 1:
            poner_piezas(q, nombre, sys.argv[1])
