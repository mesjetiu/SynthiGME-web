> Estado general y orden de prioridades: ver `AUDITORIA-2026-09.md` (21-sep-2026).
>
> Qué le falta al **instrumento** para estar completo (módulos ausentes, huecos
> de las matrices, fidelidad contra los manuales): `QUE-FALTA.md`.

## Fallos encontrados haciendo la sala (20-dic-2026)

Eran anteriores a la sala.

- [x] **Deshacer varias veces seguidas no avanzaba.** El historial volvía a
  apuntar antes de que acabara de aplicarse la foto, que espera al audio, y los
  mandos que se movían contaban como gestos nuevos (de 3 a 5 por deshacer). Ahora
  espera, y si se pulsa deprisa se aplica solo la última. Comprobado en Chromium.
- [x] **Cargar un patch o deshacer un cambio de solo HI/LO no cambiaba la
  frecuencia que suena.** `SGME_Oscillator.deserialize` usa ya `ponerRango`.
- [x] **Quitar un pin antes de que acabara de conectarse podía dejarlo sonando.**
  En `largeMatrix.js`, lo que se le hace a un pin a medio conectar va en turno.
- [x] **Las llaves del secuenciador volvían de un patch a −5** si se habían guardado
  en 0, y lo girado en el panel 4 antes de arrancar el audio no contaba.
- [x] **El banco de octavas no se guardaba en los patches**, ni se deshacía ni se
  reiniciaba.
- [x] **Un patch no encendía ni apagaba de verdad los canales de salida**: cambiaba
  el dibujo, no el sonido.
- [x] **Mover por MIDI un solo eje del joystick descolocaba el otro.**
- [x] **Una nota tocada justo después de llegar otra por OSC se perdía.**
- [x] **El secuenciador no grababa voltajes ni atendía Reset, Forward, Reverse y
  Stop por la matriz.** En el navegador solo le llegaba la entrada de reloj.
- [x] **El gate del teclado se quedaba abierto** si se soltaban todas las teclas en el
  corte entre dos notas, en modo retrigger.
- [ ] **Un pin que no se puede conectar se queda dibujado.** `onToggle` es
  asíncrono y la matriz compara con `false` la promesa, no su resultado. No se ha
  cambiado: también quitaría los pines de módulos que aún no existen, que hoy se
  pueden poner y se guardan en los patches.
- [ ] **Si falla la descarga de un módulo de audio al abrir, medio Synthi se queda
  mudo sin decirlo.** Visto una vez de ocho, en la primera visita de un navegador
  nuevo: «Unable to load a worklet's module» y, detrás, envolventes y secuenciador
  sin nodos. No se ha vuelto a reproducir; falta reintentar o avisar. Una pista:
  en la primera visita el service worker toma el mando y recarga la página en
  torno al primer segundo, y esa recarga corta las descargas en marcha (visto con
  la fuente y la hoja de estilos, 3 de 3).

## Fallos encontrados haciendo el menú de escritorio (20-dic-2026)

Eran anteriores al menú.

- [ ] **Ajustes → Atajos enseña `settings.shortcuts.undo` y `settings.shortcuts.redo`**
  en vez de «Deshacer» y «Rehacer»: faltan las dos claves en `translations.yaml`, en
  todos los idiomas. Sirven los textos de `menu.edit.undo` y `menu.edit.redo`.
- [ ] **«Ventanas (recomendado)»** en Ajustes → Modo de trabajo, cuando el que viene
  puesto es el modo zoom (`settings.display.modoTrabajo.pip`).
- [ ] **El AppImage no abre con doble clic en Ubuntu 23.10 o posterior**: el sistema ya no
  deja a los programas crear su propio «sandbox» y Chromium se niega a arrancar sin él
  («The SUID sandbox helper binary was found, but is not configured correctly»). Abre con
  `--no-sandbox`. Le pasa a cualquier AppImage de Electron; lo arregla un `.deb`, que
  puede instalar su perfil de AppArmor. Visto en Ubuntu 24.04.
