# Hoja de ruta (26-nov-2026)

Documento de entrada: dónde está el proyecto y en qué orden se sigue. El
detalle vive en los documentos que se citan; aquí solo el mapa.

## Dónde estamos

- **Historia.** Noviembre 2025 – marzo 2026: unos 1.570 commits y la release
  **v0.8.0** (16-mar). Los días 18-19 de marzo, ya sin release: el refactor de
  `app.js` y el banco de filtros de octava. Julio y septiembre: solo
  auditoría, tests y documentación. Desde el 22-sep, nada hasta finales de
  noviembre.
- **v0.10.0** (20-dic-2026): la primera visita, repasada (carga, sesión, avisos), y
  el menú de la app de escritorio, al día con la web.
- **v0.9.0** (20-dic-2026): cierra la etapa del mueble, la sala para tocar
  juntos y los módulos que faltaban. Cuándo se sube el número: «Versionado y
  Releases» de `DEVELOPMENT.md`.
- **Código.** Sano: en septiembre pasaban 4.778 tests unitarios y 218 de
  audio en navegador real, sin tests «espejo». Ver `AUDITORIA-2026-09.md`.
- **Sonido.** Funcionan: 12 osciladores, 8 filtros, 3 moduladores de anillo,
  3 envolventes, 2 ruidos, voltaje aleatorio, reverb, eco A.D.L., banco de octavas,
  convertidor de altura a voltaje, 2 envelope followers, 3 slew limiters, el Invertor/Buffer,
  2 teclados, 2 joysticks, secuenciador, 8 entradas, 8 salidas con voltímetros,
  4 envíos y 4 retornos externos (por los canales físicos de Ajustes de Audio),
  osciloscopio, frecuencímetro y las dos matrices.
- **Sin sonido** (dibujado): «Option 1», del panel 4.
  Ver `QUE-FALTA.md`.
  (Segunda reverb, no: la máquina de Cuenca no la tiene.)

## Estado visual, panel a panel

| Panel | Fondo | Mandos sobre el fondo | Falta |
|---|---|---|---|
| 1 Filtros, envolventes, ring mod, reverb, eco | **vectorial** (8-dic) | cuadrados (26-nov); gate, pulsador negro como el real | nada |
| 2 Osciloscopio, frecuencímetro, octavas, entradas | **vectorial** (26-nov) | cuadrados; envíos/retornos y frecuencímetro vivos desde el 18-dic; osciloscopio, los del Gould OS300 desde el 20-dic | nada |
| 3 Osciladores, ruido, aleatorio | **vectorial** | cuadrados | nada |
| 4 Voltímetros, teclado, secuenciador, slew… | **vectorial** (8-dic) | cuadrados (26-nov); Offset azul | nada |
| 5 Matriz de audio | **vectorial** | pines a <1 px | nada |
| 6 Matriz de control | **vectorial** | pines a <1 px | nada |
| 7 Joysticks, secuenciador, salidas | **vectorial** | cuadrados; faders, teclas y Clock Rate como los reales (26-nov) | nada |
| Teclados | **vectorial** | — | nada |

Todos los fondos son ya vectoriales (el último, el 1, el 8-dic) y todos los
paneles están cuadrados. El porqué de que cuadrar costase tanto (cinco modelos de
layout distintos) y la solución están en `REVISION-VISUAL-2026-09.md`.

## Lo que nadie ha tocado con las manos

Todo lo del último mes de desarrollo (3–19 de marzo) tiene tests pero no uso
real: **secuenciador**, teclados y MIDI, filtros, moduladores de anillo,
envolventes, convertidor de altura, voltímetros, banco de octavas. Y los dos
arreglos de septiembre (osciloscopio al reiniciar, menús en móvil) siguen
pendientes de verse en un navegador.

## Orden propuesto

1. **Visual.** Es lo que menos falta y lo más visible.
   1. Quitar los recuadros de depuración del panel 4 (se ven en la web publicada).
   2. Un solo modelo de coordenadas (cajas absolutas sobre la imagen), panel a
      panel, con `npm run visual:compare` en verde: 2, 3, 7, y las matrices.
   3. Cuadrar los paneles 4 y 1 midiendo sobre la foto.
   4. Vectoriales de 7, 2, 4 y 1, en ese orden (de menos a más trabajo).
