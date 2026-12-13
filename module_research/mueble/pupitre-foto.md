# El pupitre como imagen, con la textura de las fotos — cuaderno de trabajo

> **Fase C, paso 2 (el lienzo) hecho pero EMPEORA el rendimiento: ver «Medido con el lienzo» y su relevo, al final.**
>
> **Antes de seguir con el pupitre: las proporciones reales de cada panel**
> (fase A hecha; fase B a medias, **parada por la revisión de Carlos**: ver
> «Revisión: lo medido»; antes,
> «Fase B: decidido y plan»).
> (encargo de Carlos, 12-dic-2026). Ver «Encargo nuevo», más abajo.

Arreglo 3 del plan «Firefox fluido» (`ESTRATEGIA-PLATAFORMAS.md`, «Decidido:
el pupitre como imagen, con la textura de las fotos»). Rama `pupitre-imagen`.
Este fichero es el cuaderno: lo que se va decidiendo y midiendo, mientras se
hace. Las cifras finales, antes y después, van a `ESTRATEGIA-PLATAFORMAS.md`.

## Estado (12-dic-2026, primera conversación)

Hecho:

- **Línea base** medida (main en `970876f8`, sin tocar): `medir-pip.mjs`,
  `WEB=src`, `MODOS=normal`, 3 pasadas, las dos vistas y los dos navegadores,
  en `casa` con Xvfb y sin GPU. CSV:
  `scripts/perf/escritorio/resultados-2026-12-12-pupitre-antes-mueble.csv` y
  `-antes-plana.csv`. Medianas (fps, arrastre ida / vuelta, zoom acercar / alejar):

  | Navegador | Vista | PiP | Arrastre | Zoom |
  |---|---|---|---|---|
  | Firefox | mueble | panel 2 | 18,8 / 18,3 | 16,0 / 18,0 |
  | Firefox | mueble | panel 5 | 18,9 / 18,2 | 18,7 / 19,2 |
  | Firefox | plana | panel 2 | 38,7 / 37,7 | 30,8 / 32,1 |
  | Firefox | plana | panel 5 | 58,4 / 55,4 | 35,0 / 44,6 |
  | Chromium | mueble | panel 2 | 33,9 / 33,3 | 31,8 / 31,6 |
  | Chromium | mueble | panel 5 | 33,4 / 33,7 | 33,6 / 32,3 |
  | Chromium | plana | panel 2 | 60 / 60 | 54,3 / 51,2 |
  | Chromium | plana | panel 5 | 60 / 60 | 59 / 59 |

  Falta la línea base de `npm run perf:ui -- ambos --comprobar` (sobre
  `docs/`, que aún es la de main: se puede medir en cualquier momento antes de
  recompilar).
- **Enderezado del pupitre** a partir de `fotos/00_conjunto.jpg`:
  `design/mueble/foto/rectificar_pupitre.py` (homografía desde las cuatro
  esquinas de la matriz 6, supuesta cuadrada y puesta en su hueco) y
  `design/mueble/foto/rejilla.py` (recorte con rejilla de coordenadas, para
  leer esquinas a ojo). Los originales de 4000 px están fuera del repo; el
  generador usa los de 1600 de `fotos/`, para que cualquiera pueda rehacerlo.

## Decidido: cómo se monta (arquitectura)

**Un solo `<canvas>` bajo la perspectiva** en vez de los tres paneles vivos y
la pieza `mueble_pupitre.svg`:

1. **Fondo fijo** (se pinta una vez): la textura fotográfica del pupitre
   desplegado (cuero, bandeja, costados de madera, sombras de las placas),
   una imagen generada por un script reproducible, más el fondo vectorial de
   cada placa.
2. **El estado de cada panel**, pintado encima por un **pintor genérico** que
   recorre el DOM vivo del panel y dibuja lo visible: `<img>` (fondos, aros
   de los mandos, interruptores, rejilla de la matriz), `<svg>` en línea
   (serializado a imagen y cacheado por contenido), cajas con color de fondo
   y `border-radius` (pines, pilotos), y los casos especiales que no se
   pueden leer como caja (el asa de los faders: `<input type=range>`, se
   coloca por su valor). Las posiciones salen del layout (`offsetLeft/Top`,
   que ignoran transformaciones) y las transformaciones de cada antepasado
   (`getComputedStyle().transform` con su `transform-origin`), compuestas en
   una `DOMMatrix` 2D. Genérico a propósito: lo que el DOM enseña, sale, sin
   un pintor por módulo que se quede desfasado.
3. **Cuándo se repinta**: un `MutationObserver` por panel (atributos `style`
   y `class`, hijos) más los eventos `input`/`change`, agrupados en un
   `requestAnimationFrame` y con un tope de frecuencia. En el mueble no se
   maneja nada, así que solo cambia por OSC, MIDI, cargar un patch o
   reiniciar. Un panel que está desplegado en PiP no se pinta: se ve el hueco
   (`#pip-placeholder-…`), como ahora.
4. **Los paneles vivos siguen en su sitio, con la perspectiva**, como cajas
   para el toque (tocar → PiP, sin cambiar `muebleView.js` ni `pipManager`),
   pero transparentes y con `content-visibility: hidden`: su contenido no se
   pinta ni se recorre. Si el navegador no lo soporta, se pinta el panel vivo
   encima del canvas, igual que hoy: más lento, pero bien. **A comprobar en
   los dos navegadores**: que leer `offsetLeft` dentro de un panel con
   `content-visibility: hidden` fuerza el layout y da cifras buenas.
5. Bajo la perspectiva quedan: el canvas, el reposabrazos (`<img>`), los tres
   paneles vacíos y los huecos de los desplegados.
6. **Resolución**: escala 1 (3394 × 800 px el pupitre desplegado). Carlos:
   «no importa que la resolución no sea grandísima».

Por qué no otras salidas: SVG con `foreignObject` (genérico, pero frágil con
fuentes, imágenes externas y `<input>`, y lento con miles de nodos);
`-moz-element()` solo existe en Firefox y se repinta igual; un pintor por
módulo duplica el dibujo de cada mando y se desfasa.

Tests que tienen que fijarlo: cuántos elementos quedan bajo la perspectiva
del pupitre; que el estado (pines, mandos, interruptores, faders) se ve en el
canvas (comparar el canvas con la captura del panel vivo, con tolerancia);
que tocar un panel del pupitre lo despliega; que el canvas se repinta al
cambiar un valor por programa.

## Lo que dicen las fotos del pupitre

Enderezado (`rectificar_pupitre.py`; coordenadas del pupitre desplegado, en px
de la web, la matriz 6 puesta en x 1737–2497, y 16–776). Leído a ojo, con
`rejilla.py`, y **sin corregir la distorsión del objetivo** (pesa en los
bordes de la foto): a afinar.

- Todo el pupitre es **cuero negro**; las placas van **apoyadas encima**, sin
  marco propio: solo su canto y una sombra fina. No hay separador de madera
  entre la matriz 6 y el panel 7: un hueco de ~13 px.
- **Matriz 5**: x ≈ 355–1150, y ≈ 0–785 (≈ 795 de ancho: la distorsión del
  borde izquierdo, o la placa no es igual que la 6; las placas se dejan
  vectoriales y cuadradas, 760).
- **Cuero del centro** con la **bandeja** (compartimentos, al fondo): entre
  1150 y 1737, unos 590 px, más estrecho que un panel.
- **Panel 7**: x ≈ 2510–3205, y ≈ 0–775 (≈ 700 × 775: parece más alto que
  ancho; en la web es 760 × 760).
- **Borde de delante** del pupitre (donde empieza el reposabrazos, que es un
  rollo grande de cuero acolchado): y ≈ 800.
- Las columnas del pupitre **no casan con las del armario**: la matriz 5 cae
  bajo el panel 1 y algo del 2; el cuero, bajo el 2; la 6, bajo el 3; el 7,
  bajo el 4.

Pregunta abierta (Carlos pidió «ver cómo está colocado cada panel
exactamente y las proporciones y distancias entre ellos»): mover los huecos
del pupitre a lo que dice la foto (cuero central más estrecho, sin
separador entre 6 y 7) cambia `proporciones.json` y la geometría; las placas
siguen siendo de 760. Propuesta: sí, con un `pupitre.huecos` en
`proporciones.json` (x de cada placa), y afinado con otra foto si hace falta.

Fuentes para la textura, en `fotos/` (1600 px):

| Qué | De dónde |
|---|---|
| Cuero | `02` (izquierda de la matriz, x 0–230), `16` (derecha, x 1440–1600), `10` (abajo, y 1050–1200) |
| Madera de los costados | `16` (listón a la izquierda de la matriz 5, x ≈ 345–400), `11` (a la derecha del 7, x ≈ 1320–1420) |
| Bandeja | `08` (abajo, muy oblicua) y el conjunto enderezado |
| Reposabrazos | el conjunto enderezado (y > 800) y `10` |

## Encargo nuevo: las proporciones reales de cada panel (Carlos, 12-dic-2026)

Carlos, tras la primera conversación: dibujó todos los paneles **perfectamente
cuadrados** y no está seguro de que lo sean, sobre todo el **7** (canales de
salida y joysticks). Tampoco de los **márgenes** de dentro de cada panel (de
los mandos al borde, donde empieza el marco): cree que los recortó para
aprovechar la pantalla. Pide un **estudio sobre las fotos**, enderezándolas
(los mandos son circunferencias, y eso fija la perspectiva), para saber la
proporción real de cada panel y cuánto margen tiene arriba, abajo, a la
izquierda y a la derecha, y **reproducirlo en los paneles de la web**: con los
marcos reales, todo tiene que ir en las proporciones del diseño real. El
orden lo deja a criterio de quien lo haga.

**Orden decidido: primero las proporciones, después los marcos y el
pupitre de foto.** Los huecos del mueble, los marcos que se recorten de las
fotos y la colocación del pupitre dependen del tamaño real de cada placa;
hacerlo al revés obligaría a rehacer los marcos.

Indicios que ya hay:

- Panel 7, en el pupitre enderezado: ≈ 700 × 775, **más alto que ancho**
  (la matriz 6 se supuso cuadrada para enderezar: hay que comprobarlo también).
- En `fotos/00_conjunto.jpg`, casi de frente, el panel 1 mide ≈ 340 × 342 px
  y el 4, ≈ 395 × 360: o la perspectiva, o el 4 es más ancho. A comprobar.
- En los manuales del repo hermano no hay medidas de las placas (buscado
  «dimensions» e «inches»): solo las del mueble entero (79 × 37½ × 33 in).

Método propuesto (fase A, solo estudio, a enseñar a Carlos antes de tocar la
web):

1. Por cada panel, la foto de cerca más frontal (`03`, `07`, `14`, `04` para
   1–4; `02` y `16` para las matrices; `09`, `10`, `11` para el 7) y el
   conjunto.
2. Enderezar con una homografía: las cuatro esquinas de la placa dan la
   perspectiva salvo la proporción; la proporción la fijan los mandos, que
   tienen que salir **circulares** (ajustar elipses a los aros y buscar la
   homografía que las vuelve círculos), y se comprueba con lo que se sabe
   regular (mandos equiespaciados, rejilla de la matriz con paso igual en
   los dos ejes).
3. Medir en la placa enderezada: ancho / alto, y los márgenes de cada lado
   hasta el primer elemento (recuadro de módulo, mando, rótulo), en fracción
   del ancho. Comparar con los blueprints (`src/assets/js/panelBlueprints/`)
   y los fondos vectoriales (`design/panels/`).
4. Tabla por panel con la cifra, el error estimado y las fotos usadas, más
   superposiciones (foto enderezada contra el panel de la web) para Carlos.

**Criterio: diseño, no foto** (Carlos, 12-dic-2026). Se normaliza como ya se
hizo con las filas y columnas de los mandos: las fotos están giradas, en
perspectiva y quizá con algún defecto de fabricación, así que **las
diferencias que estén dentro del ruido de la medida no se tienen en cuenta**.
Solo se cambia lo que sea **claramente de diseño**: si un panel es de verdad
más alto, o sus márgenes son otros, se hace igual. Para decidirlo, cada cifra
lleva su error (dispersión entre fotos y entre mandos), y una diferencia
cuenta solo si lo supera con holgura y se repite en más de una foto. Lo
razonable es buscar el valor «de plano» (medidas redondas en pulgadas o en
fracciones sencillas del ancho del panel) que explique las fotos. Si un
panel cambia de proporción, **sus elementos se recolocan donde están en el
real**, no se estiran.

### Fase A: cómo se mide (en marcha, 12-dic-2026, segunda conversación)

Herramientas, en `design/mueble/foto/` (solo numpy y Pillow; trabajan sobre
las fotos de 1600 px de `fotos/`, reproducibles):

- `proporciones.json`: por foto, un rectángulo de la placa (lo visible de la
  placa dentro del marco, o un recuadro impreso) con sus cuatro esquinas
  leídas a ojo y qué parte de cada lado se ve.
