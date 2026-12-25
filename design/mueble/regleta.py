"""Las cuatro placas de la regleta de conectores: los paneles A, B, C y D de la web.

Cada una es un dibujo de 760 × 176 px (un panel = 760 de ancho), «como los
planos»: de frente, con todo a escuadra, sobre lo medido en las fotos de
module_research/mueble/fotos/ (04 a 18). Lo que se ve en cada foto y las
medidas, en design/regleta/DISENO.md, «El dibujo».

    A  regleta_a.svg   PAN OUTPUTS e INDIVIDUAL CHANNEL OUTPUTS   (bajo el 1)
    B  regleta_b.svg   EXTERNAL TREATMENT DEVICES                 (bajo el 2)
    C  regleta_c.svg   INPUT AMPLIFIERS y MIC AMP                 (bajo el 3)
    D  regleta_d.svg   OPTION, CONTROL PATCHBOARD, DOUBLE KEYBOARD,
                       PANEL LIGHTS y MAINS                       (bajo el 4)

La llave, la palanca y la clavija, que se mueven, se ponen o se quitan, van sueltas
(regleta_llave.svg, regleta_palanca.svg y regleta_clavija.svg) y la web las pone
encima: su sitio lo dicen PIEZAS_VIVAS y ENCHUFES, que el generador escribe en
src/assets/js/utils/regletaMedidas.js.

Los usa generar_mueble.py; no se ejecuta solo.
"""

import math
import random

from piezas_svg import MG_BOLD, f, trazos

ANCHO, ALTO = 760, 176
PLACA = '#e8e4e0'   # la de los paneles
TINTA = '#222222'
PIE = 162           # donde acaban todos los recuadros
LINEA = 1.2

# ─── Lo que se mueve o se toca del panel D: x, y, ancho, alto (px de la placa) ───
PIEZAS_VIVAS = {
    'llave': (581, 103, 40, 40),      # la cerradura, con su llave
    'palanca': (533, 105, 24, 34),    # PANEL LIGHTS
    'caja': (384, 71, 62, 88),        # la caja del teclado doble
}

# ─── Los enchufes de A, B y C: su celda entera, que es lo que se toca (hasta el borde de abajo, donde cuelga la
#     etiqueta), y el centro del agujero, donde entra la clavija. Los pinta cada placa en el mismo sitio.
def _celdas(x0, paso, nombres, dy=0.0):
    """`dy`: lo que baja el agujero en los XLR hembra."""
    return {n: {'x': round(x0 + paso * i, 2), 'y': 78, 'ancho': round(paso, 2), 'alto': ALTO - 78,
                'cx': round(x0 + paso * (i + 0.5), 2), 'cy': PIE - 35 + dy}
            for i, n in enumerate(nombres)}


def _numerados(nombre, n):
    return [f'{nombre}-{i}' for i in range(1, n + 1)]


ENCHUFES = {
    'panel-a': _celdas(16, 59, _numerados('pan', 4)) | _celdas(272, 59, _numerados('out', 8)),
    'panel-b': _celdas(152, 57, _numerados('send', 4)) | _celdas(380, 57, _numerados('return', 4), 1.5),
    'panel-c': _celdas(85, 59, _numerados('in', 8) + _numerados('mic', 2), 1.5),
}

DEFS = [
    '<linearGradient id="rp" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#23252a"/>'
    '<stop offset="1" stop-color="#17181c"/></linearGradient>',
    '<radialGradient id="rh" cx="0.5" cy="0.35" r="0.65"><stop offset="0" stop-color="#050506"/>'
    '<stop offset="0.8" stop-color="#101114"/><stop offset="1" stop-color="#2b2d33"/></radialGradient>',
    '<linearGradient id="rplata" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#f4f4f2"/>'
    '<stop offset="0.45" stop-color="#a9a9a7"/><stop offset="1" stop-color="#6c6c6b"/></linearGradient>',
    '<linearGradient id="rgris" x1="0" y1="0" x2="1" y2="0"><stop offset="0" stop-color="#7d8082"/>'
    '<stop offset="0.25" stop-color="#a3a6a7"/><stop offset="0.8" stop-color="#8d9092"/>'
    '<stop offset="1" stop-color="#6d7072"/></linearGradient>',
    '<linearGradient id="rlaton" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#e6cf8e"/>'
    '<stop offset="0.5" stop-color="#b8953f"/><stop offset="1" stop-color="#7c5f22"/></linearGradient>',
    '<linearGradient id="rcable" x1="0" y1="0" x2="1" y2="0"><stop offset="0" stop-color="#5f6264"/>'
    '<stop offset="0.35" stop-color="#a7aaab"/><stop offset="1" stop-color="#55585a"/></linearGradient>',
    '<linearGradient id="rcinta" x1="0" y1="0" x2="1" y2="0"><stop offset="0" stop-color="#d9cfae"/>'
    '<stop offset="0.5" stop-color="#ece4c8"/><stop offset="1" stop-color="#d3c8a5"/></linearGradient>',
    '<linearGradient id="rluz" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#ffffff" stop-opacity="0.14"/>'
    '<stop offset="0.3" stop-color="#ffffff" stop-opacity="0"/><stop offset="1" stop-color="#000000" stop-opacity="0.05"/></linearGradient>',
]