2. **Prueba guiada.** Una hoja de comprobación por módulo, empezando por el
   secuenciador: qué pinchar, qué debe sonar. Lo que falle se arregla y queda
   fijado con un test.
3. **Módulos que faltan.** ~~Eco~~ (hecho, 18-dic); ~~slew limiters y envelope
   followers~~ (hechos, 18-dic); ~~segunda reverb~~ (descartada: la máquina de
   Cuenca no la tiene); ~~envíos externos~~ (hechos, 18-dic); ~~frecuencímetro~~
   (hecho, 18-dic); ~~Invertor/Buffer~~ (hecho, 24-dic). **No queda ninguno con nombre en las matrices.**
4. **Plataforma.** Micrófono e importar patches en Android, rendimiento,
   dependencias. Iba a ser la release 0.9; la 0.9.0 salió antes (20-dic) y lo
   que quede de esto va a la siguiente.

## Decisiones tomadas (26-nov-2026)

- **Fondos: solo vectoriales.** Las fotos de 1, 2, 4 y 7 se retiran de la web
  cuando su vectorial esté hecho; quedan en `design/` como referencia.
  Es para los paneles: el mueble y la sala de detrás llevan texturas pequeñas
  sacadas de las fotos (madera, cuero, pared y moqueta).
- **Matrices: como están.** No se recolocan los pines.
- **Orden: el de arriba**, empezando por lo visual.

## Siguiente paso

- **26-nov, tarde: integrado todo** (Carlos: «lo mejor es integrar… nunca
  echaría para atrás… siempre serían pequeñas afinaciones»). Las ramas
  `panel1-cuadrar`, `panel4-cuadrar` y `panel7-mandos` están en `main` con
  sus referencias visuales regeneradas; el panel 4 usa ya
  `createControlsLayer`/`placeAtCenter` de `utils/panelBox.js`. Las tres
  ramas siguen en origin y aquí: el control automático no dejó borrarlas
  (están integradas; se pueden borrar sin perder nada).
- **Clock Rate del 7**: ya no es el vernier común sino un dial de cámara
  lenta como el de la foto (`ui/slowMotionDial.js`; detalle en
  `module_research/panel7/mandos.md`, «Dial Clock Rate»).
- **Repaso de widgets contra las fotos** (26-nov), panel a panel:
  - Hecho: el **gate** de las envolventes (panel 1) es el pulsador negro de
    19 px de la foto, sin rótulo; el **Offset** del Invertor/Buffer (panel 4),
    azul.
  - Hecho el 20-dic: los **mandos del osciloscopio** son los del Gould OS300,
    en su sitio, y el aparato se comporta como él: reconstruido de su manual
    de servicio y su esquema (`module_research/oscilloscope/NOTAS.md`). Los
    provisionales (TIME, AMP, LEVEL y el conmutador X-Y) ya no están. El
    Gould es el de la versión de 1982; el de 1971 era un Telequipment D43R.
  - Los mandos del frecuencímetro (FUNCTION y RANGE, selectores verdes) y de
    los envíos/retornos externos del panel 2, inertes entonces, funcionan
    desde el 18-dic.
  - Sin cambios: los mandos de escala transparente (todos los paneles), los
    verniers Spectrol (paneles 3 y 4, que sí son así), interruptores de
    palanca, selectores de modo y LEDs.

- **1.1 hecho** (26-nov): recuadros de depuración del panel 4 fuera; su
  referencia visual, regenerada. Antes, la referencia de imagen se recapturó
  en `casa` (la de septiembre era de otra máquina y solo difería el
  suavizado del texto; ver `REVISION-VISUAL-2026-09.md`).
- **1.2, panel 2 hecho** (26-nov): cada módulo con `box: { x, y, w, h }` en
  px del panel; helper común en `src/assets/js/utils/panelBox.js` (con su
  test). Imagen idéntica en los siete paneles.
- De paso, arreglado un test inestable: los de `tests/worklets/` fallaban
  1 de cada 3 veces al reimportar el worklet en el mismo milisegundo.
