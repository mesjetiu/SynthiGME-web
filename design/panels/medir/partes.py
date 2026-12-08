# partes.py grupo: para cada mando del grupo y cada parte (ventana relativa al centro), desplazamiento
# respecto a la plantilla del grupo (dos pasadas: contra el 1º y contra la mediana). Guarda <grupo>_<parte>.npy
# (media alineada a S=10 px/px, ventana relativa) y <grupo>.json con los desplazamientos.
import sys, json, numpy as np
from comun import *
S=10
G=foto().convert('L'); C=json.load(open('centros.json'))
def rec(x0,y0,x1,y1):
    w,h=round((x1-x0)*S),round((y1-y0)*S); a=1/S*K
    return np.asarray(G.transform((w,h),Image.AFFINE,(a,0,x0*K,0,a,y0*K),resample=Image.BICUBIC),dtype=float)
def corr(a,b):
    a=a-a.mean(); b=b-b.mean(); return (a*b).sum()/np.sqrt((a*a).sum()*(b*b).sum())
def mejor(ref,cx,cy,w,R=4,c0=(0,0)):
    # busca en ±R alrededor de c0 (la segunda pasada, alrededor de la primera)
    x0,y0,x1,y1=w; best=None
    for dy in np.arange(c0[1]-R,c0[1]+R+.01,0.25):
        for dx in np.arange(c0[0]-R,c0[0]+R+.01,0.25):
            c=corr(ref,rec(cx+x0+dx,cy+y0+dy,cx+x1+dx,cy+y1+dy))
            if best is None or c>best[0]: best=(c,dx,dy)
    # afinado a 0,05
    c0,dx0,dy0=best
    for dy in np.arange(dy0-.2,dy0+.21,0.05):
        for dx in np.arange(dx0-.2,dx0+.21,0.05):
            c=corr(ref,rec(cx+x0+dx,cy+y0+dy,cx+x1+dx,cy+y1+dy))
            if c>best[0]: best=(c,dx,dy)
    return best
GRUPOS=json.load(open('grupos.json'))
g=sys.argv[1]; claves=GRUPOS[g]['mandos']; partes=GRUPOS[g]['partes']
res={k:{} for k in claves}
for p,w in partes.items():
    x0,y0,x1,y1=w; prim={}
    cx,cy=C[claves[0]]; ref=rec(cx+x0,cy+y0,cx+x1,cy+y1)
    for pasada in range(2):
        al=[]
        for k in claves:
            cx,cy=C[k]
            if pasada==0:
                c,dx,dy=mejor(ref,cx,cy,w,4) if k!=claves[0] else (1,0,0)
                prim[k]=(dx,dy)
            else:
                c,dx,dy=mejor(ref,cx,cy,w,1,prim[k])
            res[k][p]=(round(dx,2),round(dy,2),round(c,3)); al.append(rec(cx+x0+dx,cy+y0+dy,cx+x1+dx,cy+y1+dy))
        ref=np.median(np.array(al),axis=0)
        # recentrar: que la media de desplazamientos sea la del mando de referencia (el 1º)
    np.save(f'{g}_{p}.npy',np.mean(np.array(al),axis=0))
for k in claves: print(f'{k:28s}', ' | '.join(f'{p}: {v[0]:+.2f},{v[1]:+.2f} ({v[2]:.2f})' for p,v in res[k].items()))
json.dump(res,open(f'{g}.json','w'),indent=0)
