# Cabeceras fijas de las matrices 5 y 6 y luz de fila y columna

Idea y decisiones de Carlos (13-dic-2026), hecho el mismo día. Código: `src/assets/js/ui/cabecerasMatriz.js`.

## Qué hace

- **Modo «cabeceras fijas»** (puesto de serie desde el 25-dic-2026; antes, apagado, se guarda en
  `synthigme-cabeceras-fijas`). Al ampliar o desplazar una matriz, cuando se
  sale de la pantalla por arriba o por la izquierda, los rótulos de las columnas
  (arriba) y de las filas (izquierda) se quedan pegados al borde visible, siempre
  dentro de la matriz, como las cabeceras fijas de una hoja de cálculo. Una
  esquina con el título («AUDIO SIGNALS», «CONTROL VOLTAGES») tapa el cruce.
  Despegadas de su sitio llevan una sombra que las separa de los pines.
- Las franjas **tapan los pines** que quedan debajo y no dejan tocarlos (el
  precio del modo, aceptado por Carlos). Un clic en ellas no pone nada.
- Funciona en el **modo PiP** (la ventana ampliada y corrida fuera de la
  pantalla, que es como se «desplaza» una PiP: no tiene paneo interno) y en el
  **modo «general con zoom»**. En la vista general sin zoom las franjas no se
  mueven.
- **Se pone y se quita** desde el menú contextual de los paneles 5 y 6
  («Fijar cabeceras de la matriz» / «Soltar…») y con un **botón** en la esquina
  de arriba a la izquierda de cada matriz, siempre pegado a la esquina visible,
  con el modo puesto o sin él; mide unos 28 px en pantalla a
  cualquier zoom (entre 8 y 22 px del panel). Afecta a las dos matrices a la vez.
- **Luz de fila y columna**: la fila y la columna del pin bajo el puntero (o el
  último tocado con el dedo) se iluminan en ámbar sobre los rótulos. Va **con el
  modo puesto y sin él**: sin el modo se ve sobre los rótulos en su sitio, y
  ayuda igual al pasar por la matriz sin zoom. Se apaga al salir de la rejilla.
  Y, más suave, **por la rejilla, en ángulo** (Carlos, 13-dic-2026): la
  columna del pin desde las cabeceras de arriba hasta él y su fila desde las de
  la izquierda hasta él, para ver la coordenada completa. Primero se probó la
  cruz entera, que cruzaba toda la matriz; Carlos la prefirió en ángulo, solo
  hacia los rótulos. Con el modo puesto, las franjas la tapan donde están.

## Cómo está hecho

- Los rótulos van a trazos en el fondo vectorial (`panel5_bg.svg`,
  `panel6_bg.svg`, viewBox 210×210 mm para un panel de 760 px). Cada franja es
  un `<div>` con `overflow: hidden` y, dentro, una `<img>` del mismo SVG entero,
  corrida a su trozo. Las imágenes se cargan al poner el modo la primera vez.
  Nítidas a cualquier escala, como el fondo.
- Bordes medidos sobre el SVG (iguales en los dos paneles), cada uno en el canto
  exterior del trazo de su línea, para que la línea quede dentro de la franja:
  arriba y 23,89 mm (+0,13), izquierda x 24,44 (+0,13), última fila y 192,24
  (+0,185), fin de las filas x 196,06 (+0,13). En px del panel: franja de arriba
  86,9 px de alto, franja izquierda 88,9 px de ancho. La rejilla de pines empieza
  ahí, a menos de 1 px (el marco del blueprint centra la tabla escalada). Lo fija
  `tests/ui/cabecerasMatriz.test.js`, leyendo las líneas del SVG.
- Se mueven solo con `transform`: la de arriba en vertical, la izquierda en
  horizontal, la esquina en las dos, a `max(0, lo salido)` y como mucho hasta el
  final de la rejilla. Lo salido se mide con `getBoundingClientRect` del panel
  frente al recorte visible: la `.pip-viewport` si está en una PiP, y
  `#viewportOuter`, siempre cortados con la ventana. No se toca ningún pin.
- Cuándo se recolocan: en el mismo fotograma en que se dibuja la vista general
  (`render()` de `viewportNavigation.js`) y en que cambia la escala de la PiP
  (`updatePipScale`) o se mueve con el teclado; además, en el siguiente
  fotograma tras cualquier gesto (puntero arrastrando, toque, rueda, teclado,
  fin de transición, apertura y cierre de PiP). Si algo se ha movido, se vuelve a
  mirar en el siguiente fotograma hasta que la vista se queda quieta; así siguen
  las animaciones.
