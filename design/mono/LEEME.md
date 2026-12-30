# El mono

Un guion con semilla que toca el Synthi entero al azar, callado, y vigila lo que
no debería pasar nunca, se toque lo que se toque. Abre `src/`; con
`WEB=../../docs`, lo compilado.

    node design/mono/mono.mjs <carpeta> 1-10 300

Cada semilla es siempre la misma lista de acciones: mandos (puestos, y movidos
con el ratón), pines (poner, quitar, cambiar de color), deshacer, rehacer,
teclas, secuenciador, reiniciar un módulo, un panel o todo, ventanas, Ajustes,
abrir sonidos, guardar y recuperar patches. Una de cada cuatro no espera a que
acabe la anterior, como quien toca deprisa.

Empieza con un sonido de ejemplo de los que suenan solos, y abre otro cada 60
acciones, después de la revisión, para que la salida tenga algo que vigilar. La
línea de cada semilla dice en cuántas de cada 100 acciones había sonido.

**Los gestos son del ratón del navegador**, no sucesos inventados: el mono va al
panel, mira que nada tape el mando (si lo tapa una ventana, la cierra) y hace lo
que ese mando pide: arrastrar, un clic en las palancas, un clic en su ángulo en
los selectores, coger el asa en los deslizantes. Nunca empuja contra el tope.

## Lo que vigila

- Errores de la consola, promesas sin atender y worklets que se rompen.
- Que el gesto mueva el mando. Y que la rueda **no** lo mueva: es de la vista, y
  con Ctrl, del zoom.
- La salida: NaN, infinitos o un pico de más de 100. Y al acabar, cada worklet
  por separado, llegue o no a la salida.
- Cada 60 acciones deshace todo y lo rehace todo: tras cada paso, el estado
  serializado ha de ser el de su foto, y al final, el que había.
- Que cada pin dibujado tenga su conexión, y cada conexión su pin.
- Que guardar, reiniciar y recuperar un patch lo deje como estaba.
- Que de fábrica esté como recién abierto, y callado.

## Cuando sale un fallo

Queda en `fallo-<semilla>-<n>.json`, con sus acciones.

    REPITE=<fichero> node design/mono/mono.mjs <carpeta>   lo repite
    REDUCE=<fichero> node design/mono/mono.mjs <carpeta>   busca las menos acciones con que sale (MINUTOS=8)
    VUELTAS=5 node design/mono/mono.mjs <carpeta> 1 60     la misma lista cinco veces: lo que queda vivo (solo Chromium)

Cuenta como fallo del Synthi si se repite y se reduce a unos pocos pasos; si no,
primero hay que sospechar del mono.

## Comprobar al propio mono

`SABOTAJE=` rompe algo adrede, solo en la página de la prueba, y el mono ha de
avisar. Con el de deshacer, `REDUCE` pasó de 120 acciones a 1.

| `SABOTAJE=` | Qué rompe |
|---|---|
| `consola` | reiniciar algo deja un error en la consola |
| `nan` | una nota del teclado mete un NaN en la salida |
| `deshacer` | deshacer no devuelve el nivel del seno de los osciladores |
| `gesto` | el arrastre no llega a los mandos |

Para repetir o reducir un fallo provocado, el mismo `SABOTAJE=` delante.

## En otro navegador

    NAVEGADOR=firefox node design/mono/mono.mjs <carpeta> 11 300
    NAVEGADOR=webkit WEBKIT=<su pw_run.sh> node design/mono/mono.mjs <carpeta> 11 300

    ESCRITORIO=<perfil vacío> node design/mono/mono.mjs <carpeta> 21 300     Electron sin empaquetar, con `src/` copiado en `dist-app/`
    HORA=60 node design/mono/mono.mjs <carpeta> 100                          la misma página, semilla tras semilla; cada 10 minutos, lo que queda vivo

    FOTOS=700,1500 node design/mono/mono.mjs <carpeta> 100                   dos fotos de la memoria, tras tantas acciones, y cuánto queda al vaciar la consola
    node design/mono/comparar_fotos.mjs <una> <otra>                         qué hay de más en la segunda, por clase, y de dónde cuelga (cada foto, 50 MB: se borran)

