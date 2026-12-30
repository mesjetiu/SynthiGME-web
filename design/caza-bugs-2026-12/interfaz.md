# Caza de fallos, diciembre de 2026: interfaz y usabilidad

Zona: `src/assets/js/ui/` (salvo matriz, colores de pin, audio y grabación),
`src/assets/js/navigation/`, `src/assets/css/`, `index.html` y los textos.
Se ha mirado con la web compilada, sobre todo en Chromium, a 1280×800 (tableta), ventana de
escritorio, 764×324 (móvil apaisado) y 360×764 (móvil de pie).

## Arreglado

| Qué pasaba | Causa | Arreglo |
|---|---|---|
| Se veían claves en crudo (`settings.shortcuts.undo`, `osc.log.empty`…) | Textos usados en el código que no estaban en `translations.yaml` | Añadidos en los siete idiomas; `tests/i18n/locales.test.js` cruza el código con los textos |
| Al cambiar de idioma, media ventana de Ajustes seguía en el anterior hasta recargar | Cada rótulo tenía que refrescarse a mano y faltaban decenas | `rotular()` marca el elemento y `setLocale` retraduce todo lo marcado; `tests/ui/idiomaEnCaliente.test.js` |
| «Borrar todas» las asignaciones MIDI no hacía nada, y el aviso de un fichero que no vale no llegaba a verse | El diálogo se construía de una manera que ya no existe (excepción), y al aviso se le pasaba `'error'` como duración | Pregunta y borra; aviso de error traducido; `tests/ui/ajustesMidi.test.js` |
| Había una sección de latencia que no se montaba nunca | Código muerto | Quitada con sus textos |
| Ajustes recomendaba «Ventanas», que no es el modo por defecto | Texto antiguo | «(recomendado)» pasa a «General con zoom» |
| A 360 px, el ✕ del aviso de girar el móvil, los campos de los atajos y «Añadir destino» de OSC quedaban fuera; en apaisado, Ajustes dejaba 110 px útiles | Anchos y alturas fijos | Anchos que ceden y cabecera compacta (230 px útiles) (1020e8c0) |
| El campo de atajo que espera una tecla no se distinguía | Las clases `.recording/.conflict/.empty` no tenían estilo | Estilos puestos (1020e8c0) |
| La barra rápida no se escondía con su atajo a la segunda, el silencio flotante anunciaba siempre lo mismo y Escape no cerraba el menú de paneles | `visible` salía siempre verdadero; la etiqueta no se actualizaba | `tests/ui/quickbar.test.js` (884ec243) |
| Escape cerraba dos ventanas a la vez; los atajos actuaban debajo de un diálogo; una tecla mantenida repetía el conmutador; los dígitos no iban en teclado checo ni francés; un diálogo heredaba los textos del anterior; el foco se escapaba | Cada diálogo escuchaba el teclado por su cuenta | Una pila común, `ui/dialogos.js`: manda el de encima; `tests/ui/dialogos.test.js` (110a1371) |
| «Atrás» de Android cerraba la app instalada, aunque hubiera una ventana abierta | Nadie recogía el gesto | `navigation/atras.js`: cierra lo abierto, avisa, y sale al segundo; `tests/ui/atras.test.js` (06f250d8) |
| El prefijo y el modo de OSC de Ajustes no hacían nada: todo iba a `/SynthiGME/` y en los dos sentidos | Se guardaban y nadie los leía | `oscBridge.aplicarAjustes()`; `tests/osc/oscAjustes.test.js` (f3aea892) |
| Audio y Grabación no cambiaban de idioma con la ventana abierta | Rótulos sin `rotular()` | `tests/ui/idiomaEnCaliente.test.js`; fuera también el diálogo suelto de grabación, que nadie abría (9ccbba2b) |
| «Constante», «Sin pulso», «Puro»… en español en cualquier idioma | Escritos en el código | Claves `knob.tooltip.*` (cb62eef0) |
| Con el móvil de pie, seis botones de la barra rápida quedaban fuera de la pantalla | Una sola fila más ancha que el móvil | La barra se dobla en filas (003ef0d5) |
| En el móvil apaisado no se podía cargar un patch: lista y botones, recortados. De pie, la ventana crecía por debajo de la pantalla | Una columna de 448 px en 275; se centraba solo la primera vez, con la lista vacía | Dos columnas, y se recoloca al crecer y al girar; `tests/ui/patchBrowserColocacion.test.js` (30e9ca46) |
| El clic derecho en el marco de un panel flotante no abría su menú | La guarda del menú del navegador es anterior al marco | 5c2f3a3a (sin test propio: comprobado en Chromium) |
| Una nota pedida junto al borde nacía medio fuera y corría el panel 5 px | Sin tope por su tamaño, y el foco desplazaba | `tests/ui/panelNotes.test.js` (9dab5755) |

