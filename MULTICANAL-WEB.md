# Más de dos canales, sin programa nativo (diciembre de 2026)

> **Hecho en la aplicación de escritorio para Linux** (24-dic-2026): 16 salidas y 14 entradas (las 12 de lo medido aquí y las dos de MIC AMP), cada una con su toma. Cómo se usa, en `MULTICHANNEL.md`; aquí, lo medido y
> el porqué. En la web, lo que salió gratis: donde el sistema dé más de dos canales, cada uno va ya por el suyo.
>
> Con el motor nuevo (en C++, N16 de `MOTOR-NATIVO.md`) el programa tiene las mismas 16 y 14, con los mismos nombres; la ventana todavía no las pide, así que por ahora solo se usan con el motor de siempre.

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
| Firefox 144, tarjeta de 16 | 16 canales. La primera vez se cerraba; repetido, no. Sin mirar canal a canal |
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
2. **El nuestro, en todas partes. Arreglado.** El motor creaba tantas salidas como dice `maxChannelCount`, pero **nunca ponía `destination.channelCount`**, que de serie vale 2: el
   navegador lo mezclaba todo en dos. Tampoco habría funcionado con una tarjeta multicanal en Windows o en Mac. Ahora lo pide, en `discrete`, y otra vez al cambiar de tarjeta.

## Lo que saca y mete el Synthi

- **Salidas, 16**: los 8 canales del panel 7, los 4 envíos y las 2 mezclas estéreo. En Linux, justo dos tarjetas virtuales de 8.
- **Entradas, 14**: los 8 amplificadores de entrada, los 4 retornos y los 2 de MIC AMP. Lo medido abajo es de cuando eran 12.

El programa nativo que había daba 12 salidas y 8 entradas, y los envíos y retornos compartían puertos con los demás.

## Por sistemas

| | Según el código de Chromium | Probado |
|---|---|---|
| Linux | 8 por tarjeta, con el ajuste; varias tarjetas a la vez | sí, con tarjetas virtuales y con una de verdad |
| Windows | los canales que tenga puestos la tarjeta en Windows, y sí mira la elegida | **sí**, con una tarjeta de 4: los 4 (abajo) |
| Mac | todos los de la tarjeta, hasta 32 | no |
| Android | estéreo | no |

## Cómo se ha hecho en la aplicación de escritorio

Todo medido con Electron 40 y PipeWire 1.0.5, con un servidor de sonido de prueba, sin tarjeta de verdad. Repetido con Electron 45: lo mismo.

**Un servidor de sonido propio.** El cerrojo del sistema se salta sin tocar el sistema: la aplicación arranca otro `pipewire-pulse`, el mismo programa que ya lleva el sistema con
otra configuración, que dice ocho canales y pone las tarjetas del Synthi. Es un cliente más del PipeWire del usuario. A Chromium se le apunta a él con `PULSE_SERVER`.
- Chromium se conecta **una sola vez**, al arrancar. Por eso entrar en el modo pide volver a abrir la aplicación, y volver a estéreo no.
- Al cerrar, desaparece todo. Si a la aplicación la matan, también: el servidor vive colgado de una tubería suya.
- Si no arranca o no sirve, se sigue en estéreo con un aviso, y se puede volver a pedir.

**Las salidas, dos tarjetas de ocho.** Chromium no pasa de ocho por tarjeta. Van en dos contextos, y `cruce.worklet.js` lleva los canales del uno al otro por memoria compartida.

| | Medido |
|---|---|
| Un tono distinto en cada una de las 16, por el camino entero | cada uno en su toma, sin nada en las demás |
| Desfase entre las dos tarjetas | **0 muestras, 8 de 8 veces**, con el bloque de serie. Con el del sistema forzado a 128 o 256, alguna vez se van un bloque (2 de 8 y 1 de 8) |
| Lo que añade el cruce | 640 muestras, 13 ms, en «Interactiva»; las dos tarjetas lo llevan. Si la máquina no llega, más (abajo) |
| Continua en los envíos | exacta (0,25 y 0,5). **Recorta en ±1**: un 2 sale 1. El programa nativo no recortaba |

Las dos tarjetas son del mismo grupo (`node.group`) y llevan el mismo reloj, así que no se separan con el tiempo.

**Las entradas no pasan por Chromium.** Captura como mucho dos canales por tarjeta, a 16 bits, y con seis pares a la vez no los cuadra: bailan de 1024 a 2048 muestras unos con otros,
con cortes, y tardan de 141 a 184 ms. Se descartó. En su lugar, PipeWire las deja en una tubería (`module-pipe-tunnel`), un proceso aparte las lee y van directas a un worklet.

