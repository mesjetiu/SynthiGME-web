# Echo Circuit (plano D100-09)

> La ganancia de salida y los topes se pusieron el 24-dic-2026: `comprobacion_2026-12.md`.

**Fuente: `Synthi 100 Technical Manual`, sección 14, páginas 9-10.** Es la fuente
buena —el manual técnico de la serie D100, la misma que cita el resto de los
configs—, no el folleto de 1971. Ver `../README.md` para dónde está el manual.

**Implementado el 18-dic-2026** a partir del plano D100-09 C1 (página 38 del
PDF del manual técnico), leído a vista componente a componente: ver «El plano,
componente a componente» al final. Código: `worklets/echoADL.worklet.js`,
`modules/echoADL.js`, `configs/modules/echo.config.js`.

## Transcripción de lo que dice el manual

> The basis of this unit is an analogue Delay Line. A signal is shifted from
> input to output by transferred charges, from one cell to another on each clock
> pulse. Clearly the clock frequency must be as high as possible, and the delay
> (number of cells) must be large in order to permit a fast clock and a
> reasonable delay. (**The device used has 4096 cells**).
>
> The Input Signal to the Delay Line must be **band-limited to prevent aliasing**,
> and I/C 3 is connected as a **3 Pole filter** to do that. A similar filter
> I/C 4 reduces the **residual clock signal** superimposed upon the delayed
> output signal. These filters have a **deliberate peak at the turn over
> frequency** in order to add presence to the restricted (**5 K c/s**) bandwidth,
> and to achieve a good stop band fall-off.
>
> The delay is controlled by F/P Knob, or by Patched Control Voltage. A two
> phase clock signal is derived from the voltage controlled oscillator I/C 8,
> the **maximum delay being about ½ second**. Voltage control of the ratio of
> Direct/Echo Signal is achieved by I/C 6. The delayed signal may be **fed-back
> for re-delay, the amount controlled by RV 4**, for single/multiple echo's.

Y el procedimiento de ajuste, que dice de paso dónde satura:

> Set Feedback Pot. to minimum. With a sine wave signal of 400 C/S patched to
> signal I/P node, monitor the waveform at Pin 6 I/C 4 […] Vary the input level
> until clipping just starts, then adjust input level and V.R.1 until clipping is
> **symmetrical**. […] Adjust V.R.2 for minimum clock spikes on the 400 C/S
> wave form.

## Qué es, en una frase

Un **BBD** (bucket brigade device, línea de retardo analógica de cubos) de 4096
celdas con reloj controlado por voltaje, no una línea de retardo digital limpia.
Eso es lo que determina su sonido y hay que modelarlo como tal.

## Lo que se deduce para el DSP

En un BBD la señal avanza una celda por flanco de reloj, y con reloj de dos fases
el retardo es:

    retardo = nº de celdas / (2 × frecuencia de reloj) = 4096 / (2 · f_clk)

De ahí sale lo esencial, y es lo que hace que un BBD no suene como un delay
digital:

| f_clock | Retardo | Nyquist del BBD |
|---|---|---|
| ~4,1 kHz | 0,5 s (máximo) | ~2 kHz |
| ~10 kHz | 205 ms | 5 kHz |
| ~40 kHz | 51 ms | 20 kHz |

**El ancho de banda depende del retardo.** Cuanto más largo el eco, más bajo el
reloj y más apagado y sucio suena. El manual cita 5 kHz como el ancho de banda
«restringido» del aparato, lo que sitúa el reloj nominal por los 10 kHz. A medio
segundo, el eco está necesariamente mucho más oscuro que la señal directa. Esto
**no es un defecto a corregir**: es el carácter del módulo, y un eco que suene
igual de brillante en todos los retardos estará mal.

Cadena a implementar, entonces:

1. **Filtro anti-alias de 3 polos** a la entrada, con **pico deliberado en la
   frecuencia de corte** (no es un Butterworth: resuena a propósito).
2. **Línea de retardo** con tiempo controlado por el mando Delay o por CV de
   matriz. El retardo debe moverse de forma continua (barrer el reloj produce
   el característico cambio de tono al variar el delay: un BBD **no** hace
   crossfade, hace pitch shift).
3. **Filtro de reconstrucción de 3 polos** a la salida, igual, con su pico.
   En el hardware quita el residuo del reloj; en la emulación cumple la función
   de limitar la banda de la repetición.
4. **Realimentación** (RV 4) desde la salida retardada a la entrada.
5. **Nivel del eco** controlable por voltaje (I/C 6). *Corregido al leer el
   plano*: no es un crossfade como en la reverb; la directa pasa siempre y el
   OTA solo dosifica el eco.
6. **Saturación simétrica** a la entrada del BBD: el propio manual ajusta el
   nivel «hasta que el recorte empieza» y lo quiere simétrico, o sea que el
   aparato se usa cerca de su techo y recorta por los dos lados.

