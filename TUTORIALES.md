# Tutoriales guiados: diseño

**Estado (26-dic-2026): 57 tutoriales publicados** en ☰ → «Aprender»: los seis de la primera tanda, los seis que acaban el curso 1 (moverse, mandos, matrices, pines, averías, guardar), los siete que faltaban de las ondas, los ocho de los teclados, los nueve del secuenciador, el de afinarlo, el del Gabinete de Cuenca, los cinco que faltaban de los filtros, los seis de las envolventes y tres más del control por voltaje. Carlos aprobó el primero, «Haz sonar un
oscilador»; de los demás aún no ha dicho nada. El curso se sigue entero sin esperar (`CADENA-2.md`, A7 a A12), y lo que él diga manda sobre los siguientes. Están en `src/assets/js/tutoriales/`, solo en
español (abajo, «Lo que hay hecho»).

Quien abre la web no tiene por qué saber usar un Synthi 100. Nace mudo: para oír
algo hay que subir una onda, poner un pin, encender un canal y subir su fader, y nada
lo explica (`REVISION-PRIMERA-VISITA-2026-12.md`, punto 2). La idea es enseñarlo
**haciéndolo**, sobre el instrumento de verdad: se ilumina lo que hay que tocar, se
explica en una frase, la persona lo hace, y se le dice qué está oyendo y por qué.

## Cómo se ve

- **«Aprender»**, lo primero y en naranja en el menú rápido (☰, arriba a la derecha), y, en el menú de escritorio, Ayuda → Tutoriales. Abre un menú por
  categorías; cada tutorial, con su duración y su estado: sin empezar, a medias
  («paso 4 de 7, continuar») o hecho.
- **Primera visita (hecho, 23-dic-2026):** una nota que cuelga de ☰, «¿Primera vez aquí? Haz sonar el Synthi en tres
  minutos», que abre el primer tutorial. Se cierra y no vuelve; espera a la pregunta de recuperar la sesión y no sale con
  `?tutorial` (`tutoriales/invitacion.js`; su aspecto y sus razones, en `design/menu-rapido/LEEME.md`).