`CERROJO=<fichero>` reparte el navegador con otras pruebas: lo suelta cada nueve minutos, con la página abierta. `VUELTAS` y
`HORA`, solo en Chromium. Firefox, sin tarjeta de sonido, no lo arranca: se dice y se sigue; con una de prueba (PulseAudio y su salida nula), sí.

## Lo pasado

30-dic-2026, Chromium, 300 acciones por semilla:

- 1 a 10, con el mono de antes (los gestos, a medias; la 6 y la 7, sin sonido):
  sin fallos.
- 11 a 20, con este: sin fallos. De 210 gestos, 209 mueven su mando y el otro es
  un selector que ya estaba en esa posición; 8 más no se hicieron, por estar
  tapado el mando. La rueda, 122 veces, no giró ninguno. Suena entre 22 y 87 de
  cada 100 acciones, según la semilla: un canal cerrado al azar lo calla.
- `VUELTAS=5`, semillas 1 y 2, 60 acciones: tras la primera vuelta, los nodos de
  audio se quedan en 251, y en 256 a 260. El montón de JavaScript va de 15 a 17-18
  MB, subiendo cada vez menos: si crece de verdad lo dirá una hora seguida.

El mismo día, en lo demás:

- **Escritorio**, 21 a 23, 300 acciones: sin fallos.
- **WebKit**, 11 a 15: sin fallos. La 12 abrió a la tercera: la página se cayó dos veces antes de empezar.
- **Firefox**, 11 a 15, con salida de sonido de prueba: la 13, sin fallos; en las otras, un arrastre que no movía su mando. **Era el mono**, y arreglado
  pasan las cinco: abajo.
- En Firefox, mientras nadie contesta al permiso del micrófono, un pin de los que lo piden se queda esperando (visto en la 11 y la 12). El mono lo concede ya solo; qué
  pasa con quien no contesta no se ha mirado.
- **45 minutos de uso en Chromium, en 99 de reloj (la hora no se acabó: la cortó el límite de tiempo del guion): el montón no se para.** De 12,7 MB a 23,7, 30,3, 36,5, 42,3 y 48,9 tras cada tanda de nueve minutos (unas 800
  acciones), ya limpio (**era la consola: abajo**): unos 6 MB por tanda, que son 10 por cada 15 minutos de uso, el doble de la regla (5). Los nodos de audio sí se
  paran, en 316. Falta saber de quién es: comparar dos fotos del montón, y descartar antes al mono y a la consola, que guarda lo que se le escribe.
  En ese rato, un aviso: un arrastre que no movió `osc/12/pulseLevel` (semilla 106, acción 36). Desde el principio no se repite, dos veces
  seguidas: ahí el mando está tapado por la ventana de patches. No cuenta.
- **Un mando movido con su módulo sin pines** (`design/coste/despertar_mandos.mjs`). En WebKit entra en su sitio (a menos de 2,5 dB), menos las
  octavas, casi mudas los primeros 40 ms. **En Firefox se le oía llegar** (arreglado en Q10: `design/coste/LEEME.md`): de 3 a 15 ms después de poner el pin se aparta de 13 a 25 dB en
  el ruido, el paso bajo, el anillo, la reverberación, el eco y las octavas; las tensiones y el retorno, bien. El color del ruido
  se aparta 4,5 dB en los dos: mirar primero si es de la medida.
- **Un botón del secuenciador antes de que cargue el sonido** se perdía: arreglado, y visto en los tres (`boton_pronto.mjs`).

### El arrastre muerto en Firefox era el mono, que sacaba el ratón de la página (Q10b, 30-dic-2026)

Semilla 15: el que no se mueve es el `osc/2/frequency` de la acción 40, pero la causa está en la 35. Allí el mando había quedado a 15 px del borde de arriba, tras
un zoom con la rueda, y el mono lo arrastraba 115 px hacia arriba: hasta 100 px fuera de la página. A Firefox, llevado por un guion, fuera no le llega que el
botón se suelta: ni `pointerup` ni nada. Ese mando se queda con el ratón cogido, y al coger el siguiente llega su `lostpointercapture`, que acaba el arrastre nuevo.

