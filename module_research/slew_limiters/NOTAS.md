# Slew Limiters (plano D100-06)

**Fuente: `Synthi 100 Technical Manual`, sección 16, y los planos D100-06 C1
(esquema, PDF 35) y D100-06 W (cableado, PDF 86)**, leídos a vista componente a
componente el 18-dic-2026; la transcripción afinada está en el repo privado
(`transcripciones/manual_tecnico_1982.md`). Ver `../README.md` para dónde está
el manual. El diseño lleva el sello de Tim Orr.

**Implementado el 18-dic-2026.** Código: `worklets/slewLimiter.worklet.js`,
`modules/slewLimiter.js`, `configs/modules/slewLimiter.config.js`. Tests:
`tests/worklets/slewLimiter.worklet.test.js` (las cuentas),
`tests/audio/worklets/slewFollower.audio.test.js` (en Chromium).

**Repasado el 24-dic-2026 contra los dos planos**: cuadra, sin cambios.

## Lo que dice el manual

> This circuit consists of a summing buffer driving an integrator, whose time
> constant may be voltage controlled. The output resistance of I/C 3, is
> proportional to the current through Pin 5. The slew control voltage is input
> to the node formed by I/C 5, and drives a proportional current to I/C 3
> through R 7. Thus the Voltage/Time slew rate between the voltage input node
> and the output buffer may be set by the slew control voltage.
>
> Note that minimum slew is obtained with zero slew input node current, and
> negative inputs produce no further effect.

## Qué es, en una frase

Un **limitador de pendiente de verdad**, no un paso bajo: la salida va hacia la
entrada en **rampa recta**, a una velocidad máxima fija (voltios por segundo),
y cuando la alcanza la sigue exacta. Tres iguales en una placa.

## El plano, componente a componente (D100-06 C1, 16-jul-1982)

Cinco CA3140 y un OTA 3080 por canal:

| Etapa | Qué es | Componentes |
|---|---|---|
| IC1 | nodo de suma de la entrada (VOLTAGE I/P), invierte | Rf R1 100K ‖ C1 330p; R2 47K de compensación |
| IC2 | **comparador en lazo abierto**: entrada contra salida | R3 10K desde IC1, R4 10K desde la salida; sin realimentación |
| IC3 | OTA 3080: convierte la diferencia en corriente ±Iabc | R5 100K / R6 1K a su entrada; pata 5 ← R7 1M2 ← IC5 |
| IC4 | integrador | C2 0·1 µF; R8 100K; salida por R9 100R |
| IC5 | nodo de suma del control (SLEW CONTROL + mando) | Rf R11 100K ‖ C3 330p; mando por R10 100K |

Cableado (D100-06 W): cada mando «SLEW RATE» es un **10K LIN entre 0 V (CCW)
y +12 V (CW)**, con el cursor a R10.

## Lo que se deduce y se implementó

1. **IC2 en lazo abierto satura** en cuanto entrada y salida difieren unos
   microvoltios, así que el 3080 entrega su corriente máxima y el integrador
   sube o baja **en rampa recta** a `Iabc / C2`. Al alcanzar la entrada, el lazo
   se cierra y la salida la sigue con **ganancia 1, sin invertir** (IC1 invierte
   y el lazo de IC2-IC4 vuelve a invertir).
2. **Corriente de control.** La pata 5 del 3080 está a un diodo sobre −12 V,
   así que `Iabc = (V_IC5 + 11,4 V) / 1M2`, y `V_IC5 = −(cursor + CV)`.
   - Mando a 0 (cursor a 0 V): 9,5 µA → **~92 V/s**. A 1 V/octava, una octava
     en 11 ms: tocando, apenas se nota (el Handbook: «there should be no
     difference»).
   - La pendiente **baja lineal** con el mando: a 5, 44 V/s (23 ms/octava); a
     9, 4,8 V/s (0,2 s/octava).
   - Pasado **~9,5** el cursor supera los 11,4 V, Iabc se anula y **la salida
     se congela** (track & hold).
3. **El CV de SLEW CONTROL suma al mando**: positivo frena; negativo acelera
   hasta que IC5 satura a +10,5 V (~18 µA, ~180 V/s, ×1,9 el máximo sin CV).
4. **Subir y bajar no son exactamente iguales**: el OTA recibe la saturación de
   IC2 (+10,5 V o −11,9 V) dividida por R5/R6, y da `tanh(V/101/2VT)` de Iabc:
   0,965 al subir y 0,978 al bajar. Bajar es un 1,4 % más rápido; con una
   cuadrada de audio, el triángulo resultante deriva despacio hacia abajo.
5. Los dos nodos de suma tienen su polo de 330p ‖ 100K, a **4,8 kHz**.
6. El mando se suaviza 25 ms en el worklet; el valor de partida llega por
   `processorOptions.initialRate`, para no arrancar desde el valor por defecto.

## Contra el Handbook (máquina anterior)

El Handbook (pp. 68-69) describe una máquina anterior al plano de 1982:

> With the slew control at 10 you should have a slew rate of about 3S/octave.
> Leaving the manual controls at 10, pin the left joystick (both X and Y) to the
> slew control inputs. […] you will get very slow rates of well over
> 1 min./octave at maximum.

Con el plano tal cual, a 10 la salida ya está congelada y un CV positivo no
puede frenarla más. **Las dos cosas cuadran con el mismo circuito si el extremo
del mando se queda un poco por debajo de 11,4 V**: con el cursor a ~11,36 V,
el mando a 10 da unos 0,33 V/s (3 s/octava) y un CV positivo pequeño lo lleva
hasta la congelación. Es una diferencia de 40 mV en un divisor, del orden de
la tolerancia de las piezas. `potV` está en el config para ajustarlo cuando se
mida en la máquina.

También el manual técnico dice que los **negativos no hacen más efecto**; el
plano da el margen de ×1,9 hasta que IC5 satura. Se ha seguido el plano.

## Las matrices (serigrafía)

| Matriz | Qué | Dónde |
|---|---|---|
| Control (panel 6) | VOLTAGE I/P de los slews 1-3 | columnas 54, 55, 56 |
| Control (panel 6) | SLEW CONTROL de los slews 1-3 | columnas 57, 58, 59 |
| Control (panel 6) | VOLTAGE O/P de los slews 1-3 | filas 94, 95, 96 |

Eran huecos de la matriz de control; ver `QUE-FALTA.md`, punto 2.

## Pendiente de confirmar en la máquina

- **Cuánto tarda una octava con el mando a 10**, y si con él a tope la salida
  se congela (plano) o sigue moviéndose despacio (Handbook). Eso fija `potV`.
- Si un CV **negativo** en SLEW CONTROL acelera (plano) o no hace nada (texto
  del manual).
