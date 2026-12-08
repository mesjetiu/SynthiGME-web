# mezclaP.py foto render.png x0 y0 x1 y1 escala salida : foto | render | mezcla, en columnas
import sys
from PIL import Image
fo=Image.open(sys.argv[1]).convert('RGB'); r=Image.open(sys.argv[2]).convert('RGB')
x0,y0,x1,y1=map(float,sys.argv[3:7]); e=float(sys.argv[7]); K=fo.size[0]/760; kr=r.size[0]/760
W,H=int((x1-x0)*e),int((y1-y0)*e)
a=fo.crop((int(x0*K),int(y0*K),int(x1*K),int(y1*K))).resize((W,H),Image.LANCZOS)
b=r.crop((int(x0*kr),int(y0*kr),int(x1*kr),int(y1*kr))).resize((W,H),Image.LANCZOS)
o=Image.new('RGB',(W*3+8,H),(255,0,0)); o.paste(a,(0,0)); o.paste(b,(W+4,0)); o.paste(Image.blend(a,b,.5),(2*W+8,0)); o.save(sys.argv[8])
