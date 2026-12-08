"""Ajuste de una flecha grabada a su plantilla promediada de la foto.

Modelo: tallo = Bézier cuadrática T→C→Q de grosor w; punta cóncava con
vértice P, eje de ángulo th, largo L, semiancho H y muesca q (Q, donde acaba
el tallo, está a L·(1−q) del vértice). Se rasteriza a S px/px, se desenfoca
como la foto y se ajusta tinta = a + b·modelo por mínimos cuadrados."""
import math, numpy as np
from PIL import Image, ImageDraw, ImageFilter
S = 10

def geometria(p):
    Tx, Ty, Cx, Cy, Px, Py, th, L, H, q, w = p[:11]
    H2 = p[11] if len(p) > 11 else H
    ux, uy = math.cos(th), math.sin(th)
    nx, ny = -uy, ux
    Bx, By = Px - ux*L, Py - uy*L
    B1 = (Bx + nx*H, By + ny*H); B2 = (Bx - nx*H2, By - ny*H2)
    Q = (Px - ux*L*(1-q), Py - uy*L*(1-q))
    return (Tx, Ty), (Cx, Cy), (Px, Py), B1, B2, Q

def tallo(T, C, Q, w, n=40):
    t = np.linspace(0, 1, n)[:, None]
    T, C, Q = map(np.array, (T, C, Q))
    pts = (1-t)**2*T + 2*(1-t)*t*C + t**2*Q
    d = 2*(1-t)*(C-T) + 2*t*(Q-C)
    d /= np.linalg.norm(d, axis=1)[:, None]
    nrm = np.c_[-d[:, 1], d[:, 0]]
    return list(map(tuple, pts + nrm*w/2)) + list(map(tuple, (pts - nrm*w/2)[::-1]))

def modelo(p, forma, r0, sigma):
    h, wd = forma
    im = Image.new('L', (wd, h), 0); d = ImageDraw.Draw(im)
    T, C, P, B1, B2, Q = geometria(p)
    X = lambda pt: ((pt[0]-r0[0])*S, (pt[1]-r0[1])*S)
    # el tallo entra un poco en la punta para que no quede rendija
    Q2 = (Q[0] + (P[0]-Q[0])*0.3, Q[1] + (P[1]-Q[1])*0.3)
    d.polygon([X(z) for z in tallo(T, C, Q2, p[10])], fill=255)
    d.polygon([X(P), X(B1), X(Q), X(B2)], fill=255)
    im = im.filter(ImageFilter.GaussianBlur(sigma*S))
    return np.asarray(im, float)/255

def error(p, a, r0, masc, sigma):
    m = modelo(p, a.shape, r0, sigma)[masc]; t = a[masc]
    A = np.c_[np.ones_like(m), m]
    coef, res, *_ = np.linalg.lstsq(A, t, rcond=None)
    if coef[1] > 0: return 1e12
    return float(((A@coef - t)**2).mean())

def nelder_mead(fn, x0, paso, it=3000, tol=1e-6):
    n = len(x0); X = [np.array(x0, float)]
    for i in range(n):
        x = np.array(x0, float); x[i] += paso[i]; X.append(x)
    F = [fn(x) for x in X]
    for k in range(it):
        o = np.argsort(F); X = [X[i] for i in o]; F = [F[i] for i in o]
        if abs(F[-1]-F[0]) < tol*max(1, abs(F[0])) and k > 200: break
        c = np.mean(X[:-1], axis=0)
        xr = c + (c - X[-1]); fr = fn(xr)
        if fr < F[0]:
            xe = c + 2*(c - X[-1]); fe = fn(xe)
            X[-1], F[-1] = (xe, fe) if fe < fr else (xr, fr)
        elif fr < F[-2]:
            X[-1], F[-1] = xr, fr
        else:
            xc = c + 0.5*(X[-1] - c); fc = fn(xc)
            if fc < F[-1]: X[-1], F[-1] = xc, fc
            else:
                X = [X[0]] + [X[0] + 0.5*(x - X[0]) for x in X[1:]]
                F = [F[0]] + [fn(x) for x in X[1:]]
    i = int(np.argmin(F)); return X[i], F[i]

def ajustar(a, r0, region, p0, sigma=0.45, rondas=3):
    """region: (x0, y0, x1, y1) en px del panel donde solo está la flecha."""
    h, w = a.shape
    xs = r0[0] + (np.arange(w)+.5)/S; ys = r0[1] + (np.arange(h)+.5)/S
    masc = (xs[None, :] >= region[0]) & (xs[None, :] <= region[2]) & (ys[:, None] >= region[1]) & (ys[:, None] <= region[3])
    p = np.array(p0, float)
    paso = [0.4, 0.4, 0.8, 0.8, 0.4, 0.4, 0.08, 0.8, 0.4, 0.1, 0.15, 0.4][:len(p)]
    for r in range(rondas):
        p, e = nelder_mead(lambda x: error(x, a, r0, masc, sigma), p, paso)
        paso = [s/2 for s in paso]
    # sigma también
    best = (e, sigma)
    for sg in (0.2, 0.25, 0.3, 0.35, 0.4, 0.5):
        es = error(p, a, r0, masc, sg)
        if es < best[0]: best = (es, sg)
    if best[1] != sigma:
        p, e = nelder_mead(lambda x: error(x, a, r0, masc, best[1]), p, [s/2 for s in paso])
    return p, e, best[1], masc

def informe(nombre, p, e, sg):
    T, C, P, B1, B2, Q = geometria(p)
    f = lambda z: '(%.2f, %.2f)' % z
    print(f'{nombre}: err {e:.1f} sigma {sg}  T{f(T)} C{f(C)} P{f(P)} th {math.degrees(p[6]):.1f}° '
          f'L {p[7]:.2f} H {p[8]:.2f}/{(p[11] if len(p) > 11 else p[8]):.2f} q {p[9]:.2f} w {p[10]:.2f}  B1{f(B1)} B2{f(B2)} Q{f(Q)}')
