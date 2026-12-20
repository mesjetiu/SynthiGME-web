#!/usr/bin/env python3
# El teclado doble de Cuenca, desplegado de frente: lo que se ve al aplanarse el mueble, y la textura de su volumen en
# perspectiva (maqueta-teclado/teclado3d.js). Medidas en mm, de medir_teclado.py; colores, de la foto frontal de 2019.
#
# De arriba abajo: la tapa, el canto de detrás de las teclas, el teclado de arriba, su frente y el escalón, el de abajo y el
# frente negro con las placas; a los lados, el canto de los dos costados de madera. Las teclas conservan sus nombres
# (upper-C4, lower-Cs3…): de ahí salen el toque, el MIDI y la sala.
#
# Uso (pillow y fonttools):  python design/mueble/teclado.py [salida.svg]     (src/assets/panels/keyboards.svg, si no se dice)
import os
import random
import re
import sys

from generar_mueble import defs_patron, etiqueta_gabinete, tornillo
from piezas_svg import MG_BOLD, f, fuente, trazos

SALIDA = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', '..', 'src', 'assets', 'panels', 'keyboards.svg')
EUROSTILE_DEMI = fuente('eurostile/Eurostile-Demi.ttf')     # la de EMS, como en la placa del panel 4

ANCHO, DENTRO = 980, 946                 # de fuera a fuera de los costados, y entre ellos
TECLA, BLANCAS, LARGO = 23.5, 36, 150
NEGRA = dict(ancho=13, cara=9.6, largo=81, bisel=5.5)
# Las franjas, cada una desde donde acaba la anterior (las mismas que en utils/volumenTeclado.js)
FRANJAS = dict(tapa=42, canto=25, arriba=LARGO, labio1=13, escalon=39, abajo=LARGO, labio2=12, frente=50)
Y, y = {}, 0
for n, h in FRANJAS.items():
    Y[n] = y
    y += h
ALTO = y
X0 = ANCHO / 2 - BLANCAS * TECLA / 2     # el borde izquierdo de las teclas
CX = (ANCHO - DENTRO) / 2                # la cara de dentro del costado
azar = random.Random(100)


def r(x, y, w, h, fill, extra=''):
    return f'<rect x="{f(x)}" y="{f(y)}" width="{f(w)}" height="{f(h)}" fill="{fill}"{extra}/>'


def teclado(cual, y0):
    s = [f'<g id="keyboard-{cual}">', r(X0 - 1, y0, BLANCAS * TECLA + 2, LARGO, '#0c0b09')]
    blancas, negras, sombras = [], [], []
    for i in range(BLANCAS):
        nota, octava = 'CDEFGAB'[i % 7], 2 + i // 7
        x = X0 + i * TECLA
        blancas.append(f'<path id="{cual}-{nota}{octava}" class="white-key" d="M{f(x + .45)},{f(y0 + .5)} h{f(TECLA - .9)} V{f(y0 + LARGO - 2)} '
                       f'q0,1.8 -1.8,1.8 h{f(-(TECLA - 4.5))} q-1.8,0 -1.8,-1.8 Z" fill="url(#marfil)"/>')
        if nota in 'CDFGA' and i < BLANCAS - 1:
            # Las negras no van centradas en la junta: reparten el hueco, como en cualquier teclado
            cx = x + TECLA + {'C': -1.9, 'D': 1.9, 'F': -2.6, 'G': 0, 'A': 2.6}[nota]
            a, c, l, b = NEGRA['ancho'], NEGRA['cara'], NEGRA['largo'], NEGRA['bisel']
            sombras.append(r(cx - a / 2 + 1.2, y0, a + 1.6, l + 2.2, '#3a2f14', ' fill-opacity=".34" rx="1"'))
            negras.append(
                f'<g id="{cual}-{nota}s{octava}" class="black-key"><rect x="{f(cx - a / 2)}" y="{f(y0)}" width="{a}" height="{l}" rx=".8" fill="#0d0d0e"/>'
                f'<rect x="{f(cx - c / 2)}" y="{f(y0)}" width="{c}" height="{f(l - b)}" rx=".9" fill="url(#negra)"/>'
                f'<path d="M{f(cx - c / 2)},{f(y0 + l - b)} h{c} l{f((a - c) / 2 - .4)},{b - .5} h{f(-a + .8)} Z" fill="#3b3b3d"/></g>')
    s += blancas
    # Lo que queda en sombra al fondo, bajo el canto
    s.append(r(X0, y0, BLANCAS * TECLA, 9, 'url(#fondo-teclas)', ' pointer-events="none"'))
    return s + ['<g pointer-events="none">'] + sombras + ['</g>'] + negras + ['</g>']