- [ ] **El instalador de Windows (`Setup`) no pasa con el «Control inteligente de
  aplicaciones» activado** (Windows 11, instalaciones limpias): «Una directiva de
  Control de aplicaciones bloqueó este archivo» (CodeIntegrity 3033 y 3077), sin botón
  para seguir. Es porque no va firmado. El portátil abrió en esa misma máquina, pero no
  hay que contar con ello: el sistema decide fichero a fichero. Lo arregla firmar los
  ejecutables. Visto lanzándolo desde una consola, sin doble clic.
- [ ] **El cortafuegos de Windows pregunta al encender OSC** la primera vez. Sin permiso no
  hay OSC con otros aparatos, pero la sala funciona igual (no usa ese puerto).
- [ ] `_createLatencyModeSubsection` y lo que cuelga de ella en `settingsModal.js` ya no
  lo llama nadie: la latencia está en la pestaña Audio (`audioSettingsModal.js`).

## Instalada en Android, el gesto «atrás» la cierra (20-dic-2026)

- [ ] Al dar «atrás» se cierra, y con ello sale de la sala. **Confirmado** en el
  móvil: la actividad se termina a sí misma (`wm_finish_activity …
  WebappActivity, finish-activity`); no la mata el sistema.
  - En la web: una entrada en el historial que recoja el «atrás» evitaría el
    cierre, pero una página no puede minimizarse sola.
  - **Con el envoltorio de Capacitor, arreglado y medido** (`capacitor/LEEME.md`):
    minimiza, y sigue sonando y en la sala. Sin decidir si se queda.

## En Android, ruido al abrir y al cambiar de aplicación (20-dic-2026)

- [ ] Se oye ruido varios segundos. Coincide con que **el reloj del audio corre de 4 a
  5 veces más deprisa**, tras una ráfaga de cortes (underruns): de 7 a 19 s en el APK
  (cuatro medidas) y 30 s en Chrome (una), con la latencia de serie; luego se queda en 1. En 3 minutos cambiando de aplicación, el audio avanzó entre un 10 y un 37 %
  de más. Todo lo que cuenta tiempo de audio corre con él, también el secuenciador.
  - No es de Capacitor: pasa igual en Chrome, en el mismo móvil.
  - Elegir más latencia no lo arregla: con 0,1 s y con 0,2 s vuelve a salir. El
    navegador dice 5,3 ms de `baseLatency` con todas: parece que no hace caso.
  - Sin averiguar la causa. Para empezar: `capacitor/pruebas/movil.mjs reloj`, y si
    pasa en una página con un solo oscilador, sin el Synthi.

## Tablet (Chrome, web publicada): lo que vio Carlos el 13-dic-2026

#### ✅ Arreglado (13-dic-2026)

- [x] **Las matrices casi no responden al toque.** Reproducido con
  `design/tablet/probar_matriz_tactil.mjs` (Chromium con táctil emulado, dedo
  de radio 25 px, patch de 60 pines, PiP del panel 5 y 6). Causa: el ajuste
  de toque de Chrome lleva el dedo (pointerdown, touch*, click) al botón más
  cercano bajo él, y desde la matriz ligera (d38c4c1b) los únicos botones son
  los pines puestos: el toque daba en un vecino conectado, enseñaba su tooltip
  y el segundo toque lo desconectaba. Las coordenadas sí son las del dedo:
  ahora, al tacto, `largeMatrix.js` decide el pin por ellas, con la celda
  entera (`esToque`, `_puntoEnCapa`). Medido: de 20 pines, 15 conectan al
  segundo toque y ninguno equivocado (la matriz de antes de d38c4c1b, 13).
  Tests en `tests/ui/largeMatrixLigera.test.js`.
