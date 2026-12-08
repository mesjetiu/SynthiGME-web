# ver_npy.py a.npy x0 y0 salida : imagen con rejilla (S=10, ventana empieza en x0,y0 rel.)
import sys, numpy as np, math
from PIL import Image, ImageDraw
a=np.load(sys.argv[1]); x0,y0=float(sys.argv[2]),float(sys.argv[3]); S=10; E=3
lo,hi=np.percentile(a,1),np.percentile(a,99)
im=Image.fromarray(np.clip((a-lo)/(hi-lo)*255,0,255).astype('uint8')).convert('RGB')
im=im.resize((im.size[0]*E,im.size[1]*E),Image.NEAREST); d=ImageDraw.Draw(im); s=S*E
x1=x0+a.shape[1]/S; y1=y0+a.shape[0]/S
for v in range(math.ceil(x0),int(x1)+1):
    X=(v-x0)*s; d.line([(X,0),(X,im.size[1])],fill=(255,0,0) if v%5==0 else (150,200,255)); d.text((X+1,1),str(v),fill=(255,0,0))
for v in range(math.ceil(y0),int(y1)+1):
    Y=(v-y0)*s; d.line([(0,Y),(im.size[0],Y)],fill=(255,0,0) if v%5==0 else (150,200,255)); d.text((1,Y+1),str(v),fill=(255,0,0))
im.save(sys.argv[4])
