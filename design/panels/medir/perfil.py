# perfil.py v|h pos0 pos1 a0 a1 : perfil de gris medio a lo largo de pos (paso 0.25 px), promediado en la franja a0-a1
import sys, numpy as np
from comun import *
eje=sys.argv[1]; p0,p1,a0,a1=map(float,sys.argv[2:6])
g=np.asarray(foto().convert('L'),dtype=float)
out=[]
p=p0
while p<=p1:
    if eje=='v': v=g[int(a0*K):int(a1*K), int(p*K)].mean()
    else: v=g[int(p*K), int(a0*K):int(a1*K)].mean()
    out.append(f'{p:.2f}:{v:.0f}'); p+=0.3
print(' '.join(out))