- La luz: `LargeMatrix` avisa del pin bajo el puntero (`alCambiarSonda`); las cajas salen del dibujo
  (`ui/nivelesCabeceras.js`; abajo, «La luz, por niveles»).

## Medido

`probar_cabeceras.mjs` (Chromium, 1600×1000, deviceScaleFactor 1), sobre un
árbol con solo estos cambios: todo bien (`medidas.json`, `capturas/`).

- Modo zoom, matriz 5 a ×4,2 en su parte de abajo a la derecha: las tres franjas
  a menos de 0,01 px del borde visible, también tras arrastrar la vista; la luz
  cae en la columna y la fila del pin; un clic en la franja no pone el pin de
  debajo; el botón quita el modo y el menú contextual lo vuelve a poner; de
  vuelta a la vista general, las franjas en su sitio.
- Modo PiP, matriz 6 a ×3 corrida fuera de la pantalla: lo mismo, también tras
  mover la PiP con el teclado.
- Sin errores en la página.

## Probado por Carlos

13-dic-2026, en su PC (Firefox), sobre 4cc1dab2: «Funciona perfectamente».

## Con la vista en movimiento (19-dic-2026)

Carlos, en la tablet: al arrastrar por los paneles 5 y 6 las cabeceras no se ven hasta que se suelta, y a
veces una columna de rótulos se queda pegada donde no toca, aunque se quite el modo.

Los dos fallos venían de la vista híbrida (`ui/vistaHibrida.js`): mientras el dedo se mueve no se ve el
panel sino su textura.

- **Pegadas**: si la foto del panel se hacía estando ampliado (al poner un pin, por ejemplo), las franjas
  salían en ella corridas. Y como su movimiento no cuenta como cambio del panel, ahí se quedaban, también
  sin el modo. Ahora en la foto van siempre en su sitio (`cabecerasEnSuSitio`), y poner o quitar el modo
  sí la rehace.
- **Sin verse**: en la textura están en su sitio, o sea, fuera de la pantalla. Ahora el lienzo vuelve a
  dibujar esos tres trozos de la textura pegados al borde (`franjasEnTextura`), con su sombra y su botón.
  Es un rectángulo más por trozo: no se sube ni se rehace nada.

`probar_arrastre.mjs` (táctil, 1280×800) compara lo que se ve con el dedo puesto y al soltar, en las dos
matrices: con el modo, tras un cambio estando ampliado y con el modo quitado. A ×5, antes cambiaba un 23 %
de la imagen; ahora, entre un 0 y un 0,4 %.

Sin el modo, el botón sigue sin verse mientras se arrastra: aparece al soltar. A Carlos no le importa.

### Costaba: 11-31 fps en el móvil

Con esa versión (0.8.0-20261219.164154) Carlos midió en el móvil, a ×3,5, arrastres a 11, 29 y 31 fps, con
parones de 116 a 150 ms sin script, y otro antes a 60. Pintar las cabeceras no cuesta: aquí, con el panel
en su textura, 60 fps con ellas y sin ellas. Lo caro era arrastrar el panel **vivo**: las franjas se mueven
por dentro en cada fotograma y la tarjeta repinta la matriz cada vez. E iba vivo en dos casos:

- **Recién puestas**: el cambio de color del botón contaba como cambio del panel, y hacía falta una calma
  de 1,2 s para rehacer su foto. Ahora es un cambio leve, como las agujas: no lo deja vivo. El botón de la
  textura se queda con el color de antes hasta la foto siguiente.
- **Recién puesto un pin**: la foto de la matriz iba siempre entera. Ahora va por trozos, como los mandos, y
  también si el pin se quita: lleva escrito su sitio. Si el arrastre empieza antes de que el trozo esté,
  de la matriz va vivo solo ese trozo, y las cabeceras las pone el lienzo.

`medir_arrastre.mjs` (764×324, CPU ×4, tarjeta imitada), dos pasadas; peor fotograma entre paréntesis:

| | Antes | Ahora |
|---|---|---|
| Sin cabeceras | 58 y 14 fps (67 y 767 ms) | 60 y 60 (17) |
| Recién puestas | 25 y 60 (367 y 17) | 60 y 60 (17) |
| Con cabeceras, al rato | 59 y 59 (33) | 60 y 60 (17) |
| En el acto tras un pin | 34 y 60 (100 y 17) | 56 y 56 (117 y 100) |
| 0,5 s después de un pin | 52 y 60 (50 y 17) | 60 y 60 (17) |

