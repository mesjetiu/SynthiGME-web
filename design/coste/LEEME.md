# Lo que gasta el sonido

Medido el 24-dic-2026 en un PC de seis núcleos (i5-9500T), con Chromium. **Todo es tanto por ciento de un núcleo**: el sonido va entero en un solo hilo, y si ese hilo pasa de 100, se oyen cortes.

## La aplicación entera

| Montaje | Antes | Ahora |
|---|---|---|
| Un audio vacío, sin el Synthi (lo que cobra el navegador) | 0,3 | 0,3 |
| Recién abierto, sin un pin | 6,8 | 6,1 |
| Uno normal: 4 osciladores, un filtro que se mueve, envolvente y reverberación | 27 | **14** |
| A tope: todo enchufado y cada módulo haciendo lo que más le cuesta | 97, **con cortes** (el sonido, al 82 % de su velocidad) | **66**, sin cortes |

Con el hilo del sonido frenado, para imitar un aparato más lento. Lo que se da es a qué velocidad va el sonido: 100 % es que llega, y por debajo se oye a trozos.

| Montaje | 2 veces más lento | 4 veces | 6 veces |
|---|---|---|---|
| Recién abierto | 100 → 100 | 100 → 100 | 100 → 100 |
| Normal | 99 → **100** | 91 → **100** | 60 → **100** |
| A tope | 35 → 58 | 19 → 31 | 13 → 22 |

**Lo dormido, fuera del grafo** (25-dic-2026). Las dos versiones, seguidas y dos veces, con el mismo resultado:

| Montaje | Antes | Ahora | Nodos que recorre el navegador |
|---|---|---|---|
| Recién abierto | 6,1 | **0,4** (un audio vacío, 0,3) | 115 → 56 |
| Normal | 14,5 | **11,8** | 138 → 99 |
| A tope | 68 | 67 | 372 → 373 |

Quitándolo por partes, recién abierto y con otras cosas en marcha en el PC (8,7 en total): los ocho canales de salida, 4,3; las tres envolventes, 1,4; el secuenciador, 1,8; el osciloscopio, 0,6;
y las ganancias, los sumadores y lo demás, 0,2 entre todos. Lo caro es entrar en un worklet, aunque no haga nada. En el móvil, abajo.

O sea: un patch corriente cabe ahora en un aparato seis veces más lento que este PC, y antes no. El Synthi con *todo* enchufado sigue pidiendo un ordenador. En un móvil de verdad, lo de abajo.

**Con una tarjeta de sonido de verdad** (25-dic-2026): otro ordenador, más rápido, y una tarjeta USB. Treinta segundos con cada montaje, a 48 kHz; el sonido fue al 100 % y **sin un corte** en todos.

| Montaje | Windows, web en Edge, 4 canales | Linux, aplicación, estéreo | Linux, aplicación, multicanal |
|---|---|---|---|
| Recién abierto | 5 | 6 | 11 |
| Normal | 14 | 16 | 22 |
| A tope | 48 | 55 | 57 |

Las 16 salidas y las 12 entradas cuestan de 3 a 6 puntos más. En Firefox el reloj también fue al 100 %, pero no dice ni lo que gasta ni si hubo cortes.

## En un móvil de verdad (27-dic-2026)

Chrome, un móvil con dos núcleos grandes y seis pequeños (un tercio de su fuerza), con la vista entera. Huecos del sonido, ya arrancado, según el navegador:

| | Audio, % de un núcleo grande | Huecos con 21 ms de colchón | Con 100 ms, un minuto quieto | Con 100 ms y el dedo moviendo la vista, 45 s |
|---|---|---|---|---|
| Demo «Del pulso a la nota» | 47-51 | 5 (16 con el dedo) | 5 | 0 |
| `secuencia` | 46-55 | 7 (24 con el dedo) | 0 | 0 y 2, en dos tandas |
| `ritmo` | 50-56 | 203 | 3 | 2 |
| Los otros doce sonidos, sin secuenciador | 33-50 | 0 en todos, 20 s con el dedo | | |
| Encendido y sin sonido | 3 | 0 | | |

- **La causa**: «playback» son en Android 21 ms, y el hilo gasta medio núcleo grande; en uno pequeño no cabe. Con 21 ms, además, el reloj del audio se dispara a veces a casi el triple durante segundos.
- **Lo arreglado**: en los móviles, 100 ms de fábrica (`latenciaElegida`). Son unos 80 ms más de retraso al tocar; en Ajustes se puede bajar. Con 200 ms, los huecos al abrir fueron más largos.
- **Lo que falta**: siguen quedando huecos sueltos, y 2-4 en los primeros segundos al abrir un sonido. Hay que rebajar el gasto. Aquí se escribió que los módulos eran un 7 % y lo demás del navegador: **no es así**, lo dijo
  la traza y quitando partes sale lo contrario (abajo, «En qué se va»).
- Medido casi todo con Bluetooth; las dos últimas columnas pueden mezclar altavoz (la salida cambió a mitad). Las tandas de antes y de después no fueron seguidas.

## En una tableta o un móvil: `android.mjs` (28-dic-2026)

Los huecos con cada colchón en un Android de verdad, por adb y el depurador de su Chrome, con la web publicada. **Probado solo contra un Android de mentira (`android_de_mentira.mjs`, un Chromium de PC); en un aparato, aún no.** Hace falta Chrome 148, que es el que cuenta los huecos.

    node design/coste/android.mjs <serie de adb> --mirar                    # qué aparato es y si se puede medir; no cambia nada
    node design/coste/android.mjs <serie de adb> <salida.jsonl>             # 100, 70, 55, 44 y el mínimo; la misma orden otra vez sigue por donde iba
    PRUEBA=1 node design/coste/android.mjs <serie de adb> <salida.jsonl>    # y además lo que propone la prueba de Ajustes
    node design/coste/android.mjs <serie de adb> --devolver                 # tras un corte

- **Qué hace con cada colchón**: pestaña nueva, gira la llave, espera a que caliente y abre `ritmo`, `secuencia` y `viento`. De cada uno, tres cuentas de huecos: los seis segundos de abrirlo, ocho ya puesto y seis con un dedo tocando teclas (`input swipe`, una detrás de otra; no son acordes). Dice también si carga, el ahorro, el calor y por dónde sale el sonido.
- **`outputLatency` es lo que declara el navegador, no lo que se oye**, y lo que tarda del dedo al sonido no se mide.
- **Pocos huecos no se ven en una tanda**: con siete por minuto, en ocho segundos se escapan cuatro de cada diez veces. Para decir que un colchón aguanta, varias vueltas (el cuarto argumento) o `PUESTO=60` en el que salga.
- **No toca lo de quien usa el aparato**: la página ve un `localStorage` de mentira y otra base de datos, que se borra, y no llega al service worker; al acabar comprueba que lo guardado sigue igual. No cambia el giro ni el brillo. El volumen de la multimedia, a cero mientras mide, y luego como estaba.
- **Si se corta la conexión**, un guardián en el propio aparato devuelve el volumen y pone delante la aplicación de Claude a los 90 s, y la página se calla y se vacía antes, a los 60. Al empezar otra vez, primero se devuelve lo que quedara.
- **El aparato, desbloqueado y quieto**: si alguien tapa la página, esa medida no vale y se repite una vez.
- **Lo que tarda**: en un PC ocupado, unos dos minutos por colchón (once los cinco) y dos más la prueba de Ajustes, todo con las cuentas dos segundos más largas que ahora. Si la conexión va mal, por trozos: `… <salida.jsonl> 100,70` y luego `55,44,minimo`.
- `design/coste/android_prueba.sh <carpeta>` lo comprueba en un PC: los datos intactos, el corte, el Ctrl+C y el seguir.

**Lo que hay que hacer en el aparato**, para copiar:

> Desbloquea la tableta, entra en Ajustes → Opciones de desarrollador → Depuración inalámbrica, enciéndela y dime los cinco números que salen detrás de los dos puntos en «Dirección IP y puerto»; luego déjala encendida, sin tocarla, unos quince minutos.

### Una demo entera: `demo_en_movil.mjs` (MV1, 1-ene-2027)

    DELANTE=<paquete> node design/coste/demo_en_movil.mjs <serie de adb> <id de la demo> <carpeta de salida> [dirección | carpeta compilada]

Huecos, milisegundos mudos y reloj del sonido al abrirla, en cada parte y en total, y la temperatura al empezar y al acabar; callado. Sin el último argumento, la web publicada. Sale con 0 solo si la demo ha sonado de principio a fin, sin que nadie tape la pantalla, con un navegador que cuenta los huecos, y el aparato ha quedado como estaba: volumen, pestaña, redirecciones y lo guardado por la web, que no ve ni toca. Con los ajustes de fábrica, no con los de quien usa el aparato. **Probado solo contra el Android de mentira** (`demo_en_movil_prueba.sh <carpeta>`: entera, un corte y un Ctrl+C).

### `secuencia` en el móvil: los huecos son de abrir, no de mover la vista (AUD2, 31-dic-2026)

Un móvil con dos núcleos grandes y seis pequeños, Chrome 159, de pie, por el altavoz y sin cargar, con la web publicada (0.10.0-20261231.150620; las siete aperturas de antes, con la de ese mediodía). `secuencia`, siempre el primer sonido tras girar la llave, con el calentamiento acabado.

| | Con 100 ms | Con 200 ms |
|---|---|---|
| Al abrir, siete aperturas de una tanda anterior | 3 a 5 huecos, 0,3-0,5 s de silencio | 3 a 7, 0,5-1,2 s |
| Al abrir, cuatro aperturas más | 2 y 4 (203 y 405 ms) | 4 y 3 (683 y 512 ms) |
| Ya puesto y quieto, 7 s | 0 y 0 | 1 y 0 |
| **Moviendo la vista con dos dedos, dos tandas de 40 s** | **0 y 0** | **0 y 0** |

- **Cada hueco se lleva un búfer entero** (101 o 171 ms): con 200 no hay menos cortes y son más largos.
- **El gesto acerca de verdad** (el panel 5 va de unos 950 a 5340 px, 45-49 gestos por tanda). Los de `Input.synthesizePinchGesture`, que se usaron antes, no siempre: mirar `anchos`.
- **La causa, vista en el planificador de Android** (`TRAZA`, una apertura con cada búfer): se juntan dos cosas durante unos tres segundos.
  1. **Calcular cuesta hasta cuatro veces más**: tandas de 140 a 190 ms corriendo, a 2,0-2,3 GHz, donde ya puesto bastan 44 a 1,2 GHz. No es que el núcleo vaya despacio. Encaja con el código sin optimizar (F1e3c), pero en el móvil no se le ha preguntado al motor: calentar dos segundos no basta allí, y no se sabe por qué.
  2. **El hilo del sonido espera núcleo**, hasta 126 ms de una tanda con 100 y 252 con 200. Lo tienen el proceso de la gráfica, el hilo de su controlador y el de la página: la vista se redibuja justo al abrir (la página, 60 % de un núcleo).
  Con 100 ms, 9 de 67 tandas pasaron del búfer. Con la vista moviéndose, ninguna de 219: la peor, 62 ms.
- **La espera con el volumen bajado (`ponerseAlDia.js`) acaba antes de tiempo**: en tres de cuatro aperturas el volumen vuelve entre 0,75 y 1,25 s, justo cuando el atraso empieza a crecer (de 0,8-2 búferes a 2,8-4,5 en el segundo siguiente), así que esos huecos caen con el volumen puesto. En la otra esperó los 2,5 s de tope y el atraso seguía.
- **Sin hacer**: el arreglo. Por orden: que al abrir la vista no se redibuje a la vez que arranca el sonido, o lo haga por trozos; que la espera no se fíe hasta que haya pasado el atasco; y mirar con el perfil de V8 por qué el código sigue lento tras calentar. **La regla**: a 100 ms, un hueco como mucho en cinco aperturas.
- **Sin comprobar**: si los cortes que se notan «al hacer zoom» son los de abrir, por acercar la vista en los primeros segundos (es lo que encaja, no está probado); la vista tumbada, la web instalada y otros sonidos. La traza se cogió en una de las dos vueltas, y puede pesar algo.

    TRAZA=<principio de fichero> CALLA=pagina SONIDOS=secuencia PUESTO=5 DEDO=0 ZOOM=40 node design/coste/android.mjs <serie> <salida.jsonl> 100,200
    python3 design/coste/nucleos.py <principio>-100-abrir.atrace 101      # si corre, en qué núcleo, o quién le quita el sitio

### `secuencia` en la web instalada, con los ajustes de quien la usa (AUD2b, 31-dic-2026)

El mismo móvil, pero abierta desde el icono, con sus datos (búfer de 200 ms y lo demás casi como viene) y contestando «Restaurar» al abrir; versión 0.10.0-20261231.150620, batería del 89 al 100 %, de 31 a 35 °C y sin aviso de calor. Lo mide `instalada.mjs`, que deja lo guardado por la web como estaba.

| Huecos | Al abrir, 10 s | Quieta, 5 min | Zoom desde el panel 5, 90 s | Zoom desde el Synthi entero, 90 s |
|---|---|---|---|---|
| De pie, cargando | 0 | 0 | 0 | 0 |
| Tumbada, a pantalla completa | 1 | 0 | 0 | 0 |
| De pie, ya sin cargar | 1 | **8** (desde el segundo 261) | **4** (del 58 al 63) | **1** |

- **Se corta también a los minutos, y no hace falta mover la vista**: los ocho primeros salieron con la pantalla quieta. Van a rachas, de un búfer cada uno (171 ms).
- **La causa de esas rachas no se sabe**: no se cogió traza. Quitar el cargador no basta para explicarlas: la tanda tumbada también acabó sin él (al menos desde el final de los cinco minutos) y no tuvo ninguna. Ni «la pantalla» ni «falta de fuerza» están probadas.
- **Aparte, un caso que sí se repite: el pellizco con una ventana delante.** Con «¿Restaurar última sesión?» abierta, el gesto no llega al Synthi: el navegador agranda la página entera. Dos veces de dos, 8 huecos en 10 s y 21 en 26 s. La traza dice que es la pantalla: el hilo de la gráfica (82 % de un núcleo) y el de su controlador (52 %) le quitan el sitio al del sonido, que en las peores tandas también tarda más en calcular. No se sabe si es lo que nota quien se queja.
- **Con los dedos sobre la tarjeta que explica el sonido** también se agranda la página, hasta cinco veces, y así se queda; ahí, sin huecos (0 en 40 s y 0 en 90 s).
- **Arreglado después** (PEL1, 31-dic-2026): con dos dedos la página ya no crece en ningún sitio, y ahí tampoco se agranda la letra. Lo prueba `design/zoom-general/pellizco_ventanas.mjs`; en el móvil no se ha vuelto a medir.
- **Sin comprobar**: la misma en una pestaña y limpia, alternada; tumbada sin pantalla completa (Chrome no deja tumbarla desde la página); la segunda tanda tumbada. En la última fila, el zoom desde el Synthi entero acercó poco (el panel 5, de 198 a 294 px), y es posible que alguien cogiera el móvil entre medias: se desenchufó y apareció puesto el giro automático, que el guion no toca.
- **Lo siguiente**: la fila de abajo otra vez, sin cargador, con trazas de 20 s seguidas durante los cinco minutos, y quedarse con las que tengan un hueco.

    APK=<paquete de la web instalada> FOTOS=<principio> node design/coste/instalada.mjs <serie> <salida.jsonl> 300 90      # TUMBADO=1, DESDE=panel-5,todo,tarjeta

## En qué se va, quitando partes (27-dic-2026)

`quitando.mjs`, en el PC de casa: `ritmo` sonando, 143 nodos, **13,4 %** de un núcleo. Lo que baja al quitar cada cosa, dejando pasar por derecho lo que le llega (una sola vuelta de tres segundos; suman algo más que el total):

| Lo que se quita | Baja |
|---|---|
| Los dos filtros | 4,5 |
| El secuenciador | 2,3 |
| Las 120 ganancias | 1,9 |
| Un oscilador | 1,8 |
| Los dos ruidos | 1,8 |
| Las tres envolventes | 1,7 |
| Los tres canales de salida | 1,1 |
| Los cuatro medidores de la regleta | 0,2 |

O sea, **unos cuatro quintos son los módulos**. Y entrar en un worklet que no hace nada es barato (`entrar.mjs`, diez iguales, en tanto por ciento de un núcleo cada uno): vacío, 0,06; por cada entrada, 0,01, lleve señal o ceros;
por cada parámetro, 0,03, sea `a-rate` o `k-rate`; 14 canales de salida, 0,15 más. Una ganancia, 0,025.

**Ojo con esta tabla: lo que baja al quitar algo no es lo que gasta.** Los dos ruidos gastan 0,35, no 1,8: lo demás lo ahorra el filtro de detrás, al quedarse sin señal (abajo, «Dentro y solo»).

**Primer recorte** (`utils/tomas.js`): las 32 tomas del secuenciador y las envolventes cuelgan del worklet solo mientras tienen un pin, y el canal dormido se lleva fuera su reparto por las salidas. Seis tandas alternadas de `ritmo`:

| | Antes | Ahora |
|---|---|---|
| Gasto, de media | 13,71 | **13,12** (un 4 % menos; menos en las seis) |
| Nodos por bloque | 143 | 114 |
| Encendido y callado | 59 nodos | 51 nodos, el mismo gasto |

Suena igual: con las tomas sueltas o a ceros, el secuenciador y la envolvente dan lo mismo muestra a muestra (`tomas.test.js`); los chasquidos y lo dormido, como antes. **Sin medir en un móvil.**

**Para el colchón, el freno de `aplicacion.mjs` no sirve** (reparte el tiempo a tirones, y el reloj no ve un hueco suelto): abajo, «Un banco para los huecos».

## La latencia, medida por el propio Synthi (27-dic-2026)

`utils/pruebaLatencia.js`, y su cara en Ajustes → Audio (`design/coste/latencia_cara.mjs` la recorre en los tres navegadores y en el escritorio). Medido en el PC de casa, que no tiene tarjeta, con un PulseAudio de salida nula. Para saber si un detector sirve, un worklet que se para aposta 15, 40, 80, 150 o 300 ms:

| | ¿Hace caso del colchón que se pide? | ¿Se ven los huecos desde la página? |
|---|---|---|
| **Chromium 156 y 148** | Sí: de 3 a 186 ms | **`playbackStats`, sí**: ninguno sin parones o si el parón cabe en el colchón. Llega con hasta un segundo de retraso. El 143 no lo trae |
| **Firefox** | **No**: 45 ms de salida, se pida lo que se pida, y `baseLatency` a 0 | Por el reloj, sí: un parón de 80 ms lo atrasa 63, y no lo recupera. La prueba no lo usa, porque no hay nada que elegir |
| **WebKit para Linux** | **No**: siempre 3 ms | No: ni un parón de 300 ms se nota en el reloj. Safari, sin comprobar |

- **El reloj no vale en Chromium**: recupera lo perdido, y con un parón de 150 ms no se atrasa nada. `getOutputTimestamp` no se probó como contador.
- **Lo que se guarda en Ajustes no era lo que decía** (corregido en F2b): «interactive» son 12 ms; «balanced», 10 y no 25; «playback», 23 y no 50; «0.1», 102; «0.2», 186. Y lo que tarda en salir es más: en esta salida, `outputLatency` da entre 2,5 y 4 veces el colchón (32 ms con 12; 400 con 102).
- **Faltan valores entre 23 y 102**: frenado, el PC pidió 20, 32 y 41. La prueba mira 0.02, 0.03, 0.04, 0.06, 0.08 y 0.15 además.

**Cómo mide**: un contexto por colchón, de menor a mayor, con la salida a cero y worklets del Synthi (siete voces de oscilador, filtro y canal, y dos ruidos). Dos segundos sin contar, seis de criba y treinta para confirmar: con siete huecos por minuto,
como dio `secuencia` en el móvil, en seis segundos se escapan la mitad de las veces y en treinta casi ninguna. El margen está en la carga: 23,7 % de un núcleo contra 13,4 de `ritmo`, a la vez. Tarda unos 40 s si vale el primero, y de medio minuto a uno y pico si no.

| Chromium 156 | Resultado |
|---|---|
| Sin freno, dos veces, y otra con `ritmo` sonando | 12 ms las tres |
| `ESTORBOS=2` (entonces, `FRENO=2`: el navegador en un núcleo, con dos estorbos), tres veces | **41, 20 y 32 ms** |
| `ESTORBOS=3` y `4`, tres veces cada uno | ninguno aguanta, las seis |

- **Donde va holgado se repite; en el límite baila un escalón arriba o abajo**, y falta saber cuánto es del freno, que es irregular. Allí conviene pasarla dos veces y quedarse con el mayor.
- **Silencio**: grabada la salida, abrir y cerrar incluidos, ni un byte distinto de cero (82 s).
- **Con el Synthi sonando** gastan los dos, cada uno en su hilo. En una de las cuatro pasadas con `ritmo`, el Synthi tuvo un hueco; en las otras, ninguno. No se sabe si fue la prueba: antes de un concierto, no durante.
- **Sin probar**: Android y Safari. El escritorio con una tarjeta de verdad, más abajo. Comparada con los huecos de los sonidos, aquí debajo.

### ¿Basta lo que propone? Con el mismo freno, propone de más (F2c3, 29-dic-2026)

La prueba y los sonidos en el mismo PC, con el freno de `freno.mjs`, `DESPEJA=1` y PulseAudio con salida nula, Chromium 156. Los sonidos (`ritmo`, `secuencia`, `viento`), girando la llave, siempre el primero de la página, con `OYE=1` y 30 s ya puestos; de una a tres páginas de cada sonido y colchón, compañía de 20 % o menos:

| Freno | Propone hoy (7 voces) | Basta ya puesto | Basta al abrir | Con 5 voces | Con 4 |
|---|---|---|---|---|---|
| 4, y a 12 durante 40 ms cada segundo | 61 · 81 · 61 · 61 · 41 · 41 ms | **32** (con 20, de 0 a 4 huecos) | 32 (con 20, un colchón con sonido) | 32 · 32 · 32 | 20 · 20 · 20 |
| 5 | ninguno · 20 · ninguno | **20** (con 12, `ritmo` 7 · 2 · 0) | 20 | 12 · 20 · 12 | 12 · 20 · 12 |
| 5,5 | ninguno, las tres | **41** (con 20, 9 y 10 huecos en dos páginas de seis) | 41 | 12 · 12 · 20 | 12 · 12 · 12 |
| 7 | ninguno, las dos | 61 o menos: no se ha probado más corto | con 102 aún se pierden de 0 a 6 colchones, casi todos callados | ninguno · ninguno · 32 | 12 · 20 · 20 |

- **La prueba se pasa**: propone de uno a tres escalones de más, o dice que no vale ninguno donde `ritmo` va bien con 41 o con 61 ms. Solo una vez propuso lo justo (freno 5, 20 ms), y nunca se quedó corta.
- **Por qué**: su carga gasta un 22 % de un núcleo, y `ritmo`, un 11-12. Cinco veces más despacio, ella llena el núcleo y no hay colchón que lo arregle. Con los frenos lisos salta por eso de lo más corto a «ninguno»: 12 ms hasta el freno 4,6 y nada desde 5,5. Solo da valores intermedios si hay parones.
- **El peso de abrir no lo mira, y con el volumen esperando al motor (`ponerseAlDia.js`) hoy casi no importa**: con 7 se pierden hasta diez colchones al abrir, y de ellos, con sonido dentro, uno en dos páginas de diez y ninguno en las demás. Lo que cambia es que el sonido tarda más en salir (hasta 1,4 s). Los colchones con sonido, según la regla de `oye.mjs`.
- **Quitarle carga y nada más no basta**: con 5 voces acierta con parones y se queda corta con los lisos; con 4, corta en casi todos.
- **Una página suelta rompe la regla**: freno 5, `ritmo` a 32 ms, cuatro huecos al abrir (tres con sonido) y uno puesto; las otras dos, ninguno, y con 20 tampoco. Parece un tropiezo del PC, sin comprobar.
- **Cuidado con el freno**: el mismo número no aprieta igual. Por lo que espera en la cola del núcleo, con 5,5 la prueba va de 4,6 a 5,8 veces más despacio (una vez, 3,5) y los sonidos, de 2,9 a 4,7, que trabajan menos rato seguido. Así, parte de lo que se pasa la prueba lo pone el banco; cuánto, sin separar.
- **Sin probar**: 6 voces; los sonidos con freno 7 por debajo de 61 ms; tocar las teclas mientras; una tarjeta de verdad, un móvil, Windows. Cero huecos en 30 s y en dos o tres páginas no es «nunca».

    FRENO=4,12,40,1000 DESPEJA=1 PULSE_SERVER=unix:<socket> node design/coste/latencia.mjs 3          # WEB=<copia de src con VOCES = 5>
    OYE=1 FRENO=5.5 DESPEJA=1 APAGADO=1 ANTES=@design/coste/girar.js PULSE_SERVER=unix:<socket> node design/coste/abriendo.mjs ../../src ritmo:30 40

**Cuando no vale ninguno, otra pasada con 5 voces (F2c7 y F2c7b, 29-dic-2026).** Si la primera pasada acaba en «ninguno», pasa otra con 5 voces desde 41 ms y propone un escalón más que el que aguanta; en lo demás, igual que hoy. La prueba entera (`ENTERA=1`, como en Ajustes), en el mismo banco:

| Freno | Basta | Propone la nueva | Propone la publicada |
|---|---|---|---|
| Sin freno | 12 | 12 | |
| 4, con parones | 32 | 61 · 81 · 41 | |
| 5 | **20** | **12** · ninguno · **12** // 61 · **12** · **12** // **12** · **12** · **12** | ninguno, las tres // ninguno · 41 · **12** |
| 5,5 | 41 | 61 · 61 · 61 | |
| 7 | 61 o menos | ninguno · 61 · 61 | |

- **Lo añadido no se quedó corto nunca**: entró en siete pasadas, propuso 61 en seis y «ninguno» en una.
- **Con el freno 5, siete de esas nueve propusieron 12 donde hacen falta 20**, y la publicada una de seis. Los 12 salen de la primera pasada, la de 7 voces, que no ha cambiado. Para saber si era azar, doce de cada una (F2c7b), alternadas y empezando cada vez por la otra, con la regla puesta antes: se publica si la nueva se queda corta, como mucho, cuatro veces más.

| Freno 5, doce pasadas | 12 ms (corta) | 20 (lo justo) | 61 | Ninguno |
|---|---|---|---|---|
| La de antes | **3** | 1 | 0 | 8 |
| La nueva | **4** | 1 | 7 | 0 |

- **No se ve diferencia entre las dos, y se ha publicado**: el 7 de 9 contra 1 de 6 sería azar. Compañía de 3-4 % en todas; no se repitió ninguna. Las 9 y 6 de F2c7 no están sumadas.
- **Queda corta una de cada tres o cuatro veces, antes y ahora**: es de la primera pasada, que si el primer colchón aguanta 36 s lo da por bueno sin otra vuelta. Sin arreglar.
- **Por qué ahí, seguramente**: el freno 5 está en el borde. En las pasadas que dan 12, la carga fue solo 2,9-3,1 veces más despacio, y con los colchones largos, de 4 a 5. `ritmo` con 12 tuvo ahí 7, 2 y 0 huecos en 30 s.
- **Si la primera pasada propone algo y la segunda vuelta, con 7 voces, no aguanta ninguno, entra también la de 5** (F2c7b), y nunca se propone menos de lo que salió en la primera. Pasó una vez de las doce, y propuso 61.
- **Una pasada más de cada**, con lo publicado: sin freno, 12; con 5,5, 61; con 7, ninguno (antes, una de tres).
- **La ventana de Ajustes**, con un banco fingido: la barra no retrocede y propone el escalón siguiente. Firefox y WebKit dicen que no se puede elegir, como antes.

**Una segunda vuelta también cuando vale el primer colchón no lo arregla (F2c7c, 29-dic-2026): sin publicar.** Mismo banco, doce pasadas con el freno 5 y tres sin él, sin mirar nada hasta el final. La regla, puesta antes: se publica si como mucho 1 de las 12 propone menos de 20 ms, y sin freno sale 12, como hoy.

| | 12 ms (corta) | 20 (lo justo) | 61 | Ninguno | Tarda |
|---|---|---|---|---|---|
| Freno 5, doce pasadas | **3** | 2 | 7 | 0 | de 71 a 136 s |
| Sin freno, tres | 3 (lo de hoy) | 0 | 0 | 0 | 80 s; hoy, unos 38 |

- **Falla la regla**: 3 de 12, y con lo publicado, 4 de 12. No se ve diferencia. Compañía de 3-5 %; no se repitió ninguna.
- **La segunda vuelta no corrigió ninguna**: las tres veces que aguantó el primer colchón, aguantó también la segunda, 36 s más sin un hueco. Son solo tres, y no dicen que no pueda corregir alguna; sí que con esto no basta, y cuesta el doble de espera a quien va bien.
- **Por qué, seguramente**: lo que baila es la pasada entera, no la vuelta. En esas tres la carga fue 2,9-3,0 veces más despacio en las dos vueltas; en las que falló el primero, de 3,0 a 4,0. Sin comprobar qué lo decide, ni cuánto pone el propio freno; tampoco se pasó `ritmo` con 12 ms en esas mismas pasadas, así que no se sabe si en ellas 12 se quedaba corto.
- **El cambio está en la rama `f2c7c`**, con sus tests. Lleva aparte un arreglo de la ventana que no depende de esto: en la tercera vuelta decía «Probando con…», como si empezara de nuevo.

    ENTERA=1 FRENO=5 DESPEJA=1 PULSE_SERVER=unix:<socket> node design/coste/latencia.mjs 3          # WEB=<otro src> para comparar

**Con una tarjeta de verdad, en Windows** (Edge 159, Ryzen 7 de 16 hilos, interfaz USB de 4 salidas y cable virtual de 16 canales; `design/tarjetas/latencia.mjs`, con la web publicada). Había abierto un programa de órgano que gasta alrededor de un 23 % de un núcleo. `ritmo`, un minuto o medio, con el Synthi casi mudo:

| | Propone | Tarda | `ritmo` con lo propuesto | Con el escalón vecino |
|---|---|---|---|---|
| Tarjeta, sin carga (una y otras tres veces) | **10 ms, las cuatro** | 38-39 s | 0 huecos en 60 s | 20 ms: 0 en 60 s. Debajo no hay nada |
| Cable de 16 canales | 10 ms | 38 s | 0 en 60 s | |
| Tarjeta, los 16 hilos al 100 % | 10 ms | 43 s | 0 en 32 s | 20 ms: 0 en 34 s |
| Lo mismo, y el Edge entero en un solo hilo | **20 ms, las dos**, con segunda vuelta | 118 y 100 s | 0 en 31 s | **10 ms: 0 en 31 s** |

- **Acierta, y peca de prudente donde va justo**: lo que propone suena sin huecos y se repite; con el Edge en un hilo, `ritmo` aguantó también el escalón de debajo, donde la carga de la prueba, 1,8 veces mayor, perdió de 230 a 510 ms en 1-3 s. Es el margen, que es lo que se quería; en 31 s no se sabe si `ritmo` tendría alguno suelto.
- **Lo que dice que tarda en sonar**: `outputLatency` es el colchón más unos 32 ms fijos (42, 52, 62, 72, 132 y 202 ms con 10, 20, 30, 40, 100 y 170), y por el cable, de 98 a 134 con 10. Lo que tarda de verdad, medido el 29-dic-2026, son de 49 a 57 desde que se pide la nota (`design/tarjetas/LEEME.md`, «Lo que tarda de verdad, en Windows»). «0.2» son aquí 170 ms, y no 186.
- **Un sonido caído pasaba por bueno** (corregido en F2c1b): en la última vuelta del caso justo, Chromium dio «error from the audio device or the WebAudio renderer», con `outputLatency` a 0 y cero huecos. Abajo.
- **Con el procesador ya al 100 %, la página no llega a abrirse** en dos minutos (48 bucles): la carga se pone con el Synthi abierto (`ESTORBAR=`).
- **Firefox 162** dice que no se puede elegir, en 5 s.

**Y en Linux** (el mismo ordenador y la misma tarjeta; Ubuntu 26.04, PipeWire 1.6.2, Chromium 156 sin ventana, con el programa de órgano abierto):

| | Propone | Tarda | `ritmo` con lo propuesto | Con el escalón vecino |
|---|---|---|---|---|
| Sin carga, cuatro veces | **10,7 ms, las cuatro** | 38 s | 0 huecos en 60 s | 21,3 ms: 0 en 60 s. Debajo no hay nada |
| Los 16 hilos al 100 %, dos veces | 10,7 ms, las dos | 38 s | 0 en 30 s | 21,3 ms: 0 en 30 s |

