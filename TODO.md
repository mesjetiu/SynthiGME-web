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

## El instrumento

- [ ] **Los dos amplificadores de micrófono** que en el aparato alimentan dos cualesquiera de las ocho entradas (`module_research/manual_ems_1971/NOTAS.md`).
- [ ] **Dormir por formas de onda.** Hoy un oscilador duerme entero, cuando nada sale de él. Que no calcule las ondas que nadie usa.

## La vista

El modo de serie dibuja la vista en un lienzo WebGL y va fluido. Esto es del modo de ventanas y de los equipos sin WebGL:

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