Lo de tamaños y recortes no tiene test que lo fije (salvo dónde se coloca la
ventana de Patches): se ha mirado en Chromium a 764×324 y 360×764. Patches,
además, en WebKit y Firefox a esos tamaños, y las demás ventanas en los dos a
1366×768. **Nada de esto se ha visto en un aparato de verdad.**

## Visto y no tocado

- **«Atrás» en la app instalada**: probado en Chromium simulando la instalación.
  Falta un móvil Android.
- **Un pin que no se puede conectar sigue dibujado.** Quitarlo borraría del patch
  los pines de módulos que aún no existen: hay que decidir qué se quiere.
- **Pines, un solo toque.** Es un ajuste nuevo, no un fallo: se queda en `TODO.md`.
- La casilla «Recibir desde SuperCollider» solo guarda la preferencia; ya lo dice
  el código.
- El diálogo suelto de Audio (`synth:toggleAudioSettings`) no lo abre nadie: está
  dentro de Ajustes. Código muerto, y su copia oculta no se retraduce del todo.
- La pista del huevo de pascua va solo en español: `easterEgg.js` no puede importar
  nada, por diseño.
- «Error crítico al iniciar» (último recurso, antes de que haya textos), y las
  palabras de dos herramientas de desarrollo (`contadorVista`, `buildVersion`).
- Las etiquetas de los mandos en inglés (`Level`, `White noise`…) son los rótulos
  del instrumento.

## Para el changelog

- La interfaz entera cambia de idioma al momento, también Audio y Grabación y las
  burbujas de los mandos; y ya no se ven claves internas en lugar de textos.
- En el móvil, todo se alcanza: la barra rápida se dobla en filas con el aparato de
  pie, la ventana de Patches cabe entera (en apaisado no se podía cargar un patch)
  y Ajustes aprovecha mejor la pantalla.
- En la app instalada en Android, «atrás» cierra lo que esté abierto y pide un
  segundo toque para salir.
- Escape cierra las ventanas de una en una, y los atajos de teclado ya no actúan
  por debajo de un diálogo. Los atajos con cifras van en cualquier teclado.
- «Borrar todas» las asignaciones MIDI vuelve a borrarlas.
- El prefijo y el modo de OSC elegidos en Ajustes se aplican de verdad, y al momento.
- El clic derecho en el marco de un panel flotante abre su menú, y las notas nuevas
  no nacen fuera del panel.

## La sesión grabada, otra vez (30-dic-2026)

Cuarenta conciertos al azar con semilla (`tests/sesion/sesionAlAzar.test.js`): mandos, pines, teclas de varias manos, joystick,
abrir un sonido, deshacer y rehacer, grabados, guardados, abiertos en un Synthi que estaba de otra manera y reproducidos. Acaban
igual y cada tecla sale a menos de 10 ms de su hora; con la página dormida a ratos, todo sale y en su orden. Un fichero cortado
por cualquier sitio se rechaza; con cosas cambiadas por dentro, o se rechaza o llega al final. El banco lleva dos osciladores,
una matriz, el teclado de arriba y un joystick: **no lleva el secuenciador** ni sonido.

| Qué pasaba | Causa | Arreglo (`tests/sesion/sesion.test.js`) |
|---|---|---|
| Al tocar encima cincuenta veces, la sesión se paraba sola | Su paso se caía del historial, que guarda cincuenta, y se tomaba por deshecho | `undoRedoManager.deshecho()` distingue lo caído de lo deshecho |
| Pedir otra mientras se ponía el patch de la primera no hacía nada | `tocar()` se salía | Espera a que acabe |
| Más de un día grabando daba un fichero que luego no se abría | El tope solo estaba al leer | La grabadora se para ahí y avisa |
| Una nota retenida que no es una nota dejaba el teclado con ella dentro | No se comprobaba | Se comprueba |

**Visto leyendo el código y sin reproducir**: *en el móvil*, si el sistema cierra la página a media grabación, se pierde: solo se
pregunta al cerrar o recargar. Lo decide Carlos.

