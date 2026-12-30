# órdenes por la entrada: "m x y" mover, "d" apretar, "u" soltar — el ratón del servidor X, no el del guion
import ctypes, sys
X=ctypes.CDLL('libX11.so.6'); T=ctypes.CDLL('libXtst.so.6'); X.XOpenDisplay.restype=ctypes.c_void_p
d=ctypes.c_void_p(X.XOpenDisplay(None))
for l in sys.stdin:
    p=l.split()
    if p[0]=='m': T.XTestFakeMotionEvent(d,-1,int(float(p[1])),int(float(p[2])),ctypes.c_ulong(0))
    else: T.XTestFakeButtonEvent(d,1,1 if p[0]=='d' else 0,ctypes.c_ulong(0))
    X.XSync(d,0); print('ok',flush=True)
