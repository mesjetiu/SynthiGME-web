# Los viajes automáticos de la vista

La regla, en `src/assets/js/utils/viajeVista.js` (las cuentas) y en `viajar()` de `navigation/viewportNavigation.js`. La usan el doble toque, la regleta, el teclado, «Cómo está el Synthi»,
los tutoriales, el giro o cambio de ventana y el minimapa.

- **Camino**: el de van Wijk y Nuij (2003), con ρ = 1,1. El tamaño cambia en proporción; en un viaje largo entre dos paneles se aleja un poco y vuelve. Al acercarse o alejarse sin más es, casi, solo el logaritmo del tamaño.
- **Tiempo**: 350 ms más 360 por unidad de camino (acercarse 2,7 veces es una), entre 350 y 1200. Acercarse 4 veces, unos 850.
- **Curva**: `20t³−45t⁴+36t⁵−10t⁶`. Velocidad y aceleración cero en las puntas, y lo más deprisa al 40 %: la frenada es más larga que la arrancada.
- **El aplanado del mueble** va con la misma curva y el mismo tiempo, hacia el estado de llegada: por el camino no se vuelve a decidir.
- **Lo paran** un dedo, el ratón al pulsar, la rueda, las flechas y las teclas de zoom. Con la vista bloqueada, no. Una tecla del teclado del Synthi tampoco.
- **Con «reducir movimiento»**, llega sin viaje.

## Medido (Chromium, móvil tumbado, CPU frenada ×4; `medir.mjs`)

| Viaje | Antes: ms · pico · fotograma medio · de más de 34 ms | Ahora |
|---|---|---|
| Acercarse a un panel | 617 · 7,7 dup/s · 41 ms · 5 | 817 · 4,4 · 29 ms · 2 |
| Volver a verlo todo | 633 · 7,8 · 27 ms · 5 | 833 · 4,5 · 26 ms · 0 |
| De un panel a otro lejano | 600 · 0,4 · 20 ms · 0 | 1117 · 2,8 · 20 ms · 0 |
| Al de al lado | 517 · 0 · 22 ms · 0 | 633 · 0,7 · 19 ms · 0 |

Una pasada de cada una, sin tarjeta gráfica: sirve para comparar, no para saber los ms de un móvil. «dup/s», duplicaciones del tamaño por segundo.
En los dos últimos, antes, el tamaño no cambiaba: la vista se deslizaba de lado, y de prisa.

## Las tres maneras, para elegir

`?viajes=1` saca una tira con A (la de serie), B (más lenta, arrancada y frenada iguales) y C (más corta). La elegida se queda en ese aparato; `?viajes=0` la olvida.
**Al elegir**: dejar esa en `MANERAS`, borrar `ui/pruebaViajes.js`, sus llamadas en `app.js` y en la navegación, y la clave `synthigme-viajes`.

Guiones: `medir.mjs` (cada fotograma), `grafica.py` (antes y después), `probar.mjs` (que se pare, el dedo que sigue, «reducir movimiento» y la tira).
