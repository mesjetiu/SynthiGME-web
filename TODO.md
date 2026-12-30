# Tareas sueltas y fallos abiertos

Solo lo que sigue abierto, comprobado en el código el 24 de diciembre de 2026. Lo hecho está en `CHANGELOG.md` y en git.

- Qué le falta al **instrumento**: `QUE-FALTA.md`.
- Lo que se está haciendo, y lo que espera a que Carlos lo decida o lo pruebe: `CADENA-2.md`.
- Los ficheros que conviene partir: `REFACTORING.md`.

## Por ver en un aparato de verdad

Están hechos, pero solo se han probado desde un ordenador, y sin las manos.

- [ ] **En el móvil**: dar permiso al micrófono después de haberlo negado, importar un patch, y el gesto «atrás» (cierra lo abierto y
  avisa; el segundo sale). Los menús de los pines, enteros en la pantalla.
- [ ] **El `.deb`**, en un Ubuntu 23.10 o posterior: que se instale, abra con doble clic y no se queje del sandbox.
- [ ] **OSC entre dos ordenadores**, y perfeccionarlo con lo que salga.

## El escritorio en Windows

- [ ] **El instalador no pasa con el «Control inteligente de aplicaciones»** (Windows 11, instalaciones limpias): «Una directiva de Control de
  aplicaciones bloqueó este archivo», sin botón para seguir. El portátil abrió una vez en esa máquina y otra vez no: el sistema decide fichero a
  fichero. Lo arregla firmar los ejecutables: `design/electron/FIRMA-WINDOWS.md`.
- [ ] **El cortafuegos pregunta al encender OSC** la primera vez. Sin permiso no hay OSC con otros aparatos; la sala funciona igual, que no usa
  ese puerto.

## En Android, ruido al abrir y al cambiar de aplicación (20-dic-2026)

- [ ] Se oye ruido varios segundos. Coincide con que **el reloj del audio corre de 4 a
  5 veces más deprisa**, tras una ráfaga de cortes (underruns): de 7 a 19 s en el APK
  (cuatro medidas) y 30 s en Chrome (una), con la latencia de serie; luego se
  queda en 1. En 3 minutos cambiando de aplicación, el audio avanzó entre un 10 y un 37 % de más. Todo lo que cuenta tiempo de audio corre con él, también el secuenciador.
  - No es de Capacitor: pasa igual en Chrome, en el mismo móvil.
  - Elegir más latencia no lo arregla: con 0,1 s y con 0,2 s vuelve a salir. El
    navegador dice 5,3 ms de `baseLatency` con todas: parece que no hace caso.
  - Sin averiguar la causa. Para empezar: `capacitor/pruebas/movil.mjs reloj`, y si
    pasa en una página con un solo oscilador, sin el Synthi.

## El instrumento

- [x] **Dormir por formas de onda.** No compensa (30-dic-2026): las que están a cero ya no se calculan, y las subidas sin pin son 0,6 puntos de un núcleo en el peor montaje y ninguna en los sonidos de ejemplo (`design/coste/LEEME.md`, Q1a).

- **Las columnas del osciloscopio en el panel de audio, sin comprobar cuál manda** (25-dic-2026). La hoja de montaje del *Handbook* pone el frecuencímetro en la 55, el osciloscopio en la 56 (Y1), la 57 (Y2)
  y la 58 (X), y otro Y1 en la 59 del panel de control. En `panel5.audio.blueprint.js` van en la 56, la 57 (Y) y la 58 (X), y un comentario del mismo fichero dice 58 y 59. El panel de Cuenca puede
  ser distinto del que cuenta el libro: mirar las fotos antes de tocar nada, y entonces corregir lo que falle, aunque solo sea el comentario.

## La vista

El modo de serie dibuja la vista en un lienzo WebGL y va fluido. Esto es del modo de ventanas y de los equipos sin WebGL:

- [ ] **En WebKit sin WebGL, de pie (390×780), la vista volvía 1,5 px más abajo** tras acercar algo. El 30-dic-2026 no sale (`design/zoom-general/vuelta_general.mjs`): dos idas al panel 3 y dos al teclado, y a los 7,5 s vuelve al mismo sitio exacto, igual que en
  Chromium. Pero a los 1,5 s, WebKit seguía de camino en las dos del panel 3: lo del 26-dic pudo medirse antes de llegar, sin comprobar con el guion de entonces. Falta un iPhone de verdad.
- [x] **Trabajo repetido en cada fotograma al mover** (`navigation/viewportNavigation.js`). Se queda (30-dic-2026): en el modo zoom, `refreshMetrics()` son 0,2-0,3 ms de media y `dismissViewportTransientUi()` menos de 0,2 (Chromium, casa). El aviso hace falta durante todo el
  gesto, que lo de debajo se mueve y puede sacar otro cartel; y las medidas del mueble cambian a mitad, al aplanarse. Con un dedo no se repiten. En el modo ventanas, la rueda de la prueba no movió la vista: allí no está medido.
- [ ] **¿Hace falta el *sharp mode*?** Existe porque Chrome estira lo ya dibujado y sale borroso; puede que lo cause el `will-change` permanente de
  `#viewportInner`. Medir con `npm run perf:ui` quitándolo al parar.
- [ ] **El zoom de las ventanas** es lo más lento que se ha medido (13,6 FPS en marzo). Mirar con `?perf=1` si se escribe algo más que `transform`.
- [ ] **Capas en las ventanas**: que una se pueda dejar siempre encima.
- [ ] **Las teclas `1`-`7` abren ventanas también en el modo zoom**, donde lo natural sería acercarse al panel.

## Pruebas

- [x] `design/zoom-general/probar_vivo.mjs` fallaba a rachas en tres comparaciones (una perilla, un deslizador y un pin). Era del guion (30-dic-2026): comparaba el trozo con una foto hecha con el destello del mando aún encendido, que la aplicación quita de las suyas. Ahora espera a que se apague.
- [ ] **A las agujas de los voltímetros les falta 1 px en la base en la vista general.** Es lo que queda en «MAL» en `probar_vivo.mjs` (panel 4), y sale siempre: la aguja que va en capa (`ui/capasVivas.js`) acaba 1 px de la web antes que la del panel vivo, que llega
  al borde de abajo de la ventanita. De lejos no se aprecia. Sospecha, sin comprobar: la tapa de `buscarAgujas()`, que empieza en el borde del cristal redondeado (`bajo`).