Los 14 fps de «sin cabeceras» son ruido de la máquina: ahí no cambia nada. Tras un pin, en el acto, queda un
fotograma suelto de unos 100 ms al empezar. El contador dice ahora qué paneles fueron vivos en el gesto
(«en marcha, en vivo: …»): si no sale esa línea, iba todo en texturas.

**En el móvil de Carlos** (0.8.0-20261219.193035): los cinco gestos a 60 fps, peor 17 ms, ni un fotograma
largo de 572; y ninguna línea «en marcha, en vivo». Era eso. «Me encanta, va súper fluido.»

## La luz, por niveles (30-dic-2026)

Antes, la luz de las cabeceras era una tira recta del ancho de la columna (o de la fila), que cruzaba el
rótulo del módulo sin enseñar hasta dónde llega. Ahora se abre casilla a casilla, siguiendo las líneas del
dibujo: el número del pin, su entrada, el grupo y el módulo. Con el pin de «Sine/Saw» del oscilador 1 por el
filtro 3, se encienden el 17, el 3, «(LOW PASS)» y, más suave, todo «FILTERS»; y a la izquierda, el 91,
«Sine/Saw» y «OSCILLATOR 1». Las casillas de cada panel están en `ui/nivelesCabeceras.js` (`NIVELES`), y
`tests/ui/nivelesCabeceras.test.js` las compara con las líneas del SVG.

- **Una luz hecha por fila y por columna** (la silueta, con `clip-path`), la primera vez que hace falta:
  pasar de un pin a otro es apagar una y encender otra.
- Sin el modo, los rótulos están en el fondo del panel: las cabeceras enteras se mezclan con él
  (`mix-blend-mode: multiply`) para que la luz quede debajo de las letras y no las vele.
- Los números encimados de las filas 123 a 126 del panel 6 son del dibujo, y no se han tocado.

### Lo que cuesta

La regla era «igual o menos que antes», y **no se cumple**. Se acepta así: hasta unos 4 ms más por pin, de
unos 55, y de 1 a 2 ms más por fotograma. En Chromium **sin tarjeta gráfica**, que es el peor caso, saltando
en cada fotograma a un pin lejano; cinco vueltas alternadas, mediana [mínimo-máximo], en ms por pin:

| | Total, antes | Total, ahora | CPU, antes | CPU, ahora | Fotograma |
|---|---|---|---|---|---|
| Panel 5, cabeceras fijas | 56,3 [51,9-73,8] | 59,0 [55,2-99,5] | 37,9 [37,8-38,4] | 42,2 [41,6-42,7] | 25,2 → 26,1 |
| Panel 6, cabeceras fijas | 54,9 [51,4-57,8] | 58,7 [55,5-61,9] | 37,5 [37,1-37,8] | 42,1 [41,1-42,4] | 24,8 → 26,2 |
| Panel 5, sin fijar | 50,2 [48,2-70,9] | 50,6 [35,8-62,4] | 32,5 [32,2-32,9] | 35,0 [32,7-35,8] | 24,2 → 25,4 |
| Panel 6, sin fijar | 46,8 [42,9-48,8] | 50,7 [33,3-53,6] | 32,7 [32,2-32,8] | 35,7 [32,0-35,8] | 23,8 → 25,8 |

- El código por pin queda como estaba (unos 20 µs); lo de más es repintar una caja mayor. Lo que más pesa
  ya estaba: la luz que cruza la rejilla (sin ella, 22 de CPU).
- Quitar la silueta o el degradado no lo baja. Con `will-change: opacity` el total cae a 6-22 ms, pero el
  fotograma se dobla (de 25 a 50): descartado.
- **Sin medir**: un móvil, un ordenador con tarjeta gráfica, y el puntero yendo de un pin al de al lado.
  Sin probar: una pieza por casilla, para repintar solo la que cambia.

### Mirado

`ver_niveles.mjs`, ampliado: Chromium (con cabeceras fijas y sin ellas, con el dedo y con la PiP corrida
fuera de la ventana), Firefox y WebKit. En todos, los niveles en su sitio, una sola luz encendida por lado, y
apagada al salir de la rejilla. `probar_cabeceras.mjs`, bien en la vista general con zoom y en PiP. Los dos
guiones pedían la PiP corrida y `openPip` la devolvía a la ventana: ahora la corren después, y lo comprueban.

