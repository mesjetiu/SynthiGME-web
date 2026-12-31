#!/usr/bin/env python3
# Qué le pasa al hilo del sonido en un Android: si corre, en qué núcleo y a qué velocidad, o si espera núcleo, y quién lo tiene.
#   python3 nucleos.py <traza.atrace> [búfer en ms=101]        la traza la coge android.mjs con TRAZA=<principio de fichero>
# Una «tanda» es desde que lo despiertan hasta que se vuelve a dormir: lo normal, un búfer calculado. Si dura más que el búfer, hueco.
import re, sys, zlib
from collections import Counter, defaultdict

fichero, bufer = sys.argv[1], float(sys.argv[2]) if len(sys.argv) > 2 else 101
crudo = open(fichero, 'rb').read(); i = crudo.index(b'TRACE:') + 6
while crudo[i:i + 1] in b'\r\n': i += 1
d = zlib.decompressobj(); texto = d.decompress(crudo[i:]).decode('utf8', 'replace')
CAMBIO = re.compile(r'\[(\d+)\] \S+ +([\d.]+): sched_switch: prev_comm=(.*?) prev_pid=(\d+) prev_prio=\d+ prev_state=(\S+) ==> next_comm=(.*?) next_pid=(\d+)')
AVISO = re.compile(r' ([\d.]+): sched_waking: comm=(.*?) pid=(\d+)')
VELOZ = re.compile(r' ([\d.]+): cpu_frequency: state=(\d+) cpu_id=(\d+)')

nombres, gasto = {}, defaultdict(float)
sucesos = []
for l in texto.split('\n'):
    if m := CAMBIO.search(l): sucesos.append(('c', float(m[2]), int(m[1]), int(m[4]), m[5], int(m[7]))); nombres[int(m[4])] = m[3]; nombres[int(m[7])] = m[6]
    elif m := AVISO.search(l): sucesos.append(('d', float(m[1]), int(m[3])))
    elif m := VELOZ.search(l): sucesos.append(('v', float(m[1]), int(m[3]), int(m[2])))
if not sucesos: sys.exit('la traza está vacía')
corre = {}                              # por núcleo: quién y desde cuándo
for s in sucesos:
    if s[0] == 'c':
        if s[2] in corre: gasto[corre[s[2]][0]] += s[1] - corre[s[2]][1]
        corre[s[2]] = (s[5], s[1])
audio = max((t for t, n in nombres.items() if n.startswith(('AudioWorklet', 'Realtime AudioW'))), key=lambda t: gasto[t], default=None)
if audio is None: sys.exit('no sale el hilo del sonido')
dura = sucesos[-1][1] - sucesos[0][1]; t0 = sucesos[0][1]
print(f'{fichero.split("/")[-1]}: {dura:.1f} s · hilo del sonido, {100 * gasto[audio] / dura:.0f} % de un núcleo')
print('  los que más gastan (% de un núcleo):', ', '.join(f'{nombres[t]} {100 * g / dura:.0f}' for t, g in sorted(((t, g) for t, g in gasto.items() if t), key=lambda x: -x[1])[:9]))

veloz, quien, tandas, t = {}, {}, [], None
def tramo(hasta):                       # apunta lo que ha hecho desde la última vez
    q = hasta - t['ult']
    if q <= 0: return
    if t['en'] is None:
        t['espera'] += q
        for c, p in quien.items():
            if p and c == t['quiere']: t['quita'][nombres.get(p, '?')] += q
    else:
        t['corre'][t['en']] += q; t['ciclos'] += q * veloz.get(t['en'], 0) / 1e6
    t['ult'] = hasta
for s in sucesos:
    if t: tramo(s[1])
    if s[0] == 'v': veloz[s[2]] = s[3]
    elif s[0] == 'd':
        if s[2] == audio and t is None: t = dict(de=s[1], ult=s[1], en=None, quiere=None, espera=0, quita=Counter(), corre=Counter(), ciclos=0)
    else:
        _, ahora, n, sale, estado, entra = s; quien[n] = entra
        if entra == audio:
            if t is None: t = dict(de=ahora, ult=ahora, en=None, quiere=None, espera=0, quita=Counter(), corre=Counter(), ciclos=0)
            t['en'] = n; t['quiere'] = n
        elif sale == audio and t:
            t['en'] = None
            if not estado.startswith('R'): t['a'] = ahora; tandas.append(t); t = None
buenas = [x for x in tandas if 1000 * sum(x['corre'].values()) > 0.05 * bufer]
ms = lambda x: 1000 * (x['a'] - x['de'])
grande = max(veloz, default=7)
def di(x):
    c = 1000 * sum(x['corre'].values())
    return f"{x['de'] - t0:7.2f} s  dura {ms(x):6.1f} ms = corre {c:5.1f} ({', '.join(f'n{n} {1000 * q:.0f}' for n, q in sorted(x['corre'].items()))}; a {x['ciclos'] / max(c, .01) * 1000:.2f} GHz) + espera núcleo {1000 * x['espera']:5.1f}" + (f" (lo tienen {', '.join(f'{k} {1000 * v:.0f}' for k, v in x['quita'].most_common(3))})" if x['espera'] > .005 else '')
v = sorted(map(ms, buenas)); k = sorted(1000 * sum(x['corre'].values()) for x in buenas)
if not v: sys.exit('  ninguna tanda entera')
print(f'  {len(v)} tandas de cálculo: duran {v[len(v) // 2]:.0f} ms la de en medio, {v[int(.95 * len(v))]:.0f} una de cada veinte, {v[-1]:.0f} la peor · corriendo, {k[len(k) // 2]:.0f} la de en medio y {k[-1]:.0f} la peor · más largas que el búfer: {sum(x > bufer for x in v)}')
for x in sorted(sorted(buenas, key=ms)[-10:], key=lambda x: x['de']): print('   ', di(x))
