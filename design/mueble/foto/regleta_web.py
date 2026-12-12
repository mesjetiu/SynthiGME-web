#!/usr/bin/env python3
# La regleta en px de la web: cada foto de cerca, enderezada por regleta.py, se
# lleva a las coordenadas del dibujo (x desde el centro de su placa, y desde la
# raya de arriba de los recuadros), y en ella se miden las rayas, las celdas, los
# rótulos y los conectores.
#
# De dónde sale cada cosa (module_research/mueble/pupitre-foto.md, «Regleta»):
#
#   - El reparto a lo ancho, de la foto 00 (regleta00.py), la única que enseña
#     las cuatro placas: lo impreso de cada placa sale centrado en ella (±2 px),
#     así que las x se cuentan desde su centro, y la escala de cada placa es la
#     del paso de los separadores a su lado (840 px de la web, como el armario).
#   - La escala de cada foto de cerca: el ancho de su recuadro de referencia en
#     la 00 entre el que mide en la foto (las de cerca son métricas: regleta.py
#     les da la proporción de la cámara).
#   - Lo fino (rayas, rótulos, conectores), de las fotos de cerca.
#
# Uso: python3 regleta_web.py            (imprime lo medido)
#      python3 regleta_web.py --imagen id salida.png   (la foto en px de la web, x4)
import os
import sys
import json
import numpy as np
from PIL import Image

AQUI = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, AQUI)
os.environ.setdefault('K1', '0')    # las fotos de cerca, sin distorsión (regleta.py)
import regleta as R  # noqa: E402
import regleta00  # noqa: E402

PASO = 840.0          # placa + separador, en px de la web (el del armario)
X4 = 4.0              # px de imagen por px de la web al medir
CACHE00 = os.environ.get('CACHE00')   # e00x3.png ya hecha (regleta00.py salida.png), para ir rápido


def medidas00():
    """Las x de la 00 en px de la web, desde el centro de cada placa: {placa: {nombre: x}}."""
    im = Image.open(CACHE00) if CACHE00 else None
    m = regleta00.medir(im)
    cen = {t: (p['placa_izq'] + p['placa_der']) / 2 for t, p in m.items()}
    pasos = [cen[t + 1] - cen[t] for t in (1, 2, 3)]
    esc = {1: pasos[0], 2: (pasos[0] + pasos[1]) / 2, 3: (pasos[1] + pasos[2]) / 2, 4: pasos[2]}
    out = {}
    for t, p in m.items():
        s = esc[t] / PASO
        out[t] = {n: (x - cen[t]) / s for n, x in p.items()}
    out['_pasos'] = pasos
    return out


# Foto de cerca → placa y recuadro de referencia (sus rayas izquierda y derecha,
# con nombre en la 00 y en regleta.json)
REF = {
    '12': (1, 'pan_izq', 'pan_der'),
    '17': (1, 'ind_izq', 'ind_der'),
    '15': (2, 'etd_izq', 'etd_div'),
    '08': (2, 'etd_div', 'etd_der'),
    # INPUT AMPLIFIERS: las 05 y 06 no enseñan sus dos lados; la escala sale del
    # alto del recuadro (ALTO_RECUADRO) y la x, del lado que sí enseñan
    '06': (3, 'ia_izq', None),
    '05': (3, 'ia_der', None),
    '18': (4, 'cp_izq', 'cp_der'),
    '13': (4, 'ma_izq', 'ma_der'),
}
# La y de cada foto: desde la raya de arriba de su recuadro de referencia (en la
# placa 4, los recuadros no miden lo mismo: se cuenta desde la de abajo, y
# filo_abajo() lo casa con las demás placas)
Y_REF = {'18': 'cp_abajo', '13': 'ma_abajo'}
# Alto de los recuadros medido en las fotos con dos lados (12, 17, 15, 08): 97,4–98,6
ALTO_RECUADRO = 98.0