- [x] **Se queda fija en pantalla una etiqueta verde «1.1x».** Reproducido con
  `design/tablet/probar_indicador_perilla.mjs` (6 de 6 arrastres). Causa,
  otra que la sospechada: la etiqueta se pinta en el `requestAnimationFrame`
  del pointermove; al tacto el último pointermove y el pointerup llegan en el
  mismo fotograma, `end` la apagaba y el fotograma pendiente la volvía a
  encender. Ahora solo se pinta durante el arrastre, que termina también con
  `lostpointercapture` y con el pointerup fuera de la perilla (escucha en el
  document mientras dura), y se apaga si la perilla sale del documento. Tests
  en `tests/ui/knob.test.js`.

#### ✅ Y el tercero: offsetX mal en Android con la PiP ampliada (13-dic-2026)

En la tablet de Carlos (Samsung Internet como app y Chrome) ningún toque hacía
nada, ni el tooltip. Visto en su Chrome por el depurador remoto (adb por
Tailscale, `tablet forward tcp:9333 localabstract:chrome_devtools_remote` y
`chromium.connectOverCDP`): los toques llegaban a `.matrix-pines`, pero su
offsetX salía ~3 veces mayor que el punto real y caía fuera de la matriz.
`_puntoEnCapa` usa ahora siempre clientX con la caja de la capa. Comprobado
por Carlos: los pines responden.

#### ✅ Parpadeo del panel al primer toque de un pin (13-dic-2026)

Carlos: el primer toque a un pin (el que enseña el tooltip) hacía parpadear el
panel entero; el segundo, no. Medido en su tablet con
`design/tablet/medir_parpadeo.mjs` (graba la pantalla por adb, toca un pin y
cuenta los fotogramas que se oscurecen; las variantes se inyectan por el
depurador remoto): un fotograma negro en toda la PiP, 4 de 4 toques. Quitando
el tooltip, igual; quitando la animación `pin-tooltip-pulse`, 0 de 4. La causa
es animar el `scale` del pin: el destello de conexión (`pin-glow-flash`), que
también lo animaba, parpadeaba igual (4 de 4; solo con la escala, 3 de 4).
Separar escala y sombra en dos animaciones arreglaba el toque pero no el
destello (4 de 8). Ahora las dos animaciones del pin son solo de sombra: el pin
ya no crece al pulsar ni al destellar, solo brilla. Medido con ese CSS:
0 de 8 toques y 0 de 8 destellos. Tests en `tests/ui/glowManager.test.js`.

#### Por decidir

- [ ] **Dos toques por pin al tacto.** Es el diseño (7ae855fc): el primero
  enseña el tooltip y el segundo, en la misma celda, conecta. Con la PiP del
  panel 5 a su tamaño, la celda mide unos 8 px en pantalla y en la vista plana
  3 px: un segundo toque que se desvía 2 px cae en la celda de al lado y
  vuelve a enseñar un tooltip (5 de 20 en la medida). Ver también «Pines:
  tooltip molesta» más abajo: un ajuste de un solo toque lo resolvería.

---

## Matrices: cabeceras siempre visibles (idea de Carlos, 13-dic-2026)

> ✅ **Hecho el 13-dic-2026** (`ui/cabecerasMatriz.js`): franjas fijas en los dos
> modos, menú contextual y botón en la esquina, luz de fila y columna (también
> sin el modo). Qué hace, cómo, lo medido y lo que queda (la vista general en
> perspectiva, ya resuelta; probarlo en la tablet). Carlos lo probó en su PC
> el mismo día: «funciona perfectamente»:
> `design/cabeceras-matrices/ESTUDIO.md`.

