# Caza de fallos, diciembre de 2026: el estado y lo que mueve los mandos

Área: patches (guardar, cargar, deshacer, reiniciar), matrices y sus rutas, MIDI,
OSC y la sala. Cada fallo lleva un test que fallaba antes del arreglo.

## Arreglado

### El color del pin no cambiaba cuánto pasa por él
- **Qué pasaba.** Todos los pines sonaban como el blanco (×1), fueran del color que
  fueran: ni el rojo amplificaba ×37 ni el morado atenuaba a ×0,1. En el
  osciloscopio, cuya entrada divide por la carga de los pines, el trazo de un pin
  rojo salía 37 veces más pequeño de lo debido.
- **Causa.** Al sacar el ruteo de `app.js` (R7, marzo de 2026), los delegadores
  `_getPanel5PinGain` y `_getPanel6PinGain` dejaron de pasar el destino y el color.
- **Arreglo.** Pasarlos. Y el color por defecto de la matriz de control, que en un
  sitio seguía siendo el verde (×1,47), pasa a gris como en el menú y en
  `ARCHITECTURE.md`: solo lo usan los patches antiguos sin color apuntado, que con
  el verde se habrían desafinado al volver a contar el color.
- **Ojo:** los patches con pines de color suenan ahora distinto (como dice el menú).
- Test: `tests/pinesDeColor.test.js`.

### Pines: conexiones que se quedaban colgando, repetidas o mudas
Todo en `panelRouting.js`; test: `tests/conexionesDePines.test.js`.
- **Quitar un pin no lo soltaba de su fuente**: quedaba un filtro colgado por cada
  pin quitado, y cargar un patch o deshacer quita y repone todos.
- **Un pin repetido** (en un patch) dejaba la primera conexión sonando sin pin que la
  quitara.
- **Cambiar de color un pin de PWM** perdía la escala del ancho de pulso y lo dejaba
  modulando el doble.
- **Un pin puesto antes de que se descarguen los worklets** se quedaba dibujado y
  mudo. Ahora espera por ellos.
- **Con el DSP apagado** (el Synthi como mando OSC de otros equipos) poner un pin o
  cambiarle el color no se mandaba; quitarlo, sí.
- **Un oscilador creado con la simetría del seno a 0 nacía con 0,5** (`0 || 0.5`):
  al recuperar una sesión sonaba distinto de lo que marcaba el mando.
  Test: `tests/panelRouting.test.js`.

### Patches: importar fallaba en silencio
- El archivo exportado llevaba el **id de la base de datos**: donde ese id ya
  existía (casi siempre, son 1, 2, 3…) se rechazaba y la pantalla no decía nada.
- **En el móvil** el selector no dejaba elegir un `.json` que el sistema tuviera por
  texto o por binario. Probado en un navegador de escritorio, no en un teléfono.
- Lo que no es un patch se rechaza con aviso; el autoguardado solo se borra cuando
  el patch está guardado de verdad.
- Test: `tests/state/importarPatches.test.js`.

### Reiniciar un módulo o un panel no hacía nada en medio Synthi
- Envolventes, anillos, reverberación, eco y voltímetros: el menú da el id del marco
  y se buscaba por el del módulo, o faltaba su caso. Reiniciar el panel 1 solo
  reiniciaba los filtros. Test: `tests/moduleManager.test.js`.
- Reiniciar ahora se puede deshacer y entra en el autoguardado.

### Restaurar la sesión y patches antiguos
- Tras restaurar la última sesión, **el primer deshacer volvía al Synthi de fábrica**.
- Un patch anterior a un módulo lo dejaba como lo tuviera el patch de antes; lo que
  falta se pone de fábrica.
- Si un módulo fallaba al aplicar un patch, se acababa el autoguardado.
- Deshacer y rehacer cuentan como cambios para el autoguardado.
- Test: `tests/stateSerializer.test.js`.

### Deshacer un mando cortaba el sonido
Se quitaban y reponían todos los pines aunque ninguno cambiara. Ahora solo los que
cambian. Un color de pin desconocido ya no rompe la carga.
Test: `tests/ui/largeMatrixLigera.test.js`.

### OSC
- **Se perdía casi todo lo que llegaba en ráfaga**: cada módulo descartaba los
  mensajes durante 10 ms tras recibir uno. Test: `tests/osc/oscEntrada.test.js`.
- Volver a un valor ya enviado no se mandaba si entretanto había llegado otro.
- Teclados, rangos del joystick, llaves del secuenciador y conversor de altura no
  movían el mando de la pantalla (el conversor, ni el sonido).
- Lo que no es un número se descarta; lo que se pasa se queda en el tope. Una nota
  con velocidad 0 suelta la tecla.
- **Un pin puesto por OSC no se podía quitar** con el audio apagado, y las filas a
  partir de la 97 caían tres más arriba. Test: `tests/osc/oscMatrixEntrada.test.js`.
- El servidor de escritorio **no entendía los bundles** (los de SuperCollider), y un
  argumento doble, largo o booleano corría los siguientes; un NaN salía a la red.
  Test: `tests/osc/oscServer.test.js`.

