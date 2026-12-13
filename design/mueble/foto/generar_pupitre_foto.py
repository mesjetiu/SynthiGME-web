#!/usr/bin/env python3
# Textura fotográfica del pupitre desplegado (fase C del pupitre como imagen;
# module_research/mueble/pupitre-foto.md, «Fase C»).
#
# Lo que rodea a las placas (cuero, carpeta y bandeja del centro, listones de
# madera, borde de delante), sacado de las fotos y puesto en el plano del
# pupitre en UNIDADES DE MATRIZ, el mismo de mueble_pupitre.svg (2878,5 ×
# 785,95; la web lo escala × 1,2). Las placas no salen de foto: en su sitio
# queda el hueco oscuro, y la web pinta encima la placa vectorial (el panel
# vivo, con su estado), así que un panel desplegado en PiP deja ver su hueco.
#
# De dónde sale cada cosa:
#   - la 00 (el conjunto), enderezada por la matriz 6 sin distorsión del
#     objetivo (como superponer_mueble.py): la única que ve el pupitre entero
#     con una sola luz; da la carpeta de cuero del centro, la bandeja, las
#     franjas de cuero y el borde de delante;
#   - la 16 (matriz 5 de cerca), enderezada por la matriz 5: el listón y la
#     rendija de la izquierda, que en la 00 caen en el borde de la foto;
#   - la 11 (panel 7 entero), enderezada por el 7: el listón y la rendija de
#     la derecha;
#   - lo que no ve ninguna (el borde de delante bajo la matriz 5, el pie del
#     listón derecho), copiado de la misma franja, que es igual a lo largo.
# Retoques: el color de la 16 y la 11, igualado al de la 00 donde se solapan;
# la luz, que en la 00 dobla de arriba abajo (reflejo del techo en el cuero),
# aplanada en buena parte; las motas claras del cuero, quitadas; y un anillo
# fino alrededor de cada placa, rehecho como sombra de contacto, para que el
# canto de la placa de la foto no asome junto a la vectorial.
#
# Toma los originales de 4000 px (ORIGINALES, como armario.py), que dan ~1,3
# px por unidad de matriz; sin ellos, las de 1600 de fotos/ (la mitad: sale
# borrosa, pero sale).
#
# Uso: python3 generar_pupitre_foto.py [carpeta_intermedios]
#      escribe src/assets/panels/mueble_pupitre_foto.webp; con carpeta, deja
#      además cada foto enderezada y la textura antes de los retoques.
import os
import sys
import numpy as np
from PIL import Image

AQUI = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, AQUI)
sys.path.insert(0, os.path.join(AQUI, '..'))
import generar_mueble as G  # noqa: E402
from bordes import homografia, aplicar, bil  # noqa: E402
from proporciones import medir, FOTOS, FOTOS_DIR  # noqa: E402
from armario import ORIGINALES, TAM  # noqa: E402

SALIDA = os.path.join(AQUI, '..', '..', '..', 'src', 'assets', 'panels', 'mueble_pupitre_foto.webp')
CALIDAD = 82

W = int(np.ceil(G.ANCHO_PUPITRE))     # 2879
H = int(np.ceil(G.ALTO_PUPITRE))      # 786
ORIG = {'00': ('00.jpg', '00_conjunto.jpg'), '16': ('16.jpg', '16_matriz_pupitre_2.jpg'),
        '11': ('11.jpg', '11_panel7_entero.jpg')}

# Dónde caen en el plano lo que se mide en cada foto (proporciones.py, esquinas
# de la foto de 1600). En la 16 la esquina de abajo es la línea impresa bajo
# la rejilla, no el canto: 676,2 unidades bajo el canto de arriba deja el canto
# de abajo de la placa en su sitio (765,95; medido en la foto enderezada). En
# la 11, la del recuadro de abajo: 1,025 anchos de placa (fase A da 1,021).
Y_LINEA_16 = 676.2
RECUADRO_11 = 1.025
# Canto de arriba de las matrices: por encima, la barra negra del fondo
Y_BARRA = G.HUECOS_PUPITRE['panel-5'][1]


def esquinas(fid):
    return np.array(medir([x for x in FOTOS if x['id'] == fid][0])[0]['esquinas'], float)


def hueco(p):
    return G.HUECOS_PUPITRE[p]