- [x] **Un modo «cabeceras fijas» para las matrices 5 y 6**, en el modo PiP y en
  el de zoom. Con miles de pines cuesta seguir a qué fila y columna corresponde
  cada uno. Al ampliar o desplazar, cuando la matriz se va de la pantalla por
  arriba o por la izquierda, los rótulos de las columnas (arriba) y de las filas
  (izquierda) se quedan pegados al borde visible, siempre dentro de la matriz,
  como las cabeceras fijas de una hoja de cálculo. Activable aparte.
  - **Viable y barato** (estimado: una sesión). Los rótulos van dibujados en el
    fondo vectorial (`src/assets/panels/panel5_bg.svg` y `panel6_bg.svg`, a
    trazos, sin `<text>`). Bastan dos o tres `<img>` más por matriz con ese
    mismo SVG recortado: la franja de arriba, la de la izquierda y la esquina.
    Se colocan solo con `transform` a
    `max(su sitio, borde visible)`, que se recalcula al mover la vista. No hay
    que tocar los pines. Al ser imágenes vectoriales, se ven nítidas a cualquier
    escala.
  - Dónde engancharlo: en el `render()` de `navigation/viewportNavigation.js`
    (modo zoom) y en el pan/zoom de la PiP de `ui/pipManager.js`
    (`updatePipScale` y el desplazamiento). Los límites de las franjas, medidos
    sobre el SVG, desde el marco de la matriz (`ui.box` del blueprint).
  - **Decidido por Carlos (13-dic-2026), tras probar el modo zoom en la tablet
    («va bastante bien»):**
    - Las franjas **tapan los pines** que quedan debajo y no dejan tocarlos: es
      el precio del modo.
    - Se **activa y desactiva** desde el **menú contextual de las matrices** y,
      si encaja, con un **botón visible**. Más adelante habrá que ordenar qué
      controles se ven fuera y cuáles no.
    - **Iluminar en las franjas la fila y la columna** del pin bajo el dedo o el
      puntero. Es algo que Carlos quería hacer desde hace tiempo.
    - Se hace en una conversación aparte, abierta el 13-dic-2026.

---

## Octave Filter Bank (placa PC-22, D100-22C1)

#### ✅ COMPLETADO

- [x] **Octave Filter Bank completo**
  - 8 filtros paso-banda BiquadFilterNode nativos en paralelo (sin worklet)
  - Frecuencias centrales: 63, 125, 250, 500, 1000, 2000, 4000, 8000 Hz
  - 12 dB/oct (2.º orden), Q = √2, ganancia de compensación +10 dB
  - Potenciómetros 10K logarítmicos (base 100), rango 0-10, valor inicial 10
  - Bypass automático por banda (dial ≥ 9.98 → inputGain directo, sin filtro activo)
  - Entrada audio Panel 5 col 23, salida fila 109. Sin CV
  - Dormancy automática (silencia sumNode), setting global FILTER_BYPASS_ENABLED compartido
  - Tooltips con frecuencia central y nivel en dB (patrón factory getOFBBandTooltipInfo)
  - 58 tests unitarios

---

## Output Channels - VCA CEM 3330 (versión Cuenca 1982)

#### ✅ COMPLETADO

- [x] **Filtros de Output Channel**
  - Hardware: control pasivo 1er orden (6 dB/oct) con potenciómetro lineal 10kΩ
  - Dial -5 a +5: LP ↔ Flat ↔ HP; re-entry se toma antes del filtro
  - Implementado como AudioWorklet con filtro RC pasivo (plano D100-08 C1)
  - Bypass automático cuando |valor| < 0.02

## Pitch to Voltage Converter (placa PC-25)

#### ✅ COMPLETADO

- [x] **PVC completo**
  - Detección de frecuencia por cruce por cero de medio ciclo
  - Conversión logarítmica 1V/Oct (ref A4=440Hz)
  - Track & Hold: mantiene último voltaje cuando señal cae bajo umbral
  - Knob Range vernier con curva piecewise de 3 segmentos
  - Entrada audio Panel 5 col 50, salida CV Panel 6 fila 121
  - Keepalive GainNode, lazy start, dormancy automática
  - Sincronización OSC (/pvc/range), 95 tests

