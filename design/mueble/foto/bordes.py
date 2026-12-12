# Bordes rectos y homografías sobre una foto (solo numpy y Pillow).
# Lo usan proporciones.py y los demás medidores del mueble.
import numpy as np
from PIL import Image


def gris(foto):
    return np.asarray(Image.open(foto).convert('L')).astype(float)


def bil(g, x, y):
    x0 = np.floor(x).astype(int); y0 = np.floor(y).astype(int)
    fx = x - x0; fy = y - y0
    x0 = np.clip(x0, 0, g.shape[1] - 2); y0 = np.clip(y0, 0, g.shape[0] - 2)
    return (g[y0, x0] * (1 - fx) * (1 - fy) + g[y0, x0 + 1] * fx * (1 - fy)
            + g[y0 + 1, x0] * (1 - fx) * fy + g[y0 + 1, x0 + 1] * fx * fy)


def _cruce(p, s, umbral):
    """Primer índice (desde el principio de p) en que p pasa de < umbral a ≥ umbral, con subpíxel."""
    for k in range(1, len(p)):
        if p[k - 1] < umbral <= p[k]:
            return s[k - 1] + (umbral - p[k - 1]) / (p[k] - p[k - 1]) * (s[k] - s[k - 1])
    return None


def borde(g, P, Q, modo='exterior', alcance=10, t0=0.1, t1=0.9, n=80, dentro=None):
    """Afina el borde recto aproximado P→Q.
    'dentro': un punto del interior de la placa (para orientar la normal).
    modo 'exterior': el primer paso de oscuro (fuera) a claro (dentro), viniendo
      de fuera: el filo de la placa aunque tenga una línea impresa al lado.
    modo 'linea': línea oscura fina (mínimo del perfil), p. ej. un recuadro impreso.
    modo 'hueco': la placa acaba en una rendija oscura y al otro lado hay otra
      placa clara: el filo es la mitad del salto entre la rendija y la placa.
    Devuelve la recta (p, d), el rms de los puntos y la flecha (curvatura, en px)."""
    P = np.array(P, float); Q = np.array(Q, float)
    d = (Q - P) / np.linalg.norm(Q - P); nrm = np.array([-d[1], d[0]])
    if dentro is not None and np.dot(np.array(dentro) - P, nrm) > 0:
        nrm = -nrm  # nrm apunta hacia fuera
    s = np.arange(alcance, -alcance - 0.01, -0.25)  # de fuera hacia dentro
    pts = []
    for t in np.linspace(t0, t1, n):
        c = P + t * (Q - P)
        p = bil(g, c[0] + s * nrm[0], c[1] + s * nrm[1])
        p = np.convolve(p, np.ones(5) / 5, mode='same')
        if modo == 'exterior':
            osc = np.median(p[2:14]); cla = np.percentile(p[len(p) // 2:], 85)
            if cla - osc < 15:
                continue
            x = _cruce(p[2:-2], s[2:-2], (osc + cla) / 2)
            if x is None:
                continue
        elif modo == 'hueco':
            k = int(np.argmin(p[4:-4])) + 4
            cla = np.percentile(p[k:], 85)
            x = _cruce(p[k:-2], s[k:-2], (p[k] + cla) / 2)
            if x is None:
                continue
        else:
            k = int(np.argmin(p[4:-4])) + 4
            a, b, cc = p[k - 1], p[k], p[k + 1]
            den = a - 2 * b + cc
            x = s[k] + (0.5 * (a - cc) / den * (s[k + 1] - s[k]) if den != 0 else 0)
        pts.append(c + x * nrm)
    pts = np.array(pts)
    if len(pts) < 8:
        raise ValueError('borde %s→%s: solo %d puntos con contraste' % (P, Q, len(pts)))
    keep = np.ones(len(pts), bool)
    for _ in range(5):
        A = pts[keep]; m = A.mean(0)
        _, _, vt = np.linalg.svd(A - m); nn = vt[1]
        r = (pts - m) @ nn
        keep = np.abs(r) < max(2.5 * np.std(r[keep]), 0.5)
    A = pts[keep]; m = A.mean(0); _, _, vt = np.linalg.svd(A - m); dirv, nn = vt[0], vt[1]
    r = (A - m) @ nn; tt = (A - m) @ dirv
    flecha = float(np.polyfit(tt, r, 2)[0] * (np.ptp(tt) / 2) ** 2) if len(tt) > 5 else 0.0
    return dict(p=m, d=dirv, rms=float(np.sqrt((r ** 2).mean())), flecha=flecha, n=int(keep.sum()), pts=pts, keep=keep)


def corte(a, b):
    """Intersección de dos rectas {p, d}."""
    A = np.array([a['d'], -b['d']]).T
    t = np.linalg.solve(A, b['p'] - a['p'])
    return a['p'] + t[0] * a['d']


def homografia(src, dst):
    """H (3×3) que lleva src → dst (DLT, 4 puntos o más)."""
    A = []
    for (x, y), (u, v) in zip(src, dst):
        A.append([-x, -y, -1, 0, 0, 0, u * x, u * y, u]); A.append([0, 0, 0, -x, -y, -1, v * x, v * y, v])
    _, _, vt = np.linalg.svd(np.array(A, float))
    H = vt[-1].reshape(3, 3)
    return H / H[2, 2]


def aplicar(H, pts):
    pts = np.asarray(pts, float); q = np.c_[pts, np.ones(len(pts))] @ H.T
    return q[:, :2] / q[:, 2:]


def enderezar(foto, quad, W, Hh, margen=0, margen_y=None):
    """El cuadrilátero quad (arriba-izq, arriba-der, abajo-der, abajo-izq) de la
    foto → rectángulo W×Hh, con un margen alrededor. Devuelve la imagen y la
    homografía foto → salida."""
    my = margen if margen_y is None else margen_y
    dst = [(margen, my), (margen + W, my), (margen + W, my + Hh), (margen, my + Hh)]
    Hinv = homografia(dst, quad)  # salida → foto, para Pillow
    im = foto if isinstance(foto, Image.Image) else Image.open(foto)
    im = im.convert('RGB')
    c = (Hinv / Hinv[2, 2]).flatten()[:8]
    out = im.transform((int(round(W + 2 * margen)), int(round(Hh + 2 * my))), Image.PERSPECTIVE, tuple(c), Image.BICUBIC)
    return out, homografia(quad, dst)


def _cols_k(Q, f, cx, cy):
    """Columnas h1, h2 de K⁻¹·H, con H la homografía cuadrado unidad → foto."""
    H = homografia([(0, 0), (1, 0), (1, 1), (0, 1)], Q)
    Kinv = np.array([[1 / f, 0, -cx / f], [0, 1 / f, -cy / f], [0, 0, 1]])
    M = Kinv @ H
    return M[:, 0], M[:, 1]


def aspecto_camara(Q, f, tam):
    """Alto/ancho real del rectángulo cuyas esquinas en la foto son Q, con una
    cámara de focal f (px) y el centro óptico en el centro de la foto (tam =
    (ancho, alto)). Sale de que las dos columnas de K⁻¹·H miden W y H."""
    h1, h2 = _cols_k(Q, f, tam[0] / 2, tam[1] / 2)
    return float(np.linalg.norm(h2) / np.linalg.norm(h1))


def focal_de(Q, tam):
    """Focal (px) que hace perpendiculares los dos lados del rectángulo Q
    (h1·h2 = 0). None si la vista es casi frontal y no la determina."""
    cx, cy = tam[0] / 2, tam[1] / 2
    H = homografia([(0, 0), (1, 0), (1, 1), (0, 1)], Q)
    a = np.array([[1, 0, -cx], [0, 1, -cy], [0, 0, 1]], float) @ H  # f·K⁻¹ salvo la tercera fila
    # h1·h2 = (a1x a2x + a1y a2y)/f² + a1z a2z = 0
    num = a[0, 0] * a[0, 1] + a[1, 0] * a[1, 1]
    den = a[2, 0] * a[2, 1]
    if den == 0 or -num / den <= 0:
        return None
    return float(np.sqrt(-num / den))
