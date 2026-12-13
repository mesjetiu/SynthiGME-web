#!/usr/bin/env python3
# ═══════════════════════════════════════════════════════════════════════════
# Texturas del mueble sacadas de las fotos del Synthi 100 del GME
# ═══════════════════════════════════════════════════════════════════════════
#
# Lo decidido (ESTRATEGIA-PLATAFORMAS.md, «Decidido: el pupitre como imagen»):
# la madera, el cuero y los marcos, de foto; las placas, vectoriales. Este
# script saca de las fotos originales (las de diciembre de 2019, a 4032 px;
# no están en el repo) unas texturas que se repiten sin costura, a la escala
# de la web y al doble de resolución (para que aguanten el zoom):
#
#   design/mueble/texturas/madera_h.jpg   veta horizontal (la tapa)
#   design/mueble/texturas/madera_v.jpg   veta vertical (costados, separadores):
#                                         el centro de la tapa girado, tres trozos
#                                         lado a lado (los costados son estrechos
#                                         y con los cantos oscuros; la tapa es una
#                                         tira larga y limpia de la misma madera)
#   design/mueble/texturas/cuero.jpg      el cuero negro del pupitre
#
# generar_mueble.py las mete en los SVG del mueble como patrones.
#
# Para cada una: recorte de la foto, escala (px de la foto por px de la web,
# medida en la propia foto: ancho de una columna de filtros del panel 1, paso
# de los pines de la matriz), luz aplanada (se divide por una versión muy
# desenfocada, que se lleva los degradados y los reflejos y deja la veta) y
# costura (el final se funde con el principio, así que al repetirse no se ve
# el corte).
#
# Uso:  SYNTHI_FOTOS=<carpeta de las fotos de 2019> python design/mueble/texturas.py
#
# Estudio: module_research/mueble/estudio.md

import os
import sys

import numpy as np
from PIL import Image, ImageFilter, ImageOps

AQUI = os.path.dirname(os.path.abspath(__file__))
SALIDA = os.path.join(AQUI, 'texturas')

# Resolución de las texturas: px de la textura por px de la web
RESOLUCION = 2

# Color medio de cada textura, en la escala de color de la web. Cada foto
# tiene su exposición; el color se toma de fotos/00_conjunto.jpg, con la
# placa de los paneles como blanco: lo que mide cada material allí, pasado
# canal a canal (en luz lineal) a la placa de la web, #e8e4e0 (estudio.md,
# «Tonos: la placa como blanco»). Madera: la de los separadores, teca oscura
# y rojiza (98, 60, 48), y la de la tapa (112, 81, 75). Cuero: el del pupitre
# con la matriz como blanco (46, 47, 47), gris neutro.
MADERA = (102, 66, 55)
CUERO = (50, 50, 50)

TEXTURAS = {
    'madera_h': {
        # La tapa, sobre el panel 1
        'foto': 'IMG_20191218_190104.jpg',
        'recorte': (0, 170, 4032, 500),
        'escala': 10.0,                    # una columna de filtros = 910 px
        'costura': 'x',
        'aplanar': 14,                     # radio del desenfoque, en px de la textura
        'media': MADERA,
    },
    'madera_v': {
        # La misma tapa, solo el centro: sus cantos (claro arriba, oscuro abajo),
        # girados, serían bandas verticales al repetirse
        'foto': 'IMG_20191218_190104.jpg',
        'recorte': (0, 240, 4032, 440),
        'escala': 10.0,
        'costura': 'xy',
        'aplanar': 14,
        'media': MADERA,
    },
    'cuero': {
        # El cuero del pupitre, a la izquierda de la matriz de control
        'foto': 'IMG_20191218_191333.jpg',
        # Solo la franja de grano nítido: arriba hay un brillo y abajo la foto
        # está desenfocada, que al repetirse se verían como bandas lisas
        'recorte': (40, 1050, 1320, 2740),
        'escala': 11.0,                    # paso de los pines (~9,2 px web) = 102 px
        'costura': 'xy',
        'aplanar': 18,
        'media': CUERO,
    },
}


def aplanar(img, radio):
    """Quita la luz que cambia despacio (degradados, reflejos) y deja la textura."""
    a = np.asarray(img, dtype=np.float32)
    borroso = np.asarray(img.filter(ImageFilter.GaussianBlur(radio)), dtype=np.float32)
    media = a.reshape(-1, 3).mean(axis=0)
    return np.clip(a / np.maximum(borroso, 1.0) * media, 0, 255)


