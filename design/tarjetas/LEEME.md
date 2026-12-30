# Probar con tarjetas de sonido de verdad

En un Windows con una tarjeta de 4 entradas y 4 salidas y un cable virtual de 16 canales (VB-Cable), manejado a distancia.

- **`picos.ps1 [segundos]`**: lo más fuerte que ha pasado por cada canal de cada tarjeta, salidas y entradas. Funciona por ssh, sin ventanas. En Windows la tarjeta de 4 sale como tres salidas
  (1-2, 3-4 y 1-4) y tres entradas: los cuatro canales a la vez solo los da la 1-4.
- **El cable de 16 canales** sirve para ver 16 salidas sin que suene nada: lo que entra por «CABLE In 16ch» sale por «CABLE Output».
- **Antes de nada, mirar si alguien lo está usando**: si `picos.ps1` da señal en la salida, alguien está tocando, aunque los altavoces estén apagados (con cascos). Entonces, ni ventanas, ni carga, ni reiniciar.
  Lo que se lanza en el escritorio con una tarea programada abre una ventana un instante y le quita el teclado a lo que haya delante.

## Con un navegador de allí

Los guiones corren en el ordenador de trabajo y manejan, por un túnel de ssh, un navegador abierto allí sin ventana. Todo va con la salida general casi muda (se mide, no se escucha).

1. **Abrirlo**: `abrir.ps1 edge|firefox <puerto>`, y por ssh `-L <puerto>:127.0.0.1:<puerto>`. Tiene su perfil, en `%TEMP%\p1`, y se cierra al aparecer `<perfil>.fin`.
   **En la sesión del escritorio** (con una tarea programada y una por navegador), no en la de ssh: por ssh, Windows no deja usar el micrófono («Permission denied by system») y no hay entradas.
2. **`salidas.mjs`**: por Ajustes › Audio, elige cada tarjeta y conecta las 16 salidas una a una; dónde llegan lo dice `picos.ps1`. Con `ENTRADA=`, las entradas.
3. **`tutoriales.mjs`**: los tutoriales con «Hazlo por mí» en Firefox. En Edge, `design/tutoriales/publicado.mjs` con `CDP=`.
4. **`rendimiento.mjs`**: lo que gasta el hilo de audio con los montajes de `design/coste`, y los cortes. El gasto lo da `hilos.ps1`; en Linux, `hilos.sh`. Con `app`, la aplicación ya abierta.
5. **`latencia.mjs`**: pulsa «Buscar la mejor para este aparato» las veces que se diga y deja sonando un sonido con lo propuesto y con el escalón de debajo, contando huecos. Lo medido, en `design/coste/LEEME.md`.
6. **`adelanto.mjs`**: cuánto dura la vuelta del hilo del sonido en Firefox y con cuánto adelanto deja de saltar una rampa. La tarjeta se elige al abrirlo: `abrir.ps1 firefox <puerto> '<salida>'`.
7. **`vuelta.ps1`, `vuelta.mjs` y `vuelta.py`**: lo que tarda **de verdad**, y no lo que se declara. Abajo.

- **Lo que aún no está publicado**: servir `docs/` en casa y abrirlo allí por un túnel inverso (`-R`), con `WEB=http://127.0.0.1:<puerto>/`.
- **Firefox se maneja por WebDriver BiDi**, que admite una sola sesión, y no hace sonar nada sin un clic de verdad antes.
- **Medir cualquier cosa sin comprobar que está pasando no vale**: una medida de gasto con 0 pines puestos daba 4 % y parecía buena. `rendimiento.mjs` cuenta los pines.

## Lo que tarda de verdad, en Windows

