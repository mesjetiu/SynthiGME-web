# Panel 2: fondo vectorial (noviembre 2026)

Notas del paso 1.4 de la hoja de ruta (fondos vectoriales). Es el segundo
panel que se pasa a vectorial, después del 7, y por el mismo método
(`module_research/panel7/fondo_vectorial.md`). El dibujo está en
`design/panels/Panel2/panel2_source.svg`. Lo genera
`design/panels/Panel2/generar_panel2.py`, y la web usa la versión optimizada,
`src/assets/panels/panel2_bg.svg` (134 KB; el fuente, 314 KB).

## Piezas comunes

Al ser el segundo panel, lo que se repetía con el 7 pasó a
`design/panels/piezas_svg.py`, y ahora lo usan los dos generadores. El SVG del 7
sale idéntico byte a byte (107 137 bytes).

| Pieza | Qué hace |
|---|---|
| `Fuente`, `fuente()`, `MG_BOLD`, `MG_MEDIUM`, `UNIVERS` | Medidas de tinta y trazos con fontTools |
| `texto()` | Microgramma como `<text>` |
| `trazos()` | Cualquier otra fuente, como `<path>` |
| `grabado()` | Rótulo grabado del secuenciador del 7 (Univers a trazos) |
| `rect`, `linea`, `polilinea`, `arco`, `capa` | Primitivas |
| `triangulo`, `punta`, `flecha_recta`, `flecha_curva` | Flechas y ▼ |
| `degradado_tornillo`, `tornillo` | El id del degradado lleva el prefijo del panel |
| `barra_titulo()` | Barra negra con el título calado. Con `palabras=[(palabra, x0, x1)…]` coloca cada palabra donde está en la foto |
| `documento()` | Cabecera del SVG con capas de Inkscape |

## Cómo se midió

Las medidas se tomaron con scripts de recorte sobre la foto, en px del panel (760 = ancho de
`design/panels/Panel2/panel_2.jpg`, 2609 px: 3,43 px de foto por px):

| Herramienta | Qué saca |
|---|---|
| Rejilla | Un recorte ampliado con una rejilla cada 1 o 5 px del panel |
| Grupos de tinta | Cajas de la tinta en una franja: palabras, ▼, números. Con un umbral de gris y un hueco máximo entre letras |
| Mezcla | La foto, el dibujo y los dos superpuestos, uno encima de otro |

El dibujo se renderiza con Chromium y las fuentes de la web. La mezcla es lo
que manda: cada rótulo se corrigió hasta que la superposición no dejaba
fantasma.

**Lección:** las posiciones leídas a ojo en un recorte sin rejilla salieron con
errores de hasta 9 px. Siempre con rejilla o midiendo la tinta.

La foto está girada unos **0,13°**: las horizontales suben ~1,5 px de izquierda
a derecha y las verticales se desplazan ~0,9 px. Las líneas del marco van por su
media.

## Tipos de letra de la foto

Cada fuente se comparó letra a letra con recortes de la foto (muestras
renderizadas con cada candidata al lado).

| Dónde | Letra | Cómo va |
|---|---|---|
| Barras de título del Synthi (OCTAVE FILTER BANK, INPUT AMPLIFIER LEVEL, EXTERNAL TREATMENT DEVICES) | Microgramma Bold | `<text>` calado en la barra |
| Rótulos de las filas de mandos (frecuencias, CHANNEL n, números, SEND / RETURN LEVEL, BAND PASS…) | Más fina que la Bold y algo más gruesa que la Medium: **Medium engordada** con un trazo de 0,22 px del mismo color | `<text>` |
| Frecuencímetro (FREQUENCY - COUNTER - TIMER, FUNCTION, RANGE…) | Microgramma Medium. El 1 está serigrafiado como una I: «IOHZ», «·IS», «IKHZ» | `<text>` |
| Gould OS300 | Una palo seco tipo Helvetica; la más cercana en `design/fonts/` es Univers 55 | Trazos (la web no la carga) |
| Logotipo GOULD | Eurostile Bold | Trazos |
| Ω del osciloscopio | Univers no la tiene: Eurostile | Trazos |