def fundir(a, b, t):
    """Funde dos trozos sin que la textura pierda contraste donde se mezclan:
    los detalles se suman con pesos normalizados (la suma de dos texturas
    distintas a medias tendría menos contraste que cada una)."""
    m = (a.reshape(-1, 3).mean(axis=0) + b.reshape(-1, 3).mean(axis=0)) / 2
    wa, wb = 1 - t, t
    return m + ((a - m) * wa + (b - m) * wb) / np.sqrt(wa * wa + wb * wb)


def coser(a, eje, solape):
    """Funde el final con el principio a lo largo de un eje: repetida, no se ve el corte."""
    if eje == 'x':
        return coser(a.transpose(1, 0, 2), 'y', solape).transpose(1, 0, 2)
    periodo = a.shape[0] - solape
    out = a[:periodo].copy()
    t = np.linspace(0.0, 1.0, solape, dtype=np.float32)[:, None, None]
    out[:solape] = fundir(a[periodo:periodo + solape], a[:solape], t)
    return out


def lado_a_lado(trozos, solape):
    """Trozos de la misma altura, uno junto a otro, fundidos en `solape` px."""
    out = trozos[0]
    t = np.linspace(0.0, 1.0, solape, dtype=np.float32)[None, :, None]
    for b in trozos[1:]:
        junta = fundir(out[:, -solape:], b[:, :solape], t)
        out = np.concatenate([out[:, :-solape], junta, b[:, solape:]], axis=1)
    return out


def preparar(d, carpeta):
    """Recorte de la foto, a la escala de la web y con la luz aplanada (sin coser)."""
    foto = ImageOps.exif_transpose(Image.open(os.path.join(carpeta, d['foto']))).convert('RGB')
    recortes = d['recorte'] if isinstance(d['recorte'], list) else [d['recorte']]
    factor = RESOLUCION / d['escala']
    trozos = []
    for r in recortes:
        img = foto.crop(r)
        img = img.resize((max(1, round(img.width * factor)), max(1, round(img.height * factor))), Image.LANCZOS)
        trozos.append(aplanar(img, d['aplanar']))
    if len(trozos) == 1:
        return trozos[0]
    # Uno encima de otro, fundidos (lado_a_lado, con los ejes cambiados)
    t = [np.ascontiguousarray(a.transpose(1, 0, 2)) for a in trozos]
    return lado_a_lado(t, max(4, t[0].shape[1] // 8)).transpose(1, 0, 2)


def coser_segun(a, ejes):
    for eje in ejes:
        largo = a.shape[1] if eje == 'x' else a.shape[0]
        a = coser(a, eje, max(4, largo // 10))
    return a


def lineal(c):
    c = np.asarray(c, dtype=float) / 255.0
    return np.where(c <= 0.04045, c / 12.92, ((c + 0.055) / 1.055) ** 2.4)


def srgb(l):
    l = np.clip(l, 0, 1)
    return 255.0 * np.where(l <= 0.0031308, 12.92 * l, 1.055 * l ** (1 / 2.4) - 0.055)


def a_media(a, media):
    """Lleva el color medio de la textura a `media`, canal a canal y en luz
    lineal (como cambiaría la exposición y el balance de blancos de la foto)."""
    l = lineal(a)
    return srgb(l * (lineal(media) / l.reshape(-1, 3).mean(axis=0)))


def guardar(nombre, a):
    out = Image.fromarray(np.clip(a, 0, 255).astype(np.uint8))
    ruta = os.path.join(SALIDA, f'{nombre}.jpg')
    out.save(ruta, quality=88, optimize=True, progressive=True)
    print(f'{os.path.relpath(ruta, AQUI)}: {out.width}×{out.height} px '
          f'({out.width / RESOLUCION:g}×{out.height / RESOLUCION:g} px de la web), {os.path.getsize(ruta) // 1024} KB')


def main():
    carpeta = os.environ.get('SYNTHI_FOTOS')
    if not carpeta or not os.path.isdir(carpeta):
        sys.exit('Falta SYNTHI_FOTOS: la carpeta con las fotos originales de 2019 (no están en el repo).')
    os.makedirs(SALIDA, exist_ok=True)
    for nombre, d in TEXTURAS.items():
        a = preparar(d, carpeta)
        if nombre == 'madera_v':
            # Girada, y en tres trozos distintos lado a lado (cada uno es el
            # grueso de la tapa, más estrecho que un costado)
            girada = np.rot90(a, k=1)
            n = 3
            largo = girada.shape[0] // n
            trozos = [girada[i * largo:(i + 1) * largo] for i in range(n)]
            trozos = [t if i % 2 == 0 else t[::-1] for i, t in enumerate(trozos)]
            a = lado_a_lado(trozos, max(4, girada.shape[1] // 4))
        guardar(nombre, a_media(coser_segun(a, d['costura']), d['media']))


if __name__ == '__main__':
    main()