Los cuatro mandos del panel mapean directamente: **Delay** → frecuencia del
reloj (I/C 8), **Mix** → I/C 6, **Feedback** → RV 4, **Level** → salida.

## El plano, componente a componente (D100-09 C1, 9-sep-1982)

Leído a vista en la página 38 del PDF. Notación del plano: los nodos `1-nnA` son
patillas del conector de la placa. La flecha «ALL POTS CW ↑» del plano dice que
girar a derechas lleva el cursor de cada potenciómetro hacia arriba del dibujo;
con esa lectura casan los rótulos del panel (− y + del Delay, DRY y ECHO del Mix).

### Camino de la señal

| Etapa | Componentes | Qué hace |
|---|---|---|
| IC1 (3140) | C1 22µ, R1 27K ‖ C2 100p | Tierra virtual de la entrada (nodo 1-10A): ganancia 27K/R_pin, **×0,27 con un pin de 100K**. Invierte |
| IC2 (3140) | R2 100K, R3 100K ‖ C3 100p; R4 82K + C4 0,1µ | Suma la señal (×1) y la realimentación (×100/82 = 1,22). Polo a 15,9 kHz. Invierte |
| IC3 (3140, seguidor) | R5, R6, R7 22K1; C5 2700p; C7 0,0122µ + 0,0022µ en paralelo (14,4n); C6 120p | Filtro de 3 polos: **par a 4,90 kHz con Q 1,63 y polo real a 3,33 kHz**. Respuesta: +0,55 dB a 3,9 kHz, −1 dB a 5 kHz, −3 dB a 5,5 kHz, −10 dB a 7 kHz, −21 dB a 10 kHz |
| IC9 SAD 4096 | C8 0,1µ, R9 100K, VR1 5K (polarización); salidas 8 y 9 con R12, R13 2K2 y VR2 200R | La línea. VR1 ajusta el recorte simétrico; VR2 equilibra las dos salidas para cancelar el reloj |
| IC4 (3140, seguidor) | C10 10µ, R14 10K; R15, R16, R17 22K1; C11 2700p; C13 = C7; C12 120p | Mismo filtro de 3 polos (reconstrucción) |
| RV4 | 10K LOG, «FEEDBACK», 1-24A / 1-16A | Divisor de la salida de IC4 hacia R4 |
| IC6 3080 (OTA) | R19 33K / R20 1K a la entrada (÷34); R22 100K a la entrada inversora con 1K a masa; Iabc por R28 820K | VCA **solo del eco**. Su salida va por C14 0,1µ y R23 100K a IC7 |
| IC5 (3140) | R29 330K ‖ C17 330p; R30 330K desde RV5; nodo V/C 1-20A | Suma el mando y el CV de Mix e invierte. Su salida fija la Iabc del OTA |
| RV5 | 10K LOG, «ECHO BLEND», entre −12 V y +12 V | Mando Mix |
| IC7 (3140) | R24 100K (directa), R23 100K (eco), R26 330K ‖ C15 100p | Suma de salida, ×3,3. **La directa entra siempre** (R24 sale de la salida de IC1). Polo a 4,82 kHz: afecta también a la directa |
| IC11 (3140) | C24 0,47µ, R31 82K; ×(1 + 330K/33K) = 11; R34 100R | Tras el mando Level (1-31A / 1-32A), salida ECHO O/P (1-26A) |

### Reloj

| Etapa | Componentes | Qué hace |
|---|---|---|
| IC10 (355) | Delay pot 10K LIN entre 0 V y −12 V, R35 100K; nodo DELAY 1-4A; R37 100K ‖ C25 330p | Suma mando y CV e invierte: sale de 0 a +12 V |
| D3, R28 12K | 1N4148 en serie | Solo pasa lo positivo, con 0,6 V de caída: los últimos ~0,5 de dial no hacen nada |
| IC8 4046 (VCO) | C26 1 nF, R39 12K (R1), R36 270K (R2), a 12 V | f_min = 1/(270K·1,032n) ≈ **3,59 kHz**; tramo de 1/(12K·1,032n) ≈ 80,7 kHz a Vin = 12 V. Con la salida de IC10 hasta ~11 V, **f_max ≈ 74 kHz** |
| TR2 BC183L | R40 10K, R41 180R | Invierte: CK y /CK, el reloj de dos fases del SAD 4096 |

Retardo = 4096 / (2·f): **570,6 ms con el reloj mínimo** («about ½ second» del
texto, y comprobación de que la fórmula N/(2f) es la buena; con N/f saldría más
de un segundo) y 27,8 ms con el máximo.

### Lo que se deduce y se implementó

- **El mando Delay es lineal en la frecuencia, no en el retardo.** Del 0 al 8
  del dial el eco va de 28 a 130 ms; del 8 al 9,5, de 130 a 571 ms; del 9,5 al
  10 no cambia (el diodo D3). Es la máquina: no se ha «corregido».
