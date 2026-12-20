#!/usr/bin/env python3
# ═══════════════════════════════════════════════════════════════════════════
# La sala detrás del mueble: la pared, la moqueta y sus sombras
# ═══════════════════════════════════════════════════════════════════════════
#
# Saca de las fotos del repo (module_research/mueble/fotos/) dos mosaicos que se
# repiten sin costura, y pinta las sombras, que son texturas pequeñas y estiradas:
#
#   src/assets/panels/sala_pared.jpg     de junta a junta, con el perfil de la junta en el centro
#   src/assets/panels/sala_moqueta.jpg   la moqueta gris
#   src/assets/panels/sala_luz.png       en la pared: menos luz abajo y a los lados, y la sombra
#                                        del mueble
#   src/assets/panels/sala_suelo.png     en el suelo, según lo lejos que esté: el rincón con la
#                                        pared, y más claro hacia quien mira
#   src/assets/panels/sala_sombra.png    la del mueble en el suelo: una mancha de bordes blandos
#
# El grano no es el recorte de la foto repetido (se vería el dibujo): es ruido con el mismo
# espectro que el recorte (ruido de fase aleatoria), que da la misma textura, llena un mosaico de
# cualquier tamaño y casa consigo mismo por los cuatro lados.
#
# Las medidas, en proporciones.json («sala»); dónde va cada cosa, en utils/muebleGeometry.js.
#
# Uso (numpy y pillow):  python design/mueble/sala.py
#
# Estudio: module_research/mueble/estudio.md, «La sala, en la aplicación»

import json
import os

import numpy as np
from PIL import Image, ImageFilter

AQUI = os.path.dirname(os.path.abspath(__file__))
RAIZ = os.path.abspath(os.path.join(AQUI, '..', '..'))
FOTOS = os.path.join(RAIZ, 'module_research', 'mueble', 'fotos')
SALIDA = os.path.join(RAIZ, 'src', 'assets', 'panels')
with open(os.path.join(AQUI, 'proporciones.json'), encoding='utf-8') as fh:
    PR = json.load(fh)
SALA, P = PR['sala'], PR['perspectiva']

# Los colores de la maqueta que Carlos dio por buena, donde más luz tienen (las sombras solo quitan)
PARED = np.array([217, 211, 207]) * 1.071
MOQUETA = np.array([74, 73, 78]) * 1.15

azar = np.random.default_rng(1977)


def foto(nombre):
    return np.asarray(Image.open(os.path.join(FOTOS, nombre)).convert('RGB'), float)


def grano(recorte, ancho, alto, radio):
    """El grano de un recorte (en partes de su color, media 1), en un mosaico sin costura."""
    im = Image.fromarray(recorte.astype(np.uint8))
    luz = np.asarray(im.filter(ImageFilter.GaussianBlur(radio)), float)
    g = recorte / np.maximum(luz, 1)
    g -= g.mean((0, 1))
    h, w = g.shape[:2]
    ventana = np.outer(np.hanning(h), np.hanning(w))[..., None]
    g *= ventana / np.sqrt((ventana ** 2).mean())
    ruido = np.fft.fft2(azar.standard_normal((alto, ancho)))
    out = [np.fft.ifft2(np.fft.fft2(g[..., c], (alto, ancho)) * ruido).real for c in range(3)]
    return 1 + np.stack(out, -1) / np.sqrt(h * w)


def guardar_jpg(nombre, a, calidad=88):
    ruta = os.path.join(SALIDA, nombre)
    Image.fromarray(np.clip(a, 0, 255).round().astype(np.uint8)).save(ruta, quality=calidad, optimize=True, progressive=True)
    print(f'{nombre}: {a.shape[1]}×{a.shape[0]}, {os.path.getsize(ruta) // 1024} KB')


def guardar_sombra(nombre, alfa):
    """Negro con esa opacidad (de 0 a 1)."""
    a = np.clip(alfa * 255, 0, 255).round().astype(np.uint8)
    ruta = os.path.join(SALIDA, nombre)
    Image.merge('LA', (Image.new('L', a.shape[::-1], 0), Image.fromarray(a))).save(ruta, optimize=True)
    print(f'{nombre}: {a.shape[1]}×{a.shape[0]}, {os.path.getsize(ruta) // 1024} KB')