def labio(y0, h):
    """El frente de las blancas, y debajo, en sombra, el de la palanca."""
    s = [r(CX, y0, DENTRO, h, '#0d0d0d')]
    for i in range(BLANCAS):
        x = X0 + i * TECLA
        s.append(r(x + .5, y0, TECLA - 1, 7.4, 'url(#labio)'))
        s.append(r(x + .9, y0 + 8.4, TECLA - 1.8, h - 8.4, '#4f4628'))
    return s


def cuero(x, y, w, h, luz=0):
    s = [r(x, y, w, h, '#1c1d1e'), r(x, y, w, h, 'url(#foto-cuero0)', ' fill-opacity=".5"')]
    return s + ([r(x, y, w, h, '#ffffff', f' fill-opacity="{luz}"')] if luz > 0 else [r(x, y, w, h, '#000000', f' fill-opacity="{-luz}"')] if luz else [])


def placa(x0, x1, y0, y1, tornillos):
    s = [r(x0 + .8, y0 + 1, x1 - x0, y1 - y0, '#000000', ' fill-opacity=".5" rx=".8"'),
         r(x0, y0, x1 - x0, y1 - y0, 'url(#placa)', ' rx=".8" stroke="#f6f4ee" stroke-opacity=".55" stroke-width=".5"')]
    return s + [tornillo(x, y, 1.9) for x, y in tornillos]


def grupo(id_, piezas):
    """Las zonas por las que se arrastra la ventana del teclado (ui/keyboardWindow.js)."""
    return [f'<g id="{id_}">'] + piezas + ['</g>']


def pintar():
    c = [r(0, 0, ANCHO, ALTO, '#101011')]
    # La tapa y el canto: negro con grano de cuero
    c += grupo('leather-strip', cuero(CX, Y['tapa'], DENTRO, FRANJAS['tapa'], .02) + cuero(CX, Y['canto'], DENTRO, FRANJAS['canto'], -.28)
               + [r(CX, Y['canto'] - .6, DENTRO, 1.2, '#ffffff', ' fill-opacity=".16"')])
    tacos = []
    for cual in ('arriba', 'abajo'):
        # A los lados de las teclas, un taco negro liso
        for x, w in ((CX, X0 - CX), (X0 + BLANCAS * TECLA, X0 - CX)):
            tacos.append(r(x, Y[cual], w, LARGO, 'url(#taco)'))
            tacos.append(r(x + .6, Y[cual] + LARGO - 1.4, w - 1.2, 1.2, '#ffffff', ' fill-opacity=".14"'))
    c += grupo('cheeks-and-step', tacos + cuero(CX, Y['escalon'], DENTRO, FRANJAS['escalon'], -.2)
               + [r(CX, Y['escalon'], DENTRO, 14, 'url(#bajo-labio)')])
    c += teclado('upper', Y['arriba'])
    c += labio(Y['labio1'], FRANJAS['labio1'])
    c += teclado('lower', Y['abajo'])
    c += labio(Y['labio2'], FRANJAS['labio2'])
    for k in ('labio1', 'labio2'):
        for x in (CX, X0 + BLANCAS * TECLA + .5):
            c.append(r(x, Y[k], X0 - CX - .5, FRANJAS[k], '#131314'))
    return c + grupo('front-panel', frente()) + costados()


def frente():
    c = []
    # El frente, forrado, con las dos placas atornilladas
    y0 = Y['frente']
    c += cuero(CX, y0, DENTRO, FRANJAS['frente'], 0)
    c.append(r(CX, y0, DENTRO, 1, '#ffffff', ' fill-opacity=".16"'))
    c.append(r(CX, ALTO - 5, DENTRO, 5, '#000000', ' fill-opacity=".4"'))
    a, b = y0 - .4, ALTO - .6
    ex0, ex1 = X0, X0 + 180
    c += placa(ex0, ex1, a, b, [(ex0 + 7, a + 7.4), (ex1 - 7, a + 7.4), (ex0 + 7, b - 5.4), (ex1 - 7, b - 5.4)])
    for letra, x0, x1 in (('E', 24, 56.3), ('M', 66.3, 113), ('S', 123.3, 159)):    # cada una en su sitio de la foto
        tam = 39.6 / EUROSTILE_DEMI.cap
        t0, t1 = EUROSTILE_DEMI.tinta(letra, tam)
        c.append(trazos(letra, a + 45.6, 39.6, EUROSTILE_DEMI, x0=ex0 + x0 + .4, estrecho=(x1 - x0 - .8) / (t1 - t0), relleno='#171615', grueso=.8))
    sx1 = X0 + BLANCAS * TECLA
    sx0 = sx1 - 254
    c += placa(sx0, sx1, a, b, [(x, yy) for x in (sx0 + 8, (sx0 + sx1) / 2, sx1 - 8) for yy in (a + 6.6, b - 5.2)])
    c.append(f'<rect x="{f(sx0 + 12)}" y="{f(a + 11)}" width="230" height="28" fill="none" stroke="#171615" stroke-width=".9"/>')
    c.append(trazos('SYNTHI 100', a + 33.6, 17.2, MG_BOLD, x0=sx0 + 22, x1=sx1 - 22, relleno='#171615'))
    # La etiqueta de papel del Gabinete, en medio (en la foto de frente, de x −81 a 21 y de −15 a −52 bajo las teclas)
    c += etiqueta_gabinete(ANCHO / 2 - 81, y0 + 2 + 4, 102)
    return c