#### ⏳ PENDIENTES

## Joystick Module

#### ✅ COMPLETADO

- [x] **Joystick Module completo (Left y Right)**
  - Señal DC bipolar ±8V (ConstantSourceNode + GainNode, sin worklet)
  - Knobs Range X/Y independientes (pot 10K LIN, dial 0-10)
  - Integración en Panel 6 (filas 117-120)
  - Dormancy automática (ningún eje conectado → silencio)
  - Serialización/deserialización de posición y rangos
  - Config en joystick.config.js, 37 tests unitarios

## Oscilador/matriz:

- Implementar, testar y bien documentar todas las distorsiones y limites por voltajes, impedancias, etc. Servirá de base de la arquitectura global del synthi y de próximos módulos.

- Oscilador: Condiciones de entrar en dormant independientes para cada forma de onda.

### Intermodulación entre osciladores (futuro)

Según el Manual Técnico Datanomics 1982, al combinar múltiples formas de onda del 
mismo oscilador (por ejemplo, seno + sierra), se produce un efecto de intermodulación
debido a la saturación en los amplificadores de suma (I/C 6 e I/C 7).

**Comportamiento esperado:**
- La suma de formas de onda no es perfectamente lineal
- Aparecen componentes armónicos adicionales (distorsión por intermodulación)
- El efecto es más pronunciado cuando la suma se acerca a los raíles (±12V)

**Implementación propuesta:**
- Aplicar saturación (tanh o similar) DESPUÉS de sumar las formas de onda
- Usar los parámetros de `hybridClipping` de audioMatrix.config.js
- Calibrar contra el hardware real si es posible

**Prioridad:** Baja - el efecto es sutil y solo audible con amplitudes altas.
**Dependencias:** Requiere que `hybridClipping` esté integrado en el grafo de audio.


## UI:

### Auditoría de rendimiento UI (marzo 2026)

- [x] Añadir instrumentación runtime (`window.__synthPerf`) para medir DOM/SVG/FPS/long tasks
- [x] Añadir script reproducible `npm run perf:ui` con Chromium + CDP + informe JSON
- [x] Obtener primera línea base en Linux (viewport principal + PiP)
- [ ] Medir variantes A/B de PiP para reducir `layout` durante zoom
- [ ] Medir impacto real de sombras/glows y desactivación visual agresiva
- [ ] Medir variante con fondos raster/canvas también en desktop
- [ ] Valorar transición de zoom global continuo a navegación centrada en paneles/PiP
- [x] Añadir batería equivalente para Firefox/Linux y comparar contra Chromium: `npm run perf:ui -- ambos --comprobar`, con un mínimo por navegador (`scripts/perf/minimos.mjs`; plan «Firefox fluido», 12-dic-2026)

### Auditoría de eficiencia zoom/pan/dibujado (julio 2026) — documentado, sin acción por ahora

Revisión de código y del historial de fixes de zoom/PiP/nitidez. Contexto: las buenas
prácticas ya están aplicadas (gestos coalescidos a 1 rAF, transform-only, `contain`
afinado, snap a píxel de dispositivo, histéresis low-zoom, `isInputPending()` en el
commit del sharp mode, zoom residual, will-change dinámico en modo performance).
El techo es estructural: ~45k nodos DOM / ~26k SVG / 8.442 pines → 33 FPS idle en la
línea base propia. Hallazgos, de más barato a más ambicioso:

1. **Canvas de fondo dibuja en vacío (fix trivial).** `CANVAS_BG_SVG_BY_PANEL` está
   vacío (todo comentado; los paneles usan JPG por CSS), pero `renderCanvasBgViewport()`
   se ejecuta en cada frame de pan/zoom cuando `shouldUseCanvasBg()` es true (táctil y
   modo performance): crea la capa, dimensiona un canvas a 2× CSS px y hace `fillRect`
   negro completo (~8 MP/frame en 1080p) sin dibujar nada, más la VRAM del canvas
   permanente. Guard al inicio: si no hay URLs configuradas → return true sin tocar
   el canvas ni crear la capa. (`canvasBackground.js:19-26,146-213`)

