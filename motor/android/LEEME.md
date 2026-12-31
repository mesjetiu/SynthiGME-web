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

## Comprobado

- **A fichero, idéntico** (31-dic-2026): `organo` entero, en el emulador x86_64, da la misma huella que en el ordenador, muestra a muestra.
