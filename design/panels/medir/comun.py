# Foto del panel que se mide: PANEL=1…7 en el entorno (por defecto, el 1).
# Todas las herramientas trabajan en px del panel (760×760); K = px de foto por px.
from PIL import Image, ImageDraw, ImageEnhance, ImageFont  # noqa: F401
import os
_AQUI = os.path.dirname(os.path.abspath(__file__))
_P = os.environ.get('PANEL', '1')
FOTO = os.path.join(_AQUI, '..', f'Panel{_P}', f'panel_{_P}.jpg')
_im = None


def foto():
    global _im
    if _im is None:
        _im = Image.open(FOTO).convert('RGB')
    return _im


K = Image.open(FOTO).size[0] / 760
