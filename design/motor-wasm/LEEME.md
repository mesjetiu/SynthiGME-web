# ¿Merece la pena el motor en C++ (WebAssembly)? El filtro y el oscilador

Prueba de concepto (W1a, 29-dic-2026), sin tocar la aplicación. `filtro.cpp` y `oscilador.cpp` hacen **las mismas cuentas** que sus worklets, en el mismo orden y en doble precisión.
Aquí no se mide la latencia: qué colchón hace falta lo dice la cadena entera (W1b).

## En corto

- **Suena igual**, casi siempre hasta el último bit.
- **Sonando seguido gana algo, no una barbaridad**: el filtro, que es lo que más gasta, se queda en 0,86 de lo de ahora en Chromium y 0,79 en WebKit; el oscilador, en 0,6 a 0,75.
- **En los primeros bloques es donde se nota**: los 100 primeros cuestan de una cuarta parte a la mitad en Chromium y WebKit, y el primero baja de 2 a 7 ms a menos de 1. En Firefox no está claro.
- **Fuera del navegador el filtro cuesta lo mismo** (36 µs con g++): en él el límite no es JavaScript.

## La lectura, puesta antes de medir

«Gana de verdad»: la mitad o menos en los tres navegadores, o los 100 primeros bloques en una tercera parte o menos. «Gana algo»: de 0,5 a 0,8. «No compensa por esto»: más de 0,8.

| | Filtro, seguido | Oscilador, seguido | Filtro, 100 primeros | Oscilador, 100 primeros |
|---|---|---|---|---|
| Chromium | 0,86: **no compensa** | 0,62-0,64: algo | 0,26 y 0,40: **en el límite** | 0,33 y 0,37: **en el límite** |
| WebKit | 0,79: algo, por poco | 0,67-0,75: algo | 0,28: **de verdad** | 0,50: algo |
| Firefox | 0,61 y 0,73 (en el worklet): algo | 0,53 y 0,50 (en el worklet): algo | sin saber (abajo) | sin saber |

**Seguido no gana de verdad.** En los primeros bloques sí, con el filtro en WebKit; en Chromium una tanda pasa el listón y la otra no.

## Las medidas

µs por bloque de 128 (26,7 son un 1 % de un núcleo), en un PC de seis núcleos con la carga entre 8 y 13. Todas las tandas, enteras, en `medidas/`.

**Ya calientes**, en un trabajador (`medir.mjs seguido`), en tandas alternadas: la mediana y, entre paréntesis, el peor 1 %, que con esta carga lleva dentro lo que se cuela de otros programas.

| | Ruido: ahora | C++ | Corte barriendo: ahora | C++ | Cuatro ondas: ahora | C++ | Con vibrato: ahora | C++ |
|---|---|---|---|---|---|---|---|---|
| Node | 45,6 (257) | 38,6 (55) | 64,2 (171) | 52,2 (88) | 9,0 (15) | 5,5 (8) | 16,8 (24) | 7,2 (10) |
| Chromium | 39,4 (190) | 33,8 (70) | 57,5 (200) | 50,0 (120) | 8,7 (15) | 5,6 (10) | 13,1 (20) | 8,1 (15) |
| WebKit | 47,5 (160) | 37,5 (120) | 100 (1560) | 52,5 (320) | 7,5 (20) | 5,0 (20) | 10,0 (20) | 7,5 (20) |
| Firefox, **no vale** (abajo) | 60,0 (80) | 172,5 (220) | 80,0 (280) | 207,5 (300) | 12,5 (20) | 30,0 (60) | 17,5 (40) | 42,5 (80) |
| Nativo, g++ -O3 | | 36 (44-47) | | 43 (73-76) | | 3,3 (4) | | 6,2 (8) |

**Dentro de un AudioWorklet de verdad** (`medir.mjs worklet`): 20 s de sonido sin tarjeta, mediana de 9, quitado el montaje vacío. Cada vez empieza en frío, así que lleva dentro el calentarse. Dos tandas, salvo WebKit.