- `bordes.py`: afina cada lado con perfiles perpendiculares (el filo
  claro/oscuro desde fuera, una línea impresa o la rendija entre dos placas)
  y una recta robusta; da el rms de los puntos y la flecha (curvatura, que
  delata la distorsión del objetivo). Homografías y enderezado.
- `proporciones.py`: endereza cada rectángulo y mide su alto/ancho de dos
  maneras independientes.
- `capuchones.py`: los capuchones de color de los mandos.
- `casar.py`: casa el panel de la web con la foto enderezada.

**Dos medidas de la proporción, y cuál manda.**

1. **Con la cámara**: un rectángulo plano fotografiado con una cámara de
   focal *f* y el centro óptico en el centro de la foto tiene una sola
   proporción compatible con sus cuatro esquinas (las dos columnas de
   K⁻¹·H miden el ancho y el alto). En las fotos casi frontales no depende
   de *f*; en las oblicuas sí, y *f* se saca de la propia foto (que los dos
   lados salgan perpendiculares): el recuadro impreso del 7 en la foto 11 da
   *f* ≈ 1167 px a 1600, lo normal en un móvil (26 mm equivalentes ≈
   1156 px). Las fotos no traen EXIF.
2. **Con los capuchones**: en la placa enderezada como un cuadrado, un
   círculo sale con ancho/alto = alto/ancho real. El capuchón está unos
   centímetros por encima de la placa, pero entre planos paralelos la
   proyección es una homotecia y sigue saliendo redondo. **Pega**: el canto
   de color del capuchón se ve de lado cuando la cámara no está enfrente, y
   lo alarga hacia la cámara; si la cámara está lejos de la perpendicular,
   ese alargamiento es casi igual en todos los mandos y **no se distingue de
   un cambio de proporción** (ajustado el modelo «disco + canto», sale
   degenerado). Por eso los capuchones solo sirven de comprobación en las
   fotos frontales y con mandos grandes.

Manda la cámara; los capuchones confirman donde pueden:

| Rectángulo | Foto | Cámara | Capuchones |
|---|---|---|---|
| Panel 1, placa | 03 (frontal) | 0,998 | 1,000 ± 0,003 (38) |
| Panel 2, placa | 00 | 0,996 | — (8, ruido) |
| Panel 3, placa | 14 (frontal) | 1,002 | 1,035 ± 0,005 (48 mandos pequeños: no fiable) |
| Panel 3, placa | 00 | 0,997 | — |
| Panel 4, placa | 04 (frontal) | 0,993 | 0,991 ± 0,010 (8) |
| Panel 7, recuadro impreso | 11 (oblicua) | 0,939 (0,928–0,953 con *f* de 1000 a 1350) | 0,942 ± 0,007 (12) |
| Matriz 6, placa | 02 (casi frontal) | 0,950 | — |
| Matriz 5, de la placa arriba a la línea impresa de abajo | 16 (casi frontal) | 0,879 | — |

En la foto 00 los paneles 1 y 4 caen en los bordes de la foto y sus lados
salen torcidos (rms 2–3 px): no se usan. La matriz 6 en la 00 está tan
oblicua que su proporción va de 0,80 a 1,05 según *f*: tampoco.

**Primeras conclusiones** (a falta de casar con la web):

- **Los paneles 1 a 4 son cuadrados** (lo visible dentro del marco): 0,993
  a 1,002, dentro del ruido. Se quedan en 760 × 760.
- **El panel 7 no**: el recuadro impreso es más ancho que alto (0,94) y,
  por encima, la placa lleva un margen grande con el rótulo SYNTHI 100. De
  la placa arriba a la línea de abajo del recuadro, 1,02–1,03 (foto 11), y
  por debajo de esa línea quedan 0,094 veces la altura de los canales
  (foto 10, casi frontal): la placa entera mide **≈ 1,07 de alto por
  ancho** (760 × ≈ 814), ±0,012.
- **Las matrices tampoco parecen cuadradas, al revés**: la 6 mide 0,950 de
  alto por ancho; la 5, hasta la línea impresa de abajo, 0,879, y le falta
  el borde de abajo, que no sale en la foto.

**Panel 7 casado con la web** (`casar.py`: la web llevada a la foto
enderezada con x' = sx·x + tx, y' = sy·y + ty, comparando solo los trazos
oscuros finos; NCC 0,78; foto 11 enderezada con `placa_enderezada('p7-11',
1.021)`, la placa en x 40–800, y 40–853,7). Sale sx = 0,995, sy = 0,952,
tx = 43,2, ty = 99,6:

- **De ancho, la web es la placa entera** (escala 0,995; le faltan 3 px a
  la izquierda y 1 a la derecha, ruido).
- **Arriba recorta 60 px** del margen (7,8 % del ancho) y **abajo 31 px**
  (4,0 %).
- **En vertical está estirada un 5 %** (1/0,952): lo que le falta de
  margen lo ganó estirando el contenido. Lo mismo que dicen los capuchones
  en su foto de partida (`design/panels/Panel7/panel_7.jpg`, recortada
  «cuadrado perfecto»): ancho/alto 0,965.
- Con la placa real a 760 de ancho, el panel 7 mide **760 × 814**: el
  contenido de la web, encogido en vertical a 0,952, bajado 60 px, y 31 px
  de margen debajo.

Superposición (trazos de la web en rojo, marco de la web en cian, placa real
en amarillo): entregada a Carlos (ahora `synthi-proporciones/casado_panel7.png`).

### Fase A: resultado (12-dic-2026, tercera conversación)

Los siete paneles casados con la web: `design/mueble/foto/casar_todos.py`
(reproducible desde las fotos de 1600; ~1 min en total: el borroso de
`casar.py` pasó a sumas acumuladas y Nelder-Mead para cuando el símplex ya
no mejora, de ~2 min a ~7 s por panel con el mismo resultado). Con una
carpeta de salida deja las superposiciones `casado_<panel>.png`: foto
enderezada en gris, trazos de la web en rojo, marco de la web en cian,
placa real en amarillo. Entregadas a Carlos en `synthi-proporciones/`.

Fracciones del ancho de la placa (1 = 760 px). «Estira» = cuánto más alto
dibuja la web el contenido que la foto, a igual ancho (sx/sy). «Recorta»:
lo que la web deja fuera de la placa real en cada lado (negativo: la web
enseña más que la placa). Márgenes: de la placa a lo impreso más de fuera
(recuadros, rótulos), real y, entre paréntesis, en la web.

| Panel | Foto (NCC) | Alto/ancho real | Estira | Recorta arr / ab / izq / der | Márgenes arr / ab / izq / der, real (web) |
|---|---|---|---|---|---|
| 1 | 03 (0,59) | 0,998 ± 0,005 | 1,008 | +0,005 / 0,000 / 0,000 / −0,001 | 0,018 (0,013) / 0,014 (0,014) / 0,005 (0,005) / 0,007 (0,008) |
| 2 | 00 (0,62) | 0,996 ± 0,01 | 0,999 | −0,001 / −0,006 / +0,002 / −0,005 | — / — / 0,011 (0,009) / 0,006 (0,011) |
| 3 | 14 (0,66) | 1,002 ± 0,005 | 1,012 | **+0,023** / −0,004 / −0,002 / +0,006 | **0,048 (0,025)** / 0,029 (0,034) / 0,005 (0,007) / 0,014 (0,008) |
| 4 | 04 (0,78) | 0,993 ± 0,005 | 1,020 | −0,009 / −0,010 / −0,017 / −0,015 (escala 0,969) | 0,018 (0,026) / 0,007 (0,017) / 0,044 (0,059) / 0,056 (0,068) |
| Matriz 5 | 16 (0,59) | **0,953 ± 0,01** | **1,062** | +0,005 / +0,007 / −0,004 / +0,005 | 0,111 (0,113) / 0,088 (0,086) / 0,116 (0,120) / 0,072 (0,067) |
| Matriz 6 | 02 (0,51) | **0,950 ± 0,008** | **1,064** | +0,005 / +0,007 / −0,006 / +0,008 | 0,111 (0,113) / 0,088 (0,086) / 0,097 (0,103) / 0,075 (0,067) |
| 7 | 11 (0,78) | **1,071 ± 0,012** | **1,045** | **+0,078 / +0,041** / +0,004 / +0,001 | 0,087 (0,009) / 0,049 (0,009) / 0,051 (0,047) / 0,052 (0,051) |

Error de los recortes y márgenes: ±0,005 (≈ 4 px; ±0,01 en el 2, que solo
sale en la foto 00, a ~350 px de ancho). En las matrices, el margen de
arriba es hasta la línea de debajo de la cabecera (la cabecera va impresa
hasta el borde); en el 7, hasta la placa SYNTHI 100.

**Segunda foto.** La 00 (el conjunto) solo casa bien con el panel 2 (NCC
0,62). Con el 1, el 3 y el 4 casa mal (NCC 0,22–0,27: caen en los bordes de
la foto, lados torcidos, rms 2–3 px), pero sirve para el signo: el 3 recorta
arriba también ahí (+0,030) y el 4 sale también más pequeño en la web
(escala 0,982); los estiramientos de 1–2 % del 3 y el 4, en cambio, salen
al revés en la 00 (0,988 y 0,991): son ruido.

**Matriz 5, el borde de abajo** (que la foto 16 no enseña): las dos placas
casan con la web igual en todo lo demás (sx 0,999 / 0,998, sy 0,941 /
0,938, arriba y a los lados a 1–2 px), así que el borde de abajo de la 6,
llevado a coordenadas de la web (y = 765,9), da el de la 5: alto/ancho
0,953. No hizo falta la razón doble con la foto 00.

**Comprobación independiente de las matrices**: el blueprint de la matriz 6
(`panel6.control.blueprint.js`, `ui.box`) dice que en la web hay un pin
cada 9,10 px en horizontal y cada 9,66 en vertical (1,062). Llevados a la
foto enderezada con 0,95, salen 9,08 y 9,06: **la rejilla real tiene el
mismo paso en los dos ejes**, y eso confirma la proporción de la cámara por
otro camino. El estiramiento de la web viene del fondo: la foto de la
matriz (3936 × 3512) se estiró a casi cuadrado al montar el fuente
(`module_research/matrices/fuente.md`); el del 7, de su foto «recortada
cuadrado perfecto» (`design/panels/Panel7/`).

**Valores «de plano»** (criterio de Carlos: solo lo que supera el error con
holgura y sale en más de una foto):

- **Paneles 1 y 2**: iguales que la web. 760 × 760, sin cambios.
- **Matrices 5 y 6**: 0,95 (19/20) → **760 × 722**. Dos placas, dos fotos,
  y la rejilla de paso igual: es de diseño. La web estira el contenido un
  6,3 % en vertical; los márgenes, en cambio, ya son los reales (≤ 0,008).
  Basta con encoger en vertical a 0,94 (pines incluidos: un pin cada 9,10 px
  en los dos ejes).
- **Panel 7**: 1,071 ± 0,012; 15/14 = 1,0714 → **760 × 814**. La web le
  recorta 60 px arriba (el margen del rótulo SYNTHI 100) y 31 abajo, y
  estira el contenido un 4,5–5 % (los capuchones de su foto de partida dicen
  lo mismo: 0,965). Una foto buena (11) más la 10 para el pie, y el pupitre
  enderezado (foto 00) da también más alto que ancho (≈ 1,05): de diseño.
- **Panel 3**: cuadrado, pero el margen de arriba real es casi el doble que
  en la web (0,048 contra 0,025: 17 px), y sale en las dos fotos. Para
  ponerlo sin cambiar el alto habría que bajar el contenido y encogerlo
  ~1,7 % en vertical; ese encogimiento está en el límite del ruido (una
  foto buena). **Dudoso**: a decidir por Carlos.
- **Panel 4**: cuadrado; la web dibuja el contenido al 97–98 % (sus
  márgenes son algo mayores en los cuatro lados: 12–14 px a los lados, 6–8
  arriba y abajo). Sale en las dos fotos, pero es pequeño. **A decidir por
  Carlos.**
- **Pulgadas**: las fotos no dan una medida absoluta. Si el mueble mide sus
  79 in en 3394 px (estimado, `estudio.md`), la placa mide ≈ 17,7 in
  (45 cm); con 18 in, las matrices serían 17⅛ in y el 7, 19¼ in. No se
  puede fijar: los valores de plano se dan como fracción (19/20 y 15/14).

### Fase B: decidido y plan (Carlos, 12-dic-2026: «hazlo de la mejor manera; no escatimamos en tiempo y trabajo; esto es profesional»)

Lo deja a criterio de quien lo haga, con el criterio de siempre (diseño, no
foto; solo lo que supera el error y se repite). Decidido:

1. **Matrices 5 y 6: 760 × 722.** El contenido, sin estirar: todo lo
   vertical × 0,94 (pines a 9,10 px en los dos ejes); los márgenes ya son
   los reales. Fondo: la foto incrustada del fuente se desestira (estaba
   llevada de 3936 × 3512 a casi cuadrado) y los rótulos de
   `Matrices/rotulos_panelN.json` y `ui.box` del blueprint, con la y y el
   alto × 0,94. Comprobar con `casar_todos.py` contra la captura nueva:
   estira = 1,000 ± 0,005.
2. **Panel 7: 760 × 814.** El contenido, encogido en vertical a 0,952 y
   bajado 60 px (y' = 60 + 0,952·y en las posiciones del generador
   `Panel7/generar_panel7.py` y del blueprint), con 31 px de margen debajo.
   **Las piezas no se encogen**: mandos, interruptores, faders y joysticks
   conservan su tamaño (son redondos en el real); solo se mueven sus
   centros. Recuperar arriba el margen con la placa SYNTHI 100 entera (hoy
   recortada). Comprobar con `casar_todos.py`: estira 1,000, recorta 0.
3. **Panel 3 y panel 4: medir más fino antes de tocar.** El ajuste global
   (sx, sy, tx, ty) mezcla todo; hacer un ajuste **por líneas**: la y de
   cada línea horizontal impresa (recuadros de los osciladores en el 3,
   cajas del 4) y la x de cada vertical, en la foto enderezada y en la web,
   y una recta y_real = a·y_web + b con sus residuos. Decide así:
   - el 3: si a = 0,983 con error ≤ 0,004 y residuos sin tendencia, se
     baja el contenido a su margen real (0,048) y se reparte la
     diferencia en las posiciones (las piezas, de su tamaño); si no, se
     deja como está y se anota por qué;
   - el 4: si la escala 0,97–0,98 se confirma en los dos ejes (ya sale en
     dos fotos), se agranda el contenido entero alrededor del centro
     (aquí sí piezas incluidas: el contenido real es más grande) hasta los
     márgenes reales.
4. **Paneles 1 y 2**: sin cambios.

Plan técnico (todo da hoy por hecho 760 × 760; 17 ficheros de `src` con
«760», `PANEL_SIZE` en `utils/panelBox.js`):

- `panelBox.js`: de `PANEL_SIZE` a un tamaño por panel (`{ w: 760, h }`),
  con el alto en un solo sitio (¿`proporciones.json` del mueble →
  `muebleProporciones.js`, que ya genera `generar_mueble.py`?). Los
  blueprints, en px del panel nuevo.
- Contenedor del panel y fondo: alto propio por panel (CSS y
  `background-size`).
- Matrices (`ui/largeMatrix.js`, `resizeToFit`): que el paso salga igual en
  los dos ejes.
- PiP (`ui/pipManager.js`): la proporción de cada ventana según su panel.
- Mueble (`utils/muebleGeometry.js`, `generar_mueble.py`): el pupitre más
  alto (matrices 722, el 7 814: ¿alinear por arriba o por abajo? mirar la
  foto 00 del pupitre), y los huecos de `estudio.md`.
- Vista plana: la rejilla 4 × 2 con filas de alto distinto.
- Tests: los `panelNBackground`, `panel7Mandos`, `pipRuntime`,
  `muebleGeometry`, `panelBox`, más uno nuevo que fije las proporciones
  (alto/ancho de cada panel, paso de pines igual en x e y, márgenes del 7).
  `visual:compare`: referencias nuevas de 5, 6, 7 y mueble (y de 3 y 4 si
  cambian); 1 y 2 no deben moverse ni un píxel.
- Al final, `casar_todos.py` con las capturas nuevas: estira ≈ 1 y recorta
  ≈ 0 en todos; superposiciones nuevas a Carlos.

Fase B (con su visto bueno): llevarlo a la web. Ojo, es un cambio grande: hoy
todo da por hecho 760 × 760 (blueprints, matrices, PiP, mueble, tests,
`visual:compare`). Opción a estudiar: mantener 760 de ancho y que el alto
salga de la proporción real de cada panel, con los márgenes recuperados en
los fondos y los blueprints.

Fase C: lo de arriba (marcos de foto y pupitre como imagen), ya con las
medidas buenas.

### Fase B: lo hecho (12-dic-2026)

- **Alto por panel, de una sola fuente**: `altos` en
  `design/mueble/proporciones.json` → `generar_mueble.py` →
  `utils/muebleProporciones.js` → `utils/panelBox.js` (`altoPanel`,
  `tamanoPanel`); el CSS lo toma de `--panel-height`, que pone
  `panelManager`; la PiP y el despliegue del mueble, con la proporción del
  panel. El pupitre alinea los paneles por arriba (contra el riel del
  fondo, como en las fotos 00 y 16); los más bajos dejan ver el cuero
  debajo.
- **Matrices, 760 × 722.** Rejilla cuadrada en `ui/largeMatrix.js`: la
  fila mide lo que la columna (11,296875 en el 5, 11,3125 en el 6, antes
  12). Todo lo vertical, encogido lo mismo desde y = 0: `ui.box` (y y h
  × 723/768 y × 724/768, a 1/64 px) y cada capa del fondo, la foto
  incluida (`generar_matrices.py`, paso `desestirar`, idempotente; viewBox
  210 × 199,5). Paso de pin: 9,10 × 9,10 (5) y 9,11 × 9,11 (6). Contra la
  rejilla de antes encogida, los pines quedan a menos de 0,25 px (la
  escala sale ahora de la caja exacta, no del alto redondeado a px). Los
  rótulos se encogen con su capa: la letra recupera el alto medido sin el
  estiramiento de la foto, y el ancho, que ya era el real, no cambia. El
  dibujo acaba en y ≈ 715,5; abajo quedan 6,5 px más de chapa.
  Test: `tests/ui/matricesProporcion.test.js`.
- **Panel 7, 760 × 814.** `P7 = { alto: 814, y0: 60, k: 0.952 }` en
  `utils/panel7Geometry.js`, con `p7y` (posiciones), `p7h` (altos de caja)
  y `p7hueco` (huecos entre piezas que no se encogen), a 1/64 px. El
  blueprint conserva lo medido en el panel cuadrado, pasado por esas
  funciones. El fondo (`generar_panel7.py`) se sigue dibujando en lo
  medido, y cada capa lleva `matrix(1 0 0 0.952 0 60)`: lo impreso queda
  como en la chapa y arriba aparece el margen entero sobre el rótulo
  SYNTHI 100. Los tornillos se dibujan como elipses con ry = r/K, para que
  salgan redondos. Comprobado en la captura: los 209 elementos que no
  cambian de tamaño (mandos, interruptores, pads, dial, asas) tienen el
  centro a menos de 0,03 px de p7y del de antes. Las teclas, a propósito,
  quedan 0,66 px más arriba: se apoyan por el pie, que es lo que está en la
  chapa (p7y(237,3) − 27,5), no por el centro. El recorrido del fader se
  acorta con la escala impresa (113,5 → 108,05 px). Tests:
  `panel7Background`, `panel7Mandos`, `panel7Blueprint`, `panelAssembler`.

### Revisión pedida por Carlos (12-dic-2026, a mitad de la fase B)

Viendo las capturas del mueble (las de ahora, `tests/visual/baseline/
mueble.png`, no intermedias), Carlos dice que **no son fieles al Synthi
real** y que hay cosas inventadas:

- **Entre la matriz 6 y el panel 7 se pinta un marco (listón de madera) que
  en el real no existe.**
- **La fila de los conectores (jacks), bajo los paneles de arriba, es en el
  real un solo panel grande**; la web la parte en piezas con marcos.
- **El panel 7, abajo, tiene más margen en el real** (la fase A dio 31 px,
  sacado de la foto 10: hay que volver a medirlo).

Lo que pide, antes de seguir: **revisarlo todo contra las fotos**, no solo
las placas:

1. Inventario de cada elemento del mueble que pinta la web (costados,
   separadores, listones, tapa, tiras de jacks, pupitre, cuero, huecos),
   cada uno con su origen: **medido** (en qué foto y con qué error),
   **estimado** (de `estudio.md`, a ojo) o **inventado**. Lo inventado sale
   o se mide.
2. La relación entre paneles: qué hay entre cada uno y el siguiente (marco,
   madera, nada) y a qué distancia, arriba (armario) y abajo (pupitre).
3. Los márgenes de cada placa, de su borde al contenido impreso, en los
   cuatro lados y en los siete paneles, real contra web (la tabla de la
   fase A los da en parte: completarla y volver a medir el de abajo del 7).
4. Lo de los paneles 3 y 4 (medida línea a línea) queda **parado** hasta
   esta revisión, que lo incluye.

Hecho hasta aquí (en código, con tests y referencias): alto por panel,
matrices a 760 × 722 y panel 7 a 760 × 814 (arriba). Si la revisión cambia
el margen de abajo del 7, se cambia `altos` y el alto de P7.

#### Revisión: lo medido (12-dic-2026, conversación de relevo; a medias)

Herramientas nuevas en `design/mueble/foto/`: `armario.py` (foto 00
enderezada por las cuatro placas de arriba, con distorsión del objetivo k1 ≈
0,04; rms 7 px: vale para ver, no para medir al px), `alrededor.py` (cada
foto de cerca enderezada por su placa, 760 de ancho, y perfiles de color
madera / negro / crema alrededor: medida local, ±3 px), `superponer_mueble.py`
+ `rasterizar_svg.mjs` (foto enderezada con la geometría de la web encima, y
la web plana debajo). Entregado a Carlos en `synthi-proporciones/revision/`.
`casar_todos.py` ya usa el alto propio de cada captura (722, 814).

**Fase B comprobada** (`casar_todos.py` contra las capturas nuevas):
matrices estira 0,999 / 1,003 y 7 0,995; recorta ≤ 0,005 en todos los lados.
Márgenes real (web), fracción de 760: matriz 5 ab 0,010 (0,011); matriz 6 ab
0,009 (0,009); 7 arr 0,086 (0,087), ab 0,049 (0,049), izq 0,051 (0,047), der
0,052 (0,051). Paneles 1–4, como en la tabla de la fase A.

**Margen de abajo del 7, otra medida** (foto 10, casi frontal): de la línea
de abajo del recuadro al filo de la placa, 75 px de foto, lo mismo que el
lateral izquierdo (76): **≈ 38–40 px de la web, igual que los laterales**. La
web tiene 37,5. El margen está bien; lo que no está bien es cómo se coloca el
7 en el pupitre (abajo).

**Armario (paneles 1–4)**, local, px de la web:

| Pieza | Real (foto) | Web | Origen en la web |
|---|---|---|---|
| Hueco entre placas | 78 (03), 79–86 (07) | 80 | estimado, bien |
| …madera / canal / madera | 19–27 / 30–33 / 15–27, más una rendija oscura 4–8 junto a una placa | 22 / 36 / 22 | estimado; el canal real algo más estrecho |
| Costado (cara de delante) | ≈ 31 a la altura de la placa 1 (03), se ensancha al bajar | 57 | estimado |
| Entre costado y placa 1 | canal negro 32 + madera 18 + rendija 4 (03; la 12 lo confirma en la regleta) | nada | **falta** |
| Tapa (cara de delante) | 32–34 (03, 04, 14) | 34 | estimado, bien |
| Franja negra sobre las placas | 53–63 (04, 14, 03) | 46 | estimado, corto |
| Riel bajo las placas | ≈ 55–60 (00 enderezada) | 44 | estimado, corto |

**Regleta de jacks**: bajo cada panel, **una placa crema que llena el hueco
de separador a separador**, sin marco oscuro alrededor; los separadores
madera–canal–madera **bajan enteros** (00, 08, 12, 13). La web la dibuja
como placa pequeña metida en una bahía oscura (26 px a los lados, 22 arriba,
sombra): **inventado**. Está muy hundida: en la 00 sale encogida a 0,854
respecto al plano de las placas (≈ 430 px de la web, ~25 cm), por eso en la
foto sus juntas no caen bajo los separadores de arriba. Lo impreso (recuadros,
XLR, rótulos) se dibujó a ojo: **no casa con las fotos** (Carlos lo ve igual);
hay que medirlo en su plano (dividir por 0,854 en la 00 enderezada, o las
fotos de cerca 05, 06, 08, 12, 13, 15, 17, 18). Si es una sola chapa detrás de
los separadores, las fotos no lo dicen.

**Pupitre** (00 enderezada por la matriz 6 a 760 × 722; 02, 10 y 11):

- **Entre la matriz 6 y el 7 no hay listón**: solo una rendija oscura de 3–6
  px (02, 10, 00). El separador de la web ahí es **inventado**.
