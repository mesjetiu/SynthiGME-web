#!/usr/bin/env python3
"""Lo que hace vuelta.mjs con un navegador, con el programa de nativo/: le pide el ruido y apunta cuándo se lo pidió. En el mismo ordenador que graba (vuelta_linux.py), que el reloj es el mismo.
   vuelta_nativo.py <synthigme-sonido> <peticiones.json> [--veces 12] [--nivel .03] [--bloque 128] [--tarjeta <trozo>]     y luego: vuelta.py <prefijo> <peticiones.json>
   vuelta_nativo.py <synthigme-sonido> <prefijo> --aguanta 600 --carga 25 [--bloque 64] [--tarjeta <trozo>] [--no-graba]
Lo segundo deja sonando una nota ese tiempo y cuenta los huecos de tres maneras: los que dice el programa (`saltos`), las faltas que PipeWire apunta en pw-top, y los cortes de la onda en lo que sale del
programa, que se graba con pw-cat y se mira y se borra al acabar. Dice también con qué prioridad corre el hilo del sonido.
Sale con 1 si el programa falla o se muere; si hay huecos, los dice y sale con 0: son la medida."""
import argparse, json, os, random, re, subprocess, sys, threading, time

import numpy as np

HZ, HERCIOS = 48000, 1000
ahora = lambda: time.monotonic_ns() // 100


def cortes(ruta, hz=HERCIOS):
    """Los sitios donde la onda no sigue. En un seno, cada muestra sale de las dos de antes: x[n] = 2·cos(w)·x[n-1] - x[n-2]. Devuelve (cortes, segundos mirados, primeros sitios en s)."""
    x = np.memmap(ruta, dtype='<f4', mode='r')
    fuera = np.flatnonzero(np.abs(x) > 1e-3)
    if not len(fuera): raise SystemExit(f'{ruta}: no hay sonido grabado')
    x = x[fuera[0]:fuera[-1] + 1]; k = 2 * np.cos(2 * np.pi * hz / HZ); sitios = []
    for i in range(0, len(x), 1 << 20):
        t = x[i:i + (1 << 20) + 2].astype(float)
        if len(t) > 2: sitios.append(i + np.flatnonzero(np.abs(t[2:] - k * t[1:-1] + t[:-2]) > 1e-4))
    s = np.concatenate(sitios) if sitios else np.empty(0)
    # Un corte mancha varias muestras, y un silencio, su entrada y su salida: lo que cae a menos de 50 ms es el mismo
    s = s[np.concatenate([[True], np.diff(s) > HZ * .05])] if len(s) else s
    return len(s), len(x) / HZ, [round(float(v) / HZ, 2) for v in s[:10]]


class Programa:
    def __init__(self, orden):
        self.p = subprocess.Popen(orden, stdin=subprocess.PIPE, stdout=subprocess.PIPE, text=True, bufsize=1); self.dichos = []; self.hay = threading.Condition()
        threading.Thread(target=self._lee, daemon=True).start()
        self.listo = self.espera('listo', 15)
    def _lee(self):
        for l in self.p.stdout:
            with self.hay: self.dichos.append(json.loads(l)); self.hay.notify_all()
        with self.hay: self.dichos.append({'fin': True}); self.hay.notify_all()
    def espera(self, que, seg):
        hasta = time.monotonic() + seg
        with self.hay:
            while True:
                while self.dichos:
                    d = self.dichos.pop(0)
                    if que in d: return d[que]
                    if 'aviso' in d: print('aviso:', d['aviso'], file=sys.stderr)
                    if 'error' in d or 'fin' in d: raise SystemExit(f'el programa ha acabado: {d.get("error", "sin decir por qué")}')
                if not self.hay.wait(max(0, hasta - time.monotonic())): raise SystemExit(f'el programa no contesta «{que}» en {seg} s')
    def pide(self, orden): self.p.stdin.write(orden + '\n')      # una línea, y sale en el momento
    def cuentas(self): self.pide('cuentas'); return self.espera('cuentas', 5)
    def cierra(self):
        self.pide('fin')
        if self.p.wait(10): raise SystemExit(f'el programa ha salido con {self.p.returncode}')
    def prioridad(self):
        """La de cada hilo: FF o RR con su número es tiempo real; TS, la corriente."""
        s = subprocess.run(['ps', '-L', '-o', 'cls=,rtprio=,ni=', '-p', str(self.p.pid)], capture_output=True, text=True).stdout
        return ', '.join(' '.join(l.split()) for l in s.splitlines())