# «KEYBOARD B», la tira escrita a máquina: contornos de Nimbus Mono PS (como la
# de una máquina de escribir), cuerpo 10, en una línea que empieza en 0,0
KEYBOARD_B = ('M1.71 -2.2 2.48 -2.87C3.4 -2.57 3.82 -1.99 4.55 0H5.45C5.67 0 5.78 -0.09 5.78 -0.26C5.78 -0.42 5.67 -0.51 5.45 -0.51H4.93C4.21 -2.34 3.83 -2.85 2.91 -3.25L5.05 -5.12H5.19C5.41 -5.12 5.52 -5.21 5.52 -5.38C5.52 -5.55 5.41 -5.63 5.19 -5.63H4C3.78 -5.63 3.67 -5.55 3.67 -5.38C3.67 -5.21 3.78 -5.12 4 -5.12H4.32L1.71 -2.84V-5.12H2.4C2.61 -5.12 2.73 -5.21 2.73 -5.38C2.73 -5.55 2.62 -5.63 2.4 -5.63H0.7C0.49 -5.63 0.38 -5.55 0.38 -5.38C0.38 -5.21 0.49 -5.12 0.7 -5.12H1.19V-0.51H0.7C0.49 -0.51 0.38 -0.42 0.38 -0.26C0.38 -0.09 0.49 0 0.7 0H2.4C2.61 0 2.73 -0.09 2.73 -0.26C2.73 -0.42 2.62 -0.51 2.4 -0.51H1.71ZM7.71 -2.66H9.05V-2.27C9.05 -2.07 9.14 -1.96 9.31 -1.96C9.48 -1.96 9.57 -2.06 9.57 -2.27V-3.56C9.57 -3.77 9.48 -3.88 9.31 -3.88C9.14 -3.88 9.05 -3.77 9.05 -3.56V-3.17H7.71V-5.12H10.53V-4.21C10.53 -4 10.62 -3.89 10.79 -3.89C10.96 -3.89 11.05 -4 11.05 -4.21V-5.63H6.7C6.49 -5.63 6.38 -5.55 6.38 -5.38C6.38 -5.21 6.49 -5.12 6.7 -5.12H7.19V-0.51H6.7C6.49 -0.51 6.38 -0.42 6.38 -0.26C6.38 -0.09 6.49 0 6.7 0H11.26V-1.62C11.26 -1.83 11.17 -1.94 11 -1.94C10.83 -1.94 10.74 -1.83 10.74 -1.62V-0.51H7.71ZM15.28 -2.53 17.02 -5.12H17.23C17.42 -5.12 17.55 -5.22 17.55 -5.38C17.55 -5.54 17.43 -5.63 17.23 -5.63H16.12C15.9 -5.63 15.79 -5.55 15.79 -5.38C15.79 -5.21 15.91 -5.12 16.12 -5.12H16.43L15.03 -3.04L13.61 -5.12H13.89C14.1 -5.12 14.22 -5.21 14.22 -5.38C14.22 -5.55 14.11 -5.63 13.89 -5.63H12.78C12.57 -5.63 12.46 -5.55 12.46 -5.38C12.46 -5.21 12.57 -5.12 12.78 -5.12H12.99L14.76 -2.53V-0.51H13.76C13.55 -0.51 13.44 -0.42 13.44 -0.26C13.44 -0.09 13.55 0 13.76 0H16.28C16.49 0 16.6 -0.09 16.6 -0.26C16.6 -0.42 16.49 -0.51 16.28 -0.51H15.28ZM19.19 -0.51H18.7C18.49 -0.51 18.38 -0.42 18.38 -0.26C18.38 -0.09 18.49 0 18.7 0H21.77C22.71 0 23.47 -0.7 23.47 -1.56C23.47 -2.2 23.06 -2.69 22.28 -2.98C22.8 -3.29 23.05 -3.66 23.05 -4.15C23.05 -4.99 22.29 -5.63 21.29 -5.63H18.7C18.49 -5.63 18.38 -5.55 18.38 -5.38C18.38 -5.21 18.49 -5.12 18.7 -5.12H19.19ZM19.71 -3.17V-5.12H21.3C21.99 -5.12 22.53 -4.7 22.53 -4.16C22.53 -3.58 21.95 -3.17 21.13 -3.17ZM19.71 -0.51V-2.66H21.15C21.75 -2.66 22.07 -2.6 22.38 -2.42C22.74 -2.21 22.95 -1.89 22.95 -1.55C22.95 -0.97 22.42 -0.51 21.74 -0.51ZM27.04 -5.75C25.58 -5.75 24.46 -4.46 24.46 -2.79C24.46 -1.14 25.59 0.16 27 0.16C28.43 0.16 29.55 -1.14 29.55 -2.8C29.55 -4.43 28.43 -5.75 27.04 -5.75ZM26.98 -5.24C28.12 -5.24 29.03 -4.16 29.03 -2.79C29.03 -1.45 28.12 -0.35 27 -0.35C25.89 -0.35 24.98 -1.45 24.98 -2.8C24.98 -4.13 25.89 -5.24 26.98 -5.24ZM34.25 -1.84 34.76 -0.51H34.08C33.87 -0.51 33.76 -0.42 33.76 -0.26C33.76 -0.09 33.87 0 34.08 0H35.64C35.85 0 35.97 -0.09 35.97 -0.26C35.97 -0.42 35.86 -0.51 35.64 -0.51H35.31L33.34 -5.63H31.27C31.05 -5.63 30.94 -5.55 30.94 -5.38C30.94 -5.21 31.06 -5.12 31.27 -5.12H32.38L30.64 -0.51H30.36C30.15 -0.51 30.04 -0.42 30.04 -0.26C30.04 -0.09 30.16 0 30.36 0H31.87C32.08 0 32.2 -0.09 32.2 -0.26C32.2 -0.42 32.09 -0.51 31.87 -0.51H31.16L31.66 -1.84ZM34.05 -2.35H31.86L32.9 -5.12H32.98ZM37.71 -2.46H38.97C39.72 -2.11 40.14 -1.6 41.03 0H41.62C41.83 0 41.95 -0.09 41.95 -0.26C41.95 -0.42 41.84 -0.51 41.62 -0.51H41.35C40.58 -1.81 40.28 -2.21 39.71 -2.61C40.57 -2.9 41.04 -3.41 41.04 -4.05C41.04 -4.9 40.19 -5.63 39.19 -5.63H36.7C36.49 -5.63 36.38 -5.55 36.38 -5.38C36.38 -5.21 36.49 -5.12 36.7 -5.12H37.19V-0.51H36.7C36.49 -0.51 36.38 -0.42 36.38 -0.26C36.38 -0.09 36.49 0 36.7 0H38.4C38.61 0 38.73 -0.09 38.73 -0.26C38.73 -0.42 38.62 -0.51 38.4 -0.51H37.71ZM37.71 -2.97V-5.12H39.18C39.88 -5.12 40.52 -4.61 40.52 -4.05C40.52 -3.46 39.74 -2.97 38.8 -2.97ZM42.99 -0.51H42.7C42.49 -0.51 42.38 -0.42 42.38 -0.26C42.38 -0.09 42.49 0 42.7 0H44.91C46.21 0.01 47.25 -1.11 47.26 -2.54V-3.09C47.25 -4.52 46.21 -5.64 44.91 -5.63H42.7C42.49 -5.63 42.38 -5.55 42.38 -5.38C42.38 -5.21 42.49 -5.12 42.7 -5.12H42.99ZM43.51 -0.51V-5.12H44.89C45.84 -5.19 46.69 -4.29 46.74 -3.18V-2.46C46.72 -1.42 45.86 -0.49 44.95 -0.51ZM55.19 -0.51H54.7C54.49 -0.51 54.38 -0.42 54.38 -0.26C54.38 -0.09 54.49 0 54.7 0H57.77C58.71 0 59.47 -0.7 59.47 -1.56C59.47 -2.2 59.06 -2.69 58.28 -2.98C58.8 -3.29 59.05 -3.66 59.05 -4.15C59.05 -4.99 58.29 -5.63 57.29 -5.63H54.7C54.49 -5.63 54.38 -5.55 54.38 -5.38C54.38 -5.21 54.49 -5.12 54.7 -5.12H55.19ZM55.71 -3.17V-5.12H57.3C57.99 -5.12 58.53 -4.7 58.53 -4.16C58.53 -3.58 57.95 -3.17 57.13 -3.17ZM55.71 -0.51V-2.66H57.15C57.75 -2.66 58.07 -2.6 58.38 -2.42C58.74 -2.21 58.95 -1.89 58.95 -1.55C58.95 -0.97 58.42 -0.51 57.74 -0.51Z')
ANCHO_KEYBOARD_B = 60


