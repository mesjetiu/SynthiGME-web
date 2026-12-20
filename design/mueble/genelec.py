#!/usr/bin/env python3
# ═══════════════════════════════════════════════════════════════════════════
# Los Genelec 1024B de los lados del mueble, sobre sus cajones negros
# ═══════════════════════════════════════════════════════════════════════════
#
#   src/assets/panels/sala_genelec.webp   el de la derecha, con su sombra en la pared y en el
#                                         suelo; el de la izquierda es el mismo, del revés
#
# Dibujados en 3D con la cámara de la web, mirando desde el centro. En la web son una lámina de
# frente, a la profundidad `z`. Las medidas son las de la ficha de Genelec (900 × 495 × 464 mm, grave
# de 385, medio de 80 y agudo de 28); la forma del frente, leída a ojo en las fotos. Ninguna foto
# se usa de textura.
#
# Dónde va la lámina, en proporciones.json («sala.genelec»).
#
# Uso (numpy y pillow):  python design/mueble/genelec.py
#
# Estudio: module_research/mueble/estudio.md, «Los Genelec, en la aplicación»
import json
import os

import numpy as np
from PIL import Image, ImageDraw, ImageFilter

AQUI = os.path.dirname(os.path.abspath(__file__))
SALIDA = os.path.abspath(os.path.join(AQUI, '..', '..', 'src', 'assets', 'panels', 'sala_genelec.webp'))
MM = 3394 / 2007               # px de la web por mm
CAJON = 880 * MM               # alto de los dos cajones, uno sobre otro (foto de 2021)
ANCHO, FONDO = 520 * MM, 480 * MM  # de los cajones
DENTRO = 1697 + 110            # del centro del mueble al costado de dentro del cajón
FONDO_Z = -1000                # la espalda, casi contra la pared (−1050)
PARED_Z = -1050
AA = 2
LUZ = np.array([-.15, .75, .65])
LUZ /= np.linalg.norm(LUZ)
azar = np.random.default_rng(1024)


def espejo(p):
    return [(-x, y, z) for x, y, z in p][::-1]


# ─── El altavoz, en mm: x al centro, y hacia arriba desde su base, z hacia quien mira (frente = 0) ───
W, ZT, YB, YP = 247.5, -105, 380, 440
tejado = [(-W, YB, 0), (0, YP, 0), (0, YP + 80, ZT), (-W, YB + 65, ZT)]
corte = [(-W, YB + 65, ZT), (-72, 900, ZT - 25), (-W, 900, ZT - 150)]
lado = [(-W, 0, 0), (-W, YB, 0), (-W, YB + 65, ZT), (-W, 900, ZT - 150), (-W, 900, -464), (-W, 0, -464)]
CARAS = [
    (lado, .9), (espejo(lado), .9),
    ([(-W, 900, -464), (W, 900, -464), (W, 900, ZT - 150), (72, 900, ZT - 25), (-72, 900, ZT - 25), (-W, 900, ZT - 150)], 1),
    (corte, 1.25), (espejo(corte), 1.25),
    ([(-W, YB + 65, ZT), (0, YP + 80, ZT), (W, YB + 65, ZT), (72, 900, ZT - 25), (-72, 900, ZT - 25)], 1),
    (tejado, 1.15), (espejo(tejado), 1.15),
    ([(-W, 0, 0), (W, 0, 0), (W, YB, 0), (0, YP, 0), (-W, YB, 0)], 1),
]


def circulo(cx, cy, r, z, n=72):
    """En el frente de abajo (z=0) o, con z=None, en la cara de arriba, que se echa un poco atrás."""
    a = np.linspace(0, 2 * np.pi, n, endpoint=False)
    ys = cy + r * np.sin(a)
    zs = np.full(n, float(z)) if z is not None else ZT - 25 * (ys - 520) / 380
    return list(zip(cx + r * np.cos(a), ys, zs))


class Lienzo:
    """`pt` lleva a px de la imagen (x desde el centro del mueble, y hacia abajo desde los ojos, z hacia quien mira)."""

    def __init__(self, tam, P, pt):
        self.P, self.pt = P, pt
        self.im = Image.new('RGBA', (tam[0] * AA, tam[1] * AA), (0, 0, 0, 0))
        self.d = ImageDraw.Draw(self.im)


