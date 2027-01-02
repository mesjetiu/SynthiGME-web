# La regleta: los enchufes y la llave de encendido

**Hecha entera** (25-dic-2026): los pasos 0 y 1 en R1 y los pasos 2, 3 y 4 en R2 de `CADENA-2.md`. Cómo quedó lo segundo y en qué se aparta de lo de aquí, en «Los enchufes, cómo están hechos». Encargo de Carlos (24-dic-2026): que los enchufes que hay entre los paneles de arriba y el pupitre sirvan, que se vea a dónde va cada
cosa y se pueda cambiar ahí mismo, sobre todo en el escritorio; que el del teclado esté siempre ocupado por su cable; y que el interruptor encienda y apague el Synthi,
y sea lo primero que se hace al arrancar. Sustituye a lo aplazado en `QUE-FALTA.md`, 1.7, en lo que toca a la regleta.

## Qué hay en la de verdad

Visto en las fotos de `module_research/mueble/fotos/` (05, 12, 13 y 18). La web lo tiene dibujado, simplificado, y no hace nada.

| Placa | Qué es | Hoy en la web |
|---|---|---|
| PAN OUTPUTS, 4 | las dos mezclas estéreo | Ajustes › Audio, «Pan 1-4 L»… |
| INDIVIDUAL CHANNEL OUTPUTS, 8 | cada canal, suelto | Ajustes › Audio |
| SEND TO / RETURN FROM DEVICE, 4 y 4 | envíos y retornos | Ajustes › Audio |
| INPUT AMPLIFIERS, 8 | las entradas | Ajustes › Audio |
| MIC AMP, 2 | dos amplificadores de micrófono | nada |
| DOUBLE KEYBOARD | una caja gris enchufada, con su cable, rotulada a mano en cinta adhesiva | un rectángulo metálico, sin cable |
| MAINS · POWER | **una llave** | nada |
| PANEL LIGHTS | una palanca: el alumbrado de los paneles | nada |
| MAINS · SUPPLY | el cable de la corriente, siempre puesto | dibujo del conector vacío |
| OPTION, CONTROL PATCHBOARD | un segundo teclado y dos peines de tensiones | nada; se quedan de adorno. Los de OPTION tampoco hacen nada en el de verdad: el *Handbook* (PDF 17) dice que «are not wired». Para qué servían los peines y qué se puede hacer con ellos, en `QUE-FALTA.md`, 1.7 |

Las cuentas cuadran solas: 8 + 4 + 4 salidas y 8 + 4 entradas son **las 16 y 12 tomas** que la aplicación de Linux ya da al sistema. Cada enchufe es una toma. Con MIC AMP son 14 entradas.

## Cuatro paneles más: A, B, C y D

Carlos (24-dic-2026): «esos paneles también tienen que ser ampliables del mismo modo que el resto de paneles, que se les puede hacer zoom, que se puedan sacar fuera como PIP, todo
igual, ha de tratarse igual». Cada placa deja de ser parte del fondo y pasa a ser un panel: **A** bajo el 1 (salidas), **B** bajo el 2 (tratamiento externo), **C** bajo el 3 (entradas) y
**D** bajo el 4 (teclado, llave y corriente). La letra sale en los menús y en los avisos; en el dibujo no, porque la máquina no la lleva.

**Todo igual quiere decir todo esto:**

- doble toque para acercar y para volver, y seguir ampliando con los dedos o la rueda, con la misma nitidez;
- sacarlo a su ventana y devolverlo, con su hueco en el mueble mientras está fuera, y su sitio, tamaño y bloqueos recordados;
- «abrir todos» y «cerrar todos», la barra rápida, el menú ☰, el menú de escritorio y el menú contextual del panel (sacar, notas, reiniciar);
- una tecla para cada uno, configurable como las demás: `A`, `B`, `C` y `D`, que están libres;
- la sesión que se recupera al abrir, la sala (que un aparato enseñe solo el C) y los tutoriales, que pueden mirar a ellos;
- los dos modos, zoom y ventanas.

**Lo que es distinto, y cómo se resuelve:**

