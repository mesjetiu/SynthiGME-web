# cajas_plantilla.py plantilla.npy x0 y0 sx0 sy0 sx1 sy1 [hueco]: cajas de tinta (umbral mediana − 55) de las
# palabras de una plantilla .npy (S=10, ventana que empieza en x0, y0), dentro de la subventana dada (px del
# panel, relativos al mando); hueco: separación mínima entre palabras en décimas de px (por defecto 12).
import sys, numpy as np
S = 10
a = np.load(sys.argv[1]); x0, y0 = float(sys.argv[2]), float(sys.argv[3])
X0, Y0, X1, Y1 = map(float, sys.argv[4:8]); hueco = int(sys.argv[8]) if len(sys.argv) > 8 else 12
b = a[round((Y0 - y0) * S):round((Y1 - y0) * S), round((X0 - x0) * S):round((X1 - x0) * S)]
m = b < np.median(b) - 55
c = m.any(0); i = 0
while i < len(c):
    if c[i]:
        j = i
        while j < len(c) and c[j:j + hueco].any(): j += 1
        k = j
        while not c[k - 1]: k -= 1
        r = np.where(m[:, i:k].any(1))[0]
        print('%.2f–%.2f  y %.2f–%.2f' % (X0 + i / S, X0 + k / S, Y0 + r[0] / S, Y0 + (r[-1] + 1) / S)); i = j
    else: i += 1