def pared(ancho=2048, alto=256):
    f4 = foto('04_panel4_placa_ems.jpg')
    # La junta: el perfil de una tira, que en la foto va vertical y enfocada
    perfil = np.median(f4[10:250, 330:680], axis=0)
    n = len(perfil)
    perfil /= np.median(np.concatenate([perfil[:60], perfil[-60:]]), axis=0)
    i = np.arange(n)
    perfil = 1 + (perfil - 1) * np.clip(np.minimum(i, n - 1 - i) / 90, 0, 1)[:, None]
    # En esa foto, 1,33 px por px de la web en el plano de los paneles; la pared, un 12 % más lejos
    w = round(n / 1.33 * 1.12 * ancho / SALA['junta'])
    perfil = np.stack([np.interp(np.linspace(0, n - 1, w), i, perfil[:, c]) for c in range(3)], 1)
    a = grano(f4[5:265, 700:1180], ancho, alto, 25) * PARED
    x = (ancho - w) // 2
    a[:, x:x + w] *= perfil[None]
    guardar_jpg('sala_pared.jpg', a)


def moqueta(lado=512):
    guardar_jpg('sala_moqueta.jpg', grano(foto('16_matriz_pupitre_2.jpg')[460:610, 220:320], lado, lado, 12) * MOQUETA, 82)


def desenfocar(a, rx, ry):
    """Desenfoque gaussiano, con un radio (en px de la imagen) en cada eje."""
    for eje, r in ((1, rx), (0, ry)):
        n = int(np.ceil(r * 3))
        k = np.exp(-0.5 * (np.arange(-n, n + 1) / r) ** 2)
        k /= k.sum()
        a = np.apply_along_axis(lambda f: np.convolve(np.pad(f, n, 'edge'), k, 'valid'), eje, a)
    return a


def luz_de_la_pared(ancho=512, alto=256):
    k = P / (P + SALA['fondo'])
    x = (np.arange(ancho) + .5) / ancho * 2 * SALA['alcance'] - SALA['alcance']
    y = (np.arange(alto) + .5) / alto * (SALA['arriba'] + SALA['abajo']) - SALA['arriba']
    baja = np.clip((y * k + 1480) / 4300, 0, 1)[:, None]
    lados = np.minimum(np.abs(x * k) / 4400, 1.5)[None]
    luz = (1.05 - .22 * baja) * (1.02 - .16 * lados ** 2) / 1.071
    mueble = ((x > -1780) & (x < 1900))[None] * (y > -960)[:, None] * .43
    sombra = desenfocar(mueble.astype(float), 90 * ancho / 2 / SALA['alcance'], 90 * alto / (SALA['arriba'] + SALA['abajo']))
    guardar_sombra('sala_luz.png', 1 - luz * (1 - sombra))


def luz_del_suelo(alto=512):
    z = (np.arange(alto) + .5) / alto * (SALA['fondo'] + SALA['cerca']) - SALA['fondo']
    k = P / (P - z)
    k0 = P / (P + SALA['fondo'])
    luz = (.8 + .35 * np.clip((k - k0) / (1.6 - k0), 0, 1)) / 1.15
    rincon = .6 * np.exp(-(k - k0) / .004) + .3 * np.exp(-(k - k0) / .03)
    guardar_sombra('sala_suelo.png', np.repeat((1 - luz * (1 - rincon))[:, None], 4, 1))


def sombra_del_mueble(lado=128):
    """Entera dentro de la imagen: el cuadrado de en medio, con un margen de la cuarta parte para el borde blando."""
    a = np.zeros((lado, lado))
    a[lado // 4:-lado // 4, lado // 4:-lado // 4] = .8
    guardar_sombra('sala_sombra.png', desenfocar(a, lado / 12, lado / 12))


if __name__ == '__main__':
    pared()
    moqueta()
    luz_de_la_pared()
    luz_del_suelo()
    sombra_del_mueble()