| | Filtro: ahora | C++ | Oscilador: ahora | C++ |
|---|---|---|---|---|
| Chromium | 66,6 y 74,1 | 48,4 y 58,1 | 48,3 y 53,9 | 17,5 y 15,2 |
| Firefox | 88,0 y 100,1 | 53,4 y 72,9 | 30,6 y 33,8 | 16,3 y 16,9 |
| WebKit | 120,6 | 72,0 | 33,2 | 23,5 |

**Recién abierto** (`medir.mjs primeros`): navegador nuevo cada vez, un bloque cada 2,67 ms. Mediana de 8 aperturas, en **ms**; entre paréntesis, la peor. Un bloque suelto de más de 2,67 no llega a tiempo sin colchón.

| | | Montarlo | Bloque 1 | Los 100 | Los 1.000 |
|---|---|---|---|---|---|
| Chromium, filtro | ahora | 4,4 | 1,9 (3,9) | 14,5 | 60 |
| | C++ | 3,0 | 0,4 (2,9) | 5,7 | 48 |
| Chromium, oscilador | ahora | 1,3 | 2,3 (4,2) | 8,4 | 33 |
| | C++ | 2,3 | 0,4 (0,4) | 3,2 | 20 |
| WebKit, filtro | ahora | 3,3 | 2,9 (5,9) | 25,8 | 95 |
| | C++ | **25,5** | 0,6 (3,1) | 7,2 | 49 |
| WebKit, oscilador | ahora | 4,3 | 6,6 (10,6) | 14,3 | 43 |
| | C++ | **17,9** | 0,4 (4,2) | 7,1 | 25 |
| Firefox, filtro (con la duda de abajo) | ahora | 4,3 | 6,0 (8,8) | 30,4 | 107 |
| | C++ | **13,2** | 0,4 (6,4) | 25,2 | 221 |
| Firefox, oscilador (ídem) | ahora | 1,5 | 2,1 (6,6) | 9,6 | 40 |
| | C++ | **8,0** | 0,3 (0,3) | 8,1 | 69 |

Otra tanda de Chromium, antes de que el banco devolviera el turno entre bloques: los 100 primeros, de 22,1 a 5,6 (filtro) y de 10,2 a 3,4 (oscilador).

## ¿Suena igual?

`igual.mjs`: 17 casos de 4 s con los mismos dados. **Catorce, idénticos muestra a muestra.** La FM a ritmo de audio difiere a −236 dB: `pow` es la de la biblioteca de C y no la del navegador. El filtro oscilando solo, a −290 (paso bajo) y −206 dB (paso alto), con el mismo nivel y la misma altura.
Comprobado contra el JavaScript de Node, no en cada navegador. `Math.random` se ha hecho en C++ con el algoritmo del de Chromium.

## Dudas

- **Firefox en un trabajador: WebAssembly, 2,4 a 2,9 veces más caro que el JavaScript; en el AudioWorklet, más barato.** No se sabe por qué. Se pensó que era el depurador de Playwright y se repitió con Firefox abierto a pelo: igual. Se pensó que era no devolver el turno: igual.
  Manda el worklet, que es donde viviría; pero los primeros bloques solo están medidos en el trabajador, así que **en Firefox no se sabe si mejoran**.
- El patrón va en WebKit a la mitad de marcha que en los demás (12,5 frente a 5 a 7,5): no comparar un navegador con otro, solo ahora con C++ dentro de cada uno.
- Que el filtro cueste lo mismo en nativo hace pensar que lo frena la propia cuenta (cada etapa espera a la anterior, y el lazo se resuelve por tanteo). No se ha comprobado.
- Sin medir: un móvil, ni una variante con SIMD o precisión simple, que diría el techo.

## Para la cadena entera (W1b)

- `motor.wasm` (41 KB, no importa nada) y `envoltorio.js` (`filtro-wasm` y `oscilador-wasm`, con los mismos parámetros y mensajes que los de ahora) están listos. Varios módulos comparten un motor; `reservar` solo crece, hasta 4 MB.
- **Montarlo cuesta de 8 a 25 ms en Firefox y WebKit**, y ahora es en el hilo del sonido. Compilarlo fuera y pasarlo hecho no vale en Firefox: luego gasta casi cinco veces más (abajo).
- En Firefox, medir en el worklet, no en un trabajador.
- Bloques de 128 como mucho (`MUESTRAS`).

