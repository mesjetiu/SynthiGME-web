# Los teclados, comprobados cosa por cosa (diciembre de 2026)

Qué hace el de verdad, de qué página sale y qué hace el nuestro. Las páginas son las del PDF, en el repo de los manuales, y están afinadas a vista.

- **MT**: manual técnico de 1982, secc. 23 (PDF 17 y 18). **C1**: su plano D100-07 C1 (PDF 36). **W1/2**: D100-15 W1/2 (PDF 96), los mandos.
  En electrónica mandan estos.
- **HB**: Handbook, secc. 3 (PDF 58 y 60 a 63), el uso. **BEL**: manual del estudio de Radio Belgrado (PDF 80 a 83), y **EMS**: el esquema de 1977
  (PDF 24). Son máquinas anteriores: solo para lo que los otros callan.
- **Veredicto**: *bien* ya estaba; ***arreglado*** se ha corregido ahora; *a nuestra manera* es distinto a sabiendas; *no consta*, los papeles no lo dicen.

## Altura

| Qué | De dónde | El nuestro | Veredicto |
|---|---|---|---|
| 0 V en la nota más grave, 5 V en la más aguda, octavas justas con Pitch a 9 | MT | sí | ***arreglado***: el 0 estaba en el fa sostenido central |
| Manda la más aguda de las pulsadas | MT; HB 63 | sí | bien |
| Se queda al soltar | MT; HB 60 | sí, también al dormir y despertar el módulo | bien |
| 61 teclas, y nada fuera de ellas | MT | las notas de fuera, por MIDI u OSC, no suenan | ***arreglado***: daban tensiones que el de verdad no puede dar |

## Disparo

| Qué | De dónde | El nuestro | Veredicto |
|---|---|---|---|
| En reposo, 0 V; con una tecla puesta, lo que diga el mando, de −5 a +5 V | HB 60; W1/2 | sí | bien |
| Retrigger arriba, «Key Release»: hay que soltarlo todo para que vuelva a disparar | HB 58 y 62, fig. 22 | sí | bien |
| Retrigger abajo, «Key Release or New Pitch»: también al cambiar de nota | HB 62 y 63, fig. 22 | sí; una tecla más grave que la que suena no redispara | bien |
| El interruptor está por detrás del teclado | MT; HB 58 | en el panel 4, donde el de verdad tiene una tapa que dice «ON KBD» | a nuestra manera; ***arreglado*** el rótulo, que leía la tapa como dos posiciones |
| Soltar y pulsar muy seguido vuelve a disparar | se deduce de HB 62 | sí, aunque quepa entre dos bloques de audio; un toque dura al menos 256 muestras | ***arreglado***: no disparaba, o se perdía la nota |
| Cuánto cae el disparo al redisparar | unos 20 ms en BEL 82, unos 50 en EMS | 20 ms | ***arreglado***: eran 2. **No consta** en la de 1982: lo pone el programa de su procesador |

## Pulsación

| Qué | De dónde | El nuestro | Veredicto |
|---|---|---|---|
| Bipolar: −5 V la más lenta, +5 V la más rápida | C1 (BEL: de −3 a +4 V) | sí | ***arreglado***: iba de 0 a +5 |
| El mando, sin efecto en el centro y al revés por debajo | HB 60 | sí | bien |
| Se queda hasta la tecla siguiente | MT; HB 60 | sí | bien |
| Una tecla ligada que no redispara no la cambia | C1 | sí | ***arreglado***: la cambiaba |
| Al redisparar sin soltar, qué pulsación sale | en C1, C5 sigue cargando la de antes durante la caída | la de la tecla nueva | a nuestra manera |
| Antes de la primera tecla | no lo dicen | 0 V | no consta |

## Cómo se toca aquí

Nada de esto está en los manuales: es de la aplicación.

| Qué | El nuestro | Veredicto |
|---|---|---|
| Fuerza con ratón y dedos | según dónde se toca la tecla: floja arriba, fuerte en el borde | a nuestra manera; antes, siempre 100 |
| Modo «legato» de los dedos | pulsa la nueva antes de soltar la vieja | ***arreglado***: iba al revés |
| La misma tecla con dos dedos, o con ratón y MIDI | suena hasta que la suelta el último | ***arreglado***: la cortaba el primero |
| Aparato MIDI que se desenchufa, asignación que se borra o se reaprende, CC 120 y 123 a 127, OSC que se corta | sueltan sus notas | ***arreglado***: se quedaban colgadas |
| Notas que llegan por OSC | bajan la tecla en la pantalla; a la sala no pasan, a propósito | ***arreglado***: no se veían |
| Teclas del ordenador | no tocan notas | no lo hay |

**Aparte**: el `pitchOffset` y el `invert` que llevaba el código eran del **Invertor/Buffer** (W1/2; HB 60), otro módulo, que falta. Está en
`QUE-FALTA.md`, 1.8.

## Con qué se ha comprobado

Cada arreglo tiene su test: `tests/worklets/keyboard.worklet`, `tests/modules/keyboard*`, `tests/core/teclasDeAqui`, y los de MIDI, OSC y sala. Y una
pasada en el navegador con la fig. 21 del Handbook puesta en los dos teclados (altura al oscilador, disparo al formador): suenan, afinan de octava a octava,
redisparan una vez por nota nueva solo en el modo que toca, y al soltar no queda ninguna tecla puesta. **Sin probar en navegador**: un teclado MIDI de
verdad, y cargar un patch o reiniciar con teclas puestas.
