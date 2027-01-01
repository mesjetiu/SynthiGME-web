# El motor de sonido en C++

El plan, del 30-dic-2026, con el sí de Carlos: módulo a módulo, sin tocar la web publicada y con una parada a mitad de camino. Por qué merece la pena, con las medidas: `APLICACION-NATIVA.md` y `design/motor-wasm/LEEME.md`. El estado de cada trozo, en la tabla de abajo; aquí manda este documento.

## Lo que se quiere

- **Un solo motor**, el mismo código para la aplicación de escritorio y, compilado a WebAssembly, para la web; después, Android.
- **Suena como el Synthi, no como la web.** Decidido por Carlos el 1-ene-2027: la web de hoy está en desarrollo y no es el modelo; lo son los planos, los manuales y el oído. Se parte de sus cuentas porque ya están repasadas contra los planos, pero si algo se puede hacer mejor, se hace, se apunta y lo oye él.
- **La web publicada no cambia** hasta que el motor nuevo esté entero y probado en Chromium, Firefox y WebKit. Seguirá sin pedir permisos ni instalar nada.
- El SIMD, al final (`APLICACION-NATIVA.md`).

## Por dónde se corta

Lo de hoy son dos cosas: los **worklets**, que hacen las cuentas de cada módulo, y el **grafo** que los une con piezas del navegador. Contadas las que usa el Synthi (leído en `src/`, 30-dic-2026), son muy pocas: `GainNode`, `WaveShaperNode`, `ConstantSourceNode`, `BiquadFilterNode`, `DelayNode` (solo en los lazos), repartir y juntar canales, y las citas de los parámetros `setValueAtTime` y `setTargetAtTime`. Aparte, lo que entra y sale del navegador: el micrófono (`MediaStreamSourceNode`), grabar, y el medidor de la regleta (`AnalyserNode`).

Así que no se reescribe `engine.js`, ni `panelRouting.js`, ni `modules/`: **se les da otro contexto de audio**.

    engine.js, panelRouting.js, modules/  (los de hoy, sin tocar)
        │  crear, conectar, soltar, poner un parámetro, mandar un mensaje
        ▼
    contexto de mentira (JS)  ──órdenes──▶  grafo en C++, con los módulos dentro
        ▲                                        │
        └──────── avisos: luces, agujas, osciloscopio, la hora ◀──┘

- **El contexto de mentira** tiene las mismas funciones que el del navegador, y en vez de sonar manda órdenes: por la tubería en el escritorio, por mensajes en la web.
- **El grafo en C++** son las piezas del navegador, y cada worklet es una pieza más, con sus mismos parámetros, opciones y mensajes.
- Lo que gana: matriz, pines, Dormancy, patches, sala, OSC y tutoriales siguen siendo los de hoy; cada módulo se compara con el suyo; y mientras falte alguno, se sabe cuál y se dice.
- **Comprobado (N1, 30-dic-2026)**: el Synthi no pide nada que rompa este corte. De más, y previsto ya en el grafo: `cancelScheduledValues`, que va delante de casi cada cita, y señal que entra en cinco parámetros de los módulos. La lista entera, en `motor/apunta/LEEME.md`; allí también lo que esa pasada no llegó a crear (seguidor, frecuencímetro, micrófonos, grabar y multicanal), que se apunta en N11, N14, N15 y N16.

### Decidido

- **El grafo calcula de 128 en 128**, sea cual sea el bloque de la tarjeta: es lo que hace el navegador, y los lazos de la matriz dependen de ello (un bloque de retraso).
- **En el hilo del sonido no se pide memoria, ni se espera a nadie, ni se escribe**: lo nuevo se prepara fuera y entra por una cola sin cerrojos. Las órdenes de un mismo gesto (abrir un patch) entran juntas, en el mismo bloque.
- **Doble precisión dentro de los módulos, y simple entre piezas**, como hacen los worklets y Chromium; sin juntar cuentas (`-ffp-contract=off`), como en `nativo/compilar.sh`. El azar, con semilla en las pruebas.
- El código, en `motor/`; `nativo/` se queda con la tarjeta y la tubería, y `design/motor-wasm/` con sus medidas. La voz suelta de `nativo/voz.h` y su opción en Ajustes siguen hasta que el grafo las sustituya.
- **Web Audio mezcla canales por su cuenta** (de mono a estéreo, y al revés): el grafo hace lo mismo donde el Synthi lo use.

