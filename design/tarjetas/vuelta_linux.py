#!/usr/bin/env python3
"""Lo que hace vuelta.ps1, en un Linux con PipeWire: graba una entrada con la hora de llegada de cada paquete, y da esa misma hora por http. No calcula nada: eso, en vuelta.py.
   vuelta_linux.py <prefijo> [--entrada hw:U192k,0] [--canales 4] [--monitor alsa_output.hw_U192k_0] [--tarjeta 0] [--reloj 9555] [--seg 200]
   pw-jack vuelta_linux.py <prefijo> --sonda 14 [--nivel 0.0005] [--bloque 128]     el suelo: el ruido por JACK, sin navegador, 14 veces
Deja dos juegos (.f32, .paq y .txt), los dos con el mismo reloj (CLOCK_MONOTONIC, en unidades de 100 ns), y vuelta.py se pasa a cada uno:
   <prefijo>    la entrada de la tarjeta, leída por ALSA y sin pasar por PipeWire, que así no cambia de director ni de bloque. Solo si nadie la tiene abierta.
                La aplicación de escritorio la abre (su micrófono): entonces, --entrada pw:alsa_input.hw_U192k_0:capture_AUX, por PipeWire, que llega más tarde: cuánto, con la sonda de las dos maneras.
   <prefijo>m   el monitor de la salida: lo que PipeWire le da a la tarjeta, sin la cola de la tarjeta.
Y en el .txt, la cola que declara el controlador mientras tanto (muestras), leída de /proc. Con `--entrada ''`, solo el monitor (el banco, sin tarjeta).
Acaba a los `--seg` segundos o al aparecer <prefijo>.fin."""
import argparse, ctypes, os, random, re, statistics, subprocess, threading, time
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer

a = argparse.ArgumentParser()
a.add_argument('prefijo'); a.add_argument('--entrada', default='hw:U192k,0'); a.add_argument('--canales', type=int, default=4); a.add_argument('--trozo', type=int, default=96)
a.add_argument('--monitor', default='alsa_output.hw_U192k_0'); a.add_argument('--tomas', default='monitor_AUX0,monitor_AUX1'); a.add_argument('--tarjeta', default='0')
a.add_argument('--reloj', type=int, default=0); a.add_argument('--seg', type=float, default=200)
a.add_argument('--sonda', type=int, default=0); a.add_argument('--nivel', type=float, default=.0005); a.add_argument('--bloque', type=int, default=0); a.add_argument('--salida', default='')
o = a.parse_args()
ahora = lambda: time.monotonic_ns() // 100
fin = threading.Event()


def graba(pre, orden, can, nombre):
    """Cada lectura de la tubería, un «paquete»: cuántas muestras y cuándo llegó."""
    g = subprocess.Popen(orden, stdout=subprocess.PIPE, stderr=open(pre + '.err', 'w'))
    def lee():
        with open(pre + '.f32', 'wb') as w, open(pre + '.paq', 'w') as q:
            resto = b''
            while b := os.read(g.stdout.fileno(), 1 << 18):
                t = ahora(); b = resto + b; k = len(b) // (4 * can); resto = b[4 * can * k:]
                if nombre == 'entrada':      # ALSA la da en enteros de 32 bits
                    import numpy as np
                    b = (np.frombuffer(b[:4 * can * k], '<i4') / 2147483648).astype('<f4').tobytes()
                w.write(b[:4 * can * k])
                if k: q.write(f'{k} 0 0 {t} 0\n')
    h = threading.Thread(target=lee, daemon=True); h.start()
    return g, h


def hora(puerto):
    class R(BaseHTTPRequestHandler):
        protocol_version = 'HTTP/1.1'; disable_nagle_algorithm = True
        def log_message(self, *_): pass
        def do_GET(self):
            t = ('<!doctype html><title>vuelta</title>' if self.path.startswith('/pagina') else str(ahora())).encode()
            self.send_response(200); self.send_header('Content-Type', 'text/html'); self.send_header('Cache-Control', 'no-store')
            self.send_header('Access-Control-Allow-Origin', '*'); self.send_header('Content-Length', str(len(t))); self.end_headers(); self.wfile.write(t)
    s = ThreadingHTTPServer(('127.0.0.1', puerto), R); s.daemon_threads = True
    threading.Thread(target=s.serve_forever, daemon=True).start()


