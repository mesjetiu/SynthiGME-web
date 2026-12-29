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
- **Montarlo cuesta de 8 a 25 ms en Firefox y WebKit**, y ahora es en el hilo del sonido: probar a compilar el módulo fuera y pasarlo hecho.
- En Firefox, medir en el worklet, no en un trabajador.
- Bloques de 128 como mucho (`MUESTRAS`).

## Cómo se compila

    python3 -m venv zig && zig/bin/pip install ziglang          # 430 MB: clang y la biblioteca de C
    ZIG="$PWD/zig/bin/python -m ziglang" ./compilar.sh nativo   # motor.wasm y, con g++, el banco nativo

Con ziglang 0.17.1 y g++ 13.3. Sin zig también se puede medir: `motor.wasm` va en el repo. Las cuentas no llevan nada propio de WebAssembly.

    node igual.mjs
    node medir.mjs seguido|worklet|primeros chromium|firefox|webkit ["caso"] [aperturas]
    node medir.mjs seguido node        ·        node medir.mjs seguido nativo ./nativo

# La cadena entera (W1b, 29-dic-2026)

¿Con cuánto menos colchón suena sin huecos si todo va en C++ dentro de un solo worklet? `cadena.js` monta `ritmo` sin el secuenciador ni las envolventes, y con dos osciladores más en su sitio: 10 módulos y 103 nodos (`ritmo` tiene 114).
**A**, los worklets de ahora con las ganancias del navegador; **B**, todo en C++ en un worklet; **C**, el JavaScript de `src/` tal cual, en un worklet. C es el testigo: dice si lo que se gana es por el C++ o por juntar.

## En corto

- **Con freno, la pregunta queda sin resolver**: A y C no llegaron a cero huecos con ningún colchón, y el PC estuvo ocupado toda la prueba. No hay cociente que dar.
- **Lo que sí se ve es que B aguanta mucho más**: donde A pierde cientos de bloques, B pierde ninguno o unos pocos.
- **En Chromium y WebKit B gasta unas dos quintas partes de A. Juntar sin reescribir (C) solo ahorra entre un 13 y un 22 %**: casi todo lo que se gana es del C++.
- **En Firefox B gasta el doble que A**, y no se sabe por qué. Hay que aclararlo antes de decidir nada.
- Las tres suenan **idénticas, muestra a muestra** (10 s, en Chromium, con los mismos dados; no hay lazos).

## El gasto

Sin conexión, 20 s, mediana de 7 en tandas alternadas, quitado el montaje vacío: µs por bloque (de la menor a la mayor) y % de un núcleo.

| | A | B | C | B/A | C/A |
|---|---|---|---|---|---|
| Chromium | 422 (338-458), 15,8 % | 155 (131-177), 5,8 % | 328 (263-394), 12,3 % | 0,37 | 0,78 |
| WebKit | 488 (467-556), 18,3 % | 201 (166-245), 7,5 % | 423 (384-479), 15,8 % | 0,41 | 0,87 |
| Firefox | 367 (319-522), 13,8 % | **779** (659-876), 29,2 % | 367 (341-453), 13,8 % | **2,1** | 1,0 |

En directo, el hilo del sonido de Chromium: A, de 13 a 17,5 %; B, de 5,8 a 6,6; C, de 10,3 a 12,6.

## Los huecos

Chromium. Huecos **al abrir** (6 s) + **ya puesto** (60 s), una cifra por apertura. Con más de 20 en una, esa casilla ya no se repite; con dos colchones seguidos a cero, ese modo se deja.

| Freno | Colchón | A | B | C |
|---|---|---|---|---|
| Sin freno | 10 ms | 1+0 · 3+0 · 3+0 | **0 · 0 · 0** | 0 · 1+0 · 0 |
| | 21 y 32 ms | **0 · 0 · 0** | 0 · 0 · 0 (con 32, sin medir) | **0 · 0 · 0** |
| 4 | 10 ms | 172+51 | 0+6 · 0+6 · 18+3 | 101+14 |
| | 21 ms | 53+3 | 4+2 · 0 · 0+8 | 29+3 |
| | 32 ms | 60+2 | 0 · 0 · 0+2 | 10+17 |
| | 45 ms | 120+61 | 0+3 · 1+0 · 0 | 35+6 |
| | 64 ms | 39+3 | **0 · 0 · 0** | 13+1 · 8+0 · 9+0 |
| | 85 ms | 9+0 · 29+10 | 0 · 0 · 0 | 19+0 · 12+0 · 11+0 |
| | 128 ms | 17+1 · 0 · 0 | 0 · 0 · 0 | 8+0 · 0 · 0 |
| | 171 ms | 0 · 9+2 · 4+0 | | 0 · 2+0 · 0 |
| 5,5 | 10 ms | 516+5792 | 0+6 · 0+23 | 292+105 |
| | 21 ms | 251+2813 | 0+1 · 0+3 · 0+6 | 97+12 |
| | 32 ms | 167+1878 | 0+5 · 0+5 · 0 | 45+5 |
| | 45 ms | 116+1326 | 0 · 0+5 · 0 | 68+10 |
| | 64 ms | 83+939 | **0 · 0 · 0** | 25+15 |
| | 85 ms | 59+445 | 0+1 · 0+1 · 0 | 24+0 |
| | 128 ms | 39+470 | 0 · 0 · 0 | 16+0 · 19+0 · 11+6 |

**El menor colchón sin huecos**: sin freno, A 21, B 10, C 21. Con freno 4, B 64; A y C, ninguno hasta 171. Con freno 5,5, B 64 (con 85 volvió a tener dos sueltos); A y C, ninguno hasta 128.
Se eligieron 4 y 5,5 porque con la cadena de A dejan el hilo a unos dos tercios y cerca del tope.

## La lectura, puesta antes de medir

«Drástico»: con freno, la mitad de colchón o menos. «Merece la pena»: una cuarta parte menos. «No compensa por la latencia»: menos que eso.

- **B frente a A, con freno: no resuelve.** Falta el colchón de A. Si el PC hubiera estado libre, los 64 de B contra más de 171 pasarían el listón de «drástico»; pero A pudo salir peor parado por la carga, y B, que necesita menos hilo, la nota menos. Es un indicio, no la respuesta.
- **C frente a A: tampoco resuelve, y no apunta a que baste con juntar.** Abre con menos huecos que A, pero no llega a cero y ahorra poco.
- **Sin freno**, 10 frente a 21 es la mitad, pero es un solo escalón, por 1 a 3 huecos al abrir y con el PC cargado. Ya puesto, ninguna de las tres los tiene con 10.

## Dudas

- **La carga**: de 9 a 13,6 durante toda la prueba, por un programa ajeno que ocupaba más de tres de los seis núcleos, también el del freno a ratos. El freno real fue, pues, mayor que el pedido.
- **Firefox**: en W1a cada módulo en C++ salía más barato en el worklet. Lo que ha cambiado es que aquí el módulo se compila fuera y se pasa hecho, y que va la cadena entera. Sin comprobar cuál es; lo primero, pasarle los octetos.
- El canal y el ruido en C++ llevan los mandos quietos, y el canal no lleva medidor ni control por tensión.
- En Firefox y WebKit no se ha medido el colchón ni los primeros bloques. En un móvil, nada.

## Lo que falta

Con el PC libre (carga por debajo de 2), una hora larga; con esto se contesta:

    flock <cerrojo> timeout 6000 node cadena.mjs colchon 4 10,21,32,43,64,85,128,200 3 60
    flock <cerrojo> timeout 6000 node cadena.mjs colchon 5.5 10,21,32,43,64,85,128,200 3 60
