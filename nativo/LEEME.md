# El programa que suena, sin navegador

Primer trozo (W2a) de lo que cuenta `APLICACION-NATIVA.md`: abre la tarjeta, recibe notas por una tubería y las saca. Suena con un **relleno** (un seno); el motor de verdad va en `motor.h`, en `procesa` (n muestras, 128 como mucho, un canal por tira). La aplicación publicada no lo usa.

    nativo/compilar.sh [linux|windows|prueba] <carpeta>          para windows, con zig: lo dice el guion
    synthigme-sonido [--bloque 128] [--canales 2] [--tarjeta <trozo del nombre>] [--salida sola|jack|mini|nada] [--exclusivo] [--tarjetas]

- **Órdenes**, una por línea: `nota 60 100` · `fuera 60` · `altura 440` (Hz) · `nivel 0.2` · `ruido 0.03` (el segundo de ruido de `design/tarjetas/vuelta.py`) · `carga 25` (gasta ese tanto por ciento de cada bloque) · `cuentas` · `cero` (el recuento) · `fin`.
- **Contesta** un JSON por línea: `listo`, `cuentas`, `aviso`, `error`. Sale con 0 al cerrarse la tubería, con 2 si no abre la tarjeta y con 3 si la pierde.
- **`cuentas`**: lo que gasta cada bloque, en % de lo que dura (mediana, 99,9 % y peor), los que llegaron tarde y, por JACK, los huecos que avisa el servidor y las muestras perdidas. Con miniaudio, los huecos no se saben.
- En Linux el bloque se pide con `PIPEWIRE_LATENCY`; si el sistema lo tiene forzado, manda el forzado, y `listo` dice el que hay.
- Prueba sin tarjeta: `tests/nativo/`, dentro de `npm test` (sin g++ se salta).

## Comprobado, el 29-dic-2026

- Compila para Linux (g++ 13) y para Windows (zig 0.17.1). **El de Windows no se ha abierto nunca**, tampoco en Wine.
- Por JACK sobre PipeWire, en un contenedor y con salida nula: ver abajo. Es comprobar que funciona, no una medida: el ordenador estaba ocupado con otras cosas.

| Bloque, con `carga 25`, unos 8 s | Gasto: mediana, 99,9 % y peor | Llegaron tarde | Saltos y muestras perdidas |
|---|---|---|---|
| 64 | 25,1, 39,0 y 101,7 % | 1 de 5.913 | **86 y 5.696** |
| 256 | 25,0, 62,7 y 78,6 % | 0 de 1.499 | 0 y 0 |

- **Con 64 hubo huecos, y JACK no avisó de ninguno** (`huecos_avisados`, 0): el que vale es `saltos`. Lo más probable es que sea del contenedor, sin prioridad de tiempo real, pero no se ha mirado.
- Si se pide una tarjeta que no está, dice cuáles hay y sale con error; si la tarjeta desaparece a medias, también.

- **Con una tarjeta de verdad, nada**: ni ha sonado ni se ha medido. El ordenador de clase estaba en una clase, grabando, y no se tocó.

## Sin medir: por aquí se sigue (W2a2)

La lectura, puesta antes de medir, de pedir la nota a la tarjeta y frente a la aplicación de hoy: **«salto grande»**, la mitad o menos y ningún hueco en 10 minutos; **«merece la pena»**, una cuarta parte menos o más; **«no compensa»**, menos que eso. Con el bloque de 1024 forzado y con él libre, por separado.

1. En el Linux del ordenador de clase, con la tarjeta y el 1024 forzado: aperturas alternas de la aplicación y de este programa. Graba `vuelta_linux.py` (`--entrada pw:…`, igual para los dos). Quien pide apunta la hora (`time.monotonic_ns() // 100`) **antes** de escribir `ruido 0.03`, y con esa lista, `vuelta.py`.
2. En `banco_libre.sh`, con `--tarjeta tarjeta` y bloques de 64, 128 y 256, frente al navegador.
3. Diez minutos con el bloque más corto que vaya bien, `carga 25` y `carga 50`; contrastar los huecos con `pw-top`.

Lo que se espera, **sin medir**: la sonda por JACK dio 53 y 56 ms frente a los 93-100 de la aplicación, y este programa hace lo mismo que la sonda.