| | Medido |
|---|---|
| Las 12 a la vez | la misma muestra en todas, nivel exacto, sin faltas |
| Apagar y encender el motor, o ir a estéreo y volver | sigue igual |
| **Salir por Out 1 y volver por input_amp_1** | **61 ms**, constante; 72 si el cruce ha subido un tirón. El programa nativo: 181 a 187 ms, a saltos |

Son dos tuberías, de ocho y de cuatro canales, a propósito: cuando una se llena se corta por un múltiplo de 4096 bytes, y con esos anchos nunca parte una muestra ni cambia los canales de
sitio. `module-protocol-simple` no vale: en esa versión solo escucha por la red.

**Un rato largo**, con una onda continua por Out 1 y de vuelta por input_amp_1, en una máquina sin prioridad de tiempo real y trabajando en otras cosas a la vez:
- La primera vez, doce minutos con el margen justo: a la segunda tarjeta le faltaba sonido de 3 a 18 bloques por minuto, cuando el contexto del Synthi se retrasaba un poco. De ahí que el cruce **aprenda**: si pasa
  más de una vez, los dos se retrasan otro tirón (11 ms), hasta cuatro. Un parón largo, como apagar el motor, no cuenta.
- Con eso, ocho minutos: dos tropiezos en el primer minuto, sube a 1152 muestras (24 ms) y **no vuelve a faltar nada**. En la onda, ni un salto después del primer medio segundo.

**Empaquetada**, en el AppImage: al activar el modo se cierra, se vuelve a abrir sola y da las 16 y las 12.

## Frente al programa nativo

Se ha quitado (24-dic-2026, decidido por Carlos): esto es el único camino. Era solo de Linux, así que en Windows y en Mac no se pierde nada. Lo iguala o mejora todo menos dos cosas:
- **La continua se recorta en ±1.** El nativo pasaba lo que le echaran.
- **Si se cambia de tarjeta por defecto con la aplicación abierta**, los cables no se mudan solos.

Y uno que no se nota: el nativo podía ir con PipeWire aunque el sistema no llevara `pipewire-pulse`. Las distribuciones con PipeWire lo traen.

## Con una tarjeta de verdad

La noche del 24 al 25-dic-2026: una tarjeta USB de 4 entradas y 4 salidas, en un Ubuntu 26.04 con PipeWire 1.6.2 (guiones, en `design/tarjetas/`). El AppImage, sin instalar nada.

| | Medido |
|---|---|
| En estéreo | sale por 1-2 de la tarjeta |
| Encender el multicanal en Ajustes | se cierra y se vuelve a abrir sola en 0,8 s, con las 16 y las 12 |
| Al cerrar | no queda nada: ni procesos ni tomas |
| Las 16 salidas y las 12 entradas | cada una en su toma |
| De serie | Pan 1-4 va a 1-2 de la tarjeta, y el micrófono 1 a input_amp_1 |
| Out 1 a 4, enlazadas a mano | cada una por su canal de la tarjeta |
| Desfase entre las dos tarjetas | 0 muestras en más de veinte aperturas |
| Salir por Out 1 y volver por input_amp_1 | 83 ms, igual en las doce; 96 tras apagar y encender el motor. Son más que los 61 de arriba porque ese sistema tiene el bloque **forzado a 1024** |
| Un rato largo | cinco saltos en los primeros ocho segundos, mientras el cruce aprende, y ninguno en los cinco minutos siguientes |

**Lo que falló y se ha arreglado: el silencio largo.** Tras unos treinta segundos de silencio exacto, Chromium suelta la tarjeta y sigue con un reloj propio. La segunda tarjeta (Pan y envíos) solo se
despertaba al llegarle sonido, y perdía de 0,3 a 0,6 s. Ahora el cruce deja pasar siempre una gota inaudible (1e-10, −200 dB) y ninguna se duerme: tras 40 s callado no falta nada y el desfase sigue en 0.

**Con cada colchón de Ajustes** (27-dic-2026, misma tarjeta, cerrando y volviendo a abrir): con el más corto, 21,3 ms, «segura» y «máxima» se abren las 16 y las 12, cada una suena en su toma y con nada más en ella, sin ningún error, y `ritmo` va de uno a cuatro minutos sin huecos. Lo que tarda cada uno, en `design/coste/LEEME.md`.