def faltas():
    """La columna ERR de pw-top, por nombre: la segunda vuelta, que la primera sale a cero."""
    s = subprocess.run(['pw-top', '-b', '-n', '2'], capture_output=True, text=True).stdout; f = {}
    for l in s.splitlines():
        c = l.split()
        if len(c) > 9 and c[1].isdigit() and c[8].isdigit(): f[f'{c[-1]} ({c[1]})'] = int(c[8])
    return f


def main():
    a = argparse.ArgumentParser(); a.add_argument('programa'); a.add_argument('fuera')
    a.add_argument('--veces', type=int, default=12); a.add_argument('--nivel', type=float, default=.03); a.add_argument('--bloque', type=int, default=128); a.add_argument('--tarjeta', default='')
    a.add_argument('--aguanta', type=float, default=0); a.add_argument('--carga', type=float, default=0); a.add_argument('--no-graba', action='store_true')
    o = a.parse_args()
    p = Programa([o.programa, '--bloque', str(o.bloque), '--salida', 'jack'] + (['--tarjeta', o.tarjeta] if o.tarjeta else []))
    l = p.listo; dice = f"{l['tarjeta'] or 'sin tarjeta'}, por {l['por']}, bloque {l['bloque']} (pedido, {o.bloque})"
    if not o.aguanta:
        time.sleep(2.5); pide = []                                   # las mismas esperas que vuelta.mjs
        for _ in range(o.veces):
            pide.append(ahora()); p.pide(f'ruido {o.nivel}'); time.sleep(1.25 + random.random() * .04)
        c = p.cuentas(); p.cierra()
        with open(o.fuera, 'w') as f: json.dump(pide, f)
        print(f"programa nuevo: {dice}, {len(pide)} peticiones, saltos {c['saltos']} ({c['muestras_perdidas']} muestras)"); return
    if o.carga: p.pide(f'carga {o.carga}')
    p.pide('nivel 0.05'); p.pide('nota 60 127'); p.pide(f'altura {HERCIOS}'); time.sleep(1); grabado = o.fuera + '.f32'; g = None
    if not o.no_graba:
        yo = f'aguanta-{os.getpid()}'
        g = subprocess.Popen(['pw-cat', '--record', '--raw', '--target', '0', '--channels', '1', '--format', 'f32', '--rate', str(HZ), '-P', f'{{ node.name={yo} node.autoconnect=false }}', grabado])
        time.sleep(1); subprocess.run(['pw-link', 'SynthiGME:salida_1', f'{yo}:input_MONO'], check=True)
    time.sleep(2); antes = faltas(); p.pide('cero'); t = time.monotonic()
    print(f'{dice}, carga {o.carga}; hilos: {p.prioridad()}', flush=True)
    time.sleep(o.aguanta); c = p.cuentas(); t = time.monotonic() - t; despues = faltas()
    print(f"en {t:.0f} s: {c['saltos']} saltos ({c['muestras_perdidas']} muestras), {c['tarde']} bloques tarde de {c['bloques']}, avisados {c['huecos_avisados']} · gasto {c['gasto_mediana']}, {c['gasto_999']} y {c['gasto_peor']} %")
    print('faltas nuevas en pw-top: ' + (', '.join(f'{k} {v - antes.get(k, 0)}' for k, v in despues.items() if v != antes.get(k, 0)) or 'ninguna') + f' (mirados {len(despues)} nodos)')
    if g:
        g.terminate(); g.wait(5); n, seg, sitios = cortes(grabado); os.remove(grabado)
        print(f'en lo grabado, {seg:.0f} s: {n} cortes {sitios or ""}')
    p.cierra()


if __name__ == '__main__': main()
