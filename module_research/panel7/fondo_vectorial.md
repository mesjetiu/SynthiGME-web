# Panel 7: fondo vectorial (noviembre 2026)

Notas del paso 1.4 de la hoja de ruta (fondos vectoriales), escritas mientras
se hacía. El dibujo está en `design/panels/Panel7/panel7_source.svg`, lo
genera `design/panels/Panel7/generar_panel7.py` y la web usa la versión
optimizada, `src/assets/panels/panel7_bg.svg`.

## Cómo carga la web los fondos

- **Vectoriales (paneles 3, 5, 6 y ahora 7):** `app.js` llama a
  `injectInlinePanelSvgBackground(panelId, url)` (`utils/canvasBackground.js`):
  baja el SVG con `fetch` y lo mete **en línea** en un
  `<div class="panel-inline-bg">`, primer hijo del panel, al 100 % de ancho y
  alto. El CSS (`main.css`) lo pone en `position: absolute; inset: 0;
  z-index: 0` y los mandos van encima (en el panel 7, `#panel7Layout` tiene
  `z-index: 1`).
  - En línea, y no como `<img>`, por dos razones: nitidez al hacer zoom (el
    navegador lo vuelve a rasterizar a cada escala) y porque así el texto usa
    las **fuentes de la página** (`@font-face` de Microgramma en `main.css`).
    Un SVG en `<img>` no ve las fuentes de la página.
  - Al ir en línea, su `<style>` y sus `id` son globales en el documento: por
    eso `optimize-svg.mjs` pone a las clases un prefijo por panel (`p7c…`) y
    los `id` del dibujo empiezan por `p7-`.
  - `optimize-svg.mjs` quita `xmlns:xlink`: los clones van con `href` a secas
    (SVG 2), que entienden el navegador e Inkscape.
- **Fotos (paneles 1, 2, 4; antes también el 7):** `setPanelImageBackground`
  pone la foto como `background-image` del panel, estirada al 100 %. Es lo
  provisional: se borra la línea al pasar el panel a vectorial.
- **Modo canvas** (móvil o modo rendimiento): `CANVAS_BG_SVG_BY_PANEL` está
  vacío, así que no interviene; el panel 7 ni siquiera está en su lista.
- El service worker (`src/sw.js`) precachea cada fondo: `panel7_bg.svg` está
  en `CORE_ASSETS`.

## Qué va en el fondo y qué no

Criterio sacado del panel 3 (el SVG de Carlos, renderizado sin mandos): el
fondo lleva **lo serigrafiado en la chapa** (marcos, rótulos, flechas, los
▼ que señalan el cero de cada mando, escalas que no son del mando) y no lleva
nada que pinte un mando de la web.

| En el fondo | Lo pinta la web (no se dibuja) |
|---|---|
| Marco general y separadores (joysticks, secuenciador, 8 canales) | Mandos con su escala transparente (`knob-ring*.png`) |
| Placa SYNTHI 100 | Pads de los joysticks |
| Barras negras con el título calado (máscara, como el panel 3) | Interruptores y botones del secuenciador, dial Clock Rate |
| RANGE ↕ / RANGE ↔ con su ▼ | Interruptor ON/OFF de cada canal |
| Rótulos del secuenciador y sus tres regletas | Fader (ranura con pista y cursor) |
| FILTER, PAN, ▼, flechas curvas, low/high, left/right, OFF, LEVEL | |
| Escala serigrafiada del fader (0–10 a los dos lados) y su ranura | |
| Tornillos y pilotos (no tienen mando en la web) | |

Lo que **no** se ha calcado, a propósito: las letras escritas a mano junto a
los pilotos de los canales 3–8 (D, E, F, G…), el desgaste, las teclas del
secuenciador y los cuerpos de los mandos.

## Tipos de letra de la foto

Comparados letra a letra con `design/fonts/` (muestras renderizadas con cada
fuente al lado de recortes de la foto):

