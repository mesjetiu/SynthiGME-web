# comparar_fuentes.py: puntúa fuentes candidatas contra la tinta de la foto, palabra a palabra.
#
#   GRUESOS=0,5,10 python comparar_fuentes.py cajas.json PALABRA,PALABRA,... fuente.ttf [fuente.otf…]
#
# cajas.json: lo que saca cajas_texto.mjs del SVG del panel (posición aproximada de cada rótulo,
# en unidades de un viewBox de 210). Para cada palabra horizontal de la lista se busca su caja de
# tinta en la foto (PANEL=…, alineada a 3800 px), se dibuja en cada fuente con su alto de
# mayúscula y el espaciado que la deja del ancho medido (engordada GRUESOS px a tamaño 200), se
# desenfoca y se mide la correlación. Imprime la media y la de cada palabra; deja
# cajas_palabras.png para comprobar las cajas. Necesita Pillow con FreeType y numpy.
import json, sys, glob, os
import numpy as np
from PIL import Image, ImageDraw, ImageFont, ImageFilter
P = 3800/210                     # px de la foto alineada por unidad del viewBox
from comun import FOTO
foto = np.asarray(Image.open(FOTO).convert('L').resize((3800, 3800)), dtype=float)
T = json.load(open(sys.argv[1]))
PAL = sys.argv[2].split(',')
import os as _o
GRUESOS = [int(v) for v in _o.environ.get('GRUESOS','0').split(',')]
ESC = 8                          # sobremuestreo del render

def caja_foto(t):
    x, y, w, h = t['bb']
    # ventana: la caja del SVG ampliada
    X0, X1 = max(0, int((x - 0.35*w - 0.4)*P)), int((x + 1.35*w + 0.4)*P)
    Y0, Y1 = max(0, int((y - 0.25*h)*P)), int((y + 1.25*h)*P)
    g = foto[Y0:Y1, X0:X1]
    fondo = np.percentile(g, 80); tinta = np.percentile(g, 1)
    m = g < fondo - 0.45*(fondo - tinta)
    # filas/columnas con tinta; descarta las líneas largas (más del 60 % de la ventana)
    fil = m.sum(1); col = m.sum(0)
    m[:, col > 0.8*m.shape[0]] = False; m[fil > 0.6*m.shape[1], :] = False
    if fondo - tinta < 60: return None          # rótulos desvaídos en la foto
    # filas: el tramo con tinta más cercano al centro esperado
    fil = m.sum(1) > 0
    yc = int((y + h*0.55)*P) - Y0
    tramos = []; i = 0
    while i < len(fil):
        if fil[i]:
            j = i
            while j < len(fil) and fil[j]: j += 1
            tramos.append((i, j)); i = j
        else: i += 1
    if not tramos: return None
    t0, t1 = min(tramos, key=lambda a: 0 if a[0] <= yc < a[1] else min(abs(a[0]-yc), abs(a[1]-yc)))
    m2 = np.zeros_like(m); m2[t0:t1] = m[t0:t1]
    # rayas: columnas con tinta también por encima y por debajo de la línea de texto
    fuera = m[max(t0-int(0.6*(t1-t0)),0):max(t0-2,0)].any(0) & m[t1+2:t1+int(0.6*(t1-t0))].any(0)
    fuera = fuera | np.roll(fuera, 1) | np.roll(fuera, -1)
    m2[:, fuera] = False
    # columnas: el grupo (huecos menores que 1,5 alturas) más cercano al centro esperado
    col = np.nonzero(m2.sum(0) > 0)[0]
    grupos = [[col[0]]]
    for c in col[1:]:
        if c - grupos[-1][-1] > 1.5*(t1-t0): grupos.append([c])
        else: grupos[-1].append(c)
    xc = int((x + w/2)*P) - X0
    gsel = min(grupos, key=lambda a: 0 if a[0] <= xc <= a[-1] else min(abs(a[0]-xc), abs(a[-1]-xc)))
    ys, xs = np.nonzero(m2[:, gsel[0]:gsel[-1]+1]); xs = xs + gsel[0]
    if len(xs) < 5: return None
    return (X0, Y0, g, fondo, tinta, xs.min(), xs.max()+1, ys.min(), ys.max()+1)