- **1.2, panel 3 hecho** (26-nov): cada oscilador con su caja en
  `oscillatorSlots[].box`, y los ruidos y el aleatorio en
  `layout.<módulo>.box`; fuera `reflowOscillatorPanel` (el centrado en dos
  `requestAnimationFrame`) y la fila flex. Geometría idéntica (797
  elementos, ruta normalizada); los otros seis paneles, idénticos.
  - **Cómo se aplica la caja** (medido; está en `utils/panelBox.js`): el
    layout redondea a 1/64 px, así que cada eje va en `left/top` si la
    coordenada es exacta en esa rejilla (enteros, ,5, ,25…) y en
    `translate` si no (18,3). Con todo en `left/top` cambiaban 94.420
    píxeles; con todo en `translate`, los mandos de Noise 2 (x 174,5).
  - La imagen de referencia del panel 3 se regeneró: los mandos de la
    fila 5 (y 431,5, que antes venía de un `translate`) se pintan ahora
    ajustados a píxel, como cualquier caja de layout. 2,7 % de píxeles, nada
    movido, algo más nítidos. Ninguna regla reproducía la imagen vieja
    exacta, porque mezclaba los dos orígenes.
- **1.2, panel 7 hecho** (26-nov): joysticks y secuenciador con su caja
  en `layout.<módulo>.box`, y los 8 canales en `layout.outputChannels.boxes`
  (x 38,25 + n × 85,5; todas en la rejilla de 1/64 px, así que van en
  `left/top`). Fuera la columna flex anclada abajo con su `offset` (y 19) y
  su `padding`, `upperRow`, `lowerRow` y el `offset` por módulo; la Y de
  los joysticks ya no depende del alto de los canales.
  - `outputChannelsSection` se ha quitado: solo la usaba el montaje del
    panel 7. Los canales cuelgan de `#panel7Layout` como los demás
    módulos; `OutputChannelsPanel.createPanel(container, boxes)`.
  - Las variables `--oc-*` (medidas interiores de los canales) van ahora en
    cada canal, no en el contenedor: los interruptores del secuenciador
    usan las mismas clases y, con ellas en el contenedor, heredaban
    `--oc-button-scale: 0.85` (962 píxeles distintos). Con ellas en cada
    canal, imagen idéntica en los siete paneles.
  - `knobSize: 65` de los joysticks se queda, con su comentario: se ve a
    60 (no hay clase `knob--65`) y el test lo fija.
  - Geometría: los 303 elementos que quedan, en el mismo sitio (ruta
    normalizada); cambian `div.panel7-layout` → `#panel7Layout`, el
    contenedor pasa de y 19 a 0 y desaparecen la fila superior y
    `outputChannelsSection`. Se regenera la geometría del panel 7.
  - Ojo al comparar: los prefijos `kN_` de los SVG en línea se numeran por
    orden de llegada de las descargas, y en una de tres capturas llegaron
    en otro orden (paneles 1 y 3 «distintos» solo de ruta). Si pasa, volver
    a capturar o comparar normalizando `#k\d+_`.
- **1.2, matrices (5 y 6) hechas** (26-nov): en una matriz la «caja» es el
  **marco** (`.matrix-container`) donde se encaja la tabla de pines:
  `ui.box` en el blueprint de cada panel. Lo de dentro no cambia y **no se
  ha movido ni un pin**: la tabla llena el ancho del marco y `resizeToFit`
  la escala por el alto (0,999 × alto / 756). Paso medido: 9,11 × 9,67 px
  (panel 5) y 9,10 × 9,66 px (panel 6).
  - Las cajas son los valores que daba el marco viejo en «pasos»
    (`squarePercent`, `translateSteps`, `marginsSteps`, `overflowPercent`,
    `maxSizePercent`, `clip`), tal como los redondeaba el navegador a
    1/64 px; por eso van en `left/top` y el layout es el mismo al bit.
    Panel 5: x 12,71875, y 85,578125, w 779,65625, h 609,640625 (más ancho
    que el panel: la rejilla visible, centrada, mide 628). Panel 6:
    x 14,515625, y 85,96875, w 758,515625, h 609,46875.
  - `referenceSteps: 67` no lo leía nadie (`_normalizeFrame` lo descartaba):
    el panel 5 se calculaba con 69 pasos. Corregido en
    `REVISION-VISUAL-2026-09.md`.
  - Fuera también el marco de reserva de `panelAssembler.js` (valores
    viejos) y el «modo ajuste» (`matrix-adjust`, que nunca se activaba).
  - Imagen y geometría idénticas en los siete paneles: no se regenera nada.
  - Lo que queda de rareza, a propósito: el paso de pin sigue saliendo de
    la combinación ancho/alto del marco y de la celda de 12 px. Describir
    la rejilla por origen y paso (o casilla a casilla del SVG) movería los
    pines y la decisión es dejarlas como están.