- **El 7 es más estrecho que la matriz**: el paso de los pines de la 6,
  medido en la foto 11 enderezada por el 7 (760 de ancho), sale 9,84 en los
  dos ejes, contra 9,10 en una matriz de 760: **ancho del 7 ≈ 0,925 × el de
  la matriz** (≈ 703 px si la matriz mide 760). La 00 da lo mismo por otro
  camino (694–705). Las proporciones de cada placa (fase A) no cambian; lo que
  cambia es el tamaño relativo.
- **El 7 está enrasado abajo con las matrices** (foto 10: filos a 2 px de
  foto, tornillos a la misma altura) y **sobresale ≈ 15 px por arriba** (02 y
  00). La web los alinea por arriba y el 7 cuelga 92 px por debajo.
- **Cuero del centro ≈ 572 px** (de la matriz 5 a la 6, unidades de
  matriz; 00), no 760 + dos juntas de 80 (920 en total). Las juntas grises a
  los lados del cuero: **inventadas** (la 00 no las enseña).
- **Matriz 5**: a su izquierda, un listón de madera de ≈ 26 y una rendija de
  4 (16); arriba, la barra negra del fondo del pupitre (≈ 86).
- **Lo que las fotos no dan**: el ancho de las placas del pupitre respecto
  a las de arriba (planos distintos; los capuchones de los mandos dan ±5 %,
  no sirven: azul 28,4 en el 1 y en el 7, amarillo 31,8 y 29,2). Hace falta
  **una cinta métrica**: ancho de una placa de arriba, de una matriz y del 7, y
  del cuero.

**Corrección de Carlos (12-dic-2026, tras ver lo de arriba)**: la regleta
está más adentro, pero **mide igual de izquierda a derecha** que el armario;
lo que se ve distinto en la 00 es la perspectiva. Hay fotos de los jacks de
cerca (05, 06, 08, 12, 13, 15, 17, 18): con ellas se ven las relaciones entre
los tramos. **Unos tramos tienen marco y otros no**; la web ha puesto marcos
donde no hay nada: por ejemplo, entre lo que cae sobre la 6 y sobre el 7
(INPUT AMPLIFIERS / OPTION…, bajo los paneles 3 y 4) pinta una separación, y
**es un único panel**. Criterio para la siguiente conversación: revisar la
regleta tramo a tramo con las fotos de cerca, poner marco solo donde se vea
uno, y medir lo impreso en el plano de la regleta (que tiene el mismo ancho
que el armario: la escala 0,854 de la 00 es solo la profundidad). Ojo con la
lectura de arriba («los separadores bajan enteros»): vale solo donde se vea en
una foto de cerca; la foto 06, p. ej., enseña INPUT AMPLIFIERS pegado a la
madera por la izquierda.

Sin medir aún (siguiente conversación): paneles 3 y 4 línea a línea (estaba
empezando `lineas.py`: y de cada línea impresa larga, foto contra web, y su
recta y = a·y_web + b); lo impreso de la regleta en su plano; bandeja y
reposabrazos.

## Siguiente (en orden, tras las fases A y B)

1. Generador reproducible `design/mueble/foto/generar_pupitre_foto.py`:
   textura del pupitre desplegado (3394 × 800) a partir de las fotos: cuero
   sintetizado por parches con la luz igualada (dividir por la luz de baja
   frecuencia y volver a iluminar), madera de los costados, bandeja, sombras
   de las placas. Salida en `src/assets/panels/` (WebP o JPEG). Recortes y
   notas en `module_research/mueble/`.
2. `src/assets/js/ui/pupitreCanvas.js` (pintor y repintado) y su enganche en
   `muebleView.js` y `muebleGeometry.js`; CSS de los paneles vacíos.
3. Tests (arriba). `visual:compare`: nueva referencia del mueble; los paneles
   sueltos no deben cambiar.
4. Medir con `medir-pip.mjs` y `perf:ui -- ambos --comprobar`; Chromium no
   puede empeorar.
5. Si sale, armario y reposabrazos con la misma textura (para que el conjunto
   case), después el arreglo 2 (sombra del marco de la PiP), con capturas de
   antes y después para Carlos.

#### Regleta: tramo a tramo con las fotos de cerca (12-dic-2026, conversación de relevo)

Encargo de Carlos: dibujarla como los paneles, con cada recuadro, línea, rótulo
y conector medido, marco solo donde se vea en una foto, y con el mismo ancho que
el armario (lo que cambia en la 00 es la profundidad, no el ancho).

Herramientas nuevas, en `design/mueble/foto/`:

- `regleta.py` + `regleta.json`: cada foto de cerca enderezada **por un recuadro
  impreso suyo** (cuatro líneas con nombre, afinadas con `buscar`, que barre
  giros de ±8° y desplazamientos: las coordenadas se leen a ojo en miniaturas de
  1400 px y se afinan en los originales de 4000). La proporción del recuadro la
  da la cámara (`aspecto_camara`, como en la fase A), así que el enderezado es
  métrico: ancho y alto quedan a escala. `conectores()` saca de la foto
  enderezada las cajas negras de los XLR y peines (columnas y filas oscuras).
- `regleta00.py`: el **reparto de las cuatro placas** en la foto 00 (la única que
  las enseña enteras), sobre la regleta enderezada por el armario a escala 3.

**Lo que dicen las fotos (y contradice a la web de hoy):**

1. **Cuatro placas crema, una por panel**, cada una llenando su hueco de
   separador a separador. Entre ellas, el separador madera–canal–madera del
   armario, que **baja entero** y lleva su tornillo a media altura: se ve en la
   00 entre la 1 y la 2, entre la 2 y la 3 y entre la 3 y la 4. No hay ningún
   marco oscuro alrededor de cada placa: eso de la web es inventado.
2. **El reparto dentro de cada placa** (fracción de su ancho, foto 00; ±0,004):

   | Placa | Recuadros, de izquierda a derecha |
   |---|---|
   | 1 | PAN OUTPUTS 0,019–0,331; INDIVIDUAL CHANNEL OUTPUTS 0,361–0,987 |
   | 2 | EXTERNAL TREATMENT DEVICES 0,132–0,869, partido por dentro en 0,496 (SEND TO DEVICE / RETURN FROM DEVICE) |
   | 3 | INPUT AMPLIFIERS **0,063–0,934, un solo recuadro**: MIC AMP 1–2 va dentro, no aparte |
   | 4 | OPTION 0,036–0,234; CONTROL PATCHBOARD 0,254–0,463; DOUBLE KEYBOARD 0,484–0,611; PANEL LIGHTS + MAINS 0,682–0,959, con la raya PANEL LIGHTS/MAINS en 0,751 |

   Las placas salen de 1868, 1948, 1918 y 1879 px (escala 3 de la 00): iguales
   dentro del 2 % una vez quitada la perspectiva, como dice Carlos.
3. **EXTERNAL TREATMENT DEVICES es un solo recuadro** con el rótulo arriba y una
   línea vertical por dentro (fotos 15 y 08), no dos recuadros sueltos.
4. **INPUT AMPLIFIERS y MIC AMP, un solo recuadro** de diez celdas (fotos 05 y
   06): «MIC AMP» va rotulado encima de las dos últimas, dentro del mismo marco.
   La web los pinta como dos recuadros separados: **a corregir**.
5. **Celdas numeradas, de paso igual**: en INDIVIDUAL CHANNEL OUTPUTS, 8 celdas
   de 75 px de la web (foto 17); en INPUT AMPLIFIERS, 10 de ~50 (05 y 06); en
   PAN OUTPUTS, 4 celdas con dos rótulos (CHANNELS 1-4 / 5-8) y LEFT/RIGHT
   debajo (foto 12).
6. **Conectores**: XLR **macho** (patillas) en PAN OUTPUTS, INDIVIDUAL CHANNEL
   OUTPUTS y SEND TO DEVICE; **hembra** en RETURN FROM DEVICE, INPUT AMPLIFIERS
   y MIC AMP (estos dos últimos, de 5 patillas en MIC AMP: foto 05). Todos con
   la misma base rectangular con dos tornillos en diagonal y la pestaña
   metálica arriba.
7. **La placa 4** lleva, además de lo dibujado: la llave de MAINS POWER puesta
   (con su cable), el portafusibles, la toma SUPPLY con el cable gris
   enchufado, el piloto de PANEL LIGHTS, los dos peines del CONTROL PATCHBOARD
   con sus tornillos arriba y abajo, la caja metálica del DOUBLE KEYBOARD con
   su etiqueta escrita a mano, una etiqueta pegada «KEYBOARD B» en OPTION 1 y,
   arriba de todo, **dos etiquetas del instrumento**: la del Gabinete de Música
   Electroacústica (1983–2006) y la amarilla de Eastpoint Limited (foto 13).

Sin medir todavía: el alto de cada recuadro y la posición vertical dentro de la
placa (a sacar de las fotos ya enderezadas), el tamaño exacto de los rótulos
(Microgramma) y el alto de la propia regleta.

**Relevo (12-dic-2026, fin de la conversación).** Resumen enseñado a Carlos
(`synthi-proporciones/regleta/lamina_regleta.jpg` y
`separadores_2-3_y_3-4.jpg`). Pendiente de su respuesta:

- **Contradicción con su corrección**: él dijo que bajo los paneles 3 y 4 es un
  único panel; la foto 00 enseña el mismo separador (madera–canal–madera con
  tornillo) entre INPUT AMPLIFIERS y OPTION que entre las demás placas. Quizá se
  refería a que la web parte en dos recuadros lo que es uno (INPUT AMPLIFIERS +
  MIC AMP; EXTERNAL TREATMENT DEVICES). Confirmarlo con él antes de dibujar.
- **Etiquetas pegadas** (GME 1983–2006, Eastpoint, «KEYBOARD B», la cinta del
  DOUBLE KEYBOARD): ¿se dibujan?
- **Cuánta placa se ve por arriba**: el riel tapa la parte de arriba, y lo que
  asoma depende de la altura de la cámara (en la 12 asoman 1,44 altos de
  recuadro por encima del recuadro; en la 15, 1,20; en la 00, 0,69). Propuesta:
  lo de la 00, que es la vista de conjunto.

**Respuestas de Carlos (12-dic-2026)**:

1. **Placas 3 y 4**: «quizás llevas razón tú». Hay separador entre ellas, como
   en la foto 00, y se dibuja igual que los demás. Lo que no es así son los
   recuadros que la web parte en dos (INPUT AMPLIFIERS + MIC AMP; SEND TO /
   RETURN FROM DEVICE).
2. **Etiquetas pegadas**: solo se dibuja la del **Gabinete de Música
   Electroacústica (1983–2006)**. Ni la amarilla de Eastpoint, ni «KEYBOARD
   B», ni la cinta escrita a mano del DOUBLE KEYBOARD.
3. **Cuánta placa se ve por arriba**: «hazlo lo más realista que puedas,
   dedúcelo tú». Lo decido yo y lo explico abajo («Regleta: lo que se ve por
   arriba»).

Siguiente, con lo ya hecho (`regleta.py`, `regleta00.py`; fotos enderezadas
con `python3 regleta.py --enderezar <id> salida.png`, `K1=0` en las de cerca):

1. Alto de cada recuadro y su sitio vertical dentro de la placa; líneas de
   cabecera y de números; rayitas de las celdas; centros y tamaños de los
   conectores (`conectores()`); alto de los rótulos. Fotos 18 y 13 (placa 4)
   aún sin entrada en `regleta.json`. Las 05 y 06 tienen un error de
   perspectiva del ~5 % en x (las bases de los XLR crecen hacia la derecha): no
   usarlas para posiciones largas, solo para detalle local; el reparto, de la
   00. Escala común entre fotos: el ancho de la base de un XLR macho (la de la
   hembra es 1,216 veces más ancha); los recuadros miden todos 2,57–2,61 bases
   de alto.
2. Escala final: el paso placa + separador es el del armario (840); las placas
   salen ≈ 0,916 del paso (≈ 770 px) y los separadores ≈ 70 (±2 %).
3. Dibujarlo en `generar_mueble.py` (función `regleta`/`bahias`), vectorial,
   con tests y superposición foto contra web; después, lo pendiente del
   cuaderno (paneles 3 y 4 línea a línea, la revisión del pupitre y del
   armario, la fase C).

#### Regleta: lo medido en px de la web (12–13 dic 2026, segunda conversación)

Herramienta: `design/mueble/foto/regleta_web.py`. Lleva cada foto de cerca a las
coordenadas del dibujo: **x desde el centro de su placa, y desde la raya de
arriba de los recuadros** (en la placa 4, desde la de abajo: `Y_REF`). Escala de
cada foto: el ancho de su recuadro de referencia en la 00 (`REF`). `--analizar
id xl,xr,alto[,arriba] [img]` saca las rayas, las rayitas de celda, los rótulos
(tinta de cada palabra) y las bases de conectores; `--rotulos id x0,y0,x1,y1`,
solo palabras; `filo_abajo()`, el filo de abajo de la placa. Con
`CACHE00=~/trabajo/SynthiGME-web/regleta/e00x3.png` no rehace la 00 (va rápido).
Las fotos 18 y 13 (placa 4) ya están en `regleta.json`; las 05 y 06 se enderezan
ahora por rayitas impresas (los bordes de los XLR sobresalen y torcían un 5 %).

