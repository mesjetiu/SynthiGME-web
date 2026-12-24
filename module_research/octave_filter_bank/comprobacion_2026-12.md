# El banco de octavas, comprobado (diciembre de 2026)

Panel 2. Las páginas son las del PDF, en el repo de los manuales, y lo citado está allí afinado a vista.

- **C1** y **W1** de D100-22 (PDF 52 y 101): el circuito y los mandos. La lámina de la placa (PDF 77) está tachada, «OLD», y es de otra versión: no vale.
- **HB**: Handbook (PDF 50 y 51).
- 1 unidad digital son 4 V. Resuelto aparte: `node design/filtros/circuito.mjs`, al final.

| Qué | El de verdad | De dónde sale | Qué hacía aquí | Ahora |
|---|---|---|---|---|
| **Los centros** | Los que dan sus condensadores: **59, 116, 241, 433, 955, 1969, 4332 y 7924 Hz** | C1, tabla de C1 y C2, con 120K, 120K y 1M | 63, 125, 250… exactos | ***los de las piezas*** |
| **Lo estrecho de cada banda** (Q) | **2,04** | C1 | 1,41 | ***2,04*** |
| **Ganancia de cada banda** | ×4,17 (12,4 dB) en el centro | C1 | 10 dB para todas juntas | ***la suya*** |
| **Con todo a tope** | No es plano: de 8,3 dB entre bandas a 14,5 dB donde se suman (240 Hz) | C1. HB: 10 dB ±1,5, «resonantly tuned» | casi plano | ***con sus ondas*** |
| **Pendiente** | 12 dB por octava, contando los dos lados | C1; HB | igual | igual |
| **Los mandos** | 10K logarítmicos | W1 | igual | igual |
| **Los topes** | Cada filtro y las dos sumas, a unos 10 V | C1: 5534 y LF355 a ±12 V | solo la salida | ***todos*** |
| **La polaridad** | Tres operacionales que invierten: sale al revés | C1 | al derecho | ***invertida*** |

## Lo que no cuadra del todo

- **La banda de 500 da 433 Hz**, un 13 % menos, y el Handbook promete ±10 %. Los 0,0015 µF están claros en el plano.
- **HB dice que con todo a tope la señal «sale igual, con algo más de nivel»**. Con estas piezas hay 6 dB entre lo más alto y lo más bajo.
- El «very slight breakthrough» con todo a cero no se ha puesto: no sale del plano.

`octave_filter_bank_notebooklm.txt`, de aquí al lado, es anterior y repite el Handbook: manda esta hoja.
