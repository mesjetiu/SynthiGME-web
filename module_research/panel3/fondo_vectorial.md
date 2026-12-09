# Panel 3: fondo vectorial (diciembre 2026)

Notas del repaso de los fondos con el listón del 4 y el 1
(`module_research/repaso_paneles_2026-12.md`), escritas mientras se hace.
Decisión de Carlos (9-dic): «de la mejor forma posible, profesional». Se
pasa a **generador** (`design/panels/Panel3/generar_panel3.py`), como los
demás, para que ▼, rótulos y adornos queden atados al blueprint con tablas
`AJUSTE_*` y un test que los fije.

Hasta ahora el fondo es un SVG hecho a mano en Inkscape:
`design/panels/Panel3/panel_3.svg` (2,1 MB; viewBox 3420 × 3421, no en px del
panel), optimizado a `src/assets/panels/panel_3.svg` (153 KB), que la web
inyecta en línea (`app.js`) y el service worker precachea. Foto:
`design/panels/Panel3/panel_3.jpg` (2533 × 2534: 3,33 px de foto por px del
panel).

## Centros de los mandos de la web

De `tests/visual/baseline/panel-3.geom.json` (px del panel):

| Mandos | Centro |
|---|---|
| Osciladores 1–6, mandos 1–6 (Pulse level, Pulse shape, Sine level, Sine symmetry, Triangle level, Sawtooth level) | x = 32,02 + 54,296·k (k = 0…5); y = 93 + 103,3·(n − 1) |
| Osciladores 7–12 | lo mismo, x + 375 |
| Vernier FREQUENCY | (349; 69) + la fila; x + 375 a la derecha |
| Conmutador RANGE | (113,84; 34,3) + la fila; x + 375 |
| Noise 1: Colour, Level | (52,75; 699,6), (132,75; 699,6) |
| Noise 2: Colour, Level | (222,25; 699,6), (302,25; 699,6) |
| Random CV: Mean, Variance, Voltage 1, Voltage 2, Key | x 394,72 / 472,61 / 550,50 / 628,39 / 706,28; y 699,6 |

Mandos de 45 px en los osciladores y de 65 px en la fila de abajo; anillo de
escala transparente (`knob-ring*.png`, gris con cifras, sin sector oscuro).

## Comparación del SVG actual con la foto, zona a zona

Render del SVG con las fuentes de la web, la foto y la mezcla de las dos
(`design/panels/medir/`, `PANEL=3`), a 5–14×.

### Lo que cuadra

- **Rótulos de los osciladores** (RANGE, HI, LO, OSCILLATOR n, FREQUENCY,
  − +, PULSE, SINE, TRIANGLE, SAWTOOTH, LEVEL, SHAPE, SYMMETRY): en su sitio a
  5×, sin fantasmas gordos. Microgramma Bold en `<text>`, del marrón
  `#28170b`.
- **▼** de los seis mandos de cada oscilador y de la fila de abajo, y los
  símbolos de pulso (⎍ a cada lado de SHAPE) y de simetría (∪∪ y ∩∩ junto a
  SYMMETRY).
- **La doble flecha curva de FREQUENCY** (entre − y +) sí está.
- **Barras de título** (OSCILLATOR n, NOISE GENERATOR 1 y 2, RANDOM CONTROL
  VOLTAGE GENERATOR), negras con el rótulo calado.

### Los «quesitos»: se quedan

El SVG dibuja bajo cada mando un sector negro (de la punta, en el centro
del mando, al arco de arriba). **Es serigrafía de la chapa**: en la foto se
ve a través de la falda transparente del mando, con las rayas y las cifras
de arriba de la escala encima (muy claro en la fila de abajo: «1 0» en
COLOUR, «10 9» en LEVEL, «+2 +1» en MEAN…). Y **la web no lo pinta**: el
anillo del mando (`knob-ring.png`) es gris claro con las cifras, sin sector
oscuro; lo oscuro que asoma por arriba del anillo en la web es el quesito
del fondo. Cumple el criterio del 7 («el fondo lleva lo serigrafiado en la
chapa y nada que pinte un mando»): **no se quita ni se mueve**, así que no
hay nada que preguntar. Los demás paneles no lo tienen porque su chapa no
lo tiene.

### Lo que no cuadra o falta

