"""Qué cuenta el wav de sonar-partitura.mjs: python mirar-partitura.py <wav> <s0,s1,s2…: dónde empieza cada parte> [cada N s] [desde] [hasta]
Por ventanas y por partes: nivel, pico, lo ancho (lados contra centro), dónde está el peso del espectro, cinco bandas, lo lleno
(bandas de tercio a menos de 25 dB de la más fuerte), cuánto cambia el color respecto a la ventana anterior, y lo que queda en mono por encima de 300 Hz."""
import sys, numpy as np
b = open(sys.argv[1], 'rb').read()
x = np.frombuffer(b[44:], '<f4').reshape(-1, 2).astype(float); FS = 48000
partes = [float(v) for v in sys.argv[2].split(',')]
cada = float(sys.argv[3]) if len(sys.argv) > 3 else 2
desde = float(sys.argv[4]) if len(sys.argv) > 4 else 0
hasta = float(sys.argv[5]) if len(sys.argv) > 5 else len(x) / FS
dB = lambda v: 10 * np.log10(v + 1e-12)
N = 8192; w = np.hanning(N); f = np.fft.rfftfreq(N, 1 / FS); cortes = [0, 120, 300, 1000, 3000, 24000]
tercios = 40 * 2 ** (np.arange(0, 28) / 3)
def espectro(m):
    if len(m) < N: m = np.pad(m, (0, N - len(m)))
    return np.mean([np.abs(np.fft.rfft(m[i:i + N] * w)) ** 2 for i in range(0, len(m) - N + 1, N // 2)], 0) / (N * np.sum(w ** 2) / 2)
def mira(t0, t1, antes=None):
    s = x[int(t0 * FS):int(t1 * FS)]; m = s.mean(1); l = (s[:, 0] - s[:, 1]) / 2
    e = espectro(m); ban = [dB(e[(f >= a) & (f < z)].sum()) for a, z in zip(cortes, cortes[1:])]
    t = np.array([dB(e[(f >= a) & (f < a * 2 ** (1 / 3))].sum()) for a in tercios])
    cen = (e * f).sum() / (e.sum() + 1e-15); t2 = np.maximum(t, t.max() - 50)
    cam = np.sqrt(np.mean(((t2 - t2.mean()) - (antes - antes.mean())) ** 2)) if antes is not None else 0
    return (f"ef {dB((s ** 2).mean()):6.1f} pico {np.abs(s).max():4.2f} ancho {dB((l ** 2).mean()) - dB((m ** 2).mean()):6.1f} peso {cen:5.0f} "
            f"| <120 {ban[0]:5.0f} <300 {ban[1]:5.0f} <1k {ban[2]:5.0f} <3k {ban[3]:5.0f} más {ban[4]:5.0f} | lleno {(t > t.max() - 25).sum():2d} cambia {cam:4.1f} móvil {dB(e[f > 300].sum()):6.1f}"), t2
antes = None; t = desde
hasta = min(hasta, len(x) / FS)
while cada and t < hasta - .2:
    r, antes = mira(t, min(t + cada, hasta), antes); print(f"{t:6.1f} {r}"); t += cada
print('POR PARTES')
for i, (a, z) in enumerate(zip(partes, partes[1:] + [len(x) / FS])): print(i + 1, mira(a, z)[0])
