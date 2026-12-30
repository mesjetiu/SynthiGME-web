# Ayuda de SynthiGME

> **Primera versión.** Es el manual que estaba en el README, traído aquí tal cual para que no se pierda. Lo que falta por contar, y en qué orden, en [DOCUMENTACION.md](DOCUMENTACION.md).

¿Prefieres aprender tocando? En ☰ › **Aprender** están los tutoriales, que se hacen sobre el propio instrumento.

## El instrumento

Cada módulo sale de los planos de la máquina de Cuenca (Datanomics, 1982), y se ha comprobado contra ellos.

| Módulo | Qué hace |
|--------|----------|
| **12 osciladores** | Seno, sierra, pulso y triángulo a la vez, con la forma y el ancho regulables. De un ciclo cada 12 segundos a más de 20 kHz, en dos márgenes (HI y LO). Se sincronizan unos con otros por la matriz. |
| **2 generadores de ruido** | Con *Colour*, del grave al agudo pasando por el blanco. |
| **8 filtros** | 4 paso bajo y 4 paso alto, de 24 dB por octava, gobernables por tensión (1 V por octava). Oscilan solos: el paso bajo desde 3 de *Response* y el paso alto desde 6,4. |
| **Banco de octavas** | 8 filtros fijos, de 59 a 7924 Hz, cada uno con su nivel. |
| **3 envolventes** | Delay, Attack, Decay, Sustain y Release, con cinco modos, y su propio amplificador. |
| **3 moduladores de anillo** | Multiplican dos señales. |
| **Reverberación de muelle** | Con la mezcla gobernable por tensión. |
| **Eco A.D.L.** | De unos 28 a 571 ms. La realimentación oscila sola cerca del tope. |
| **3 limitadores de pendiente** (*slew limiters*) | Convierten los saltos en rampas: portamento y deslizamientos. |
| **2 seguidores de envolvente** | El volumen de lo que entra, convertido en tensión. |
| **Convertidor de altura a tensión** | Sigue la nota de lo que entra y guarda la última. |
| **Invertor/Buffer** | Suma un voltaje fijo al que entra y lo saca igual, atenuado o del revés. |
| **Voltaje aleatorio** | Dos tensiones al azar y un disparo, de uno cada 5 segundos a unos 50 por segundo. |
| **Secuenciador digital 1000** | 1024 pasos, 6 pistas de tensión (de 0 a 7 V) y 4 de llave, que se graban por separado. Reloj de 0,1 a 50 Hz, o el de fuera. |
| **2 teclados** | Altura, velocidad y disparo. Se tocan con el ratón, con el dedo o por MIDI. |
| **2 joysticks** | ±8 V por eje, con un mando de alcance en cada uno. |
| **8 entradas, 4 envíos y 4 retornos** | Micrófono, línea y aparatos de fuera. |
| **8 canales de salida** | Fader, filtro, panorama, interruptor y voltímetro, con el nivel gobernable por tensión. |
| **Osciloscopio** | El Gould OS300 del panel 2, con sus mandos: dos canales, VOLTS/CM, TIME/CM, disparo y X-Y. |
| **Frecuencímetro** | Cuenta de verdad lo que le llega. |
| **Las dos matrices** | Audio (panel 5) y control (panel 6): con sus pines se une todo lo demás. |

## Lo que no tenía el de verdad

| | |
|--------|----------|
| **Aprender** | Tutoriales guiados sobre el propio instrumento. |
| **Sonidos de ejemplo** | Catorce montajes sacados de los manuales, listos para abrir y tocar. |
| **Patches** | Guarda y carga tus configuraciones, con autoguardado. |
| **Deshacer y rehacer** | Hasta 50 pasos. |
| **Tocar juntos** | Varios aparatos en la misma Wi-Fi mueven un solo Synthi (☰ › Sala). |
| **Grabación** | WebM en estéreo, o WAV de hasta 12 pistas. |
| **MIDI** | Pulsación larga o clic derecho sobre un mando, *MIDI Learn*, y se mueve con tu controlador. Se guarda, se exporta y se importa. |
| **Flujo de señal** | Al pasar por un módulo o un pin se ilumina de dónde viene la señal y a dónde va. |
| **Menú de cada mando** | Con clic derecho o pulsación larga: reiniciar el mando, el módulo o el panel, y lo que toque en cada sitio. |
| **Notas** | Papeles de colores para dejar encima de los paneles. |
| **Los enchufes** | La regleta de debajo de los paneles dice a dónde va cada salida y de dónde viene cada entrada, en etiquetas de cinta. Tocar un enchufe abre su caja de conexiones: unir, quitar y dejar como de serie. En la aplicación de Linux, también con otros programas (Ardour, un navegador…). |
| **Audio multicanal** | 16 salidas y 14 entradas en la aplicación de Linux. [Más información](MULTICHANNEL.md). |

Y una sorpresa escondida en los joysticks.

## Navegación visual

