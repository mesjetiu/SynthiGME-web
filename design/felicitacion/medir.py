"""Mide una toma de tocar.mjs, por tramos: nivel de cada canal, brillo, anchura, y qué queda en un móvil (mono, >300 Hz).
   python3 medir.py <carpeta> [salida.wav]"""
import sys, json, wave
import numpy as np
d = sys.argv[1]
SR = json.load(open(d + '/toma.json'))['sr']
x = np.fromfile(d + '/toma.f32', '<f4').reshape(-1, 10, 12800).transpose(1, 0, 2).reshape(10, -1)
T = {'intro': 0.3, 'v1': 6.3, 'v2': 15.8, 'v2b': 20.4, 'v3': 25.1, 'v3b': 29.5, 'v4': 34, 'v4b': 38.3, 'p': 42.6, 'pb': 46.8, 'corte': 51.1, 'v5': 52.2, 'v5b': 56.2, 'v6': 60.3, 'v6b': 64.3, 'lema': 68.3, 'final': 71.7, 'camp': 75, 'lema2': 77.6, 'fin': 82.5}
db = lambda y: 20 * np.log10(np.sqrt(np.mean(y ** 2)) + 1e-9)
def filtra(y, f, alto=True):
    F = np.fft.rfft(y); w = np.fft.rfftfreq(len(y), 1 / SR); g = 1 / np.sqrt(1 + ((f / np.maximum(w, 1e-3)) if alto else (w / f)) ** 8)
    return np.fft.irfft(F * g, len(y))
if __name__ == '__main__':
    k = list(T.items()) + [('', x.shape[1] / SR)]
    M, L = (x[0] + x[1]) / 2, (x[0] - x[1]) / 2
    movil = filtra(M, 300)
    print('tramo  mel  baj  gL   gR   arp  cam  rui  dis | mezcla movil lado-centro brillo pico')
    for (n, a), (_, b) in zip(k, k[1:]):
        if a * SR >= x.shape[1]: break
        s = slice(int(a * SR), int(b * SR)); y = M[s]
        P = np.abs(np.fft.rfft(y * np.hanning(len(y)))) ** 2; w = np.fft.rfftfreq(len(y), 1 / SR)
        print(f'{n:6}' + ' '.join(f'{db(x[c][s]):4.0f}' if db(x[c][s]) > -90 else '   ·' for c in range(2, 10)), f'| {db(np.r_[x[0][s], x[1][s]]):6.1f} {db(movil[s]):5.1f} {db(L[s]) - db(M[s]):8.1f} {(P * w).sum() / P.sum():8.0f} {20 * np.log10(np.abs(x[:2, s]).max() + 1e-9):6.1f}')
    if len(sys.argv) > 2:
        y = x[:2] / np.abs(x[:2]).max() * 0.85
        w = wave.open(sys.argv[2], 'wb'); w.setnchannels(2); w.setsampwidth(2); w.setframerate(SR); w.writeframes((y.T * 32767).astype('<i2').tobytes()); w.close()
