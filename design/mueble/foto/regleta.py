#!/usr/bin/env python3
# La regleta de conectores (bajo los paneles 1–4), medida en las fotos de
# cerca: cada foto se endereza con sus líneas impresas, que en la placa son
# horizontales y verticales de verdad, y se mide en el plano de la placa.
#
# Encargo de Carlos (12-dic-2026, module_research/mueble/pupitre-foto.md,
# «Regleta»): dibujarla como los paneles, con cada recuadro, línea, rótulo y
# conector en su sitio y a su tamaño.
#
# Método, por foto:
#   1. unas líneas (rectas impresas o filos de la placa) leídas a ojo en la
#      miniatura de 1400 px y afinadas en el original de 4000 (bordes.py);
#   2. los puntos de fuga de las horizontales y de las verticales, con la
#      focal de la cámara (la de la fase A: 1167 px a 1600 → 2917 a 4000) y el
#      centro óptico en el centro de la foto, dan la orientación de la placa
#      (r1, r2); el plano se recupera salvo escala y traslación:
#        u = r1·m / r3·m,  v = r2·m / r3·m,  con m = K⁻¹·x;
#   3. la escala y el origen de cada foto los fija una línea con nombre (p. ej.
#      el borde izquierdo del recuadro y su línea de arriba) y una distancia
#      que se ve también en otra foto: así se encadenan.
#
# Uso: python3 regleta.py [id …]  (imprime las líneas en el plano de cada foto)
#      python3 regleta.py --enderezar id salida.png [escala]
import os
import sys
import json
import numpy as np
from PIL import Image

AQUI = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, AQUI)
from bordes import borde, bil, homografia, aplicar, aspecto_camara  # noqa: E402

ORIGINALES = os.environ.get('ORIGINALES', '/mnt/disco1/synthi-mueble')
TAM = (4000, 3000)
MINI = 4000 / 1400          # las líneas se leyeron en miniaturas de 1400 px
F = 1167 * 4000 / 1600      # focal en px del original
K1 = float(os.environ.get('K1', 0.0414))   # distorsión radial (armario.py, foto 00)
NORMA = 2500.0              # r en unidades de 1000 px de la foto de 1600

DATOS = json.load(open(os.path.join(AQUI, 'regleta.json')))


def _gris(n):
    return np.asarray(Image.open(os.path.join(ORIGINALES, '%s.jpg' % n)).convert('L')).astype(float)


def quitar_distorsion(p, k1=None, tam=TAM):
    """Foto → sin distorsión (r_d = r_u (1 + k1 r_u²), como armario.py)."""
    k1 = K1 if k1 is None else k1
    C = np.array(tam, float) / 2
    d = (np.asarray(p, float) - C) / NORMA
    u = d.copy()
    for _ in range(20):
        u = d / (1 + k1 * (u ** 2).sum(-1, keepdims=True))
    return C + u * NORMA


def poner_distorsion(p, k1=None, tam=TAM):
    k1 = K1 if k1 is None else k1
    C = np.array(tam, float) / 2
    u = (np.asarray(p, float) - C) / NORMA
    return C + u * (1 + k1 * (u ** 2).sum(-1, keepdims=True)) * NORMA


def _recta(pts):
    """Recta por SVD: punto medio, dirección, rms y flecha."""
    m = pts.mean(0)
    _, _, vt = np.linalg.svd(pts - m)
    d, nn = vt[0], vt[1]
    r = (pts - m) @ nn; t = (pts - m) @ d
    flecha = float(np.polyfit(t, r, 2)[0] * (np.ptp(t) / 2) ** 2) if len(t) > 5 else 0.0
    return m, d, float(np.sqrt((r ** 2).mean())), flecha


def _K(tam):
    return np.array([[F, 0, tam[0] / 2], [0, F, tam[1] / 2], [0, 0, 1.0]])


def _franja(g, P, Q, ang, ancho, paso=0.5):
    """Muestras de g en una franja a lo largo de P→Q girada ang (rad) sobre su
    centro: filas = desplazamientos perpendiculares de −ancho a +ancho."""
    c = (P + Q) / 2
    d = (Q - P) / np.linalg.norm(Q - P)
    ca, sa = np.cos(ang), np.sin(ang)
    d = np.array([ca * d[0] - sa * d[1], sa * d[0] + ca * d[1]])
    nrm = np.array([-d[1], d[0]])
    L = np.linalg.norm(Q - P) / 2
    t = np.arange(-L, L, 2.0)
    s = np.arange(-ancho, ancho + 1e-9, paso)
    T, S = np.meshgrid(t, s)
    x = c[0] + T * d[0] + S * nrm[0]
    y = c[1] + T * d[1] + S * nrm[1]
    return bil(g, x, y), s, c, d, nrm


