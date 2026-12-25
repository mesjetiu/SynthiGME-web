# SynthiGME para Android, con Capacitor

La web, envuelta en una aplicación de Android. Probada desde el 20-dic-2026; **se queda** (Carlos, 25-dic-2026).
iPhone sigue con la web. Se llama «SynthiGME» a secas, que es lo que cabe debajo del icono; el identificador y la firma, aún sin decidir.

    ./capacitor/apk.sh                 → capacitor/apk/synthigme-<versión>.apk
    MOVIL=<ip:puerto> node capacitor/pruebas/movil.mjs <qué>    las medidas de abajo
    MOVIL=<ip:puerto> node capacitor/pruebas/ficheros.mjs       guardar y compartir, en un aparato
    WEB=http://127.0.0.1:8123/ node capacitor/pruebas/dentro.mjs    la web, con el puente imitado, sin móvil
    node capacitor/pruebas/camara.mjs <carpeta>                     que nada quede debajo de la cámara, sin móvil

**El APK sale de `docs/`, lo mismo que se publica, y lleva su versión**: primero `npm run build:web`. Para ensayar algo sin
publicar, `WEB=../dist-app` (está en `apk.sh`).

Hace falta el SDK de Android 36 y Java 21. Se usa **Capacitor 8**: el 9, ya
publicado, pide Node 24 y el SDK 37. `android/` y `www/` se rehacen en cada
compilación; lo nuestro está en `nativo/` y lo coloca `preparar_android.mjs`.

La firma es la de depuración de cada máquina, que no está en el repo: un APK hecho
en otra no se instala encima. Para repartirlo hace falta una clave propia.

## Qué añade a la web

- Apaisado y a pantalla entera siempre, también junto a la cámara; las barras del sistema asoman al arrastrar desde el borde y se
  van a los 3 segundos.
- **«Atrás»**, con la tecla o con el gesto, cierra lo último que se haya abierto (menú, Ajustes, Patches, una ventana, un tutorial, que se
  queda por donde iba) y, si no hay nada, **minimiza**. Los teclados y los paneles sueltos no cuentan: son parte de cómo está puesto
  el Synthi. Quien abra algo nuevo encima, que lo apunte con `apuntarAbierto()` (`ui/dialogos.js`).
- **Un servicio en primer plano** mientras hay otra aplicación delante, con una
  notificación que vuelve o cierra.
- **Guardar ficheros** (`nativo/SynthiPlugin.java`): van a Descargas, carpeta SynthiGME, y se ofrece compartirlos. En la web,
  todos pasan por `src/assets/js/utils/ficheros.js`, así que uno nuevo no pide nada aquí. En Android 7 a 9 pregunta dónde.
- **La pantalla de arranque del sistema** se funde con la de la página en cuanto esta existe (`arranque.js`), con el mismo icono y
  del mismo tamaño. No espera a `synth:escenaLista`: taparía la barra, que es lo que dice que no se ha colgado.
- **Su versión**, en Ajustes. «Buscar actualizaciones» mira si en las versiones publicadas en GitHub hay un
  `synthigme-<versión>.apk` más nuevo, y lleva a su página; no baja ni instala nada. También lo mira al abrir y enciende el punto de Ajustes.
- **Sin** service worker, botón de pantalla completa ni enlaces a `https://localhost`.

`tests/utils/aplicacionAndroid.test.js` avisa si algo nuevo de la web usa lo que dentro no vale.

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

### Los cortes al tocar un mando (25-dic-2026)

Hay dos clases, y `pruebas/cortes.mjs` las separa sin tocar nada en el aparato:

- **La salida se cierra y se abre** (`setDisconnected` en logcat): lo hace Android al cambiar de ruta, por ejemplo cuando otra aplicación dicta o se va el Bluetooth. No es del Synthi.
- **El hilo de audio no llega** (`PushPullFIFO underflow` sin cierre): los de tocar un mando. En reposo ya gasta un 34 % de un núcleo grande en el Oppo CPH2637. Sin arreglar: `CADENA-2.md`, F1.

### El ruido al arrancar no es del envoltorio

Al abrir, y al cambiar de aplicación, se oye ruido varios segundos (lo oyó Carlos).
Está en `TODO.md`, porque en Chrome pasa igual.

## Comprobado en un emulador (25-dic-2026)