class Foto:
    """Una foto de cerca en px de la web: x desde el centro de la placa, y desde
    la raya de arriba de su recuadro de referencia."""

    def __init__(self, fid, m00):
        self.id = fid
        self.m = R.medir_foto(fid)
        placa, iz, de = REF[fid]
        self.placa = placa
        w = self.m['web']
        arriba = w[[k for k in w if k.endswith('_arriba')][0]]
        abajo = w[[k for k in w if k.endswith('_abajo')][0]]
        if de is None:
            self.k = ALTO_RECUADRO / (abajo - arriba)
        else:
            self.k = (m00[placa][de] - m00[placa][iz]) / (w[de] - w[iz])   # px de la web por unidad
        self.x0 = m00[placa][iz] - w[iz] * self.k     # x web de la u = 0
        self.y0 = -(w[Y_REF[fid]] if fid in Y_REF else arriba) * self.k

    def web(self, u, v):
        return self.x0 + u * self.k, self.y0 + v * self.k

    def imagen(self, caja, x4=X4):
        """La foto en la caja (x0, y0, x1, y1) de px de la web, a x4 px por px."""
        x0, y0, x1, y1 = caja
        cu = ((x0 - self.x0) / self.k, (y0 - self.y0) / self.k, (x1 - self.x0) / self.k, (y1 - self.y0) / self.k)
        return R.enderezar(self.m, cu, x4 * self.k)


def rotulos(F, caja, x4=X4, umbral=0.6):
    """Palabras dentro de una caja (x0, y0, x1, y1) de px de la web, sin rayas:
    renglones y palabras con su tinta (x0, x1, y0, y1)."""
    im = F.imagen(caja, x4)
    n = _normalizada(im)
    X = lambda c: caja[0] + (c + 0.5) / x4  # noqa: E731
    Y = lambda r: caja[1] + (r + 0.5) / x4  # noqa: E731
    b = _banda(n, 0, 0, n.shape[1], X, Y, x4, umbral)
    return b['renglones']


def filo_abajo(F, xl, xr, y_abajo, x4=X4):
    """El filo de abajo de la placa (donde empieza el fieltro negro), bajo la raya
    de abajo de un recuadro: la primera fila, mirando hacia abajo, en la que la
    mediana a lo ancho cae por debajo de la mitad del crema. Devuelve la y (px de
    la web) y su distancia a la raya."""
    caja = (xl + 3, y_abajo + 2, xr - 3, y_abajo + 45)
    g = np.asarray(F.imagen(caja, x4).convert('L')).astype(float)
    p = np.median(g, axis=1)
    crema = np.median(p[:int(4 * x4)])
    i = int(np.argmax(p < crema / 2))
    y = caja[1] + (i + 0.5) / x4
    return y, y - y_abajo


def _principal():
    m00 = medidas00()
    if len(sys.argv) > 1 and sys.argv[1] == '--imagen':
        F = Foto(sys.argv[2], m00)
        caja = [float(c) for c in sys.argv[4].split(',')] if len(sys.argv) > 4 else (-400, -120, 400, 130)
        F.imagen(caja).save(sys.argv[3])
        sys.exit()
    print('pasos de la 00 (px x3):', ['%.1f' % p for p in m00['_pasos']])
    for t in (1, 2, 3, 4):
        print('placa %d:' % t, '  '.join('%s %+.1f' % (n, x) for n, x in m00[t].items()))
    for fid in REF:
        F = Foto(fid, m00)
        print('foto %s: %.4f px/unidad; ' % (fid, F.k) + '  '.join(
            '%s %.1f' % (n, F.web(v, v)[0 if F.m['lineas'][n]['tipo'] == 'v' else 1])
            for n, v in sorted(F.m['web'].items(), key=lambda kv: kv[1])))


# ─── Medir dentro de un recuadro ──────────────────────────────────────────

def _tramos(b, minimo=1):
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


def _normalizada(im):
    """Gris dividido por el blanco local (el crema), para que la luz no cuente."""
    g = np.asarray(im.convert('L')).astype(float)
    h, w = g.shape
    b = 40
    blanco = np.zeros_like(g)
    for j in range(0, w, b):
        for i in range(0, h, b):
            blanco[i:i + b, j:j + b] = np.percentile(g[max(0, i - b):i + 2 * b, max(0, j - b):j + 2 * b], 85)
    # suavizado de caja; el núcleo, no más largo que la imagen (si no, 'same'
    # devuelve el largo del núcleo y las tiras finas no casan)
    kx, ky = np.ones(min(b, w)) / min(b, w), np.ones(min(b, h)) / min(b, h)
    blanco = np.apply_along_axis(lambda r: np.convolve(r, kx, mode='same'), 1, blanco)
    blanco = np.apply_along_axis(lambda r: np.convolve(r, ky, mode='same'), 0, blanco)
    return g / np.maximum(blanco, 1)


