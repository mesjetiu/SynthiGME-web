# Un segundo modo: la vista general con zoom, sin PiP — estudio (13-dic-2026)

Encargo de Carlos, 13-dic-2026, para estudiar y **no implementar todavía**. Al
principio de SynthiGME-web todo el Synthi se ampliaba con zoom; se dejó porque
no siempre salía con buena resolución, y nacieron las PiP: la vista general
quieta y cada panel en su ventana. Lo que pide ahora es **un segundo modo**,
«general con zoom», en el que se amplía la vista general entera como una gran
imagen, con los **paneles de abajo y los jacks sin perspectiva**, planos. Los
dos modos convivirían: «modo PiP» (el de hoy) y «modo general con zoom».

Pregunta: ¿hay ya código suficiente? ¿Qué hay y qué es viable?

**Respuesta corta: sí, casi todo está.** El motor de zoom de la vista general
no se borró en marzo, solo se bloqueó; el mueble ya sabe ponerse a 0° (pupitre
plano); y los fondos, que eran fotos cuando se dejó el zoom, son hoy
vectoriales. Medido aquí: con el zoom desbloqueado, el armario y la regleta se
ven nítidos a ×4. **Lo único que se pixela es el pupitre**, porque desde el
13-dic se pinta como una imagen (un lienzo) a la resolución de la página, y en
el modo plano esa imagen ya no hace falta.

> Interpretación: «jacks» = la **regleta de conectores** (las XLR y los peines
> bajo los paneles 1–4), que es lo que hoy lleva perspectiva propia (está
> hundida y sus costados fugan). Si se refería a los pines de las matrices,
> esos ya van planos en cuanto el pupitre está a 0°.

## 1. Qué hay ya en el código

### El zoom de la vista general: entero, bloqueado

`src/assets/js/navigation/viewportNavigation.js` (2.100 líneas) conserva todo
lo de antes de marzo:

| Pieza | Dónde |
|---|---|
| Los bloqueos, puestos a la fuerza al arrancar | `viewportNavigation.js:27-30` (`navLocks.zoomLocked = navLocks.panLocked = true`) |
| «Sharp mode»: al soltar el gesto, CSS `zoom` para que Chrome vuelva a rasterizar nítido (hasta ×3) | `viewportNavigation.js:86-97` (`MAX_SHARP_ZOOM = 3`, `MAX_RASTER_DIMENSION = 16384`), `:238-267`, `:655-686` |
| Resolución manual 1×–3× (Ajustes) | `viewportNavigation.js:50-84` |
| Escala máxima ×6, mínima = encajar todo | `viewportNavigation.js:278-290` |
| Animar hacia un panel o volver a la vista general | `viewportNavigation.js:300` (`animateToPanel`, expuesto en `window.__synthAnimateToPanel`, `:390`) |
| Histéresis de «lejos» (`is-low-zoom`: pines y rejillas simplificados) | `viewportNavigation.js:400-403`, `:596-633`; CSS en `main.css:1707-1710` y `:2262-2314` |
| Rueda (Ctrl = zoom, sin Ctrl = desplazar), teclado, pellizco, arrastre con un dedo | `viewportNavigation.js:1060-1130`, `:1200`, `:1372`, `:1455-1620` |
| Doble toque: antes acercaba al panel; desde marzo lo saca a PiP | `viewportNavigation.js:2009` (`setupPanelDoubleTapZoom`) |
| Opciones táctiles (varios mandos a la vez, desplazar con un dedo) | `viewportNavigation.js:32-44` |

Qué pasó (git): `ba4d21cf` (7-mar-2026, «doble clic canvas principal siempre
detacha panel») cambió los bloqueos de `false` a `true` forzados, quitó la
restauración del encuadre guardado y convirtió el doble toque en «sacar a PiP»;
`b9b34f5f` documentó el modelo «PiP-first». Antes, `6cf0e0c0` (17-feb) ya
bloqueaba el lienzo al abrir la primera PiP.

Y por qué costaba la nitidez (historia de dic-2025): `550011b2` quitó
`will-change`, `b3371ac1` y `639abf6c` (27-dic) introdujeron el CSS `zoom` al
soltar, `ef8d05da` (30-dic) el selector 1×/2×/3×, y en `issue/SVG_resolution_1`
quedaron los intentos de forzar el repintado en la tablet. Lo que no tenía
arreglo entonces: **los fondos de los paneles 1, 2, 4 y 7 eran fotos JPG**, y
una foto ampliada se pixela haga lo que haga el navegador. Hoy los siete fondos
son SVG (el último, el panel 1, el 8-dic) y las matrices ligeras pintan su
rejilla como SVG (`ui/largeMatrix.js:294-306`, imágenes «cerca» y «lejos»).

### El mueble, que ya sabe ponerse plano

| Pieza | Dónde |
|---|---|
| Geometría: huecos, perspectiva de un solo plano | `utils/muebleGeometry.js:79` (`calcularMueble`) |
| A 0° el pupitre no lleva 3D: solo la escala de cada panel a su hueco | `utils/muebleGeometry.js` (`transformPupitre`: `if (grados !== 0)`), `transformReposabrazos` (`'none'` a 0°) |
| La inclinación ya admite 0° en Ajustes | `design/mueble/proporciones.json` (`inclinacion.min: 0`) |
| Vista mueble / plana, persistidas | `utils/muebleState.js:18-47` |
| En el mueble nada se maneja (`pointer-events: none`) | `src/assets/css/main.css:2187-2190` |
| Un toque simple en el mueble despliega en PiP | `ui/muebleView.js` (`escucharToques`) |
| El pupitre pintado en un lienzo, a la resolución de la página como mucho | `ui/pupitreLienzo.js:65` (`escala = 1`), `:205-212` |
| El panel vivo del pupitre, oculto mientras su instantánea está pintada | `main.css:2195-2200` (`.en-lienzo { content-visibility: hidden }`) |
| La regleta hundida, con su techo y sus costados fugando | `design/mueble/generar_mueble.py:89-91` (`regletaFondo`), `:352` (`hueco_de_la_regleta`) |

### Lo que aguanta cualquier escala

- **Los pines**: el toque se resuelve con `clientX` y la caja de la capa
  (`largeMatrix.js`, `_puntoEnCapa`, arreglado hoy para Android): vale bajo
  cualquier transformación 2D, sea de la PiP o de la vista general.
- **Los mandos**: aros en PNG de 512 px para un mando de ~60 px (unas 8,5
  veces de margen).
- **Los fondos y la regleta**: SVG; con el CSS `zoom` del sharp mode se
  rasterizan a la escala real.

## 2. Medido (13-dic-2026)

`design/zoom-general/medir_zoom.mjs`: abre la web (desde `src/`) en Chromium a
1600×1000, quita los bloqueos y, en tres vistas (mueble a 40°, mueble a 0° y
plana), se acerca al panel 1 y a la matriz 5 con `animateToPanel`, y luego a
×4 con Ctrl+rueda; también a la regleta a ×3. Apunta la escala, si el sharp
mode llegó a aplicarse y cuántos píxeles del lienzo del pupitre caen en cada
píxel físico de la pantalla (1 = nítido). Medidas en `medidas-dpr1.json` y
`medidas-dpr2.json` (con `DPR=2`, como una tablet o un móvil); recortes en
`capturas/` (el script saca también las vistas a pantalla completa; en el repo
se dejan solo los recortes y una vista general).

| Qué | Escala | Sharp (CSS zoom) | Se ve |
|---|---|---|---|
| Panel 1 a pantalla, cualquier vista | 1,27 | 1,27 | nítido |
| Panel 1 a ×4, mueble o plana | 4,2 | 3 | nítido (`capturas/mueble40-3-panel1-x4.jpg`) |
| Regleta a ×3, mueble | 3,1–3,3 | 3 | nítida (`capturas/mueble0-6-regleta-x3.jpg`) |
| Matriz 5 a ×4, **plana** | 4,2 | 3 | nítida (`capturas/plana-5-panel5-x4.jpg`) |
| Matriz 5 a ×4, **mueble** (40° o 0°) | 4,2 | 3 | **borrosa** (`capturas/mueble0-5-panel5-x4.jpg`) |

El pupitre, en px de lienzo por px físico:

| | Vista general | Matriz a pantalla | Matriz a ×4 |
|---|---|---|---|
| DPR 1 (escritorio) | 1,03 | 0,79–0,92 | 0,24 |
| DPR 2 (tablet, móvil) | 1 | **0,39–0,46** | **0,12** |

En una tablet la matriz ya sale borrosa **solo con ponerla a pantalla**: cada
píxel del lienzo se estira a 2,5 × 2,5 físicos; a ×4, a 8 × 8. Subir la
resolución del lienzo no sale a cuenta: el pupitre desplegado mide 3394 × 930
px de la web, y a ×3 con DPR 2 serían ~57 megapíxeles (unos 230 MB de memoria)
solo para el plano, más las instantáneas de los tres paneles.

## 3. Qué falta y opciones

### A. «Mueble plano con zoom» (recomendada)

El modo nuevo = el mueble a 0°, con la regleta de frente, el zoom desbloqueado
y los paneles manejables. Cada pieza sale de algo que ya existe:

1. **Modo de trabajo en Ajustes** («PiP» / «General con zoom»), persistido
   junto a la vista y la inclinación en `muebleState.js`, con su evento. El
   modo zoom fuerza el mueble a 0° (la inclinación de Ajustes solo vale para
   el modo PiP). *Pequeño.*
2. **Desbloquear la navegación** solo en ese modo: los bloqueos de
   `viewportNavigation.js:27-30` dejan de ser fijos y siguen al modo. La
   quickbar y el menú de Electron vuelven a bloquear el lienzo, como antes de
   `ba4d21cf` (y como en `db545234`), en vez de la PiP enfocada. *Pequeño.*
3. **Paneles manejables**: en el modo zoom, fuera el `pointer-events: none` del
   mueble; el toque simple ya no despliega (resalta el flujo, como en la PiP);
   el **doble toque acerca o aleja el panel** (`animateToPanel`, lo de antes de
   marzo). Abrir en PiP sigue a mano, desde el menú contextual del panel.
   *Pequeño-medio.*
4. **Pupitre vivo**: a 0° los paneles 5, 6 y 7 solo llevan una escala 2D, así
   que no hace falta el lienzo (que existía por el 3D en Firefox): se ven los
   paneles vivos, que el sharp mode rasteriza nítidos como en la vista plana, y
   el fondo del pupitre vuelve a ser la imagen SVG `mueble_pupitre.svg`. En
   `pupitreLienzo.js`, un «desactivar» que quite `en-lienzo` y deje de hacer
   instantáneas; el halo vuelve a ser el de los paneles vivos. *Medio.*
5. **La regleta de frente**: una variante del armario sin hundir, sacada del
   mismo generador con `regletaFondo = 0` (sin techo ni costados en fuga), por
   ejemplo `mueble_armario_plano.svg`. *Pequeño.* La luz del armario (el velo)
   podría ir al 100 % en este modo: es luz de foto, no de plano. A decidir.
6. **Tests**: el estado del modo; que en modo PiP todo siga como hoy (los
   contratos de `pipAutoLock.test.js`, `pipManager.test.js`,
   `pipRuntime.test.js` y `electronMenuContracts.test.js` lo fijan); que en modo
   zoom se desbloquee y los paneles respondan; una referencia visual nueva del
   mueble plano en `visual:compare`. *Medio.*
7. **Probarlo en la tablet** con `design/tablet/` y el depurador remoto:
   fluidez del pellizco, tiempo del sharp mode al soltar, y mandos y pines a
   varias escalas.

Coste orientativo: **dos o tres sesiones de trabajo** para 1–6, y una de
prueba y ajuste en la tablet.

### B. «Plana con zoom» (la de antes de marzo)

Desbloquear el zoom en la vista plana (la rejilla 4 × 2) y que se manejen sus
paneles. Es casi solo el paso 2 de A más el doble toque: **una tarde**. Sirve
como prueba rápida en la tablet antes de montar A (cómo va el pellizco hoy,
con fondos vectoriales y matrices ligeras), pero no es el instrumento entero.

### C. El mueble en perspectiva con zoom (descartada)

El pupitre en perspectiva es una imagen: se pixela (ver la tabla) y subirle la
resolución cuesta cientos de MB. Y manejar pines y mandos en perspectiva, con
el toque achatado, es justo lo que se decidió no hacer el 12-dic.

## 4. Riesgos

- **Resolución.** El armario, la regleta y (con A.4) el pupitre se ven nítidos
  hasta ×3, donde el sharp mode se para (`MAX_SHARP_ZOOM`). Entre ×3 y ×6 el
  navegador estira lo rasterizado a ×3: a ×6, cada píxel a 2 × 2. Se puede
  bajar la escala máxima a ×3–×4 en este modo, o subir el tope con cuidado.
  `MAX_RASTER_DIMENSION` se calcula en px CSS, no físicos: a DPR 2 la capa
  puede pasar de 16.384 px físicos (Chrome trocea en teselas; medir en la
  tablet si alguna se queda en blanco). Firefox no usa CSS `zoom` aquí
  (`viewportNavigation.js:46-48`): rasteriza nítido por su cuenta, que era lo
  que se medía en marzo.
- **Rendimiento en tablet y móvil.** En el modo PiP la vista general está
  quieta y casi no cuesta; en el modo zoom cada gesto mueve la página entera
  (~30.000 nodos) y, al soltar, el sharp mode hace un CSS `zoom` que recalcula
  el layout de todo (es lo caro). La línea base de marzo (con ~45.000 nodos y
  fotos) daba ~35 fps al hacer zoom en escritorio; hoy hay un tercio menos de
  nodos y la batería (`npm run perf:ui`, `scripts/perf/comparar-vistas.mjs`)
  mide ya «zoom de la vista general». En la tablet no se ha medido. Lo que ya
  está estudiado para mejorarlo: el TODO «Auditoría de eficiencia zoom/pan»
  (julio 2026), sobre todo el punto 4 (¿hace falta el sharp mode si se quita el
  `will-change` permanente de `#viewportInner`, `main.css:2111`?) y el 5 (no
  pintar los paneles que quedan fuera de pantalla a zoom alto).
- **Táctil bajo zoom.** El código del pellizco contra un mando (las opciones
  de varios mandos a la vez y de desplazar con un dedo, `data-prevent-pan`)
  existe pero **no se usa desde marzo**: hay que volver a probarlo. A favor: la
  matriz mejora mucho; a pantalla en la tablet la celda mide lo que en la PiP
  (~8 px) y a ×3, ~25 px, lo que alivia el problema de los dos toques por pin
  (`TODO.md`, «Por decidir»).
- **Convivencia de los dos modos.** El contrato PiP-first está repartido
  (doble toque, quickbar, menú de Electron, atajos, bloqueos de la PiP
  enfocada) y fijado por tests; el modo zoom tiene que ramificar en cada sitio
  sin romper el PiP. Lo más limpio: un solo estado (`modoTrabajo`) que lean
  todos, y los tests de hoy corriendo en modo PiP tal cual.
- **El encuadre al cambiar de modo**: al pasar de zoom a PiP, volver a la
  vista general (`animateToPanel(null)`) y cerrar lo que no toque.

## 5. Recomendación

**Opción A, por pasos, empezando por B como prueba en la tablet.**

1. Primero, una tarde: desbloquear el zoom en la vista plana (B) y que Carlos
   lo pruebe en la tablet. Dice en poco tiempo si hoy el pellizco y la nitidez
   son aceptables, que es lo que hizo abandonar el zoom.
2. Si lo son, A: mueble a 0°, regleta de frente, pupitre vivo y paneles
   manejables, con su ajuste «modo de trabajo» y sus tests.
3. Y medir en la tablet antes de decidir si el modo zoom puede ser el de por
   defecto en algún dispositivo.

Lo que queda por decidir de Carlos: si «jacks» es la regleta (lo supuesto
aquí); si en el modo zoom la luz del armario va al 100 %; si en ese modo se
pueden seguir abriendo PiP (propuesta: sí, desde el menú del panel); y la
escala máxima (×3 nítido, o hasta ×6 algo blando).

## Hecho (13-dic-2026, tarde): el modo «general con zoom», opción A