- **`outputLatency` da de 65 a 78 ms con 10,7, y de 81 a 85 con 21,3**: unos 60 más que el colchón, y baila 13 entre lecturas; en Windows eran 32 fijos. PipeWire tenía forzado un bloque de 1024 muestras (21,3 ms) en todo el sistema (`clock.force-quantum`), y no se ha tocado: sin él podría ser menos. Aquí, acortar el colchón no es donde más se gana.
- **Para el escritorio con esa tarjeta**: hay `systemd-run --user`; no hay ningún Chromium instalado (se llevó el de Playwright, sin instalar); la tarjeta da 4 salidas y 4 entradas, a 48000 y 32 bits, y PipeWire las reparte en dos parejas (`Line1`, la de salida, y `Line2`). Sin ventana y con la gráfica, la página no llegó a cargar (un intento, sin buscar por qué); con `--use-angle=swiftshader`, sí.

**En la aplicación de escritorio, con la misma tarjeta** (AppImage con Electron 45, el mismo Linux, con el programa de órgano abierto; `design/tarjetas/latencia_app.mjs`, 27-dic-2026):

| | La prueba propone | `ritmo` con lo propuesto, 60 s | Con otros colchones |
|---|---|---|---|
| Estéreo, dos veces y otra desde el menú | **10,7 ms, las tres**, en 39-41 s | 0 huecos | 21,3: 0 en 30 s |
| Los 16 canales, dos veces y otra desde el menú; y una con «segura» y otra con «máxima» puestas | **10,7 ms, las cinco**, en 39-41 s | 0 huecos en las dos tarjetas, 0 faltas en el cruce y en las entradas | 21,3: 0 en 60 s; «segura»: 0 en 240; «máxima»: 0 en 60 |

Con los 16 encendidos, la prueba sale por la tarjeta de Out 1-8, que es la que usa el Synthi, y no le quita nada.

**Lo que tarda de verdad** (la mediana de 26 chasquidos, con la hora del sistema a los dos lados: desde que se pide hasta que PipeWire lo da a la tarjeta):

| Colchón | `outputLatency` | De verdad, hasta la tarjeta | Salir por Out 1 y volver por input_amp_1 |
|---|---|---|---|
| Estéreo, 10,7 | 77 | **53** | |
| Estéreo, 21,3 | 87 | **70** | |
| Los 16, 10,7 | 39 | **77** | 88 |
| Los 16, 21,3 | 56 | **98** | 115 |
| Los 16, «segura» (101) | 295 | **452** | 530 |
| Los 16, «máxima» (171) | 480 | **736** | 840 |

- **Falta la cola de la tarjeta.** Se calcularon unos 54 ms más, 107 en total. **Medido de vuelta el 29-dic-2026: 93 en la aplicación en estéreo, de 91 a 101 en el navegador, y de 116 a 118 con los 16.** La cola es de 40 a 46: en los 54 iba contado parte del bloque que ya estaba en los 53. Las tablas, en `design/tarjetas/LEEME.md`, «Lo que tarda de verdad, en Linux».
- **Cuánto es del bloque forzado a 1024**: 17 ms antes de la tarjeta, medido en un PipeWire aparte con el bloque libre. De lo que cambiaría en la cola de la tarjeta no se sabe: habría que quitarlo, y no se ha tocado.
- **Lo que añaden los 16**: 24 ms, y son justo las 1.152 muestras del cruce.
- **La cifra de `outputLatency` no vale con los 16**: acaba en la tarjeta de la aplicación y no cuenta el cruce ni la de verdad. Dice 39 donde son más de 77. Es la que Ajustes enseña como lo que tarda en sonar. En estéreo se queda corta en unos 30, si el controlador no miente.
- **Matando el servidor de sonido de la aplicación** a los cinco segundos, la prueba no propone nada y lo dice.

**Un sonido que se cae no tiene huecos** (`design/coste/latencia_caida.mjs`, Chromium 156). Tirándolo a los cinco segundos, la prueba de antes proponía ese mismo colchón las cuatro veces: parando el contexto, matando el proceso de sonido (el mismo aviso que en Windows, y el estado sigue siendo «running») y parando el servidor de sonido. El reloj se quedaba clavado 34 s y el contador, en cero.

- **Ahora una tanda no vale** si el contexto da `error`, si deja de estar en marcha o si su reloj se queda medio segundo atrás. Se sigue con el colchón siguiente; si también se cae el más largo, no propone nada y lo dice (`seCae`).
- **El medio segundo**: un reloj sano, ya asentado, se aparta menos de 15 ms, y el bloque más largo es de 200.
- **Al abrir, el reloj se queda parado 1,3 s** con el contexto ya «en marcha», mientras arranca la carga: por eso los dos segundos de asentar se cuentan en su reloj y no en el de la pared. Si no, un aparato lento habría suspendido estando sano.

## Un banco para los huecos (27-dic-2026)

`huecos.mjs`: dada una web y un sonido, los huecos con cada colchón y el más corto que aguanta.

**Quién los cuenta.** El navegador: `playbackStats` está sin bandera en los Chromium 148 y 156, y no en el 143, que es el que abre Playwright aquí. Cuenta también con la salida falsa de un PC sin sonido: pide un bloque cada 21,33 ms
(con 100 ms de colchón, cada 101,33), y si no llega a tiempo es un hueco. **Lo que no tiene** es lo de una tarjeta de verdad: su reloj, su propia reserva ni los cambios de ruta. Validado con parones provocados (`--validar`), cinco de cada:

| Parón | Con 21 ms | Con 101 ms |
|---|---|---|
| Ninguno | 0 | 0 |
| 5 ms | 0 | |
| 60 ms | 5 | 0 |
| 200 ms | 40 (ocho bloques cada uno) | 5 |

Un hueco es un bloque perdido, no un parón. En los tres Chromium sale lo mismo; con 21 ms, la traza del navegador dice los mismos 45.

**El freno** (`freno.mjs`): un compañero en el mismo núcleo le quita el sitio al hilo miles de veces por segundo, y va como en un procesador más lento, con parones de 0,36 ms. Con 3,6, el hilo llena el 45-52 % de su núcleo, como el grande del móvil.
Huecos en un minuto (`viento` y `pizzicato` no llevan secuenciador):

| | `ritmo` | `secuencia` | `viento` | `pizzicato` |
|---|---|---|---|---|
| El móvil, 21 ms | 203 | 7 | 0 | 0 |
| Freno 3, 23 ms | 16 | 20 | 5 | 1 |
| Freno 3,3, 23 ms | 76 | 38 | 4 | 3 |
| **Freno 3,6, 23 ms** | 68 | 59 | 11 | 2 |
| Freno 4, 23 ms (medio minuto, al doble) | 318 | 158 | | |
| Freno 6, 23 ms (medio minuto, al doble) | 2154 | 970 | | |
| El móvil, 100 ms | 3 | 0 | | |
| **Freno 3,6, 102 ms** | 0 | 0 | 0 | 0 |

- **Se parece** en el orden desde 3,3, en la carga y en que con 100 ms se arregla. **No se parece** en que `secuencia` sale demasiado cerca de `ritmo`, y en que los otros no se quedan en cero.
- Parte de ese fondo lo pone el banco y no el Synthi: `pizzicato` sin freno, 0; atado a su núcleo con freno 1, 16. Con 21 ms, unos pocos huecos no dicen nada.
- Pasar un rato a doce veces más despacio, como en un núcleo pequeño (`FRENO=4,12,40,1000`), no separó mejor los dos.
- Son de una sola tanda, y de antes de que el guion mirara la compañía.

**El colchón más corto, medido el 27-dic-2026 con el PC tranquilo** (compañía de 2 a 32 %, freno 3,6). Huecos en un minuto, en dos pasadas, la segunda con el orden al revés:

| Colchón | `ritmo`, antes de F1d | `ritmo`, hoy | `secuencia`, antes | `secuencia`, hoy |
|---|---|---|---|---|
| 23 ms | 95 · 100 | **33 · 43** | 66 · 80 | **28 · 32** |
| 35 ms | 14 · 7 | **0 · 2** | 6 · 2 | **1 · 1** |
| 44 ms | 0 · 0 | 0 · 0 | 0 · 0 | 0 · 0 |
| 55 ms | 0 · 0 | 0 · 0 | 0 · 0 | 0 · 0 |
| 67 ms (una pasada) | 0 | 0 | 0 | 0 |
| Gasto, % de un núcleo | 14,2-15,5 | 12,0-13,3 | 13,2-13,8 | 11,5-12,3 |

- **Las dos versiones se quedan en cero con 44 ms.** Lo recortado (F1d y F1e2) no ha bajado ese escalón, pero por debajo se nota: menos de la mitad de huecos con 23 ms, y con 35, casi ninguno. «Antes» es a1738ab3; «hoy», 01ab6766.
- Es con el sonido **ya puesto** y sin tocar nada, y con el freno, que se parece al móvil pero no es el móvil: no dice que 44 valgan allí. Al abrir un sonido hace falta más (abajo).
- La tanda anterior, con el PC ocupado (55 ms antes y 87 después), no valía.

    for c in 23 32 43 53; do for s in ritmo secuencia; do for w in <src de antes> <src de hoy>; do
      FRENO=3.6 node design/coste/huecos.mjs $w $s $c 60; done; done; done

### Al abrir un sonido: cuesta la primera vez (27-dic-2026)

`abriendo.mjs` mira cuánto tarda en calcularse cada colchón mientras se abre un sonido. Con el freno a 3,6 y 93 ms de colchón, el peor de los primeros catorce, en tanto por ciento de lo que dura (pasado el 100, va tarde):

| | La primera vez en la página | La segunda, en la misma página | Ya puesto |
|---|---|---|---|
| `ritmo`, con el Synthi recién encendido (la segunda, tras otros) | 133 · 110 · 135 · 109 · 115 | 57 · 67 | 51-54 |
| `secuencia`, tras `ritmo` | 104 · 108 · 95 · 111 · 121 | 65 · 76 | 50-52 |
| `viento`, tras `secuencia` | 71 · 82 · 64 · 105 · 67 | 53 · 66 | 34-39 |

- **Los huecos del móvil no se han reproducido**: el navegador contó cero en todas, que guarda algo más de un colchón. Lo que sí sale es el atasco: medio colchón de más, unos 50-75 ms, casi siempre en los primeros 300 ms (una vez, a los 582, y otra, a los 1082).
- **Visto**: el atasco es de la primera vez que suena cada cosa. **No basta para explicarlo** lo que se repite igual en cada apertura: conectar y desconectar cables, mandar mensajes y parámetros, y que la pantalla pinte (la pantalla estuvo parada lo mismo, 85-190 ms, en las dos).
- **Qué es lo de la primera vez** se vio después, abajo: el código, no crear los módulos. Entonces quedaban dos candidatos, y los dos desaparecen a la segunda: el código de los worklets sin optimizar, o crear los módulos (osciladores, filtros y ruidos nacen al usarlos, y su constructor corre en el hilo del sonido). A favor de lo segundo, sin probarlo, hay bloques sueltos de 15 a 24 ms.
- **Una prueba que no valió**: calentar antes una copia muda de cada worklet no quitó el atasco (157, 118 y 153 en `ritmo`). Pero solo calentó los cuatro que existen al encender (osciloscopio, salida, envolvente y secuenciador), y las copias siguieron gastando después de desconectarlas (65 % en vez de 51). No descarta el código sin optimizar.
- La recogida de basura, y la pantalla frenada como en un móvil (`PANTALLA=4`), sin mirar.

### Por dentro, la primera vez: el código sin calentar (F1e3c, 27-dic-2026)

`CRONO=<fichero>` en `abriendo.mjs` cronometra cada constructor y cada `process()` (`cronometro.mjs`), y `primeras.mjs` lo resume. El atasco sale con el cronómetro y sin él: en `ritmo`, 124, 107 y 88 con él, y 101 y 105 sin él.

- **Crear los módulos no es el atasco.** En la página frenada que se miró, los cinco que nacen con `ritmo` suman 11 ms (el filtro, 5,5 y 3,5), y caen entre colchón y colchón, no dentro. Conectar tampoco: en esa página el tiempo entre módulos es casi el de siempre (24-29 % del colchón, y 23 ya puesto).
- **Lo que sobra está dentro de los `process()`**, también en los que ya existían al encender y estaban en silencio (envolventes, canales de salida, secuenciador). Las primeras llamadas cuestan decenas de veces más y bajan solas: el filtro, 1540 · 560 · 675 · 75 µs, y lo normal son 65. Es como se porta el código aún sin optimizar; se deduce de esa curva, que al motor del navegador no se le ha preguntado.
- **Cuánto**, sin freno y sumando todos los módulos, en ms de más sobre su mediana (dos páginas; sin contar los tirones de más de 1,5 ms):

| Llamadas | 1-5 | 6-40 | 41-150 | 151-400 |
|---|---|---|---|---|
| `ritmo`, la primera vez | 10,7 · 10,1 | 4,5 · 6,1 | 13,2 · 20,3 | 6,8 · 17,1 |
| `ritmo`, la segunda | 0 · -0,6 | 0,8 · -3,0 | 3,6 · 6,6 | 4,9 · 8,6 |

  Son unos 15 ms en las cuarenta primeras llamadas; por 3,6, unos 55, que es el tamaño del atasco. De la 41 en adelante hay más ruido que señal.
- **Los bloques sueltos de 15 a 30 ms no son crear módulos**: salen también con el sonido ya puesto y en módulos cualesquiera. Sin freno, los tirones no pasan de unos 11 ms. Parecen del freno o del PC; sin probar aquí, pero así eran los colchones sueltos (F1e3h, abajo).

**Calentar seis módulos sueltos ayuda, pero no basta** (los sonidos enteros, sí: abajo). `calienta.js` hace sonar 0,8 s, callado y de uno en uno, oscilador, ruido, los dos filtros, una envolvente y un canal, y los acaba con `stop`; el gasto ya puesto queda igual (53). El peor de los primeros catorce colchones, con freno a 3,6, en frío y caliente alternados:

| | `ritmo`, en frío | `ritmo`, caliente | `secuencia`, en frío | `secuencia`, caliente |
|---|---|---|---|---|
| 93 ms | 122 · 117 · 101 · 141 · 113 | 131 · 95 · 85 · 83 · 86 | 103 · 120 · 90 · 97 · 106 | 108 · 121 · 151 · 95 · 83 |
| 51 ms (pedidos 55) | 140 · 150 · 138 | 102 · 104 · 106 | 100 · 115 · 133 | 102 · 102 · 96 |
| 43 ms (pedidos 44) | 203 · 143 · 133 | 93 · 118 · 113 | 118 · 178 · 95 | 95 · 200 · 138 |

- `ritmo` baja de unos 119 a 96 de media con 93 ms, y no a los 57-67 de la segunda vez. `secuencia` no mejora con 93 ms; con los cortos, no se distingue del ruido. Huecos contados: uno en frío (43 ms) y ninguno en caliente, que no prueba nada.
- **Por eso no hay nada en `src/`**, y **no permite bajar el colchón**. Por dentro, en una página, las cinco primeras llamadas pasan de 31 a 15 ms de más y el resto queda parecido.
- **Sin explicar**: qué parte de lo que queda es código que no se calentó y qué parte es ruido del banco. Faltaban el secuenciador, el eco y los caminos de verdad de cada módulo (la envolvente, el oscilador y el filtro hacen cuentas distintas según lo que les entra). La recogida de basura sigue sin mirar.

**El tope: calentar los sonidos enteros sí llega** (F1e3d, 27-dic-2026). `tope.js` abre `ritmo` y `secuencia` de verdad, sin que salga nada por los altavoces, lo deja todo como de fábrica, y luego se abren los dos midiendo. El peor de los primeros catorce colchones, 93 ms, freno a 3,6, páginas nuevas y alternadas:

| | `ritmo` | media | `secuencia`, detrás | media |
|---|---|---|---|---|
| En frío | 77 · 148 · 100 · 113 · 111 · 109 · 103 · 110* | 109 | 105 · 105 · 118 · 94 · 90 · 110 · 114 · 124* | 108 |
| Calentados, 5 s cada uno | 62 · 62 · 64 · 63 · 99 · 83 · 81* · 60 | 72 | 63 · 65 · 64 · 64 · 61 · 77 · 86 · 66 | 68 |
| En frío, segunda tanda | 110 · 122 · 110 | 114 | 114 · 103 · 127 | 115 |
| Calentados, 1 s cada uno | 65 · 60 · 74 · 69 · 67 · 71 | 68 | 63 · 63 · 63 · 65 · 78 · 58 | 65 |
| Calentados, 0,15 s cada uno | 66 · 71 · 90 · 133 · 83 · 83 | 88 | 61 · 66 · 87 · 68 · 81 · 65 | 71 |

  (*) con el PC ocupado, 81-104 % de un núcleo; en las demás, de 0 a 31. Quitándolas, las medias bajan entre uno y tres puntos. Ya puestos, el gasto es el mismo: 50-61. Huecos, cero en todas, también en frío.

- **Merece la pena**: con un segundo por sonido se queda casi en lo de la segunda vez (57-67), y ninguna de las doce pasa de 78. Con 0,15 s se gana mucho, pero `ritmo` no siempre. Los tiempos son los pedidos: hay además tres segundos de reposo tras volver a lo de fábrica.
- **No está medido que permita bajar el colchón**: solo se ha probado con 93 ms.
- **La causa no ha quedado comprobada.** Forzar al motor a compilar antes no baja el atasco: `ritmo`, la primera vez, 127 · 111 · 90 · 141 · 97 normal (media 113); 115 · 127 · 111 · 164 · 124 con `--always-sparkplug --no-lazy-feedback-allocation` (128); 132 · 142 · 182 · 100 · 121 bajando además los umbrales de los otros dos compiladores (135). No la descarta, que compilar antes también cuesta; pero «código sin optimizar» sigue siendo deducción.
- Al calentar así, los módulos quedan además creados y colocados. Cuál de las dos cosas vale, justo abajo.

**Lo que calienta es usar el código, no que los módulos existan** (F1e3e, 27-dic-2026). Cada cosa por su lado, con el mismo banco (93 ms, freno a 3,6, páginas nuevas, alternadas y con esperas parecidas), el peor de los primeros catorce colchones:

| Antes de abrirlos | `ritmo` | media | `secuencia`, detrás | media |
|---|---|---|---|---|
| Nada (en frío) | 130 · 144 · 103 · 139 · 108 · 99 · 127 | 121 | 110 · 94 · 128 · 114 · 85 · 118 · 105 | 108 |
| **Que existan sin usarse** (`existen.js`) | 141 · 141 · 125 · 115 · 146 · 103 · 137 | **130** | 94 · 79 · 84 · 109 · 93 · 108 · 85 | 93 |
| **Copias, cada sonido aparte** (`usado.js`, `APARTE=1`) | 72 · 89 · 73 · 58 · 66 · 67 · 60 | **69** | 114 · 85 · 83 · 82 · 79 · 97 · 88 | 90 |
| Los sonidos enteros (`tope.js`, 1 s) | 75 · 60 · 63 · 76 · 66 · 78 · 58 | 68 | 79 · 68 · 66 · 66 · 64 · 75 · 60 | 68 |
| *Segunda tanda:* los sonidos enteros | 75 · 61 · 79 · 72 · 69 · 57 | 69 | 75 · 68 · 100 · 79 · 62 · 73 | 76 |
| **Copias, un sonido detrás del otro** (`usado.js`) | 67 · 72 · 69 · 67 · 68 · 71 | **69** | 108 · 71 · 78 · 67 · 95 · 68 | **81** |
| Lo mismo, 0,3 s cada uno en vez de 1 | 78 · 98 · 79 · 96 · 76 · 77 | 84 | 92 · 76 · 69 · 87 · 67 · 72 | 77 |
| Copias, cada sonido aparte | 84 · 60 · 61 · 89 · 107 · 63 | 77 | 95 · 83 · 107 · 85 · 93 · 88 | 92 |
| Las dos cosas: esas copias, y que existan | 69 · 89 · 76 · 104 · 99 · 78 | 86 | 88 · 74 · 100 · 79 · 108 · 74 | 87 |

  Ya puestos, 51-55 en todas. Huecos, cero en todas, también en frío. Otros procesos ocuparon de 0 a 25 % de un núcleo (37 en una); carga del PC, de 0,4 a 3,9.

- **`existen.js`** abre los dos sonidos con el contexto parado, vuelve a lo de fábrica y lo reanuda. Los siete módulos quedan creados (un oscilador y dos ruidos, dos filtros, otro oscilador y el eco), y el reloj del sonido anda 0,000 s: ni un `process()`. Al reanudar, en los seis segundos de reposo, los osciladores no corren nada; los ruidos, los filtros y el eco sí, en silencio, a 1 µs por llamada (2170 cada uno); las envolventes, tres canales y el secuenciador, 70 llamadas. **No quita nada en `ritmo`.**
- **`usado.js`** no toca la aplicación. `apuntar.mjs` apunta en otra página todo lo que se le pide al motor desde que se enciende (1021 cosas con `ritmo`, 294 más con `secuencia`), y aquí se rehace en el mismo contexto: unos 240 nodos, 13 de ellos worklets del encendido y 7 de los sonidos, con sus cables, parámetros y mensajes, en 13 ms, sin un fallo. Suenan callados y se tiran con `stop`. **En `ritmo` da lo mismo que abrir los sonidos enteros**: 69 y 69.
- **`secuencia` pide además el paso de un sonido al otro.** Con copias de cada sonido por separado se queda en 90-92; seguidas, en 81, contra 76 de los sonidos enteros en la misma tanda: con seis páginas no se distinguen, y dos de las seis pasan de 90. Qué parte del código se calienta en ese paso, sin mirar.
- **Que existan no añade nada que se vea** a las copias (86 y 87, contra 77 y 92). En `secuencia`, solos, 93 contra 108: se pisan casi del todo, y no son del todo sin usar, que el eco y los filtros corrieron en silencio. No se descarta que valga algo ahí.
- **Por dentro**, cronometrado en dos páginas de cada, lo que cuestan de más las cuarenta primeras llamadas de `ritmo` (con el freno puesto): 57 y 53 ms en frío, 7 y 6 con copias, 18 y 12 con los sonidos enteros.
- **Qué le faltaba a `calienta.js`**: el secuenciador y el eco, y que a cada módulo le entrara lo suyo. Es deducción, por comparación. Y que sea el paso por el optimizador del navegador lo sigue siendo también; lo medido es que hace falta *correrlo*, con señal de verdad.
- **Sin medir**: colchones de 44 y 55 ms, otros sonidos, la memoria, y qué copias sobran.

**El arreglo que se propone (F1e3f)**, sin nada en `src/` todavía:

1. **Qué**: copias de los ocho worklets que usan los dos sonidos (oscilador, ruido, filtro grave y agudo, envolvente, canal de salida, secuenciador, eco), unidas entre ellas como en los sonidos y con el secuenciador andando, a una ganancia a cero. No pasan por la aplicación: ni mandos, ni historial, ni autoguardado, ni sesión pueden enterarse, y no salen por el mezclador, así que tampoco en una grabación.
2. **Cómo**: un fichero nuevo, `utils/calentar.js`, escrito a mano con las opciones de `configs/`, como ya hace `utils/pruebaLatencia.js`. Está por ver que una cadena así, más corta, valga como las copias enteras: **se da por buena si llega a 69 y 81 en este banco**. Si no, rehacer lo apuntado (unos 240 kB sin recortar), que está medido pero se queda viejo cada vez que cambia un módulo.
3. **Cuándo**: al girar la llave, con el contexto ya en marcha y `ensureWorkletReady()` cumplido (`encendido.js` y `core/engine.js`); antes no se puede, que sin un gesto el navegador no deja correr el sonido. Una vez por contexto: si se crea otro, otra vez.
4. **Cuánto**: dos segundos, uno por sonido. Con 0,6 s en total, `ritmo` se queda en 84. Mientras dura, el hilo del sonido lleva la carga de un sonido más: **si alguien abre algo o toca una tecla antes, se cortan en el acto**, o serían ellas las que hicieran el hueco.
5. **Tirarlas**: `stop`, y un cable a un nodo que no sigue, como en `utils/latido.js`. El canal de salida no entiende `stop` (`worklets/outputChannel.worklet.js`): así deja de correr, pero puede que no se libere; habría que enseñárselo.
6. **Medir después**: lo que añade al encendido, la memoria y el gasto en reposo; y 44 y 55 ms, que es lo que dirá si el colchón puede bajar. Con tests: que nada de la aplicación cambie, y que al acabar no quede ninguna copia corriendo.

    node design/coste/apuntar.mjs <carpeta>          # deja <carpeta>/calentar.js; con APARTE=1, cada sonido por separado
    ANTES=@<carpeta>/calentar.js FRENO=3.6 node design/coste/abriendo.mjs ../../src ritmo,secuencia 100
    ANTES=@design/coste/existen.js …                 # ANTES="CUANTO = 1000; $(cat design/coste/tope.js)", para los sonidos enteros
    CRONO=<fichero> …; node design/coste/corrido.mjs <fichero>-0-antes.json      # qué código ha corrido al calentar
    node design/coste/peores.mjs <lo que sacan, con «== <condición> · colchón <ms> · carga <n>» delante de cada página>

**Escrito a mano, no llega: no se ha publicado** (F1e3f1, 27-dic-2026). Ya está en `src/` (F1e3g3b2): `utils/calentar.js`, los sitios que lo cortan, el `stop` del canal de salida y los tests. Veintiuna copias, con lo que llevan grabado `ritmo` y `secuencia`, un segundo cada una, al girar la llave (`girar.js`). El mismo banco: 93 ms, freno a 3,6, páginas nuevas y alternadas; el peor de los primeros catorce colchones:

| Tanda | Antes de abrirlos | `ritmo` | media | `secuencia`, detrás | media |
|---|---|---|---|---|---|
| 1 | Nada (en frío) | 85 · 114 · 101 · 113 · 111 · 110 · 104 | 105 | 109 · 75 · 104 · 135 · 141 · 117 · 139 | 117 |
| 1 | A mano, mandos quietos | 73 · 109 · 79 · 98 · 88 · 101 · 83 | 90 | 75 · 94 · 87 · 84 · 96 · 88 · 110 | 91 |
| 1 | Lo mismo, abriendo el sonido nada más girar la llave | 78 · 90 · 113 · 108 · 111 · 93 · 69 | 95 | 104 · 94 · 127 · 95 · 107 · 88 · 69 | 98 |
| 2 | Nada (en frío) | 100 · 88 · 125 · 125 · 117 · 122 · 96 | 110 | 163 · 99 · 115 · 109 · 133 · 94 · 120 | 119 |
| 2 | A mano, con los mandos en rampa | 79 · 110 · 83 · 73 · 100 · 89 · 101 | 91 | 84 · 93 · 93 · 121 · 84 · 130 · 81 | 98 |
| 3 | A mano, con los mandos en rampa | 83 · 75 · 92 · 67 · 79 · 84 | 80 | 79 · 101 · 97 · 69 · 106 · 76 | 88 |
| 3 | **Copias apuntadas** (`usado.js`) | 72 · 78 · 79 · 78 · 75 · 81 | **77** | 67 · 67 · 67 · 84 · 71 · 66 | **70** |

  Huecos, cero en todas. Ya puestos, 45-58 (69 en una). En la tanda 2, otros procesos ocuparon 267 y 58 % de un núcleo en dos de los 28 sonidos; no se han quitado.

- **Quita entre la mitad y dos tercios de lo que quitan las apuntadas**, y no siempre: con las trece páginas de las rampas, 86 y 93 de media, y seis de los 26 sonidos pasan de 100. Las apuntadas, en las mismas condiciones, vuelven a bajarlo (77 y 70), sin ninguna de más de 84: el banco mide lo mismo que antes, y lo que falta está en la cadena.
- **Las rampas no han servido**: 90 y 91 sin ellas, 86 y 93 con ellas. Eran una suposición (que un worklet corre por otro camino con un parámetro que se mueve), y se queda sin comprobar.
- **Qué les falta a las copias a mano, sin saber.** Las apuntadas son unos 240 nodos contra unos 60: llevan además los módulos del encendido, el resto de la matriz y todos los mensajes en su orden. Tampoco es del todo la misma comparación: las de mano salen al girar la llave, tras parar y reanudar el motor, y las apuntadas, con el motor andando de antes. Antes de buscar más piezas, medir las de mano sin girar la llave.
- **Lo siguiente que probaría**: quitarle a lo apuntado mitades hasta que deje de valer. Dice qué hace falta sin adivinar.
- **El corte**: fallaban 14 de sus 16 tests. Aclarado y arreglado en F1e3g3a, más abajo.
- **Con «Encender al abrir»** no calentaba; ahora sí (F1e3g3a).
- **Sin medir**: la memoria, el reposo cinco segundos después, encender con `ritmo` ya puesto, si las copias se liberan, Firefox, WebKit y el escritorio.

    ANTES=@design/coste/girar.js FRENO=3.6 node design/coste/abriendo.mjs ../../src ritmo,secuencia 100      # con A_MEDIAS=<ms>, sin esperar a que acabe

**El techo: con el atasco quitado, qué colchón aguantaría** (F1e3g1, 27-dic-2026). Chromium, freno a 3,6, páginas nuevas, ocho de cada, alternadas; la web, la de a10f935e en todas. El peor de los primeros catorce colchones, en % de lo que dura; las copias son las apuntadas (`usado.js`):

| Colchón de verdad (pedido) | `ritmo`, en frío | con copias | `secuencia`, en frío | con copias |
|---|---|---|---|---|
| 46 ms (44) | 126 · 181 · 184 · 195 · 154 · 158 · 161 · 172, media **166** | 83 · 103 · 71 · 71 · 74 · 85 · 85 · 76, media **81** | 113 · 140 · 124 · 149 · 94 · 131 · 119 · 172, media **130** | 69 · 113 · 71 · 64 · 90 · 74 · 74 · 83, media **80** |
| 55 ms (55) | 147 · 128 · 174 · 149 · 151 · 109 · 88 · 101, media **131** | 105 · 80 · 75 · 73 · 94 · 75 · 71 · 98, media **84** | 149 · 113 · 113 · 168 · 130 · 155 · 111 · 96, media **129** | 88 · 75 · 69 · 98 · 67 · 67 · 65 · 90, media **77** |
| 73 ms (70) | 115 · 126 · 134 · 105 · 93 · 102 · 126 · 95, media **112** | 72 · 62 · 72 · 105 · 92 · 63 · 66 · 62, media **74** | 126 · 115 · 95 · 80 · 113 · 95 · 141 · 85, media **106** | 69 · 82 · 70 · 103 · 76 · 67 · 62 · 66, media **74** |
| 102 ms (100), lo de hoy en los móviles | 88 · 106 · 102 · 106 · 93 · 90 · 124 · 103, media **102** | 75 · 86 · 68 · 86 · 70 · 70 · 91 · 73, media **77** | 91 · 103 · 75 · 82 · 112 · 115 · 84 · 106, media **96** | 65 · 66 · 71 · 97 · 68 · 61 · 76 · 63, media **71** |

Los huecos, y los colchones que llegan tarde cuando ya ha pasado lo de abrir (de 1,5 a 6 s), sumando las 16 aperturas:

| | Huecos, en frío | con copias | Tarde, pasado el arranque, en frío | con copias |
|---|---|---|---|---|
| 46 ms | 1 (`ritmo`) | 0 | 12 | 14 |
| 55 ms | 0 | 1 (`secuencia`, a los 5,4 s de abrirlo) | 13 | 15 |
| 73 ms | 0 | 0 | 1 | 3 |
| 102 ms | 0 | 0 | 0 | 0 |

  Ya puestos, 46-50 en todas. Otros procesos, de 0 a 35 % de un núcleo (42 en una).

- **Los huecos no deciden nada**: uno en frío y uno con copias. El banco no da huecos bastantes ni con 46 ms, así que **no está probado que el arreglo quite cortes que se oigan**; lo que se ve es margen.
- **El margen sí crece, y mucho**: con copias, 46 ms van al abrir más holgados (81 y 80) que hoy 102 en frío (102 y 96).
- **Pero por debajo de 73 queda otra cosa**: colchones sueltos que se pasan de 100 sin haber abierto nada, igual con copias que sin ellas. Con 102 no hay ninguno. Son del banco (F1e3h, abajo). El único hueco con copias fue uno de esos.
- **Lo que se propone**: seguir con el arreglo, y **probar 73 ms (pedir 70) en un móvil**, no 55 ni 44. Es un cuarto menos que hoy, no la mitad. Antes de bajar más hay que saber de dónde salen esos sueltos. No se cambia nada de fábrica por esto: el banco se parece al móvil en el orden, no en las cifras.

