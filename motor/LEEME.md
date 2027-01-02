# El motor en C++

El plan y el listón, en `MOTOR-NATIVO.md`. Aquí, qué hay y cómo se le añade algo.

- `grafo.h`: el lado del sonido. Los canales y su mezcla, los parámetros con sus citas, la pieza, y `Grafo::bloque`, que recoge lo que haya llegado y calcula 128 muestras.
- `taller.h`: el otro lado. Crear, conectar, soltar, quitar, parámetros y mensajes, mientras suena; `enviar` lo deja todo junto en la cola.
- `piezas.h`: ganancia, conformador, constante, biquad (paso alto y paso banda), retardo, repartir, juntar, destino, y `Modulo`, la base de los módulos.
- `mates.h`: `mates::exp`, `log`, `pow`, `tanh` y `tan` (esta, hasta π/4; más allá va la de C), iguales a las de JavaScript hasta la última cifra. **Un módulo usa estas**: las de C dan otra última cifra una de cada diez veces. Y `tanhDeTabla`, la de los worklets que la sacan de una tabla.
- `circuito.h`: lo que comparten varios módulos: el operacional que topa (`Tope`) y la red de Colour y de Filter (`RedDeFiltro`). En los worklets va copiado en cada uno: quien cambie uno allí, que mire los demás.
- `ficha.h` y `modulos.h`: cómo se presenta un módulo, y la lista de los que hay.
- `entrada.h`: lo que viene de fuera: la cola en que lo deja la tarjeta, y la pieza que lo saca.
- `lector.h`: de las órdenes escritas (`apunta/LEEME.md`, «El formato») al taller.

Se compila con las opciones de `nativo/compilar.sh` (`-std=c++17 -O2 -ffp-contract=off`), y sin excepciones ni bibliotecas de C++, para que valga en WebAssembly.

## Añadir un módulo

Un fichero, `motor/<worklet>.h`, con la clase y su ficha, dos líneas en `modulos.h`, y en `FORMAS` (`lector.h`) sus entradas, salidas y canales: sin eso el lector no lo crea, y lo dice. Se quita además de los que faltan en `lector.test.js`. El molde:

```cpp
struct Eco : Modulo {
  enum { DORMIR, NOTA };          // lo que le mandan
  enum { QUIETO, MEDIDA };        // lo que avisa: el número es su sitio en VUELTAS
  float* cinta; bool dormido = false;
  bool montar(Taller& g, const Campos& o) {              // fuera del sonido: opciones y memoria
    return (cinta = (float*)g.para(this, (size_t)(o.num("segundos", 1) * g.fs) * sizeof(float)));
  }
  static bool entender(const Campos& c, Mensaje& m) {    // fuera del sonido: de JavaScript a números
    if (c.es("type", "setDormant")) { m.que = DORMIR; m.x[0] = c.num("dormant"); return true; }
    if (c.es("type", "noteOn")) { m.que = NOTA; m.x[0] = c.num("note"); m.x[1] = c.num("velocity"); return true; }
    return false;
  }
  void mensaje(const Mensaje& m, const Reloj& r) override { if (m.que == DORMIR) dormido = m.x[0]; }
  void tocar(const Reloj& r) override { /* … */ avisar(MEDIDA, pico, media); }
};
static const Ficha::Param PARAMS[] = {{"level", 0, 0, 1, false}};   // nombre, de serie, mínimo, máximo, ¿por bloque?
static const Ficha::Vuelta VUELTAS[] = {{"quieto", {"turno"}}, {"meter", {"peak", "rms"}}};
static const Ficha ECO = {"echo-adl", PARAMS, 1, VUELTAS, 2, nacer<Eco>, Eco::entender};
```

(Con los nombres de cada uno: todos los ficheros acaban en el mismo programa.)

- **En `tocar`**, como en `process`: `entra[i].unida()` (si no, allí llega vacía) y `entra[i].ve->c[canal]`, con `ve->canales`; `sale[i].c[canal]`, ya a cero; `param[i].v`, siempre con sus 128 valores, y `param[i].largo`, 1 si en el bloque no cambia. Las señales, en `float`; dentro, `double`.
- **`mensaje` y `tocar` van en el hilo del sonido**: ni pedir memoria, ni esperar, ni escribir. La memoria, toda en `montar`. Un mensaje llega antes del bloque en que entra su tanda, en su orden; lleva hasta cuatro números (`x`) y un bloque de datos (`datos`, `octetos`) que solo vive lo que dura la llamada. `deGolpe` lo pone quien lee.
- **Avisar**: `avisar(número, …)`, hasta seis números. Va por una cola que la ventana vacía; si nadie la vacía se pierde, `avisar` da falso y se cuenta (`avisos.perdidos`). Un campo es un número; si la ventana espera otra cosa, la ficha lo dice, `{"value", Ficha::SI_NO}`: sí o no, `HEXA` (un texto de cuatro cifras) u `OCHO` (ocho octetos, en una lista, que gastan dos números). Lo compone fuera del sonido `AvisoEnJson`, el único que los escribe.
- **Enseñar algo grande** (una imagen, un tramo de onda): en hojas. En `montar`, `g.hojas(this, cuántas, números, enteros)`: dos más que las que puedan esperar. En `tocar` se llena `hojas->hoja[hojas->escribe]` (`simples`, `enteros` y cuántos van de cada) y se manda con `entregarHoja()`. Si la ventana se retrasa se tira la más vieja y se cuenta (`avisos.hojasTiradas`); una a medias no se ve nunca. En la ficha, `{"traces","vertices","strokes"}`: el tipo del mensaje y el nombre de las dos listas, que a la ventana le llegan como `Float32Array` e `Int32Array`. Si solo hay una, la otra se pide de 0.
- **El azar**: donde el worklet llama a `Math.random`, un `Azar` propio (`azar.h`), sembrado en `montar` con `azar.sembrar(o.num("azar"))`. Quien crea el módulo le da esa opción, distinta a cada uno.
- **Compararlo** con su worklet, abajo: «Cómo se compara un módulo».

Una pieza que no sea un módulo hereda de `Pieza` y escribe `calcular`; lo demás que puede decir, en `grafo.h`.

## Cambiar mientras suena

- Un hilo usa el `Taller`; otro, solo `Grafo::bloque`. Entre los dos, dos colas sin cerrojos: las tandas, hacia el sonido, y los avisos, de vuelta.
- **Una tanda entra entera en un bloque.** `enviar` prepara fuera el plano nuevo (orden, cables, canales y su memoria); el sonido cambia un puntero, coloca los canales que hayan cambiado y aplica las órdenes una a una. Si hay 256 tandas esperando, `enviar` da falso y lo pedido se queda: entrará con lo siguiente.
- Si esperan varias, el sonido coge las que quepan en 1.500 órdenes (`DE_UNA_VEZ`) y deja las demás para el bloque siguiente; la primera, siempre entera.
- **Lo que se quita** se queda en una lista del taller, con el número de su tanda, y se suelta cuando el sonido dice que la ha terminado (`vistas`). No hace falta una cola de vuelta para eso: basta el número.
- `fallo` (taller), `citasPerdidas` y `avisos.perdidos` dicen lo que no ha podido ser. Quien lo use ha de mirarlos.
- La hora para quien esté fuera, en `Grafo::hora`.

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

Puesto en `taller.h` al hacer N3, **sin leerlo allí, y sin confirmar**: la comparación con Chromium no sale (abajo, «Estado: N3»):

- (Confirmado con casos a mano, N3c.) Un `juntar` vacío no da canales, y una ganancia sin nada no adelanta sus citas en su primer bloque callado.
- A lo que le sueltan lo último que le entraba, si no tiene cola (ganancia, repartir, juntar), Chromium lo apaga, y a lo de detrás a lo que solo llegaba eso: no se calcula, no cuenta para los canales, y las citas de sus parámetros esperan a que le vuelva a entrar algo. Lo que nunca ha tenido nada enchufado no está apagado. Un cable a un parámetro no apaga ni enciende.
- Los canales, al cambiar, se propagan pieza a pieza hasta el final: en un lazo, el resultado depende de lo que hubiera antes.

## Cómo se compara

`tests/motor/`, dentro de `npm test`; tarda un segundo, y si no hay g++ se salta diciéndolo.

- `grafo.casos.mjs`: los casos, en un texto que leen igual la página y el programa de C++ (la gramática, arriba del todo). También los hace al azar, con semilla.
- `grafo.chromium.mjs`: abre Chromium y toca un caso.
- `grafo.grabar.mjs`: los toca en Chromium sin tarjeta y los guarda en `grafo.referencias.br` (unos 110 KB). Si cambia un caso hay que volver a grabar, y el test lo dice. Con `azar 300` compara 300 grafos al azar, sin guardar nada.
- `grafo.prueba.cpp`: los toca en C++, y vigila que al calcular no se pida memoria. `motor/compilar.sh` lo compila, nativo o en WebAssembly.
- La prueba de WebAssembly pide zig: `ZIG="zig/bin/python -m ziglang" node --test tests/motor/grafo.test.js` (430 MB; cómo se pone, en `compilar.sh`). Sin él se salta.

### Cómo se compara un módulo

`tests/motor/modulo.comparar.mjs` hace pasar lo mismo por el módulo y por su worklet, en Node, y exige lo mismo muestra a muestra, y los mismos avisos en su bloque y en su orden. Lo que es un caso y lo que es un módulo, arriba del todo de ese fichero; de molde, `noiseGenerator.test.js`. El programa de C++ (`modulo.prueba.cpp`) se compila una vez para todos, se guarda en la carpeta temporal y vigila la memoria.

- `exigir(programa, MODULO, caso)` compara; `exigirFicha`, los parámetros; `alAzar(MODULO, semilla, fs, segundos)` lo mezcla todo; `gasto` cuenta los ns por bloque.
- Los parámetros llegan ya hechos: un `valor` entra en el bloque dicho, sin citas (de esas responde el grafo), y lo que cambie muestra a muestra es una señal enchufada al parámetro.
- `compilar({ sabotaje: [fichero, lo que dice, lo que ha de decir] })` estropea algo a propósito, para ver que se nota.
- `testsDeHoy(programa, MODULO, fichero)` corre un test de hoy del worklet apuntando lo que le entra, y se lo hace luego al módulo. Dice los que no se pueden pasar, y por qué.
- Todos los del motor: `node --test tests/motor/*.test.js` (con la carpeta a secas, Node no corre nada y da fallo).
- Lo largo: `SEMILLAS=50 GASTO=1 node --test tests/motor/<worklet>.test.js`, y otra vez con `ASAN=1` en vez de `GASTO`.

## Estado: N2, en el listón

Con Chromium 143, el 30-dic-2026:

- **Los 60 casos, a 48.000 y a 44.100: 119 de 120, idénticos muestra a muestra**; el otro, a −139 dB (tres señales sumadas en otro orden). En WebAssembly da lo mismo que nativo, sin una muestra distinta, también en 20 grafos al azar.
- **600 grafos al azar, con citas que llegan sonando: 216 idénticos y 543 a −120 dB o menos.** De los 57 que se pasan (el peor, −63 dB), 56 se mueven lo mismo, o más, solo con sumar los cables en otro orden: Chromium los guarda en un conjunto sin orden fijo, y un biquad o una resta de cosas casi iguales agrandan la última cifra. El que queda es un biquad que se dispara hasta 10²⁴, y no se ha mirado.
- Por eso, un sonido entero con varias señales en una misma toma puede no salir idéntico aunque todo esté bien.
- El test avisa si se estropea algo: probado quitando el redondeo del biquad, y cambiando una rampa en una parte de cada 40.000.

Sin copiar, porque el Synthi no lo usa: sobremuestreo, `detune` y `gain` del biquad, mezclas de 4 y 6 canales (`montar` lo dice), y el retardo con un tiempo distinto de 0, que está pero en Chromium se calcula en simple. Con un biquad en estéreo y el corte moviéndose, Chromium adelanta la rampa dos veces por bloque; aquí, una.

## Estado: N3, a medias

