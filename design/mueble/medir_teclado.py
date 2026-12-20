#!/usr/bin/env python3
# Las medidas del teclado doble de Cuenca, sacadas de tres fotos a la vez (module_research/mueble/estudio.md, «El
# teclado, en su sitio»). Las fotos son de terceros y no están en el repo: aquí, solo los puntos leídos en ellas.
#
#   F  de frente, 2019, 4032 × 3024 (matrixsynth)          S  de tres cuartos, 2019, 1356 × 1217 (liberaldecastilla)
#   P  de tres cuartos, 2021, 1000 × 666 (la de prensa de fuzzygab.uclm.es/1561)
#
# La escala la dan las teclas: 36 blancas a 23,5 mm. Se buscan a la vez las tres cámaras y la forma (simétrica), con
# el menor error en las fotos. x: desde el centro; y: hacia arriba; z: hacia quien toca; el cero, el canto de
# delante de las teclas de abajo. En mm.
#
# Uso (numpy y scipy):  python design/mueble/medir_teclado.py
import numpy as np
from scipy.optimize import least_squares

H = 36 * 23.5 / 2
FORMA = dict(largo=145, sube=0, dz=100, dy=70, xi=473, xo=490, zB=10, yA=-70, yB=5, zC=-90, yC=120, zD=-330,
             zf=8, ex0=-423, ex1=-242, ey1=-12, ey0=-64, sx0=170, sx1=423)
N = list(FORMA)


def puntos(f):
    g = dict(zip(N, f))
    p = {}
    for lado, s in (('l', -1), ('r', 1)):
        p['LKf' + lado] = (s * H, 0, 0)
        p['LKb' + lado] = (s * H, g['sube'], -g['largo'])
        p['UKf' + lado] = (s * H, g['dy'], -g['dz'])
        p['UKb' + lado] = (s * H, g['dy'] + g['sube'], -g['dz'] - g['largo'])
        for donde, x in (('o', g['xo']), ('i', g['xi'])):
            for n, y, z in (('A', 'yA', 'zB'), ('B', 'yB', 'zB'), ('C', 'yC', 'zC'), ('D', 'yC', 'zD'), ('E', 'yA', 'zD')):
                p[n + donde + lado] = (s * x, g[y], g[z])
    for n, x, y in (('E1', 'ex0', 'ey1'), ('E2', 'ex1', 'ey1'), ('E3', 'ex1', 'ey0'), ('E4', 'ex0', 'ey0'),
                    ('S1', 'sx0', 'ey1'), ('S2', 'sx1', 'ey1'), ('S3', 'sx1', 'ey0'), ('S4', 'sx0', 'ey0')):
        p[n] = (g[x], g[y], g['zf'])
    return p


def lee(dx, dy, k, **q):
    return {n: (dx + x / k, dy + y / k) for n, (x, y) in q.items()}


F = {**lee(1100, 2030, 1.5, LKfl=(250, 416), LKbl=(328, 322), UKfl=(316, 192), UKbl=(388, 128), Col=(120, 142), Cil=(163, 142),
           Bol=(43, 393), Bil=(95, 393), Aol=(40, 617), Ail=(97, 612), E1=(248, 457), E2=(788, 457), E3=(788, 612), E4=(247, 612)),
     **lee(2100, 2030, 1.5, LKfr=(1245, 410), LKbr=(1085, 322), UKfr=(1155, 195), UKbr=(1010, 122), Cir=(1303, 125), Cor=(1350, 125),
           Bir=(1405, 378), Bor=(1450, 362), Air=(1397, 598), Aor=(1455, 600), S1=(498, 455), S2=(1250, 458), S3=(1250, 606), S4=(498, 604))}
