# La aplicación con motor y salida de sonido propios

El plan, del 29-dic-2026. El porqué: al tocar un teclado, la mayor parte de la espera la ponen Chromium y la tarjeta, no el cálculo (`design/tarjetas/LEEME.md`). La web sigue siendo lo primero, y lo publicado no cambia hasta la etapa 4. Cada cosa lleva dicho si está **comprobada**, **leída** o **supuesta**.

## Cómo sería

    ventana (Electron, la misma interfaz)  ──tubería: órdenes──▶  programa en C++ (motor + salida)  ──▶  tarjeta

- **El sonido, en un programa aparte.** Un tirón de la ventana no toca el sonido, y si uno se cae no se lleva al otro (supuesto; que al cerrarse la tubería el programa se calla y sale, comprobado).
- **Un solo motor en C++**, el mismo código para WebAssembly y para esto. Que merezca la pena lo dicen W1a y W1b.
- **La salida**: en Windows y Mac, **miniaudio** 0.11.26: un fichero, dominio público o MIT-0 (leído en él), compatible con la GPL-3.0; WASAPI, también en exclusivo, y Core Audio. En Linux, **JACK a mano**, que es también PipeWire: el JACK de miniaudio se une a todas las tarjetas, no deja elegir y no avisa de los huecos (leído en su código). Si no hay JACK, miniaudio por ALSA o Pulse. Para compilar no hace falta tener instalado nada de sonido.
- **Órdenes de texto, una por línea**: se prueban a mano. Pasan al hilo del sonido por una cola sin cerrojos.

## Las etapas

| | Qué se hace | Qué se oye al acabar |
|---|---|---|
| 1 (W2a) | La salida, con un sonido de relleno. `nativo/` | Una nota simple. Hecho el programa; **falta medirlo** |
| 2 (W2b1, W2b2) | Una voz de verdad (oscilador y filtro de W1a) tocada desde la ventana | El teclado, con una voz del Synthi. **Hecha la voz**, idéntica a la de la web muestra a muestra, y **la ventana**, con una opción en Ajustes; falta medir y empaquetarlo |
| 3 | La matriz y los módulos, uno a uno, con los tests de audio como listón: la misma salida que la web | Cada vez más patches; los que usen algo sin portar siguen por el camino de hoy, y se dice |
| 4 | Los 16 canales, las entradas y grabar; los medidores y el osciloscopio, de vuelta a la ventana | El Synthi entero. Se ofrece como opción, y luego, si va bien, de fábrica |

Las etapas 3 y 4 son la mayor parte del trabajo. Las dos primeras midieron bien, y Carlos dijo que sí el 30-dic-2026: cómo se hacen, en trozos, en `MOTOR-NATIVO.md`.

**Para el final, con todo hecho** (Carlos, 30-dic-2026): calcular varios osciladores o filtros a la vez con una sola instrucción (SIMD), que vale en el ordenador, en Android y en WebAssembly. Sin medir. Antes, un perfil que diga qué módulos pesan de verdad, y solo en esos; y como el orden de las cuentas puede cambiar el resultado en la última cifra, con su propia tolerancia frente a la versión de referencia, puesta antes.

## El atajo: los worklets de hoy, fuera del navegador

`node-web-audio-api` 2.3.0 (BSD-3-Clause) hace Web Audio en Node, con PipeWire, JACK, ALSA y, en los demás, lo suyo. **Leído, no probado.** Ahorraría reescribir para probar la salida, pero: su propio LEEME avisa de sonido entrecortado por ALSA con bloques de 128; no publica ninguna latencia; JavaScript en el hilo del sonido sigue teniendo recogida de basura (supuesto que se note); y habría dos versiones de Web Audio que podrían no sonar igual. No se toma como camino; vale una prueba corta solo si W1 dice que el C++ no compensa.

## Firmar en Windows (lo decide Carlos)

El control inteligente de aplicaciones de Windows bloquea lo que no va firmado, y esto añade otro ejecutable. Leído el 29-dic-2026, sin dar datos a nadie:

- **[SignPath Foundation](https://signpath.org/terms)**: gratis para proyectos libres. El certificado va a su nombre, pide doble verificación, aprobar cada firma y una nota en la web.
- **[Azure Artifact Signing](https://learn.microsoft.com/en-us/windows/apps/package-and-deploy/code-signing-options)**: unos 10 $ al mes. En la Unión Europea, solo organizaciones; personas, solo en Estados Unidos y Canadá.
- **Un certificado corriente (OV)**, de pago, a nombre de una persona o entidad.
- Microsoft [dice](https://learn.microsoft.com/en-us/windows/apps/develop/smart-app-control/code-signing-for-smart-app-control) que ese control acepta certificados de proveedores de confianza; con el de SignPath, sin comprobar.
