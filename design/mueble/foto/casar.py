# Casa el panel de la web (760×760) con la foto enderezada de la placa real:
# busca la transformación x' = sx·x + tx, y' = sy·y + ty que mejor superpone
# los trazos finos (líneas y rótulos impresos) de los dos. Los mandos, que en
# la foto están por encima de la placa y se ven desplazados, quedan fuera: se
# comparan solo los trazos oscuros finos (sombrero negro: cierre − imagen).
import numpy as np
from PIL import Image


def _maxf(a, r):
    out = a.copy()
    for dy in range(-r, r + 1):
        for dx in range(-r, r + 1):
            out = np.maximum(out, np.roll(np.roll(a, dy, 0), dx, 1))
    return out


def trazos(im, r=2):
    """Trazos oscuros finos (≤ 2r px): cierre en gris menos la imagen."""
    g = np.asarray(im.convert('L')).astype(float)
    cierre = -_maxf(-_maxf(g, r), r)
    t = np.clip(cierre - g, 0, None)
    return t / (t.std() + 1e-9)


def _muestrear(t, p, forma):
    """La imagen t (de la web) llevada al lienzo de la foto con p = (sx, sy, tx, ty)."""
    sx, sy, tx, ty = p
    im = Image.fromarray(t.astype(np.float32), mode='F')
    # Pillow AFFINE: salida → entrada: x_web = (x - tx)/sx
    c = (1 / sx, 0, -tx / sx, 0, 1 / sy, -ty / sy)
    return np.asarray(im.transform((forma[1], forma[0]), Image.AFFINE, c, Image.BILINEAR, fillcolor=np.nan))


def ncc(a, b):
    m = np.isfinite(a) & np.isfinite(b)
    a = a[m] - a[m].mean(); b = b[m] - b[m].mean()
    return float((a * b).sum() / np.sqrt((a * a).sum() * (b * b).sum() + 1e-12))


def _nm(fun, x0, paso, it=400, tol=1e-6):
    n = len(x0); S = [np.array(x0, float)]
    for i in range(n):
        x = np.array(x0, float); x[i] += paso[i]; S.append(x)
    F = [fun(x) for x in S]
    for _ in range(it):
        o = np.argsort(F); S = [S[i] for i in o]; F = [F[i] for i in o]
        if F[-1] - F[0] < tol:  # el símplex ya no mejora: parar
            break
        c = np.mean(S[:-1], 0); xr = c + (c - S[-1]); fr = fun(xr)
        if fr < F[0]:
            xe = c + 2 * (c - S[-1]); fe = fun(xe)
            S[-1], F[-1] = (xe, fe) if fe < fr else (xr, fr)
        elif fr < F[-2]:
            S[-1], F[-1] = xr, fr
        else:
            xc = c + 0.5 * (S[-1] - c); fc = fun(xc)
            if fc < F[-1]:
                S[-1], F[-1] = xc, fc
            else:
                S = [S[0] + 0.5 * (x - S[0]) for x in S]; F = [fun(x) for x in S]
    o = int(np.argmin(F)); return S[o], F[o]


def casar(web, foto, p0, region=None):
    """web, foto: imágenes PIL. p0 = (sx, sy, tx, ty) de partida. region: caja
    [x0, y0, x1, y1] de la foto que cuenta (fuera, nada). Devuelve p y la NCC."""
    tw = trazos(web); tf = trazos(foto)
    if region is not None:
        m = np.full(tf.shape, np.nan); x0, y0, x1, y1 = map(int, region)
        m[y0:y1, x0:x1] = tf[y0:y1, x0:x1]; tf = m
    # primero, borroso (para que la búsqueda no se quede en un mínimo local)
    def borroso(t, r):
        # caja de 2r+1 en cada eje con sumas acumuladas (igual que convolve
        # 'same' con ceros fuera), mucho más rápido que apply_along_axis
        t = np.nan_to_num(t)
        for eje in (0, 1):
            c = np.cumsum(np.pad(t, [(r + 1, r) if e == eje else (0, 0) for e in (0, 1)]), axis=eje)
            n = t.shape[eje]
            t = (np.take(c, range(2 * r + 1, 2 * r + 1 + n), axis=eje) -
                 np.take(c, range(0, n), axis=eje)) / (2 * r + 1)
        return t
    p = np.array(p0, float)
    for r, paso in ((4, (0.02, 0.02, 8, 8)), (1, (0.005, 0.005, 2, 2)), (0, (0.002, 0.002, 0.5, 0.5))):
        a = borroso(tw, r) if r else tw
        b = borroso(tf, r) if r else tf
        if region is not None and r:
            b[np.isnan(tf)] = np.nan
        p, v = _nm(lambda q: -ncc(_muestrear(a, q, b.shape), b), p, paso)
    return p, -v


def superponer(web, foto, p, placa=None, escala=1):
    """Superposición para mirarla: la foto enderezada en gris, los trazos de la
    web llevados encima con p en rojo, el marco de la web en cian y la placa
    real (caja [x0, y0, x1, y1]) en amarillo."""
    from PIL import ImageDraw
    g = np.asarray(foto.convert('L')).astype(float)
    t = _muestrear(trazos(web), p, g.shape)
    t = np.clip(np.nan_to_num(t) / 4, 0, 1)
    base = 0.75 * g
    rgb = np.stack([base + (255 - base) * t, base * (1 - t), base * (1 - t)], -1)
    im = Image.fromarray(rgb.clip(0, 255).astype(np.uint8))
    d = ImageDraw.Draw(im)
    sx, sy, tx, ty = p
    w, h = web.size
    d.rectangle([tx, ty, tx + sx * w, ty + sy * h], outline=(0, 255, 255), width=2)
    if placa is not None:
        d.rectangle(list(placa), outline=(255, 255, 0), width=2)
    if escala != 1:
        im = im.resize((int(im.width * escala), int(im.height * escala)), Image.LANCZOS)
    return im