## El plan de pruebas

Cambiado el 1-ene-2027, por decisión de Carlos: **no hace falta que salga idéntico a la web**. Hasta N9 el listón era ese (−120 dB por pieza, −100 por sonido entero), y es lo que dicen las filas de antes; donde una fila posterior diga «contra Chromium», vale esta tabla.

| Qué se prueba | Cómo | Tiene que dar |
|---|---|---|
| **Hace lo que tiene que hacer** | cada módulo solo, con señales conocidas: afinación, niveles, tiempos, frecuencia de corte, pendiente, recorrido de cada mando | lo que dicen los planos y los manuales, con la tolerancia escrita en el test; si no lo dicen, lo que se haya decidido, y se escribe que es decisión nuestra |
| **No se rompe** | todo a tope y a cero, mandos al azar, realimentado, durmiendo y despertando, a 44.100 y a 48.000 | ni NaN, ni infinitos, ni se dispara, ni se queda mudo |
| **No chasquea** | mover mandos, poner y quitar pines, abrir otro patch mientras suena | ningún salto que no esté en la propia señal |
| **Aguanta** | tocando de verdad, con la tarjeta, 20 minutos; y el mono que toca al azar | ni un hueco, sin pedir memoria en el hilo del sonido |
| **Gasta poco** | cada módulo, en el mismo ordenador que los de hoy | no más que el de hoy, salvo que suene mejor y se diga |
| **Suena bien** | Carlos oye los sonidos enteros | su sí |

La web sirve de **aviso, no de listón**: donde ya haya grabación, si el motor se aparta más de −60 dB se mira por qué. Puede ser un fallo nuestro o una mejora; lo que no puede ser es que nadie se entere. No se persiguen diferencias más pequeñas.

Cada trozo deja su test en `npm test` (el C++ se compila allí, como ya hace `tests/nativo/`), y se sabotea una vez para ver que avisa. **Un módulo no está hecho si solo se ha probado parado**: también con sus mandos girando, durmiendo y despertando, y con señal en todas sus entradas.

## Los trozos

Uno o dos módulos por conversación. Los que están en la misma fase y no se pisan pueden ir a la vez.

### Primera fase: hasta un sonido completo

El sonido de la parada, elegido desde ahora: **`organo`**, de los de ejemplo. Usa teclado, seis osciladores enganchados, envolvente, reverberación, canal de salida y las dos matrices, y es con el que se midió el portátil (W2c2c).