Sin cable: **la salida se cuela dentro de la tarjeta en sus entradas**, a unos −90 dB, y siempre con el mismo retardo. `vuelta.ps1` graba una entrada con la hora de alta resolución y da esa hora por http; `vuelta.mjs`
pide a un navegador un segundo de ruido conocido; `vuelta.py` lo busca en lo grabado. Hace falta sacar el ruido a −30 dBFS (a −40 no se ve): **altavoces sin corriente, y nadie con cascos**. Con un cable, lo mismo y más bajito.

    vuelta.ps1 mide <prefijo> -Modo nada -Reloj 9555 -Seg 200      allí; acaba al aparecer <prefijo>.fin
    node design/tarjetas/vuelta.mjs 9333 peticiones.json           aquí, con abrir.ps1 (y -Mas '<opciones de Chromium>')
    python3 design/tarjetas/vuelta.py <prefijo> peticiones.json

Medido el 29-dic-2026: Edge 159, la interfaz USB de 4 y 4 con el controlador de su fabricante, a 48000, y el programa de órgano abierto. De pedir la nota a tenerla grabada, media de 12 peticiones por tanda (14 la sonda):

| | Declara (`outputLatency`) | Colchón que dice | De verdad, con la entrada dentro | Huecos |
|---|---|---|---|---|
| **Edge como hoy** (7 tandas; dos, con el Synthi publicado) | 42 | 10 | **57** (56,6-58,3) | 0 |
| Pidiendo un colchón de 3 ms | 42 | 10 | 56 | 0 |
| `--audio-buffer-size=` 128 (dos), 240 y 256 | 42 | 10 | 57, 56 y 57: **no hace nada** | 0 |
| `--enable-exclusive-audio`, solo y con 144 | 128 y 129 | 5,3 y 3 | **118 y 123: el doble** | 0 |
| La sonda, sin navegador, por el camino normal | | | 46 | |
| La sonda, en exclusivo, con 144, 256 y 480 muestras | | | **13**, 16 y 23 | |
| Cable virtual, Edge como hoy (y el Synthi) | 55 | 10 | 120 (120) | 0 en la vuelta |
| Cable virtual, colchón de **2,6 ms** (y el Synthi) | 16 | 2,7 | **65 (68)** | `ritmo`: 0 en 90 s; con el Edge en un solo hilo, 1 (1,6 ms) en 90 s; dos al arrancar |

- **Ninguna opción de Chromium baja nada con esa tarjeta.** Lo que sí baja, donde el controlador deja, es pedir desde la propia web un colchón **numérico** de 2,6 ms: no hace falta la aplicación de escritorio.
- **Cuánto es la entrada: entre 0 y 8 ms** (deducido). Grabar por el camino normal o en exclusivo da lo mismo, porque se cuenta desde que llega la última muestra. Y las tres vueltas en exclusivo son un bloque y medio más 8 ms fijos, que
  llevan dentro el USB y los conversores en las dos direcciones. Así, **de pedir la nota a que salga por la tarjeta hay de 49 a 57 ms**, contando la espera al bloque siguiente. Lo que se tarda en llegar de la tecla a la petición no está medido.
- **Por qué los bloques cortos no hacen nada**: el controlador solo ofrece a Windows bloques de 480 (`vuelta.ps1 info`), y el camino corto (IAudioClient3) no puede ir por debajo. La opción sí llega al proceso de sonido: se ha mirado.
- **Por qué el exclusivo empeora**: Chromium lo pide en coma flotante y la tarjeta en exclusivo solo admite enteros de 24 o 16 bits. Lo más probable es que caiga al camino viejo de Windows (leído en su código, sin verlo en marcha). **El colchón que
  dice entonces, 3 o 5 ms, es mentira.**
- **El camino corto lo usa Chromium solo si se le pide un número igual o menor que el mínimo del controlador**; con «interactive», nunca. «CABLE In 16ch» no lo dio, aunque declara el mismo mínimo, y tampoco devolvía el sonido: sin buscar por qué.
- **Sin probar**: Electron en Windows (es el mismo código, pero no se ha abierto), una tarjeta de verdad que admita bloques cortos, y nada de más de 90 s a 2,7 ms.
- **Propuestas, sin hacer**: (1) un escalón «mínima» de 2,6 ms por debajo de «interactive», que en las tarjetas que no lo dan se queda en 10 como hoy, y que la prueba de Ajustes lo mida; (2) con esta tarjeta, solo ganaría una salida propia del escritorio en
  exclusivo, fuera de Chromium: hasta unos 33 ms menos, a cambio de que esa salida deje de sonar para los demás programas; (3) ver qué bloque da con el controlador genérico de Windows, que es configuración del ordenador y lo decide Carlos.

