# El motor en C++, en Android: la prueba adelantada (N22a y N22b)

Para saber si merece la pena antes de tener el Synthi entero: la página de siempre, con su motor apagado, y el de C++ tocando `organo`
fuera del navegador, por AAudio. No es la aplicación.

**La regla, puesta antes**: ni un hueco en cinco minutos moviendo la vista, y de la orden a la salida, menos de 40 ms.

| Fichero | Qué es |
|---|---|
| `prueba.h` | La grabación `organo` tocada en directo, en bucle, una, dos o tres copias a la vez, 80 dB más bajo. Sin nada de Android: su test corre en el ordenador |
| `jni.cpp`, `MotorOrden.java` | La salida por AAudio (baja latencia, dos ráfagas) y la orden de adb que la empieza y la para. Las cuentas, cada 10 s en el registro, con la etiqueta `N22a` |
| `apk.sh` | Compila todo: hacen falta el SDK, el NDK y Java 21. El APK lleva otro identificador que el del Synthi, y no lo pisa |
| `medir.mjs` | La medida entera, de una orden |
| `carga.mjs`, `carga.h` | La prueba de carga, también de una orden: un trozo de una grabación, entera, y con osciladores y filtros de más hasta que corta. Cómo se pide, en su cabecera |
| `aparato.mjs` | Lo que comparten las dos: adb, la página, y devolver el aparato como estaba |
| `../../tests/motor/piezas.prueba.cpp` | Lo que gasta cada clase de pieza |

    motor/android/apk.sh <carpeta>
    g++ -std=c++17 -O2 -ffp-contract=off -DSIN_VIGILAR tests/motor/lector.prueba.cpp -o lector     # lo que sale en el ordenador, para comparar
    gunzip -c motor/apunta/grabaciones/organo.txt.gz > organo.txt; ./lector organo.txt <carpeta>/pc.f32
    node motor/android/medir.mjs <serie de adb> <carpeta> <salida.jsonl>
    node motor/android/medir.mjs --tabla <salida.jsonl>

A mano: `adb shell am broadcast -n com.synthigme.motor/com.synthigme.prueba.MotorOrden --ei veces 2` (1, 2 o 3; 0 para), y `adb logcat -s N22a`.

`medir.mjs` compara primero a fichero, y luego alterna el motor con una copia, la web a 100 ms con las mismas notas
(`NOTAS=1` de `design/coste/android.mjs`), el motor con tres, con dos, y la web otra vez: cinco minutos quieto y cinco moviendo la vista
cada uno, unos 55 minutos. Con los dos primeros ya hay respuesta (unos 25). Si se corta, la misma orden sigue por donde iba. Al
acabar desinstala el APK.

## Lo que no dice

- La página del APK no tiene sonido que enseñar: luces, agujas y osciloscopio quietos. La pantalla trabaja con la vista, pero algo menos que en la web.
- `organo` gasta menos que `secuencia`, que es la que se corta; por eso se toca también dos y tres veces.

## Comprobado (31-dic-2026)

**A fichero, idéntico**: `organo` entero da la misma huella que en el ordenador, muestra a muestra, en x86_64 (emulador) y en arm64 (un móvil).

**En ese móvil** (Android 16, Chrome 159, cargando), cinco minutos cada parte; AAudio a 48 kHz, baja latencia, compartido, ráfagas de 256 y búfer de 512:

| | huecos, quieto | huecos, moviendo la vista | de la orden a la salida, moviendo la vista, ms (mediana, peor) | bloque, moviendo la vista, µs (mediana, peor; caben 2667) |
|---|---|---|---|---|
| Motor, una copia | 0 | **0** | **24,2; 26,0** | 525; 2412 |
| Motor, dos | 0 | 4 | 22,0; 35,7 | 1454; 5447 |
| Motor, tres | 154 | 66 | 21,3; 31,2 | 1829; 6392 |
| Web a 100 ms, una | 0 (6 al abrir, 608 ms perdidos) | 0 | 224 de salida, según Chrome | — |

**La regla se cumple con una copia, y no con dos ni con tres.** Lo que dice y lo que no:

- **La latencia baja de verdad**: unos 24 ms frente a los 224 que declara Chrome en la salida (no es la misma medida: la de la web no cuenta desde la orden).
- **Que quite los cortes al mover la vista no queda demostrado**: con `organo` la web tampoco se corta ahí, solo al abrir. Haría falta `secuencia`, que el motor aún no toca aquí.
- **El margen es poco**: con dos copias y un búfer de dos ráfagas ya hay huecos. El motor suena en un solo hilo; no se ha probado con más ráfagas (cada una, 5,3 ms más), que es lo primero que mirar.
- **Quieto, la peor orden pasa de 40 ms** (96,9, 81,6 y 99,7 con una, dos y tres copias). Sin investigar; podría ser el arranque, que cae en esa parte.
- **El hilo que manda las órdenes se retrasa a veces**: la peor, 28 bloques (75 ms). La cuenta de arriba empieza cuando la orden sale, así que ese retraso no está dentro.
- Una tanda de cada cosa, en un solo aparato. La primera medida larga de la web se cortó y se repitió entera: al acabar estaba delante la tienda de aplicaciones.

