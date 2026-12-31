#!/usr/bin/env python3
"""Ajusta una toma de filmar.mjs: imagen.mp4 y sonido.wav, que empiezan en el mismo instante, y toma.json.

    python3 design/felicitacion/ajustar.py <carpeta>

Los dos destellos blancos dicen en qué segundo del vídeo cae cada instante del reloj de la página; las parejas de relojes, en qué muestra del
sonido. `cero`: el segundo del fichero en que cae el 0 de segundos(); `marcas`: [negra, segundo del fichero] de lo que se ha tocado."""
import bisect, json, subprocess, sys
import numpy as np
from pathlib import Path

d = Path(sys.argv[1]); r = json.loads((d / 'bruto.json').read_text())
raw = subprocess.run(['ffmpeg', '-v', 'error', '-i', d / 'bruto.mkv', '-vf', 'scale=32:18,format=gray', '-f', 'rawvideo', '-'], capture_output=True, check=True).stdout
g = np.frombuffer(raw, np.uint8).reshape(-1, 576).astype(int)
blanco = np.flatnonzero(g.min(axis=1) > 240)
grupos = np.split(blanco, np.flatnonzero(np.diff(blanco) > 1) + 1)
if len(grupos) != 2: sys.exit(f'se esperaban 2 destellos y hay {len(grupos)}')
v0, v1 = (x[0] / 60 for x in grupos)
m0, m1 = (m / 1000 for m in r['marcas'])
ritmo = (v1 - v0) / (m1 - m0)
en_video = lambda p: v0 + (p - m0) * ritmo
rel = np.array(r['relojes']); dif = rel[:, 1] - rel[:, 0] / 1000 - r['de'] / r['sr']
k = max(1, len(dif) // 10); ini, med, fin = (float(np.median(x)) for x in (dif[:k], dif[len(dif) // 2 - k // 2:len(dif) // 2 + k // 2 + 1], dif[-k:]))
cam = r['camino']; i = bisect.bisect([c[1] for c in cam], 0); a, b = cam[i - 1], cam[i]
cero = (a[0] + (b[0] - a[0]) * (0 - a[1]) / (b[1] - a[1])) / 1000
desde, hasta = cero - 0.5, m1 - 0.05
vd = round(en_video(desde) * 60) / 60; desde = m0 + (vd - v0) / ritmo; dura = hasta - desde
if 'solo-sonido' not in sys.argv: subprocess.run(['ffmpeg', '-y', '-v', 'error', '-ss', f'{vd - 0.004:.4f}', '-i', d / 'bruto.mkv', '-t', f'{dura:.3f}', '-r', '60', '-c:v', 'libx264', '-preset', 'fast', '-crf', '14', '-pix_fmt', 'yuv420p',
                '-colorspace', 'bt709', '-color_primaries', 'bt709', '-color_trc', 'bt709', '-movflags', '+faststart', d / 'imagen.mp4'], check=True)
# Los dos relojes se separan unas centésimas de aquí al final: el sonido se estira esa pizca (menos de dos centésimas de semitono) y casa entero
estira = dura * ritmo / (dura + (fin - ini) * dura / (m1 - m0))
subprocess.run(['ffmpeg', '-y', '-v', 'error', '-f', 'f32le', '-ar', f"{r['sr']}", '-ac', '2', '-ss', f'{desde + ini:.5f}', '-i', d / 'bruto.f32', '-af', f"aresample={round(r['sr'] * estira)},asetrate={r['sr']}", '-t', f'{dura:.3f}', '-c:a', 'pcm_f32le', d / 'sonido.wav'], check=True)
h = np.diff(r['cuadros']); iguales = int((np.abs(np.diff(g, axis=0)).sum(axis=1) == 0).sum())
s = {'cero': round((cero - desde) * ritmo, 4), 'dura': round(dura, 3), 'marcas': [[x[0], round((x[1] / 1000 - desde) * ritmo, 3)] for x in r['hechos']],
     'medido': {'fotogramas': len(r['cuadros']), 'perdidos': int(sum(max(0, round(x / 16.667) - 1) for x in h)), 'sonido_contra_la_pagina_ms': {'medio': round((med - ini) * 1000, 1), 'final': round((fin - ini) * 1000, 1)}, 'estirado': round(estira, 6),
                'video_contra_la_pagina_ms': round((ritmo - 1) * dura * 1000, 1), 'capturas_iguales_a_la_anterior': iguales}}
if r.get('zonas'):     # la cámara quieta: cuándo entra cada plano (o empieza su viaje) y qué parte del instrumento se ve; con esto funde y orienta montar.py
    s['planos'] = [{'t': round((t / 1000 - desde) * ritmo, 3), 'viaje': r['viajes'][k], 'zona': r['zonas'][k]} for k, t in r['cambios']]
(d / 'toma.json').write_text(json.dumps(s))
print(json.dumps({k: v for k, v in s.items() if k not in ('marcas', 'planos')}))
