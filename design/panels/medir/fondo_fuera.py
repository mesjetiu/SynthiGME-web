# fondo_fuera.py a.npy salida.npy [tam]: quita el fondo (cierre gris: máximo y luego mínimo) para que solo quede la tinta fina
import sys, numpy as np
from PIL import Image, ImageFilter
a=np.load(sys.argv[1]); t=int(sys.argv[3]) if len(sys.argv)>3 else 41
im=Image.fromarray(np.clip(a,0,255).astype('uint8'))
bg=im.filter(ImageFilter.MaxFilter(t)).filter(ImageFilter.MinFilter(t)).filter(ImageFilter.GaussianBlur(4))
b=np.asarray(bg,float)
np.save(sys.argv[2], a-b+np.median(b))