- **Flechas curvas que faltan** (todas en la fila de abajo; los osciladores
  solo tienen la de FREQUENCY):
  - Noise 1 y 2, COLOUR: flecha a cada lado del mando, hacia abajo, con
    «Low» a la izquierda y «High» a la derecha (en minúsculas, a
    ~y 729). En el 1, «Low» lo tapa el mando en la foto.
  - MEAN y VARIANCE: flecha a cada lado, hacia abajo, con «−» a la
    izquierda y «+» a la derecha (y ~730).
  - KEY: flecha y «−» a la izquierda; la de la derecha asoma bajo el mando
    (el «+» no se ve en la foto).
  - VOLTAGE 1 y 2: no tienen.
- **Errata**: el SVG dice «TIME BETWEEN **CONNECTIONS**»; la chapa dice
  «TIME BETWEEN **SELECTIONS**».
- **Grueso de letra**: en la mezcla, la serigrafía de la foto parece algo
  más fina que la Microgramma Bold del SVG (RANGE, LEVEL). Se mide (anchura
  de los palos a media profundidad, render desenfocado).
- **Sin `geometricPrecision`.**
- **Nada atado a los mandos**: es un dibujo suelto en coordenadas de
  Inkscape (3420 de ancho, rótulos con transformaciones anisótropas: el
  «−» de FREQUENCY va estirado ×11 en x y ×6 en y).
- Los marcos: líneas negras de ~1,7 px; en la foto, la separación entre
  osciladores es la junta entre chapas (raya oscura fina con sombra). Se
  miden.

## Medidas

### Los 12 osciladores: la serigrafía se mueve en bloque

`partes.py` (grupo `osc`, referencia el mando 1 de cada oscilador, 28
partes: los seis ▼, los seis rótulos LEVEL/SHAPE/SYMMETRY, PULSE y SINE con
sus corchetes, TRIANGLE, SAWTOOTH, los cuatro símbolos, RANGE, HI, LO, la
barra OSCILLATOR n, FREQUENCY, −, + y su flecha). Correlación con la
plantilla ≥ 0,95 en casi todo (la barra de título 0,86; el «+» 0,69, lo
tapa a veces el vernier). Desplazamiento de cada oscilador respecto al 1,
media de sus partes (dx; dy, px del panel):

| Osc | dx; dy | | Osc | dx; dy |
|---|---|---|---|---|
| 1 | 0; 0 | | 7 | −0,67; +0,44 |
| 2 | +0,28; −0,44 | | 8 | −0,41; +0,05 |
| 3 | +0,79; −0,09 | | 9 | −0,17; +0,17 |
| 4 | +1,13; −0,15 | | 10 | +0,18; −0,17 |
| 5 | +1,43; −0,10 | | 11 | +0,63; −0,26 |
| 6 | +1,94; +0,05 | | 12 | +0,97; +0,16 |

- **Dentro de cada oscilador las partes van juntas** (desviación 0,1–0,6
  px): no hay piezas sueltas corridas.
- **La deriva crece columna abajo**, +0,3 px por oscilador en x en las dos
  columnas (de 0 a +1,9 a la izquierda; de −0,7 a +1,0 a la derecha): es la
  perspectiva de la foto y su rectificado, no el diseño.
- Media de los 12 respecto a los mandos de la web: dx ≈ +0,55, dy ≈ −0,05
  (todas las partes igual, ±0,3): **la serigrafía media cuadra con los
  mandos de la web** a medio píxel. Ningún mando hay que moverlo.

**Decisión** (Carlos, 9-dic: normalizar «como los planos del
constructor», ver `module_research/repaso_paneles_2026-12.md`, paso 6): el
generador del 3 no calca esta deriva. Cada oscilador lleva **el mismo
dibujo** (la plantilla de los 12), puesto en su mando 1 más un
desplazamiento **común** (la media, ≈ +0,55; −0,05). La tabla de arriba
queda como documentación de la foto.

Plantillas (media alineada de los 12, `osc_<parte>.npy`, 10 muestras por
px, ventana relativa al mando 1; ventanas en `grupos.json`) y resultados
por oscilador (`osc.json`): en la carpeta de trabajo
`~/trabajo/SynthiGME-web/panel3/` (fuera del repo, se borra al terminar).