def _minimo_sub(p, i):
    if 0 < i < len(p) - 1:
        a, b, c = p[i - 1], p[i], p[i + 1]
        d = a - 2 * b + c
        if d:
            return i + 0.5 * (a - c) / d
    return float(i)


def _rayas(perfil, x4, hondo=0.18):
    """Rayas oscuras finas de un perfil (claridad normalizada): posición (px de
    imagen, con decimales) y grueso a media altura."""
    out = []
    base = 1.0
    n = len(perfil)
    i = 2
    while i < n - 2:
        if perfil[i] < base - hondo and perfil[i] <= perfil[i - 1] and perfil[i] <= perfil[i + 1]:
            j0 = i
            while j0 > 0 and perfil[j0] < perfil[i] + (base - perfil[i]) / 2:
                j0 -= 1
            j1 = i
            while j1 < n - 1 and perfil[j1] < perfil[i] + (base - perfil[i]) / 2:
                j1 += 1
            ancho = (j1 - j0 - 1) / x4
            if ancho < 3.5:        # una raya impresa, no un rótulo ni un conector
                out.append((_minimo_sub(perfil, i), ancho, 1 - perfil[i]))
            i = j1 + 1
        else:
            i += 1
    return out



def _banda(sub, r0, c0, c1, X, Y, x4, umbral=0.6):
    """Una banda de cabecera (entre dos rayas horizontales): las rayitas
    verticales (finas, aisladas y pegadas a la raya de arriba o a la de abajo) y
    los renglones de texto, cada uno partido en palabras (huecos de más de 2,5 px)."""
    osc = sub < umbral
    h = osc.shape[0]
    rayitas, quitar = [], np.zeros(osc.shape[1], bool)
    # largo de lo oscuro pegado a la raya de abajo y a la de arriba, por columna
    def pegado(m):
        run = np.zeros(m.shape[1], int)
        vivo = np.ones(m.shape[1], bool)
        for fila in m:
            vivo &= fila
            run += vivo
        return run
    margen_r = int(1.2 * x4)
    for lado, m in (('abajo', osc[::-1][margen_r:]), ('arriba', osc[margen_r:])):
        run = pegado(m)
        largo = run >= 1.5 * x4
        largo[:c0] = largo[c1:] = False
        for t0, t1 in _tramos(largo):
            if (t1 - t0) / x4 > 2.5:
                continue
            L = int(np.median(run[t0:t1]))
            filas = slice(h - margen_r - L, h - margen_r) if lado == 'abajo' else slice(margen_r, margen_r + L)
            w = int(2.5 * x4)
            if osc[filas, max(0, t0 - w):t0].any() or osc[filas, t1:t1 + w].any():
                continue
            # lo que sigue más allá del tramo pegado (la rayita puede tener una muesca)
            y0 = (h - margen_r - L) if lado == 'abajo' else 0
            y1 = h if lado == 'abajo' else margen_r + L
            rayitas.append(dict(x=X((t0 + t1 - 1) / 2), y0=Y(r0 + y0 - 0.5), y1=Y(r0 + y1 - 0.5),
                                ancho=(t1 - t0) / x4, lado=lado))
            quitar[t0 - 2:t1 + 2] = True
    # las que cruzan la banda entera: mínimos de la mediana de cada columna
    pc = np.median(osc[:, :].astype(float) * 0 + sub, axis=0)
    for c, w_, hondo in _rayas(pc, x4, hondo=0.15):
        if c0 <= c < c1:
            rayitas.append(dict(x=X(c), y0=Y(r0 - 0.5), y1=Y(r0 + h - 0.5), ancho=w_, lado='entera'))
    # una rayita que toca arriba y abajo es una sola
    juntas = []
    for r in sorted(rayitas, key=lambda r: r['x']):
        if juntas and abs(juntas[-1]['x'] - r['x']) < 1.0:
            j = juntas[-1]
            if r['lado'] == 'entera':
                j['x'] = r['x']
            j.update(y0=min(j['y0'], r['y0']), y1=max(j['y1'], r['y1']), lado='entera' if 'entera' in (j['lado'], r['lado']) else 'las dos')
        else:
            juntas.append(r)
    rayitas = juntas
    osc = osc.copy()
    osc[:, quitar] = False
    osc[:, :c0] = False
    osc[:, c1:] = False
    renglones = []
    for f0, f1 in _tramos(osc.mean(1) > 0.004, int(1.2 * x4)):
        trozo = osc[f0:f1]
        palabras = []
        for t0, t1 in _tramos(trozo.any(0)):
            if palabras and (t0 - palabras[-1][1]) / x4 < 2.5:
                palabras[-1] = (palabras[-1][0], t1)
            else:
                palabras.append((t0, t1))
        ps = []
        for t0, t1 in palabras:
            fil = _tramos(trozo[:, t0:t1].any(1))
            ps.append(dict(x0=X(t0 - 0.5), x1=X(t1 - 0.5), y0=Y(r0 + f0 + fil[0][0] - 0.5), y1=Y(r0 + f0 + fil[-1][1] - 0.5)))
        renglones.append(ps)
    return dict(y0=Y(r0), y1=Y(r0 + h), rayitas=rayitas, renglones=renglones)