## Cómo se compila

    python3 -m venv zig && zig/bin/pip install ziglang          # 430 MB: clang y la biblioteca de C
    ZIG="$PWD/zig/bin/python -m ziglang" ./compilar.sh nativo   # motor.wasm y, con g++, el banco nativo

Con ziglang 0.17.1 y g++ 13.3. Sin zig también se puede medir: `motor.wasm` va en el repo. Las cuentas no llevan nada propio de WebAssembly.

    node igual.mjs
    node medir.mjs seguido|worklet|primeros chromium|firefox|webkit ["caso"] [aperturas]
    node medir.mjs seguido node        ·        node medir.mjs seguido nativo ./nativo

# La cadena entera (W1b, W1b2 y W1b3, 29-dic-2026)

¿Con cuánto menos colchón suena sin huecos si todo va en C++ dentro de un solo worklet? `cadena.js` monta `ritmo` sin el secuenciador ni las envolventes, y con dos osciladores más en su sitio: 10 módulos y 103 nodos (`ritmo` tiene 114).
**A**, los worklets de ahora con las ganancias del navegador; **B**, todo en C++ en un worklet; **C**, el JavaScript de `src/` tal cual, en un worklet. C es el testigo: dice si lo que se gana es por el C++ o por juntar.

## En corto

- **Con freno, B necesita 10 ms de colchón y A, 45 o 64: «drástico»**, según la regla puesta antes de medir.
- **Pero todo eso es al abrir.** Ya puesto, con freno 4 ninguna tuvo un solo hueco, ni con 10 ms. Lo que B quita, sobre todo, son los tropiezos del arranque.
- **Y esos se quitan también sin reescribir nada**: montada poco a poco o en silencio, a A le bastan 10 y 21 ms (abajo, «Abrir sin tropezar»).
- **Juntar sin reescribir (C) ya baja el colchón a 21 y 45**: un 53 y un 30 % menos que A.
- **B gasta más o menos la mitad que A en los tres navegadores** (de 0,43 a 0,51); C, entre nada y un 18 % menos.
- **Firefox tiene arreglo**: gastaba el doble porque se le pasaba el módulo ya compilado. Con los octetos, B gasta 0,45 de A.
- Suenan igual (abajo).

## El gasto

Sin conexión, 20 s, mediana de 7 en tandas alternadas, quitado el montaje vacío: µs por bloque (de la menor a la mayor) y % de un núcleo. Con el PC libre (carga de 0,8 a 1,4).

| | A | B, módulo hecho | B, octetos | C | B/A | C/A |
|---|---|---|---|---|---|---|
| Chromium | 273 (270-274), 10,2 % | 117 (117-118), 4,4 % | 117 (117-118), 4,4 % | 224 (223-226), 8,4 % | 0,43 | 0,82 |
| WebKit | 232 (231-234), 8,7 % | 119 (117-125), 4,5 % | 120 (119-126), 4,5 % | 203 (200-205), 7,6 % | 0,51 | 0,88 |
| Firefox | 266 (264-268), 10,0 % | **575** (574-577), 21,6 % | **119** (119-122), 4,5 % | 271 (270-273), 10,2 % | **0,45** con octetos; 2,2 con el módulo | 1,02 |

En Firefox se repitió en otra apertura: 265, 574 y 119. Por qué el módulo compilado en la página va tan lento en el worklet no se ha mirado.
En directo, el hilo del sonido de Chromium: A, de 11,3 a 11,7 %; B, de 4,8 a 4,9; C, de 8,7 a 9,1.

## Los huecos

Chromium, con el módulo hecho. Huecos **al abrir** (6 s) + **ya puesto** (60 s), una cifra por apertura. Con más de 20 en una, esa casilla ya no se repite; con dos colchones seguidos a cero, ese modo se deja (—).
La carga es la media de un minuto, de la menor a la mayor de cada tanda; el freno solo ya pone cerca de 1.

