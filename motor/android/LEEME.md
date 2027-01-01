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

## Con lo más cargado: el trozo peor de «Sobre un bajo de Bach» (1-ene-2027, a medias)

El mismo móvil, **solo a fichero, en un núcleo grande, con la pantalla apagada**; la grabación no está en el repo. Falta tocarlo en directo.

- **µs por bloque, de 8.488: mediana 1.911, p99 2.253, peor 2.855; caben 2.667.** No cabe uno. En el ordenador, 479 de media.
- **El reloj de los núcleos grandes se leyó a 1,2 GHz todo el rato**, también cargándolos; su máximo es 2,4. Con la pantalla encendida puede ser otro, y estas cifras, mejores: sin medir.
- **Lo más caro**: los 7 filtros, 733; los 11 osciladores, 455; las 152 ganancias, 301; los 8 canales de salida, 267; la reverberación, 160; el eco, 102. Lo demás, 317 entre todo.