- Sale en las dos pasadas con las acciones 33, 35, 36 y 37 (rueda, arrastre que se sale, nada, arrastre), y en ninguna de las tres sin la rueda, en que la 35 no se sale.
- Las otras tres semillas no se han mirado paso a paso: con el mono arreglado, pasan.
- **Con un ratón de verdad no pasa** (`raton_fuera.mjs`, Firefox con ventana y el ratón del servidor X): soltando fuera, por arriba o por abajo, el
  `pointerup` llega y el siguiente mando se mueve, 12 de 12. Así que ni el Synthi ni el navegador de quien lo usa.
- **El mono ya no sale de la página**: acorta el gesto y, si no cabe, vuelve a acercarse; si aun así se saliera, se para diciéndolo. Y cuando un mando no se
  mueve, el fallo trae los sucesos del puntero.
- Las cinco semillas, 300 acciones, en Firefox: sin fallos, 106 arrastres que mueven su mando, 0 que no y 2 sin hacer por estar tapado (antes, cuatro muertos). En Chromium, la 11 y la 12, igual que antes.

Queda dicho, sin tocar: si alguna vez se perdiera un `pointerup` de verdad, `knob.js` seguiría girando el mando con el botón suelto, y el siguiente arrastre
moriría igual. No se ha encontrado cómo llegar ahí con un ratón.

### La memoria que subía era la consola, no el Synthi (Q9, 30-dic-2026)

Dos fotos, tras 700 y 1500 acciones: de 18,6 a 24,1 MB. Al vaciar la consola, **17,4**: todo lo que subía, y más, era suyo. `src/`
escribe en ella el patch entero cada vez que abre un sonido o deshace (`applyPatch called with`), y la consola lo deja vivo. Cuánto,
contado con 3000 mensajes: con un guion conectado, los 3000; en un navegador sin nadie mirando, los últimos 1000. Por eso aquí no se paraba.

- **Lo publicado no los escribe**, ni la web ni el escritorio: se compilan para apuntar solo los errores. Nada que arreglar en `src/`.
- **El mono mide ya con ese registro** (`VIGILAR`), y lo fija `tests/utils/consolaPublicada.test.js`.
- **La regla** (menos de 5 MB por cuarto de hora, media hora seguida), con el registro así:

| 36 minutos de uso, semillas desde la 100 | al abrir | 9 min | 18 | 27 | 36 | por cuarto de hora, desde el 9 |
|---|---|---|---|---|---|---|
| antes, `src/` (45 minutos) | 12,7 | 23,7 | 30,3 | 36,5 | 42,3 | 10 |
| `src/` | 12,6 | 16,9 | 17,5 | 18,2 | 18,2 | 0,7 |
| lo publicado | 10,8 | 15,0 | 15,8 | 15,9 | 16,0 | 0,5 |

Lo que sube al principio es lo que se carga la primera vez: código, y dibujos y estilos que se guardan. El historial de deshacer tiene un tope de 50 pasos.
En lo publicado el mono deshace y rehace a ratos, pero no el repaso entero de cada 60 acciones, que necesita ver el historial por dentro; en `src/`, sí.
Con `src/`, dos avisos de un arrastre que no movió su mando (126, acción 39, `entrada/7`; 138, 31, `azar/key`): repetidas desde el principio, los mueven. No cuentan.
Sin medir: más de 36 minutos seguidos, otros navegadores, y un uso con grabaciones, sala o tutoriales.

## Lo que no vigila

- **El dedo**: ni el toque, ni el pellizco, ni encender el mando antes de moverlo.
- **Cómo suena**: solo que no haya NaN ni se dispare. Un chasquido o un nivel
  cambiado no los ve.
- El vernier, el doble clic, el botón derecho y las teclas de atajo; el MIDI, el
  OSC, la sala, las grabaciones y los tutoriales.
- El osciloscopio, los voltímetros y los botones del secuenciador no pasan por el
  ratón: se ponen por dentro o con un clic de la página.
- La memoria: la cuenta, pero no avisa sola. Y solo la de JavaScript de la página: la del audio y la de los dibujos, no.
