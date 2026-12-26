#!/usr/bin/env python3
"""La gráfica de antes y después con lo que apunta medir.mjs.  Uso: grafica.py medida.json salida.png (matplotlib)"""
import json, sys
import numpy as np
import matplotlib; matplotlib.use('Agg')
import matplotlib.pyplot as plt
antes, ahora = json.load(open(sys.argv[1])).values()
VIAJES = [('cerca', 'Acercarse a un panel'), ('lejos', 'Volver a verlo todo'), ('entre paneles', 'De un panel a otro lejano')]
plt.rcParams.update({'font.size': 12, 'axes.spines.top': False, 'axes.spines.right': False, 'axes.grid': True, 'grid.alpha': .25})
f, ejes = plt.subplots(3, 3, figsize=(15, 10), sharex=True, sharey='row', constrained_layout=True)
R = np.arange(0, 1500, 25)
def serie(m):
    m = np.array(m); t, s, x, y = m.T
    quieto = (np.abs(np.diff(s)) < 1e-9) & (np.abs(np.diff(x)) < .5) & (np.abs(np.diff(y)) < .5)
    i = int(np.argmin(quieto)); t = t - t[i]
    talla = np.interp(R, t, np.log2(s))
    # Suavizado de 75 ms: sin él, la aceleración es el ruido de la hora de cada fotograma
    liso = np.convolve(np.pad(talla, 1, 'edge'), [1/3] * 3, 'valid')
    vel = np.gradient(liso, .025)
    return 2 ** talla, vel, np.gradient(np.convolve(np.pad(vel, 1, 'edge'), [1/3] * 3, 'valid'), .025)
for c, (q, titulo) in enumerate(VIAJES):
    for de, color, nombre in ((antes, '#d1495b', 'antes'), (ahora, '#1f77b4', 'ahora')):
        for e, v in zip(ejes[:, c], serie(de[q])): e.plot(R, v, color=color, lw=2.4, label=nombre)
    ejes[0, c].set_title(titulo, weight='bold'); ejes[2, c].set_xlabel('milisegundos')
ejes[0, 0].set_ylabel('tamaño de la vista'); ejes[0, 0].set_yscale('log', base=2)
ejes[0, 0].yaxis.set_major_formatter(lambda v, _: f'×{v:g}'.replace('.', ','))
ejes[1, 0].set_ylabel('velocidad\n(duplicaciones por segundo)'); ejes[2, 0].set_ylabel('aceleración\n(duplicaciones por segundo²)')
ejes[0, 0].legend(frameon=False)
f.suptitle('Los zooms automáticos, antes y ahora', size=17, weight='bold')
f.savefig(sys.argv[2], dpi=110)
