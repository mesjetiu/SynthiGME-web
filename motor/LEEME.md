# El motor en C++

El plan y el listón, en `MOTOR-NATIVO.md`. Aquí, qué hay y cómo se le añade algo.

- `grafo.h`: la memoria, los canales y su mezcla, los parámetros con sus citas, la pieza y el grafo (crear, conectar, montar, calcular).
- `piezas.h`: ganancia, conformador, constante, biquad (paso alto y paso banda), retardo, repartir, juntar, destino, y `Modulo`, la base de los módulos.

Se compila con las opciones de `nativo/compilar.sh` (`-std=c++17 -O2 -ffp-contract=off`), y sin excepciones ni bibliotecas de C++, para que valga en WebAssembly.

## Añadir una pieza

Heredar de `Pieza` y escribir `calcular`; de `Modulo` y escribir `tocar`, si es un worklet. Se crea con `Grafo::crear` o `modulo<T>`, que reparten la memoria. En `tocar`: `entra[i].unida()` y `entra[i].ve` (lo que entra), `sale[i].c[canal]` (ya a cero), `param[i].v` y `param[i].largo` (1 si en el bloque no cambia, como en un worklet), y `mensaje` para lo que le mandan.

## Lo que hace Chromium y la norma no dice

Leído en su código (143.0.7499.4, `third_party/blink/renderer/modules/webaudio`):

- Entre piezas va todo en precisión simple, también lo que el biquad se guarda de su salida. Por eso aquí las señales son `float`.
- `setTargetAtTime` se calcula sumando de muestra en muestra (en x86, de cuatro en cuatro), no con la fórmula: se separa de ella unos −96 dB. Se da por acabado a las diez constantes, o a e⁻¹⁰ de su sitio.
- Una cita que llega tarde empieza cuando la pieza se calcula: a una pieza dormida le empiezan todas al despertar.
- `param.value = x` pone el valor y además una cita.
- Si no le entra nada, cada pieza sigue lo que dura su cola y luego se calla de golpe: el biquad, cuando su respuesta baja de 1/32768 (y conserva su memoria); un conformador que con cero no da cero, nunca.
- Un worklet sin salida unida se calcula igual, detrás del destino; lo demás que no llega al destino, no.

## Estado: a medias

Está escrito y compila; una prueba suelta (rampa, módulo de mentira, un lazo, nada de memoria al calcular) da lo esperado. **Nada se ha comparado todavía con Chromium**, así que no está en el listón. Falta:

1. El guion que graba las referencias en `OfflineAudioContext`, a 48.000 y 44.100, menos de 300 KB en total: cada pieza parada, con el parámetro moviéndose y con señal en él; citas fuera de hora, de los topes y muchas en el mismo instante (más de 64, que es cuando `compactar` actúa); colas del biquad y silencio; mono a estéreo y al revés; `discrete`; y un worklet de mentira con parámetros por muestra y por bloque.
2. El test en `tests/motor/` (y añadir `motor` a la lista de carpetas de `npm test`), y sabotearlo una vez.
3. Compilarlo a WebAssembly (con zig, como `design/motor-wasm/`).

Sin copiar, porque el Synthi no lo usa: sobremuestreo, `detune` y `gain` del biquad, mezclas de 4 y 6 canales (montar() lo dice), y el retardo con un tiempo distinto de 0, que está pero en Chromium se calcula en simple. Con un biquad en estéreo y el corte moviéndose, Chromium adelanta la rampa dos veces por bloque; aquí, una.

## Para N3

- Las órdenes se aplican al empezar un bloque; las de los parámetros ya valen así (`ahora` es la hora de ese bloque).
- Conectar mientras suena: el cable (`Enlace`), el orden y los canales nuevos se preparan fuera y se cambian de una vez entre dos bloques. `montar` escribe hoy en las propias piezas (`vuelta`, `padre`, los canales): habrá que separarlo.
- La memoria solo crece: falta devolver la de lo que se quita.
- En un lazo, da su bloque anterior la que el recorrido encuentra ya visitada. Chromium guarda los cables en un conjunto sin orden fijo, así que, si dos caminos entran en el mismo lazo, el punto por el que se corta puede no ser el mismo.
- Cuando cambian los canales de un biquad o de un retardo, Chromium le borra la memoria; aquí también.