**Decisiones de Carlos (13-dic-2026)**: la etiqueta del Gabinete y la pegatina
«KEYBOARD B» de OPTION 1 van **como imagen** (recorte de la foto enderezada, con
la luz igualada), no calcadas ni inventadas; **sin clavijas enchufadas**
(OPTION 1, SUPPLY, la caja del DOUBLE KEYBOARD si tapa algo): se dibujan los
conectores, imaginándolos como los que sí se ven (OPTION 1 como OPTION 2). La
cinta escrita del DOUBLE KEYBOARD y la pegatina de Eastpoint, no.

**Placas y separadores** (00): placa 770, separador de la regleta **70 = madera
19,5 + canal 31 + madera 19,5** (las tres juntas: 18/29/24, 17,5/29,5/21, 18/34/18),
paso 840. No son los separadores del armario (80) bajando: en la 00 escalan con
la profundidad de la regleta, no con la del armario. Lo impreso de cada placa
sale **centrado en ella** (±2 px), así que se coloca desde el centro de la
columna. Los filos laterales de cada placa los tapa la madera, que está delante:
según la cámara se ve más o menos placa (12: −363; 00: −375); de frente, 770.
A los lados (costado–placa 1, placa 4–costado) queda pendiente de la revisión
del armario (canal + madera junto a los costados).

**Lo que se ve por arriba** (decisión mía, como pidió Carlos): la placa sigue
hasta ≈ 1,44 altos de recuadro sobre los recuadros (12 y 17: ese filo está casi
en el plano de la placa, a 0,1 altos de profundidad); lo que la tapa en la 00
(0,69) es el riel, que está delante. Con la cámara de la 00 (mira hacia abajo
0,06; armario a 2527 px de la web; la regleta, ≈ 520 px más adentro: escala
0,829), el filo del riel visto **de frente** cae a 0,69 + 0,06·5,3 ≈ **1,0 alto
de recuadro: la placa se ve desde y = −98**. Por abajo, el filo de la placa
(donde empieza el fieltro) queda **18 px bajo la raya de abajo** (12, 17: 18,9;
06: 19,4; 15, 08: 15,6 y 13,9; la 00 y la placa 4 discrepan ±5). Tira visible ≈
214 px (la web tiene `regleta` 176 y `riel` 44; el riel medido es 55–60): cambia
`proporciones.json` y con él la geometría del mueble.

**Recuadros de las placas 1–3**: alto **98** (97,4–98,7). Rayas: arriba 0,
**título 11,0** (10,7–11,1), **celdas 25,2** (24,9–25,8), abajo 98; gruesos ≈ 1,1
las de fuera y la del título, ≈ 0,6 la de celdas y las rayitas. Rótulos en
Microgramma Bold con algo de espaciado (tracking ≈ 0,1–0,3 del alto; cada
palabra se coloca con su x0–x1 medido); altos de tinta medidos (con ≈ 0,25 de
borrón): títulos 5,5–5,75, subtítulos 4,0–4,25, números 3,75–4,0, LEFT/RIGHT 2,5.

| Recuadro | x (desde el centro de la placa) | Lo de dentro |
|---|---|---|
| PAN OUTPUTS (P1) | −361,0 … −126,7 | 4 celdas de 58,6. «PAN» −288,0…−264,5, «OUTPUTS» −255,5…−198,5, base 8,5. «CHANNELS» −338,5…−290,8 y −221,8…−174,5, «1-4» −282,0…−267,0, «5-8» −165,5…−150,0, base 17,75. «LEFT» −338,0…−323,8 y −221,8…−207,8, «RIGHT» −281,8…−266,2 y −164,8…−149,5, base 23,0. Rayita entera −243,0; cortas (20,5→25) −301,2 y −184,8. XLR macho en −330,6, −272,0, −213,5, −154,9 |
| INDIVIDUAL CHANNEL OUTPUTS (P1) | −104,0 … +364,9 | 8 celdas iguales de 58,6 (rayitas enteras −44,7, 13,9, 72,8, 131,6, 190,2, 249,2, 306,8). Título: 30,5…98,5 / 106,2…163,2 / 171,8…227,0, base 8,75. Números centrados en su celda, base ≈ 18,5. XLR macho en −75,8, −17,0, 42,5, 101,6, 160,4, 219,2, 278,0, 335,9 |
| EXTERNAL TREATMENT DEVICES (P2) | −286,7 … +287,1, raya entera en −3,0 desde la del título | Título: «EXTERNAL» −103,2…−40,4, «TREATMENT» −30,9…44,0, «DEVICES» 52,5…104,5, base 8,5. Izq.: «SEND» −190,4…−164,9, «TO» −155,4…−143,7, «DEVICE» −132,9…−98,9, base 17,5; números 1–4 en −243,3, −177,0, −112,0, −47,3, base 23,5; rayitas cortas (20,75→25,7) −210,0, −145,2, −80,3; XLR macho en −241,6, −176,3, −111,3, −46,1. Der.: «RETURN» 87,2…123,5, «FROM» 131,8…157,5, «DEVICE» 165,2…199,0, base 18,0; números en 44,5, 110,4, 175,0, 240,4; rayitas 77,0, 142,5, 207,9; XLR hembra en 44,7, 109,9, 174,8, 240,2 |
| INPUT AMPLIFIERS + MIC AMP (P3) | −337,4 … +335,2 (las 05 y 06, encadenadas y casadas con la 00: ×1,019) | Primera celda más ancha: rayitas enteras en −260,5 + 66,0·i (i = 0…7, hasta 201,5); la de MIC 1|2, corta (18,25→25), en 268,4. Título: «INPUT» −59,7…−23,3, «AMPLIFIERS» −14,5…64,4, base 8,1. Números 1–8 centrados (el 1 en −297,5), base 19,3. «MIC» 250,4…266,5, «AMP» 274,1…294,5, base 17,1; «1» 236,0…238,8 y «2» 306,7…311,7, base 21,75. XLR hembra en −293,5 + 65,95·i (i = 0…9), los dos de MIC de 5 patillas |

Bases: XLR macho 37,7 × 62,5, hembra 46,7 × 62,5 (tornillos en diagonal,
pestaña arriba); centro vertical 61,2 (PAN), 61,4 (IND), 62,0–62,4 (ETD, IA).

**Placa 4** (fotos 18 y 13; y desde la raya de abajo, que es común: sumar 98).
Los recuadros **no miden lo mismo**:

| Recuadro | x | Rayas (y) | Dentro |
|---|---|---|---|
| OPTION | −355,2 … −204,0 (la 18: −353,8) | −100,7, −89,9, −76,3, 0 | Rayita entera en −279,2 en la banda de celdas. «OPTION» −301,9…−254,7, base −93,0. «2» −249,9…−245,4, base −81,25; la celda 1, bajo la pegatina «KEYBOARD B» (imagen). Dos tomas negras rectangulares de varias patillas con un tornillo a cada lado (la 1, imaginada como la 2) |
| CONTROL PATCHBOARD | −188,7 … −28,2 | −169,8, −159,9, −149,5, 0 | INPUTS / OUTPUTS con raya en −108,5 (banda de −159,9 a −149,5). Dos peines ≈ 121 de alto (x −166,7…−122,4 y −90,9…−47,2; y −136…−13), con un tornillo encima y otro debajo de cada uno. Rótulos aún sin medir (`--rotulos 18 -186,-168.6,-31,-160.9` y `…,-158.9,…,-150.4`) |
| DOUBLE KEYBOARD | −12,4 … +84,7 | −127,0, −107,5, 0 | «DOUBLE» 10,1…58,1, base −118,75; «KEYBOARD» 3,6…67,6, base −110,25. Caja metálica del conector (sin la cinta), con dos tornillos a la izquierda (≈ −78 y −25) |
| PANEL LIGHTS + MAINS | 139,0 … 351,6, raya entera en 192,7 | −99,25, −87,15 (solo MAINS), −75,05, 0 | «PANEL» 152,0…182,0, base −88,5; «LIGHTS» 151,8…183,5, base −79,0. «MAINS» 250,0…294,0, base −90,75, muy espaciado. Rayitas 244,2 y 297,7. «POWER» 202,8…234,2, «FUSE» 252,0…274,0, «5A.» 279,5…293,0, «SUPPLY» 308,5…341,8, base −79,0. Piloto cromado (≈ 166, −40), llave de POWER (≈ 218, −38), portafusibles negro (≈ 272, −38), toma SUPPLY negra 36,5 × 62,2 (306,2…342,8; −69,2…−7,0), sin la clavija |

La etiqueta del Gabinete (foto 13, arriba a la derecha de la placa 4) y la
pegatina «KEYBOARD B», como imagen: medir su rectángulo con `regleta_web.py` y
recortarlas de la foto enderezada.

**Siguiente**: medir lo que falta de la placa 4 (rótulos de CONTROL
PATCHBOARD, tamaños de la llave, del piloto y del portafusibles, las tomas de
OPTION, el rectángulo de las dos imágenes); dibujarlo todo en un módulo
`design/mueble/regleta_svg.py` (datos medidos + dibujo) que use
`generar_mueble.py`; cambiar `riel` y `regleta` en `proporciones.json`; tests
(SVG y geometría) y superposiciones foto contra web (00 y de cerca), entregadas
a Carlos en `~/Entregas/synthi-proporciones/regleta/`.

#### Regleta: dibujada (13-dic-2026, tercera conversación)

**Lo que faltaba de la placa 4** (fotos 18 y 13, en y4; `regleta_web.py
--rotulos` y la nueva `--manchas id x0,y0,x1,y1 [umbral [mínimo [claras]]]`,
componentes oscuras o claras con su caja y centro; `_normalizada` ya admite
tiras de menos de 40 px de alto, que antes reventaban):

| Qué | Medido |
|---|---|
| Rótulos de CONTROL PATCHBOARD | «CONTROL» −183,0…−126,0, base −162,35, alto de tinta 5,25; «PATCHBOARD» −115,8…−35,5, base −161,85, 5,5 (se dibujan los dos en −162,1, mayúscula 5,1); «INPUTS» −164,0…−131,0 y «OUTPUTS» −90,0…−48,0, base −152,4, 4,0–4,25 |
| Resto de alturas de tinta | OPTION 4,75–5,0 (base −93,2); «2» 3,75; DOUBLE / KEYBOARD 5,5; PANEL 4,5, LIGHTS y POWER 4,25; MAINS 5,0 (letra a letra 250,0…294,0, huecos parejos); FUSE, 5A., SUPPLY 3,75–4,0 (base −79,1 toda la fila) |
| OPTION 2 | Inserto negro −263,2…−230,8 × −67,2…−13,2 (32,4 × 54), con 2 × 4 cavidades (dos filas rectangulares arriba, dos casi cuadradas abajo); tornillos negros de cruz (Ø 8) en (−269,7, −40,1) y (−224,3, −39,8) |
| OPTION 1 | Bajo la clavija asoma el filo derecho de su inserto (−294,0, de −67,5 a −13,0) y su tornillo derecho (≈ −288): **el mismo inserto que la 2, simétrico respecto a la raya del medio** (las dos a 30,6 y 32,6 de ella: se dibujan a 31,6) |
| Peines | INPUTS −166,5…−122,4, OUTPUTS −90,6…−47,1 (**no simétricos** en el recuadro: 22 y 18 de margen, por dos caminos), y −140…−13 con chapas de latón de 4 arriba y abajo (dos lengüetas cada una); 4 columnas a paso 10,7 × 18 filas a paso 6,37; INPUTS, agujeros cuadrados con puntitos entre columnas; OUTPUTS, patillas metálicas. Tornillos negros encima (−146,2) y debajo (−7,0) de cada uno, en su centro |
| DOUBLE KEYBOARD | De la base solo asoman su filo derecho (x ≈ 63, desde −96) y dos tornillos negros redondos (Ø 8) en (70,0, −80,9) y (69,1, −28,3). Se imagina simétrica en el recuadro: base 55,5 × 83,2 en (36,15, −54,6), cuatro tornillos, inserto con 2 × 8 contactos |
| PANEL LIGHTS | Interruptor de palanca: tuerca hexagonal 13,8 × 12 en (166,4, −37,9) |
| POWER | Cerradura de llave, Ø 37 (201,2…238,2 × −56,5…−20,5) |
| FUSE 5A. | Portafusibles negro, Ø 32,2, en (271,6, −38,1) |
| SUPPLY | Base negra 37,2 × 62,2 (306,2…343,5 × −69,2…−7,0), tornillo de arriba en (325, −62,5); la toma, redonda bajo la clavija: se imagina de tres contactos, con otro tornillo abajo |
| Etiqueta del Gabinete | Papel 130,75…303,0 × −200,5…−139,25 (en común, −102,5…−41,25: el riel le tapa 4,5 px de arriba) |
| «KEYBOARD B» | −352,1…−283,0 × −90,2…−74,3 (tapa la raya de abajo de la celda 1) |
| Tornillo de los separadores | En la 00, a y ≈ 40 (común), en el canal |