## Con lo más cargado: «Sobre un bajo de Bach» (1-ene-2027)

El mismo móvil, enchufado, con la pantalla encendida; la grabación no está en el repo. El trozo es el peor de la pieza y luego se queda
sonando: un minuto cada turno, salvo la pieza entera (152 s). **Una tanda de cada cosa, en un solo aparato.**

**Cabe en directo, y justo**: con cuatro ráfagas, la pieza entera moviendo la vista, ni un hueco. Con dos ráfagas, no cabe.

| | huecos | bloque, µs (mediana, p99, peor; caben 2667) | de la orden a la salida, ms (mediana, peor) |
|---|---|---|---|
| A fichero, en un núcleo grande | — | 801; 895; 1037 | — |
| El trozo, 2 ráfagas, quieto | **822** | 2536; 6807; 7898 | 23,3; 46,8 |
| El trozo, 2 ráfagas, moviendo la vista | 195 | 2410; 5350; 7914 | 21,7; 33,6 |
| El trozo, 4 ráfagas, moviéndola | **0** | 2381; 5242; 7925 | 31,8; 39,4 |
| Igual, con la pista del reloj (ADPF) | 0 | 2315; 5224; 7917 | 31,9; 41,1 |
| La pieza entera, 4 ráfagas, moviéndola | **0** | 1985; 4744; 8116 | 32,1; **78,9** |
| El trozo, 2 ráfagas, en los núcleos grandes, moviéndola | 2 | 1115; 2977; 3323 | 22,2; 25,3 |
| El trozo, 4 ráfagas, en los grandes, moviéndola | 0 | 1137; 3016; 3520 | 32,9; 43,1 |

La regla de los 40 ms de la orden a la salida no se cumple en el peor caso: en la pieza entera, alguna orden ha tardado 79.

**La carga**, sumando osciladores con su filtro, 15 s cada escalón, con 4 ráfagas y moviendo la vista:

- Tal cual: **aguanta 2 de más y corta con 3**. Sobre nada, aguanta 12 y corta con 14.
- En los núcleos grandes, de 4 en 4: **aguanta 4 y corta con 8**.
- El margen va en módulos porque el tanto por ciento que da el guion no sirve aquí: el reloj cambia mientras se mide, y la mediana con él.
  Por lo que gasta cada uno en el ordenador, 2 serían un 16 % y 4 un 32 % más de cálculo: es una estimación.

**El cálculo no es lo que aprieta**: a fichero sobra más de la mitad del tiempo. En directo Android lleva el hilo del sonido por los ocho núcleos, también
los pequeños, y les baja el reloj (se han leído desde 650 MHz; el tope es 2,0 y 2,4 GHz). Quieto es peor que moviendo la vista: sin el dedo, baja más.
La temperatura no ha llegado a contar: de 29 a 31 °C en la batería.

**Lo más caro**, en µs por bloque: los 7 filtros, 300; los 11 osciladores, 138; los 8 canales de salida, 82; las 152 ganancias, 64; la reverberación, 62; el eco, 37.

**Con la pantalla apagada, no cabe**: a fichero, mediana 1.911, p99 2.253 y peor 2.855, con los núcleos grandes a 1,2 GHz.

### Lo que se propone, sin hacer

1. **Cuatro ráfagas y el sonido en los núcleos grandes**, de serie: es lo que más da y ya está probado (`-grandes`). Cuesta unos 10 ms de latencia.
2. **Compilar de otra manera.** En el ordenador, con el compilador de Android, el trozo: `-O2`, 500 µs; `-O3`, 488; `-O3` juntando producto y suma
   (`-ffp-contract=fast`) y con AVX2, 423, un 15 % menos. En el móvil, sin medir. Juntar cuentas cambia los últimos decimales: habría que pasar el plan de pruebas.
3. **Dos hilos**: con los filtros y los osciladores en el segundo saldrían de los 801 µs unos 440. No se ha probado, y mientras el sistema mueva los hilos
   de núcleo no quitaría los picos: antes, lo de arriba.

### Cuidado al medir

- **Nada encima de la aplicación.** La primera tanda no valió: el diálogo de permiso de notificaciones la quitaba del primer plano. Ya no pide ninguno, y `carga.mjs`
  comprueba que está delante. No se sabe si pasó también en la medida del 31-dic-2026. Con el diálogo y sin él salió parecido: no era la causa de los huecos.
- `CIEGA=1` ensaya los turnos con el aparato bloqueado; sus cifras no valen.