| | Qué | Listo cuando | Estado |
|---|---|---|---|
| **N1** | **Apuntar todo lo que el Synthi pide al navegador**: un contexto que apunta y deja pasar, puesto en la web de verdad con los 14 sonidos, tocando, girando, abriendo y cerrando pines. La lista completa de piezas, parámetros, mensajes de ida y de vuelta, y mezclas de canales; el formato de las órdenes; y las grabaciones de órdenes, que son la prueba de los trozos siguientes | la lista está, dice qué hay fuera de lo previsto, y repetir una grabación en Chromium da el mismo sonido que el original | **Hecho** (30-dic-2026), en `motor/apunta/`. 13 930 órdenes de la web, todas dichas por el formato; de más, `cancelScheduledValues` y señal en cinco parámetros. Repetidas en Chromium, sin la web: `dos-voces`, idéntico; `organo`, −130,0 dB (la web contra sí misma, lo mismo). Quitar o mover una nota se ve (de −16 a +4 dB). **Sin ver**: azar, lazos y las mezclas de los otros 12 sonidos |
| **N2** | **El grafo**: las piezas del navegador en C++, sin módulos; parámetros con su valor, sus citas y señal que les entra; mezcla de canales | cada pieza, contra Chromium | **Hecho** (30-dic-2026), en `motor/`: 60 casos a 48.000 y a 44.100, 119 de 120 idénticos a Chromium y el otro a −139 dB; en WebAssembly, lo mismo que nativo. De 600 grafos al azar, 57 pasan de −120 dB (el peor, −63), 56 de ellos por el orden en que Chromium suma los cables, que no es fijo: un sonido entero puede no salir idéntico por eso (`motor/LEEME.md`) |
| **N3** | **El grafo en marcha**: órdenes que entran mientras suena, conectar y soltar, lazos, la cola y la memoria | un grafo al azar que cambia sonando, contra Chromium, cien semillas; y ni una petición de memoria en el hilo del sonido | **A medias** (30-dic-2026): órdenes mientras suena, cola y memoria, en `motor/taller.h`; 5 minutos con dos hilos, 145 millones de órdenes, sin pedir memoria al sonar ni crecer; una tanda de 1.166 órdenes añade unos 40 µs a un bloque de 2.667. **No cumple contra Chromium**: de 200 pasadas (cien semillas, dos frecuencias), 175 por encima de −120 dB, sin causa conocida. N3b y N3c, a 48.000 y con 40 semillas tocadas seis veces en Chromium: con lazos no se repite a sí mismo en 34, y sin ellos en 6; aquí no sale ninguna de sus pasadas en 31 y en 6. Arreglados dos fallos nuestros; N3e: lo que acaba su cola también se apaga, y con eso salen cinco de las seis que Chromium repite y aquí no; queda una, la 2 con lazos (`motor/LEEME.md`); N3h: la mitad de esa, arreglada (la salida de un worklet sin unir no se llena), y pasa de −15 a −46 dB. N3i: **los lazos del Synthi, idénticos a Chromium** muestra a muestra: seis patches con lazos, doce pasadas cada uno; donde Chromium da dos resultados es por dónde corta el lazo, y el motor da los dos. Queda propuesto un corte fijo (`motor/LEEME.md`), que decide Carlos. **Falta** esa, demostrar con un orden de cables las que no repite de los grafos al azar, y las cien semillas otra vez. **El lector de órdenes** (N3d), en `motor/lector.h`: entiende enteras `organo` (1.410 órdenes) y `dos-voces` (1.219), y dice qué módulos faltan; mil grabaciones estropeadas, sin caerse ni un aviso. Contra Chromium (N3d2): `dos-voces` entera y una de 4,5 s con dos ruidos, idénticas muestra a muestra; y `organo` entero (N3f), a −130,0 dB a 48.000 y −130,1 a 44.100, lo mismo que Chromium contra sí mismo. **Le falta** WebAssembly |
| **N4** | Oscilador (el de `design/motor-wasm/`, hecho pieza del grafo, con sus ocho parámetros y sus mensajes) y ruido | listón | **Hecho** (30-dic-2026): los dos, idénticos a su worklet muestra a muestra, también en 50 semillas de 10 s de todo mezclado, a 48.000 y a 44.100, y gastando menos (el oscilador, de 0,4 a 0,8 veces; el ruido, 0,74). Con él, el comparador para todos los módulos y `exp` y `pow` iguales a las de JavaScript (`motor/LEEME.md`) |
| **N5** | Teclado y envolvente, enteros: en `nativo/voz.h` solo estaba lo que usaba un patch | listón | **Hecho** (30-dic-2026): los dos, idénticos a su worklet muestra a muestra y con los mismos avisos, también en 50 semillas de 10 s, a 48.000 y a 44.100, y gastando menos (el teclado, menos de la mitad; la envolvente, de 0,26 a 0,92 veces). Con la envolvente, el logaritmo igual al de JavaScript (`motor/LEEME.md`) |
| **N6** | Canal de salida y reverberación de muelle | listón | **Hecho** (30-dic-2026): los dos, idénticos a su worklet muestra a muestra y con los mismos avisos, también en 50 semillas de 10 s, a 48.000 y a 44.100. Girándolo todo gastan menos (el canal de salida, de 0,82 a 0,90 veces; la reverberación, 0,85), y el canal, quieto, lo mismo. Con la reverberación, las tangentes iguales a las de JavaScript (`motor/LEEME.md`) |
| **N7** | **El contexto de mentira**, en JS, y la tubería: `organo` y `dos-voces` tocados desde la ventana de la aplicación por el motor nuevo, con salida nula | los dos sonidos, contra Chromium | **Hecho, menos una cosa** (30-dic-2026): N7a, el contexto de mentira, en `motor/contexto.js`. La web de verdad con él en el sitio del suyo, sin tocar `src/` ni un error en consola, y el motor en C++ detrás: `dos-voces` y `organo` suenan idénticos, muestra a muestra, a su grabación tocada por el mismo motor, con sus mismas órdenes (al abrir, alguna en otro orden y las tandas partidas de otra manera) menos cinco (soltar y volver a unir el secuenciador cuando avisa de que calla: como falta, no avisa). Las piezas que la página olvida se tiran (`x id`): 200 sonidos abiertos seguidos, 3.399 nacidas y nunca más de 263 vivas. N7b, el programa (`--grafo`, en `nativo/vivo.h`; el formato y las cifras, en `nativo/LEEME.md`): las dos grabaciones mandadas a su hora, con bloque de 128, 256 y 441, suenan idénticas, muestra a muestra, a lo apuntado tocado por el lector. `organo` diez minutos: gasto mediano 3,6 % del bloque y memoria quieta; 15 bloques tarde de 114.000 por el reloj, con el ordenador lleno (trabajo del hilo, 9,5 % como mucho). Sin tarjeta y sin compilar para Windows. N7c, la ventana (30-dic-2026): con `SYNTHIGME_MOTOR=1`, la aplicación de escritorio toca entera por el motor nuevo; las cifras y lo que falta, debajo de esta tabla. **Falta** saber por qué la ventana recibe tarde la hora |
| **N8** | **LA PARADA.** En un ordenador corriente con su tarjeta, y mejor en dos distintos (el resultado no puede depender de una máquina): `organo` por el motor nuevo, 20 minutos tocando con bloque de 256, y de la tecla a la tarjeta. **La regla**, en cada uno: ni un hueco; y 15 ms y un tercio menos que la aplicación de hoy en ese mismo ordenador. Se le enseña a Carlos, que lo oye y decide si se sigue | la regla, o por qué no | **Cumple en el primer ordenador, a 256** (N8a2, 30-dic-2026): de la tecla a la tarjeta 8,7 ms de mediana y 13,5 la peor, contra 42,8 y 48,8 la de hoy; 20 minutos tocando sin un hueco. **Carlos ha dicho que se sigue** (31-dic-2026). Pendientes, sin parar por ello: el segundo ordenador (otro corriente, con Windows o Linux) y los 20 minutos de la de hoy |

