# Matrices (paneles 5 y 6): la letra de los números y rótulos

Paso 4 del repaso de los fondos (`module_research/repaso_paneles_2026-12.md`).
Encargo de Carlos (9-dic-2026): «Haz lo que tengas que hacer con el tema de
las fuentes, lo que sea mejor. Si se puede poner la fuente, se pone. Si hay
que dibujar, crear nuestras fuentes, las creamos». Notas escritas mientras se
hace.

## Lo que había de verdad (no era Nubolts)

- `panel5_bg.svg`: **434 `<text>` en `font-family:sans-serif` negrita**
  (clases `p5c14`/`p5c15`/`p5c20`…, 1,23 u; algunos de 0,92 y 1,06 u). La web
  no declara ninguna fuente para eso: cada máquina pone su sans-serif (aquí,
  Noto Sans Bold; en Inkscape, en el equipo donde se dibujó, DejaVu Sans
  Bold). Las cajas de tinta y el centrado cambian de una a otra.
- **Nubolts Rounded Free** solo estaba en el título «AUDIO SIGNALS» (y
  «CONTROL VOLTAGES» en el 6), y ya iba **a trazos**: no dependía de nada.
- `panel6_bg.svg`: **ningún `<text>`**; los 439 rótulos van a trazos
  (convertidos en Inkscape desde DejaVu Sans Bold), mezclados con las líneas
  (694 `<path>`, 448 KB). El fuente (`panel6_source.svg`) sí los tiene como
  `<text>` en `sans-serif`.
- Los textos verticales están **girados** (−89,2° a −90,4°, cada uno distinto)
  en los dos paneles.

## La foto

No hay `panel_5.jpg` como en los demás paneles: la única foto de una matriz
va **incrustada** en `design/panels/Panel5/panel5_source.svg` (capa «Capa
foto», 3936 × 3512, estirada a 211,02 × 209,02 u desde (−0,152; 0,025) del
viewBox). Es la **matriz de audio**. El fuente del 6 lleva incrustada **la
misma foto** (bit a bit): de la matriz de control no hay foto; se dibujó
sobre la del 5.

## Qué letra lleva la chapa

Mirado a 5–10× (`rejilla`/recortes de la foto alineada al cuadrado del panel):

- **«AUDIO SIGNALS»** es **Microgramma** extendida (O y D cuadradas), como
  el resto de paneles. No Nubolts.
- **Todo lo demás** (cabeceras, subrótulos, números, «Pulse/Triangle»,
  «Sine/Saw») es una **palo seco neogrotesca**, de **peso medio-ligero** y
  con **mucho espaciado** entre letras (≈0,3 em): O y C redondas, R de pata
  recta en diagonal, 1 con banderola y sin pie, 4 cerrado, 6 y 9 de asta
  curva. Es la rotulación de grabador/serigrafía típica de EMS. No es
  Microgramma ni Nubolts, y desde luego no la sans-serif negrita y apretada
  del dibujo.
- Los **rótulos verticales van con las letras apiladas**, de pie, una debajo
  de otra (E/C/H/O, C/L/O/C/K, F/O/R/W/A/R/D…), alineadas arriba; no
  girados. «PITCH TO VOLTAGE» lleva «TO» en horizontal.

La resolución de la foto (≈18 px de foto por unidad; una cifra mide ≈12 px
de alto) no da para identificar la familia exacta: sí para medir proporciones,
espaciado y grueso, y para descartar.

## Comparación de fuentes contra la foto

Herramienta: para cada palabra de cabecera limpia de la foto (19 palabras en
mayúsculas), se busca su caja de tinta, se dibuja la palabra en cada fuente
con su alto de mayúscula y el espaciado que la deja del ancho medido, se
desenfoca como la foto y se mide la correlación (lo mejor entre σ y
desplazamientos de ±0,5 px). Primera pasada (sin engordar), media de las 19:

