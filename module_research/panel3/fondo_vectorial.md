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

### Los «quesitos»: de la chapa, pero dibujados en el mando

**Desde el 25-dic-2026 los pinta el mando** (`--quesito`, en `main.css`) y no este
fondo: cuando el módulo se aclaraba al señalarlo, el quesito asomaba por debajo y se
iba por su cuenta (lo vio Carlos). La forma es la medida aquí; en horizontal van
centrados en su mando, y no en la columna de la serigrafía (se apartaba hasta 1,3 px).
Lo que sigue es el porqué de entonces.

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
por oscilador (`osc.json`): en una carpeta de trabajo fuera del repo, que
se borra al terminar; se rehacen con `partes.py`.

### El dibujo de un oscilador (px del panel, relativos al mando 1 de la web)

Todo medido sobre las plantillas de los 12 (los ▼ con `ajustar_tri.py`,
las flechas con `ajustar_flecha.py`, los rótulos por sus cajas de tinta con
`cajas_plantilla.py`, los palos y arcos con perfiles desenfocados como la
foto). Las cifras, en `generar_panel3.py`.

- **▼**: 5,83 de ancho, de y −26,84 a la punta en −21,83. **Su paso es
  54,117**, no el de los mandos de la web (45 + 9,3 = 54,3; Chromium lo deja
  en 54,296): medido en los seis ▼, en los seis LEVEL/SHAPE/SYMMETRY y en
  los corchetes, todos al mismo paso. Con el desplazamiento común, el ▼ del
  mando 1 queda 0,5 px a la izquierda de su mando y el del 6, 1,3 px.
- **Quesitos**: sector de radio 22,6 y semiángulo 36,2°, con el vértice
  1,94 px **por debajo** del centro del mando de la web (el arco es el de
  la escala del mando real: el centro del mando real está ahí).
- **Rótulos**: LEVEL (29,0 de tinta), SHAPE, SYMMETRY, PULSE, SINE,
  TRIANGLE, SAWTOOTH, RANGE, HI, LO y FREQUENCY, cada uno estirado a su
  tinta medida; corchetes de PULSE y SINE (grosor 0,66) con sus patillas;
  los símbolos de pulso (⎍) y de simetría (∪ ∩, arcos de 3,0 × 2,55, 0,68
  de trazo).
- **Barra OSCILLATOR n**: 151,35–236,76 × −66,07…−59,2, el rótulo calado
  en Bold (cap 4,85); la cifra, en cada oscilador (las de dos cifras con
  su anchura medida).
- **FREQUENCY, − y +, y la doble flecha**: dos `flecha_grabada` desde lo
  alto del arco (cola común, vértices a ±11,39), simétricas.

### La fila de abajo

Grupo `fila` (los nueve mandos de 65 px): ▼ de 7,21 de ancho (−40,16 a
−33,70), quesito de radio 30,56 y semiángulo 38,4° con el vértice 1,33 px
**por encima** del centro del mando de la web, y la serigrafía media
−0,08 px en x. En la foto la fila sube ~1 px hacia la derecha (inclinación
de la foto): se dibuja a una sola altura.

- **Rótulos**: cada uno centrado en su ▼ más lo medido (COLOUR +0,55 en
  los dos generadores de ruido, el mismo: es del diseño; VARIANCE +1,7;
  KEY −0,5; el resto, < 0,3). Centrarlos todos a pelo dejaba VARIANCE y
  VOLTAGE 1 con fantasma en la mezcla.
- **Flechas curvas**: plantilla de las cinco de la izquierda y las cuatro
  de la derecha; punta de 3,94 de largo, trazo 0,55. En los ruidos son
  simétricas; en el Random, la derecha va más alta y más lejos (igual en
  MEAN y en VARIANCE: es del diseño, se dibuja así).
- **Low / High** (minúsculas Bold, x 1,6) y **− / +** a los lados.
  En KEY, solo la flecha y el «−» de la izquierda dibujados como en MEAN;
  el «+» de KEY **no se ve en la foto** y no se dibuja. El «Low» del
  generador 1 lo tapa el mando en la foto, pero es el mismo módulo que el 2
  y se dibuja.
- **Barras**: NOISE GENERATOR 1 y 2 y RANDOM CONTROL VOLTAGE GENERATOR,
  calados en Bold (cap 4,85); la regleta de abajo, TIME BETWEEN
  **SELECTIONS** y OUTPUT RANGE, en Medium (cap 2,45).

