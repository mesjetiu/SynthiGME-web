# El eco, comprobado (diciembre de 2026)

El Echo A.D.L. del panel 1. Se hizo ya desde su plano el 18-dic-2026, pieza a pieza (`NOTAS.md`), así que aquí solo va lo que se ha vuelto a mirar.

- **C**: el circuito, D100-09 C1 (PDF 38). **L**: la placa (PDF 64). **W**: los mandos (PDF 89).

| Qué | El de verdad | De dónde sale | Qué hacía aquí | Ahora |
|---|---|---|---|---|
| **Cuánto gana** | ×0,27 a la entrada, ×3,3 en la suma y ×11 detrás del mando: a tope, la directa sale **×9,8** | C: R1, R26, R33 | ×1 | ***×9,8*** |
| **Hasta dónde llega** | ±10,5 V, en la suma (IC7) y en la salida (IC11) | C | sin tope | ***los dos topes*** |
| **Level** | 10K logarítmico, entre los dos operacionales | W | logarítmico, al final | ***en su sitio*** |
| **Los filtros** | Tres polos con un pico «deliberado» de 0,55 dB. Solo sale con C7 de 14,4 nF, dos condensadores en paralelo; con 12,2, no hay pico | C, manual, sección 14 | 14,4 nF | igual |
| **Delay LIN; Mix, Feedback y Level LOG** | | W | así | igual |

## Lo que no consta o no es exacto

- **R33**: el plano dice 33K (×11) y la placa, que es anterior, 100K (×4,3). Se ha tomado el plano. Se cambia con `outputGain`, en `configs/modules/echo.config.js`.
- **A cuántos voltios recorta la línea de retardo** (2,5) sigue estimado: la hoja del SAD 4096 no se ha encontrado.