def poner_objeto(L, caras, adornos, cx, base, zf, giro):
    """Caras (en mm o px ya a escala) en el mundo: gira, coloca, quita las que dan la espalda y pinta."""
    c, s = np.cos(giro), np.sin(giro)

    def mundo(p):
        x, y, z = p
        return np.array([cx + x * c + z * s, base - y, zf - x * s + z * c])

    lejos = []
    for pts, brillo, color in caras:
        q = [mundo(p) for p in pts]
        n = np.cross(q[1] - q[0], q[2] - q[0]) * np.array([1, 1, 1])
        n = n / np.linalg.norm(n)
        centro = np.mean(q, 0)
        ojo = np.array([0, 0, L.P]) - centro
        if n @ ojo < 0:
            n = -n
        luz = .42 + .75 * max(0, n @ (LUZ * np.array([1, -1, 1])))
        lejos.append((np.linalg.norm(ojo), q, np.array(color) * brillo * luz))
    lejos.sort(key=lambda t: -t[0])
    for _, q, col in lejos:
        xy = [L.pt(*p) for p in q]
        L.d.polygon(xy, fill=(*np.clip(col, 0, 255).astype(int), 255))
    for pts, col in adornos:
        L.d.polygon([L.pt(*mundo(p)) for p in pts], fill=(*col, 255))


ROBLE = (47, 47, 49)


def altavoz():
    caras = [([tuple(MM * a for a in p) for p in pts], b, ROBLE) for pts, b in CARAS]
    ad = []

    def aro(cx, cy, z, tramos):
        for r, col in tramos:
            ad.append(([tuple(MM * a for a in p) for p in circulo(cx, cy, r, z)], col))

    gris = lambda g: (g, g, g + 1)
    # Grave: aro negro, suspensión, cono gris (más claro abajo, donde le da la luz) y la cúpula
    aro(0, 222, 0, [(196, gris(14)), (190, gris(30)), (184, gris(12)), (172, gris(24)), (164, gris(13))])
    for i in range(24):
        t = i / 23
        aro(0, 222 - 5 * (1 - t), 0, [(160 - 104 * t, gris(int(112 - 42 * t)))])
    aro(0, 222, 0, [(54, gris(34))])
    for i in range(10):
        aro(-4 * i / 10, 222 + 14 * i / 10, 0, [(50 - 4.2 * i, gris(44 + 3 * i))])
    for x in (-188, 188):
        aro(x, 62, 0, [(40, gris(20)), (36, (5, 5, 6))])
    # Medio y agudo
    aro(0, 608, None, [(74, gris(24)), (68, gris(10))])
    for i in range(12):
        aro(0, 608, None, [(62 - 3.2 * i, gris(20 + 3 * i))])
    aro(0, 752, None, [(54, gris(34)), (50, gris(25)), (30, gris(12)), (13, gris(52)), (6, gris(16))])
    # La placa con la marca: solo dos rayas claras
    for y, w in ((842, 30), (828, 44)):
        z = ZT - 25 * (y - 520) / 380
        ad.append(([tuple(MM * a for a in p) for p in ((-w, y, z), (w, y, z), (w, y + 6, z), (-w, y + 6, z))], (190, 190, 188)))
    return caras, ad


def cajones(ancho, fondo):
    w = ancho / 2
    negro = (34, 34, 36)
    caras, ad = [], []
    for y0, y1 in ((0, CAJON / 2 - 4), (CAJON / 2 + 4, CAJON)):
        caras += [([(-w, y0, 0), (w, y0, 0), (w, y1, 0), (-w, y1, 0)], 1, negro),
                  ([(-w, y0, 0), (-w, y1, 0), (-w, y1, -fondo), (-w, y0, -fondo)], .9, negro),
                  ([(w, y0, 0), (w, y1, 0), (w, y1, -fondo), (w, y0, -fondo)], .9, negro),
                  ([(-w, y1, 0), (w, y1, 0), (w, y1, -fondo), (-w, y1, -fondo)], 1.2, negro)]
    ad.append(([(-w, CAJON / 2 - 5, 0), (w, CAJON / 2 - 5, 0), (w, CAJON / 2 + 5, 0), (-w, CAJON / 2 + 5, 0)], (8, 8, 9)))
    ad.append(([(-16, CAJON / 2 - 34, 0), (16, CAJON / 2 - 34, 0), (16, CAJON / 2 + 26, 0), (-16, CAJON / 2 + 26, 0)], (120, 120, 122)))
    return caras, ad


