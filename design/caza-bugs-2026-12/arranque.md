# Caza de fallos, diciembre de 2026: arranque, dispositivos, grabación y escritorio

Área: que el audio arranque, se configure, se grabe y no se pierda; y la app de
escritorio. Lo medido en navegador, con `arranque.mjs`, `dispositivos.mjs` y
`grabacion.mjs`; el escritorio, con `escritorio.mjs` (todos en esta carpeta).

**Hasta dónde llega la prueba.** Chromium de escritorio con dispositivos falsos y
Electron en Linux sin tarjeta de sonido. **Nada se ha probado en Safari, iOS, un móvil,
Windows ni macOS**: lo de «interrupted», el `.m4a` y reabrir en macOS está cubierto solo
con tests que imitan a esos sistemas.

## Arreglado

### Un corte de red al abrir dejaba el Synthi mudo hasta recargar (523a65ff)
- **Causa.** Se esperaba a los veinte worklets a la vez y el fallo quedaba guardado.
- **Arreglo.** Cada uno se reintenta por su cuenta y con plazo; si no hay manera se
  avisa, y se vuelve a probar con cada toque o al volver la red. Al llegar, se rehace
  el patch que se montó sin ellos.
- Test: `tests/core/cargaWorklets.test.js`.

### La latencia elegida no se aplicaba nunca (bb4a5e90)
- **Causa.** El envoltorio de `engine.start()` perdía las opciones: siempre
  «interactive», también en el móvil, donde lo documentado es «playback».
- De paso, ese envoltorio reaplicaba ruteo, silencios y dispositivo en cada toque
  (160 rutas en 20 toques; ahora, ninguna).
- Test: `tests/uiInitializer.test.js`, `tests/audioSetup.test.js`.

### Interrupciones y multicanal a medias (2788a35c)
- Safari deja el contexto en «interrupted» tras una llamada y no se reanudaba.
- El multicanal guardado se encendía aunque el motor no arrancara: 12 canales
  abiertos con el modal en «estéreo».
- `forcePhysicalChannels` no rehacía la salida si solo cambiaba el destino.
- Test: `tests/audioSetup.test.js`, `tests/electron/multichannelActivation.test.js`.

### Abrir la aplicación borraba ajustes de audio (5056f22e)
- El modal nace en estéreo y al nacer guardaba: recortaba a dos canales el ruteo de
  una interfaz de ocho y pisaba el modo multicanal.
- «Restablecer ruteo» no avisaba al motor de las salidas 1-8.
- Test: `tests/ui/audioSettingsModalDispositivos.test.js`.

### Micrófono y dispositivos (d438b84a)
- Tres pines de entrada abrían tres micrófonos, sumados (pico 3 en vez de 1).
- Un rechazo del permiso se guardaba para siempre, y concederlo luego no servía.
- El dispositivo elegido no se usaba al abrir; si faltaba, no se decía.
- Test: `tests/entradaAudio.test.js`.

### Grabación (cb728030)
- **Las pistas individuales llevaban la continua**: un pulso estrecho, corrido −0,53;
  ahora −0,001. Era el «Asimetría DC» de `TODO.md`. La re-entry no cambia.
- Se perdía el final, o todo si el worklet no contestaba al parar.
- Cambiar las pistas grabando cambiaba los canales del fichero en curso.
- Dos toques seguidos montaban dos grabadoras; un fallo de descarga dejaba sin grabar
  hasta recargar; el nombre llevaba la hora UTC; Safari sin WebM no grababa.
- Cerrar o recargar grabando pregunta antes.
- Test: `tests/core/grabacion.test.js`.

### Escritorio (bff5de68)
- **La X perdía la sesión**: destruía la ventana sin que la página se enterara.
- Abrirla dos veces: la segunda se iba en silencio. Trae al frente la primera.
- Los enlaces se abrían en otra ventana de la aplicación.
- El servidor local daba ficheros de fuera de su carpeta. Solo escucha en el propio
  ordenador, así que hacía falta otro programa dentro para aprovecharlo.
- Página caída, puerto ocupado por otro programa, reabrir en macOS, icono que faltaba.
- Test: `tests/electron/cicloDeVida.test.js`.

### Menores
- «Buscar actualizaciones» esperaba un segundo fijo y decía «ya tienes la última» con
  la nueva a medio bajar (d634649a).
- El osciloscopio se quedaba congelado con el audio interrumpido (35d27412).
- La telemetría (que es voluntaria) no llevaba el estado del audio (1cf15f89).

## Mirado y sin fallo
- La entrada multicanal arranca bien los amplificadores: lo hace `engine.start`.
- Un WAV más corto de la cuenta con la entrada callada: no se reproduce.
- La recarga del service worker en la primera visita ya estaba corregida.

## Visto y no tocado
- **Con 12 canales o más de hardware se da por hecho que es el multicanal** del addon.
  Una interfaz de verdad de ese tamaño podría confundirse. Hace falta una para verlo.
- **Entradas de más de dos canales**: no se piden al navegador. Lo mismo.
- **Grabar en WebM recorta a dos pistas** y olvida el ruteo de las de WAV.
- El modal suelto de grabación no se puede abrir: nadie lanza
  `synth:toggleRecordingSettings`. Es código muerto; se usa la pestaña de Ajustes.
- Una pista con un pulso muy estrecho puede recortar en 1 tras el bloqueador de
  continua, igual que en los altavoces.
- Las pestañas Audio y Grabación no se retraducen al cambiar de idioma hasta recargar.
- Si el multicanal guardado falla una vez al abrir, el modo vuelve a estéreo.
- Si al salir del multicanal falla el dispositivo elegido, el contexto se queda en 12
  canales.
- Encender y apagar «pantalla encendida» en el mismo instante podría dejarla
  encendida. Deducido leyendo, sin reproducir.

## Para el changelog

- Si la red falla un momento al abrir, el sonido ya no se pierde: se reintenta solo, y
  si no se puede, se avisa.
- La latencia elegida en Ajustes ahora se aplica. **En el móvil, la de serie pasa a ser
  la estable**: menos cortes, a cambio de algo más de retardo.
- El sonido vuelve después de una llamada o de quitar los auriculares (iPhone y iPad).
- El ruteo de las interfaces de más de dos canales y el modo multicanal se recuerdan.
- La entrada de micrófono suena a su nivel por muchos pines que se pongan, y si se
  rechaza el permiso se puede conceder después.
- El dispositivo de audio elegido se usa desde el principio; si no está, se avisa y se
  sigue con el del sistema.
- Grabación: las pistas individuales suenan como los altavoces, no se pierde el final,
  y cerrar grabando pregunta antes. El nombre del fichero lleva la hora local.
- Escritorio: cerrar con la X guarda la sesión; abrirla dos veces trae la ventana que ya
  estaba; los enlaces van al navegador; si algo falla, lo dice.
- «Buscar actualizaciones» espera a que la nueva versión termine de bajar.
