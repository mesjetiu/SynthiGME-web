#!/usr/bin/env python3
"""Lee los volcados de timestats: por capa, fotogramas en la ventana de 1,3 s y hueco máximo."""
import re, sys
def capas(txt):
    for b in txt.split('layerName = ')[1:]:
        nombre = b.split('\n')[0]
        tot = int(re.search(r'totalFrames = (\d+)', b).group(1))
        m = re.search(r'present2present histogram is as below:\n(.*)', b)
        if not m: continue
        h = m.group(1)
        hist = [(int(k), int(v)) for k, v in re.findall(r'(\d+)ms=(\d+)', h)]
        yield nombre, tot, hist
for f in sys.argv[1:]:
    mejor = max(capas(open(f).read()), key=lambda c: c[1], default=None)
    if not mejor: print(f, 'sin capas'); continue
    n, tot, hist = mejor
    huecos = [k for k, v in hist if v]
    n_h = sum(v for k, v in hist)
    media = sum(k * v for k, v in hist) / n_h if n_h else 0
    print(f"{f:28s} {tot:4d} fot. en 1,3 s = {tot/1.3:5.1f} fps | p2p medio {media:5.1f} ms, máx {max(huecos) if huecos else 0} ms | {n[:60]}")
