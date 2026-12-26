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

- [ ] **Dormir por formas de onda.** Hoy un oscilador duerme entero, cuando nada sale de él. Que no calcule las ondas que nadie usa.

- **Las columnas del osciloscopio en el panel de audio, sin comprobar cuál manda** (25-dic-2026). La hoja de montaje del *Handbook* pone el frecuencímetro en la 55, el osciloscopio en la 56 (Y1), la 57 (Y2)
  y la 58 (X), y otro Y1 en la 59 del panel de control. En `panel5.audio.blueprint.js` van en la 56, la 57 (Y) y la 58 (X), y un comentario del mismo fichero dice 58 y 59. El panel de Cuenca puede
  ser distinto del que cuenta el libro: mirar las fotos antes de tocar nada, y entonces corregir lo que falle, aunque solo sea el comentario.

## La vista

El modo de serie dibuja la vista en un lienzo WebGL y va fluido. Esto es del modo de ventanas y de los equipos sin WebGL:

- [ ] **Sin WebGL no se ve el teclado bajo la mesa** (`ui/tecladoEnMueble.js`): en perspectiva solo lo pinta WebGL, y queda el hueco, aunque un toque lo sigue acercando. Haría falta pintar su malla en un lienzo 2D, como el armario y
  el pupitre, o poner ahí su SVG con la perspectiva en CSS. Son pocos equipos: los que tienen la tarjeta bloqueada o la aceleración quitada.
- [ ] **Un lienzo negro que se pinta para nada** (`utils/canvasBackground.js`): no hay ningún fondo apuntado en `CANVAS_BG_SVG_BY_PANEL`, pero al tacto y en modo
  rendimiento se crea y se llena en cada fotograma. Bastaría con no hacer nada si la lista está vacía, o con quitar el fichero.
- [ ] **Trabajo repetido en cada fotograma al mover** (`navigation/viewportNavigation.js`): `refreshMetrics()` y `dismissViewportTransientUi()`, que solo hacen
  falta al empezar el gesto.
- [ ] **¿Hace falta el *sharp mode*?** Existe porque Chrome estira lo ya dibujado y sale borroso; puede que lo cause el `will-change` permanente de
  `#viewportInner`. Medir con `npm run perf:ui` quitándolo al parar.
- [ ] **El zoom de las ventanas** es lo más lento que se ha medido (13,6 FPS en marzo). Mirar con `?perf=1` si se escribe algo más que `transform`.
- [ ] **Capas en las ventanas**: que una se pueda dejar siempre encima.
- [ ] **Las teclas `1`-`7` abren ventanas también en el modo zoom**, donde lo natural sería acercarse al panel.

## Pruebas

- [ ] `design/zoom-general/probar_vivo.mjs` falla a rachas en tres comparaciones.
