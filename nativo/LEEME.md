# El programa que suena, sin navegador

Primer trozo (W2a) de lo que cuenta `APLICACION-NATIVA.md`: abre la tarjeta, recibe notas por una tubería y las saca. Arranca con un **relleno** (un seno); con la orden `motor synthi` suena una voz del Synthi (abajo del todo). El motor está en `motor.h`, en `procesa` (n muestras, 128 como mucho, un canal por tira). La aplicación publicada no lo usa.

    nativo/compilar.sh [linux|windows|prueba|igual] <carpeta>          para windows, con zig: lo dice el guion
    synthigme-sonido [--grafo [--apunta <fichero>] [--guarda <fichero>]] [--bloque 128] [--canales 2] [--tarjeta <trozo del nombre>] [--salida sola|jack|mini|nada] [--exclusivo] [--tarjetas]

- **Órdenes**, una por línea: `nota 60 100` · `fuera 60` · `altura 440` (Hz) · `nivel 0.2` · `ruido 0.03` (el segundo de ruido de `design/tarjetas/vuelta.py`) · `carga 25` (gasta ese tanto por ciento de cada bloque) · `cuentas` · `cero` (el recuento) · `fin`.
- **De la voz**: `motor synthi` o `motor relleno` · `corte`, `resonancia`, `ataque` y `caida`, del 0 al 10 de los mandos · `onda sierra`, `seno`, `triangulo` o `pulso`. `nota`, `fuera` y `nivel` valen para los dos motores; la voz no hace caso de la pulsación, ni de teclas fuera de 36 a 96, como en la web.
- **Contesta** un JSON por línea: `listo`, `cuentas`, `aviso`, `error`. Sale con 0 al cerrarse la tubería, con 2 si no abre la tarjeta y con 3 si la pierde; con `--grafo` y JACK o PipeWire la espera, y es 3 si se cierra el servidor.
- **`cuentas`**: lo que gasta cada bloque, en % de lo que dura (mediana, 99,9 % y peor), los que llegaron tarde y, por JACK, los huecos que avisa el servidor y las muestras perdidas. Con miniaudio, los huecos no se saben.
- En Linux el bloque se pide con `PIPEWIRE_LATENCY`; si el sistema lo tiene forzado, manda el forzado. `listo` dice el que hay: espera a los primeros bloques, ya unido a la tarjeta (hasta el 29-dic-2026 decía el pedido, 128, siendo 1024: PipeWire contesta eso antes de activarse). Si en un segundo no llega ninguno, dice el pedido, con un `aviso` delante. Comprobado con una biblioteca de JACK de mentira (`tests/nativo/bloque.test.js`), no todavía con PipeWire. Si el sistema lo cambia después, el de ese momento está en `cuentas`.
- Prueba sin tarjeta: `tests/nativo/`, dentro de `npm test` (sin g++ se salta).

## Con el grafo dentro (`--grafo`, N7b, 30-dic-2026)

El mismo programa, con las mismas salidas, opciones y códigos, pero en vez de la voz suelta suena el motor entero (`motor/`), llevado por la web. Está en `vivo.h`. Sin `--grafo` no cambia nada.

- **Entra**, una orden por línea: las de `motor/apunta/formato.js`, tal cual (la cabecera `motor 1 …` se admite, y solo se mira su frecuencia). Lo que es del programa va con «! » delante: `! cuentas` · `! cero` · `! fin` · `! ya`. Lo que no se entiende, `aviso`, y sigue.
- **`! ya`: la tanda está entera, que entre.** Una tanda grande llega por la tubería a trozos y nada dice dónde acaba. Sin `! ya` también vale: se da por entera al empezar otra (`@`), o tras 2 ms sin que llegue nada; pero son 2 ms más de espera, y con el ordenador muy ocupado podría partirse.
- **Sale**, un JSON por línea:
  - `{"listo":{…}}`, como sin el grafo. `hz` es la frecuencia de la tarjeta, y a esa calcula el grafo.
  - `{"hora":1234}`, los bloques de 128 ya calculados. Se mira cada 5 ms y se dice si ha cambiado; nunca va hacia atrás.
  - `{"id":12,"type":"quieto","turno":1}`, los avisos de los módulos, con los campos de su ficha y como los espera la ventana: números, sí o no, textos o, lo grabado en el secuenciador, una lista de ocho octetos. Un `NaN` o un infinito va como `null`.
  - `{"faltan":["sequencer"]}`, los módulos sin hacer que han llegado a la salida, cuando cambia la lista. Solo crece: no se quita el que se suelte después.
  - `aviso`, `error` y `cuentas`, como sin el grafo; `cuentas` lleva además `espera_peor_ms` (de llegar una tanda a entrar), `piezas`, `memoria` (octetos del grafo) y `avisos_perdidos`.