**De qué son los colchones sueltos: del banco, no del sonido** (F1e3h, 27-dic-2026). `sueltos.mjs` deja el sonido puesto 45 s y lee cada 2 ms cuánto trabaja y cuánto espera turno el hilo del sonido, y quién está en su núcleo. Con 46 ms de colchón, cinco páginas de cada, alternadas, unos 970 colchones en cada una:

| | Freno | Tarde (más del 100 %) | Lo normal, en % | El peor |
|---|---|---|---|---|
| Página vacía, con un worklet que gasta siempre lo mismo | 3,6 | **0 · 0 · 0 · 0 · 0** | 47-52 | 70 |
| La misma, pintando en WebGL | 3,6 | **1 · 18 · 65 · 8 · 2** | 70-73 | 286 |
| `ritmo` | 3,6 | **1 · 2 · 50 · 5 · 74** | 44-60 | 154 |
| `ritmo`, sin pintar nada (`quieta.js`) | 3,6 | **0 · 0 · 0 · 0 · 0** | 23-25 | 51 |
| `ritmo`, pintando, con los demás hilos del navegador fuera de ese núcleo (`DESPEJA=1`) | 3,6 | **0 · 0 · 0 · 0 · 0** | 25-32 | 67 |
| Lo mismo, frenado hasta volver a parecerse al móvil | 5,5 | **0 · 0 · 0 · 0 · 0** | 37-46 | 87 |

  En la tercera página vacía que pinta, otro proceso ocupó 185 % de un núcleo: esos 65 no cuentan. En las demás, de -2 a 7 %. Esa página da además cientos de huecos aunque sus colchones no lleguen tarde; no he mirado por qué.

- **Qué pasa.** Este PC pinta el WebGL con el procesador: seis hilos, al 50-65 % cada uno. Cuando uno cae en el núcleo del sonido, el sonido espera: el banco lo pone el último de la cola (`cpu.weight` 1). Y el freno lo empeora, porque cree que el rato del otro ha sido del sonido y se cobra 2,6 veces lo mismo.
- **Visto en los tardíos**: el sonido trabaja lo de siempre (5,3-6,2 ms, y lo normal son 5,4) y espera el triple (42-48 ms, por 15); el otro hilo tiene el núcleo de 6 a 10 ms, y el freno, de 33 a 38 en vez de 13-15.
- **Queda descartado, para estos sueltos**: el recolector de basura y cualquier trabajo de más del hilo del sonido. Que la página, al pintar, retrase el sonido **en un móvil** no queda ni probado ni descartado: allí pinta la gráfica, pero sus hilos también gastan procesador. Los tirones de 15 a 30 ms de más arriba serán lo mismo; no lo he comprobado módulo a módulo.
- **Las cifras de antes, con el freno a 3,6, llevan esto dentro**: entre un tercio y la mitad de aquel 50 % «como el móvil» lo ponían los hilos que pintan. Las comparaciones alternadas valen, que les tocaba a las dos partes; las cifras sueltas y los colchones más cortos, no tanto.
- **¿Menos de 73 ms?** Los sueltos ya no lo impiden, pero **todavía no se puede proponer**: falta medir lo de abrir un sonido, con el arreglo puesto, en el banco corregido. La aplicación no necesita ningún arreglo por esto; el banco, sí: `DESPEJA=1` y `FRENO=5.5`, que vale también en `abriendo.mjs`. Con 46 ms y así, el sonido ya puesto no pasa de 87 en 225 s: cabe, sin mucho de sobra. (Con 46 ms, 5,5 frena menos de la cuenta: F1e3f2, más abajo.)
- **Al abrir, solo un indicio**: en frío, con `DESPEJA=1` y freno 6 (demasiado: 65 % ya puesto), tres páginas y seis sonidos, ninguno tarde pasado segundo y medio, pero el atasco siguió ahí (221-232 `ritmo`, 145-209 `secuencia`, con huecos). No se compara con la tabla de arriba, que es de otro freno. Con copias no salió: a `usado.js` hay que darle delante lo que apunta `apuntar.mjs`, y no lo hice.

    FRENO=5.5 DESPEJA=1 node design/coste/sueltos.mjs ritmo 44 45

**La llave no estropea las copias a mano**: con 102 ms, ocho páginas de cada, en la misma web con el parche puesto, alternadas (`mano.js` las llama con el motor en marcha; `girar.js`, tras pararlo y reanudarlo). En frío y apuntadas, las de la última fila de arriba:

| Copias a mano | `ritmo` | media | `secuencia`, detrás | media |
|---|---|---|---|---|
| Sin girar la llave | 80 · 74 · 72 · 63 · 66 · 78 · 65 · 106 | 76 | 92 · 90 · 113 · 81 · 74 · 80 · 79 · 90 | 87 |
| Girándola | 90 · 71 · 113 · 67 · 63 · 71 · 74 · 73 | 78 | 73 · 107 · 79 · 72 · 118 · 77 · 100 · 85 | 89 |

- Entre una y otra no se distingue nada. **En `ritmo`, además, las de mano valen lo mismo que las apuntadas** (76 y 78, contra 77).
- **Lo que les falta está en `secuencia`**: 87 y 89, contra 71. Juntando las 16 a mano, la diferencia sería casualidad una vez de cada cien. Es lo que hay que buscar partiendo lo apuntado: lo de `secuencia`, o el paso de un sonido al otro, que las de mano no hacen (sueltan una y montan la otra).

**Lo que faltaba: pasar de un sonido al otro sin soltar los módulos** (F1e3g2, 27-dic-2026). Colchón de 102 ms, freno a 3,6, ocho páginas nuevas de cada, alternadas, la web de 0bb7a086 con el parche puesto en todas y sin girar la llave; el peor de los primeros catorce colchones, en %:

| Antes de abrirlos | `ritmo` | media | `secuencia`, detrás | media |
|---|---|---|---|---|
| Nada (en frío) | 97 · 103 · 119 · 102 · 85 · 105 · 102 · 87 | 100 | 108 · 93 · 106 · 94 · 88 · 105 · 83 · 83 | 95 |
| Copias apuntadas | 67 · 69 · 74 · 71 · 54 · 54 · 61 · 73 | 65 | 69 · 66 · 64 · 60 · 61 · 60 · 63 · 73 | **65** |
| A mano, como estaban: se suelta una y se monta la otra | 69 · 70 · 66 · 74 · 63 · 97 · 79 · 63 | 73 | 87 · 81 · 85 · 80 · 70 · 90 · 90 · 70 | **82** |
| **A mano, pasando de una a otra** | 81 · 82 · 69 · 69 · 91 · 68 · 69 · 67 | 75 | 86 · 59 · 55 · 57 · 57 · 77 · 82 · 64 | **67** |

  Huecos, cero en todas; ya puestos, 45-47; otros procesos, de 0 a 14 % de un núcleo.

- **`secuencia` llega a lo de las apuntadas** (67 y 65), y `ritmo` no pierde nada (75 y 73). Son 14 copias en vez de 21. No ha hecho falta partir lo apuntado.
- **La receta**, ya en `utils/calentar.js` (`pasar()`): al segundo de `ritmo`, con sus módulos vivos, se llevan los mandos a los de `secuencia` por rampa (el bombo pasa a ser la voz aguda; el filtro de la caja, el de la grave; ruidos, platillo y tercera envolvente, a cero), se quitan todos los pines, se duerme todo con `setDormant`, y a los 10 ms se ponen los pines nuevos, nace el eco, arranca el secuenciador y despierta lo que suena. Es lo que hace la aplicación, en el mismo orden.
- **Qué parte de eso cuenta, sin separar**: van juntos dormir y despertar, quedarse sin entradas, los mandos que bajan a cero y algún valor distinto (la envolvente de la voz aguda saca también su voltaje).
- **Con reservas**: es una tanda, y tres de las ocho de `secuencia` siguen en 77-86, cosa que con las apuntadas no pasa. Entre 82 y 67 la casualidad daría algo así una o dos veces de cada cien.
- **Los tests del parche**: fallaban 16 de 37. Pasan todos desde F1e3g3a, aquí debajo.
- **Sin medir**: girando la llave (con la receta de antes daba igual); el texto final del parche, que es el medido con dos retoques que no cambian nada y solo se ha comprobado que suena; cortarlo justo en los 10 ms del paso; otros colchones, otros sonidos, Firefox, WebKit, el escritorio y ningún móvil.

    ANTES=@design/coste/mano.js FRENO=3.6 node design/coste/abriendo.mjs ../../src ritmo,secuencia 100

**El corte, de fiar: el arreglo queda listo en el parche, sin publicar** (F1e3g3a, 27-dic-2026).

- **Por qué fallaban los catorce**: Node hace caso de un `true` (escuchar antes que nadie) al poner una escucha, y no al quitarla. Las de las copias ya acabadas seguían puestas, y la primera en enterarse de un toque era una vieja, que daba por acabada a la nueva sin soltarla. Los navegadores sí las quitan: allí no pasaba. Pero el código se dejaba: ahora las quita de un modo que vale en los dos sitios, y cada copia solo puede acabar la suya. Cada cosa por separado basta para que pasen.
- **Lo que faltaba de verdad en el corte**: lo que se tocara *mientras arrancaba el sonido* no contaba, y las copias empezaban encima. Ahora se escucha desde que se gira la llave (`calentarCuando`): si se abre o se mueve algo, llega MIDI, OSC o la sala, se pulsa una tecla o hay un dedo en un mando, no se empieza. Y un fallo dentro de los 10 ms del paso, o de un módulo ya andando, no lo recogía nadie: ahora se suelta todo y sale como error en el registro, que los avisos no salen en lo publicado.
- **«Encender al abrir»** calienta también, con el primer toque, y se corta igual. Si ese toque abre un sonido o es una tecla, no calienta: ese primer sonido se abre en frío, como hoy.
- **Tests**: los del corte, ahora en tres momentos (antes del paso, en sus 10 ms y después), miran que no queden copias, relojes, cables ni escuchas. Rompiendo el código a propósito, fallan. `npm test`, entero, con el parche puesto sobre cb6a90a5: 6409 de 6409.
- **En Chromium** (`cortando.mjs`, siete casos): última copia parada a menos de 1 ms de la tecla, también en el paso; con un sonido abierto a mitad, paradas 74 ms antes de que esté puesto. Pasada la basura, el navegador ha soltado todas: 14 de 14, o 12 de 12. El «no suena hasta el primer toque» va fingido en el guion, que Playwright cuenta sus consultas como toques.
- **Lo que no cubre**: si el sonido tarda tanto en arrancar que la aplicación lo da por perdido y luego llega, no se calienta; tampoco si el motor se quita y se pone en Ajustes.
- **Desde F1g4a los pines de la aplicación van derechos al worklet**, sin ganancia en medio; en las copias siguen llevándola. Lo medido es de antes: al repetir las ocho páginas, si sale peor, empezar por ahí.
- **Le queda a F1e3g3b**: las ocho páginas girando la llave (la cadena es la misma, pero no se ha vuelto a medir), lo que añade al encendido, la memoria, el gasto en reposo, Firefox, WebKit y el escritorio, y publicar. **Ojo**: los guiones y `test:audio` abren el Synthi encendido, y con el parche ahora también calientan los dos primeros segundos; las medidas «en frío» necesitan esperar o cortarlo.

    node design/coste/cortando.mjs      # SOLO=<texto>, un caso

**Medido girando la llave: sí, se publica** (F1e3g3b1, 28-dic-2026). El parche tal como estaba, sobre aa66fdd9, contra el mismo código sin él; colchón de 102 ms; páginas nuevas, alternadas, **abiertas apagadas y girando la llave en las dos** (`APAGADO=1`). El peor de los primeros catorce colchones, en %:

| Banco | | `ritmo` | media | `secuencia`, detrás | media |
|---|---|---|---|---|---|
| **Corregido** (`DESPEJA=1 FRENO=5.5`) | Sin arreglo | 126 · 121 · 119 · 122 · 116 · 151 · 120 · 122 | 125 | 131 · 108* · 121 · 121* · 125 · 129 · 127 · 125 | 123 |
| | Con él | 117 · 105* · 108 · 110 · 116 · 110 · 96 · 108 | **109** | 81 · 85 · 87 · 78 · 84 · 76 · 125 · 78 | **87** |
| El de antes (`FRENO=3.6`), con el ruido de los hilos que pintan | Sin arreglo | 85 · 91 · 97 · 96 · 98* · 78 · 97 · 77 · 82 · 86 · 80 | 88 | 103 · 85 · 118 · 122 · 115* · 79 · 115 · 84 · 94 · 84 · 103 | 100 |
| | Con él | 83 · 64 · 79 · 91 · 60 · 83 · 96 · 89 · 87 · 78 · 72 | 80 | 56 · 58 · 52 · 77 · 53 · 55 · 82 · 83 · 61 · 106 · 59 | 67 |

  (*) Con otros procesos ocupando de 41 a 127 % de un núcleo. Del banco de antes se ha quitado una vuelta, con cuatro núcleos ocupados por otros en las dos condiciones (125 y 61 con él, 194 y 57 sin él; huecos, 2 y 11), y no se cuenta la pareja con la que se probaron los guiones (100 y 70 con él, 87 y 80 sin él). En las demás, ningún hueco. Ya puestos, 59-62 en el corregido y 44-50 en el otro: los dos frenos no se comparan entre sí.

- **Baja en los dos sonidos**: 16 puntos en `ritmo` y 36 en `secuencia`. Que saliera así por casualidad, menos de una vez de cada mil. En `secuencia`, siete de las ocho dejan de llegar tarde.
- **En `ritmo` no basta**: siete de ocho siguen pasando de 100, por menos. Es el primero que se abre; qué le falta, sin mirar.
- **En el banco de antes baila mucho**: las siete primeras vueltas daban 79 contra 92 y 62 contra 105; las cuatro siguientes, 82 contra 81 y 77 contra 91. En `ritmo`, solo con ese banco, no se podría asegurar nada. Por eso se repitió en el corregido.
- **Los pines derechos** (F1g4a) no lo han estropeado: 67 en `secuencia`, como antes. El parche no se ha tocado, y entra limpio en 4a5af5e1.
- **Sigue sin probarse que quite cortes que se oigan**: con 102 ms no hay huecos ni sin él. Lo que da es margen.

Lo que añade, sin tocar nada tras la llave (`encendiendo.mjs`; de cinco a seis páginas de cada, la mitad con la pantalla frenada a la cuarta parte):

| | Sin arreglo | Con él |
|---|---|---|
| De la llave a poder sonar | 9 · 60 · 66 ms; con la pantalla frenada, 123 · 123 | 13 · 13 · 71 ms; frenada, 132 · 135 · 145 |
| Pantalla parada en los 3 s siguientes, de más de 50 ms (frenada) | 409 · 382 ms | 424 · 458 · 436 ms |
| Trabajo del hilo del sonido en esos 3 s | 11-16 ms | 284-453 ms (un 10-15 % de un núcleo de este PC) |
| Memoria de la página, sobre unos 415 MB: al acabar de calentar | +16 | +26 |
| Lo mismo, a los 40 s | +4 | +14 |
| Hilo del sonido en reposo, de 5 a 15 s después | 3,5-4,0 milésimas de un núcleo | 6,4-6,8 |
| Lo mismo, de 30 a 40 s | 3,9-4,1 | 3,8-4,1 (5,3 en una) |

- **Al encendido, unos 14 ms, y solo se ven con la pantalla frenada. A la memoria, unos 10 MB, que a los 40 s seguían ahí. Al reposo, nada**, pero no enseguida: hasta 15 s después quedan 3 milésimas de un núcleo; a los 30, ya no. De qué son, sin mirar (lo parecido: las copias, paradas, hasta que pasa la basura).
- La primera pareja (carga de más de 5) no está en la tabla.
- **Sin medir**: Firefox, WebKit, el escritorio, otros sonidos, menos colchón, la memoria pasados 40 s y ningún móvil.

    FRENO=5.5 DESPEJA=1 APAGADO=1 CERROJO=<fichero> design/coste/alternadas.sh <salida> 8 "sin|100|@design/coste/girar.js|<web>" "con|100|@design/coste/girar.js|<web con el parche>"
    node design/coste/encendiendo.mjs <web> 4 40

**En `src/`, probado en los navegadores y en el escritorio, y publicado** (F1e3g3b2 y b3, 28-dic-2026). `calentando.mjs`, seis casos sobre la aplicación compilada, con una tarjeta de prueba (`design/multicanal/aplicacion/banco.sh`) que graba lo que sale. `npm test`, 6410 de 6410.

| | Copias (la llave, sin tocar) | Sale mientras calienta | «ritmo», después | Lo que ha salido mal |
|---|---|---|---|---|
| Chromium | 14, y se paran 14 | 0, también en la tarjeta | suena en los cinco casos que llegan | «Encender al abrir» con un toque en la pared: no empezaba. Era del guion (abajo) |
| Firefox | 14 y 14 | 0 y 0 | suena en los seis | Un error de `setPointerCapture`, con el dedo inventado del guion |
| WebKit | 14 y 14, contadas en el hilo del sonido | 0 y 0 | suena en los seis | Salían 0 paradas de 14: era la cuenta del guion (abajo) |
| Escritorio, estéreo | 14 y 14 | 0 y 0 | suena en los seis | Solo el aviso de MIDI, que en esta máquina no hay |
| Escritorio, 16 canales | 14 y 14 | 1e-10 a la salida y 8e-11 en la tarjeta (unos -200 dB): lo mismo que sin copias | suena en los seis | Lo mismo del MIDI |

- Al tocar un mando o una tecla, las copias se sueltan en menos de 1 ms donde se ha visto; al quitar la llave, en 12-17. Apagar y volver a girar no las repite, y el sonido sigue.
- **Las tres dudas** (F1e3g3b3). *Chromium, al abrir encendido*: sin preguntarle nada a la página, calienta con el primer toque. Playwright cuenta cada `evaluate` como un toque, y `reanudar()` se rinde a los 4 s de un toque que no hace sonar nada: al llegar el de
  verdad ya no se esperaba. A una persona solo le pasaría con una salida que tarde más de 4 s en arrancar, y lo que pierde es el calentamiento. *WebKit*: contadas las vueltas de cada copia en su propio worklet, se paran las 14 (12 si se corta antes del eco) y
  las 14 contestan que han acabado; ninguna queda calculando. *Los 16 canales*: en
  reposo y sin ninguna copia sale lo mismo, 1,0e-10 y 7,8e-11, dos veces de dos: es de la aplicación. (`multicanal.json` con `activo` en el perfil, y el `PATH` de `conapp`; si no, se abre en estéreo.)
- **Le falta**: si en Firefox y WebKit aporta algo, que solo se ha visto que no estorba (abajo).

**Lo publicado baja lo mismo que a mano** (F1e3g3b4, 28-dic-2026). La misma web en las dos, con la llave de verdad; en una, el calentamiento se corta antes de empezar (`SIN_CALENTAR=1`: 0 copias, por 14). Banco corregido, 102 ms, tres páginas de cada, alternadas; compañía, de -3 a 10 %; ningún hueco:

| El peor de los primeros catorce colchones, en % | `ritmo` | media | `secuencia`, detrás | media |
|---|---|---|---|---|
| Sin calentar | 119 · 121 · 110 | 117 | 113 · 142 · 135 | 130 |
| Calentando | 101 · 97 · 103 | **100** | 74 · 82 · 76 | **77** |
| *A mano, ocho páginas: sin y con* | | *125 y 109* | | *123 y 87* |

- Baja 17 puntos en `ritmo` (a mano, 16) y 53 en `secuencia` (a mano, 36). Con tres páginas vale para decir que sigue bajando, no que baje más. `ritmo` se queda en el borde: dos de tres pasan de 100. Ya puestos, 57-58 en las dos.
- **Los guiones que abren encendidos** (`abriendo`, `huecos`, `sueltos`, y `latencia` con `SONANDO`) esperan ahora a que acabe, y lo dicen en la línea «calor:» (`calor.mjs`): que ha calentado, que se ha cortado o que no ha empezado. Con `APAGADO=1`, lo dice `girar.js`. Las cifras de esos guiones entre la 0.10.0-20261228.022957 y hoy pueden llevar un calentamiento a medias.
- **En Firefox y WebKit también aporta: se deja** (F1e3g3b5, 28-dic-2026, `primer_sonido.mjs`). Lo que trabaja el hilo del sonido, en % de un núcleo; la mediana de cinco páginas (cuatro en Firefox y en `ritmo` sin calentar de WebKit; siete y cuatro en Chromium), alternadas, y entre paréntesis la menor y la mayor. Los % solo se comparan dentro del mismo navegador:

| | El peor tramo de 100 ms al abrir: calentado | sin calentar | Primer segundo: calentado | sin calentar | Ya puesto |
|---|---|---|---|---|---|
| Firefox, `ritmo` | 19 (17-20) | 32 (28-33) | 10,2 | 11,1 | 12 |
| Firefox, `secuencia` | 13 (12-13) | 30 (28-32) | 7,9 | 10,6 | 10 |
| WebKit, `ritmo` | 28 (19-30) | 33 (29-37) | 13,4 | 15,7 | 14 |
| WebKit, `secuencia` | 19 (14-22) | 27 (24-30) | 12,9 | 16,2 | 11 |
| Chromium, `ritmo` | 25 (20-28) | 28 (25-31) | 12,2 | 13,0 | 10 |
| Chromium, `secuencia` | 21 (19-23) | 33 (31-36) | 11,5 | 13,3 | 10 |

| Lo que cuesta calentar | Primer segundo | El otro | Su peor tramo | Encendido y callado |
|---|---|---|---|---|
| Firefox | 13 | 12 | 29 (26-39) | 1,5 |
| WebKit | 21 | 18 | 40 (25-57) | 2 |
| Chromium | 9-15 | 11 | 36 (30-41) | 0,2 |

  - **Firefox**: donde más se nota, y sin que se crucen las páginas. **WebKit**: en `secuencia`, claro; en `ritmo` se rozan, y con cinco páginas solo vale decir que apunta a lo mismo.
  - **Una tecla tocada mientras calienta**: el hilo ya lleva encima lo de `ritmo` puesto (Firefox) o vez y media (WebKit), y al empezar un pico como el de abrir un sonido en frío, o mayor en WebKit. El riesgo de Chromium (F1e3i2a2) está también allí, y lo que se haga con él vale para los tres. La tecla en sí no se ha probado, ni se han contado huecos: esos dos navegadores no los dicen.
  - **El reloj del sonido de Chromium arranca tarde**: el contexto dice «running» y sigue parado hasta más de un segundo (`DETALLE=1`). Como calentar cuenta los segundos por el reloj de la página, la primera copia se gasta casi sin trabajar.
    No es la carga, como se creyó: es tener un servidor de sonido delante (F1e3g3b6, abajo). En Firefox y WebKit no se ha visto.
  - **Con otro trabajo en casa** todo el rato (entre dos y cinco núcleos): valen las comparaciones, no las cifras sueltas. Por eso en Chromium la diferencia de `ritmo` sale menor que la conocida; contando colchones enteros, que es lo suyo allí, el peor sale en 18-24 % calentado y 25-29 sin calentar (cuatro páginas de cada). WebKit se cayó en tres páginas, dos sin calentar y una de las otras.

    FRENO=5.5 DESPEJA=1 APAGADO=1 CERROJO=<fichero> design/coste/alternadas.sh <salida> 3 "sin|100|@design/coste/girar.js|../../src|SIN_CALENTAR=1" "con|100|@design/coste/girar.js|../../src"

    BANCO=<carpeta con pw/>; . design/multicanal/aplicacion/banco.sh; arranca; node design/coste/calentando.mjs; para      # NAVEGADOR=, ESCRITORIO=<perfil>, CANALES=1, SOLO=<texto>

**Contar el calentamiento por el reloj del sonido: arregla la primera copia, pero no se nota al abrir, y no se publica** (F1e3g3b6, 29-dic-2026). `primer_sonido.mjs ritmo`, Chromium, alternadas; medianas; «entera», la primera copia sonó al menos un segundo:

| | Páginas: antes y con el cambio | La primera, entera | Calentar dura | Peor tramo de 100 ms al abrir | Su peor colchón |
|---|---|---|---|---|---|
| Servidor de sonido, PC libre | 10 y 10 | 0 y 10 | 2,1 y 3,0 s | 21 y 20 % | 17,5 y 17 |
| Servidor de sonido, cuatro núcleos ocupados | 10 y 10 | 2 y 10 | 2,2 y 2,8 s | 20 y 20 % | 18 y 16 |
| Sin servidor, cuatro ocupados | 7 y 7 | 7 y 7 | 2,2 y 2,2 s | 21 y 19 % | 18 y 16 |

  - **Con servidor falla casi siempre**, 18 de 20, y también con el PC libre: suena 0,1-0,4 s de su segundo. Sin él, en ninguna de 15. Se ha visto con PulseAudio y una salida nula; con una tarjeta de verdad, en Windows o en un móvil, sin mirar. Con los cuatro núcleos ocupados, otro trabajo del ordenador gastaba además unos tres.
  - **La segunda copia ya calienta casi todo**: por eso al abrir `ritmo` las páginas se cruzan. `secuencia` no se ha medido, ni los huecos.
  - Firefox: 26 ms más en total (2006 y 2032). WebKit: 2 menos (2015 y 2013). Tres páginas de cada; siguen calentando y sin errores, salvo una caída de WebKit con lo de antes.
  - El cambio, con sus tests, en `calentar_por_el_reloj_del_sonido.patch` (`git am`): un segundo del reloj del sonido por copia, y un tope de cinco del de la página.

**Qué colchón cabe ya: 73 ms sí, 55 no, y solo por el primer sonido** (F1e3f2, 28-dic-2026). Lo publicado, girando la llave, con `DESPEJA=1`, y el freno **igualado para cada colchón** (abajo). Primero `ritmo`, detrás `secuencia` y `viento`; páginas nuevas, alternadas; compañía, de -3 a 15 %:

| Colchón (pedido), freno | Páginas | Huecos al abrir `ritmo` | Su peor colchón, en % | Huecos al abrir `secuencia` y `viento` | El peor de cada uno | Ya puestos: huecos y el peor |
|---|---|---|---|---|---|---|
| 102 ms (100), 5,5 | 2 | 0 · 0 | 104 · 103 | 0 | 88 y 77 | 0; 77 |
| **73 ms (70), 6,5** | 5 | **0 · 0 · 0 · 0 · 0** | 132 · 132 · 116 · 122 · 118 | 0 | 105 y 108 | **0**; 92 |
| 55 ms (55), 7 | 5 | **5 · 13 · 0 · 12 · 2** | 155 · 157 · 147 · 142 · 155 | 0 | 123 y 117 | 0; 115 |
| 46 ms (44), 7,5 | 2 | **34 · 18** | 163 · 179 | 0 | 92 y 117 | 0; 124, y de 15 a 18 tarde por minuto |

  Ya puestos: `secuencia` un minuto y `viento` 40 s en cada página. Aparte, una página más de 73 (0 huecos, 135) y otra de 46 (33 huecos, 165), con `ritmo` solo.

- **Lo que se propone: 73 ms (pedir 70), a confirmar en un móvil** (F1e4). Riesgo: `ritmo` al abrir se pasa de 100 (116-135; con 102 ms, 103-104) y lo salva lo que el navegador guarda de más. Seis aperturas sin un hueco no dicen «nunca»: con esa cuenta, aún podría fallar hasta en cuatro de cada diez.
- **55 y 44 los impide solo el primer sonido que se abre**: F1e3i hace falta para bajar de 73. Que sea por ser el primero y no por ser `ritmo`: abierto otra vez en la misma página, su peor baja de 90-117 a 53-86 (con el freno a 5,5). Con otro sonido el primero, sin probar.
- **Al tocar cabe menos que al abrir**: ya puestos, 55 ms aguantan sin un hueco (ocho minutos), con algún colchón al límite; 46, también sin huecos, pero sin margen. Podría valer un colchón al abrir y otro al tocar; no está hecho, ni mirado si cambiarlo en marcha corta el sonido.
- **El freno no aprieta igual con todos los colchones**: a 5,5, el hilo gasta siempre lo mismo (11 %), pero va 4,9 veces más despacio con 102 ms, 4,6 con 73, 4,0 con 55 y 3,4 con 46. **Con el mismo freno, un colchón corto sale mejor de lo que es**: así, 16 páginas (cinco de 102 y de 73, tres de 55 y de 46) no dieron ni un hueco. La cifra
  sale ahora en la línea «puesto» y es la que hay que igualar. Aún se queda corto en 55 (4,2-5,1) y en 46 (3,4-4,5): esos dos irían, si acaso, peor. Con 46 y freno 9 se pasa (10,8) y no vale. Lo de F1e3h de que 46 ms «cabe» ya puesto estaba medido con ese regalo, y a la tabla del techo, a 3,6 en todos, seguramente le pase lo mismo.
- **Sin medir**: `ritmo` ya puesto con el freno igualado, más de 15 s (con 5,5 y 73 ms, cinco veces 75 s: 0 huecos); tocar las teclas o mover mandos con el sonido puesto; otros sonidos; Firefox, WebKit, el escritorio y ningún móvil.

    DESPEJA=1 APAGADO=1 LIMITE=300 SONIDOS=ritmo,secuencia:60,viento:40 CERROJO=<fichero> design/coste/alternadas.sh <salida> 5 "73|70|@design/coste/girar.js|../../src|FRENO=6.5" "55|55|@design/coste/girar.js|../../src|FRENO=7"

**Los huecos del primer sonido, por dentro** (F1e3i, 28-dic-2026). A 55 ms, freno 7 (4,7-5,4 veces más despacio), `DESPEJA=1`, girando la llave, con el calentamiento de hoy, páginas nuevas:

| Huecos al abrir, cinco páginas de cada | El primero | Detrás de otro |
|---|---|---|
| `ritmo` | **18 · 21 · 26 · 5 · 1** | 0 (diez páginas: tras `secuencia` y tras `viento`) |
| `viento` | 0 · 9 · 1 · 2 · 0 | 0 (diez) |
| `secuencia` | 0 · 0 · 0 · 0 · 0 (el peor colchón, 115-140 %) | 0 (diez) |

- **Es el primer sonido, y según lo que pese**, no solo `ritmo`. Cinco sin hueco no son «nunca»: `secuencia` la primera también pasa de 100. Compañía, de -2 a 11 %, salvo en dos de `ritmo` el primero (16 y 34, las de 18 y 26 huecos); quitadas, quedan 21 · 5 · 1.
- **Se oirían.** `oye.mjs` (`OYE=1`) sitúa cada hueco: el navegador pide un colchón cada 55 ms y guarda uno de más; el que acaba más de dos colchones tarde se tira entero y sale silencio. La regla cuadra con lo que cuenta él, uno arriba o abajo. De los 92 colchones perdidos que
  sitúa (siete páginas), **los 92 llevaban sonido y el volumen ya devuelto**: vuelve a los 120-250 ms de pedirlo, el primero se pierde a los 200-550 y el último acaba entre los 710 y los 1655. No es un tirón: los colchones tardan 80-90 ms en vez de 55 y el retraso se va sumando.
- **Bajar el volumen hasta que pase** taparía el atasco, pero el sonido tardaría en salir de 0,5 a 1,5 s más de lo que tarda hoy. Una vez por página, y solo con un colchón de menos de 73 ms.
- **Qué tarda.** `CRONO` y `atasco.mjs`: los ms que gasta de más cada cosa en los primeros 900, sobre lo que gasta ya puesto (el freno va dentro):

| Primera vez, `ritmo` | En total | Entre módulos (el navegador) | Filtros | Canales de salida | Huecos |
|---|---|---|---|---|---|
| Sin calentar (3 páginas) | 316 · 387 · 328 | 81 · 110 · 80 | 55 · 52 · 83 | 47 · 63 · 60 | 15 · 35 · 9 |
| Hoy, calentando (5) | 267 · 256 · 309 · 229 · 167 | 88 · 118 · 112 · 108 · 66 | 91 · 55 · 103 · 76 · 39 | 23 · 53 · 49 · 26 · 32 | 1 · 0 · 17 · 0 · 0 |
| Hoy, y los módulos de verdad ya creados, sin sonar (5) | 214 · 175 · 75 · 264 · 183 | 61 · 32 · 20 · 95 · 39 | 98 · 65 · 37 · 80 · 69 | 37 · 44 · 25 · 50 · 41 | 12 · 1 · 4 · 11 · 14 |
| **Hoy, y abiertos antes de verdad, callados (4)** | **91 · 116 · 82 · 104** | 61 · 55 · 43 · 50 | 21 · 26 · 30 · 42 | -5 · 8 · 0 · 7 | 0 · 0 · 0 · 0 |
| La segunda vez en la página (3) | 42 · 22 · -19 | 13 · 8 · -11 | 11 · 5 · 0 | 8 · 5 · 0 | 0 · 0 · 0 |