- **CV de Delay**: entra por la misma suma que el mando, con R_f 100K: un voltio
  positivo hace lo mismo que girar hacia «+» (más retardo).
- **El Mix no es un crossfade**: la directa pasa siempre y el OTA solo dosifica
  el eco. Con Iabc = (V_IC5 + 11,4) / 820K, al tope son ~27 µA y el eco queda a
  unos −4 dB de la directa; a mitad de dial (potenciómetro LOG), a unos −25 dB.
  El OTA está realimentado (R22) y su entrada dividida por 34: con ecos fuertes
  satura con suavidad (tanh del par diferencial), sobre todo con el Mix bajo.
- **CV de Mix**: entra en IC5, que invierte, con R_f 330K (×3,3 frente a un pin
  de 100K). Según el plano, **un CV positivo resta eco** y uno negativo lo
  suma: va al revés que el mando. Implementado así; está entre lo que hay que
  confirmar en la máquina.
- **Signo del eco**: IC1 invierte, IC2 invierte, el BBD no; la directa llega a
  IC7 desde IC1. Resultado: el eco sale **invertido** respecto a la directa, y
  cada vuelta de la realimentación vuelve a invertir.
- **Realimentación**: hasta ×1,22 en la banda de paso, más el pico de los dos
  filtros. Con la curva LOG de RV4, el lazo pasa de 1 hacia el 9,5 del dial y
  **autooscila** sin entrada (ruido del BBD); el recorte del BBD lo limita. Es
  lo que cuenta el Handbook (p. 50: «up to the point where an interesting
  self-oscillation sets in»).
- **Submuestreo**: el BBD toma una muestra por ciclo de reloj. Con el reloj
  bajo (eco largo) la mitad del reloj cae por debajo de los 5,5 kHz de los
  filtros: lo que pasa de f/2 se refleja (alias) y la salida en escalera deja
  imágenes, que el filtro de salida no quita. A 571 ms, un 2,5 kHz sale sobre
  todo como 1,1 kHz. El worklet lo hace así: la línea avanza a la frecuencia
  del reloj, con la entrada interpolada en el instante de cada flanco y la
  salida retenida e integrada sobre cada muestra de audio.
- **Barrer el Delay cambia la afinación** de lo que hay dentro de la línea,
  sin crossfade: sale solo de que la línea avance al ritmo del reloj.
- **Los mandos se suavizan 25 ms** en el worklet; los valores de partida llegan
  por `processorOptions` (`initialDelay`, `initialMix`, `initialFeedback`), para
  que el eco no arranque desde los valores por defecto y resbale hasta los del
  patch: los mensajes del puerto llegan con el audio ya en marcha.

### Lo que el plano no dice y se estimó

- El **nivel de recorte del BBD**: se ajusta con VR1, pero no se da en voltios.
  Se puso un recorte suave a ±2,5 V a la entrada del SAD; con un pin blanco y
  una señal de 8 Vpp (±1,1 V tras IC1) queda limpio, y lo que recorta es la
  realimentación alta y los pines de más ganancia.
- El **ruido del BBD**: 2·10⁻⁴ V (≈ −74 dBV), lo justo para que la
  autooscilación arranque sola, como en el aparato.
- **Ganancia absoluta**: el circuito, con un pin de 100K y el Level al tope, da
  0,27 × 3,3 × 11 ≈ ×9,8 en la directa. Se deja como en la reverb: la directa
  sale a ganancia 1 con el Level al tope, y todo lo demás (eco, recorte,
  realimentación) guarda sus proporciones del plano respecto a ella.
- Las **tolerancias** y la deriva del reloj, sin modelar.

## Las matrices

Sacado de la serigrafía (rótulos de `design/panels/Matrices/rotulos_panel{5,6}.json`,
medidos sobre las fotos):

| Matriz | Rótulo | Número | Qué es |
|---|---|---|---|
| Panel 5 (audio) | columna «ECHO A D L» | 2 | Entrada de señal (nodo 1-10A) |
| Panel 5 (audio) | fila «ECHO / A. D. L.» | 125 | Salida (1-26A) |
| Panel 6 (control) | columna «ECHO A D L · MIX» | 2 | V/C BLEND (1-20A) |
| Panel 6 (control) | columna «ECHO A D L · DELAY» | 3 | DELAY NODE (1-4A) |

Esto desmiente la hipótesis de `QUE-FALTA.md` de que la columna 2 fuera la
entrada de una segunda reverb.

## Pendiente de confirmar en la máquina

1. Que un CV positivo en la columna 2 del panel 6 **reste** eco (el plano dice
   que sí).
2. A qué nivel empieza a recortar el eco con un pin blanco.
3. Hacia qué punto del dial de Feedback empieza a autooscilar (aquí, ~9,5).