| Texto | Fuente | Cómo va en el SVG |
|---|---|---|
| SYNTHI 100 | Microgramma D Extended **Bold**, engordada 0,9 px (la serigrafía es más gruesa) | `<text>` |
| ELECTRONIC MUSIC STUDIOS (LONDON) LTD | Microgramma D Extended **Medium**, muy espaciada, palabra a palabra | `<text>` |
| SEQUENCER OPERATIONAL CONTROL, OUTPUT CH.n | Microgramma Bold, calada en barra negra | `<text>` en máscara |
| RANGE, FILTER, PAN, OFF, números del fader | Microgramma Bold | `<text>` |
| low, high, left, right | minúsculas de Microgramma Bold (son las de Eurostile Extended) | `<text>` |
| LEVEL, CLOCK, RATE | Microgramma Medium | `<text>` |
| Rótulos grabados del secuenciador (RECORD WHEN DOWN, MASTER RESET, KEY 1…) | **No es Microgramma**: palo seco redonda, estrecha y gruesa, de grabado. Lo más cercano: **Univers 55 estrechada ×0,87 y engordada** con un trazo de 0,42 px. B, D, F, más grandes y finas | **trazos** (`<path>`): la web no carga Univers |

Eurostile normal y Bold se descartaron para los grabados: sus O y C son
cuadradas y en la foto son redondas.

## Medidas (px del panel, 760 = ancho de la foto)

Cómo se midió: perfiles de oscuridad de la foto (`tests/visual/lineas.py` y
perfiles por franjas), recortes ampliados con rejilla y, para el canal, una
**plantilla promediada**: los 8 canales de la foto recortados a paso 85,5 px,
alineados por correlación (desvíos de −0,25 a +0,5 px en x y de −0,4 a +1 px
en y) y fundidos con la mediana, que borra el desgaste de cada uno. Después,
superposición dibujo/foto y comparación de bordes de tinta elemento a
elemento (mediana de los 8 canales): casi todo a menos de 1 px.

- **Marco:** verticales x 37,45 y 720,9; horizontales y 88,9 (en la foto, de
  87,6 a 89,9: la chapa está algo combada) y 752,8; línea sobre los canales
  y 331,0 (3 px de grueso); joysticks/secuenciador x 252,6 y 506,5.
- **Canales:** eje del canal 1 en x 80,75 (el de los mandos de la web) y paso
  85,5 px, el mismo de `layout.outputChannels.boxes`. Separadores en
  38 + 85,5·k (en la foto, a ±1,4 px de eso). Escala del fader: 10 en y 583,7
  y 0 en 697,2 (paso 11,35); números a ±16,65 del eje; ranura de y 585,9 a
  722,5, 4,5 de ancho. Piloto y 566,7; tornillo y 740,6.
- **Joysticks:** el derecho es el izquierdo desplazado 582 px (lo que separa
  sus mandos en la web, 89 → 671); en la foto los rótulos coinciden a
  ±1 px con ese desplazamiento.
- **Logo:** marco con laterales de 6–7 px y horizontales de 2–2,6;
  SYNTHI de x 375 a 579 y 100 de 603 a 700, altura de mayúscula 26. El 100
  va cifra a cifra en su caja de tinta (1 603,1–623,9; 0 630,0–661,5;
  0 668,1–699,5; huecos iguales de ~6 px), estrechadas ×0,94–0,97: encajado
  de una pieza con letter-spacing, los dos ceros se tocaban.
- **Secuenciador:** columnas en x = 269,3 + 31,43·i; regletas y 118–137,5,
  176–196 y 241–261; la de abajo está torcida (1,5 px más alta a la derecha)
  y se ha calcado así.

## Lo que no cuadra (para decidir; no se ha tocado)

La hoja de ruta daba los mandos del panel 7 por cuadrados con la foto. Con el
fondo dibujado se ve que **el secuenciador no lo está** (con la foto pasaba
más desapercibido):

| Mando | En la web | En la foto |
|---|---|---|
| 8 interruptores | x 277,6 + 29,25·i, y 167 | x ≈ 268,5 … 489 (paso ~31,5), tuerca en y ≈ 151 |
| 8 botones (24 px, redondos) | x 278,1 + 29,1·i, y 201 | teclas de ~27 px, x ≈ 269,5 … 490, y ≈ 205–237 (centro 221) |
| Clock Rate (vernier de 30 px) | (380, 236), encima de RESET SEQUENCE | dial de ~54 px con centro ≈ (380, 290), a la derecha de CLOCK RATE |