- **1.3, panel 4, paso 1 hecho** (26-nov): los 23 módulos en cajas
  (`layout.<módulo>.box`, voltímetros en `layout.voltmeters.boxes`); fuera
  el árbol flex (padding, gap, fila de logo vacía, `voltmetersRow`,
  `keyboardOutputRange` con columnas, secciones y filas). Imagen idéntica
  en los siete paneles; geometría del panel 4 regenerada (solo
  desaparecen los 8 contenedores flex). Test nuevo del blueprint.
  - Una captura de `visual:compare` dio el panel 1 distinto al 99,95 %
    sin haberlo tocado (el fondo no llegó a tiempo); la siguiente, igual.
    Si un panel sale distinto casi entero, recapturar antes de mirar.
- **1.3, panel 4, paso 2: hecho y esperando el ok de Carlos**, en la rama
  `panel4-cuadrar` (un commit, ya subido; `main` sin tocar). Capturas
  antes/después, la foto y las medidas:
  <http://100.119.152.45:8080/synthigme-panel4/index.html>.
  - Cómo se midió: cajas = marcos serigrafiados, detectados como líneas
    oscuras largas (`tests/visual/lineas.py`); mandos con su centro
    `{ x, y }` relativo a la caja, x en el eje de la columna e y en el
    centro de la escala transparente (las dos en el plano del panel; el
    capuchón sobresale y en la foto sale corrido por la paralaje).
  - Lo que se le pregunta a Carlos con la entrega: (a) los capuchones de
    color de la foto asoman por debajo de los nuestros; se pueden tapar
    bajando los mandos ~5 px, a costa de descuadrar la escala; (b) en la
    foto **Offset** del Invertor/Buffer tiene capuchón **azul** y el
    blueprint lo tiene blanco; (c) las etiquetas del selector se
    han ocultado porque están serigrafiadas.
  - **Al recibir el ok:** `git checkout panel4-cuadrar && git rebase
    main`, `npm run visual:capture` y copiar `panel-4.png` y
    `panel-4.geom.json` de `tests/visual/current/` a `baseline/`,
    `npm run visual:compare` en verde, `git commit --amend` (quitar del
    mensaje la línea de «pendiente»), y a `main` con `merge --ff-only`;
    borrar la rama aquí y en origin. Si pide cambios, se hacen en la rama.
  - Arreglado de paso: `signalFlowHighlighter.js` buscaba el marco del PVC
    como `.panel4-pitchToVoltageConverter` (la clase es
    `.panel4-pitchVoltageConverter`). No se notaba, porque el marco también
    es `.synth-module` y lo encontraba por ahí; queda fijado con un test.
- **1.3, panel 1, paso 1 hecho** (26-nov): los 16 módulos en cajas, por
  id de módulo (`layout.filters.boxes`, `envelopeShapers.boxes`,
  `ringModulators.boxes`, `reverberation.box`, `echo.box`); fuera la
  columna flex con su `offset` y 40, el padding, las filas y sus anchos y
  gaps. Todas las cajas enteras, en `left/top`. Imagen idéntica en los
  siete paneles; geometría del panel 1 regenerada (solo cambia el
  contenedor, de y 40 a 0, y desaparecen las dos filas flex).
  - Arreglado el error conocido: filtros, moduladores de anillo y reverb
    ya no reciben `offset` (lo aplicaban como `transform` y el ensamblador
    lo borraba). Las envolventes ya no se ponen `position: relative`
    encima de su caja.
