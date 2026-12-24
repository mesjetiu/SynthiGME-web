# Invertor/Buffer (panel 4)

> Investigado y hecho el 24-dic-2026. Fuentes: manual técnico de 1982, sección 18 y planos **D100-15 W1/2**
> (cableado, PDF 96), **C1/2** (IC3, PDF 45) y **C1** (IC4, PDF 44), leídos a vista y transcritos en el repo
> privado `SynthiGME-investigacion`. El uso, en el Handbook (PDF 60).
>
> Código: `modules/invertorBuffer.js`, `configs/modules/invertorBuffer.config.js`,
> `osc/oscInvertorBufferSync.js`. Test: `tests/modules/invertorBuffer.test.js`.

## Para qué sirve

Coge un voltaje de la matriz de control, le suma otro fijo y lo saca tal cual, atenuado o del revés. El Handbook lo
presenta con los teclados: para que la escala vaya al revés, o para correrla. Sin nada a la entrada es una tensión fija
que se ajusta a mano, para lo que haga falta.

## El circuito

```
columna 65 ─┐ (cada pin, su resistencia)
OFFSET ─100K┴→ IC3 (3140, R8 100K) ─ R9 100R ─┬─ 4K7 ─→ − IC4 (3140, 4K7) ─ 10R → fila 122
±12 V, 10K LIN                                └─ GAIN, 10K LIN a 0 V ─→ +
```

- **IC3** suma lo de los pines y el OFFSET, uno por uno, y lo da del revés: `−(entra + offset)`.
- **IC4**, con el cursor del GAIN en `x`, da `V·(2x − 1)`: de −1 a +1, y nada justo en el centro. Es el mismo apaño que la
  puerta de los teclados.
- El resultado: **salida = (entrada + offset) × ganancia**. El Offset va **antes** del Gain: con el Gain a 0 no sale nada, y al
  invertir se invierte también él.
- **No llega a uno del todo**: R9 está fuera del lazo de IC3, y el mando y la 4K7 le piden corriente. A +5 sale el 97 %, y a −5, el
  99 %. Es del plano; una octava del teclado pasa a ser 11,6 semitonos, y se compensa con su *Pitch Spread*.
- Tope de los dos, ±10,5 V. Ningún filtro: vale también para sonido.

| Mando | Rótulo | Da |
|---|---|---|
| Gain | −5 a +5 | de −1 a +1 (LIN) |
| Offset | −5 a +5 | de −12 a +12 V (LIN): 2,4 V por división |

## En las matrices

Serigrafía del panel 6: «BUFFER / INVERTOR», **columna 65**, la entrada; «INVERTOR / BUFFER», **fila 122**, la salida. Son
los dos huecos rotulados que quedaban.

## Lo que no consta

- **Hacia dónde gira cada mando.** El plano no marca los extremos. Se ha seguido el rótulo: a la derecha, +5, sale igual que entra,
  y el Offset suma en positivo. Si el de Cuenca fuera al contrario, `gain.sentido` a −1.
- **De dónde sale la escala del Offset.** ±12 V es mucho para correr una octava (0,4 divisiones), y el mando es fino de mover. Es lo que dice el cableado.