Y en los canales, el fader de la web (pista de y 579 a 704, carcasa de 574 a
709) es más corto que la ranura real (585,9–722,5) y su carcasa tapa LEVEL y
la raya del 10; por debajo asoma el final de la ranura.

## Repaso de diciembre: el listón del 4 y el 1 (8 y 9-dic)

Encargo: `module_research/repaso_paneles_2026-12.md`. Medido el 8 y
**llevado al generador el 9** (ver «Hecho en el generador», al final). Las plantillas y ajustes
se hicieron con `design/panels/medir/` (`PANEL=7`): `partes.py` con los
grupos de abajo, `ajustar_tri.py`, `ajustar_flecha.py`, `ajustar_doble.py` y
`cajas_plantilla.py`. Coordenadas **relativas al centro del mando del
blueprint**: Filter (80,75 + 85,5·k; 386), Pan (80,75 + 85,5·k; 469), Range
de los joysticks (89 y 671; 200,5 el vertical, 283,5 el horizontal).

### Lo que se ha visto

- **La serigrafía de los canales no va al paso de 85,5.** La ranura del
  fader (los agujeros) sí, a ±0,5 px; la tinta de los canales 5–8 está
  ~1,7 px a la izquierda y hasta 2 px más abajo. Por eso FILTER y PAN y su
  ▼ «salían corridos»: el clon común al paso no puede cuadrar con todos.
  Los separadores también se apartan del paso: medidos en
  37,43 / 123,80 / 210,09 / 294,56 / 379,58 / 464,31 / 549,92 / 635,34 /
  721,14 (y 500–560; grosor 1,8–2,1).
- **FILTER y PAN no están a la misma distancia de su mando**: PAN, ~0,9 px
  más arriba que FILTER; el ▼ de Pan, ~1 px más arriba que el de Filter.
  (Los mandos están a 83 px; el dibujo ponía el grupo de PAN a +82.)
- **Las flechas de low/high y left/right son como las del 4**: tallo curvo
  y punta larga (~7,9 px) cóncava, no la punta corta que había.
- **Las minúsculas no son más finas: son más pequeñas.** Altura de la x
  2,6 (el dibujo tenía 3,1). Grueso del trazo (anchura a media altura en la
  plantilla): l de low 1,0, h de high 1,1, l de left 0,9; Microgramma Bold a
  2,6 de x da 0,97, la Medium engordada 0,32 da 0,73. **Siguen en Bold**, a
  su tamaño. Las mayúsculas: I y F de FILTER 1,3–1,4, P de PAN 1,3, R de
  RANGE 1,5; la Bold a 4,45 de mayúscula da 1,42: **Bold**, como estaban.
  Comprobarlo en la mezcla con la foto.
- low/high: base 1,3 px más arriba de lo dibujado (30,8 bajo el mando, no
  32,1).
- El joystick derecho está ~1,2 px más abajo que el izquierdo en la foto
  (el clon a +582 lo ponía a la misma altura).

### Piezas ajustadas (en el marco del canal 1 / del joystick izquierdo)

- **▼ de Filter y Pan** (una plantilla de los 16): x +0,38, de −36,55 a
  −30,7 (punta), 6,8 de ancho; desenfoque 0,25.
- **▼ de Range** (los 4): x −0,82, de −37,18 a −30,75, 7,3 de ancho.
- **Flecha izquierda** (`flecha_grabada`): cola (−34,97; 11,01), control
  (−33,62; 16,92), vértice (−27,65; 24,96), eje 54,9°, largo 7,86, barbas
  2,47 / 2,08, muesca 0,27, tallo 0,58.
- **Flecha derecha**: cola (34,98; 11,5), control (33,66; 16,73), vértice
  (28,09; 25,09), eje 123,0°, largo 7,98, barbas 2,37 / 2,31, muesca 0,30,
  tallo 0,50.
