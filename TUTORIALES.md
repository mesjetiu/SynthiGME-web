# Tutoriales guiados: diseño

**Estado (23-dic-2026): propuesta, sin código.** Lo pendiente de decidir está al final.

Quien abre la web no tiene por qué saber usar un Synthi 100. Nace mudo: para oír
algo hay que subir una onda, poner un pin, encender un canal y subir su fader, y nada
lo explica (`REVISION-PRIMERA-VISITA-2026-12.md`, punto 2). La idea es enseñarlo
**haciéndolo**, sobre el instrumento de verdad: se ilumina lo que hay que tocar, se
explica en una frase, la persona lo hace, y se le dice qué está oyendo y por qué.

## Cómo se ve

- **Botón «Aprender»** en la barra rápida (y en el menú de escritorio). Abre un menú por
  categorías; cada tutorial, con su duración y su estado: sin empezar, a medias
  («paso 4 de 7, continuar») o hecho.
- **Primera visita:** una invitación discreta, «¿Primera vez? Haz sonar el Synthi»,
  que se puede cerrar y no vuelve.
- **Una tarjeta** pequeña con el paso: qué hacer, y al lograrlo, qué se oye. Botones:
  *Atrás*, *Repetir el paso*, *Hazlo por mí*, *Siguiente*, *Salir*. En el móvil va en el borde
  que no tape lo que hay que tocar.
- **Lo que hay que tocar, iluminado**, con un aro que late hasta que se hace, y la vista va
  sola hasta allí al empezar el paso (después se puede mover libremente; «Llévame» vuelve).
  En los pines, además, se marcan la fila y la columna: aprender a leer la matriz es media
  lección.
- **Nada se bloquea.** Si se toca otra cosa se puede: experimentar es parte de aprender. Si lo
  tocado estropea el paso (se ha bajado el fader), la tarjeta lo dice y ofrece reponerlo.
- **Al cumplirse el paso no se salta solo al siguiente:** la tarjeta se pone en verde y explica
  lo que suena. Pasa quien aprende, cuando ha escuchado.

## Volver atrás

Dos cosas distintas:

- **Deshacer** (el de siempre) sigue deshaciendo gesto a gesto.
- **Atrás** vuelve al paso anterior con el Synthi **como estaba al empezarlo**. *Repetir el
  paso* hace lo mismo con el actual. Se guarda una foto del estado al empezar cada paso; se
  aplica con `applyPatch(..., { soloDiferencias: true })`, como el deshacer, para no cortar el sonido.

## Lo que se estaba haciendo no se pierde

Un tutorial empieza con todo de fábrica, así que **antes guarda lo que hubiera** (también lo
grabado en el secuenciador) y al salir lo devuelve. Al acabar se puede elegir: *recuperar lo mío*
o *quedarme con este sonido y seguir trasteando*.

- La copia va a su propia clave de `localStorage`: si se cierra la ventana a mitad, al volver
  sigue ahí. No vale la del autoguardado: `resetToDefaults` la borra, y el autoguardado la pisaría con
  lo del tutorial. Mientras dure uno, el autoguardado no escribe.
- **En una sala no se puede empezar un tutorial**: el reinicio llegaría al Synthi de los demás.
  Se dice y se ofrece salir de la sala.

## Memoria de por dónde se va

En `localStorage`, por aparato (no hay cuentas): por cada tutorial, estado, último paso, fecha y la
foto del Synthi en ese paso. Con eso: *Continuar*, *Empezar de nuevo* y *Borrar todo mi progreso*.
Los pasos se guardan por nombre, no por número, y el tutorial lleva versión: si cambia, se
reconstruye el estado aplicando los pasos anteriores.

## Cómo se escribe un tutorial

Como **datos**, sin código, para poder hacer muchos:

```js
{
  id: 'primer-sonido', categoria: 'primeros-sonidos', version: 1,
  pasos: [
    { id: 'subir-seno',  meta: { mando: 'osc/1/sineLevel', entre: [4, 8], poner: 6 } },
    { id: 'pin-salida',  meta: { pin: ['audio', { osc: 1, salida: 'sineSaw' }, { canal: 1 }] } },
    { id: 'encender',    meta: { mando: 'salida/1/power', es: true } },
    { id: 'subir-fader', meta: { mando: 'salida/1/level', entre: [5, 8], poner: 6 } },
    { id: 'jugar',       meta: { mover: 'osc/1/frequency' } }
  ]
}
```

