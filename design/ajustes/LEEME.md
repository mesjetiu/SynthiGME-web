# La ventana de Ajustes, rehecha (24-dic-2026)

Lo pidió Carlos: «queda rarísimo y además el móvil se ve fatal». Cómo era, en `antes/`; cómo es, en `despues/`.

## Qué había, y qué se ha hecho con cada cosa

Seguido cada ajuste hasta donde se usa. Lo guardado en el navegador conserva su clave, salvo donde se dice.

| Ajuste | ¿Hace algo? | Qué pasa con él |
|---|---|---|
| Idioma, autoguardado, guardar al salir, restaurar, preguntar antes | sí | se quedan, en General |
| Preguntar al empezar de cero, pantalla encendida, actualizaciones, reportes | sí | se quedan, en General |
| Vista general, modo de trabajo, inclinación, luz | sí | se quedan, en Pantalla |
| Brillo, flujo de señal, mandos, pines inactivos, visor del secuenciador, valores en los tooltips, recordar la disposición | sí | se quedan, en Pantalla |
| **Rótulos de las matrices fijos** | sí, pero solo se podía desde el menú de un panel | **nuevo aquí** |
| Mover con un dedo, varios mandos a la vez, faders lineales, atajos | sí | se quedan, en **Manejo**, que es nueva |
| Motor de audio, arrancar con él, tarjetas, latencia, grabación | sí | se quedan, en Audio |
| Las tres matrices de conexión | sí | rehechas, cada una en su página |
| **Encender y apagar el MIDI** | sí, pero solo desde el menú de escritorio | **nuevo aquí** |
| OSC, trece controles | en la web, nada: hace falta la aplicación | en la web no sale; en el escritorio, igual |
| Tolerancia de los pines, nitidez del zoom, dormir módulos | sí | se quedan, en Avanzado |
| Avisos al dormir módulos | sí | se queda, en «Para desarrollo» |
| «Toasts de debug para todas las optimizaciones» | encendía la casilla de al lado, y nada más | **fuera** |
| Escala de renderizado | sin control desde hace tiempo, y la guardada se seguía aplicando sin poder quitarla | **fuera**, y ya no se aplica |
| La ventana de audio aparte | nadie la abría, y se construía entera en cada arranque | **fuera** |

## Cómo es

- **Una lista** (`ui/ajustes/catalogo.js`) dice qué ajustes hay, dónde se guardan y a quién avisan; la ventana (`ui/settingsModal.js`) la pinta y la mantiene al día. Los tres ficheros de antes sumaban 8.200
  líneas; ahora son 2.300 en diez.
- **Del estilo del ☰** (`design/menu-rapido/LEEME.md`): el mismo fondo, el mismo ámbar, y cada ajuste en una fila que se pulsa entera, con su nombre, para qué sirve en una línea y el control a la derecha.
- **En el móvil, a pantalla completa.** Tumbado, las secciones a la izquierda y la página al lado; de pie, primero la lista de secciones y dentro la página. Al girar se sigue donde se estaba. «Atrás» y
  Escape suben un escalón, y el último cierra.
- **El título, una sola vez.** Lo largo (conexiones, pistas, atajos) está en su página, y no en medio de las demás.

## Las conexiones con el sistema

- Un botón de 44 px en cada cruce con el dedo, y de 34 con el ratón, que es lo que hace falta para que quepan las dieciséis salidas. Los nombres de filas y columnas no se van al desplazarse.
- En estéreo se guardan **por tarjeta**: en la clave de siempre las de la tarjeta del sistema, y en `clave@tarjeta` las demás. Una tarjeta que aún no tiene nada empieza con lo que hubiera en la de siempre.
- En multicanal se guardan una vez, porque las tomas son las del Synthi.
- **Si cambia el número de canales** no se pierde nada: lo de los que ahora no hay se guarda, y los que no se habían visto nunca nacen como de serie. Por eso al pasar de mono a estéreo la derecha suena.
- Si la tarjeta elegida desaparece, suenan las conexiones de la que la sustituye.

## Lo que se ha arreglado de paso

- Cada 10 minutos, el autoguardado no guardaba nunca: faltaba en la tabla de `constants.js`.
- «Volver a los de serie» borra también el último estado. Las asignaciones MIDI y los atajos se quedan (Carlos, 24-dic-2026): se han hecho a mano, y tienen su propio botón.
- Las barras de desplazamiento salían blancas en toda la aplicación.

## Medido

Pantallas que hay que bajar para verlo todo, y controles de menos de 40 px, que es poco para un dedo:

| | Móvil tumbado (852 × 393) | | De pie (393 × 780) | |
|---|---|---|---|---|
| | antes | ahora | antes | ahora |
| Pantalla (era Interfaz) | 15,4 y 63 | 2,3 y ninguno | 7,9 | 1,3 |
| Audio | 10,9 y 93 | 2,1 y 1 | 4,9 | 1,1 |
| General | 3,0 | 1,4 | | 1,0 |
| Avanzado | 2,7 | 1,1 | | 1,0 |

Los pocos que quedan por debajo son botones de 36 px en filas más altas.

## Cómo se comprueba

- `node design/ajustes/ver.mjs <carpeta> movil|pie|pc [idioma]`: capturas y medidas. Con `GIRA=1`, girándolo con la ventana abierta; con `MULTI=1`, con las 16 salidas y las 14 entradas.
- Los cruces, uno a uno, y lo guardado por tarjeta: `tests/ui/audioSettingsModalDispositivos.test.js`. Con sonido de verdad: `scripts/tools/comprobar-envios.mjs`, y `design/multicanal/aplicacion/` para el multicanal.
- En el escritorio: `design/electron/probar_escritorio.mjs`, que pulsa el menú nativo opción por opción.

## Cómo se deshace

- Los nombres y las frases, en `translations.yaml`. El orden y en qué sección va cada cosa, en `catalogo.js`.
- Para enseñar OSC en la web: quitar el `hayOsc()` de `ui/settingsModal.js`.