- **Doble vertical** (junto al Range de arriba): recta, puntas
  (22,15; −52,7) y (22,06; −32,8); cabeza de arriba largo 8,42, semiancho
  2,10, muesca 0,28; de abajo 7,43 / 2,31 / 0,25; tallo 0,86.
- **Doble horizontal** (junto al de abajo): puntas (12,6; −41,6) y
  (33,09; −41,82); izquierda 7,57 / 2,09 / 0,21; derecha 7,90 / 2,14 / 0,25;
  tallo 0,76.
- **Rótulos** (cajas de tinta, umbral mediana − 55): FILTER x −15,0…16,3,
  y −43,35…−38,85; PAN −9,2…10,0, y −44,2…−39,6 (en el marco del Pan del
  canal 1); RANGE −24,25…9,95, y −44,35…−39,6. low −28,0…−16,5 (ascendente
  27,5, x 28,2, base 30,8); high 17,2…31,1 (27,8 – 32,2 con la g); left
  −28,4…−16,4 (27,3 – 31,0); right 17,4…33,0 (27,4 – 31,8).

### Desplazamiento de cada parte (dx; dy), por correlación

▼ y flechas, contra la plantilla común de los 16 mandos; rótulos y
minúsculas, contra la de su tipo (Filter o Pan), cuyo origen es el canal 1.

| Mando | ▼ | flecha izq. | flecha der. | rótulo | minúscula izq. | minúscula der. |
|---|---|---|---|---|---|---|
| ch1.filter | 0; −0,05 | −0,05; −0,05 | 0; 0 | 0; 0 | 0; 0 | 0; 0 |
| ch1.pan | −0,20; −0,85 | −0,30; −1,00 | +0,20; −1,00 | 0; 0 | 0; 0 | 0; 0 |
| ch2.filter | +1,20; +0,45 | +0,85; +0,05 | +0,30; +0,65 | +1,20; +0,60 | +1,30; +0,30 | +1,10; +0,15 |
| ch2.pan | +0,35; −0,65 | +0,55; −0,60 | +0,25; −0,35 | +0,70; +0,30 | +0,90; −0,15 | +1,15; +0,05 |
| ch3.filter | +0,60; +0,85 | +1,60; +0,30 | +0,10; +0,80 | +0,55; +1,25 | +1,60; +0,95 | +0,80; +0,40 |
| ch3.pan | +0,55; −0,60 | +1,60; −0,60 | +0,15; −0,45 | +1,30; +0,50 | +1,45; −0,30 | +0,60; −0,25 |
| ch4.filter | −0,70; +1,10 | +0,25; +0,70 | −1,75; +1,10 | −0,40; +1,40 | −0,20; +1,10 | −0,20; +0,75 |
| ch4.pan | −0,75; −0,35 | +0,70; −0,30 | −0,95; −0,35 | −0,25; +0,50 | +0,40; −0,35 | +0,10; −0,15 |
| ch5.filter | −1,75; +1,40 | −1,00; +0,25 | −2,10; +0,60 | −1,80; +1,65 | −1,00; +1,35 | −1,40; +1,00 |
| ch5.pan | −1,70; −0,15 | −0,35; −0,40 | −2,15; +0,30 | −1,10; +0,90 | −0,70; −0,30 | −0,90; +0,45 |
| ch6.filter | −1,55; +1,50 | −1,70; +0,75 | −2,20; +0,45 | −1,65; +1,60 | −1,90; +1,80 | −1,75; +1,55 |
| ch6.pan | −2,15; +0,25 | −1,35; +0,15 | −1,60; −0,20 | −1,70; +0,90 | −1,20; +0,40 | −0,65; +0,80 |
| ch7.filter | −1,70; +1,30 | −1,50; +0,85 | −1,15; +0,75 | −1,30; +1,35 | −0,70; +2,20 | −1,90; +1,50 |
| ch7.pan | −1,70; +0,35 | −1,10; −0,15 | −0,85; −0,25 | −1,15; +1,10 | −0,95; +0,70 | −1,00; +0,95 |
| ch8.filter | −1,30; +1,00 | −1,25; +0,75 | −1,35; +0,85 | −1,50; +1,00 | −1,50; +2,20 | −1,70; +2,00 |
| ch8.pan | −1,30; +0,40 | −1,00; 0 | −1,30; −0,10 | −0,95; +0,90 | −1,60; +0,50 | −1,00; +1,00 |