## Lo que tarda de verdad, en Linux

El mismo ordenador y la misma tarjeta, con la misma fuga (ruido a −30 dBFS, **altavoces sin corriente**). `vuelta_linux.py` hace allí lo de `vuelta.ps1`; `vuelta.mjs` y `vuelta.py` son los mismos.

    python3 vuelta_linux.py <prefijo> --reloj 9555 --seg 200         allí, en la sesión gráfica; acaba al aparecer <prefijo>.fin
    pw-jack python3 vuelta_linux.py <prefijo> --sonda 14 --nivel .03   allí: el suelo, por JACK y sin navegador
    node design/tarjetas/vuelta.mjs 9333 peticiones.json             aquí, por el túnel; la aplicación, con APP=1 y su puerto, y CANAL=4 con los 16
    python3 vuelta.py <prefijo> peticiones.json                      la vuelta entera; con <prefijo>m, solo hasta que PipeWire se lo da a la tarjeta
    python3 vuelta_nativo.py <synthigme-sonido> peticiones.json      allí: lo de vuelta.mjs, con el programa de nativo/ en vez de un navegador
    python3 vuelta_nativo.py <synthigme-sonido> <prefijo> --aguanta 600 --carga 25    allí: los huecos en ese tiempo, contados de tres maneras, y con qué prioridad corre

**Medido con el programa de `nativo/`** (W2a3, 29-dic-2026; 1024 forzado, seis aperturas de cada, alternas, por PipeWire, con sus 11 ms dentro). Medias de cada apertura, en ms. La aplicación: 111,3, 109,6, 110,4, 107,6, 114,5 y 111,7; el programa: 70,4, 68,6, 66,5, 68,7, 66,8 y 65,2. Hasta la tarjeta: 54,6, 52,9, 53,8, 50,9, 57,8 y 55,0; y 13,8, 11,9, 9,8, 12,0, 10,1 y 8,5. Por la salida corriente, el programa: 65,7, 67,9 y 65,5. La lectura, en `nativo/LEEME.md`.

`voz_tarjeta.py toca …` y `mira …`: la voz del Synthi por la tarjeta, frente a la calculada.

`vuelta_nativo.py` pide el mismo ruido, al mismo nivel, las mismas veces y con las mismas esperas que `vuelta.mjs`, y graba el mismo `vuelta_linux.py`. **Lo que no es igual**: la hora se apunta en el propio ordenador, sin la ida y vuelta por http con que se ajusta el reloj de una página (unas décimas de ms), y va antes de escribir en la tubería, que queda dentro de la cuenta.

**Medido** el 29-dic-2026: Ubuntu 26.04, PipeWire 1.6.2, Chromium 156 sin ventana y Electron 45, a 48000, el programa de órgano abierto y **el bloque del sistema forzado a 1024** (21,3 ms). Media de 12 peticiones por tanda, en ms:

| | Declara (`outputLatency`) | Hasta darlo a la tarjeta | De verdad, con la entrada dentro | Huecos |
|---|---|---|---|---|
| **Navegador como hoy** (2 tandas) | 72-80 | 55 y 54 | **101 y 100** | 0 |
| **El Synthi publicado** (2) | 72 | 53 y 51 | **99 y 91** | 0 |
| Pidiendo un colchón de 2,7 (3; una, el Synthi) o de 5,3 (2) | 72-80 | 53-55 | 100, 100 y 93; 101 y 100: **no hace nada** | 0 |
| `PIPEWIRE_LATENCY=128/48000` | 72 | 52 | 98: nada | 0 |
| `PULSE_LATENCY_MSEC` 10 y 30 | 80 y 88 | 52 y 65 | 98 y **110: peor** | 0 |
| `--audio-buffer-size=128` (3; una, con colchón de 2,7) | 72-80 | 47, 44 y 47 | **93, 90 y 93** | 0 |
| Las dos: 128 y `PULSE_LATENCY_MSEC=10` (2) | 72 | 45 y 44 | 90 y 90 | 0 |
| **La aplicación, en estéreo** (2) | 72 | 54 y 54 | **93 y 93** * | 0 |
| La aplicación, con 128 y `PULSE_LATENCY_MSEC=10` (2) | 79 | 46 y 45 | 85 y 85 * | **2 y 1 en unos 20 s** (en otra pasada, 5 y 3) |
| **La aplicación, con los 16** (2; la primera, con 7 peticiones de 12) | 40 | 76 (la segunda) | **118 y 116** * | 0 |
| La sonda por JACK, sin navegador | | 10-13, que es esperar al bloque | 56 y 53 | |