- **1.3, panel 1, paso 2: hecho y esperando el ok de Carlos**, en la rama
  `panel1-cuadrar` (un commit, ya subido; `main` sin tocar). Capturas
  antes/después a 2×, la foto y las medidas, en la carpeta de entregas
  (`synthigme-panel1/`, con un `index.html` para alternarlas).
  - Cómo se midió: marcos con `lineas.py` y perfiles de oscuridad por
    franjas (la foto está girada ~0,4°: en las fronteras que cruzan el
    panel la caja va por la media de la línea, para que no se solapen);
    mandos por la flecha ▼ serigrafiada encima de cada uno (x de la flecha;
    y = base de la flecha + 38,9, calibrado a vista en cuatro mandos);
    selector de modo, gate y LED, a vista.
  - En la rama, la capa de mandos y la colocación por el centro pasan a
    `utils/panelBox.js` (`createControlsLayer`, `placeAtCenter`). La rama
    del panel 4 tiene su propia copia local (`placeControl`): al llevar
    las dos a `main`, que el panel 4 use las de `panelBox.js`.
  - Lo que se le pregunta a Carlos: (a) como en el panel 4, los capuchones
    de la foto asoman junto a los nuestros por la paralaje; (b) nuestro
    botón de gate (16 px, con «GATE» dentro) tapa el botón negro de la
    foto (~20 px) y la palabra GATE ya está serigrafiada al lado.
  - **Al recibir el ok:** igual que en el panel 4, con `panel-1.png` y
    `panel-1.geom.json`: `git checkout panel1-cuadrar && git rebase main`,
    `npm run visual:capture`, copiar los dos de `tests/visual/current/` a
    `baseline/`, `npm run visual:compare` en verde, `git commit --amend`
    (quitar del mensaje la línea de «pendiente»), a `main` con
    `merge --ff-only` y borrar la rama aquí y en origin.
- **1.4, panel 7 vectorial: hecho y en `main`** (26-nov, con el ok de
  Carlos: «me encanta»). La foto ya no se sirve (queda en
  `design/panels/Panel7/`) y la referencia visual del 7 es la vectorial.
  - El dibujo, `design/panels/Panel7/panel7_source.svg`, lo genera
    `generar_panel7.py` (medidas en px del panel; un canal y siete clones a
    85,5 px; el joystick derecho, clon del izquierdo a +582). Necesita
    fontTools; se optimiza con `npm run optimize:svg --
    design/panels/Panel7/panel7_source.svg src/assets/panels/panel7_bg.svg`.
    Investigación, tipos de letra y medidas:
    `module_research/panel7/fondo_vectorial.md`.
  - Rótulos en Microgramma como `<text>` (igual que el panel 3); los grabados
    del secuenciador no son Microgramma (se parecen a Univers estrechada) y
    van a trazos, porque la web no carga Univers.
  - Corregido tras verlo Carlos: las flechas curvas de low/high y
    left/right se curvan hacia fuera del mando, siguiendo el dial.
  - **Mandos del 7 (26-nov): hechos en la rama `panel7-mandos`, esperando
    el ok de Carlos** antes de regenerar la referencia visual del 7 y
    llevarlo a `main`. Tres commits: el fader con el asa calcada de los
    canales sanos (sin pista; el canto del asa recorre la escala del fondo,
    de la raya del 10 a la del 0); el secuenciador cuadrado (tuercas de
    13 px en su columna, y 152,5; Clock Rate de 55 px en (380; 289,5); cada
    mando en su caja absoluta); y las teclas grises de frente, cuadradas
    («como chocolate», pidió Carlos al ver la perspectiva de la foto), con
    el hueco oscuro del teclado en el fondo. Asa y teclas son SVG como
    imagen de fondo (barato en móvil); las genera
    `design/panels/Panel7/generar_mandos.py`. Medidas y criterio:
    `module_research/panel7/mandos.md`.
  - Queda en el 7: el dial Clock Rate es el vernier común de la web (esfera
    negra 0–90); el de la foto es otro modelo (faldón cromado, cifras 1–9).
