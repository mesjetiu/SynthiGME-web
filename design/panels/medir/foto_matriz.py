# foto_matriz.py: saca la foto de la matriz de audio que va incrustada en
# design/panels/Panel5/panel5_source.svg (capa «Capa foto») y la deja alineada
# al cuadrado del panel, como las fotos de los demás paneles (panel_5.jpg).
#
#   python3 foto_matriz.py [lado=3800]
#
# El fuente del 6 lleva incrustada la misma foto: de la matriz de control no hay.
import base64, io, os, re, sys
from PIL import Image
Image.MAX_IMAGE_PIXELS = None
AQUI = os.path.dirname(os.path.abspath(__file__))
FUENTE = os.path.join(AQUI, '..', 'Panel5', 'panel5_source.svg')
SALIDA = os.path.join(AQUI, '..', 'Panel5', 'panel_5.jpg')
N = int(sys.argv[1]) if len(sys.argv) > 1 else 3800

s = open(FUENTE, encoding='utf8').read()
m = re.search(r'<image\b[^>]*?id="image20"', s, re.S) or re.search(r'<image\b', s)
a = s[m.start():s.index('/>', s.index('base64,', m.start()))]
datos = re.search(r'base64,([A-Za-z0-9+/=\s]+)', a).group(1)
num = lambda k: float(re.search(rf'\b{k}="(-?[\d.]+)"', a).group(1))
# la capa de la foto va con translate(0,-87)
x0, y0, w, h = num('x'), num('y') - 87, num('width'), num('height')
im = Image.open(io.BytesIO(base64.b64decode(re.sub(r'\s', '', datos)))).convert('RGB')
W, H = im.size
s_ = N / 210                       # px de salida por unidad del viewBox (210 u = 760 px del panel)
out = im.transform((N, N), Image.AFFINE,
                   (W / w / s_, 0, -x0 * W / w, 0, H / h / s_, -y0 * H / h),
                   resample=Image.BICUBIC, fillcolor=(200, 200, 200))
out.save(SALIDA, quality=85)
print(SALIDA, out.size)
