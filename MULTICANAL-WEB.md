# Más de dos canales desde el navegador (diciembre de 2026)

Se daba por imposible («Chromium limita a 2, por privacidad»). **No lo es.** Medido con un servidor de sonido de prueba y tarjetas virtuales, un tono distinto por
canal y grabando lo que llega a cada toma:

| Prueba (Linux) | Resultado |
|---|---|
| Chromium, tarjeta de 8, servidor de sonido como viene | 2 canales |
| Chromium, la misma tarjeta, con el formato por defecto del servidor a 8 | **8 canales, cada uno en su toma** |
| Lo mismo, eligiendo la tarjeta desde la web (`setSinkId`) | **8** |
| Chromium, **dos contextos, cada uno con su tarjeta de 8** | **16, cada uno en su toma**; 12 s sin un salto |
| Chromium, tarjeta y servidor a 12 | silencio: su salida por PulseAudio no pasa de 8 por tarjeta |
| Firefox 144, tarjeta de 8, sin tocar nada | **8** |
| Firefox, tarjeta de 12 o 16 | se cierra (el Firefox de pruebas) |
| Entrada en Chromium, un dispositivo de 8 | 2 |
| Entrada en Chromium, **seis dispositivos estéreo a la vez** | **12, cada una en su sitio** |
| Entrada en Firefox, un dispositivo de 8 | **8** |

## Qué se nos escapaba: dos cerrojos

1. **El del sistema, en Linux.** `maxChannelCount` no son los canales de la tarjeta. Chromium le pregunta al servidor de sonido su *formato por defecto*
   (`pa_server_info.sample_spec`, en `media/audio/pulse/audio_manager_pulse.cc`), que de fábrica es estéreo, tenga la tarjeta lo que tenga. Por eso
   fallaron las pruebas de principios de año con una tarjeta virtual de 8. Con PipeWire se cambia en `pipewire-pulse.conf`:

       pulse.properties = { pulse.default.position = [ FL FR FC LFE RL RR SL SR ] }

   Comprobado con PipeWire 1.0.5: `maxChannelCount` pasa de 2 a 8. En PulseAudio, `default-sample-channels = 8` en `daemon.conf`. Es un ajuste de todo el sistema: falta ver si
   molesta a otros programas. La tarjeta ha de llevar el mapa 7.1; con otro, el servidor mezcla canales.
2. **El nuestro, en todas partes.** El motor crea tantas salidas como dice `maxChannelCount`, pero **nunca pone `destination.channelCount`**, que de serie vale 2. Con 8 canales
   delante, el Synthi publicado ve 8, monta 8 y le pide 2 al navegador, que los mezcla. O sea que **tampoco habría funcionado con una tarjeta multicanal en Windows o en Mac**.
   Falta `channelCount = N` y `channelInterpretation = 'discrete'`, y volver a ponerlo al cambiar de tarjeta.

## Lo que saca y mete el Synthi

- **Salidas, 16**: los 8 canales del panel 7, los 4 envíos y las 2 mezclas estéreo. En Linux, justo dos tarjetas virtuales de 8.
- **Entradas, 12**: los 8 amplificadores de entrada y los 4 retornos. En Chromium, seis pares estéreo.

El programa nativo de hoy da 12 salidas y 8 entradas, y los envíos y retornos comparten puertos con los demás.

## Por sistemas

| | Según el código de Chromium | Probado |
|---|---|---|
| Linux | 8 por tarjeta, con el ajuste; varias tarjetas a la vez | sí, con tarjetas virtuales |
| Windows | los canales que tenga puestos la tarjeta en Windows, y sí mira la elegida | no |
| Mac | todos los de la tarjeta, hasta 32 | no |
| Android | estéreo | no |

## Primero, la aplicación de escritorio (Electron)

Carlos (24-dic-2026): se conforma con que funcione en Electron, «que lo tenemos más controlado»; la web es menos crítica. Lo que se gana es **no necesitar un programa
nativo aparte**. Electron lleva Chromium dentro, así que vale lo medido, pero **en Electron no se ha probado todavía**: es lo primero que hay que hacer.

Lo que allí es más fácil: la aplicación puede crear ella las tarjetas virtuales al arrancar y quitarlas al salir, y las cabeceras de la memoria compartida las ponemos
nosotros. Queda el ajuste del formato por defecto. Dos ideas sin probar, para no tocar el sistema de nadie: arrancar un `pipewire-pulse` propio con su configuración y apuntar
Electron a él (`PULSE_SERVER`), o cambiar el ajuste solo mientras se abre.

Cuando iguale al programa nativo (puertos con su nombre, latencia, continua en los envíos), se retira éste. La web se queda con lo que salga gratis: 8 canales donde el
sistema los dé.

## Lo que hay que resolver al hacerlo

- **Dos tarjetas de verdad tienen dos relojes** y se separan poco a poco: hace falta un colchón que corrija. Dos virtuales del mismo servidor comparten reloj (la
  prueba es de 12 segundos; hay que verlo en horas).
- El paso de un contexto a otro se ha hecho con memoria compartida, que pide cabeceras que GitHub Pages no pone. O las pone nuestro *service worker*, o se pasa por mensajes.
- La continua de los envíos, que con el programa nativo sale: comprobarla por este camino.
- **El programa nativo no se quita** hasta que esto lo iguale: crea sus puertos él solo, con su nombre, sin tocar el sistema.

## Los guiones

En `design/multicanal/`, para un PulseAudio o PipeWire en marcha con las tarjetas ya creadas (`module-null-sink`; entradas con `module-remap-source`): `salidas.mjs`,
`dos-tarjetas.mjs`, `entradas.mjs` y `entradas-por-pares.mjs`.