- **1.4, panel 2 vectorial hecho** (26-nov), en `main`: la web inyecta
  `panel2_bg.svg` y la foto ya no se sirve (queda en `design/panels/Panel2/`).
  Lo genera `design/panels/Panel2/generar_panel2.py`; las piezas que se
  repetían con el 7 están en `design/panels/piezas_svg.py` (el SVG del 7 sale
  idéntico). Los mandos de la web ya cuadraban con la foto (±0,5 px en x):
  no se ha movido ninguno. El Gould OS300 va entero en el dibujo (chapa,
  serigrafía, retícula y los herrajes que no tienen mando en la web); la
  pegatina del GME, no. El frecuencímetro y los envíos/retornos tienen
  mandos desde entonces, porque sin la foto desaparecían (vivos desde el 18-dic). La referencia visual del 2,
  regenerada; la de los paneles 3 y 7 cambia solo en la numeración de los
  ids de los SVG en línea (imagen idéntica). Investigación, tipos de letra,
  medidas y la propuesta para el osciloscopio:
  `module_research/panel2/fondo_vectorial.md`.
- **1.4, panel 4 vectorial hecho** (8-dic), en `main`: la web inyecta
  `panel4_bg.svg` y la foto ya no se sirve (queda en `design/panels/Panel4/`).
  Lo genera `design/panels/Panel4/generar_panel4.py` con las piezas de
  `piezas_svg.py`. Todos los mandos tienen widget: no hay mandos inertes.
  - La placa EMS va entera (letras grises con su sombra, por el
    metacrilato). ELECTRONIC MUSIC STUDIOS y MADE BY… no son Eurostile, como
    se creía, sino una palo seco redonda (tipo DIN): van en Univers a
    trazos, estirada a la tinta medida.
  - La escala del voltímetro es una y siete clones en las cajas del
    blueprint (donde gira cada aguja); los adornos de los mandos van con
    `<use>` en cada mando, más el desplazamiento de la serigrafía medido en
    la foto (hasta 2,5 px; en Gain y Offset el − y el + están 5–6 px más
    cerca del mando).
  - El SVG lleva `text-rendering="geometricPrecision"`: sin él Chrome
    separa las letras pequeñas hasta 1,5 px más de lo que dice la fuente.
    **Puede que el 2 y el 7 tengan el mismo desvío**: comprobarlo.
  - Cambio fuera del dibujo: el display del Event Time medía 62 px y se
    salía de su caja (54), tapando la pestaña SEQUENCER EVENT TIME; ahora
    `padding: 6px 16px` y cabe.
  - Referencia visual del 4, regenerada (los demás, idénticos). Medidas y
    decisiones: `module_research/panel4/fondo_vectorial.md`.
  - **Siguiente: el panel 1**, por el mismo método.
- **1.4, panel 1 vectorial hecho** (8-dic), en `main`: la web inyecta
  `panel1_bg.svg` y la foto ya no se sirve (queda en `design/panels/Panel1/`).
  Lo genera `design/panels/Panel1/generar_panel1.py`. Todos los mandos tienen
  widget.
  - La foto está girada ~0,4° y algo deformada: cada línea del marco va por
    su recta medida y las esquinas en sus cruces, porque los mandos del
    blueprint también siguen la foto.
  - Las flechas de este panel no son las del 4: casi rectas (pero curvas) y
    con la punta corta (~3,7 px). Mismo modelo, `flecha_grabada()`, ajustado
    a la plantilla promediada de los 36 mandos que las llevan.
  - Referencia visual del 1, regenerada (los demás, idénticos). Medidas y
    decisiones: `module_research/panel1/fondo_vectorial.md`.
  - **Siguiente: repaso de todos los paneles con el mismo listón** (letras,
    flechas, `geometricPrecision`, colores, triángulos…) y de los mandos de
    `design/knobs/`. **Inventario hecho** (8-dic):
    `module_research/repaso_paneles_2026-12.md`, con el orden propuesto
    (7, 2, 3, matrices, mandos). Las herramientas de medida, en
    `design/panels/medir/`.
  - **Panel 7, medido** (8-dic): todo lo que hay que dibujar de nuevo
    (▼, flechas grabadas y dobles, rótulos, gruesos, desplazamiento de cada
    parte de cada mando), en `module_research/panel7/fondo_vectorial.md`,
    «Repaso de diciembre».
  - **Panel 7, rehecho** (9-dic): `generar_panel7.py` con esas medidas
    (adornos con `<use>` en cada mando y tablas `AJUSTE_*`,
    `geometricPrecision`, flechas grabadas y dobles), mezclado con la foto,
    test atado al blueprint y referencia visual del 7. **Siguiente: el 2**
    (sin tocar el osciloscopio).