def _conectores(sub, r0, X, Y, x4, umbral=0.55):
    """Bases negras de los conectores: tramos de columnas con más de un tercio de
    la banda oscura; en cada uno, el tramo de filas oscuras más largo."""
    osc = sub < umbral
    out = []
    for a, b in _tramos(osc.mean(0) > 0.33, int(6 * x4)):
        filas = osc[:, a + (b - a) // 4: b - (b - a) // 4].mean(1) > 0.5
        tr = _tramos(filas, int(6 * x4))
        if tr:
            y0, y1 = tr[0][0], tr[-1][1]
            out.append((X(a - 0.5), Y(r0 + y0 - 0.5), X(b - 0.5), Y(r0 + y1 - 0.5)))
    return out

def manchas(F, caja, umbral=0.45, minimo=4.0, x4=X4, claras=False):
    """Manchas oscuras (o claras, con claras=True) dentro de una caja (x0, y0, x1,
    y1) de px de la web: componentes conexas de la imagen normalizada, con su
    rectángulo (x0, y0, x1, y1), su centro de masas y su área en px² de la web.
    Las de menos de minimo px² se tiran."""
    im = F.imagen(caja, x4)
    n = _normalizada(im)
    m = (n > umbral) if claras else (n < umbral)
    h, w = m.shape
    vista = np.zeros_like(m)
    out = []
    for i0 in range(h):
        for j0 in np.flatnonzero(m[i0] & ~vista[i0]):
            if vista[i0, j0]:
                continue
            pila, pix = [(i0, j0)], []
            vista[i0, j0] = True
            while pila:
                i, j = pila.pop()
                pix.append((i, j))
                for a, b in ((i + 1, j), (i - 1, j), (i, j + 1), (i, j - 1)):
                    if 0 <= a < h and 0 <= b < w and m[a, b] and not vista[a, b]:
                        vista[a, b] = True
                        pila.append((a, b))
            area = len(pix) / x4 ** 2
            if area < minimo:
                continue
            P = np.array(pix, float)
            X = lambda c: caja[0] + (c + 0.5) / x4  # noqa: E731
            Y = lambda r: caja[1] + (r + 0.5) / x4  # noqa: E731
            out.append(dict(x0=X(P[:, 1].min() - 0.5), x1=X(P[:, 1].max() + 0.5),
                            y0=Y(P[:, 0].min() - 0.5), y1=Y(P[:, 0].max() + 0.5),
                            cx=X(P[:, 1].mean()), cy=Y(P[:, 0].mean()), area=area))
    return sorted(out, key=lambda d: (d['cx'], d['cy']))


def analizar(F, xl, xr, alto, margen=14, x4=X4, arriba=0.0):
    """Lo impreso de un recuadro (x de su raya izquierda y derecha, alto
    aproximado) en la foto F: rayas horizontales (y, grueso), rayas verticales
    por bandas, manchas de texto por bandas y bases de conectores."""
    caja = (xl - margen, arriba - margen, xr + margen, arriba + alto + margen)
    im = F.imagen(caja, x4)
    n = _normalizada(im)
    X = lambda c: caja[0] + (c + 0.5) / x4  # noqa: E731
    Y = lambda r: caja[1] + (r + 0.5) / x4  # noqa: E731
    c0, c1 = int((margen + 3) * x4), int((xr - xl + margen - 3) * x4)
    # rayas horizontales: mediana a lo ancho del recuadro
    ph = np.median(n[:, c0:c1], axis=1)
    hs = [(Y(y), w, h) for y, w, h in _rayas(ph, x4)]
    # bandas entre rayas horizontales, y en cada una, rayas verticales y texto
    ys = [y for y, _, _ in hs]
    bandas = []
    for a, b in zip(ys[:-1], ys[1:]):
        r0, r1 = int((a - caja[1] + 1.0) * x4), int((b - caja[1] - 1.0) * x4)
        if r1 - r0 < 4 or b - a > 40:     # la banda de los conectores va aparte
            continue
        bandas.append(_banda(n[r0:r1], r0, c0, c1, X, Y, x4))
    # rayas verticales que cruzan todo el recuadro (lados y divisiones)
    r0, r1 = int((ys[-2] - caja[1] + 2) * x4) if len(ys) > 2 else 0, int((ys[-1] - caja[1] - 2) * x4)
    pv = np.percentile(n[r0:r1], 80, axis=0)
    vs = [(X(c), w, h) for c, w, h in _rayas(pv, x4, hondo=0.25)]
    con = _conectores(n[r0:r1], r0, X, Y, x4)
    return dict(caja=caja, horizontales=hs, verticales=vs, bandas=bandas, conectores=con, imagen=im)


def informe(nombre, a):
    print('%s' % nombre)
    print('  horizontales: ' + '  '.join('%.2f (%.1f)' % (y, w) for y, w, _ in a['horizontales']))
    print('  verticales:   ' + '  '.join('%.2f (%.1f)' % (x, w) for x, w, _ in a['verticales']))
    for b in a['bandas']:
        print('  banda %.1f–%.1f: rayitas %s' % (b['y0'], b['y1'], ' '.join(
            '%.1f (%.1f–%.1f)' % (r['x'], r['y0'], r['y1']) for r in b['rayitas'])))
        for ren in b['renglones']:
            print('     renglón: ' + '  '.join('[%.1f–%.1f w%.1f, y %.2f–%.2f h%.2f]' % (
                t['x0'], t['x1'], t['x1'] - t['x0'], t['y0'], t['y1'], t['y1'] - t['y0']) for t in ren))
    print('  conectores: ' + '  '.join('[%.1f %.1f %.1f %.1f | %.1f×%.1f]' % (x0, y0, x1, y1, x1 - x0, y1 - y0)
                                       for x0, y0, x1, y1 in a['conectores']))


if __name__ == '__main__':
    if len(sys.argv) > 1 and sys.argv[1] == '--rotulos':
        F = Foto(sys.argv[2], medidas00())
        for ren in rotulos(F, [float(v) for v in sys.argv[3].split(',')]):
            print('  '.join('[%.1f–%.1f w%.1f, y %.2f–%.2f h%.2f]' % (
                t['x0'], t['x1'], t['x1'] - t['x0'], t['y0'], t['y1'], t['y1'] - t['y0']) for t in ren))
        sys.exit()
    if len(sys.argv) > 1 and sys.argv[1] == '--manchas':
        # --manchas id x0,y0,x1,y1 [umbral [minimo [claras]]]
        F = Foto(sys.argv[2], medidas00())
        u = float(sys.argv[4]) if len(sys.argv) > 4 else 0.45
        mn = float(sys.argv[5]) if len(sys.argv) > 5 else 4.0
        for d in manchas(F, [float(v) for v in sys.argv[3].split(',')], u, mn, claras=len(sys.argv) > 6):
            print('[%.1f %.1f %.1f %.1f | %.1f×%.1f] centro %.1f, %.1f  área %.0f' % (
                d['x0'], d['y0'], d['x1'], d['y1'], d['x1'] - d['x0'], d['y1'] - d['y0'], d['cx'], d['cy'], d['area']))
        sys.exit()
    if len(sys.argv) > 1 and sys.argv[1] == '--analizar':
        m00 = medidas00()
        F = Foto(sys.argv[2], m00)
        v = [float(v) for v in sys.argv[3].split(',')]
        a = analizar(F, v[0], v[1], v[2], arriba=v[3] if len(v) > 3 else 0.0)
        informe('foto %s, recuadro %g..%g' % (sys.argv[2], v[0], v[1]), a)
        if len(sys.argv) > 4:
            a['imagen'].save(sys.argv[4])
    else:
        _principal()
