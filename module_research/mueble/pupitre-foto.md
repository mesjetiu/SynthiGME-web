# El pupitre como imagen, con la textura de las fotos — cuaderno de trabajo

> **Antes de seguir con el pupitre: las proporciones reales de cada panel**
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

Fase B (con su visto bueno): llevarlo a la web. Ojo, es un cambio grande: hoy
todo da por hecho 760 × 760 (blueprints, matrices, PiP, mueble, tests,
`visual:compare`). Opción a estudiar: mantener 760 de ancho y que el alto
salga de la proporción real de cada panel, con los márgenes recuperados en
los fondos y los blueprints.

Fase C: lo de arriba (marcos de foto y pupitre como imagen), ya con las
medidas buenas.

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
