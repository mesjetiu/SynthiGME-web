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

- La Q del paso alto pasa de decibelios con la exponencial en simple (`exp10de`, en `grafo.h`): con la doble, el del micrófono se separa −105 dB.
- Lo que solo va al parámetro de una constante sin empezar no se calcula, y sus citas esperan. Aquí se calcula igual: el Synthi empieza las suyas al crearlas.

## Cómo se compara

`tests/motor/`, dentro de `npm test`; tarda un segundo, y si no hay g++ se salta diciéndolo.

- `grafo.casos.mjs`: los casos, en un texto que leen igual la página y el programa de C++ (la gramática, arriba del todo). También los hace al azar, con semilla.
- `grafo.grabar.mjs`: los toca en Chromium sin tarjeta y los guarda en `grafo.referencias.br` (unos 110 KB). Si cambia un caso hay que volver a grabar, y el test lo dice. Con `azar 300` compara 300 grafos al azar, sin guardar nada.
- `grafo.prueba.cpp`: los toca en C++, y vigila que al calcular no se pida memoria. `motor/compilar.sh` lo compila, nativo o en WebAssembly.
- La prueba de WebAssembly pide zig: `ZIG="zig/bin/python -m ziglang" node --test tests/motor/grafo.test.js` (430 MB; cómo se pone, en `compilar.sh`). Sin él se salta.

## Estado: N2, en el listón

Con Chromium 143, el 30-dic-2026:

- **Los 60 casos, a 48.000 y a 44.100: 119 de 120, idénticos muestra a muestra**; el otro, a −139 dB (tres señales sumadas en otro orden). En WebAssembly da lo mismo que nativo, sin una muestra distinta, también en 20 grafos al azar.
- **600 grafos al azar, con citas que llegan sonando: 216 idénticos y 543 a −120 dB o menos.** De los 57 que se pasan (el peor, −63 dB), 56 se mueven lo mismo, o más, solo con sumar los cables en otro orden: Chromium los guarda en un conjunto sin orden fijo, y un biquad o una resta de cosas casi iguales agrandan la última cifra. El que queda es un biquad que se dispara hasta 10²⁴, y no se ha mirado.
- Por eso, un sonido entero con varias señales en una misma toma puede no salir idéntico aunque todo esté bien.
- El test avisa si se estropea algo: probado quitando el redondeo del biquad, y cambiando una rampa en una parte de cada 40.000.

Sin copiar, porque el Synthi no lo usa: sobremuestreo, `detune` y `gain` del biquad, mezclas de 4 y 6 canales (`montar` lo dice), y el retardo con un tiempo distinto de 0, que está pero en Chromium se calcula en simple. Con un biquad en estéreo y el corte moviéndose, Chromium adelanta la rampa dos veces por bloque; aquí, una.

## Para N3

- Las órdenes se aplican al empezar un bloque; las de los parámetros ya valen así (`ahora` es la hora de ese bloque).
- Conectar mientras suena: el cable (`Enlace`), el orden y los canales nuevos se preparan fuera y se cambian de una vez entre dos bloques. `montar` escribe hoy en las propias piezas (`vuelta`, `padre`, los canales): habrá que separarlo.
- La memoria solo crece: falta devolver la de lo que se quita.
- En un lazo, da su bloque anterior la que el recorrido encuentra ya visitada. Chromium guarda los cables en un conjunto sin orden fijo, así que, si dos caminos entran en el mismo lazo, el punto por el que se corta puede no ser el mismo.
- Cuando cambian los canales de un biquad o de un retardo, Chromium le borra la memoria; aquí también.