Con las letras apretadas como en la foto, el espacio de la Microgramma se queda
corto: los rótulos de varias palabras (FREQUENCY RATIO, TIME INTERVAL…) se
colocan palabra a palabra, cada una con su caja medida.

## ¿Cuadran los mandos de la web con la foto?

Se comprobó antes de dibujar, porque en el 7 no cuadraban del todo.

- Las tres filas de ocho (banco de octavas, entradas y envíos/retornos) tienen
  los ▼ de la foto en 52,6 + 93,47·k. Los mandos de la web están en
  52,75 + 93,5·k (caja x 8, ancho 744; mando 65 y hueco 28,5). Diferencia en x:
  **±0,5 px**. En y, ~1,5 px. **Cuadran: no se ha movido ningún mando.**
- Del vértice del ▼ al centro del mando hay 31,8 px en el banco de octavas
  (centro 525,5) y 34,3 px en las entradas (centro 618,5). En los envíos, el
  anillo de la foto está en 711,2–711,5.
- El ▼ de cada fila era uno dibujado y siete clones al paso de 93,5 px, como
  los canales del 7. Desde el repaso de diciembre, cada ▼ va en el centro de
  su mando más su desplazamiento medido (ver al final).

## Qué va en el fondo y qué no

| En el fondo | Lo pinta la web |
|---|---|
| Marco y separadores, barras de título, rótulos, ▼ | Los mandos del banco de octavas, las entradas y los envíos/retornos |
| Frecuencímetro: ventana roja con sus 8 cifras apagadas, rótulos y guías de FUNCTION y RANGE, BNC de RATIO/INPUT, tornillos | Selectores FUNCTION y RANGE, y las cifras encendidas del display |
| Osciloscopio: caja, bisel, capucha, chapa con sus zonas de color, todo lo serigrafiado (escalas de VOLTS/CM y TIME/CM incluidas) | El haz, en el canvas transparente encima de la pantalla |
| La retícula de la pantalla (10 × 8 divisiones de 17,1 px, subdivisiones y las líneas punteadas a ±2,5 div) | Los mandos provisionales TIME, AMP, LEVEL y el conmutador Y-T / X-Y |
| Los herrajes del Gould sin mando en la web: mandos, botones TRIGGER, BNC, conmutadores deslizantes, borne Cal | |
| Bandas oscuras de arriba y abajo, los dos agujeros tapados bajo el osciloscopio | |

Lo que **no** se ha calcado, a propósito:

- La pegatina del GME (logotipo, dirección y «Referencia») a la derecha del
  frecuencímetro. Es una etiqueta de inventario, no de la máquina, como las
  letras escritas a mano del panel 7.
- El desgaste, los reflejos y los cuerpos de los mandos.

### Mandos sin audio: placeholders en la web

Con la foto, los dos selectores del frecuencímetro y los ocho mandos de los
envíos y retornos se veían aunque la web no los tuviera. Con el dibujo
desaparecían, así que ahora son **mandos inertes**: giran, pero no hacen nada,
como los placeholders del panel 4. Sus posiciones están en el blueprint.
(Todos funcionan desde el 18-dic: `treatment_sends/` y `frequency_meter/`.)

- **FUNCTION y RANGE:** `knob-selector.svg` con centro verde, de 36 px. Su halo
  (124 % del mando, 44,5 px) es la falda transparente de la foto, de 44 px, y
  el centro, de 18 px, su capuchón.
  - Centros de la falda: (197,4, 434,5) y (376,3, 434,2). El capuchón verde
    está desplazado por la perspectiva: (192,4, 435,0).
  - Las posiciones apuntan a las guías serigrafiadas:

    | Selector | Posiciones | Arco | Paso |
    |---|---|---|---|
    | FUNCTION | FREQUENCY, PERIOD, FREQUENCY RATIO, TIME INTERVAL, UNIT COUNTER, OSC FREQUENCY | 286°–434° (±74°) | ~29,5° |
    | RANGE | 1 Hz/·01 s, 10 Hz/·1 s, 100 Hz/1 s, 1 kHz/10 s | 317°–403° (±43°) | ~29° |

  - Empiezan donde la foto: FREQUENCY y 10 Hz.