def caja(x, y, w, h, relleno, rx=0.0, borde=None, grueso=0.6, extra=''):
    r = f' rx="{f(rx)}"' if rx else ''
    b = f' stroke="{borde}" stroke-width="{f(grueso)}"' if borde else ''
    return f'<rect x="{f(x)}" y="{f(y)}" width="{f(w)}" height="{f(h)}"{r} fill="{relleno}"{b}{extra}/>'


def raya(x1, y1, x2, y2, grueso=LINEA, color=TINTA):
    return f'<line x1="{f(x1)}" y1="{f(y1)}" x2="{f(x2)}" y2="{f(y2)}" stroke="{color}" stroke-width="{f(grueso)}"/>'


def marco(x, y, w, h):
    return caja(x, y, w, h, 'none', borde=TINTA, grueso=LINEA)


def rotulo(s, base, alto, cx, **k):
    return trazos(s, base, alto, MG_BOLD, cx=cx, relleno=TINTA, **k)


def sombra(x, y, w, h, rx=2.0, cuanto=1.6):
    return caja(x + cuanto * 0.6, y + cuanto, w, h, '#000000', rx, extra=' fill-opacity="0.32"')


def tornillo_negro(cx, cy, r=2.7, giro=45):
    """Tornillo de estrella, oscuro, como los de los enchufes."""
    c = r * 0.62
    cruz = ''.join(
        f'<line x1="{f(cx - c * math.cos(math.radians(a)))}" y1="{f(cy - c * math.sin(math.radians(a)))}" '
        f'x2="{f(cx + c * math.cos(math.radians(a)))}" y2="{f(cy + c * math.sin(math.radians(a)))}" stroke="#0b0b0c" stroke-width="0.9"/>'
        for a in (giro, giro + 90))
    return (f'<circle cx="{f(cx)}" cy="{f(cy)}" r="{f(r)}" fill="#4a4a4b" stroke="#0b0b0c" stroke-width="0.7"/>{cruz}')


def tornillo_plata(cx, cy, r=3.0, giro=30):
    c = r * 0.72
    dx, dy = c * math.cos(math.radians(giro)), c * math.sin(math.radians(giro))
    return (f'<circle cx="{f(cx + 0.5)}" cy="{f(cy + 0.9)}" r="{f(r)}" fill="#000000" fill-opacity="0.3"/>'
            f'<circle cx="{f(cx)}" cy="{f(cy)}" r="{f(r)}" fill="url(#rplata)" stroke="#5d5d5c" stroke-width="0.5"/>'
            f'<line x1="{f(cx - dx)}" y1="{f(cy - dy)}" x2="{f(cx + dx)}" y2="{f(cy + dy)}" stroke="#3b3b3a" stroke-width="0.9"/>')