- **Son muy anchos y bajos.** En un móvil de pie, la placa entera deja cada enchufe en unos 25 píxeles: se toca su celda entera, no solo el dibujo, y se puede ampliar más. La ventana nace con su
  forma; el mínimo de hoy (150 px de lado, `MIN_PIP_SIZE`) la haría de unos 750 de ancho, más que un móvil: para estas, otro.
- **La caja de conexiones se abre junto al enchufe**, encima de todo y a tamaño de dedo, esté el panel en el mueble o en su ventana. Dentro del panel, en un móvil, no se podría leer.
- **En la vista general van hundidos y en perspectiva**, y al acercarse, de frente, como ya hace el dibujo.
- **Reiniciar el panel** deja las conexiones como de serie, tras preguntar. No entran en el patch: son de cada equipo, como hoy.
- **Con el D fuera**, la llave se gira en su ventana.

**En el código**, la lista de los siete paneles está escrita a mano en muchos sitios (`ui/pipManager.js`, `navigation/viewportNavigation.js`, `ui/keyboardShortcuts.js`, `utils/muebleGeometry.js`,
`utils/escenaMueble.js`, `tutoriales/modulos.js`, `electron/menuTemplate.cjs`, el CSS…). Antes de añadir cuatro, **una sola lista** de la que lean todos, con su sitio, su letra o número y sus proporciones, y un
test que falle si algún sitio se deja uno. El teclado ya hizo este camino, de dibujo del mueble a pieza con zoom y ventana (`ui/tecladoEnMueble.js`): mirar qué se aprovecha.

## Cómo se ve

**Un enchufe usado lleva puesta su clavija**, negra, con un cable corto que cae por detrás del pupitre, como los de las fotos. No hay cables largos cruzando los
paneles: estorbarían, y en el aparato tampoco los hay.

**De la clavija cuelga una etiqueta de cinta escrita a mano que dice a dónde va**: «ALTAVOZ IZQ.», «TARJETA 3», «ARDOUR 1». Es lo que hicieron en el Gabinete con el
del teclado. Si va a dos sitios, los dice; si no caben, «L + 2». Un enchufe sin usar se ve vacío. Y por la clavija que lleva sonido se nota: una luz que sigue al nivel.

Así se sabe de un vistazo qué está conectado, también de lejos, y se lee al acercarse.

## Cómo se maneja

1. **Tocar un enchufe** acerca la vista a su panel y abre debajo la **caja de conexiones**: una caja de escenario con un enchufe por cada sitio del sistema al que se
   puede ir, agrupados por aparato. Los que ya usa se ven unidos por su cable, entero.
2. **Unir**: tocar el enchufe del Synthi y luego el de la caja, o arrastrar el cable de uno a otro. Con el dedo valen los dos. Un enchufe puede ir a varios.
3. **Quitar**: tocar el cable, o tirar de la clavija hacia fuera.
4. Con el botón derecho o la pulsación larga: «Desconectar», «Dejar como de serie» y «Ver en Ajustes».
5. Con deshacer, como todo.

**Es la misma conexión que la tabla de Ajustes › Audio**, no otra: lo que se cambia en un sitio se ve en el otro, se guarda igual (por tarjeta) y los números son los mismos.
La tabla se queda para quien prefiera verlo todo junto.

**Qué hay en la caja:**

| | Sitios |
|---|---|
| Web, y Windows | los canales de la tarjeta elegida (y se elige ahí mismo) |
| Linux, escritorio | además, **los programas y aparatos abiertos en el sistema**: Ardour, otra tarjeta, un navegador. El cable del dibujo es el de PipeWire: si se cambia desde qpwgraph, aquí también se mueve |

**El teclado**: la caja gris, su cinta y su cable hasta el teclado de abajo. No se desenchufa. Tocarla lleva al teclado.

**MIC AMP**: se enchufa un micrófono y se elige a qué entrada va.

### Los enchufes, cómo están hechos