def poner_genelec(L, S, suelo, giro, lado):
    """Uno, con sus cajones, en L; y sus sombras, sin difuminar, en S. `lado`: −1, izquierda; 1, derecha."""
    g = np.radians(giro)
    # Girado, la caja ocupa más: se aparta para no meterse en el mueble ni en la pared
    cx = DENTRO + ANCHO / 2 * np.cos(g) + FONDO * np.sin(g)
    zf = FONDO_Z + FONDO * np.cos(g) + ANCHO / 2 * np.sin(g)
    a, x = -lado * g, lado * cx
    c, s = np.cos(a), np.sin(a)
    # La del suelo, al pie del cajón, y la de la pared, un poco a un lado y abajo
    e = 70
    q = [(-ANCHO / 2 - e, -FONDO), (ANCHO / 2 + e, -FONDO), (ANCHO / 2 + e, e * 1.3), (-ANCHO / 2 - e, e * 1.3)]
    S.d.polygon([S.pt(x + px * c + pz * s, suelo, zf - px * s + pz * c) for px, pz in q], fill=(0, 0, 0, 170))
    y0 = suelo - CAJON - 880 * MM
    S.d.polygon([S.pt(x + dx, y, PARED_Z) for dx, y in ((-ANCHO / 2 - 40, y0), (ANCHO / 2 + 110, y0), (ANCHO / 2 + 110, suelo), (-ANCHO / 2 - 40, suelo))], fill=(0, 0, 0, 90))
    poner_objeto(L, *cajones(ANCHO, FONDO), x, suelo, zf, a)
    poner_objeto(L, *altavoz(), x, suelo - CAJON, zf - 8, a)


def con_grano(o):
    """Un grano muy leve, para que no queden lisos junto a lo demás."""
    a = np.asarray(o, float).copy()
    a[..., :3] *= 1 + azar.normal(0, .035, a.shape[:2])[..., None]
    return Image.fromarray(np.clip(a, 0, 255).astype(np.uint8), 'RGBA')


def lamina_web(ancho=1024, alto=2048):
    with open(os.path.join(AQUI, 'proporciones.json'), encoding='utf-8') as fh:
        pr = json.load(fh)
    P, G = pr['perspectiva'], pr['sala']['genelec']
    sx, sy = ancho * AA / G['ancho'], alto * AA / (G['arriba'] + G['abajo'])

    def pt(x, y, z):
        k = (P - G['z']) / (P - z)
        return (x * k - G['x']) * sx, (y * k - G['ojos'] + G['arriba']) * sy

    L, S = Lienzo((ancho, alto), P, pt), Lienzo((ancho, alto), P, pt)
    poner_genelec(L, S, G['ojos'], G['giro'], 1)
    sombra = S.im.filter(ImageFilter.GaussianBlur((55 * sx, 55 * sy))).resize((ancho, alto), Image.BOX)
    o = L.im.resize((ancho, alto), Image.BOX)
    for que, im, tope in (('el altavoz', o, 0), ('la sombra', sombra, 6)):
        al = np.asarray(im)[..., 3]
        borde = max(al[0].max(), al[-1].max(), al[:, 0].max(), al[:, -1].max())
        if borde > tope:
            raise SystemExit(f'{que} se sale de la lámina (opacidad {borde} en el borde): agrandarla en proporciones.json')
    # Hasta dónde llega, para la web: lo que tiene que caber al alejar del todo
    filas, cols = np.nonzero(np.asarray(o)[..., 3] > 8)
    fuera, sube = G['x'] + (cols.max() + 1) * AA / sx, G['arriba'] - filas.min() * AA / sy
    for que, es, dice in (('fuera', fuera, G['fuera']), ('alto', sube, G['alto'])):
        if not 0 <= dice - es < 15:
            raise SystemExit(f'sala.genelec.{que} dice {dice} y el altavoz llega a {es:.0f}: cambiarlo en proporciones.json')
    sombra.alpha_composite(con_grano(o))
    sombra.save(SALIDA, quality=86, alpha_quality=100, method=6)
    print(f'sala_genelec.webp: {ancho}×{alto}, {os.path.getsize(SALIDA) // 1024} KB')


if __name__ == '__main__':
    lamina_web()
