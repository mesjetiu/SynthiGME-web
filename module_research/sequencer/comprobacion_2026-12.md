# El secuenciador, comprobado cosa por cosa (diciembre de 2026)

Qué hace el de verdad, qué hace el nuestro y qué lo sujeta. Las páginas son las del PDF, en el repo de los manuales.

- **MT**: manual técnico de 1982, secc. 19 (PDF 13 y 14). **W1** (PDF 102), **C1** (PDF 53) y **ABI** (PDF 55): sus planos
  D100-23 W1, D100-23 C1 y D100-24 C1. **HB**: Handbook, secc. 4 (PDF 81 a 84). En electrónica manda el de 1982; el uso solo
  lo cuenta el Handbook.
- **Pruebas**: `G` `tests/worklets/sequencerGrabar`, `R` `…/sequencerReloj`, `V` `…/sequencerVoltajes`, `W` `…/sequencer.worklet`,
  `TI` `tests/integration/sequencerMontajeTipico`, `RU` `…/sequencerRouting`, `M` `tests/modules/sequencerMemoria`, `S`
  `tests/sala/secuenciadorSala`, `O` `tests/osc/oscSequencerSync`, y **`N`**, en el navegador con los pines puestos:
  `node design/secuenciador/comprobar.mjs`.
- **Veredicto**: *bien* ya estaba; ***arreglado*** se ha corregido ahora; *a nuestra manera* es distinto a sabiendas; *no consta*, los
  papeles no lo dicen.

## Memoria y pistas

| Qué | De dónde | El nuestro | Prueba | Veredicto |
|---|---|---|---|---|
| Seis pistas analógicas y cuatro digitales | MT; HB 81 | A–F y Key 1–4 | W, N | bien |
| 8K de RAM: 1024 pasos de 8 bytes | MT, C1 | 1024 × 8 | W, M | bien |
| De 0 a 7 V, sin negativos | HB 81; MT | 0–7 V en 256 peldaños de 27 mV; lo negativo, 0 | W, V | bien |
| Dos entradas a la vez, a cualquiera de las seis capas | HB 81; MT | A·C·E y B·D·F | W, N | bien |
| Las seis salidas suenan siempre, grabe o no | HB 81 y 82 | sí, y al grabar sale ya lo nuevo | W, TI | bien |
| Se graba encima, paso a paso o en marcha, en los dos sentidos | HB 82 | sí | W, G, TI, N | bien |
| Grabar sin nada en la entrada borra | se deduce de HB 82 | sí; al quitar el pin entra 0 V, no lo último que hubo | G, M, N | ***arreglado*** |
| Se acaba la memoria: «ofof», y nada más hasta Reset o cambiar de sentido | HB 82 | por los dos extremos, y sin grabar encima del último paso | G, V, N | ***arreglado***: seguía regrabando el paso 1023 (o el 0) con cada pulso |

## Botones

| Qué | De dónde | El nuestro | Prueba | Veredicto |
|---|---|---|---|---|
| Master Reset: contador a 0000 y todas las salidas a cero | HB 81 | sí, y sigue a cero aunque se mueva un mando | W, V | bien |
| ¿Borra Master Reset lo grabado? | no lo dicen | no lo borra | W | no consta |
| Test O/P: «CAll», todas las salidas a tope, hasta Master Reset | HB 81 | sí, a través de los mandos de nivel | V, W | bien |
| Step Forward / Reverse: un paso, suena y graba si hay palanca | HB 82 | sí, también con el reloj parado | W, G, R, N | bien |
| Reset Sequence: a 0000 sin pararse | HB 82 | sí | W, N | bien |
| Stop: se queda donde está; Run sigue desde ahí | HB 82 | sí | W, TI, N | bien |
| Run Forward / Reverse, al paso del reloj que entre | HB 82 | sí | W, TI, N | bien |
| Reiniciar (el botón de la aplicación, no del Synthi) | – | contador, visor y salidas, a la vez | `tests/moduleManager` | ***arreglado***: ponía el visor a 0000 y el contador seguía donde estaba |