- **Las dos tarjetas, a la vez con todas las latencias** (F2c4 y F2c5). Con «segura» y «máxima», Out 1-8 iba 1024 o 2048 muestras (21 o 43 ms) por delante de Pan y envíos. **La causa**: «segura» pedía 4864 muestras, que no son bloques enteros de 1024 (el del sistema, forzado). Cada tarjeta pide cuando le toca, una o dos vueltas después de la otra según cuándo se abrió, y el cruce suponía que piden a la vez. **El arreglo**: el cruce mide ese rato y lo descuenta, y con los 16 `comoLatencyHint()` da siempre bloques enteros: «equilibrada», 1024 muestras (eran 480: de 10 a 21 ms); `playback`, 2048; «segura», 128 ms; «máxima», 213 pedidos y 170,7 dados. El más corto no cambia (74 ms hasta la tarjeta; antes, 77).
- **Pan y envíos, callados hasta cerrar la aplicación: explicado y arreglado** (F2c5). El cruce se coloca cuando más de la mitad de doce medidas coinciden, y hasta entonces calla. Con un tirón que no casa con el bloque del sistema puede no coincidir ninguna mayoría nunca. Con la versión de antes y «equilibrada» pasó en 4 aperturas de 9; se repite en una simulación (480 con bloques de 512 o de 2048, 960 con 1024). Ahora, a la tercera tanda sin mayoría, se coloca con la medida más corta: puede quedar un desfase pequeño, pero suena. Comprobado con el colchón viejo de 480: sonaron 8 de 8, seis de ellas con 128 muestras de desfase.
- **Medido con el arreglo** (27-dic-2026, tarjeta de verdad): 0 de desfase en 29 aperturas de 29 (15 con «equilibrada», 5 con `playback`, 5 con 0,02, 2 con el más corto y 2 con «segura») y en 3 de 3 con el AppImage. Las 16 y las 12, en su toma con las cinco, y un minuto de `ritmo` con «equilibrada» sin huecos.
- **Con la salida del sistema a 44100, igual** (28-dic-2026, F1h2d; salida virtual a 44100 puesta por defecto): los dos contextos nacen a 48000, 0 de desfase en 4 aperturas de 4 con «equilibrada», las 16 y las 12 en su toma y sin faltas en veinte segundos. En estéreo también nace a 48000. El contexto no sigue a la tarjeta: parece tomar la frecuencia general del servidor de sonido («Default Sample Specification» en `pactl info`), que ahí seguía a 48000.
- **Lo que no se ha probado**: otro bloque del sistema que no sea 1024, y un PipeWire con el reloj general a 44100 (`default.clock.rate`). Ahí sí podría nacer el contexto a 44100: el colchón no saldría entero, y las entradas, que llegan a 48000 sin remuestrear, sonarían desafinadas. No está visto. Pedir 48000 al contexto quizá no baste, porque los bloques del sistema también irían a 44100: medirlo antes de cambiar nada.
- **Las entradas pierden alguna muestra al enlazarles un cable** (dos faltas con el más corto; de una a seis, las de micrófono, con «segura» y «máxima»). Ya enlazadas, ninguna en cuatro minutos.

En **Windows** (la web publicada):
- **Edge**: la tarjeta de 4, elegida como «1-4», da sus **4 canales**, y las 16 salidas del Synthi llegan cada una al suyo. Cambiar de tarjeta sonando no corta. Windows la enseña también partida en 1-2 y 3-4.
- Un cable virtual de 16 canales, en Edge, da solo 2 y no suena; con una página vacía pasa igual, así que no es del Synthi. **Los 16 canales por la web en Windows siguen sin ver.**
- Entradas en Edge: dos por tarjeta, como mucho.
- **Firefox**: no deja elegir la tarjeta (la aplicación lo avisa) y usa la del sistema. A cambio, da **4 entradas** de la misma tarjeta.

## La web

El navegador no puede poner tarjetas ni cambiar el servidor de sonido, así que da lo que dé el sistema: hasta 8 canales por tarjeta en Chromium con Linux y el ajuste del formato por
defecto, 16 en Firefox, y en Windows los de la tarjeta elegida (probado con 4; en Mac, **sin probar**). Sacar 16 por dos tarjetas también se podría desde la web, y falta el cruce: la memoria compartida
pide cabeceras que GitHub Pages no pone. Las tendría que poner nuestro *service worker*. No se ha hecho.

## Los guiones

En `design/multicanal/`. Los de la investigación, para un PulseAudio o PipeWire en marcha con las tarjetas ya creadas (`module-null-sink`; entradas con `module-remap-source`):
`salidas.mjs`, `dos-tarjetas.mjs`, `entradas.mjs` y `entradas-por-pares.mjs`. Para la aplicación de verdad, `aplicacion/LEEME.md`.