**Lo que espera de N7c** el contexto de mentira (`CONTEXTO`, en `motor/contexto.js`; cómo se usa, en su cabecera, y un ejemplo entero en `motor/contexto.probar.mjs`):

- **La hora**: `hora()` ha de contestar en el momento, sin preguntar al motor. El motor manda la suya cada poco y la ventana la guarda; no puede ir hacia atrás, o el lector rechaza la tanda. Con la tubería, las órdenes llegan después de la hora que llevan escrita: entran en cuanto llegan, no en ese bloque.
- **Cada tanda acaba en `! ya`**: `mandar(lineas)` escribe sus líneas y esa detrás. Sin ella entra igual, 2 ms más tarde, y podría partirse (`nativo/LEEME.md`).
- **Los avisos de vuelta**, por `aviso(id, datos)`. Sin ellos la web no duerme los módulos (`avisaQuieto`). El que llegue de una pieza ya tirada no es un fallo.
- **Nacen más módulos de los que suenan**: unas 200 piezas al abrir. Los que faltan nacen callados, y el lector dice cuáles llegan a la salida: hay que enseñarlo.
- **Llamar a `enviar` del lector aunque no se pida nada**: ahí se suelta la memoria de lo tirado, y se apaga lo que ha acabado su cola.
- **Los relojes de la web, de verdad**: `contexto.probar.mjs` los lleva a compás y cambia `resume` y `suspend` por los suyos; los del contexto solo los ha pasado su test.
- **Un solo contexto**: el de `ui/easterEgg.js`, el segundo de `multicanal.js` y la prueba de latencia de Ajustes piden otro, y aquí da error. Se les da el del navegador, o se quitan de la vista.

**N7c, la ventana, medida** (`motor/ventana.probar.mjs`, con la aplicación de verdad, sin tarjeta, sin tarjeta gráfica y con el ordenador lleno: de 7 a 16 tareas para 6 núcleos). La unen `electron/motor.cjs`, `motor/ventana.js` y unas líneas de `main.cjs` y `preload.cjs`; `src/` no se ha tocado.