S = {**lee(540, 870, 2, LKfl=(375, 235), LKfr=(1258, 185), UKfl=(235, 138), UKfr=(1120, 113), Col=(160, 105), Cil=(185, 103),
           Bol=(285, 238), Bil=(310, 228), Aol=(290, 376), Ail=(315, 372), Cir=(1185, 79), Bir=(1310, 160), Bor=(1322, 157), Air=(1308, 268),
           E1=(382, 268), E2=(622, 250), E3=(624, 340), E4=(384, 364), S1=(1052, 227), S2=(1267, 205), S3=(1268, 273), S4=(1053, 297)),
     **lee(400, 850 - 680 / 1.5, 1.5, Dol=(165, 788), Eol=(165, 968))}
P = {**lee(340, 370, 3.5, LKfl=(163, 315), LKfr=(1203, 262), LKbr=(1140, 192), UKfl=(198, 210), UKfr=(1165, 155), UKbr=(1130, 95),
           Col=(130, 182), Bol=(82, 303), Aol=(90, 388), Cor=(1243, 108), Bor=(1293, 232), Aor=(1298, 325),
           E1=(163, 325), E2=(373, 320), E3=(377, 378), E4=(165, 387), S1=(878, 293), S2=(1208, 272), S3=(1212, 335), S4=(882, 355))}
# Las patas, por el eje de cada tubo: dos puntos, que no tienen por qué ser los extremos (por arriba las tapa la caja).
# d y t, delante y detrás. Lo único que se ve entero son los pies de atrás, en la P
PATAS = {
    'F': {k: [(1050 + x * 1.5, 1980 + y * 1.5) for x, y in q] for k, q in dict(
        dl=((105, 310), (98.5, 690)), tl=((171, 310), (180, 690)), dr=((1291, 310), (1306, 600)), tr=((1212, 310), (1210.5, 600))).items()},
    'S': {k: [(540 + x / 2, 870 + y / 2) for x, y in q] for k, q in dict(
        dl=((284, 380), (302, 690)), tl=((24, 360), (15, 690)), dr=((1255, 285), (1298, 690)), tr=((980, 310), (952, 690))).items()},
    'P': {k: [(330 + x / 3, 440 + y / 3) for x, y in q] for k, q in dict(
        dl=((161, 125), (208, 670)), tl=((255, 125), (311, 470)), dr=((1101, 85), (1154, 670)), tr=((1045, 90), (1058, 458))).items()}}
PIES = {'tl': (433.7, 598), 'tr': (682.7, 594)}
FOTOS = {'F': (F, (4032, 3024), 4.0, [3200, 0, 0, 0, 0, 150, -1700]), 'S': (S, (1356, 1217), 1.3, [1300, .5, 0, 0, -900, 100, -1300]),
         'P': (P, (1000, 666), 1.0, [600, 0, -.4, 0, 0, 500, -1000])}


def giro(a, b, c):
    ca, sa, cb, sb, cc, sc = np.cos(a), np.sin(a), np.cos(b), np.sin(b), np.cos(c), np.sin(c)
    return (np.array([[cc, -sc, 0], [sc, cc, 0], [0, 0, 1]]) @ np.array([[1, 0, 0], [0, cb, -sb], [0, sb, cb]])
            @ np.array([[ca, 0, sa], [0, 1, 0], [-sa, 0, ca]]))


def proyecta(cam, X, tam, pp=(0, 0)):
    f, a, b, c, x, y, z = cam        # a: guiñada; b: cabeceo; c: alabeo; (x, y, -z): dónde está
    Y = (X - np.array([x, y, -z])) @ giro(a, b, c).T
    return np.stack([tam[0] / 2 + pp[0] + f * Y[:, 0] / -Y[:, 2], tam[1] / 2 + pp[1] - f * Y[:, 1] / -Y[:, 2]], 1)