- **Plan de 1.3 (paneles 4 y 1):**
  1. **Panel 4, migración sin cambio visible.** Como en 2, 3 y 7: medir en
     `tests/visual/baseline/panel-4.geom.json` la caja efectiva de cada
     módulo (voltímetros, teclados, secuenciador, slew, inversor…), pasar
     el árbol flex (`logoArea`, `voltmetersRow`, `flex`, `gap`, `padding`,
     `offset`) a `box: { x, y, w, h }` y dejar `visual:compare` idéntico.
     Un commit.
  2. **Panel 4, cuadrar sobre la foto.** Una página de ajuste (en
     `tests/visual/`, no en la web) que pinte las cajas encima del fondo
     y deje leer coordenadas; medir cada módulo contra la foto y escribir
     las cajas nuevas. Aquí sí cambia la imagen: se regenera la referencia
     del panel 4 en el mismo commit, con capturas antes/después en
     `~/Entregas` para que Carlos lo juzgue. Al acabar, `showFrames: false`.
  3. **Panel 1, los mismos dos pasos.** Ojo con el error ya conocido:
     filtros, moduladores de anillo y reverb reciben `offset` y el
     ensamblador lo borra al reescribir `el.style.cssText`; con cajas
     desaparece. El gate y el LED, que van en px dentro del marco, pasan a
     posición relativa a la caja de su módulo.
  4. Dentro de cada módulo, los mandos con su posición relativa a la caja
     (adiós `space-evenly`), solo donde haga falta para cuadrar.

## Qué documento manda en cada cosa

| Pregunta | Documento |
|---|---|
| ¿Por dónde sigo? | este |
| ¿Está sano el código? | `AUDITORIA-2026-09.md` |
| ¿Qué le falta al instrumento? | `QUE-FALTA.md` |
| ¿Cómo aprende a usarlo quien no sabe? Tutoriales guiados (23-dic: seis, publicados, en el botón «Aprender»; falta que Carlos los pruebe) | `TUTORIALES.md` |
| ¿Plugin, app nativa, SuperCollider? (estudio, sin decidir) | `ESTRATEGIA-PLATAFORMAS.md` |
| ¿Varios aparatos en la Wi-Fi tocando un mismo Synthi? (fases 1 y 2 hechas el 20-dic: todos los módulos, con teclas, gates, botones y un solo secuenciador) | `SALA-DISTRIBUIDA.md` |
| ¿Cómo se colocan los paneles? | `REVISION-VISUAL-2026-09.md` |
| ¿El mueble entero en la vista general, el pupitre en perspectiva, PiP con marco? (fase 1 hecha en la rama `mueble`, 12-dic; falta probarla en la tablet y medir el mueble real) | `module_research/mueble/estudio.md` |
| ¿Un segundo modo sin PiP, la vista general entera con zoom y el pupitre plano? (13-dic: hecho y probado en la tablet; siguiente, botón a la vista, modo zoom por defecto y perspectiva que se aplana al ampliar; 18-dic: la vista general, en un lienzo WebGL con lo vivo encima al parar, a falta del veredicto en el móvil) | `design/zoom-general/ESTUDIO.md` |
| ¿La perspectiva según lo que se mira, el mueble entero hacia abajo y la sala de fondo? (pedido por Carlos, 19-dic; sin empezar) | `module_research/mueble/estudio.md`, «Siguiente» |
| Tareas sueltas y bugs | `TODO.md` |
| Cómo está hecho por dentro | `ARCHITECTURE.md` |