- **Una sola verdad**: `regleta/conexiones.js` cambia las tablas de Ajustes › Audio, no tiene las suyas. En el multicanal de Linux, los sitios son los programas y tarjetas abiertos (`electron/patchbay.cjs`).
- **La clavija y la etiqueta van en la foto del panel**, así que de lejos no cuestan nada; solo se rehace la foto al cambiar una conexión. La letra a mano son trazos propios (`ui/letraDeCinta.js`), sin bajar ninguna
  tipografía. La luz de la clavija va aparte, en `ui/capasVivas.js`, con cinco escalones de −60 a −8 dB.
- **Tocar** un enchufe, de lejos o de cerca, acerca la vista a su panel, si no se ve ya grande, y abre la caja. Con la vista bloqueada, la abre sin moverla. El doble toque sigue siendo acercar y volver.
- **Se deshace y se rehace** como los mandos y los pines, y no entra en los patches.
- **MIC AMP**: el plano es el D100-11 C1 (manual técnico, PDF 40): dos operacionales, de 44 a 70 dB, y no deja pasar la continua. Eso es para un micrófono a secas; el de un ordenador llega ya amplificado por la
  tarjeta, así que aquí sube 20 dB. De serie, a INPUT 1 y 2, como dice el *Handbook* (PDF 17).
- **Lo elegido en Linux se recuerda por el nombre** del programa y vuelve al abrirlo. Una salida que se quedaría muda va mientras a la tarjeta por defecto.
- Se comprueba con `probar_conexiones.mjs`, aquí al lado (`servir.mjs` lo sirve); en un móvil tumbado, con `probar_caja_baja.mjs` (que quepa, y que se desplace con el dedo); y con `design/multicanal/aplicacion/cables.mjs` contra un PipeWire de verdad.

## La llave

**El Synthi se abre apagado, y lo primero es girar la llave.** Encaja con el navegador, que no deja sonar nada hasta el primer toque: ese toque pasa a tener sentido.

- **Apagado**: agujas a cero, pilotos y cifras sin luz, osciloscopio negro. Los mandos se mueven y los pines se ponen, como en el aparato, pero no suena.
- **Al abrir**: la llave brilla y una línea dice «Gira la llave para encenderlo». Vale tocarla en la vista general, sin acercarse.
- **Al encender**, lo que dice el *Handbook* (PDF 13) que hay que comprobar, en segundo y medio: la luz de los voltímetros, el alumbrado, la cifra del secuenciador, los dos
  trazos del osciloscopio y el frecuencímetro a cero. El sonido entra sin golpe.
- **Al apagar**, el sonido baja, las luces se van y el motor se para: no gasta batería. No se pierde nada de lo montado.
- El botón del altavoz sigue siendo silenciar, que es otra cosa.
- **PANEL LIGHTS**: sube y baja la luz de los paneles, y se recuerda.
- En el menú, en el escritorio y con una tecla: «Encender» y «Apagar». OSC, MIDI y la sala no encienden un Synthi apagado.
- **Los tutoriales y los sonidos de ejemplo empiezan por la llave** si está apagado; abrir un enlace a un sonido y girarla ya lo hace sonar.
- En Ajustes: «Encenderlo al abrir», apagado de serie, para quien lo use a diario. El navegador pedirá igualmente un toque.

### Cómo está hecha

- `utils/corriente.js` dice si está encendido y cuánta luz hay; no sabe nada de la interfaz y todos le preguntan. `encendido.js` gira la llave: reanuda y para el motor de audio (y el segundo del
  multicanal). El motor se monta igual estando apagado, en un contexto suspendido; `AudioEngine.despertar()` es el único sitio que lo reanuda.
- `ui/panelD.js` son las piezas que se tocan (llave, palanca y caja del teclado), encima del dibujo, en los sitios de `utils/regletaMedidas.js`. `ui/llave.js`, la que brilla mientras está apagado: se coloca con
  la cuenta del aro de los tutoriales, así que vale en el lienzo, plano y en su ventana.
- `dspEnabled` (Ajustes) es otra cosa: con el motor quitado, el Synthi se enciende y hace de mando a distancia, sin sonar.

### Dos luces: la sala y PANEL LIGHTS

Carlos (25-dic-2026), con los dibujos delante y la palanca rodeada: «Habrá que poner un modo de iluminación con sala a oscuras incluso». Son dos luces independientes:

| | PANEL LIGHTS subida | bajada, o el Synthi apagado |
|---|---|---|
| **Sala con luz** | todo se ve entero | el armario, más apagado |
| **Sala a oscuras** | el armario iluminado y algo de reflejo en el pupitre | solo pilotos, cifras, voltímetros y osciloscopio (encendido) |

- El reparto está en una tabla, `REPARTO`, en `utils/corriente.js`: cuánto le llega a cada sitio de cada luz. Se cambia ahí.
- En la vista general, cada pieza del lienzo se multiplica por su luz (`utils/escenaMueble.js`); lo que luce solo se pinta con toda (`ui/capasVivas.js`). De cerca y en las ventanas, un velo negro por panel con
  agujeros donde algo luce (`ui/velosPaneles.js`). Con toda la luz no se pinta nada de más.
- La palanca y la sala se recuerdan; la llave, no.

## El dibujo, contra las fotos (hecho)

Lo que salió al comparar el 24-dic-2026 `mueble_armario_plano.svg` con las fotos 05, 06, 08, 12, 13, 15, 17 y 18, y que ya está corregido en `design/mueble/regleta.py`, normalizado como un plano: ni la
perspectiva ni los torcidos de la foto. La columna «En el dibujo» es lo que había antes.

| | En las fotos | En el dibujo |
|---|---|---|
| **Placas** | llegan de madera a madera | dejan una franja oscura a cada lado |
| **Recuadros a lo ancho** | casi llenan la placa bajo los paneles 1, 3 y 4; en el 2 dejan más aire | más pequeños, juntos en el centro |
| **Salidas** (PAN, INDIVIDUAL, SEND) | XLR **macho**: placa estrecha y alta, hueco con tres patillas plateadas, dos tornillos en el eje, arriba y abajo | la misma toma para todo, casi cuadrada y con agujeros |
| **Entradas** (INPUT, RETURN) | XLR **hembra**: placa más ancha, anillo con tres agujeros (dos arriba y uno abajo), pestaña metálica, tornillos arriba a la izquierda y abajo a la derecha | los tornillos y la pestaña están; los agujeros, al revés (uno arriba y dos abajo) |
| **Dentro del recuadro** | los enchufes lo llenan, con poco aire debajo | más pequeños, con mucho aire debajo |
| **PAN OUTPUTS** | «CHANNELS 1-4» y «CHANNELS 5-8», y debajo, en pequeño, LEFT y RIGHT | «1-4 L», «R», «5-8 L», «R» |
| **EXTERNAL TREATMENT DEVICES** | un solo recuadro, con el rótulo dentro y partido por una vertical | dos recuadros y el rótulo suelto encima |
| **MIC AMP** | dentro del recuadro de INPUT AMPLIFIERS, a continuación del 8 | recuadro aparte |
| **OPTION** | recuadro bajo. En el 1, una caja gris con su cable y una tira a máquina, «KEYBOARD B»; el 2, un conector negro de ocho contactos | recuadro alto y dos XLR |
| **CONTROL PATCHBOARD** | el recuadro más alto. Dos peines largos con marco plateado y tornillos: agujeros en INPUTS, láminas de metal en OUTPUTS | dos rejillas de puntos iguales, más cortas |
| **DOUBLE KEYBOARD** | la caja gris enchufada, con la cinta escrita a mano, abrazadera, cable hacia abajo y tornillos al lado | un rectángulo metálico, sin cinta ni cable |
| **PANEL LIGHTS** | palanquita cromada, en el mismo recuadro que MAINS | un punto negro, en recuadro aparte |
| **MAINS** | cerradura cromada, portafusibles negro, y la base de corriente con su clavija y su cable gris | un tornillo gris, un botón y un cuadrado negro vacío |
| **Alturas, panel 4** | OPTION y MAINS bajos, DOUBLE KEYBOARD mediano, CONTROL PATCHBOARD alto | los tres primeros iguales; MAINS y PANEL LIGHTS, algo más bajos |
| **Encima de MAINS** | la etiqueta del Gabinete y, debajo, una pegatina dorada de una empresa | solo la del Gabinete |

