#!/usr/bin/env python3
# Superposiciones de la regleta: foto contra web.
#
#   - De cerca: cada foto de cerca enderezada en px de la web (regleta_web.py)
#     y, encima, el contorno de lo que dibuja la web (mueble_armario.svg) en
#     rojo; debajo, la web sola y la foto sola, a la misma escala.
#   - La 00: la regleta entera enderezada (regleta00.py, escala 3) con el
#     contorno de la web encima, placa a placa (cada placa con su escala de la
#     00, que sale encogida por la profundidad; la y, casada por la raya de
#     abajo de sus recuadros).
#
# Uso: CACHE00=…/e00x3.png python3 superponer_regleta.py carpeta_de_salida
#      (necesita el SVG ya generado y node con Playwright para rasterizarlo)
import os
import re
import subprocess
import sys
import tempfile

import numpy as np
from PIL import Image, ImageDraw, ImageFilter

AQUI = os.path.dirname(os.path.abspath(__file__))
RAIZ = os.path.abspath(os.path.join(AQUI, '..', '..', '..'))
sys.path.insert(0, AQUI)
sys.path.insert(0, os.path.join(AQUI, '..'))
import regleta_web as W  # noqa: E402
import generar_mueble as G  # noqa: E402
import regleta_svg as RS  # noqa: E402

X4 = 4.0
SVG = os.path.join(RAIZ, 'src', 'assets', 'panels', 'mueble_armario.svg')

# Foto de cerca → caja que enseña (x0, y0, x1, y1), en coordenadas comunes de su placa
CAJAS = {
    '12': (-372, -60, -112, 116), '17': (-116, -60, 377, 116),
    '15': (-300, -60, 6, 116), '08': (-12, -60, 300, 116),
    '06': (-350, -60, 10, 116), '05': (-10, -60, 350, 116),
    '18': (-377, -98, -15, 116), '13': (-25, -98, 377, 116),
}


def web_regleta(escala):
    """La regleta de la web rasterizada (todo el ancho del armario, de Y_REGLETA
    al fondo), a escala px por px de la web."""
    svg = open(SVG, encoding='utf-8').read()
    y0, h = G.Y_REGLETA, G.REGLETA
    svg = re.sub(r'<svg ([^>]*?)width="[^"]*" height="[^"]*" viewBox="[^"]*"',
                 lambda m: f'<svg {m.group(1)}width="{G.ANCHO}" height="{h}" viewBox="0 {y0} {G.ANCHO} {h}"', svg, 1)
    with tempfile.TemporaryDirectory() as d:
        e, s = os.path.join(d, 'r.svg'), os.path.join(d, 'r.png')
        open(e, 'w', encoding='utf-8').write(svg)
        subprocess.run(['node', os.path.join(AQUI, 'rasterizar_svg.mjs'), e, s, str(escala)], check=True,
                       stdout=subprocess.DEVNULL)
        return Image.open(s).convert('RGB')


def recorte_web(web, placa, caja, escala):
    """De la web rasterizada, la caja (coordenadas comunes) de una placa."""
    cx = G.col_x(placa - 1) + G.PANEL / 2
    x0, y0, x1, y1 = caja
    dy = -RS.ARRIBA            # y común → y desde Y_REGLETA
    return web.crop((round((cx + x0) * escala), round((y0 + dy) * escala),
                     round((cx + x1) * escala), round((y1 + dy) * escala)))


def contorno(web, umbral=28):
    """Bordes de la web (donde cambia la claridad): la máscara a pintar en rojo."""
    g = web.convert('L')
    a = np.asarray(g).astype(float)
    b = np.asarray(g.filter(ImageFilter.GaussianBlur(1.2))).astype(float)
    return np.abs(a - b) > umbral / 4


def encima(foto, mascara, color=(230, 20, 20), alfa=0.85):
    a = np.asarray(foto.convert('RGB')).astype(float)
    m = mascara[:a.shape[0], :a.shape[1]]
    a[m] = a[m] * (1 - alfa) + np.array(color) * alfa
    return Image.fromarray(a.astype(np.uint8))


def rotular(im, texto):
    out = Image.new('RGB', (im.width, im.height + 34), (255, 255, 255))
    out.paste(im, (0, 34))
    ImageDraw.Draw(out).text((8, 8), texto, fill=(0, 0, 0))
    return out