2. **`refreshMetrics()` incondicional por frame en los bucles de zoom.**
   `stepViewportWheelZoom` (viewportNavigation.js ~1087) y `stepViewportKeyboardZoom`
   (~1060) hacen `metricsDirty = true; refreshMetrics()` en cada rAF, y el pinch marca
   `metricsDirty` en cada pointermove. Durante zoom por transform ni el contenido ni el
   outer cambian de tamaño: basta refrescar al inicio del gesto. `refreshMetrics()` hace
   `getBoundingClientRect` + recorrido de paneles leyendo `offsetLeft/offsetWidth`; con
   layout limpio es barato, pero si algo ensucia estilos a mitad de gesto se convierte
   en reflow forzado por frame.

3. **`dismissViewportTransientUi()` dispara evento global cada frame de gesto**
   (throttle 16 ms = 1/frame). Mejor: flag global "navegando" que tooltipManager
   consulte para no mostrar tooltips durante el gesto + un único dismiss al inicio.
   Ataca de raíz el problema (tooltips reapareciendo al pasar contenido bajo el puntero)
   y elimina trabajo por frame.

4. **Experimento clave: ¿es necesario el sharp mode?** Toda la maquinaria de
   rasterización adaptativa (CSS `zoom` + commit diferido + zoom residual) existe porque
   Chrome escala texturas ya rasterizadas → borroso. Pero la causa probable de que Chrome
   NO re-rasterice solo es el `will-change: transform` PERMANENTE de `#viewportInner`
   en modo calidad (main.css ~2067): fija la escala de raster de la capa. Chromium
   moderno re-rasteriza capas compuestas a la escala final al terminar el gesto si la
   capa no está fijada. Experimento: en modo calidad, quitar `will-change` al quedar
   idle (patrón `promoteWillChange`/`demoteWillChange` que ya usa el modo performance)
   y medir con `npm run perf:ui` si la re-raster natural da la misma nitidez. Si
   funciona, el sharp mode entero es prescindible; y CSS `zoom` invalida layout de los
   45k nodos, mientras el re-raster del compositor no toca layout.

5. **Culling manual de paneles fuera de pantalla a zoom alto.** Con foco en un panel,
   los otros 6 siguen pintándose. `content-visibility: auto` descartado (implica
   `contain: paint` → blur del SVG inline en Android, ya documentado). Alternativa:
   el código de navegación ya conoce scale/offsets y geometrías → calcular en JS qué
   paneles quedan completamente fuera del viewport (con margen) y ponerles
   `visibility: hidden` al terminar el gesto, restaurando antes de que entren en vista.
   Salta el paint sin tocar layout ni provocar el blur de contain:paint. A zoom de
   panel puede sacar del paint ~85% de la escena.

6. **Matrices de pines = el siguiente "knobs rasterizados".** Los 8.442 pines-botón son
   el bloque DOM restante más grande. Mismo patrón que knobs→PNG (~17k nodos eliminados):
   fondo pre-rasterizado por matriz (agujeros vacíos), DOM solo para pines colocados,
   hit-testing por coordenadas para hover/click/context-menu. El proyecto más caro,
   pero el único que ataca el techo de 33 FPS idle.

7. **PiP zoom (13,6 FPS, peor punto medido).** Antes de rediseñar, confirmar con
   `?perf=1` si durante rueda sobre PiP se escribe algo más que `transform` por frame
   (p. ej. `scrollLeft/scrollTop`, que fuerzan layout). Enlaza con la variante A/B ya
   pendiente arriba.