- Sale con 1, además de los códigos de siempre, si al cerrar no se ha podido guardar algo o queda memoria sin soltar.
- **Las tomas del Synthi** (N16, 1-ene-2027; solo por JACK o PipeWire). Dieciséis salidas y catorce entradas, cada una su puerto, con los nombres y el orden de `TOMAS` (`src/assets/js/multicanal.js`); están en `tomas.h` y `salida_jack.h`.
  - `! tomas si` y `! tomas no` → `{"tomas":true}` o `false`. Va **delante** de las órdenes que cambian el grafo, en la misma tanda: todo baja a cero en 5 ms, cambia, y sube cuando ha entrado lo que va detrás, hasta `! ya`. Si va sola y sin `! ya`, espera callado hasta medio segundo a lo que venga: así la ventana sabe que puede antes de montar nada. Las dos salidas de siempre se quedan puestas, calladas.
  - `! entradas 14`, `2`, `1` o `0` (cerrar), y detrás, si se quiere, el nombre del micrófono → `{"entradas":14}`, o `false` si no puede, con su `aviso` delante: entonces siguen las que había, y con un micrófono puesto dice cuál (`"sigue":"Nombre"`). Con 14 se llaman como las tomas; con menos, `entrada_1` y `entrada_2`. Lo que entra va al `MediaStreamAudioSourceNode` del grafo; si hay varios, al último que ha nacido.
  - **Qué micrófono entra** (N16a3x, 2-ene-2027). El que se llama exactamente así; si no hay, el que lleve eso dentro del nombre, si es uno solo; y si no, el de la tarjeta. Con dos que se llaman igual, `! entradas 2:2 Nombre` es el segundo en llegar. Con 2 o 1 contesta además quién ha entrado: `{"entradas":2,"de":"Nombre","iguales":1,"orden":1}`; `iguales` es cuántos se llaman como el pedido (0, ha entrado otro) y `de` vacío, que no ha entrado nadie. No se cuenta lo que suena por una tarjeta (`monitor_`), que muchas veces se llama igual que su micrófono.
    - Lo que da el JACK de PipeWire 1.0.5, mirado: a dos iguales les deja el mismo nombre y le pone un número a cada puerto del segundo (`capture_FL-73`); la lista va por prioridad y no por llegada, y el de por defecto no va delante ni se dice cuál es; no hay alias.
    - Lo que da Chromium: el de por defecto lleva un `groupId` suyo, que no es el del aparato que hay detrás: no se sabe cuál es, y hay que preguntárselo al sistema. Los iguales van por orden de llegada, y sus identificadores son suyos: no hay con qué casarlos con los de JACK. Se casan por el orden, y la ventana dice siempre cuál ha entrado, porque al desenchufar y volver a enchufar los dos órdenes pueden no ser el mismo.
    - **El de por defecto** se le pregunta al sistema (`pw-dump`, `electron/microDelSistema.cjs`) y se pide por su nombre; si cambia, o se desenchufa, entra el nuevo sin parar el sonido. Uno virtual hecho con `null-audio-sink` no se encuentra así, porque da sus capturas por monitores: no entra, y se dice. Por su nombre, sí.
    - **Cambiar de micrófono sonando.** Los puertos son los mismos: JACK no deja dos que se llamen igual, y abrir los nuevos con los de antes puestos fallaba siempre. Se deja de leer, se cambian los cables y entra la cola nueva, con rampa al salir y al entrar; con PipeWire contesta en unos 6 ms. Si ya estaba puesto ese, no se toca nada. Si el pedido no está o no se puede unir, sigue el de antes: `{"entradas":false,"sigue":"Nombre"}`; no salta al de la tarjeta, que es lo que hace cuando no suena ninguno. **Sin medir**: si al unirlo el sonido tarda en llegar y entra de golpe.
    - Visto en la aplicación de verdad con micrófonos virtuales (`motor/entradas.probar.mjs … micros`): los nueve de la lista, cada uno el suyo, y los cuatro cambios del sistema sonando (tres que cambian y uno que se desenchufa). Falta uno de verdad.
  - De serie se unen las salidas que quepan en la tarjeta, por orden, y el micrófono a los `input_amp`; lo demás, desde fuera (`pw-link`, qpwgraph). Que la tarjeta se vaya no para el programa (abajo).
  - **La tarjeta que se va sonando y vuelve** (`seVa.mjs`, con PipeWire y una tarjeta nula; 10 veces, con bloques de 256 y 1.024): lo que sale por `Out 1` a otro programa no pierde ni repite una muestra, ni al irse ni al volver, y de vuelta a estéreo sale por la que ha vuelto. Sin parar el motor, en los dos modos (N16a3c, 2-ene-2027):
    - **En estéreo lo hace el programa**, que ahí nadie más lleva los cables. Apunta los que haya en `salida_1` y `salida_2`, los pusiera quien los pusiera, y repone los que se fueron con su tarjeta; lo quitado a mano, quitado queda (se distingue por el número del puerto, que al volver es otro). No salta a otra tarjeta. Solo con `--grafo`: sin él sigue acabando con 3.
    - **Las dieciséis, la ventana** (`electron/patchbay.cjs`), que es quien sabe lo elegido, también lo que se elija mientras falta. Lo no elegido suena entretanto por la tarjeta que quede por defecto. `pw-dump -m` no cuenta que esa ha cambiado hasta que pasa otra cosa en el sistema (1.0.5, medido), y hay que preguntar algo para que lo suelte.
    - `{"tarjeta":{"esta":false,"callado":true,"nombre":"…"}}`, al irse, y con `esta` en `true`, al volver; `nombre` vacío, que se ha quitado todo a mano. Solo en estéreo; con las dieciséis lo dice la ventana con los mismos campos. Callado, el letrero se queda puesto.
    - Con un PipeWire de verdad, `node motor/tarjetaVuelve.probar.mjs <programa>`. **Sin ver**: la aplicación abierta, y una tarjeta de verdad. Si vuelve a otra frecuencia, sigue sonando (abajo).
  - **La tarjeta que cambia de frecuencia sonando** (`aLaTarjeta.h`): el motor se queda en la suya, sin pararse, y lo que sale se remuestrea a la de ella. A la suya, tal cual, ni una muestra distinta.
    - **Lo que hace PipeWire** (1.0.5, con `clock.force-rate`): deja de pedir de 8 a 11 ms; avisa por el hilo de sus recados, no por el del sonido, unos 5 ms antes de seguir; y el primer bloque nuevo ya contesta la frecuencia nueva, con la hora de otro reloj (no es un hueco, y no se cuenta). El bloque puede cambiar también. Por eso la frecuencia se mira en cada bloque, y el aviso solo sirve para tener hecho el filtro; si no llega, lo hace el hilo principal en una décima, y mientras, silencio.
    - Lo último baja a cero en 5 ms mientras lo nuevo sube. Seno cardinal de 64 puntos (100 dB): llano hasta 19 kHz. De más, **0,7 ms** entre que se pide algo y se oye.
    - Lo dice una vez por cambio: `{"frecuencia":{"tarjeta":44100,"motor":48000}}`, y la ventana, con un letrero.
    - **Lo que entra de fuera**: calla con su rampa y vuelve con la suya, en menos de 50 ms, por otra cola a la frecuencia nueva (`Vivo::siguela`), con los mismos puertos y cables. Como es la tarjeta la que pide, el reloj es el mismo: la razón es exacta y no hay ritmo que seguir (`mismoReloj`).
    - **El colchón, descontando lo ya calculado** (`ALaTarjeta::colchon`): el motor calcula de 128 en 128, y cada vuelta le pilla con un resto distinto. Con un colchón fijo de un bloque, el retraso dependería de cuándo se empezara, hasta 2,7 ms más. Así es siempre el mismo: con bloque de 256, de entrada a salida, **4,18 ms a 44.100 y 4,03 a 96.000**, y a 48.000 ninguno, salvo al volver de otra, que puede quedar hasta un bloque del motor (2,7 ms).
    - Una senoidal de 1.000 Hz que entra sale con lo demás a −95 dB a 44.100 y −111 a 96.000. Con el JACK de mentira, y con un PipeWire lo mismo (con las catorce a la vez y tonos de hasta 14.000 Hz, −93 y −108). Las catorce a 44.100 gastan un 3,9 % del bloque de 256, y con las dieciséis que salen, un 9,2; a 48.000, 1,3 en total.
    - Con el JACK de mentira, `tests/nativo/tomas.test.js`; con un PipeWire, `node motor/otraFrecuencia.probar.mjs <programa>` y, para lo que entra, `motor/entraOtraFrecuencia.probar.mjs`.
    - Con el ordenador a tope y sin prioridad, una vez se perdieron cuatro trozos justo al irse.
  - No recorta: un 2 sale 2. Si la tarjeta cambia de bloque, lo que entra hace un corte con su rampa, contado.
  - `cuentas` lleva `entradas` (canales, `cortes`, `mudas`, `saltos`, `tiradas`, `perdidas` y `rotas`; qué es cada una, en `motor/LEEME.md`, N15) y, con o sin tomas, `otro_reloj`: las veces que la hora de la tarjeta ha cambiado de reloj (abajo).
  - Pruebas: `tests/nativo/tomas.test.js`, con un JACK de mentira (`ASAN=1`, o `TSAN=1` con `setarch -R` delante); con un PipeWire de verdad, `node nativo/tomas.mjs <programa> <carpeta>`.