# ─── Enchufes ─────────────────────────────────────────────────────────────

MACHO = (37, 60)
HEMBRA = (47, 60)


def macho(cx, y):
    """Base XLR macho (las salidas): estrecha, con los tornillos en el eje y tres patillas."""
    w, h = MACHO
    x, cy = cx - w / 2, y + h / 2
    s = [sombra(x, y, w, h), caja(x, y, w, h, 'url(#rp)', 2.2, '#0a0a0c'),
         raya(x + 2, y + 0.9, x + w - 2, y + 0.9, 0.7, '#4c4f57'),
         tornillo_negro(cx, y + 7.2), tornillo_negro(cx, y + h - 7.2, giro=20),
         f'<circle cx="{f(cx)}" cy="{f(cy)}" r="14" fill="url(#rh)" stroke="#33363d" stroke-width="0.9"/>',
         caja(cx - 4.2, cy - 11.4, 8.4, 1.8, '#b9bbbd', 0.6)]
    for dx, dy in ((-5, 0.4), (5, 0.4), (0, 5.6)):
        s.append(f'<circle cx="{f(cx + dx)}" cy="{f(cy + dy)}" r="1.9" fill="#d7d2c2" stroke="#4d4a42" stroke-width="0.5"/>')
        s.append(f'<circle cx="{f(cx + dx - 0.5)}" cy="{f(cy + dy - 0.6)}" r="0.7" fill="#ffffff"/>')
    return s


def hembra(cx, y, agujeros=3):
    """Base XLR hembra (las entradas): más ancha, con la pestaña arriba y los
    tornillos en esquinas opuestas; tres agujeros, o cinco en las de micrófono."""
    w, h = HEMBRA
    x, cy = cx - w / 2, y + h / 2 + 1.5
    s = [sombra(x, y, w, h), caja(x, y, w, h, 'url(#rp)', 2.2, '#0a0a0c'),
         raya(x + 2, y + 0.9, x + w - 2, y + 0.9, 0.7, '#4c4f57'),
         tornillo_negro(x + 7, y + 7.6, giro=0), tornillo_negro(x + w - 7, y + h - 7.6, giro=35),
         f'<circle cx="{f(cx)}" cy="{f(cy)}" r="18.5" fill="#0c0d0f" stroke="#33363d" stroke-width="0.9"/>',
         f'<circle cx="{f(cx)}" cy="{f(cy)}" r="14.2" fill="#1f2125" stroke="#060607" stroke-width="1.4"/>',
         # La pestaña que suelta la clavija
         caja(cx - 6.6, y + 4.6, 13.2, 5.6, 'url(#rplata)', 1, '#4f4f4e', 0.5),
         raya(cx - 5, y + 8.6, cx + 5, y + 8.6, 0.6, '#5f5f5e')]
    sitios = (((-5.6, -2.2), (5.6, -2.2), (0, 5.6)) if agujeros == 3
              else ((-8.2, -2.6), (8.2, -2.6), (-5.6, 5), (5.6, 5), (0, 8.4)))
    r = 2.7 if agujeros == 3 else 2.1
    for dx, dy in sitios:
        s.append(f'<circle cx="{f(cx + dx)}" cy="{f(cy + dy)}" r="{f(r)}" fill="#020202" stroke="#3d4048" stroke-width="0.6"/>')
    return s


def fila(x0, x1, y, textos, pieza, rayitas=True, alto=4.4):
    """Una fila de enchufes en celdas iguales, con su número encima y las rayitas entre celdas."""
    paso = (x1 - x0) / len(textos)
    s = []
    for i, t in enumerate(textos):
        cx = x0 + paso * (i + 0.5)
        if t:
            s.append(rotulo(t, y + 9.4, alto, cx))
        if i and rayitas:
            s.append(raya(x0 + paso * i, y, x0 + paso * i, y + 12.5, 0.9))
        s += pieza(cx, PIE - 5 - 60)
    return s


# ─── Las placas ───────────────────────────────────────────────────────────

def placa(cuerpo):
    """La chapa crema, con su canto de luz arriba."""
    return [caja(0, 0, ANCHO, ALTO, PLACA), caja(0, 0, ANCHO, ALTO, 'url(#rluz)'), *cuerpo]


ARRIBA, TITULO = 67, 11   # el recuadro de los enchufes y su franja de título


def placa_a():
    y, yt = ARRIBA, ARRIBA + TITULO
    s = []
    # PAN OUTPUTS: dos mitades (canales 1-4 y 5-8), cada una con su izquierda y su derecha
    x, w = 16, 236
    s += [marco(x, y, w, PIE - y), raya(x, yt, x + w, yt), rotulo('PAN OUTPUTS', yt - 2.7, 5.8, x + w / 2, ancho=88),
          raya(x + w / 2, yt, x + w / 2, PIE)]
    for k, canales in enumerate(('CHANNELS 1-4', 'CHANNELS 5-8')):
        x0 = x + k * w / 2
        s.append(rotulo(canales, yt + 6.4, 4.4, x0 + w / 4))
        for j, lado in enumerate(('LEFT', 'RIGHT')):
            cx = x0 + w / 8 * (1 + 2 * j)
            s.append(rotulo(lado, yt + 12.2, 3.1, cx))
            s += macho(cx, PIE - 65)
        s.append(raya(x0 + w / 4, yt + 8.6, x0 + w / 4, yt + 13.6, 0.9))
    x, w = 272, 472
    s += [marco(x, y, w, PIE - y), raya(x, yt, x + w, yt),
          rotulo('INDIVIDUAL CHANNEL OUTPUTS', yt - 2.7, 5.8, x + w / 2, ancho=198)]
    s += fila(x, x + w, yt, [str(i) for i in range(1, 9)], macho)
    return placa(s)