El 30-dic-2026. Hecho: el taller, la cola, soltar la memoria fuera y la prueba con dos hilos. **No cumple la regla contra Chromium**, y sigue sin arreglar (N3b ha acotado dónde está); WebAssembly, sin volver a probar; y el lector de las órdenes.

- **Contra Chromium** (`grafo.grabar.mjs vivo 100`, 100 semillas a 48.000 y a 44.100): de 200, solo 25 a −120 dB o menos, 3 idénticos; 175 se pasan, y el peor queda a +1,3 dB. **Sin arreglar.**
- **Dónde está** (N3b, el mismo día; 40 semillas, solo a 48.000, y «mal» es por encima de −120 dB). `vivo` admite ahora qué cambios se quieren, `sinlazos`, y `dos` (a lo más dos cables por entrada y uno por parámetro: así el orden de las sumas no cuenta):

| Lo que se deja pasar | Idénticos | Mal | El peor |
|---|---|---|---|
| `sinlazos,dos,mover` | 38 | 0 | |
| `sinlazos,dos,nacer` | 39 | 0 | |
| `sinlazos,dos,conectar` | 34 | 2 | −80,8 |
| `sinlazos,dos,soltar` | 39 | 1 | −118,3 |
| `sinlazos,dos,quitar` | 37 | 1 | −117,4 |
| `sinlazos,dos` (todo) | 36 | 1 | −48,7 |
| `sinlazos` (todo) | 2 | 6 | −17,7 |
| todo, con lazos | 1 | 35 | −3,7 (mirados 12 de los 35) |

- Lo que se lee ahí: la manera de cambiar la página vale (si no, fallaría todo), y casi todo lo que se separa aparece al haber lazos. Sin ellos quedan unos pocos, y los grandes empiezan en la muestra 0 de un bloque, así que son del grafo y no de una suma redondeada. **No está demostrado** que lo de los lazos sea por dónde se cortan: el barajar de `taller.h` sigue moviendo a la vez la suma y el corte.
- **Chromium no da siempre lo mismo**: de cinco casos que se separaban, dos o tres no volvieron a separarse al tocarlos otra vez, también uno con `sinlazos,dos`, donde el orden de las sumas no cuenta. Antes de culpar al grafo de un caso, tocarlo allí varias veces y ver si Chromium coincide consigo mismo. No se sabe aún de qué depende.
- **Lo de N3c** (el mismo día, a medias). Cada semilla de `vivo`, seis veces en Chromium a 48.000, en páginas nuevas, con piezas de más y los cables de cada tanda en otro orden. De 40:

| | Idéntico siempre | Se repite a −120 dB | No se repite | C++ no da ninguna de las seis pasadas |
|---|---|---|---|---|
| `sinlazos` | 3 | 31 | 6 | 6: la 2, 6, 18 y 32, que Chromium repite, y la 31 y la 33, que no |
| con lazos | 0 | 6 | 34 | 31: la 2 y la 10, que Chromium repite, y 29 que no |

- **Dos fallos nuestros, arreglados**, cada uno con su caso grabado: un `juntar` sin nada enchufado no cuenta para los canales de lo de detrás (era la semilla 20: el conformador no pasaba a estéreo), y una ganancia sin nada enchufado, en su primer bloque callado, no adelanta sus citas (iban un bloque por delante). Las dos reglas salen de casos de tres piezas tocados en Chromium, no de leer su código.
- Con lazos, que 34 de 40 no se repitan dice que Chromium no fija el resultado; **que sea por dónde corta el lazo sigue sin demostrar en los grafos al azar** (en los lazos del Synthi, sí: N3i, abajo): falta encontrar, para cada pasada, un orden de cables con el que el grafo dé lo mismo. Se puede: en `vivo(8, fs, 30)`, con lazos, uno de 60 órdenes al azar queda a −138 dB de Chromium, y el de siempre, a −18.
- `npm test` mira dos grafos que cambian sonando, sin lazos (la 7 y la 26), de los que Chromium repite siempre.
- **Lo de N3e** (el mismo día). Una regla sola era la causa de las cuatro sin lazos y de la 10 con ellos: a lo que tiene cola (biquad, retardo, conformador) le sueltan lo que le entraba y, **cuando la cola se le acaba, Chromium también lo apaga**: deja de contar para los canales, y las citas de lo de detrás esperan. Aquí seguía encendido. Las mismas pasadas, a 48.000:

| | De las que Chromium repite, aquí no sale | De las que no repite, no sale ninguna pasada |
|---|---|---|
| `sinlazos` | 0 de 34 | 2 de 6: la 31 (−18 dB) y la 33 (−30) |
| con lazos | 1 de 6: la 2 (−15) | 24 de 34 |

- Chromium lo apaga desde el hilo de la ventana, así que el bloque exacto es una carrera, salvo que se pare antes: es una causa de que no se repita que no son los cables. Si es la de la 31 y la 33, sin mirar. Los casos grabados paran en todos los bloques, y ahí coincide el bloque justo.
- **Lo de N3h** (el mismo día): la 2 con lazos son dos cosas, y **una queda abierta**.
  - Arreglada, la del bloque 17: la salida de un worklet que nunca ha ido a nada, Chromium no la llena. Si se cierra un lazo con ella, el primer bloque lee silencio, y no el bloque anterior; si ya iba a algo, aunque se suelte en esa misma tanda, no. Cinco casos de tres o cuatro piezas, tocados tres veces, iguales entre sí. Al soltarla del todo y volver a unirla más tarde, allí debe de quedar lo último que se llenó, y aquí lo del bloque anterior: sin comprobar.
  - Abierta, la del bloque 5 (la 2 pasa de −15 a −46 dB). Se ve con un caso más pequeño, a −35: ruido → biquad mono → ganancia → conformador → retardo → el biquad, el biquad al destino y otro ruido, estéreo, al conformador; en el bloque 4, un segundo lazo de ganancia, conformador y retardo sobre el primer conformador. Falla un bloque y luego se apaga solo. Un lazo así, sin el otro, sale idéntico. Chromium tampoco lo repite del todo: de tres veces, una a −113 dB. No se sabe la causa.
- **Quien use el taller ha de llamar a `enviar` de vez en cuando, aunque no pida nada**: es quien apaga lo que ha acabado (N7).
- `Taller::valor`, que a veces deja la primera muestra del bloque con el valor de antes: Chromium hace lo mismo. Caso grabado, 59 bloques seguidos.
- **Lo de N3i** (el mismo día): **los lazos que hace de verdad el Synthi salen idénticos a Chromium, muestra a muestra.** Seis patches cortos montados y tocados en la web (los guiones `lazo-…` de `motor/apunta/grabar.mjs`), a 48.000, repetidos doce veces cada uno en Chromium:

| Lazo | Resultados distintos en Chromium (veces) | Cuánto se separan | El motor, contra el suyo |
|---|---|---|---|
| `lazo-solo`: un oscilador, a su propia frecuencia | 1 (12) | — | idéntico |
| `lazo-dos`: dos osciladores, el uno a la frecuencia del otro | 2 (6 y 6) | −6,5 dB, desde la segunda muestra | idéntico |
| `lazo-envolvente`: su señal, a su propio disparo; con una nota suena sola tres segundos, unas seis veces por segundo | 2 (7 y 5) | +1,7 dB, desde la primera | idéntico |
| `lazo-muelle`: la reverberación, a su entrada, hasta saturar | 1 (12) | — | idéntico |
| `lazo-tres`: oscilador, envolvente y canal de salida, que vuelve a la frecuencia | 2 (7 y 5) | +3,4 dB, desde la primera | idéntico |
| `lazo-pone-y-quita`: dos osciladores, y los pines que cierran el lazo, quitados y puestos sonando | 2 (7 y 5) | −3,0 dB, desde que se cierra el lazo por primera vez | idéntico |

  - **Es el corte, y queda demostrado para estos lazos**: Chromium da uno de dos resultados, según por cuál de los cables lea el bloque anterior. Con los de siempre, el motor da uno; barajando los cables, el otro, y ninguno más en 41 semillas. De las 72 pasadas y las 6 tomas de la web, ninguna se queda sin su corte. En el oscilador solo y en el muelle se puede entrar por un solo sitio, y por eso Chromium se repite.
  - No dice que en los grafos al azar de N3b sea lo mismo: allí hay varios lazos cruzados, y no se ha vuelto a mirar.
  - **No le pasa solo a la repetición**: la web abierta dos veces con el mismo patch también puede cortar por un sitio o por otro (`lazo-dos`, en dos tomas, uno cada vez).
  - Los guiones cargan los seis módulos de esta fase; el lazo del secuenciador con su reloj, los filtros, el anillo y el eco no están en C++ y no se han mirado. Solo a 48.000.
  - Se repite con `node tests/motor/lazos.comparar.mjs <carpeta> [veces] [lazo…]`: graba, repite y dice qué corte da lo mismo. En `npm test`, `lazo-envolvente` y `lazo-pone-y-quita`, por los dos cortes.
  - **Cuánto cambia el corte lo que se oye.** Siempre es un bloque de retraso por vuelta, esté donde esté. En `lazo-envolvente` y `lazo-tres`, el otro corte es el mismo sonido 2,7 ms más tarde (idéntico, y a −65 dB). En los de dos osciladores cambia la fase entre los dos: el nivel total, 0,2 dB o menos; la mitad de los tramos de 10 ms, 1,3 dB o menos; y la banda que más, 3,9 dB. Nadie lo ha escuchado.
  - **Propuesta del corte, sin hacer; la decide Carlos si se oye:**
    1. Un solo bloque de retraso por lazo, como hoy, y siempre en el mismo sitio para el mismo patch.
    2. En la vuelta: se entra en el lazo por el módulo que está más cerca de la salida, que en estos seis es ya lo que hace el motor.
    3. Hoy, si dos módulos del lazo van al mismo canal, decide el pin que se puso antes: dos osciladores en un canal, puestos al revés, dan el otro corte. Se cambia por un orden fijo, el de la serigrafía: canal 1 antes que el 2, oscilador 1 antes que el 2.
    4. Para eso el motor ha de saber qué número de módulo es cada uno, y las órdenes no lo dicen: los módulos nacen al usarse, así que su `id` tampoco vale. Es un dato más en la línea `n … worklet`.
    5. Lo que se oiga será siempre uno de los dos sonidos que la web ya da hoy, al azar; deja de cambiar de una vez a otra.
- **El gasto de N3h, medido** (tiempo de procesador, `taller.h` y `grafo.h` de antes y de ahora, alternados cinco veces, con el ordenador ocupado): `organo`, 78,4 µs de media por bloque antes y 79,4 ahora, y entre pasadas iguales hay 5; el bloque que recoge 1.166 órdenes, 284 y 287, con 20 entre pasadas. No se ve diferencia.
- Por dónde seguir: la 2 con lazos, sin reducir; la búsqueda del orden en los grafos al azar; y las cien semillas a las dos frecuencias, que no se han vuelto a pasar.
- **Dos hilos de verdad**, sin vigilante: 5 minutos, 1.855.350 tandas y 145 millones de órdenes mientras se calculaban 2,2 millones de bloques, con la cola llena 203.878 veces. Ni una petición de memoria en el hilo del sonido, y los mismos octetos las 539 veces que se contaron. Avisa: probado perdiendo las órdenes de una tanda, y soltando la memoria una tanda antes (AddressSanitizer).
- Con ThreadSanitizer y con AddressSanitizer, 10 minutos cada uno: 69 y 182 millones de órdenes, sin una queja, y la memoria siempre en 13.608 octetos.
- Se repite con `motor/compilar.sh hilos <carpeta>` y `<carpeta>/hilos hilos 300`; con `hilos-tsan` (si se queja del reparto de memoria, `setarch -R` delante) y `hilos-asan`, igual.
- **El gasto**, en tiempo de procesador (`hilos gasto`), con 300 piezas y módulos que casi no hacen nada: un bloque, 236 µs, el peor 764; el que recoge 1.166 órdenes, 275, el peor 566. La tanda añade unos 40 µs a un bloque de 2.667: cabe holgada y no hay que repartirla. Prepararla, en el otro hilo, 121 µs.