- **Tres hilos**: el que lee la tubería; el del taller, que entiende las órdenes, las manda y contesta; y el del sonido, que solo calcula. `enviar` se llama cada 5 ms aunque no llegue nada.
- **El bloque de la tarjeta, el que sea**: el grafo va de 128 en 128 y lo que sobra espera al bloque siguiente. Si es múltiplo de 128 no añade nada; si no, una orden encuentra ya calculadas 127 muestras como mucho (2,6 ms), la mitad de media.
- `--apunta` escribe lo que ha entrado, con el bloque en que entró de verdad: es una grabación como las de `motor/apunta`. `--guarda`, lo que se le ha dado a la tarjeta (`f32`, canales entrelazados).
- `k suspend` y `k close` se entienden, pero no paran nada: el sonido y la hora siguen.

**Desde la ventana**: `SYNTHIGME_MOTOR=1` al abrir la aplicación de escritorio, y nada más (`electron/motor.cjs`; cómo, y lo medido, en `MOTOR-NATIVO.md`, N7c y N8). Las dieciséis salidas se ponen y se quitan en Ajustes, sin volver a abrir la aplicación (`motor/ventana.js`, `tests/electron/motorDieciseis.test.js`); oídas en la aplicación entera con `motor/dieciseis.probar.mjs`, con una tarjeta nula; **con una de verdad, todavía no**. Con ellas puestas, la caja de conexiones de la regleta las une con los programas y las tarjetas que haya, como en la aplicación de siempre y con lo mismo que se recuerda (`electron/patchbay.cjs`, con `vanYVienen`): lo que el programa une él solo al crearlas no cuenta como elegido, lo que nadie ha elegido va a la tarjeta por defecto del sistema, aunque con `--tarjeta` se haya abierto otra, y al volver a estéreo se suelta y no corre nada. Si no está `pw-dump`, o el sistema no las enseña con su nombre, lo dice la ventana. Con un PipeWire de verdad y sin Electron, `motor/cables.probar.mjs <programa>`; la caja, en la aplicación abierta, **sin ver todavía**.

**Lo que suena en directo es lo que tenía que sonar.** `node nativo/vivo.mjs <programa> <lector>` manda una grabación a su hora, y lo apuntado, tocado a pasos por el lector (que ya está comparado con Chromium), se compara con lo que ha sonado. `dos-voces` (14 s) y `organo` (16 s), con bloque de 128, 256 y 441: **ni una muestra distinta** en las seis. Quitándole una orden a lo apuntado, o moviendo una tanda un bloque, avisa (−16 y −10 dB).

**Lo que se retrasa una tanda**, del bloque que lleva escrito al bloque en que entra, con el guion haciendo de ventana (sin las de abrir):

| `organo`: mediana y peor, en ms | 128 | 256 | 441 |
|---|---|---|---|
| Con un JACK de mentira, a compás | 2,7 y 8 | 0 y 5,3 | 2,7 y 8 |
| Con la salida nula | 2,7 y 16 | 5,3 y 16 | 5,3 y 16 |

Se cuenta en bloques de 128, y desde la última hora que el programa había dicho: a eso se añade lo vieja que fuera esa hora, hasta un bloque de la tarjeta y los 5 ms.

La salida nula de miniaudio va a tirones de 10 ms (así espera ella), y eso es casi todo lo suyo; la de JACK es una biblioteca de mentira que pide a compás (`tests/nativo/jackDeMentira.cpp`), más parecida a una tarjeta. Ninguna es una tarjeta: eso es N8.

**`organo` en bucle, 10 minutos, bloque de 256 y salida nula** (`node nativo/vivo.mjs seguido …`; 38 vueltas, 7.372 tandas, y en cada una se tira el sonido entero y nace otro):

| | Mediana | 99,9 % | Peor | Bloques tarde |
|---|---|---|---|---|
| Por el reloj, en % del bloque | 3,6 | 46,2 | 315,6 | 15 de 114.000 |
| Lo que trabaja el hilo, sin lo que está parado (otra pasada, de 96 s) | 3,5 | 6,3 | 9,5 | 0 de 18.001 |

Los 15 son del ordenador, que estaba lleno (10 tareas para 6 núcleos) y aquí el hilo va sin prioridad: el motor no pasa del 10 % de su bloque. Si con tarjeta y prioridad no hay ninguno, lo dirá N8. **La memoria no crece**: la del grafo vuelve a los mismos números en cada vuelta (1,68 a 1,70 MB), y el programa entero, de 6.992 kB a los 20 s a 7.036 a los 600.

ThreadSanitizer y AddressSanitizer, 128 s de `organo` cada uno, sin una queja (`OPCIONES="-g -fsanitize=thread" nativo/compilar.sh linux <carpeta>`; el de hilos, si no arranca, con `setarch -R` delante). **Sin comprobar**: ninguna tarjeta, Windows (ni compilado), más de dos canales, ni otra frecuencia que 48000.

## Grabar a fichero (N16b, 2-ene-2027)

`nativo/grabar.h` escribe y `motor/recordingCapture.h` recoge. Lo pide el botón de grabar de siempre («Desde la ventana», más abajo).