- **Suena lo apuntado**: `dos-voces` y `organo`, con sus gestos, idénticos muestra a muestra a lo apuntado tocado por el lector; quitándole una orden, avisa (−15,8 y 5,1 dB). Con Chromium no se puede comparar por muestras: los gestos van con el reloj de verdad y caen hasta 187 ms corridos. En `organo`, de los 50 a los 350 ms de cada una de sus seis notas, el nivel se separa 0,4 dB como mucho y el brillo, un 6 %. En `dos-voces` solo se ha mirado por medios segundos, que con esos gestos corridos no dicen nada fino: 0,84 dB de mediana.
- **Callar calla**: silencio, la llave y el motor quitado en Ajustes dan cero. El programa no se para con `suspend`: el contexto le quita lo que va a la salida, y al seguir se lo devuelve. Así que parado gasta lo mismo, y su hora sigue.
- **Si el programa no arranca o se cae**, una franja en la ventana dice por qué, y no suena nada: no se vuelve al motor del navegador, que se tomaría por este.
- **`faltan` se queda largo**: además de `sequencer` salen `synthi-filter` y `echo-adl`, que en las grabaciones no están. Lo más probable es que sean las copias calladas con que la web se calienta al abrir (`utils/calentar.js`); no se ha comprobado.
- **Cinco minutos tocando `organo`**, bloque de 256: 5 bloques tarde de 56.314; el programa, quieto en 7.620 kB; la ventana, de 528 MB al minuto a 536 a los cinco.
- **De la tecla al bloque**, con 300 teclas y un JACK de mentira a compás: desde que la página la atiende, 4,6 ms de mediana, 18 el 99 % y 107 la peor. **Contando lo que espera a que la página esté libre, 41 de mediana y 213 la peor.**
- **La hora le llega tarde a la ventana**: al proceso principal, 2,6 ms de mediana; a la página, 36 (45 en otra pasada), y 169 la peor. Va detrás de lo que la página tenga entre manos, y aquí se dibuja sin tarjeta gráfica; que sea eso, sin demostrar. Lo que la web cita unos milisegundos por delante llega entonces ya pasado, y entra de golpe. Hay que mirarlo en N8 (`tecla`, en un ordenador con gráfica); si sigue, que la hora la reciba un hilo aparte y la deje en memoria compartida.
- **Sin comprobar**: ninguna tarjeta, el AppImage y el `.deb`, Windows, y el huevo de Pascua entero (sí que otro contexto y la prueba de latencia abren el del navegador). El multicanal no está con el motor nuevo: es de N16.

**N8a, con una tarjeta de verdad, a 1024** (30-dic-2026; Linux, tarjeta USB y gráfica de verdad, a 48000). Ese bloque lo fuerza el sistema y manda sobre los 256 que pide el motor: **no es la regla de N8**, ni cumplida ni incumplida.

- **La espera de la página no es del motor, y con gráfica no está**: 200 teclas en cada apertura, tres de cada versión. Medianas de 2,1 a 2,3 ms con el motor nuevo y de 1,8 a 2,2 con la aplicación de hoy; la peor, 4,0 y 10. (De esos 2, hasta 4 son del propio bucle que mide.) La hora llega a la página 6 ms tarde de mediana, y 42 la peor.
- **Hasta dárselo a la tarjeta**, un chasquido, 40 por apertura, tres de cada, alternas, encontrados todos. Desde que la página lo atiende: **7,2, 9,7 y 10,1 ms de mediana el nuevo (peor, 18,9) y 52,3, 50,7 y 49,5 la de hoy (peor, 60,2)**. Con la espera: 8,7, 11,3 y 12,0 (peor, 22,2), y 54,6, 53,1 y 51,0 (peor, 63,1). Sin la cola de la tarjeta, que es la misma para las dos.
- **`organo`, 30 s grabados de la escucha de la tarjeta**: −17,5 dB el nuevo y −17,6 el de hoy; brillo, 599 y 608 Hz; pico, 0,425 y 0,356, sin mirar por qué. En ratos de un minuto, 0 saltos, 0 muestras perdidas y 0 bloques tarde.
- **`stop()` a una hora que aún no ha llegado no está hecho en el motor, y no es un fallo del sonido**: al medir se pedía `k.stop(currentTime + .01)`, y los chasquidos se quedaban puestos y se sumaban (pico 10 en vez de 0,3). El motor rechaza esa orden a propósito (`marcha()`, en `motor/lector.h`; dicho en `motor/LEEME.md`), y la pieza sigue sonando. Leído en el código, sin repetirlo sonando. El instrumento no lo pide en ningún sitio: solo para piezas al momento. Si un día hace falta, se añade. Por eso lo de arriba se mide desconectando a los 60 ms, en las dos versiones.
- **Sin hacer**: los 256, los 20 minutos seguidos de ninguna de las dos, y la vuelta entera con la cola de la tarjeta. `reloj.py` necesita dos tomas: con una, `pw-cat` no graba.