| Freno | Colchón | A | B | C | Carga |
|---|---|---|---|---|---|
| 4 | 10 ms | 3+0 · 10+0 · 6+0 | **0 · 0 · 0** | 4+0 · 3+0 · 5+0 | 0,6-1,3 |
| | 21 ms | 3+0 · 3+0 · 1+0 | 0 · 0 · 0 | **0 · 0 · 0** | 0,9-1,6 |
| | 32 ms | 0 · 0 · 1+0 | — | 0 · 0 · 0 | 0,9-1,7 |
| | 45 ms | **0 · 0 · 0** | — | — | 1,1-1,5 |
| | 64 ms | 0 · 0 · 0 | — | — | 1,0-1,2 |
| 5,5 | 10 ms | 31+0 | **0 · 0 · 0** | 10+0 · 11+0 · 20+0 | 0,9-1,5 |
| | 21 ms | 10+0 · 3+15 · 17+83 | 0 · 0 · 0 | 2+0 · 4+4 · 4+0 | 1,1-1,5 |
| | 32 ms | 8+0 · 8+0 · 1+0 | — | 2+0 · 1+0 · 2+0 | 1,0-1,3 |
| | 45 ms | 4+0 · 5+0 · 2+0 | — | **0 · 0 · 0** | 0,9-1,9 |
| | 64 ms | **0 · 0 · 0** | — | 0 · 0 · 0 | 1,0-1,4 |
| | 85 ms | 0 · 0 · 0 | — | — | 1,3-1,4 |

Se eligieron 4 y 5,5 porque, con el PC cargado, dejaban el hilo de A a unos dos tercios y cerca del tope; con él libre A gasta menos, y el apuro es menor.
Sin freno (W1b, con el PC cargado): A 21 ms, B 10 y C 21.

## La lectura, puesta antes de medir

«Drástico»: con freno, la mitad de colchón o menos. «Merece la pena»: una cuarta parte menos. «No compensa por la latencia»: menos que eso.

| Menor colchón sin huecos | A | B | C | B/A | C/A |
|---|---|---|---|---|---|
| Freno 4 | 45 | 10 | 21 | 0,22: **drástico** | 0,47: drástico, por poco |
| Freno 5,5 | 64 | 10 | 45 | 0,16: **drástico** | 0,70: merece la pena |

- 10 ms es lo menos que se ha probado: B puede necesitar aún menos.
- Los escalones son gruesos, pero en B frente a A no cambian nada: contra el escalón de debajo de A (32 y 45) también sale menos de la mitad. En C frente a A sí podrían.
- La regla cuenta los huecos al abrir. **Contando solo lo ya puesto no saldría «drástico»**: con freno 4, las tres se quedan en 10 ms; con 5,5, A y C fallaron con 21 y no con 10 (A, en una sola apertura) ni con 32, así que ahí no hay un orden claro.

## Abrir sin tropezar, con los worklets de ahora (W1b3)

La misma A, sin tocar un worklet, abierta de otras dos maneras. **P**, poco a poco: los módulos de uno en uno, cada 100 ms (1 s en total), con la salida ya conectada.
**S**, en silencio: de golpe, con la salida a cero, y abierta al segundo. La regla, puesta antes: si A baja a 22 ms o menos con freno 4 **y** a 32 o menos con 5,5, basta con eso para abrir, y el C++ se decide por lo demás.

| Menor colchón sin huecos | A | P | S | La regla pide | |
|---|---|---|---|---|---|
| Freno 4 | 45 | **10** | **10** | 22 | se cumple |
| Freno 5,5 | 64 | **21** | **21** | 32 | se cumple |

**Se cumple con los dos frenos y de las dos maneras.** A vuelve a dar 45 y 64, como en W1b2.

Huecos al abrir + ya puesto, una cifra por apertura, como arriba. En P, los de mientras se monta cuentan. En S, los de antes de abrir van aparte: no se oyen.