- **`! graba <pistas> <fichero>`**, de 1 a 16 → `{"graba":"<fichero>","pistas":16,"hz":48000}`, o `{"graba":false,"porque":"…"}`. Un fichero que ya está no se pisa. Solo abre: lo que se graba es lo que le llegue al módulo `recording-capture-processor` de la web desde su «start».
- **`! graba no`**, detrás del «stop» → `{"graba":{"fin":"<fichero>","partes":1,"muestras":…,"faltan":0}}`, y `"mal"` si el disco ha fallado. Sin «stop», se cierra al segundo.
- **El fichero**: WAV de 16 bits, recortado y redondeado como el de la web. Al llegar a 4 GB, que es lo que cabe en su cabecera, sigue en `…-2.wav` sin perder nada; la web para y guarda.
- **Si el disco no da**: lo que espera cabe en memoria, 11 s de dieciséis pistas u 87 de dos (32 MB, que se quedan pedidos). Pasado eso, `{"graba":{"faltan":…}}` en el momento, y en su sitio va silencio, para que lo de después siga a su hora. Si se llena, se dice y lo que ha cabido se abre.
- **A medias**: cada cuarto de segundo, lo grabado al disco y detrás la cabecera.
- **Si la tarjeta cambia de frecuencia**, el fichero sigue igual, a la del motor: se graba antes de pasar a la de la tarjeta. Si la tarjeta deja de pedir sonido, ese rato no está en el fichero.

**Medido**, con dieciséis ruidos distintos, contra el mismo motor a pasos, sin tarjeta y sin grabar (`node nativo/grabar.mjs`). Con PipeWire y una tarjeta nula, a 256: **diez minutos, 28.799.744 muestras por pista, 0 distintas, 0 perdidas, 0 saltos, 0 bloques tarde y 0 avisos**, y lo que suena, idéntico. Pasando la tarjeta a 44.100 y de vuelta a 48.000 mientras graba, 16 s: lo mismo, 0 y 0. Un bit cambiado a propósito, y avisa. Recoger cuesta 3,6 µs por bloque de 128, el 0,13 % del tiempo que hay; con la parrilla de ganancias que pone la web delante, si fuera de 16 por 16, 30 µs, el **1,1 %**: se pasa del 1 % (la de la web es de 12 por 12 como mucho; sin medir). En `tests/nativo/grabar.test.js`: el disco atascado tres segundos, el disco lleno y el programa matado.

**Desde la ventana** (N16c, 2-ene-2027). `motor/ventana.js` se pone en el sitio del módulo de grabar de la web y solo dice cuántas pistas; `electron/grabarMotor.cjs` pone la ruta, en Descargas, y la página no puede dar otra: sus `! graba` no pasan. Al parar, la descarga de la web, que va muda, se cambia por el diálogo de guardar de siempre, y el fichero se lleva allí. Si se cancela, o no se puede guardar, se queda donde estaba y un letrero dice dónde. Con WebM elegido sale un WAV de dos pistas, con su extensión; **Ajustes sigue diciendo WebM, y al cerrar grabando se sigue preguntando si se pierde**: esos textos son de `src/`.

Medido en la aplicación entera, con PipeWire y una tarjeta nula de dieciséis (`motor/grabar.probar.mjs`), contra lo que le llega a la tarjeta, grabado por otro programa, y no contra lo que el motor dice que sacó: en la última pasada, **con doce pistas, 0 muestras distintas en 16 bits, 5 de 5; con dos, 2 de 5**. En las otras tres difieren 3.327, 512 y casi todas las 72.448 muestras por pista, hasta 2.378 de 32.768, **sin explicar**: puede que las pierda el que graba la tarjeta, que no se ha comprobado. En las que casan, empieza entre 0 y 37 ms después de que la orden llegue al motor (sin contar el viaje desde la página) y del final no falta nada. En la pasada anterior salieron 0 distintas en las diez, pero las de dos pistas no valen para saber dónde empiezan: sus tonos casaban en varios sitios. Un bit cambiado a propósito, y avisa. Con su letrero, y pudiendo volver a grabar: cancelar, parar enseguida, dos pulsaciones, sin permiso, guardar donde no se puede y el motor que se cae. El disco lleno, con su letrero y lo que cupo guardado, sin probar a grabar otra vez. **Abierto: los chasquidos.** Diez de diez no sale: chasquean 5 de 10 grabando y 4 de 10 con lo mismo sin grabar, igual de fuertes (0,037), casi siempre sin saltos de la tarjeta. No se sabe de dónde salen, ni si son del guion. **Cerrar la ventana grabando**, solo con tests: el guion se cae ahí.

**Sin comprobar**: una tarjeta de verdad, un corte de luz de verdad, Windows (está escrito y sin compilar) y el paso a otro fichero a los 4 GB (probado a los 2 MB).

## Lo que PipeWire hace distinto de un JACK (N16, 1-ene-2027)

Leído en su `pipewire-jack.c`, de la 1.0.5 a la 1.4.2, y medido con la 1.0.5 y tarjetas nulas; con una tarjeta de verdad y con un JACK de verdad, no.

- **Un cable de una salida nuestra a una entrada nuestra** (`Out 1` → `input_amp_1`) da silencio si en esa vuelta se lee la entrada antes de pedir el búfer de la salida. Por eso `salida_jack.h` pide primero la salida, deja en ella lo del bloque anterior y lee después. Llega una sola vez, igual, y un bloque más tarde: 256 muestras a 48.000, 5,3 ms; 1.024 a 44.100, 23,2.
- **La frecuencia**, preguntada antes de activarse, es la que se le pidió en `PIPEWIRE_LATENCY`, no la que lleva. Se pregunta cuando la tarjeta ya está pidiendo. Si cambia mientras suena, se sigue y se dice (arriba).
- **La hora** cambia de reloj al cambiar de tarjeta, y una vuelta puede repetirse. Eso va en `otro_reloj`; `saltos` y `muestras_perdidas` son solo huecos que caben en el tiempo que ha pasado. Lo que se pierda justo en ese cambio no se sabe.

## Comprobado, el 29-dic-2026

- Compila para Linux (g++ 13) y para Windows (zig 0.17.1; sin repetir desde que `principal.cpp` dejó `<iostream>`, en W2b2b1). **El de Windows no se ha abierto nunca**, tampoco en Wine.
- Por JACK sobre PipeWire, en un contenedor y con salida nula: ver abajo. Es comprobar que funciona, no una medida: el ordenador estaba ocupado con otras cosas.

| Bloque, con `carga 25`, unos 8 s | Gasto: mediana, 99,9 % y peor | Llegaron tarde | Saltos y muestras perdidas |
|---|---|---|---|
| 64 | 25,1, 39,0 y 101,7 % | 1 de 5.913 | **86 y 5.696** |
| 256 | 25,0, 62,7 y 78,6 % | 0 de 1.499 | 0 y 0 |

- **Con 64 hubo huecos, y JACK no avisó de ninguno** (`huecos_avisados`, 0): el que vale es `saltos`. Lo más probable es que sea del contenedor, sin prioridad de tiempo real, pero no se ha mirado.
- Si se pide una tarjeta que no está, dice cuáles hay y sale con error; si la tarjeta desaparece a medias, también.