Las otras dos sospechas eran ciertas (`tests/sesion/sesionYSecuenciador.test.js`):

| Qué pasaba | Causa | Arreglo |
|---|---|---|
| Al deshacer un sonido de ejemplo mientras se graba, la sesión se reproducía con el secuenciador parado y vacío | La foto se tomaba antes de reponerlo | `applyPatch` lo repone (`alPonerlo`) y después avisa |
| Tras «Reiniciar», o reiniciar el módulo, el secuenciador seguía corriendo al reproducir | El Master Reset no pasaba por donde oye la grabadora | El reinicio entero se apunta como un patch; el del módulo, como su botón |
| Guardar una sesión con otra ya grabada daba la nueva por guardada | No se miraba cuál era | Se mira |

## Los ajustes (30-dic-2026)

`tests/ui/ajustesCatalogo.test.js` recorre el catálogo entero, la grabadora y OSC, y cada sesión es un hilo nuevo, como al abrir: cada
ajuste se cambia, llega a quien lo usa, se guarda y sigue ahí. Eso ya iba bien. Lo que no, y está arreglado:

| Qué pasaba | Arreglo |
|---|---|
| Con el almacenamiento prohibido (probado haciendo que nombrarlo dé error, como con las cookies bloqueadas), la aplicación no abría | `utils/almacen.js` pone otro en su lugar, que dura lo que la página |
| Lleno: los interruptores fallaban antes de hacer efecto, y con «Empezar con el audio» quitado la aplicación no abría | `guardarAjuste()`: vale hasta que se cierra, y se avisa |
| Lleno: el autoguardado fallaba callando, y un patch que no cabía se daba por guardado | Se avisa una vez; el patch espera a estar escrito |
| Un valor roto: listas en blanco, interruptores en «no», el audio apagado, salidas que no se podían grabar, la página de OSC sin hacerse | Vale lo de serie, en Ajustes y para quien lo usa |
| «Volver a los de serie»: al recargar se guardaba otra vez lo último que había, y el modo de tocar el teclado se quedaba | Los dos se van |

En Chromium, recorridas las páginas y cambiado cada control una vez (33 y el idioma), sin errores, y al recargar está todo. El menú de
escritorio no pide nada nuevo: `menuFrenteALaWeb.test.js` ya compara todos los controles, sus valores y sus nombres.

**Queda:**

- En `ui/audioSettingsModal.js`, sin tocar porque lo cambia otra rama: con el almacenamiento lleno, elegir la latencia, la tarjeta o la
  salida da `QuotaExceededError` y no se dice. Se arregla cambiando sus `localStorage.setItem` por `guardarAjuste`.
- **Para Carlos**: «Volver a los de serie» borra también las notas pegadas en los paneles, y no lo dice. O se quedan, como las
  asignaciones MIDI, o se añade al texto.

## Los tutoriales y «Cómo está el Synthi» (30-dic-2026)

Se ha mirado el comportamiento, no los textos. `tests/tutoriales/catalogo.test.js` ya recorría los 63; ahora además cada uno se deja en cada
paso y se sigue otro día (con su foto, o rehecho si ha cambiado de versión), se vuelve atrás y se repite. Y ningún texto de la tarjeta falta
ni sobra. En los demás idiomas los tutoriales no están, y se avisa.

| Qué pasaba | Arreglo |
|---|---|
| Acabado con algo de antes estropeado, «Reponerlo» lo ponía y el aviso no se iba | La guía lo quita al reponerlo |
| Acabado, empezar otro desde ☰ → Aprender o abrir un sonido lo apuntaba como a medias, en el último paso | Queda hecho |
| Con una sesión sin patch de partida sonando (las de un `.seq`), seguía moviendo mandos dentro del tutorial | Al empezar, se para |

`design/tutoriales/interrumpir.mjs` hace en Chromium lo que se le puede cruzar a uno: salir a la mitad, empezar otro, deshacerlo todo, abrir
un sonido, quitar la llave (también con «Hazlo por mí» en marcha), cerrar la ventana de su panel y recargar. En todos vuelve igual lo que
tenía quien tocaba. Lo guardado a medias son unos 5 KB por tutorial.

«Cómo está el Synthi»: sin fallos. Las órdenes tienen tope de 100 y los errores de 50; todo se escribe como texto, nunca como código; y con
300 patches al azar, lo que dice que duerme es lo que duerme `core/dormancyManager.js`, y nada de lo que se oye (`tests/estado/arbol.test.js`).