\* La aplicación tiene abierto el micrófono, y la entrada hubo que leerla por PipeWire: se le han quitado 11 ms, que es lo que añade ese camino (la sonda, de las dos maneras: 39,9 y 50,9).

**La cola de la tarjeta cambia de una vez a otra**: de dárselo a grabarlo hay 46 ms en unas tandas y 40 en otras, y no depende del navegador (la sonda da lo mismo). El controlador lo declara bien: de 2.030 a 1.740 muestras por delante de cada bloque nuevo, 42 y 36 ms.
De ahí los 101 y los 91. No se ha buscado por qué cambia.

**De dónde salen los 100** (deducido, restando lo medido): unos 11 de esperar al bloque siguiente, unos 43 entre Chromium y su colchón en PipeWire, y de 40 a 46 de la tarjeta (de ellos, 11 son los paquetes de USB ya enviados y 11 el margen de 512 que PipeWire pone a esta clase de tarjetas; los conversores y la entrada, unos 4).

**La aplicación, con `--audio-buffer-size=128` solo** (F3c, 29-dic-2026; mismo ordenador, bloque forzado a 1024, sin `PULSE_LATENCY_MSEC`; aperturas alternas de la misma aplicación, sin empaquetar). Media de 12 peticiones por apertura, en ms:

| | Hasta darlo a la tarjeta | De verdad, con la entrada dentro * | Huecos al encender | Huecos después, con `ritmo` |
|---|---|---|---|---|
| **Estéreo, como hoy** (2 aperturas; los huecos, en 7) | 53 y 54 | **99 y 100** | en 1 de 7 (uno, de 10,7 ms) | **0 en 1.050 s** |
| **Estéreo, con 128** (2; los huecos, en 7) | 44 y 46 | **89 y 92** | **en las 7**, de 1 a 3, de 2,7 ms cada uno | **3 en 1.050 s**, sueltos, de 2,7 ms |
| Los 16, como hoy (2) | 77 y 77 | 125 y 122 ** | 0 | 0 en 180 s |
| Los 16, con 128 (2) | 69 y 68 | 114 y 114 ** | 3 y 4, en dos veces (segundos 9 y 16) | 0 en 180 s |

\* Con los 11 ms de leer la entrada por PipeWire ya quitados, como arriba. \*\* Con los 16 la fuga se veía peor: 8, 7, 7 y 12 peticiones de 12.

- **¿Quita los 9 ms? Sí**: de 8 a 11, en las dos columnas y también con los 16.
- **¿Los huecos son solo del arranque? No del todo.** Los del arranque caen siempre hacia el segundo 8 o 9 del contexto, antes de pedir ningún sonido en las aperturas de solo `ritmo`: ahí no se oyen. Después hubo tres, a los 57, 60 y 72 s, en tres aperturas de 90 s de las cinco; en las dos de 300 s, ninguno.
  Son pocos: tres contra ninguno, en el mismo tiempo, todavía podría ser casualidad.
