#!/usr/bin/env python3
"""A qué hora sale cada chasquido por unas tomas de PipeWire: segundos del reloj del sistema, una línea por toma. En el ordenador de la tarjeta.
   python3 reloj.py <segundos> <toma> [toma …]
La hora de cada trozo grabado es la de su llegada: el error es lo que tarde el programa en despertarse, y se toma la llegada más temprana de todas."""
import array, json, os, subprocess, sys, time
segundos, tomas = float(sys.argv[1]), sys.argv[2:]
n = len(tomas)
yo = f'reloj{os.getpid()}'   # uno nuevo cada vez: la regleta del Synthi recuerda los cables
g = subprocess.Popen(['pw-cat', '--record', '--raw', '--target', '0', '--channels', str(n), '--channel-map', ','.join(f'AUX{i}' for i in range(n)), '--format', 'f32', '--rate', '48000',
                      '-P', f'{{ node.name={yo} node.autoconnect=false }}', '-'], stdout=subprocess.PIPE, stderr=subprocess.DEVNULL)
time.sleep(.6)
for i, t in enumerate(tomas):
    subprocess.run(['pw-link', t, f'{yo}:input_AUX{i}'])   # si no enlaza, el pico es 0
fin, x, cero, trozos, base = time.time() + segundos, array.array('f'), None, [], None
resto = b''
while time.time() < fin:
    b = os.read(g.stdout.fileno(), 1 << 20)
    h = time.time()
    b = resto + b
    corte = len(b) // (4 * n) * 4 * n
    x.frombytes(b[:corte]); resto = b[corte:]
    trozos.append(corte // (4 * n))
    # La hora de la muestra 0, si este trozo ha llegado sin retraso
    z = h - len(x) / n / 48000
    cero = z if cero is None else min(cero, z)
g.terminate()
for c in range(n):
    y, horas, k = x[c::n], [], 0
    m = max(map(abs, y)) if y else 0
    while k < len(y):
        if abs(y[k]) > .3 * m: horas.append(cero + k / 48000); k += 14400
        else: k += 1
    print(json.dumps({'toma': tomas[c], 'pico': round(m, 4), 'trozo': max(set(trozos), key=trozos.count), 'horas': horas}))