- **Envíos y retornos:** cuatro mandos blancos por módulo, del mismo tamaño que
  los de las entradas, en sus columnas, con centro en y = 711,5.

## El osciloscopio: sus mandos (aprobado, pendiente de hacer)

**Aprobado por Carlos el 8-dic, aún sin hacer**: los mandos del Gould se
respetan y los provisionales se cambian por ellos. Después irá un estudio de
la circuitería y el funcionamiento del Gould OS300 para imitarlo (ver la hoja
de ruta).

Los mandos de la web TIME, AMP y LEVEL son provisionales. Están en columna
sobre la chapa del Gould (x 383,5; y 72, 143 y 214), tapando sus rótulos. El
conmutador Y-T / X-Y está debajo del osciloscopio. La propuesta es que pasen a
ser los mandos del propio Gould, en su sitio, y quitar del dibujo el mando
pintado que ocupan:

| Mando de la web | Pasaría a ser | Centro (px del panel) | Escala en el fondo |
|---|---|---|---|
| TIME (base de tiempos) | **TIME/CM** | (566,5, 179,5) | Ya dibujada: 0,5 µs … 0,5 s, arcos de r = 33 |
| AMP (ganancia) | **VOLTS/CM** de CH1 y, si se quiere, de CH2 (dos mandos, uno por haz) | (398,3, 178,4) y (477,1, 178,4) | Ya dibujadas: 12 valores a r = 24,3 |
| LEVEL (disparo) | **Trig Level** | (530, 121,6) | Rótulo ya dibujado |
| Conmutador Y-T / X-Y | Mando **MODE** (en la chapa: CH1, Dual, CH2, X–Y, Add), o al menos sus dos posiciones Y-T / X-Y | (441,4, 118,2) | Rótulos ya dibujados |

Qué haría falta:

- Llevar al blueprint los centros, con mandos de ~22–26 px, el tamaño de los
  del Gould.
- Que TIME/CM y VOLTS/CM sean selectores por pasos. Los de la foto saltan de
  valor en valor: no son continuos.
- Quitar del generador los mandos del Gould pintados en esas posiciones.

## Lo que no cuadra (para decidir; no se ha tocado)

- Los tres mandos provisionales del osciloscopio tapan parte de la chapa del
  Gould: es lo que resolvería la propuesta de arriba.

## Repaso de diciembre: el listón del 4 y el 1 (9-dic)

Encargo: `module_research/repaso_paneles_2026-12.md`. Mismo método que el
del 7 (ver su «Repaso de diciembre»), con `design/panels/medir/` y `PANEL=2`.
**El osciloscopio no se toca** (sus mandos serán los del Gould OS300, aparte).

Centros de los mandos, los que pone la web (`tests/visual/baseline/panel-2.geom.json`):
x = 52,75 + 93,5·k; y 525,5 (banco de octavas), 618,5 (entradas) y 711,5
(envíos y retornos). Todo lo de abajo, **relativo al centro de su mando**.

### Lo que se ha visto

- **El frecuencímetro no tiene puntas de flecha.** Sus guías (FUNCTION y
  RANGE) son líneas quebradas que acaban en la falda del selector, sin
  punta (recortes a 10× y 12×). Las `punta()` del generador están en la
  chapa del Gould (↕ de Trace Rotate y de las posiciones, la ▸ de Trig
  Level): van con el osciloscopio, y no se tocan.
