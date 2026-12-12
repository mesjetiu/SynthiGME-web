# ═══════════════════════════════════════════════════════════════════════════
# Rótulos de las matrices (paneles 5 y 6): Roboto a trazos y título en Microgramma
# ═══════════════════════════════════════════════════════════════════════════
#
# Sustituye, en design/panels/Panel5/panel5_source.svg y Panel6/panel6_source.svg,
# los <text> (que iban en la sans-serif del sistema) y el título en Nubolts por
# una capa generada desde la tabla de rótulos (rotulos_panelN.json, la saca
# extraer_rotulos.py):
#
# - Números y rótulos en Roboto (OFL 1.1, design/fonts/roboto/), a trazos: cada
#   glifo una sola vez en <defs> (ids p5g…/p6g…, porque el SVG va en línea en
#   la página) y un <use> por letra. La web no carga ninguna fuente nueva.
# - Los verticales, en letras apiladas de pie, alineadas arriba, como en la chapa.
# - «AUDIO SIGNALS» / «CONTROL VOLTAGES»: Microgramma a trazos, al alto y al
#   ancho de la tinta de la foto. Iban como <text> (la web carga la fuente),
#   pero el fondo se pinta como imagen (<img>) para que el navegador no tenga
#   2.000 nodos SVG más en la página, y una imagen no ve las fuentes de la
#   página: sin <text>, el SVG se basta solo.
#
# Las capas de la foto y de las líneas no se tocan: ni los pines ni la rejilla
# se mueven. Unidades: las del dibujo (210 × 210, como se midió).
#
# Y desestira el panel (fase B de module_research/mueble/pupitre-foto.md): el
# dibujo se hizo sobre la foto llevada a un cuadrado, con lo vertical × 1/0,94.
# El lienzo pasa a la proporción real (760 × 722, de design/mueble/
# proporciones.json) y cada capa, la foto incluida, se encoge en vertical
# desde y = 0 con ESTIRA[panel]: lo que pasan de la fila de 12 px a la
# columna de la matriz (ui/largeMatrix.js), para que pines y casillas sigan
# casando. Es idempotente: se puede volver a pasar. Después:
#
#   python design/panels/Matrices/generar_matrices.py        (un Python con fontTools)
#   npm run optimize:svg -- design/panels/Panel5/panel5_source.svg src/assets/panels/panel5_bg.svg
#   npm run optimize:svg -- design/panels/Panel6/panel6_source.svg src/assets/panels/panel6_bg.svg
#
# Medidas y porqués: module_research/matrices/fuente.md.

import json
import os
import re
import sys

AQUI = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, os.path.join(AQUI, '..'))
from piezas_svg import MG_BOLD, MG_MEDIUM, TEXTO, f, fuente, trazos  # noqa: E402
from fontTools.pens.svgPathPen import SVGPathPen  # noqa: E402
from fontTools.pens.transformPen import TransformPen  # noqa: E402

ROBOTO = fuente('roboto/Roboto-Regular-latin.ttf')

# Clases de rótulo: alto de mayúscula (u) y espaciado entre letras (em),
# medidos en la foto del 5 (tinta y anchos, con medir/; comprobado en la mezcla).
CLASES = {
    'cab': (0.86, 0.10),        # cabeceras y nombres de los módulos
    'sub': (0.80, 0.17),        # subrótulos de la cabecera: A, B, 1, 2, 3…
    'col': (0.64, 0.25),        # numeración de columnas (arriba y abajo)
    'fila': (0.62, 0.25),       # numeración de filas (izquierda y derecha)
    'subnum': (0.78, 0.0),      # 1…8 de cada grupo de filas
    'peq': (0.66, 0.15),        # Sine/Saw, Pulse/Triangle, Voltage A…
    'med': (0.66, 0.05),        # Key 4, Clock
    'apilado': (0.80, 0.10),    # letras apiladas (y «TO», en horizontal)
}
PASO_APILADO = 1.06             # de una letra apilada a la siguiente (u)
GRUESO = 0.0                    # trazo que engorda la letra (u), si la mezcla lo pide

# Título (Microgramma), tinta medida en la foto del 5: alto, centro y base de
# cada palabra, y ancho de AUDIO / SIGNALS para el espaciado. El 6 no tiene
# foto: el mismo alto, el mismo espaciado y los mismos centro y bases.
TITULO_ALTO = 1.10
TITULO_CX = 12.75
TITULO_BASES = (9.86, 15.17)
TITULO_ANCHOS_5 = (7.76, 10.83)
TITULO_PESO = 'medium'
TITULOS = {5: ('AUDIO', 'SIGNALS'), 6: ('CONTROL', 'VOLTAGES')}

