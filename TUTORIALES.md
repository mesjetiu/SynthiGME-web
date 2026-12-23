# Tutoriales guiados: diseño

**Estado (23-dic-2026): hecho el primer paso, sin publicar.** El motor y un tutorial entero, «Haz
sonar un oscilador» (B1), en `src/assets/js/tutoriales/`, solo en español y solo para quien lo pide
en la dirección (abajo, «Lo que hay hecho»). Falta que Carlos lo pruebe en el PC y en el móvil antes de
escribir más. Ese mismo día lo probó: funciona todo, y pidió una tarjeta más vistosa e informativa, señales más
llamativas y que cada paso empiece con el Synthi entero (hecho). El menú, la primera visita y los demás tutoriales están sin empezar.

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
- **La portada**, en el centro y a lo grande: de qué va y los pasos que vienen.
- **Una tarjeta** que se vea a la primera, con cabecera de color (naranja lo que hay que hacer, verde lo hecho) y
  barra de avance: qué hacer, y al lograrlo, qué se oye. Con **la lista de pasos**: los hechos (al pulsar uno se
  relee lo que se aprendió), el de ahora desplegado y los que quedan. En el móvil no cabe todo: la lista está
  plegada y se abre tocando «Paso 2 de 5». Botones: *Atrás*, *Repetir el paso*, *Hazlo por mí*, *Siguiente*, *Salir*. En el móvil va en el borde
  que no tape lo que hay que tocar.