def costados():
    c = []
    # Los costados, por el canto: el de arriba, el del bisel, que coge la luz, y el de delante
    for lado, x in ((0, 0), (1, ANCHO - CX)):
        c.append(f'<g id="rail-{("left", "right")[lado]}">')
        c.append(r(x, 0, CX, ALTO, f'url(#foto-madera-v{1 + lado})'))
        c.append(r(x, 250, CX, 144, '#ffc9a0', ' fill-opacity=".06"'))    # la luz del bisel la pone el volumen
        c.append(r(x, 249.5, CX, 1, '#ffe2c8', ' fill-opacity=".22"'))
        c.append(r(x, 393.5, CX, 1, '#ffe2c8', ' fill-opacity=".18"'))
        c.append(r(x if lado else x + CX - .8, 0, .8, ALTO, '#000000', ' fill-opacity=".55"'))
        c.append('</g>')
    return c


def documento():
    def g(id_, *paradas, eje='x1="0" y1="0" x2="0" y2="1"'):
        return f'<linearGradient id="{id_}" {eje}>' + ''.join(
            f'<stop offset="{o}" stop-color="{col}"' + (f' stop-opacity="{a}"' if a != 1 else '') + '/>' for o, col, a in paradas) + '</linearGradient>'
    defs = [d.replace('patternUnits="userSpaceOnUse"', 'patternUnits="userSpaceOnUse" patternTransform="scale(.55)"', 1)
            for d in defs_patron('foto-madera-v', 'madera_v')[:3] + defs_patron('foto-cuero', 'cuero')[:1]] + [
        g('marfil', (0, '#d9d2ac', 1), (.12, '#e9e3c2', 1), (.8, '#f0ebcf', 1), (.975, '#f4f0d8', 1), (1, '#d8cfa4', 1)),
        g('labio', (0, '#e6dfb9', 1), (.25, '#d3c897', 1), (1, '#b3a56f', 1)),
        g('negra', (0, '#151516', 1), (.75, '#1c1c1e', 1), (1, '#2c2c2f', 1)),
        g('fondo-teclas', (0, '#000000', .6), (1, '#000000', 0)),
        g('bajo-labio', (0, '#000000', .7), (1, '#000000', 0)),
        g('taco', (0, '#0e0e0f', 1), (.6, '#17171a', 1), (1, '#222226', 1)),
        g('placa', (0, '#e6e2d8', 1), (1, '#d3cfc4', 1)),
        '<radialGradient id="tornillo" cx=".35" cy=".35" r=".7"><stop offset="0" stop-color="#d0cdc6"/><stop offset=".6" stop-color="#7d7a75"/>'
        '<stop offset="1" stop-color="#3c3a38"/></radialGradient>']
    svg = (f'<?xml version="1.0" encoding="UTF-8"?>\n<!-- El teclado doble del Synthi 100 de Cuenca, desplegado, en mm. Generado por '
           f'design/mueble/teclado.py: no editar a mano. -->\n<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 {ANCHO} {ALTO}" '
           f'width="{ANCHO}mm" height="{ALTO}mm">\n<defs>{"".join(defs)}</defs>\n'
           + re.sub(r' inkscape:label="[^"]*"', '', '\n'.join(pintar())) + '\n</svg>\n')
    # Va dentro de la página, no como imagen: que sus degradados no se llamen como los de otro dibujo
    for d in re.findall(r'<(?:pattern|linearGradient|radialGradient) id="([^"]+)"', svg):
        svg = svg.replace(f'id="{d}"', f'id="tec-{d}"').replace(f'url(#{d})', f'url(#tec-{d})')
    return svg


if __name__ == '__main__':
    with open(sys.argv[1] if len(sys.argv) > 1 else SALIDA, 'w', encoding='utf-8') as fh:
        fh.write(documento())
