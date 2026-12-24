# Las matrices y los voltios, comprobados (diciembre de 2026)

De cada efecto que llevan las dos matrices (audio, panel 5; control, panel 6), cuatro preguntas: si funciona, si se oye (medido), si tiene sentido según los
planos y si merece la pena. Las páginas son las del PDF, en el repo de los manuales.

- **MT**: manual técnico de 1982, el texto. **C1** y **W1**: sus planos D100-08 (PDF 37, 87 y 88), el VCA de los canales de salida. Afinados a vista.
- Los demás planos citados aquí se han leído solo por la entrada y la salida, y **no** están transcritos: cada módulo leerá el suyo entero.
- **HB**: Handbook, PDF 77, el osciloscopio.
- 1 unidad digital son 4 V.

## De cada efecto

| Efecto | ¿Funcionaba? | ¿Se oía? | ¿Lo dicen los planos? | Qué se ha hecho |
|---|---|---|---|---|
| El color del pin: resistencia hacia tierra virtual | sí | sí | sí: 100K sobre 100K, ganancia 1 | se queda |
| Un filtro por pin (100 pF supuestos) | sí | **mucho**: con 1M, −20 dB a 5 kHz; con 250K, −13 dB a 12 kHz y +1,6 a 5 kHz; con el blanco, −4,4 dB a 18 kHz | **no**: los 100 pF no salen de ninguna página, y en una tierra virtual no filtran así | ***quitado***; un nodo menos por pin |
| Tolerancia de las resistencias | a medias: el error era por fila, y los tres osciladores de un acorde se desafinaban igual | ahora sí, con blancos (hasta 1,6 semitonos por octava entre el que más y el que menos); con grises, de 3 a 7 centésimas de semitono | sí: MT pide 10 % en los blancos y 0,5 % en los grises, «specially selected» para acordes | ***rehecho***: cada cruce, su error fijo |
| Casilla de la tolerancia | solo al volver a poner el pin | — | — | ***arreglado***: actúa al momento |
| Saturación suave de las entradas, y su casilla | **no**: nadie la llamaba | no | no: una tierra virtual es lineal hasta el tope de su operacional | ***quitada***, también en Electron |
| Techo «de ±12 V» de los canales de salida | sí, pero a ±4 V y **delante** del fader | mucho: cuatro osciladores a tope salían rotos y bajar el fader no los limpiaba | no: el nudo entra en el VCA sin operacional, y los que topan van detrás | ***rehecho***, abajo |
| Topes de los operacionales de cada módulo | no los hay, salvo en el anillo | — | sí | el del sumador del banco de octavas, ***puesto***; los demás, con su módulo |
| Suelos de ruido en las matrices | no los hay | — | no consta ninguna cifra | se quedan sin poner |
| Deriva térmica | no | no | no: van compensados | quitada en R1 |

El osciloscopio es el único sitio donde el pin «integra»: tiene 1 MΩ y 28 pF y no es tierra virtual, y por eso HB pide ahí el rojo. Con 100K la esquina cae a
57 kHz, que no se ve; la capacidad del cable no consta, y no se inventa.

## Los techos de un canal de salida (C1)

La señal entra en la célula del CEM 3330, y lo primero que puede topar está **detrás del fader**:

1. **IC 5** (3140 a ±12 V, unos ±10,5 V): 18,1 V de suma, 4,53 unidades. Es lo que vuelve a la matriz.
2. **IC 6** (5534, unos ±10 V), detrás del filtro y con ganancia 2: 8,6 V de suma, 2,16 unidades. Es lo que va a los altavoces, y aquí el 0 dBFS.

La célula no manda: a tope de fader admite unos 28 V de suma. Los topes de los integrados son los típicos de sus hojas de datos, no medidas de la máquina. La
cuenta: `node design/matrices/techos.mjs`; los números, en `techos`, `configs/modules/outputChannel.config.js`.

El recorte es duro, como el de un operacional, y con las esquinas suavizadas para que no meta notas ajenas. Nada de sobremuestreo.

| Cuatro osciladores a tope | Antes | Ahora |
|---|---|---|
| Lo que vuelve a la matriz, fader a 10 / 9 / 8 | 1,00 / 0,90 / 0,80, recortado siempre | 3,42 / 3,04 / 2,70, sin recortar |
| Cresta de la salida (baja = más recortada), fader a 10 / 9 / 8 | 1,26 en los tres | 1,89 / 2,05 / 2,24 |
| Un oscilador solo, pico en la salida | 0,85 | 0,40 (−6,7 dB) |

## Realimentación

- **El banco de octavas sobre sí mismo**, con pin verde: antes dejaba el canal mudo hasta recargar la página, también con otros patches. ***Arreglado***: tope de su
  sumador, y los worklets de salida no se quedan con un valor imposible.
- **Un canal de salida sobre sí mismo**, con pin verde: ahora se clava en continua y **la salida se queda en silencio**; antes sonaba. En el de verdad no pasaría: de la
  matriz a IC 5 la ganancia es 0,58, que con el pin verde no llega a 1, y aquí es 1. Va con el VCA, en R4. *Pendiente.*

## Lo que cuesta

Con 30 pines puestos: antes, 36 ganancias y 30 filtros; ahora, 36 ganancias. Los WaveShaper al arrancar pasan de 8 con sobremuestreo a 9 sin él. En la prueba se
han contado nodos; **no se ha medido el consumo en un móvil**.

## Con qué se ha comprobado

`tests/conexionesDePines`, `tests/ui/ajustesConEfecto` (una casilla de Ajustes que avise y que nadie escuche sale en rojo), `tests/worklets/outputFilter.worklet`,
`dcBlocker.worklet`, `tests/octaveFilterBank`, y los de audio en Chromium. Las medidas, con la aplicación entera: `node design/matrices/medir.mjs docs`. La
tolerancia: `node design/matrices/tolerancia.mjs`.