- **La causa**: falta haber usado los módulos de verdad de la aplicación. **Descartado que sea crearlos**: los constructores suman unos 10 ms, y creados de antemano los huecos siguen en las cinco. Las copias de hoy no tocan lo que se va entre módulos (igual que en frío), y eso es lo mayor.
- **Sin separar aquí, y decide el arreglo** (separado en F1e3i2a, justo debajo): los de verdad sonaron 5 s cada uno y las copias de hoy, 1. Puede que baste con más tiempo de copias. La tanda que lo separaba coincidió con otro trabajo en el PC y se tiró.
- **Cuidado**: con `CRONO` salen menos huecos (tres páginas de ocho; sin él, siete de siete). En la segunda tabla valen los ms, que entre «hoy» y «abiertos» no se pisan; los ceros de «abiertos» solos no prueban nada. De esa fila se ha quitado una página con el PC ocupado (0 huecos).
- **Sin probar**: qué tiene lo que se va entre módulos (conexiones, memoria, motor), otros sonidos, otros colchones con `OYE`, Firefox, WebKit, el escritorio y ningún móvil.
- **Lo que merece la pena**: quedarse en 73 ms, que no lo necesita. Bajar a 55 pide F1e3i2, por este orden: (1) alargar las copias, si el control dice que basta: es cambiar un número, y lo que arriesga es que se abra un sonido antes de que acabe y pillarlo a medias; (2) si no, tener el volumen bajado hasta alcanzar el
  retraso. Abrir los de verdad a escondidas, no: toca mandos, historial, sesión y sala, y hay que poder cortarlo en cualquier momento. **Para darlo por bueno**: `ritmo` y `viento` los primeros, sin `CRONO` y con `OYE=1`, diez páginas de cada una con 0 huecos, y otras tantas de lo de hoy alternadas.

    OYE=1 FRENO=7 DESPEJA=1 APAGADO=1 CERROJO=<fichero> design/coste/alternadas.sh <salida> 5 "ritmo|55|@design/coste/girar.js|../../src|SONIDOS=ritmo:20,secuencia,viento" "viento|55|@design/coste/girar.js|../../src|SONIDOS=viento,ritmo:20,secuencia"
    # El control: (a) copia de src con CADA_UNA_MS = 5000 y «globalThis.A_MEDIAS = 10600;» delante de girar.js; (b) girar.js + «globalThis.CUANTO = 1000;» + tope.js, juntos en un fichero

**Copias más largas no bastan; los sonidos de verdad, sí** (F1e3i2a, 28-dic-2026). El control que faltaba, en otro PC de sobremesa con Linux, más rápido y casi libre (lo demás, un 15 % de un núcleo, y nunca en el del sonido). A 55 ms, girando la llave, `OYE=1`, `DESPEJA=1`, versiones alternadas y páginas nuevas; cada una, 7,6-8,2 veces más despacio:

| El primero de la página | Hoy (copias de 1 s) | Copias de 5 s | Hoy, y abiertos de verdad 1 s, callados |
|---|---|---|---|
| `ritmo`, huecos en diez páginas | 20 · 6 · 5 · 6 · 1 · 11 · 2 · 34 · 0 · 22 | 0 · 13 · 0 · 0 · 9 · 10 · 7 · 5 · 6 · 11 | **0 en las diez** |
| `ritmo`, el peor colchón (%) | 134-170 | 134-176 | 92-140 |
| `viento`, huecos en diez páginas | 0 en las diez | 0 en las diez | 0 en las diez |
| `viento`, el peor colchón (%) | 105-132 | 103-149 | **90-101** |
| `ritmo` a 44 ms, cinco páginas | 4 · 5 · 11 · 8 · 8 | sin medir | **0 en las cinco** (peor colchón, 103-133) |

Con `CRONO`, cuatro páginas de cada una: los ms de más en los primeros 900, como en la tabla de arriba (salen también huecos: 11 · 5 · 9 · 10, 10 · 4 · 3 · 11 y ninguno):

| `ritmo` | En total | Entre módulos | Filtros | Canales de salida |
|---|---|---|---|---|
| Hoy | 244 · 145 · 198 · 220 | 78 · 25 · 82 · 84 | 73 · 38 · 58 · 52 | 35 · 39 · 30 · 51 |
| Copias de 5 s | 149 · 186 · 141 · 166 | 57 · 83 · 45 · 47 | 30 · 14 · 43 · 49 | 36 · 32 · 20 · 33 |
| Abiertos de verdad 1 s | entre -31 y 41 | -45 · 45 · 7 · 24 | 6 · -18 · -11 · 10 | -5 · -8 · -6 · 3 |

- **No es cuestión de tiempo**: con cinco veces más, las copias fallan en siete páginas de diez, en vez de nueve. Bajan algo los filtros; lo de entre módulos, casi nada. No se han probado 2 ni 3 s, que solo tenían sentido si 5 llegaban a cero.
- **Usar los de verdad lo quita todo**, y no solo a lo que ya se ha abierto: se abren `ritmo` y `secuencia`, y `viento`, que no, también baja.
- **El freno**: 7,5, con el otro hilo del mismo núcleo ocupado siempre (`PAREJA=13` y un proceso dando vueltas ahí). Sin ocuparlo se metía otro programa y la medida bailaba; las páginas de antes de arreglarlo no cuentan. Con 5,5 y 6,5, hoy no falla; con 10 se ahoga también ya puesto.
- `tope.js` soltaba también la escucha de `OYE`, y no se sabía si se perdía sonido. Arreglado.
- **Lo que NO se ha podido separar**: qué tienen los de verdad que no tengan las copias (el grafo entero, sus conexiones, sus mensajes). Y `viento` no da huecos allí ni con lo de hoy, así que sus ceros no prueban nada; lo que vale es su peor colchón. **Sin medir**: los teclados tocados sin haber abierto antes ningún sonido, que es para lo que se quiere; otros sonidos los primeros, Firefox, WebKit, el escritorio y ningún móvil.
- **Lo que haría F1e3i2b: el volumen bajado hasta alcanzar el retraso**, solo en el primer sonido de la página y con menos de 73 ms. No alarga la llave ni depende de esperar a nada. Cuesta que ese sonido salga más tarde: con lo de hoy, el último hueco acaba entre 0,4 y 2,3 s después de pedirlo (la mitad, antes de 0,7). Riesgo: no dar por alcanzado
  un retraso que sigue, o quedarse callado; hace falta un tope de tiempo. Antes, medir qué pasa con la primera tecla sin sonido abierto: ahí callar se notaría como latencia.
- **Abrirlos de verdad al girar la llave** es lo único que lo ha dejado en cero, pero sigue sin convencer: son 2 s de copias, 2 de sonidos y volver a dejarlo como estaba (en la prueba, otros 3 s, sin mirar cuántos hacen falta). Si alguien toca o abre algo antes, hay que deshacerlo a medias debajo de su mano, con mandos, historial, sesión y sala por medio. Con las copias, en cambio, cortar es
  gratis: queda como hoy, y no se vuelve a intentar en ese contexto.
- **Otra idea, solo pensada: colchón largo al abrir y corto al tocar.** No es viable cambiando el `latencyHint`: solo se da al crear el contexto. Obliga a hacer otro y todos los módulos de nuevo, con su corte, y el contexto nuevo volvería a empezar en frío.

    # tanda, con girar.js, copia de src con CADA_UNA_MS = 5000 y girar5.js (A_MEDIAS = 10600), y deverdad.js = girar.js + «globalThis.CUANTO = 1000;» + tope.js
    PAREJA=<el otro hilo del núcleo 5> OYE=1 FRENO=7.5 DESPEJA=1 APAGADO=1 TOPE=20 SONIDOS=ritmo:5 design/coste/alternadas.sh <salida> 10 "hoy|55|@girar.js|../../src" "copias5|55|@girar5.js|../../src5" "verdad|55|@deverdad.js|../../src"

**La primera tecla no se atasca; la atasca calentar** (F1e3i2a2, 28-dic-2026, `teclas.mjs`). El mismo banco y el mismo freno (sale 7,2-8,1), a 55 ms, páginas nuevas y alternadas; la llave de verdad y las teclas del teclado flotante con el ratón. `ritmo` el primero, de control: huecos en 5 de 5 (17 · 17 · 16 · 17 · 27).

| La primera tecla (`dos-voces`) | Páginas | Huecos con sonido, a 55 ms | Peor colchón (%) |
|---|---|---|---|
| Sesión recuperada; tecla a 1 s de la llave | 10 | **17-22 en las diez** | 118-234 |
| La misma, a 2 s | 5 | **23-26 en las cinco** | 103-124 |
| La misma, a 3 s · a 6 s | 5 · 10 | 0 · 0 | 47-51 · 45-71 |
| **La misma, sin calentar**; tecla a 1, 2 y 6 s | 5 de cada | **0 en las quince** | 79-83 · 49-60 · 51-75 |
| De fábrica, con ocho pines puestos a los 5 s; tecla a 6 s | 5 | 0 | 49-54 |
| Sonido de teclado abierto el primero, ya caliente; tecla a 0,2 s · a 3 s | 5 · 5 | 0 · 0 | 56-69 · 47-51 |

- **Las seis teclas seguidas y el acorde, limpios en todas**: el atasco es de la primera, y dura 0,5-0,7 s desde que se toca.
- **A 44 ms**, cinco páginas de la sesión a 6 s, los pines y los dos de abrir: 0 huecos en las teclas.
- **También pasa con lo publicado**: la sesión y tecla a 1 s, tres páginas de cada: 12-14 huecos con sonido a 73 ms y 11-13 a 100.
- **Por qué**: calentar pide más de lo que da un aparato así (colchones del 163-326 %) y va dejando retraso. Dura unos 2,5 s y mientras nadie toque es silencio. La tecla lo corta, pero el retraso ya acumulado (hasta 14 colchones) sale encima de la nota. Sin calentar solo hay 1-3 huecos, callados, en los primeros 0,2 s.
- **`conElSonidoBajado` no vale ahí**: la sesión se recupera con el motor parado y no baja nada; los pines a mano no pasan por él.

**La respuesta para F1e3i2b.** El volumen bajado, sí, pero **solo al abrir un sonido**; nunca al tocar una tecla, al poner un pin ni al girar la llave. Y para las teclas, otro arreglo, que va antes: **no calentar si al girar la llave ya hay pines puestos** (una sesión recuperada, o un montaje hecho con el Synthi apagado). Coste: pocas líneas. Riesgo: en esa página, el primer sonido que se abra irá en frío, y ahí es donde sirve el volumen bajado. Queda un caso: de fábrica, sin pines, y tocar en los 2,5 s de calentar; no suena nada, porque no hay montaje.

- **Lo que NO se ha podido separar**: cuánto de los huecos es de las copias y cuánto de que coincidan con la sesión puesta. Que la culpa es de calentar sale de quitarlo.
- **Sin medir**: otra sesión que no sea `dos-voces` (dos voces; una más cargada puede fallar también sin calentar), sesión sin calentar por debajo de 55 ms, abrir un sonido justo después de una llave sin calentar, abrir el Synthi ya encendido, un sonido de teclado con la llave recién girada, las teclas por MIDI, Firefox, WebKit, el escritorio y ningún móvil. Los pines se ponen por la función de la matriz, no con el ratón. Y en los guiones el navegador deja sonar sin gesto: el motor corre medio segundo al cargar, antes de pararse.

    GUARDA=<fichero> node design/coste/teclas.mjs ../../src guarda:dos-voces     # la sesión; luego, con PAREJA y su proceso:
    PAREJA=<el otro hilo del núcleo 5> FRENO=7.5 DESPEJA=1 node design/coste/teclas.mjs ../../src sesion:<fichero>:1 55     # sesionfria:, pines:6, sonido:dos-voces:0.2

**No calentar con pines puestos arregla la tecla, y enfría lo que se abra después** (F1e3i2b1, 28-dic-2026). El mismo banco y el mismo freno. **Sin publicar**: en la rama `f1e3i2b1`, primero «no calentar» (59d91ca0) y encima «a trozos».

| Primera tecla, con la sesión recuperada: huecos con sonido | Lo publicado | Sin calentar | A trozos |
|---|---|---|---|
| `dos-voces`, 55 ms, a 1 s de la llave | 18-20 en las cinco | **0 en las diez** (peor colchón, 56-88 %) | 5 · 0 · 0 · 0 · 2 |
| A 2 s · a 5 s | sin repetir | **0 en las diez** (45-62) · sin medir | 0 en las cinco · 0 en las cinco |
| 73 ms, a 1 s · 100 ms, a 1 s | 11-14 en las tres · sin repetir | 0 en las tres · 0 en las tres | sin medir |
| `organo` (seis osciladores y reverberación), 73 ms, a 1 s | 35 · 35 · 39 (unos 2,5 s) | **23-30 en las cinco** (1,6-2 s) | sin medir |

| Abrir `ritmo` a los 6 s de la llave: huecos con sonido (peor colchón, %) | Lo publicado | Sin calentar | A trozos |
|---|---|---|---|
| Freno 7,5 (8 veces más despacio), 73 ms, diez páginas | 0 · 9 · 0 · 0 · 0 · 1 · 9 · 23 · 3 · 1 (133-161) | **14 · 35 · 25 · 6 · 9 · 0 · 26 · 62 · 0 · 10** (140-184) | sin medir |
| El mismo, 100 ms, diez páginas | 5 · 16 · 50 · 1 · 32 · 7 · 54 · 4 · 11 · 4 (117-147) | 8 · 9 · 22 · 9 · 20 · 44 · 8 · 12 · 23 · 13 (143-167) | sin medir |
| Freno 6 (6,3 veces), 73 ms, seis páginas | 0 en las seis (93-129) | 0 en las seis (96-137) | 0 en las seis (99-112); a los 15 s, 0 (89-103) |
| El mismo, 100 ms, seis páginas | 0 en las seis (88-105) | 1 en una de seis (111-134) | 0 en las seis (89-103) |

- **Sin calentar, abrir empeora claro a 73 ms** en un aparato al límite; a 100 los huecos se parecen y solo sube el peor colchón. Con el freno a 7,5 `ritmo` ya puesto gasta el 79-104 % de cada colchón: casi no cabe ni quieto. Con algo más de sitio (freno 6), apenas hay huecos con ninguna.
- **A trozos** (con pines puestos, cada copia suena 100 ms y descansa 150, unos 10 s en total; descansar es soltarla de la salida): abrir queda como lo publicado y la tecla casi limpia. Lo que falla al segundo parece el montar las copias, que va de una vez; no se ha separado.
- **Lo siguiente que probaría**: no montarlas hasta que lleve unos 3 s sin tocarse nada. Quien toque antes tendría lo de «sin calentar»; quien toque justo al montarlas, lo de esa fila de a trozos.
- **`organo` no aguanta ni sin calentar**: le falta aparato, y ya puesto gasta el 78-82 %.
- **Firefox y WebKit** (una página cada uno, «sin calentar»): arrancan, no se monta ninguna copia, la tecla y `ritmo` suenan y no hay errores de sonido. A trozos, sin probar allí.
- **Sin medir**: abrir a trozos con el freno a 7,5, abrir el Synthi ya encendido (solo en los tests), otros sonidos, el escritorio, ningún móvil, ni de oído.

    PAREJA=<el otro hilo del núcleo 5> FRENO=6 DESPEJA=1 node design/coste/teclas.mjs ../../src sesionabre:<fichero>:6:ritmo 73

**El primer sonido, con el volumen bajado hasta ir en hora, y sin calentar con pines puestos** (F1e3i2b2, 28-dic-2026; publicado). El mismo banco y el freno a 7,5, páginas nuevas y alternadas. Huecos que se oyen, y cuándo vuelve el volumen desde que el sonido está puesto (en lo publicado, a unos 100 ms):

| Caso | Antes | Ahora | El volumen vuelve a los (ms) |
|---|---|---|---|
| `ritmo` el primero, 55 ms, diez páginas | 1 · 2 · 0 · 1 · 0 · 9 · 2 · 0 · 0 · 16 | **0 en las diez** | 285-846, la mitad antes de 560 |
| `viento` el primero, 55 ms, diez páginas | 1 en una de diez | **0 en las diez** | como antes una; las demás, 285-673 |
| Sesión y `ritmo` a los 6 s, 73 ms, diez páginas | 0 en las diez | **0 en las diez** | 101-132 |
| Lo mismo, 100 ms, cinco páginas | 0 en las cinco | **0 en las cinco** | dos como antes; 207 · 584 · 684 |
| Primera tecla con la sesión, a 1 s, 55 ms, cinco páginas | 7-12 | **0 en las cinco** | no se baja |
| `ritmo` el primero, 44 ms, cinco páginas | sin medir | **0 en las cinco** | 286-612 |

- **El retraso** es lo que se separa `currentTime` del reloj del ordenador, mirado desde la página cada 10 ms: en hora sube y baja un colchón, y de dos en adelante hay huecos. Cuadra con lo que se ve en el hilo del sonido. `playbackStats` no vale para esto: se pone al día una vez por segundo. Solo se usa para saber que es un Chromium de los medidos.
- **Vuelve** cuando lleva colchón y medio (150 ms como mucho) sin pasar de 1,5 colchones de separación; si ha pasado, cuatro colchones (250 ms como mucho). Tope, 2,5 s: el último hueco acababa entre 0,4 y 2,3.
- **Una variante**: con la separación quieta se da por malo lo apuntado, y con medio segundo quieto no bastaba (un motor al límite se queda así de atrasado: 4 huecos en una página de tres). Ahora, un segundo.
- **Sin freno**: a 55 ms vuelve igual; a 100, unos 90 ms más tarde; a 12, entre 30 y 110. Tras 45 s callado, a 100 ms, igual.
- **Se come el principio**: el sonido corre mientras está bajado. `ritmo` y `secuencia` pierden sus primeras notas, hasta que la vuelta se repite (en un aparato que se atasca, entre 0,3 y 0,85 s; en uno que no, menos de una décima). Los de teclado esperan a que se toque; los demás no se han mirado uno a uno. Y antes del silencio puede escaparse un golpecito de unos 10 ms, que ya estaba (con colchones largos, el volumen y los pines llegan en el mismo): ahora queda solo delante.
  **Desde F1e3i2b3**, el secuenciador corre callado y, en hora ya, vuelve al paso 0; se dejan 0,3 s para que se apague lo de antes y el volumen sube justo antes del primer pulso. Si algo corta la espera, sigue por donde iba. Va
  directo al módulo: ni la sesión que se graba, ni la sala, ni OSC, ni deshacer lo ven como un gesto. Lo que queda: una sesión que se grabe desde antes de ese primer sonido lleva sus gestos hasta un segundo descolocados respecto al secuenciador.
  Con el hilo del sonido atascado 400 ms, a 55 ms de colchón: ocho páginas de `ritmo` y tres de `secuencia`, todas por el paso 1 (antes, por el 17 y el 11). El segundo sonido, y Firefox y WebKit, sin espera ni vuelta. Los huecos, sin medir: con el
  ordenador ocupado en otra cosa el freno a 7,5 lo satura siempre, con esto y sin esto. Y de oído, tampoco.
- **Firefox y WebKit**: abren, suenan y sin errores de sonido; como siempre, que allí no se mide. En WebKit la página se cae a veces, con lo de antes (2 de 15) y con esto (4 de 15; 1 de 8 cada una al cambiar el orden).
- **Lo que esto no arregla**: un atasco que llegue después de volver. Con el PC recién arrancado y cargado, una página los tuvo a los 2,2 s; esas diez, no.
- **Sin medir**: ningún móvil, de oído, el escritorio, encender y abrir en el acto, otros sonidos, y que MIDI u OSC lo corten (solo en los tests).

    ATASCO=400 node design/coste/principio.mjs ritmo,secuencia 55 5     # por qué paso va el secuenciador cuando se empieza a oír, con el hilo del sonido atascado de verdad ese rato
    node design/coste/abre-y-suena.mjs ../../docs     # que nada quede callado: dos seguidos, y la llave a mitad. NAVEGADOR=firefox o webkit

**Las cifras de antes, un 9 % altas**: la aplicación va aquí a 44,1 kHz y `abriendo.mjs` contaba con 48, así que en las tablas de más arriba «93 ms» son 102 (4480 muestras) y los porcentajes hay que multiplicarlos por 0,92: los 86 y 93 de las copias a mano son 79 y 85, y los 69 y 81 que se pedían, 63 y 74. Las comparaciones dentro de cada tabla no cambian. El guion ya usa la frecuencia de verdad; que las tandas viejas fueran a 44,1 se deduce de las muestras del colchón, que son las mismas.

- **Sin medir**: colchones entre 73 y 102; las copias a mano con menos de 102; los colchones cortos con la web de después de quitar los repartos a cero; otros sonidos, los teclados tocados con las manos, Firefox, WebKit, el escritorio y ningún móvil.

    FRENO=3.6 CERROJO=<fichero> design/coste/alternadas.sh <salida> 8 "frio|44|" "apuntadas|44|@<carpeta>/calentar.js" …      # y peores.mjs <salida>

**`renderSizeHint` existe**: sin bandera en el 156, y con `WebAudioConfigurableRenderQuantum` en el 143 y el 148; pidiendo 512, da 512. Baja el gasto: más abajo, «Bloques de 512».

## Entre módulo y módulo: qué ganancias sobran (F1g1, 27-dic-2026)

`ganancias.mjs` saca la lista de lo despierto que no es un worklet; `ganancias_tope.mjs`, lo que bajaría sin cada montón. **Medido; no se ha tocado `src/`.**

| Ganancias despiertas | `ritmo` | `viento` | Encendido y callado |
|---|---|---|---|
| En total | 89 | 62 | 42 |
| Sin nada que llevar en tres segundos | 40 | 39 | 42 |
| Valen 1 y ningún cable las mueve | 45 | 26 | 14 |

Todas llevan un canal, menos la que tiene vivo al secuenciador, que lleva 13. Ningún worklet de `ritmo` recibe un cable sin señal; en `viento`, los tres osciladores (el `detune`).

Lo que baja, seis tandas alternadas, en tanto por ciento de un núcleo. `ritmo` entero, 11,79; `viento`, 8,83:

| Sin… | `ritmo` | `viento` |
|---|---|---|
| Los repartos a cero de `core/engine.js` (34) | **0,42** (de 0,26 a 0,48) | 0,25 (de −0,21 a 0,71) |
| Las que valen 1 y dejan pasar (28 y 10) | **0,53** (de 0,46 a 0,60) | 0,05 (de −0,37 a 0,47) |
| Los latidos (4 y 0) | 0,13 | |
| **Los tres montones a la vez** (66 y 44) | **1,07** (de 1,00 a 1,15) | 0,33 (de −0,10 a 0,78) |
| Todas (91 y 64); ya no suena igual | 1,51 | 0,73 |

O sea, **un tope del 9 % en `ritmo`**. En `viento` la medida baila tanto como lo que se busca: ahí solo se puede decir que es poco. En «los repartos» van contados los dos sumadores del bus callado, que se quedarían: el tope real es algo menor.

**Quiénes son**, en `ritmo`:
- **A cero**: los 16 de cada canal a cada altavoz (`outputBuses`), los 8 de los envíos con sus 4 entradas, y los 4 cruzados de los buses estéreo. Con más altavoces crecen: por la cuenta del código, 256 repartos con 16 salidas en vez de 32. Ahí debería ganarse más; es deducción, sin medir.
- **Valen 1**: las 8 tomas (`utils/tomas.js`), las 6 salidas del secuenciador, las 4 de las envolventes, las entradas de los 3 canales y sus 3 salidas directas, las entradas de los 2 filtros y la salida del oscilador.
- **No sobran**: los pines (valen casi 1, no 1: su resistencia), los maestros, los repartos que sí llevan sonido, y los sumadores de delante de cada `WaveShaper`, que valen 1 **aposta** (sin ellos, salta el sonido al unir un canal).

**Para hacerlo**, por este orden:
1. **Los repartos a cero: hecho** (F1g3), aquí debajo.
2. **Las tomas y las entradas de filtros y canales: hecho** (F1g4a), más abajo. Que el pin vaya derecho a la entrada del worklet: el navegador suma ahí igual que en la ganancia. Lo mismo en las entradas de los filtros y de los canales, mirando antes quién más las usa para dormir.
3. **Las salidas que valen 1** (secuenciador, envolventes, oscilador): que el pin salga del número de salida del worklet. Hay que mirar antes, una a una, por qué están (`git log -S`).
4. **El `detune` sin pin** (`freqCVInput`, `panelRouting.js`): unirlo solo con pin, como las tomas. El oscilador ya trata igual los ceros que la falta de cable. En `ritmo` no hay ninguno; en `viento`, tres.

Los latidos, mejor dejarlos: dan 0,13 y tienen vivos los pilotos.

### Los repartos a cero, fuera del camino (F1g3, 27-dic-2026)

`core/reparto.js`: cada ganancia de un canal, un bus de panorama o un envío solo está unida a su `masterGain` mientras no valga cero. Al subir se une antes de la rampa; al bajar se separa medio segundo después, cuando ya va por −145 dB. Hilo del sonido, en tanto por ciento de un núcleo, tandas alternadas:

| | Antes | Ahora | Baja, pareja a pareja |
|---|---|---|---|
| **`ritmo`, escritorio con 16 salidas** | 17,2 | **13,4** | 3,7 (4,0 · 2,6 · 4,1 · 4,3): **un 22 %** |
| `ritmo`, en estéreo | 11,5 | 11,1 | 0,4 (0,6 · 1,0 · 0,2 · −0,2): cuadra con el tope, y baila tanto como él |
| `viento`, en estéreo | 8,9 | 8,7 | 0,2 (0,3 · 0,1 · 0,2 · 0,1) |

- **Suena igual**: por tercios de octava, antes y ahora se separan de 0,07 a 0,11 dB; dos tomas de una misma versión, de 0,06 a 0,10. El nivel, a 0,03 dB.
- **Sin chasquidos** (`reparto.mjs`): con una tensión fija y ocho subidas y bajadas, el mayor salto entre muestras es el de la rampa, 0,00038 en Chromium y en WebKit, antes y ahora.
- **En Firefox sí hay un salto, y ya estaba**: 0,36 donde la rampa pide 0,0004, antes y ahora (cinco pasadas de cada). La rampa se pide para el `currentTime` del hilo principal y le llega empezada, unos 38 ms tarde. Como todas salen de `setParamSmooth`, es de suponer que les pasa a los demás mandos; sin mirar, y medido con una salida de sonido de mentira.
- **Las 16 salidas**: un tono por canal y por envío, y la continua de los envíos, llegan donde antes y con el mismo nivel (`tonos.mjs`), con las tarjetas de prueba de PipeWire. Con una tarjeta de verdad, sin probar.
- **Lo que hay detrás no se para.** Si se separan *todas* las de una fuente, Chromium y WebKit dejan de calcular lo que llega a ella: un eco se quedaría congelado y soltaría lo viejo al volver. Por eso los buses dejan siempre una unida, y los envíos, si tienen algo enchufado. **Vale para F1g4**: antes de quitar un nodo, mirar si es lo único que tira de lo que tiene detrás.

### Los pines, derechos al worklet (F1g4a, 27-dic-2026)

Las ocho tomas del secuenciador y las envolventes (`utils/tomas.js`, que ya solo dice a qué entrada va cada pin) y las entradas de los filtros y de los canales no tienen ninguna ganancia en medio. En `ritmo`, los nodos que recorre el navegador bajan **de 81 a 68**.

- **El gasto: no se distingue del ruido.** Cuatro parejas alternadas, antes y ahora: 11,4 y 10,5 · 11,3 y 11,0 · 10,5 y 11,5 · 11,6 y 10,4. De media baja 0,35 puntos, pero van de −1,0 a 1,2, con otra medida corriendo en la misma máquina. Por la cuenta de F1g1 (0,53 entre 28) tocarían unos 0,25. Se queda porque son trece nodos menos y el código es más corto, no por lo medido.
- **Suena igual**: el nivel, a 0,02 dB en `ritmo`, `viento` y un eco que vuelve sobre sí; los tercios de octava, dentro de lo que se separan dos tomas de una misma versión.
- **Chasquidos** (`chasquidos.mjs`): en Chromium, lo mismo que antes. Un pin sin señal puesto donde ya suena otro no se nota (0,4 %, como sin tocar nada). En WebKit, igual, con un salto suelto al cargar un patch en una pasada de cada versión (23 % antes, 4 % ahora) que no se repitió. Allí hay tres pasadas de antes y dos de ahora: otra de ahora no dejó ningún resultado.
- **Firefox**, con una salida de sonido de mentira y una pasada de cada: los pines, como antes. Al silenciar y al cargar un patch saltaba y sigue saltando, del 20 al 50 %, sin que gane ninguna de las dos (es F1h).
- **Las tres salidas directas de los canales** (`outputNode`) ya no se calculan en estéreo desde F1g3: sin ningún reparto unido, nadie tira de ellas. No se quitan, que las usan la grabadora y los niveles.
- **Por qué estaban**: la toma, para soltarse del worklet sin pin; la entrada del canal, porque existía antes que su worklet y para desenchufarse al dormir. Los pines ya esperan a los worklets, y un canal solo duerme cuando no le queda ninguno.

**F1g4b**: quedan once ganancias y el `detune`, unos 0,2 puntos por la misma cuenta, menos de lo que baila la medida. Y ahí sí se complica el código: el pin tendría que saber de qué salida del worklet sale, también al soltarlo.

## Dentro y solo: un módulo gasta lo mismo (27-dic-2026)

`dentro.mjs` cronometra cada `process()` en el navegador, con el Synthi entero o con el módulo solo, con sus mismas opciones y parámetros. Un cálculo fijo, el patrón, dice a qué marcha va el procesador. **El triple no existe.** Medianas, en µs por bloque de 128 (26,7 µs son un 1 % de un núcleo):

| | Dentro de `ritmo` | Dentro, a la misma marcha | Solo (1, 2 y 10 copias) |
|---|---|---|---|
| Patrón | 5,5 | 4,75 | 4,75 |
| Ruido | 3,1 y 4,8 | 2,7 y 4,1 | 4,2 · 3,7 · 3,8 |
| Filtro (paso bajo) | 45,6 | 39 | 37,8 · 37,3 · 37,6 |
| Oscilador | 34,9 | 30 | 28,1 · 28,5 · 27,9 |
| Canal de salida | 4,0 a 4,8 | 3,5 a 4,1 | 2,7 · 2,8 · 2,7 |

- **De dónde salía**: de medir quitando. Sin los dos ruidos el hilo baja de 12,3 a 10,7 %, pero ellos solo gastan 9 µs; el paso alto, sin señal, baja de 66 a 37. Con una grabación en su sitio, el hilo vuelve a 12,0.
- **Descartado** como causa de un triple: la memoria que se enfría entre módulos distintos (el primer bloque de cada tanda, el más frío, cuesta de 0 a 5 µs más), y que el motor optimice peor lo de dentro. Queda un 5 % en el filtro, un 7 en el oscilador y un 30 en el canal, que es 1 µs. **Juntar módulos en un worklet por esto no compensa.**
- **Lo que hay entre worklet y worklet es un tercio**: de los 300-320 µs de `ritmo`, unos 210-220 son `process()` y unos 100, ganancias, copias de entradas y parámetros. De los `process()`, los dos filtros son la mitad; las tres envolventes, 38; el oscilador, 32; el secuenciador, 3,5.
- **La envolvente y el secuenciador, sin comparar**: solos no reciben los mismos pulsos. La recogida de basura no se ha medido aparte: la mediana no la ve.

**Lo de F1e2, visto dentro** (antes de F1d y ahora, alternados, dos tandas, los filtros medidos en patrones): `viento`, de 20,5 y 22,1 a 19,3 y 19,4; `batalla`, de 10,4 a 9,4; `ritmo`, de 23,2 a 23,0 y 20,8, y el secuenciador, de 8,0 a 0,7.
O sea, el filtro sí gasta menos dentro, pero del 5 al 10 % y no una quinta parte: de dos a cinco décimas de punto, lo que baila el hilo entero. Por qué no llega al quinto, sin mirar.

### Bloques de 512: una quinta parte menos

Tres tandas alternadas en Chromium 143, hilo del sonido, en tanto por ciento de un núcleo:

| | 128 | 512 |
|---|---|---|
| `ritmo` | 13,3 · 12,9 · 13,0 | **9,7 · 10,2 · 9,6** |
| `viento` | 10,5 · 10,3 · 10,4 | **8,3 · 8,7 · 7,9** |
| `batalla` | 11,8 · 11,9 · 11,2 | **9,5 · 9,7 · 9,2** |