**N8a2, el mismo ordenador a 256** (30-dic-2026; el bloque bajado en caliente con `pw-metadata` solo mientras se mide, y devuelto a 1024).

- **Van a 256 de verdad las dos**: `pw-top` da QUANT 256 en la tarjeta con cualquiera de las dos abierta, y `cuentas()` del nuevo, `bloque` 256. No ha hecho falta `PIPEWIRE_QUANTUM`. Dos cosas que no son el bloque: el `trozo` de `reloj.py` sale 512 en las dos porque es lo que `pw-cat` entrega en cada lectura (su nodo pide 1024), y la de hoy pide 512 por su cuenta (Chromium; `baseLatency` 10,7 ms, el doble que el nuevo, 5,3), que es suyo y se deja.
- **De la tecla a la tarjeta, a 256**: un chasquido, 40 por apertura, tres aperturas de cada, alternas, encontrados los 240. **Con la espera de la página, el nuevo: 9,0, 9,0 y 8,7 ms de mediana; juntas, 8,7, y la peor, 13,5. La de hoy: 42,9, 42,5 y 43,0; juntas, 42,8, y la peor, 48,8.** Desde que la página lo atiende, 6,5 (peor 9,8) y 40,8 (peor 45,8). Cumple lo de 15 ms y un tercio menos, en la mediana y en la peor. Sin la cola de la tarjeta, que es la misma para las dos. La espera de la página, 2,0 a 2,4 ms de mediana en las dos; la hora le llega a la página 6 ms tarde de mediana y 48 la peor, como a 1024.
- En esas aperturas el nuevo dice 0 saltos, 0 huecos y 0 bloques tarde, pero `gasto_999` sube de 7 a 16 y `gasto_peor` de 9 a 20 al pasar de 1024 a 256; sin mirar por qué.
- **`organo`, 20 minutos seguidos tocando con el nuevo, a 256** (el `setInterval` de `seguido`): cada 30 s y al final, **0 saltos, 0 huecos avisados, 0 muestras perdidas y 0 bloques tarde de 225.327**; `pw-top`, ERR 0 antes y después en la tarjeta y en el nuestro (y en el programa de órgano, que no es nuestro). Esa parte de la regla, cumplida en este ordenador.
- **Sin hacer**: los 20 minutos de la de hoy (se cortó por el tope de la conversación), el segundo ordenador, y la vuelta entera con la cola de la tarjeta. Lo que suena no lo ha oído nadie.


**Cómo se abre esto en un Linux con tarjeta, para N8** (escrito en N7c, sin ejecutarlo):

