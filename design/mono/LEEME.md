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

Sin pasar todavía ahí. `VUELTAS` no vale: cuenta con herramientas de Chromium.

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

## Lo que no vigila

- **El dedo**: ni el toque, ni el pellizco, ni encender el mando antes de moverlo.
- **Cómo suena**: solo que no haya NaN ni se dispare. Un chasquido o un nivel
  cambiado no los ve.
- El vernier, el doble clic, el botón derecho y las teclas de atajo; el MIDI, el
  OSC, la sala, las grabaciones y los tutoriales.
- El osciloscopio, los voltímetros y los botones del secuenciador no pasan por el
  ratón: se ponen por dentro o con un clic de la página.
- La memoria, solo en vueltas cortas: una hora seguida no se ha pasado.