### Grueso de letra

Anchura de los palos a media profundidad, en la foto y en el render
desenfocado igual que la foto (σ medido con los ▼): la foto da 0,94 px en
los verticales y 0,68–0,75 en los horizontales. Bold: 1,30 (demasiado).
Medium a pelo: 0,64. **Medium engordada 0,34**, con la caja de tinta
compensada para que el rótulo no crezca: verticales 0,82, horizontales
0,75–0,79, el mejor equilibrio entre los dos. Las barras de título, Bold,
como la foto.

### Marcos

Juntas de la foto de 1,1–1,5 px: se dibujan de 1,2. Horizontales cada
103,3, a 0,85 bajo la caja de cada fila de osciladores; la vertical del
centro en x 380,8 (en la foto se tuerce de 380,0 a 381,6: perspectiva).
Fila de abajo: verticales en 178,19 y 344,19; la regleta del Random, en
y 734,85 con su separación en x 510,6.

## Hecho en el generador (9-dic)

`design/panels/Panel3/generar_panel3.py` → `panel3_source.svg` →
`npm run optimize:svg` → `src/assets/panels/panel3_bg.svg` (20,8 KB, frente
a los 153 KB del de Inkscape). La web lo inyecta en línea y el service
worker lo precachea; `src/assets/panels/panel_3.svg` se quita (el original
de Inkscape se queda en `design/`).

- **Comprobación por correlación** (render a 8× contra la foto, parte a
  parte y oscilador a oscilador): la media de los 12 queda en ≤ 0,25 px en
  casi todo (el LEVEL del mando 2, 0,37; SYMMETRY no se puede medir así:
  correlación 0,42, lo tapan los mandos). Salieron corridos FREQUENCY
  (−0,25; +0,25), los signos y la flecha (−0,45; +0,23) y la palabra
  OSCILLATOR (+0,8): corregidos y vueltos a medir, ≤ 0,05. Lo que queda en cada oscilador es su deriva en la foto (hasta
  ±2 px, que no se calca).
- **Mezcla con la foto** a 2,5–5× (osciladores 1 y 12, ruidos, Random):
  sin fantasmas.
- **Test**: `tests/ui/panel3Background.test.js`: la inyección y el
  precacheo, 760×760 y `geometricPrecision`, prefijos `p3c`/`p3-`, sin
  imágenes, solo Microgramma; los doce `<use>` del oscilador en su mando 1
  (caja del slot del blueprint + la posición del mando en la caja) con un
  desplazamiento común; ▼, quesito, rótulo, flechas y signos de abajo en el
  centro de cada mando calculado del blueprint (con la fórmula de la fila
  centrada de la web; Chromium redondea a 1/64 px, así que el hueco de 12,9
  del Random queda en 12,89: tolerancia de 0,05).
- **Referencia visual** regenerada solo para el panel 3 (geometría de los
  siete, idéntica).

## Para Carlos (no se ha movido nada de la web)

1. **Paso de los mandos de los osciladores**: la serigrafía va a 54,117 y
   los mandos de la web a 54,296. El ▼ del 6.º mando queda 1,3 px a la
   izquierda de su mando. Con `knobGap` 9,12 en vez de 9,3 cuadrarían.
   ¿Se cambia?
2. **Altura de los mandos**: por el arco de los quesitos, el centro de los
   mandos reales está 1,94 px más abajo que en la web en los osciladores, y
   1,33 px más arriba en la fila de abajo. ¿Se corrige la web?
3. **Fotos sueltas**: `src/assets/panels/panel_3.jpg` (1,2 MB) y
   `panel_3.webp` (250 KB) no las usa nada de la web. ¿Se borran? (La foto
   de medir es la de `design/panels/Panel3/`.)

### La llave HI/LO contra sus rótulos (26-dic-2026)

En la foto (mediana de los doce osciladores) la tuerca de la llave queda en (112,7; 35,2), a media altura entre HI y LO
(35,2). HI y LO están dibujados donde en la foto (35,35). La llave de la web está en (113,84; 34,3): 1 px a la derecha y
1 px más arriba. Es el control, no su dibujo, y no se ha movido. Medido a ojo sobre la foto ampliada: ±0,5 px.