def buscar(g, P, Q, modo, ancho, dentro=None, giro=8.0):
    """La recta más marcada cerca de P→Q (raya oscura fina o filo): barre giros
    de ±8° y desplazamientos de ±ancho px. Devuelve los nuevos P, Q."""
    mejor = None
    for ang in np.radians(np.arange(-giro, giro + 0.01, 0.2)):
        F_, s, c, d, nrm = _franja(g, P, Q, ang, ancho)
        perfil = np.median(F_, axis=1)
        if modo == 'linea':
            # raya fina: más oscura que lo que tiene a 10 px a los DOS lados
            k = 20   # 10 px: una raya de 1 px de la web mide 4–5 de foto
            base = np.minimum(np.roll(perfil, k), np.roll(perfil, -k))
            resp = base - perfil
            resp[:k] = resp[-k:] = -1e9
        else:
            # filo: salto de oscuro (lado contrario a 'dentro') a claro
            gr = np.gradient(np.convolve(perfil, np.ones(5) / 5, mode='same'))
            if dentro is not None and np.dot(dentro - c, nrm) < 0:
                gr = -gr
            resp = gr
            resp[:6] = resp[-6:] = -1e9
        i = int(np.argmax(resp))
        if mejor is None or resp[i] > mejor[0]:
            mejor = (resp[i], c + s[i] * nrm, d)
    _, c, d = mejor
    L = np.linalg.norm(Q - P) / 2
    return c - L * d, c + L * d


def afinar(foto):
    """Las líneas de la foto, afinadas: {nombre: dict(tipo, p, d, rms, flecha)}."""
    g = _gris(foto['foto'])
    out = {}
    for L in foto['lineas']:
        P = np.array(L['p'], float) * MINI
        Q = np.array(L['q'], float) * MINI
        dentro = np.array(L['dentro'], float) * MINI if 'dentro' in L else None
        modo = L.get('modo', 'linea')
        P, Q = buscar(g, P, Q, modo, L.get('busqueda', 30), dentro, L.get('giro', 8.0))
        e = borde(g, P, Q, modo=modo, alcance=L.get('alcance', 5 if modo == 'linea' else 12),
                  t0=L.get('t0', 0.03), t1=L.get('t1', 0.97), n=L.get('n', 120), dentro=dentro)
        pts = quitar_distorsion(e['pts'][e['keep']], foto.get('k1'))
        p, d, rms, flecha = _recta(pts)
        out[L['nombre']] = dict(tipo=L['tipo'], p=p, d=d, rms=rms, flecha=flecha, n=e['n'])
    return out


def _fuga(lineas):
    """Punto de fuga (homogéneo, normalizado) de una familia de rectas."""
    A = []
    for L in lineas:
        p, d = L['p'], L['d']
        l = np.cross([p[0], p[1], 1.0], [p[0] + d[0], p[1] + d[1], 1.0])
        A.append(l / np.linalg.norm(l[:2]))
    _, _, vt = np.linalg.svd(np.array(A))
    return vt[-1]


def orientacion(lineas, tam=TAM):
    """r1, r2, r3 de la placa a partir de las fugas de horizontales y verticales."""
    Kinv = np.linalg.inv(_K(tam))
    h = [L for L in lineas.values() if L['tipo'] == 'h']
    v = [L for L in lineas.values() if L['tipo'] == 'v']
    r1 = Kinv @ _fuga(h); r1 /= np.linalg.norm(r1)
    r2 = Kinv @ _fuga(v); r2 /= np.linalg.norm(r2)
    if r1[0] < 0:
        r1 = -r1
    if r2[1] < 0:
        r2 = -r2
    # ortogonalizar simétricamente (las dos fugas tienen error parecido)
    b = r1 + r2; b /= np.linalg.norm(b)
    c = r1 - r2; c /= np.linalg.norm(c)
    r1 = (b + c) / np.sqrt(2); r2 = (b - c) / np.sqrt(2)
    r3 = np.cross(r1, r2)
    if r3[2] < 0:
        r3 = -r3
    return np.array([r1, r2, r3]), float(np.degrees(np.arccos(np.clip(abs(np.dot(Kinv @ _fuga(h) / np.linalg.norm(Kinv @ _fuga(h)), Kinv @ _fuga(v) / np.linalg.norm(Kinv @ _fuga(v)))), 0, 1))))


def al_plano(R, pts, tam=TAM):
    """Puntos de la foto → (u, v) del plano (escala: la de la distancia 1 a la cámara)."""
    m = np.c_[np.asarray(pts, float), np.ones(len(pts))] @ np.linalg.inv(_K(tam)).T
    q = m @ R.T
    return q[:, :2] / q[:, 2:]


def del_plano(R, uv, tam=TAM):
    uv = np.asarray(uv, float)
    m = (np.c_[uv, np.ones(len(uv))]) @ R   # R^T · (u, v, 1)
    x = m @ _K(tam).T
    return x[:, :2] / x[:, 2:]


def _corte(a, b):
    A = np.array([a['d'], -b['d']]).T
    t = np.linalg.solve(A, b['p'] - a['p'])
    return a['p'] + t[0] * a['d']