### Reiniciar un mando y MIDI Learn no hacían nada en muchas perillas
- **Reiniciar**: ruido, voltaje aleatorio, frecuencímetro, envíos y retornos,
  envelope followers y slew limiters.
- **MIDI Learn**: esos cuatro últimos, el secuenciador, las columnas de teclado, el
  conversor de altura y el encendido de los canales de salida.
- Las perillas del panel 1, los amplificadores de entrada, el banco de octavas y el
  conversor ni siquiera tenían entrada en el menú.
- Comprobado en el navegador, mando a mando, con un aparato MIDI simulado.
- Tests: `tests/midi/midiLearn.test.js`, `tests/utils/perillas.test.js`,
  `tests/ui/inputAmplifierUI.test.js`.

### La sala, en un concierto (30-dic-2026)
Leído `sala/` entero, lo que tocaba del secuenciador y las manos (`core/pulsados.js`).
- `tests/sala/salaAlAzar.test.js`: tres aparatos y uno que entra tarde giran, pinchan,
  tocan, deshacen y abren sonidos por una red que retrasa, desordena, pierde y corta; uno
  se cae sin avisar y recarga, y el máster se va. Al callarse, pantalla, audio, notas y máster
  coinciden. **Cien semillas, ningún fallo** (en la batería van 6; `SEMILLAS=100` para más).
  Roto adrede en tres sitios, avisa: el desempate, soltar al que calla y el mando cogido.
- **Un sonido que abría otro aparato se deslizaba** en los demás: los cambios no decían si los
  movía una mano. Ahora sí, y van al momento. Test: `tests/sala/enlaceSynthi.test.js`.
- **Mensajes rotos de un aparato ajeno**: una versión en el tope del contador dejaba a todos sin
  poder tocar; un documento vacío quitaba los pines; un nombre que no es texto lanzaba un error;
  25.000 claves de más cerraban el paso a los pines nuevos. Test: `tests/sala/sesion.test.js`.
- Los nombres de los demás se escriben con `textContent`: nada entra como código en la página.
- Sin arreglar, por raro: un aparato que mienta haciéndose pasar por el máster con una
  numeración enorme deja parado el secuenciador de los demás hasta que otro coja el máster.
- Fuera de esta prueba: el secuenciador en marcha (tiene la suya, `secuenciadorSala.test.js`), y el
  oído: cómo suena el cambio en un aparato mientras otro abre un sonido.

## Comprobado y bien

- Ida y vuelta de un patch con todo cambiado: no se pierde nada, en ningún panel.
- «Reiniciar todo» devuelve los valores de fábrica.
- Sobrescribir un patch ya existía, entero.
- El osciloscopio existe antes de restaurar la sesión: sus pines no quedan mudos.

## Visto y no tocado

- **Un pin que no se puede conectar se queda dibujado**: sigue como estaba. Quitarlo
  borraría también los de módulos que aún no existen, que se guardan en los patches.
- **Interruptores sin menú** (HI/LO de los osciladores, voltímetros, retrigger de los
  teclados, botones del secuenciador): no se reinician uno a uno ni se asignan por
  MIDI. Nunca se pudo; sería una función nueva.
- **Cada mensaje OSC o MIDI que mueve un mando entra en el historial de deshacer**:
  una rampa larga lo llena. Falta decidir si lo que llega de fuera se deshace.
- ~~Reiniciar el secuenciador pone el visor a 0000 sin tocar el contador~~: corregido al
  comprobarlo entero (`module_research/sequencer/comprobacion_2026-12.md`).
- `parsePinValue` toma un color vacío o desconocido como quitar el pin (hay tests que
  lo fijan así).
- Filtros y banco de octavas no tienen OSC: sería una función nueva.
- El menú de colores de los pines no cambia de idioma hasta volver a abrir la página.
- El filtro de un pin a 24 kHz se recorta a 22,05 con el audio a 44,1 kHz: no se oye,
  pero sale un aviso en la consola.
- Sin leer a fondo: `midi/midiAccess.js`, `midi/midiLearnOverlay.js` y
  `panelBlueprints/`.

## Para el changelog

- El color de los pines vuelve a contar: cada uno deja pasar lo que dice el menú
  (el rojo ×37, el morado ×0,1…). El osciloscopio recupera su tamaño de trazo.
  **Los patches con pines de color suenan distinto que antes.**
- Los pines puestos mientras la página aún está cargando el audio ya no se quedan mudos.
- Con el DSP apagado, los pines y sus colores también se mandan por OSC.
- Importar un patch funciona siempre, también en el móvil, y avisa si el archivo no vale.
- Deshacer ya no corta el sonido, y tras recuperar la última sesión no la borra.
- Cargar un patch antiguo ya no deja restos del anterior.
- El menú de reiniciar funciona en todos los módulos y en todas las perillas, y se
  puede deshacer.
- MIDI Learn funciona en todas las perillas y en las llaves del secuenciador.
- OSC: no se pierden mensajes seguidos, los mandos de la pantalla siguen a lo que
  llega, los pines se quitan siempre y se entienden los bundles de SuperCollider.