def placa_b():
    y, yt = ARRIBA, ARRIBA + TITULO
    x, w = 152, 456
    s = [marco(x, y, w, PIE - y), raya(x, yt, x + w, yt),
         rotulo('EXTERNAL TREATMENT DEVICES', yt - 2.7, 5.8, x + w / 2), raya(x + w / 2, yt, x + w / 2, PIE)]
    for k, (titulo, pieza) in enumerate((('SEND TO DEVICE', macho), ('RETURN FROM DEVICE', hembra))):
        x0 = x + k * w / 2
        paso = w / 8
        s.append(rotulo(titulo, yt + 6.4, 4.4, x0 + w / 4))
        for i in range(4):
            cx = x0 + paso * (i + 0.5)
            s.append(rotulo(str(i + 1), yt + 12.6, 4, cx))
            if i:
                # La del medio cae bajo el rótulo: más corta
                s.append(raya(x0 + paso * i, yt + (8.6 if i == 2 else 5.5), x0 + paso * i, yt + 13.6, 0.9))
            s += pieza(cx, PIE - 65)
    return placa(s)


def placa_c():
    y, yt = ARRIBA, ARRIBA + TITULO
    x, w = 85, 590
    paso = w / 10
    xm = x + paso * 8
    s = [marco(x, y, w, PIE - y), raya(x, yt, xm, yt),
         rotulo('INPUT AMPLIFIERS', yt - 2.7, 5.8, x + paso * 4, ancho=112),
         # MIC AMP: la misma caja, a continuación, con su rótulo en la fila de los números
         raya(xm, yt, x + w, yt), raya(xm, y, xm, yt + 12.5)]
    s += fila(x, xm, yt, [str(i) for i in range(1, 9)], hembra)
    s.append(rotulo('MIC AMP', yt - 2.7, 5.8, xm + paso))
    s += fila(xm, x + w, yt, ['1', '2'], lambda cx, yy: hembra(cx, yy, 5))
    return placa(s)


def peine(x, y, w, h, filas, laminas):
    """Los conectores de peine de CONTROL PATCHBOARD: marco plateado, cuerpo negro
    y cuatro columnas de contactos (agujeros en INPUTS, láminas en OUTPUTS)."""
    s = [sombra(x, y, w, h, 1.5), caja(x, y, w, h, 'url(#rplata)', 1.5, '#5b5b5a'),
         caja(x + 3, y + 11, w - 6, h - 22, '#0d0d0e', 1, '#000000')]
    paso_y, paso_x = (h - 28) / (filas - 1), (w - 16) / 3
    for i in range(filas):
        for c in range(4):
            cx, cy = x + 8 + paso_x * c, y + 14 + paso_y * i
            if laminas:
                s.append(caja(cx - 1.9, cy - 0.7, 3.8, 1.5, '#cfc8ae'))
            else:
                s.append(f'<circle cx="{f(cx)}" cy="{f(cy)}" r="1.5" fill="#000000" stroke="#55585c" stroke-width="0.6"/>')
    s += [tornillo_plata(x + w / 2, y + 5.6, 2.8, 20), tornillo_plata(x + w / 2, y + h - 5.6, 2.8, 70)]
    return s


def motas(x, y, w, h, n, semilla):
    """El moteado de la pintura gris de las cajas de los conectores."""
    azar = random.Random(semilla)
    return [f'<circle cx="{f(x + azar.random() * w)}" cy="{f(y + azar.random() * h)}" r="{f(azar.uniform(0.25, 0.6))}" '
            f'fill="{azar.choice(["#5c5f61", "#c3c6c7"])}" fill-opacity="0.55"/>' for _ in range(n)]


def cable(d, grueso):
    """Un cable gris: canto oscuro, cuerpo y brillo."""
    return [f'<path d="{d}" fill="none" stroke="{c}" stroke-width="{f(g)}"{e}/>' for c, g, e in (
        ('#4e5153', grueso, ''), ('#85888a', grueso * 0.78, ''), ('#b4b7b8', grueso * 0.22, ' stroke-opacity="0.8"'))]


def abrazadera(cx, y, w, h):
    return [sombra(cx - w / 2, y, w, h, 1.5), caja(cx - w / 2, y, w, h, 'url(#rlaton)', 1.5, '#5e4718'),
            tornillo_plata(cx - w / 2 + 3.4, y + h / 2, 1.7, 10), tornillo_plata(cx + w / 2 - 3.4, y + h / 2, 1.7, 60)]


# Las letras de la cinta, a trazos: cada una en una celda de 1 × 1 (y hacia abajo),
# con el pulso de quien la escribió a bolígrafo
LETRAS = {
    'D': 'M.1 0 L.06 1 M.02 .04 C.7 -.06 .95 .3 .86 .56 C.78 .86 .4 1.04 .04 .98',
    'O': 'M.5 .02 C.1 0 -.02 .4 .08 .72 C.2 1.06 .66 1.06 .84 .7 C.98 .36 .84 .04 .44 .03',
    'U': 'M.06 0 C.02 .4 -.02 .98 .44 1 C.86 1 .84 .5 .86 -.02',
    'B': 'M.12 .02 L.06 1 M.04 .04 C.6 -.08 .86 .3 .2 .46 C.96 .46 .92 1.04 .04 .98',
    'L': 'M.14 0 L.06 .98 L.78 .94',
    'E': 'M.8 .02 L.12 .06 L.06 .98 L.8 .94 M.1 .5 L.64 .46',
    'K': 'M.12 0 L.08 1 M.8 0 L.12 .56 L.84 1',
    'Y': 'M.04 0 L.44 .48 M.86 -.02 L.3 1',
    'A': 'M.02 1 L.44 0 L.86 1 M.18 .64 L.7 .62',
    'R': 'M.12 0 L.06 1 M.04 .04 C.8 -.1 .86 .46 .14 .52 L.84 1',
}