ESCALA_GLIFO = 100.0            # los glifos de <defs>, con la mayúscula de 100 de alto
MARCA = 'rotulos-generados'

# Encogido vertical de cada matriz: columna / fila de 12 px (723/64 y 724/64:
# panel5/panel6 blueprints, ui.box) y alto real del panel.
ESTIRA = {5: 723 / 768, 6: 724 / 768}
LADO = 210.0
ALTOS = json.load(open(os.path.join(AQUI, '..', '..', 'mueble', 'proporciones.json'),
                       encoding='utf-8'))['altos']


def id_glifo(panel, c):
    return f'p{panel}g{ord(c)}'


def def_glifo(panel, c):
    fu = ROBOTO
    k = ESCALA_GLIFO / (fu.cap * fu.upm)
    pen = SVGPathPen(fu.gs, ntos=lambda v: f(v))
    fu.glifo(c).draw(TransformPen(pen, (k, 0, 0, -k, 0, 0)))
    return f'<path id="{id_glifo(panel, c)}" d="{pen.getCommands()}"/>'


def linea_h(s, ls):
    """[(c, x)] origen de cada letra, en unidades del glifo (mayúscula = 100),
    con la tinta centrada en x = 0; y el centro vertical de la tinta (hacia arriba)."""
    fu = ROBOTO
    k = ESCALA_GLIFO / (fu.cap * fu.upm)
    em = ESCALA_GLIFO / fu.cap
    x, izq, der, out, ys = 0.0, None, None, [], []
    for c in s:
        if c != ' ':
            b = fu.caja(c)
            ys += [b[1] * k, b[3] * k]
            izq = x + b[0] * k if izq is None else min(izq, x + b[0] * k)
            der = x + b[2] * k if der is None else max(der, x + b[2] * k)
            out.append((c, x))
        x += fu.glifo(c).width * k + ls * em
    m = (izq + der) / 2
    return [(c, x - m) for c, x in out], (min(ys) + max(ys)) / 2, der - izq


def rotulo(panel, e):
    """<g> de un rótulo de la tabla, con un <use> por letra."""
    alto, ls = CLASES[e['clase']]
    k = alto / ESCALA_GLIFO
    usos = []
    if e['clase'] == 'apilado':
        tx, ty = e['cx'], e['y0'] + alto       # línea base de la primera letra
        for s, n in e['lineas']:
            y = n * PASO_APILADO / k
            usos += [(c, x, y) for c, x in linea_h(s, ls)[0]]
    else:
        # tinta centrada en (cx, cy), como se midieron los centros del dibujo
        letras, medio, ancho = linea_h(e['s'], ls)
        tx, ty = e['cx'], e['cy'] + medio * k
        if 'x0' in e:                          # alineado a la izquierda
            tx = e['x0'] + ancho / 2 * k
        usos = [(c, x, 0.0) for c, x in letras]
    u = ''.join(f'<use href="#{id_glifo(panel, c)}" x="{f(x)}"' + (f' y="{f(y)}"' if y else '') + '/>'
                for c, x, y in usos)
    return (f'<g transform="translate({f(tx)},{f(ty)}) scale({k:.5f})" '
            f'inkscape:label="{e["s"]}">{u}</g>')


def titulo(panel):
    """las dos palabras del título en Microgramma: el espaciado es el que deja
    AUDIO y SIGNALS del ancho de la foto (la media de las dos), también en el 6."""
    fu = MG_MEDIUM if TITULO_PESO == 'medium' else MG_BOLD
    tam = TITULO_ALTO / fu.cap
    ls = []
    for p, w in zip(TITULOS[5], TITULO_ANCHOS_5):
        a, b = fu.tinta(p, tam)
        ls.append((w - (b - a)) / (len(p) - 1))
    ls = sum(ls) / len(ls)
    out = []
    for p, base in zip(TITULOS[panel], TITULO_BASES):
        a, b = fu.tinta(p, tam, ls)
        out.append(trazos(p, base, TITULO_ALTO, fu, cx=TITULO_CX, ancho=b - a))
    return out


