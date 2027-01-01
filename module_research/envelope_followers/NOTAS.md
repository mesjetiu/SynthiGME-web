# Envelope Followers (plano D100-14)

**Fuente: `Synthi 100 Technical Manual`, sección 20, y los planos D100-14 C1
(esquema, PDF 43) y D100-14 W (cableado, PDF 95)**, leídos a vista componente a
componente el 18-dic-2026; la transcripción afinada está en el repo privado
(`transcripciones/manual_tecnico_1982.md`). Ver `../README.md` para dónde está
el manual.

**Implementado el 18-dic-2026.** Código: `worklets/envelopeFollower.worklet.js`,
`modules/envelopeFollower.js`, `configs/modules/envelopeFollower.config.js`.
Tests: `tests/worklets/envelopeFollower.worklet.test.js` (las cuentas),
`tests/audio/worklets/slewFollower.audio.test.js` (en Chromium).

**Repasado el 24-dic-2026 contra los dos planos**: cuadra, sin cambios. Un matiz: la entrada
lleva 10K detrás de la resistencia del pin, y la web cuenta con un pin de 100K. Con uno rojo entra
unas cuatro veces más de lo debido, pero a ese nivel el rectificador ya está en su tope.

## Lo que dice el manual

> The Envelope Follower produces a D.C. output proportional to the Log of the
> mean level of an A.C. input. The amplitude of the final voltage is adjustable
> in voltage and polarity. The circuitry simply consists of a Log Rectifier, a
> differential buffer, and an output buffer.
>
> Setting up: Adjust PR 1 so that the voltage at Pin 6 of I/C 2 is 0V with no
> signal input to I/C 1.

Y el Handbook (p. 81), que es el que dice cuánto:

> the EF control knob will alter the level and polarity of the control output,
> so that inverted signals are possible. As with other bi-polar controls, the
> central position has no effect, but from 5 - 10 produces an increasing range
> in the same polarity as the input, up to approx. 1 volt/6dB of input change.
> From 5 - O gives a similar inverted range.

## Qué es, en una frase

Un **rectificador logarítmico** de onda completa seguido de un paso bajo de dos
polos: da un voltaje de control que sube **lo mismo por cada 6 dB** de la
entrada (~0,9 V con el mando a 10), con mando bipolar de cero central.

## El plano, componente a componente (D100-14 C1, 28-jun-1982)

Tres CA3140 por canal; dos canales por placa.

| Etapa | Qué es | Componentes |
|---|---|---|
| Entrada | acoplo en alterna y corriente | C1 1 µF, R1 10K hasta la tierra virtual de A1 |
| A1 | **rectificador logarítmico**: diodos en la realimentación | D1-D4 1N4148, dos por polaridad; R4, R5 1K a 0 V |
| | continua de A1 | T de R2 4K7 + R3 4K7 con C2 47 µF a 0 V |
| A2 | **diferencial** entre el nodo de cada polaridad | R6-R9 3K9, C3 1 µF entre los nodos; R11, R12 220K ‖ C4, C5 22n |
| | ajuste de cero | R10 100K desde PR1 10K («OUTPUT OFFSET», 0 a +12 V) |
| A3 | **salida bipolar** | R13, R14 10K; pata 3 al cursor del mando; salida por R15 100R |

Cableado (D100-14 W): el mando (LEVEL en el plano, «Range» en la serigrafía
del panel 4) es un **10K LIN con el extremo CW en la salida de A2 y el CCW a
0 V**; su cursor va a la pata 3 de A3.

## Lo que se deduce y se implementó

1. **Entrada.** El pin de 100K de la matriz y R1 hacen `i = V / 110K` hacia la
   tierra virtual de A1; C1 la deja pasar solo en alterna (corte a 1,45 Hz con
   los 110K).
2. **Rectificador logarítmico.** La corriente que entra sale por D1 y pone el
   nodo superior a `−n·VT·ln(1 + i/Is)`; la que sale lo hace por D4 y pone el
   inferior a `+Vd(|i|)`. Es **onda completa** (cada semiciclo por su nodo) y
   **logarítmico** (la caída de un diodo crece con el logaritmo de su
   corriente). 1N4148: Is 2,52 nA, n 1,752 (modelo SPICE habitual).
3. **Diferencial A2.** Se resuelve como circuito (tres condensadores: C3, C4 y
   C5) y se discretiza exacto con la exponencial de la matriz. Ganancia en
   continua −28,2 al nodo superior y +30,3 al inferior: **R10 desequilibra** el
   diferencial y el semiciclo negativo, que va por el inferior, pesa un 7 % más. Dos polos reales,
   **~33 Hz** (R11·C4) y **~41 Hz**: responde en unos 10 ms y deja algo de
   rizado con graves.
4. **Resultado: ~0,9 V por cada 6 dB** de la entrada con el mando a 10. El
   Handbook dice «up to approx. 1 volt/6dB»: cuadra.
5. **Es muy sensible.** Cubre de ~1 mV (1,2 mV dan 1,6 V) a ~1 V (9,9 V); con
   2 V o más, A2 llega a su tope (+10,5 V). Una señal a plena escala de la
   matriz (8 Vpp por un pin de 100K) lo satura: **para seguir dinámicas fuertes
   conviene un pin de más resistencia**, o bajar la señal antes.
6. **Mando bipolar.** A3 da `2·cursor − A2`: a 0, −A2; en el centro, 0; a 10,
   +A2. El factor es `2·dial/10 − 1`.
7. **PR1** se ajusta en fábrica para 0 V sin señal: `offsetV = 0`.
8. El mando se suaviza 25 ms; el valor de partida llega por
   `processorOptions.initialLevel`.

### Lo que el plano no dice y se estimó

- **Is y n del 1N4148**: los del modelo SPICE habitual. Solo desplazan la
  salida (cuánto da a un nivel dado), no la pendiente de ~0,9 V por 6 dB, que
  sale de `n·VT·ln 2` por la ganancia de A2.
- **La T de R2, R3 y C2 no se modela.** Solo fija la continua de A1 (sin ella,
  con los diodos cortados, A1 no tendría realimentación en reposo); a 100 Hz su
  impedancia es de unos 650 kΩ, mucho mayor que la de los diodos conduciendo, y
  apenas desvía corriente. Con señales muy débiles y muy graves sí se notaría
  algo.

## Las matrices (serigrafía)

| Matriz | Qué | Dónde |
|---|---|---|
| Audio (panel 5) | SIGNAL INPUT de los followers 1 y 2 | columnas 48, 49 (junto al PVC, 50) |
| Control (panel 6) | VOLTAGE OUT de los followers 1 y 2 | filas 92, 93 |

## Pendiente de confirmar en la máquina

- A qué nivel de entrada empieza a dar voltaje y a cuál satura (depende de Is,
  estimado).
- El rizado con graves y el tiempo de respuesta (dos polos de ~33 y ~41 Hz).