| Fuente | Licencia | Correlación |
|---|---|---|
| Roboto 600 / 500 / 400 | OFL 1.1 | 0,689 / 0,686 / 0,671 |
| Fira Sans Medium / Regular | OFL 1.1 | 0,677 / 0,672 |
| Hanken Grotesk 600 | OFL | 0,660 |
| IBM Plex Sans 600 / 500 | OFL | 0,656 / 0,652 |
| Inter 600 / 500 / 400 | OFL | 0,649 / 0,644 / 0,636 |
| DejaVu Sans | Bitstream Vera | 0,613 |
| Univers 55 (la que ya se usa a trazos en 2, 4 y 7) | **comercial** | 0,601 |
| DejaVu Sans Bold (la del dibujo) | Bitstream Vera | 0,592 |
| Nimbus Sans (Helvetica) | AGPL/GPL | 0,579 |
| Liberation Sans (Arial) | OFL | 0,502 |

Segunda pasada dejando engordar la letra (para separar forma de grueso):
**engordar no mejora a ninguna** (Univers 0,600; Roboto 400 0,664; Fira
0,671): lo que las separa es la **forma y las proporciones**, no el grueso.
A ojo, palabra contra palabra: la chapa tiene la E, la S y la N **anchas** y
las cifras redondas y abiertas; Roboto es la que más se le acerca; Fira es
humanista (más estrecha y caligráfica), Univers e Inter, más estrechas.

## Decisión

**Roboto (OFL 1.1), a trazos**, generada desde una tabla de rótulos.

- **Por qué Roboto**: la que mejor puntúa contra la foto (mejor que Univers,
  la que ya se usa a trazos en otros paneles) y con licencia libre sin
  dudas. Ficheros y licencia en `design/fonts/roboto/`. Peso: 500 o 400, se
  decide en la mezcla con la foto (la puntuación da 500 ≈ 600 > 400 por
  poco).
- **Por qué a trazos y no woff2 cargada por la web**: es el criterio del
  listón (punto 6: «rótulos que no son Microgramma, a trazos y estirados a
  la tinta medida»); sale idéntica en todas las máquinas, sin esperar a que
  cargue una fuente, sin el espaciado de Chrome en letras pequeñas (el
  problema que obligó a `geometricPrecision`), y el fuente se puede abrir en
  Inkscape sin tener la fuente instalada. Con cada glifo una sola vez en
  `<defs>` y `<use>` por letra, el SVG queda pequeño (el 6 actual, con los
  rótulos convertidos a curvas uno a uno, pesa 448 KB).
- **Dibujar glifos propios**: no hace falta. A esta resolución de la foto no
  se podrían medir con más fidelidad que la de una neogrotesca libre ya
  hecha.
- **«AUDIO SIGNALS» / «CONTROL VOLTAGES»**: Microgramma, como `<text>` (la
  web la carga), con el alto y el ancho de la tinta de la foto.
- **Verticales**: letras apiladas, de pie, como en la chapa. En el 6 **no hay
  foto**: se hace igual por analogía (mismo fabricante, misma serie, y el 6
  se dibujó sobre la foto del 5); queda señalado para que Carlos lo mire.
- Los **pines no se mueven**, ni ninguna línea de la rejilla.

## Medidas ya tomadas en la foto (unidades del viewBox de 210)

- La foto alineada: `design/panels/Panel5/panel_5.jpg` (3800 px, la saca
  `design/panels/medir/foto_matriz.py`), así que las herramientas de
  `design/panels/medir/` funcionan con `PANEL=5`. Para el 6 no hay foto.
- Centros: los del dibujo, calculados con las métricas de **DejaVu Sans
  Bold** (con la que se maquetó en Inkscape), coinciden con la tinta de la
  foto de media a 0,09 u en x y 0,04 u en y (232 rótulos limpios): sirven
  de base. Las cifras de las filas y columnas de numeración, además, al
  centro de su casilla (entre sus líneas), como en un plano.
- Alto de tinta (mediana): cabeceras en mayúsculas ≈ 0,88 u; subrótulos
  (A, B, 1, 2, 3 de la fila de arriba) ≈ 0,80–0,83 u; números de columna
  (fila de y ≈ 23) ≈ 0,66 u. Los demás, por medir (los números de los
  costados salen ruidosos por las líneas: medir con plantillas).
