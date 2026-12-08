# palabras.py y0 y1 x0 x1 umbral hueco  -> cajas de tinta (px panel)
import sys
import numpy as np
from comun import *
y0,y1,x0,x1,umb,hueco = map(float, sys.argv[1:7])
inv = len(sys.argv) > 7 and sys.argv[7] == 'claro'
a = np.asarray(foto().convert('L'), dtype=float)
sub = a[int(y0*K):int(y1*K), int(x0*K):int(x1*K)]
m = (sub > umb) if inv else (sub < umb)
cols = np.where(m.any(axis=0))[0]
if len(cols)==0: print('nada'); sys.exit()
grupos=[]; ini=cols[0]; prev=cols[0]
for c in cols[1:]:
    if (c-prev)/K > hueco: grupos.append((ini,prev)); ini=c
    prev=c
grupos.append((ini,prev))
for g0,g1 in grupos:
    rows = np.where(m[:, g0:g1+1].any(axis=1))[0]
    print(f'x {x0+g0/K:7.2f}–{x0+(g1+1)/K:7.2f} (w {(g1+1-g0)/K:5.2f})  y {y0+rows[0]/K:7.2f}–{y0+(rows[-1]+1)/K:7.2f} (h {(rows[-1]+1-rows[0])/K:5.2f})')
