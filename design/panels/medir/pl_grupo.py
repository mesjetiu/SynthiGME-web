# pl_grupo.py salida x0 y0 x1 y1 clave1,clave2,... : plantilla (mediana) de la ventana relativa al centro del mando,
# alineando cada mando con el primero por correlación; imprime el desplazamiento de cada uno. Guarda png con rejilla y npy.
import sys, json, numpy as np
from comun import *
from PIL import ImageDraw
sal=sys.argv[1]; x0,y0,x1,y1=map(float,sys.argv[2:6]); claves=sys.argv[6].split(',')
C=json.load(open('centros.json')); E=8
g=foto().convert('L')
def rec(cx,cy):
    return np.asarray(g.crop((int((cx+x0)*K),int((cy+y0)*K),int((cx+x1)*K),int((cy+y1)*K))).resize((int((x1-x0)*E),int((y1-y0)*E)),Image.BICUBIC),dtype=float)
def corr(a,b):
    a=a-a.mean(); b=b-b.mean(); return (a*b).sum()/np.sqrt((a*a).sum()*(b*b).sum())
ref=rec(*C[claves[0]]); rs=[ref]; m=3*E
for k in claves[1:]:
    cx,cy=C[k]; best=None
    for dy in np.arange(-3,3.01,0.25):
        for dx in np.arange(-3,3.01,0.25):
            r=rec(cx+dx,cy+dy); c=corr(ref[m:-m,m:-m],r[m:-m,m:-m])
            if best is None or c>best[0]: best=(c,dx,dy,r)
    print(f'{k:28s} dx {best[1]:+.2f} dy {best[2]:+.2f} corr {best[0]:.3f}'); rs.append(best[3])
med=np.median(np.array(rs),axis=0); np.save(sal+'.npy',med)
lo,hi=np.percentile(med,1),np.percentile(med,99)
im=Image.fromarray(np.clip((med-lo)/(hi-lo)*255,0,255).astype('uint8')).convert('RGB')
im=im.resize((im.size[0]//2*1,im.size[1]//2*1)) if im.size[0]>1400 else im
s=im.size[0]/(x1-x0); d=ImageDraw.Draw(im)
import math
for v in range(math.ceil(x0),int(x1)+1):
    if v%2: continue
    X=(v-x0)*s; d.line([(X,0),(X,im.size[1])],fill=(255,0,0) if v%10==0 else (0,170,255) if v%5==0 else (190,225,255))
    if v%10==0: d.text((X+1,1),str(v),fill=(255,0,0))
for v in range(math.ceil(y0),int(y1)+1):
    if v%2: continue
    Y=(v-y0)*s; d.line([(0,Y),(im.size[0],Y)],fill=(255,0,0) if v%10==0 else (0,170,255) if v%5==0 else (190,225,255))
    if v%10==0: d.text((1,Y+1),str(v),fill=(255,0,0))
im.save(sal)
