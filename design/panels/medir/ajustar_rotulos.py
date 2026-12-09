# ajustar_rotulos.py: ajusta una fuente a la tinta de la foto de una matriz, por clases de rótulos.
#
#   python ajustar_rotulos.py items.json fuente.ttf  ALTOS  ESPACIADOS  [PASOS]
#
# items.json: [{"s": texto, "cx": u, "cy": u, "modo": "h"|"v"}, …] en unidades del viewBox
# de 210 (la foto alineada de la matriz: PANEL=5, 3800 px). "h": palabra horizontal centrada
# en (cx, cy); "v": letras apiladas, de pie, centradas en cx, con la primera arriba en cy.
# ALTOS: altos de mayúscula a probar (u), «0.7,0.75,0.8»; ESPACIADOS: espaciado entre letras
# en em («0.1,0.2,0.3»); PASOS (solo "v"): paso de línea a línea (u).
#
# Para cada rótulo dibuja el texto con la fuente, lo desenfoca como la foto y busca el
# desplazamiento (±0,4 u) que mejor correlaciona con la tinta, sin contar las líneas de la
# rejilla (LINEAS=lineas.json: [[x0,y0,x1,y1], …], opcional). Imprime la correlación media
# de cada combinación y, de la mejor, el desplazamiento de cada rótulo (lo que se mueve la
# tinta de la foto respecto al centro dado). Necesita Pillow, numpy y fontTools.
import json, os, sys, itertools
import numpy as np
from PIL import Image, ImageDraw, ImageFilter
from fontTools.ttLib import TTFont
from fontTools.pens.basePen import BasePen
from fontTools.pens.transformPen import TransformPen
from comun import FOTO

P = 3800 / 210                       # px de foto por u
SUB = 6                              # sobremuestreo del dibujo
foto = np.asarray(Image.open(FOTO).convert('L').resize((3800, 3800)), dtype=float)


class _Poligonos(BasePen):
    """Contornos de un glifo como polígonos (curvas aproximadas a tramos)."""
    def __init__(self, gs):
        super().__init__(gs); self.pol = []; self.cur = []
    def _moveTo(self, p): self.cur = [p]
    def _lineTo(self, p): self.cur.append(p)
    def _curveToOne(self, a, b, c):
        p0 = self.cur[-1]
        for t in np.linspace(0, 1, 9)[1:]:
            u = 1 - t
            self.cur.append((u**3*p0[0] + 3*u*u*t*a[0] + 3*u*t*t*b[0] + t**3*c[0],
                             u**3*p0[1] + 3*u*u*t*a[1] + 3*u*t*t*b[1] + t**3*c[1]))
    def _qCurveToOne(self, a, b):
        p0 = self.cur[-1]
        for t in np.linspace(0, 1, 7)[1:]:
            u = 1 - t
            self.cur.append((u*u*p0[0] + 2*u*t*a[0] + t*t*b[0], u*u*p0[1] + 2*u*t*a[1] + t*t*b[1]))
    def _closePath(self):
        if len(self.cur) > 2: self.pol.append(self.cur)
        self.cur = []
    _endPath = _closePath


class Letra:
    def __init__(self, fichero):
        self.t = TTFont(fichero); self.gs = self.t.getGlyphSet(); self.cmap = self.t.getBestCmap()
        self.upm = self.t['head'].unitsPerEm
        self.cap = self.caja('H')[3]
    def caja(self, c):
        from fontTools.pens.boundsPen import BoundsPen
        bp = BoundsPen(self.gs); self.gs[self.cmap[ord(c)]].draw(bp)
        return bp.bounds or (0, 0, self.gs[self.cmap[ord(c)]].width, 0)
    def poligonos(self, c, k, x, y):
        """polígonos del glifo c a escala k (px por unidad de fuente), origen en (x, y), y hacia abajo."""
        pen = _Poligonos(self.gs)
        self.gs[self.cmap[ord(c)]].draw(TransformPen(pen, (k, 0, 0, -k, x, y)))
        return pen.pol

    def colocar(self, s, alto, ls, modo='h', paso=1.0):
        """[(c, x, y)] origen de cada glifo en u, con la tinta centrada en (0, 0) ("h") o con
        la primera letra arriba en y=0 y cada letra centrada en x=0 ("v"); y la escala k."""
        k = alto / self.cap
        res = []
        if modo == 'h':
            x = 0.0; izq = der = None
            for c in s:
                g = self.gs[self.cmap[ord(c)]]
                if c != ' ':
                    b = self.caja(c)
                    izq = x + b[0]*k if izq is None else min(izq, x + b[0]*k)
                    der = x + b[2]*k if der is None else max(der, x + b[2]*k)
                    res.append((c, x))
                x += g.width*k + ls*k*self.upm          # ls en em
            m = (izq + der) / 2
            return [(c, x - m, alto/2) for c, x in res], k
        y = alto
        for c in s:
            if c == ' ':
                y += paso; continue
            b = self.caja(c)
            res.append((c, -(b[0] + b[2])/2*k, y)); y += paso
        return res, k


def modelo(letra, s, alto, ls, modo, paso, w, h, ox, oy):
    """dibujo del rótulo en una ventana de w×h px de foto, con el origen del rótulo en (ox, oy) px."""
    glifos, k = letra.colocar(s, alto, ls, modo, paso)
    a = np.asarray(_par(letra, glifos, k, ox, oy, w, h), dtype=float)
    return a.reshape(h, SUB, w, SUB).mean((1, 3)) / 255