Carlos, tras leer el estudio: los «jacks» son la regleta; en el modo zoom, luz
al 100 % («ya no hay perspectivas»); las PiP se siguen abriendo, pero **solo
desde el menú del panel**, nunca con gestos, «porque si no se puede confundir
todo»; escala hasta ×3 nítida y hasta ×6 algo blanda, para probarlo.

| Pieza | Dónde |
|---|---|
| Estado: `getModoTrabajo`/`setModoTrabajo` (`pip` por defecto, `zoom`), evento `synth:modoTrabajoChange`; inclinación efectiva 0° y luz efectiva 100 % en el modo zoom (lo de Ajustes se conserva para el modo PiP) | `src/assets/js/utils/muebleState.js` |
| Ajustes → Interfaz → «Modo de trabajo» (Ventanas / General con zoom); en el modo zoom se esconden la inclinación y la luz | `ui/settingsModal.js`, `i18n/translations.yaml` |
| Bloqueos de la vista general según el modo, al arrancar y al cambiar (y vuelta a la vista general) | `navigation/viewportNavigation.js` |
| Doble toque o doble clic en el fondo de un panel: en el modo zoom acerca el panel o vuelve a la vista general; nunca abre PiP | `navigation/viewportNavigation.js` (`handleZoomToggle`) |
| Mueble plano: armario con la regleta de frente, sin hundir ni sombra (`mueble_armario_plano.svg`, `armario(plano=True)` del generador) | `design/mueble/generar_mueble.py`, `ui/muebleView.js` |
| Pupitre vivo sobre `mueble_pupitre.svg` (el lienzo de instantáneas, solo en el mueble del modo PiP); ningún toque despliega | `ui/muebleView.js`, `main.css` |
| Paneles manejables en el mueble del modo zoom | `main.css` (`body.vista-mueble:not(.modo-zoom) … pointer-events: none`) |

La escala máxima sigue en ×6 y el CSS `zoom` nítido en ×3, que es lo que ya
tenía `viewportNavigation.js`.

Comprobado en Chromium: `medir_zoom.mjs` con `VISTAS=zoom` (los bloqueos llegan
sueltos sin tocarlos; la matriz del pupitre a ×4 y la regleta a ×3, nítidas:
`capturas/zoom-*.jpg`) y `probar_manejo.mjs` (perillas del armario y del panel
7 giran en la vista ampliada; un clic no despliega; el doble clic acerca y
aleja sin abrir PiP; al volver al modo PiP todo queda bloqueado; sin errores).
Tests: `tests/ui/modoZoom.test.js`, `tests/utils/muebleState.test.js` y el
contrato de bloqueos de `tests/ui/pipAutoLock.test.js`, actualizado.

Falta: que Carlos lo pruebe en la tablet (pellizco, nitidez al soltar, mandos
y pines bajo zoom) y, según lo que vea, la escala máxima. Sin hacer: el menú de
Electron no tiene aún el modo (solo Ajustes).

## Siguiente: decidido por Carlos (13-dic-2026, tras probarlo en la tablet)

«Probado y va bastante bien.» Y para el modo zoom:

1. **Cambiar de modo sin entrar en Ajustes**: un botón siempre a la vista en
   la barra rápida, **visible sin desplegarla**, como el del sonido, para
   pasar del modo zoom al de ventanas (PiP) y al revés.
2. **El modo zoom pasa a ser el de por defecto**: un usuario nuevo lo primero
   que hace es ampliar. Las PiP quedan para quien ya sabe (van muy bien en
   una actuación, pero son lo menos intuitivo). Lo que elija cada usuario se
   respeta.
3. **Perspectiva en la vista general y aplanado con el zoom**: con todo
   alejado, el mueble se ve **con su perspectiva** (pupitre inclinado, regleta
   hundida, la luz del armario de Ajustes), «porque eso es lo bonito». Según se
   amplía, se va **aplanando de forma animada**, hasta quedar plano (0°, regleta
   de frente, luz al 100 %). Al volver a alejar, vuelve la perspectiva, también
   animada.

Notas para hacerlo (sin comprobar):
- La inclinación como función de la escala: la de Ajustes en la escala mínima
  (todo a la vista) y 0° poco después. Por ejemplo, plano del todo al llegar a
  ~1,5 veces la escala mínima, o en cuanto el usuario empieza a ampliar. Se
  decide probando.
- El alto del mueble cambia con la inclinación (`calcularMueble().altoTotal`),
  y con él la escala mínima del encaje: que el punto bajo el dedo o el puntero
  no salte mientras se aplana.
- Durante el aplanado, los paneles del pupitre pueden ir vivos con el
  `transformPupitre` 3D a ángulos intermedios (como en la fase 1 del mueble,
  antes del lienzo), y la regleta, fundiendo `mueble_armario.svg` con
  `mueble_armario_plano.svg` (opacidad). Firefox recompone lo que va en 3D en
  cada fotograma (ESTRATEGIA-PLATAFORMAS.md, «La vista de mueble en Firefox»):
  aceptable si solo dura la animación, pero hay que medirlo.
- En la vista general con perspectiva, ¿se manejan los mandos o un toque
  acerca el panel? Ver lo decidido el 12-dic en `module_research/mueble/estudio.md`
  (el mueble en perspectiva solo se mira) y proponerlo.

## Hecho (13-dic-2026, noche): modo zoom por defecto y el aplanado

Puntos 2 y 3 de lo decidido (commit `5786bdc0`):

- **Por defecto, el modo zoom** (`MODO_TRABAJO_POR_DEFECTO = 'zoom'`): solo
  cambia para quien no ha elegido nada; lo guardado se respeta.
- **El aplanado** (`muebleState`: `getAplanado`, `setAplanado`,
  `isMueblePlano`, evento `synth:aplanadoChange`, en memoria): 0 = la
  perspectiva y la luz de Ajustes, 1 = plano (0°, regleta de frente, luz al
  100 %). Lo pone la navegación según la escala, con
  `aplanadoDeEscala(escala / escala de encaje)`: perspectiva hasta 1,04 veces
  la escala de encaje (el encaje se redondea a una rejilla y queda hasta un 4 %
  por encima), plano desde 1,6, con una curva suave (smoothstep) entre medias.
  «Animado» = sigue al gesto: pellizco, rueda, teclado y las animaciones del
  doble toque y de volver a la vista general. Lo elegido, y por qué: ligado a la
  escala, el aplanado es reversible y el usuario lo controla con el dedo; con
  una animación por tiempo al cruzar un umbral, el mueble se movería solo bajo
  el dedo. Se puede afinar con los dos números de `aplanadoDeEscala`.
  **Cambiado el 18-dic** (sección «El aplanado, una animación que no se queda
  a medias»): en la tablet, la banda a medias era un momento de crisis.
- **El punto bajo el dedo no salta**: el armario no se mueve (el margen de los
  lados queda fijo en el de la perspectiva) y, en el pupitre y el reposabrazos,
  `trasladarPunto` lleva el punto de una inclinación a la otra; la navegación
  corrige el desplazamiento en `adjustOffsetsForZoom`, por donde pasan todos los
  zooms. Medido con `probar_aplanado.mjs` (una marca de 4 px en la matriz 5,
  ampliando con Ctrl+rueda sobre ella): se separa del puntero menos de 3 px
  (Chromium) y de 4,5 px (Firefox) a la escala de partida; en Firefox casi todo
  viene de su zoom de rueda, porque sigue igual una vez plano.
- **Encaje**: la escala mínima es la del mueble en perspectiva; la caja de la
  vista, la del plano (más alto), para no cambiarla en cada fotograma.
- **En perspectiva los paneles solo se miran** (clase `mueble-en-perspectiva`,
  como en el mueble del modo PiP, decidido el 12-dic): un arrastre desplaza y
  el doble toque acerca el panel, que llega ya plano (su destino se calcula con
  el mueble plano). Planos, se manejan.
- **Piezas**: el armario plano se funde con opacidad sobre el hundido (el que
  no se ve, `visibility: hidden`); el fondo SVG del pupitre lleva la misma
  perspectiva que sus paneles vivos; cada fotograma del aplanado solo rehace la
  hoja `#muebleEstilo`, nada del lienzo de instantáneas.

Capturas: `capturas/aplanado-*.jpg`.

### Falta (para la siguiente conversación)

1. **Botón en la barra rápida** (punto 1), en `.mobile-quickbar__fixed` junto
   al del sonido, visible sin desplegar. Nombres propuestos: **«Zoom»** y
   **«Ventanas»** (cortos, y cada uno dice lo que hace). El icono, el del modo
   en que se está, como el del sonido: lupa (`ti-zoom-in`, hay que añadirlo a
   `ui-sprite.svg`) y `ti-picture-in-picture`; el tooltip, la acción
   («Pasar al modo Ventanas»). En Ajustes, las etiquetas a «Zoom» / «Ventanas»
   (quitar el «recomendado» de Ventanas) y la descripción con el aplanado.
   Claves nuevas en `translations.yaml` + `npm run build:i18n` (o lo que use el
   repo para `locales/*.js`), en los 7 idiomas. Test del botón.
2. **Medir** con `VISTAS=zoom WEB=src node scripts/perf/comparar-vistas.mjs`
   y comparar con `perf/base-antes.txt` (Chromium 45,9 / Firefox 14,3 fps al
   acercar; al alejar desde ×6, 8,8 / 27,7). Ojo con Firefox al cruzar el
   aplanado (3D del pupitre mientras dura).
3. `npm run build:web:test`, commit «docs: web compilada con…», push y
   comprobar que GitHub Pages sirve la versión nueva.
4. Coordinación: la conversación de las cabeceras de las matrices
   (`cabecerasMatriz.js`) va a mover sus franjas en la vista general solo con
   `isMueblePlano()` y a recolocarlas con `synth:aplanadoChange`.

## Hecho (18-dic-2026): el aplanado, una animación que no se queda a medias

Carlos, probándolo en la tablet: el momento de aplanarse (o de volver al
pupitre) era «un momento de crisis», lento; el zoom de después, suave. Quiere
que el aplanado vaya igual de suave, como una **animación que nunca se quede a
medias**, con **histéresis** (pupitre o plano) y **barata**: sin calcularlo todo
en cada fotograma como si se pudiera quedar a medias.

### Lo medido antes de tocar nada

`medir_aplanado.mjs` (nuevo): Chromium como una tablet (1280×800, dpr 2), CPU
frenada ×4, Ctrl+rueda desde el encaje hasta ×3 y vuelta; cada fotograma, a su
grupo (en perspectiva, aplanándose, plano). Antes: **aplanándose, 223
fotogramas a 230 ms (4 fps)**; en perspectiva, 33 fps; plano, 25 fps.

Por qué (trazas de Chromium, sin frenar, por fotograma del aplanado):

- `--inclinacion-pupitre` en el `body`: **34 ms**. Una variable CSS heredada en
  el `body` invalida los estilos de los ~5000 nodos de la página, y no la usaba
  ninguna regla (solo la leía `probar_aplanado.mjs`).
- Cambiar el `rotateX` de los paneles del pupitre: Chromium los **re-rasteriza**
  en cada fotograma (~60 ms en sus hilos de raster).
- Reescribir la hoja `#muebleEstilo`: solo 1,6 ms (invalida por selector).
- Poner o quitar `mueble-en-perspectiva`: **26–33 ms**, por la regla
  `.panel * { pointer-events: none }`, que recalcula todos los nodos de los
  paneles. Una vez por cambio de estado, pero justo al aplanar.

### Lo hecho

- **Dos estados con histéresis** (`planoSegunEscala`, `APLANADO` en
  `muebleGeometry.js`): al ampliar, plano al pasar de ×1,3 la escala de encaje;
  al alejar, perspectiva al bajar de ×1,12. Entre medias se queda como está: un
  pellizco que tiembla junto al umbral no lo hace ir y venir.
- **Una animación por tiempo** (360 ms, cúbica de entrada y salida) que siempre
  llega a un extremo; si se cruza el otro umbral mientras dura, da la vuelta
  desde donde iba. Estado (`muebleState`): `empezarTransicionAplanado` avisa
  con `synth:aplanadoTransicion`; `avanzarAplanado`, cada fotograma, sin
  avisos; `setAplanado`, al final, con `synth:aplanadoChange`. Mientras dura,
  `isMueblePlano()` es falso (los paneles solo se miran).
- **En el compositor** (`muebleView.animarAplanado`): Web Animations sobre
  `transform` (los tres paneles del pupitre, su fondo SVG, el reposabrazos) y
  `opacity` (el armario plano y el velo de la luz, que pasa a ser negro con
  opacidad en vez de un color con alfa). Ni estilos ni raster en cada
  fotograma. Para que se interpole el ángulo y no la matriz, las dos puntas
  llevan la misma lista de funciones (`perspective() rotateX(0deg)` también
  plano: `transformPupitre(..., { siempre3d })`, `posturaAplanado`). Sitios,
  orígenes y cajas no cambian con el aplanado del modo zoom (test).
- **El punto bajo el dedo** sigue quieto: la navegación (`pasoAplanado`) corre
  el mismo reloj (`startTime` = `inicio`, de `document.timeline`) y la misma
  curva a tramos rectos que los fotogramas clave (`clavesAplanado`,
  `aplanadoEnCurso`), y en cada fotograma solo corrige el desplazamiento con
  `trasladarPunto`. Medido: menos de 3 px mientras se anima (Chromium 2,7,
  Firefox 1,4). Límite: si el hilo principal va lento, el compositor sigue
  animando a su ritmo y la corrección llega con retraso; el punto puede
  separarse un poco a mitad de animación y vuelve a su sitio al acabar.
- **La hoja del mueble se rehace una vez, al final**, y luego se cortan las
  animaciones (en ese orden, para que no salga un fotograma con la postura
  vieja). La inclinación queda en `body.dataset.inclinacionPupitre`, que no
  invalida nada.
- **En perspectiva, una tapa transparente** encima de cada panel
  (`.panel-solo-mirar`, dentro del panel: el doble toque y el menú siguen
  siendo del panel) en vez de `.panel * { pointer-events: none }`: poner o
  quitar la clase cambia siete elementos, no cinco mil.
- **El modo nítido** (re-rasterizar la vista al acabar un gesto) espera a que
  acabe la animación.

### Medido después

- Cruzar el umbral, sin más gesto (traza, sin frenar): ninguna tarea larga en el
  hilo principal; arrancar la animación cuesta 6 ms.
- Con la rueda girando mientras se aplana (CPU ×4): cada paso de rueda cuesta lo
  mismo que fuera del aplanado (~40 ms de layout y ~70 de commit, del propio
  zoom); los fotogramas de la animación, p95 de 100 ms como el resto del gesto
  (antes, todos a 230 ms). En perspectiva, 24 fps; plano, 22.
- `probar_aplanado.mjs` comprueba además la histéresis, que la vuelta a la
  perspectiva es una animación, que nunca hay un fotograma quieto a medias y
  que se puede dar la vuelta a mitad (en Firefox sin cabeza la animación acaba
  antes de que llegue la rueda de vuelta: lo dice como aviso).

### Para más adelante (no hecho)

- Cada paso de zoom, en general, fuerza un **layout** (~40 ms con la CPU ×4)
  aunque solo cambie la transformación de la vista: lo pagan todos los zooms,
  no solo el aplanado. Mirar quién lo pide.
- Los umbrales (×1,3 y ×1,12) y la duración (360 ms) están en `APLANADO`;
  afinarlos cuando Carlos lo pruebe en la tablet.

## Medido (18-dic-2026): el tirón del primer zoom, y si hace falta otra tecnología

Carlos, en la tablet: sigue habiendo tirones al ampliar, sobre todo **al
principio** (con todo el Synthi a la vista); cerca de un panel, ampliar más no
cuesta. Pregunta si conviene migrar a una librería de las que usan los juegos
en la web, que van de maravilla, y propone que con todo a la vista no se pueda
manejar nada, por si eso lo abarata.

### Cómo se ha medido

`medir_pellizco.mjs` (nuevo): Chromium como una tablet (1280×800, dpr 2,
táctil, puntero grueso), CPU frenada ×4, **pellizcos con dos dedos de verdad**
(eventos táctiles a 60 por segundo, 1,2 s cada uno) y una traza de Chromium.
Por tramo: fotogramas, lo que gasta el hilo principal en cada fase del
navegador, las teselas que se rasterizan y de qué capa. Con `DETALLE=1` dice
qué nodo invalida y por qué; con `CSS_EXTRA` y `EXPERIMENTO=imagen` se prueban
hipótesis sin tocar el código. Salidas en `perf/pellizco-*.txt`.

