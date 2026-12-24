# Los ocho filtros, comprobados (diciembre de 2026)

Los cuatro paso bajo y los cuatro paso alto del panel 1. Las páginas son las del PDF, en el repo de los manuales; lo citado está allí afinado a vista.

- **LP** y **HP**: planos D100-03 C1 y D100-04 C1 (PDF 32 y 33). **L**: sus placas (PDF 59 y 60). **W**: los mandos (PDF 84). **MT**: manual técnico, sección 4.
- **CEM**: el chip, un CEM 3320. En el manual solo está la portada de su hoja, y la hoja original entera no se ha encontrado. Los números son de la del V3320 de CoolAudio, que es el mismo chip
  hecho después. La curva de la resonancia por encima de 100 µA sale de la gráfica de la hoja original, tal como la recoge el código de MAME.
- **HB**: Handbook, sección 2 (PDF 28 a 30). Avisa de que los filtros cambiaron mucho de una máquina a otra: donde choca, manda el plano.
- 1 unidad digital son 4 V. El circuito, resuelto aparte desde las piezas y comparado con lo que suena: `node design/filtros/circuito.mjs`.

## De cada cosa

| Qué | El de verdad | De dónde sale | Qué hacía aquí | Ahora |
|---|---|---|---|---|
| **Mando de frecuencia** | De −12 a +12 V por la misma resistencia que un pin de 100K: **2,4 octavas por división** | LP: R3; W | 1,43 octavas por división | ***2,4*** |
| **Tensión en la matriz** (panel 6, 22 a 29) | **1 V por octava**, ajustado con VR2 | MT; LP: VR2, R5, R7, R26 | 0,55 V por octava | ***1 V*** |
| **A qué frecuencia cae** | Oscila hacia 1 kHz con el mando a 5 y VR1 a la mitad | LP, HP; CEM | 320 Hz al 5 | ***1 kHz*** |
| **Hasta dónde llega** | Los polos, de 4 Hz a 19,5 kHz: abajo topa el operacional que suma, y arriba el chip | LP; CEM; HB: «better than 5Hz-20KHz» | de 3 Hz a 20 kHz, cortado en seco | ***los del circuito.*** El mando trabaja del 2 al 7; fuera de ahí ya está en el tope |
| **Pendiente** | Cuatro polos iguales, 24 dB por octava | MT; HB | igual | igual |
| **El paso alto** | Cuatro etapas de paso alto. Realimentado, **oscila 2,41 veces por encima de sus polos**; otra resistencia (R27) lo devuelve a la nota del paso bajo | HP; CEM: «about 2.4 times higher» | una resta de las cuatro etapas del paso bajo, que oscilaba en su propio corte | ***el del chip*** |
| **Dónde empieza a oscilar** | Paso bajo, con Response a **3,1**; paso alto, a **6,4**. Llevan distinta resistencia (R2, 68K y 180K) | LP, HP; CEM | los dos a 5,5 | ***cada uno el suyo*** |
| **Al subir Response** | Lo que está lejos del corte baja: la resonancia realimenta la señal entera | LP, HP | bajaba unos 7 dB, y luego se quedaba | ***baja*** hasta 14 dB, justo donde empieza a oscilar |
| **Salida** | ×4,3 detrás del nivel, con tope en 10,5 V. Señal **invertida** | LP: R10, R11, IC 1, IC 4 | ×1, sin tope, sin invertir | ***las tres cosas*** |
| **Oscilando** | Unos 7 V con el nivel a tope; el 2.º armónico, 30 dB por debajo | CEM: 9 V p-p por etapa | 1 V (medido) | ***7,2 V*** |
| **Signal Level** | 10K logarítmico, entre el chip y el ×4,3 | W | logarítmico, al final | ***en su sitio*** |
| **Continua** | No pasa: 0,47 µF contra 82K (4,1 Hz), y 10 µF | LP: C5, C11 | pasaba | ***no pasa*** |
| **El operacional que suma mando y matriz** | No lleva diodo: aguanta las dos polaridades | LP | — | igual |

Las ocho columnas de audio, las ocho de control y las ocho filas de salida, probadas de una en una en la aplicación entera: cada pin mueve lo suyo.

## Lo que se ha quitado

- El tope inventado de la frecuencia y la curva de resonancia en dos tramos, con sus constantes.
- El «Q ≈» del rótulo de Response, que era una regla de tres: ahora dice cuánto falta para oscilar, y desde ahí, que oscila. El de Frequency da los voltios del mando y la frecuencia de los polos
  (`utils/filtroD100.js`).

## Lo que cuesta

Un filtro, en un PC: 2,7 % de un núcleo resonando y con la frecuencia movida por audio (eran 6,5 hasta el 24-dic-2026). La tabla de todos, y con el procesador frenado, en `../../design/coste/LEEME.md`.

## Lo que no consta o no es exacto

- **VR1, el ajuste de fábrica de la frecuencia.** El manual dice que se hace «in a similar manner to the oscillators». Con los osciladores es 250 Hz al 6, y con estas resistencias no se alcanza: el
  paso bajo no baja de unos 900 Hz al 6. Se ha tomado VR1 a la mitad, que en los dos filtros da casi la misma nota, 994 y 1132 Hz. Se han dejado en 1000.
- **Por encima de 8 kHz se recoge un poco la resonancia**, hasta 3 dB a 12 kHz. No es del circuito: es para que, al oscilar tan arriba, no salgan notas falsas.
- HB pone el paso bajo a 4 para usarlo de resonador. Con estas resistencias a 4 ya oscila. Es de otra versión del filtro.
- El plano dice R25 820K; las placas, 820R, que es lo que pide el chip.
- El rechazo de la tensión de control (VR3) se da por bien ajustado: la tensión no se cuela en el sonido.

## Para los que siguen

- El ×4,3 está también a la salida de los ruidos y de los moduladores de anillo.
- La media banda de `synthiFilter.worklet.js` trabaja a 2× sin tocar el resto de la muestra: sirve para otro módulo que recorte.