## Tocar una cabecera: su fila o su columna se queda encendida (30-dic-2026)

**Hecho, con tests y publicado (31-dic-2026).** Probado con `probar_toque.mjs`: en Chromium, con dedo y ratón,
ampliado y en la PiP; en Firefox, con dedo, y en WebKit, con dedo y con ratón, solo ampliado; y en la aplicación de
escritorio (Linux), encender las dos. En un aparato de verdad, sin probar. Los grupos, y las luces
en rectángulos (31-dic-2026): en Chromium, con dedo, ampliado y en la PiP, y en Firefox y WebKit, con dedo, ampliado. Pedido por Carlos: con
la columna 27 y la fila 88 encendidas se ve dónde se cruzan, que es donde hay que pulsar.

- **Qué enciende**: la casilla del número y su rótulo («3», «Sine/Saw»), su fila o su columna; el rótulo de un
  grupo («FILTERS», «OSCILLATOR 1»), todas las suyas, en una banda (31-dic-2026). Una cosa por eje y matriz como
  mucho, sea una sola o un grupo; tocar otra cambia, tocar la misma apaga. Con algo en los dos ejes, un solo
  recuadro señala el cruce entero. El pin no se pone solo.
- **Desde qué tamaño**: donde responden los pines, por pequeño que se vea el panel. Con el mueble en
  perspectiva (la vista general) no responde nada de la matriz, ni pines ni cabeceras: allí solo se mira. Al
  principio pedían el panel a 0,75, donde se leen los números, y en un móvil parecía que las cabeceras no
  iban: el pin de al lado sí respondía (Carlos, 31-dic-2026). Probado con el dedo a 764×324 (`SOLO=zooms` de
  `probar_toque.mjs`): los pines, la fila, la columna y el rótulo de grupo responden todos desde 0,39, que es
  lo primero que se ve de frente; en perspectiva (de 0,16 a 0,31), ninguno. A 1400×900, con el dedo y con
  el ratón, lo mismo: de frente se ve ya a 0,63, y ahí responden todos. Moviendo la vista a esa escala corta
  (`VECES=0.5` en `medir_toque.mjs`), con luces 0,1 ms más de mediana, y quieta, ni un fotograma. Lo ya encendido, en la vista
  general lo pinta el lienzo: **sin WebGL, de lejos, la luz no se ve**.
- **El gesto** (`ui/toqueCabeceras.js`) solo escucha: no para ningún suceso. No cuenta si se mueve (10 px
  el dedo, 4 el ratón), si hay dos dedos, si dura 500 ms (es el menú) o si gira la rueda. Un toque solo no
  hacía nada en una cabecera; el doble amplía el panel, y sigue: las luces quedan como antes de él.
- **La luz** (`CabecerasMatriz.fijar`) va aparte de la de paso. Con la vista en marcha el panel no se ve: la
  pinta el lienzo, multiplicando (`luzFija`, `cabecerasEnTextura`, y `tinte` en `ui/pintorMueble.js`).
  No sale en la foto del panel ni la rehace.
- **Se apaga** con otro patch, al reiniciar y al empezar un tutorial. Al abrir o cerrar la PiP, sigue.
- De paso: cada luz, la primera vez que se encendía, contaba como un cambio del panel, y la foto de la matriz
  se rehacía entera. Ya no (`esDeLaVista`).

**La regla, puesta antes**: con las dos encendidas y quietas, ni un fotograma más; al mover la vista, 1 ms más
de mediana como mucho, en el mismo navegador y con tandas alternas.

## Lo que queda

- ✅ **Vista general en perspectiva** (el modo zoom, desde 5786bdc0, pone el
  mueble en perspectiva con todo alejado y lo aplana al ampliar): en la vista
  general las franjas solo se mueven sin `mueble-en-perspectiva` en el body
  (con los paneles en `rotateX` su caja no sirve para medir, y se ven enteros) y
  se recolocan con `synth:aplanadoChange`. `probar_cabeceras.mjs` (MODOS=zoom)
  sigue dando todo bien: a ×4 el mueble ya está plano.
- ✅ El botón, siempre a la vista (Carlos, 13-dic-2026, tras probarlo): va
  pegado a la esquina visible de la matriz también con el modo quitado, para
  poder poner las cabeceras con un clic con la matriz ya ampliada y desplazada.
  Sin el modo tapa solo el pin que quede debajo de él.