Límite: esta máquina no tiene tarjeta gráfica (Chromium pinta por software), así
que el raster sale más caro que en una tablet y los números absolutos no son
los de la tablet. Lo que hace el hilo principal y **cuántas** teselas se
rehacen sí vale, y la comparación entre variantes también.

### Lo medido

| Tramo (escala sobre el encaje) | Hoy | La vista general como una sola imagen |
|---|---|---|
| Desde el encaje, cruza el aplanado (×1 → ×1,5) | 43 fps, peor 133 ms; **592 teselas, 1,5 s de raster**; 5 tareas largas | 57 fps, peor 33 ms; 23 ms de raster; ninguna |
| Ya ampliado (×1,5 → ×2,4) | 50 fps, peor 150 ms; 206 teselas, 0,6 s | 59 fps; 21 ms |
| Al soltar ese gesto (sale de la «vista lejana») | **una tarea de 265 ms** | — |
| Muy cerca (×2,4 → ×3,8) | 42 fps, p95 100 ms; 1,3 s de raster; **11 tareas de ~95 ms** | 60 fps; 13 ms |
| Alejar de un gesto (×3,8 → ×1) | **34 fps**, peor 200 ms; **1246 teselas, 3,9 s**; 23 tareas largas | 58 fps, peor 50 ms; 39 ms |

(«Tarea larga»: más de 50 ms seguidos en el hilo principal, con la CPU ×4.)

El experimento de la derecha no cambia ni una línea de la aplicación: los 5000
nodos siguen ahí y el mismo código mueve la vista; solo se deja de **pintar**
lo vivo (`content-visibility: hidden`) y se enseña una captura. Es el suelo: lo
que costaría el zoom si la vista general fuera una textura.

### Por qué cuesta (lo que se está haciendo mal)

1. **La vista general es contenido vectorial vivo.** 16 capas del compositor
   que suman 18,4 megapíxeles CSS (el armario, el pupitre y cada panel con su
   fondo SVG) para llenar una pantalla de 1 megapíxel CSS. Cada vez que cambia
   la escala o algo invalida, el navegador vuelve a pasar vectores a píxeles en
   pleno gesto: 592 teselas en el primer pellizco, 1246 al alejar. Con todo a
   la vista hay que rehacerlo **todo**; cerca de un panel, solo lo que se ve.
   Por eso el tirón es del principio.
2. **Los rótulos SVG se vuelven a maquetar con la escala.** Los fondos van
   *inline* en la página, y Blink recoloca cada `<text>` cuando cambia la
   escala de un antepasado (el panel 7 tiene 198, el 3 unos 50 por clase…):
   layout (~30 ms), repintado del panel entero (~60 ms) y sus teselas, unas
   diez veces por gesto. Son las tareas de ~95 ms del tramo «muy cerca».
   `text-rendering: geometricPrecision` no lo evita (probado con `CSS_EXTRA`).
   Es lo que quedó apuntado el 18-dic como «cada paso de zoom fuerza un
   layout; mirar quién lo pide».
3. **Salir de la «vista lejana»** (`is-low-zoom`, solo con puntero grueso:
   tablets y móviles): medio segundo después de soltar, se quita la clase y se
   recalculan y repintan los fondos enteros (3347 `<use>` y todos los trazos):
   una tarea de 265 ms. En la tablet cae justo después del primer zoom.
4. El `commit` de cada fotograma (4–5 ms con la CPU ×4) y lo demás que hace la
   navegación por fotograma no pesan: con la imagen siguen ahí y va a 60.

Lo que **no** es la causa:

- **Que se puedan manejar los mandos.** Con todo a la vista ya no se manejan
  (desde el 13-dic, `panel-solo-mirar`), y no lo abarata: lo caro es pintar, no
  atender toques. Pero la idea lleva a la solución: si no se maneja, puede ser
  una imagen.
- **El número de nodos**, por sí solo: el experimento los deja todos.

### Por qué un juego va fino, y qué sacar de ahí

Un juego en la web dibuja en un lienzo con la tarjeta gráfica (WebGL o WebGPU,
a mano o con PixiJS, Phaser, Three.js…). Todo lo que se ve son **texturas ya
pintadas**, guardadas a varios tamaños; ampliar es cambiar una matriz y la
tarjeta estira lo que ya tiene. Nadie vuelve a dibujar nada, y cada fotograma
cuesta lo mismo esté el zoom donde esté. El precio: lo que se amplía mucho se
ve blando, salvo que se cargue una textura mayor (lo que hacen los mapas).

El navegador con HTML hace lo contrario: garantiza nitidez a cualquier escala
rehaciendo los vectores, y eso es justo lo que cuesta. Pero su compositor **es**
un motor de ese tipo: una capa ya rasterizada (una imagen, un lienzo) se mueve
y se amplía gratis. El experimento lo demuestra con el código de hoy.

Es decir: la fluidez no la da la librería, la da **la arquitectura** (texturas
preparadas, niveles de detalle). Se puede tener sin salir del HTML.

### Opciones

**A. La vista general como textura, y lo vivo solo de cerca (recomendada).**

1. Con todo a la vista (en perspectiva, donde ya no se maneja nada), el mueble
   se enseña como imágenes y lo vivo no se pinta. Al cruzar el umbral del
   aplanado (×1,3) se cambia a lo vivo, fundido con la animación que ya hay.
   La maquinaria existe: `utils/instantaneaPanel.js` y `ui/pupitreLienzo.js`
   ya pintan el pupitre desde instantáneas en el modo Ventanas, y saben
   rehacerlas cuando cambia un mando.
2. De cerca, no pintar los paneles que quedan fuera de pantalla (el punto 5
   de la auditoría de julio).
3. Los rótulos de los fondos, como trazos (en el generador) o los fondos como
   imagen SVG en vez de *inline*: fuera el layout con la escala.
4. La «vista lejana»: quitarla si ya no hace falta con 1, o que no repinte
   los fondos enteros al salir.

Cada paso, medido con `medir_pellizco.mjs` y probado en la tablet. Coste
orientativo: tres o cuatro sesiones. No toca ni el audio ni el manejo.

**B. Migrar la interfaz a un motor de lienzo (PixiJS o similar).** Se ganaría
el control total del fotograma. Costaría rehacer todo lo que hoy da el HTML:
los ~4000 elementos de los paneles (mandos, pines, conmutadores, medidores),
los rótulos y sus siete idiomas, menús, ventanas, tooltips, accesibilidad,
selección de texto, y los tests de interfaz (que fijan contratos sobre el DOM y
el CSS). Y los fondos vectoriales habría que pasarlos igualmente a texturas a
varios tamaños, que es el mismo trabajo de A hecho a mano, con el techo de
memoria de textura de una tablet. Meses, con riesgo de regresiones, para
llegar a donde A llega en días en lo que hoy duele (la vista general).

**C. Híbrido, más adelante.** Si después de A el manejo de cerca sigue sin ir
fino en alguna pieza concreta (las matrices son la candidata), esa pieza a
lienzo, sola. Ya hay un precedente: la rejilla ligera de las matrices.

### Recomendación

**A, por pasos, empezando por el 1** (es el que quita el tirón del principio),
y decidir sobre C con medidas de la tablet en la mano. B no: lo que frena no es
el HTML sino pintar vectores vivos en la vista general, y eso se arregla sin
cambiar de tecnología. Si algún día se va a un motor único o a nativo
(`ESTRATEGIA-PLATAFORMAS.md`), las texturas y los niveles de detalle de A
sirven igual.

Sin comprobar todavía, para la tablet: a qué escala rasteriza Chrome las capas
con todo a la vista (si es a la del dispositivo, son ~74 megapíxeles físicos,
unos 295 MB de textura, y puede estar pasando el presupuesto de memoria de
teselas, lo que explicaría tirones aun sin tocar nada).

### De paso (18-dic): la inclinación y la luz, también en el modo zoom

Ajustes escondía la inclinación del pupitre y la luz del armario en el modo
zoom, de cuando en ese modo el mueble iba siempre plano. Desde que la vista
general vuelve a la perspectiva (13-dic), las dos se aplican, y cada
instalación se quedaba con lo que tuviera guardado, sin forma de cambiarlo.
Ahora solo se esconden en la vista plana (`settingsModal.js`, test en
`tests/ui/modoZoom.test.js`).

## Siguiente: el paso 1 de la opción A (decidido por Carlos, 18-dic-2026)

«Adelante» con el paso 1: con todo a la vista, el mueble como imágenes y lo
vivo sin pintar. Plan para la conversación que lo haga (sin comprobar):

1. **Medida de partida**: `node design/zoom-general/medir_pellizco.mjs`
   (y `VISTA=plana`), guardada en `perf/`. La meta es acercarse a
   `perf/pellizco-una-imagen.txt` en los tramos 1, 2 y 5.
2. **Qué se fotografía**: los siete paneles con `crearFotografo`
   (`utils/instantaneaPanel.js`, ~100–200 ms por panel, foreignObject con el
   estado real de los mandos) y, para los del armario, a la resolución de la
   pantalla en la vista general (encaje × dpr), no más: la escala de encaje es
   ~0,32, así que cada panel son unos 500 × 500 px físicos.
3. **Cómo se enseña**: en perspectiva (aplanado 0 y sin transición), cada
   panel vivo con `content-visibility: hidden` (como `.en-lienzo` de
   `pupitreLienzo.js`) y su instantánea como `<img>` o lienzo en su sitio. Los
   del pupitre llevan su `transformPupitre` 3D, igual que el panel vivo, o se
   pintan en perspectiva como hace `pupitreLienzo.js` en el modo Ventanas:
   decidirlo midiendo (y mirar Firefox, que recompone el 3D).
4. **Cuándo se cambia**: al empezar la animación del aplanado hacia plano
   (`synth:aplanadoTransicion`), se quita `content-visibility` a lo vivo y,
   al acabar, se esconden las instantáneas; al volver a perspectiva, al revés
   (lo vivo se esconde cuando acaba). El umbral (×1,3) ya está en `APLANADO`.
   Que no haya un fotograma en blanco ni con las dos cosas a la vez si se nota.
5. **Estado al día**: reutilizar lo de `pupitreLienzo.js` que marca un panel
   como sucio al cambiar algo dentro (MutationObserver, `DEMORA_MS`,
   `INTERVALO_MIN_MS`) y rehace su instantánea; en perspectiva nada se maneja,
   pero un patch, MIDI u OSC sí cambian mandos y pines. Mejor sacar esa parte a
   un módulo común que copiarla.
6. **El resaltado del flujo** (halo): en el modo Ventanas va en capas encima
   (`pupitreHalo.js`); ver si en el modo zoom en perspectiva se enseña igual.
7. **La vista lejana** (`is-low-zoom`): con lo vivo sin pintar en perspectiva,
   probablemente sobra; si se quita, fuera el repintado de 265 ms al salir.
8. **Tests**: estado de las instantáneas según el aplanado y que en el modo
   Ventanas todo siga igual (`pupitreLienzo` y sus tests). Medir otra vez con
   `medir_pellizco.mjs`, compilar (`npm run build:web:test`) y que Carlos lo
   pruebe en la tablet.

## Hecho y medido (18-dic-2026): el paso 1, con todo a la vista el mueble como imágenes

### Lo hecho

| Pieza | Dónde |
|---|---|
| Lo común de las instantáneas (sucio, `DEMORA_MS`, `INTERVALO_MIN_MS`, reintentos, MutationObserver, PiP que sale y vuelve), sacado de `pupitreLienzo.js` | `ui/instantaneasPaneles.js` |
| Inactivo, un cambio tira la instantánea vieja; `reanudar()` enseña las que siguen al día y rehace solo las que cambiaron (esas, vivas hasta tenerla: nunca un estado viejo) | `instantaneasPaneles.js` |
| Las cabeceras fijas de las matrices se mueven con cada paso del zoom: no ensucian la instantánea (`esDeLaVista`). Sin esto, cada ampliación rehacía las dos matrices | `instantaneasPaneles.js` |
| El armario como un lienzo: su SVG pasado a píxeles una vez y las instantáneas de los paneles 1–4; el `<img>` del armario, tapado (`tapado`); su halo, en capas encima, como el del pupitre | `ui/armarioLienzo.js` |
| `enImagen()` = modo zoom, mueble, aplanado 0 y sin animación → `body.mueble-en-imagen`: el lienzo del pupitre (el del modo Ventanas) y el del armario, y los siete paneles `en-lienzo` | `ui/muebleView.js` (`aplicarImagen`), `main.css` |
| Al empezar a aplanarse, todo vivo antes de animar; al volver a la perspectiva (fin de la animación), `reanudar` | `muebleView.js` (`animarAplanado`, `aplicarAplanado`) |
| Resolución fija de las imágenes: encaje × dpr × 1,3 (hasta el umbral del aplanado sin estirar), sin rehacerlas con cada gesto | `muebleView.js` (`resolucionEnImagen`) |
| Los fondos SVG del armario y del pupitre, rasterizados una vez por tamaño y reutilizados | `armarioLienzo.js`, `pupitreLienzo.js` (`fondoA`) |

Comprobado con `probar_imagen.mjs` (nuevo; Chromium como una tablet): en imagen
al arrancar, todo vivo al ampliar pasado el umbral, imágenes otra vez al
alejar rehaciendo solo la del panel que cambió, el modo Ventanas como estaba,
sin errores. Capturas: `capturas/imagen-*.jpg` (la vista en imagen no se
distingue de la viva). Tests: `tests/ui/armarioLienzo.test.js` (nuevo) y los
contratos de `tests/ui/modoZoom.test.js`; la batería entera, verde.

### Lo medido: peor en el cruce, y la medida no ve la ganancia

`medir_pellizco.mjs` antes (`perf/pellizco-antes-paso1.txt`, y
`…-plana.txt` de referencia) y después (`perf/pellizco-paso1.txt`):

| Tramo | Antes | Después |
|---|---|---|
| 1, desde el encaje | **no amplía** (×1,00 → ×1,00), 60 fps | igual: no amplía |
| 2, cruza el aplanado (×1 → ×1,5) | 42 fps, peor 117 ms; 548 teselas; tareas largas de 50–117 ms | 35 fps, **peor 383 ms**; 752 teselas; tareas de **389 y 226 ms** |
| 5, alejar al encaje (×3,8 → ×1) | 36 fps, peor 217 ms; 1248 teselas | 28 fps, **peor 433 ms**; 1198 teselas |

(Una primera versión, sin guardar el fondo rasterizado, daba 650 ms en el cruce
y 670 al volver.)

Lo que dice:

1. **El primer pellizco de la medida no amplía nada**, ni antes ni ahora: el
   tramo 1 no mide el zoom dentro de la perspectiva, que es justo donde las
   imágenes ganan. Los tramos 2 y 5 empiezan o acaban en la imagen, pero casi
   todo su recorrido es vivo. Hay que arreglar la medida (¿se come el primer
   gesto? ¿algo lo absorbe al arrancar?) antes de juzgar el paso.
2. **El cambio a lo vivo tiene un precio que antes no había**: antes los
   paneles ya estaban pintados al cruzar; ahora se pintan de golpe los siete
   (`content-visibility` fuera) a la escala nueva, en el mismo fotograma en que
   empieza la animación. Es probable que sea, sobre todo, la maquetación de los
   rótulos SVG con la escala (el punto 2 de «Por qué cuesta»): con todo oculto
   la escala cambia sin que se recoloquen, y al enseñarlos se recolocan todos a
   la vez. Sin comprobar: medir con `DETALLE=1`.

### Siguiente

- Arreglar el tramo 1 de `medir_pellizco.mjs` y medir el zoom con todo a la
  vista (hasta ×1,25) y el desplazamiento.
- Medir con `DETALLE=1` qué cuesta el cambio a lo vivo y, según salga:
  enseñar el armario vivo al acabar la animación y no al empezarla (no se
  mueve; reparte el golpe en dos), o adelantar el punto 3 de la opción A (los
  rótulos de los fondos como trazos o los fondos como `<img>`), que quitaría
  la maquetación con la escala en todos los zooms.
- No compilado en `docs/`: con el cruce peor medido aquí, no se publica hasta
  que eso esté resuelto o Carlos decida probarlo así en la tablet.