Joystick derecho, respecto al izquierdo: vertical ▼ +0,20; +1,25, RANGE
−0,40; +1,25, flecha −0,25; +1,95; horizontal ▼ +0,05; +1,15, RANGE
−0,20; +1,35, flecha +0,55; +1,05.

Parte baja de cada canal (centro en el eje del canal, y 640), contra el 1:
OFF hasta +1,9 (canal 3), LEVEL hasta +1,35 en y (6–8), escala hasta
±1,25; la del canal 1 correlaciona mal (0,37: el fader de la foto la tapa).
Desplazamientos (OFF | LEVEL | escala izq. | escala der.): 2: +0,75;−0,10 |
+0,55;+0,20 | +0,50;−0,15 | +0,60;0 · 3: +1,90;−0,55 | +0,85;+0,25 |
+0,80;−0,35 | +0,60;−0,10 · 4: +0,10;−0,40 | +0,05;−0,10 | +0,95;−0,45 |
+0,30;−0,15 · 5: −0,40;+0,05 | −0,05;+0,85 | +0,05;−0,35 | 0;+0,05 ·
6: −0,40;+0,45 | −0,40;+1,35 | −1,00;+0,25 | +1,25;+0,65 · 7: −0,50;+0,50 |
−0,20;+1,35 | +0,50;+0,40 | +0,35;+0,75 · 8: +0,35;+0,35 | +0,10;+1,30 |
+0,25;+0,50 | +0,10;+0,85.

### Hecho en el generador (9-dic)

- `geometricPrecision` en la raíz.
- Ya no hay «un canal y siete clones» ni «joystick derecho = izquierdo a
  +582»: cada adorno es un dibujo en `<defs>` (`p7-tri`, `p7-flecha-izq/der`,
  `p7-filter`, `p7-pan`, `p7-low/high/left/right`, `p7-off`, `p7-level`,
  `p7-escala-izq/der`, `p7-range-tri`, `p7-range`, `p7-doble-v/h`) puesto con
  `<use>` en el centro de su mando (`CENTROS`) más su desplazamiento
  (`AJUSTE_CANALES`, `AJUSTE_FADER`, `AJUSTE_RANGE`, las tablas de arriba).
- Ranura, piloto y tornillo de cada canal (`p7-agujeros`) van **justo al
  paso**: son agujeros de la chapa, y la ranura sí va al paso.
- Separadores de los canales, cada uno en su x medida.
- `flecha_grabada` y la nueva `flecha_doble` pasan a `piezas_svg.py` (los
  paneles 1 y 4 llevan aún su copia; no se han regenerado).
- OFF y LEVEL, medidos de nuevo en su plantilla: OFF −7,9…6,6, base −91,0,
  mayúscula 3,7 (Bold); LEVEL −12,0…11,8, base −61,45, mayúscula 3,65
  (Medium). La escala del fader se queda como estaba, que es la que sigue el
  fader de la web; la raya del 10 va partida en dos mitades, una con cada
  escala.
- Minúsculas en Bold de x 2,6, base 30,8 (low/high) y 31,0 (left/right).
  Ojo: en low la ascendente mide 3,3 sobre la base y en la fuente, 3,67; se
  ha colocado por la base y la anchura, no por la ascendente.
- Mezcla con la foto (canales 1 y 6 a 6×; flechas y minúsculas de 1, 2, 7
  y 8 a 10×; los cuatro RANGE a 7×; OFF/LEVEL/10 de 1, 3, 6 y 8 a 5×): sin
  contornos dobles. FILTER y PAN ya no salen corridos.
- Test: `tests/ui/panel7Background.test.js` ata cada adorno a su mando
  (tolerancia 3 px: la serigrafía se aparta hasta 2,6), los agujeros al
  paso exacto y comprueba la forma de las flechas. Referencia visual: solo
  `panel-output.png`.