def capa(panel, tabla):
    usados = sorted({c for e in tabla for s in ([e['s']] if e['clase'] != 'apilado'
                                                 else [l for l, _ in e['lineas']]) for c in s if c != ' '})
    defs = '\n'.join(def_glifo(panel, c) for c in usados)
    cuerpo = '\n'.join(rotulo(panel, e) for e in tabla)
    estilo = f'fill:{TEXTO}'
    if GRUESO:
        estilo += f';stroke:{TEXTO};stroke-width:{f(GRUESO / (CLASES["cab"][0] / ESCALA_GLIFO))};stroke-linejoin:round'
    return (f'<g inkscape:groupmode="layer" id="{MARCA}" inkscape:label="rótulos (generado)">\n'
            f'<defs>\n{defs}\n</defs>\n'
            f'<g style="{estilo}">\n{cuerpo}\n</g>\n'
            + '\n'.join(titulo(panel)) + '\n</g>\n')


# El fuente del 6 tenía el lienzo un poco mayor (210,27 × 210,14) y las capas
# desplazadas (0,0856; 0,0939); el SVG que publicaba la web (convertido aparte
# en Inkscape) tenía 210 × 210 y las capas sin desplazar. Se deja el fuente
# como lo publicado, para que las líneas sigan exactamente donde estaban.
DESPLAZAMIENTO_6 = (0.08562501, 0.09394503)


def normalizar_6(s):
    s = s.replace('width="210.26698mm"', 'width="210mm"').replace('height="210.14082mm"', 'height="210mm"')
    s = s.replace('viewBox="0 0 210.26698 210.14082"', 'viewBox="0 0 210 210"')
    s = s.replace('transform="translate(0.08562501,-86.906055)"', 'transform="translate(0,-87)"')
    return re.sub(r'\s*transform="translate\(0\.08562501,0\.09394503\)"', '', s)


def desestirar(s, panel):
    """Lienzo a la proporción del panel y cada capa × ESTIRA en vertical."""
    alto = LADO * ALTOS[f'panel-{panel}'] / 760
    s = re.sub(r'(<svg\b[^>]*?\sheight=")[0-9.]+mm"', rf'\g<1>{f(alto)}mm"', s, count=1)
    s = re.sub(r'(<svg\b[^>]*?\sviewBox=")0 0 210 [0-9.]+"', rf'\g<1>0 0 210 {f(alto)}"', s, count=1)
    escala = f'scale(1,{ESTIRA[panel]:.10g})'

    def capa_(m):
        t = m.group(0)
        t = re.sub(r'(\stransform=")scale\(1,[0-9.]+\) ?', r'\1', t)   # la de una pasada anterior
        t = re.sub(r'\stransform=""', '', t)
        if re.search(r'\stransform="', t):
            return re.sub(r'(\stransform=")', rf'\g<1>{escala} ', t, count=1)
        return t[:-1] + f' transform="{escala}">'
    # las capas: las de Inkscape (layerN; en el 6 sin groupmode) y la generada
    return re.sub(rf'<g\b[^>]*\sid="(?:layer\d+|{MARCA})"[^>]*>', capa_, s)


def generar(panel):
    ruta = os.path.join(AQUI, '..', f'Panel{panel}', f'panel{panel}_source.svg')
    s = open(ruta, encoding='utf-8').read()
    tabla = json.load(open(os.path.join(AQUI, f'rotulos_panel{panel}.json'), encoding='utf-8'))
    # fuera la capa generada anterior, los <text> del dibujo y el título en Nubolts
    s = re.sub(rf'<g inkscape:groupmode="layer" id="{MARCA}"[\s\S]*?\n</g>\n(?=</svg>)', '', s)
    s = re.sub(r'\s*<text\b[\s\S]*?</text>', '', s)
    s = re.sub(r'\s*<flowRoot\b[\s\S]*?</flowRoot>', '', s)
    s = re.sub(r'\s*<path\b[^>]*Nubolts[^>]*/>', '', s)
    if panel == 6:
        s = normalizar_6(s)
    # nada de rutas de la máquina en el repo público
    s = re.sub(r'\s*inkscape:export-filename="[^"]*"', '', s)
    if 'text-rendering=' not in s[:s.index('>', s.index('<svg'))]:
        s = s.replace('<svg', '<svg\n   text-rendering="geometricPrecision"', 1)
    s = s.replace('</svg>', capa(panel, tabla) + '</svg>')
    s = desestirar(s, panel)
    open(ruta, 'w', encoding='utf-8').write(s)
    print(ruta, len(tabla), 'rótulos')


if __name__ == '__main__':
    for n in (5, 6):
        generar(n)