## Probado por Carlos en el móvil (18-dic-2026): terrible. La cota: que el móvil vaya fluido

Con el paso 1 publicado (`0.8.0-20261218.114704`), Carlos en su móvil:
«efectivamente es terrible». Y fija la cota: **la línea mínima es que el móvil
funcione fluido** (el suyo), no la tablet. Pide estrategias.

Lo aprendido del paso 1, para no repetirlo:

- **Cambiar de imagen a vivo en mitad del gesto no vale.** El cambio pinta los
  siete paneles de golpe (200–400 ms aquí con la CPU ×4; en un móvil, más)
  justo cuando el dedo se mueve. Cualquier estrategia que haga trabajo gordo
  *durante* el gesto falla igual.
- **Las medidas de aquí no bastan.** Chromium sin tarjeta gráfica rasteriza
  por software, y `medir_pellizco.mjs` ni siquiera amplía en su primer tramo.
  Hace falta medir en el móvil de verdad (depuración remota, traza del
  dispositivo), como se hizo con la tablet en `design/tablet/`.

### Estrategias candidatas (sin probar; por orden de coste)

1. **Durante el gesto, nada se vuelve a pintar; al soltar, se afina.** Es lo
   que hacen los mapas y los juegos: mientras el dedo se mueve solo se estira
   lo ya pintado (borroso si se amplía mucho) y la nitidez llega al parar.
   Dos formas de conseguirlo:
   - **a) En el compositor, sin instantáneas**: mientras dura el gesto, cada
     capa (paneles y piezas del mueble) con `will-change: transform`, que hace
     que Chromium no cambie su escala de raster; al soltar se quita y se
     rasteriza una vez a la escala final (lo que ya hace el modo nítido). Es
     una clase en el `body` al empezar y acabar el gesto. Se puede ensayar sin
     tocar código con `CSS_EXTRA` en `medir_pellizco.mjs`. A vigilar: a qué
     escala rasteriza Chromium esas capas con todo a la vista (si es a la del
     dispositivo y no a la del encaje, en un móvil de dpr 3 son cientos de MB
     y puede ser ya hoy parte del problema).
   - **b) Con las instantáneas del paso 1, pero al revés**: no «imagen lejos y
     vivo cerca», sino «imagen mientras se mueve y vivo al parar», a cualquier
     escala. Esconder lo vivo al empezar el gesto es barato; enseñarlo cuesta,
     pero cae al soltar y solo para los paneles que se ven.
2. **Que lo vivo cueste menos de pintar**: los fondos de los paneles como
   imagen (`<img>` SVG o mapas de bits a dos o tres tamaños) en vez de SVG en
   línea. Quita la maquetación de los rótulos con la escala (las tareas de
   ~95 ms de cada paso de zoom) y abarata todos los zooms, no solo el primero.
   Es el punto 3 de la opción A.
3. **No pintar lo que no se ve**: de cerca, los paneles fuera de pantalla sin
   pintar (punto 2 de la opción A; `content-visibility: auto` o a mano).
4. **Menos capas y menos píxeles con todo a la vista**: revisar las 16 capas y
   18 megapíxeles CSS de la vista general (backface-visibility, 3D del
   pupitre) y el `will-change` permanente de `#viewportInner`.
5. **Última opción, por pieza**: lo que siga sin ir fino (las matrices), a
   lienzo (opción C del estudio). El motor de lienzo entero (opción B) sigue
   descartado mientras 1–4 no se hayan medido en el móvil.

### Cómo seguir

1. **Montar la medida en el móvil de Carlos** (qué modelo, depuración remota
   por USB o por la red) y sacar una traza del pellizco tal como está hoy y
   con el paso 1 desactivado: saber qué cuesta *allí* (raster, memoria de
   teselas, hilo principal).
2. Ensayar 1a con `CSS_EXTRA` y, si promete, implementarla; es la más barata.
3. Decidir qué se hace con el paso 1 publicado: desactivarlo (un interruptor)
   mientras tanto o convertirlo en 1b.

### Añadido por Carlos (18-dic-2026): si hay que migrar a una librería, se migra

«No tengo prisas.» La opción B (motor de lienzo: PixiJS, WebGL…) **deja de
estar descartada**: se decide con medidas del móvil, no por lo que cueste.

Para decidirlo sin migrar a ciegas, **dos páginas de prueba en el móvil de
Carlos**, con el mueble de verdad y el mismo pellizco:

- **El techo del HTML**: el mueble solo como mapas de bits (las instantáneas
  de los siete paneles y las piezas), sin nada vivo, movido con `transform`.
  Si esto no va fluido en su móvil, ninguna estrategia con HTML llegará.
- **El techo de un motor**: lo mismo como texturas en un lienzo WebGL (PixiJS
  o a mano), con dos o tres tamaños por panel.

Si el primero va fluido, basta la arquitectura (estrategias 1–4) y no hace
falta migrar. Si solo va el segundo, la migración está justificada, y se
estudia entera o híbrida (la vista en WebGL y lo que se maneja, en HTML encima
al parar). Las dos páginas son pequeñas y dicen más que cualquier medida de
aquí.

### Decidido (18-dic-2026): las dos pruebas de techo, en Pages

Carlos: adelante con las dos páginas de techo, «para no migrar a ciegas». El
móvil de la cota es su Oppo, accesible por la red privada para depurarlo y
medir. Y GitHub Pages vale como banco de pruebas: no hay más usuarios que él,
así que se puede publicar lo que haga falta probar (el paso 1 se queda
publicado mientras tanto).

## Hecho (18-dic-2026): las dos páginas de prueba de techo

Publicadas en Pages, para probarlas en el móvil (apaisado):

- **Techo del HTML**: `…/SynthiGME-web/pruebas/techo/html.html`
- **Techo de un motor (WebGL)**: `…/SynthiGME-web/pruebas/techo/webgl.html`

### Qué son

Las dos enseñan **lo mismo**: el mueble de verdad (armario con la regleta,
pupitre en perspectiva, reposabrazos y los siete paneles con su aspecto real),
solo como mapas de bits y sin nada vivo. Mismas imágenes, misma geometría
(`utils/muebleGeometry.js`, con la inclinación y la luz por defecto), mismo
encuadre de partida que la aplicación (el 95 % de la ventana) y zoom hasta ×6.
Lo único que cambia es **quién mueve los píxeles**:

| | Techo HTML | Techo WebGL |
|---|---|---|
| Cada pieza es | un `<img>` colocado con CSS (el pupitre, con la misma `perspective() rotateX()`) | un rectángulo con su textura en un lienzo |
| Mover y ampliar | un `transform` en el contenedor, una vez por fotograma | un uniforme y volver a pintar los diez rectángulos |
| Quién decide qué se repinta | el compositor del navegador (teselas, capas) | nadie: las texturas ya están en la tarjeta |

Código en `src/pruebas/techo/` (`comun.js`: pellizco, arrastre, contador y
prueba automática; `nucleo.js`: las cuentas, sin DOM; `html.js` y `webgl.js`:
los dos «pintores»). Páginas autocontenidas, sin nada de fuera.

**La regla de las dos** (lo aprendido del paso 1): mientras dura un gesto no se
carga ni se cambia ninguna imagen; solo se mueve lo que hay. Al soltar se
**afina**: para lo que se ve, se pide la imagen del tamaño que toca (lo que no
se ve vuelve a la pequeña). Como los mapas.

### Decisiones (y por qué)

- **WebGL a mano, sin PixiJS.** Son diez rectángulos: un sombreador de veinte
  líneas hace la perspectiva del pupitre (la misma cuenta que
  `perspective(P) rotateX(a)`, con la textura repartida con la perspectiva
  correcta), con mipmaps y filtro anisótropo. Así se mide lo que da la tarjeta
  gráfica y nada más, sin 500 KB de librería en un repo que no lleva ninguna.
  Lo que añadiría PixiJS por encima con diez piezas no se nota: si esto va
  fluido, con PixiJS también; si esto no va, PixiJS no lo arregla.
- **Las imágenes se generan una vez, fuera del móvil**
  (`design/zoom-general/techo/generar.mjs`): Playwright abre la aplicación
  (`src/`, vista plana, modo de calidad), fotografía cada panel de frente a
  2048 px y pasa a píxeles los tres SVG del mueble a 4096 px; `convertir.py`
  saca los niveles y los guarda en WebP. **Tres tamaños por panel** (512, 1024
  y 2048) y **dos por pieza del mueble** (2048 y 4096 de ancho): 27 imágenes,
  **3,4 MB** entre todas (con todo a la vista se bajan 10, unos 400 KB). En un
  móvil apaisado de 1080 px de alto, un panel a ×6 ocupa ~2370 px: el nivel de
  2048 llega casi sin estirar.
- **La luz del armario, ya pintada** en las imágenes del armario y de los
  paneles 1-4 (el velo negro de la aplicación): una capa menos que componer.
- **Fuera de la PWA.** `build:web` copia `src/pruebas/` a `docs/pruebas/` (no a
  la aplicación de escritorio) y el service worker deja pasar `pruebas/` sin
  guardarlo ni servirlo de la caché: lo publicado es siempre lo que se prueba.
  Git guarda cada imagen una sola vez aunque esté en `src/` y en `docs/`.

### El contador (lo que Carlos lee)

Arriba a la izquierda, siempre a la vista; los toques lo atraviesan (solo los
botones los recogen). Enseña la pantalla (tamaño, densidad y **Hz medidos en
reposo**), la escala, qué imágenes hay puestas y, por cada gesto, una línea que
se queda en pantalla (las cinco últimas, guardadas también en el navegador):

    dedos ×1,0→×3,4 · 59 fps · peor 34 ms · largos 3/120 · 2,1 s

`fps` es la media del gesto; `peor`, el fotograma más largo; `largos`, cuántos
tardaron más de vez y media el periodo de la pantalla (en una de 120 Hz, ir a
60 son todos largos). Botones: **Auto** (un recorrido fijo de unos 12 s:
acercar al panel 3 hasta ×6, recorrer hasta el panel 1, alejar, acercar a la
matriz 5 a ×4, recorrer hasta el panel 7 y alejar; afinando entre tramo y
tramo, como al soltar), **Copiar** (todo, con el detalle por tramo), **Borrar**,
**Encajar** y **Menos/Más** (pliega el contador a dos líneas).

Parámetros para ensayar variantes sin tocar el código: en el HTML,
`?capas=img` (por defecto: cada imagen en su capa del compositor),
`?capas=mundo` (solo el contenedor) y `?capas=no`; en WebGL, `?aa=0` (sin
suavizado de bordes) y `?aniso=0`; en las dos, `?dpr=2` (menos píxeles).

### Comprobado y medido aquí (Chromium sin tarjeta gráfica)

- `techo/medir_techo.mjs`: como un móvil apaisado (800×360, dpr 3, dos dedos
  de verdad), las dos páginas montan sin errores, arrancan con el encuadre de
  la aplicación, amplían hasta ×6 y no más, arrastran, afinan al soltar,
  vuelven a las imágenes pequeñas al alejar y hacen la prueba automática.
  Capturas: `capturas/techo-*.jpg` (las dos se ven iguales, y como la
  aplicación).
- `techo/trazar_techo.mjs` (nuevo; vale también contra el Chrome de un móvil
  por CDP): una traza de Chromium durante la prueba automática, separada en
  «con el gesto en marcha» y «en reposo», con los fotogramas que el
  **compositor** enseña enteros, parciales o pierde, las teselas que se
  rasterizan y lo que gasta el hilo principal. Lo que salió del HTML:

  | Variante | Fotogramas del compositor (10,9 s de gesto) | Teselas rasterizadas con el gesto en marcha |
  |---|---|---|
  | `capas=img` | 653 enteros, 0 perdidos | 1112 (403 ms) |
  | `capas=mundo` | 653 enteros, 0 perdidos | 268 (109 ms) |
  | `capas=no` | 653 enteros, 0 perdidos | 5783 (2953 ms) |

  Es decir: **en HTML, aun siendo todo imágenes, el navegador sigue
  rasterizando teselas mientras se mueve** (las zonas que entran en pantalla a
  la escala nueva); con `will-change` son 5 a 20 veces menos, pero no cero. En
  WebGL no hay teselas: la textura entera ya está en la tarjeta. Si esas
  teselas pesan o no en el móvil es justo lo que decide la prueba. El hilo
  principal no pinta nada en ninguna de las dos (~0,7 ms por fotograma).
- **WebGL aquí no se puede juzgar**: sin tarjeta gráfica lo pinta la CPU
  (SwiftShader) a 13–17 fps. No dice nada del móvil.
- Tests: `tests/tools/pruebasTecho.test.js` (la escena es la que sale hoy de la
  geometría del mueble, las cuentas del zoom y del resumen de fotogramas, y que
  se publican fuera de la PWA).

### Sin hacer: medir por dentro en el Oppo

El móvil está accesible por la red privada con adb, y `trazar_techo.mjs`
puede medir en su Chrome (`adb forward tcp:9222 localabstract:chrome_devtools_remote`
y `CDP=http://127.0.0.1:9222 URL=…/pruebas/techo/`). No se ha hecho: Chrome
tiene que estar delante y el móvil apaisado, y el móvil estaba en uso;
abrirle Chrome por las bravas no procedía. Ojo al hacerlo: conectar
Playwright por CDP se engancha a **todas** sus pestañas; mejor abrir solo la de
la prueba. Los números del contador (los lee él) bastan para la decisión; la
traza sirve después para saber *por qué*, si el HTML no llega.

### Qué decisión sale de cada resultado

Probar las dos en el móvil, apaisado, con los dedos y con **Auto**, y mirar
tres cosas: fps frente a los Hz de la pantalla, el peor fotograma y los largos;
y a ojo, si de cerca se ve nítido al soltar.

| Resultado en el móvil | Decisión |
|---|---|
| **El HTML va fluido** (fps ≈ Hz, sin largos apreciables) | Basta la arquitectura: no se migra. Se llevan a la aplicación las estrategias 1–4 (imágenes mientras se mueve, vivo al parar; fondos como imagen; no pintar lo que no se ve). Si `capas=mundo` va mejor que `capas=img`, eso dice además cómo repartir las capas. |
| **El HTML no, y WebGL sí** | La migración está justificada. Se estudia entera o híbrida (la vista en WebGL y lo que se maneja, en HTML encima al parar); la híbrida reutiliza estas texturas y estos niveles. |
| **Ninguna de las dos** | El límite no es la tecnología sino los píxeles: probar `?dpr=2` y `?aa=0`; si con eso va, la solución es pintar a menos resolución mientras se mueve, valga para HTML o para WebGL. |
| **Las dos van fluidas** | No se migra, y el margen que saque WebGL (peor fotograma, largos) dice cuánto se dejaría de ganar. |

### Nota de trabajo: el checkout compartido

Mientras se hacía esto, otra conversación trabajaba (y hacía commits) en el
mismo directorio del repo. Este trabajo se pasó a un worktree propio
(`.claude/worktrees/`), y `docs/` se compiló allí, sobre `main` limpio, para no
publicar cambios a medias de nadie.

## Probado por Carlos en el móvil (18-dic-2026): WebGL va perfecto; el HTML, casi

Oppo (Mali-G57 MC2, Chrome 159, pantalla a 60 Hz), **en vertical** (360×708,
dpr 3). Los números del contador:

| | Techo HTML (`capas=img`) | Techo WebGL (MSAA 4, aniso 4, 1080×2124) |
|---|---|---|
| **Auto** (10,8 s) | 59 fps · peor **67 ms** · largos **9/633** | 60 fps · peor 17 ms · largos **0/648** |
| acercar al panel 3 (×1→×6) | 57 fps · peor 67 ms · 3/114 | 60 fps · 17 ms · 0/120 |
| recorrer a ×6 | 59 fps · peor 33 ms · 2/118 | 60 fps · 17 ms · 0/120 |
| alejar (×6→×1) | 60 fps · 17 ms · 0/120 | 60 fps · 17 ms · 0/120 |
| acercar a la matriz 5 (×1→×4) | 56 fps · peor 66 ms · 4/89 | 60 fps · 17 ms · 0/96 |
| recorrer a ×4 | 60 fps · 17 ms · 0/96 | 60 fps · 17 ms · 0/96 |
| alejar (×4→×1) | 60 fps · 17 ms · 0/96 | 60 fps · 17 ms · 0/96 |
| Con los dedos (5 gestos) | 59–60 fps · peor 33 ms · hasta 5/201 largos | 60 fps · peor 17 ms · **ningún largo** |