## Estado: N4, en el listón

El 30-dic-2026. Oscilador (`synthOscillator.h`) y ruido (`noiseGenerator.h`), con todos sus parámetros y mensajes, a 48.000 y a 44.100:

- **Idénticos a su worklet muestra a muestra, sin tolerancia**, en todos los casos (24 del oscilador y 7 del ruido) y en 50 semillas de 10 s de todo mezclado: 300 pasadas, contando el oscilador de cuatro ondas y el de una sola. La FM también: lo que la separaba en `design/motor-wasm` era `pow`, y ya no (`mates.h`). Ninguno de los dos avisa de nada a la ventana.
- **El gasto**, en ns por bloque de 128, mediana y peor bloque (de cada bloque, lo menos de siete pasadas; al motor se le cuenta además el grafo de la prueba), con el ordenador ocupado:

| | Worklet en Node | Motor |
|---|---|---|
| Oscilador quieto | 7.926 · 8.628 | 3.210 · 3.782 |
| Girando todos los mandos | 9.154 · 9.874 | 4.278 · 4.530 |
| Además, FM, ancho de pulso y sincronismo | 22.916 · 24.109 | 18.437 · 19.175 |
| Ruido, girando los dos | 3.466 · 3.911 | 2.560 · 2.930 |

- **Los tests de hoy**: `osciladorD100`, `mandosOscilador`, `synthOscillatorLimites` y `noiseGenerator.worklet`, 64 worklets, lo mismo. A mano, además, los de `batalla` que son de 128. No se pueden: los que llaman a `processSingle` sin pasar por `process` o tocan un campo por dentro (`oscillatorFreqSmoothing`), los que le meten un error (`processProtection`: el módulo no tiene ese aviso) y los bloques de más de 128 (`bloquesLargos`).
- **Saboteado**: una constante cambiada en una parte de 10.000 se ve a −92, −85 y −80 dB; un mensaje saltado, en su bloque.
- Sin comprobar: en WebAssembly. La tabla del oscilador usa la `tanh` de C, que con la de Linux coincide en todos sus puntos; con otra biblioteca hay que mirarlo (`mates.test.js`).
- `Taller::valor` a mitad del sonido deja a veces la primera muestra del bloque con el valor de antes: Chromium también (N3e).

## Estado: N5, en el listón

El 30-dic-2026. **El teclado**, `keyboard.h`, con todos sus mensajes, a 48.000 y a 44.100. No tiene entradas, parámetros ni avisos:

- **Idéntico a su worklet muestra a muestra, sin tolerancia**, en once casos y en 50 semillas de 10 s de todo mezclado, con alguien tocando deprisa por encima; y con AddressSanitizer y UBSan, sin avisos.
- **El gasto**, en ns por bloque de 128, mediana y peor bloque: con una nota puesta, 262 · 280 el worklet y 117 · 157 el motor; tocando y girando dos mandos en cada bloque, 800 · 1.093 y 320 · 396.
- **Los tests de hoy**: `keyboard.worklet`, 58 worklets; `keyboardRetenida`, 5; y en las pasadas largas `sequencerMontajeTipico`, 8: lo mismo. No se pueden: 32 de `keyboardRetenida` y los 35 de `keyboardDesviado`, que miran por dentro sin pasar por `process`, y 7 de `keyboard.worklet` (4 por eso, 3 con bloques que no son de 128).
- **Saboteado**: una constante de la pulsación cambiada en una parte de 10.000 se ve a −74 dB, desde la primera nota; un mensaje saltado, en su bloque.
- Las teclas van de la 0 a la 127, enteras. Otra cosa, `entender` la rechaza; el worklet la aceptaría, pero `modules/keyboard.js` no deja pulsar ninguna de fuera.
- `sequencerMontajeTipico` falló una vez de las diez que se ha apuntado, en su propia comprobación de las notas que bailan, y no en la comparación; suelto, ninguna de 112. Causa sin demostrar; se sospecha del ruido de su secuenciador, que no lleva semilla.

**La envolvente**, `envelopeShaper.h`, el mismo día, con sus ocho entradas, sus cinco modos, todos sus mensajes y sus dos avisos, a 48.000 y a 44.100. No tiene parámetros, y las tres se crean igual:

- **Idéntica a su worklet muestra a muestra, sin tolerancia**, con los mismos avisos en su bloque, en 53 casos y en 50 semillas de 10 s de todo mezclado; y con AddressSanitizer y UBSan, sin avisos. Entre los casos: cada modo con teclas, con Delay, disparado con sonido y con el botón; cada mando girando y cada tensión muestra a muestra; un NaN y un infinito por cada toma; dormirse y despertar.
- **El gasto**, en ns por bloque de 128, mediana y peor bloque, con el ordenador ocupado:

| | Worklet en Node | Motor |
|---|---|---|
| Dormida | 478 · 587 | 124 · 166 |
| Abierta y con sonido | 5.077 · 7.583 | 4.570 · 5.285 |
| Free Run al mínimo (113 ciclos por segundo) | 8.447 · 10.283 | 5.469 · 6.055 |
| Además, señal en las ocho tomas | 22.094 · 784.687 | 19.036 · 23.484 |
| Además, girando seis mandos en cada bloque | 21.788 · 34.724 | 20.071 · 25.086 |

  El peor bloque del worklet con las ocho tomas, 784.687, sale así en las siete pasadas; no se ha mirado por qué.

- **Los tests de hoy**: `envelopeShaper.worklet`, 71 worklets; `avisaQuieto`, 1; y en las pasadas largas `suenaIgual`, 252, `batalla`, 87, y `tensionSinSuavizar`, 159: lo mismo. No se pueden los bloques que no son de 128 (20 y 166 de los dos primeros de las largas, y `bloquesLargos`).
- **Saboteada**: el número que pasa de decibelios a ganancia y de voltios a tiempo, cambiado en una parte de 10.000, se ve a −67 dB, desde el bloque 3; un mensaje saltado (el Decay), en la primera caída, y también en los avisos.
- El logaritmo de JavaScript, en `mates.h`, comprobado como los demás.
- `deGolpe` vale aquí dos cosas, sí y `momento`, y un sí o no no las distingue: `entender` lo lleva en el segundo número del mensaje.

## El lector de órdenes

El 30-dic-2026 (N3d). `lector.h` lee una línea cada vez, en el hilo del taller, y hace lo que diga; quien lo usa manda la tanda con `Lector::enviar` cuando `linea` da `TANDA`. Las tandas de un mismo bloque, de una vez: así las toca la prueba, `tests/motor/lector.prueba.cpp`.

- **Una orden que no se entiende o no puede ser no hace nada**, y `fallo` dice su línea, por qué y cuál es. Las demás siguen.
- **De un módulo que falta nace uno callado**, con sus entradas y salidas. `faltas` dice cuántos han nacido y cuántos han llegado alguna vez, por los cables, a la salida. Lo que se manda a sus parámetros y sus mensajes se cuenta en `calladas`.

| | `organo` | `dos-voces` |
|---|---|---|
| Órdenes | 1.410 | 1.219 |
| Hechas | 1.410 | 1.219 |
| Entendidas, para un módulo que falta | 0 | 0 |
| Rechazadas | 0 | 0 |
| Faltan y llegan a la salida | ninguno: del `sequencer` ya hay reloj y transporte (N12a) | ninguno |
| Faltan y no llegan | ninguno: `scope-capture`, hecho en N14 | ninguno |

- Los `AnalyserNode` (4 en cada una) dejan pasar lo que les llega y no miden: eso es N14b. Salen también en `faltas`.
- **Mil grabaciones estropeadas** (500 de cada una, con hasta 60 octetos cambiados, y una de cada tres además cortada), con AddressSanitizer y UBSan: ni un aviso, y 74.700 órdenes rechazadas. Las esperas se acortan a dos bloques. En `npm test`, veinte, vigilando que al sonar no se pida memoria.
- **Saboteado**: un valor torcido en una parte de 10.000 se ve.
- Arreglado de paso, en `ficha.h`: un módulo que no podía montarse se quedaba en el grafo a medio hacer, y se calculaba.
- Lo que no puede notar: un número cortado que sigue siendo un número, si es lo último que llega. Por la tubería (N7), una línea no está hasta que llega su salto.
- No están, y se rechazan: un filtro que no sea paso alto o paso banda (sin tipo, de serie, es un paso bajo), cambiarlo de tipo sonando, parar una constante más adelante, `clamped-max` y el sobremuestreo. Tirar un nodo (`x id`) aún no es del formato.
- La semilla de cada módulo se saca como en `apunta/azar.js`, de su nombre y de cuántos de ese nombre han nacido antes; las cuentas son las mismas al leerlas, y con el ruido, comprobado sonando (abajo). Con `Lector::azar` distinto de 0, otros dados: es lo que ha de poner la aplicación.
- **Contra Chromium** (N3d2, 30-dic-2026, a 48.000), lo que da `apunta/repetir.mjs`: **idéntico, muestra a muestra**, en las dos grabaciones que no llegan a sonar por ningún módulo que falte. Chromium, consigo mismo en dos pasadas, también idéntico en las dos.
  - `dos-voces`, entera (14 s): dos osciladores, dos teclados, dos envolventes y dos canales.
  - `ruidos` (4,5 s, 8 KB; `tests/motor/lector.ruidos.txt.gz`): lo mismo con los dos ruidos, cuatro notas, seis mandos girando y un pin quitado y puesto. La graba `tests/motor/lector.grabar.mjs` con `apunta/grabar.mjs`.
  - En `npm test`, por la huella del sonido de Chromium. Si deja de casar no dice cuánto: para eso, `repetir.mjs` y `comparar`.
  - **Saboteado**: la semilla de los módulos cambiada en un bit, −5 dB desde que suena el ruido; los `setValueAtTime` torcidos en una parte de 10.000, −5 dB.
- **`organo`, entero** (16 s; N3f, 30-dic-2026), el sonido de la parada. Chromium no se repite, y aquí queda a lo mismo que él de sí mismo:

| | Chromium, dos pasadas entre sí | El motor, con cada una |
|---|---|---|
| 48.000 | −130,0 dB | −130,0 y −130,0 |
| 44.100 | −130,1 dB | −130,1 y −130,1 |

  - A 44.100 es la misma grabación con otra cabecera: las citas, que van en segundos, caen en otro bloque, igual en los dos.
  - **La causa, probable y sin demostrar**: el orden en que se suman los cables de una toma. Con cien órdenes al azar (`lector <grabación> <sale.f32> <baraja>`), a 48.000, ninguno pasa de −130,0 dB; el que más se acerca queda a −136,1 de una de las pasadas, y ninguno sale idéntico.
  - **Saboteado**: sin una de las notas, +1 dB; con esa nota un bloque más tarde, +3,9.
  - El test guarda la huella nuestra, no la de Chromium: si cambia, hay que volver a medir.
- **Falta** todo esto en WebAssembly, y las otras dos grabaciones a 44.100. El secuenciador no está y aquí no se nota porque llega dormido.

## Estado: N6, en el listón

El 30-dic-2026. **El canal de salida**, `outputChannel.h`, con sus cuatro mandos, sus dos entradas, sus mensajes y sus dos avisos (el medidor y «quieto»), a 48.000 y a 44.100. Los ocho canales se crean con las mismas opciones; lo que cambia es dónde están los mandos, y en las semillas nacen en cualquier sitio:

- **Idéntico a su worklet muestra a muestra, sin tolerancia, y con los mismos avisos en su bloque y en su orden**, en 18 casos y en 50 semillas de 10 s de todo mezclado, con silencios que dejan vaciarse los condensadores y otros que no; y con AddressSanitizer y UBSan, sin avisos. También con NaN e infinitos en las dos entradas.
- **El gasto**, en ns por bloque de 128, mediana y peor bloque (al motor se le cuenta además el grafo de la prueba), con el ordenador ocupado:

| | Worklet en Node | Motor |
|---|---|---|
| Dormido | 444 · 474 | 182 · 256 |
| Quieto, sonando | 2.997 · 3.351 | 2.927 · 3.186 |
| Quieto, con medidor | 3.618 · 12.905 | 3.510 · 3.927 |
| Girando los cuatro mandos, con medidor | 11.159 · 25.459 | 9.124 · 9.886 |
| Además, control de audio y topando | 11.809 · 30.126 | 10.661 · 11.253 |

- **Quieto van empatados**: la mediana cae a un lado o al otro según la pasada. Guardar los topes y el filtro en variables locales no lo mejora.
- **Los tests de hoy**: `outputChannel.worklet`, 52 canales, y `avisaQuieto`, 1: lo mismo. De ellos se compara el sonido, no los avisos. No se han pasado `batalla` ni `bloquesLargos` (este, con bloques de más de 128, no se puede).
- Catorce de esos 52 se separaban en la última cifra: el test le da al worklet los mandos en doble (`[0.4]`), y un `AudioParam` solo da simples. Con el mismo valor en simple, idénticos; `modulo.testsDeHoy.mjs` ya se lo pasa así.
- **Saboteado**: la ganancia de la salida cambiada en una parte de 10.000 se ve a −86 dB, desde la muestra 3; quitar `enableMeter` o una pregunta, en los avisos.
- Sin comprobar: en WebAssembly.

**La reverberación de muelle**, `springReverb.h`, el mismo día, con sus dos mandos, señal en ellos y sus dos mensajes, a 48.000 y a 44.100. No avisa de nada, y en el Synthi hay una:

- **Idéntica a su worklet muestra a muestra, sin tolerancia**, en 16 casos y en 50 semillas de 10 s de todo mezclado; y con AddressSanitizer y UBSan, sin avisos. Entre los casos: la mezcla y el nivel muestra a muestra, los topes, la cola al soltar, NaN e infinitos por la matriz, y dormir y despertar con cola y sin ella.
- **El gasto**, en ns por bloque de 128, mediana y peor bloque (al motor se le cuenta además el grafo de la prueba), con el ordenador ocupado:

| | Worklet en Node | Motor |
|---|---|---|
| Dormida | 231 · 254 | 92 · 124 |
| Despierta, sin nada | 42.171 · 46.103 | 37.579 · 39.463 |
| Quieta, sonando | 48.893 · 53.053 | 42.024 · 47.235 |
| Girando los dos mandos | 49.741 · 54.304 | 42.223 · 47.134 |
| Además, señal en ellos y topando | 56.022 · 61.937 | 47.342 · 54.087 |

- Es, con mucho, el módulo más caro de los portados, y casi todo son los 400 pasa-todos de los muelles. Los cuatro viajes no dependen unos de otros dentro de una muestra, así que se podrían calcular a la vez sin cambiar una cifra; sin hacer.
- **Los tests de hoy**: `springReverb.worklet`, 15 worklets, lo mismo; del que queda, hasta que el test le corta la cola por dentro; y en las pasadas largas `batalla`, 87. No se pueden los bloques que no son de 128 (166 de `batalla`).
- **Saboteada**: lo que pierde el muelle, cambiado en una parte de 10.000, se ve a −75 dB, desde el primer viaje; la corriente de los muelles, a −82; un «duérmete» saltado, en su bloque; un «despierta», en cuanto vuelve a sonar.
- La tangente hiperbólica y la tangente de JavaScript, en `mates.h`, comprobadas como las demás.
- Sin comprobar: en WebAssembly.

## Estado: N9, los filtros

El 31-dic-2026. **El paso bajo y el paso alto**, `synthiFilter.h`, con sus tres mandos, señal en ellos y sus dos mensajes, a 48.000 y a 44.100. Los cuatro de cada tipo se crean iguales. No avisan de nada:

- **Idénticos a su worklet muestra a muestra, sin tolerancia**, los dos, en 19 casos y en 50 semillas de 10 s de todo mezclado; y con AddressSanitizer y UBSan, sin avisos. Entre los casos: oscilando solos desde el ruido, con el corte barrido muestra a muestra, la respuesta al tope con el corte arriba y abajo del todo, los topes, NaN e infinitos por la matriz, y dormir y despertar resonando.
- **El gasto**, en ns por bloque de 128, mediana y peor bloque (al motor se le cuenta además el grafo de la prueba):

| | Paso bajo, worklet | Paso bajo, motor | Paso alto, worklet | Paso alto, motor |
|---|---|---|---|---|
| Dormido | 124 · 136 | 86 · 135 | 127 · 139 | 86 · 131 |
| Despierto, sin nada ni resonancia | 17.161 · 18.072 | 9.137 · 9.218 | 19.580 · 20.757 | 8.783 · 8.873 |
| Quieto, sonando | 38.030 · 40.532 | 32.044 · 33.030 | 40.585 · 42.312 | 30.516 · 30.696 |
| Oscilando | 37.015 · 38.879 | 32.196 · 33.385 | 57.538 · 58.875 | 42.997 · 44.664 |
| Girando los tres mandos | 37.395 · 70.615 | 30.725 · 63.597 | 41.310 · 84.340 | 30.078 · 65.348 |
| Además, señal en ellos y topando | 44.343 · 68.555 | 39.450 · 60.696 | 47.166 · 74.759 | 35.537 · 59.605 |

- **Los tests de hoy**: `synthiFilter.worklet`, 22 worklets, y en las pasadas largas `dormirYDespertar`, 1, y `batalla`, 174: lo mismo. No se pueden los bloques que no son de 128 (332 de `batalla`) ni `synthiFilterAliasing`, que pone su propio azar. El adaptador, `modulo.testsDeHoy.mjs`, da ahora los mismos dados también a lo que se tira al sonar: el filtro tira uno en cada muestra.
- **Saboteados**: el corte cambiado en una parte de 10.000 se ve a +3 dB (oscilando, la fase se va); lo que vuelve por la resonancia, a −41; un «duérmete» o un «despierta» saltados, en su bloque.
- La tangente hiperbólica de tabla es la misma cuenta en el filtro y en el oscilador, y ahora es una, en `mates.h`, llena con la nuestra y no con la de C. El oscilador sigue dando lo mismo.
- De los 14 sonidos de ejemplo, `viento` y `batalla` solo esperaban a estos filtros: ya suenan enteros, abajo.
- Sin comprobar: en WebAssembly, y dentro de un sonido entero contra Chromium.

### El banco de octavas

No es un módulo: son nodos del navegador (`GainNode`, `WaveShaperNode` y ocho `BiquadFilterNode` de paso banda), que el grafo ya tenía. Se ha probado que hace lo que dice el plano D100-22 C1 (1-ene-2027), con las órdenes de la clase de la web y el sonido del motor: `tests/motor/octavas.test.js`.

| | El plano | El motor, a 48.000 | A 44.100 |
|---|---|---|---|
| Centros (59, 116, 241, 433, 955, 1969, 4332 y 7924 Hz) | | a menos del 0,2 % (el que más, 241, que sale en 240,6) | igual |
| Ganancia en el centro | ×4,17, invertida | ×4,167, −0,007 dB, las ocho | igual |
| Q | 2,04 | hasta 1969, a menos del 0,2 %; 4332, +0,7 %; 7924, +2,2 % | +0,8 % y +2,6 % |
| Todo a tope | de 8,3 dB entre bandas a 14,5 a 240 Hz | de 8,35 (650 Hz) a 14,48 (239 Hz) | igual |
| El mando | logarítmico, 100^(d/10) | a menos de 0,001 dB; a 0, cero | sin mirar |

- La de 7924 se estrecha porque el filtro digital encoge las frecuencias al acercarse a la mitad de la tasa; la web ya lo corrige, y eso es lo que queda. En esa banda, unos 85 Hz de 3884.
- Cada octava, sola, se mueve, se queda sin pin, duerme y despierta, y en ninguna muestra salta más que la propia señal, lo que avanza la rampa y, al quitar el pin, lo que el filtro deja pasar del corte en seco de su entrada (poco en las graves, hasta un quinto del nivel en la de 7924). A tope, con una cuadrada y con ruido pasado de tope y los mandos al azar, nunca pasa de 10 V y al callar calla.
- **Despierta de golpe, a propósito** (`utils/deGolpe.js`): con los pines puestos y sonando, despertarlo saltaría hasta el nivel de la señal. En la aplicación no pasa, porque solo duerme sin ningún pin; quien llame a `setDormant` por otro camino, que lo sepa.
- Una cita que llega con su hora ya pasada puede empezar una muestra tarde, por redondeo (la cuenta es la de Chromium). En un mando no se nota; en una señal hecha de citas, chasca: se dan con un bloque de antelación.
- De la web, de aviso: un sonido con notas por los dos filtros y el banco, a −140 dB de Chromium. En `tests/motor/lector.test.js` salta a −60.
- Saboteado: un centro un 1 % movido, el Q un 5 %, las rampas 50 veces más cortas y despertar suavizado; los cuatro avisan.
- Sin comprobar: lo que gasta frente a la web, y en WebAssembly.

## Estado: N10, el modulador de anillo

El 1-ene-2027. `ringModulator.h`, contra el plano D100-05 C1 y el Handbook; los tres se crean iguales. `tests/motor/ringModulator.test.js`, escrito antes que el módulo:

| | El plano | El motor, a 48.000 | A 44.100 |
|---|---|---|---|
| Dos senos de 4 V: la suma y la resta | 3,0935 V cada una (A · B / 10, el divisor de la entrada y ×4,3) | 3,0952 y 3,0951 V, +0,005 dB | 3,0954 y 3,0953 V, +0,006 |
| Lo que se cuela con 8 V en una sola entrada | 5 mV | 5,002 mV | igual |
| Una tensión fija de 4 V en la otra entrada | no pasa | solo lo que se cuela, 2,5 mV de 4 V | igual |
| Acoplo de la entrada, a 2,9 Hz | −3,03 dB | −3,03, y 6 dB por octava por debajo | igual |
| Acoplo de la salida, a 4,1 Hz | −3,04 dB | −3,04 | igual |
| Tope de la entrada y de la salida | ±10 y 10,5 V | a 0,01 dB, y 10,50 V | igual |
| El mando (logarítmico; la base 100 es decisión nuestra) | entre el multiplicador y el ×4,3 | ahí, y de 0,5 a 10 a menos de 0,01 dB; a 0, callado | igual |
| 9.000 y 17.000 Hz: la suma, que no cabe | — | vuelve a 22.000 Hz, 54 dB por debajo de la resta | a 18.100, 76 por debajo |
| Lo peor que vuelve de dos notas de hasta 20.000 Hz, de lo que se oye | — (decisión nuestra: 60 dB) | 74 dB por debajo | 63 |

- **Las cuentas son las del worklet**, que ya daba las cifras: en 50 semillas de 10 s, ni una muestra distinta. **Se aparta en una cosa**: un NaN que llegue de otro módulo se toma por silencio; allí salía por la salida hasta acabar el bloque.
- Ni NaN, ni infinitos, ni pasa del tope, ni se queda mudo: a tope, a cero, con las entradas y el mando rotos, y con todo al azar. Mover el mando, quitar, poner y cambiar lo que entra, dormir y despertar no saltan más que la señal. Con AddressSanitizer y UBSan, sin avisos.
- **No llega a los 60 dB con notas de más de 20.000 Hz, a 44.100**: 21.000 y 20.000 dan una de 3.100 Hz a −27 dB, porque la media banda no separa 21.000 de su espejo, 23.100. El test lo deja fijado. Con ocho pasa-todos en vez de seis bajaría a unos −85 (calculado, sin probar), por cerca de un tercio más de gasto.
- **El tope de la entrada recorta en seco**, como en la web: pasado de 10 V deja notas ajenas (un seno de 5.000 Hz y 16 V, a −31 dB). El de la salida las redondea (`Tope`), y serviría también aquí. Sin decidir.
- **El gasto**, en ns por bloque de 128, mediana y peor bloque. En los tres últimos, unos 2.000 de los del motor son del banco de pruebas, que repite las señales:

| | Worklet en Node | Motor |
|---|---|---|
| Dormido | 172 · 186 | 70 · 88 |
| Despierto, sin nada | 8.076 · 8.184 | 3.618 · 3.674 |
| Quieto, sonando | 9.135 · 9.318 | 6.195 · 6.263 |
| Girando el mando | 9.146 · 9.351 | 6.165 · 6.256 |
| Además, señal en él y topando | 10.405 · 11.084 | 8.122 · 8.419 |

- Saboteado de nueve maneras: la escala un 2 %, sin acoplo, el acoplo un 10 % más rápido, sin lo que se cuela, el mando detrás del tope, sin quitar los NaN, sin el paso a 2x, la entrada hasta 11 V y dormir sin vaciar. Las nueve avisan; la última no lo hacía, y se añadió su caso.
- Sin comprobar: en WebAssembly, y dentro de un sonido entero.

## Estado: N10, el limitador de pendiente

El 1-ene-2027. `slewLimiter.h`, contra los planos D100-06 C1 y W; los tres se crean iguales. `tests/motor/slewLimiter.test.js`, escrito antes que el módulo. A 48.000 y a 44.100 da lo mismo:

| | El plano | El motor |
|---|---|---|
| Con el mando a 0, sube y baja | 95 V/s es la corriente entera; el 3080 da el 96,5 % al subir y el 97,8 al bajar: 91,7 y 92,9 | 91,65 y 93,03 V/s, en línea recta (a menos de 2 µV) |
| Por el camino, a 5 y a 9 | 43,4 y 44,0 V/s a 5; 4,83 y 4,89 a 9 | 43,42 y 44,07; 4,82 y 4,90 |
| Por encima de 9,5 | congelada | no se mueve, ni en 10 s con ruido en la entrada |
| La tensión de control | positiva frena hasta parar; negativa acelera hasta 182,5 V/s de corriente, 176 al subir | a menos del 0,5 %, en quince combinaciones con el mando |
| Al llegar | ganancia 1, sin invertir | exacta, sin pasarse ni temblar; topa en ±10,5 V |
| Los 330p de la entrada y del control | −3 dB a 4.823 Hz | a menos de 0,06 dB |
| Un seno que no le cabe | triángulo de la pendiente justa | a 0,011 dB, de 50 a 1.000 Hz |

- **Bajar es un 1,5 % más rápido que subir**, no un 1,4: las notas redondean (0,965 y 0,979).
- **Se aparta de la web en cuatro cosas:**
  - **La rampa da la vuelta dentro de la muestra**, donde se cruza con la entrada; en la web, en una muestra entera. Con notas agudas, allí el triángulo se corre de su sitio según caiga la frecuencia: un seno de 4 V y 1.000 Hz a 48.000 deja −240 mV de continua y uno de 3.000, −518, donde el circuito (el mismo worklet a 32 veces la frecuencia) da −41 y −35. El motor, −46 y −40. Con el ruido y las cuadradas también se nota.
  - **Dormido, el condensador se sigue descargando** con la pendiente de su mando, o se queda si está congelado. La web guarda la carga y la suelta al despertar.
  - **Una muestra rota se toma por silencio**; allí vaciaba el condensador.
  - **Nace con el control en su sitio**; allí tardaba unas muestras en llegar, y una entrada ya puesta se movía hasta 3 mV aun congelado.
- De la web, de aviso: con entradas lentas, y el mando y el control como sean, a −65 dB en la peor de 50 semillas de 10 s. Con rápidas pasa de −60 (hasta −3 con un seno de 1.000 Hz), todo por la vuelta. Quitando la vuelta y el arranque, a −347 o menos en todo lo probado.
- Ni NaN, ni infinitos, ni pasa del tope, ni se queda mudo: a tope, a cero, con las entradas rotas y con todo al azar. Nunca hay entre dos muestras más que la pendiente: ni al girar el mando, ni al cambiar de entrada, ni al despertar. Solo despertando congelada, o a medio descargar, aparece de golpe en la tensión que guarda; en la web lo tapa el fundido de su ganancia de salida. Con AddressSanitizer y UBSan, sin avisos.
- **El gasto**, en ns por bloque de 128, mediana. Al motor se le quita lo que tarda el banco de pruebas en repetir las señales, medido con el módulo dormido:

| | Worklet en Node | Motor | Con el banco |
|---|---|---|---|
| Dormido | 127 | 70 | 70 |
| Despierto, sin nada | 3.096 | 1.246 | 1.318 |
| En triángulo | 2.934 | 1.488 | 2.547 |
| Girando el mando | 2.736 | 1.510 | 2.586 |
| Además, señal en el control | 2.660 | 1.502 | 3.915 |

- Saboteado de diez maneras: la pendiente un 1 %, bajar igual que subir, exponencial, sin congelarse, la vuelta en la muestra siguiente, invertida, el control sin su condensador, el mando de golpe, guardar la carga al dormir y dejar pasar los NaN. Las diez avisan.
- Lo que el plano no cierra y solo dirá la máquina, en `module_research/slew_limiters/NOTAS.md`: si con el mando a 10 se congela o sigue muy despacio, como dice el Handbook, y si el control negativo acelera.
- Sin comprobar: en WebAssembly, y dentro de un sonido entero.

## Estado: N10, el eco

El 1-ene-2027. `echoADL.h`, contra los planos (`module_research/echo/NOTAS.md`). `tests/motor/echoADL.test.js`, escrito antes que el módulo; cinco comprobaciones se retocaron después, porque estaban mal planteadas, sin ensanchar un margen para que pasara:

| | El plano | El motor, a 48.000 / 44.100 |
|---|---|---|
| El retardo | de 28 a 571 ms, en 23 puntos de mando y tensión | a 94 / 95 µs como mucho |
| Los filtros, ida y vuelta | | a 0,09 / 0,14 dB hasta 7.000 Hz; −0,33 / −0,45 a 10.000 |
| La señal directa, hasta 15.000 Hz | | a 0,11 / 0,16 dB |
| Dónde se sostiene sola | 9,40 del mando | 9,41; 60 s sin dispararse, topada en 10,5 V |
| El Mix a 10 | −4,3 dB, del revés; una tensión positiva lo cierra | a menos de 0,15 dB |

- **Decisiones nuestras**, porque el plano no las da: el recorte de la línea a 2,5 V (a menos de 0,25 dB de su fórmula) y que ninguna nota ajena de la línea pase de −60 dB (la peor, −65,6).
- **Se aparta de la web a propósito:** los filtros, ajustados al plano (la web cae de más: unos 3 dB a 7.000 Hz y 9 a 10.000); la línea lee y suelta entre muestra y muestra con más tino; duerme y despierta con un fundido de un bloque; IC1 también topa; y una muestra rota se toma por silencio. Muestra a muestra, pues, no se parecen; deshechos esos cambios, a −277 dB. De aviso, el test compara niveles cada 50 ms con notas graves: de −27 a −76 dB en 50 semillas.
- En 50 semillas, con AddressSanitizer y UBSan, sin avisos. Seis sabotajes, y los seis avisan.
- **El gasto**, en ns por bloque de 128, mediana: quieto, 16.649 frente a 57.598 del worklet; con los mandos girando, 30.217 frente a 68.140.
- Sin comprobar: en WebAssembly, y dentro de un sonido entero.

## Estado: N11, el seguidor de envolvente

El 1-ene-2027. `envelopeFollower.h`, contra los planos D100-14 C1 y W; los dos se crean iguales. `tests/motor/envelopeFollower.test.js`, escrito antes que el módulo. A 48.000 y a 44.100 da lo mismo:

| | El plano | El motor |
|---|---|---|
| Lo que da, con el mando a 10 | 1,2 mV → 1,6 V; 1 V → 9,9 V; tope en 10,5 V | 1,64 y 9,94 V; cada nivel, a menos de 0,02 V de la fórmula; topa en 10,5 |
| Por cada 6 dB | unos 0,9 V | de 0,92 a 0,88 V, de 1 V a 16 mV. Más abajo el diodo se tuerce, también en el plano: 0,74 entre 4 y 2 mV |
| De 50 a 15.000 Hz, con 1 V | lo mismo | a 0,014 / 0,019 V como mucho, y sin bailar |
| Ruido blanco de 0,2 V eficaces | 7,89 V | 7,87 |
| El mando | 2·mando/10 − 1; a 5, nada | a menos de 0,02 V en nueve posiciones |
| Los dos polos, 33 y 41 Hz | sube al 50 % en 7,29 ms y al 90 % en 16,96 | 7,38 y 17,06; al bajar, 7,50 y 17,77, que aún se descarga C1 |
| El rizado de una nota de 40 Hz y 0,1 V | 80 Hz por los dos polos; 40 Hz, solo por el de 33 | 0,224 y 0,217 V, a menos del 3 % |
| El acoplo | −3 dB a 1,45 Hz | a menos de 0,03 V, ahí y a 0,145 Hz; 5 V fijos no dan nada |

- **Pesa más el semiciclo negativo, un 7,5 %, y no el positivo.** La corriente que entra va por D1 al nodo superior, que gana 28,2; la que sale, por D4 al inferior, que gana 30,3. La frase de `module_research/envelope_followers/NOTAS.md`, y la del worklet, lo dicen al revés que sus propias cifras. La web hace lo de las cifras, y el motor también. **Por confirmar en el plano que los diodos miran hacia donde dicen las notas.**
- **Se aparta de la web en tres cosas:**
  - **El rectificador da su media entre muestra y muestra, a 2x.** La web solo mira el logaritmo en cada muestra, y según dónde caigan, una nota de 1 V que debería dar 9,94 V quietos se mueve: a 48.000, de 8,96 a 10,24 V con 8.001 Hz y de 8,21 a 10,40 con 12.001. El motor, de 9,92 a 9,94.
  - **Al dormirse se descarga, sin corte**, en una décima de segundo, y C1 sigue lo que haya fijo en la entrada. La web corta, y al despertar suelta lo que guardaba.
  - **Una muestra rota se toma por silencio**; allí lo vaciaba todo. Y lo que pase de 120 V en la entrada se toma por roto: decisión nuestra.
- De la web, de aviso: de −31 a −37 dB, todo por el rectificador. Mirándolo aquí también solo en las muestras, a −97.
- Ni NaN, ni infinitos, ni pasa del tope, ni se queda mudo, en 50 semillas de 10 s con AddressSanitizer y UBSan. Ni el mando, ni cambiar de entrada, ni dormir y despertar dan un salto mayor que lo que dejan los dos polos.
- **El gasto**, en ns por bloque de 128, mediana. Lo del motor lleva dentro unos 1.060 del banco de pruebas, que repite la señal, menos donde no hay nada enchufado:

| | Worklet en Node | Motor |
|---|---|---|
| Dormido, sin nada / con señal | 239 / 131 | 107 / 1.265 |
| Despierto, sin nada | 3.719 | 105 |
| Un seno de 1.000 Hz | 6.929 | 5.805 |
| Ruido | 7.770 | 6.300 |
| Girando el mando | 6.742 | 5.689 |

- Saboteado de siete maneras: R11, C4 y C1 cambiados, los dos semiciclos iguales, el mando de golpe, C1 quieto al dormir y dejar pasar los NaN. Las siete avisan; la de C1 no lo hacía, y se arregló la prueba.
- Sin modelar, como en la web: la T de R2, R3 y C2, y lo que hace A2 por dentro mientras está topada.
- Sin comprobar: en WebAssembly, y dentro de un sonido entero.

## Estado: N11, el conversor de altura en tensión

El 1-ene-2027. `pitchToVoltageConverter.h`, contra los planos D100-25 C1 y W1. `tests/motor/pitchToVoltageConverter.test.js`, escrito antes que el módulo; con `WEB=1`, la misma vara para el worklet de hoy. A 48.000 y a 44.100 da lo mismo, menos donde se dice:

| | El plano o la nota | El motor | La web |
|---|---|---|---|
| 0 V en 320 Hz y 1 V por octava, de 150 a 8.000 Hz, con seno, sierra y cuadrada | menos de un cent | 0,10 cents como mucho; a 44.100, 0,16 | hasta 15; a 44.100, hasta 24 |
| A 100 y a 150 Hz tiembla | ±11 y ±2 cents | ±11,2 / 11,3 y ±1,8 | igual |
| La fundamental, al 40 % de la energía, de 100 a 8.000 Hz | la sigue | a menos de 0,2 cents | a 44.100 se va en 8.000 Hz, 7 semitonos |
| Un salto de 320 a 640 Hz | la mitad en 38 ms, casi todo en 54 | 37,6 y 54,4 | igual |
| Un vibrato de ±60 cents a 6 Hz | entero | ±58,4; los cinco polos de la salida dejan 57,8 | igual |
| La nota que se apaga | se guarda exacta | 1,0000 V | igual |
| Cortada en seco, desde 1 V | baja unas décimas; 0,3 V | 0,32, con 2 V y al acabar un ciclo; en otro punto, de 0,13 a 0,33 | 0,30; de 0,13 a 0,30 |
| Lo más flojo que oye | unos 20 mV | entre 17 y 24 | igual |
| Pitch Spread | de 0 a 1 | a menos de un cent en siete posiciones; no invierte ni pasa de 1 | igual |

- **Los 38 y 54 ms son el caso más lento**: según en qué punto del ciclo pille el salto, la mitad llega de 29 a 38 ms. Bajando una octava, en 18.
- **Se aparta de la web en tres cosas:**
  - **El logaritmo da su media entre paso y paso del filtro, y la señal va por su curva entre muestra y muestra.** La web solo lo mira en cuatro puntos en línea recta, y el golpe al cruzar el cero cae antes o después: por eso se le van los agudos.
  - **Dormido retiene su tensión**, sin corte, y C1 sigue lo que haya fijo en la entrada. La web corta a 0 V. Si al despertar ya no hay señal, la nota guardada no se mueve.
  - **Una muestra rota se toma por silencio**, y lo que pase de 120 V también se toma por roto: decisión nuestra, como en el seguidor.
- De la web, de aviso: con un seno, de −40 a −48 dB hasta 1.280 Hz y de −20 a −27 a 5.120, todo por lo primero; deshaciéndolo, menos de −100. Con las semillas, de −10 a −28: llevan ruido, y ahí un disparo de más o de menos cambia la nota. La web se aparta de sí misma de −8 a −47 dB con solo sumarle a la entrada una pizca a −120.
- Ni NaN, ni infinitos, ni se pasa de la rampa, ni se queda sordo, en 50 semillas de 10 s con AddressSanitizer y UBSan. Ni el mando, ni cambiar de entrada, ni dormir y despertar dan un salto mayor que lo que dejan los cinco polos.
- **El gasto**, en ns por bloque de 128, mediana. Lo del motor lleva dentro unos 1.060 del banco de pruebas cuando hay algo enchufado:

| | Worklet en Node | Motor |
|---|---|---|
| Una sierra de 640 Hz | 43.798 | 31.141 |
| Despierto, sin nada | 674 | 203 |
| Dormido, con señal | 144 | 1.271; quitando el banco, 183 |

- Saboteado de once maneras: el logaritmo solo en los pasos, callar al dormir, C1 o A3 sin atender al dormir, dejar pasar los NaN o los infinitos, un polo menos, C18 quieto, el umbral al doble, no retener y un 1 por mil de más por octava. Las once avisan; la de A3 no lo hacía, y se añadió su prueba.
- Como en la web: una nota muy fuerte (un seno de 8 V; con 4, no) cortada en seco en lo alto del ciclo puede subir, y no bajar, hasta una octava larga, por lo que queda en C1. No consta si la máquina lo hace.
- Sin comprobar: en WebAssembly, y dentro de un sonido entero.

## Estado: N11, el generador de tensión aleatoria

El 1-ene-2027. `randomCV.h`, contra los planos D100-21 C1 y W1 y el Handbook. `tests/motor/randomCV.test.js`, escrito antes que el módulo. Las cifras, en la fila N11 de `MOTOR-NATIVO.md`. Lo que no es como en el worklet:

- **El pulso de Key, entre muestras.** El disparo cae entre dos muestras, y la primera y la última guardan solo su trozo. Así dura 0,36 ms siempre, con la misma área (a menos del 0,3 %); allí son 17 muestras a 48.000 (0,354 ms) y 16 a 44.100 (0,363), y se queda en 9,2 V. Por eso, en los bordes del pulso, los dos no se parecen muestra a muestra.
- **Dormido no corta a 0.** Voltage 1 y 2 se quedan donde estaban; Key, en su descanso, aunque lo pille a medio pulso (allí suelta el resto al despertar). El reloj se para, como allí, y sigue por donde iba.
- **Los 5 µF, con su exponencial exacta** y no con la aproximación de una muestra: es lo que queda a −62 dB de la web.
- **La semilla**, en la opción `azar`, distinta en cada módulo: sin ella, todos darían lo mismo.

**Dormido, los 1.647 ns por bloque son del banco**: 1.545 con un módulo vacío en su sitio (repetir la señal y calcular los parámetros, que al worklet no se le cuentan), y 102 del módulo, frente a 73 del worklet. `gasto` da ahora las tres cifras.

Para juzgar el azar, el test usa semillas fijas y márgenes escritos (Kolmogórov-Smirnov y correlación, uno de cada mil); de Variance, saca de cada espera el sorteo que la produjo. Saboteado de ocho maneras, avisa en siete; la otra, dejar pasar un NaN, no cambiaba nada, porque ya lo para el parámetro, y el filtro se ha quitado. Con `SEMILLAS=50 ASAN=1`, limpio.

## Estado: «viento» y «batalla», enteros

Hecho el 1-ene-2027. 18 s de cada uno, grabados en la web tocando, girando y cambiando pines, y tocados por el motor: `tests/motor/sonidos.test.js`, que les pasa el plan de pruebas.

- **`batalla`**, a −128,6 dB de la web. **`viento`**, a −41,2; pero la web tampoco se repite a sí misma (−33,8 entre dos pasadas: el orden en que suma los cables), así que ahí compararse es un aviso y no un aprobado. Segundo a segundo, a 0,2 dB.
- **Con 50 tiradas de dados** y con un mono que lo toca todo de los 3 a los 12 s: ni muestras rotas, ni mudo, ni disparado, y al dejarlo como estaba vuelve a su nivel, a 0,8 dB (`viento`) y 2,7 (`batalla`). Con 10 y mirando la memoria, limpio.
- **Chasquidos**: en `viento`, ninguno fuera de las órdenes. `batalla` tiene 19 por canal, los golpes de una envolvente con el ataque a cero, y son los de la web; el motor no añade ninguno. Con otros dados, en `batalla` no se miran. Metido uno de 0,1, avisa.
- **El gasto entero** (`motor/apunta/gasto.mjs`), en µs de procesador por bloque, mediana de cinco; el de la web, el hilo del sonido de Chromium, fuera de línea:

| | motor | web | veces |
|---|---|---|---|
| `viento` | 102,9 | 276,0 | 0,37 |
| `batalla` | 94,0 | 281,5 | 0,33 |
| `organo` | 69,5 | 313,6 | 0,22 |
| `dos-voces` | 26,3 | 174,1 | 0,15 |

- Sin comprobar: en WebAssembly, en un móvil y de oído.

## Estado: N12, el secuenciador: el reloj, el transporte y las salidas

Hecho el 1-ene-2027, en dos partes: `sequencer.h` y `tests/motor/sequencer.test.js`, contra `module_research/sequencer/`, a 48.000 y a 44.100.

- **Lo que hay**: el reloj interno y el de fuera, los botones y las entradas del transporte, el contador de 1.024 pasos con su «ofof» en los dos extremos, y las doce salidas: Clock Rate, las seis pistas (de 0 a 7 V, 256 escalones), las cuatro teclas (de −5 a +5 V) y el reloj. Y Test O/P, los dos Reset, los mandos y la memoria de un patch ya grabado, entera o a trozos.
- Grabar, los avisos a la ventana y la sala, que aquí aún no estaban, abajo (N13). La marca `/*sonda*/` de `pintar()` la usa la prueba para ver el contador; no quitarla.
- **Contra la web**, 50 semillas con la memoria al azar: los pasos, el reloj y las doce salidas, idénticos, menos lo que tarda en llegar un mando (15 ms; en la web salta). Mientras llega se aparta hasta −1,2 dB del pico; quitado eso, ni una muestra distinta.
- **Decisión nuestra, porque no consta**: el tope del reloj (50 Hz; el de verdad, de 25 a 45 según el integrado), la ley de su mando, los 0,5 V de vuelta, los 0,5 ms de rebote y los 15 ms de los mandos; que el nivel sea recto y a 9 dé lo grabado justo (el Handbook solo dice «alrededor de 9»); que las teclas nazcan a 0 V; que al encender todo esté a 0 V hasta el primer paso; que con «ofof» se quede lo último; y que Test O/P pase por los mandos.
- **El gasto**, en ns por bloque, sin el del banco: suelto, 270 frente a 957 de la web; las diez salidas sonando a 50 Hz, 671 frente a 1.285; y con sus diez mandos girando sin parar, 1.196 frente a 1.379; con las cinco entradas, 674 frente a 2.131; dormido, 272 frente a 496.
- Saboteado de dieciocho maneras (cinco en la primera parte), de un escalón mal medido a la hora de arranque sin tope: avisa en todas. Con ASAN y 50 semillas, limpio.

### «secuencia», entero

El primer sonido con secuenciador: 18 s en la web girando el reloj, los niveles y las teclas, parando, hacia atrás, sin su vuelta al principio, con el reloj cortado, con Test O/P y a pasos.

- **La onda no se puede restar**: el reloj nace con otra fase en cada pasada y los pasos caen hasta 19 ms antes o después, también entre dos de la web con las mismas órdenes. Comprobado: corriéndole la fase 0,22 de vuelta al motor, los 17 segundos caen encima de los de la web. Por eso se compara lo que suena cada segundo: el motor, a 0,21 dB; la web consigo misma, a 0,52.
- Golpes bruscos, 3 por canal; en la web, de 2 a 5. Con el mono, vuelve a su nivel.
- **El gasto entero**: 69,9 µs por bloque, y la web, 269,7: 0,26 veces.
- Sin comprobar: de oído, y que la web mande a la hora justa la vuelta al principio (`volverAlPrincipio`), que en esta grabación no salió; está probado en el módulo solo.

## Estado: N13, primera parte: grabar con el secuenciador

Hecho el 1-ene-2027, en `sequencer.h`; las pruebas, en `tests/motor/sequencerGrabar.test.js`, a 48.000 y a 44.100. Los avisos a la ventana y la sala, debajo.