**XLR, de cerca** (fotos 12, 08 y 05 a 8 px por px): el macho lleva los dos
tornillos **arriba y abajo en el centro** (±23), no en diagonal; la toma, anillo
oscuro de r 13,75 y cara de r 11,9, ranura metálica de 9,6 × 1,3 arriba y tres
patillas (±6,5, 0) y (0, 6,1). La hembra, tornillos en diagonal (−15, −22,8) y
(15, 22,8), marcas de la base en las otras dos esquinas, pestaña metálica de
13 × 3,2 encima del anillo (r 16,9; cara r 13,1) y agujeros (±7,2, 1,95) y (0,
9,1); la de 5 patillas, en arco.

**Dibujo** (`design/mueble/regleta_svg.py`, que usa `generar_mueble.py`):
las tablas de arriba sin retocar, salvo lo normalizado como los planos:
conectores de una fila a paso fijo y rayitas de celda a mitad de camino (lo
medido se desvía ≤ 1,5, siempre a la derecha: la sombra de las bases); las
piezas de MAINS a la misma altura (−38,2) y en el centro de su celda; las tomas
de OPTION, simétricas. Rótulos en Microgramma Bold a trazos, cada palabra
estirada (espaciado) a su x0–x1 y sobre su base, con mayúscula = alto de tinta
− 0,25. Cada placa es un `<g id="regleta-placa-N">` en coordenadas de placa;
los conectores, símbolos en `<defs>` puestos con `<use>`. Las dos pegatinas, JPEG
metidos en el SVG (`foto/regleta_etiquetas.py`: papel aplanado con un plano por
canal y vuelto a iluminar con su tono relativo al crema de la placa en la misma
foto). El separador de la regleta (19,5 + 31 + 19,5) baja del riel al fondo, en
el sitio del del armario, que ahora para en el riel. `proporciones.json`: riel
57, regleta 214 (el generador comprueba que es lo de `regleta_svg.ALTO`). El
SVG del armario baja de 297 a 158 KB.

**Superposiciones** (`foto/superponer_regleta.py`; `rasterizar_svg.mjs` admite
ya una escala): las ocho fotos de cerca enderezadas con el contorno de la web en
rojo casan raya a raya, rótulo a rótulo y conector a conector (en la 13, el
recuadro DOUBLE KEYBOARD sale ~2,5 px a la izquierda: la 13 está enderezada por
MAINS y en su borde izquierdo deriva; la 18 y la 00 lo dan donde está). La 00,
casada placa a placa (escala de cada una y la raya de abajo, buscada 30–50 filas
sobre el filo de la placa): casan las cuatro, salvo MAINS, que en la 00 queda
unos px más alta: la 00 tuerce su borde derecho (el filo de la placa sube ~30
filas bajo MAINS, y las fotos de cerca dan los cuatro recuadros sobre la misma
raya). Entregadas en `synthi-proporciones/regleta/`.

Tests: `tests/ui/muebleRegleta.test.js` (placas, separadores, cajas de los
recuadros, tipo y sitio de cada conector, tinta de cada rótulo, las dos
pegatinas) y `muebleGeometry.test.js` con el riel y la regleta medidos.

**Pendiente de la regleta**: los lados (costado–placa 1 y placa 4–costado:
canal + madera, con los dos tornillos plateados en la madera que enseña la 12)
van con la revisión del armario.

**Relevo (13-dic-2026, fin de la tercera conversación).** Enseñado a Carlos en
`synthi-proporciones/regleta/` (`web_regleta_*.jpg`, `cerca_*.jpg`, `00_*.jpg`).
Pendiente de su visto bueno: lo imaginado bajo las clavijas (OPTION 1, la base
del DOUBLE KEYBOARD con cuatro tornillos y 2 × 8 contactos, la toma SUPPLY de
tres contactos). Siguiente, lo pendiente del cuaderno: paneles 3 y 4 línea a
línea; la revisión del pupitre y del armario (sin listón entre 6 y 7, el 7 más
estrecho y enrasado abajo, cuero más estrecho; franja, riel, canal + madera
junto a los costados, también en la regleta; la cinta métrica de Carlos para el
ancho relativo de las placas del pupitre); la fase C. Intermedios de la
regleta en `~/trabajo/SynthiGME-web/regleta/` (`sup/`, `web/`, `alto/`).

#### Paneles 3 y 4, línea a línea (13-dic-2026, cuarta conversación)

`design/mueble/foto/lineas.py` (el `lineas.py` de la conversación de relevo no
se llegó a guardar; rehecho): cada segmento impreso largo de la web (≥ 90 px),
llevado a la foto enderezada con la transformación de `casar`, se busca a ±8
px; recta `foto = a·web + b` con todos y residuos. Columna «foto»: px desde el
filo de la placa, a 760 de ancho.

**Panel 3 (foto 14).** Las 8 horizontales y las 5 verticales caen a ±1 px de
una recta: **dentro, el panel está bien** (filas de osciladores, ruidos y
random, todo en su sitio relativo). Recta: y_foto = 0,9844·y_web + 17,2;
x_foto = 0,9959·x_web − 1,7. Primera línea a 36,1 de la placa (web 19), última
a 740,0 (21,5 del filo de abajo; web 26). La foto 00 da también la primera a
**38** pero la última a 751 (9 del filo) y el estiramiento al revés: lo que
repiten las dos es solo el **margen de arriba, 36–38 contra 19**; el de abajo
queda entre 9 y 21 (web 26) y el estiramiento de 1,6 % es ruido (criterio
«diseño, no foto»). Propuesta: placa cuadrada como está y **todo el contenido
≈ 14 px más abajo** (arriba ≈ 33, abajo ≈ 12, ±5), sin estirar nada.

**Panel 4 (foto 04).** Las 13 horizontales y las 17 verticales caen a ±0,6 px
de una recta, salvo una: **la raya de arriba del recuadro SYNTHI 100 está 4,6 px
más abajo en el real** (la de abajo casa: el recuadro es ≈ 5 px más bajo). Lo
demás: x_foto = 1,0326·x_web − 13,4; y_foto = 1,0115·y_web − 6,5. Es decir,
**el contenido del 4 está dibujado en la web un 3,3 % más estrecho y un 1,2 %
más bajo** que en el real, todo de una pieza (ningún recuadro fuera de su
sitio). Márgenes real (web), px: izq 33,5 (45,5), der 43 (52,5), arr 13,7
(19,8), ab 5,3 (13). La 00 no sirve aquí: el 4 cae en su borde (distorsión del
objetivo; residuos de ±5 a ±20 px, la mitad de las verticales sin pico).
Propuesta: recolocar el contenido del 4 con esa recta (posiciones, no tamaño
de los mandos), solo si Carlos lo da por bueno: es una sola foto.

(Línea 379 del 4: falsa alarma con ±14; la cabecera tiene dos rayas a 12 px y
se cogía la vecina. Con ±8, en su sitio.)

**Hecho (13-dic-2026, Carlos: «¡Adelante!»).** La regleta, dada por buena tal
como está (lo imaginado bajo las clavijas incluido). Los paneles 3 y 4, a la
placa real, como el 7: `src/assets/js/utils/panelPlaca.js` (P3, P4 y
`aPlaca`: cajas por sus dos cantos para que las vecinas no se solapen al
redondear a 1/64; `dy` para los desplazamientos de las piezas). Los
blueprints guardan lo medido y lo pasan por ahí; los generadores, la misma
matriz en cada capa (tornillos del 4 deformados al revés para salir
redondos).

- **Panel 3**: y' = 17,24 + 0,982·y (en x, nada). **Corrección a lo propuesto**
  («bajar 14 px sin estirar»): la última raya del 3 no es la de 734 sino la de
  745,5, y en la foto 14 queda a 11 px del filo (web 14,5); bajar 14 la habría
  dejado en el filo. Lo que dice la foto es lo mismo que en el 4: lo impreso,
  un 1,8 % más apretado en vertical, con la primera raya a 36 y la última a
  749,3.
- **Panel 4**: x' = −13,4 + 1,0326·x, y' = −6,55 + 1,0186·y (la y, ya
  normalizada a la placa de 760: la foto 04 da 0,993). Además, el canto
  derecho de la placa EMS (en la foto, a 740,5; con la transformación salía a
  752) y la raya de arriba del recuadro SYNTHI 100 (+4,5).
- **Comprobado**: en la captura, los centros de todos los mandos de los dos
  paneles caen a < 0,1 px de donde la transformación lleva los de antes (las
  piezas no cambian de tamaño). `casar_todos.py` con las capturas nuevas:
  recortes 0,000 y márgenes real (web) arr/ab 0,048 (0,047) / 0,015 (0,014)
  en el 3 y 0,025 / 0,008 / 0,044 (0,043) / 0,055 en el 4; `lineas.py`, todas
  las rayas en su sitio, sin ninguna marcada. Paneles 1, 2, 5, 6 y 7,
  idénticos.
- Referencia del mueble renovada: estaba atrasada desde el commit de la
  regleta (f12df8ad: el armario mide 51 px más con el riel y la regleta
  medidos), y ahora lleva además los paneles 3 y 4 nuevos.

Siguiente: la revisión del pupitre y del armario (sin listón entre 6 y 7, el
7 más estrecho y enrasado abajo, cuero más estrecho; franja, riel, canal +
madera junto a los costados, también en la regleta); después, la fase C.

**Sin cinta métrica (Carlos, 13-dic-2026: «No voy a medir nada»).** Todo sale
de las fotos. Para el ancho de las placas del pupitre respecto a las de
arriba, el camino propuesto: **el mueble mide lo mismo de ancho arriba y
abajo** (los costados bajan rectos). En la 00, medir el ancho entero entre
costados en el plano del armario (en anchos de placa de arriba: 4 placas, 3
separadores y los dos tramos costado–placa) y en el plano del pupitre (en
anchos de matriz: listón, matriz 5, cuero, matriz 6, 7 y lo que quede hasta
el costado; el 7 = 0,925 matrices y el cuero ≈ 572/760 ya están medidos). Al
ser el mismo ancho, el cociente da matriz / placa de arriba sin regla. Ojo:
los costados se ensanchan al bajar (03), así que hay que medir por dentro de
los costados a la altura de cada plano, y comprobarlo con una segunda foto
si alguna enseña los dos planos enteros. Error esperado: el de la 00
enderezada (rms 7 px en el armario), ±1 %.

#### Pupitre: el ancho, sin cinta métrica (13-dic-2026, quinta conversación)

**El método del cuaderno, con un cambio.** La 00 no enseña los costados
enteros (el izquierdo del armario sale cortado, y en el pupitre los dos caen
en el borde, donde la distorsión del objetivo encoge 12–16 unidades). Lo que sí
enseña es que **a la altura del pupitre los dos costados son un listón de
madera recto, pegado a la matriz 5 y al 7** (en el pupitre enderezado salen
verticales: están en su plano). Así que se suma tramo a tramo, cada uno de la
foto que lo ve mejor: los del centro, de la 00 enderezada por sus placas; los de
los lados, de las de cerca, que los ven de frente.

Herramientas nuevas en `design/mueble/foto/`: `pupitre00.py` (la 00 enderezada
por la matriz 6 y la 5, que se suponen iguales: la incógnita es el cuero; con
k1 = 0 casa mejor que con la del armario, rms 1,3 contra 4,4) y
`ancho_pupitre.py` (la tabla de tramos con su fuente, el cociente y las tres
láminas).

| Tramo | Armario (placas de arriba) | Pupitre (matrices) |
|---|---|---|
| Costado (madera de delante / listón) | 31 (03) | 27 (16: 26–28; 11: 30; 00: 23–24) |
| Junto al costado | canal 32 + madera 18 + rendija 4 (03; a la derecha, igual: la 00 lo da parecido) | rendija 4 a la izq. (16: 3–4); 15 a la der. (11: 12; 00: 19) |
| Placas | 4 × 760 | matriz 760 + cuero **577,5** (00: 576,6–578,4 con k1 de 0 a 0,05) + matriz 760 + rendija **5** (00: 4,5–5,6) + 7 de **703** (0,925) |
| Entre placas | 3 separadores de 80 | — |
| **Por dentro de los costados** | **3388** | **2824,5** |