Su apreciación: «el OpenGL es mejor».

### Lo que dice

- **WebGL: ni un fotograma largo** en 648 de la prueba automática ni en los
  gestos con los dedos. Es el techo de la pantalla (60 Hz).
- **El HTML se queda cerca pero tropieza justo al ampliar**: los dos tramos de
  acercar tienen tirones de 66–67 ms (cuatro fotogramas perdidos seguidos), y
  al recorrer de cerca, alguno de 33 ms. Alejar va limpio. Es lo que anunciaba
  la traza de aquí: al ampliar, el navegador tiene que rasterizar teselas a la
  escala nueva aunque todo sean imágenes; al alejar, ya las tiene.
- Y esto es el **techo** del HTML: sin un solo nodo vivo, sin rótulos, sin
  cambio de imagen a vivo. La aplicación en HTML solo puede ir igual o peor.
  El gesto que tropieza (ampliar desde todo a la vista) es además el que dolía
  desde el principio.
- Dos reservas: la prueba fue **en vertical** y la aplicación solo se usa
  apaisada (allí cada panel ocupa el doble y pide las imágenes de 2048; al
  HTML le irá igual o peor, y a WebGL debería darle lo mismo, pero no está
  visto); y el contador cuenta fotogramas de la página, no lo que el compositor
  llega a enseñar, así que al HTML lo mide con benevolencia.

### Decisión que sale (propuesta; la decide Carlos)

Según la tabla: el HTML no llega limpio a la cota y WebGL sí → **la vista
general, a WebGL**. Y de las dos formas, la **híbrida**:

- El mueble y los paneles, como texturas en un lienzo WebGL (lo de la prueba:
  niveles de detalle, la perspectiva y el aplanado en el sombreador, que ahí es
  cambiar un ángulo). Mientras se mueve o se amplía, **solo** se ve el lienzo.
- Lo vivo (los paneles en HTML, con sus mandos, sus rótulos en siete idiomas,
  la accesibilidad y sus tests) sigue existiendo y se enseña encima **al
  parar**, de cerca y solo para lo que se ve. No se reescribe ningún mando.
- Las texturas de los paneles salen de las instantáneas que ya existen
  (`ui/instantaneasPaneles.js`: saben cuándo un panel ha cambiado y rehacerla).

Frente a migrarlo todo a un motor (meses, rehacer ~4000 elementos y los tests
de interfaz), la híbrida se queda con lo que la prueba ha demostrado que hace
falta —que durante el gesto pinte la tarjeta gráfica— y nada más.

### Para la conversación que siga

1. **Confirmar apaisado**: las dos páginas con el móvil apaisado y «Auto» (un
   minuto). Si WebGL sigue en 0 largos, la decisión queda cerrada.
2. **Estudio de la híbrida antes de programar**: qué pinta el lienzo y qué el
   HTML en cada estado (lejos, moviéndose, parado de cerca); el paso de textura
   a vivo al parar sin fotograma en blanco (era lo «terrible» del paso 1: aquí
   cae en reposo y la textura sigue debajo hasta que lo vivo esté pintado);
   cómo se mantienen al día las texturas (patch, MIDI, OSC); el halo del flujo
   de señal; el modo Ventanas (PiP), que no se toca; Firefox; y qué pasa sin
   WebGL o si se pierde el contexto (volver a lo de hoy).
3. **Primer paso pequeño y medible**: sustituir los dos lienzos 2D del paso 1
   (`armarioLienzo.js`, `pupitreLienzo.js` en el modo zoom) por un único lienzo
   WebGL para toda la vista general, y medirlo en el móvil con el mismo
   contador de las páginas de techo.

### Confirmado apaisado (18-dic-2026)

La misma prueba automática con el móvil apaisado (764×268, dpr 3), que es como
se usa la aplicación:

| | Techo HTML | Techo WebGL (2292×804) |
|---|---|---|
| **Auto** (10,8 s) | 60 fps · peor 33 ms · largos **4/644** | 60 fps · peor 17 ms · largos **0/648** |
| acercar al panel 3 | 1/119 | 0/120 |
| alejar (×6→×1) | 2/118 | 0/120 |
| acercar a la matriz 5 | 1/95 | 0/96 |
| los tres tramos restantes | 0 | 0 |

- **WebGL: otra vez ni un fotograma largo.** La reserva de la orientación queda
  cerrada: va al techo de la pantalla en las dos.
- **El HTML fue mejor que en vertical**, al revés de lo que se esperaba aquí:
  4 fotogramas sueltos de 33 ms en vez de 9 con tirones de 67 ms. Una pasada
  de cada, así que la diferencia entre orientaciones puede ser ruido; lo que
  se repite en las dos es que el HTML pierde algún fotograma y WebGL ninguno.
- Por los números solos, apaisado el techo del HTML queda **cerca** de fluido:
  no descarta por sí mismo una arquitectura solo con HTML. Lo que inclina la
  decisión es otra cosa: la híbrida y esa arquitectura comparten todo el
  trabajo difícil (instantáneas al día, enseñar lo vivo al parar) y solo se
  diferencian en quién pinta las imágenes durante el gesto; ahí WebGL no ha
  perdido un fotograma en cuatro pasadas, el HTML sí en las dos suyas, y el
  HTML de la prueba no lleva nada vivo. A igual coste, el que tiene margen.

**Queda así: la vista general en WebGL, híbrida** (lo vivo en HTML encima al
parar), pendiente del visto bueno de Carlos. Siguiente: el estudio de la
híbrida y el primer paso, como está apuntado arriba (el punto 1, confirmar
apaisado, ya está hecho).

### Decidido por Carlos (18-dic-2026): adelante con la híbrida

Con las dos pasadas a la vista (vertical y apaisado), «sí»: **la vista general
se pasa a WebGL, en la forma híbrida** (el lienzo mientras se mueve o se
amplía; lo vivo en HTML encima al parar). Se hace en una conversación nueva,
por el orden apuntado: primero el estudio de la híbrida, después el primer
paso pequeño y medible en el móvil. Las páginas de techo se quedan publicadas
como referencia (y su `webgl.js` como punto de partida del pintor).

## Estudio de la híbrida (18-dic-2026)

### Medido antes de decidir

Dos programas nuevos, en Chromium como el móvil apaisado (764×268, dpr 3) con
la CPU ×4: `probar_textura.mjs` y `mutaciones_en_reposo.mjs`.

1. **Las instantáneas de hoy no sirven de textura tal cual.** El SVG con
   `foreignObject` se carga de una URL `blob:` y eso «ensucia» el lienzo:
   WebGL lo rechaza (`SecurityError`). Cargado de una `data:`, no lo ensucia y
   se sube bien. Cuesta pasar el SVG a base64 (70 ms en segundo plano, con un
   pico de 360 en una pasada). Es solo para las texturas; el modo Ventanas
   sigue con `blob:`.
2. **Esconder y enseñar lo vivo, en el hilo principal (ms, de cerca):**

   | | esconder los 7 | mover escondidos | enseñar 1 | enseñar 6 | mover vivos |
   |---|---|---|---|---|---|
   | `content-visibility: hidden` | **5–7** | **3** | 24–34 | 87–103 | 24 |
   | `opacity: 0` | 78–86 | 12–17 | 28 | 62 | 24 |

   Empezar un gesto cuesta menos de un fotograma y moverse, casi nada. Lo caro
   es enseñar, y eso ya cae en reposo. Con `opacity` los paneles siguen
   maquetándose con cada cambio de escala.
3. **El panel 4 se está fotografiando sin parar.** Las agujas de sus
   voltímetros reescriben su `transform` unas 80 veces por segundo aunque no se
   muevan, y cada escritura ensuciaba su instantánea: con todo a la vista se
   rehacía cada 400 ms, para siempre, también con el dedo en la pantalla. En un
   móvil es trabajo gordo en mitad de cada gesto, y puede ser parte de lo
   «terrible» del paso 1 (sin comprobar en el móvil).
4. **En las pantallas táctiles hay además un lienzo 2D del tamaño de la ventana
   al doble de resolución** (`canvasBackground.js`, quitado el 30-dic-2026) que se borra en cada
   fotograma del zoom y hoy no pinta nada (sus SVG están desactivados).

### Qué pinta cada uno en cada estado

| Estado | Lienzo WebGL | HTML |
|---|---|---|
| **Lejos** (en perspectiva, quieto) | todo: armario, pupitre, reposabrazos, paneles y la luz | nada; los paneles siguen en su sitio sin pintarse (reciben el doble toque y el menú) |
| **Moviéndose** (a cualquier escala, también aplanándose) | todo | nada |
| **Parado y de cerca** (plano, el panel mide 200 px o más) | todo, debajo | los paneles **que se ven** y las piezas del mueble, nítidos y manejables |
| Parado, plano y con los paneles a menos de 200 px | todo | nada: un mando mediría unos 8 px, no hay quien lo maneje |

Lo de los 200 px es decisión mía, y Carlos la puede mover
(`VIVO_MIN_PX`). En su móvil apaisado es ampliar ×2 desde el encaje; en un
ordenador el panel ya pasa de 200 px al aplanarse, así que no cambia nada.

### De textura a vivo, al parar

- **Parar** es: ningún dedo en la pantalla, 140 ms sin que la vista cambie y
  ninguna animación del aplanado en curso. Con el dedo quieto pero apoyado no
  se enseña nada: el gesto puede seguir.
- Los paneles que se ven se enseñan **de uno en uno, cada uno en su
  fotograma**, empezando por el que más sitio ocupa. Si entre medias empieza
  otro gesto, se deja. Las piezas del mueble van las últimas, porque taparían
  las texturas de los paneles que aún no están vivos.
- El lienzo sigue pintado debajo: mientras el navegador no tenga lo vivo, se ve
  la textura. No hay fotograma en blanco.

### De vivo a textura, al empezar

- Al **primer movimiento**, no al poner el dedo: tocar un mando no puede hacer
  parpadear nada. En ese fotograma se pinta el lienzo y se esconde lo vivo.
- **Nunca un estado viejo:** si un panel cambió y su textura aún no está
  rehecha, ese panel **se queda vivo** durante el gesto, encima del lienzo y
  moviéndose con él. Cuesta más, pero solo pasa al mover un mando y ampliar
  antes de un segundo.
- La hoja de estilos del mueble, las clases del `body` y las cabeceras fijas no
  se tocan durante el gesto: se ponen al parar.

### Las texturas, al día

- Una por panel, de las instantáneas que ya existen
  (`ui/instantaneasPaneles.js`), a **2 px por px de la web** (1520×1520) con sus
  reducciones (mipmaps) para verlas lejos: unos 12 MB por panel y 86 los siete.
  Un solo tamaño y no tres como en la prueba: lo que cuesta es hacer la
  instantánea, no guardarla. Muy de cerca se ve algo blanda *mientras se mueve*
  y nítida al parar. Las piezas del mueble, de sus SVG, una vez al arrancar, a
  1 px por px.
- **Cuándo se rehacen:** nunca durante un gesto ni con un dedo puesto. De lejos,
  como hasta ahora (120 ms tras el cambio). De cerca, 700 ms después de lo
  último que se tocó o cambió, para no estorbar a quien está girando mandos.
- **Cambios que no lo son:** escribir en un atributo lo que ya tenía no
  ensucia (vale para todos los modos). Las **agujas** y el **display del
  frecuencímetro** son «leves»: se mueven solos, así que no dejan vivo a su
  panel durante el gesto y de lejos se rehacen como mucho cada 3 s. Durante el
  segundo que dura un gesto se ven quietos.

### Lo demás

- **Aplanado:** el lienzo lo pinta fotograma a fotograma con la geometría de
  `muebleGeometry.js` (un ángulo en el sombreador, el armario plano fundido
  sobre el hundido y la luz como un factor). Lo decide la navegación, igual
  que hoy.
- **Modo Ventanas (PiP):** no se toca. Un panel sacado a su ventana desde el
  menú deja su hueco en el lienzo.
- **Halo del flujo de señal:** de cerca, lo lleva lo vivo. Lejos y en
  movimiento no se ve en este primer paso. Lo natural es una textura más por
  panel encima, latiendo en el sombreador: queda para después.
- **Osciloscopio:** su lienzo no entra en la instantánea (tampoco antes), así
  que al moverse se ve apagado. En WebGL puede ser una textura viva, subida en
  cada fotograma: también para después.
- **Sin WebGL o con el contexto perdido:** se vuelve a lo de antes (el paso 1,
  con sus lienzos 2D). Al recuperarlo, texturas nuevas y otra vez la híbrida.
  `?hibrida=0` lo fuerza, para comparar.
- **Firefox:** el camino es el mismo. Aquí, sin tarjeta gráfica, Firefox no da
  WebGL: comprobado solo el repliegue. Falta verlo en un Firefox de verdad.
- **Vista lejana** (`is-low-zoom`): con la híbrida no se pone. Lo lejano lo
  pinta el lienzo, y quitarla repintaba los siete paneles.

### Ninguna pregunta pendiente para Carlos

Todo lo de arriba se puede decidir con criterio y deshacer con una constante.
Lo que dirá su móvil: si la textura a 2× se ve bien en movimiento y si lo vivo
tarda demasiado en aparecer al parar.

## Hecho y medido (18-dic-2026): el primer paso de la híbrida

Está en la aplicación: con WebGL, el modo zoom pinta la vista general en un
único lienzo (`ui/vistaHibrida.js`, `ui/pintorMueble.js`,
`utils/escenaMueble.js`) y enseña lo vivo al parar. **Falta el veredicto del
móvil de Carlos**, que es el que vale.

### El contador, en la aplicación

`?contador=1` lo pone, solo esa vez (desde el 23-dic-2026 no se recuerda: a Carlos le salía siempre). Da las mismas
cuentas que las páginas de techo (lo fija `tests/utils/fotogramas.test.js`),
una línea por gesto, y además «al parar: n paneles vivos en x ms», lo que tarda
en aparecer lo vivo desde que se da la vista por parada (0,22 s después del
último movimiento). «Auto» hace un recorrido fijo: panel 3, panel 1, alejar,
matriz 5, panel 7, alejar. No llega a ×6 como el de techo: usa la animación de
la aplicación, que encaja el panel en la ventana.

Mira si la vista cambia, sin saber quién la pinta. Con `?hibrida=0&contador=1`
mide lo de antes; con `?hibrida=1&contador=1` se vuelve a la híbrida.

### Medido aquí (`medir_pellizco.mjs`, CPU ×4; `perf/pellizco-antes-hibrida.txt` y `perf/pellizco-hibrida.txt`)

Por gesto, el trabajo de la página en el hilo principal (sin el *commit*) y las
teselas que hay que volver a pintar:

| Gesto | Antes | Híbrida |
|---|---|---|
| Cruza el aplanado, ×1→×1,5 | 1563 ms · 751 teselas | 283 ms · 1 |
| Ya ampliado, ×1,5→×2,4 | 1232 ms · 206 | 342 ms · 4 |
| Muy cerca, ×2,4→×3,8 | 2642 ms · 267 | 335 ms · 9 |
| Alejar de un gesto, ×3,8→×1 | 3758 ms · 1198 | 280 ms · 1 |

Estilos, layout y pintura casi desaparecen del gesto. Ese trabajo no se ha
esfumado: parte cae al parar, que es lo que se quería (tras cruzar el aplanado,
unos 565 ms de página donde antes había 49, con la CPU a un cuarto).

**Los fotogramas por segundo de aquí no valen, y salen peores que antes** (12-13
con la híbrida, 29-52 sin ella). Sin tarjeta gráfica, el WebGL lo pinta la CPU
(SwiftShader) a 2560×1600 con suavizado, y el *commit* se queda esperándolo: es
casi todo el tiempo del hilo principal. En las páginas de techo pasaba lo mismo
aquí, y en el móvil WebGL no perdió un fotograma.

### Lo que enseñó la medida

- **Una instantánea ya empezada seguía durante el gesto**: una tarea de 1,6 s
  (a ×4) en pleno pellizco, recién cargada la página. Ahora se para entre paso y
  paso, también con un dedo apoyado, y sigue al parar sin tirar lo hecho. Queda
  un resto: si el gesto empieza *dentro* de un paso (dibujar el SVG es uno solo
  y el más largo), ese paso acaba. Solo puede pasar recién cargada la página o
  justo después de cambiar algo. Arreglarlo del todo pide instantáneas por
  trozos, o un paso más corto.
