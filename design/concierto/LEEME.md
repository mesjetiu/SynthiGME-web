# El concierto, probado

`probar.mjs`, `otros.mjs` y `escritorio.mjs`: el modo concierto (varios dedos, desplazamiento bloqueado). `sala_tocando.mjs`: esto otro.

## `sala_tocando.mjs`: varias personas tocando, y suena un solo ordenador (28-dic-2026)

Un Chromium con el Synthi encendido y un sonido abierto, y de uno a cuatro navegadores más en su sala con el Synthi **apagado**, que es la forma de ir en «solo mandos»: el motor parado, sin sonido. Cuenta los huecos del que suena y
dice qué se tocaba en el medio segundo de antes, y quién.

**Tres modos**, para saber qué cuesta cada cosa: `solo` (sin sala), `sala` (con los demás dentro y quietos) y `tocando` (todos, también quien está ante el que suena; `PROPIO=0`, menos ese).

**Lo que se toca.** Cada mano, 20 gestos por minuto (`POR_MINUTO`): arrastrar un mando de oscilador, filtro o salida y devolverlo a su sitio (45 de cada 100), una frase de tres notas (25), poner un pin y quitarlo a los 2-6 s (20) y dar una vuelta
al joystick (10). Quitar el pin se apunta aparte: por eso salen algunos gestos más. Cada 40 s (`CADA_CARO`), algo caro, por turno: abrir y maximizar una ventana, parar o arrancar el secuenciador, abrir otro sonido y volver al de antes.
Todo va con semilla (`SEMILLA`): la misma lista de gestos, a las mismas horas. `GESTOS=girar,pin` deja solo esos.

**Lo que dice, cada minuto:**

- **Huecos**, contados por el navegador (`playbackStats`, como en `design/coste/huecos.mjs`): bloques perdidos y en cuántas veces, y cuántas de ellas con sonido en ese momento.
- **Colchón peor**: el que más tarde ha acabado de calcularse, sobre lo que se le permite; al 100 % se pierde. Sale de la hora de cada bloque (`design/coste/oye.mjs`). Con una tarjeta de verdad la reserva puede ser otra: ahí manda la cuenta
  de huecos, y esto solo sirve para comparar minutos.
- **Cuánto de su tiempo ocupa el sonido**, y lo más que se ha atascado la página.
- La CPU del que suena, de los que tocan y de los demás (`compañía`), en tanto por ciento de un núcleo. Solo de este ordenador.

**Al acabar**: por cada gesto, en cuántos huecos estaba y en cuántos estaría **por casualidad**, que con varios tocando siempre hay alguien haciendo algo: solo es sospechoso si lo primero pasa claramente de lo segundo. Y si los aparatos han
quedado iguales, las caídas de conexión y la memoria del que suena, recogida la basura.

**Acaba con 3** si algo no se ha medido, y dice qué: página o navegador caídos (y si el sistema ha matado procesos por falta de memoria), sala sin formar, sonido parado, un minuto entero en silencio, cuenta que no está o no cuadra, un gesto que
no se hace. Con huecos acaba con 0: eso es un resultado.

### Pasarlo con otro ordenador haciendo de el que suena

En el otro, un Chromium, Chrome o Edge **148 o posterior**, con un perfil vacío, y sin cerrar ni tapar su ventana:

    chrome --remote-debugging-port=9333 --user-data-dir=<carpeta vacía> --autoplay-policy=no-user-gesture-required \
      --enable-blink-features=AudioContextPlaybackStats --disable-features=WebRtcHideLocalIpsWithMdns \
      --disable-background-timer-throttling --disable-renderer-backgrounding --disable-backgrounding-occluded-windows about:blank

Desde el que tiene el repo, un túnel con los dos sentidos: el navegador del otro hacia aquí, y la web y el relé de aquí hacia el otro (el sonido pide `https` o `127.0.0.1`):

    ssh -N -L 9333:127.0.0.1:9333 -R 8765:127.0.0.1:8765 <el otro>

Y, con el túnel puesto:

    node design/concierto/sala_tocando.mjs <salida>.val validar
    CDP=http://127.0.0.1:9333 PUERTO=8765 node design/concierto/sala_tocando.mjs <salida>.jsonl validar
    CDP=http://127.0.0.1:9333 PUERTO=8765 TOCAN=3 COLCHON=100 node design/concierto/sala_tocando.mjs <salida>.jsonl solo,sala,tocando 10
    CDP=http://127.0.0.1:9333 PUERTO=8765 TOCAN=3 COLCHON=100 TROZOS=3 node design/concierto/sala_tocando.mjs <salida>.jsonl tocando 20

La misma orden, repetida, sigue por donde iba: lo acabado y bueno no se repite. Luego, con otros colchones (`COLCHON=75`). Para saber de qué gesto es un hueco, `GESTOS=` con uno solo. Si la sala no se forma por el túnel, `PUBLICO=<dirección de
la web publicada>` en vez de `PUERTO`: usa los relés de siempre.

### Lo estrenado (28-dic-2026)

En un PC sin tarjeta de sonido ni gráfica, muy ocupado con otras cosas, para ver que el guion va; **no es una medida del Synthi**. `validar`, entero: tres parones provocados, los tres vistos a su hora y con su culpable, y ningún hueco más;
una página caída y el sonido parado, dichos y con mal final. Tres minutos de cada modo con dos que tocan, dos minutos de `solo` y de `tocando` con el que suena por CDP (en el mismo ordenador y sin ventana), y diez con tres que tocan, 976
gestos: acaban enteros, con los aparatos iguales. El navegador pone al día su cuenta una vez por segundo: la hora de cada hueco sale de los bloques, no de ella.

Con `FRENO=4 DESPEJA=1`, un minuto de cada: salen huecos y se cuentan, también con nadie tocando. Ahí se vio que:

- el colchón peor puede quedarse algo corto (92 % en un minuto con huecos): sirve de aviso, y la cuenta es la de huecos;
- un atasco largo sale en varias líneas seguidas, a veces con la misma hora: son el mismo;
- con freno, lo que gasta el propio freno va sumado a «tocan».

**Sin probar**: el túnel y otro ordenador, el Chromium con ventana, `PUBLICO`, `TROZOS`, `validar` por CDP y cuatro que tocan.

### Lo que no cubre

- **La Wi-Fi de una sala de verdad**: aquí los que tocan están en el mismo ordenador, o en la misma red. Ni tabletas ni móviles, ni otros navegadores.
- **Los dedos**: los gestos se hacen dentro de la página, sobre el mando, sin pasar por la vista ni por el zoom. Los deslizadores van a pasitos, no arrastrados. Las notas entran como las de un teclado MIDI.
- Mover la vista, cargar un patch propio, grabar, entrar y salir gente a mitad.
- La culpa es por coincidencia en el tiempo: dice qué mirar, no qué lo causa.
- El freno (`FRENO=4`) solo vale si el que suena está en el mismo ordenador que el guion. Sin él, los que tocan le quitan sitio: es otra carga que la de un concierto, donde cada uno trae su aparato.