Android 11 (AOSP), con `pruebas/ficheros.mjs`: el APK se instala y abre; un fichero llega entero a Descargas/SynthiGME con su nombre
(`.sgme.json`, `.wav`, `.webm` y una extensión que no conoce), el que se tira a medias no deja rastro, y compartir abre la ventana del sistema.
Desde ella «atrás» vuelve al Synthi, y otro «atrás» lo minimiza, vivo. Su WebView (83) es demasiado viejo para correr el Synthi: la
página, con el puente imitado, en `pruebas/dentro.mjs`.

Sin KVM (el usuario ha de estar en el grupo `kvm`) tarda 5 minutos en arrancar, y se le ha de insistir. Ocupa unos 4 GB; se bajó y se borró:

    sdkmanager --install emulator "system-images;android-30;aosp_atd;x86_64"
    avdmanager create avd -n prueba -k "system-images;android-30;aosp_atd;x86_64"
    ANDROID_I_WANT_MY_TCG=yes emulator -avd prueba -accel off -no-window -no-audio -no-snapshot -gpu swiftshader_indirect

## Encontrado al hacerlo

- **La franja vacía junto a la cámara la ponía Capacitor**, no Android: si la página no lleva `viewport-fit=cover`, su `SystemBars` la
  aparta con un margen. `apk.sh` se lo añade solo a la copia que va dentro. Necesita un WebView 140 o más nuevo; con uno más viejo, la franja sigue.
- **El gesto de «atrás» no llega con las barras escondidas** si se piden con `BEHAVIOR_SHOW_TRANSIENT_BARS_BY_SWIPE`: el primer barrido
  solo las saca. Con `BEHAVIOR_DEFAULT` sí llega, y a cambio las esconde `MainActivity`.
- **Una sesión grabándose o sin guardar**: minimizar no la pierde, porque la página sigue viva. Cerrarla desde las recientes sí, y sin
  preguntar: allí no llega `beforeunload`. Leído en el código, sin probar en un aparato.

- **Capacitor apunta en el registro todo lo que pasa por el puente**, también cada trozo de una grabación: por eso `loggingBehavior` va en
  `none`. Lo que dice la página se ve con `chrome://inspect`.

- **`startForegroundService` mataba la aplicación** al volver a ella nada más salir:
  el servicio se paraba antes de ponerse delante y Android lo castiga
  (`ForegroundServiceDidNotStartInTimeException`, dos veces). Con `startService`,
  que vale porque aún se la ve, no pasa.
- **Sin explicar, una vez**: en el primer arranque tras actualizar el APK, al volver de
  «atrás» la página era otra, recién cargada, en el mismo proceso. En las cuatro
  vueltas siguientes no pasó. Vigilarlo: perdería lo tocado.

## Lo que falta

- Decidir el nombre y el identificador (hoy, `com.synthigme.prueba`), la clave de firma y cómo se reparte el APK. El identificador
  está en `capacitor.config.json`, `preparar_android.mjs`, `pruebas/` y el paquete de `nativo/*.java`.
- Quizá, un borrador de la sesión sin guardar, para cuando se cierra la aplicación desde las recientes (C1c).
- Que un patch recibido por mensajería se abra tocándolo: hoy se importa desde Patches.
- Que un enlace `?sonido=` o `?tutorial=` abra la aplicación en vez del navegador.

## Sin comprobar

- **El gesto de «atrás» con las barras escondidas**: en un móvil con Android 16, un barrido simulado (`input swipe`) desde los dos bordes no cerró nada ni
  minimizó. Falta con el dedo y con la tecla: `MOVIL=<ip:puerto> node capacitor/pruebas/atras.mjs <carpeta>`, un par de minutos.
- La cámara a la derecha, en un aparato: a la izquierda está visto, sin franja y con 36 px de margen. Imitada en Chromium, a los dos lados y de pie, no
  queda debajo nada de lo que se toca (`pruebas/camara.mjs`). Un panel suelto sí se puede arrastrar hasta allí, como fuera de la pantalla. Lo que se
  coloque por código, con `utils/zonaLibre.js`.
- En un móvil de verdad, lo del 25-dic-2026: guardar una grabación larga, «atrás» con algo abierto, la pantalla entera y el arranque.
- La pantalla apagada, y más de 3 minutos de fondo.
- Entradas de audio (micrófono) y un teclado MIDI de verdad: la interfaz MIDI
  responde, con 0 entradas conectadas.
- El secuenciador, siendo máster desde el fondo.
- Otros móviles y tabletas.
- El botón «Cerrar» de la notificación.
