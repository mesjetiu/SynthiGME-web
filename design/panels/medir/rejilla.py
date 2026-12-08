import sys, os
from comun import *
x0,y0,x1,y1 = map(float, sys.argv[1:5]); sal=sys.argv[5]; esc=float(sys.argv[6]); paso=float(sys.argv[7])
im = foto().crop((int(x0*K),int(y0*K),int(x1*K),int(y1*K)))
W,H = int((x1-x0)*esc), int((y1-y0)*esc)
im = im.resize((W,H), Image.LANCZOS)
if os.environ.get('REALCE'):
    im = ImageEnhance.Contrast(ImageEnhance.Brightness(im).enhance(1.3)).enhance(1.8)
d = ImageDraw.Draw(im)
import math
v = math.ceil(x0/paso)*paso
while v <= x1:
    X=(v-x0)*esc; fuerte = abs(v/ (paso*5) - round(v/(paso*5)))<1e-6
    d.line([(X,0),(X,H)], fill=(255,0,0) if fuerte else (0,170,255), width=1)
    d.text((X+1,1), f'{v:g}', fill=(255,0,0))
    v += paso
v = math.ceil(y0/paso)*paso
while v <= y1:
    Y=(v-y0)*esc; fuerte = abs(v/(paso*5)-round(v/(paso*5)))<1e-6
    d.line([(0,Y),(W,Y)], fill=(255,0,0) if fuerte else (0,170,255), width=1)
    d.text((1,Y+1), f'{v:g}', fill=(255,0,0))
    v += paso
im.save(sal)