## Medido con la tarjeta de verdad (W2a3, 29-dic-2026): merece la pena

Ordenador de clase, Ubuntu 26.04, el bloque del sistema **forzado a 1024** y el programa de órgano abierto. Seis aperturas de cada uno, alternas, de 12 peticiones (72 y 72, encontradas todas). En ms; cada apertura cuenta por su media:

| | La aplicación de hoy: mediana (de - a) | El programa: mediana (de - a) | Peor petición |
|---|---|---|---|
| **La vuelta entera**, con los 11 que añade grabar por PipeWire | **110,9** (107,6 - 114,5) | **67,7** (65,2 - 70,4) | 120,1 y 77,9 |
| La misma, sin esos 11 (medidos en F3b, no aquí) | 99,9 | 56,7 | 109 y 67 |
| Hasta dárselo a la tarjeta | 54,2 (50,9 - 57,8) | 11,0 (8,5 - 13,8) | 63,4 y 21,1 |

- **La lectura, con la regla de abajo: «merece la pena»**, 43 ms menos: un 39 % de la vuelta entera, o un 43 % sin los 11. **No es «salto grande»**: pedía la mitad o menos.
- **Los huecos**: 10 minutos seguidos con `carga 50`, **ninguno**, de las tres maneras (0 saltos, 0 faltas en `pw-top` y 0 cortes en 602 s grabados), y 0 bloques tarde de 28.122. El hilo va en tiempo real (`FF 83`).
- De los 57, 11 son esperar al bloque de 1024 (medio bloque) y unos 46 están después de dárselo a la tarjeta: ninguno de los dos los quita el programa. Con el bloque libre sería menos; con la tarjeta no se ha medido.
- Por la salida corriente del escritorio (la que se usa sin elegir nada), lo mismo: 65,7 en tres aperturas.
- **La voz del Synthi** (`motor synthi`, el programa de main), la melodía entera por la tarjeta: 0 saltos, ningún chasquido ni tramo plano que no esté en la calculada, el mismo pico (−4,7 dB), y en 27 notas la altura se aparta 6,4 centésimas como mucho y el nivel 0,18 dB. Gasta el 1,6 % de cada bloque. **Está grabada en lo que se le da a la tarjeta** (su toma de escucha), no después de sus conversores: lo que se cuela hasta la entrada va demasiado bajo y ahí no se distingue la voz. Nadie la ha oído. Guion: `design/tarjetas/voz_tarjeta.py`.

## Medido en el banco, con el bloque libre (W2a4, 29-dic-2026): salto grande

El mismo ordenador y el mismo Linux, con el programa de órgano abierto, pero en un PipeWire aparte (`design/tarjetas/banco_libre.sh`): bloque libre y salida nula. Cinco vueltas alternas de 12 peticiones (60 de cada, encontradas todas; 0 huecos). **Hasta dárselo a la tarjeta**, en ms; cada apertura cuenta por su media:

| | Mediana (de - a) | Peor petición | Frente a la aplicación |
|---|---|---|---|
| La aplicación de hoy | **37,0** (36,3 - 37,5) | 41,4 | |
| El navegador | 37,1 (36,2 - 38,0) | 42,5 | igual |
| El programa, bloque de 64 | **2,1** (2,0 - 2,3) | 2,7 | 35 menos |
| El programa, 128 | 3,9 (3,6 - 4,2) | 5,3 | 33 menos |
| El programa, 256 | 8,2 (7,6 - 9,3) | 10,7 | 29 menos |

- **Qué bloque aguanta: los tres.** 60 s con `carga 50` en cada uno, sin un hueco. El más corto es 64.
- **Los huecos, con 64**: 10 minutos con `carga 25` y otros 10 con `carga 50`, **ninguno**, de las tres maneras (0 saltos, 0 faltas en `pw-top` y 0 cortes en 602 s grabados), y 0 bloques tarde de 450.028 y de 450.025. El hilo va en tiempo real (`FF 83`).
- **La lectura, con la regla de abajo: «salto grande»**, porque es menos de la mitad y sin huecos. También lo sería con 128 y con 256.
- ⚠️ **Esos 2 ms no son lo que se oye.** El banco no lleva la cola de la tarjeta, que se suma a los dos y no la quita ningún programa. No se puede sumar aquí la que salió con el 1024 forzado: son medidas de sitios distintos, y con otro bloque la cola puede ser otra. Lo medido con tarjeta sigue siendo lo de arriba: 110,9 y 67,7, «merece la pena».
- **Sin comprobar**: el bloque libre con una tarjeta de verdad, ni la vuelta entera ni si 64 aguanta (a la salida nula le marca el paso un reloj del ordenador, no una tarjeta USB); la voz del Synthi en estas condiciones (era el ruido de prueba, con una carga fingida); los 10 minutos con 128 y 256; la aplicación 10 minutos en el banco; y otro ordenador menos holgado.
- La aplicación y el programa, los mismos que en W2a3: compilados del commit 815d62ea.

## La regla y cómo se mide

La lectura, puesta antes de medir, de pedir la nota a la tarjeta y frente a la aplicación de hoy: **«salto grande»**, la mitad o menos y ningún hueco en 10 minutos; **«merece la pena»**, una cuarta parte menos o más; **«no compensa»**, menos que eso. Con el bloque de 1024 forzado y con él libre, por separado.

Con la tarjeta, lo que se compara es **la vuelta entera** («de verdad, con la entrada dentro», en `design/tarjetas/LEEME.md`): lleva dentro la cola de la tarjeta, que es la misma para los dos y no la quita ningún programa. En el banco no hay tarjeta, y se compara **hasta dárselo a ella**; con la tarjeta, esa cifra se da también, al lado.

1. En el Linux del ordenador de clase, con la tarjeta y el 1024 forzado: aperturas alternas de la aplicación y de este programa. Graba `vuelta_linux.py` (`--entrada pw:…`, igual para los dos). Pide `design/tarjetas/vuelta_nativo.py`, que apunta la hora **antes** de escribir `ruido 0.03`, y con esa lista, `vuelta.py`.
2. En `banco_libre.sh`, con `--tarjeta tarjeta` y bloques de 64, 128 y 256, frente al navegador.
3. Diez minutos con el bloque más corto que vaya bien, `carga 25` y `carga 50`: `vuelta_nativo.py … --aguanta 600`, que contrasta los huecos con `pw-top` y con lo grabado.

Hecho todo: el punto 1 y los 10 minutos con la tarjeta, en W2a3; el resto, en W2a4 (arriba).