- **El repaso de las agujas a medio hacer** podía dejar vivo el panel 4 en el
  gesto siguiente (visto al leer el código, fijado con un test). Para lo que se
  mueve solo, la textura de antes vale.

### Comprobado con navegador

`probar_hibrida.mjs` (móvil apaisado emulado): de lejos y moviéndose solo hay
lienzo; durante el gesto no se hace ni una instantánea ni sube una textura; al
parar, vivos solo los paneles que se ven; un mando movido y un gesto en el acto
no enseña el valor viejo; perder y recuperar el contexto; el modo Ventanas y
`?hibrida=0`, como antes. `probar_contador.mjs`: el contador, sus botones y la
prueba automática.

### Queda

1. El veredicto en el móvil: fotogramas, si la textura a 2× se ve bien en
   movimiento y si lo vivo tarda al parar.
2. Halo del flujo de señal y osciloscopio dentro del lienzo: ahora no se ven de
   lejos (el halo) ni moviéndose (los dos).
3. Firefox y Safari de verdad: aquí solo se ha visto el repliegue en Firefox.
4. La instantánea por trozos, si en el móvil se nota el resto de arriba.

## En el móvil de Carlos (18-dic-2026): Auto perfecto; a mano, dos parones

Apaisado, 764×324 a 3×, pantalla de 60 Hz, Mali-G57 MC2, Chrome 159:

| Qué | fps | Peor | Largos |
|---|---|---|---|
| Auto, los seis tramos (10,8 s) | 60 | 17 ms | 0 de 649 |
| Dedos ×1,2→×1,0 | 60 | 17 ms | 0 de 39 |
| Dedos ×1,7→×1,3 | 12 | **399 ms** | 5 de 10 |
| Dedos ×1,0→×1,7 | 40 | **166 ms** | 3 de 23 |
| Dedos ×1,2→×1,0 | 60 | 17 ms | 0 de 10 |

Lo vivo, al parar: de 1 a 3 paneles en 2-155 ms. Y lo que dice: «a mano lo he
sentido peor que auto». **Pintar no es el problema; lo que se cuela entre
gestos, sí.** Auto espera al reposo entre tramo y tramo, y no toca los paneles.

### Por qué (`medir_gestos_seguidos.mjs`, pellizcos encadenados, CPU ×4)

1. **Cada pellizco ensuciaba los paneles que tocaba.** Los dedos, al pasar por
   encima, encienden y apagan el cartelito del mando (`is-tooltip-active`) y
   crean y quitan el pin de paso de la matriz (`.matrix-pines`). No cambia el
   estado, pero se tomaba por un cambio: se rehacía la textura, justo a tiempo
   de chocar con el gesto siguiente. Aquí, una tarea de casi 3 s en 3 de 15
   gestos. Ya no cuenta (`esDePaso`), y tampoco sale en la foto.
2. **La textura se rehacía nada más parar.** Ahora espera 1,2 s sin tocar ni
   mover nada, de cerca y de lejos. Las agujas, como mucho cada 10 s (eran 3).
3. **Lo vivo aparecía demasiado pronto** para quien encadena gestos: ahora a los
   220 ms (eran 140), y con un dedo apoyado no aparece ningún panel más.
4. **El pellizco no hacía nada con los dedos a menos de 180 px**, más de la mitad
   del alto del móvil apaisado. Venía de diciembre de 2025, contra los saltos
   con los dedos juntos. Las páginas de techo no lo tenían. Ahora sigue a los
   dedos, y por debajo de 60 px se amortigua sin dejar de ampliar
   (`utils/pellizco.js`), como ya hacían las ventanas flotantes.

Con los mismos 15 gestos, después: ninguna tarea de más de 62 ms (a ×4), donde
había de 2700 a 2977.

### Queda

Mover un mando de verdad y, pasados 1,2 s, pellizcar justo mientras se rehace su
textura: ese choque sigue siendo posible. El remedio es abaratar la instantánea.
El SVG del panel 3 pesa 11,8 MB y el del 1, 5,6 MB, con la hoja de estilos
entera y las imágenes de los mandos repetidas en cada uno.

## Segunda vuelta en el móvil (18-dic-2026): mejor, pero con un dedo tarda

Cinco gestos a mano, todos a ×2,0 (arrastres): 46, 53, 52, 60 y 56 fps; el peor
fotograma, 149, 83, 116, 17 y 83 ms; largos, 2, 3, 1, 0 y 1 de unos 45. Al
parar, 4 paneles vivos en 112 ms. «Va mejor, pero noto que cuando hago un scroll
con un dedo, entonces tarda mucho en reaccionar.»

### Qué hace hoy un dedo (leído en el código)

- **Si cae en un mando, un pin o un deslizador, no arrastra nunca la vista:**
  gira el mando (`isInteractiveTarget` en `viewportNavigation.js`). De cerca casi
  todo son mandos, así que la vista no se mueve y, además, se cambia un valor
  sin querer, que ensucia la textura de ese panel.
- **Si cae fuera, arrastra,** pero el contador enseña 1-3 fotogramas largos por
  gesto. Casi seguro son los del principio, al quitar los paneles vivos; sin
  medir: el contador no dice en qué momento cae el peor.
- **Los bloqueos de desplazar y de ampliar** de la barra rápida solo valen para
  la ventana flotante con el foco; sin ninguna, están apagados. La vista general
  del modo zoom no tiene bloqueo propio (`navLocks` solo sigue al modo).

### La idea de Carlos: primero la navegación; el mando, tras un toque

En modo normal, arrastrar y ampliar tienen prioridad aunque el dedo caiga en un
mando. Un toque enciende el mando y entonces obedece al dedo. Con la vista
bloqueada, los toques van directos a los mandos. «Algo así como ya lo que hacen
los pines de las matrices, que el primer toque solo lo selecciona, pero no hace
nada»: es lo que hace `ui/matrixTooltip.js` (primer toque, selecciona; segundo
en el mismo, pone o quita; fuera o a los 5 s, se suelta).

### Propuesta, a falta de su visto bueno

- **Solo al tacto y solo en la vista general del modo zoom.** Ratón, lápiz y
  ventanas flotantes, como hoy.
- **Como los pines: el primer toque en un mando solo lo enciende** (el brillo y
  el cartelito que ya tiene). Se suelta al tocar otra cosa, al mover la vista o a
  los 5 s sin usarlo, los mismos que un pin (hoy su cartelito dura 3). Con él
  encendido, arrastrar *desde ese mando* lo gira; desde cualquier otro sitio,
  mueve la vista. Vale para perillas, deslizadores y joysticks.
- **Pines, interruptores y botones:** un toque hace lo mismo que ahora (en los
  pines, seleccionar primero); arrastrar desde ellos mueve la vista.
- **Un candado de la vista general** en la barra rápida (los dos botones que ya
  hay, cuando no hay ventana con foco): ni se desplaza ni se amplía, los mandos
  obedecen al primer toque y se pueden mover varios a la vez.
- De paso, **el arranque del arrastre**: que el contador diga en qué fotograma
  cae el peor, confirmar que es al quitar lo vivo y abaratarlo. Una opción es
  dejar vivo lo que ya se ve si solo se desplaza y no cambia la escala, que es
  mover una capa; hay que medirla en el móvil.

Cuidado al hacerlo: el toque y el arrastre se distinguen por distancia (los 10 px
que ya usa `knob.js`), y el `pointerdown` del mando no puede capturar el dedo
hasta saber cuál de los dos es.

## Encender antes de mover y el candado (18-dic-2026): hecho

Con el visto bueno de Carlos. `utils/mandosAlTacto.js` (de quién es cada dedo),
`navigation/bloqueoVista.js` (el candado), `tests/ui/mandosAlTacto.test.js` y, con
dedos en Chromium, `probar_mandos.mjs`: todo bien. Lo que se ha decidido por el camino:

- **«Encendido» es tener el cartelito puesto**, no un estado aparte: todo lo que lo
  quita lo apaga. No pueden desacordarse.
- **Encendidos, el deslizador y el joystick se cogen desde cualquier punto suyo**, en
  relativo. Si hubiera que acertar en el asa, arrastrar al lado no movería nada.
- **Un selector de posiciones:** el primer toque lo enciende, el segundo elige.
- **Solo con el desplazamiento bloqueado** los mandos van directos y dos dedos amplían;
  solo con el zoom bloqueado, hay que encenderlos. Con los dos, la vista está quieta.
- **El candado no se recuerda** entre sesiones, y lo respetan las flechas, el menú, el
  teclado y el doble toque.
- Con «un dedo desplaza» quitado en Ajustes, los mandos van directos.

## El tirón del arranque (18-dic-2026): la causa y el arreglo

La sospecha (quitar los paneles vivos en el primer fotograma) **no se confirma**.
`medir_arrastre.mjs` con `TARJETA=1` pinta el HTML y el WebGL en la misma cola, como un
móvil (tarjeta por software: las cifras son exageradas; vale la comparación).

- **Desde el reposo no hay tirón:** la vista sigue al dedo en 20-30 ms, sin ningún
  fotograma largo, y esconder los 7 paneles no pasa de 8 ms del hilo principal (CPU ×4).
- **Lo que tarda es empezar poco después de soltar:** de 0,4 a 1,3 s. Esconder un panel
  con `content-visibility` (y el mueble con `visibility`) tira lo que la tarjeta tenía
  pintado. Al parar lo vuelve a pintar todo, y el dedo siguiente se lo encuentra en la
  cola.
- **El contador también paraba la página:** preguntaba cada segundo a la tarjeta cómo se
  llama, y esa respuesta espera a toda la cola (803 ms aquí). Parte de los números del
  móvil eran suyos. Ya lo pregunta una sola vez.
- El contador dice ahora en qué fotograma cae el peor y, en «Copiar», en qué se fueron
  los largos (JavaScript, estilos y pintado, o fuera del hilo principal).

**El arreglo:** si solo se desplaza, la escala no cambia y lo pintado vale. Los paneles
vivos se quedan «en pausa» (`en-pausa`: opacidad 0, en su propia capa), el mueble igual, y
al parar vuelven todos a la vez sin pintar nada. Si la escala o la inclinación cambian, a
mitad del arrastre o desde el principio, se esconden como antes. El panel que se sale de la
ventana sigue en pausa mientras no cambie la escala.

Se probaron otras dos maneras (`perf/arranque-variantes.txt`). Esconder así solo el mueble no
mejora nada. Dejar los paneles a la vista mientras se desplaza es peor: la tarjeta sigue
pintando HTML en pleno movimiento, de 0,2 a 2 s por arrastre.

Reacción, del primer movimiento del dedo al primero de la vista (medianas de tres
pasadas, la menor y la mayor):

| Pausa tras soltar | Antes | Ahora |
|---|---|---|
| 0,3 s | 908-1132 ms | 17-296 ms |
| 0,45 s | 789-892 ms | 34-128 ms |
| 0,7 s | 567-750 ms | 21-49 ms |
| 1,2 s | 306-666 ms | 25-156 ms |
| 3 s (en reposo) | 18-29 ms | 19-38 ms |

Queda algún fotograma suelto de unos 230 ms, sin explicar. Esta máquina no tiene tarjeta
gráfica: si se nota o no, lo dice el móvil.

En los pellizcos no cambia nada (`medir_gestos_seguidos.mjs`): ahí se sigue escondiendo
como antes.

### Tres cosas que salieron al medir

- **El dedo que se posa en un pin.** Con los paneles en pausa salió otro repintado, que antes
  tapaba el grande: al apoyar el dedo, la matriz creaba el pin como elemento e iluminaba sus
  cabeceras, sin saber si era un toque o un arrastre. Unos 200 ms más, incluso desde el
  reposo. Ahora, si el dedo puede ir a mover la vista, no toca la página hasta que se levanta
  (o hasta la pulsación larga): `decidirDedo`, en `ui/largeMatrix.js`.

- **Un menú en mitad del arrastre.** El navegador retiene los movimientos del dedo hasta
  que pinta. Con la página parada más de medio segundo tras el toque, el reloj de la
  pulsación larga vencía sin saber que el dedo ya se movía, y arrastrar desde un pin abría
  su menú de colores, que se comía el arrastre siguiente. `utils/pulsacionLarga.js` deja
  pasar tres fotogramas más (50 ms) antes de abrirlo, en las matrices y en el menú del panel.
- **El ratón de la prueba.** Chromium sin pantalla tiene un ratón parado en la esquina: si
  al mover la vista le pasa un mando por debajo, sale su cartelito y se repinta todo.
  Estropeaba la mitad de las medidas y una de cada cuatro pasadas de `probar_hibrida.mjs`
  (sin él, 14 de 14 bien). Los dos guiones lo quitan.

## Tercera vuelta en el móvil (18-dic-2026): fluido, pero desde un mando a veces tarda

Los números de Carlos (764×324 @3, 60 Hz, Mali-G57 MC2): todos los gestos a 60 fps con
17 ms el peor, salvo uno de 33 ms, y los paneles vivos en 73 ms al parar. Su veredicto: al
empezar un desplazamiento tocando un mando, a veces tarda. El contador no lo veía: cuenta
desde que la vista se mueve, no desde que se mueve el dedo.

### El arrastre que empieza en un mando

Se ha encontrado un parón, y era el del móvil (va en modo rendimiento: ver la cuarta vuelta). `medir_arrastre.mjs` con
`DESDE=.knob DPR=2 TARJETA=1`, arrastres de 8 con un parón de 170-280 ms:

| | Modo rendimiento | Modo calidad (`CALIDAD=1`) |
|---|---|---|
| Desde una perilla, antes | 8 | 0 |
| Desde una perilla, ahora | 0 | 0 |
| Desde otro sitio | 0 | 0 |

- **La causa:** en modo rendimiento, la navegación pone `will-change: transform` en
  `#viewportInner` al posar el dedo, y eso vuelve a pintar la capa entera. Desde otro sitio no se
  notaba, porque la vista entra en pausa enseguida; desde un mando hay 10 px de espera por medio
  y la tarjeta ya estaba pintando. En la vista híbrida ya no se pone: lo que se mueve es el
  lienzo. Los pellizcos no empeoran.
- **A quién le toca:** a los que van en modo rendimiento: una tarjeta de las flojas
  (`utils/gpuDetect.js`), «reducir movimiento» en el sistema, o elegido en Ajustes. Aquí todo se había medido en rendimiento, porque Chromium sin tarjeta cae ahí solo.
- Descartado: aplazar el resaltado del flujo al levantar el dedo no cambia nada, ni en un
  mando con conexiones.

### Lo que se nota: los 10 px de espera

Desde un mando, un pin o una matriz, la vista no sale hasta que el dedo ha andado 10 px, y esos
10 px no los recupera. «Copiar» lo dice ahora por gesto: dónde empezó, cuánto tardó la vista y
por dónde iba el dedo. Aquí, en calidad, con el mismo gesto en el mismo punto (140 px en 0,7 s):

| Empieza en | La vista sale a los | El dedo iba por |
|---|---|---|
| un mando o una matriz | 85-98 ms | 14 px |
| un sitio sin nada | 34-47 ms | 3-7 px |

Con el dedo más lento, más tarda: por eso es «a veces». Falta que lo confirme el móvil (la
cabecera dice además si va en calidad o en rendimiento).

**Propuesta, a falta de su visto bueno:** que la vista siga al dedo desde el primer momento, y
si se levanta sin pasar de los 10 px, sea un toque y la vista vuelva a donde estaba. La otra
salida es bajar el umbral, con el riesgo de que un toque tembloroso no encienda el mando.

## Cuarta vuelta en el móvil (19-dic-2026): el desplazamiento va bien; el zoom tarda en reaccionar

El móvil de Carlos va **en rendimiento**, así que el arreglo del `will-change` era el suyo: el
desplazamiento «va bien», y la propuesta de los 10 px queda aparcada. Del zoom: «tarda en
reaccionar». Su gesto malo: ×5,2→×6,6, 399 ms el primer fotograma, sin nada del navegador que
lo explique, es decir, fuera del hilo principal. Los otros cuatro gestos, sin ningún largo.

### La causa, reproducida