def rect(x, y, w, h):
    return [(x, y), (x + w, y), (x + w, y + h), (x, y + h)]


def homografias():
    x5, y5, w5, _ = hueco('panel-5')
    x6, y6, w6, h6 = hueco('panel-6')
    x7, y7, w7, _ = hueco('panel-output')
    return {
        '00': homografia(esquinas('p6-00'), rect(x6, y6, w6, h6)),
        '16': homografia(esquinas('p5-16'), rect(x5, y5, w5, Y_LINEA_16)),
        '11': homografia(esquinas('p7-11'), rect(x7, y7, w7, RECUADRO_11 * w7)),
    }


def enderezar(foto, Hm):
    """La foto en el plano del pupitre (W × H, unidades de matriz) y dónde tiene datos."""
    xs, ys = np.meshgrid(np.arange(W) + 0.5, np.arange(H) + 0.5)
    U = aplicar(np.linalg.inv(Hm), np.stack([xs.ravel(), ys.ravel()], 1))
    grande, chica = ORIG[foto]
    ruta = os.path.join(ORIGINALES, grande)
    if not os.path.exists(ruta):
        ruta = os.path.join(FOTOS_DIR, chica)
    im = Image.open(ruta).convert('RGB')
    f = im.width / TAM[0]
    a = np.asarray(im).astype(float)
    ux, uy = U[:, 0] * f - 0.5 * (f - 1), U[:, 1] * f - 0.5 * (f - 1)
    ok = (ux > 1) & (uy > 1) & (ux < a.shape[1] - 2) & (uy < a.shape[0] - 2)
    out = np.stack([bil(a[:, :, c], ux, uy) for c in range(3)], 1).reshape(H, W, 3)
    return out, ok.reshape(H, W)


# ─── Utilidades de imagen (solo numpy) ────────────────────────────────────

def caja_1d(a, r, eje):
    """Media móvil de radio r a lo largo de un eje (bordes replicados)."""
    if r <= 0:
        return a
    pad = [(0, 0)] * a.ndim
    pad[eje] = (r + 1, r)
    c = np.cumsum(np.pad(a, pad, mode='edge'), axis=eje)
    n = a.shape[eje]
    hi = np.take(c, np.arange(2 * r + 1, 2 * r + 1 + n), axis=eje)
    lo = np.take(c, np.arange(0, n), axis=eje)
    return (hi - lo) / (2 * r + 1)


def suavizar(a, sigma):
    """Casi gaussiana: tres cajas por eje."""
    r = max(1, int(round(sigma * 0.85)))
    for eje in (0, 1):
        for _ in range(3):
            a = caja_1d(a, r, eje)
    return a


def mascara_placas(margen=0.0):
    """True dentro de las placas (agrandadas `margen` unidades)."""
    m = np.zeros((H, W), bool)
    for p in G.PUPITRE:
        x, y, w, h = hueco(p)
        m[max(0, int(np.floor(y - margen))):int(np.ceil(y + h + margen)),
          max(0, int(np.floor(x - margen))):int(np.ceil(x + w + margen))] = True
    return m


def distancias_a_placas():
    """Distancia (unidades) de cada punto a cada placa: (n_placas, H, W)."""
    xs, ys = np.meshgrid(np.arange(W) + 0.5, np.arange(H) + 0.5)
    ds = []
    for p in G.PUPITRE:
        x, y, w, h = hueco(p)
        dx = np.maximum(np.maximum(x - xs, xs - (x + w)), 0)
        dy = np.maximum(np.maximum(y - ys, ys - (y + h)), 0)
        ds.append(np.hypot(dx, dy))
    return np.array(ds)


# ─── Pasos ────────────────────────────────────────────────────────────────

def igualar_color(src, zona_src, ref, zona_ref):
    """Lleva el color de src al de ref con una ganancia por canal (cociente de
    medias de una zona de src y otra de ref: la madera de un listón en las
    dos, que es lo único de color que se toma de la 16 y la 11). Solo
    ganancia: lo oscuro sigue oscuro y neutro."""
    out = src.copy()
    for c in range(3):
        out[:, :, c] = src[:, :, c] * (ref[:, :, c][zona_ref].mean() / max(src[:, :, c][zona_src].mean(), 1e-6))
    return out