def _par(letra, glifos, k, ox, oy, w, h):
    """contornos rellenos por paridad (XOR), para que los huecos de la O, la A… queden huecos."""
    acc = np.zeros((h*SUB, w*SUB), bool)
    for c, x, y in glifos:
        for pol in letra.poligonos(c, k*P*SUB, (ox + x*P)*SUB, (oy + y*P)*SUB):
            im = Image.new('1', (w*SUB, h*SUB), 0); ImageDraw.Draw(im).polygon([tuple(p) for p in pol], fill=1)
            acc ^= np.asarray(im, bool)
    return (acc*255).astype(np.uint8)


def mascara_lineas(X0, Y0, w, h, lineas, ancho=0.28):
    m = np.ones((h, w), bool)
    yy, xx = np.mgrid[0:h, 0:w]
    xs = (X0 + xx + 0.5)/P; ys = (Y0 + yy + 0.5)/P
    for x0, y0, x1, y1 in lineas:
        if abs(x0 - x1) < 1e-3:
            m &= ~((abs(xs - x0) < ancho) & (ys >= min(y0, y1) - ancho) & (ys <= max(y0, y1) + ancho))
        elif abs(y0 - y1) < 1e-3:
            m &= ~((abs(ys - y0) < ancho) & (xs >= min(x0, x1) - ancho) & (xs <= max(x0, x1) + ancho))
    return m


def preparar(it, letra, alto, ls, paso, lineas, margen=0.9):
    glifos, k = letra.colocar(it['s'], alto, ls, it.get('modo', 'h'), paso)
    xs = [x for _, x, _ in glifos]; ys = [y for _, _, y in glifos]
    x0 = it['cx'] + min(xs) - alto - margen; x1 = it['cx'] + max(xs) + alto*1.2 + margen
    y0 = it['cy'] + min(ys) - alto - margen; y1 = it['cy'] + max(ys) + margen
    x0, y0 = max(x0, 0.0), max(y0, 0.0)
    X0, Y0 = int(x0*P), int(y0*P); w, h = int((x1 - x0)*P), int((y1 - y0)*P)
    g = foto[Y0:Y0+h, X0:X0+w]
    fondo = np.percentile(g, 80)
    return X0, Y0, w, h, np.clip(fondo - g, 0, None), mascara_lineas(X0, Y0, w, h, lineas)


def correlacion(a, b, m):
    a = a[m]; b = b[m]; a = a - a.mean(); b = b - b.mean()
    return (a*b).sum() / np.sqrt((a*a).sum()*(b*b).sum() + 1e-9)


def puntuar(it, letra, alto, ls, paso, sigma, lineas, centro=(0, 0), radio=0.4, pasito=0.05):
    X0, Y0, w, h, tinta, m = preparar(it, letra, alto, ls, paso, lineas)
    best = (-2, 0, 0)
    for dx in np.arange(-radio, radio + 1e-9, pasito) + centro[0]:
        for dy in np.arange(-radio, radio + 1e-9, pasito) + centro[1]:
            ox = (it['cx'] + dx)*P - X0; oy = (it['cy'] + dy)*P - Y0
            r = modelo(letra, it['s'], alto, ls, it.get('modo', 'h'), paso, w, h, ox, oy)
            r = np.asarray(Image.fromarray((r*255).astype(np.uint8)).filter(ImageFilter.GaussianBlur(sigma)), float)
            c = correlacion(tinta, r, m)
            if c > best[0]: best = (c, dx, dy)
    return best


if __name__ == '__main__':
    items = json.load(open(sys.argv[1]))
    letra = Letra(sys.argv[2])
    altos = [float(v) for v in sys.argv[3].split(',')]
    lss = [float(v) for v in sys.argv[4].split(',')]
    pasos = [float(v) for v in sys.argv[5].split(',')] if len(sys.argv) > 5 else [1.0]
    sigma = float(os.environ.get('SIGMA', '1.1'))
    lineas = json.load(open(os.environ['LINEAS'])) if 'LINEAS' in os.environ else []
    # 1) desplazamiento de cada rótulo con los parámetros centrales
    a0, l0, p0 = altos[len(altos)//2], lss[len(lss)//2], pasos[len(pasos)//2]
    cen = [puntuar(it, letra, a0, l0, p0, sigma, lineas)[1:] for it in items]
    # 2) rejilla de parámetros, afinando ±0,05 u alrededor de ese desplazamiento
    mejor = None
    for a, l, p in itertools.product(altos, lss, pasos):
        rs = [puntuar(it, letra, a, l, p, sigma, lineas, centro=c, radio=0.05) for it, c in zip(items, cen)]
        med = np.mean([r[0] for r in rs])
        print(f'alto {a:.3f}  esp {l:.3f}  paso {p:.3f}  corr {med:.4f}', flush=True)
        if mejor is None or med > mejor[0]: mejor = (med, a, l, p, rs)
    med, a, l, p, rs = mejor
    print(f'MEJOR alto {a} esp {l} paso {p} corr {med:.4f}')
    for it, r in zip(items, rs):
        print(f"  {it['s']!r:24s} corr {r[0]:.3f}  dx {r[1]:+.2f} dy {r[2]:+.2f}")
