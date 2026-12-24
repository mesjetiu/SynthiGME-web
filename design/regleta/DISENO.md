# La regleta: los enchufes y la llave de encendido

**Propuesta, sin empezar.** Encargo de Carlos (24-dic-2026): que los enchufes que hay entre los paneles de arriba y el pupitre sirvan, que se vea a dónde va cada
cosa y se pueda cambiar ahí mismo, sobre todo en el escritorio; que el del teclado esté siempre ocupado por su cable; y que el interruptor encienda y apague el Synthi,
y sea lo primero que se hace al arrancar. Sustituye a lo aplazado en `QUE-FALTA.md`, 1.7, en lo que toca a la regleta.

## Qué hay en la de verdad

Visto en las fotos de `module_research/mueble/fotos/` (05, 12, 13 y 18). La web ya lo tiene dibujado, pero no hace nada.

| Placa | Qué es | Hoy en la web |
|---|---|---|
| PAN OUTPUTS, 4 | las dos mezclas estéreo | Ajustes › Audio, «Pan 1-4 L»… |
| INDIVIDUAL CHANNEL OUTPUTS, 8 | cada canal, suelto | Ajustes › Audio |
| SEND TO / RETURN FROM DEVICE, 4 y 4 | envíos y retornos | Ajustes › Audio |
| INPUT AMPLIFIERS, 8 | las entradas | Ajustes › Audio |
| MIC AMP, 2 | dos amplificadores de micrófono | nada |
| DOUBLE KEYBOARD | una caja gris enchufada, con su cable, rotulada a mano en cinta adhesiva | dibujo del conector vacío |
| MAINS · POWER | **una llave** | nada |
| PANEL LIGHTS | una palanca: el alumbrado de los paneles | nada |
| MAINS · SUPPLY | el cable de la corriente, siempre puesto | dibujo del conector vacío |
| OPTION, CONTROL PATCHBOARD | un segundo teclado y dos peines de tensiones | nada; se quedan de adorno |

Las cuentas cuadran solas: 8 + 4 + 4 salidas y 8 + 4 entradas son **las 16 y 12 tomas** que la aplicación de Linux ya da al sistema. Cada enchufe es una toma.

## Cómo se ve

**Un enchufe usado lleva puesta su clavija**, negra, con un cable corto que cae por detrás del pupitre, como los de las fotos. No hay cables largos cruzando los
paneles: estorbarían, y en el aparato tampoco los hay.

**De la clavija cuelga una etiqueta de cinta escrita a mano que dice a dónde va**: «ALTAVOZ IZQ.», «TARJETA 3», «ARDOUR 1». Es lo que hicieron en el Gabinete con el
del teclado. Si va a dos sitios, los dice; si no caben, «L + 2». Un enchufe sin usar se ve vacío. Y por la clavija que lleva sonido se nota: una luz que sigue al nivel.

Así se sabe de un vistazo qué está conectado, también de lejos, y se lee al acercarse.

## Cómo se maneja

1. **Tocar un enchufe** acerca la vista a la regleta y abre debajo la **caja de conexiones**: una caja de escenario con un enchufe por cada sitio del sistema al que se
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

**MIC AMP**: se enchufa un micrófono y se elige a qué entrada va. Es el pendiente de `QUE-FALTA.md`, 1.10.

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

## En qué orden

1. **La llave** (y el alumbrado), con la caja del teclado y el cable de la corriente siempre puestos. Es lo que ve todo el mundo.
2. **Clavijas y etiquetas**: que la regleta diga la verdad de lo que hay en Ajustes. Tocar una lleva a su tabla.
3. **La caja de conexiones**, con los canales de la tarjeta.
4. **Los programas del sistema**, en Linux. Y MIC AMP.

El 1 conviene **antes de escribir los tutoriales que quedan**: cambia cómo empiezan todos.

## Por comprobar al empezar

- La regleta va hundida y en perspectiva en la vista general, y de frente al acercarse: clavijas y cables se pintan en el lienzo con lo demás, y las luces, aparte (`ui/capasVivas.js`). Que no
  baje de fluidez en el móvil.
- En el móvil un enchufe mide pocos píxeles de lejos: por eso el primer toque acerca.
- Que PipeWire diga los programas abiertos y avise de los cambios sin preguntarle cada poco (`electron/multicanal.cjs` ya usa `pw-link`).
- El manual de uso habla de clavijas *Cannon* (XLR), y dice que algunos modelos llevaban jack. En Cuenca son XLR.

## Lo que ha de decidir Carlos

1. **¿Siempre apagado al abrir?** Propuesto: sí. La pega: quien llega por primera vez tiene un paso más, aunque es muy claro y se entiende solo.
2. **¿Etiquetas de cinta escritas a mano?** Propuesto: sí. La otra opción: rótulos como los del panel, más sobrios.
3. **¿Cuándo?** Propuesto: en cuanto acaben los tutoriales del secuenciador (A6), y antes que los demás.