### Las órdenes de la sesión, en orden

Hechas allí enteras, las de la tarjeta en W2a3 y las del banco en W2a4. **Que nadie más use los puertos 9222, 9229 y 9333 mientras tanto**: otra prueba se conectó por el túnel a la aplicación que se medía y le cambió el perfil, y hubo que borrarlo y empezar de cero. **Tres cosas que fallaban**: `--tarjeta` quiere la descripción que da JACK, no el nombre del nodo (si no acierta, el programa dice cuáles hay); la aplicación no se cierra por su inspector, hay que cerrarla por su proceso y mirar que no queda; y el banco muere con la orden de `systemd-run` que lo arranca, así que esa orden tiene que seguir viva. Todo se copia a una carpeta de allí, `<c>`, y corre en la sesión gráfica, con los altavoces sin corriente.

- **Se lleva**: `design/tarjetas/` a `<c>/g`; `synthigme-sonido`, de `nativo/compilar.sh linux`; la aplicación sin empaquetar (`node scripts/build.mjs --outdir=…/dist-app`, con `package.json`, `electron/` y las dependencias, Electron incluido) y un Chromium. Allí hace falta `numpy`.
- **Una apertura** (cerca de 1 min): el que graba, `python3 g/vuelta_linux.py m/x --entrada pw:alsa_input.hw_U192k_0:capture_AUX --reloj 9555 --seg 150`; quien pide; al acabar, `touch m/x.fin`; y `python3 g/vuelta.py m/x x.json`, y lo mismo con `m/xm`.
  - Pide la aplicación: abierta con `--remote-debugging-port=9222`, y desde aquí, por el túnel, `APP=1 node design/tarjetas/vuelta.mjs 9222 x.json`.
  - Pide el programa: `python3 g/vuelta_nativo.py synthigme-sonido x.json --bloque 128 --tarjeta '<la descripción de la tarjeta>'`.

1. **Con la tarjeta** (unos 12 min): seis aperturas de cada uno, alternas.
2. **En el banco** (unos 25 min): `bash g/banco_libre.sh <c>/b arranca`, y cinco vueltas de aplicación, navegador (puerto 9333, sin `APP`) y programa con `--bloque` 64, 128 y 256 y `--tarjeta tarjeta`. Todo lleva delante `bash g/banco_libre.sh <c>/b con`, y el que graba, `--entrada '' --monitor tarjeta --tomas monitor_FL,monitor_FR`; solo se mira `m/xm`.
3. **Qué bloque aguanta** (unos 4 min), en el banco: `python3 g/vuelta_nativo.py synthigme-sonido m/c --bloque 64 --tarjeta tarjeta --aguanta 60 --carga 50`, y con 128 y 256.
4. **Los huecos** (unos 31 min): con el más corto que vaya bien, `--aguanta 600` con `--carga 25` y con `--carga 50`; y otros 600 con la tarjeta y `--carga 50`. La línea `hilos:` dice la prioridad: `FF` o `RR` es tiempo real; `TS`, no.
5. `bash g/banco_libre.sh <c>/b para`, borrar `<c>` y dejarlo todo como estaba.

**El guion, probado el 29-dic-2026** en un contenedor con PipeWire y salida nula: con el bloque de 128 encontró las 12 peticiones de 12. Con 64 y `carga 25`, 15 s, contó 133 saltos el programa y 117 cortes lo grabado, y el hilo iba sin tiempo real (`TS`): concuerda con que los huecos sean de eso, pero no lo demuestra.

## La voz (W2b1 y W2b1b): suena igual que la web

- `voz.h`: teclado → oscilador → filtro → envolvente, con el oscilador y el filtro de `design/motor-wasm/`. `fabrica.mjs` escribe `fabrica.h` con los números de la web y los mandos del patch; si la web los cambia, `npm test` lo dice.
- **Comprobado el 29-dic-2026** frente a los worklets de verdad, encadenados fuera del navegador (`igual.mjs`), con las mismas órdenes y los mismos números al azar. La regla, puesta antes: −120 dB del pico o menos en cada módulo, y la salida en trozos de 64, 100 y 480, idéntica a la de 128. **Sale idéntica, muestra a muestra**:

| Caso | Altura, puerta, oscilador | Corte y resonancia | Filtro | Envolvente | Salida |
|---|---|---|---|---|---|
| una corta; una larga con su caída; dos ligadas; repetida sin soltar del todo; las cuatro ondas; ataque y caída movidos | idéntico | idéntico | idéntico | idéntico | idéntica |
| el corte y la resonancia, con la nota sonando | idéntico | −555 dB | idéntico | idéntico | idéntica |

En la melodía de `melodia.mjs` (18,5 s, con más mandos) la salida da también lo mismo.

- **Lo que ha corregido la comparación**: el corte se adelantaba una muestra y la resonancia un bloque (con `setTargetAtTime`, al llegar aún vale lo de antes); los límites del oscilador, a mano, son ahora los del margen HI; y las teclas de fuera del teclado, que la web no toca, sonaban. Con el corte de antes, la prueba falla: no pasa por pasar.
- El patch de fábrica de W2b1 recortaba en el amplificador de la envolvente y pitaba; ahora lleva el corte a 5,4, la resonancia a 2 y el nivel del filtro a 7,5. No es un fallo del C++: la web, con aquellos mandos, hacía lo mismo.
- **Lo que no se ha comprobado**: con el navegador y la tarjeta por medio, nada (`igual.mjs` hace los `AudioParam` por la fórmula de la norma); a otra frecuencia que 48.000, tampoco.
- **Lo que la voz no lleva**: la constante más larga del corte cuando los valores llegan despacio (`suavizadoSegunLlegan`), y `sinMano`, el aviso de que un mando no lo mueve una mano: aquí los mueve siempre una, y entonces vale 0.
- El colchón es `Voz::una()`: calcula de 128 en 128 y solo al acabarse lo que hay. Por la cuenta, sin medir: una orden espera como mucho 128 − mcd(bloque, 128) muestras; con 64, hasta 64 (1,33 ms a 48 kHz); con 128 y 256, nada. Con 64, el gasto va a bloques alternos: uno calcula 128 y el siguiente nada. No darle al oscilador trozos de tamaño cambiante: `Mando::llenar` (oscilador.cpp) solo mira la primera y la última muestra, y puede dejar valores viejos en medio (leído, no reproducido).
- **Lo que gasta**: unos 63 µs de procesador por cada 128 muestras, el 2,4 % de lo que duran (`igual … medir`, cuatro veces, entre 62 y 63), con el ordenador cargado (11,7 de carga en 6 núcleos). En el programa, sin tarjeta y con bloques de 128, mediana del 1,6 %.
- Al volver al relleno, lo que sonaba cae con su caída y entonces la voz deja de calcularse. El relleno da lo mismo que antes, octeto a octeto.
- Compila para Windows, sin abrirlo allí. **Falta**: que alguien la oiga, y tocarla desde la ventana (W2b2).

    nativo/compilar.sh igual <carpeta> && node nativo/igual.mjs <carpeta>/igual         la tabla, módulo a módulo
    node nativo/melodia.mjs <carpeta>/igual <carpeta>                                   voz-web.wav y voz-programa.wav