| Freno | Colchón | A | P | S | S, en silencio |
|---|---|---|---|---|---|
| 4 | 10 ms | 8+0 · 7+0 · 9+0 | **0 · 0 · 0** | **0 · 0 · 0** | 7 · 8 · 8 |
| | 21 ms | 2+0 · 0 · 4+0 | 0 · 0 · 0 | 0 · 0 · 0 | 3 · 3 · 0 |
| | 32 ms | 0 · 1+0 · 0 | — | — | |
| | 45 ms | **0 · 0 · 0** | — | — | |
| | 64 ms | 0 · 0 · 0 | — | — | |
| 5,5 | 10 ms | 12+0 · 31+0 | 0 · 1+0 · 0 | 0 · 0 · 0+1 | 15 · 12 · 8 |
| | 21 ms | 5+0 · 1+0 · 3+0 | **0 · 0 · 0** | **0 · 0 · 0** | 14 · 5 · 6 |
| | 32 ms | 4+0 · 10+0 · 8+0 | 0 · 0 · 0 | 0 · 0 · 0 | 0 · 11 · 4 |
| | 45 ms | 2+0 · 1+0 · 3+0 | — | — | |
| | 64 ms | **0 · 0 · 0** | — | — | |
| | 85 ms | 0 · 0 · 0 | — | — | |

- **P quita el tropiezo; S solo lo esconde**, y únicamente si no está sonando ya otra cosa: los huecos son de todo el sonido de la página. Para añadir algo a lo que ya suena, vale P y no S.
- Gastan lo mismo que A (de 11,2 a 11,6 % del hilo las tres).
- Suenan a lo mismo (Chromium, sin conexión). S, ya abierta, a −150 dB de A. El montaje de P sin respiros, entre idéntico y −150 dB. Con respiros cada módulo arranca a otra hora y las ondas no coinciden, pero el nivel, entero y de los agudos, es el mismo a 0,01 dB.
- El respiro se eligió antes de medir, con `subida`: poner un módulo cuesta un pico que casi siempre se ha pasado a los 25 o 50 ms. Se montan desde la salida hacia atrás, para que cada uno tenga camino y trabaje al momento; un canal duerme hasta que le llega algo, un respiro después.

Lo que no dice:

- **Que el C++ sobre.** Dice que abrir no es razón para hacerlo. B sigue gastando la mitad y, con freno 5,5, aguantó con 10 ms donde P y S tuvieron un hueco cada una en tres aperturas. B no se ha repetido en esta tanda.
- Es un PC frenado a mano y sin tarjeta, solo en Chromium y con tres aperturas por casilla: un hueco raro se puede escapar.
- Ni respiros más cortos, ni silencios más cortos, ni el instrumento entero: con más módulos, P tardaría más en estar puesta.

## ¿Suena igual?

`cadena.mjs igual`, 10 s con los mismos dados: en WebKit, idénticas muestra a muestra; en Chromium, a −147 y −150 dB de A; en Firefox, a −97. C, que es el JavaScript de siempre, se separa de A lo mismo que B: la diferencia no viene del C++. (W1b apuntó «idénticas» en Chromium; repetido con su mismo guion, no sale.)

## Lo que no se puede concluir

- **Cuánto baja la latencia en un aparato de verdad.** Es un PC de sobremesa, frenado a mano y sin tarjeta de sonido: ni un portátil, ni un móvil. Valen las proporciones, no los milisegundos.
- **Los huecos en Firefox y WebKit**: el colchón solo se ha medido en Chromium.
- **El arranque con los octetos**: se compilan en el hilo del sonido, que es justo donde duele (de 8 a 25 ms en W1a, en Firefox y WebKit). Habría que hacerlo antes de que suene nada, o pasar octetos solo a Firefox. Sin medir.
- **El instrumento entero**: faltan el secuenciador y las envolventes; en C++ los mandos del canal y del ruido van quietos, y el canal, sin medidor ni control por tensión. Tampoco se conecta ni se desconecta nada sobre la marcha.
- Tres aperturas por casilla son pocas para un hueco raro: A, con 32 ms y freno 4, falló en una de tres.

Los datos: `medidas/cadena-libre.txt`; los de W1b, con el PC ocupado, en `medidas/cadena.txt`; los de W1b3, en `medidas/cadena-poco-a-poco.txt`. Para repetirlo:

    node cadena.mjs colchon 4 10,21,32,43,64,85,128,200 3 60       # y con 5.5: unos 40 minutos cada una, con el PC libre
    MODOS=APS node cadena.mjs colchon 4 10,21,32,43,64,85 3 60     # abrir poco a poco (P) o en silencio (S)
    node cadena.mjs subida 5.5 10                                  # P: lo que cuesta poner cada módulo
    MODOS=ABCO node cadena.mjs gasto firefox 7                     # O: B con los octetos
