#!/usr/bin/env python3
# Maqueta de los Genelec 1024B a los lados del mueble, de frente (A) y girados (B), para que Carlos
# eligiera (module_research/mueble/estudio.md): la B. No toca la web.
#
# Los dibuja genelec.py, con la cámara de la web, entre dos capturas: la sala y el mueble
# (capturar_capas.mjs). Hoy la sala ya los lleva puestos: las capas son de cuando no.
#
# Uso:  node design/mueble/capturar_capas.mjs <capas>
#       python design/mueble/maqueta_genelec.py <capas> <salida.jpg>
import json
import os
import sys

from PIL import Image, ImageDraw, ImageFilter, ImageFont

from genelec import AA, Lienzo, con_grano, poner_genelec

ENT, SAL = sys.argv[1:3]
VISTAS = json.load(open(os.path.join(ENT, 'vistas.json'), encoding='utf-8'))


def componer(nombre, giro):
    v = VISTAS[nombre]
    sala = Image.open(os.path.join(ENT, f'{nombre}-sala.png')).convert('RGBA')
    mueble = Image.open(os.path.join(ENT, f'{nombre}-mueble.png')).convert('RGBA')

    def pt(x, y, z):
        k, e = v['P'] / (v['P'] - z), v['dpr'] * AA
        return (v['x'] + (v['ox'] + x * k) * v['s']) * e, (v['y'] + (v['oy'] + y * k) * v['s']) * e

    L, S = Lienzo(sala.size, v['P'], pt), Lienzo(sala.size, v['P'], pt)
    for lado in (-1, 1):
        poner_genelec(L, S, v['suelo'], giro, lado)
    r = 55 * v['s'] * v['dpr'] * AA
    sala.alpha_composite(S.im.filter(ImageFilter.GaussianBlur(r)).resize(sala.size, Image.BOX))
    sala.alpha_composite(con_grano(L.im.resize(sala.size, Image.BOX)))
    sala.alpha_composite(mueble)
    return sala.convert('RGB')


def lamina(partes, ancho=1900):
    letra = ImageFont.truetype('DejaVuSans.ttf', 34)
    partes = [(t, o.resize((ancho, round(o.height * ancho / o.width)), Image.LANCZOS)) for t, o in partes]
    hoja = Image.new('RGB', (ancho, sum(o.height + 84 for _, o in partes)), (24, 24, 26))
    y = 0
    for t, o in partes:
        ImageDraw.Draw(hoja).text((20, y + 18), t, font=letra, fill=(232, 228, 224))
        hoja.paste(o, (0, y + 84))
        y += o.height + 84
    return hoja


lamina([
    ('A · Mirando de frente (ordenador, alejando del todo)', componer('escritorio-alejar', 0)),
    ('B · Girados 25° hacia quien toca', componer('escritorio-alejar', 25)),
    ('En el móvil, al abrir (A)', componer('movil-abrir', 0)),
    ('En el móvil, alejando del todo (A)', componer('movil-alejar', 0)),
]).save(SAL, quality=88)