## Tocarla desde la ventana (W2b2a)

Hecho el 29-dic-2026 (W2b2a1 y W2b2a2), con sus tests, y probado con Electron de verdad y la salida nula. El programa va dentro de los instaladores de Linux desde W2b2b1 (abajo); sin empaquetar, la opción solo sale con `SYNTHIGME_SONIDO`.

- **La opción**, en Ajustes → Audio y en el menú Audio, apagada de fábrica (`STORAGE_KEYS.SONIDO_NATIVO`). Sin el programa no hay ni fila. La une `setupSonidoNativo()` en `uiInitializer.js`; si el programa se cae o no arranca, se apaga y lo dice con el motivo.
- **Probarla**: `nativo/compilar.sh linux && node scripts/build.mjs --outdir=dist-app`, y `xvfb-run -a node design/nativo/ventana.mjs <carpeta>`. Comprueba que una tecla llega (las órdenes escritas y los bytes que lee el programa), que al recargar se va y arranca otro, que si se le mata la opción se apaga y avisa, y que al cerrar la aplicación, o al matarla de golpe, no queda ninguno (unos 50 ms).

- **El puente**, `electron/sonidoNativo.cjs`. Busca el programa en `SYNTHIGME_SONIDO` y, si no, en `resources/nativo/synthigme-sonido` (ahí lo deja `extraResources`, en `package.json`). Lo lanza con `--bloque 128` y lo de `SYNTHIGME_SONIDO_OPCIONES` (`--salida nada`), con el entorno de antes del multicanal. No está en marcha hasta que dice `listo` (5 s de plazo). Cuando se queda sin programa sin pedirlo, también si no arranca, da el motivo por `alCaer`, una sola vez; en español y tal como lo dice el programa. Al pararlo, `fin`, y al segundo se le mata; al salir de la aplicación se espera a que se vaya. Se para también al recargarse la ventana (`did-navigate`) o caerse su proceso. En `main.cjs`, las líneas con `sonidoNativo`; en la página, `window.sonidoNativoAPI`.
- **El desvío**, `desviar()` en `modules/keyboard.js`: solo cambia a dónde van `noteOn` y `noteOff`; la cuenta de teclas y la nota retenida, que comparte la sala, siguen igual. Lo pulsado al cambiar se suelta donde sonaba y no pasa al otro lado. Desviado, `_enviarMemoria()` manda la lista vacía.
- **Quien los une**, `src/assets/js/sonidoNativo.js`: `new SonidoNativo({ teclado, engine, alCaer })`, `encender()` (contesta si ha quedado en marcha) y `apagar()`. Con el altavoz en silencio, la llave apagada o el motor quitado, `nivel 0`; al volver, 0.2.
- **El programa de verdad**, sin tarjeta y llevado por el puente desde Node: `tests/nativo/puente.test.js`.
- **Sin comprobar**: cómo suena desde la ventana, con una tarjeta, y a la vez que el multicanal. La grabación no lleva esta voz.
- La tarjeta elegida en Ajustes no vale tal cual: el programa busca un trozo del nombre de JACK (`salida_jack.h:41-50`), y Chromium enseña otro.

### De la tecla de la ventana al programa (W2b2a3, 29-dic-2026): 3,2 ms, y la regla no se cumple

`design/nativo/tuberia.mjs` abre la aplicación, con el Synthi encendido, y pulsa 200 teclas separadas de 150 a 350 ms; `programa_de_mentira.mjs` apunta la hora de cada línea al leerla. Dos tandas, cada una con la aplicación recién abierta, en casa, sin tarjeta y con pantalla virtual (xvfb); los datos, en `design/nativo/tuberia-tanda1.json` y `tuberia-tanda2.json`.

| ms | Llegan | Mediana | 90 % | 99 % | Máximo | Carga de 5 min, antes y después |
|---|---|---|---|---|---|---|
| Tanda 1 | 200 de 200 | **3,22** | 3,43 | 4,10 | 4,32 | 1,83 y 1,57 |
| Tanda 2 | 200 de 200 | **3,17** | 3,48 | 4,16 | 15,86 (una sola) | 1,62 y 1,36 |

**La regla**, puesta de antemano: mediana de 2 ms o menos y el 99 % en 5 o menos. El 99 % entra; **la mediana, no**: no se cumple. No se ha tocado nada.

**Dónde se va** (medianas, iguales en las dos tandas):

| Tramo | ms |
|---|---|
| De nacer el suceso a que la página empieza a atenderlo | 1,05 |
| Dentro de la página, hasta que pide la nota | 1,5 |
| De la página al proceso principal, que la escribe | 0,45 |
| La tubería, hasta que el programa la lee | 0,15 |

- Lo propio de este camino, los dos últimos tramos, son **0,6 ms**. Los dos primeros van antes del desvío: la tecla los paga igual con el motor de la web, así que no quitan ventaja a uno frente al otro.
- **Dentro de la página** lo más probable es `rebuildKeyCache()` (`keyboardWindow.js`), que en cada pulsación vuelve a preguntar dónde está cada tecla: hacer esa misma lectura una vez más (`SONDA=1`) cuesta 2 ms. Probado después: abajo.
- **El primer tramo** es casi constante, y no se ha mirado por qué; puede ser en parte de `sendInputEvent`, con el que se pulsa.
- El máximo de la tanda 2 es casi todo de ese primer tramo (14,9 ms): la página estaba ocupada.
- **Los relojes** (`performance.timeOrigin + performance.now()` en los tres procesos), comparados antes y después de cada tanda: la ventana y el principal, iguales con ±0,12 ms de duda; el principal y el programa, a 0,002 ms. No cambia la lectura.
- **No se mide** lo de antes (el ratón o el teclado de verdad y el sistema) ni lo de después (la tarjeta), ni una nota que entre por MIDI, que no pasa por los dos primeros tramos de la misma manera.