Los `process()` bajan poco (en `ritmo`, de 220 a 200 µs por cada 128 muestras); lo demás es entrar cuatro veces menos. **No está puesto.** Qué se rompía y qué queda, en «Los worklets con bloques más largos».
Lo que cuesta: un bloque pasa de 2,7 a 10,7 ms, que es el mínimo de latencia; y lo que se mueve una vez por bloque (Response, Colour, lo que lee `[0]`) va a pasos cuatro veces más largos. Y no suena igual: «¿Suena igual la aplicación entera?», más abajo.

### Los worklets con bloques más largos (27-dic-2026)

Los 19 mirados. `tests/worklets/bloquesLargos.test.js` pasa la misma entrada en bloques de 128, 256 y 512 por 16 procesadores: **la diferencia es cero**, y un worklet nuevo que no se apunte allí lo hace fallar. `cruce`, `entradasMulticanal` y la grabación llevan los tres tamaños aparte. Con `ANTES=<carpeta de worklets>` compara además, con 128, contra otra versión: cero contra la de antes de este arreglo.

**Se rompía, y está arreglado** (con 128, igual que antes):
- `cruce`: copiaba y contaba de 128 en 128; la segunda tarjeta no se colocaba.
- `entradasMulticanal`: solo llenaba las 128 primeras muestras, y tomaba cada bloque por un parón.
- `scopeCapture`: sin nada enchufado, su tiempo corría dos o cuatro veces más lento.
- `recordingCapture`: la pista sin señal iba a 128 muestras.
- `envelopeShaper`: el piloto se miraba cada ocho bloques (85 ms con 512); ahora, cada 1024 muestras.

`synthOscillator` **no** se rompe: su lista de 128 se rehace sola con otro tamaño. Los demás 128 son notas, bits o valores por defecto. En el hilo principal, nada cuenta bloques; la grabación lee el largo de lo que llega.

**Cambia de paso, y sigue sin tocar.** Se lee una vez por bloque: cada 2,7 ms con 128, 5,3 con 256 y 10,7 con 512. El test tiene estos mandos quietos, así que **no lo cubre**:
- `synthiFilter`, `response`; `noiseGenerator`, `colour`; `randomCV`, `mean`, `variance` y los dos `voltage`: a escalones. Si se oyen, sin comprobar.
- `outputChannel`: `filtro`, a escalones; `fader`, `pan` y `abierto`, en rampa de un bloque: sin escalón, pero más tarde.
- `sequencer`: lo que graba es la última muestra del bloque, no la del flanco: hasta 10,7 ms después, en vez de 2,7.
- Receta, sin hacer: declararlos `a-rate`, partir `process()` en tramos de 128 y leer el parámetro al principio de cada uno; en el secuenciador, leer la muestra `i | 127`. Con 128 las cuentas son las de hoy, y con 512 deberían salir iguales. Falta ver que Chromium dé en `a-rate` el mismo primer valor que en `k-rate`.

**Un lazo de la matriz suena distinto, y no se arregla en los worklets**: lo que vuelve a su propia entrada llega un bloque después (`core/lazos.js`). Medido, aquí debajo.

### ¿Suena igual la aplicación entera? Sin lazos, sí; con lazos, no (27-dic-2026)

**Propuesta: 128 siempre.** Con 256 o 512 cambian de altura los lazos, y también montajes corrientes que no lo parecen: ya le pasa a un sonido publicado (`ritmo`). El tamaño se fija al abrir el sonido, así que «solo si no hay lazo» obligaría a cortarlo y reabrirlo al poner un pin. Lo que se ahorra (19-25 % del hilo) no paga eso.

Chromium 143, la aplicación entera, grabando lo que saldría por los altavoces (`bloques.mjs`, `bloques.py`). A 44,1 kHz, un bloque son 2,9, 5,8 y 11,6 ms.

**Sin lazos.** Diferencia por tercios de octava, de media, con la media de tres tomas de 128:

| | 128 consigo mismo | 256 | 512 (dos tomas) | |
|---|---|---|---|---|
| `viento` | 0,08-0,16 dB | 0,17 | 0,10 · 0,13 | igual; los niveles, a 0,01 dB |
| `batalla` | 0,34-0,47 dB | 1,13 | 0,91 · 0,58 | es de azar y en 40 s baila mucho: no se ve un cambio claro, ni se descarta |
| `ritmo` | 0,03-0,07 dB | **1,27** | **2,32 · 2,32** | **distinto**: +7,4 dB hacia 79 Hz. Es el bombo |

**El bombo de `ritmo`.** Su envolvente mueve la altura del oscilador que pasa por ella. La curva no depende de lo que suena, así que en el papel no hay lazo; pero curva y paso de la señal son el mismo nodo, el navegador ve uno, y **la altura llega un bloque tarde**. Con el canal 1 solo, las primeras vueltas de cada golpe:

| | Hz de las vueltas 1, 2, 3 y 4 |
|---|---|
| 128 | 124 · 219 · 219 · 219 |
| 256 | 115 · 174 · 219 · 219 |
| 512 | 108 · 128 · 210 · 219 |

Es un montaje de lo más corriente (también, del código y sin medir, la envolvente que abre el filtro que pasa por ella), y **hoy, con 128, ya llega 2,9 ms tarde**. Arreglo posible: la envolvente en dos nodos, la curva y el paso. Quitaría el retraso con cualquier bloque, y cambia algo lo que suena hoy. Sin hacer.

**Lazos de verdad.** Con 128, dos tomas; donde solo hay un número, salió el mismo:

| Lazo | 128 | 256 | 512 |
|---|---|---|---|
| Filtro abierto, a su entrada, silbando | 168 o 499 Hz | 592 | 129 y 299 |
| Lo mismo, sin llegar a silbar: vuelve a los | 3,0 ms | 5,9 | 11,7 |
| Filtro a media altura | 1008 Hz | 1017 | 950 |
| Eco, a su entrada | 339 Hz | 340 | 257 |
| Eco, con la mezcla a la mitad | 672 Hz | 340 | 342 |
| Reverberación, a su entrada | 2174 o 3540 Hz | 3152 | 1584 |
| Oscilador en 110 Hz que se modula solo | 120 Hz | 118 | 122 |
| Lo mismo, en 880 Hz | 927 Hz | **847** | 933, y sucio |
| Dos osciladores cruzados | 229 Hz | 227 | 229 |

El nivel casi no cambia (1,5 dB como mucho); cambian la altura y el timbre, y no en proporción al bloque: el lazo cae en la vuelta que le cuadra, y por eso 512 no es siempre peor que 256. **Un lazo que silba ya no es repetible con 128** (el filtro abierto y la reverberación dan una altura u otra). El corte de un filtro movido por su salida no cambió, pero no se comprobó que ese lazo llegase a actuar.

**Qué los lleva** (`lazos.mjs`): 2 de los 14 sonidos (`secuencia` y `ritmo`), 10 de los 63 tutoriales y ninguna demo. Salvo el bombo, todos son el secuenciador consigo mismo: el pin del reloj (todos los pasos, un bloque más tarde, por igual) y, en tres de ellos, la llave 4 al reinicio. No hay ningún lazo de audio publicado: los hará quien enrede con la matriz.
**Los de dentro de un módulo** (realimentación del eco, muelles, resonancia del filtro) van muestra a muestra y no dependen del bloque: diferencia cero en `bloquesLargos.test.js`.

**¿El lazo a 128 y el resto a 512?** Con nodos, no: el navegador calcula todo el grafo a un solo tamaño. Haría falta que los módulos del lazo vivieran en un mismo worklet: el motor único de `ESTRATEGIA-PLATAFORMAS.md`.

**Sin probar**: otros navegadores, 48 kHz, móviles, tocar los mandos mientras suena (los que van a pasos: la receta de arriba) y lo que grabe el secuenciador.

## Los filtros y el secuenciador, sin cambiar una muestra (27-dic-2026)

Cada worklet solo, en Node, antes y ahora alternados (mediana de 15 tandas, en tanto por ciento de un núcleo):

| | Antes | Ahora |
|---|---|---|
| Paso bajo, sin resonancia | 0,64 | 0,63 |
| Paso bajo, con resonancia | 1,82 | **1,52** |
| Paso bajo, con resonancia y el corte moviéndose | 2,29 | **1,87** |
| Paso alto, sin resonancia | 0,96 | **0,67** |
| Paso alto, con resonancia | 2,40 | **1,90** |
| Secuenciador, con un reloj | 0,24 | **0,05** |
| Secuenciador, con ocho tomas a ceros | 0,33 | **0,09** |

Y la aplicación entera, hilo del sonido, mediana de seis tandas (cinco alternadas; la última de ahora, suelta y más tarde):

| | Antes | Ahora |
|---|---|---|
| `ritmo` | 12,8 | **11,7** |
| `batalla` | 10,9 | 10,8 |
| `viento` | 9,0 | 9,3 |

**Solo se nota donde hay secuenciador.** Lo que el filtro gana solo no se ve en `viento` ni en `batalla`: queda dentro de lo que baila la medida.

- **El filtro**: todo lo de cada muestra, en variables y en un solo bucle, y lo que depende solo de Response, una vez. Desenrollar las cuatro etapas no da más: el tiempo se va en que cada etapa espera a la anterior.
- **El secuenciador**: busca el próximo flanco de sus cinco entradas de pulsos, y hasta él solo corre el reloj. Sin pin, ni las mira.
- **Suena igual**: `tests/worklets/suenaIgual.test.js` pasa la misma entrada por el de ahora y por el de antes (`tests/worklets/referencia/`, congelado) y no admite ni una muestra distinta, ni un aviso. En Chromium, Firefox y WebKit, cuatro segundos de cada uno: cero muestras distintas.
- **Lo que queda en el filtro cambiaría algo el sonido, y no se ha hecho.** Con Response por encima de cero, el lazo se resuelve en dos vueltas de Newton casi siempre (en el paso alto oscilando, tres). Adivinando mejor el primer valor, bastaría a menudo una:
  casi la mitad del filtro. Pero el resto que se deja sin resolver sería otro, del orden de una cienmilésima de voltio: unos −105 dB, como la última vez que se tocó el lazo. Es una estimación, sin probar. Lo ha de decidir quien lo oye.

## Las envolventes, sin cambiar una muestra (27-dic-2026)

Una envolvente sola, en Node, antes y ahora alternadas (mediana de 15 tandas, en µs por bloque de 128; 26,7 son un 1 % de un núcleo):

| | Antes | Ahora |
|---|---|---|
| Como en `ritmo`: golpes con la llave, y ceros en el resto de tomas | 11,3 | **8,0** |
| Repitiendo sola, con señal | 11,1 | **7,2** |
| Nota sostenida, con señal | 8,8 | **5,8** |
| Quieta, y pasa señal | 8,1 | **3,4** |
| Con la llave, sin señal | 7,6 | **3,9** |
| Disparada por el sonido | 11,4 | **7,6** |
| Las cinco tensiones del panel 6 moviéndose | 24,6 | **16,1** |
| Quieta, todo a ceros | 1,8 | 1,6 |

Con `worklets.mjs`, tres veces cada una: en `normal`, cada envolvente de 0,23 a 0,17 % de un núcleo; en `tope`, de 0,48 a 0,34.

**Dentro de la aplicación, con `ritmo`** (`dentro.mjs` y `aplicacion.mjs`, cinco tandas alternadas en Chromium): cada una, de 11,4 a 7,8 µs; las tres, de 34 a **23,5**; lo que suman los `process()`, de 200 a 178. **El hilo entero no lo nota**: 11,0 y
10,6 % de un núcleo, dentro de lo que baila la medida.

**La página sin ruidos ni filtros** (F1g2b, 28-dic-2026): en una de las cinco de ahora `dentro.mjs` no contó ni los ruidos ni los filtros (los `process()`, 71 µs). **Era del guion, no de la aplicación: los módulos corren y suenan, y no se cuentan.** El envoltorio que cronometra se carga
como un módulo más, y solo la primera carga lo esperaba; los que se registran antes de que llegue quedan sin envolver.

- **A voluntad**: con el envoltorio 400 ms tarde, 9 de 9 páginas pierden módulos de la cuenta, con las tres versiones, y sale lo mismo por los altavoces. Con el guion de antes y ese retraso, 33 µs contados y el hilo al 10,3 %; arreglado y con el mismo retraso, 179 y 10,8 %.
- **Las cifras cuadran**: ruidos y filtros suman 105 µs; 178 menos 105 son 73. En aquella página no se grabó el sonido, así que en ella es una deducción.
- **Solo, sin forzarlo** (`corren.mjs`, `COMO=dentro`): 2 de 45 páginas con algo sin contar; en una, los dos ruidos, y era de **antes** de F1g2. El sonido, entero.
- **Abierto como una persona** (llave, y el sonido entre 0 y 1,5 s después): 92 páginas (30 de antes de F1g2, 30 de F1g2 y 32 con las copias calladas de `calentar.js`), **ninguna incompleta**. Con cero de 92, si algún fallo hay es de menos de un 3 % (al 95 %). Solo Chromium, en un ordenador, y solo `ritmo`.
- **Lo que sale, en las 146**: graves de −10,0 a −9,9 dB, medios de −24,6 a −23,7, agudos de −20,9 a −20,7. Si falta de verdad un ruido se ve: sin el de la caja, los medios bajan 6 dB; sin el del platillo, los agudos bajan 48.
- **Arreglado** en `dentro.mjs` y `cronometro.mjs` (lo usan `abriendo.mjs` y `primeras.mjs`): todos esperan al envoltorio. Una medida anterior de estos guiones a la que le falte un módulo es sospechosa de lo mismo.

- **Qué sobraba**: en cada muestra se repasaban los dos biestables, los umbrales y las tensiones de control, y casi nunca cambian. Ahora el bloque va en tres pasadas (el detector de puerta, la curva y el VCA), y en la curva solo se mira todo
  en las muestras en que algo cambia; entre medias (`tramo`) es una exponencial.
- **Suena igual**: `tests/worklets/suenaIgual.test.js`, contra la de antes congelada, sin tolerancia, con los avisos del piloto en el mismo bloque; y `worklets.mjs --comparar`, idéntica en `normal` y a tope.
- **Lo que queda y cambiaría el sonido, sin hacer**: la exponencial del VCA, una por muestra mientras la envolvente se mueve. Es lo que va de «quieta, y pasa señal» (3,4) a «con la llave y señal» (7,1): hasta unos 3 µs de los 8. De una tabla
  saldría más barata, con otro redondeo; ni probado ni medido cuánto se apartaría.

## Cada módulo

Uno solo, sin contar lo que pone el navegador. «Antes», donde ha cambiado.

| Módulo | Antes | Ahora | |
|---|---|---|---|
| Filtro, resonando y con la frecuencia movida por audio | 6,5 | 2,7 | en el montaje normal, de 5,7 a 2,4 |
| Oscilador, con las cuatro ondas y modulado | 2,5 | 0,6 | sin modular, 0,3 |
| Eco | | 1,8 | |
| Reverberación | | 1,7 | |
| Convertidor de altura en tensión | | 1,7 | |
| Envolvente, repitiendo con señal | 0,8 | 0,5 | parada y sin pines, 0,07 |
| Modulador de anillo | | 0,4 | |
| Secuenciador | | 0,3 | sin pines, 0,1 |
| Canal de salida | | 0,3 | sin pines, 0,02 |
| Seguidor de envolvente | | 0,3 | |
| Ruido, azar, *slew* | | 0,1 cada uno | |
| Frecuencímetro, teclado | | menos de 0,1 | |

A tope, los módulos suman 41, y los otros 25 son del navegador: unos 280 nodos de ganancia (los pines y las tomas) y entrar y salir de 50 worklets en cada bloque de 128 muestras.

## Qué se ha hecho

- **Filtro y oscilador**: las curvas (la tangente hiperbólica, la frecuencia de cada tensión) salen de una tabla; el mando que está quieto no se recalcula; la onda con el nivel a cero no se hace;
  y el lazo del filtro no repite la última vuelta.
- **Lo parado no trabaja**: a un worklet, una toma de la matriz sin pin no le llega vacía sino **a ceros**. La envolvente y el secuenciador lo tomaban por señal. Los osciladores 10 a 12 no dormían nunca.
- **No se ha tocado** nada más: lo que queda son décimas. Lo siguiente que rebajaría algo son los nodos del navegador, y solo se nota con todo enchufado.

## ¿Suena igual?

Cada worklet de ahora, al lado del de antes y con las mismas entradas, muestra a muestra:

| | Diferencia, respecto a lo que suena |
|---|---|
| Oscilador | −159 dB: el último bit |
| Filtro | −105 dB en el montaje normal; −84 dB en el de tope |
| Envolvente, secuenciador y los demás | idénticos |

En el Synthi entero la diferencia se agranda: −82 dB en el montaje normal y −55 con osciladores que se modulan entre sí con mucha profundidad. **No es el cambio, es el circuito**: moviendo un solo bit
en la versión *de antes* sale lo mismo o más (−86 y −49).

**Al dormir y al despertar** (`despertar.mjs`), antes y ahora, en Chromium y WebKit: el nivel, el mismo; la entrada de la nota, dentro de lo que ya variaba de una vez a otra; el fader movido con el canal
dormido no se oye llegar; y al quitar el pin no queda ningún escalón rezagado. El piloto de una envolvente en Free Run, o con el pulsador, se enciende las mismas veces sin un pin. Que otro canal salga o vuelva tampoco se nota en el que suena;
la primera versión sí, un 33 % de escalón: en Chromium no se puede unir ni separar nada de una curva (`WaveShaper`) mientras suena, y ahora los canales entran por una ganancia. En Firefox no
se ha podido: sin tarjeta de sonido no arranca el audio.

### Las rampas, por delante en Firefox (F1h, 28-dic-2026)

En Firefox, `currentTime` va hasta dos vueltas del hilo del sonido por detrás (de 17 a 20 ms cada una, con PulseAudio), más lo que dure la tarea que pide la rampa, y una rampa que llega empezada salta a donde iría. `setParamSmooth` la pide allí **50 ms por delante**. Con 30 aún saltaba; con 40 no, si el hilo principal está libre, y sí con tareas de 30 ms. Escalón en tanto por ciento del máximo (`mandos.mjs`, `chasquidos.mjs`; un seno quieto da de 0,1 a 0,3):

| Firefox | Antes | Ahora |
|---|---|---|
| Nivel de un filtro, de golpe / arrastrando | 7,4 / 1,1 | **0,1** / 0,6 |
| Nivel del eco | 10,1 / 1,8 | **0,2** / 1,0 |
| Nivel del muelle | 6,5 / 1,3 | **0,2** / 0,3 |
| Nivel de un canal | 0,3 / 0,3 | igual: su worklet ya lo suaviza |
| Margen del joystick (salto de su tensión) | 0,51 | **0,0004**, como Chromium |
| Silenciar, y volver a oír | 20 | **0,4** |
| Cargar un patch, reiniciar | de 28 a 44 | **de 0,3 a 15** |

- **Lo que cuesta**: en Firefox, el mando llega a mitad de camino unos 50 ms más tarde (el eco, de 44 a 93). Chromium y WebKit, igual que antes en todo, también en lo que tardan.
- **Arrastrando aún salta algo**, si el hilo principal se atasca más que el adelanto. En otra pasada, con la máquina más libre, con 50 no saltó nada. Medido sin tarjeta y pintando sin gráfica, que es lo peor.
- **Patches**: el sonido se bajaba en 25 ms y la rampa no había llegado; ahora se espera también el adelanto. De lo que queda no se ha buscado la causa.
- **Sin probar**: con una tarjeta de verdad, ni Firefox en Windows, Mac o Android. Si allí las vueltas son más cortas, sobraría adelanto.

### Las que iban por su cuenta (F1h2a, 28-dic-2026)

Con una tensión fija de 1 entrando en cada ganancia (y la palanca, a ±2), el mayor salto entre dos muestras; `SOLO=tensiones`, en `mandos.mjs`. Una rampa bien hecha da de 0,0004 a 0,004:

| | Firefox, antes | Firefox, ahora | Chromium y WebKit, antes y ahora |
|---|---|---|---|
| Palanca del joystick, de golpe | 1,20 | **0,0009** | 0,0009 |
| Palanca, arrastrando | de 1,6 a 2,2 | **0,0007** | **0,4 y 0,26** |
| Dormir y despertar un módulo de tensión | de 1,4 a 1,6 | **0,004** | 0,004 |
| Entradas, por filas / la del sistema | 0,49 / 0,72 | **0,0008** (0,24 una vez) / **0,0008** | 0,0008 |
| Una pista de la grabación | de 0,87 a 0,98 | **0,002** | 0,002 |
| Tolerancia de los pines (de 36 a 1, a lo bruto) | de 31 a 35 | **0,08** | 0,08 |
| La llave, apagar y encender | de 0,47 a 0,77 | de 0,25 a 0,60; arreglada en F1h2e: **0,0005** | 0,0004 |

- **La palanca**, en Firefox, va ahora por `setParamSmooth`: arrastrando, cada posición sigue desde donde vaya la anterior. Tarda 71 ms en vez de 17 a 20 en llegar a la mitad. En Chromium y WebKit seguía con su rampa lineal
  y arrastrando iba a saltos: arreglado en F1h2c, aquí debajo.
- **Los osciladores no saltan** en Firefox (nivel del seno 0,29 % y simetría 1,3 %, igual que en Chromium): su worklet los suaviza. Adelantarlos solo los hacía contestar unos 30 ms más tarde, y se han dejado como estaban. La frecuencia y el ancho del pulso no se han medido.
- **La llave**: con el mismo adelanto saltaba igual (0,41). Por qué, y el arreglo, en F1h2e, más abajo.
- **Cargar un patch**: de seis veces salta una, un 23 % al volver el volumen, a unos 25 ms de la hora a la que se pidió, y otra al bajar. Se probó a no pedir la rampa hasta que el reloj anduviera: salió igual o peor (29 %), y se quitó. `DETALLE=1`, en `chasquidos.mjs`, dice cuándo cae cada uno.
- **De vez en cuando sigue saltando algo** si el hilo principal se atasca: en una pasada de tres, el margen del joystick (0,9); en otra, una fila de entradas (0,24).

### La palanca, arrastrando, en Chromium y WebKit (F1h2c, 28-dic-2026)

Cada gesto quitaba la rampa anterior, fijaba la tensión donde iba y pedía otra. **La causa no era leer un valor viejo**: en Chromium, a 60 gestos por segundo, lo leído es lo que suena. Pero del 6 al 12 % de las veces la **primera muestra** cae antes de lo
recién fijado, y como la rampa ya se ha quitado, vale lo del gesto anterior: un chasquido de una muestra. En WebKit pasa lo mismo y, además, lo leído va a veces un bloque (2,9 ms) por detrás: otro salto, de 0,05. Con `palanca.mjs` (`DETALLE=1` dice dónde cae cada uno), sobre ±2:

| Manera | Arrastrando: Chromium / WebKit | Gestos cada 5 ms | Mitad del camino | Tirón de la pendiente (95 %) |
|---|---|---|---|---|
| Rampa lineal, la de antes | 0,29 a 0,40 / 0,05 a 0,31 | 0,21 / 0,20 | 15 ms | 0,0012 |
| La misma, calculando el valor sin leerlo | 0,30 / 0,30 | 0,21 / 0,15 | 15 ms | 0,0012 |
| `cancelAndHoldAtTime`, con la rampa en marcha | 0,0004 / **1,58** | 0,018 / **1,76** | 15 ms | 0,0012 |
| `setTargetAtTime`, 30 ms | 0,0007 / 0,0009 | 0,0005 / 0,0004 | 21 ms | 0,0028 |
| **`setTargetAtTime`, 20 ms: la elegida** | **0,0007 / 0,0006** | 0,0005 / 0,0005 | **14 ms** | 0,0043 |
| `setTargetAtTime`, 15 ms | 0,0008 / 0,0007 | 0,0006 / 0,0005 | 10 ms | sin medir |

- **Lo que cuesta**: la pendiente cambia algo más de un milisegundo al siguiente que con una rampa lineal perfecta (dando la vuelta entera en 0,7 s, 0,004 sobre ±2), y la cola es más larga: el 95 % llega a los 60 ms, no a los 29.
- **De golpe**, 0,0014 (antes 0,0010; en WebKit, 0,12 alguna vez). El margen, y dormir y despertar, igual.
- **Firefox**, igual: 0,0007 arrastrando y 71 ms. En una pasada de tres hubo un salto de 0,11: el hilo principal atascado más de lo que se adelanta, como arriba.
- MIDI, OSC, la sala y los patches mueven la palanca por el mismo sitio (`setPosition`). Quitar y volver a fijar un valor leído queda solo en el huevo de pascua (la llave, desde F1h2e, tampoco).

### La llave, en Firefox (F1h2e, 28-dic-2026)

**La causa es la que se sospechaba**: girarla repinta los paneles (de 10 a 30 ms de tarea), la orden sale al acabar, y llega al hilo del sonido hasta 38 ms por detrás de `currentTime`. Con la caída del apagado, 50 ms por vuelta, eso es bajar de 1,00 a 0,47 de
una muestra a otra; y con 50 ms de adelanto llegaba justa, unas veces sí y otras no. Ahora apagar va **100 ms por delante** (`adelantoDeLaLlave`), el motor espera esos 100 ms de más antes de pararse, y no se fija el valor leído: cada rampa sigue desde donde vaya la anterior. Firefox lee bien
`gain.value`; no era eso. Mayor salto entre dos muestras, con una tensión fija de 1 (`llave.mjs`; una rampa bien hecha, 0,0005), y cuántos giros saltan:

| | Firefox, antes | Con 50 ms, sin fijar | Firefox, ahora | Chromium y WebKit, antes / sin fijar |
|---|---|---|---|---|
| Apagar, 10 giros | 0,53 (10 de 10) | 0,0005 | **0,0005** | 0,0005 / 0,0005 |
| Encender, 10 giros | 0,0001 | 0,0001 | 0,0001 | 0,0001 / 0,0001 |
| Apagar y encender, de 0 a 300 ms después | 0,69 (44 de 60) | 0,15 (2 de 60) | **0,0005** | 0,0005 / 0,0005 |
| Encender y apagar, de 100 a 500 ms después | 0,38 (10 de 30) | 0,04 (1 de 30) | **0,0003** | 0,0004 / 0,0004 |

- **Girarla dos veces muy seguidas, en Chromium y WebKit, no chasqueaba**: 45 parejas de giros en cada uno, ni un salto. A diferencia de la palanca, son dos órdenes y no sesenta por segundo.
- **Lo que cuesta**: en Firefox, el sonido empieza a irse 100 ms después de girarla. Encender tarda lo mismo.
- **Encender en Firefox tarda 1,75 s en tener el motor en marcha**, contando desde la llave, antes y ahora (aquí, con la tarjeta de prueba de PulseAudio). Con una tarjeta de verdad, sin medir.
- **WebKit** se ha medido sin que el motor llegue a pararse: tras pararlo no vuelve a arrancar si no es dentro de un toque de verdad. Y con la máquina cargada por otro trabajo.
- **Sin probar**: una tarjeta de verdad, Firefox en Windows, Mac o Android, y un ordenador tan lento que repintar le lleve más de unos 60 ms: ahí volvería a saltar.
- **Cargar un patch, en Firefox**, saltaba por algo parecido: «El salto al cargar, en Firefox (F1h2f)».

### ¿Bastan menos de 50 ms con una tarjeta de verdad? (F1h2b, 28-dic-2026)

Firefox 162.0.2 en un Windows rápido, sin ventana, con una Behringer UMC404HD a 48000 (por sus salidas 1-2 y por 1-4: igual) y otro programa sonando a la vez; `design/tarjetas/adelanto.mjs`. **Allí basta con 20 ms si la página va suelta.**

- **La vuelta del hilo del sonido dura 10 ms** (512 muestras, 10,7 ms de sonido; la que más, 11), y en casa, sin tarjeta, de 17 a 20. `currentTime` salta también cada 10 ms, y casi siempre está al día: lo más que se ha visto por detrás son dos vueltas (21 ms).
- **Lo que tarda en llegar una rampa es la tarea que la pide, y hasta una vuelta más**: con tareas de 10, 30, 50 y 80 ms, de mediana 10,7, 29, 50,7 y 80; la peor de las de 30, 40.

Una página mínima, con una tensión fija por una ganancia: cuántas rampas saltan y el mayor salto, en % del recorrido (una bien hecha, 0,07). 110 rampas por casilla, en tres pasadas:

| Adelanto (ms) | 0 | 10 | 20 | 30 | 40 | 50 |
|---|---|---|---|---|---|---|
| Página tranquila | 0 | 0 | 0 | 0 | 0 | 0 |
| Con tareas de 30 ms seguidas | 110 (74 %) | 110 (63 %) | 110 (49 %) | 33 (28 %) | **0** | **0** |

El Synthi publicado (0.10.0-20261228.021252), moviendo los mandos desde el guion; el mayor salto, en % (la palanca, del recorrido; el filtro, el escalón de un seno, que quieto da 0,13):

| Adelanto (ms) | 0 | 10 | 20 | 30 | 40 | 50 |
|---|---|---|---|---|---|---|
| Palanca, de golpe | 29,9 | 2,2 | **0,07** | 0,07 | 0,07 | 0,07 |
| Palanca, arrastrando | 0,61 | 0,04 | **0,01** | 0,01 | 0,01 | 0,01 |
| Nivel de un filtro, de golpe | 15,9 | 1,05 | **0,14** | 0,13 | 0,13 | 0,14 |
| Nivel de un filtro, arrastrando | 1,15 | 0,15 | **0,14** | 0,13 | 0,13 | 0,14 |

De unas 4600 rampas pedidas por el Synthi, casi todas llegaron a tiempo o una vuelta tarde (10,7 ms), y la peor, 18,7 ms tarde: ninguna habría necesitado 20.

**Recomendación: calcularlo por lo que dure la vuelta, dos vueltas y 10 ms, entre 30 y 50** (y 50 mientras no se haya medido). Da unos 31 ms en ese Windows y de 44 a 50 en casa: el mando contesta allí unos 20 ms antes. Mejor que un número fijo para Windows, que otra tarjeta puede ir a otro paso.
La vuelta se ve desde la página: es lo que salta `currentTime` de una vez, la mediana de unos cuantos saltos. Menos de 30 no: 20 da lo justo. **Lo que se pierde** es colchón: con el hilo principal atascado 30 ms, con 30 salta una de cada tres y con 40 o 50 ninguna.
Si pesa más no saltar nunca que esos 20 ms, dejar 50: allí, con 50, no ha saltado nada.

- **Supuesto, no medido**: que la fórmula valga en otras máquinas. Solo hay dos puntos, este Windows y el Linux sin tarjeta.
- **Sin probar**: un ordenador lento, Firefox con ventana, el ratón de verdad (el del guion no llegó a mover los mandos), cargar un patch o la llave, un Mac y Android.
- **Con el cable virtual de 16 canales como salida, Firefox no arranca el audio** en la página mínima (dos veces de dos: el contexto se queda en `suspended`). La causa no se ha buscado, ni se ha mirado con el Synthi.

## El suavizado es para la mano (F1i2, 28-dic-2026)

Los mandos llevan un suavizado para que al girarlos no se oigan escalones. En la máquina no está: ni una tensión que llega por la matriz ni un conmutador han de pasar por él. Repasados todos los módulos:

**Las tensiones estaban bien, todas.** Entran sumadas detrás del suavizado del mando, o por un `AudioParam` donde la rampa del mando y lo que llega por el cable se suman sin tocarse. ms desde el escalón hasta estar al 95 % (`voltaje.mjs`, la aplicación entera en Node):

| Entrada | Por dónde | ms | Qué la frena |
|---|---|---|---|
| Osciladores, frecuencia | `detune`, aparte del mando | 0 | R17 y C6, 8,7 kHz |
| Osciladores, ancho de pulso | `pulseWidth` | 3 | R2 y C15, 159 Hz |
| Filtros, corte | `cutoffControl` | 0 a 1 | nada; lo que guarda el filtro |
| Salidas, nivel | entrada 2 del canal, sumada al fader | 1 | R36 y C20, 4,8 kHz |
| Reverberación, mezcla | `mixControl` | 1 | nada |
| Eco, mezcla y retardo | `mixCV`, `delayCV` | 1 y 30 | nada; el retardo, vaciarse la línea |
| Slew, velocidad | `slewCV` | 0 | nada |
| Envolventes: Delay, Attack, Decay, Sustain, Release | sus entradas 4 a 8 | 0 | nada |
| Envolventes, Key | la 3 | 5 | el ataque de la propia envolvente |
| Invertor | su ganancia | 0 | nada |
| Slew, la señal | su entrada | 11 | el propio slew, con el mando a cero |

