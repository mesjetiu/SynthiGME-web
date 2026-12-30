# Refactoring: los ficheros por partir

Lo hecho y lo que queda, medido contra el código el 30 de diciembre de 2026. Partir un fichero no arregla nada por sí solo: se hace cuando haya que trabajar en él, un trozo por commit y con `npm test` en verde.

## Tamaños de los más grandes

| Archivo (`src/assets/js/`) | Líneas |
|---|---|
| `ui/pipManager.js` | 4.022 |
| `panelAssembler.js` | 3.382 |
| `navigation/viewportNavigation.js` | 2.454 |
| `ui/easterEgg.js` | 1.965 |
| `app.js` | 1.872 |
| `core/engine.js` | 1.857 |
| `panelRouting.js` | 1.470 |
| `ui/largeMatrix.js` | 1.344 |
| `ui/panelNotes.js` | 1.327 |
| `ui/vistaHibrida.js` | 1.247 |
| `ui/keyboardWindow.js` | 1.156 |

## Pendiente

| ID | Qué |
|---|---|
| R9 | `pipManager.js`, el más grande y el que más ha crecido: separar los gestos de la ventana, su geometría guardada y el pintado |
| R11 | `viewportNavigation.js`: separar los gestos del dedo y el teclado. Los viajes automáticos ya están fuera (`utils/viajeVista.js`), y el candado (`navigation/bloqueoVista.js`) |
| R10 | `engine.js`: separar la creación del contexto y la de los buses. El reparto por los canales ya está fuera (`core/reparto.js`) |
| R13 | `ui/knob.js` (925 líneas): separar la geometría de los eventos |
| R14 | Una base común para los módulos que son un worklet. `Module` ya lleva dormir, despertar y `_mantenerVivo()`; falta lo de crear el nodo |
| R12 | `state/undoRedoManager.js` compara estados enteros con `JSON.stringify`. Solo si se mide que estorba |
| R2 bis | `_levelDialToGain()` sigue en cinco módulos (filtro, reverberación, eco, anillo y ruido), aunque la curva ya sea común (`utils/audioConversions.js`) |

## Hecho

R1 (`utils/math.js`), R2 (`utils/audioConversions.js`), R3 y R4 (`sendWorkletMessage()` y `safeDisconnectAll()`, en `utils/audio.js`), R5 (dormir, en `Module`), R7 (`app.js`, en siete módulos: `ARCHITECTURE.md`, 3.0), R8 (`settingsModal.js`, de 4.963 líneas a 520: las páginas, en `ui/ajustes/`) y R15 (no quedan `TODO:` en el código).

R6 quedó a medias a propósito: los ajustes se guardan con `utils/almacen.js`, y unos cuarenta ficheros siguen leyendo `localStorage` por su cuenta, que `prepararAlmacen()` hace seguro.