**Una matriz mide 3388 / 2824,5 = 1,20 placas de arriba** (912 px de la web si
la de arriba mide 760). Error: ±3 en cada separador, ±3 en cada tramo de los
lados, ±6 en el cuero, ±4 en la rendija de la derecha: ±1 %. **Comprobación
independiente**: el costado del pupitre (27 matrices) pasado a placas de arriba
da 32,4, y el del armario mide 31: es la misma tabla. (Los capuchones daban
1,08 o 1,18 según el color: no servían.)

Con eso, en px de la web (placa de arriba = 760): matriz **912 × 866**; cuero
**693**; rendija 6–7; **panel 7, 843 × 903**; a los lados, rendija 5 a la
izquierda y 18 a la derecha, y el costado, 32. El ancho entero sale igual arriba
y abajo (3450–3453): lo que la web llama hoy «costado de 57» es, en el real,
costado de 31 + canal + madera + rendija (54) arriba, y listón de 32 + rendija
abajo.

**El 7, por arriba**: en la 00 enderezada, su canto de arriba queda **28–31
unidades de matriz** sobre el de las matrices (k1 de 0 a 0,05), y abajo
enrasa con ellas (739–742 contra 738). Es lo que da su proporción de la fase A
(760 × 814 a escala 0,925 = 703 × 753, contra 722: 31). Lo de «≈ 15» de la
revisión venía de la 02, donde la barra negra del fondo tapa el canto de
arriba del 7: el tornillo de su margen sale cortado por la mitad (lámina
`02_panel7_arriba_tapado.jpg`). La 02 da solo un mínimo (17).

**Franja negra sobre las placas**: 63 (03), 54 (04), 61 (14): **59** (web 46).
Tapa, 32–34 (web 34, bien). Riel, ya en 57 (regleta).

Enseñado a Carlos en `synthi-proporciones/pupitre/`
(`anchos_arriba_y_abajo.png`, `pupitre_00_medido.jpg`,
`costados_de_cerca.jpg`, `02_panel7_arriba_tapado.jpg`). **Pendiente de su
visto bueno** antes de tocar la web. Propuesta de cómo meterlo: el pupitre se
dibuja en unidades de matriz (los paneles 5, 6 y 7 siguen midiendo 760 en el
DOM) y su plano lleva un `scale(1,20)` más en la transformación que ya tiene
(perspectiva + giro); el armario no cambia de escala. `proporciones.json`
gana `pupitre.escala` y los tramos medidos (cuero, rendijas, listón), y pierde
las juntas y el separador inventados.

**Visto bueno de Carlos (13-dic-2026: «¡Adelante!»)** al 1,20 y a meterlo así.
Relevo para la conversación siguiente (la quinta acabó en 214 k de contexto):

1. `proporciones.json`: `pupitre.escala` 1,20 (matrices en unidades de matriz:
   760); `costado` 31 y un `tramoLado` {canal 32, madera 18, rendija 4} en el
   armario; `franja` 59; en el pupitre, `cuero` 577,5, `rendija67` 5,
   `rendijaIzq` 4, `rendijaDer` 15, `liston` 27 y el 7 a 0,925 (703 de ancho;
   su alto, 814 × 0,925 = 753, **enrasado abajo** con las matrices: asoma 31
   por arriba). Fuera: las juntas grises del cuero y el separador entre 6 y 7.
2. `generar_mueble.py`: el armario con costado 31 + tramo 54 a cada lado,
   también en la regleta (canal + madera, con los dos tornillos plateados de la
   12); el pupitre dibujado en unidades de matriz (ancho por dentro 2824,5 +
   dos listones) con los huecos en su sitio medido. Ojo: el ancho total debe
   salir igual arriba y abajo una vez escalado (3450 ± 5).
3. `muebleGeometry.js`: huecos del pupitre en su x medida (no por columnas del
   armario) y su y (el 7, enrasado abajo); `transformPupitre` con
   `scale(escala)` además de la perspectiva y el giro, con el origen en el
   centro del borde de arriba; `proyectarPupitre` y el ensanche, con la escala.
   El reposabrazos, igual. Los paneles 5, 6 y 7 siguen midiendo 760 en el DOM.
4. Tests: `muebleGeometry.test.js` (escala, huecos, anchos iguales arriba y
   abajo, el 7 enrasado), los del SVG del mueble, y la referencia visual del
   mueble renovada. `npm test` verde; `superponer_mueble.py` con la 00 para
   enseñárselo a Carlos (`synthi-proporciones/pupitre/`).
5. Después, la fase C.

#### Pupitre y armario: metidos en la web (13-dic-2026, sexta conversación)

Hechos los pasos 1–4 del relevo, como se dijeron:

- `proporciones.json`: `costado` 31, `tramoLado` {canal 32, madera 18,
  rendija 4}, `franja` 59; `pupitre` con `escala` 1,2, `liston` 27,
  `rendijaIzq` 4, `cuero` 577,5, `rendija67` 5, `rendijaDer` 15, `escala7`
  0,925. Los bordes del pupitre (16 y 24) y el reposabrazos (112), que eran
  estimados, pasan a unidades de matriz sin cambiar lo que se ve: 13, 20 y 93.
- `generar_mueble.py`: armario de 3450 (3388 por dentro de los costados). Junto
  a cada costado, el canal baja de la tapa al riel y la madera va de 12 sobre
  el canto de arriba de las placas a 14 bajo el de abajo (foto 03, por
  perfiles en la placa 1 enderezada). **La madera del armario también lleva dos
  tornillos plateados** (foto 03: a 86 y 661,5 del canto de arriba de la placa,
  a 5 de su canto de fuera); el relevo solo los decía en la regleta, pero la 03
  los enseña igual. En la regleta, canal y madera de arriba abajo con sus dos
  tornillos (foto 12 enderezada por PAN OUTPUTS: en el centro de la madera, a
  −99 y 38,5 de la raya de arriba de los recuadros; **el de arriba asoma a
  medias bajo el riel**, recortado a la regleta). El pupitre, en unidades de
  matriz: 2878,5 × 785,95; escalado, 3454 (el armario, 3450: dentro del ± 5).
- `muebleGeometry.js`: `pupitreEnUnidades` (la misma cuenta que el
  generador) y `anchoArmario`; el pupitre, centrado en el armario;
  `transformPupitre(x, y, escala)` devuelve también `left` y `top`: el 7 mide
  760 en el DOM y su escala propia (0,925) se hace desde el origen común, así
  que su caja del DOM no cae en su hueco, pero la transformada sí. A 0° el
  pupitre lleva `scale(1.2)` y nada más. `PANELES_PUPITRE` ya no son
  columnas del armario: es el orden de izquierda a derecha.
- Tests: `muebleGeometry.test.js` (escala, tramos, huecos donde se midieron, el
  7 enrasado y asomando 31, ancho igual arriba y abajo, la cuenta del navegador
  con la escala, también para el SVG del pupitre) y `muebleRegleta.test.js`
  (tramo junto a los costados con sus tornillos). Referencia visual del mueble
  renovada: los siete paneles salen idénticos. `npm test`: 5239, verde.
- `foto/superponer_mueble.py`, al día con el pupitre en unidades de matriz
  (k1 = 0 en el pupitre, como en `pupitre00.py`). **En la 00 enderezada por la
  matriz 6, la 5 y el 7 caen en sus huecos**, también el canto de arriba del 7.

Enseñado a Carlos en `synthi-proporciones/pupitre/` (`web_pupitre_contra_foto00.jpg`,
`web_pupitre_lineas_sobre_foto00.jpg`, `web_armario_contra_foto00.jpg`,
`web_mueble_40grados.png`). Pendiente de su visto bueno a cómo se ve; después,
la fase C.

**Visto bueno de Carlos (13-dic-2026: «Adelante»)** a cómo se ve, también a los
tornillos del armario y al de arriba de la regleta medio tapado. Sigue la
fase C en una conversación nueva. Ojo con «Siguiente» (arriba): la textura del
pupitre ya no mide 3394 × 800, sino lo de `mueble_pupitre.svg` en unidades de
matriz (2878,5 × 785,95; la web la escala ×1,2), con los huecos de
`pupitreEnUnidades` (`utils/muebleGeometry.js`) / `HUECOS_PUPITRE`
(`generar_mueble.py`), sin listón entre la 6 y el 7. Los intermedios de esta
fase, borrados (se rehacen con `foto/superponer_mueble.py`).

### Fase C (13-dic-2026, séptima conversación)

#### Paso 1: la textura del pupitre, de las fotos

Decidido ya en `ESTRATEGIA-PLATAFORMAS.md` («el pupitre como imagen»): de foto
solo lo que rodea a las placas, con los retoques que hagan falta (perspectiva,
enderezado, luz); las placas, vectoriales. No quedaba ninguna decisión de diseño
abierta que no se pudiera tomar con ese criterio, así que no se le preguntó a
Carlos antes; se le enseña el resultado.

Generador: `design/mueble/foto/generar_pupitre_foto.py` → `src/assets/panels/
mueble_pupitre_foto.webp`, **2879 × 786** (una unidad de matriz, un píxel;
la web lo escala × 1,2), ~32 KB. Tarda 6 s. Toma los originales de 4000 px
(`ORIGINALES`, como `armario.py`), que dan ~1,3 px por unidad; sin ellos, las
de 1600 de `fotos/` (la mitad: sale borrosa).

De dónde sale cada cosa (las tres fotos enderezadas en el plano del pupitre,
con las esquinas de placa de `proporciones.py`):

| Zona | Foto | Notas |
|---|---|---|
| Carpeta de cuero del centro, bandeja (8 compartimentos), franjas, borde de delante | 00, por la matriz 6, k1 = 0 | la única que ve el pupitre entero con una sola luz |
| Listón y rendija de la izquierda (y ≥ 44) | 16, por la matriz 5 | la 00 los tiene en el borde de la foto, doblados. Ojo: la esquina de abajo de la 16 en `proporciones.py` es la línea impresa bajo la rejilla, no el canto; puesta a 676,2 unidades del canto de arriba, el canto de abajo cae en 765,95 (medido en la enderezada) |
| Listón y rendija de la derecha, de y ≈ 300 abajo | 11, por el 7 (recuadro de abajo a 1,025 anchos) | arriba, la 00, que lo ve bien hasta ahí; la 11 lo tiene en sombra |
| Lo que no ve ninguna (borde de delante bajo la matriz 5, barra de arriba a la izquierda, pie del listón derecho) | — | copiado de la misma franja, reflejado desde el tramo bueno más cercano de la fila (los listones, de la columna) |

Lo que se vio por el camino:

- **La barra negra del fondo** (arriba, hasta el canto de las matrices): en la
  16, de cerca y desde arriba, brilla y tapa el arranque del listón; en la
  00, que mira de frente como la web, el listón sube hasta arriba. Se sigue a
  la 00.
- **El 7 en la 00 sale algo torcido** con la homografía de la matriz 6: su
  canto de arriba sube de 13 a 3 hacia la derecha. Lo claro que asoma fuera
  de un hueco a menos de 15 unidades se trata como «sin foto» y se rellena.
- **Color**: la 16 y la 11 se llevan a la 00 con una ganancia por canal
  (cociente de medias de la madera de los listones). Igualar media y
  desviación por canal teñía de azul: en la 11 el azul de la madera es casi
  plano y salía multiplicado. Lo que no es madera (las rendijas, cuero
  negro), en gris: la luz de la 11 lo azulea.
- **Luz**: en la 00 la carpeta tiene el doble de luz abajo que arriba (19 →
  45: el techo reflejado en el cuero). Perfil por filas de la carpeta,
  ajustado con una parábola y dividido con fuerza 0,7 (queda un degradado
  suave, no plano).
- **Retoques**: motas claras del cuero, a su media local; brillos de la
  madera (uno blanco en el listón izquierdo de la 16), a la madera de
  alrededor; un anillo de 5 unidades alrededor de cada placa, con lo de
  fuera reflejado hacia dentro, para que el canto de la placa de la foto no
  asome junto a la vectorial; la rendija de 5 entre la 6 y el 7, ranura
  oscura; sombra de contacto que se apaga en ~7 unidades. Dentro de cada
  placa, el hueco oscuro del SVG (lo que se ve con el panel en PiP).

En la web: la pieza `pupitre` de `muebleView.js` pasa de `mueble_pupitre.svg`
a la WebP (mismo sitio, misma transformación: el SVG sigue generándose como
plano de referencia y para los tests de geometría). Test:
`tests/utils/mueblePupitreFoto.test.js` (tamaño = `pupitreEnUnidades`
redondeado, peso, que la vista la use).

Mejorable, si Carlos lo pide: generarla a 1,2 px por unidad (la 00 da 1,3), que
la web no tenga que ampliarla; el listón izquierdo tiene un tramo algo más
oscuro donde se quitó el brillo.

Enseñado a Carlos en `synthi-proporciones/pupitre-foto/`
(`web_mueble_antes.png`, `web_mueble_con_textura.png`, `web_mueble_1600.png`,
`textura_pupitre.png`). Referencia visual del mueble renovada; los siete
paneles, idénticos. `npm test`: 5243, verde.

