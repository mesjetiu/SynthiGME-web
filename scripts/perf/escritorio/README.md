# Fluidez de la PiP en escritorio: Firefox frente a Chromium

La misma pregunta que `../android/`, en el ordenador: cuántos fotogramas por segundo da la página
mientras se mueve una ventana PiP, en Firefox y en Chromium.

    node scripts/perf/escritorio/medir-pip.mjs [firefox|chromium|ambos] [repeticiones]

- **Firefox**: el instalado en el sistema (`firefox` en el `PATH`), con un perfil limpio y temporal
  (no toca el del usuario, que puede seguir abierto) y manejado por **WebDriver BiDi**, que Firefox
  trae de serie. No hace falta el Firefox de Playwright.
- **Chromium**: el del sistema (`/usr/bin/chromium`, o el que diga `$CHROMIUM`) por Playwright, en
  ventana; si no lo hay, el de Playwright. Sin service worker, que al instalarse recarga la página.
- Sirve `docs/` (lo publicado) en el puerto 8768, con la ventana a 1600×1000.
- Contesta que no al diálogo de los informes antes de medir (el perfil nuevo lo haría salir encima
  de todo) y se para si queda algún diálogo abierto.

Por cada navegador: 2 s de reposo y, con la PiP de los paneles 2 y 5 (matriz), un arrastre de la
ventana (1,5 s de ida y 1,5 s de vuelta) y un zoom con Ctrl+rueda (acercar a ×2,2 y volver, 1,5 s
cada uno). Los fotogramas se cuentan con `requestAnimationFrame`.

**El gesto se genera dentro de la página**, a 125 Hz y por reloj, como los gestos táctiles de la
tablet. La entrada por WebDriver no vale aquí: espera a que el navegador procese cada movimiento,
así que el gesto se alarga justo en el navegador que va peor. El arrastre va con el botón central
sobre el contenido de la PiP, porque en el modo sin marco la cabecera está oculta. Cada medida
comprueba que la PiP se ha movido y ha cambiado de tamaño; si no, el medidor falla.

Cada caso se mide dos veces:

- **normal**: la página tal cual;
- **aislado**: la vista principal (`#viewportOuter`) oculta con `visibility: hidden` y solo la capa
  de las PiP visible. Es el experimento del paso 1 de `ESTRATEGIA-PLATAFORMAS.md`: si así sube
  mucho, el coste está en la página entera y no en el panel que se mueve.

Resultados: una fila por medida en `resultados-AAAA-MM-DD.csv`; el análisis, en
`ESTRATEGIA-PLATAFORMAS.md` («Medido en escritorio»).

Abre ventanas de verdad: no tocarlas mientras mide. El techo lo pone la pantalla (60 Hz en el equipo
donde se midió).