def render(fu, s, cap_px, ancho_px, gr=0):
    """palabra en fu, alto de mayúscula cap_px y tinta de ancho_px (ajustando el espaciado); imagen ESC× y caja de tinta."""
    tam = 200
    f = ImageFont.truetype(fu, tam)
    capb = f.getbbox('H'); capf = capb[3]-capb[1]
    # tinta sin espaciado
    def tinta(ls):
        x = 0; izq = der = None; tops=[]; bots=[]
        for c in s:
            b = f.getbbox(c)
            if c != ' ':
                izq = x+b[0] if izq is None else min(izq, x+b[0]); der = max(der or -1e9, x+b[2])
            x += f.getlength(c) + ls
        return izq, der
    a, b = tinta(0)
    k = cap_px/capf
    ls = (ancho_px/k - (b-a))/max(len(s)-1, 1) if len(s) > 1 else 0
    a, b = tinta(ls)
    W = int((b-a)+40); H = int(tam*1.6)
    im = Image.new('L', (W, H), 0); d = ImageDraw.Draw(im)
    x = -a+20
    for c in s:
        d.text((x, 20), c, font=f, fill=255, stroke_width=gr, stroke_fill=255); x += f.getlength(c)+ls
    arr = np.asarray(im, float)/255
    ys, xs = np.nonzero(arr > 0.5)
    return arr, k, (xs.min(), xs.max()+1, ys.min(), ys.max()+1)

def puntuar(fu, t, cf):
    X0, Y0, g, fondo, tinta, x0, x1, y0, y1 = cf
    s = t['s']
    best = -1
    for gr in GRUESOS:
        arr, k, (a0, a1, b0, b1) = render(fu, s, (y1-y0), (x1-x0), gr)
        PAD = 3000
        imp = Image.new('L', (arr.shape[1]+2*PAD, arr.shape[0]+2*PAD), 0); imp.paste(Image.fromarray((arr*255).astype(np.uint8)), (PAD, PAD))
        # coloca la tinta del render sobre la de la foto, escala k
        for sig in (0.7, 1.0):
            for dx in (-0.4, 0, 0.4):
                for dy in (-0.4, 0, 0.4):
                    sx = (x1-x0)/(a1-a0); sy = (y1-y0)/(b1-b0)
                    H, W = g.shape
                    box = (a0 - (x0+dx)/sx + PAD, b0 - (y0+dy)/sy + PAD, a0 + (W-x0-dx)/sx + PAD, b0 + (H-y0-dy)/sy + PAD)
                    im2 = imp.resize((W, H), Image.LANCZOS, box=box)
                    r = np.asarray(im2.filter(ImageFilter.GaussianBlur(sig)), float)
                    # zona de comparación: la caja de tinta con margen
                    Z = (slice(max(y0-4,0), y1+4), slice(max(x0-4,0), x1+4))
                    a = (fondo - g[Z]); b = r[Z]
                    a = a - a.mean(); b = b - b.mean()
                    c = (a*b).sum()/np.sqrt((a*a).sum()*(b*b).sum()+1e-9)
                    best = max(best, c)
    return best

res = {}
cajas = []
for t in T:
    if t['tr'] or t['s'] not in PAL: continue
    cf = caja_foto(t)
    if cf: cajas.append((t, cf))
fuentes = sys.argv[3:]
for fu in fuentes:
    cs = [puntuar(fu, t, cf) for t, cf in cajas]
    res[os.path.basename(fu)] = cs
    print(f'{os.path.basename(fu):32s} {np.mean(cs):.4f}  ' + ' '.join(f'{c:.3f}' for c in cs), flush=True)
print('palabras:', [t['s'] for t, _ in cajas])
# hoja de comprobación de cajas
hoja = []
for t, cf in cajas:
    X0, Y0, g, fondo, tinta, x0, x1, y0, y1 = cf
    im = Image.fromarray(g.astype(np.uint8)).convert('RGB'); d = ImageDraw.Draw(im); d.rectangle((x0, y0, x1-1, y1-1), outline=(255,0,0))
    hoja.append(im.resize((im.size[0]*2, im.size[1]*2)))
W = max(h.size[0] for h in hoja); H = sum(h.size[1]+4 for h in hoja)
out = Image.new('RGB', (W, H), (0,0,255)); y = 0
for h in hoja: out.paste(h, (0, y)); y += h.size[1]+4
out.save('cajas_palabras.png')
