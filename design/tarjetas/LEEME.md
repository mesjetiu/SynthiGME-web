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

- **Lo que aún no está publicado**: servir `docs/` en casa y abrirlo allí por un túnel inverso (`-R`), con `WEB=http://127.0.0.1:<puerto>/`.
- **Firefox se maneja por WebDriver BiDi**, que admite una sola sesión, y no hace sonar nada sin un clic de verdad antes.
- **Medir cualquier cosa sin comprobar que está pasando no vale**: una medida de gasto con 0 pines puestos daba 4 % y parecía buena. `rendimiento.mjs` cuenta los pines.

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