## Palancas

| Qué | De dónde | El nuestro | Prueba | Veredicto |
|---|---|---|---|---|
| **Abajo graba, arriba protege** | HB 83 («up (safe)», «A+K1, which should be down») y 82 | sí | `tests/panelAssembler`, N | ***arreglado***: iban al revés |
| A+K1: A y Key 1 | W1; HB 83 | además graba B, como la placa C1 y el rótulo A/B del panel | G, N | a nuestra manera: los planos no se ponen de acuerdo |
| B, D, F: solo la suya | W1 | sí | G, N | bien |
| C+K2 y E+K3 | W1, C1 | sin tocar D ni F | G, N | ***arreglado***: grababan también D y F |
| K4: solo la llave 4 | W1, C1 | sí | G, N | bien |
| Run Clock / Stop Clock: abajo no anda | HB 82; W1 | ni con el de dentro ni con uno de fuera; el de dentro sigue saliendo por la fila 88 | R, N | ***arreglado***: callaba la salida del reloj, y uno de fuera seguía contando |

En W1 la palanca pone la entrada del reloj a 12 V. De ahí un detalle: si se para con la entrada baja, da un último paso.

## Reloj

| Qué | De dónde | El nuestro | Prueba | Veredicto |
|---|---|---|---|---|
| Hay que llevarlo con un pin a su entrada, o no pasa nada | HB 82 | sí | RU, N | bien |
| Cuadrada de 0 a 5 V | C1 (VCO de un 4046) | cuadrada, mitad y mitad | R, N | ***arreglado***: era un pulso de 5 ms |
| Hasta dónde llega | no está escrito | de 0,1 a 50 Hz; a 8 da 14 pasos por segundo («fairly rapidly», HB 83) | R | ***arreglado***: llegaba a 500 por un «5ØC/S» leído 500 |
| Uno de fuera, por debajo de 50 Hz | HB 82 | se aceptan más rápidos: 180 Hz contados uno a uno, y el ruido | N, S | a nuestra manera: no estorba y da juego |
| La velocidad no toca a uno de fuera | HB 82 | sí | N | bien |
| Más de 1 V activa las entradas de mando | HB 82; MT dice 0,6 V | 1 V; vuelve por debajo de 0,5 | V, W | bien, por el Handbook |

**No consta** el tope del de verdad: con las piezas de C1 sale entre 25 y 45 Hz, según el integrado. Su mando es lineal, con un trozo
muerto al principio; el nuestro, exponencial, para que se pueda afinar lo lento.

## Matriz de audio (panel 5)

| Qué | De dónde | El nuestro | Prueba | Veredicto |
|---|---|---|---|---|
| Fila 87: Key 4 | W1, panel | Key 4, con su mando | RU, N | ***arreglado***: era un «DAC 1» que no existe |
| Fila 88: el reloj | W1, panel | el reloj | RU, N | bien |
| Columnas 51 a 55: Clock, Reset, Forward, Reverse, Stop | W1, panel; HB 82 | las cinco | W, N | bien |
| Key 4 a Reset: la secuencia se repite | HB 82 | sí: un bucle de 9 pasos, siete vueltas sin fallar una | N | bien (no se podía sin la fila 87) |
| Las órdenes, por nivel: «inputs must not remain active when not required» | HB 82 y 83 | por flanco: un pin olvidado no deja el secuenciador trabado | W | a nuestra manera |

## Matriz de control (panel 6)

| Qué | De dónde | El nuestro | Prueba | Veredicto |
|---|---|---|---|---|
| Columnas 60, 61 y 62: A·C·E, B·D·F y Key | panel; MT | las tres | RU, N | bien |
| Las cuatro llaves se graban de la misma entrada Key | panel (una sola columna) | sí, cada una con su palanca | G, N | bien |
| Filas 100 a 109: A, B, K1, C, D, K2, E, F, K3, K4 | panel | las diez | RU, N | bien |
| Fila 110: lo que da el mando Clock Rate | W1, C1 | de 0 a −12 V | V, N | ***arreglado***: sacaba el reloj. W1 dibuja el otro extremo a +12 V; se sigue C1 |