**Las medidas**, en px de una placa de 760 × 176 (el ancho de un panel; todos los recuadros acaban en y = 162):

| Placa | Recuadros (ancho) |
|---|---|
| A | PAN OUTPUTS, 236; INDIVIDUAL CHANNEL OUTPUTS, 472; 20 entre los dos y 16 a cada lado |
| B | EXTERNAL TREATMENT DEVICES, 456, en el centro |
| C | INPUT AMPLIFIERS y MIC AMP, 590: diez celdas de 59 |
| D | OPTION, 153 × 92; CONTROL PATCHBOARD, 170 × 150; DOUBLE KEYBOARD, 101 × 116; PANEL LIGHTS y MAINS, 210 × 96 |

Un XLR macho mide 37 × 60; uno hembra, 47 × 60. Los de MIC AMP tienen cinco agujeros. El hueco entre los paneles y el pupitre es algo más alto de lo que sale en las fotos: así cabe la etiqueta del Gabinete.

La letra y los rótulos que coinciden están bien. La pegatina dorada lleva la dirección y el teléfono de una empresa: **no se dibuja sin que Carlos lo diga**. La caja de OPTION 1 es de
un segundo teclado que la web no tiene: propuesto dibujarla, como en la foto, sin que haga nada.

## En qué orden

0. *(Hecho.)* **El dibujo, igual que las fotos**, en los dos armarios (el hundido y el de frente), con las fotos al lado para comparar.
   Y las cuatro placas, **convertidas en los paneles A, B, C y D**, con todo lo de los otros.
1. *(Hecho.)* **La llave** (y el alumbrado), con la caja del teclado y el cable de la corriente siempre puestos. Es lo que ve todo el mundo.
2. *(Hecho.)* **Clavijas y etiquetas**: que la regleta diga la verdad de lo que hay en Ajustes. Tocar una lleva a su tabla.
3. *(Hecho.)* **La caja de conexiones**, con los canales de la tarjeta.
4. *(Hecho.)* **Los programas del sistema**, en Linux. Y MIC AMP.

El 0 y el 1 convienen **antes de escribir los tutoriales que quedan**: la llave cambia cómo empiezan todos.

## Lo que había que comprobar

- La regleta va hundida y en perspectiva en la vista general, y de frente al acercarse: clavijas y cables se pintan en el lienzo con lo demás, y las luces, aparte (`ui/capasVivas.js`). Que no
  baje de fluidez en el móvil.
- En el móvil un enchufe mide pocos píxeles de lejos: por eso el primer toque acerca.
- Que PipeWire diga los programas abiertos y avise de los cambios sin preguntarle cada poco (`electron/multicanal.cjs` ya usa `pw-link`).
- El manual de uso habla de clavijas *Cannon* (XLR), y dice que algunos modelos llevaban jack. En Cuenca son XLR.

## Lo que puede cambiar Carlos

Dijo que se haga («hay que hacer esto bien») sin entrar en estas; se hace lo propuesto, que es fácil de cambiar:

1. **Siempre apagado al abrir.** La pega: quien llega por primera vez tiene un paso más, aunque se entiende solo.
2. **Etiquetas de cinta escritas a mano.** La otra opción: rótulos como los del panel, más sobrios.
3. **Antes que los tutoriales que quedan**, en cuanto acabe A6.
4. **La pegatina dorada, sin dibujar**; la caja «KEYBOARD B» de OPTION, dibujada y sin función.
5. **Los nombres A, B, C y D**: los propuso él, sin darle importancia.
6. **Las teclas**: `E` para la llave, `O` para la sala a oscuras y `L` para PANEL LIGHTS. Se cambian en Ajustes.
7. **En una sala compartida, cada aparato tiene su llave.** Si el que lleva el secuenciador está apagado, no corre.
8. **Cuánto se ve a oscuras** (`REPARTO`): a ojo, sin una foto del Synthi con la sala apagada.
9. **Los 20 dB de MIC AMP**, a ojo: `ganancia`, en `configs/modules/microphoneAmp.config.js`.