**Después, sin medir todas las teclas en cada pulsación (W2b2a4, 29-dic-2026): 2,4 ms, y la regla sigue sin cumplirse.** Al pulsar se pregunta solo por la primera y la última blanca y por la tecla que sale; si alguna no está donde estaba, se miden todas (`teclaEn`, en `keyboardWindow.js`). Mismo guion, dos tandas antes y dos después:

| ms | Mediana | 99 % | Máximo | Dentro de la página (mediana) | Carga de 5 min, antes y después |
|---|---|---|---|---|---|
| Antes, 1 | 3,19 | 3,96 | 19,57 (una sola) | 1,52 | 0,88 y 0,76 |
| Antes, 2 | 3,18 | 3,91 | 4,03 | 1,53 | 0,93 y 0,82 |
| Después, 1 | **2,41** | 2,96 | 2,97 | 0,74 | 0,61 y 0,53 |
| Después, 2 | **2,44** | 3,23 | 3,87 | 0,74 | 1,48 y 1,29 |

- Era la causa, pero de la mitad: de los 1,5 ms de la página se van 0,8. Los otros 0,74 no se han mirado; lo más probable, sin probar, es que la página tenga la maquetación pendiente y la pague la primera pregunta, sea una o sean todas.
- Para llegar a 2 ms faltan 0,45. El tramo más largo es ahora el de antes de la página (1,05).
- Que acierta con el teclado movido, girado, ampliado o con teclas retenidas: `tests/ui/tecladoEnMueble.test.js` y, en navegadores de verdad, `design/mueble/probar_teclas_en_su_sitio.mjs` (Chromium, Firefox y WebKit, con ratón y con pantalla táctil emulada). En Chromium táctil, con la ventana boca abajo, a una tecla no le llega el toque, y antes del cambio tampoco: no se ha mirado.

## Dentro de los instaladores de Linux (W2b2b1)

- `npm run build:electron:linux` lo compila antes de empaquetar (`scripts/compilar-sonido.mjs`) y va a `resources/nativo/synthigme-sonido` en el AppImage y en el `.deb`; los de Windows no lo llevan. Sin g++, sin red para miniaudio o para otro procesador, no se construye nada y dice por qué. Lo fija `tests/electron/sonidoEnElInstalador.test.js`.
- **Lo mínimo que pide: glibc 2.35** (Ubuntu 22.04, Debian 12) y nada de libstdc++ ni libgcc, que van dentro; libjack y las de la tarjeta se buscan al arrancar. Antes pedía glibc 2.38 y la libstdc++ de GCC 13. Lo han bajado `glibc.h`, quitar `<iostream>` y `--gc-sections`. Para volver a mirarlo: `objdump -T synthigme-sonido | grep -oE 'GLIBC(XX)?_[0-9.]+' | sort -Vu | tail -1`.
- **Comprobado el 29-dic-2026**, con la salida nula: la voz, idéntica a la de antes muestra a muestra en los siete casos de `igual.mjs`; el programa arranca en contenedores de Ubuntu 22.04 y Debian 12; y la aplicación instalada, el `.deb` en Ubuntu 24.04 con el sandbox puesto y el AppImage sin él, pasa entero `APLICACION=<la aplicación> xvfb-run -a node design/nativo/ventana.mjs <carpeta>`: sale la opción, el programa arranca desde `resources`, le llega una tecla y no queda ninguno vivo.
- **Sin comprobar**: la aplicación entera en otro Linux que Ubuntu 24.04 y el del ordenador de clase (abajo).

### Con la tarjeta de verdad (W2b2b2c, 29-dic-2026): de la tecla al sonido, merece la pena

Ordenador de clase, Ubuntu 26.04, el AppImage entero, el bloque del sistema **forzado a 1024** y el programa de órgano abierto. Seis aperturas alternas, tres con la opción y tres sin ella, de 12 teclas (36 y 36, encontradas todas). En ms; cada apertura cuenta por su media:

| | Opción apagada: mediana (de - a) | Encendida: mediana (de - a) | Peor tecla |
|---|---|---|---|
| **De la tecla al sonido**, con los 11 que añade grabar por PipeWire | **110,8** (110,7 - 111,6) | **68,0** (67,8 - 71,9) | 122,1 y 80,8 |
| La misma, sin esos 11 (medidos en F3b, no aquí) | 99,8 | 57,0 | 111 y 70 |
| Hasta dárselo a la tarjeta | 54,0 (53,9 - 54,8) | 11,2 (11,0 - 15,1) | 65,3 y 24,0 |

- **La lectura, con la regla: «merece la pena»**, 43 ms menos: un 39 %, o un 43 % sin los 11. **No es «salto grande»**: pedía la mitad.
- **Los huecos**: 10 minutos tocando con la opción y la ventana a la vista, 1523 teclas y todas llegadas: **ninguno** (0 saltos y 0 bloques tarde de 28.129, 0 faltas en `pw-top`, 0 en el motor de la web). Aquí no se grabó: son las cuentas del programa y del sistema.
- **Cuadra con lo de antes**: W2a3, sin la ventana, dio 110,9 y 67,7. De la ventana al programa se esperaban 3,2 ms más (W2b2a3) y salen 0,3. Lo supuesto: se pierden en el azar de dónde cae cada tecla dentro del bloque de 21 ms, que mueve casi 2 ms la media de 12.
- **Cómo está medido**: desde la hora del suceso en la página (la tecla se pulsa con el ratón, desde el guion) hasta que la nota pasa del 30 % de su pico en lo que se da a la tarjeta, quitado lo que tarda la propia voz en llegar ahí. No incluye lo que tarde un teclado MIDI. La nota se cuela demasiado baja en las entradas para verla en todas, así que la parte de la tarjeta sale de un ruido conocido al final de cada apertura: **56,8 ms en las seis**, con la opción y sin ella, con los 11 de grabar dentro. La cifra entera es la suma de las dos.
- **El umbral**: el programa de órgano sopla siempre a unos −42 dBFS y rozaba el límite de silencio del guion. Se cambió antes de la tanda, igual para los dos: el fondo, por debajo de la mitad del umbral que se mira. Con el del 10 %, sin la opción se quedan en 11 de 12 y da lo mismo (menos de 0,6 ms).
- **El «Bus error» al cerrar era del guion**: Chromium borra su propio entorno, el guion no reconocía el proceso principal y mataba solo al que monta el AppImage. Con TERM, la aplicación pregunta si salir, y espera.
- **Solo cabe una aplicación abierta**: la segunda no arranca (puerto 49371 ocupado) y saca un aviso, en inglés aunque el sistema esté en español.
- **Sin comprobar**: que la oiga alguien; con el bloque libre y la tarjeta; con un teclado MIDI.
