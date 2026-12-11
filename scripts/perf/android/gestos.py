#!/usr/bin/env python3
"""Gestos táctiles para la herramienta `uinput` de Android (JSON por líneas).

Registra una pantalla táctil virtual con las medidas de la real y genera pellizcos, arrastres y
dobles toques a 125 Hz, con su ritmo real. Sirve igual para cualquier navegador, porque el gesto
entra por el sistema y no por las herramientas de depuración de cada uno.

Coordenadas en píxeles de pantalla tal como se ve (apaisado, ROTATION_90). Medidas de la pantalla
en ANCHO y ALTO (por defecto, 2960x1848, la Galaxy Tab S10 Ultra con la que se midió).
Ver README.md."""
import json, os, sys
W = int(os.environ.get('ANCHO', 2960))
H = int(os.environ.get('ALTO', 1848))
DT = 8          # ms entre muestras del dedo
PREVIA = 1000   # ms tras registrar el aparato
MAPA = os.environ.get('MAPA', 'a')
def crudo(sx, sy):
    if MAPA == 'a': return int(H - 1 - sy), int(sx)
    return int(sy), int(W - 1 - sx)
REG = {"id": 1, "command": "register", "name": "dedos-virtuales", "vid": 0x18d1, "pid": 0x4f00, "bus": "usb",
  "configuration": [
    {"type": "UI_SET_EVBIT", "data": ["EV_KEY", "EV_ABS"]},
    {"type": "UI_SET_KEYBIT", "data": ["BTN_TOUCH", "BTN_TOOL_FINGER"]},
    {"type": "UI_SET_ABSBIT", "data": ["ABS_MT_SLOT", "ABS_MT_TRACKING_ID", "ABS_MT_POSITION_X", "ABS_MT_POSITION_Y", "ABS_MT_TOUCH_MAJOR"]},
    {"type": "UI_SET_PROPBIT", "data": ["INPUT_PROP_DIRECT"]}],
  "abs_info": [
    {"code": "ABS_MT_SLOT", "info": {"value": 0, "minimum": 0, "maximum": 9, "fuzz": 0, "flat": 0, "resolution": 0}},
    {"code": "ABS_MT_TRACKING_ID", "info": {"value": 0, "minimum": 0, "maximum": 65535, "fuzz": 0, "flat": 0, "resolution": 0}},
    {"code": "ABS_MT_POSITION_X", "info": {"value": 0, "minimum": 0, "maximum": H - 1, "fuzz": 0, "flat": 0, "resolution": 0}},
    {"code": "ABS_MT_POSITION_Y", "info": {"value": 0, "minimum": 0, "maximum": W - 1, "fuzz": 0, "flat": 0, "resolution": 0}},
    {"code": "ABS_MT_TOUCH_MAJOR", "info": {"value": 0, "minimum": 0, "maximum": 255, "fuzz": 0, "flat": 0, "resolution": 0}}]}
tid = [10]
def frame(dedos, prev):
    e = []
    for i, p in enumerate(dedos):
        e += ["EV_ABS", "ABS_MT_SLOT", i]
        if p is None:
            e += ["EV_ABS", "ABS_MT_TRACKING_ID", -1]
        else:
            if i >= prev:
                tid[0] += 1; e += ["EV_ABS", "ABS_MT_TRACKING_ID", tid[0]]
            x, y = crudo(*p)
            e += ["EV_ABS", "ABS_MT_POSITION_X", x, "EV_ABS", "ABS_MT_POSITION_Y", y, "EV_ABS", "ABS_MT_TOUCH_MAJOR", 8]
    n = sum(p is not None for p in dedos)
    if prev == 0 and n: e += ["EV_KEY", "BTN_TOUCH", 1, "EV_KEY", "BTN_TOOL_FINGER", 1]
    if n == 0: e += ["EV_KEY", "BTN_TOUCH", 0, "EV_KEY", "BTN_TOOL_FINGER", 0]
    e += ["EV_SYN", "SYN_REPORT", 0]
    return [{"id": 1, "command": "inject", "events": e}, {"id": 1, "command": "delay", "duration": DT}]
def tramo(trayectorias, ms):
    """trayectorias: funciones t∈[0,1] -> (x,y), una por dedo."""
    n = ms // DT; out = []; prev = 0
    for k in range(n + 1):
        t = k / n
        out += frame([f(t) for f in trayectorias], prev); prev = len(trayectorias)
    out += frame([None] * len(trayectorias), prev)
    return out
def pinza(cx, cy, d0, d1, ms):
    d = lambda t: d0 + (d1 - d0) * t
    return tramo([lambda t: (cx - d(t) / 2, cy), lambda t: (cx + d(t) / 2, cy)], ms)
def arrastre(x0, y0, x1, y1, ms):
    return tramo([lambda t: (x0 + (x1 - x0) * t, y0 + (y1 - y0) * t)], ms)
def escribe(nombre, pasos):
    with open(nombre, 'w') as f:
        for c in [REG, {"id": 1, "command": "delay", "duration": PREVIA}] + pasos + [{"id": 1, "command": "delay", "duration": 300}]:
            f.write(json.dumps(c) + "\n")
def doble_toque(x, y):
    out = []
    for _ in range(2):
        out += frame([(x, y)], 0) + [{"id": 1, "command": "delay", "duration": 60}] + frame([None], 1)
        out += [{"id": 1, "command": "delay", "duration": 90}]
    return out
def cli(args):
    """python3 uin.py fichero.jsonl <orden> <números…>"""
    f, orden, nums = args[0], args[1], [int(a) for a in args[2:]]
    pasos = {'doble': doble_toque, 'pinza': pinza, 'arrastre': arrastre}[orden](*nums)
    escribe(f, pasos)

if __name__ == '__main__':
    if len(sys.argv) < 3:
        sys.exit('uso: gestos.py <fichero.jsonl> doble|pinza|arrastre <números…>')
    cli(sys.argv[1:])