Lo demás de las matrices son señales (entradas de filtro, anillo, eco, muelle, banco, seguidor, conversor, envíos, sync, disparos y reloj del secuenciador): no tocan ningún mando. Azar, ruido, entradas y retornos no tienen entrada de tensión. **Un teclado y el secuenciador, a la frecuencia: la nota salta** (menos de 1 ms); sus worklets no suavizan nada, y el joystick sí, pero es la mano.

En los tres navegadores, iguales (`voltaje_navegador.mjs`, ms al 99 %): frecuencia 0, ancho de pulso 5, nivel de un canal 1, corte de un filtro 4.

**Los conmutadores, al momento (F1i2b, 28-dic-2026).** El tiempo del interruptor, del 12 al 88 % del camino, en vivo:

| Conmutador | Antes | Ahora |
|---|---|---|
| HI/LO de un oscilador, si el sonido coge un bloque entre sus órdenes | la nota se desliza 149 ms | un bloque, 3 ms |
| Interruptor de un canal de salida: Chromium / Firefox / WebKit | 56 / 55-76 / 56 ms | 2 / 2 / 2 ms |
| Modo de las envolventes, palancas y botones del secuenciador, disparo de los teclados | al momento | igual |

HI/LO: el worklet salta cuando cambia el suelo, a la frecuencia que haya *en ese bloque*. Se ponía primero el suelo; ahora va el último.
**Lo de «9 de cada 300» estaba mal medido**: el guion partía la grabación en cada cambio y, con la máquina cargada, contaba como deslizamiento cambios que no llegaba a ver. Grabando seguido y contando los cambios oídos (300 de 300):
antes, 0 de 600 en Chromium y 0 de 100 en Firefox; ahora, 1 de 600 en Chromium, de 10 ms, y 0 de 100 en Firefox y en WebKit. O sea, que coincidir en medio de las órdenes es raro, y en vivo no se ha visto mejora: lo que cambia es que, cuando pasa, ya no dura
150 ms. El de 10 ms es, seguramente, eso mismo: el navegador calcula varios bloques de una vez, y la nota empieza a deslizarse hasta que llega el suelo (sin comprobar).
El interruptor de la máquina corta en seco; aquí el worklet reparte el cambio en un bloque. `chasquidos.mjs`, al apagar y al encender, en los tres: 0,3 %, lo mismo que sin tocar nada y que antes; un corte en seco daría hasta un 30.
A mano, sin cambios: arrastrando y de un toque, la frecuencia de un oscilador y el nivel de una salida dan las mismas muestras que antes, una a una (en Node). Lo fija `tests/integration/conmutadoresAlMomento.test.js`.

`tests/integration/tensionSinSuavizar.test.js` recorre los destinos de las dos matrices, y uno nuevo que no esté apuntado lo hace caer. Probado metiendo a mano un suavizado en la frecuencia, el eco, el slew y el nivel de un canal: cae en cada uno.

### Lo que tarda hoy cada mando, para F1i3

ms al 99 % desde el gesto, sumando etapas y calculado de sus constantes (`setParamSmooth` recibe la constante de tiempo, no la duración: tarda 4,6 veces lo que pone). En Firefox, 50 más en los que van por `setParamSmooth`.

| Mando | Etapas | ms |
|---|---|---|
| Osciladores, frecuencia | una recta en octavas, en su worklet (F1i3b; antes, rampa de 67 y polo de 5 Hz: 350) | **50** |
| Osciladores, niveles y simetría | una recta, en su worklet (F1i3b; antes, rampa de 10 y polo de 5 Hz: 160) | **50** |
| Osciladores, ancho de pulso | rampa de 10 y el polo del circuito | 47 |
| **Salidas, filtro y pan** | rampa de 200 | **920** |
| Salidas, nivel; eco, muelle y anillo, nivel | rampa de 60 | 276 |
| Muelle, mezcla; joystick, recorrido | 50 | 230 |
| Filtros: frecuencia y nivel; respuesta | 30; 40 | 138; 184 |
| Banco de octavas, entradas, retornos | 30 | 138 |
| Eco: retardo, mezcla y realimentación; slew; seguidor | 25, dentro del worklet | 115 |
| Ruido, azar, invertor, conversor | 15 a 20 | 70 a 92 |
| Envolventes, niveles | 5 y 10, dentro del worklet | 23 y 46 |
| Teclados, secuenciador y tiempos de las envolventes | ninguna | 0 |

Lo que parece que sobra: el polo de 5 Hz del oscilador, que va detrás de otra rampa y es casi la mitad de lo que tarda la frecuencia; y los 200 del filtro y el pan de las salidas, que quizá se pusieron pensando que eran la duración y no la constante. Los niveles de las envolventes llevan 5 y 10 ms de constante: podría ser la medida de todos, pero no se ha probado si chasquean. La frecuencia, mejor en octavas que en hercios: hoy, bajando, el final se arrastra.

### La receta para suavizar la mano (F1i3a, 28-dic-2026)

Elegida con cuentas, en Node (`suavizado.mjs`); **sin probar en un navegador ni en el Synthi**. Lo que sigue es para F1i3b y F1i3c.

**Cómo llegan los gestos.** Arrastrando, un valor por fotograma (`gestos.mjs`, con la máquina cargada: en Chromium, 16,7 ms de mediana, 19,5 el 95 % y 21,4 lo peor; en WebKit, 26, 38 y 58; en Firefox, la prueba no acabó en 150 s y no hay número). El dedo va por el mismo camino, pero no se ha podido medir: se ha supuesto que pierde fotogramas (17, 17, 33, 17 y 50 ms). La rueda no gira los mandos: no hay nada que suavizar. El MIDI va mensaje a mensaje, sin juntarlos; se han supuesto 127 pasos en 1, 3 y 10 s (8, 24 y 79 ms). **Un paso de MIDI en la frecuencia son 151 cents**, porque el mando entero recorre 16 octavas.

**La altura.** Cents de escalera que quedan al girar, de pico a pico, y lo que tarda. `uno`, un polo; `dos`, dos seguidos; `recta`, una rampa de duración fija que vuelve a empezar con cada valor. El número, los ms al 99 %; en octavas, menos donde dice Hz.

| | Al 99 %, subiendo / bajando | Bajar 4 octavas, a 5 cents | Va por detrás al girar | Ratón | Dedo | Ratón ×10 | MIDI 1 s | 3 s | 10 s |
|---|---|---|---|---|---|---|---|---|---|
| sin suavizar | 0 | 0 | 0 | 55 | 151 | 546 | 205 | 166 | 156 |
| **hoy** (Hz) | 329 / 374 | 614 | 96 | 1,4 | 11 | 12 | 17 | 7 | 10 |
| hoy, quitando el polo (Hz) | 285 / 331 | 570 | 65 | 3,8 | 27 | 50 | 27 | 15 | 27 |
| uno 50 (Hz) | 46 / 54 | 93 | 13 | 15 | 94 | 147 | 58 | 53 | 95 |
| uno 50 | 50 | 75 | 13 | 14 | 94 | 130 | 55 | 51 | 94 |
| dos 50 | 50 | 69 | 17 | 9 | 82 | 75 | 43 | 32 | 86 |
| dos 80 | 80 | 111 | 26 | 5,5 | 56 | 39 | 35 | 19 | 60 |
| recta 30 | 30 | 30 | 31 | 4,3 | 61 | 28 | 30 | 12 | 99 |
| **recta 50** | **50** | **50** | 51 | **2,9** | **4,6** | **17** | **21** | **9** | **60** |
| recta 80 | 80 | 80 | 81 | 2,0 | 2,5 | 38 | 16 | 7 | 4,9 |

**La recta de 50 ms, en octavas.** Alisa casi como hoy, salvo con MIDI despacio, y llega en 50 ms justos, igual subiendo que bajando. Los polos, con el mismo tiempo, dejan entre 1,4 y 20 veces más escalera. Lo del dedo depende de lo supuesto: con un hueco de más de 50 ms, también se para.
**Lo que no se puede tener a la vez**: si los valores llegan más separados que la recta, se para entre uno y otro. Un MIDI de 128 pasos girado despacio (79 ms por paso) deja 60 cents de los 156; hoy, 10. Con 80 ms quedan 5, y todo responde 30 ms más tarde. Eso se decide oyendo: el tiempo, en un solo sitio.

**Los niveles.** Lo que suena por encima de 2 kHz con un seno de 200 Hz a tope, en dB (−80 es el propio seno), y lo que tarda.

| | ms | De 1 a 0 de golpe | Ratón | MIDI, 1 s | Rizo del ratón, dB |
|---|---|---|---|---|---|
| sin suavizar | 0 | −3 | −34 | −45 | 0,58 |
| hoy: osciladores / salidas / filtros | 160 / 276 / 138 | −80 / −68 / −63 | −80 / −80 / −79 | −80 | 0,02 / 0,04 / 0,06 |
| constante de 5 (envolventes) | 23 | −48 | −74 | −78 | 0,24 |
| uno 50 | 50 | −55 | −77 | −79 | 0,14 |
| **constante de 15** | **69** | **−57** | **−78** | **−79** | 0,11 |
| **recta 50** | **50** | **−66** | **−80** | **−80** | 0,02 |

Los 5 ms de las envolventes son, de todas, los que más dejan pasar: 15 dB más que los filtros de hoy en un corte de golpe. No se pueden tomar de medida para los demás.

**Qué hacer en los osciladores (F1i3b), dentro del worklet:**

1. En `core/engine.js`, los mandos del oscilador menos el ancho de pulso, siempre con `setValueAtTime(valor, ahora)`: sin rampa y sin los 50 ms de Firefox, que son para las rampas. Sobran `frequencyRampTime` y el `ramp / 3`.
2. En el worklet, fuera `_smoothAlpha` (los 5 Hz). La frecuencia, con el valor `v`, la meta (la última muestra del parámetro) y `N = round(0,05 · sampleRate)`:
   - si la meta cambia: `quedan = N; razon = (meta / v) ** (1 / N)`. Es una recta en octavas, con una sola potencia por gesto;
   - en cada muestra, si `quedan > 0`: `v *= razon`, y al llegar `quedan` a 0, `v = meta` exacta. Si no, nada, como hoy.
3. Niveles, simetría y ganancia, igual, pero sumando: `paso = (meta − v) / N`.
4. Al cargar, al despertar y con HI/LO: `v = meta` y `quedan = 0`. `detune` no se toca: es la tensión de la matriz.
5. El ancho de pulso se queda como está (47 ms): por su parámetro entra también la tensión, y dentro del worklet no se pueden separar.

Un bloque con la altura moviéndose cuesta lo que hoy (1,00, alternando), y se mueve 50 ms en vez de 350. Dos polos en octavas, muestra a muestra, ocho veces más.

**Hecho (F1i3b, 28-dic-2026).** Como dice la receta, con una cosa más: la recta dura lo que hubo entre los dos últimos valores, por 1,1, entre 50 y 120 ms; si hace más que no llegaba nada, 50. Cents de escalera:

| | Ratón | Dedo | Ratón ×10 | MIDI 1 s | 3 s | 10 s | 13 s | 20 s |
|---|---|---|---|---|---|---|---|---|
| lo de antes | 1,4 | 11 | 12 | 17 | 7 | 10 | 14 | 25 |
| recta de 50, fija | 2,9 | 4,6 | 17 | 21 | 9 | 60 | 81 | 106 |
| **recta de 50 a 120** | **2,9** | **7,5** | **17** | **21** | **9** | **9,8** | **7,3** | **106** |

Un gesto suelto y el ratón siguen en 50. Con valores a más de 109 ms, los escalones vuelven. Los tiempos, en un solo sitio: `MANDO_S`, `MANDO_TOPE_S` y `MANDO_ESPERA`, arriba en `synthOscillator.worklet.js`.

Medido por lo que sale por los altavoces (`mandos.mjs`), ms hasta quedarse a menos de 17 cents, subiendo / bajando una octava y media:

| | Chromium | Firefox | WebKit |
|---|---|---|---|
| antes | 313 / 356 | 314 / 358 | 313 / 357 |
| ahora | 49 / 50 | 87 / 88 | 50 / 50 |

En Firefox son los mismos 50 más unos 37 que tarda en llegar el valor, o que atrasa el reloj con que se cuenta: no se han separado. Antes no se veían, porque una rampa pedida para una hora ya pasada empieza a medias. Girando, de golpe y arrastrando, el escalón es el de la nota quieta. Quieto, las mismas muestras que antes (`oscilador_antes_y_ahora.mjs`: 3 millones, ni una distinta, también con tensión y sincronismo). Un bloque, en Node y alternando: quieto, 1,01 de lo de antes; con la altura moviéndose, 0,96; con todo, 0,83. Sin probar con un MIDI de verdad ni en un móvil.

**Y en lo demás (F1i3c).** Una recta con `AudioParam` pide saber dónde va el valor para volver a empezar, y Firefox, al quitar una rampa empezada, lo devuelve a donde estaba. Se queda `setTargetAtTime`, que no lo pide, con una constante para todos: **15 ms, 69 al 99 %** (en Firefox, 50 más).

| Módulo | Cambiar |
|---|---|
| Salidas: nivel, filtro y pan | `ramps` de `outputChannel.config.js`: 0,06, 0,2 y 0,2 → 0,015 |
| Eco, muelle y anillo: nivel; muelle: mezcla | sus `ramps` → 0,015 |
| Filtros: frecuencia, nivel y respuesta | `ramps` → 0,015. Un filtro que oscila da nota: con MIDI despacio, la escalera se oirá más que hoy (un polo de 80 ms deja 74 cents de 156) |
| Banco de octavas; amplificadores de entrada; retornos | 0,03 → 0,015 |
| Joystick: recorrido | 0,05 → 0,015. La palanca no se toca: está medida aparte (F1h2c) |
| Ruido, azar, invertor, conversor | ya llevan de 15 a 20: dejarlos todos en 0,015 |
| Eco: retardo, mezcla y realimentación; slew; seguidor | suavizan en su worklet, `knobSmoothingMs` 25 → 15. También podrían llevar la recta |
| Envolventes: niveles | dentro del worklet, 5 y 10 → 15 |
| Teclados, secuenciador, tiempos de las envolventes; pines y repartos | nada |

El retardo del eco cambia la altura de lo que hay dentro: calculado en F1i3c2, más abajo.

**Hecho lo de las rampas (F1i3c1, 28-dic-2026)**: todo menos eco (salvo su nivel), slew, seguidor y envolventes, que son de F1i3c2. El número, en `configs/suavizado.js`. Ms desde el gesto hasta quedarse a menos de un 2 % del camino (`mandos.mjs`), antes → ahora:

| | Chromium | WebKit | Firefox |
|---|---|---|---|
| salidas: filtro | 894 → 71 | 895 → 73 | 932 → 121 |
| salidas: pan | 938 → 78 | 940 → 79 | 977 → 128 |
| salidas: nivel | 251 → 62 | 251 → 63 | 301 → 113 |
| filtros: corte / nivel | 189 / 118 → 94 / 60 | 188 / 118 → 94 / 60 | 237 / 167 → 145 / 109 |
| eco / muelle: nivel | 236 / 235 → 59 / 59 | 237 / 236 → 60 / 59 | 285 / 286 → 108 / 110 |

- **El filtro de las salidas giraba de bloque en bloque**, y con 15 ms daba escalones: de golpe, 12,7 % (antes, 2,6); arrastrando, 1,2 (0,35). Ahora gira muestra a muestra: 0,31 las dos, casi como quieto (0,27). Quieto, sale igual muestra a muestra; girando, el canal cuesta unos 4 µs más por bloque.
- **El corte de los filtros se alarga con el MIDI despacio** (`suavizadoSegunLlegan`: la mitad de lo que tardó el último valor, si fueron menos de 120 ms). Cents de escalera, con cuentas (`suavizado.mjs altura`), antes / 15 fijo / ahora: 128 pasos en 10 s, 50 / 80 / 41; en 13 s, 60 / 90 / 40; en 3 s, 23 / 40 / 40; en 1 s, 32 / 48 / 48; en 20 s, 78 / 105 / 105; ratón, 7 / 11 / 11.
- **Al cargar un patch, todo sigue llegando de golpe** en los tres (`al_cargar.mjs`: de 25 a 35 ms, lo que tarda el propio volumen). `chasquidos.mjs`, lo mismo antes y ahora: en WebKit y Firefox, algunas cargas dan un salto de 5 a 25 %, con las dos versiones.
- **En Firefox, arrastrar el nivel del eco deja 0,5 % de escalón** (antes, 0,2; quieto, 0,2). Los demás, sin diferencia clara. El margen del joystick dio un salto grande una vez con cada versión, en cinco pasadas.
- WebKit se cae a veces al abrir la página, aquí: 3 de 20 veces con lo de antes y 2 de 10 con esto.

**Sin probar**: ruido, azar, invertor, conversor, banco, anillo, entradas y retornos no se han medido en un navegador, solo que toman el número. Ni un MIDI de verdad, ni oído. La escalera del corte es con cuentas. Para lo de F1i3c2, `chasquidos.mjs`, `mandos.mjs` y `al_cargar.mjs`. Para oírlo sin el Synthi, `suavizado_audio.mjs`: hoy, 50 y 80 ms, con MIDI y arrastrando, y un nivel.

**Hecho lo de los worklets (F1i3c2, 28-dic-2026)**: eco, slew, seguidor y niveles de las envolventes, a 15 ms. El número les llega en sus opciones; sin él, el worklet no suaviza.

Primero, la altura del eco (`eco_altura.mjs`, con cuentas; el worklet de verdad, con un seno de 1 kHz, da lo mismo a un 5 %). Lo que ya está en la línea suena a «reloj al salir / reloj al entrar», así que **mover el
retardo desafina siempre, también en la máquina, y mientras dura el giro y lo que tarde en vaciarse**. El suavizado solo redondea la entrada. Cents en el pico; ms a más de 5 cents; y escalera, cents eficaces por ir a pasos:

| | sin suavizar | 25 ms | 15 ms | recta |
|---|---|---|---|---|
| un paso de MIDI, en 5 | 28; 52 ms | 24; 87 ms | 27; 74 ms | 28; 84 ms |
| un paso de MIDI, en 8,5 | 97; 186 ms | 97; 259 ms | 97; 230 ms | 97; 231 ms |
| ratón, de 4 a 6 en 0,5 s | 113; 547 ms; 11 | 103; 600 ms; 4,0 | 106; 575 ms; 4,8 | 105; 581 ms; 1,5 |
| MIDI, de 4 a 6, a 10 s la vuelta | 34; 1306 ms; 13 | 33; 1991 ms; 5,6 | 34; 1857 ms; 7,8 | 27; 2006 ms; 2,7 |
| salto de 2 a 8 | 2437; 130 ms | 2014; 304 ms | 2418; 235 ms | 2437; 180 ms |

De 25 a 15, en un paso o arrastrando, el pico cambia de 0 a 3 cents y acaba de 13 a 30 ms antes, sobre desvíos de 24 a 113 que pone el propio giro. Lo que más cambia es el salto grande: dos octavas en vez de una y dos tercios, más
cerca de lo que da el mando sin suavizar. Por eso se ha puesto a 15 sin audios para elegir. **Lo que empeora es la escalera con un MIDI muy despacio**, de 5,6 a 7,8 (pico a pico, de 34 a 44); alargándolo como el corte de los
filtros (`suavizadoSegunLlegan`) quedaría en 5,0. No se ha hecho.

- **Envolventes**: el suavizado es solo de los dos mandos de nivel; la envolvente se multiplica después. Un golpe con y sin él sale idéntico, muestra a muestra, y ninguno de los dos niveles tiene entrada de tensión.
- **Antes y ahora, en Node**, los cuatro: quietos, por voltaje y al cargar un patch, idénticos muestra a muestra. Solo cambia al girar.
- **En Chromium, Firefox y WebKit** (`mandos.mjs`, `SOLO='del eco,envolvente,worklet'`), lo mismo los tres. Llega en: retardo, de 212–219 ms a 148–151; mezcla, de 117–122 a 71–73; señal de una envolvente, de 40–44 a 60–63. Escalón del eco,
  de golpe 0,14 → 0,15 % (quieto, 0,12); de los demás, el de quieto. En las tensiones, el mayor salto entre dos muestras: seguidor, de 0,0029 a 0,0048; envolvente, de 0,0071 a 0,0024.
- **Al cargar un patch** (`chasquidos.mjs`, una pasada): Chromium, 0,5–0,6 % las dos. En WebKit y Firefox sigue saliendo algún salto suelto, antes y ahora (15 % en WebKit antes; 3,7 en Firefox antes y 12,8 ahora), como ya se vio en F1i3c1.

**Sin probar**: el slew, en un navegador (en Node, sí); un MIDI de verdad; y nadie lo ha oído. Que lo del eco no se nota sale de las cuentas.

De paso, en `ui/knob.js`: si llegan varios `pointermove` en un fotograma, solo cuenta el último, porque cada uno resta del anterior pero suma sobre el valor sin actualizar. Con 125 por segundo, la prueba avanza la mitad de lo que debería. Chromium los junta antes de darlos; Firefox, según el propio comentario del fichero, no. Leído y visto con movimientos de mentira, no con un ratón.

## Al cargar un patch, los valores de golpe (F1i, 28-dic-2026)

El suavizado de los mandos corría también al cargar, y el volumen vuelve a los 60 ms: se oía un glissando. Ahora `conElSonidoBajado` enciende una marca (`utils/deGolpe.js`) mientras el volumen está bajado: `setParamSmooth` y
los osciladores ponen el valor con `setValueAtTime`, y a los worklets que suavizan por su cuenta (osciladores, eco, slew, seguidor y envolventes) se les dice en el mensaje. A los osciladores el aviso les dura lo que la carga y
50 ms más, por si un valor llega detrás. Deshacer, los pasos de los tutoriales y reiniciar un solo panel o módulo no bajan el volumen; desde F1i6 van también al momento (más abajo).

Desde que vuelve el volumen hasta que cada cosa está en su sitio, en ms (`al_cargar.mjs`, cuatro veces cada una; «nada», unos 30, es lo que tarda en subir el propio volumen):

| | Chromium, antes | ahora | Firefox, antes | ahora | WebKit, antes | ahora |
|---|---|---|---|---|---|---|
| altura, 4 puntos del dial hacia abajo | 293-364 | 0 | 521-523 | 0 | 514-578 | 0 |
| altura, hacia arriba | 60-343 | 0 | 276-299 | 0 | 248-323 | 0 |
| corte del filtro | 30 | 25-30 | 80-105 | 25-30 | 20-85 | 25-30 |
| nivel de la salida | 25-105 | 25-30 | 90-115 | 25 | 25-30 | 25-30 |
| filtro de la salida | 626-661 | 25-30 | 606-626 | 25-30 | 531-586 | 25-30 |

- Los 14 sonidos de ejemplo acaban con los mismos 151 parámetros en el mismo valor (`EJEMPLOS=1`, Chromium): antes se deslizaban 746 valores; ahora, ninguno.
- Los saltos al cargar no empeoran (`SOLO=patch chasquidos.mjs`, cinco pasadas, 60 cargas de cada versión, con la máquina cargada): de más del 3 %, en Firefox, 17 antes y 12 ahora; en WebKit, 3 y 2. En Chromium, ninguno en una
  pasada. Los de Firefox eran otra cosa: el apartado siguiente.

### El salto al cargar, en Firefox (F1h2f, 28-dic-2026)

**Era la orden del volumen, que llegaba tarde, pero no por lo que tarda en salir: porque la hora estaba atrasada.** En Firefox `currentTime` solo avanza cuando la página atiende sus avisos, y tras cargar un patch, o tras el toque que lo abre,
va de 40 a 140 ms por detrás. La rampa, pedida para 50 ms después de esa hora, llegaba ya empezada y el volumen iba de 1 a 0, o de 0 a 1, de una muestra a otra. Se ve con un volumen gemelo que lleva una tensión fija (`DETALLE=1` en `chasquidos.mjs`):
30 de los 31 saltos anotados así con la versión de antes son del volumen, y no de los valores del patch, que cambian con él bajado.

- **Alargar el adelanto no basta** (la hipótesis de la llave, medida con 100, 150 y 200 ms, 24 cargas de cada): 6, 1 y 3 saltos.
- **Lo que se ha hecho**: `relojDelSonido` (`core/engine.js`) mira varias veces la hora y se queda con la vez que más cerca estuvo del reloj del ordenador; desde ahí cuenta. Con eso, 100 ms de margen al bajar y al subir, y la marca «de golpe» dura hasta
  que empieza a subir. Solo en Firefox: en Chromium y WebKit, los mismos tiempos de antes.
- **De 16 saltos de más del 3 % en 60 cargas a 2**, alternando versiones, con la máquina muy cargada. **No es cero**: en uno la orden de subir tardó más de los 100 ms en llegar (0,41); en el otro el volumen ya estaba arriba y lo que entró tarde fue
  el sonido de un pin recién puesto (0,22). Para ese segundo habría que preguntar a los worklets si ya están, y subir cuando contesten: **sin probar**. En una tanda anterior, sin el volumen gemelo, 5 de 36, todos al
  volver (10 de 36 antes). Con 50 ms de margen, 7 de 72, y alguno también al bajar, que con 100 no salta nunca (96 cargas).
- **Lo que cuesta**: en Firefox, el sonido empieza a bajar 90 ms más tarde, está bajado unos 50 más, y vuelve 140 después que antes.
- Al volver, todo en su sitio igual que antes (`al_cargar.mjs`), menos el corte del filtro, que en Firefox a veces llega tarde, de 95 a 205 ms: 3 de 16 ahora y 1 de 12 antes. Pocas para decir si es lo mismo; parece la misma cola, sin comprobar.
- **Sin probar**: una tarjeta de verdad, Firefox en Windows, Mac o Android, y una máquina sin carga.

### El salto al cargar, contado otra vez, y en WebKit (F1i5, 29-dic-2026)

**No ha empeorado con el suavizado nuevo de los mandos.** Lo de antes salía de una sola pasada. Saltos de más del 3 %, alternando versiones (`SOLO=patch DETALLE=1 chasquidos.mjs`), con otras pruebas corriendo a la vez en la máquina:

| Navegador | Versión | Cargas | Saltos | El mayor |
|---|---|---|---|---|
| Firefox | antes del suavizado nuevo | 60 | 0 | 0,7 % |
| Firefox | con él | 60 | 0 | 0,7 % |
| WebKit | antes del suavizado nuevo | 60 | 3 | 19,4 % |
| WebKit | con él | 60 | 1 | 4,8 % |
| Chromium | con él | 12 | 0 | 0,6 % |
| WebKit | sin margen | 120 | 4 | 10,9 % |
| WebKit | **con 50 ms de margen** | 120 | **0** | 0,7 % |

- **En WebKit es el volumen, que llega tarde**, y no los pines. El volumen gemelo, al que se le pide un instante antes, sube a su hora; el de verdad sigue a cero y aparece de golpe a los 3 ms (una vuelta: 4 o 5 %) o a los 30-38 (casi todo). La hora es buena (`currentTime`
  va de 1 a 3 ms atrás): es la orden la que tarda, y WebKit, como Firefox, da la rampa por empezada. Chromium no.
- **Arreglo**: `adelantoAlCargar` (`core/engine.js`), 50 ms al bajar y 50 al subir, solo en WebKit. El sonido vuelve 100 ms después que antes.
- **Preguntar a los worklets si ya están no servía**: contestan antes de que el volumen empiece a subir también en las veces que salta. Uno de los 4 de sin margen (10,9 %, con el volumen ya arriba) sí parece un pin que entró tarde; con el margen no se ha visto ninguno.
- **Sin probar**: Safari, el iPhone y el iPad de verdad (esto es el WebKit de Playwright en Linux, sin tarjeta), y los mandos y la llave en WebKit, que siguen sin margen.

**Lo que cambia sin bajar el volumen** (`sin_bajar.mjs`, solo en Chromium, seis veces cada uno):

| Gesto | Hoy | De golpe, tal cual |
|---|---|---|
| Deshacer, o un paso de un tutorial: la altura, de 8 a 6 y de 6 a 8 | 50 ms de glissando, sin chasquido | 3 ms, sin chasquido |
| El corte del filtro, de 9 a 5 | 55 ms | 5 ms, sin chasquido (0,9 %) |
| El nivel de un oscilador, de 1 a 0,4 | 50 ms | 5 ms, **y chasca (18,6 %)** |
| Reiniciar un oscilador | se apaga en 50 ms | sin medir |

### Suave, solo a la mano (F1i6, 29-dic-2026; publicado)

**Por qué la altura tardaba a ratos 12-15 ms.** El aviso al worklet del oscilador iba por un mensaje al acabar de deshacer, y entraba 384-512 muestras (8-11 ms) detrás del valor, con el deslizamiento ya empezado. Ahora va por un
AudioParam (`sinMano`, un bit por mando), puesto justo antes del valor; la mano quita el suyo. En Chromium, 72 deshaceres de 72 en 4 ms o menos, que es una vuelta de la onda de 250 Hz: más fino no mide.

`sin_bajar.mjs` entero, seis veces cada caso, en Chromium / Firefox / WebKit, con la rama y con lo publicado, y otro trabajo ocupando a la vez más de cuatro de los seis núcleos. Regla puesta antes de medir esto: 10 ms o menos en todas las
veces, y el escalón, a no más de 3 puntos del de la onda quieta. Lo de descontar la quieta se precisó después de ver una primera tanda. Los niveles se miran por trozos de 5 ms: no hay cifra más fina.

| Al deshacer, la peor de las seis | ms | Escalón, % | Quieta, % | Publicado, ms |
|---|---|---|---|---|
| Altura, de 8 a 6 y de 6 a 8 | 4 / 4 / 4 | 4,6 / 5,0 / 4,8 | 3,6 | 50 |
| Altura por el joystick | 2 / 1 / 1 | 5,1 | 5,1 | 99 / 149 / 99 |
| Corte del filtro | 5 / 5 / 5 | 0,9 / 0,7 / 0,9 | 0,4 | 55 |
| Nivel del oscilador | 10 / 10 / 10 | 1,0 | 1,0 | 45-50 |
| Simetría; ancho del pulso | no se mira | 3,6; 7,5 / 6,4 / 5,0 | 1,0; 4,6 | |
| Salida: nivel; filtro | 5; 10 / 5 / 5 | 1,1; 1,0 | 1,1; 1,0 | 35-50 |
| Nivel del filtro, de la reverberación y del eco | 10 | 0,5; 1,9; 3,9 | 0,4; 1,9; 3,6 | 50-62 |
| Respuesta del filtro, mezclas y retardo | no se mira | como la quieta | | |
| Reiniciar el mando de la altura; el panel de salidas | 4; 10 | 4,6; 4,1 | 3,6 | 50; 5-10 |
| **Pan de la salida** | **15 / 15 / 15** | 1,0 | 1,0 | 130 |
| **Banco, todo de 7 a 4** | **15** / 10 / 10 | 0,6 / **12,4** / 0,6 | 0,6 | 60-65 |
| **Nivel del anillo** | **125 / 130 / 125** | 0,9 | 0,8 | 140-145 |
| **Reiniciar el oscilador 1** | **256 / 241 / 256** | 4,8 | 3,6 | 50 |

- **A mano, como lo publicado** en los tres: ninguna mediana más de 5 ms por encima, ni un escalón más de 1 punto mayor.
- **No cumplen los cuatro últimos**, y por eso no se publicó entonces (lo que eran, al final). El chasquido del banco en Firefox no lo impide: publicado ya da allí un 6,4 %.
- **Sin comprobar**: si los 125 ms del anillo (publicado, 140) y los 256 del oscilador (que acaba en silencio) son del mando, o la cola de la componente continua en algún filtro de paso alto, que la medida del nivel no separa; y si los 15 del
  pan son el fundido o los trozos de 5 ms.

## Chasquidos

Con un seno sonando al 30 % del máximo; el escalón, en tanto por ciento del máximo. Sin tocar nada hay un 0,3.

| Gesto | Escalón | |
|---|---|---|
| Interruptor de un canal, silenciar todo | 0,4 | limpio |
| **Cargar un patch, reiniciar** | 33 → **0,6** | ***arreglado***: se quitaban y ponían todos los pines de golpe. Ahora el sonido baja unas centésimas mientras |
| Poner o quitar un pin | 20 | la onda entra o se corta donde la pille, como al meter y sacar un pin en el aparato. Se queda |
| Cambiar el color de un pin | 7 | igual |

### Las notas rápidas de una demo, a tirones (REG1, 1-ene-2027)