#### Relevo: paso 2, el canvas (para la conversación siguiente)

La séptima conversación acabó el paso 1 con 210 k de contexto. Lo que se sabe
para el paso 2 (`pupitreCanvas.js`), del inventario del DOM en Chromium
(vista de mueble, sin tocar nada):

- **Matrices 5 y 6: 9 elementos cada una** (la matriz ligera del arreglo 1:
  dos `<img>` de rejilla, de cerca y de lejos, que el CSS alterna con
  `is-low-zoom`; el fondo, `<img>`; los pines puestos, `<button>` creados al
  vuelo). Pintarlas es fácil: fondo + rejilla + un círculo por pin puesto
  (su color: `PIN_CSS_COLORS`).
- **Panel 7: 679 elementos**: un `<svg>` en línea (fondo, con 51 `<text>`,
  148 `<use>`, 9 `<mask>`, una hoja `<style>`), 55 `<img>`, 24 `<button>`, 8
  `<input>`, 231 con `transform`, 72 con `border-radius`, 12 con
  `background-image` (dos `radial-gradient` y las teclas, `url(...svg)`), y
  **40 pseudoelementos** (`.knob-inner::after`, la raya del mando, amarilla;
  `.knob-center::after`) que no están en el DOM: hay que leerlos con
  `getComputedStyle(el, '::after')`. Sombra interior en
  `.panel7-joystick-pad`.
- Ojo con el `<svg>` en línea como imagen: un SVG pasado a `<img>` no carga
  fuentes de fuera; sus `<text>` saldrán con la del sistema si no se
  incrusta la fuente (o se pintan aparte).
- Propuesta para no atascarse: empezar por el pintor genérico solo con
  `<img>`, SVG en línea, cajas con color/borde/radio y transformaciones
  compuestas; medir cuánto se parece al panel vivo (captura contra canvas,
  como dice «Tests que tienen que fijarlo» arriba) y añadir casos especiales
  (pseudoelementos, faders, gradientes) por orden de lo que más se note.
- La pieza: el `<canvas>` lleva la clase `mueble-pupitre` y ocupa el sitio de
  la WebP (2878,5 × 785,95 unidades, `cssDelMueble` lo coloca y lo inclina);
  resolución 1,2 px por unidad (= escala 1 de la web, lo decidido); la
  textura, de fondo, y cada panel en `pupitreEnUnidades().huecos` (el 7, a su
  `escala` 0,925). Los paneles vivos, transparentes y con
  `content-visibility: hidden`, solo para el toque.

#### Paso 2: el lienzo (13-dic-2026, octava conversación)

No quedaba ninguna decisión de diseño abierta (lo de «Decidido: cómo se monta»
y el relevo lo cerraban todo), así que no se le preguntó a Carlos antes.

Hecho: `src/assets/js/ui/pupitreCanvas.js` y su enganche en `muebleView.js`
(la pieza `pupitre` es ahora un `<canvas class="mueble-pieza mueble-pupitre">`
de 3454 × 943 px, que `cssDelMueble` coloca e inclina como a la WebP; si el
navegador no da un contexto 2D, vuelve la `<img>` de la textura). El lienzo:

- **Fondo**: la textura de las fotos, ampliada × 1,2 (1 px = 1 unidad de
  matriz en la WebP; el lienzo, 1,2 px por unidad, lo decidido).
- **Cada panel**, en su hueco de `pupitreEnUnidades().huecos` (el 7 a 0,925),
  por el **pintor genérico**: recorre el DOM vivo y pinta cajas (color,
  `background-image` de url y de degradados lineales y radiales, borde,
  radios, sombras de fuera y de dentro), `<img>`, `<canvas>`, texto,
  `::before`/`::after` y el asa de los `<input type=range>` (por su valor;
  la imagen y el tamaño del asa, en la tabla `ASAS_RANGO`, porque el
  `::-webkit-slider-thumb` no se puede leer). Posiciones: `offsetLeft/Top` +
  `clientLeft/Top` del `offsetParent`, compuestas con la transformación de
  cada antepasado (`translate`/`rotate`/`scale` sueltos y `transform`, con su
  `transform-origin`). Orden entre hermanos: z negativo, en flujo,
  posicionados, z positivo.
- **Comprobado en los dos navegadores**: un elemento transformado es
  `offsetParent` de sus hijos (Chromium y Firefox), y dentro de un panel con
  `content-visibility: hidden` `offsetLeft`/`getComputedStyle` dan cifras
  buenas (fuerzan el layout del contenido saltado: la primera lectura de todo
  el panel 7, 38 ms en Chromium; las siguientes, 3).
- **SVG en línea** (el fondo del panel 7, 56 KB, 51 `<text>`): se pasa a
  imagen una vez (y otra si el MutationObserver ve un cambio dentro), con las
  `@font-face` de la página metidas dentro como `data:` (si no, salía con la
  letra del sistema). **`<img>` de SVG sin tamaño propio** (la rejilla de las
  matrices: `width="100%"`, sin `viewBox`): un canvas la toma de 300 × 150 y
  salía cortada; se rehace con el tamaño de su caja (`svgSinTamano`).
- **Repintado**: MutationObserver por panel (atributos, hijos, texto) y
  `input`/`change`; agrupado en un `requestAnimationFrame`, como mucho cada
  100 ms (`INTERVALO_MIN_MS`). Un panel que vuelve de la PiP se pinta en el
  acto (en el propio callback del observador de `#viewportInner`, antes del
  siguiente fotograma: no se ve el hueco ni uno). El cambio de `is-low-zoom`
  repinta los tres (la rejilla de cerca o de lejos, como el DOM). Los faders
  movidos por programa (`slider.value = …`: ni atributo ni evento) avisan
  sombreando la propiedad `value` de esa instancia (`avisarValor`).
  Transiciones y animaciones finitas en curso: un repintado al acabar.
  En la vista plana, todo desconectado.
- **CSS**: con `body.pupitre-en-lienzo`, los tres paneles del pupitre en el
  mueble llevan `opacity: 0` y `content-visibility: hidden` (siguen
  recibiendo el toque). Sin soporte de `content-visibility`, no se pone la
  clase y se ven los vivos encima de la textura, como antes.

Parecido con el panel vivo de frente (vista plana, 1 px CSS → 1,2 px), media de
la diferencia por canal (0–255): **panel 5: 12,5; panel 6: 11,5; panel 7:
7,2**. Lo que queda: en la plana el panel lleva borde y esquinas redondeadas
(en el mueble no), y las matrices en el mueble usan la rejilla de lejos. Pintar
los tres paneles y la textura entera: ~100 ms la primera vez, ~60–70 ms después
(Chromium headless, casa); un panel suelto, bastante menos.

Tests: `tests/ui/pupitreCanvas.test.js` (geometría, lectura de
transformaciones, degradados, sombras y radios, SVG sin tamaño, faders por
programa, enganche y CSS) y, en navegador, `npm run visual:pupitre`
(`tests/visual/pupitre-lienzo.mjs`: el lienzo y los paneles ocultos, parecido
≤ 20 con cada panel vivo, fader por programa → repinta, tocar el 5 → PiP con
su hueco). `visual:compare`: los siete paneles, idénticos; referencia del
mueble renovada (se ve igual; las matrices, algo más claras: la rejilla de
lejos en el lienzo reducido). `npm test`: 5264, verde.

Línea base de `perf:ui -- ambos --comprobar` con `WEB=src` antes del lienzo
(rama en `1cf29df2`, la textura ya puesta; fps): Chromium idle 60,3, pan 58,0,
zoom 60,1, zoom-idle 59,9, PiP 1 pan 52,3 / zoom 23,9, PiP 5 pan 59,8 / zoom
49,6; Firefox idle 60,0, pan 59,4, zoom 59,5, zoom-idle 59,9, PiP 1 pan 53,1 /
zoom 14,6, PiP 5 pan 55,5 / zoom 16,3. Todo por encima del mínimo.

**Medido con el lienzo (13-dic-2026, misma conversación): EMPEORA. No está
listo para main.**

`perf:ui -- ambos --comprobar`, `WEB=src`, mismas condiciones que la línea base
de arriba (fps, antes → con el lienzo):

| Escenario | Chromium | Firefox |
|---|---|---|
| idle | 60,3 → 59,9 | 60,0 → **48,0** (bajo el mínimo de 50) |
| pan / zoom de la vista | 58,0 / 60,1 → 58,2 / 60,0 | 59,4 / 59,5 → **46,2 / 47,3** |
| zoom-idle-sharp | 59,9 → 59,9 | 59,9 → **46,6** |
| PiP 1 pan / zoom | 52,3 / 23,9 → 47,7 / **14,2** | 53,1 / 14,6 → 43,1 / 16,2 |
| PiP 5 pan / zoom | 59,8 / 49,6 → 50,0 / **21,8** (bajo el mínimo de 32) | 55,5 / 16,3 → 47,5 / 16,0 |

`medir-pip.mjs` (Xvfb, `VISTA=mueble`, solo llegó a Firefox:
`resultados-2026-12-13-lienzo-mueble.csv`): reposo sin PiP **46,7** (antes 59),
reposo con la PiP del 2 **23,3** (antes ~59), y el arrastre falló («El arrastre
no movió la PiP»: 10,8 fps). Chromium no se llegó a medir.

Lo comprobado antes de cortar:

- **No es un bucle de repintado**: en reposo, 0 pintadas del lienzo en 3 s y
  ninguna mutación en los paneles; durante el zoom de la PiP del 5, 0 pintadas
  y 5–6 mutaciones.
- **Chromium, PiP del 5**: la primera vez que se despliega, 20,6 fps; la
  segunda (ya desplegado), 60. Hipótesis: el contenido con
  `content-visibility: hidden` nunca se ha pintado, y al salir a la PiP el
  navegador lo hace todo de golpe (estilo, layout, pintado de la rejilla) en
  mitad del gesto; `perf:ui` cierra y vuelve a abrir la PiP en cada escenario.
- **Firefox pierde ~12 fps sin hacer nada**: coste por fotograma sin cambios.
  Sospechosos, sin medir: el lienzo de 3454 × 943 bajo `perspective` (¿lo
  vuelve a componer o a subir en cada fotograma, en software?), o los tres
  paneles con `opacity: 0` y `content-visibility: hidden` bajo la perspectiva.

#### Relevo: el lienzo empeora (para la conversación siguiente)

1. Antes de nada, **medir otra vez la línea base y el lienzo seguidos** en
   `casa`, sin nada más corriendo (el ruido entre pasadas puede ser grande);
   para el A/B basta con `git stash` o con quitar la clase `pupitre-en-lienzo`.
2. **Firefox en reposo**: perfil con `PERFIL_FIREFOX=…` de `medir-pip.mjs` y
   `leer-perfil.py` (sección «Dónde se va el tiempo»). Variantes a medir con
   `MODOS` (CSS inyectado): el lienzo con `display: none` (¿vuelve a 59?); los
   paneles del pupitre con `display: none` en vez de `opacity: 0` +
   `content-visibility`; el lienzo sin `perspective` (inclinación 0); un
   lienzo más pequeño (escala 1 de la WebP, 2879 × 786, como la `<img>` de
   antes, que no costaba esto).
3. **Chromium, la primera PiP**: medir si es eso (abrir dos veces); si lo es,
   probar a quitar `content-visibility` mientras el panel está desplegado y
   ver si un `contain-intrinsic-size`/`content-visibility: auto`, o hacer que
   el panel se pinte una vez al cargar, lo arregla.
4. Si el lienzo no se puede hacer barato en Firefox, volver a pensar el plan
   con Carlos (la textura como `<img>`, que ya estaba bien, y los paneles
   vivos como antes).

Lo que sí funciona y vale: el pintor (parecido 7–12 con el vivo; tests
verdes), el repintado y el toque. Scripts de prueba de esta conversación, en
el repo: `scripts/perf/pupitre-lienzo/` (`abrir.mjs` abre la web desde `src/`
en Chromium headless o, con `NAV=firefox`, en Firefox; `Q='?perf=1'` añade la
consulta; `comparar.mjs` deja el lienzo y el vivo de cada panel en
`test-results/pupitre-lienzo/`; `zoompip.mjs`, la PiP del 5 abierta dos veces
con zoom; `bucle.mjs`, pintadas y mutaciones en reposo; `sonda.mjs`,
`offsetParent` y `content-visibility`). Se lanzan desde la raíz del repo:
`node scripts/perf/pupitre-lienzo/bucle.mjs`.

**Se sigue en el PC de Carlos** (13-dic-2026), con pantalla y GPU: allí las
mediciones de `medir-pip.mjs` y `perf:ui` son de verdad, no por software en
Xvfb como en `casa`. Primero, repetir allí la línea base (`git stash` o la rama
en `1cf29df2`) y el lienzo, seguidos.