(Las cifras son de ejemplo.) Una sola `meta` sirve para cuatro cosas: **qué se ilumina, cuándo está hecho, qué hace
«Hazlo por mí» y cómo se prueba**. Los textos van aparte, por idioma.

### Lo que ya existe y se aprovecha

| Hace falta | Ya está en |
|---|---|
| Leer, poner y localizar cualquier mando por su nombre | `mandosDe()` de `sala/mandos.js`: `leer`, `poner`, `el` |
| Poner, leer y localizar un pin | `ponerPin`, `pinesPuestos`, `celdaEnPanel` de `ui/largeMatrix.js` |
| De «oscilador 1 → canal 1» a fila y columna | los blueprints de los paneles 5 y 6 |
| Saber que se ha tocado algo | `synth:userInteraction` |
| Fotos del estado y volver a ellas | `stateSerializer.js` |
| Ir a un panel | `__synthAnimateToPanel` |
| Marcar fila y columna | `ui/cabecerasMatriz.js` |

**Nuevo:** el motor de pasos, la tarjeta, el menú, el aro, y guardar el progreso. Los
tutoriales se cargan al abrir el menú, para no retrasar el arranque.

### Lo que hay que probar primero

1. **El aro en el modo zoom.** De lejos los paneles son una foto en WebGL con el mueble en
   perspectiva: el sitio del elemento no tiene por qué ser el de lo que se ve. Con el panel de cerca
   y plano, sí. Es lo más incierto de todo.
2. **Al tacto, un mando se enciende con el primer toque y se mueve con el segundo**
   (`utils/mandosAlTacto.js`): el paso debe contarlo así.
3. **La tarjeta y los paneles en ventana**: seguir al mando aunque su panel esté fuera del mueble.
4. **Que dé 60 fps** en el móvil de referencia con el aro latiendo.

### Tests

Una prueba recorre **todos** los tutoriales: aplica cada `meta` y comprueba que el paso se da por
hecho, que antes no lo estaba, que mandos y pines existen, que *Atrás* deja todo igual y que hay textos en
todos los idiomas. En navegador, además, que al acabar **suena algo**. Así un cambio en el
instrumento no rompe un tutorial sin que nadie se entere.

## Ordenador, tableta o móvil

**Las dos cosas: categorías con todo a la vista, y detección para lo que cambia.**

- Los tutoriales de sonido son los mismos en todas partes; lo que cambia es **la palabra**: «doble clic»
  o «doble toque», «arrastra» o «toca y luego arrastra». Se elige por **lo último que se ha usado** (ratón o
  dedo), no por el aparato: hay portátiles táctiles y tabletas con ratón.
- Los de moverse por la interfaz son dos series, *con ratón y teclado* y *con los dedos*. Se
  ven las dos, y sale primero la que corresponde.

## Catálogo

Ordenado de menos a más. Comprobado con los blueprints: todo lo de aquí tiene ya su fila y su
columna. Lo que cada tutorial prometa que se oye hay que **escucharlo** antes de escribirlo.

### A. Manejar la interfaz

| | Con ratón y teclado | Con los dedos |
|---|---|---|
| Moverse: acercarse a un panel, volver, desplazarse, bloquear la vista | ✓ | ✓ |
| Mover un mando, y moverlo fino; devolverlo a su sitio | ✓ | ✓ (encender y mover) |
| Poner y quitar un pin; los colores; leer de dónde a dónde va | ✓ | ✓ |
| Ver por dónde va la señal | ✓ | ✓ |
| Sacar un panel a su ventana | ✓ | ✓ |
| Deshacer, rehacer y reiniciar (todo, un panel, un mando) | ✓ | ✓ |
| Guardar un sonido y recuperarlo | ✓ | ✓ |
| Grabar lo que suena | ✓ | ✓ |
| Notas en los paneles | ✓ | ✓ |
| Atajos de teclado | ✓ | — |
| Conectar un teclado MIDI y asignar mandos | ✓ | ✓ si lo admite |
| Tocar juntos en una sala | ✓ | ✓ |

### B. Primeros sonidos