En «Te llamo» las notas rápidas se oyeron irregulares en una tableta. `notas_a_su_hora.mjs` toca de 108 a 121,6 s (150 teclas, 3.058 eventos) con la página frenada y mira en qué muestra le llega cada tecla al teclado. Chromium sin tarjeta gráfica, a 1280×720, tres vueltas; lo que se desvía el hueco entre una tecla y la siguiente, en ms, mediana / p95 / peor:

| Freno de la página | Hoy | Entregando el sonido 1 s antes, con su hora (prototipo) |
|---|---|---|
| sin freno | 32-38 / 80-101 / 213 | 0 / 0 / 0 |
| 4 veces | 72-77 / 227-363 / 757 | 0 / 0 / 2,9 |
| 6 veces | 78-81 / 355-382 / 1033 | 0 / 0 / 0 |

- **Por qué:** el reproductor pone cada evento cuando la página llega, y la página está dibujando. Con `TRAZA=1`, sin freno, el 85 % de lo que esperan las teclas atrasadas es el navegador pintando; poner los eventos, el 2 %. Frenada 4 veces está más repartido: pintar el 31 %, tareas sin identificar el 32 %, otros temporizadores el 22 % y los eventos el 10 % (una vuelta de cada).
- **Con 200 ms de adelanto no basta:** frenada 4 veces, el p95 se queda en 132-153 ms, porque la página llega a pararse 850. De ahí el segundo entero. Lo que se ve no se adelanta: se mueve a su hora, ya sin sonar.
- Huecos del sonido, los mismos: antes, 1 en nueve vueltas; después, ninguno.
- El pulsador de la envolvente entra por bloques: se desvía hasta 2,6 ms. El prototipo está en la rama `reg1`, sin publicar.
- **Sin medir:** una tableta o un móvil (aquí pinta el procesador, y allí la tarjeta gráfica: las cifras no se trasladan), Firefox y WebKit.
- **Los mandos, antes que su tecla** (`mandos_y_tecla.mjs`, frenada 4 veces, dos vueltas iguales): los trece que se pudieron mirar llegan de 6 a 126 muestras antes, menos de un bloque (3 ms). Son cuatro del oscilador 1, tres del paso bajo, dos de la salida, tres de la envolvente y una octava. El ruido, el paso alto y el anillo no están en ese patch: sin mirar. Solo en Chromium.

**Ya publicado, una demo entera** («Sobre un bajo de Bach», 148 s, `demo_entera.mjs`, Chromium sin tarjeta gráfica, seis núcleos). No falta ni sobra ninguna tecla, ni queda ninguna puesta.

- **A su hora:** el p95 del retraso baja de 107-351 ms a 37-57, y llegan más de 20 ms tarde 9 teclas de 148, contra 113 y 118. Las que quedan tarde esperan a un pin que la página aún no ha puesto: se decidió así, para que no suenen sin su cable.
- **Los cortes del sonido** los pone la falta de procesador, no esta manera de entregar. Con la misma carga en las dos versiones, alternadas (`huecos`, de 10 ms cada uno; tres programas dando vueltas en «agobiada»):

| | Antes | Después |
|---|---|---|
| Sin nada más | 21, 10 (y 2.618, que no vale: 2,5 núcleos ocupados por otros) | 9, 17, 12 |
| Agobiada | 872, 1.079, 6.409 | 1.397, 887 (y 8.551, que no vale: 4,4 núcleos en vez de tres) |

- Regla, puesta antes: que la mediana de «después» no pase del doble de la de «antes». Cumple: 12 contra 15,5, y 1.142 contra 1.079; contando también las que no valen, 1.397 contra 1.079. En las seis agobiadas, los cortes siguen a los núcleos ocupados por lo demás y no a la versión: 2,8-2,9 núcleos, de 872 a 1.079; 3,3, 1.397; 3,8, 6.409; 4,4, 8.551.
- Poniendo el sonido por delante de lo que dibuja (`APARTE=10`), casi se van en las dos: antes 0, 25 y 1; después 2, 8 y 5. Una página no puede pedirlo.
- **Sin comprobar**: cuántos cortes hay en un móvil o una tableta; por qué se repite uno a los 144,8 s en dos vueltas de «después»; los graves de «Te llamo», que se desvían más de lo que varían solos (p95, 12 dB contra 4,9); y la cola de esta pieza, sin comparar.

### En qué se va la imagen mientras suena una demo (IMG1, 1-ene-2027; a medias)

`imagen.mjs` toca un trozo y quita las capas de una en una, desde fuera. «Tocata», de 131 a 136 s (unos 675 eventos por segundo, unos 30 mandos y faders moviéndose), a 1480×924 y densidad 2, todos los efectos, en Chromium sin tarjeta gráfica.

**Lo que ocupa a la página son las fotos de los mandos que giran.** De lejos los paneles son texturas, y cada mando que cambia obliga a rehacer la foto de su trozo (`ui/instantaneasPaneles.js`). Cuatro vueltas alternadas (se pidieron seis; la tanda se cortó a los diez minutos), **con el mueble sin pintar en todas**, que sin tarjeta lo tapa todo. Mediana (menor a mayor):

| | Fotogramas/s | Página, ms de cada s | Rato seguido ocupada, p95, ms | El peor, ms |
|---|---|---|---|---|
| Todo | 36 (32-39) | 983 (981-984) | 1448 (1201-2537) | 1822 (1472-2537) |
| Sin las fotos | **60** | **279** (256-522) | **4,9** (4,7-15) | 75 (50-93) |
| Sin las luces de lo que se toca | 41 (29-42) | 985 (978-991) | 1497 (991-2025) | 1944 (1568-3289) |
| Sin agujas, cifras ni pilotos | 35 (20-42) | 984 (978-992) | 1478 (1147-2096) | 1876 (1147-2540) |
| Sin la ventana de la sesión | 35 (29-40) | 986 (981-992) | 2274 (1419-4919) | 2274 (1419-4919) |
| Sin nada de eso | 60 | 273 (222-331) | 4,8 (3,1-6,9) | 31 (19-43) |

- De los 983 ms: código 781, estilo 51, colocar 18, pintar 16, componer 7, sin identificar 107. Sin las fotos, código 166 y estilo 33. El rato ocupado suma las tareas separadas por menos de 1 ms.
- Las demás capas, una a una, no salen de la dispersión. Con la página llena, lo que ahorra una se lo come otra: no quiere decir que no cuesten nada.
- **Con el mueble pintándose, 3,4 fotogramas/s** (una vuelta), y 40 al no pintarlo. Aquí lo pinta el procesador: **esa cifra no dice nada de una tableta**. Se pinta entero cada vez que se mueve una aguja.
- **Huecos del sonido:** sin conclusión. Van de 0 a 7 con todo y de 0 a 245 sin las fotos; la máquina estaba ocupada.
- El osciloscopio no se dibujó en ese trozo: no está medido.

**Lo que se mueve:**

| Qué | Cómo se pinta | Cuánto |
|---|---|---|
| Mandos y faders | HTML escondido, y foto de su trozo a una textura | unos 30 a la vez; cada panel, una vez cada 400 ms como mucho |
| Agujas, cifras, pilotos | trozos de una lámina, en WebGL (`ui/capasVivas.js`) | cada cambio repinta el mueble entero, hasta uno por fotograma |
| Osciloscopio | lienzo 2D, subido a una textura | cada fotograma, con señal |
| Luces de lo que se toca | un elemento por luz, tres sombras difusas; solo cambia la opacidad (`ui/luzEscenario.js`) | hasta 24 mandos y 12 pines; cuántas a la vez, sin contar |
| Halos del flujo de señal | sombras y opacidad (`ui/haloLienzo.js`) | solo con un módulo señalado |
| Ventana de la sesión | HTML | cada 250 ms |

**La propuesta, viéndose igual, por orden de ahorro** (nada de esto está probado):

1. **Los mandos que giran, como las agujas**: cada mando dibujado una vez en la lámina y girado al pintar el mueble, sin foto. Los faders, igual, desplazados. La foto, solo al parar. Lo más que puede ahorrar, aquí: unos 700 ms de cada segundo. Además se movería en cada fotograma, y no cada 400 ms.
2. **El mueble, repintar solo lo que cambia**, o dejar lo quieto en una textura ya compuesta. Lo que ahorra lo dirá la tableta.
3. **Las luces, una imagen ya difuminada** por tamaño, en vez de tres sombras por luz; o dentro del propio WebGL. Lo mismo: falta la tableta.

**Cambiaría el aspecto, y lo decide Carlos:** hacer las fotos menos a menudo mientras suena una pieza, bajar la densidad del mueble o poner menos luces a la vez.

**Sin hacer:** la demo ligera, la quinta y la sexta vuelta, el paso por el Android de mentira y la tableta. Las fotos se quitan callando a quien mira los paneles, así que ahí puede ir algo más que ellas.

### De cerca: los pines que se ponen y se quitan (IMG3 e IMG3b, 1-ene-2027; medido y publicado el 2-ene-2027)

`pines.mjs`, con el panel 5 ampliado y nítido (comprobado con una captura): un pin cada 200 ms, a 1480×924 y densidad 2, sin tarjeta gráfica y sin demo sonando. **Una sola vuelta de 3 s**: vale el orden de magnitud, no la cifra.

**Lo que se ve, según la intensidad** (fotos paradas y animaciones contadas):

- **Normal, la de fábrica:** de cerca solo el destello, una mancha cálida que se encoge. **Círculos no hay ninguno**: `yaSeVe` los quita. Con la cuenta de `luzEscenario.js`, en «En escenario» pasa lo mismo.
- **Para el público:** el destello y, encima, el círculo que se abre al poner o el azul que se cierra al quitar. Quien ve círculos de cerca lleva esta, o tiene el panel poco ampliado.

| Por segundo | Fotogramas enseñados | El peor, ms | Veces que pinta | Teselas | Hilos que pintan, ms |
|---|---|---|---|---|---|
| Normal, tal cual | **16** | 438 | 39 | 34 | 114 |
| Normal, sin el círculo (que no hay: es la misma medida) | 28 | 214 | 73 | 60 | 178 |
| Normal, sin el destello | nada que enseñar | | 5 | 2 | 3 |
| Público, tal cual | 59 | 33 | 83 | 127 | 432 |
| Público, sin el destello | **60** | 37 | 17 | 8 | 8 |
| Público, sin el círculo | 33 | 251 | 85 | 141 | 434 |

- **Confirmado: el destello va a saltos y obliga a pintar.** Solo, sale de 16 a 33 veces por segundo; y de lo que se pinta de cerca con «Para el público», casi todo es suyo (432 ms de cada segundo contra 8).
- **No confirmado: que eso frene el círculo.** Aquí va a 59-60 con destello y sin él. Pintar lo hacen otros hilos; en un aparato con tarjeta lo hace la misma que mueve el círculo, y ahí puede esperar detrás. Solo lo dice ese aparato: la misma prueba, `sin destello` contra `las dos`.
- La página está ocupada de 655 a 890 ms de cada segundo, también sin luces; no se ha mirado en qué. El destello depende de ella y el círculo no.

**El arreglo (IMG3b, 1-ene-2027): `ui/destelloPin.js`.** Lo medido, más abajo. El precedente es `ui/brilloMando.js`.

1. Una pieza por pin en `#viewportOuter`, encima de la vista y ampliada como él. Dentro, un círculo con `--glow-flash-shadow` ya pintada, que va de opacidad 1 a 0 y de escala 1 a r/(r+S) (r, el radio del pin; S, lo que sale la sombra), con la duración y la curva de antes. El borde es el mismo en todo momento; lo difuso se encoge algo menos.
2. La de fuera lleva un recorte, quieto: el hueco del pin, los de los pines que van pintados detrás de él, el borde de la matriz y las cabeceras fijas. Sin los tres últimos la luz quedaría encima de lo que hoy la tapa.
3. `flashPinGlow` lo ofrece, y si no se coge pone la clase de siempre: fuera de la vista general, en perspectiva, con la vista en marcha o el telón, con el panel en el lienzo, con más de 12 a la vez o en modo rendimiento.
4. Se quita al empezar a moverse la vista y cuando el pin enseña su cartelito.

Una trampa: la matriz retira en un microtask el pin que se acaba de quitar. Por eso lleva una marca, `destello-aparte`, mientras dura; antes hacía ese papel la propia clase.

**Las fotos de antes y después** (`FOTOS=…` y `pines_junta.py`; un pin solo, rodeado y en la esquina; al 0, 50 y 90 %; densidad 2):

- La luz, igual: mismo tamaño, mismo color, tapa a los mismos pines y la tapan los mismos.
- **Distinto: un filo de un punto en el canto del pin, y en el de los que van detrás**, por el recorte. Al empezar, hasta 110 de 255 en esos puntos (el 0,1 % de la foto con el pin solo); a la mitad, hasta 37; al 90 %, nada.
- **En la esquina, lo que cambia es a mejor.** Ahí cambian también las líneas y los rótulos del panel (hasta el 9 % de los puntos). Dos tandas de «antes» salen iguales entre sí, así que es del arreglo; y comparadas las dos con el panel en reposo, es la de antes la que lo corre mientras dura el destello (puntos que se apartan, antes y después: 8,7 % y 0,1 % a la mitad de ponerlo; 7,4 % y 0,2 % al empezar a quitarlo).

**Medido, antes y después, tres vueltas** (`pines.mjs`, las dos luces puestas; por segundo):

| | Fotogramas enseñados | Hilos que pintan, ms | Teselas |
|---|---|---|---|
| Normal, un pin cada vez | 23, 24, 24 → **60, 60, 59** | 61, 64, 66 → 19, 18, 15 | 48, 50, 51 → 12, 11, 8,8 |
| Para el público, un pin cada vez | 59-60 → 59-60 | 80, 81, 81 → 21, 20, 24 | 118, 121, 123 → 13, 13, 15 |
| Normal, diez a la vez | 32 → 32 | 311-312 → 26 | 98 → 21 |
| Cuarenta a la vez (un patch; sigue como estaba) | casi igual | casi igual | casi igual |

- **La regla, puesta antes, pedía pintar menos del 25 % de lo de antes, y no se cumple**: queda del 23 al 31 %. Se publica sabiéndolo, porque lo que se ve pasa de 24 a 60 fotogramas por segundo.
- Con diez a la vez se pinta mucho menos, pero siguen siendo 32 fotogramas: por qué, sin mirar. La tarea más larga pasa de 8-13 a 13-18 ms.
- Con cuarenta, en Normal, la página quizá trabaja algo más (de 99-141 a 145-163 ms): sin demostrar.

**Sin hacer:** verlo en una tableta y en un móvil de verdad, y los pasos de la demo de cerca (`imagen.mjs` aún no se acerca; `ACERCARSE`, en `imagen_pagina.mjs`, ya sirve). Los mandos llevan la misma clase de sombra (`glow-flash`); sin medir.

### De cerca y con una pieza sonando: la tableta a 12 fotogramas (PIN1, 2-ene-2027; en rama, sin publicar)

En una tableta de verdad, a densidad 1,75, con «Te llamo» y el mueble a 0,59: toda la imagen a saltos, con la tarjeta gráfica llena (900 ms de cada segundo). Cada condición, desde el principio de la pieza y medida del segundo 6 al 11; dos veces las decisivas.

**Qué se repinta.** Cualquier cambio dentro de un panel vuelve a pintar su tesela entera, que de cerca es un trozo grande del panel con todo su dibujo: unos 9 ms de tarjeta cada una, y salían 70 por segundo. Las piden:

1. **El panel de salida y el teclado, sin que en ellos cambie nada** (el de salida, de 14 a 17 teselas por segundo). Una regla de la hoja de estilos, `body:has(.tutorial-tarjeta)`, hacía que cada rótulo de mando que cambiaba rehiciera el estilo de toda la página (8147 elementos, 9 veces por segundo); y al rehacer el de un degradado, Chromium repinta todo lo que lo usa. En el Chromium de escritorio con que se ha probado no pasa: hay que mirarlo en el aparato.
2. **Los mandos que mueve la pieza** (paneles 2 y 3): su giro y su destello, que es una sombra animada.
3. **Las agujas de los voltímetros** (panel 4): 10 teselas por segundo.

Las fotos de los paneles **no** son (igual con ellas paradas), ni los círculos de los pines.

| | Página, f/s | Dibujados/s | Tarjeta, ms/s | Estilo, ms/s |
|---|---|---|---|---|
| Como está | 16-20 | 12-14 | 897-923 | 316-361 |
| Sin `:has()` | 18-25 | 16-21 | 877-914 | 29-36 |
| Sin `:has()`, y el mando que se mueve en su capa | **58** | **48 y 52** | **354 y 382** | 34 |
| Lo mismo, sin destellos ni agujas | 58 | 21 (no hay más que dibujar) | 235 | 31 |

**La regla** (45 dibujados por segundo o más, la tarjeta por debajo de 600) **se cumple con las dos cosas**; la primera sola no basta. Las agujas se dejan.

**El arreglo.** Dos clases en lugar de los `:has()` que colgaban de toda la página (`con-tutorial`, `con-pregunta`), y `ui/mandoSolo.js`: el mando que se mueve sin la mano pasa a la capa que ya usaba con ella (`utils/capaDeMando.js`) y vuelve a los 3 s de quedarse quieto; 16 a la vez como mucho, y solo de cerca.

**Sin comprobar:** lo de la tabla se midió poniendo lo mismo desde fuera en la página publicada, no con la rama; faltan la rama en la tableta, de lejos y sin pieza, y las capturas de antes y después. Ahí hay algo que mirar: en su capa el mando se pinta el último, y su destello puede caer sobre el mando de al lado, que antes lo tapaba.

**Retirado el mismo día lo de poner el mando en su capa** (`ui/mandoSolo.js`, en la historia). En la tableta, en la web publicada, subía de 14 a 47-49 imágenes dibujadas por segundo y bajaba la tarjeta de 892 a 507 ms/s, pero
dejaba paneles enteros negros o a medio pintar durante un fotograma. Grabando la pantalla, 18 s, dos veces de cada: con la capa, 2 y 1 fotogramas con trozos negros; sin ella, ninguno. El porqué, sin comprobar: lo que va
por encima del mando en el panel puede acabar en capas suyas, y no caber en la memoria de la tarjeta. **Las imágenes por segundo no bastan para dar por bueno un arreglo así: hay que grabar la pantalla y buscar lo negro.** Se queda lo de `:has()`.

### Los mandos que giran, aparte (IMG2, 1-ene-2027; publicado con IMG5)

**Solo, no llega, y por eso se paró. Junto con los faders del panel 7 (IMG4, el apartado siguiente), sí: las cifras, en IMG5.**

`ui/mandosQueGiran.js`. El reparto de un mando redondo:

- **Gira** la falda con su escala (en los de diez vueltas, el rotor). **No giran** el capuchón con su luz, el aro y la cifra, que van encima, ni el sector negro del panel 3, que se queda en la foto.
- **214 mandos** en los paneles 1 a 4, con **44 dibujos** distintos contando las cifras de 0 a 10. Una lámina de 2000×444: 3,6 MB sin comprimir, sin contar sus reducciones. Dos piezas por mando, y solo mientras gira.
- El primer cambio rehace la foto, como siempre; al segundo seguido, esa foto sale sin el mando y se pinta encima. Al parar (1,5 s), una foto con él. Un patch sigue costando una.
- **Fuera:** el panel 7 (perillas y faders), porque su foto es también la piel del relieve, y los lienzos sin WebGL.

**Por qué no se veía igual** (IMG2b; mirado a 0 grados, donde no hay giro):

- **El color.** Los mandos del osciloscopio salían con un capuchón verde que no tienen: su copia se dibujaba fuera de la página y perdía las reglas que dependen de sus antecesores (`.gould-knob`). Arreglado, con test: la copia va dentro de unos como los suyos.
- **La reducción.** La foto se reduce unas cuatro veces ya compuesta; la lámina se reducía por su cuenta, en otra rejilla y capa a capa. Ahora cada mando se compone en la tarjeta sobre su trozo de chapa, al tamaño de la foto y en su rejilla, y se reduce después (`pintorMueble.componer`). Con test.
- **La fracción de px**, a medias. Casi ningún mando empieza en un px entero del panel. Se ha llevado esa fracción a la lámina, y **en unos mandos no casa**: a 0 grados quedan tres de la muestra con 40, 50 y 71 de peor píxel, corridos de 0,1 a 0,2 píxeles de pantalla; los demás, 8 o menos.

**Todavía no se ve igual** (`mandos_que_giran.mjs`, 1480×924, densidad 2; de 0 a 255, media / peor píxel, el máximo de cinco ángulos). La regla: 0,05 / 3, lo que hay entre dos fotos del mismo mando.

| Mando | Antes | Ahora |
|---|---|---|
| Panel 1, 65 px | 1,83 / 59 | 2,19 / 46 |
| Panel 2, osciloscopio, 19, 29 y 39 px | 3,01 a 5,37 / 102 | 0,69 a 0,74 / 18 |
| Panel 2, 36 px | 1,97 / 58 | 2,64 / 57 |
| Panel 2, 65 px (los dos) | 1,60 y 1,65 / 43 | 1,28 y 1,36 / 28 |
| Panel 3, osciladores, 45 px | 1,74 / 41 | 2,69 / 58 |
| Panel 3, diez vueltas, 45 px | 3,23 / 67 | 3,69 / 71 |
| Panel 3, fila de abajo, 65 px | 1,51 y 1,78 / 43 | 1,36 y 1,22 / 35 |
| Panel 4, diez vueltas, 60 px | 3,51 / 71 | 2,41 / 69 |
| Panel 4, 65 px | 1,85 / 38 | 2,18 / 39 |

**¿Redondea el navegador a px entero? Sí, pieza a pieza** (IMG5b, 2-ene-2027; `mandos_redondeo.mjs`, corriendo un mando de octavo en octavo de px). Aquí no se ha arreglado nada todavía: la tabla de arriba sigue valiendo.

- **La falda y el rotor**, a 0 y a 37 grados: ni un píxel cambia hasta que el sitio pasa de medio px, y entonces saltan 1 px entero. Medido en los dos de diez vueltas (paneles 3 y 4), en un oscilador y en uno del osciloscopio. **Para lo que gira sobra la fracción.**
- **El capuchón** redondea por su cuenta, porque empieza a un cuarto del mando: salta en otros puntos que la falda. Lo que no gira sí depende de la fracción, pero solo de a qué lado caen esos saltos.
- **Lo que no gira en los de diez vueltas** cambia muy poco (0,03 a 0,24 de media) antes del salto. Seguramente es la cifra, que es texto; no se ha mirado aparte.

**Dónde cae cada mando** (`mandos_en_su_px.mjs`: las piezas en px entero sobre la chapa, sin tarjeta, en las cuatro casillas posibles, contra la foto). En 200 de los 214 gana la casilla que sale de redondear su sitio. Los otros 14 son del panel 3 y están a medio px justo en vertical: caen arriba y no abajo, así que su sitio de verdad debe de ser algo menos de lo que dice `getBoundingClientRect`. En los doce de diez vueltas del panel 3, con la fracción en la lámina como ahora, sale peor que en su casilla: 12,1 a 14,6 de media contra 8,2 a 11,8. Apunta a la causa de su 71, sin probarlo. En los seis del panel 4, no: de media quedan casi igual (uno, peor), y el peor píxel es menor con la fracción en cuatro (37 a 39 contra 131 a 230). Así que **quitarla de lo que no gira puede estropear esos**: primero, solo de lo que gira.

**De los dos guiones, vale `mandos_que_giran.mjs`** (IMG5c, 2-ene-2027). El otro, `mandos_en_su_px.mjs`, compone las piezas un 18 % más claras que la foto: el capuchón del panel 1, 82·125·158 contra 69·106·134. En la pantalla de verdad, aparte y en la foto, es el mismo: 70·105·134. De ahí salen, al menos en parte, sus 4 a 9 de media en todos. Por qué sale claro no se ha encontrado; sirve para comparar casillas, no para la regla. El control, una foto contra otra del mismo mando, da 0 exacto.

**Los seis peores, mirados** (`mandos_lamina.py`, el peor de cinco ángulos; nada arreglado todavía). Puestos al lado, a tamaño real no se distinguen. A 4 aumentos lo que cambia es el borde de la falda o del rotor, corrido menos de un píxel. El brillo medio casa (como mucho 1,2 de diferencia, en los de diez vueltas).

| Mando | Media | Qué se ve a 4 aumentos |
|---|---|---|
| Panel 3, diez vueltas, 45 px | 3,58 | el rotor, corrido; su borde derecho |
| Panel 4, diez vueltas, 60 px | 2,53 | el rotor; su borde derecho |
| Panel 3, osciladores, 45 px | 2,69 | el borde de la falda, todo alrededor |
| Panel 2, 36 px | 2,64 | el borde de la falda, todo alrededor |
| Panel 1, 65 px | 2,14 | el borde de la falda, y algo del capuchón por abajo |
| Panel 2, osciloscopio, 39 px | 0,67 | casi nada |

**Por aclarar: el cambio en el tiempo.** Al lado no es lo mismo que uno detrás de otro, en el mismo sitio. `mandos_que_giran.mjs` mira ahora también cada fotograma del lienzo al volver a la foto, y da 70 a 171 de media en los trece, lo que sería un mando que desaparece un instante. **No se sabe si es un parpadeo de verdad o que el guion lee el lienzo a medio borrar**: faltan por guardar y mirar esos dos fotogramas.

**Lo que ha empeorado:** con la fracción, los dibujos pasan de 44 a 316 y la lámina a 2048×2960, 24 MB sin comprimir. Si el navegador redondea a px entero, sobra esa fracción y se vuelve a 44. **Sin hacer:** otros tamaños y densidades, el paso de girar a la foto, y lo que ahorra (`CAPAS=girar`).

**Por qué no ahorra ninguna foto** (IMG2c, 2-ene-2027). Con los mandos aparte las fotos siguen siendo las mismas: el giro ya no las pide, pero **cada vez que un mando gira cambian también dos cosas que no se ven**, y esas sí. Son `aria-valuenow`, en el propio mando, y el texto de `.knob-value`, que en los paneles 2, 3 y 7 está con `display: none`. `esGirar` solo reconoce el giro y la cifra de los de diez vueltas; lo demás lo da por un cambio del dibujo.

El cambio sí actúa: hay 40 mandos sueltos a la vez (mediana; hasta 67).

Quién pide cada foto, en la tocata de 131 a 137 s, sin escena, en Chromium. **Solo dos pasadas, 12 s y unas 31 fotos: vale para el orden, no para los decimales.** Con los mandos aparte, 2,6 y 2,5 fotos por segundo; como antes, 3,0 y 3,0. Aquí se cuentan también las enteras, que `imagen.mjs` no cuenta: las suyas son solo los trozos.

| Panel | Fotos por segundo | Parte | Cuánto tarda cada una (ms, con esperas) | Por qué |
|---|---|---|---|---|
| 3, entera | 0,75 | 29 % | 623 | lo que no se ve: unos 245 cambios de `aria-valuenow` y otros tantos del texto escondido, por segundo. Algunas llevan además mandos que empiezan o paran |
| 1, por trozos y entera | 0,75 | 29 % | 580 y 541 | 0,33 solo por mandos que paran; 0,17 solo por `aria-valuenow`; el resto, las dos cosas a la vez |
| 7, entera | 0,66 | 26 % | 461 | faders y panoramas, que se mueven sin parar. Está fuera a propósito |
| 4, por trozos | 0,33 | 13 % | 361 | solo mandos que paran. En ese trozo de la pieza no se mueve ninguno: parece cosa de la medida, que los coloca todos al empezar |
| 6, entera | 0,08 | 3 % | 538 | un pin (su clase) |

En el panel 7, y en una del 3, casi todas salen sin causa apuntada: lo que las pidió volvió a cambiar mientras se hacían. Se han atribuido por lo que se mueve en ese panel.

**Lo que bajarían, echando la cuenta; nada de esto está probado:**

- **Callando lo que no se ve**: se irían las del 3 y parte de las del 1. Quedarían entre 1,3 y 1,7 de las 2,5.
- **Y sin las del panel 7**: entre 0,7 y 1. Haría falta que sus faders y perillas se movieran sin foto, y esa foto es también la piel del relieve: no son pocas líneas.
- **Ojo**: la página está llena (990 ms de cada segundo), y el panel 7 pide foto siempre. Con sitio libre podría hacer hasta unas dos por segundo, y comerse lo ahorrado. Por eso callar solo lo que no se ve puede no llegar a la regla: la mitad de fotos y 200 ms menos de código por segundo.

**El arreglo, hecho** (IMG2d, 2-ene-2027): `esSinVerse`, en `ui/instantaneasPaneles.js`. Ya no piden foto los `aria-value*`, que se siguen escribiendo igual, ni el número de un mando si está escondido; donde se ve, sí. Su test gira un mando de verdad, y fallaba antes.

**Solo, no llega a la regla, y aquí IMG2 se paró.** Seis vueltas alternadas (dos tandas de tres), la tocata de 131 a 137 s, sin escena, en Chromium; medianas, y de la menor a la mayor:

| | Fotos por segundo | Código, ms por segundo | Contra «sin girar» |
|---|---|---|---|
| Entera (mandos aparte y el arreglo) | 3,2 (3,0-3,6) | 776 (762-788) | fotos ×1,06; código, 10 menos |
| Sin girar (los mandos, en la foto) | 3,0 (1,9-3,0) | 786 (754-794) | |
| Sin siete (entera, y el panel 7 callado) | 2,9 (2,4-3,0) | 421 (406-627) | fotos ×0,95; código, 365 menos |

La regla pedía la mitad de fotos **y** 200 ms menos de código. La sexta vuelta salió revuelta (también sin nada puesto); sin ella, el veredicto es el mismo.

- **El arreglo hace lo suyo, y no se nota.** Ni `aria-value*` ni el número escondido piden ya ninguna foto. Pero la entera pasa de 2,5-2,6 a 3,2 fotos por segundo, y de 801-805 a 776 ms de código. Ojo: lo de antes son dos pasadas de otra tanda, no vueltas alternadas con estas.
- **El sitio libre lo ocupan otras**, como se temía: el panel 7 pasa de 0,66 a 1,33 por segundo. Las demás son casi todas de mandos que paran, trozos de un 2 a un 5 % del panel.
- **Lo que pesa es el panel 7**: callarlo quita unos 355 ms de código por segundo y sube de unos 41 a unos 56 fotogramas, **con los mandos ya aparte**: sin ellos, callarlo no ahorra nada (IMG4). Es otro trabajo, porque su foto es también la piel del relieve: lo hizo IMG4, y juntos sí llegan.

### Los faders y los panoramas del panel 7, sin su foto (IMG4, 2-ene-2027; publicado con IMG5)

**Solo, no llega. Junto con los mandos que giran de IMG2 (el apartado anterior), sí.** Las cifras, al final, y las de los dos ya en la misma rama, en IMG5.

**Qué cuesta la foto entera del 7** (página quieta, 1480×924, densidad 2, Chromium sin tarjeta; mediana de ocho; el lado, 1520 px):

| Paso | ms |
|---|---|
| Copiar el panel (681 nodos) | 1,7 |
| Pasarlo a texto | 0,9 |
| Dibujarlo, a franjas | 194 |
| Lo demás hasta acabarla (estilos, leer la imagen, esperas) | unos 50 |
| **La foto** | **247** |
| Subirla a la tarjeta, con sus reducciones (aparte) | 10 |
| El relieve (leer los mandos y rehacer sus triángulos) | 0,9 |

**Qué se mueve en la tocata, de 131 a 137 s:** solo faders (unos 120 cambios por segundo, todos en su número, que está escondido) y perillas (unos 90, su giro). Nada más.

**Por qué no va por trozos:** harían falta 11 o 12 a la vez (de 8 a 14) y el tope son 6. Por tamaño cabrían: el 17 % del panel, y el tope es el 30 %.

**Los dos caminos:**

- *Un trozo por fader*: 14 ms cada uno, más unos 10 de subirlo, que rehace las reducciones de toda la textura. Con 11, unos 260 ms: lo mismo que la foto entera. (Echando la cuenta; no está probado.)
- *Las piezas aparte* (el elegido): el relieve ya tiene la forma de cada fader y de cada perilla. Se corre la del fader y se gira el dibujo de la tapa de la perilla, y solo se suben esos números. El asa no sale en la foto: va en su textura, con su sombra. Y se mueven en cada fotograma, no cada 400 ms.

**Las cifras** (seis vueltas alternadas en cada tanda, la misma tocata, sin escena; medianas, y de la menor a la mayor). La regla: 200 ms menos de código por segundo **y** 10 fotogramas/s más.

