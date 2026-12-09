# ajustar_tri.py a.npy x0 y0 [arriba punta ancho]: ajusta ▼ (cx, arriba, punta, ancho) a la plantilla, con
# desenfoque; arriba/punta/ancho, el punto de partida (por defecto, el ▼ del panel 1)
import sys, numpy as np
from PIL import Image, ImageDraw, ImageFilter
from ajustar import nelder_mead
S=10
a=np.load(sys.argv[1]); x0,y0=float(sys.argv[2]),float(sys.argv[3])
AR,PU,AN=map(float,sys.argv[4:7]) if len(sys.argv)>6 else (-39,-33,7.2)
ys=y0+(np.arange(a.shape[0])+.5)/S
# sólo la franja del triángulo
reg=(ys>AR-2)&(ys<PU+1.4)
def modelo(p,sg):
    cx,ar,pu,an=p
    im=Image.new('L',(a.shape[1],a.shape[0]),0); d=ImageDraw.Draw(im)
    X=lambda x,y:((x-x0)*S,(y-y0)*S)
    d.polygon([X(cx-an/2,ar),X(cx+an/2,ar),X(cx,pu)],fill=255)
    return np.asarray(im.filter(ImageFilter.GaussianBlur(sg*S)),float)/255
def err(p,sg):
    m=modelo(p,sg)[reg].ravel(); t=a[reg].ravel(); A=np.c_[np.ones_like(m),m]
    c,*_=np.linalg.lstsq(A,t,rcond=None); return float(((A@c-t)**2).mean())
best=None
for sg in (0.12,0.16,0.2,0.25,0.3,0.35,0.4,0.45):
    p,e=nelder_mead(lambda q:err(q,sg),[0,AR,PU,AN],[0.3,0.3,0.3,0.4])
    if best is None or e<best[1]: best=(p,e,sg)
p,e,sg=best
print(f'cx {p[0]:.2f} arriba {p[1]:.2f} punta {p[2]:.2f} ancho {p[3]:.2f}  (sigma {sg}, err {e:.1f})')
