# Cabeceras fijas de las matrices 5 y 6 y luz de fila y columna

Idea y decisiones de Carlos (13-dic-2026): TODO.md, «Matrices: cabeceras
siempre visibles». Hecho el mismo día. Código: `src/assets/js/ui/cabecerasMatriz.js`.

## Qué hace

- **Modo «cabeceras fijas»** (apagado por defecto, se guarda en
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
- La luz: `LargeMatrix` avisa del pin bajo el puntero (`alCambiarSonda`) y da la
  caja de cada celda en px del panel (`celdaEnPanel`).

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