## Mandos del panel 4 y visor

| Qué | De dónde | El nuestro | Prueba | Veredicto |
|---|---|---|---|---|
| Nivel de cada pista, alrededor de 9, para afinar | HB 83 | a 9 devuelve lo grabado; a 10, un 11 % más | V, TI | ***arreglado***: devolvía lo grabado a 10 y no había margen para afinar |
| Llaves de 5 V, con tamaño y signo variables | MT | de −5 a +5 V | W, V | bien |
| Visor de cuatro cifras, en hexadecimal | MT | en decimal de fábrica; hexadecimal en los ajustes | `tests/ui`, N | a nuestra manera |
| Al encender, el visor sale con cualquier número | – | en 0000 | W | a nuestra manera |

## El montaje típico (HB 83)

Entero, con los pines que dice, el reloj a 8 y los mandos a 9: `TI` con voltios y `N` con hercios.

- Sale lo que el libro avisa. Con todo a 9 suena, pero «almost certainly tuning will not be correct»: cada peldaño son 33 cents, y
  hay notas a un octavo de tono.
- Y se afina como dice: con el Pitch del teclado a 8,89 cada semitono ocupa tres peldaños justos, y el nivel a 9,11 devuelve la
  octava. Queda a menos de 2 cents en las cinco octavas.
- En el navegador, las cinco notas suenan al reproducir como al grabarlas, a menos de 3 cents.
- «There may be some fluctuation in pitch when a note is held down»: no pasaba, y ahora sí (24-dic-2026). El conversor tiembla una quinta parte de peldaño (`adcNoise`, en
  `configs/modules/sequencer.config.js`), y solo bailan las notas que caen entre dos: con el Pitch a 9, el re de la segunda octava salta 33 cents. A 8,89, ninguna. **Cuánto tiembla el de Cuenca no lo dice
  ningún papel**: se ha puesto lo justo para que se oiga lo que cuenta el libro.
- **Para que esto fuera posible ha habido que tocar el teclado.** Daba 0 V en el fa sostenido de en medio, y la mitad grave, en voltaje
  negativo, se grababa entera como un cero. Ahora los 0 V están en la nota más grave y los 5 en la más aguda (MT, secc. 8 y 23).
- Empezar «from first key down»: la puerta del teclado sale por el panel 6 y Run Forward entra por el 5; se llega por un canal de
  salida. Probado así en `N`.

## Lo de la aplicación

| Qué | Prueba | Veredicto |
|---|---|---|
| Guardar y cargar un patch, con lo grabado | N, M | bien |
| Recargar la página y que siga lo grabado | N | bien |
| Deshacer una palanca sin tocar lo grabado | N | bien |
| Sala: uno lo lleva, los demás lo siguen y tienen lo mismo | S, y `design/sala/probar_sala.mjs` | bien |
| OSC: 11 mandos, 8 palancas y 8 botones | O | bien |

## Lo que los papeles no aclaran

- «Data will be simultaneously recorded at the selected layer, **and the following event**» (HB 82), en los botones de paso: aquí se graba
  en el paso al que se llega. Por eso, de Reset hacia delante, el 0 no se graba nunca; hacia atrás, sí.
- El «ofof» por abajo: el libro habla de quedarse sin memoria yendo en cualquiera de los dos sentidos, sin decirlo del 0.
- La entrada analógica del plano ABI, «amended (post delivery)», daría otro margen que los 0–7 V. Se sigue el Handbook.
- Los planos tienen unos «KEY LED'S» y un nodo «CLOCKRATE» que no se ven en el panel de Cuenca.