def a_mano(texto, x, y, celda, alto):
    s = ''.join(f'<path transform="translate({f(x + i * celda * 1.22)} {f(y)}) scale({f(celda)} {f(alto)})" d="{LETRAS[c]}"/>'
                for i, c in enumerate(texto))
    return f'<g fill="none" stroke="#24407f" stroke-width="1.15" stroke-linecap="round" stroke-linejoin="round" >{s}</g>'.replace(
        '<path ', '<path vector-effect="non-scaling-stroke" ')


def opciones(x, y, w):
    """OPTION 1 y 2: la caja «KEYBOARD B» con su cable, y el conector libre."""
    yt = y + TITULO
    s = [marco(x, y, w, PIE - y), raya(x, yt, x + w, yt), rotulo('OPTION', yt - 2.7, 5.8, x + w / 2),
         raya(x + w / 2, yt, x + w / 2, yt + 12.5, 0.9)]
    c1, c2 = x + w / 4, x + 3 * w / 4
    s += [rotulo('1', yt + 9.4, 4.4, c1), rotulo('2', yt + 9.4, 4.4, c2)]
    # 1: la tira a máquina, y la caja gris con su abrazadera y el cable hacia abajo
    s += [caja(c1 - 33, yt + 13.6, 66, 9, '#f3efe2', borde='#b9b29b', grueso=0.4),
          f'<path transform="translate({f(c1 - ANCHO_KEYBOARD_B / 2)} {f(yt + 20.8)})" d="{KEYBOARD_B}" fill="#26262a"/>']
    y1 = yt + 27
    s += cable(f'M{f(c1 - 4)} {f(y1 + 34)} C{f(c1 - 4)} {f(y1 + 52)} {f(c1 - 6)} {f(ALTO - 8)} {f(c1 - 6)} {ALTO + 2}', 8)
    s += [sombra(c1 - 21, y1, 34, 30, 2), caja(c1 - 21, y1, 34, 30, 'url(#rgris)', 2, '#4b4e50')]
    s += motas(c1 - 20, y1 + 1, 32, 28, 46, 11)
    s += abrazadera(c1 - 4, y1 + 29, 24, 7)
    s.append(tornillo_plata(c1 + 24, y1 + 15, 3.1, 100))
    # 2: conector negro de ocho contactos, con sus dos tornillos
    y2 = yt + 27
    s += [sombra(c2 - 13, y2, 26, 42, 1.5), caja(c2 - 13, y2, 26, 42, 'url(#rp)', 1.5, '#0a0a0c'),
          caja(c2 - 9.5, y2 + 3, 19, 36, '#0b0b0c', 1, '#34363b')]
    for i in range(4):
        for dx in (-4.4, 4.4):
            s.append(caja(c2 + dx - 2.4, y2 + 7.2 + i * 8.2, 4.8, 2, '#c9c2a8'))
    s += [tornillo_plata(c2 - 22, y2 + 21, 3.1, 15), tornillo_plata(c2 + 22, y2 + 21, 3.1, 75)]
    return s


def caja_del_teclado(cx, y):
    """DOUBLE KEYBOARD: la caja gris del teclado, con su cinta escrita a mano y su cable."""
    w, h = 54, 72
    x = cx - w / 2 - 5
    s = cable(f'M{f(x + w / 2)} {f(y + h)} C{f(x + w / 2)} {f(y + h + 14)} {f(x + w / 2 + 3)} {f(ALTO - 6)} {f(x + w / 2 + 3)} {ALTO + 2}', 12)
    s += [sombra(x, y, w, h, 2.5, 2.4), caja(x, y, w, h, 'url(#rgris)', 2.5, '#4b4e50')]
    s += motas(x + 1, y + 1, w - 2, h - 2, 130, 7)
    s += [caja(x + 0.8, y + 0.8, w - 1.6, 2, '#ffffff', 1, extra=' fill-opacity="0.25"')]
    # La cinta, de arriba abajo, escrita en dos líneas que se leen girando la cabeza
    s += [caja(x + 11, y + 3, 31, h - 6, 'url(#rcinta)', borde='#a99f7e', grueso=0.4),
          f'<g transform="translate({f(x + 12.5)} {f(y + h - 7)}) rotate(-90)">',
          a_mano('DOUBLE', 6, 3, 6.8, 9), a_mano('KEYBOARD', 0.5, 16.5, 6, 9), '</g>']
    s += abrazadera(x + w / 2, y + h - 2, 34, 9)
    s += [tornillo_plata(x + w + 9, y + 18, 3.1, 40), tornillo_plata(x + w + 9, y + 52, 3.1, 110)]
    return s


