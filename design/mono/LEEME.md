# El mono

Un guion con semilla que toca el Synthi entero al azar, callado, y vigila lo que
no debería pasar nunca, se toque lo que se toque. Solo Chromium; abre `src/`.

    node design/mono/mono.mjs <carpeta> 1-10 300

Cada semilla es siempre la misma lista de acciones: mandos (puestos, arrastrados
y con la rueda), pines (poner, quitar, cambiar de color), deshacer, rehacer,
teclas, secuenciador, reiniciar un módulo, un panel o todo, ventanas, Ajustes,
abrir sonidos, guardar y recuperar patches. Una de cada cuatro no espera a que
acabe la anterior, como quien toca deprisa.

## Lo que vigila

- Errores de la consola, promesas sin atender y worklets que se rompen.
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
    VUELTAS=5 node design/mono/mono.mjs <carpeta> 1 100    la misma lista cinco veces: lo que queda vivo

Cuenta como fallo del Synthi si se repite y se reduce a unos pocos pasos; si no,
primero hay que sospechar del mono.