- **General con zoom (por defecto)**: se ve el mueble entero, y el **doble clic** o **doble toque** sobre un panel acerca la vista a él.
- **Ventanas (PiP)** (Ajustes › Pantalla › Forma de trabajar): el mismo gesto saca el panel a una ventana flotante, que recuerda su sitio y su tamaño. Repite el gesto para devolverlo.

## Atajos de Teclado
Casi todos se pueden cambiar en Ajustes › Manejo › Atajos de teclado.

| Tecla | Acción |
|-------|--------|
| `E` | Encender o apagar el Synthi, como la llave |
| `O` | La sala, a oscuras o con luz |
| `L` | La luz de los paneles (PANEL LIGHTS) |
| `M` | Silenciar/activar audio (Mute global) |
| `R` | Iniciar/detener grabación |
| `P` | Abrir navegador de Patches |
| `S` | Abrir Ajustes |
| `F` | Pantalla completa |
| `Shift+I` | Reinicializar (Panic) |
| `Ctrl+Z` | Deshacer |
| `Ctrl+U` | Rehacer |
| `1`-`7`, `A`-`D` | Sacar cada panel a una ventana, donde se dejó la última vez, y devolverlo |
| `8` | Mostrar u ocultar los teclados |
| `9` / `0` | Sacar todos los paneles / devolverlos todos |
| `Alt` / `Ctrl` (mantener) | Ver los números de los paneles / resaltar el flujo de señal |
| `←↑→↓` | Mover la ventana enfocada o, si no hay ninguna, la vista |
| `Ctrl` `+` / `Ctrl` `-` | Acercar y alejar la ventana enfocada o la vista |
| `Ctrl+0` | Volver al zoom de partida |
| `+` / `-` / `0` | Con una ventana enfocada: agrandarla del todo, devolverla a su tamaño o dejarla cuadrada |
| `Esc` (doble) | Cerrar todas las ventanas |
| `Ctrl` / `Shift` al girar un mando | Diez veces más rápido / más fino |
| `Tab` y las flechas | Llegar a un mando y girarlo; los interruptores, con `Intro` |

> **Versión de escritorio:** todo lo de la barra rápida, los atajos y Ajustes está también en el menú de la aplicación, en el mismo idioma y siempre al día.

## Ajustes

En ☰ › Ajustes, o con la tecla `S`. En siete idiomas: español, inglés, francés, alemán, italiano, portugués y checo.

- **General**: el idioma, el autoguardado y que la pantalla no se apague.
- **Pantalla**: el mueble entero o solo los paneles, la inclinación del pupitre, el estilo de los mandos, el brillo de lo que se mueve y las ayudas.
- **Manejo**: con el dedo, los pines con un solo toque, los faders y los atajos de teclado.
- **Audio**: la tarjeta, la latencia, la grabación y a dónde va cada salida y cada entrada, que se recuerda para cada tarjeta.
- **MIDI**: los aparatos que hay y lo que mueve cada uno.
- **OSC** (solo en el escritorio): para hablar con SuperCollider y otros programas.
- **Avanzado**: lo que imita de los circuitos (saturación, tolerancia de las piezas) y lo que gasta.

---
## Solución de problemas (Móviles y Tablets)

Si usas SynthiGME-web en un dispositivo móvil y no escuchas sonido:

**⚠️ El interruptor de "Silencio" (Mute) de iOS/iPhone bloquea el audio web.**
Asegúrate de que el interruptor físico de silencio de tu iPhone/iPad no está activado. Es una limitación conocida de iOS con aplicaciones Web Audio.

**Rendimiento en móviles:**
El motor de audio es exigente. Si notas cortes o "glitches" en el sonido:
1. Cierra otras pestañas del navegador.
2. Comprueba que en Ajustes › Avanzado sigue puesto «Dejar en reposo lo que no está conectado» (viene así).

---

## Requisitos del Sistema

No necesitas un ordenador potente, pero el procesamiento de audio en tiempo real requiere ciertos mínimos:

- **Navegador**: Google Chrome, Edge o Brave (recomendados). Firefox y Safari compatibles.
- **CPU**: Procesador de 4 núcleos recomendado para parches complejos.
- **RAM**: 4GB o más.

## Privacidad y Telemetría

SynthiGME incluye un sistema de **reportes anónimos** completamente opcional:

- **Ahora mismo, apagado**: la versión web no envía nada, y por eso no pregunta.
- **Opt-in**: cuando esté en marcha, se te pedirá permiso la primera vez. Si no aceptas, no se envía nada.
- **Anónimo**: un UUID aleatorio identifica la instalación, sin nombre, email ni IP.
- **Mínimo**: solo se reportan errores técnicos y arranques de sesión.
- **Sin datos musicales**: nunca se envían configuraciones de knobs, patches ni contenido.
- **Configurable**: puedes activar/desactivar en cualquier momento desde Ajustes › General.

Los reportes ayudan a detectar errores en distintas plataformas y mejorar la estabilidad de la aplicación.
