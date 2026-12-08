# mezcla.py render.png x0 y0 x1 y1 escala salida   (render a 760*N px)
import sys
from comun import *
r = Image.open(sys.argv[1]).convert('RGB')
x0,y0,x1,y1 = map(float, sys.argv[2:6]); esc=float(sys.argv[6]); sal=sys.argv[7]
kr = r.size[0]/760
W,H = int((x1-x0)*esc), int((y1-y0)*esc)
a = foto().crop((int(x0*K),int(y0*K),int(x1*K),int(y1*K))).resize((W,H), Image.LANCZOS)
b = r.crop((int(x0*kr),int(y0*kr),int(x1*kr),int(y1*kr))).resize((W,H), Image.LANCZOS)
c = Image.blend(a,b,0.5)
out = Image.new('RGB',(W,H*3+8),(255,0,0))
out.paste(a,(0,0)); out.paste(b,(0,H+4)); out.paste(c,(0,2*H+8))
out.save(sal)
