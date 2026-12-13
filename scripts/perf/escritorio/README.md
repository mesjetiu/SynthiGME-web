# Fluidez de la PiP en escritorio: Firefox frente a Chromium

La misma pregunta que `../android/`, en el ordenador: cuántos fotogramas por segundo da la página
mientras se mueve una ventana PiP, en Firefox y en Chromium.

    node scripts/perf/escritorio/medir-pip.mjs [firefox|chromium|ambos] [repeticiones]

- **Firefox**: el instalado en el sistema (`firefox` en el `PATH`), con un perfil limpio y temporal
  (no toca el del usuario, que puede seguir abierto) y manejado por **WebDriver BiDi**, que Firefox
  trae de serie. Si no hay `firefox` en el `PATH` (o con `FIREFOX=playwright`), usa el Firefox de
  Playwright, también en ventana.
- **Chromium**: el del sistema (`/usr/bin/chromium`, o el que diga `$CHROMIUM`) por Playwright, en
  ventana; si no lo hay, el de Playwright, y si la versión que espera la librería no está
  descargada, el `chromium-*` más nuevo de `~/.cache/ms-playwright`. Sin service worker, que al
  instalarse recarga la página.
- **Sin pantalla** (un servidor): en una pantalla virtual,
  `xvfb-run -a -s "-screen 0 1700x1200x24" node scripts/perf/escritorio/medir-pip.mjs ambos 3`.
  Sin GPU los dos navegadores pintan por software: las cifras sirven para comparar entre sí (antes
  y después de un cambio), no con una tablet ni con otro equipo.
- Sirve `docs/` (lo publicado) en el puerto 8768, con la ventana a 1600×1000.
- Contesta que no al diálogo de los informes antes de medir (el perfil nuevo lo haría salir encima
  de todo) y se para si queda algún diálogo abierto.

Por cada navegador: 2 s de reposo y, con la PiP de los paneles 2 y 5 (matriz), 2 s de reposo con la
PiP, un arrastre de la ventana (1,5 s de ida y 1,5 s de vuelta) y un zoom con Ctrl+rueda (acercar a
×2,2 y volver, 1,5 s cada uno). Los fotogramas se cuentan con `requestAnimationFrame`.

**El gesto se genera dentro de la página**, a 125 Hz y por reloj, como los gestos táctiles de la
tablet. La entrada por WebDriver no vale aquí: espera a que el navegador procese cada movimiento,
así que el gesto se alarga justo en el navegador que va peor. El arrastre va con el botón central
sobre el contenido de la PiP, porque en el modo sin marco la cabecera está oculta. Cada medida
comprueba que la PiP se ha movido y ha cambiado de tamaño; si no, el medidor falla.

## Opciones (variables de entorno)

- `MODOS=normal,aislado,…`: variantes de la página, cada una un CSS que se inyecta antes de medir
  (la lista, en `MODOS` dentro del script). `normal` es la página tal cual; `aislado` oculta toda la
  vista principal y deja solo la capa de las PiP; las demás quitan una parte (las matrices, los
  fondos SVG…) para ver cuánto pesa. Para estimar lo que se ganaría quitando algo de verdad, usar
  `display: none` (las variantes `…-fuera`): con `visibility: hidden` Firefox sigue recorriendo los
  nodos y engaña.
- `PANELES=panel-2,panel-5`: qué PiP se miden.
- `VISTA=plana|mueble`: la vista general con la que arranca la página (sin ella, la de por defecto).
  Va en la columna `vista` del CSV.
- `WEB=src`: medir el código sin compilar en vez de `docs/`, para probar un cambio sin regenerar
  `docs/` (que es publicar).
- `PERFIL_FIREFOX=ruta.json`: Firefox arranca con su perfilador y lo vuelca al cerrarse (más de
  100 MB). Cada medida queda marcada con `performance.measure`. Se abre en
  <https://profiler.firefox.com> o se resume con `leer-perfil.py ruta.json [medida-N: …]`, que
  reparte el tiempo de cada medida entre pintado, estilos, funciones y los hilos de WebRender.
- `FIREFOX_PREFS='nombre=valor;…'`: preferencias de Firefox para experimentar.

Resultados: una fila por medida en `resultados-AAAA-MM-DD.csv` (los del plan «Firefox fluido», con
sufijo: `-antes`, `-matriz`, `-fondos`; los de la vista de mueble, `-mueble-…` y `-plana-filtros`; los de los interruptores como imagen, `-interruptores-antes`, `-despues` y `-fuera`; los del pupitre como imagen, `-pupitre-…`: `antes`, `despues` (lienzo en 3D), `lienzo3d` (con las variantes), `plano`, `texturas` (madera y cuero de foto) y `luz` (con y sin el velo de la luz del armario, `mueble-sin-luz`), cada uno `-gpu`, `-chromium` o `-sw`, que es Firefox pintando por software con `FIREFOX_PREFS='gfx.webrender.software=true'`); el análisis, en
`ESTRATEGIA-PLATAFORMAS.md` («Medido en escritorio», «Dónde se va el tiempo en Firefox» y «La vista de mueble en Firefox»).

Abre ventanas de verdad: no tocarlas mientras mide. El techo lo pone la pantalla (60 Hz en el equipo
donde se midió).
