#!/usr/bin/env python3
"""Resume un perfil de Firefox sacado con medir-pip.mjs (PERFIL_FIREFOX=...).

Para cada medida (las marca medir-pip.mjs con performance.measure) dice en qué se va el tiempo:
- en el hilo principal de la página: marcadores (pintado, estilos, reflow…) y, de las muestras, las
  funciones que más aparecen en la pila (tiempo inclusivo);
- en los hilos de WebRender del proceso padre: tiempo ocupado.

Uso: leer-perfil.py perfil.json [texto-de-la-medida …]
     Sin filtros, lista las medidas. Con ellos, analiza las que contengan ese texto.
"""
import json
import sys
from collections import Counter, defaultdict


def hilos(proc):
    for t in proc.get('threads', []):
        yield t
    for c in proc.get('processes', []):
        yield from hilos(c)


def tabla(t, nombre):
    sch = t[nombre]['schema']
    return [{k: fila[i] if i < len(fila) else None for k, i in sch.items()} for fila in t[nombre]['data']]


def medidas(t):
    """UserTiming de la página: (nombre, inicio, fin)."""
    s = t['stringTable']
    out = []
    for m in tabla(t, 'markers'):
        d = m['data']
        if isinstance(d, dict) and d.get('type') == 'UserTiming' and d.get('entryType') == 'measure':
            out.append((d['name'], m['startTime'], m['endTime']))
    return out


def marcadores_en(t, ini, fin):
    """Duración de los marcadores de intervalo dentro de la ventana. Fases: 0 instante, 1
    intervalo completo, 2 inicio y 3 fin (se emparejan por nombre)."""
    s = t['stringTable']
    dur = defaultdict(float)
    cuenta = Counter()
    abiertos = defaultdict(list)
    intervalos = []
    for m in sorted(tabla(t, 'markers'), key=lambda m: (m['startTime'] if m['startTime'] is not None else m['endTime'] or 0)):
        nombre, fase = s[m['name']], m['phase']
        if fase == 1:
            intervalos.append((nombre, m['startTime'], m['endTime']))
        elif fase == 2:
            abiertos[nombre].append(m['startTime'])
        elif fase == 3 and abiertos[nombre]:
            intervalos.append((nombre, abiertos[nombre].pop(), m['endTime']))
    for nombre, a, b in intervalos:
        if a is None or b is None or b < ini or a > fin:
            continue
        dur[nombre] += min(b, fin) - max(a, ini)
        cuenta[nombre] += 1
    return dur, cuenta


def funciones_en(t, ini, fin, cuantas=40):
    """Tiempo inclusivo por función (cada muestra es ~1 ms) y por categoría de la hoja."""
    s = t['stringTable']
    pilas = t['stackTable']['data']
    marcos = t['frameTable']['data']
    fsch = t['frameTable']['schema']
    ssch = t['stackTable']['schema']
    cats = [c['name'] for c in META['categories']]
    incl = Counter()
    hoja_cat = Counter()
    muestras = 0
    for fila in t['samples']['data']:
        pila, tiempo = fila[0], fila[1]
        if pila is None or tiempo < ini or tiempo > fin:
            continue
        muestras += 1
        vistos = set()
        primero = True
        while pila is not None:
            p = pilas[pila]
            marco = marcos[p[ssch['frame']]]
            nombre = s[marco[fsch['location']]]
            if primero:
                cat = marco[fsch['category']] if fsch['category'] < len(marco) else None
                hoja_cat[cats[cat] if cat is not None and cat < len(cats) else '?'] += 1
                primero = False
            if nombre not in vistos:
                incl[nombre] += 1
                vistos.add(nombre)
            pila = p[ssch['prefix']]
    return muestras, incl.most_common(cuantas), hoja_cat


def ocupado(t, ini, fin):
    """Fracción de muestras con CPU (threadCPUDelta > 0) en la ventana."""
    sch = t['samples']['schema']
    i_t, i_cpu = sch['time'], sch.get('threadCPUDelta')
    total = activo = 0
    for fila in t['samples']['data']:
        if fila[i_t] < ini or fila[i_t] > fin:
            continue
        total += 1
        if i_cpu is not None and i_cpu < len(fila) and (fila[i_cpu] or 0) > 0:
            activo += 1
    return activo / total if total else 0.0


perfil = json.load(open(sys.argv[1]))
META = perfil['meta']
todos = list(hilos(perfil))
pagina = max((t for t in todos if t['name'] == 'GeckoMain'), key=lambda t: len(medidas(t)))
lista = medidas(pagina)
filtros = sys.argv[2:]

if not filtros:
    for n, a, b in lista:
        print(f'{b - a:7.0f} ms  {n}')
    sys.exit(0)

webrender = [t for t in todos if t.get('processType') == 'default' and t['name'] not in ('GeckoMain',)]
for n, a, b in lista:
    if not any(f in n for f in filtros):
        continue
    ms = b - a
    print(f'\n=== {n}  ({ms:.0f} ms)')
    dur, cuenta = marcadores_en(pagina, a, b)
    print('  Marcadores del hilo de la página (ms en la ventana, veces):')
    for nombre, d in sorted(dur.items(), key=lambda x: -x[1])[:14]:
        print(f'    {d:7.0f} ms {d / ms * 100:5.1f} %  ×{cuenta[nombre]:<5} {nombre}')
    muestras, top, cats = funciones_en(pagina, a, b)
    print(f'  Muestras en la página: {muestras}; por categoría de la hoja: '
          + ', '.join(f'{k} {v * 100 // max(muestras, 1)} %' for k, v in cats.most_common(6)))
    print('  Funciones (inclusivo, % de las muestras):')
    for nombre, c in top:
        print(f'    {c * 100 / max(muestras, 1):5.1f} %  {nombre[:110]}')
    print('  Hilos del proceso padre (ocupación):')
    for t in sorted(webrender, key=lambda t: -ocupado(t, a, b))[:6]:
        print(f'    {ocupado(t, a, b) * 100:5.1f} %  {t["name"]}')