def componer(fotos):
    """La 00 de base; la 16 a la izquierda y la 11 a la derecha, con fundido."""
    xs = np.arange(W) + 0.5
    x7, _, w7, _ = hueco('panel-output')
    borde7 = x7 + w7
    # Por encima del canto de arriba de las matrices, la barra negra del fondo
    # (sobresale y tapa el arranque de los listones): de la 00, que la ve de
    # frente como la web; la 16 y la 11, de cerca y oblicuas, la ven de otra
    # manera (en la 16 brilla).
    abajo = ((np.arange(H) + 0.5) >= Y_BARRA)[:, None]
    w16 = np.clip((400 - xs) / 100, 0, 1)[None, :] * fotos['16'][1] * abajo
    # A la derecha, la 00 ve el listón bien hasta y ≈ 300 (luego, el borde de
    # la foto); la 11 lo tiene arriba en sombra (la barra): de la 11, de ahí
    # para abajo
    ys = np.arange(H) + 0.5
    w11 = (np.clip((xs - (borde7 - 4)) / 6, 0, 1)[None, :] * np.clip((ys - 250) / 80, 0, 1)[:, None]
           * fotos['11'][1] * abajo)
    w00 = np.clip(1 - w16 - w11, 0, 1) * fotos['00'][1]
    # En la 00, a la izquierda de x 400, el borde de la foto (distorsionado,
    # con la matriz 5 doblada): lo que no dé la 16, se rellena
    w00 = w00 * (xs >= 400)[None, :]
    s = w00 + w16 + w11
    img = (fotos['00'][0] * w00[..., None] + fotos['16'][0] * w16[..., None]
           + fotos['11'][0] * w11[..., None]) / np.maximum(s, 1e-9)[..., None]
    return img, s > 0.5


def derrames(img, ok, cerca=15, umbral=50):
    """Placa de la foto que asoma fuera de su hueco (la 00 enderezada por la
    matriz 6 tuerce algo el 7: su canto de arriba sube de 13 a 3 hacia la
    derecha): claro y a menos de `cerca` de una placa. Se rellena."""
    d = distancias_a_placas().min(0)
    return ok & ~((d > 0) & (d < cerca) & (img.mean(2) > umbral))


def rellenar(img, ok):
    """Lo que no ve ninguna foto. Los listones (verticales), con lo de arriba
    de la misma columna; el resto (franjas horizontales), con el tramo bueno
    más cercano de la misma fila, reflejado (sin costuras)."""
    img = img.copy()
    liston = G.LISTON + 4
    for y in range(H):
        fila = ok[y]
        if fila.all():
            continue
        # tramos buenos de la fila: [inicio, fin)
        cambios = np.flatnonzero(np.diff(np.r_[0, fila.astype(np.int8), 0]))
        tramos = list(zip(cambios[::2], cambios[1::2]))
        for x in np.flatnonzero(~fila):
            if x < liston or x >= W - liston:
                # listón: de lo bueno más cercano de la misma columna,
                # reflejado (por arriba lo tapa la barra en la 16; por abajo
                # se acaba la 11)
                col = np.flatnonzero(ok[:, x])
                if len(col):
                    y0 = col[np.argmin(np.abs(col - y))]
                    paso = (abs(y - y0) - 1) % 80
                    img[y, x] = img[np.clip(y0 + (paso if y < y0 else -paso), 0, H - 1), x]
                    continue
            if not tramos:
                continue
            lo, hi = min(tramos, key=lambda t: min(abs(x - t[0]), abs(x - (t[1] - 1))))
            L = min(hi - lo, 400)
            if x < lo:
                t = (lo - 1 - x) % (2 * L)
                xx = lo + (t if t < L else 2 * L - 1 - t)
            else:
                t = (x - hi) % (2 * L)
                xx = hi - 1 - (t if t < L else 2 * L - 1 - t)
            img[y, x] = img[y, xx]
    return img