- **Lo que hay**: las siete palancas (`setSwitch`), cada una con sus pistas, sus llaves y su entrada (A·C·E, B·D·F y Key); de 0 a 7 V en 256 escalones, al más cercano y con tope; encima de lo que hubiera, adelante, atrás, a pasos o en marcha; en el paso al que se llega, y suena ya lo nuevo; sin pin, borra; con «ofof», nada. Dormido, igual.
- **Cuándo mira las entradas, distinto de la web**: en la muestra del pulso. La web lee lo **último de su mismo bloque**, hasta 2,7 ms después del pulso (lo del bloque de antes solo lo lee con los botones). Un botón llega antes de saber qué entra en su bloque: el paso se apunta, y se graba en la primera muestra, no con lo último que se oyó.
- **Una nota del teclado no cambia de paso**: la altura y el disparo saltan en la misma muestra y los pines no los suavizan. Dando el propio teclado los pulsos, 40 notas sueltas y 40 ligadas, en su paso y lo mismo que la web. Con el reloj por su cuenta, el motor apunta siempre lo que había en la muestra del pulso; la web, en 186 de 46.814 pasos, apunta la tecla un paso antes de tiempo.
- **El temblor del conversor** (0,2 de escalón a cada lado), por su reparto en mil pasos: a medio escalón baila mitad y mitad, a un cuarto no se mueve. Cada paso tira de nuevo; A, C y E salen de la misma lectura, y B, D y F, de otra. Lleva su `Azar`.
- **La memoria de la ventana a la vez que se graba**: manda lo último que llega, también si en el mismo bloque hay un paso de botón.
- **Contra la web**, sin temblor, con señales que se mueven y palancas al azar: de los 98.613 octetos que cambian en 50 semillas, 15.594 no coinciden, todos por cuándo mira cada una: haciendo que el motor mire cuando la web, ni uno distinto en ningún momento. Con ASAN, limpio.
- **Decisión nuestra, porque no consta**: que A+K1 grabe también B (C1 y el rótulo sí, W1 no); cuánto tiembla el conversor; que una tecla sea más de 0,6 V (es la cifra del manual técnico para las entradas de mando; el Handbook dice 1); que por encima de 7 V se quede en el tope; que se grabe donde se llega, y no «también en el siguiente», como dice el Handbook de los botones; y que lo que no es un número se grabe como 0.
- **El gasto**, en ns por bloque, sin el del banco, a 50 pasos por segundo y con las tres entradas puestas: grabándolo todo, unos 530 frente a 1.180 de la web (0,45 veces), y el bloque más caro, 850 frente a 21.500; sin grabar, 330 frente a 1.080. Hasta N13b aquí ponía 4.580 y 0,12 veces: la prueba medía la web con la sonda que enseña su memoria puesta.
- Saboteado de 26 maneras, y avisa en todas. Una callaba al principio, leer los botones al final del bloque en vez de al principio, y la prueba ya lo ve.
- Sin comprobar: de oído, y con el sintetizador entero.

## Estado: N13, segunda parte: lo que el secuenciador le cuenta a la ventana

Hecho el 1-ene-2027, en `sequencer.h`; las pruebas, en `tests/motor/sequencerAvisos.test.js`, a 48.000 y a 44.100.

- **Qué sale**: `tick`, `counter`, `overflow`, `reset`, `testMode`, `grabado`, `marcha` y `quieto`, con la forma que espera `sequencerModule.js`. Una tabla de 30 casos la cumplen los dos, la web y el motor; en los que se graba, lo grabado va siempre antes que la marcha de ese paso.
- **Con pasos de botón por grabar**, lo que se cuente después espera a que empiece el bloque y se grabe: si no, la ventana sabría que va por un paso antes de saber qué hay en él. Hasta 2.048 cosas en un bloque.
- **La ventana lo entiende**: con `sequencerModule.js`, el contexto de mentira y el motor detrás, pone el contador, «ofof» y «CAll», y guarda lo grabado. Los octetos le llegan en una lista y no en un `Uint8Array`: la memoria sale igual. Un patch que se abre con un aviso de camino no se pisa: la `tanda` vuelve con lo grabado.
- **La cola**: caben 4.096. Grabando con pulsos tan seguidos como los admite salen hasta 12 por bloque, y 15 si entran por las cinco tomas: 0,7 s sin que nadie lea, y el programa lee cada 5 ms. Mil pasos de botón en un bloque son 3.000. La comparten todos los módulos.
- **Si no cabe**, se cuenta en `avisos.perdidos` y el programa lo dice. Lo grabado no se pierde: el secuenciador se acuerda de qué pasos no ha contado y los manda en cuanto hay sitio, y detrás, cómo está el visor y por dónde va. Los pasos intermedios del visor, sí se pierden. Hasta acabar no dice que está quieto. Probado con una cola de 64.
- **Contra la web**, todo al azar, con pulsos por las cinco tomas y patches que se abren a medias: los mismos avisos, en el mismo bloque y en el mismo orden, quitando lo grabado; y con ello también, si el motor mira las entradas cuando las mira la web. Con 50 semillas y ASAN, 11.485 grabados a 48.000 y 10.576 a 44.100, y la memoria limpia. Se quita de la web, contado, lo grabado que la ventana tira: si en un mismo bloque se graba con un botón y detrás la ventana escribe ahí, la web lo manda con la tanda vieja y el motor no lo manda. Uno en cada frecuencia.
- **El gasto**, en ns por bloque, sin el del banco: a 50 pulsos por segundo, 330 frente a 1.110 de la web sin grabar, y 530 frente a 1.190 grabándolo todo; a 900, 750 frente a 26.000. El bloque más caro, 1.000 frente a 290.000. Tres pasadas.
- **Saboteado** de 22 maneras: avisan 21. La otra, quitar el `!debe` del «quieto», no cambia nada: `di` ya calla mientras se debe algo. Dos callaban y tienen prueba nueva, las dos con la cola llena: lo que la ventana pisa antes de contarse no se cuenta, y ponerse al día no suma avisos perdidos.
- Sin comprobar: con el sintetizador entero en la ventana de verdad.

## Estado: N13, tercera parte: el secuenciador en la sala

Hecho el 1-ene-2027, en `sequencer.h`; las pruebas, en `tests/motor/sequencerSala.test.js`, a 48.000 y a 44.100. `setPapel` con `maestro` cuenta su marcha; con `seguidor`, va por los pasos que le manda `seguir`, sin adelantar ninguno por su cuenta, y al soltarlo sigue desde donde está.

- **Dos motores enlazados, diez minutos**, con la ventana, el enlace y la sesión de verdad y la red de mentira. Ni un paso de menos, ni hacia atrás, y no se van separando. Con la red buena (de 1 a 5 ms), el que sigue va detrás, de mediana, 8 ms a 2 y a 8 pasos por segundo (36 como mucho), 23 a 50 (44) y 33 a 500 (49); hasta 25 los pone la ventana, que junta los pasos cada 25 ms. De 48.000 a 44.100 y al revés, igual (a 500, solo probado de 48.000 a 44.100).
- **Con cortes de medio segundo** cada cuatro: no falta ninguno; de 28 a 54 ms de mediana, y 530 como mucho.
- **Perdiendo 3 de cada 10 avisos**, repetidos y desordenados: falta un 37 % de los pasos, ninguno hacia atrás ni inventado. Lo viejo lo descarta la sesión (`sesion.js`); al motor el aviso le llega sin número, y no puede saber que falta uno. El canal entre dos aparatos es fiable y en orden: solo pasaría con quien reenvía.
- **Contra la web**, 50 semillas con ASAN y 31.691 avisos seguidos: los mismos avisos; y repartiendo los pasos como ella, idéntico muestra a muestra.
- **Lo que se aparta de la web, a propósito**: los pasos nunca van más seguidos de lo que se puede contar (1,04 ms); caben 256 por dar, y si no, se saltan los más viejos y sale `saltados` con cuántos (la ventana aún no lo lee); un aviso sin pasos nuevos no mete prisa; repetirle `seguidor` no le vacía la cola. Los fallos de la web que esto evita, en `TODO.md`.
- **El gasto**: en ns por bloque, al motor quitado lo que cuesta el banco y a la web no: siguiendo parado, 110 frente a 2.860; a 50 pasos por segundo, 145 frente a 3.060; a 900, 280 frente a 5.100. El bloque más caro, a 900, 470 frente a 6.110. Una pasada.
- **Saboteado** de 27 maneras: avisan 26. Calla una: que quien sigue, al ponerse al día con la cola de avisos llena, diga también por dónde va. Sin prueba: no se ha mirado si llega a cambiar algo.
- Sin comprobar: entre dos aparatos de verdad, y un aviso repetido o desordenado dado al motor sin la sesión delante, que sí lo haría volver atrás.

## Estado: N14, primera parte: el osciloscopio

Hecho el 1-ene-2027, en `scopeCapture.h`; las pruebas, en `tests/motor/scopeCapture.test.js` y `hojas.prueba.cpp`, a 48.000 y a 44.100.

- **Contra lo que dice el aparato**, no contra la web: forma, nivel y tiempo por cada canal; VOLTS/CM, TIME/CM, VAR, posiciones, ×10, acoplos, INV, ADD, los dos canales, X-Y, LEVEL, la pendiente y las fuentes, en todo su recorrido. Lo que no dicen los manuales es decisión nuestra, y la prueba lo pone.
- **Mejora a la web**: la imagen de TV no baila (0,03 cm en línea y de 0,05 a 0,17 en cuadro; la web, 0,7 y de 0,5 a 0,9), un agudo en un barrido lento sale entero (la web, al 70 %), cada pico va en su instante, X-Y tiene tope a los lados, y al encender o despertar no sale nada de antes. Los fallos de la web, en `TODO.md`.
- **Hasta la ventana**: con `oscilloscope.js`, el contexto de mentira y el motor detrás, los mismos campos y los trazos en su altura y su canal.
- **Las hojas**, con dos hilos a toda prisa: enteras, en orden y cuadrando las leídas y las tiradas, también con ThreadSanitizer y AddressSanitizer. Para la ventana caben cuatro imágenes esperando.
- **No se rompe**: 50 semillas de 10 s con ASAN, todo a tope y a cero de 3.000 a 192.000 Hz, muestras rotas y ajustes imposibles.
- **Contra la web** (`MIRA=1`), 50 semillas, unas 6.300 imágenes en cada frecuencia: a más de 0,03 cm, el 1,1 % de los puntos a 48.000 y el 0,9 % a 44.100, en 12 semillas. Casi todo es la línea libre, que no engancha con nada y corre: sin ella (`MIRA=2`), el 0,3 %. Lo demás que se ha mirado es lo que mejora: TV, los barridos lentos y el flanco falso de la web al nacer.
- **El gasto**, en ns por bloque y quitado el banco: un canal a 1 ms/cm, 8.700 frente a 26.500 de la web; dos troceados, 11.900 frente a 37.700; X-Y, 7.200 frente a 27.900; 0,5 µs/cm, 1.900 frente a 10.200. Apagado o dormido, 100 y 110 frente a 110 y 100: sigue la continua, para que al volver la altura sea la buena (eran 350: sacaba la media de una en una, y ahora de cuatro en cuatro). Siete pasadas, con otros trabajos en la máquina.
- **Saboteado** de 13 maneras: avisan las 13; una callaba (tirar la hoja más nueva y no la más vieja) y ya tiene prueba.
- Sin comprobar: en la ventana de Electron de verdad, y en WebAssembly. Lo que se tira es lo que no cabe en el motor: si la página se queda parada mucho rato, lo que ya ha salido de él se le acumula a Electron.

## Estado: N14, segunda parte: el frecuencímetro, las agujas y las luces

Hecho el 1-ene-2027, en `frequencyMeter.h` y `analizador.h`; las pruebas, en `tests/motor/frequencyMeter.test.js` y `medidas.test.js`, a 48.000 y a 44.100.

