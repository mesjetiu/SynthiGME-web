# hoja.py salida x0 y0 x1 y1 esc clave1,clave2,... : recortes relativos al centro de cada mando, en fila, con cruz en el centro
import sys, json
from comun import *
sal=sys.argv[1]; x0,y0,x1,y1,e=map(float,sys.argv[2:7]); cl=sys.argv[7].split(',')
C=json.load(open('centros.json')); W,H=int((x1-x0)*e),int((y1-y0)*e)
o=Image.new('RGB',(len(cl)*(W+4),H+12),'white'); d=ImageDraw.Draw(o)
for i,k in enumerate(cl):
    cx,cy=C[k]; im=foto().crop((int((cx+x0)*K),int((cy+y0)*K),int((cx+x1)*K),int((cy+y1)*K))).resize((W,H),Image.LANCZOS)
    o.paste(im,(i*(W+4),12)); d.text((i*(W+4),0),k,fill='black')
    X=i*(W+4)-x0*e; Y=12-y0*e; d.line([(X-4,Y),(X+4,Y)],fill='red'); d.line([(X,Y-4),(X,Y+4)],fill='red')
o.save(sal)
