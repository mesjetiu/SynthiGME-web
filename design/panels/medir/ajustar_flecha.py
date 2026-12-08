# ajustar_flecha.py plantilla.npy x0 y0 región p0: ajusta flecha_grabada (ajustar.py) a una plantilla; p0 = T C P th(°) L H q w H2
import sys, math, numpy as np, json
from ajustar import ajustar, informe, geometria
a=np.load(sys.argv[1]); r0=(float(sys.argv[2]),float(sys.argv[3]))
reg=tuple(map(float,sys.argv[4].split(','))); p0=list(map(float,sys.argv[5].split(',')))
p0[6]=math.radians(p0[6])
p,e,sg,_=ajustar(a,r0,reg,p0)
informe(sys.argv[1],p,e,sg)
T,C,P,B1,B2,Q=geometria(p)
H2=p[11] if len(p)>11 else p[8]
print('PY', json.dumps(dict(cola=[round(T[0],2),round(T[1],2)],control=[round(C[0],2),round(C[1],2)],vertice=[round(P[0],2),round(P[1],2)],ang=round(math.degrees(p[6]),1),largo=round(p[7],2),ancho=[round(p[8],2),round(H2,2)],muesca=round(p[9],2),grosor=round(p[10],2),sigma=sg)))
from dibujar_ajuste import ver_ajuste
np.save(sys.argv[1].replace('.npy','_p.npy'),p)
ver_ajuste(sys.argv[1],r0,p,sys.argv[1].replace('.npy','_aj.png'),z=30)