def base_de_la_llave(cx, cy):
    """La cerradura de MAINS, sin la llave: el aro cromado."""
    return [f'<circle cx="{f(cx + 0.9)}" cy="{f(cy + 1.7)}" r="15" fill="#000000" fill-opacity="0.32"/>',
            f'<circle cx="{f(cx)}" cy="{f(cy)}" r="15" fill="url(#rplata)" stroke="#565655" stroke-width="0.7"/>',
            f'<circle cx="{f(cx)}" cy="{f(cy)}" r="11.4" fill="#8f8f8e" stroke="#4c4c4b" stroke-width="0.7"/>']


def base_de_la_palanca(cx, cy):
    """La tuerca hexagonal de PANEL LIGHTS."""
    puntas = ' '.join(f'{f(cx + 8.6 * math.cos(math.radians(a)))},{f(cy + 8.6 * math.sin(math.radians(a)))}' for a in range(0, 360, 60))
    return [f'<circle cx="{f(cx + 0.8)}" cy="{f(cy + 1.4)}" r="8.6" fill="#000000" fill-opacity="0.28"/>',
            f'<polygon points="{puntas}" fill="url(#rplata)" stroke="#565655" stroke-width="0.6"/>',
            f'<circle cx="{f(cx)}" cy="{f(cy)}" r="5" fill="#5f5f5e" stroke="#3e3e3d" stroke-width="0.6"/>']


def corriente(x, y, w):
    """PANEL LIGHTS y MAINS (POWER, FUSE y SUPPLY), en un recuadro."""
    yt = y + TITULO
    xl = x + 52
    s = [marco(x, y, w, PIE - y), raya(xl, y, xl, PIE), raya(xl, yt, x + w, yt),
         rotulo('PANEL', y + 9, 5, (x + xl) / 2), rotulo('LIGHTS', y + 17.4, 5, (x + xl) / 2),
         rotulo('MAINS', yt - 2.7, 5.8, (xl + x + w) / 2)]
    xs = (xl + 30, xl + 79, xl + 129)
    for cx, t in zip(xs, ('POWER', 'FUSE 5A.', 'SUPPLY')):
        s.append(rotulo(t, yt + 8.6, 4, cx))
    lx, ly, lw, lh = PIEZAS_VIVAS['llave']
    s += base_de_la_llave(lx + lw / 2, ly + lh / 2)
    px, py, pw, ph = PIEZAS_VIVAS['palanca']
    s += base_de_la_palanca(px + pw / 2, py + ph / 2)
    # El portafusibles
    cx, cy = xs[1], ly + lh / 2
    s += [f'<circle cx="{f(cx + 0.9)}" cy="{f(cy + 1.7)}" r="11.5" fill="#000000" fill-opacity="0.32"/>',
          f'<circle cx="{f(cx)}" cy="{f(cy)}" r="11.5" fill="#1a1b1e" stroke="#060607" stroke-width="0.8"/>',
          f'<circle cx="{f(cx)}" cy="{f(cy)}" r="8" fill="#26282c" stroke="#0a0a0b" stroke-width="0.8"/>',
          raya(cx - 5, cy, cx + 5, cy, 2, '#0a0a0b'),
          f'<path d="M{f(cx - 7)} {f(cy - 7)} A9.9 9.9 0 0 1 {f(cx + 7)} {f(cy - 7)}" fill="none" stroke="#5b5e65" stroke-width="0.8"/>']
    # La base de la corriente, con la clavija puesta: siempre enchufada
    cx, y0 = xs[2], yt + 14
    s += cable(f'M{f(cx)} {f(y0 + 40)} C{f(cx)} {f(y0 + 60)} {f(cx + 2)} {f(ALTO - 8)} {f(cx + 2)} {ALTO + 2}', 8)
    s += [sombra(cx - 15.5, y0, 31, 54), caja(cx - 15.5, y0, 31, 54, 'url(#rp)', 2.2, '#0a0a0c'),
          tornillo_negro(cx, y0 + 5.6), tornillo_negro(cx, y0 + 48.6, giro=10),
          f'<circle cx="{f(cx)}" cy="{f(cy)}" r="14" fill="#0c0d0f" stroke="#33363d" stroke-width="0.8"/>',
          f'<circle cx="{f(cx)}" cy="{f(cy)}" r="11.2" fill="#8f2a22" stroke="#4c1410" stroke-width="0.8"/>',
          f'<circle cx="{f(cx)}" cy="{f(cy)}" r="8.6" fill="#2a2b2f" stroke="#0a0a0b" stroke-width="0.8"/>']
    # La cinta aislante de la clavija y su salida de cable
    s += cable(f'M{f(cx)} {f(cy)} L{f(cx)} {f(cy + 8)} C{f(cx)} {f(PIE - 8)} {f(cx + 2)} {f(ALTO - 12)} {f(cx + 2)} {ALTO + 2}', 7.5)
    s.append(f'<circle cx="{f(cx)}" cy="{f(cy)}" r="5" fill="#3c3e42" stroke="#0a0a0b" stroke-width="0.7"/>')
    return s