- **En Linux el sonido no va en un proceso aparte**: lo lleva el principal, que es el que tiene el interruptor. Se ve en lo que pide a PipeWire: `node.latency` 256 en vez de 512, y `baseLatency` 2,7 en vez de 10,7.
- **Recomendación: no ponerlo de fábrica.** Un bloque perdido cada varios minutos es un posible chasquido, y son 9 ms de 99. Si se quiere, **ofrecerlo en Ajustes, solo en Linux y apagado**, avisando de que hay que volver a abrir la aplicación.
- **Sin probar**: si esos huecos se oyen; con el bloque del sistema libre, que es lo corriente (deducido: menos margen, y puede haber más); con otra tarjeta; tocando el teclado a la vez, o con sonidos más pesados que `ritmo`.

**Sin el bloque forzado**: medido en un PipeWire aparte, en ese mismo ordenador y con salida nula (`banco_libre.sh`), así que sin la cola de la tarjeta:

| Hasta darlo a la tarjeta | Forzado a 1024 | Libre | El bloque que queda |
|---|---|---|---|
| Como hoy | 55 (con la tarjeta de verdad, 54) | **38, 38; el Synthi, 38** | 512 |
| Colchón de 2,7 | | 38: nada | 512 |
| `PULSE_LATENCY_MSEC=10` | | 37 | 256 |
| `--audio-buffer-size=128` | | **27 y 27** | 256 |
| Las dos | 47 | 27 y 26 | 256 |

`ritmo` en ese banco, 90 s cada vez: **0 huecos** como hoy, con 128 y con las dos cosas; con las dos, uno antes de empezar a contar. Era el navegador, no la aplicación, y con una salida nula, que no es una tarjeta.

La aplicación en ese banco, medida después (W2a4): 37,0, como el navegador, que dio 37,1; el programa de `nativo/`, de 2,1 a 8,2 según el bloque. En `nativo/LEEME.md`.

- **El bloque está forzado en dos sitios**: `clock.force-quantum` y la variable `PIPEWIRE_QUANTUM=1024/48000` de la sesión, con la que cada programa que se abre lo vuelve a forzar. Quitar solo el primero no serviría.
- **Qué merece la pena, sin hacer nada todavía**: (1) en la web, nada: en Linux, Chromium no baja de 512 se le pida lo que se le pida; (2) **en la aplicación, `--audio-buffer-size=128` solo en Linux**: 9 ms menos con el bloque forzado y 11 con él libre, pero en la aplicación
  hay huecos, y no solo al arrancar (F3c, arriba): como mucho, ofrecerlo; (3) lo que más baja es **soltar el bloque de 1024: 17 ms, y 28 con lo anterior**. Es configuración de ese ordenador, la necesita el programa de órgano, y lo decide Carlos; en un Linux corriente ya está suelto.
  `PULSE_LATENCY_MSEC` y `PIPEWIRE_LATENCY`, no.
- **Sin probar**: el bloque libre con la tarjeta de verdad (la suma daría unos 78 como hoy y 67 con 128, si la cola no cambia; con bloques menores podría bajar); el margen de 512 de PipeWire, que también es del sistema; Firefox; y de la tecla a la petición.
- **Con `pw-top`, los programas enseñan el bloque que piden, no el que hay**: manda el de la tarjeta.

## En un portátil con Linux: la aplicación y el programa de sonido

29-dic-2026 (W2c2a, W2c2b y W2c2c de `CADENA-2.md`, donde están las reglas). La tarjeta de dentro, a 48 kHz y con el bloque de PipeWire libre; la aplicación, empaquetada. «El programa» es el de `nativo/`, que abre la aplicación.

**Diez minutos tocando sin parar**, con la tarjeta de verdad y el altavoz mudo. La carga es fingida: lo que gastaría el instrumento entero, en % de cada bloque.

| | Huecos |
|---|---|
| El programa, bloque de 128, carga 25 | 0 |
| El programa, bloque de 128, carga 50 | **2 la primera vez** (uno, de 2,7 ms) y 0 la segunda |
| La aplicación con `--audio-buffer-size=128`, un sonido muy ligero (el hilo del sonido, al 13 % de un núcleo) | 0, y 7 al abrir |
| El programa, bloque de 256, carga 50, dos veces (30-dic-2026) | **0 y 0**; gasto, 50 %, lo peor 54 |
| La aplicación con `--audio-buffer-size=128` y `organo` (el hilo del sonido, al 21 %; 30-dic-2026) | **0**, y 9 al abrir |