| | Código, ms por segundo | Fotogramas/s | Fotos del 7 por segundo | Contra main |
|---|---|---|---|---|
| **Tanda 1:** main | 791 (782-804) | 38,7 (34-41) | 0,78 | |
| El prototipo | 796 (777-813) | 35,5 (32-38) | 0,17 | 5 más; 3,2 menos: **no llega** |
| El panel 7 callado (el techo) | 787 (776-795) | 35,7 (34-37) | 0 | 4 menos; 3,0 menos |
| **Tanda 2:** como main | 790 (767-794) | 39,5 (37-41) | 0,94 | |
| Solo IMG2 | 768 (751-796) | 38,8 (26-42) | 1,33 | 22 menos; 0,7 menos: no llega |
| **IMG2 y el prototipo** | **456** (442-462) | **55,8** (55-57) | 0,17 | **333 menos; 16,3 más: llega** |

- **Por qué no llega solo:** el techo de «sin siete» (421 ms, en IMG2) se midió con los mandos que giran ya aparte. Sobre main, ni callando el 7 entero se ahorra: el sitio lo ocupan las fotos del 3 (de 0,8 a 1,3 por segundo) y las del 1. Con los dos, las del 1 y del 3 siguen siendo otras tantas, pero acaban antes (133 y 152 ms, contra 347 y 635).
- «Como main», en la tanda 2, lleva también el arreglo de lo que no se ve (`esSinVerse`); da lo mismo que main.
- La del 7 que queda (0,17) es una por pasada. No se ha mirado quién la pide.

**¿Se ve igual?** Con los ocho faders y las veinte perillas movidos, contra la foto del mismo estado, el panel se diferencia en 0,09 de media y 67 en el peor píxel (de 0 a 255). **Aún no cumple** la regla de IMG2 (0,05 / 3), que se medía mando a mando. A simple vista no se nota. Una sola postura y un solo tamaño.

**Lo que falta:**

- Ese peor píxel: de dónde sale, mando a mando. La tapa de la perilla se gira con su luz dibujada, y el asa se reduce aparte.
- **La vista plana**: no hay relieve y todo va como antes, pero al pasar a ella la foto hecha inclinada no lleva asas hasta que algo la pida. Hay que pedirla al cambiar.
- La perilla del reloj, las teclas, los interruptores y los joysticks siguen con su foto.
- Lo que queda de IMG2, que también tiene que verse igual. Las dos chocaban solo en `leer` y en `aparte`, en `ui/vistaHibrida.js`; ya están juntas (IMG5).
- Con el mueble pintándose y con tarjeta, sin medir.

### Los dos, en la misma rama (IMG5, 2-ene-2027; publicado)

**La medida entera, con todo puesto** (`61587990` contra `a561fd16`, vueltas alternadas, mediana y de la menor a la mayor). Es la que vale; lo de abajo es el camino:

| | main | la rama |
|---|---|---|
| un mando, del cambio a verse | 152 ms (150-183) | **69** (68-98) |
| trece a la vez | 347 ms (152-838) | **80** (70-100) |
| la tocata, código por segundo | 798 ms (789-806) | **371** (350-390) |
| la tocata, fotogramas/s | 40 (39-42) | **60** (59-60) |
| parpadeo, fotogramas raros | | 0 |

El tope puesto para los trece era 80 ms y no se cumple en todas las vueltas: Carlos lo da por bueno así (2-ene-2027).

Los mandos que giran (IMG2) y los faders y perillas del panel 7 (IMG4), juntos. Cada uno solo no ahorra: el sitio que deja lo ocupan las fotos del otro.

- **Al quedar plano se pide la foto con las asas** de los faders, que inclinado las pone el relieve. Mientras llega, el relieve sigue dibujándose, sin sobresalir: no hay un rato sin faders. Con test, y visto en WebGL de verdad, de lejos.
- **Nada de trozos del 7 mientras su foto y la vista no casen** (una con asas y la otra sin ellas): va la entera. Un trozo sin asas en una foto que las tiene dejaría pintadas las de los otros faders, y al moverse se verían dobles (visto en el código, no en pantalla).
- **Cómo se mide:** la rama contra el commit de main del que sale, cada una cargada entera, sin conmutar nada; la tocata de 131 a 137 s, sin escena, seis pasadas de cada una en tres tandas alternadas. La regla: 200 ms menos de código por segundo **y** 10 fotogramas/s más. **Llega:**

| Mediana (de la menor a la mayor) | Código, ms por segundo | Página, ms por segundo | Fotogramas/s |
|---|---|---|---|
| main | 799 (797-803) | 987 (984-991) | 40,3 (39-41) |
| **La rama** | **472** (454-476) | 615 (600-650) | **54,4** (53-56) |
| | 327 menos | 372 menos | 14,1 más |

- **El peor píxel de IMG4 (67) está en el borde del asa de los faders**, arriba y a los lados. Fuera de los faders, la diferencia es cero exacto, también en las perillas, y aquella vez se hizo una foto nueva al moverlas: **la comparación de las perillas no vale**. Repetida aquí, tampoco: volvió a haber una foto al girarlas o justo antes, y no se sabe quién la pide.

**¿Parpadea un mando al empezar a girar, o al parar y volver a la foto? No** (IMG5d, 2-ene-2027; `parpadeo.mjs`, los trece de los paneles 1 a 4, a la vez, tres vueltas, 1480×924, densidad 2, Chromium sin tarjeta).

- Cada fotograma se compara con los ya conocidos de ese mando (cuatro posturas, aparte y en la foto). Leído el lienzo nada más pintarse, ninguno se aparta más de 2 de 255 en el peor píxel; en la película de la pantalla (80 fotogramas, a densidad 1), tampoco. El brillo no se sale del de los conocidos. La prueba avisa: con el mando borrado, 175; un 2 % más oscuro, 4; el tope es 3.
- **El salto de 70 a 171 de `mandos_que_giran.mjs` era el lienzo vacío.** El lienzo es opaco: vaciado se lee negro, no transparente, y el guion no lo descartaba. Leído en un fotograma cualquiera, está vacío más de nueve de cada diez veces. El «salto» era el brillo medio de cada mando.
- Con los trece girando a la vez, aquí tardan en moverse 2,3 s de mediana (de 0,0 a 3,5): hasta que llega la foto sin ellos, se ve la de antes, quieta. Sin comparar con main.
- **Con el arreglo de IMG5f2, tampoco** (IMG5f3, 2-ene-2027). Una pasada de cinco vueltas dio 36 fotogramas raros, y eran de la prueba, no del dibujo: la captura de referencia
  de los mandos aparte se hizo tarde, con cinco de ellos ya en la foto, y esa postura faltaba entre las sabidas. En el lienzo no había ninguno. Recontada con la referencia
  buena, esa misma pasada da 0. `parpadeo.py` toma ahora esa referencia del lienzo, y acaba en 2 si la captura de la foto no es igual que el suyo.
  - Repetido, alternando, tres vueltas por pasada: con el arreglo (`90b84c15`), 0 y 0; sin él (`991a509d`), 0 y 0. Había otras cosas corriendo en la máquina (carga de 4 a 6).
  - Saboteado, sin los mandos de un panel una de cada once veces que se pide lo suyo, da 78.
  - La película son unos 27 fotogramas por vuelta, sin tarjeta gráfica: lo que dure menos en la pantalla no se vería ahí; el lienzo sí se lee en cada pintado.
- **Decidido: los mandos quietos, aparte y en la foto, se dan por iguales.** A tamaño real no se distinguen; los bordes corridos menos de un píxel se aceptan, y no se redondea nada.
- **Los faders y las perillas del panel 7, sin probar**: el guion (`QUE=siete`) no encuentra los faders dentro de la ventana y se para.

**¿Tardan los mandos en empezar a moverse más que antes? Uno solo, no; trece a la vez, sí: NO LLEGA a la regla** (IMG5e, 2-ene-2027; `arranque.mjs`, del cambio de
valor al primer fotograma del lienzo en que su dibujo es otro). Prueba corta, dos veces por caso y una carga por árbol, no las cinco vueltas alternadas. Mediana (menor-mayor), en ms:

| | `main` | la rama |
|---|---|---|
| uno, con el mueble dibujado solo donde se mira (`BARATO=1`) | 160 (140-181) | 162 (138-185) |
| trece a la vez, así | 364 (171-811) | **1094 (170-2586)** |
| uno, dibujándolo entero sin tarjeta | 202 (182-222) | 227 (180-274) |
| trece a la vez, entero | 663 (188-1543) | **2397 (186-4664)** |

Una vez en marcha, la rama va mejor: del primer cambio al segundo, 114 ms contra 743 con los trece (`BARATO=1`).

- **Lo que se ve**: en `main` los trozos de un panel se hacen seguidos y se enseñan juntos (183, 364, 626 y 811 ms, un panel cada vez). En la rama salen de uno en uno, a uno por
  fotograma: panel 1 a los 187, y el último del 4 a los 2586.
- **Por qué, comprobado** (IMG5f, 2-ene-2027; los trece, `BARATO=1`, 3 pasadas de una sola carga por condición, sin alternar y sin `main` al lado): con marcas de tiempo dentro, y
  quitando a mano el fotograma que piden los que giran mientras dura la tanda de trozos. Es lo que se había deducido: se meten fotogramas entre trozo y trozo.

  | hasta que se ve el último de los trece | la rama | sin ese fotograma |
  |---|---|---|
  | mediana de los trece, en cada pasada | 1021 · 943 · 867 ms | 460 · 351 · 314 ms |
  | el último | 2062 · 2004 · 1936 ms | 965 · 830 · 785 ms |
  | fotogramas metidos | 16 a 18 | 3 |
  | cargar las 13 imágenes de los trozos | 1013 a 1090 ms | 149 a 165 ms |
  | copiar, escribir y dibujar los 13 trozos | 112 a 119 ms | 93 a 119 ms |

  Lo que crece es la carga de cada imagen, que espera detrás del fotograma. Casi todo el fotograma (unos 65 ms de media) se va en que **el guion lee el lienzo**, que obliga a esperar
  al dibujo; prepararlo la página cuesta de 1 a 3 ms. Así que una parte del retraso la pone la propia medida, y fuera de ella será menor; cuánto, sin medir.
- **El arreglo, hecho y sin medir** (IMG5f2, 2-ene-2027; `avisarDeGiro`, en `ui/mandosQueGiran.js`). Mientras se hace una tanda de trozos y algún mando espera en ella su foto
  (`fuera` y no `suelto`), los que ya giran no piden fotograma si se ha pintado hace menos de 300 ms. Cada panel acabado ya pinta (`puesto`), como en `main`.
  - Lo callado lleva su propio reloj: sale a los 300 ms del último pintado, aunque no se mueva nadie más, la tanda acabe mal o se cancele. No hace falta que la tanda avise al acabar.
  - Con el dedo puesto, o la vista en marcha, no se calla nada: la tanda está parada esperando, y el mando que se toca iría a tres fotogramas por segundo.
  - Si los únicos que esperan son los que vuelven a la foto, tampoco: esos ya se ven moverse, aparte.
  - Su precio, visto al probarlo a mano (más bruto: sin tope y sin reloj): del primer cambio al segundo, 225 ms en vez de 112.
  - Fijado en `tests/ui/mandosQueGiran.test.js` y `tests/ui/vistaHibrida.test.js`. Falta ver cuánto adelanta, y qué le hace al ahorro y a la tocata.
- **La chapa de debajo, hecha de antemano** (IMG5f4, 2-ene-2027; `hacerChapas`, en `ui/mandosQueGiran.js`): los trece empiezan antes que en `main`, y desde IMG5f6 ya no parpadean.
  En un rato libre, con la página ya abierta, se hace una foto de cada panel sin ningún mando y se guarda en la tarjeta lo que hay debajo de cada uno. Al segundo cambio el mando se
  compone sobre su chapa y tapa la foto vieja: no espera a ninguna, y la que estaba pedida por él se retira. Sin su chapa, como antes (por eso sigue `avisarDeGiro`).
  - **Los trece, del cambio al primer dibujo**: 71 ms (71-72), contra 337 (160-786) de `main`. Una sola pasada de cada uno, `BARATO=1`; faltan las vueltas alternadas.
  - **Memoria en la tarjeta**: 7,80 MB (214 mandos, con un px de borde y las iguales una vez). Con 2 px de borde serían 7,98 MiB sin contar lo que se pierde al colocarlas: se pasa.
  - **Parpadeo**: 10 y 12 raros en dos pasadas, todos en el mando de diez vueltas de los osciladores (panel 3), que antes daba 0. En el lienzo, 10 de 255 el peor; en pantalla es un punto,
    abajo a la izquierda, que difiere en 5. Los otros doce, 0. Arreglado: lo siguiente.
  - **Era el canto del vecino** (IMG5f6, 2-ene-2027; `apartarChapas`). En los doce osciladores del panel 3, el mando de diez vueltas está a 0,5 px del de al lado. Su chapa, hecha sin ningún
    mando, entraba 1 px en la caja del otro y le borraba el canto (72 a 111 valores, 32 el peor). Ahora las dos chapas acaban a medio camino. Medidos los 214 mandos en cinco posturas: ninguna
    chapa borra nada de otro, y ningún dibujo asoma de la suya. Parpadeo, 0 raros en dos pasadas; memoria, los mismos 7,80 MB. Los otros 190, con la chapa de antes.
  - **Los 71 ms eran una pasada con suerte**: salen unas veces 68-77 y otras 97-99, con el arreglo (ocho pasadas, mediana 75, tres por encima de 80) y sin él (cinco, mediana 97, tres por
    encima). El tope de 80 no se cumple en todas. Por qué hay dos grupos, sin mirar.
  - Si cambia algo debajo (o no se sabe qué), esas chapas dejan de valer y se rehacen a los 4 s. El tema y el tamaño de la web no están probados aparte.
  - Sin medir: el mando sobre su chapa contra su foto (`mandos_que_giran.mjs`), lo que tarda en abrir la página, uno solo, la tocata y el ahorro.
- **La tocata, sin cifra**: de 131 a 137 s casi todos los mandos giran sin parar desde antes, y el guion solo contaba los que arrancaban después. Corregido para contar la
  entrada, y también que un giro de pasitos se compare con lo último visto; las dos correcciones, sin correr.

**El panel 7, pieza contra foto** (IMG5g, 2-ene-2027; `siete.mjs` y `siete.py`, tres faders y tres perillas, cuatro posturas, inclinado, densidad 2). **Se ve igual**; media y el peor píxel, de 255:

- **Faders** contra los de main: de 0,25 a 0,43, y 74, en el canto del asa. De una punta a otra del recorrido cambian 12: se mueven. **Perillas** contra su foto: de 0,3 a 0,7, y 69. A tamaño real no se distingue.
- **Al moverlos, ni una foto**, ni entera ni a trozos. **La que nadie sabía quién pedía la pedía la prueba**: al capturar, Playwright esconde el cursor de texto y le cambia el estilo a cada fader. Con `caret: 'initial'`, no.
- A plano: dos dibujos distintos, el de antes y el de la foto nueva; nada en medio. De vuelta, uno. Al volver las asas siguen en la foto, como en main, hasta que se mueve algo: ese primer movimiento sí pide una.
- El guion no los movía: sin la mano encima, un `input` en el fader es un toque fuera del asa, y vuelve a su sitio. Y buscaba los mandos donde los pone la página, que inclinado no es donde los dibuja el lienzo.

**Los mandos contra su foto, con las chapas** (IMG5g; `mandos_que_giran.mjs` con `DE=12`, 98 mandos a la vez, entre ellos los doce osciladores con su vecino a 0,5 px): media hasta 4,0, y 72 el peor píxel. Girar con el vecino no añade nada: solos salen los mismos 71.

## Los guiones

- `imagen.mjs` (y `imagen_pagina.mjs`): en qué se va la imagen mientras suena una demo, capa a capa; con una serie de adb, en un Android (sin probar todavía).
- `pines.mjs`: los pines que se ponen y se quitan, con el panel ampliado: qué se ve y cuánto se pinta; con `FOTOS=`, las luces paradas.
- `aplicacion.mjs`: la aplicación entera; también `sonido:ritmo`, con `LATENCIA=0.02` para el colchón. `FRENO=4` frena el hilo del sonido (pide systemd). Ocioso, un procesador baja de marcha y todo parece gastar el triple: por eso tiene un núcleo ocupado aposta.
- `demo_entera.mjs`: una demo de principio a fin: si le llegan todas las teclas, a qué hora, con cuántos huecos y si suena como en otra versión. Con `DONDE=1`, a qué segundo cae cada hueco; con `APARTE=10`, el sonido por delante de lo demás.
- `hilos.mjs`: lo que usa el de arriba para saber si el hilo del sonido calculaba o esperaba turno. `huecos_donde.mjs` y `huecos_sospechas.mjs` leen lo que deja: dónde y por qué, y con qué coincide.
- `mandos_y_tecla.mjs`: un mando y una tecla en el mismo momento de una sesión, en qué muestra le llega cada uno al sonido.
- `notas_a_su_hora.mjs`: a qué hora le llega al sonido cada tecla de una demo, con la página frenada, y en qué estaba la página.
- `huecos.mjs`: los huecos con cada colchón, y `--validar`. `freno.mjs`: el freno que usa; solo, se mide a sí mismo.
- `abriendo.mjs`: lo que tarda cada colchón al abrir un sonido; repitiéndolo en la lista, si cuesta siempre o solo la primera vez.
- `sueltos.mjs`: con el sonido ya puesto, los colchones que llegan tarde y de quién es la culpa; también en una página sin el Synthi. `quieta.js`: la página, sin pintar.
- **`DESPEJA=1`**, en `sueltos.mjs` y `abriendo.mjs`: echa a los hilos que pintan del núcleo del sonido. Ponerlo siempre que se frene, con `FRENO=5.5`. `huecos.mjs` y `aplicacion.mjs` no lo tienen.
- `alternadas.sh`: páginas nuevas de `abriendo.mjs`, alternando condiciones, con el cerrojo por vueltas. `mano.js`: las copias a mano, sin girar la llave.
- `parpadeo.mjs` y `parpadeo.py`: si un mando parpadea al salir de la foto o al volver. `QUE=siete`, para el panel 7, no funciona todavía.
- `traza.mjs`: en qué se va, función a función.
- `worklets.mjs`: cada worklet, en Node. Con `--comparar <carpeta>`, contra otra versión.
- `chasquidos.mjs`: los escalones.
- `despertar.mjs`: lo que duerme y vuelve. `NAVEGADOR=webkit` para el otro navegador.
- `despertar_mandos.mjs`: si se oye bajar un mando movido con su módulo dormido, módulo a módulo.
- `aplicacion.mjs` con `GRAFO=origen`: además, qué línea del Synthi crea cada nodo que el navegador recorre.
- `corren.mjs`: abre un sonido muchas veces y dice qué módulos corren y si sale entero por los altavoces.
- `dentro.mjs`: lo que tarda cada `process()`, dentro y solo; con `QUITA=` y `BLOQUE=`.
- `lazos.mjs`: qué sonidos, tutoriales y demos llevan un lazo. `bloques.mjs`: graba un montaje con 128, 256 o 512; `bloques.py`: sus números.
- `trazo.mjs`: si el trazo del osciloscopio se mueve, con cada clase de señal. Como antes de F1d, en Chromium y WebKit.
- `quitando.mjs`: un sonido, y lo que baja el gasto al quitar cada cosa. `entrar.mjs`: lo que cuesta entrar en un worklet, sin el Synthi.
- `ganancias.mjs`: cada nodo despierto que no es un worklet, de qué línea sale, lo que vale y lo que lleva. `ganancias_tope.mjs`: lo que bajaría sin cada montón; busca los sumadores por su línea de `core/engine.js`, así que si ese fichero cambia hay que repasarla. `cables.js`: los cables apuntados, que usan ellos y `quitando.mjs`.
- `reparto.mjs`: si chasquea un reparto al subir de cero y al volver, y si lo de detrás sigue en marcha. En los tres navegadores. Lo que gastan las 16 salidas: `design/multicanal/aplicacion/gasto.mjs`.
- `llave.mjs`: girar la llave, de una en una y dos veces seguidas, con varias maneras de pedir la rampa.
- `voltaje.mjs`: en cuánto manda una tensión que llega de golpe por la matriz, entrada a entrada, en Node. `voltaje_navegador.mjs`: la frecuencia, el corte, el nivel y HI/LO en los tres navegadores; con `VIVO=1`, HI/LO 300 veces con el sonido andando y el interruptor de un canal.
- `palanca.mjs`: arrastrar la palanca del joystick, con varias maneras de llevar su tensión.
- `montajes.mjs`: los montajes.
- `eco_altura.mjs [worklet]`: lo que se desvía la altura dentro del eco al mover su retardo, con cada suavizado, en Node.
- `suavizado.mjs`: hoy contra otras maneras de suavizar un mando, en Node; las formas y los gestos, en `suavizado.js`; para oírlas, `suavizado_audio.mjs <carpeta>`. `gestos.mjs`: con qué cadencia llega un arrastre.
- `al_cargar.mjs`: lo que tardan los mandos en llegar a su sitio al cargar un patch; con `EJEMPLOS=1`, cuántos valores se deslizan y si acaban donde antes.
- `vivo.mjs`: si el visor, los pilotos y las luces siguen moviéndose con un sonido puesto; también en el escritorio.
- `latencia_caida.mjs`: la misma prueba, tirando el sonido a media tanda; segundo a segundo, el reloj y los huecos.
- `latencia.mjs`: la prueba de la latencia, varias veces seguidas; `FRENO` y `DESPEJA`, como en `abriendo.mjs`; `WEB=`, otra versión; con `ESTORBOS=2`, el navegador en un núcleo con dos estorbos, y con `SONANDO=ritmo`, los huecos que le hace al Synthi.
- `../../capacitor/pruebas/sonidos.mjs`: los sonidos de ejemplo y las demos en un móvil de verdad; acaba mal si hay un hueco. Servir cada versión en un puerto distinto: el service worker guarda la anterior. Con `TRAZA=`, una traza para `traza.mjs`.

**Los cuatro casos, averiguados (F1i6c, 29-dic-2026). Arreglados dos. Publicado con un caso que no llega al tope: el ancho del pulso en Firefox.**

- **Del mando, el pan y el banco.** El pan acababa en silencio con una constante de tiempo, que no llega nunca: ahora queda clavado en su valor al acabar el fundido (`clavar`). Las bandas del banco salían según se aplicaba el patch, con el sonido
  andando: hasta 34 ms de la primera a la última. Ahora `alMomento` guarda las órdenes y las da juntas al acabar (`aLaVez`).
- **De la medida, el anillo y reiniciar el oscilador.** El mando llega en 5 ms; lo que seguía era la cola de los condensadores de acoplo, que el nivel a secas cuenta: en el anillo, el 26 % de lo que sonaba a los 20 ms y el 17 % a los 100.
- **La vara se cambió después de ver los resultados de arriba**, por eso, y antes de medir estos: el mando, a 0,5 dB del final (si acaba en silencio, bajo el suelo que ya tenía el guion) en 10 ms; y el sonido sin su continua, en 15. La misma para lo publicado.

| Deshacer, la peor de seis, Chromium / Firefox / WebKit | Mando, ms | Sin continua, ms | Vara vieja, ms | Publicado: mando; sin continua | Escalón, % (quieta) |
|---|---|---|---|---|---|
| Pan de la salida | 8,7 / 8,0 / 8,7 | 9,3 / 8,3 / 9,3 | 10 / 10 / 10 | 134-136; 126 | 1,0 (1,0) |
| Banco, todo de 7 a 4 | 4,9 | 5,3 | 10 / 10 / 10 | 61-76; 62-73 | 0,7 / 12,3 / 0,6 (0,6) |
| Nivel del anillo | 4,8 | 5,6 / 6,6 / 6,6 | 130 / 130 / 125 | 60; 61-64 | 0,8 (0,8) |
| Reiniciar el oscilador 1 | 5,0 | 5,4 | 256 / 226 / 246 | 50; 45-48 | 4,8 / 3,6 / 3,9 (3,6) |

- **El guion entero otra vez**, por ser código compartido: todo lo demás cumple, salvo el escalón del ancho del pulso al deshacer (quieta, 4,6; tope, 7,6). Chromium, 7,7 y, repetido, 5,1. **Firefox, 8,0 y, repetido, 7,9: no cumple.** Lo publicado da allí 8,1 y
  en Chromium 8,2, y la tanda anterior de la rama, 6,4 y 7,5. Con otro trabajo ocupando la máquina (carga, 10-13).
- **Se publica así, sabiéndolo**: ese caso no cumple el tope de 7,6, pero no es peor que lo que había, y lo demás mejora. Idea para arreglarlo, sin probar: al deshacer, el ancho va por `setParamSmooth` con `FUNDIDO_TAU_S` (en `moverOscilador`); probar otro fundido.
- **Sigue suave, y no se cambia mientras no lo decida Carlos**: el ratón, el dedo, la rueda, las teclas, el MIDI, la mano de otro en la sala, el OSC siempre, el mando que un tutorial gira solo en pantalla, los gestos de una sesión grabada, y en una sala los demás aparatos cuando uno deshace.
- **El chasquido del banco en Firefox** sale también en lo publicado (6,4 y 9,4) y a mano en la rama (5,0): apunta a Firefox, sin comprobar por qué.

## Q1a: ¿duerme lo que debe? (30-dic-2026)

**¿Se nota?** No. `dormir_al_azar.mjs`, cien semillas de pines y mandos al azar sobre el Synthi entero, en Node: con el sistema encendido y apagado sale lo mismo muestra a muestra (diferencia menor de -180 dB) en los altavoces, el osciloscopio, el frecuencímetro y los envíos; en 37 de las cien
había señal, y en las otras 63 no salía nada con ninguno de los dos. Otras 25 partidas, poniendo y quitando pines y encendiendo y apagando el sistema con el sonido en marcha: las ocho salidas, al mismo nivel al acabar. Todos los pines de las dos matrices, uno a uno, despiertan a los dos módulos que
unen. Fijado, con seis semillas, en `tests/worklets/dormirAlAzar.test.js`. No entran ahí: las teclas pulsadas, el audio de los navegadores ni Firefox.

**Un fallo, arreglado**: con la página escondida o minimizada, el pin que llegaba de la sala o por OSC no despertaba a nadie hasta volver a ella. Visto en Chromium: tres segundos después del pin, el canal seguía dormido; ahora no.

**Lo que está despierto para nada** (`sobran.mjs`): en los 14 sonidos de ejemplo, **cero módulos y cero ondas**. En dos montajes a medio hacer, sí. Que el navegador entra en esa cadena está contado en Chromium (`entran.mjs`): una vez por bloque en cada módulo, aunque no vaya a ninguna salida.

| Puntos de un núcleo | Cadena que no llega a nada | Ondas que nadie usa |
|---|---|---|
| 14 sonidos de ejemplo | 0 | 0 |
| Una voz sin salida: 4 osciladores, filtro y reverberación | **4,7** | 0,3 |
| El montaje normal, y al lado otra rama sin acabar | **3,3**, sin contar el banco de octavas | 0,6 (0,35 si la rama ya duerme) |

**La regla, puesta antes**: un 3 % en algún sonido de ejemplo, o un punto en un montaje a medio hacer. **La cadena cumple, por los montajes a medio hacer; las ondas, no**, y no se hacen: el oscilador ya se salta las que tienen el nivel a cero.

- **Es una estimación**: el coste de cada módulo (`minimos.mjs`, en Node, el mínimo de 400 tandas de 20 ms) sumado. La máquina estaba ocupada (carga, 8-11) y no se pudo cronometrar como pide la norma. No está medido el ahorro en un navegador, ni en un móvil, ni contado en WebKit y Firefox.
- **A decidir antes de hacerlo**: quien monta de atrás adelante y pone el pin de la salida al final oye hoy la reverberación o el eco ya llenos; dormida la cadena, empezarían vacíos, y los osciladores desde la fase en que se durmieron. Un momento, pero suena distinto.

### Al poner un pin, en Firefox (Q10, 30-dic-2026)

**Un aviso por el puerto y un valor de `AudioParam` puestos en la misma tarea no llegan a la vez**: en Firefox el aviso va de 12 a 20 ms por delante, 40 de 40; en Chromium, 0 ms las 40 (`orden_de_llegada.mjs`; en WebKit
la página se cayó). El módulo despertaba y sonaba ese rato con los valores de antes de dormirse. Los osciladores, que se bajaban a cero al dormir, entraban desde el silencio y subían en los 50 ms de su suavizado: era lo que se
medía en los filtros, el anillo, la reverberación, el eco y las octavas, que en la prueba suenan con uno.

Ahora lo que se mueve con el módulo dormido se le pone ya, de golpe, y los osciladores dejan sus niveles puestos: el worklet calla solo. Lo que más se aparta, en dB, de 3 a 15 ms tras el pin (`despertar_mandos.mjs`, la peor de cuatro):

| | Firefox, antes | Firefox, ahora | Chromium, ahora | WebKit, antes / ahora |
|---|---|---|---|---|
| Ruido, nivel | 25,7 | -1,0 | -0,7 | 1,3 / -1,1 |
| Paso bajo, corte / nivel | -15,6 / -14,9 | 1,4 / -0,1 | 1,2 / 0 | 2,3 / 0 y 1,3 / 0 |
| Anillo | -24,9 | 2,7 | 2,6 | 2,5 / 2,6 |
| Reverberación / eco | -14,9 / -15 | 0 / -0,1 | 0 / 0 | 0 / 0 y -0,1 / 0 |
| Octavas | -13,4 | -0,1 | -1,9 | **-67 / -60** |
| Ruido, color | -4,5 | -6 | -5,7 | -4,6 / -5,5 |

- **El color del ruido** se aparta en los tres, antes y ahora. Puede ser el control de ganancia del circuito, que se durmió con otro color y tarda en soltarse; sin comprobar.
- **Las octavas en WebKit** seguían casi mudas 40 ms: era el aviso, que esperaba a la pantalla (abajo, Q10c).
- **Sin probar**: el mando y el pin a la vez (deshacer, cargar un patch), donde en Firefox los valores siguen llegando después; los módulos que no están en la tabla (voltaje al azar, seguidor, retardo de tensión, teclados); la entrada
  de micrófono en Firefox, que ahí no dio señal; y una tarjeta de verdad.

### El módulo esperaba a la pantalla (Q10c, 30-dic-2026)

**Las octavas mudas en WebKit no eran de las octavas ni de WebKit.** El aviso de despertar iba con el fotograma siguiente (`core/dormancyManager.js`), en todos los módulos y navegadores; con la pantalla cargada, decenas de ms. Solo se
veía en las octavas porque, unidas y sin despertar, dejan pasar un resto a -36 a -60 dB, y `despertar_mandos.mjs` empieza a contar en la primera muestra que no es cero: los demás callan del todo y salían bien. Por eso sus cifras de las octavas
bailan (al repetir, -3,6 dB en WebKit y -19,6 en Chromium).

Ahora despierta al acabar la tarea en curso, que agrupa igual los pines; dormir sigue esperando al fotograma. Desde el pin, en ms, la mediana de ocho y entre qué valores (`despertar_aviso.mjs`; ese reloj no distingue por debajo de unos 15):

| El sonido | WebKit, antes | WebKit, ahora | Chromium, antes / ahora | Firefox, antes / ahora |
|---|---|---|---|---|
| Octavas | 12 (1 a 126) | 2 (-1 a 8) y 3 (-1 a 21) | 0 (-3 a 9) / -1 (-3 a 0) | 36 (16 a 57) / 18 (14 a 35) |
| Paso bajo | 15 (8 a 38) | 3 (1 a 7) y 4 (1 a 11) | 9 (-3 a 10) / -1 (-3 a 9) | 18 (15 a 35) / 18 (15 a 35) |
| Ruido | 13 (1 a 21) | 3 (1 a 7) y 3 (1 a 9) | 9 (-2 a 22) / -2 (-2 a 10) | 18 (15 a 35) / 18 (15 a 35) |
| El aviso, en los tres | 9 a 14 (1 a 37) | 1 (0 a 3) | 7 a 10 (1 a 17) / 1 (1 a 2) | 9 a 12 (1 a 37) / 1 a 2 (1 a 8) |

- **La regla, puesta antes** (Chromium más 10 ms): se cumple en la mediana, 4 ms; no en la peor de las octavas, 21 ms contra 0.
- **Queda sin explicar**: en WebKit, despertándolas en el acto, las octavas tardaron alguna vez 44 y hasta 105 ms (con la versión de antes, el paso bajo 41). Puede ser la máquina, que estaba ocupada; sin comprobar.
- **Sin probar**: un aparato de Apple de verdad, un móvil, y los demás módulos uno a uno.
