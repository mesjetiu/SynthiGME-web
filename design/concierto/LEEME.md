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

## `crece.mjs`: ¿crece algo sin parar al tocar mucho rato? (28-dic-2026)

**Con el Synthi sonando, no. Apagado, sí, pero se limpia al encender.** En diez minutos con tres tocando, los nodos de audio del que suena habían pasado de 186 a 309 y los de la página de 32.084 a 40.822. Repetido cada gesto por separado cientos de veces y contando con la basura recogida, lo del que
suena sube al principio y se queda quieto. No se ha tocado nada en el Synthi.

| Gesto (veces) | Nodos de audio: antes → a la mitad → al final | Lo que crecen por cada cien, en la segunda mitad |
|---|---|---|
| nada (30 s) | 183 → 183 → 183 | 0 |
| el mismo mando (300) | 183 → 187 → 187 | 0 |
| mandos al azar (300) | 183 → 227 → 227 | 0 |
| el mismo pin, poner y quitar (300) | 183 → 187 → 187 | 0 |
| pines al azar (1.000) | 183 → 312 → 312 | 0 |
| frase en un teclado (300) | 183 → 193 → 193 | 0 |
| joystick (300) | 183 → 183 → 183 | 0 |
| ventana, maximizar y cerrar (120) | 183 → 183 → 183 | 0 |
| secuenciador, arrancar y parar (120) | 183 → 183 → 183 | 0 |
| otro sonido y volver (48) | 183 → 202 → 202 | 0 |
| **En sala, con otro aparato**: mandos (300), pines (480), teclado (300), joystick (180), sonidos (48), el mismo mando (480) | lo mismo que sin sala | 0 |
| **Synthi apagado**: mandos al azar (300) | 179 → 223 → 223 | 0 |
| **Synthi apagado**: pines al azar (400) | 179 → 467 → 721 | **106** |
| **Synthi apagado**: otro sonido y volver (48) | 179 → 795 → 1.397 | **2.508** |

- **Los nodos de audio de más son módulos que se estrenan**: osciladores, filtros y demás se crean la primera vez que un pin o un mando los toca, una vez cada uno, y se quedan. Con pines al azar el tope son 312, y ahí siguen de los 500 a los
  1.000. **No gastan sonido**: al quitar el pin se duermen, y lo dormido sale del grafo (`design/coste/LEEME.md`); despiertos quedan los mismos 12 del principio.
- **Con el Synthi apagado, los nodos sueltos no se borran**: uno por pin quitado y unos 25 por cada sonido abierto y vuelto. No los retiene el Synthi, que los suelta igual (de los nacidos en las dos últimas vueltas solo guarda 15, los pines
  puestos): el navegador deja de borrarlos mientras el sonido está parado. Al encender, con 32 sonidos encima, pasan de 984 a 198; con 320 pines puestos y quitados, de 503 a 183. Le toca a quien va en «solo mandos», que no suena; parado, no gastan sonido.
- **Los de la página van y vienen**: según el momento salen entre 31.800 y 52.800 aun recogida la basura, también antes de tocar nada, y vuelven a unos 32.000. Lo que de verdad se queda son unas cien piezas, una vez por mando: de 5.664 a 5.769 en 560 mandos al azar, y las últimas 160 veces ya solo tres.
- **La memoria** baila más o menos 1 MB entre vueltas. En los mil pines sube 0,06 MB por cada cien, y una parte ha de ser la lista que el guion lleva de sus propios gestos (sin separar).

    node design/concierto/crece.mjs <salida>.jsonl pines 6 50            # un gesto, seis vueltas de cincuenta
    SALA=1 node design/concierto/crece.mjs <salida>.jsonl girar 6 50     # en sala, con otro aparato que mira
    APAGADO=1 ENCIENDE=1 PRISA=3 node design/concierto/crece.mjs <salida>.jsonl sonido 4 8   # apagado, y qué queda al encender
    QUIEN=todo PRISA=12 node design/concierto/crece.mjs <salida>.jsonl pines 3 130   # y quién ha creado lo que queda

Con el ordenador ocupado también vale: no mide tiempos. Con menos de unas 300 veces, los pines y los mandos al azar aún están estrenando cosas y parece que crecen.

**Sin probar**: una hora seguida de verdad, si se oye algo al encender con miles de nodos por borrar, Firefox y WebKit, y la memoria que el navegador gasta fuera de JavaScript (la de los worklets y la gráfica).