**De la tecla al sonido**, con la tarjeta y el micrófono, media de tres aperturas de 12 teclas, en ms: el programa, 15,4; la aplicación de ahora, 58,9; la web, 57,9; la aplicación con bloques de 128, 37,1.
**Con una reserva**: al abrir el micrófono todo pasa a bloques de 256, así que solo la última se midió con el suyo. La aplicación de ahora y la web van a 512, y el programa, a 128. No se ha repetido.

**Solo hasta dárselo a la tarjeta, en silencio**, por un sumidero nulo y cada una con su bloque. Una apertura de cada, media de 12 teclas:

| | Bloque | ms |
|---|---|---|
| El programa | 128 | 6,4 |
| El programa, con `--bloque 256` | 256 | **10,2** |
| La aplicación de ahora | 512 | 39,1 |

- **El sonido pesado**: `organo` gasta el 21,1 % de un núcleo en el hilo del sonido, y `ritmo`, el 20,2 (60 s de cada uno, con bloques de 128). Son casi iguales, y los otros doce no se han medido ahí. Ningún hueco en esos 60 s; al abrir, 7 y 10.
- **Pedir otro bloque sin recompilar**: `SYNTHIGME_SONIDO_OPCIONES="--bloque 256"`. Va detrás del 128 que pone la aplicación, y vale el último.
- **Sin medir**: con 256, la parte de la tarjeta.

## La aplicación, en un Linux de allí

**`aplicacion.mjs`** lo recorre entero: estéreo, multicanal por Ajustes, la reapertura, las 16 tomas, el desfase, la tarjeta y las 12 entradas. Lo medido, en `MULTICANAL-WEB.md`, «Con una tarjeta de verdad».

- **Abrirla en la sesión gráfica**, que tiene el sonido y la pantalla: `systemd-run --user --machine=<usuario>@`, con `DISPLAY` y `XAUTHORITY`, y `-p ExitType=cgroup` para que siga viva al reabrirse.
  Con `--remote-debugging-port` y `--inspect`, y los dos puertos por el túnel.
- **Al reabrirse sola, el puerto del navegador se queda mudo**: lo hereda la copia que se cierra. No es un fallo de la aplicación. Se comprueba por el inspector y, para seguir, se abre otra.
- **Tras 30 s de silencio exacto, Chromium suelta la tarjeta** y va con un reloj propio. Medir entonces, por ejemplo el tamaño del bloque, no dice nada: hace falta que algo suene.
- **`pw-cat` 1.6 no graba coma flotante en `.wav`**: `--raw`. Y las salidas nacen en silencio: hay que abrirlas.
- **MIDI**: la aplicación ve los aparatos del sistema, y con «MIDI Learn» una nota de prueba hunde y suelta la tecla. La primera nota, la que asigna, no suena.
- **OSC**: salir, sale siempre. Lo que entra de otro aparato pide el puerto 57121/udp abierto en el cortafuegos, si lo hay; lo que responde por el mismo camino pasa igual.
- **`latencia_app.mjs`** la cierra y la abre con cada colchón, con los 16 o en estéreo, y mira las tomas, el desfase, lo que tarda (con `reloj.py` allí), la prueba de Ajustes y `ritmo`. **`aplicacion.mjs` ya no vale para los tonos**: los mete en los canales de salida, que sin ningún pin están desenchufados, y no sale nada; lo de activar el multicanal sigue valiendo.
- **Una grabadora, con un nombre nuevo cada vez**: la regleta de la aplicación recuerda los cables por nombre y se los vuelve a poner a la siguiente que se llame igual («File exists», y notas de más).
- **`getOutputTimestamp`, con los 16, se va más de medio segundo**: no sirve para medir después de cambiar de tarjeta.
- **Compilar el AppImage en el propio ordenador** son unos segundos y no espera el turno de casa: llevar el árbol, `node` y las cachés de Electron y electron-builder a `/tmp`, con un `npx` de tres líneas.
