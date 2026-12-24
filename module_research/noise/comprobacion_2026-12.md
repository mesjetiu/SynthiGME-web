# Los dos generadores de ruido, comprobados (diciembre de 2026)

Los del panel 3. Las páginas son las del PDF, en el repo de los manuales; lo citado está allí afinado a vista.

- **C**: el circuito, D100-01 C1 (PDF 30). **L**: la placa (PDF 57). **W**: los mandos (PDF 82). **HB**: Handbook (PDF 27).
- 1 unidad digital son 4 V. El circuito, resuelto aparte desde las piezas y comparado con lo que suena: `node design/ruido/circuito.mjs`.

## De cada cosa

| Qué | El de verdad | De dónde sale | Qué hacía aquí | Ahora |
|---|---|---|---|---|
| **De dónde sale el ruido** | La unión de un transistor al revés, muy amplificada | C: Q2, Q3, A1 | sorteo de `Math.random()`, igual de probable todo | sorteo ***con forma de campana***, uno por generador |
| **Colour** | La misma red que el filtro de los canales de salida: a la izquierda apaga agudos, a la derecha quita graves de verdad. En el centro, 3,5 dB más de graves que de agudos | C: R6 a R8, C5, C6; W | plano en el centro, y a la derecha solo subía los agudos 6 dB | ***la red entera*** |
| **Lo fuerte que sale al girar Colour** | **Siempre igual**: un control automático de ganancia mide detrás de Colour y corrige | C: D1, R9, C2, Q1 | el oscuro salía más flojo | ***siempre igual*** |
| **Level** | 10K logarítmico, antes del último amplificador | W; C | logarítmico, al final | ***en su sitio*** |
| **Salida** | ×4,3, con tope en ±10,5 V | C: R11, R12, A3 | sin tope | ***las dos cosas*** |
| **Hasta dónde baja** | Dos condensadores, a 4,8 y 3,4 Hz | C: C3 con R3, C7 con R10 | sin nada que lo cortara | ***los dos*** |
| **Tensión de control** | No tiene | W; HB | ninguna | igual |

Con Level a tope sale a unos 2,2 V eficaces, parecido a lo de antes. Las dos filas de la matriz, probadas en la aplicación entera, hasta la salida del canal.

La casilla «Filter bypass» de Ajustes se ha quitado: solo servía para no calcular Colour en el centro, y en el centro no es plano.

## Lo que no consta o es estimado

- **Lo fuerte que sale.** Depende de con cuánta tensión empieza a cerrarse el transistor del control de ganancia, y ese modelo varía mucho de una pieza a otra. Se han tomado 0,5 V eficaces antes del último
  amplificador. Se cambia con `agc.nivel`, en `configs/modules/noise.config.js`.
- **Lo que tarda en soltar** el control de ganancia: solo se vacía por las fugas de un diodo. Se ha tomado 1 s. Se nota, poco, al girar Colour deprisa.
- **La placa y el plano no llevan las mismas piezas**: C3 es 0,1 µF en la placa y 0,33 en el plano; C7, 0,047 y 0,47. Se ha seguido el plano, que es un día posterior. Con las de la placa el ruido tendría menos graves.

## Lo que cuesta

Uno, en un PC: 0,15 % de un núcleo; sin enchufar, nada. Todos juntos, y con el procesador frenado, en `../../design/coste/LEEME.md`.