def resto(v, detalle=False):
    forma, cams = v[:len(N)], v[len(N):]
    todos = puntos(forma)
    r = []
    for i, (k, (q, tam, s, _)) in enumerate(FOTOS.items()):
        c = cams[i * 9:i * 9 + 9]
        ns = list(q)
        e = (proyecta(c[:7], np.array([todos[n] for n in ns]), tam, c[7:]) - np.array([q[n] for n in ns])) / s
        if detalle:
            m = np.hypot(*e.T) * s
            print(k, 'error medio', round(m.mean(), 2), 'px; los peores:', ', '.join(f'{ns[j]} {m[j]:.1f}' for j in np.argsort(-m)[:5]),
                  '| cámara', np.round(c, 2))
        r += [e.ravel(), c[7:] / (tam[0] * (.002 if k == 'F' else .08))]   # el centro de la foto, salvo que esté recortada
    g = dict(zip(N, forma))
    r.append(np.array([(forma[j] - FORMA[n]) / 400 for j, n in enumerate(N)]))
    # Tres fotos casi a la misma altura no separan bien el fondo de la inclinación. Lo que se sabe: las teclas están a
    # nivel (± 4 mm de delante a detrás), lo que se ve de una blanca son los 150 mm de siempre (± 5) y la F es de un
    # móvil de 4032 px sin recortar (de 26 a 29 mm equivalentes)
    r.append(np.array([g['sube'] / 4 * 3, (g['largo'] - 150) / 5 * 3, (cams[0] - 3150) / 150 * 3]))
    return np.concatenate(r)


def patas(cams, yA):
    """Con las cámaras ya puestas, el eje de cada pata arriba y en el suelo. El suelo lo acota el mueble: la caja cabe
    debajo del reposabrazos, que está a 762 mm (foto S), así que como mucho a 762 - yC."""
    def r(v):
        x, abre, zd, zds, zt, zts, suelo = v
        e = []
        for k, ejes in PATAS.items():
            i = list(FOTOS).index(k) * 9
            for n, (a, b) in ejes.items():
                s = -1 if n[1] == 'l' else 1
                z0, z1 = (zd, zds) if n[0] == 'd' else (zt, zts)
                q = proyecta(cams[i:i + 7], np.array([(s * x, yA, z0), (s * (x + abre), suelo, z1)]), FOTOS[k][1], cams[i + 7:i + 9])
                d = (q[1] - q[0]) / np.hypot(*(q[1] - q[0]))
                e += [((p[0] - q[0][0]) * d[1] - (p[1] - q[0][1]) * d[0]) / FOTOS[k][2] for p in (a, b)]
                if k == 'P' and n in PIES:
                    e += list((q[1] - np.array(PIES[n])) / 2)
        return np.array(e + [(suelo + 680) / 8, abre / 10])
    s = least_squares(r, [455, 0, -30, 40, -250, -330, -680], loss='soft_l1')
    print('patas: error medio', round(np.abs(r(s.x)).mean(), 2), 'px')
    for n, x in zip(('x del eje', 'se abren', 'z delante arriba', 'z delante en el suelo', 'z detrás arriba', 'z detrás en el suelo', 'suelo'), s.x):
        print(f'  {n:22} {x:8.1f}')


if __name__ == '__main__':
    v0 = np.concatenate([list(FORMA.values())] + [c + [0, 0] for *_, c in FOTOS.values()]).astype(float)
    mejor = None
    for ay in (-.7, .7):
        for fs in (1000, 1800):
            v = v0.copy()
            i = len(N) + 9
            v[i:i + 7] = [fs, ay, -.1, 0, -900 if ay > 0 else 900, 200, -1200]
            for c in range(3):                     # z de la cámara, hacia quien mira
                v[len(N) + c * 9 + 6] = -abs(v[len(N) + c * 9 + 6])
            r = least_squares(resto, v, x_scale=np.maximum(np.abs(v), 1), loss='soft_l1', max_nfev=4000)
            if mejor is None or r.cost < mejor.cost:
                mejor = r
    resto(mejor.x, True)
    J = mejor.jac
    cov = np.linalg.pinv(J.T @ J)
    for n, x, d in zip(N, mejor.x, np.sqrt(np.diag(cov))):
        print(f'{n:6} {x:8.1f} ± {d:.1f}')
    patas(mejor.x[len(N):], dict(zip(N, mejor.x))['yA'])