`TARJETA=1 DPR=2 PELLIZCO=1.6 PAUSAS=300,600,900,1500,2200 node
design/zoom-general/medir_arrastre.mjs 1 4` (medianas; cifras exageradas, sin tarjeta gráfica):

| Pausa tras el zoom anterior | Reacción | Peor fotograma |
|---|---|---|
| 0,3 s | 458 ms | 433 ms |
| 0,6 s | 286 ms | 450 ms |
| 0,9 s | 266 ms | 417 ms |
| 1,5 s | 49 ms | 17 ms (uno, 433) |
| 2,2 s | 47 ms | 17 ms |

- A los 220 ms de soltar (`REPOSO_MS`) se enseñan los paneles vivos, que hay que pintar otra
  vez a la escala nueva. Es trabajo de la tarjeta, en tandas de 150 a 560 ms que no se pueden
  cortar, y el zoom que empieza entonces espera detrás. Al desplazar ya no pasa porque se
  guarda lo pintado; al cambiar la escala, lo pintado no vale.
- «Al parar: 1 panel vivo en 17 ms» no lo cuenta: mide el hilo principal, no la tarjeta.
- **No es del arreglo del `will-change`:** con la navegación de antes sale igual (667 ms el peor).

**Decidido por Carlos (19-dic-2026):** vale que el panel tarde un poco más en verse nítido tras un
zoom, a cambio de que el siguiente responda al momento.

## Quinta vuelta (19-dic-2026): zooms seguidos, el arreglo

Falta el veredicto del móvil.

### Lo que salió al medir

- **En las matrices, casi todo eran los rótulos.** Los fondos de los paneles 5 y 6 llevaban 1.424 y
  1.434 letras, cada una un `<use>`: otros tantos dibujos para la tarjeta. Juntas en un solo
  trazado, el panel 5 entero pasa de unos 450 ms a unos 135, con un suelo de unos 80 en esta máquina. Lo hace
  `scripts/tools/juntar-letras.mjs` al optimizar; el dibujo fuente no cambia.
- **Los otros paneles no tienen un culpable único.** Los que más pesan son los trazos del fondo (2 y
  4) y las 15 máscaras de los títulos del 3: sin ellas, su fondo pasa de unos 280 ms a unos 150. Sin tocar.
- **Un panel escondido no oía el toque en sus mandos:** con `content-visibility: hidden` el toque
  se queda en el panel. Alargar la espera sin más los habría dejado sordos más tiempo.
- **Partir por capas no sirve:** la tarjeta pinta por azulejos, y añadir una pieza a uno es volver a
  pintar todo lo que tiene debajo. Hay que partir por zonas.
- **Taparlo con algo opaco e irlo destapando, tampoco:** Chrome pinta por detrás, todo junto, lo
  que está tapado, y el tirón salió peor (hasta 1,4 s). Lo que no debe pintarse hay que recortarlo
  dentro del propio panel.

### Lo hecho

1. Al parar tras un zoom, los paneles que se ven quedan «preparados»: en su sitio, sin pintar y
   recibiendo los toques. Se ve el lienzo.
2. A los 0,7 s sin tocar nada (`NITIDO_MS`), el lienzo se pone encima, de telón, y debajo se
   descubren los paneles por bandas de un cuarto de ventana (`utils/bandasPanel.js`). Otra banda no
   se manda hasta que la tarjeta ha pasado una marca (`fenceSync`, en `ui/pintorMueble.js`); si va
   holgada, de dos en dos, y al revés. Al acabar lo que se ve, se quita el telón, y el resto del
   panel sigue igual por detrás.
3. Un dedo posado lo para. Otro zoom quita el telón en el acto. Un toque, o un cambio en el panel, lo
   enseña ya.
4. Al desplazar no cambia nada: lo ya pintado se guarda y vuelve a la vez.

Mientras el telón está puesto (unas décimas), lo que aún está recortado no recibe el toque.

### Medido (`medir_arrastre.mjs`, `TARJETA=1`; peor fotograma, mediana / máximo, ms)

| Pausa tras el zoom | ×2, antes | ×2, ahora | ×5 a @3, antes | ×5 a @3, ahora |
|---|---|---|---|---|
| 0,3 s | 483 / 533 | 17 / 17 | 433 / 433 | 17 / 17 |
| 0,45 s | – | – | 300 / 417 | 17 / 17 |
| 0,6 s | 467 / 500 | 17 / 17 | 17 / 133 | 17 / 17 |
| 0,9 s | 450 / 533 | 17 / 17 | 17 / 100 | 17 / 33 |
| 1,5 s | 67 / 67 | 17 / 183 | 17 / 17 | 17 / 133 |

- En modo calidad, a ×2, entre 0,3 y 0,6 s: de 333-483 a 17-83.
- Lo nítido, con un panel a ×5, llega unos 0,75 s después de dar la vista por parada (casi 1 s tras
  soltar). La imagen final es la misma que antes.
- El arrastre, igual que antes (dos pasadas de cada, a solas). Con pausas de 0,3-0,45 s sigue saliendo en las dos versiones un
  fotograma suelto de unos 400 ms: es el «sin explicar» del tirón del arranque.

Con una espera de 0,35 s en vez de 0,7 también va bien a ×5, pero a ×2 queda algún fotograma
suelto de 217-267 ms.

### Queda

- El móvil. «Copiar» dice ahora cuánto tarda la vista en salir **con dos dedos** y, en «al parar»,
  en cuántas tandas llegó lo nítido y la mayor: si alguna pasa de 100 ms, las bandas aún son gordas.
- **Objetivo de Carlos (19-dic-2026): aligerar todo lo posible con la máxima calidad, sin prisa, y
  su móvil también en modo calidad.** Lo siguiente, por este orden: abaratar los fondos 2, 3 y 4 (lo
  de arriba); el fotograma suelto del arrastre; y qué cuesta de más el modo calidad.
- **¿Reescribir?** Carlos lo ofrece si conviene. Por ahora no: cada tirón ha tenido una causa
  concreta y un arreglo pequeño. Reescribir sería dibujar también los mandos en WebGL, y rehacer toques, cartelitos,
  menús y accesibilidad. Solo se plantearía si el móvil sigue a tirones con lo anterior hecho.

## Sexta vuelta (19-dic-2026): con un mando encendido, al arrastre le cuesta

Los zooms seguidos, bien («va muy bien todo»). Queda esto, con mucho zoom: se toca un mando, se
enciende, y al arrastrar luego desde otro mando o desde un sitio vacío «le cuesta un poco». En
rendimiento también, más flojo: «comienza el scroll y después se para». Y en rendimiento no se nota
qué mando está encendido.

| Del contador | Calidad (×10,4) | Rendimiento (×13,2) |
|---|---|---|
| Arrastres | 44-60 fps | 55-60 fps |
| Peores fotogramas | 116, 100 y 83 ms | 83 ms |
| De eso, JavaScript | 110, 74 y 78 ms | 75 y 67 ms |
| Dónde caen | fotogramas 1 y 2 | fotogramas 44 y 13 |

No es la espera por ambigüedad: es trabajo en el hilo principal, y cae donde lo notó.

### Las dos causas

1. **La foto del panel (en los dos modos).** Al mover un mando, la textura de su panel se rehace
   1,2 s después. Ese trabajo tenía dos pasos que no se podían partir: pasar a texto un SVG de 9 MB
   (en el panel 3, 129 imágenes de mando, con solo 6 dibujos distintos) y dibujarlo entero. Aquí,
   sin frenar la CPU, 110-270 ms y unos 560 ms. Si el dedo llega en ese momento, lo paga el arrastre.
2. **El latido del brillo (solo en calidad).** Animaba `box-shadow`, y eso repinta el panel en cada
   fotograma: de los 250 ms de antes de posar el dedo, 97-160 se iban en pintar. Sin latido, 1-2.

En rendimiento no se veía el mando encendido porque el brillo era solo esa animación, y ese modo las
quita todas.

### Lo hecho

1. Cada dibujo repetido va una vez en la foto, en una regla de la hoja de estilo
   (`compartirImagenes`, en `utils/instantaneaPanel.js`). Panel 3: de 8,8 a 0,7 MB.
2. La foto se dibuja por franjas de 128 px, con un respiro entre una y otra. Las franjas llevan 4 px
   de margen; recortarlas al ras dejaba una costura finísima.
3. Una foto a medias se para si hay movimiento y sigue tras 1,2 s de calma, salvo que al panel le
   falte la textura (`esperarCalma`, en `ui/vistaHibrida.js`).
4. El brillo es un elemento encima de la vista, con la sombra fija; late su opacidad, que no repinta
   nada (`ui/brilloMando.js`). Se quita al empezar a mover la vista.
5. En rendimiento, el mismo brillo, quieto.
6. El contador dice qué tarea fue la más larga de cada parón.

### Medido

A solas, con la CPU frenada ×4, `PANEL=panel-3 MANDO=mueve VECES=10 DPR=3`:

- Arrastrando entre 1,25 y 1,6 s después de mover un mando, el peor fotograma estaba en 100-150 ms
  casi siempre; ahora, en la mayoría, en 17-33. La mayor tarea de la página, 30 ms o menos.
- Quedan sueltos de 117-350 ms. Son una franja dibujada por la CPU frenada: aquí no hay tarjeta.
  En el móvil está por ver.
- Parón más largo de hacer una foto, sin frenar (`comparar_fotos.mjs … 1`), en Chromium: paneles 1, 3
  y 4, de unos 600-635 ms a 27-30; panel 2, de 158 a 12; panel 7, de 344 a 19. **En las matrices (5 y
  6) no baja**: 46 antes, 55-61 ahora. No llevan imágenes repetidas, y lo que cuesta es otra cosa.
- En Firefox baja menos: en el panel 3, de 244 a 192 ms.
- La foto sale igual: en Firefox, idéntica en los siete paneles; en Chromium cambian 436 valores de
  9,2 millones como mucho, sin costura a la vista.

La última pasada en modo rendimiento no se cuenta: otro programa ocupaba la máquina.

### ¿Hace algo el modo rendimiento?

En un móvil, casi nada que se vea. Quita sombras, transiciones, filtros y animaciones, pero en
pantallas táctiles (`pointer: coarse`) la mayor parte ya se quita también en calidad. Y mientras la
vista se mueve, los dos modos enseñan el mismo lienzo.

Además estorba un poco: quita el `will-change` de `#viewportInner`, la vista se queda sin capa propia
y se repinta en cada fotograma. En el arrastre, entre 150 y 650 ms, el hilo principal trabaja aquí
unos 280 ms, frente a unos 230 en calidad. Sin tocar: es lo siguiente por decidir.

### Queda

- El móvil, en los dos modos: tocar un mando, girarlo y arrastrar al segundo o dos.
- **El modo rendimiento**: devolverle la capa cuando va la vista en WebGL, o replantearlo entero para
  que aligere de verdad.
- El parón de la foto en las matrices.
- Lo de la quinta vuelta: abaratar los fondos 2, 3 y 4, y el fotograma suelto del arrastre.

## Séptima vuelta (19-dic-2026): en rendimiento, a saltos durante todo el arrastre

En calidad, «algún microsalto, pero es muy poco» (55-60 fps). En rendimiento, 34-43 fps en arrastres
de 4 a 6 s, con un parón de 100-250 ms cada poco, «todo el tiempo». Casi todo salía como JavaScript,
sin el nombre de ninguna tarea.

No se sabe qué versión probó: una nueva no entra al recargar, espera a que se acepte el aviso. El
fallo estaba en las dos. Desde ahora «Copiar» dice la versión.

### La causa

Con un arrastre largo (`medir_arrastre_largo.mjs`), todo en reposo y los dos modos van a 60. Lo que
faltaba en la prueba era **girar un mando y arrastrar antes de que se rehaga la foto de su panel**
(1,2 s de calma, más lo que tarda). Mientras tanto ese panel va vivo, en HTML, durante el gesto. En
calidad `#viewportInner` tiene su capa y la tarjeta solo la mueve. El modo rendimiento le quitaba el
`will-change`, y sin capa el panel se pinta entero, muy ampliado, en cada fotograma. La tarjeta no da
abasto y el hilo principal se queda esperándola: por eso parecía JavaScript y no era de nadie.

Si se encadenan mandos y arrastres la foto no llega a hacerse, y todos los gestos van así.

Descartado: las recogidas de memoria. También dan parones sin nombre, de 40-110 ms con la CPU frenada,
pero hay las mismas en los dos modos (7 en 20 s) y casi todas son de 8-16 ms.

### Lo hecho

1. Con la vista híbrida puesta, el modo rendimiento conserva la capa (`main.css`).
2. La foto del panel: maquetarla va aparte de dibujar la primera franja, y entre franjas se mira si
   hay un toque por entregar (`isInputPending`). Antes, con el dedo ya puesto, se colaba otra franja.
3. El contador dice la versión, y cuánto de un parón no es de ningún script.

### Medido

CPU frenada ×4, `TARJETA=1 MANDO=1 PAUSA=400`, 5 s sin soltar:

| | fps | Fotogramas largos | Peor |
|---|---|---|---|
| Rendimiento, antes (5 pasadas) | 24-27, y una a 4 | 34-39 de 121-141; 16 de 23 en la de 4 | 217-283 ms; 1067 en la de 4 |
| Rendimiento, ahora (6 pasadas) | 60 en todas | 0-2 de 300 | 17-50 ms |
| Calidad | 58-60 | 0-2 de 300 | 17-133 ms |

Al posar el dedo en plena foto, la tarea más larga baja de 222-256 ms a unos 105: es maquetar el SVG,
que no se puede partir.

### ¿Merece la pena el modo rendimiento?

En la vista general, no: en movimiento los dos enseñan el mismo lienzo, y lo que cada arreglo ha ido
haciendo en calidad ya es lo que el otro prometía. Cada diferencia entre ambos ha salido en contra
del rendimiento: el mando encendido que no se veía, el tirón al posar el dedo y esto.

**Propuesta (aceptada; ver la octava vuelta):** un solo modo, el de calidad, y fuera la opción de
Ajustes. Lo que quita el modo rendimiento (sombras que laten, desenfoques) solo serviría en
ordenadores sin tarjeta gráfica; ahí seguiría entrando solo, por detección, sin ser algo que elegir.
Antes de quitarlo hay que medir en un ordenador así y en las ventanas flotantes, donde también actúa.

### Queda

- El móvil, en los dos modos, con la versión a la vista.
- En calidad, un parón suelto de 365 ms al pasar de arrastrar a reducir con dos dedos (explicado en la
  octava vuelta).
- Lo de las vueltas quinta y sexta: los fondos 2, 3 y 4, y la foto de las matrices.

## Octava vuelta (19-dic-2026): alejar va perezoso; y un solo modo

Con la versión de la séptima vuelta, 5 s de arrastre en rendimiento a 60 fps, peor 33 ms: «bien
ahora». Pero «noto el zoom out perezoso», igual en los dos modos:

| Del contador | Rendimiento (×15,9→×2,8) | Calidad (×11,3→×1) |
|---|---|---|
| fps | 24 | 18 |
| Peores | 432, 183, 83 y 83 ms | 515, 216, 183 y 133 ms |
| Sin script | casi todo | casi todo |

### La causa

El mismo panel de la séptima vuelta: el del mando recién movido, vivo hasta rehacer su foto. Al
desplazar vale lo que ya está pintado. Al alejar no: la capa conserva la resolución del zoom de antes
y cada vez se ve más panel, así que la tarjeta pinta a ese tamaño trozos que ya ni se aprecian.

### Lo hecho

Mientras cambia la escala, de ese panel va vivo solo el rectángulo que ha cambiado desde la textura que
se enseña, con `clip-path`. Lo de alrededor lo pone la textura, que ahí está al día. Se apunta qué
elementos cambian (`dondeCambia`, `trozoCambiado`, en `ui/instantaneasPaneles.js`) y cuenta también lo
que los contiene, por el hueco que deja lo que se mueve. Si no se sabe (algo que se quita, un patch
entero), va el panel entero, como antes. Al parar, entero.

El recorte se pone en el panel y no en sus hijos, como las bandas: su fondo taparía la textura.

### Medido

CPU frenada ×4, `TARJETA=1 REDUCIR=7`, 0,9 s:

