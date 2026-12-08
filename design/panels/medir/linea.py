# linea.py v|h aprox a0 a1 [medio]: centro y grosor de una línea oscura cerca de aprox (±4 px), promediando en la franja a0-a1
import sys, numpy as np
from comun import *
g=np.asarray(foto().convert('L'),dtype=float)
def medir(eje,ap,a0,a1,r=4):
    if eje=='v': prof=g[int(a0*K):int(a1*K), int((ap-r)*K):int((ap+r)*K)].mean(axis=0); org=int((ap-r)*K)
    else: prof=g[int((ap-r)*K):int((ap+r)*K), int(a0*K):int(a1*K)].mean(axis=1); org=int((ap-r)*K)
    base=np.percentile(prof,85); d=np.clip(base-prof,0,None)
    i=np.argmax(d); 
    # región conectada por encima del 15% de la profundidad
    lo=i; hi=i
    while lo>0 and d[lo-1]>0.15*d[i]: lo-=1
    while hi<len(d)-1 and d[hi+1]>0.15*d[i]: hi+=1
    w=d[lo:hi+1]; idx=np.arange(lo,hi+1)
    c=(idx*w).sum()/w.sum()
    grosor=w.sum()/d[i]
    return (org+c+0.5)/K, grosor/K, d[i]
if __name__=='__main__':
    eje=sys.argv[1]; a0,a1=float(sys.argv[3]),float(sys.argv[4])
    for ap in sys.argv[2].split(','):
        c,gr,dp=medir(eje,float(ap),a0,a1)
        print(f'{eje} {ap}: centro {c:.2f} grosor {gr:.2f} prof {dp:.0f}')