- **La portada**, en el centro y a lo grande: de qué va y los pasos que vienen.
- **Una tarjeta** que se vea a la primera, con cabecera de color (naranja lo que hay que hacer, verde lo hecho) y
  barra de avance: qué hacer, y al lograrlo, qué se oye. Con **la lista de pasos**: los hechos (al pulsar uno se
  relee lo que se aprendió), el de ahora desplegado y los que quedan. En el móvil no cabe todo: la lista está
  plegada y se abre tocando «Paso 2 de 5». Botones: *Atrás*, *Repetir*, *Hazlo por mí*, *Siguiente*, *Guardar este sonido*, *Salir*. En el móvil va en el borde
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
  id: 'quitar-agudos', curso: 'filtros', version: 1, minutos: 4,
  antes: 'primer-sonido',                                          // conviene haberlo hecho; se dice, no se exige
  fuentes: [{ libro: 'd100', paginas: [5], datos: true }],
  monta: [{ mando: 'osc/1/sawtoothLevel', poner: 0.6 }],           // lo que ya viene puesto
  pasos: [
    { id: 'filtro',     meta: { mira: 'lp/1' }, dibujo: { filtro: 'lp', corte: 0.95 } },        // solo mirar
    { id: 'pin-salida', meta: { pin: ['audio', 'lp/1', 'salida/1'] } },
    { id: 'cerrar',     meta: { mando: 'lp/1/frequency', entre: [4.8, 6.4], poner: 5.6 },
      compara: [{ mando: 'lp/1/frequency', poner: 10 }] },                                      // ir y venir
    { id: 'jugar',      meta: { mover: 'lp/1/frequency', cuanto: 1, de: 4.8, a: 9 } }
  ]
}
```

El detalle de cada campo está al principio de `catalogo.js`. **De lo montado solo se vigila lo que lleva `entre`, `es` o `pin`**:
lo que quien aprende puede mover sin estropear nada va solo con `poner`. Un paso puede llevar su propio `monta` (en «Las cuatro
ondas», bajar la onda anterior), y entonces **lo dice el texto**.

**Los valores son los que guarda el patch, no siempre los del dial**: el nivel de una onda va de 0 a 1 (0,6 es
el 6 del dial); la frecuencia y los faders, de 0 a 10. `log` es para quien tenga los faders en respuesta
logarítmica, con la que por debajo de 8 casi no se oye.

**Lo que no es un mando** también es una meta: `{ pulsa: 'tecla/upper', veces: 3 }` (o una tecla suelta, `gate/1`, `boton/runForward`), con
la fuerza, ligadas o con el otro teclado a la vez si hace falta; `{ vista: 'teclados' }`, acercarse; y `{ sinPin: [...] }`, quitar un pin. **Varias
en un paso** van en una lista (`meta: [ …, … ]`), en cualquier orden: brilla la primera que falta, y sus textos son listas también.

**Tenerlo pulsado**: `{ pulsa: 'gate/1', dura: 1 }` solo cuenta cuando lleva bajado ese segundo, y *Hazlo por mí* lo tiene ese rato. Hace falta para oír una envolvente entera.

**Las del secuenciador** (`grabado.js` lee y escribe su memoria): `{ marcha: 'stop' }` (o `forward`, `reverse`), cómo queda; `{ graba: 'gesto', cuanto, pasos, con }`, que en
la pista A haya algo que se mueva tantos voltios durante tantos pasos; `{ graba: 'notas', n, toca }`, tantas notas distintas; y `{ escribe: [60, 62], desde: 2 }`, esas notas,
una por paso. En un `monta`, `escribe` deja la secuencia ya puesta. En una lista donde se arranca, se graba y se para, brilla lo que toca ahora, y el orden cuenta.
Además, `{ paso: 7 }`, parado en ese paso; `{ marca: 4, en: 8 }`, la llave 4 puesta ahí y en ninguno de antes; y `pista: 'B'` en `graba`, para no tocar la A.
Un paso con `corre: true` solo se oye con la secuencia en marcha: si está parada, la tarjeta lo dice y ofrece arrancarla.
Si se acaba la memoria (el visor dice `ofof`) o se escribe una nota que no era, la tarjeta lo dice, con su botón.

**Las del curso 1**: `{ pin: [...], color: 'PURPLE' }`, un pin de ese color (sin `color`, vale cualquiera); `{ vista: 'osc/1' }`, ver de cerca un aparato; `{ pulsa: 'flujo/osc/1' }`, señalarlo para ver por
dónde va su señal; y `{ pulsa: 'orden/guardar' }` (o `cargar`, `grabar`, `parar`, `deshacer`), una orden al programa, venga del botón, del atajo o del menú de escritorio: brilla su botón, en la ventana.
Un paso con `quieta: true` deja la vista donde está: para cuando se toca lo mismo que en el anterior.

**La llave** no se escribe en ningún tutorial: si el Synthi está apagado, la tarjeta pide girarla antes del paso que toque, y vuelve a pedirla si se apaga a medias. Los que solo se leen no la piden.

Una sola `meta` sirve para cuatro cosas: **qué se ilumina, cuándo está hecho, qué hace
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
| `grabado.js` | Lo que hay grabado en el secuenciador: si está lo que se pide, y escribirlo |
| `ordenes.js` | Las órdenes al programa: qué avisa de cada una, qué botón la da y cómo se da sola |
| `filas.js`, `modulos.js` | El nombre de cada fila y columna de las dos matrices, y la caja de cada aparato, sacados de los blueprints |
| `dibujos.js` | Los dibujos de la tarjeta, en SVG y sin palabras: ondas con sus armónicos (también torcidas, sumadas, una sobre otra o batiendo), hasta dónde se oye, lo que hace un mando de nivel, el ruido y su color, filtro (también con su pico, una banda o ruido), banco de octavas, altura, notas de un teclado, envolventes con lo que se pulsa debajo (los cinco modos y el retardo), mapa de paneles, años |
| `guia.js` | Por qué paso se va, las fotos, atrás, repetir, reponer, lo montado, comparar, seguir otro día |
| `memoria.js` | La copia de lo que había y el progreso, en `localStorage` |
| `sitio.js`, `aro.js` | Dónde se ve lo señalado; el aro, la fila y la columna |
| `aparte.js` | Lo que cambia entre un panel y el teclado doble, que va delante del mueble y tiene su propia ventana |
| `tarjeta.js`, `menu.js`, `index.js` | La tarjeta, el menú, y todo junto |
| `entrada.js` | Abrir el menú o un tutorial: el botón, el menú de escritorio y la dirección |

- **Sin puerta** desde el 23-dic-2026 (Carlos: «No quiero que esté oculto»). `?tutorial` en la dirección abre el menú, y
  `?tutorial=primer-sonido`, ese tutorial.
- **Con la aplicación en otro idioma**, el botón, el menú y la portada dicen, en ese idioma, que los tutoriales están en español.
- **Mientras dura:** el autoguardado está en pausa (`sessionManager.pausar`), el resaltado del flujo de señal
  también (sus halos compiten con el aro) y no se puede entrar en una sala. Donde se enseña el resaltado, al revés: atiende aunque se tenga apagado, y lo encendido se queda al apartar el ratón
  (`forzar`, en `ui/signalFlowHighlighter.js`).
- **Señalar un aparato es de cerca; ver adónde va, de lejos.** De lejos los paneles son un lienzo y no oyen el ratón, así que el paso pide acercarse, y al encenderse se aleja solo para que se vean los
  dos. Los halos no se veían de lejos en ningún sitio: ahora los pinta `ui/haloLienzo.js` por encima, también fuera de los tutoriales.
- **El color elegido para los pines** es de cada uno: el tutorial empieza con los de siempre y al salir vuelve el suyo.
- **Deshacer empieza de cero** al empezar un tutorial y al salir de él: deshacer hasta antes mezclaría lo de cada uno.
- **La vista** se pone siempre en lo que deja libre la tarjeta (`navigation/detalle.js`, `ponerLibre`): el Synthi
  entero, con el mismo zoom de abrir, y el panel al que se va con el doble toque. *Hazlo por mí* va al panel entero
  si lo que hay que tocar se ve ya bastante grande; si no (el móvil), más cerca.
- **Al manejar el secuenciador, la vista va sola con la luz** (24-dic-2026), si ya está ampliada: escribir nota a nota va de la tecla al botón y vuelta, y acercarse a mano cada vez era
  pelearse con la vista. En los demás pasos la sigue llevando quien aprende.
- **El secuenciador entra en la foto del paso**: lo grabado, por qué paso va y si corre. *Atrás* y *Repetir* lo dejan parado donde estaba.
- **En el modo Ventanas** no hay a qué acercarse: el paso abre la ventana de su panel, como antes.
  La del teclado se quita de delante cuando el paso siguiente es en un panel.
- **La nota que guarda cada teclado** va en la foto del paso: sin ella, *Atrás* sonaría a otra altura. Y un tutorial puede pedir cómo se quedan
  las teclas de la pantalla (`toque: 'legato'`); al salir vuelve lo que cada uno tuviera.
- **Si se cierra la página a mitad**, al volver se pregunta: continuar en ese paso o recuperar lo que se tenía.
- **Cargar otro sonido a mitad** cambiaba el Synthi entero sin preguntar, y la tarjeta daba todo por estropeado. Ahora pregunta
  (`antesDeCargar`, en `ui/patchBrowser.js`): seguir el tutorial, o cargarlo y dejar el tutorial a medias para otro día.
- **El primer clic de ratón después de usar el dedo se perdía**: la tarjeta se repintaba al cambiar de uno a otro y se llevaba
  el botón que se estaba pulsando. Con un botón apretado, ahora espera. Era un fallo de verdad, no de la prueba.
- **En un móvil apaisado** el mapa de paneles no sale (el panel ya se ve encendido al lado), y el dato y el pie del dibujo
  pueden quedar debajo, deslizando.
- **No se carga aparte:** esbuild empaqueta sin trocear, así que va dentro de `app.js`; solo se ejecuta al pedirlo.
  Con muchos tutoriales en siete idiomas habrá que mirarlo.

**Para probarlo en navegador** (arrancan su propio servidor sobre `src/`):

    node design/tutoriales/ver.mjs <carpeta> pc       # o movil: el tutorial entero, tocando de verdad, y que haya señal
    node design/tutoriales/recorrer.mjs <carpeta> pc  # o movil, o pie: todos (o los que se digan), que la tarjeta quepa y que suene lo que dicen
    node design/tutoriales/otras.mjs <carpeta>        # modo Ventanas, sin vista híbrida, ventana de pie
    node design/tutoriales/guardar.mjs <carpeta> pc   # o movil: guardar un patch a mitad del tutorial, y cargar otro
    node design/tutoriales/probar_sitio.mjs           # que el aro caiga donde se ve el mando
    node design/tutoriales/tocar_curso1.mjs <carpeta> pc  # o movil, pie: el curso 1 con las manos (rueda, pellizco, arrastres, menús, guardar y grabar)
    node design/tutoriales/tocar_teclados.mjs <carpeta>  # o movil, pie, ventanas: teclas, pulsadores y la palanca, tocados de verdad
    node design/tutoriales/tocar_secuenciador.mjs <carpeta>  # igual: palancas, botones, el joystick mientras graba, y escribir nota a nota
    node design/tutoriales/tocar_envolventes.mjs <carpeta>  # o movil, pie: hace con las manos lo que pide cada paso; vale para otros, diciendo cuáles
    node design/tutoriales/publicado.mjs <carpeta> pie teclado-altura  # lo mismo en la web publicada (pc, movil, pie; WEB=otra dirección)
    node design/tutoriales/medir_teclados.mjs         # los números de los que salen los textos de los teclados
    node design/tutoriales/medir_secuenciador.mjs     # y los del secuenciador
    node design/tutoriales/medir_filtros.mjs          # y los de los filtros; con un trozo del nombre, solo esa parte
    node design/tutoriales/medir_ondas.mjs            # y los de las ondas, igual
    node design/tutoriales/medir_envolventes.mjs      # y los de las envolventes; por partes, que entero gasta mucha memoria

### Tests

`tests/tutoriales/`. Una prueba (`catalogo.test.js`) recorre **todos** los tutoriales: aplica cada `meta` y comprueba que el paso se da por
hecho, que antes no lo estaba, que lo montado está, que comparar va y vuelve, que las fuentes están completas, que mandos y pines existen, que *Atrás* deja todo igual y que hay textos en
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

Carlos dio por bueno el primero el 23-dic-2026 y pidió el curso entero: manejar el Synthi, conocerlo como objeto
histórico, la teoría básica (ondas, filtros, síntesis), lo que viene en los manuales, diciéndolo, y lo difícil
(envolventes, secuenciador). Son **diez cursos y 73 tutoriales**, más las obras y los retos. Cada curso va de menos a más y se puede
entrar por cualquiera; dentro, cada tutorial dice cuál conviene haber hecho antes, sin obligar.

Nivel: ● para cualquiera, ●● con lo básico hecho, ●●● para quien quiere más. **M** = sale de un manual (abajo).
Todas las filas, columnas y mandos que hacen falta existen ya, comprobado con los blueprints y `sala/mandos.js`;
y los que no son mandos (teclas, pulsadores, botones del secuenciador) también se pueden pedir.
**Lo que cada uno prometa que se oye hay que medirlo antes de escribirlo, y Carlos lo escucha antes de publicarlo.**

### 1. Conocer el Synthi

| | Tutorial | Qué se aprende | |
|---|---|---|---|
| 1.1 | **Una vuelta por el Synthi** *(hecho)* | Qué hay en cada uno de los siete paneles, solo mirando | ● |
| 1.2 | **Haz sonar un oscilador** *(hecho)* | El camino del sonido: oscilador, pin, canal | ● |
| 1.3 | **Moverte** *(hecho)* | Acercarse, volver, desplazarse. Uno solo: los textos cambian según se use el ratón o los dedos | ● |
| 1.4 | **Los mandos** *(hecho)* | Deprisa y fino, devolverlos a su sitio, deshacer | ● |
| 1.5 | **Las dos matrices** *(hecho)* | A la izquierda lo que suena, a la derecha lo que manda. Leer una fila y una columna | ● |
| 1.6 | **Los pines y sus colores** *(hecho)* | Cada color es una resistencia: el mismo pin deja pasar más o menos | ●● M |
| 1.7 | **Seguir la señal: «¿Por qué no suena?»** *(hecho)* | El resaltado del flujo, los voltímetros y el osciloscopio: por qué no suena | ● |
| 1.8 | **Guardar y grabar** *(hecho)* | Un sonido, para volver a él; y lo que suena, a un fichero | ● |

### 2. La máquina y su historia

Se mira más que se toca, pero **cada uno acaba haciendo sonar algo**: no son páginas de texto.

| | Tutorial | Qué se aprende | |
|---|---|---|---|
| 2.1 | **De Londres a Cuenca** *(hecho)* | EMS, el VCS3 de 1969, el Synthi 100 de 1971; el cierre de EMS en 1979 y el de Cuenca, hecho por Datanomics y muy cambiado | ● M |
| 2.2 | Por qué pines y no cables | 7.200 cruces entre las dos matrices, y qué se gana y qué se pierde | ● M |
| 2.3 | Qué lleva dentro | Lo analógico y lo digital conviviendo: muelles, una línea de retardo por cubos, una memoria | ●● M |
| 2.4 | Lo que cambió en 1982 | El de Cuenca no es el de 1971: qué se rehizo | ●● M |
| 2.5 | **El Gabinete de Cuenca** *(hecho)* | Cómo empezó, quién pasó por él, el cierre, el rescate de la Universidad de Castilla-La Mancha y la restauración. Con enlaces. De `module_research/gabinete/NOTAS.md` | ● |

### 3. El sonido y las ondas

| | Tutorial | Qué se aprende | |
|---|---|---|---|
| 3.1 | **Qué es un sonido** *(hecho)* | Vibrar: altura y volumen, vistos en el osciloscopio | ● |
| 3.2 | **Hasta dónde oyes** *(hecho)* | Bajar hasta que el tono se vuelve golpes, y subir hasta que desaparece | ● M |
| 3.3 | **Fuerte y flojo** *(hecho)* | Por qué el oído no mide como un voltímetro | ● M |
| 3.4 | **Las cuatro ondas** *(hecho)* | Seno, triángulo, sierra y pulso: verlas y oírlas | ● |
| 3.5 | **De qué está hecho el timbre** *(hecho)* | Por qué una sierra suena más rica que un seno | ●● M |
| 3.6 | **Torcer la onda** *(hecho)* | Simetría del seno y anchura del pulso | ●● M |
| 3.7 | **Dos osciladores** *(hecho)* | Unísono, batidos, octava, quinta | ● |
| 3.8 | **El ruido** *(hecho)* | Todas las frecuencias a la vez, y su color | ● M |

### 4. Los filtros

| | Tutorial | Qué se aprende | |
|---|---|---|---|
| 4.1 | **Quitar agudos** *(hecho)* | El pasa bajos sobre una sierra | ● |
| 4.2 | **Quitar graves** *(hecho)* | El pasa altos; los dos juntos dejan una banda | ● |
| 4.3 | **La resonancia** *(hecho)* | Una joroba en el corte, hasta que el filtro canta solo | ●● M |
| 4.4 | **Buscar los armónicos** *(hecho)* | Un filtro estrecho recorre el sonido y los va sacando de uno en uno | ●● M |
| 4.5 | **Ruido afinado** *(hecho)* | Viento y silbidos: tocar una melodía con ruido | ●● M |
| 4.6 | **El banco de octavas** *(hecho)* | Ocho bandas fijas, y para qué sirve si ya hay filtros | ●● M |

### 5. Las envolventes

| | Tutorial | Qué se aprende | |
|---|---|---|---|
| 5.1 | **De un pitido a una nota** *(hecho)* | Qué es una envolvente; el pulsador manual | ● M |
| 5.2 | **Ataque, caída, sostenido y extinción** *(hecho)* | Los cuatro mandos, uno a uno: percutido, soplado, frotado | ● |
| 5.3 | **El retardo** *(hecho)* | El tiempo de antes, y dos envolventes que entran por turnos | ●● |
| 5.4 | **La que se repite sola** *(hecho)* | Los modos del selector, uno a uno | ●● M |
| 5.5 | **Mover otra cosa con ella** *(hecho)* | La envolvente al filtro y a la altura: el trapecio como voltaje | ●● M |
| 5.6 | **Mandar en la envolvente** *(hecho)* | Que un voltaje cambie sus tiempos: notas graves más largas | ●●● M |

### 6. Que el Synthi se mueva solo: el control por voltaje

| | Tutorial | Qué se aprende | |
|---|---|---|---|
| 6.1 | **Un mando que se mueve solo** *(hecho)* | Qué es el control por voltaje, con el osciloscopio delante | ● M |
| 6.2 | **Vibrato y sirena** *(hecho)* | Un oscilador lento a la altura de otro | ● M |
| 6.3 | **Trémolo** *(hecho)* | El mismo, al volumen del canal | ● M |
| 6.4 | **El joystick** *(hecho)* | Dos cosas con una mano: altura y filtro | ● |
| 6.5 | Los teclados *(hechos, en su propio curso, abajo)* | Altura, disparo y pulsación: tres voltajes distintos | ●● M |
| 6.6 | **El azar** *(hecho)* | Voltajes al azar: cuánto saltan, con qué prisa y a trompicones. El ruido muy lento, aparte: falta | ●● M |
| 6.7 | **De una nota a otra, resbalando** *(hecho, en «Los teclados»)* | El *slew limiter*: portamento. Falta que dependa de lo fuerte que se toque: medido, se nota muy poco | ●● M |

**Los teclados** (curso propio en el menú, 24-dic-2026). En vez de un solo 6.5, uno por orden:

| | Tutorial | Qué se aprende | |
|---|---|---|---|
| T.1 | **El teclado manda la altura** *(hecho)* | Un teclado no suena: da órdenes. La altura se queda al soltar | ● M |
| T.2 | **Que cada nota empiece y acabe** *(hecho)* | El disparo y la envolvente, y por qué uno tiene memoria y el otro no | ●● M |
| T.3 | **Flojo y fuerte** *(hecho)* | La fuerza, al volumen, al revés y a un filtro | ●● M |
| T.4 | **Ligar o atacar** *(hecho)* | La palanca de cada teclado | ●● M |
| T.5 | **De una nota a otra, resbalando** *(hecho)* | 6.7 | ●● M |
| T.6 | **Dos teclados, dos voces** *(hecho)* | El montaje del Handbook para empezar (fig. 21), sin la fuerza | ●● M |

Lo de los teclados que es del curso 9, grabar lo que se toca (9.3), se queda allí: sin el secuenciador no hay nada que enseñar.

### 7. Maneras de hacer síntesis

| | Tutorial | Qué se aprende | |
|---|---|---|---|
| 7.1 | Sustractiva | Partir de mucho y quitar: oscilador, filtro y envolvente | ●● |
| 7.2 | Aditiva | Partir de senos y sumar: un timbre armónico a armónico | ●● M |
| 7.3 | Sincronizar | Un oscilador obliga a otro a empezar de nuevo | ●● M |
| 7.4 | Anillo | 200 y 300 Hz entran, 100 y 500 salen | ●● M |
| 7.5 | Amplitud modulada | El trémolo, acelerado hasta que se vuelve timbre | ●●● M |
| 7.6 | Frecuencia modulada | El vibrato, acelerado: directo, y pasando por un canal de salida | ●●● M |
| 7.7 | Modular la anchura del pulso | Un oscilador que parece varios | ●● |
| 7.8 | El que se escucha a sí mismo | Realimentar con cuidado: del orden al caos | ●●● |

### 8. Espacio y sonido de fuera

| | Tutorial | Qué se aprende | |
|---|---|---|---|
| 8.1 | **La salida** *(hecho)* | Dos canales, panorama y filtro del canal | ● |
| 8.2 | **La reverberación de muelle** *(hecho)* | Un muelle de verdad, y su sitio en la cadena | ● M |
| 8.3 | **El eco** *(hecho)* | Repeticiones, y hasta dónde se puede realimentar | ●● |
| 8.4 | **El sonido que gira** *(hecho)* | El mismo sonido a cada lado, y el volumen de los dos canales al revés uno del otro, con un oscilador o una envolvente: Pan no se mueve por voltaje | ●● M |
| 8.5 | **Tu voz en el Synthi** *(hecho)* | El micrófono, por el filtro y por el anillo; y un aviso si no llega | ●● M |
| 8.6 | **La voz manda** *(hecho)* | El seguidor de envolvente: hablar y que el filtro se abra, o se cierre; lo que suena es un oscilador | ●●● M |
| 8.7 | **Canta la nota** *(hecho)* | El conversor de altura a voltaje: un oscilador canta tu nota, a pasos más cortos, a dos voces, y se calla contigo | ●●● M |

### 9. El secuenciador

Es lo más difícil del instrumento: por eso va despacio y con un tutorial entero solo para entenderlo.

| | Tutorial | Qué se aprende | |
|---|---|---|---|
| 9.1 | **Una grabadora de gestos** *(hecho)* | No graba sonido: graba voltajes, paso a paso. Lo mismo mueve la altura que un filtro | ●● M |
| 9.2 | **El reloj** *(hecho)* | Sin su pin no corre nada. Parar, avanzar, volver, al revés | ●● M |
| 9.3 | **Graba una melodía** *(hecho)* | El «montaje típico» del Handbook, paso a paso | ●● M |
| 9.4 | **Escribir sin tocar** *(hecho)* | Paso a paso, nota a nota, el «Campanero» | ●● M |
| 9.4b | **Atrapa el azar** *(hecho)* | Grabar lo que nadie ha tocado, para que se repita igual | ●● M |
| 9.5 | **Corregir un paso** *(hecho)* | Encontrarlo, cambiarlo y no estropear los demás | ●● M |
| 9.6 | **Otra capa encima** *(hecho)* | Grabar el filtro mientras suena la melodía | ●●● M |
| 9.7 | **Que se repita sola** *(hecho)* | La cuarta llave devuelve la secuencia al principio | ●●● M |
| 9.8 | **Relojes raros** *(hecho)* | Un oscilador, dos a la vez o el azar, llevando el compás | ●●● M |

### 10. Afinar y calibrar

Idea de Carlos (23-dic-2026): aprender a poner a punto el Synthi como enseña su manual. **Lo que importa es el
fondo, no la cifra**: el Handbook dice «alrededor de 9», y en la máquina de verdad el punto exacto depende de cómo esté
calibrada ese día. Por eso aquí el paso se da por hecho **cuando la octava suena afinada**, no cuando el mando marca un número;
y el tutorial empieza con el mando movido, para que haya algo que afinar.

| | Tutorial | Qué se aprende | |
|---|---|---|---|
| 10.1 | Afinar un oscilador | Con el frecuencímetro y de oído, hasta que los batidos se paran | ● |
| 10.2 | **Afinar la octava** *(hecho)* | El *pitch spread* del teclado: se toca una octava y se ajusta hasta que lo es. La nota que no se mueve, que aquí es la más grave. Y al final, cuartos de tono | ●● M |
| 10.3 | **Los dos teclados, de acuerdo** *(hecho)* | Los dos afinados entre sí, y comprobados de punta a punta | ●● M |
| 10.4 | Octavas que no lo son | Lo mismo, a propósito: un teclado en cuartos de tono, o al revés | ●● M |
| 10.5 | **Afinar el secuenciador** *(hecho)* | Primero que la nota no baile; luego, que los intervalos sean los que son | ●●● M |
| 10.6 | Cómo se ajustaba por dentro | El procedimiento del taller en 1982: cinco voltios en la nota más alta y cero en la más baja, y los tornillos que aquí no hay | ●●● M |

### Obras

**Hecha la primera, «Viento y mar»** (`viento-y-mar`, 27-dic-2026), con su curso, `obras`, el último del menú: el mar (dos pines), la ola, las olas desiguales, el viento que silba, las rachas y acercarse a la orilla.

**Y la segunda, «Campana y gong»** (`campana-y-gong`, 27-dic-2026): un golpe a mano, el metal que pone el anillo, un campanero al azar, la sala, un gong de vez en cuando, y de campana a gong con un solo mando.

**Y la tercera, «Un bajo que se contesta»** (`un-bajo-que-se-contesta`, 27-dic-2026): tres notas y un silencio, dos alturas, el eco enfrente, que espere su turno, otra voz, y que insista.

Las pidió Carlos el 25-dic-2026: una sección propia en el menú, con **patches de interés musical creados para esto**, no ejercicios. Él los probará después, por si hay que afinarlos.

- **De menos a más**: el primero, con pocas cosas; el último, uno complejo que llene la máquina. De seis a ocho.
- **Se montan en el propio tutorial**, desde el Synthi vacío, y **suena algo que merece la pena cuanto antes**: cada paso se oye.
- **Cada cosa que se pone dice para qué sirve en ese sonido y por qué va ahora y no antes**: el orden de quien lo inventa, no el del panel.
- Al acabar, qué mover para hacerlo propio, y *Guardar este sonido*.
- De partida, por si valen: **viento y mar**, **campana y gong**, un paisaje que cambia solo muy despacio, un bajo con eco que se contesta, un coro de osciladores que se desafina y se junta, un pulso
  que se deforma, y **una máquina que toca sola**, con el azar y el secuenciador. No repetir los sonidos de ejemplo que ya hay (`sonidos/`).
- Medidos como los demás y, lo que solo dice el oído, a la lista de escucha.

### Retos

También del 25-dic-2026: **pedir algo y comprobar si está bien**, sin luces que digan dónde, después de algunos tutoriales o cerrando un curso.

- Primero, sencillos: «haz que suene un oscilador por el canal 2», «que la nota dure dos segundos y se apague sola», «quítale los agudos». Luego, montar un patch pequeño entero.
- **Vale cualquier solución buena**, no solo una lista de mandos: se comprueba lo que el Synthi hace (qué llega a dónde, y si hace falta, midiendo lo que suena).
- Si no está bien, **dice qué falta sin decir cómo se hace**. Pistas, solo si se piden, cada una algo más clara; y al final, la solución.
- También al revés: suena algo y hay que conseguirlo igual.
- No se puntúa ni se bloquea nada: se marca como hecho y se puede repetir.

## Lo que viene en los manuales, dicho en la tarjeta

Los marcados con M llevan su **procedencia a la vista**, en la portada y al acabar: «Sale del experimento 9 del
*Educational Handbook* de Peter Grogono (EMS, abril de 1972)». Es un campo del tutorial (`fuentes`: libro y páginas; el año va en el nombre del libro), no una
frase suelta, y un test exige que esté completo.

| Fuente (repo de investigación) | Para |
|---|---|
| *Educational Handbook* (1972), exp. 1 sonoridad, 3 percepción de la frecuencia, 4 timbre | 3.2, 3.3, 3.5, 3.6 |
| — exp. 5 análisis de frecuencias, 6 y 7 ruido y ruido filtrado | 3.8, 4.3, 4.4, 4.5 |
| — exp. 2 envolventes, 8 voltaje del trapecio, 9 control por voltaje | 5.1, 5.5, 6.1, 6.2, 6.3, 8.4 |
| — exp. 10 campanas, 11 reverberación | obra de la campana, 8.2 |
| — exp. 12 teclado, 13 secuenciador, 14 los dos juntos, 16 sonido de fuera | 6.5, 9.3, 9.6, 8.5 |
| *Handbook for Synthi 100*, secc. 1: pines y las 7.200 conexiones | 1.6, 2.2 |
| — secc. 2: senos enganchados y armónicos (fig. 4), anillo (figs. 13 a 18), filtros (fig. 6), envolventes (fig. 11), banco | 7.2, 7.3, 7.4, 4.x, 5.x |
| — secc. 3: ruido lento, teclado (figs. 21 a 23), azar (fig. 25), *slew* (fig. 26) | 6.5, 6.6, 6.7, obra de la campana |
| — secc. 4 (PDF 81 a 83): cómo funciona el secuenciador y «A Typical Arrangement» | 9.1 a 9.7 |
| — secc. 3 (PDF 60 a 62): afinar los teclados (el libro lo hace desde el fa sostenido central; en Cuenca los 0 V están en la nota más grave, manual de 1982, secc. 23); secc. 4 (PDF 83): afinar el secuenciador | 10.2 a 10.5 |
| — secc. 5: seguidores de envolvente y altura a voltaje | 8.6, 8.7 |
| Manual técnico D100 (1982); el ajuste de osciladores y teclados, secc. 3 y 23, ya afinadas a vista | 2.3, 2.4, 10.6 |
| Tesis de Frances Morgan (RCA, 2020): el origen, PDF 25 y 114; el cierre de EMS y el de Cuenca, PDF 26 | 2.1 |

- **Los números de pin del Handbook no son los de Cuenca** (el joystick izquierdo es allí la fila 114, y aquí la 117), y
  Grogono escribe para el Synthi AKS, que tiene otros aparatos. Se traducen **por el nombre**, nunca por el número, y la
  tarjeta dice «adaptado» cuando lo está.
- **La página que se cite se afina antes a vista** en el repo de investigación. Hoy, del Handbook, lo están la portada y las PDF 10, 11, 57 y 78.
- **El *Handbook for Synthi 100* es el manual de uso del de Cuenca** (lo recordó Carlos, 23-dic-2026): escrito a máquina, con la
  portada de Datanomics y lleno de ejemplos para aprender. **Es la primera fuente a mirar para cada tutorial**; Grogono, después.
  Su texto viene de EMS: en números de pin y en electrónica, manda el manual técnico de 1982.
- Tienen derechos de autor: se toma la idea del ejercicio y se cita; **el texto se escribe de nuevo**.

## Lo que le falta al motor

Los puntos 1, 2, 3, 5, 6, 9, 10 y 11 están **hechos** (tanda 1), y el 4 y el 7, con los teclados. Queda el 8, que para afinar los teclados no
ha hecho falta: aquí el mismo mando da siempre los mismos cents, así que se mira el mando, con una holgura de unos pocos. Hará falta para afinar
algo que se pueda conseguir de varias maneras (10.1). En «Dos osciladores» (3.7) tampoco: el primero se queda quieto y se vigila, así que basta con mirar el mando del segundo.

| | Qué | Para |
|---|---|---|
| ✓ 1 | **Pasos de mirar** (`mira`): brilla algo, se explica, y se pasa con *Siguiente*. Un mando, un módulo entero o un panel | Cursos 1 y 2, y presentar cada aparato |
| ✓ 2 | **Empezar con lo ya sabido puesto** (`monta`): un tutorial de filtros no puede repetir los cinco pasos del primero. La portada dice qué viene montado | Todos desde el 3 |
| ✓ 3 | **Todas las filas y columnas** por su nombre | Todos |
| ✓ 4 | **Varias cosas en un paso**, y quitar un pin | 3.7, 5.2, 7.2 |
| ✓ 5 | **Comparar**: un botón que va y viene entre antes y ahora | 3.4, 4.1, 1.6 |
| ✓ 6 | **Dibujos** en la tarjeta, propios y en SVG: una onda, sus armónicos, lo que quita un filtro, la forma de una envolvente | Cursos 3, 4, 5 y 7 |
| ✓ 7 | **Lo que no es un mando**: tocar una tecla, los pulsadores de las envolventes, los botones del secuenciador, la vista; y el color de un pin, el recorrido de una señal y las órdenes al programa | Curso 1, 5.1, 6.5 y todo el 9 |
| 8 | **Metas que se miden, no que se leen**: «la octava está afinada», con holgura en cents, valga lo que valga el mando | Lo que quede del 10 |
| ✓ 9 | **La procedencia** (`fuente`) y **«conviene antes»** (`antes`) | Todos |
| ✓ 10 | **El menú**: los cursos, con lo hecho, lo que está a medias y la duración | Con la primera tanda |
| ✓ 11 | **«Guardar este sonido»** en la tarjeta (abajo) | Todos |

El sonido se comprueba solo en lo que se puede medir: que haya señal, qué frecuencia y que un cambio se note en el espectro.
Si es bonito o si se entiende, lo dice Carlos.

### Guardar en cualquier momento, y saber siempre por dónde se va

Lo pide Carlos (23-dic-2026):

- **Guardar un patch a mitad**: desde el menú ☰ y desde la propia tarjeta, con un nombre ya propuesto («Las cuatro ondas,
  paso 3»). El tutorial sigue en su paso. Comprobado con `design/tutoriales/guardar.mjs`.
- **Por dónde se va, siempre a la vista:** en el menú, cada curso con sus hechos de cuántos, y cada tutorial con su estado y
  «Vas por el paso 4 de 5». Se puede dejar uno a medias y empezar otro: cada uno recuerda su sitio. El menú se abre también a
  mitad de un tutorial.
- El progreso vive en ese navegador. Llevarlo a otro aparato, con exportar e importar, si alguien lo echa en falta.

## Por dónde empezar

1. *(Hecho y aprobado, 23-dic-2026.)* **El motor con un solo tutorial**, 1.2.
2. *(Hecha, 23-dic-2026; pendiente de Carlos.)* **Tanda 1, la que enseña si el formato aguanta:** del motor, 1, 2, 3, 5, 6, 9, 10 y 11; y cinco tutoriales, uno de
   cada clase: 1.1 (mirar), 3.4 (teoría con dibujos), 4.1 (filtro), 6.2 (de manual, citado) y 2.1 (historia).
   **Carlos los prueba** antes de seguir en serie.
3. **Tanda 2:** lo que queda de 1 y 3 (la invitación de la primera visita ya está). **Aquí ya hay algo que se podría publicar**, con sus siete idiomas.
   *(Antes de la tanda 2, por encargo de Carlos: los teclados y del 9.1 al 9.4, hechos el 24-dic-2026, y el resto del curso 9.)*
4. **Tanda 3:** 4 y 5. **Tanda 4:** 6 y 8. **Tanda 5:** 7. **Tanda 6:** 9 y 10. **Tanda 7:** lo que quede de 2. Las obras y los retos, detrás de la 4.

**Cada tanda, una conversación, y de una en una.** Al acabarla: tests verdes, web de prueba al día, y a escuchar. Los
textos se traducen cuando estén aprobados en español, por tandas.

## Decidido (Carlos, 23-dic-2026)

1. Al paso siguiente se pasa **a mano**, no solo.
2. Los textos, **de tú y en frases cortas**, con alguna frase suelta de historia del Synthi o del Gabinete. Solo datos
   que estén en la documentación; nada inventado, y con la fuente apuntada en `textos/es.js`.
3. De momento, los textos en español. Se publican sin esperar a los otros seis.
4. **De quién es este Synthi se dice desde el primero** (Carlos, 24-dic-2026): es el del Gabinete de Música Electroacústica de Cuenca, custodiado en la Universidad de Castilla-La Mancha y
   recuperado por Fuzzy Gab. Siempre que se hable de historia, y con enlaces, que se abren en otra pestaña (`enlaces`, en `catalogo.js`). También, que los manuales son los que se conservan del Gabinete.
5. El primero, dado por bueno; ahora, el curso entero, con lo sencillo y lo difícil, y **diciendo de qué manual y de qué
   año sale** lo que venga de uno.