def aplanar_luz(img, fuerza=0.7):
    """La 00 tiene la carpeta del centro con el doble de luz abajo que arriba
    (el techo, reflejado en el cuero): perfil por filas de la carpeta,
    ajustado con una parábola, y dividido con `fuerza` (0: nada; 1: plano)."""
    x0 = G.X_CUERO + 30
    x1 = G.X_CUERO + G.CUERO - 30
    y0, y1 = 110, int(G.Y_ABAJO_PUPITRE) - 10
    lum = img[:, :, :].mean(2)
    ys = np.arange(y0, y1)
    filas = np.array([np.median(lum[y, int(x0):int(x1)]) for y in ys])
    p = np.polyfit(ys, filas, 2)
    yy = np.clip(np.arange(H), y0, y1)
    perfil = np.polyval(p, yy)
    ref = np.median(filas)
    factor = (ref / perfil) ** fuerza
    return img * factor[:, None, None], dict(perfil=(perfil.min(), perfil.max()), ref=ref)


def quitar_motas(img, zona, umbral=22, r=4):
    """Motas claras pequeñas en el cuero: lo que pasa de la media local (sin
    las placas) en más de `umbral`, sustituido por esa media."""
    lum = img.mean(2)
    base = suavizar(np.where(zona, lum, 0), r) / np.maximum(suavizar(zona.astype(float), r), 1e-6)
    motas = zona & (lum - base > umbral)
    motas = suavizar(motas.astype(float), 1.2) > 0.05
    media = np.stack([suavizar(np.where(zona, img[:, :, c], 0), r * 2) for c in range(3)], 2)
    media /= np.maximum(suavizar(zona.astype(float), r * 2), 1e-6)[..., None]
    out = img.copy()
    out[motas] = media[motas]
    return out, int(motas.sum())


def quitar_brillos(img, k=1.5):
    """Brillos de la madera (la 16 tiene uno blanco en el listón izquierdo):
    lo que pasa de la mediana del listón en más de k desviaciones, a la madera
    de su alrededor (media vertical sin los brillos)."""
    out = img.copy()
    for x0, x1 in ((0, int(G.LISTON)), (W - int(G.LISTON), W)):
        trozo = img[:, x0:x1]
        lum = trozo.mean(2)
        med = np.median(lum)
        mad = np.median(np.abs(lum - med)) * 1.4826
        malo = lum > med + k * mad
        malo = suavizar(malo.astype(float), 5) > 0.01
        bueno = (~malo).astype(float)
        media = np.stack([suavizar(trozo[:, :, c] * bueno, 25) for c in range(3)], 2)
        media /= np.maximum(suavizar(bueno, 25), 1e-6)[..., None]
        trozo = trozo.copy()
        trozo[malo] = media[malo]
        out[:, x0:x1] = trozo
    return out


def huecos_y_sombras(img, anillo=5.0, sombra=7.0):
    """Dentro de cada placa, el hueco oscuro (como mueble_pupitre.svg); en un
    anillo de `anillo` unidades alrededor, lo de fuera del anillo reflejado
    hacia dentro (el canto de la placa de la foto no asoma), y una sombra de
    contacto que se apaga en `sombra` unidades."""
    out = img.copy()
    ds = distancias_a_placas()
    d = ds.min(0)
    dentro = d == 0
    # rendija entre dos placas más estrecha que dos anillos (la de la 6 y el
    # 7, 5 unidades): no hay cuero que reflejar; es una ranura oscura
    ds.sort(0)
    ranura = ~dentro & (ds[1] < anillo + 1)
    # anillo: reflejar desde fuera (a distancia 2·anillo − d), por cada lado
    xs, ys = np.meshgrid(np.arange(W), np.arange(H))
    for p in G.PUPITRE:
        x, y, w, h = hueco(p)
        for lado in ('izq', 'der', 'arr', 'aba'):
            if lado == 'izq':
                m = (xs + 0.5 >= x - anillo) & (xs + 0.5 < x) & (ys + 0.5 >= y - anillo) & (ys + 0.5 < y + h + anillo)
                sx, sy = np.floor(2 * (x - anillo) - xs - 1).astype(int), ys
            elif lado == 'der':
                m = (xs + 0.5 > x + w) & (xs + 0.5 <= x + w + anillo) & (ys + 0.5 >= y - anillo) & (ys + 0.5 < y + h + anillo)
                sx, sy = np.ceil(2 * (x + w + anillo) - xs - 1).astype(int), ys
            elif lado == 'arr':
                m = (ys + 0.5 >= y - anillo) & (ys + 0.5 < y) & (xs + 0.5 >= x) & (xs + 0.5 <= x + w)
                sx, sy = xs, np.floor(2 * (y - anillo) - ys - 1).astype(int)
            else:
                m = (ys + 0.5 > y + h) & (ys + 0.5 <= y + h + anillo) & (xs + 0.5 >= x) & (xs + 0.5 <= x + w)
                sx, sy = xs, np.ceil(2 * (y + h + anillo) - ys - 1).astype(int)
            m &= ~dentro
            sx = np.clip(sx, 0, W - 1); sy = np.clip(sy, 0, H - 1)
            out[m] = img[sy[m], sx[m]]
    out[ranura] = (9, 8, 8)
    # sombra de contacto
    sombra_f = np.where(dentro, 0, 0.55 * np.exp(-d / (sombra / 2.5)))
    out *= (1 - sombra_f)[..., None]
    # hueco: degradado vertical (#050404 → #0d0c0b al 12 % → #141211)
    for p in G.PUPITRE:
        x, y, w, h = hueco(p)
        y0, y1 = int(np.floor(y)), int(np.ceil(y + h))
        x0, x1 = int(np.floor(x)), int(np.ceil(x + w))
        t = (np.arange(y0, y1) + 0.5 - y) / h
        c0, c1, c2 = np.array([5, 4, 4.]), np.array([13, 12, 11.]), np.array([20, 18, 17.])
        col = np.where((t < 0.12)[:, None], c0 + (c1 - c0) * (t / 0.12)[:, None],
                       c1 + (c2 - c1) * ((t - 0.12) / 0.88)[:, None])
        out[y0:y1, x0:x1] = col[:, None, :]
    return out


