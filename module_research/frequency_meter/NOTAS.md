# Frecuencímetro — notas de investigación

> Sección 17 del manual técnico Datanomics de 1982: **Frequency Meter**. Panel
> 2, recuadro «FREQUENCY - COUNTER - TIMER». Investigado e implementado el
> 18-dic-2026. Planos **D100-18 C1** (convertidor lineal/TTL) y **D100-23 W1**
> (cableado), afinados a vista en el repo privado `SynthiGME-investigacion`.
> Repasado contra los dos planos el 24-dic-2026: cuadra, sin cambios.

---

## Qué aparato es

El manual solo dice: «This meter uses a commercial unit with minor changes».
**No es el Dawe 3000 AR/6** del folleto de 1971 (seis cifras, reloj de 100 kHz):
esa es la otra máquina. El de la foto de Cuenca es un contador hecho con el
circuito integrado **Intersil ICM7216** (o su gemelo, el 7226). No lo dice
ningún manual; se deduce porque el panel es, posición a posición, su hoja de
datos (FN3166, hoy de [Renesas](https://www.renesas.com/en/document/dst/icm7216b-icm7216d-datasheet)):

| Panel de Cuenca | ICM7216 |
|---|---|
| FUNCTION: FREQUENCY, PERIOD, FREQUENCY RATIO, TIME INTERVAL, UNIT COUNTER, OSC FREQUENCY | las seis funciones, **en el mismo orden** |
| RANGE: 1HZ ·01S, 10HZ ·1S, 100HZ 1S, 1KHZ 10S | 0,01 s / 1 ciclo, 0,1 s / 10, 1 s / 100, 10 s / 1K |
| 8 cifras rojas | 8 cifras LED multiplexadas |
| BNC «RATIO INPUT» | entrada B |
| «FRQ METER I/P **(A)**» en el plano D100-23 W1 | entrada A |

De ahí que «1HZ ·01S» no sea una resolución de 1 Hz: son los **ciclos** (1, 10,
100, 1K) que se miden en PERIOD y RATIO, junto al **tiempo de puerta**. La
resolución en FREQUENCY va al revés: 100, 10, 1 y 0,1 Hz.

Sin confirmar en la máquina: el modelo exacto y las «minor changes».

## La entrada: convertidor lineal/TTL

Columna 56 del panel 5 (serigrafía «FREQUENCY METER»). Un tercio de una placa
PC-18 de tres convertidores, la misma que usan las entradas digitales del
secuenciador:

```
matriz ─ IC1 3140 (sumador inversor, R2 100K ‖ C1 330p)
       ─ R3 10K ─ IC2 3130 (Schmitt a +5 V, R4 100K a la salida, referencia de
         un diodo 1N4148) ─ TTL ─ entrada A, que cuenta las bajadas 1→0
```

- Pin de 100K ⇒ ganancia 1. C1 corta a **4823 Hz** (un polo).
- Histéresis: 5 V × R3/R4 = **0,5 V**.
- Umbrales, vistos desde la matriz: **+1,16 V** para contar, **+0,66 V** para
  rearmar (Vref·(1 + R3/R4) ± …). Cuadra con el «más de 1 V» que piden las
  órdenes del secuenciador.

**El signo de la referencia.** Tal como se lee el plano, la referencia es de
+0,6 V y IC1 invierte: con eso, en reposo la TTL estaría siempre baja y un
pulso positivo no haría nada. El texto de la sección 19 dice lo contrario
(«inputs at the patchboard being true high, at the digital interface, true
low»). Se sigue el texto: los mismos valores con el umbral en el lado positivo
de la matriz. Para una señal simétrica la lectura no cambia.

Consecuencias que se oyen —o se leen—, y que son del aparato:

- Una señal de menos de 1,16 V de pico **no se lee**: sale cero.
- Por encima de ~5 kHz hace falta cada vez más nivel (el polo de C1): con 4 V
  de pico, hasta ~16 kHz.
- Cuenta pasos por el umbral, no calcula la fundamental: una onda que pasa dos
  veces por ciclo lee el doble (lo avisa el Handbook, pág. 78).

## Lo que hace cada función

Reloj de 10 MHz, 0,2 s entre medida y medida.

| FUNCTION | Qué cuenta | Se lee en | Última cifra según RANGE |
|---|---|---|---|
| FREQUENCY | bajadas de A durante la puerta | kHz | 100 · 10 · 1 · 0,1 Hz |
| PERIOD | reloj durante 1…1000 ciclos de A | µs | 100 · 10 · 1 · 0,1 ns |
| FREQUENCY RATIO | A durante 1…1000 ciclos de B | — | — |
| TIME INTERVAL | reloj desde A hasta B | µs | — |
| UNIT COUNTER | bajadas de A, sin parar | unidades | no usa RANGE |
| OSC FREQUENCY | su propio reloj (autoprueba) | kHz | 10000.0 … y desborda con 10 s |

- **RATIO y TIME INTERVAL** necesitan la entrada B, el BNC «RATIO INPUT», que
  en la web no existe. La medida no acaba nunca y el display **se queda con la
  última lectura**, como el aparato con el BNC al aire. El tooltip lo dice.
- PERIOD sin señal, igual: no acaba.
- Cambiar FUNCTION o RANGE corta la medida en curso, sin borrar el display, y
  empieza otra. El **punto** sí se mueve en el acto: en el chip va directo de
  los mandos.
- Ceros a la izquierda apagados. Si la cuenta pasa de 99 999 999, se enciende
  el punto de la primera cifra y no se apaga ningún cero.
- En reposo, en FREQUENCY, lee cero («should be at zero», Handbook).

## Decisiones

- **Contador, no FFT** (`worklets/frequencyMeter.worklet.js`). El cruce se sitúa
  entre muestras por interpolación lineal. PERIOD enseña décimas de
  nanosegundo, pero la web no tiene un reloj de 10 MHz: con una seno limpia las
  décimas de µs son buenas; más allá, las cifras bailan.
- **Cero a la izquierda del punto**: «0.44», no «.44». La hoja de datos no lo
  aclara del todo; mirar en la máquina.
- **UNIT COUNTER** se ve correr a 20 lecturas por segundo. Se pone a cero al
  entrar en la función (el aparato tiene un RESET que el panel no saca).
- **Reposo**: sin pin en la columna 56 el worklet duerme. Lo que leería el
  aparato sin señal lo pone el módulo: cero en FREQUENCY y los 10 MHz en OSC
  FREQUENCY, que no necesita entrada. UNIT COUNTER guarda la cuenta.
- **No repintar**: el worklet solo avisa si la lectura cambia, y el display solo
  toca los segmentos que cambian. Con todo el mueble a la vista el panel 2 es
  una imagen que cuesta 100-200 ms rehacer, así que ahí las cifras cambian como
  mucho cada 2 s; al acercarse, a su ritmo.

## Comprobación

`scripts/tools/comprobar-frecuencimetro.mjs`, en Chromium con la app entera:
440 Hz en los cuatro rangos, 1000, 55 y 4186 Hz, PERIOD en tres (2272,7 µs),
una ráfaga de 1 s de 440 Hz en UNIT COUNTER, la autoprueba, RATIO sin B, quitar
el pin, y el oscilador 1 del instrumento por su pin. Todo a ±1 de la última
cifra, que es la precisión del aparato.

## Por confirmar en la máquina de Cuenca

Basta mirarlo, sin medir nada: si en reposo enseña «0.00» o «.00», y si en OSC
FREQUENCY sale 10000.00 (confirmaría el chip y su reloj).
