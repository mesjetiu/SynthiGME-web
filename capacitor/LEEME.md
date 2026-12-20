# SynthiGME para Android, con Capacitor (prueba)

La web, envuelta en una aplicación de Android. **Es una prueba, sin decidir si se
queda** (20-dic-2026). Solo Android, sin Play Store.

    ./capacitor/apk.sh                 → capacitor/apk/synthigme-<versión>.apk
    MOVIL=<ip:puerto> node capacitor/pruebas/movil.mjs <qué>    las medidas de abajo

Hace falta el SDK de Android 36 y Java 21. Se usa **Capacitor 8**: el 9, ya
publicado, pide Node 24 y el SDK 37. `android/` y `www/` se rehacen en cada
compilación; lo nuestro está en `nativo/` y lo coloca `preparar_android.mjs`.

La firma es la de depuración de cada máquina, que no está en el repo: un APK hecho
en otra no se instala encima. Para repartirlo haría falta una clave propia.

## Qué añade a la web

- Apaisado siempre.
- **«Atrás» minimiza**, en vez de cerrar.
- **Un servicio en primer plano** mientras hay otra aplicación delante, con una
  notificación que vuelve o cierra.
- **Sin service worker** (`utils/serviceWorker.js`): los ficheros vienen en el APK.

## Medido (20-dic-2026)

En un Oppo CPH2637 (Android 16, Mali-G57 MC2, WebView y Chrome 159), con
`pruebas/movil.mjs`.

| | Resultado |
|---|---|
| Arranque | apaisado; en marcha a los 4 s |
| Audio | arranca sin tocar la pantalla; AudioWorklet y señal en el máster |
| «Atrás», con tecla y con gesto | minimiza; al volver, la misma página, los mandos y el sonido |
| Entrar y salir deprisa, 24 veces | sigue viva |
| Sala, con la web publicada en un ordenador | contexto seguro, `crypto.subtle` y WebRTC; se encuentran en 1 a 1,4 s |
| Ida y vuelta de un mando, delante | mediana de 63 a 90 ms |
| Ida y vuelta, con otras aplicaciones delante | medianas de 49 a 230 ms, nada perdido |
| Actualizar el APK | corre la versión nueva a la primera; ni service worker ni cachés |

**La ida y vuelta es doble**: ir al móvil y volver. Se hicieron dos tandas de 3 minutos
de fondo con el servicio y una sin él, cambiando entre varias aplicaciones.

### Sin el servicio en primer plano

En 3 minutos **también siguió sonando y en la sala**. Pero Android la pasó al grupo
de las que congela o cierra primero (prioridad 900 a 910); con el servicio se queda
en 50 a 200. O sea: el servicio no se ha visto imprescindible, es un seguro, y en
más tiempo o con poca memoria no se ha medido.

### Fluidez frente a Chrome

La prueba automática del contador, cuatro vueltas en cada uno, con la misma vista
(764×324 a 3×):

| | APK | Chrome |
|---|---|---|
| Fotogramas por segundo | 60, 60, 60, 60 | 59, 60, 60, 60 |
| El peor de cada vuelta (ms) | 33, 17, 33, 33 | 166, 33, 17, 33 |
| Largos | 4 de unos 2585 | 3 de unos 2585 |

**Iguales.** Los dos van al tope de la pantalla, así que la prueba no distingue quién
tiene más margen. El de 166 ms es de la primera vuelta, recién abierta.

### El ruido al arrancar no es del envoltorio

Al abrir, y al cambiar de aplicación, se oye ruido varios segundos (lo oyó Carlos).
Está en `TODO.md`, porque en Chrome pasa igual.

## Encontrado al hacerlo

- **`startForegroundService` mataba la aplicación** al volver a ella nada más salir:
  el servicio se paraba antes de ponerse delante y Android lo castiga
  (`ForegroundServiceDidNotStartInTimeException`, dos veces). Con `startService`,
  que vale porque aún se la ve, no pasa.
- **Sin explicar, una vez**: en el primer arranque tras actualizar el APK, al volver de
  «atrás» la página era otra, recién cargada, en el mismo proceso. En las cuatro
  vueltas siguientes no pasó. Vigilarlo: perdería lo tocado.

## Lo que falta si se queda

- **Guardar ficheros no funciona, y no avisa**: exportar un patch, la grabación o los
  mapas MIDI usan una descarga, y el WebView no las atiende. Comprobado con una
  descarga cualquiera: no aparece el fichero.
- El botón de pantalla completa no hace nada (la barra de estado sigue).
- El diálogo de Ajustes para buscar actualizaciones no sirve dentro: no hay service worker.
- Decidir el nombre y el identificador (hoy, `com.synthigme.prueba`), la clave de
  firma y cómo se reparte el APK.

## Sin comprobar

- La pantalla apagada, y más de 3 minutos de fondo.
- Entradas de audio (micrófono) y un teclado MIDI de verdad: la interfaz MIDI
  responde, con 0 entradas conectadas.
- El secuenciador, siendo máster desde el fondo.
- Otros móviles y tabletas.
- El botón «Cerrar» de la notificación.