Prioridad sugerida: 1-3 son una tarde y sin riesgo; 4 es medición que puede permitir
BORRAR complejidad (hacerlo antes que optimizar más); 5-6 mueven el techo estructural,
en línea con ARCHITECTURE.md §3.1.3.

- ~~Crear menú contextual de cada mando, de cada módulo... para reiniciar, para poner un valor concreto...~~ ✅ Implementado (`contextMenuManager.js`)

## Sistema Dormancy:

- Detallar condiciones particulares más concretas para cada módulo para entrar y salir del estado "dormant". Hasta ahora solo se mira la matriz de conexiones.

## Pines de Matriz:

### Optimización pendiente: Bypass de filtro RC para pines de alta frecuencia

Los pines con frecuencia de corte muy superior a Nyquist (RED ~589kHz, BLUE ~159kHz, 
YELLOW ~72kHz) crean BiquadFilters efectivamente transparentes que consumen CPU 
innecesariamente.

**Optimización propuesta:**
- Detectar si `PIN_CUTOFF_FREQUENCIES[pinType] > sampleRate / 2` (Nyquist)
- Para esos pines, omitir creación del BiquadFilter y conectar directo: `source → gain → dest`
- La tasa de muestreo puede variar según AudioContext (44.1kHz, 48kHz, 96kHz...)
- Considerar `audioContext.sampleRate` en runtime para el umbral

**Archivos a modificar:**
- `src/assets/js/utils/voltageConstants.js`: añadir `shouldBypassFilter(pinType, sampleRate)`
- `src/assets/js/app.js`: condicional en `_handlePanel5AudioToggle()` y `_handlePanel6ControlToggle()`

**Impacto estimado:** ~0.1% CPU por conexión innecesaria. Con 50+ conexiones activas 
podría ser significativo en dispositivos móviles.

### Futuros (Experimentales - ver manual Belgrado p.2)
- Pines con diodos: comportamiento no lineal (rectificación)
- Pines con capacitores: filtrado pasa-altos/pasa-bajos en conexiones

## Otros:

- Asegurarse de que los patchs están guardando todo (panel 2, 3, 5, 6 y 7, que son los operativos ahora).

- Patches: poder sobrescribir un patch

- Hay 2 entradas de micro tras input amplifiers 

## Traducciones:


## Problemas:

> Auditoría 2026-07-18: se revisó cada entrada contra el historial de commits y se
> verificó con la suite de audio Playwright. Desde el 21-sep-2026 pasa entera (218/218,
> ver sección "Tests de audio" más abajo).

### Abiertos (verificado en código, sin fix en el historial)

- No se conceden permisos de micro en Chrome android (móvil). Sin commits relacionados.

- En móvil no importa patches (en desktop sí, probado) - testear antes. Sin commits relacionados.

- Pines: tooltip molesta. Dar la posibilidad de un solo click en ajustes.
  Parcialmente mejorado (54fbb543: ya no desaparece con el ratón encima; 565664ab:
  estilo unificado), pero el ajuste de "solo con click" sigue sin existir en settingsModal.

### Resueltos

- ~~Al reiniciar patch, permanece el dibujo en el osciloscopio.~~ Resuelto el
  21-sep-2026. La causa no era el canvas: al reiniciar, panelRouting avisaba
  «sin señal» y en el mismo tick `flushPendingUpdate()` dormía el osciloscopio,
  pero un `scopeData` ya en vuelo con la señal de antes llegaba después, pisaba
  el frame vacío y se quedaba porque el worklet dormido no mandaba otro. Ahora
  `OscilloscopeModule` avisa «sin señal» al dormirse y descarta los frames que
  lleguen dormido (`tests/modules/oscilloscope.test.js`, «frames en vuelo»).
  Pendiente de ver en navegador.

