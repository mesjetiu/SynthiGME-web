# El convertidor de altura a tensión, comprobado (diciembre de 2026)

El del panel 4. Las páginas son las del PDF, en el repo de los manuales; lo citado está allí afinado a vista.

- **T**: el manual técnico de 1982, sección 22 (PDF 16 y 17). **C**: el circuito, D100-25 C1 (PDF 56). **L**: la placa (PDF 81). **W**: el mando (PDF 104). **HB**: Handbook (PDF 86 a 89).
- 1 unidad digital son 4 V. Las cuentas, desde las piezas y comparadas con lo que sale: `node design/altura-tension/circuito.mjs`.

## Cómo va

No cuenta cruces por cero, como hacía aquí. La señal pasa por un amplificador logarítmico y por un **filtro que se mueve solo**: un lazo busca el corte con el que lo que sale tiene siempre la misma fuerza. Así
persigue la nota más grave y se quita de encima los armónicos. Cada ciclo limpio devuelve un condensador a su sitio, que de ahí cae con el logaritmo del tiempo: su media es la nota, en octavas. Cuando la señal se
apaga, se queda guardada la última.

El texto de T cuenta otro principio (un monoestable y su relación marca-espacio); el plano, que es de septiembre de 1982, tiene ya la rampa logarítmica.

## De cada cosa

| Qué | El de verdad | De dónde sale | Qué hacía aquí | Ahora |
|---|---|---|---|---|
| **Qué oye** | La fundamental, con cualquier onda | C: A2, A4, A6, A7 | dos cruces por cero por ciclo: con ondas de muchos cruces, notas falsas | ***el filtro que se mueve solo*** |
| **Hasta dónde** | De 100 a 8000 Hz; por debajo de 250 no se diseñó | C, resuelto; T | de 250 a 8000, cortado | ***de 100 a 8000***; de 100 a 150 tiembla un poco |
| **0 V** | En **320 Hz** | C: «ADJUST FOR 0V… 320 HZ (SYNTHI 100)» | en 440 | ***en 320*** |
| **Voltios por octava** | 1 | C: 0,95 a 25 °C y 1,00 a 40; HB | 1 | igual |
| **Pitch Spread** | De nada, a 0, a una octava por octava, a 10. **No invierte ni pasa de una** | W: 10K LIN de diez vueltas entre la salida y 0 V | de −2 a +2, con el uno por uno en 7 | ***como el de verdad*** |
| **Un salto de octava** | La mitad en 38 ms, casi todo en 54 | C: A10, C16, A11 | de golpe | ***igual que el de verdad*** |
| **Al apagarse la nota** | Se queda en ella | C: Q10, A11; HB | igual | igual, y sin guardar la nota falsa del final |
| **Lo más flojo que oye** | Unos 20 mV | estimado | 80 mV | ***20 mV*** |

El mando del Handbook (0 invierte, 5 nada, 7 octava por octava, 10 dos por una) es de una máquina anterior. En la de Cuenca, el cableado de 1982 lo lleva de la salida a 0 V.

## Lo medido

- De 150 a 8000 Hz, con seno, sierra y cuadrada, menos de un cent de error. A 100 Hz tiembla ±11 cents, y a 150, ±2.
- **Con la fundamental floja**: con el 40 % de la energía va bien en todo el recorrido. Con el 20, desde 200 Hz. Con el 10 % se va a la octava hasta 250 Hz, y más arriba, a ratos. El Handbook avisa: «10 %».
- Un vibrato de ±60 cents a 6 Hz sale entero.
- **Una nota que se apaga** poco a poco se guarda exacta. **Una cortada en seco** la baja unas décimas (0,3 V desde una nota de 1 V), porque el circuito tarda un poco en notar que no hay nada.
- Desde el silencio, la tensión baja un momento a −2,5 V antes de llegar a la nota, unos 60 ms después.
- En la aplicación entera, un sonido por la entrada 1, el convertidor y el Pitch de un oscilador: 160, 320, 640, 1280 y 2560 Hz dan −1, 0, 1, 2 y 3 V.

## Lo que no consta o es estimado

- **Dos ajustes de la placa, hallados con el circuito resuelto.** El manual solo dice «set for widest range of tracking»: el ancho mayor sale con un 5 % de la señal en el primero (PR2) y 5,3 V en el segundo (PR4). Son
  `filtro.entra` y `lazo.ajuste`, en `configs/modules/pitchToVoltageConverter.config.js`. Con el doble o la mitad, casi no cambia nada.
- **PR4, donde lo cuelga el plano, no haría nada.** Para que haga lo que manda el manual tiene que ir a +12 V. Se ha tomado por errata.
- **El umbral** (`entrada.minima`): depende de lo que se desvíen dos operacionales.
- **1 V por octava justo**, y no los 0,95 que da la placa a 25 °C: dentro del mueble hace calor, y el manual dice que se ajusta a uno.
- **La precisión es mejor que la del de verdad**, que se movería con la temperatura.

## Lo que cuesta

En un PC: 1,8 % de un núcleo con señal, 0,15 % sin ella; sin enchufar, nada. Todos juntos, y con el procesador frenado, en `../../design/coste/LEEME.md`.