- **Qué se copia.** Empaquetada no hay nada especial: el AppImage o el `.deb` de siempre (`npm run build:electron:linux`) llevan dentro el programa y los dos ficheros de `motor/` que usa la ventana. Sin empaquetar: `nativo/compilar.sh linux`, `node scripts/build.mjs --outdir=dist-app`, y se llevan `package.json`, `electron/`, `dist-app/`, `motor/contexto.js`, `motor/ventana.js`, `nativo/salida/synthigme-sonido` y, de `node_modules`, `electron` y lo que dé `npm ls --omit=dev --all --parseable`.
- **La orden.** `SYNTHIGME_MOTOR=1 ./SynthiGME-….AppImage`; sin empaquetar, `SYNTHIGME_MOTOR=1 SYNTHIGME_SONIDO=$PWD/nativo/salida/synthigme-sonido node_modules/electron/dist/electron . --no-sandbox`. Va con bloque de 256 sin decirlo; para otro, o para elegir la tarjeta, `SYNTHIGME_SONIDO_OPCIONES="--bloque 128 --tarjeta <trozo del nombre>"`. Solo cabe una aplicación abierta, y se abre apagada: hay que girar la llave.
- **Que es el nuevo el que suena**: en la consola de la ventana (o por `--remote-debugging-port`), `__motor.contexto` existe, y `await __motor.cuentas()` da el `bloque` que pide la tarjeta de verdad.
- **Los huecos.** `motorAPI.mandar('! cero\n')` cuando ya esté sonando `organo`, veinte minutos tocando, y `await __motor.cuentas()`: `saltos`, `huecos_avisados` y `muestras_perdidas` tienen que ser cero. `tarde` son los bloques que han pasado de su tiempo, que pueden no llegar a hueco. Al lado, las faltas que apunta PipeWire en `pw-top`, como en `design/tarjetas/vuelta_nativo.py`. Tocar solo: el `seguido` de `motor/ventana.probar.mjs`.
- **De la tecla a la tarjeta.** `design/tarjetas/vuelta.mjs` no vale tal cual: pide su ruido con `createBufferSource`, que el motor no tiene. Lo que tienen los dos es `createConstantSource`: arrancarla unida a `destination` y pararla a los 10 ms es un chasquido por el mismo camino que una nota. Se graba con `vuelta_linux.py` (da la hora por http, y el monitor de la salida además de la entrada), se busca el flanco, y se hace igual con la aplicación de hoy, sin la variable, en el mismo ordenador. Al abrir el micrófono todo pasa a bloques de 256 (`design/tarjetas/LEEME.md`): que el bloque sea el mismo en las dos tandas de cada una.

### Segunda fase: el Synthi entero

| | Qué | Estado |
|---|---|---|
| **N9** | Filtros, paso bajo y paso alto (el de `design/motor-wasm/`, hecho pieza) y banco de octavas | **Los filtros, hechos** (31-dic-2026): los dos, idénticos a su worklet muestra a muestra, también en 50 semillas de 10 s, a 48.000 y a 44.100, y gastando menos (el paso bajo, de 0,53 a 0,89 veces; el paso alto, de 0,45 a 0,75). **El banco de octavas, hecho** (1-ene-2027; son piezas que el grafo ya tenía): contra el plano D100-22 C1, a 48.000 y a 44.100, cada centro a menos del 0,2 %, la ganancia a 0,01 dB y el Q a menos del 1 % (la de 7924, un 2,2 y un 2,6 % más estrecha), sin saltos al mover, quitar, dormir y despertar. De la web, a −140 dB. Sin medir: lo que gasta (`motor/LEEME.md`) |
| **N10** | Modulador en anillo, limitador de pendiente y eco | **El anillo, hecho** (1-ene-2027), contra el plano D100-05 C1, a 48.000 y a 44.100: la suma y la resta a 0,006 dB, los dos acoplos, los topes y el mando en su sitio, sin saltos ni NaN. 9.000 y 17.000 Hz no dejan nota ajena (54 dB por debajo, en 22.000 Hz; a 44.100, 76). De la web, idéntico; gasta de 0,41 a 0,78 veces. Por decidir: la entrada, pasada de 10 V, recorta en seco, como en la web (`motor/LEEME.md`). **El limitador de pendiente, hecho** (1-ene-2027), contra los planos D100-06 C1 y W: la rampa recta, 91,7 V/s al subir y 93,0 al bajar con el mando a 0 (95 de corriente), congelada desde 9,5, y el control hasta 176, todo a menos del 0,5 %; sin saltos ni NaN. Mejora a la web en los triángulos agudos, que allí se corren hasta medio voltio; con entradas lentas, a −65 dB de ella. Gasta de 0,40 a 0,57 veces. **El eco, hecho** (1-ene-2027), contra sus planos: el retardo, de 28 a 571 ms, a 95 µs como mucho; los filtros, a 0,14 dB hasta 7.000 Hz y a 0,45 a 10.000, donde la web cae unos 9 de más; se sostiene solo desde 9,41 del mando (el plano, 9,40) y no se dispara. Gasta de 0,29 a 0,44 veces. Por eso mismo no se parece a la web muestra a muestra |
| **N11** | Seguidor de envolvente, conversor de altura en tensión y voltaje aleatorio | **El seguidor, hecho** (1-ene-2027), contra los planos D100-14 C1 y W, a 48.000 y a 44.100: 0,9 V por cada 6 dB (1,2 mV dan 1,64 V y 1 V, 9,94), tope en 10,5, el mando, los polos de 33 y 41 Hz, el rizado y el acoplo de 1,45 Hz, en su sitio; sin saltos ni NaN. De 50 a 15.000 Hz se aparta menos de 0,02 V del plano; la web, hasta 1,7, porque solo mira el logaritmo en las muestras: por eso queda a −31 dB de ella, y sin eso, a −97. Con señal gasta de 0,81 a 0,84 veces, contando el banco de pruebas; en silencio, casi nada. Por corregir en las notas: pesa más el semiciclo negativo, no el positivo (`motor/LEEME.md`). **El conversor, hecho** (1-ene-2027), contra los planos D100-25 C1 y W1, a las dos frecuencias: 0 V en 320 Hz y 1 V por octava de 150 a 8.000 Hz, a 0,16 cents como mucho con seno, sierra y cuadrada (la web, hasta 15, y 24 a 44.100); con la fundamental al 40 % la sigue en todo el recorrido; una octava, la mitad en 37,6 ms y casi todo en 54,4; el vibrato, la nota guardada, los 20 mV y Pitch Spread, en su sitio; dormido retiene, sin corte. De la web, de −20 a −48 dB con una nota, porque el logaritmo va en la media entre pasos; sin eso, menos de −100. Gasta 0,71 veces lo de hoy; dormido con señal, 1,4 µs por bloque frente a 0,14, la mayor parte del banco de pruebas. Falta el voltaje aleatorio |
| **N12** | Secuenciador, primera parte: reloj, transporte y salidas | |
| **N13** | Secuenciador, segunda parte: grabar, editar, la memoria y los avisos a la ventana | |
| **N14** | Lo que vuelve a la ventana: osciloscopio, frecuencímetro, agujas y luces | |
| **N15** | Entradas: micrófonos, amplificadores y retornos | |
| **N16** | Los 16 canales de salida y las 14 entradas, y grabar a fichero | |
| **N17** | Los 14 sonidos y un mono que toca al azar, enteros, contra Chromium; Dormancy; una hora seguida | |
| **N18** | En la aplicación de escritorio, como opción; y cuando Carlos lo diga, de fábrica. Windows necesita firma (`APLICACION-NATIVA.md`) | |