- **Cada fila sube hacia la derecha**, hasta 1,65 px en la columna 8: es el
  giro de ~0,13° de la foto. El dibujo ponía todos los ▼ y rótulos de una
  fila a la misma altura, así que a la derecha quedaban hasta 1,5 px bajos.
- En las columnas 3 y 4 la serigrafía va ~0,9 px a la izquierda del paso,
  en las tres filas; en la 5 y la 6, ~0,25 a la derecha.
- El ▼ de las entradas estaba 0,9 px más alto de lo que va.

### ▼ medidos

Plantilla de cada fila con `partes.py` (8 mandos, correlación 0,95–1,00) y
`ajustar_tri.py` (modelo desenfocado). `ajustar_tri.py` prueba σ desde 0,25;
con σ más pequeños el error baja: el mejor es **σ 0,16–0,2** en las tres
filas. Con él solo cambia el ancho del de octavas (6,43 → 6,52):

| Fila | cx | arriba | punta | ancho | (antes) |
|---|---|---|---|---|---|
| Banco de octavas | −0,30 | −37,75 | −32,11 | 6,52 | 0; −37,9; −31,8; 6,0 |
| Entradas | −0,18 | −39,52 | −33,73 | 6,69 | 0; −40,4; −34,3; 6,0 |
| Envíos y retornos | −0,59 | −37,95 | −32,40 | 6,54 | 0; −38,5; −32,4; 6,0 |

Desplazamiento de cada ▼ respecto al de la columna 1 (dx; dy):

| Columna | octavas | entradas | envíos/retornos |
|---|---|---|---|
| 1 | 0; 0 | 0; 0 | 0; +0,05 |
| 2 | −0,05; −0,15 | −0,25; +0,15 | +0,05; +0,05 |
| 3 | −0,35; −0,55 | −0,90; +0,20 | −0,75; +0,25 |
| 4 | −0,40; −0,90 | −0,85; 0 | −0,45; +0,25 |
| 5 | +0,20; −0,80 | +0,30; +0,05 | +0,25; −0,05 |
| 6 | +0,15; −0,85 | +0,20; −0,25 | +0,20; −0,30 |
| 7 | +0,45; −1,10 | +0,10; −0,85 | +0,20; −0,70 |
| 8 | −0,20; −1,65 | −0,30; −1,25 | −0,05; −1,00 |

### Rótulos

- **CHANNEL**: plantilla de los 8 (`partes.py`, correlación 0,94–0,98):
  tinta x −24,4…16,3, y −45,9…−42,3 (mayúscula 3,6, base −42,3).
  Desplazamientos: 2 −0,35; +0,20 · 3 −1,05; +0,30 · 4 −1,00; +0,25 ·
  5 +0,20; +0,15 · 6 +0,05; −0,15 · 7 −0,10; −0,90 · 8 −0,40; −1,35.
- **Las cifras** (frecuencias, número de canal y de envío/retorno), cada una
  por su caja de tinta (umbral mediana − 55; la caja en y se cuantiza a
  0,29 px, así que se coloca por el centro de la caja y la altura de
  mayúscula, no por el borde):

  | | centro x − mando | centro y − mando | ancho |
  |---|---|---|---|
  | 63 | −0,18 | −42,27 | 9,90 |
  | 125 | −1,49 | −42,56 | 14,27 |
  | 250 | −0,47 | −42,96 | 16,31 |
  | 500 | −0,47 | −43,17 | 16,31 |
  | 1000 | −0,91 | −43,07 | 20,68 |
  | 2000 | +0,25 | −42,97 | 22,43 |
  | 4000 | +0,69 | −43,37 | 22,14 |
  | 8000 | −0,18 | −43,92 | 22,14 |
  | CHANNEL 1…8 (la cifra) | +21,71 / +21,56 / +21,27 / +21,71 / +23,16 / +23,02 / +22,58 / +23,02 | −44,12 / −43,54 / −43,54 / −43,83 / −43,83 / −44,12 / −44,85 / −45,58 | — |
  | envíos 1–4 / retornos 1–4 | −0,76 / −0,32 / −1,48 / −1,05 · −0,32 / −0,32 / −0,47 / −0,61 | −42,62 ×4 · −42,77 / −42,77 / −43,06 / −43,50 | — |

  Altura de mayúscula: 3,5–3,8 (la cuantización no da más); se queda la
  que había, 3,7 en las frecuencias y 3,6 en el resto.

