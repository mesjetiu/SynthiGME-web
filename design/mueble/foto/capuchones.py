# Capuchones de color de los mandos (azul, amarillo, rojo, verde) en una
# imagen: manchas saturadas, con su elipse de momentos. Solo numpy y Pillow.
from collections import deque
import numpy as np
from PIL import Image


def _etiquetar(mask):
    H, W = mask.shape
    lab = np.zeros((H, W), np.int32); n = 0
    ys, xs = np.nonzero(mask)
    for y0, x0 in zip(ys, xs):
        if lab[y0, x0]:
            continue
        n += 1; q = deque([(y0, x0)]); lab[y0, x0] = n
        while q:
            y, x = q.popleft()
            for yy, xx in ((y + 1, x), (y - 1, x), (y, x + 1), (y, x - 1)):
                if 0 <= yy < H and 0 <= xx < W and mask[yy, xx] and not lab[yy, xx]:
                    lab[yy, xx] = n; q.append((yy, xx))
    return lab, n


def _rellenar(m):
    """Tapa los agujeros (brillos, la raya del capuchón) de una mancha."""
    H, W = m.shape
    fondo = np.zeros_like(m); q = deque()
    for y in range(H):
        for x in (0, W - 1):
            if not m[y, x] and not fondo[y, x]:
                fondo[y, x] = True; q.append((y, x))
    for x in range(W):
        for y in (0, H - 1):
            if not m[y, x] and not fondo[y, x]:
                fondo[y, x] = True; q.append((y, x))
    while q:
        y, x = q.popleft()
        for yy, xx in ((y + 1, x), (y - 1, x), (y, x + 1), (y, x - 1)):
            if 0 <= yy < H and 0 <= xx < W and not m[yy, xx] and not fondo[yy, xx]:
                fondo[yy, xx] = True; q.append((yy, xx))
    return ~fondo


def capuchones(im, smin=0.35, vmin=0.25, rmin=6, rmax=40, excluir=()):
    """Lista de manchas de color casi circulares: centro, radios (de momentos),
    ancho/alto (wh = rx/ry) y llenado (área / área de la elipse).
    excluir: rectángulos [x0, y0, x1, y1] que no se miran."""
    a = np.asarray(im.convert('HSV')).astype(float) / 255
    mask = (a[..., 1] > smin) & (a[..., 2] > vmin)
    for x0, y0, x1, y1 in excluir:
        mask[int(y0):int(y1), int(x0):int(x1)] = False
    mask[:2, :] = mask[-2:, :] = False; mask[:, :2] = mask[:, -2:] = False
    lab, n = _etiquetar(mask)
    out = []
    for k in range(1, n + 1):
        ys, xs = np.nonzero(lab == k)
        if len(ys) < np.pi * rmin ** 2 * 0.6:
            continue
        y0, y1, x0, x1 = ys.min(), ys.max() + 1, xs.min(), xs.max() + 1
        if y0 <= 2 or x0 <= 2 or y1 >= mask.shape[0] - 2 or x1 >= mask.shape[1] - 2:
            continue  # cortada por el borde
        sub = _rellenar(lab[y0:y1, x0:x1] == k)
        yy, xx = np.nonzero(sub)
        cx, cy = xx.mean(), yy.mean()
        cxx = ((xx - cx) ** 2).mean(); cyy = ((yy - cy) ** 2).mean(); cxy = ((xx - cx) * (yy - cy)).mean()
        rx, ry = 2 * np.sqrt(cxx), 2 * np.sqrt(cyy)
        area_elipse = 4 * np.pi * np.sqrt(max(cxx * cyy - cxy ** 2, 1e-9))
        llenado = len(yy) / area_elipse
        wh = rx / ry
        r = np.sqrt(rx * ry)
        if not (rmin <= r <= rmax and 0.75 < wh < 1.33 and 0.93 < llenado < 1.05):
            continue
        out.append(dict(x=cx + x0, y=cy + y0, rx=rx, ry=ry, wh=wh, r=r, llenado=llenado,
                        inclinacion=cxy / np.sqrt(cxx * cyy)))
    return out