- Propuesta para Carlos, sin hacer: ordenar qué controles se ven fuera. El botón
  de la esquina podría convivir con un interruptor en la barra rápida o en Ajustes,
  y la luz podría tener su propio interruptor si a alguien le molesta.
- Probarlo en la tablet (Chrome): el toque en la franja, la nitidez de las
  franjas a ×6 y si la luz al tacto (se queda en el último pin tocado) ayuda o
  estorba.

### El color de los pines bajo la luz, y lo que cuesta (31-dic-2026)

La luz multiplica: el negro sigue negro. Con las cabeceras fijas no era así con la vista quieta,
porque el `z-index` de su contenedor aislaba la mezcla; el lienzo, en marcha, sí multiplicaba, y el
color cambiaba al soltar. `color_luz.mjs`, panel 5 a ×1,57, un pin negro bajo la luz:

| | quieta | en marcha | al soltar |
|---|---|---|---|
| antes | 93,66,16 | 0,0,0 | 93,66,16 |
| ahora | 0,0,0 | 0,0,0 | 0,0,0 |

Con las cabeceras sueltas ya iba bien. En la PiP, quieta: de 77,50,0 a 0,0,0.

El coste (`medir_toque.mjs`, 1000x700 a ×2 puntos, diez parejas, dibujando sin tarjeta gráfica):
- En reposo, ningún fotograma, con luces y sin ellas. La cuenta de antes no valía: ni con una luz
  latiendo avisaba. La de ahora, saboteada, pasa de 0 a 11.702.
- Moviendo la vista ampliada: 17,3 ms de mediana entre fotogramas sin luces y con ellas, que es el tope
  de 60 Hz. De trabajo de procesador, sumados todos los hilos, 2,3 ms más por fotograma sobre unos 63;
  antes de este arreglo, 3,2. Es menos de lo que baila de una pareja a otra.
- Moviendo la PiP no se pudo medir entonces: la vista apenas se movía. Era un fallo de verdad, y va abajo, en «La
  ventana flotante, frenada por las luces».
- **Con dos grupos encendidos**, moviendo la vista ampliada (diez parejas, ya con las luces en rectángulos): quieta,
  ni un fotograma más; moviendo, 0,1 ms menos de mediana, que es el tope de 60 Hz y por eso dice poco. De media, 3,1 ms
  más por fotograma, y 13,9 ms más de trabajo de procesador, sobre unos 159.
- Recortar las cabeceras pieza a pieza al descubrir el panel (`recortarPanel`, `medir_recorte.mjs`, 20 parejas
  alternas), por banda y con el estilo ya calculado: panel 5, de 0,16 a 0,34 ms; panel 6, de 0,22 a 0,45.

### La ventana flotante, frenada por las luces (31-dic-2026)

Con una fila y una columna encendidas, la PiP casi no se movía. La traza (`PERFIL=1` en `medir_toque.mjs`) lo
sitúa en el dibujo, no en JavaScript: cada trozo del panel, de unos 6 a unos 155 ms. La causa era el recorte en
escalera de las luces (`clip-path` no convexo): con unos pocos, Chromium dibuja la capa entera con suavizado
múltiple. Sin el recorte, o con `--gpu-rasterization-msaa-sample-count=0`, con luces costaba como sin ellas.
Ahora cada nivel es un rectángulo, y el hueco que cruza un grupo se deja sin luz con el fondo.

| PiP, cuatro parejas, sin tarjeta gráfica | media por fotograma | trabajo por fotograma |
|---|---|---|
| antes, con una fila y una columna | 190-484 ms | 626 ms (sin luces, 167) |
| ahora, con una fila y una columna | 37-44 ms (sin luces, 34-38) | 191 ms (sin luces, 174) |
| ahora, con dos grupos | 43-46 ms (sin luces, 35-42) | 210 ms (sin luces, 186) |

En una de las cuatro tandas sin luces de la primera medida la ventana no se movió, y no cuenta. Por parejas,
el trabajo sube un 8 % con una fila y una columna, y un **15 % con dos grupos: no cumple el listón, que era el 10 %**, y
se acepta así.

**Sin resolver**: al encender la primera luz en la PiP hay un fotograma de unos 5 s, antes y después del arreglo, y
también con el suavizado múltiple apagado, así que es otra cosa. No se sabe la causa. Sin descartar que sea el primer
dibujo de la ventana recién abierta (el guion solo espera 2,5 s): falta probar esperando más, o sin encender nada.
