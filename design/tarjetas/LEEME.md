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