- **El frecuencímetro, contra sus notas**: FREQUENCY, de 20 Hz a 16 kHz y en las cuatro puertas, a ±1 de la última cifra; PERIOD, a un pulso de reloj y 20 ns, hasta 5 kHz; el nivel que hace falta, 1,16 V y más cuanto más agudo, al 5 % hasta 11 kHz y al 10 % a 15; la histéresis, al 1 % despacio y al 5 % del salto si es de golpe. Las seis funciones, sin señal, con ruido, con una señal que no llega, cambiando de frecuencia y moviendo los mandos a media medida. El aparato es el de la foto, deducido: sin confirmar en la máquina.
- **Mejora a la web**, que en los agudos pierde pasos: desde unos 12 kHz, y con la señal justa, desde 8 (`TODO.md`): si la onda se dobla más de 0,05 V de muestra en muestra, se sigue con cuatro puntos por muestra (`entreMuestras.h`, el mismo seno cardinal que el osciloscopio). Va 8 muestras por detrás.
- **Contra la web** (`MIRA=1`), 50 semillas y unas 1.000 lecturas en cada frecuencia: más de la mitad se apartan, y es por el ruido, que tiene sus agudos. Sin él (`MIRA=2`), 5 de 2.030, y 36 que no caen a la vez.
- **El gasto**, en ns por bloque y quitado el banco: con 440 Hz, 840 frente a 1.350 de la web; sin señal, 5 frente a 970; dormido, nada que se note frente a 190. Con agudos o ruido, más que la web: de 3.600 a 3.900 frente a 1.300 a 1.900, que es lo que cuesta leerlos bien. Hay uno solo, y sin pin duerme.
- **Las agujas** ya las medía el canal de salida; faltaba comprobarlas contra el plano: un seno de 2,7 V p-p llega al 10, los graves marcan menos porque C1 se descarga, en DC ±2,5 V, y lo que tarda la aguja de la web con esas medidas: 1,5 s en SIG y 0,9 en DC para nueve décimos, al subir y al bajar. Esos tiempos son decisión nuestra.
- **Las luces** de las clavijas leen un `AnalyserNode`. El motor solo junta muestras si se las piden: `getFloatTimeDomainData` da lo que llegó de la mirada anterior y pide la siguiente, para 30 ms antes de que toque. Lo leído tiene unos 30 ms si se mira siempre al mismo paso; si se mira más deprisa de lo que se llena (43 ms con 2.048 muestras), se repite lo último. En mono y del tamaño que se pida, que se dice al crearlo; los espectros no están. Sin mirarlo, 28 ns por bloque cada uno, que es dejar pasar la señal; mirado diez veces por segundo, unos 35.
- **Hasta la ventana**: con `frequencyMeter.js`, `niveles.js` y `voltmeter.js` tal cual están, y el motor detrás (`tests/motor/ventana.mjs`).
- **No se rompe**: 50 semillas de 10 s con ASAN el frecuencímetro, de 3.000 a 192.000 Hz, con muestras rotas y opciones imposibles; 25 con los analizadores naciendo, enchufándose y soltándose al azar.
- **Saboteado** de 19 maneras: avisan 17. Callaban cinco; tres tienen ya su prueba, otra era un afinado que no hacía falta y se ha quitado, y queda la de la muestra que no es un número, que para el segundo filtro que hay detrás.
- Sin comprobar: en la ventana de Electron de verdad, lo que gasta un `AnalyserNode` del navegador, y en WebAssembly.

## Estado: N15, lo que entra de fuera

Hecho el 1-ene-2027, en `entrada.h`; las pruebas, en `tests/motor/entrada.test.js` (`SEMILLAS=50 GASTO=1`, y otra vez con `ASAN=1` o `TSAN=1`), a 48.000 y a 44.100.

- **Cómo entra**: la tarjeta deja lo que le llega en una `ColaDeEntrada` (`abrir` fuera del sonido, `meter` en su hilo), y `DeFuera`, que es el `MediaStreamAudioSourceNode` de la web, lo saca. Ni cerrojos, ni esperas, ni memoria. De 1 a 16 canales; probada con 14. El programa se la da al lector con `ponerTarjeta`; sin ella la entrada calla y sale entre lo que falta. Una cola la lee una sola entrada, la última. Quien la cierre, antes ha de quitarla y esperar a que el grafo haya visto esa tanda.
- **El retraso es el colchón**, que elige quien la abre: un trozo de la tarjeta y lo que el sonido calcule de una vez. Si van en el mismo turno, el trozo menos 128: nada, si los trozos son de 128. A otra frecuencia u otro reloj, 32 muestras más (las de la frecuencia más baja).
- **Lo que pasa cuando algo va mal es decisión nuestra**, que ningún plano habla de esto:
  - No llega a tiempo: lo último baja a cero en 5 ms, calla hasta que vuelve a haber colchón, y sube en otros 5. `cortes` y `mudas`.
  - Sobra (más de dos colchones y 1.024 muestras): se salta hasta dejar solo el colchón, con la misma rampa. `saltos` y `tiradas`. Si ni cabe en la cola, `perdidas`, que también sube mientras nadie la lee; lo viejo no suena al volver.
  - Otra frecuencia: seno cardinal de 64 puntos; el nivel, a 0,001 dB hasta 0,4 de la frecuencia menor; ensucia −77 dB en el peor caso (de 16.000 a 44.100), y lo que no cabe se queda por debajo de −94.
  - Otro reloj: el ritmo sigue al de la tarjeta por lo que queda esperando. Diez minutos con ±300 millonésimas: ni un corte, y a menos de un cent. Corrige hasta 5 cents.
  - Se desenchufa: calla igual, sin contarlo; lo que llegue después entra solo.
  - Una muestra que no es un número, o que pasa de un millón, es cero. `rotas`.
- **Los amplificadores y los retornos** son los de la web tal cual, una ganancia y un tope, que ya estaban en el grafo: `inputAmplifier.js`, `treatment.js` y el cableado de `audioSetup.js`, sin tocarlos. Los ocho y los cuatro dan lo del plano D100-12 a menos de 0,1 dB en todo el mando: LEVEL de 10K LOG, ×3,55, tope en ±10,5 V, en fase y con la continua; y no se cruzan (−80 dB). Que el 1,0 de la tarjeta sean 6,9 V, y la curva del LOG, son decisión nuestra.
- **No se rompe**: realimentados unos en otros con todo a tope, con muestras rotas, durmiendo, y cambiando de entrada mientras suena. El mando girando no da ningún salto mayor que su propia rampa.
- **Contra la web**, de aviso, LEVEL y tope con el mando al azar (`tests/motor/entrada.comparar.mjs`): 100 casos: 100 idénticos, 0 por encima de -60 dB; el peor, -Infinity dB.
- **El gasto**: 2 canales, de 48000, mismo reloj: 514 ns por bloque; 2 canales, de 48000, otro reloj: 6591 ns por bloque; 2 canales, de 44100, otro reloj: 6939 ns por bloque; 2 canales, de 96000, otro reloj: 10664 ns por bloque; 14 canales, de 48000, mismo reloj: 2776 ns por bloque; 14 canales, de 48000, otro reloj: 26361 ns por bloque; 14 canales, de 44100, otro reloj: 26962 ns por bloque; 14 canales, de 96000, otro reloj: 43933 ns por bloque; un micrófono de dos canales, con su reparto, los ocho amplificadores y los cuatro retornos: 11461 ns por bloque. Lo mismo en la web, en Chromium: 21040 ns por bloque, de los que 1471 son el navegador sin nada colgado (`node tests/motor/entrada.comparar.mjs gasto`).
- **Saboteado** de 18 maneras: avisan todas. Una callaba, el ritmo sin su memoria, y tiene ya su prueba.
- Sin comprobar: **ningún micrófono ni ninguna tarjeta de verdad**. El ordenador en que se ha hecho no tiene entrada de sonido: todo sale de señales hechas a mano. Tampoco en WebAssembly. La tarjeta y las 14 entradas, en N16, aquí debajo.

## Estado: N16, las dieciséis salidas y las catorce entradas, a medias

El 1-ene-2027. **El programa las tiene** (`! tomas`, `! entradas`; cómo, en `nativo/LEEME.md`). **Faltan la ventana y grabar a fichero**: hasta entonces, en la aplicación con el motor nuevo los micrófonos callan, y se dice en la consola.

- En `entrada.h` cambia una cosa: `meter` admite también cada canal por su lado, que es como lo da JACK. Las catorce van en una sola cola: entran a la vez o no entra ninguna.
- Con un JACK de mentira y bloques de 64 a 2.048, a 48.000 y a 44.100: cada tono sale por su toma y nada por las demás (menos de 1e-7), todas en la misma muestra; de entrada a salida, 0 muestras si el bloque es múltiplo de 128, y menos de 255 si no.
- **El gasto** de la llamada entera, con la pieza `organo`, las dieciséis con señal y las catorce con ganancia y tope; mediana de tres vueltas alternadas, en µs y en parte del bloque:

  | bloque | estéreo | las 16 | las 16 y las 14 |
  |---|---|---|---|
  | 128 | 372 (14,0 %) | 481 (18,0 %) | 534 (20,0 %) |
  | 256 | 677 (12,7 %) | 817 (15,3 %) | unos 935 (17,5 %) |

  Ningún bloque tarde. A 128, entre vueltas bailan menos de 10 µs; a 256, una de las de estéreo dio 201 y no se ha averiguado por qué.
- La comparación, saboteada de tres maneras (dos tomas cruzadas, una con una muestra de retraso, otra con el nivel una diezmilésima más bajo): avisan las tres, con el JACK de mentira y con PipeWire.
- Lo que entra, cuando la tarjeta cambia de frecuencia o se va y vuelve a otra, con un PipeWire: `node motor/entraOtraFrecuencia.probar.mjs <programa> [veces | largo]`. Da los tonos y graba a la frecuencia de la tarjeta, con un testigo que no pasa por el motor; `CONTROL=1`, lo mismo sin motor. Las cifras, en `nativo/LEEME.md`.
- Con PipeWire y tarjetas nulas, 48.000 y bloque de 256: se cuela −173 dB, y de `Out 1` a `input_amp_1` por un cable, 5,3 ms (la web, 61).

## Estado: una pieza entera, como prueba de carga

Hecho el 1-ene-2027 con la demo «Sobre un bajo de Bach» (2 min 32 s, 28.935 órdenes). Para esta o cualquier otra:

    WEB=<src que tenga la demo> node motor/apunta/grabar.mjs demo:<id> <carpeta> --solo
    node motor/apunta/partes.mjs <carpeta>/<id>.txt <carpeta> <carpeta>/<id>-partes.json 3

La primera tarda unos 6 minutos; con `CUENTA=1` dice por dónde va. **De tres veces, una se quedó parada más de 25 minutos, sin saber por qué**: ahora, si no avanza en dos minutos, da error con el bloque (ese aviso no se ha visto saltar). Se repite y ya está.

La segunda deja la tabla y `gasto.json` (versión, procesador y huella de la grabación), que se compara entre aparatos y versiones si la huella es la misma.

- **No falta nada que suene**: ninguna orden rechazada; callados, solo el osciloscopio y los analizadores. Ni NaN, y el nivel, cada 3 s, a 0,46 dB de la web como mucho.
- **El gasto**, en µs de procesador por bloque (caben 2.667), en el ordenador; a la web ya se le ha quitado lo que cuesta pararla a mirar:

| parte | motor | web | veces | motor, bloque más caro | motor, bloques seguidos sobre la media |
|---|---|---|---|---|---|
| entera | 308,9 | 874,5 | 0,35 | 509,7 | 15.954 |
| 1, el soplo | 265,6 | 671,7 | 0,40 | 334,8 | 165 |
| 2, la campana | 222,4 | 696,0 | 0,32 | 282,9 | 0 |
| 3, el latido | 308,2 | 859,9 | 0,36 | 364,1 | 496 |
| 4, la nube | 348,8 | 993,9 | 0,35 | 470,5 | 3.368 |
| 5, el rugido | 457,3 | 1.131,5 | 0,40 | 509,7 | 8.488, entera |
| 6, nada | 290,8 | 879,6 | 0,33 | 470,1 | 938 |
| 7, el hielo | 342,3 | 1.009,6 | 0,34 | 371,0 | 10.504, entera |
| 8, el soplo | 237,5 | 749,1 | 0,32 | 378,2 | 4.512 |

- **En el móvil, estimado y sin medir: en el rugido, entre ir justísimo y no caber.** Dos varas que no dan lo mismo. `organo` cuesta aquí 74,5 y allí 525 con la vista moviéndose, 7 veces más (con dos y tres copias, entre 8 y 10): a 7, el rugido pide unos 3.250 µs de 2.667 y no cabe, sus 22,6 s seguidos, que ningún búfer tapa; la nube se pasa a ratos y el hielo, unos 2.430, va casi sin margen. Con la web, en cambio, el reloj fue en el rugido al 46 %, o sea unos 5.800 µs de lo que aquí son 1.131: 5 veces más, y a 5 el rugido pide unos 2.300 y cabe sin margen. Lo dirá medirlo. Para ir holgado haría falta bajarlo a la mitad.
- **Los chasquidos**, con la cuenta de `sonidos.test.js`: 1.403 y 1.594 golpes por canal, y en la web 1.539 y 1.628; casi todos, los crujidos del hielo, que van al azar.
- Sin comprobar: el mono, otros dados y de oído.