def sonda(veces, nivel):
    """Un programa de JACK: a una hora cualquiera se pide el ruido, y sale en el bloque siguiente. Como un navegador que no tardara nada."""
    if o.bloque: os.environ['PIPEWIRE_LATENCY'] = f'{o.bloque}/48000'
    j = ctypes.CDLL('libjack.so.0'); V = ctypes.c_void_p
    j.jack_client_open.restype = j.jack_port_register.restype = j.jack_port_get_buffer.restype = V
    j.jack_port_name.restype = ctypes.c_char_p; j.jack_port_name.argtypes = [V]; j.jack_port_get_buffer.argtypes = [V, ctypes.c_uint32]
    c = V(j.jack_client_open(b'sonda-vuelta', 1, None))
    p = [j.jack_port_register(c, n, b'32 bit float mono audio', 2, 0) for n in (b'a', b'b')]
    N = 48000; ruido = (ctypes.c_float * (N + 8192))(); x = 1
    for i in range(N):
        x ^= (x << 13) & 0xFFFFFFFF; x ^= x >> 17; x ^= (x << 5) & 0xFFFFFFFF
        ruido[i] = nivel if x & 1 else -nivel
    est = {'k': None, 'n': 0, 'sale': []}
    def proceso(n, _):
        est['n'] = n; k = est['k']
        if k == 0: est['sale'].append(ahora())
        for q in p:
            b = j.jack_port_get_buffer(q, n)
            if k is None: ctypes.memset(b, 0, 4 * n)
            else: ctypes.memmove(b, ctypes.addressof(ruido) + 4 * k, 4 * n)
        if k is not None: est['k'] = k + n if k + n < N else None
        return 0
    f = ctypes.CFUNCTYPE(ctypes.c_int, ctypes.c_uint32, V)(proceso)
    j.jack_set_process_callback(c, f, None); j.jack_activate(c)
    for q, t in zip(p, (o.salida or 'alsa_output.usb-BEHRINGER_UMC404HD_192k-00.HiFi__Line1__sink:playback_FL,alsa_output.usb-BEHRINGER_UMC404HD_192k-00.HiFi__Line1__sink:playback_FR').split(',')):
        subprocess.run(['pw-link', j.jack_port_name(q).decode(), t])
    time.sleep(1.5); pide = []
    for _ in range(veces):
        pide.append(ahora()); est['k'] = 0; time.sleep(1.25 + random.random() * .04)
    time.sleep(.5); j.jack_deactivate(c); j.jack_client_close(c)
    espera = [(s - q) / 1e4 for s, q in zip(est['sale'], pide)]
    return pide, f"sonda por JACK, bloque {est['n']}, nivel {nivel}: espera al bloque {statistics.mean(espera):.1f} ms de media"


def por_pipewire(pre, tomas, nombre):
    n = len(tomas); yo = f'vuelta-{nombre}-{os.getpid()}'
    juegos.append((pre, nombre, n, graba(pre, ['pw-cat', '--record', '--raw', '--target', '0', '--channels', str(n), '--channel-map', ','.join(f'AUX{i}' for i in range(n)),
                  '--format', 'f32', '--rate', '48000', '-P', f'{{ node.name={yo} node.autoconnect=false }}', '-'], n, 'pipewire')))
    time.sleep(.8)
    for i, t in enumerate(tomas): subprocess.run(['pw-link', t, f'{yo}:input_AUX{i}'])


juegos, cola = [], []
if o.entrada.startswith('pw:'): por_pipewire(o.prefijo, [f'{o.entrada[3:]}{i}' for i in range(o.canales)], 'entrada')
elif o.entrada:
    juegos.append((o.prefijo, 'entrada', o.canales, graba(o.prefijo, ['arecord', '-q', '-D', o.entrada, '-t', 'raw', '-f', 'S32_LE', '-r', '48000', '-c', str(o.canales), f'--period-size={o.trozo}', '--buffer-size=9600'], o.canales, 'entrada')))
por_pipewire(o.prefijo + 'm', [f'{o.monitor}:{t}' for t in o.tomas.split(',')], 'monitor')
if o.reloj: hora(o.reloj)
txt = []


def mira():
    while not fin.wait(.0471):
        try: cola.append(int(re.search(r'delay\s*:\s*(-?\d+)', open(f'/proc/asound/card{o.tarjeta}/pcm0p/sub0/status').read()).group(1)))
        except Exception: pass


threading.Thread(target=mira, daemon=True).start()
print('listo', flush=True)
if o.sonda:
    time.sleep(1); pide, dice = sonda(o.sonda, o.nivel); txt = [dice] + [f'pide {t}' for t in pide]
else:
    t0 = time.time()
    while time.time() - t0 < o.seg and not os.path.exists(o.prefijo + '.fin'): time.sleep(.05)
fin.set(); time.sleep(.5)
for _, _, _, (g, h) in juegos: g.terminate(); h.join(2)
if os.path.exists(o.prefijo + '.fin'): os.remove(o.prefijo + '.fin')
d = sorted(cola)
for pre, nombre, can, _ in juegos:
    with open(pre + '.txt', 'w') as f:
        f.write(f"entrada {nombre}: {can} can\n")
        if d and nombre == 'entrada': f.write(f"cola declarada por el controlador: de {d[len(d) // 50]} a {d[-1 - len(d) // 50]}, mediana {d[len(d) // 2]} muestras\n")
        f.write('\n'.join(txt) + '\n')