def de_cerca(salida, web, m00):
    for fid, caja in CAJAS.items():
        F = W.Foto(fid, m00)
        dy = -RS.ALTO_RECUADRO if fid in W.Y_REF else 0
        foto = F.imagen((caja[0], caja[1] + dy, caja[2], caja[3] + dy), X4)
        w = recorte_web(web, F.placa, caja, X4).resize(foto.size)
        sup = encima(foto, contorno(w))
        ancho = 1600
        k = ancho / foto.width
        piezas = [rotular(i.resize((ancho, round(i.height * k)), Image.LANCZOS), t) for i, t in (
            (sup, f'foto {fid} (placa {F.placa}) enderezada, con el contorno de la web en rojo'),
            (w, 'web (mueble_armario.svg)'), (foto, f'foto {fid}'))]
        lam = Image.new('RGB', (ancho, sum(p.height for p in piezas)), (255, 255, 255))
        y = 0
        for p in piezas:
            lam.paste(p, (0, y))
            y += p.height
        ruta = os.path.join(salida, f'cerca_{fid}.jpg')
        lam.save(ruta, quality=88)
        print(ruta)


def _raya_abajo(g, x0, x1, r0, r1):
    """Fila de la raya de abajo de un recuadro en la 00. La 00 es oscura y la
    raya apenas se marca (5 niveles de gris), así que se busca primero el filo
    de la placa (la bajada más fuerte del perfil mediano entre x0 y x1, en
    r0..r1) y la raya, la fila más oscura entre 50 y 30 filas por encima (18
    px de la web a escala ≈ 2,47 son 44 filas)."""
    p = np.median(g[r0:r1, int(x0):int(x1)], axis=1)
    p = np.convolve(p, np.ones(3) / 3, mode='same')
    filo = int(np.argmin(np.diff(p[:-2]))) + 1
    a, b = filo - 50, filo - 30
    return r0 + a + int(np.argmin(p[a:b]))


def foto00(salida, m00):
    im = Image.open(W.CACHE00).convert('RGB')
    g = np.asarray(im.convert('L')).astype(float)
    m = W.regleta00.medir(im)
    cen = {t: (p['placa_izq'] + p['placa_der']) / 2 for t, p in m.items()}
    pasos = m00['_pasos']
    esc = {1: pasos[0], 2: (pasos[0] + pasos[1]) / 2, 3: (pasos[1] + pasos[2]) / 2, 4: pasos[2]}
    web = web_regleta(3)
    mascara = np.zeros(g.shape, bool)
    # recuadros con raya de abajo larga y limpia, por placa: (izq, der) de la 00
    # (en la 4, OPTION y CONTROL PATCHBOARD: la 00 tuerce su borde derecho, y
    # el filo de la placa sube ~30 filas bajo MAINS; las fotos 18 y 13 dan los
    # cuatro recuadros sobre la misma raya)
    ref = {1: ('ind_izq', 'ind_der'), 2: ('etd_izq', 'etd_der'), 3: ('ia_izq', 'ia_der'), 4: ('op_izq', 'cp_der')}
    for t in (1, 2, 3, 4):
        s = esc[t] / W.PASO                       # px de la 00 por px de la web
        a, b = m[t][ref[t][0]], m[t][ref[t][1]]
        r98 = _raya_abajo(g, a + 20, b - 20, 380, 590)
        caja = (-RS.PLACA / 2, RS.ARRIBA, RS.PLACA / 2, RS.FILO)
        w = recorte_web(web, t, caja, 3)
        ancho, alto = round(RS.PLACA * s), round(RS.ALTO * s)
        w = w.resize((ancho, alto), Image.LANCZOS)
        x0 = round(cen[t] - RS.PLACA / 2 * s)
        y0 = round(r98 - (RS.ALTO_RECUADRO - RS.ARRIBA) * s)
        c = contorno(w)
        ys, xs = np.nonzero(c)
        ys, xs = ys + y0, xs + x0
        ok = (ys >= 0) & (ys < g.shape[0]) & (xs >= 0) & (xs < g.shape[1])
        mascara[ys[ok], xs[ok]] = True
        print(f'placa {t}: escala {s:.4f}, raya de abajo en la fila {r98}')
    sup = encima(im, mascara)
    for i, (a, b) in enumerate(((0, 4500), (4300, 9000))):
        trozo = sup.crop((a, 0, b, sup.height))
        ruta = os.path.join(salida, f'00_{"izq" if i == 0 else "der"}.jpg')
        trozo.save(ruta, quality=88)
        print(ruta)
    ruta = os.path.join(salida, '00_entera.jpg')
    sup.resize((sup.width // 3, sup.height // 3), Image.LANCZOS).save(ruta, quality=88)
    print(ruta)


def principal():
    salida = sys.argv[1]
    os.makedirs(salida, exist_ok=True)
    m00 = W.medidas00()
    de_cerca(salida, web_regleta(X4), m00)
    foto00(salida, m00)


if __name__ == '__main__':
    principal()
