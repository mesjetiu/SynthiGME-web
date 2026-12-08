# medir.py specs.txt [umbral]: para cada rótulo (clave|texto|y0|y1|x0|x1[|umbral[|claro]]) saca palabras con su caja de tinta
import sys, numpy as np
from comun import *
DELTA=float(sys.argv[2]) if len(sys.argv)>2 else 55
G=np.asarray(foto().convert('L'),dtype=float)
def grupos(m, hueco):
    cols=np.where(m.any(axis=0))[0]
    if len(cols)==0: return []
    gs=[]; ini=prev=cols[0]
    for c in cols[1:]:
        if (c-prev)/K>hueco: gs.append((ini,prev)); ini=c
        prev=c
    gs.append((ini,prev)); return gs
def medir(texto,y0,y1,x0,x1,umb=None,claro=False):
    sub=G[int(y0*K):int(y1*K), int(x0*K):int(x1*K)]
    umb = (np.median(sub)+DELTA if claro else np.median(sub)-DELTA) if umb is None else umb
    m=(sub>umb) if claro else (sub<umb)
    gs=grupos(m,0.45)  # letras (o trozos)
    pal=texto.split(' ')
    n=len(pal)
    if len(gs)<n: return None
    huecos=sorted(range(len(gs)-1), key=lambda i: gs[i+1][0]-gs[i][1], reverse=True)[:n-1]
    cortes=sorted(huecos)
    res=[]; ini=0
    for j,c in enumerate(cortes+[len(gs)-1]):
        a=gs[ini][0]; b=gs[c][1]; ini=c+1
        filas=m[:,a:b+1].sum(axis=1)
        idx=np.where(filas>0.12*filas.max())[0]
        res.append((pal[j], x0+a/K, x0+(b+1)/K, y0+idx[0]/K, y0+(idx[-1]+1)/K))
    return res
for l in open(sys.argv[1]):
    l=l.strip()
    if not l or l.startswith('#'): continue
    p=l.split('|'); clave,texto=p[0],p[1]; y0,y1,x0,x1=map(float,p[2:6])
    umb=float(p[6]) if len(p)>6 and p[6] else None; claro=len(p)>7
    r=medir(texto,y0,y1,x0,x1,umb,claro)
    if r is None: print(clave,'NO'); continue
    print(clave, '  '.join(f"{w}:{a:.2f}-{b:.2f}" for w,a,b,t,bs in r), f"| y {min(x[3] for x in r):.2f}-{max(x[4] for x in r):.2f}")