- Espaciado: muy abierto, ≈ 0,3 em en las cabeceras; las cifras de un
  número, más juntas (≈ 0,05 em). Por medir con detalle, por clase.

## Herramientas nuevas (`design/panels/medir/`)

| Herramienta | Para qué |
|---|---|
| `foto_matriz.py` | saca la foto incrustada en el fuente del 5 y la alinea al cuadrado del panel |
| `cajas_texto.mjs` | caja (getBBox), posición, giro y clase de cada `<text>` de un SVG |
| `comparar_fuentes.py` | puntúa fuentes candidatas contra la tinta de la foto, palabra a palabra |


## Licencias (lo que se puede y no se puede)

- **Univers 55** (`design/fonts/Univers 55 Roman/`): Adobe/Linotype,
  comercial; el fichero lleva «All Rights Reserved». No se puede cargar como
  woff2 en un repo público. Que esté el `.otf` en `design/fonts/` de un repo
  público ya es un problema aparte (también Microgramma y Eurostile): se le
  señala a Carlos, no se toca aquí.
- **Nubolts Rounded Free**: descartada sin más: no es la letra de la chapa.
- Las candidatas OFL (Roboto, Fira, Inter, IBM Plex, Hanken…) permiten
  incrustar, modificar y redistribuir, con su `OFL.txt` al lado del fichero.

## Hecho: generador, medidas y comprobación (9-dic)

`design/panels/Matrices/`:

- `extraer_rotulos.py` sacó **una vez** la tabla de rótulos
  (`rotulos_panel5.json`, `rotulos_panel6.json`: texto, clase, centro; en los
  apilados, sus líneas y su arranque) de los fuentes de antes (commit
  258cb76c), con los centros de tinta de DejaVu Sans Bold. Ya no se puede
  volver a correr sobre los fuentes de ahora (no tienen `<text>`): la tabla es
  el dato.
- `generar_matrices.py` quita de los fuentes los `<text>`, el `flowRoot` vacío
  del 6 y el título en Nubolts, y añade la capa «rótulos (generado)»: los
  glifos de Roboto una vez en `<defs>` (`p5g…`/`p6g…`, con la mayúscula de 100
  de alto), un `<g transform="translate(…) scale(…)">` por rótulo y un
  `<use href>` por letra; el título, en Microgramma como `<text>`. Pone
  `text-rendering="geometricPrecision"` en la raíz. La foto y las líneas no se
  tocan. `optimize-svg` conserva `<defs>`, `<use>` e ids (los referenciados).
  Pesan 104 KB (el 5; antes 64 KB, con la letra del sistema) y 109 KB (el 6;
  antes 448 KB, con cada rótulo convertido a curvas).

### Medidas (unidades del viewBox de 210)

| Clase | Qué | Alto de mayúscula | Espaciado |
|---|---|---|---|
| `cab` | cabeceras y nombres de los módulos | 0,86 | 0,10 em |
| `sub` | A, B, 1, 2, 3… de la cabecera | 0,80 | 0,17 em |
| `col` | numeración de columnas | 0,64 | 0,25 em |
| `fila` | numeración de filas | 0,62 | 0,25 em |
| `subnum` | 1…8 de cada grupo de filas | 0,78 | — |
| `peq` | Sine/Saw, Pulse/Triangle, Voltage A… | 0,66 | 0,15 em |
| `med` | Key 4, Clock | 0,66 | 0,05 em |
| `apilado` | letras apiladas | 0,80 | paso 1,06 u |

- Altos, por la tinta (umbral a media altura entre fondo y tinta, mediana de
  cada clase); espaciados, de los anchos medidos frente a Roboto a ese alto.
  Lo comprobé en la mezcla a 14–30×: cabeceras, números y apilados casan en
  sitio, alto y ancho. Los pequeños están muy desvaídos en la foto: medidos a
  ojo en la mezcla (en la foto son más anchos que en el dibujo).
