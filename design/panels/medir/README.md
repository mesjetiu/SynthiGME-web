# Herramientas para calcar un panel de su foto

Las que se usaron para el fondo vectorial del panel 1 (y, antes, sueltas, para
el 4; después, para el 7, el 2 y el 3). Unas líneas de Python o de Node cada
una; trabajan en px del panel (760×760). La foto se elige con `PANEL=1…5, 7` (por defecto, el 1; la del 5 la saca `foto_matriz.py`).

Se ejecutan desde una carpeta de trabajo fuera del repo (dejan allí sus
imágenes y `.npy`), con este directorio en el `PYTHONPATH`:

    export M=<repo>/design/panels/medir
    PANEL=1 PYTHONPATH=$M python3 $M/rejilla.py 4 46 104 200 z.png 6 5

Necesitan Pillow y numpy (no scipy). `render.mjs` usa el Chromium de
Playwright y las fuentes de la web.

| Herramienta | Para qué |
|---|---|
| `rejilla.py x0 y0 x1 y1 salida escala paso` | recorte ampliado de la foto con rejilla en px del panel |
| `render.mjs entrada.svg salida.png escala` | el SVG renderizado como en la web (Microgramma incluida) |
| `mezcla.py render.png x0 y0 x1 y1 escala salida` | foto, render y mezcla de una zona, una encima de otra |
| `mezclaP.py foto render.png x0 y0 x1 y1 escala salida` | lo mismo, en columnas y con la foto que se diga |
| `palabras.py y0 y1 x0 x1 umbral hueco` | cajas de tinta (palabras) en una franja |
| `medir2.py specs.txt [delta]` | cajas de tinta de rótulos (`clave\|texto\|y0\|y1\|x0\|x1`), umbral relativo: mediana − delta |
| `linea.py v\|h aprox a0 a1` | centro y grosor de una línea oscura |
| `perfil.py v\|h p0 p1 a0 a1` | perfil de gris a lo largo de una franja |
| `centros.mjs` | centros de los mandos del blueprint del panel 1 → `centros.json` (adaptar para otro panel) |
| `pagina.mjs [tabla.csv] [capturas] [umbral]` | en la página de verdad: cada mando contra la punta de su ▼ y el centro de su rótulo, en todos los paneles; imprime solo lo corrido. La última tabla, con el antes, en `mandos-2026-12-25.csv` |
| `controles.mjs [tabla.csv] [umbral]` | lo mismo con todo lo que no es un mando (voltímetros, interruptores, botones, deslizadores, pilotos, joysticks, pines, regleta), contra su hueco o contra sus hermanos. La última tabla, `controles-2026-12-25.csv` |
| `textos.py [tabla.csv] [umbral] [-v]` | sin navegador, sobre los fondos optimizados y por la tinta: cada rótulo contra su mando (a lo ancho y de alto) y cada título calado contra su barra. La última tabla, `textos-2026-12-26.csv` (los centros los toma de la de `pagina.mjs`; en los osciladores y los RANGE de los joysticks el rótulo no va centrado en el mando, y eso es del aparato o está por mirar) |
| `ver_panel.mjs salida.png escala panel x y ancho alto […]` | recortes ampliados de los paneles de verdad, con sus controles puestos |
| `hoja.py salida x0 y0 x1 y1 esc claves` | recortes alrededor de varios mandos, en fila |
| `pl_grupo.py salida x0 y0 x1 y1 claves` | plantilla (mediana) alrededor de varios mandos alineados |
| `partes.py grupo` | desplazamiento de cada parte (▼, flechas…) de cada mando respecto a la plantilla del grupo (`grupos.json`); guarda las plantillas `.npy` |
| `ajustar_tri.py a.npy x0 y0 [arriba punta ancho]` | ajusta un ▼ desenfocado a su plantilla (desde ese punto de partida); prueba σ de 0,12 a 0,45 y se queda el mejor: si sale en un extremo, desconfiar |
| `fondo_fuera.py a.npy b.npy` | quita el fondo de una plantilla (cierre gris) antes de ajustar |
| `ajustar_flecha.py npy x0 y0 región p0` | ajusta `flecha_grabada` (el modelo de `ajustar.py`) a una plantilla y dibuja el ajuste |
| `ajustar_doble.py npy x0 y0 región p0` | flecha doble recta (joysticks del 7): puntas, dos cabezas cóncavas y tallo |
| `cajas_plantilla.py npy x0 y0 sx0 sy0 sx1 sy1` | cajas de tinta de las palabras de una plantilla `.npy` |
| `ajustar.py` | modelo de flecha grabada (tallo Bézier cuadrático y punta cóncava) y su ajuste por Nelder-Mead; ver `ajustar(…)` e `informe(…)` |
| `dibujar_ajuste.py`, `ver_pl.py`, `ver_npy.py` | el ajuste o la plantilla, ampliados y con rejilla |
| `foto_matriz.py` | saca la foto de la matriz de audio incrustada en `Panel5/panel5_source.svg` y la deja en `Panel5/panel_5.jpg`, alineada como las demás (del 6 no hay foto) |
| `cajas_texto.mjs entrada.svg salida.json` | caja, posición, giro y clase de cada `<text>` de un SVG (con la sans-serif de esta máquina) |
| `ajustar_rotulos.py items.json fuente.ttf ALTOS ESPACIADOS [PASOS]` | ajusta una fuente a la tinta de la foto por correlación, rótulo a rótulo (horizontales o apilados): bueno para el sitio, sesgado para el alto (depende del desenfoque) |
| `comparar_fuentes.py cajas.json PALABRAS fuentes…` | puntúa fuentes candidatas contra la tinta de la foto, palabra a palabra (`module_research/matrices/fuente.md`) |

El método, paso a paso, en `module_research/panel1/fondo_vectorial.md` y
`module_research/panel4/fondo_vectorial.md`; la comprobación por correlación
render/foto, oscilador a oscilador, en `module_research/panel3/fondo_vectorial.md`.
