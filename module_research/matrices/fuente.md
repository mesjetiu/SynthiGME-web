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