def generar(intermedios=None):
    Hs = homografias()
    fotos = {k: enderezar(k, Hm) for k, Hm in Hs.items()}
    # Color de la 16 y la 11 al de la 00, donde se solapan (placa y cuero)
    # Color: la madera de cada listón, a la del listón derecho de la 00 (el
    # único que la 00 ve entero, entre y 80 y 480)
    def zona(x0, x1, y0, y1):
        z = np.zeros((H, W), bool); z[y0:y1, x0:x1] = True
        return z
    ref = zona(W - 23, W - 5, 80, 480)
    for k, z in (('16', zona(4, 24, 100, 700)), ('11', zona(W - 23, W - 5, 80, 700))):
        a = igualar_color(fotos[k][0], z & fotos[k][1], fotos['00'][0], ref)
        # lo que no es madera (las rendijas, de cuero negro), en gris: la luz
        # de la 11 lo tiñe de azul
        madera = np.zeros(W, bool); madera[:int(G.LISTON)] = True; madera[W - int(G.LISTON):] = True
        a[:, ~madera] = a[:, ~madera].mean(2, keepdims=True)
        fotos[k] = (a, fotos[k][1])
    img, ok = componer(fotos)
    if intermedios:
        os.makedirs(intermedios, exist_ok=True)
        for k, (a, m) in fotos.items():
            Image.fromarray(np.clip(np.where(m[..., None], a, 0), 0, 255).astype(np.uint8)).save(
                os.path.join(intermedios, 'enderezada_%s.jpg' % k), quality=90)
        Image.fromarray(np.clip(np.where(ok[..., None], img, 0), 0, 255).astype(np.uint8)).save(
            os.path.join(intermedios, 'compuesta.jpg'), quality=90)
    ok = derrames(img, ok)
    img = rellenar(img, ok)
    img, luz = aplanar_luz(img)
    cuero = ~mascara_placas(3)
    img, n = quitar_motas(img, cuero)
    img = quitar_brillos(img)
    img = huecos_y_sombras(img)
    out = Image.fromarray(np.clip(np.round(img), 0, 255).astype(np.uint8))
    return out, dict(luz=luz, motas=n, sinfoto=int((~ok).sum()))


if __name__ == '__main__':
    im, info = generar(sys.argv[1] if len(sys.argv) > 1 else None)
    im.save(SALIDA, quality=CALIDAD, method=6)
    print('%s: %d × %d, %d bytes; luz %s; motas %d px; sin foto %d px'
          % (os.path.relpath(SALIDA), im.width, im.height, os.path.getsize(SALIDA), info['luz'], info['motas'], info['sinfoto']))