- Se probó a ajustarlo todo por correlación (`medir/ajustar_rotulos.py`):
  sirve para el sitio (desplazamientos de ±0,05 u), pero **el alto sale
  sesgado** con el desenfoque supuesto (0,78 / 0,74 / 0,66 con σ 1 / 1,5 / 2
  en los apilados) y con el espaciado (en los números de dos cifras, alto y
  espaciado se compensan): para el tamaño manda la tinta.
- **Peso: Regular (400).** En la mezcla a 30× el Medium es más grueso que la
  chapa (y engordar no hace falta).
- **Apilados**: alto 0,80 y paso 1,06 (medidos en OSCILLOSCOPE, FREQUENCY
  METER, CLOCK…). Un espacio, una línea en blanco (FILTER · BANK, FREQUENCY ·
  METER, como en la chapa). Dos a medida: ECHO A D L (E C H O, una en blanco y
  A D L a 1,4 pasos) y PITCH TO VOLTAGE («TO» en horizontal a 5,5 pasos y
  VOLTAGE desde el 7). Arranques del 5, medidos en la foto.
- **Título**: Microgramma Medium, mayúscula 1,10, centrado en x = 12,75, bases
  9,86 y 15,17; espaciado, el que deja AUDIO y SIGNALS de su ancho en la foto
  (7,76 y 10,83 u), la media de los dos. CONTROL VOLTAGES, igual.
- **Normalizado «como los planos»**: la numeración de filas y columnas, al
  centro de su casilla entre sus líneas; los 1…8 de cada grupo, a la altura de
  su fila; los subrótulos de una fila, a la misma altura; los nombres de la
  columna izquierda, **alineados a la izquierda** (así van en la chapa y en el
  dibujo; centrados con Roboto se corrían) en dos márgenes por panel (los
  largos, OSCILLATOR…, más a la izquierda), cada uno a la mediana de los suyos.

### El 6: lienzo corregido

El fuente del 6 tenía el lienzo de 210,27 × 210,14 y las capas desplazadas
(0,086; 0,094); el `panel6_bg.svg` que publicaba la web (convertido aparte en
Inkscape) era de 210 × 210 sin desplazar. Regenerado tal cual, la rejilla se
habría movido y encogido un 0,1 %. El generador deja el fuente como lo
publicado (`normalizar_6`), y la tabla se sacó en esas coordenadas. Las líneas
de los dos paneles son **exactamente** las de antes (el test lo fija con una
huella de sus trazados) y `visual:compare` da la geometría idéntica: solo
cambian los píxeles de las letras.

### Comprobado

- Test `tests/ui/matricesBackground.test.js`: ninguna `font-family` que no sea
  Microgramma, `geometricPrecision`, un `<use>` por letra hacia glifos de
  `<defs>` con el prefijo del panel, nada girado, numeración en su casilla y
  las líneas de antes.
- `npm test` entero en verde; referencia visual regenerada solo para
  `panel-5.*` y `panel-6.*`.

### Para Carlos

- **El 6 no tiene foto**: los verticales van apilados por analogía con el 5.
  Los de los envolventes (MIX, DELAY, KEY, ATTACK, DECAY, SUSTAIN, RELEASE),
  con un mismo arranque (el que deja RELEASE/SUSTAIN encima de la fila de
  casillas); KEY del secuenciador, arriba con las columnas A·C·E y B·D·F;
  SEQUENCER, OSCILLOSCOPE y BUFFER / INVERTOR, a 1 u del marco (más arriba
  tocan el marco; más abajo SEQUENCER pisa VOLTAGE INPUT). BUFFER / INVERTOR
  lleva la barra en su línea. Si alguien tiene una foto de la matriz de
  control, se mide y se corrige en la tabla.
- **Erratas**: la foto no enseña ninguna clara. Una duda: «(LOW PASS)» y
  «[X]» llevan en el dibujo paréntesis y corchetes, y en la foto parecen el
  mismo signo (barras casi rectas); se dejan como estaban.
- **Licencias, asunto aparte**: en `design/fonts/` de este repo público están
  los ficheros comerciales de Univers 55, Microgramma y Eurostile, y la web
  sirve la Microgramma en woff2. Es decisión suya; aquí no se ha tocado.