def placa_d(etiqueta):
    """`etiqueta(x, y, ancho)`: la del Gabinete, que dibuja generar_mueble.py."""
    s = opciones(17, 70, 153)
    # CONTROL PATCHBOARD: el recuadro más alto
    x, y, w = 183, 12, 170
    s += [marco(x, y, w, PIE - y), rotulo('CONTROL PATCHBOARD', y + 9, 5.8, x + w / 2, ancho=w - 10),
          raya(x, y + 12, x + w, y + 12), raya(x + w / 2, y + 12, x + w / 2, PIE),
          rotulo('INPUTS', y + 20.4, 4.6, x + w / 4), rotulo('OUTPUTS', y + 20.4, 4.6, x + 3 * w / 4)]
    s += peine(x + w / 4 - 17, y + 25, 34, 120, 18, False) + peine(x + 3 * w / 4 - 17, y + 25, 34, 120, 18, True)
    # DOUBLE KEYBOARD
    x, y, w = 366, 46, 101
    s += [marco(x, y, w, PIE - y), rotulo('DOUBLE', y + 9, 5.6, x + w / 2), rotulo('KEYBOARD', y + 17.6, 5.6, x + w / 2),
          raya(x, y + 21, x + w, y + 21)]
    s += caja_del_teclado(x + w / 2, y + 26)
    s += corriente(519, 66, 210)
    s += etiqueta(585, 9, 126)
    return placa(s)


def llave():
    """La llave, metida y de frente (apagado: la cabeza, vertical). La web la gira."""
    w, h = PIEZAS_VIVAS['llave'][2:]
    cx, cy = w / 2, h / 2
    return w, h, [
        f'<circle cx="{f(cx)}" cy="{f(cy)}" r="8.6" fill="url(#rplata)" stroke="#525251" stroke-width="0.6"/>',
        f'<rect x="{f(cx - 4)}" y="{f(cy - 17)}" width="8" height="34" rx="4" fill="#000000" fill-opacity="0.35"/>',
        f'<rect x="{f(cx - 4.4)}" y="{f(cy - 18)}" width="8.8" height="35" rx="4.4" fill="url(#rplata)" stroke="#474746" stroke-width="0.8"/>',
        f'<rect x="{f(cx - 1)}" y="{f(cy - 15.5)}" width="2" height="30" rx="1" fill="#ffffff" fill-opacity="0.55"/>',
        f'<circle cx="{f(cx)}" cy="{f(cy - 12.6)}" r="1.9" fill="#3c3c3b"/>',
    ]


def palanca():
    """La palanquita de PANEL LIGHTS, subida (la web la vuelca para bajarla)."""
    w, h = PIEZAS_VIVAS['palanca'][2:]
    cx, cy = w / 2, h / 2
    return w, h, [
        f'<path d="M{f(cx - 2.2)} {f(cy)} L{f(cx - 3.6)} {f(cy - 13)} A3.7 3.7 0 0 1 {f(cx + 3.6)} {f(cy - 13)} L{f(cx + 2.2)} {f(cy)} Z" '
        'fill="url(#rplata)" stroke="#474746" stroke-width="0.7"/>',
        f'<circle cx="{f(cx)}" cy="{f(cy)}" r="3.4" fill="url(#rplata)" stroke="#474746" stroke-width="0.6"/>',
        f'<circle cx="{f(cx - 1)}" cy="{f(cy - 13.4)}" r="1.2" fill="#ffffff" fill-opacity="0.8"/>',
    ]


# La clavija, de frente: su dibujo mide esto, con el centro del enchufe en (20, 18)
CLAVIJA = (40, 67)


def clavija():
    """Un XLR negro metido en su enchufe, visto por detrás: el casquillo, la goma de la que sale el
    cable y el cable, que cae y se pierde por detrás del pupitre. Arriba, el sitio de la luz del nivel."""
    w, h = CLAVIJA
    cx, cy = w / 2, 18
    s = [f'<circle cx="{f(cx + 1)}" cy="{f(cy + 2)}" r="16" fill="#000000" fill-opacity="0.35"/>',
         f'<circle cx="{f(cx)}" cy="{f(cy)}" r="15.6" fill="#101114" stroke="#000000" stroke-width="0.8"/>',
         f'<circle cx="{f(cx)}" cy="{f(cy)}" r="13.2" fill="url(#rp)" stroke="#4c4f57" stroke-width="0.7"/>',
         f'<path d="M{f(cx - 11)} {f(cy - 6.4)} A12.7 12.7 0 0 1 {f(cx + 11)} {f(cy - 6.4)}" fill="none" stroke="#8a8e98" stroke-width="0.9" stroke-opacity="0.8"/>']
    # Las estrías del casquillo
    for a in range(0, 360, 20):
        c, d = math.cos(math.radians(a)), math.sin(math.radians(a))
        s.append(raya(cx + 13.6 * c, cy + 13.6 * d, cx + 15.2 * c, cy + 15.2 * d, 0.8, '#34373d'))
    s += [f'<circle cx="{f(cx)}" cy="{f(cy)}" r="8" fill="#1b1c20" stroke="#060607" stroke-width="0.8"/>']
    # El cable, negro, desde la goma hasta el borde de abajo
    d = f'M{f(cx)} {f(cy)} C{f(cx)} {f(cy + 14)} {f(cx + 2.5)} {f(cy + 22)} {f(cx + 1.5)} {h + 1}'
    s += [f'<path d="{d}" fill="none" stroke="{c}" stroke-width="{f(g)}"{e}/>' for c, g, e in (
        ('#000000', 7.4, ''), ('#222327', 6, ''), ('#6a6d75', 1.3, ' stroke-opacity="0.75"'))]
    s += [f'<circle cx="{f(cx)}" cy="{f(cy)}" r="5" fill="#2a2c31" stroke="#0a0a0b" stroke-width="0.8"/>',
          f'<circle cx="{f(cx - 1)}" cy="{f(cy - 1.4)}" r="1.6" fill="#5d616a" fill-opacity="0.8"/>',
          # El piloto, apagado
          f'<circle cx="{f(cx)}" cy="{f(cy - 10.6)}" r="2.1" fill="#26301f" stroke="#000000" stroke-width="0.6"/>']
    return w, h, s