| | fps | Peor |
|---|---|---|
| Mando recién girado, antes (2 pasadas) | 5 y 4 | 1217 y 633 ms |
| Mando recién girado, ahora (5 pasadas) | de 47 a 60 | de 17 a 50 ms |
| Girado, y 4 s de espera, antes | 60 | 17 ms |

Sin tocar ningún mando, en una de dos pasadas salió un primer fotograma de 350 ms: es el suelto de
siempre, que no tiene que ver con esto.

A vista (`capturar_trozo.mjs`): a mitad del zoom el mando sale en su posición nueva, sin costura ni
rastro de la anterior. El trozo se ve algo más duro de bordes mientras dura.

En el móvil de Carlos (0.8.0-20261219.141750), lo mismo que antes iba a 18-24 fps con parones de 432 y
515 ms:

| Del contador | fps | Peor |
|---|---|---|
| Alejar ×20,5→×5,6 | 53 | 33 ms |
| Alejar ×5,5→×1,7 y ×1,7→×1 | 60 | 17 ms |
| Ampliar ×7,8→×20,5 | 60 | 17 ms |
| Arrastrar a ×20,5, empezando en un mando | 52 | 66 ms (63 sin script) y 50 ms |

Queda ese parón suelto del arrastre, hacia el décimo fotograma y sin script: la tarjeta o la memoria.

### De paso: las bandas, en la medida del panel

`probar_cabeceras.mjs` empezó a fallar: un clic en la franja de arriba caía en el fondo del panel. Las
bandas de la quinta vuelta se calculaban en px del mueble y se recortaban en px del panel, que allí va
ampliado (890 frente a 760). La primera empezaba un 17 % más abajo de lo que tocaba, y el borde de
arriba llegaba con lo de fuera de la ventana: hasta entonces, sin pintar y sin responder. Ya estaba desde
aquella vuelta; salió ahora porque, al esperar las fotos a la calma, lo nítido va más veces por bandas.
Ahora `bandasDePanel` recibe lo que mide el panel por dentro.

### Un solo modo

Carlos lo aprobó («Y quitamos rendimiento»). Fuera la opción de Ajustes; lo guardado se borra. El
recorte de efectos sigue solo, por detección, en equipos con una GPU débil o con
`prefers-reduced-motion`: ahí no cambia nada respecto al automático de antes. Las medidas fuerzan uno u
otro con `synthigme-efectos-forzados` en `localStorage`.

### Queda

- El móvil: alejar justo después de girar un mando.
- **La foto, solo del trozo que cambia.** Ya se sabe cuál es. Rehacer solo ese rectángulo de la textura
  en vez del panel entero quitaría de raíz lo de las vueltas sexta, séptima y octava: el panel estaría al
  día casi en el acto, y no habría que llevarlo vivo. Es el paso siguiente que más daría.
- Al parar tras un zoom con un mando recién movido, ese panel se pinta entero de una vez, sin bandas.
- El fotograma suelto del principio, los fondos 2, 3 y 4, y la foto de las matrices.

## Novena vuelta (19-dic-2026): de la foto, solo el trozo que cambia

Es lo que la octava vuelta dejó como paso siguiente. Al mover un mando se rehacía la foto del panel
entero, 1,2 s después de soltarlo; hasta entonces ese panel iba vivo, y de ahí salieron las vueltas
sexta, séptima y octava.

### Lo que cuesta una foto

Dibujar menos área no basta: casi todo el coste no depende de ella. Leer la hoja de estilos (270 KB),
maquetar el panel y cargar sus imágenes cuesta lo mismo para un mando que para todos; solo la hoja, unos
105 ms con la CPU frenada ×4. Por eso el trozo se monta aparte: del panel, solo lo que toca ese
rectángulo, con cajas vacías del mismo tamaño en lugar del resto, y de la hoja, solo las reglas que le
tocan (`clonarTrozo`, `prepararReglas` y `fotografiarTrozo`, en `utils/instantaneaPanel.js`).

| Sin frenar la CPU | Foto entera | Trozo |
|---|---|---|
| En total | 165-500 ms | 15-23 ms (mediana) |
| Parón más largo | 60-195 ms | 12-19 ms |

Frenada ×4, un trozo son 70-110 ms, en pasos de 40 a 65.

### Lo hecho

- A los 80 ms de soltar el mando se rehacen sus trozos y se suben a su sitio de la textura
  (`subirTrozo`, en `ui/pintorMueble.js`). Con el panel al día, ya no hace falta llevarlo vivo.
- Si cambia mucho (más de 6 trozos, o más del 30 % del panel) o no se sabe qué, foto entera como antes.
  Los pines de las matrices iban siempre por ahí; desde esa misma noche, por trozos
  (`design/cabeceras-matrices/ESTUDIO.md`, «Costaba»).
- Las agujas y pantallas que se mueven solas: su trozo, cuando se asientan. Si no paran, foto entera
  cada 10 s, como antes.
- Una foto entera empezada antes que un trozo se descarta: traería el mando en su posición vieja.
- El contador tiene una línea más: «tras el mando: textura al día en N ms (paso mayor N ms, tarjeta N ms)».

### ¿Es la misma imagen?

`comparar_trozos.mjs` hace el trozo de cada mando y lo compara con la foto entera. En Firefox, los 580
son idénticos. En Chromium cambia el suavizado de algunos filos, a lo sumo 77 de 255 en unos pocos
píxeles (58 con los lienzos en la tarjeta); a la vista no se distingue. Se dibuja con 4 px de margen
para que el corte no deje costura. Dibujar en la CPU se probó y casa peor: cambian todos los trozos.

`probar_trozo.mjs 4` gira mandos en cinco paneles: la textura está al día a los 138-263 ms de levantar
el dedo, sin ninguna foto entera y sin llevar nada vivo al arrastrar.

### Medido

Arrastre de 3 s a ×7,6 que empieza en otro sitio tras mover un mando. CPU ×4, `TARJETA=1 CALIDAD=1
MANDO=1`, 3 pasadas:

| Pausa tras soltar | | Antes | Ahora |
|---|---|---|---|
| 250 ms | peor fotograma | 167, 33 y 100 ms | 83, 133 y 17 ms |
| 400 ms | peor fotograma | 17, 17 y 133 ms | 17, 17 y 83 ms |
| 1300 ms | la vista sale a los | 330, 245 y 274 ms | 56, 56 y 57 ms |
| 400 ms, y alejar ×7 | peor fotograma | 17, 17 y 167 ms | 83, 100 y 17 ms |

Mejora claro el caso de 1,3 s: antes el toque caía encima de la foto entera. **Los parones sueltos de
los primeros fotogramas siguen saliendo**, y al alejar no se ve mejora: con tres pasadas, todo eso está
dentro del ruido.

### El parón suelto

`medir_arrastre_largo.mjs` apunta ahora las tareas de más de 40 ms de la tarjeta. En la pasada con
parón (83 ms, el cuarto fotograma) hay una de 82 ms que ejecuta dibujo mandado desde la página. Sin
tocar ningún mando también salen, de 67 a 305 ms, en una de tres pasadas. Así que la foto del panel no
es su única causa, ni seguramente la principal: parece la propia tarjeta, al pintar lo que hay en
pantalla cuando sale la vista. Aquí la tarjeta la imita la CPU; que en el móvil sea lo mismo está sin
comprobar.

### Queda

- El móvil: arrastrar y alejar justo después de girar un mando, y qué dice la línea nueva del contador.
- El parón suelto del principio, si en el móvil sigue.
- Al parar tras un zoom con un mando recién movido, ese panel se pinta entero de una vez, sin bandas.
- Los fondos 2, 3 y 4, y la foto de las matrices.

## Lo que se mueve, también de lejos (20-dic-2026, hecho)

**Norma de Carlos**: todo lo que el Synthi *enseña* —luces, agujas, cifras, el trazo del
osciloscopio, la posición de cualquier mando— se ve vivo siempre, también con el zoom al
mínimo y con la vista en marcha. De lejos los mandos no se tocan, pero lo que muestran no
puede estar parado ni ser viejo.

Antes, de lejos se veía una foto del panel que, para lo que cambia solo, se rehacía como mucho
cada 10 s; y el trazo, ni eso. Hacer fotos más a menudo no vale: cada una, aunque sea de un
trozo, cuesta decenas de ms en el móvil.

### Cómo va

**Lo que se mueve solo** (inventario: 8 agujas y 4 cifras del secuenciador en el panel 4; 8 cifras
del frecuencímetro y el tubo en el 2; 3 luces de envolventes en el 1; todo en el armario, de
frente) va en capas encima de la foto (`ui/capasVivas.js`):

- De la foto se quita (`limpiar`), y sus cambios no la ensucian (`esSuyo`).
- La aguja, la luz encendida y cada segmento encendido se fotografían **una sola vez**, sueltos, en
  una **lámina** transparente a ×2. En cada fotograma, cada capa es un trozo de esa lámina en su
  sitio; la aguja, girada en el sombreador (`uGiro`). Son unos pocos rectángulos más por fotograma.
- Lo que la aguja asoma por debajo del cristal se tapa con ese mismo trozo de la textura del panel.
- El tubo ya es un lienzo: se sube tal cual a su textura cuando avisa (`dibujado`).
- Se pide un fotograma solo si cambia algo que se ve y el panel no está ya vivo en HTML. Quieto todo,
  cero fotogramas. La aguja, desde 0,08°.
- Si la lámina no se puede hacer, se dice en la consola y las fotos vuelven a llevarlo todo.
- Sin WebGL, lo mismo en un lienzo 2D encima del armario (`ui/armarioLienzo.js`).

**Los mandos que mueve otro** (patch, MIDI, OSC) van por trozos de foto, ahora también en
perspectiva: el panel inclinado se mide y se copia un instante sin su postura (`dePlano`), y ahí no
se ve porque está en el lienzo. Antes, en perspectiva, se rehacía el panel entero.

### Comprobado

`probar_vivo.mjs` (Chromium, sin tarjeta gráfica): con todo quieto, 0 fotogramas; agujas, cifras,
luces y tubo cambian sin ninguna foto; la foto limpia con sus capas es igual que la foto con todo
dentro; una perilla, un deslizador y un pin cambiados en perspectiva cuestan un trozo cada uno y
ninguna foto entera.

Coste en el hilo principal, con el haz y las ocho agujas cambiando en todos los fotogramas: unos
8 ms por fotograma aquí, sin tarjeta gráfica; de ellos, 1 ms es subir el tubo y un cuarto de ms, todas
las órdenes de dibujo. Es lo que ya costaba un fotograma con la vista en marcha, más ese ms.

De paso salió que el osciloscopio, hasta el primer pin, no dormía: en cuanto arrancaba el audio
dibujaba sin parar unas líneas que no se mueven, y con esto habría sido un fotograma tras otro.
Ahora duerme desde que se abre (`updateOscilloscope`, `core/dormancyManager.js`). Los demás módulos
siguen despiertos hasta la primera conexión.

### Lo que queda

- Un mando que **gira sin parar** desde MIDI u OSC se ve a saltos de lejos (un trozo cada 0,4 s como
  mucho) y espera si la vista se está moviendo. Para verlo seguido habría que sacar también su pieza a
  una capa y girarla en el sombreador, como las agujas.
- Un módulo nuevo con algo que se mueva solo tiene que entrar en `capasVivas.js`.
- Sin medir en el móvil: mirarlo con `?contador=1` y una señal en el osciloscopio.

## El mando, en su capa (24-dic-2026)

En el móvil, con el panel ya vivo, agarrar un mando tardaba 520 ms en verse y soltarlo 576; con el telón
de las bandas puesto, 560 (`module_research/mueble/estudio.md`).

**Por qué.** Al agarrarla, la perilla pasaba a su propia capa de la tarjeta (`will-change`). Pero si algo que
se pinta **después** la pisa, el navegador se lleva a otra capa nueva todo lo que viene detrás, y eso es
repintar casi todo el panel. La pisaban la tapa de color de la propia perilla y la perilla de al lado, que
girada 150° ocupa un cuadrado de 61 px en vez de 45. Al soltar, otra vez todo al revés.

**Lo que se ha hecho** (`utils/capaDeMando.js`): va el mando entero, y se pinta el último de su panel, él y
el módulo que lo contiene. No se nota, porque de verdad no se pisan. Y va desde que el toque lo enciende:
cuando se agarra ya está hecho. Al apagarse deja la capa, pero no el sitio en el orden: devolverlo le
parece al navegador que se han movido todos los de detrás, y repinta el panel. Vale para las perillas, los
vernier, los deslizadores y los joysticks. No vale poner una copia del mando encima: el faldón de la perilla
es translúcido y se vería doble.

**Con el telón** se tiraban las bandas ya pintadas y se volvía a empezar. Ahora el telón se aparta: del panel
se enseña solo el trozo del mando, los demás se esconden con opacidad, que conserva lo pintado, y al apagarse
vuelve el telón y las bandas siguen donde estaban. De paso, el recorte del mando ya no cambia en cada
fotograma mientras se gira.

**Medido** con `medir_agarrar.mjs` (Chromium, densidad 3, procesador a un cuarto y una tarjeta gráfica imitada
por software, que da casi los mismos números que el móvil):

| | Antes | Ahora |
|---|---|---|
| Panel 3 vivo: azulejos al agarrar / al soltar | 10 / 5 o 6 | 0 / 0 o 1 |
| Se ve al agarrar / al soltar | 456 / 552 ms | 40 / 48 ms |
| Con el telón, se ve al agarrar | 392 a 560 ms | 32 a 40 ms |

**Los toques que caen antes de que la vista se dé por parada.** Tras un zoom desde la vista general, la hoja
del mueble y la tapa de «solo mirar» esperan a que pare. Un interruptor no se enteraba del toque; un pin, a
veces se perdía y a veces se ponía sin enseñar antes qué une. Ahora se ponen al día al levantar el dedo, y solo
si era un toque: un arrastre no lo paga.

**Se comprueba** con `probar_capa_mando.mjs` (con cada mando levantado, los demás siguen oyendo; salió que la
caja vacía de las perillas del oscilador tapaba el HI/LO de debajo), `probar_toque.mjs` y
`probar_toque_boton.mjs` (interruptor y pin, a 30, 120, 450 y 1000 ms del zoom). En un móvil de verdad:
`medir_toque_movil.mjs`.

`probar_vivo.mjs` llevaba tiempo sin poder correr; arreglado, da a rachas alguna diferencia entre el trozo y
la foto entera, igual con lo de antes. Sin mirar.

## El panel en negro al tocar un mando recién acercado (30-dic-2026)

Visto en una tableta: al tocar una perilla, el resto de su panel se ponía negro, menos un recuadro alrededor de
ella, hasta tocar fuera.

**Por qué.** Lo último que sale bajo el telón es el mueble en HTML, y luego se espera a la tarjeta y a que no haya
dedos. Si en ese hueco se encendía un mando, el telón se apartaba y el panel se recortaba al mando, como debe,
pero el mueble ya estaba puesto y tapaba el lienzo, que es quien enseña el resto. Lo negro era su fondo.

**Lo que se ha hecho.** Al apartar el telón se esconde también el mueble, y vuelve con él.

**Medido** con `probar_negro.mjs` (1280×800, densidad 2, procesador a un cuarto): qué parte del panel pasa a negro
al tocar en ese hueco.

| | Antes | Ahora |
|---|---|---|
| Chromium, en calidad, paneles 1, 3 y 4 | 100 % | 0 % |
| Chromium, en rendimiento, panel 4 | 100 % | 0 % |
| Firefox y WebKit, panel 1 | 100 % | 0 % |

En rendimiento, antes, el panel 3 no salió negro (el telón acabó antes que el toque) y el 1 no se miró; ahora, 0 % los
dos. Tampoco sale negro, ya con el arreglo, al tocar con el telón recién puesto, de 0,7 a 2,5 s del zoom, con la vista
quieta ni al volver de otra pestaña.

**No cuesta nada** (`medir_agarrar.mjs`, panel 3, tres vueltas alternas con `TELON=1` y `TELON=piezas`, y dos con
el panel ya vivo): 16,7 ms de mediana entre fotogramas al girar, antes y ahora, y los mismos azulejos: 8 al
encenderlo, 0 al agarrarlo, 21 al girarlo, 1 al soltarlo. La mediana es la de la pantalla: dice que no se pierden
fotogramas, no cuánto sobra. Sin medir en un móvil ni en una tableta.
