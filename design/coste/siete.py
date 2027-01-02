# Con lo que guarda siete.mjs (GUARDA=carpeta) en esta rama y en otro árbol: python3 siete.py <carpeta> <carpeta del otro> <sale.png>
# Las perillas, pieza contra foto; los faders, contra los del otro árbol, que los lleva en la foto. De cada uno, la postura peor,
# a tamaño real y a 4 aumentos, con la diferencia x4. Y el paso a plano y la vuelta: cuánto se aparta cada fotograma del primero
# y del último; uno que se aparte de los dos es un parpadeo.
import json, sys
from PIL import Image, ImageChops, ImageDraw
c, otro, sale = sys.argv[1:]; S = json.load(open(f'{c}/sitios.json')); P = ['0.1', '0.35', '0.5', '0.8']
def lee(d, q, p): return Image.open(f'{d}/{q}-{p}.png').convert('RGB')
im = {(q, p): lee(c, q, p) for q in ('pieza', 'foto') for p in P}; im |= {('otro', p): lee(otro, 'pieza', p) for p in P}
def media(a, b): x = ImageChops.difference(a, b).tobytes(); return sum(x) / len(x), max(x)
L = Image.new('RGB', (1100, 20 + 330 * len(S)), 'white'); d = ImageDraw.Draw(L)
d.text((10, 4), 'contra · pieza · diferencia, a tamaño real y a 4 aumentos', fill='black')
for f, s in enumerate(S):
    r = [round(v * 2) for v in (s['x'], s['y'], s['x'] + s['width'], s['y'] + s['height'])]; contra = 'otro' if s['clase'].startswith('fader') else 'foto'
    m = {p: media(im[contra, p].crop(r), im['pieza', p].crop(r)) for p in P}; p = max(P, key=lambda p: m[p][0])
    # Que la pieza se haya movido: si no, el parecido no dice nada
    mueve = media(im['pieza', P[0]].crop(r), im['pieza', P[-1]].crop(r))[0]
    a, b = im[contra, p].crop(r), im['pieza', p].crop(r); h = ImageChops.difference(a, b).point(lambda v: min(255, v * 4)); y = 20 + f * 330
    dice = f"{s['clase']} contra {contra}: " + ' '.join(f'{q}={v[0]:.2f}/{v[1]}' for q, v in m.items()) + f'; de una punta a otra, {mueve:.1f}'
    print(dice); d.text((10, y + 2), dice, fill='black')
    for j, q in enumerate((a, b, h)):
        L.paste(q.crop((0, 0, 70, 300)), (10 + 75 * j, y + 18)); z = q.resize((q.width * 4, q.height * 4), 0)
        arriba = max(0, (z.height - 300) // 2); L.paste(z.crop((0, arriba, 275, arriba + 300)), (240 + 285 * j, y + 18))
L.save(sale)
for n in ('a-plano', 'de-vuelta'):
    try: J = json.load(open(f'{c}/{n}.json'))
    except FileNotFoundError: continue
    F = [Image.frombytes('RGBA', (q['w'], q['h']), open(f'{c}/{n}-{i:03d}.rgba', 'rb').read()).convert('RGB') for i, q in enumerate(J)]
    print(n, len(F), 'fotogramas distintos; del primero / del último:', ' '.join(f"{media(F[0], x)[0]:.2f}/{media(F[-1], x)[0]:.2f}{'a' if q['asas'] else ''}" for x, q in zip(F, J)))
    for i, x in enumerate(F): x.transpose(Image.Transpose.FLIP_TOP_BOTTOM).save(f'{c}/{n}-{i:03d}.png')