### Gruesos de letra

- Primero se probó a comparar el «área de tinta» (oscuridad integrada) de
  cada rótulo en la foto y en el render: **no sirve**, el ruido y las sombras
  de la foto suman 14–25 px² en zonas vacías, y los ▼ (de tamaño ya
  ajustado) daban razones de 1,0 a 1,5.
- Lo que sí: **la anchura de los palos a media profundidad**, con el render
  desenfocado como la foto (σ 0,18). En la plantilla de CHANNEL: palos de la
  H 0,86 / 0,90 en la foto y 0,88 / 0,87 en el render (σ 0,15) o
  0,93 (σ 0,18); palos de la N 0,74–0,77 y 0,73–0,77; diagonales 1,11–1,16 y
  1,14–1,19. Por rótulo suelto (sin plantilla), medianas: filas de mandos,
  foto 0,71–0,85 y render 0,74–0,78; frecuencímetro (Medium sin engordar),
  foto 0,62–0,69 y render 0,59–0,66.
- La diferencia foto − render cae por debajo de 0,1 px en todos (lo que el
  método no resuelve) y, sobre todo, es **la misma** en las filas y en el
  frecuencímetro: la foto hace las filas 0,14 px más gruesas que el
  frecuencímetro, y el render también. **Se quedan como estaban**: Medium
  engordada 0,22 en las filas de mandos y sus rótulos (BAND PASS…, SEND /
  RETURN LEVEL), Medium a secas en el frecuencímetro.
- Mezcla a 12–14× (CHANNEL 5, 1000, el 4 de los retornos): sin contornos
  dobles y con el mismo peso.

### Frecuencímetro

Desfase del dibujo contra la foto por correlación (render desenfocado,
σ 0,18), rótulo a rótulo: casi todo a ≤ 0,4 px. Tres se corrigen, porque la
caja de tinta dice lo mismo: FREQUENCY (la de abajo) base 428,3 → 427,6;
PERIOD 414,4 → 414,7; OSC FREQUENCY 427,6 → 427,9. Los renglones pequeños
del RANGE (IHZ ·OIS, IKHZ IOS) dan hasta 0,6, pero con correlación de 0,5:
no se tocan.

### Hecho en el generador (9-dic)

- `geometricPrecision` en la raíz.
- Ya no hay «un ▼ y siete clones al paso»: cada adorno es un dibujo en
  `<defs>` relativo al centro del mando (`p2-tri-octavas/entradas/envios`,
  `p2-channel`, `p2-frec-63` … `p2-frec-8000`, `p2-canal-1…8`,
  `p2-envio-1…4`) puesto con `<use>` en el centro de su mando (`CENTROS`)
  más su desplazamiento (`AJUSTE_OCTAVAS`, `AJUSTE_ENTRADAS`,
  `AJUSTE_ENVIOS`, las tablas de arriba). Las cifras de los envíos y los
  retornos comparten dibujo (1–4 dos veces).
- Comprobación con el render nuevo: desfase de cada mando (▼ y rótulo
  juntos) contra la foto, por correlación, **≤ 0,2 px** en los 24.
- Test: `tests/ui/panel2Background.test.js` ata cada adorno a su mando del
  blueprint (tolerancia 2 px: la serigrafía se aparta hasta 1,65) y fija la
  forma de los ▼. Referencia visual: solo `panel-2.png` (la geometría no
  cambia).
- El osciloscopio, sin tocar.
