# Los tres moduladores de anillo, comprobados (diciembre de 2026)

Los del panel 1. Las páginas son las del PDF, en el repo de los manuales; lo citado está allí afinado a vista.

- **C**: el circuito, D100-05 C1 (PDF 34). **L**: la placa (PDF 61). **W**: el mando (PDF 85). **HB**: Handbook (PDF 42 a 49).
- 1 unidad digital son 4 V. El circuito, resuelto aparte desde las piezas y comparado con lo que suena: `node design/anillo/circuito.mjs`.

## De cada cosa

| Qué | El de verdad | De dónde sale | Qué hacía aquí | Ahora |
|---|---|---|---|---|
| **Qué es** | Un multiplicador (4214AP): A · B / 10, en voltios | C | A · B, en unidades: 2,5 veces más de la cuenta | ***A · B / 10*** |
| **Una tensión fija en una entrada** | **No pasa**: dos condensadores de 47 µF en serie la quitan (2,9 Hz). Lo que se mueve despacio pasa según lo deprisa que se mueva | C: C2, C3, R2, R3; HB lo cuenta igual | abría la otra entrada, como un amplificador | ***no pasa*** |
| **Hasta dónde llega la entrada** | ±10 V, un LF355 a ±12 V | C: IC1, IC2 | redondeaba desde 3,2 V y topaba en 4 | ***±10 V*** |
| **Salida** | ×4,3 detrás del mando, con tope en 10,5 V | C: R11, R12, IC4 | ×1, sin tope | ***las dos cosas*** |
| **Lo que se cuela con una sola entrada** | 5 mV de 8 V | HB | nada | ***5 mV*** |
| **Level** | 10K logarítmico, entre el multiplicador y el ×4,3 | W | logarítmico, al final | ***en su sitio*** |
| **Dos notas agudas** | La suma se sale de lo que se oye | — | se doblaba y sonaba como una nota ajena | ***se quita***: multiplica al doble de velocidad |
| **Tensión de control** | No tiene | HB: «no relevant parameter to control» | ninguna | igual |

Dos señales de 4 V dan su suma y su resta con 3,1 V cada una, y antes con menos de 2. Las seis columnas y las tres filas, probadas de una en una en la aplicación entera.

## Lo que no consta o no es exacto

- **La polaridad del producto**: el plano no deja claro a qué patas va cada entrada. Se ha tomado positiva. Solo se notaría al mezclar la salida con otra cosa.
- **El divisor de octava del Handbook** (la salida, enchufada a la otra entrada) **aquí no sale bien**: funciona a unas alturas y a otras no. Con 8 V, 220 Hz da 110 clavados, y 440 casi no da nada. Es el
  retardo que lleva toda realimentación por la matriz (128 muestras, unos 3 ms), y no de este módulo.
- Los ajustes de cero de la placa se dan por bien hechos.

## Lo que cuesta

Uno, en un PC: 0,4 % de un núcleo. Todos juntos, y con el procesador frenado, en `../../design/coste/LEEME.md`.
