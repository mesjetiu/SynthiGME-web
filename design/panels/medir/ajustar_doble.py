# ajustar_doble.py plantilla.npy x0 y0 region p0: flecha doble recta.
# p = P1x P1y P2x P2y L1 H1 q1 L2 H2 q2 w  (puntas P1, P2; cabezas cóncavas, barbas simétricas)
import sys, math, json, numpy as np
from PIL import Image, ImageDraw, ImageFilter
from ajustar import nelder_mead, S
from ver_pl import ver
a=np.load(sys.argv[1]); r0=(float(sys.argv[2]),float(sys.argv[3]))
reg=tuple(map(float,sys.argv[4].split(','))); p0=list(map(float,sys.argv[5].split(',')))
def piezas(p):
    P1=np.array(p[0:2]); P2=np.array(p[2:4]); u=(P2-P1)/np.linalg.norm(P2-P1); n=np.array([-u[1],u[0]])
    out=[]
    cab=[]
    for P,s,L,H,q in ((P1,1,p[4],p[5],p[6]),(P2,-1,p[7],p[8],p[9])):
        B=P+s*u*L; Q=P+s*u*L*(1-q)
        cab.append([tuple(P),tuple(B+n*H),tuple(Q),tuple(B-n*H)])
        out.append(Q)
    w=p[10]; A,Bq=out
    A2=A-(A-P1)*0.3; B2=Bq-(Bq-P2)*0.3
    tallo=[tuple(A2+n*w/2),tuple(B2+n*w/2),tuple(B2-n*w/2),tuple(A2-n*w/2)]
    return tallo,cab
h,wd=a.shape
xs=r0[0]+(np.arange(wd)+.5)/S; ys=r0[1]+(np.arange(h)+.5)/S
masc=(xs[None,:]>=reg[0])&(xs[None,:]<=reg[2])&(ys[:,None]>=reg[1])&(ys[:,None]<=reg[3])
def modelo(p,sg):
    im=Image.new('L',(wd,h),0); d=ImageDraw.Draw(im); X=lambda z:((z[0]-r0[0])*S,(z[1]-r0[1])*S)
    t,c=piezas(p); d.polygon([X(z) for z in t],fill=255)
    for k in c: d.polygon([X(z) for z in k],fill=255)
    return np.asarray(im.filter(ImageFilter.GaussianBlur(sg*S)),float)/255
def err(p,sg):
    m=modelo(p,sg)[masc]; t=a[masc]; A=np.c_[np.ones_like(m),m]
    c,*_=np.linalg.lstsq(A,t,rcond=None)
    if c[1]>0: return 1e12
    return float(((A@c-t)**2).mean())
best=None
for sg in (0.25,0.3,0.35,0.4):
    p=np.array(p0); paso=[0.3,0.3,0.3,0.3,0.6,0.3,0.1,0.6,0.3,0.1,0.15]
    for r in range(3):
        p,e=nelder_mead(lambda x:err(x,sg),p,paso); paso=[s/2 for s in paso]
    if best is None or e<best[1]: best=(p,e,sg)
p,e,sg=best
print(sys.argv[1], 'err %.1f sigma %s'%(e,sg), ' '.join('%.2f'%v for v in p))
print('PY', json.dumps([round(float(v),2) for v in p]))
t,c=piezas(p)
ver(sys.argv[1],r0[0],r0[1],sys.argv[1].replace('.npy','_aj.png'),[((0,0,230),[t+[t[0]]]+[k+[k[0]] for k in c])],z=30)
