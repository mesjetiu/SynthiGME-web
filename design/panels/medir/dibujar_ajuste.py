import sys, numpy as np
from ajustar import geometria, tallo
from ver_pl import ver
def ver_ajuste(npy, r0, p, salida, z=20):
    T, C, P, B1, B2, Q = geometria(p)
    t = tallo(T, C, Q, p[10]); t.append(t[0])
    ver(npy, r0[0], r0[1], salida, [((0, 0, 230), [t, [P, B1, Q, B2, P]])], z=z)
if __name__ == '__main__':
    ver_ajuste(sys.argv[1], (float(sys.argv[2]), float(sys.argv[3])), np.load(sys.argv[4]), sys.argv[5])