def medir_foto(fid, f=F):
    """La foto enderezada por su recuadro de referencia ('rect': [izq, der,
    arriba, abajo], cuatro líneas con nombre): la homografía lleva sus cuatro
    esquinas (ya sin distorsión) a un rectángulo de ancho 'escala' (px de la web,
    provisional) y la proporción que da la cámara (aspecto_camara, como en la
    fase A). Cada línea, en px de la web desde la esquina de arriba a la
    izquierda del recuadro."""
    foto = [x for x in DATOS['fotos'] if x['id'] == fid][0]
    lin = afinar(foto)
    iz, de, ar, ab = (lin[k] for k in foto['rect'])
    Q = np.array([_corte(iz, ar), _corte(de, ar), _corte(de, ab), _corte(iz, ab)])
    asp = aspecto_camara(Q, f, TAM)
    W = foto['escala']
    H = homografia(Q, [(0, 0), (W, 0), (W, W * asp), (0, W * asp)])
    web = {}
    for k, L in lin.items():
        a = aplicar(H, [L['p'] - 400 * L['d'], L['p'] + 400 * L['d']])
        i, j = (0, 1) if L['tipo'] == 'h' else (1, 0)   # a lo largo, de través
        L['inclinacion'] = float((a[1, j] - a[0, j]) / (a[1, i] - a[0, i]))
        # posición: la del cruce con la mitad del recuadro
        web[k] = float(a[:, j].mean() if False else 0)
        t = (W / 2 if L['tipo'] == 'h' else W * asp / 2)
        web[k] = float(a[0, j] + (t - a[0, i]) / (a[1, i] - a[0, i]) * (a[1, j] - a[0, j]))
    return dict(foto=foto, lineas=lin, H=H, aspecto=asp, Q=Q, web=web, ancho=W)


def enderezar(m, caja, escala=1.0):
    """Imagen de la foto enderezada en la caja (x0, y0, x1, y1) de px de la web."""
    x0, y0, x1, y1 = caja
    W, H = int((x1 - x0) * escala), int((y1 - y0) * escala)
    xs, ys = np.meshgrid(x0 + (np.arange(W) + 0.5) / escala, y0 + (np.arange(H) + 0.5) / escala)
    P = poner_distorsion(aplicar(np.linalg.inv(m['H']), np.stack([xs.ravel(), ys.ravel()], 1)), m['foto'].get('k1'))
    a = np.asarray(Image.open(os.path.join(ORIGINALES, '%s.jpg' % m['foto']['foto'])).convert('RGB')).astype(float)
    out = np.stack([bil(a[:, :, c], P[:, 0] - 0.5, P[:, 1] - 0.5) for c in range(3)], 1).reshape(H, W, 3)
    return Image.fromarray(np.clip(out, 0, 255).astype(np.uint8))


def _tramos_bool(b, minimo):
    """Tramos [a, b) donde b es cierto, de al menos 'minimo' muestras."""
    out, i = [], 0
    while i < len(b):
        if b[i]:
            j = i
            while j < len(b) and b[j]:
                j += 1
            if j - i >= minimo:
                out.append((i, j))
            i = j
        else:
            i += 1
    return out


def conectores(m, caja, escala=4.0, umbral=0.45, minimo=8):
    """Las bases negras de los conectores (XLR, peines…) dentro de la caja de px
    de la web: columnas con más de la mitad de píxeles oscuros, y en cada tramo
    de columnas, sus filas. Devuelve [(x0, y0, x1, y1)] en px de la web."""
    im = enderezar(m, caja, escala)
    g = np.asarray(im.convert('L')).astype(float)
    crema = np.percentile(g, 90)
    osc = g < umbral * crema
    out = []
    for a, b in _tramos_bool(osc.mean(0) > 0.35, int(minimo * escala)):
        filas = osc[:, a + (b - a) // 5: b - (b - a) // 5].mean(1) > 0.6
        tr = _tramos_bool(filas, int(minimo * escala))
        if not tr:
            continue
        y0, y1 = max(tr, key=lambda t: t[1] - t[0])
        out.append((caja[0] + a / escala, caja[1] + y0 / escala, caja[0] + b / escala, caja[1] + y1 / escala))
    return out


if __name__ == '__main__':
    if len(sys.argv) > 1 and sys.argv[1] == '--enderezar':
        m = medir_foto(sys.argv[2])
        esc = float(sys.argv[4]) if len(sys.argv) > 4 else 2.0
        enderezar(m, m['foto']['caja'], esc).save(sys.argv[3])
        sys.exit()
    ids = sys.argv[1:] or [f['id'] for f in DATOS['fotos']]
    for fid in ids:
        m = medir_foto(fid)
        asp = [medir_foto(fid, f)['aspecto'] for f in (0.8 * F, 1.25 * F)]
        print('%s (foto %s): recuadro %s, alto/ancho %.4f (%.4f–%.4f con f ±25 %%)' % (
            fid, m['foto']['foto'], '/'.join(m['foto']['rect']), m['aspecto'], *asp))
        for k in sorted(m['web'], key=lambda k: (m['lineas'][k]['tipo'], m['web'][k])):
            L = m['lineas'][k]
            print('   %s %-22s %8.2f   (rms %.2f, flecha %+.2f, n %d, inclinación %+.4f)' % (
                L['tipo'], k, m['web'][k], L['rms'], L['flecha'], L['n'], L['inclinacion']))