### Tercera fase: la web, y Android

| | Qué | Estado |
|---|---|---|
| **N19** | El motor en WebAssembly, en un solo worklet, detrás de una dirección de prueba que nadie ve por casualidad; el arranque en los tres navegadores | |
| **N20** | Los tests de audio y el mono, en los tres navegadores; el gasto y los huecos, frente a lo publicado | |
| **N21** | Que un navegador sin lo necesario siga con el motor de hoy, y se diga; pasarlo a fábrica, con el sí de Carlos | |
| **N22** | Android: antes, la prueba en una tableta | **Prueba adelantada, hecha** (N22a y N22b, 31-dic-2026, en un móvil; `motor/android/LEEME.md`): `organo` por AAudio, idéntico al ordenador muestra a muestra en arm64 y x86_64. **La regla se cumple con una copia**: ni un hueco en 5 min moviendo la vista, y 24 ms de la orden a la salida (peor, 26); la web declara 224. **Con dos copias, 4 huecos, y con tres, 66**: el margen es poco con dos ráfagas. La web, con `organo`, tampoco se corta moviendo la vista (sí al abrir: 6 huecos), así que falta verlo con `secuencia`. **Queda**: `secuencia`, más ráfagas, y el hilo de las órdenes, que a veces se retrasa hasta 75 ms |
| **N23** | Quitar el motor viejo, cuando nada lo use. Los worklets de hoy se quedan como referencia de los tests | |

## Mientras tanto

Lo que se arregle en un worklet que ya esté portado se arregla en los dos a la vez, y su test de «suena igual» lo recuerda si se olvida.

Lo que se hizo para compensar el motor de hoy se revisa cuando el nuevo lo sustituya (N18 en el escritorio, N21 en la web): se quita, se cambia o se deja, y se dice. De momento: **los bloques cortos** de la aplicación en Linux (Ajustes → Audio), que solo afectan a la salida del navegador y con el motor nuevo sobran, y la voz suelta de `nativo/voz.h` con su opción.