1. **Haz sonar un oscilador.** Subir el seno, pin al canal 1, encender, fader, mover la frecuencia.
2. **Las cuatro ondas.** Seno, triángulo, diente de sierra y pulso; la forma y la anchura.
3. **Verlo en el osciloscopio.** El mismo sonido a los ojos (pin rojo, el del osciloscopio).
4. **Dos osciladores.** Unísono, batidos, octava, quinta.
5. **Ruido.** Y su color.
6. **La salida.** Dos canales, panorama y filtro.

### C. Dar forma

1. **El filtro pasa bajos**, moviéndolo a mano sobre una sierra. 2. **El pasa altos.**
3. **Resonancia:** ruido afinado; subirla hasta que el filtro canta solo.
4. **El banco de octavas.** 5. **La envolvente:** de un sonido continuo a una nota.
6. **La envolvente que se repite sola.**

### D. Que el Synthi se mueva solo (control por voltaje)

1. **Vibrato:** oscilador 10, lento, a la frecuencia del 1. Subiéndolo, sirena.
2. **Trémolo:** el mismo, al nivel del canal. 3. **El joystick** a la altura y al filtro.
4. **Azar.** 5. **El teclado:** altura, disparo y pulsación.
6. **Portamento** con el *slew limiter*. 7. **La envolvente mueve el filtro.**

### E. Timbres

1. **Sincronizar osciladores** y construir un timbre armónico a armónico.
2. **Modulador de anillo:** 200 y 300 Hz dan 100 y 500.
3. **Frecuencia modulada:** el vibrato, acelerado hasta que se vuelve timbre. Primero con el
   oscilador 10 en rango alto, directo en la matriz de control; luego, con uno de los nueve de audio, que pasa a
   esa matriz por un canal de salida.
4. **Amplitud modulada.** 5. **Modular la anchura del pulso.**

### F. Espacio y sonido de fuera

1. **Reverberación.** 2. **Eco.** 3. **Tu voz en el Synthi** (pide el micrófono).
4. **La voz manda:** seguidor de envolvente. 5. **Canta la nota:** altura a voltaje.

### G. El secuenciador

1. **Grabar y repetir** una melodía. 2. **El reloj.** 3. **Una segunda capa.** 4. **Corregir un paso.**

### H. Recetas

Campana o gong, viento, mar, percusión, un bajo con filtro, una máquina que toca sola. Más pasos y
menos explicación: juntan lo aprendido.

## Qué aportan los manuales

| Fuente (repo de investigación) | Para |
|---|---|
| *Handbook for Synthi 100*, sección 2: dos senos, el segundo enganchado al primero; hasta seis armónicos (fig. 4) | E1 |
| — : ruido por un filtro subiendo la respuesta, luego con teclado | C3, D5 |
| — : el anillo con 200 y 300 Hz (fig. 13), y con una entrada que sube desde muy lento | E2, E4 |
| — sección 3: teclado sencillo (fig. 21), con *slew limiter*, y el complejo de campanas y ruido (fig. 23) | D5, D6, H |
| — sección 4: el secuenciador con teclados | G |
| *Educational Handbook* de Grogono (1972): diecinueve experimentos, del primer sonido al secuenciador | B, C, D, G; el orden didáctico |

- **Los números de pin del Handbook no son los de la máquina de Cuenca** (el joystick izquierdo es allí
  la fila 114, y aquí la 117), y el de Grogono es para el Synthi AKS. Se traducen **por el nombre
  del aparato**, nunca por el número.
- El Handbook cita unos *Specimen Patches* que no han aparecido en el texto de nuestro escaneo, que llega a la sección 5.
- Tienen derechos de autor: se toma la idea del ejercicio y se cita; **el texto se
  escribe de nuevo**.

## Por dónde empezar

1. **El motor con un solo tutorial**, B1, entero: aro, tarjeta, atrás, hazlo por mí, guardar y
   devolver lo que había, continuar. Con sus tests. **Carlos lo prueba en el PC y en el móvil**, y se corrige la
   manera antes de escribir más.
2. **El menú, el progreso y la primera visita**, con B entera y lo básico de A (moverse, mandos, pines).
3. **C y D.** 4. **E y F.** 5. **G, H y el resto de A.**

Cada tanda se escucha y se publica por separado. Primero en español; cuando el texto esté aprobado, los otros
seis idiomas.

## Por decidir

1. ¿Pasar al siguiente paso a mano, como se propone, o solo?
2. Tono de los textos: de tú, frases cortas. ¿Contar algo de historia del Synthi y del GME?
3. ¿Se publica la primera tanda solo en español, o se espera a los siete idiomas?