- **Cada paso empieza con el Synthi entero** y lo que hay que tocar brillando en su sitio, con un aro del que
  salen ondas: así se aprende dónde está cada cosa. **Se acerca quien aprende**; la tarjeta dice cómo y, ya de
  cerca, qué hacer. Solo *Hazlo por mí* acerca la vista (Carlos, 23-dic-2026). Si lo que brilla se pierde de
  vista, «¿Dónde está?» vuelve al Synthi entero.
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
    { id: 'subir-seno',  meta: { mando: 'osc/1/sineLevel', entre: [0.3, 1], poner: 0.6 } },
    { id: 'pin-salida',  meta: { pin: ['audio', { osc: 1, salida: 'sineSaw' }, { canal: 1 }] } },
    { id: 'encender',    meta: { mando: 'salida/1/power', es: true } },
    { id: 'subir-fader', meta: { mando: 'salida/1/level', entre: [4, 10], poner: 6, log: { entre: [8, 10], poner: 9 } } },
    { id: 'jugar',       meta: { mover: 'osc/1/frequency', cuanto: 0.1, de: 5, a: 7 } }
  ]
}
```

**Los valores son los que guarda el patch, no siempre los del dial**: el nivel de una onda va de 0 a 1 (0,6 es
el 6 del dial); la frecuencia y los faders, de 0 a 10. `log` es para quien tenga los faders en respuesta
logarítmica, con la que por debajo de 8 casi no se oye. Una sola `meta` sirve para cuatro cosas: **qué se ilumina, cuándo está hecho, qué hace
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

### Lo que era incierto, resuelto

1. **El aro en el modo zoom: se puede, también de lejos y en marcha.** La caja del elemento no sirve (en el
   panel 7, de lejos, se va entre 10 y 17 px), pero la cuenta con la que pinta el lienzo sí:
   `tutoriales/sitio.js` la usa (`enVentana`), con el pupitre en perspectiva y lo que sobresalen los mandos del
   panel 7. Con el panel en ventana, en el modo Ventanas o sin la vista híbrida, manda la caja. Comprobado contra
   la imagen, no contra la cuenta: `design/tutoriales/probar_sitio.mjs` fotografía, mueve el mando, vuelve a
   fotografiar y compara dónde ha cambiado.
2. **Al tacto, encender con un toque y mover con el segundo**: lo cuentan los textos (`dedo` / `raton`), según lo
   último que se haya usado. Los pines, igual: el primer toque señala y el segundo pone.
3. **Los paneles en ventana**: el aro sigue al mando y el paso trae su ventana delante.
4. **60 fps en el móvil de referencia: sin medir.** El aro y sus ondas solo se mueven con `transform` y `opacity`,
   y las ondas se quitan mientras se toca el Synthi.

### Lo que hay hecho

| Fichero de `tutoriales/` | Qué hace |
|---|---|
| `catalogo.js`, `textos/es.js` | Los tutoriales, como datos, y sus textos con la fuente de cada dato histórico |
| `metas.js` | Una meta sobre el Synthi: qué es, si está hecha, hacerla |
| `guia.js` | Por qué paso se va, las fotos, atrás, repetir, reponer, seguir otro día |
| `memoria.js` | La copia de lo que había y el progreso, en `localStorage` |
| `sitio.js`, `aro.js` | Dónde se ve lo señalado; el aro, la fila y la columna |
| `tarjeta.js`, `index.js` | La tarjeta, y todo junto |
| `entrada.js` | La puerta provisional |

- **La puerta provisional:** `?tutorial` en la dirección enseña el botón «Aprender» en la barra rápida (se
  recuerda en ese navegador), `?tutorial=primer-sonido` además lo abre, y `?tutorial=0` lo olvida. Sin eso, nadie ve nada.
- **Mientras dura:** el autoguardado está en pausa (`sessionManager.pausar`), el resaltado del flujo de señal
  también (sus halos compiten con el aro) y no se puede entrar en una sala.
- **Deshacer empieza de cero** al empezar un tutorial y al salir de él: deshacer hasta antes mezclaría lo de cada uno.
- **La vista** se pone siempre en lo que deja libre la tarjeta (`navigation/detalle.js`, `ponerLibre`): el Synthi
  entero, con el mismo zoom de abrir, y el panel al que se va con el doble toque. *Hazlo por mí* va al panel entero
  si lo que hay que tocar se ve ya bastante grande; si no (el móvil), más cerca.
- **En el modo Ventanas** no hay a qué acercarse: el paso abre la ventana de su panel, como antes.
- **Si se cierra la página a mitad**, al volver se pregunta: continuar en ese paso o recuperar lo que se tenía.
- **No se carga aparte:** esbuild empaqueta sin trocear, así que va dentro de `app.js`; solo se ejecuta al pedirlo.
  Con muchos tutoriales en siete idiomas habrá que mirarlo.

**Para probarlo en navegador** (arrancan su propio servidor sobre `src/`):

    node design/tutoriales/ver.mjs <carpeta> pc       # o movil: el tutorial entero, tocando de verdad, y que haya señal
    node design/tutoriales/otras.mjs <carpeta>        # modo Ventanas, sin vista híbrida, ventana de pie
    node design/tutoriales/probar_sitio.mjs           # que el aro caiga donde se ve el mando

### Tests

`tests/tutoriales/`. Una prueba (`catalogo.test.js`) recorre **todos** los tutoriales: aplica cada `meta` y comprueba que el paso se da por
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

1. *(Hecho, falta que lo pruebe Carlos.)* **El motor con un solo tutorial**, B1, entero: aro, tarjeta, atrás, hazlo por mí, guardar y
   devolver lo que había, continuar. Con sus tests. **Carlos lo prueba en el PC y en el móvil**, y se corrige la
   manera antes de escribir más.
2. **El menú, el progreso y la primera visita**, con B entera y lo básico de A (moverse, mandos, pines).
3. **C y D.** 4. **E y F.** 5. **G, H y el resto de A.**

Cada tanda se escucha por separado. Primero en español; cuando el texto esté aprobado, los otros seis idiomas, y
entonces se publica.

## Decidido (Carlos, 23-dic-2026)

1. Al paso siguiente se pasa **a mano**, no solo.
2. Los textos, **de tú y en frases cortas**, con alguna frase suelta de historia del Synthi o del Gabinete. Solo datos
   que estén en la documentación; nada inventado, y con la fuente apuntada en `textos/es.js`.
3. De momento, los textos en español. **No se publica hasta tener los siete idiomas.**