- ~~Los menús contextuales de los pines son tan largos que en móvil no se ven
  enteros.~~ Resuelto el 21-sep-2026. `.pip-context-menu` no tenía `max-height`
  ni `overflow-y`, y además `contextMenuManager`, al no caber abajo, lo abría
  hacia arriba con `top` negativo si el menú era más alto que la pantalla.
  Ahora cabe con 8px de margen y hace scroll; el desplegable de paneles
  flotantes de la barra (`.pip-menu`) también. Pendiente de ver en móvil.

### Probablemente resueltos (verificar de uso antes de cerrar)

- ~~Incongruencia en estado inicial en reiniciar (0) y inicio de app en freq (5).~~
  Casi seguro resuelto por el refactor R7 (62cd8e73, 18-mar): `resetModule`/`resetToDefaults`
  ahora leen los `initial` de los configs como fuente única de verdad
  (oscillator.config.js → `frequency.initial: 5`). Verificar en UI y cerrar.

- Asimetría DC en señales grabadas (corridas hacia el negativo, distorsión al subir volumen).
  Se añadió un DC blocker AudioWorklet de 1er orden en los Output Channels
  (5be9c8c8 → c636d058, 18-feb), en la ruta de altavoces: muteNode → dcBlocker → salida.
  DUDA IMPORTANTE: la grabación de canales individuales toma la señal en `muteNode`
  (engine.js `getRecordingNodes()`), es decir ANTES del DC blocker → las grabaciones
  individuales podrían seguir mostrando el offset. Los stereo buses sí cuelgan de
  `dcBlockerOut` (post-blocker). Pendiente: grabar y medir, y decidir si la toma de
  grabación individual debe moverse post-blocker (ojo: la re-entry debe seguir
  conservando DC para CV, eso es intencional).

## Tests de audio

**Estado (21-sep-2026): 218/218 pasan.** El fix fue la opción 1 de las propuestas en
julio: el worklet del oscilador inicializa todos los `_smoothed*` desde el primer
sample de cada AudioParam en su primer `process()` (lazy init). Sin transitorio para
ningún consumidor y sin perder el anti-zipper. Cubierto por
`tests/worklets/oscillatorFreqSmoothing.test.js` («Lazy init en el primer process()»).

Historia del diagnóstico (auditoría 2026-07-18): 202/218; los 16 fallos los causaba el
suavizado anti-zipper one-pole (5 Hz, τ≈32ms) añadido el 16-mar (6af6466f, 8fed4f25),
que arrancaba desde defaults fijos (440 Hz, symmetry 0.5…) y contaminaba los primeros
~150 ms de cada medida en el harness, que no pasa `processorOptions`.

Nota: `detune` NO está suavizado (correcto: la FM por matriz vía detune no se filtra).

## Documentación 

- Añadir a README.md referencia a Fuzzy Gab, quien apoya este proyecto y lo difunde.

- Revisar todo el documento ARCHITECTURE.md: errores, omisiones, desactualizaciones... Ha de servir de base a un eventual estudio escrito.

## Objetivo v0.7.0

- [x] Colocar todos los módulos aunque no estén funcionando.
- [ ] OSC: probar entre dispositivos y perfeccionarlo.
- [ ] Revisar input amplifier levels según manuales técnicos.

## Objetivo v0.8.0 (optimización y publicación tester)

- Release con versión en web, PWA, electro (Linux y Windows)
- Corregir errores varios en todas las plataformas.
- Créditos de fotos de paneles (si se mantienen)
- ~~Hacer los SVGs de paneles.~~ ✅ Panel 3 SVG hecho.

## Después...

- Parámetros no modificables por VC pasarlos a control rate.
- los filtros muestran aliasing cuando pongo una señal estrecha, sinusoidal por el Q alto. Parece que sus armónicos pronto se reflejan creando el efecto clarísimo de aliasing... podemos filtrarlo o hacer algo para evitarlo?
  (Posiblemente mitigado por 92588b72, 10-mar: 2x oversampling LP + HP, incluido en v0.8.0. Verificar de oído antes de cerrar.)


- crear sistema de capas en pip.
