# SynthiGME-web

SynthiGME-web es una emulación del sintetizador modular **Synthi 100** del Gabinete de Música Electroacústica (GME) de Cuenca. Es una herramienta diseñada para la experimentación sonora, la pedagogía y la preservación digital de este instrumento histórico.

Esta versión web permite explorar el sintetizador directamente desde tu navegador, sin necesidad de instalar nada.

## 🚀 Acceso Rápido

### 🌐 Versión Web
Puedes usar el sintetizador ahora mismo entrando en el siguiente enlace:

👉 **[https://mesjetiu.github.io/SynthiGME-web/](https://mesjetiu.github.io/SynthiGME-web/)**

*Funciona en Chrome, Edge, Firefox y Safari (versiones recientes).*

### 🖥️ Versión de Escritorio
También hay una aplicación de escritorio para Windows y Linux, con menú completo, OSC y audio multicanal (16 salidas y 12 entradas en Linux). **Todavía no hay descargas publicadas**: de momento hay que compilarla ([DEVELOPMENT.md](DEVELOPMENT.md)).

### ▶️ Primeros pasos
1. Abre el enlace. El sonido se activa con el primer clic o toque (lo exige el navegador). En el móvil, gíralo en horizontal.
2. **Doble clic** (o doble toque) sobre un panel para acercarte; repítelo para volver. También valen la rueda con `Ctrl`, el pellizco y las teclas `1`-`7`.
3. Como en el Synthi 100 original, **nada suena hasta que se conecta**: sube el nivel de una onda de un oscilador (panel 3), pon en la matriz de audio (panel 5) un pin entre esa onda y un canal de salida, enciende el interruptor de ese canal y sube su fader (panel 7).
4. ¿Mejor paso a paso? En ☰, arriba a la derecha, **Aprender** abre los tutoriales. Y **Sonidos de ejemplo**, catorce montajes listos para abrir y tocar. Ahí están también los patches, los teclados, grabar, los ajustes…

Lo que hagas se guarda solo en tu navegador, y al volver se te ofrece recuperarlo.

### 💬 Tu opinión
Cuéntanos qué te ha parecido o qué ha fallado (di qué aparato y navegador usas) por correo (synthigme@academiadeorgano.com; en la web, ☰ › Ajustes › Acerca de), en el [grupo de Telegram](https://t.me/synthigme) o en las [incidencias de GitHub](https://github.com/mesjetiu/SynthiGME-web/issues).

---

## 📱 Solución de problemas (Móviles y Tablets)

Si usas SynthiGME-web en un dispositivo móvil y no escuchas sonido:

**⚠️ El interruptor de "Silencio" (Mute) de iOS/iPhone bloquea el audio web.**
Asegúrate de que el interruptor físico de silencio de tu iPhone/iPad no está activado. Es una limitación conocida de iOS con aplicaciones Web Audio.

**Rendimiento en móviles:**
El motor de audio es exigente. Si notas cortes o "glitches" en el sonido:
1. Cierra otras pestañas del navegador.
2. Usa el modo "Dormancy" (activado por defecto) que apaga los módulos que no estés usando.

---

## 🎹 Manual de Usuario

### Características Principales

| Módulo | Descripción |
|--------|-------------|
| **12 Osciladores** | Formas de onda: pulso, seno, triángulo, diente de sierra. Rango 1Hz–10kHz. Incluye *Hard Sync* y *PWM CV desde matriz*. |
| **Generadores de Ruido** | 2 Generadores con filtro COLOUR auténtico IIR 6dB/oct (circuito Synthi 100 Cuenca). Transición continua LP↔white↔HP. |
| **Filtros CEM3320** | 8 filtros del Panel 1 (4 LP + 4 HP), 4 polos, 24 dB/oct, según los planos de 1982. 1 V por octava. Oscilan solos: el paso bajo desde 3 de Response y el paso alto desde 6,4. Entradas de audio y CV de cutoff en matrices. |
| **3 Envelope Shapers** | Generador de envolvente ADSR+Delay con 5 modos (Gated F/R, Free Run, Gated, Triggered, Hold). Tiempos de 1 ms a 20 s, gobernables por tensión. Salida de ±10,5 V para modulación vía matrices, y VCA propio. |
| **3 Ring Modulators** | Multiplicador de señales de precisión (chip 4214AP). Soft-clip tanh, breakthrough −64dB. |
| **Spring Reverb** | Reverberación de muelle con allpass + feedback loop (RT60=2.4s). Mix wet/dry con control CV. |
| **Octave Filter Bank** | 8 filtros paso-banda en paralelo (59–7924 Hz, 12 dB/oct, Q≈2), con los centros y la ganancia de sus condensadores y resistencias. Potenciómetros 10K log por banda. |
| **Secuenciador Digital** | Digital Sequencer 1000: memoria de 1024 eventos, 6 pistas de voltaje (0-7V, DAC 8-bit), 4 pistas de key/gate. Grabación selectiva con overdubbing. Clock interno 0.1-500 Hz. Display hex. |
| **Pitch to Voltage** | Convertidor de altura a tensión, 1 V por octava. Sigue la fundamental de lo que entra y guarda la última nota. |
| **Invertor/Buffer** | Suma un voltaje fijo al que entra y lo saca igual, atenuado o del revés. |
| **Teclados duales** | Upper y Lower keyboard con Pitch (1V/Oct), Gate y Velocity. Modos Normal/Latch/Legato. MIDI Learn. Ventana flotante PiP. |
| **Random CV Generator** | Generador de voltaje aleatorio con reloj 0.2-20 Hz y jitter configurable. 2 salidas DC ±2.5V + pulso Key. |
| **Joysticks** | 2 joysticks XY con voltaje DC bipolar (±8V), knobs Range X/Y independientes. Control en tiempo real para modulación de parámetros vía matriz de control. |
| **Filtros de salida** | Filtro RC pasivo de 1er orden (6 dB/oct, fc ≈ 677 Hz) en cada canal de salida. Corrección tonal suave y musical. |
| **VCA de salida** | Curva CEM 3330 (10 dB/V), saturación suave y filtro anti-click de 1 polo (τ=5ms) tras la suma fader+CV. |
| **Matrices 60x60** | Dos matrices de conexión: Audio (Panel 5) y Control (Panel 6). Usa los pines para conectar módulos. |
| **Osciloscopio** | El Gould OS300 del panel 2, con sus mandos: dos canales, VOLTS/CM, TIME/CM, disparo y X-Y. |
| **Grabación** | Exporta tu sesión directamente a archivos de audio WAV multitrack (hasta 12 pistas). |
| **Patches** | Guarda y carga tus configuraciones. Incluye autoguardado para no perder trabajo, y catorce sonidos de ejemplo sacados de los manuales. |
| **Undo/Redo** | Deshaz/rehaz cambios con Ctrl+Z / Ctrl+U (hasta 50 estados). |
| **Knobs SVG** | Controles rotativos auténticos del Synthi 100 original con colores reales. Estilo CSS alternativo disponible en Ajustes. |
| **Notas post-it** | Notas arrastrables sobre paneles y viewport. Texto enriquecido, colores, copiar/pegar. |
| **Flujo de señal** | Hover/tap sobre módulo o pin muestra orígenes (cyan) y destinos (magenta) con glow animado. |
| **Menú contextual** | Clic derecho/long press para reiniciar panel, módulo o control individual. |
| **MIDI Learn** | Conecta cualquier controlador MIDI externo a los controles del sintetizador. CC, Pitch Bend y Notes. Menú contextual → "MIDI Learn". Mappings persistentes y exportables. |
| **Easter egg** | Secuencia secreta en joysticks desencadena animación y pieza electroacústica. |
| **Audio Multicanal** | 16 salidas y 12 entradas independientes en Linux (PipeWire). [Más info](MULTICHANNEL.md). |

### Navegación visual

- **General con zoom (por defecto)**: se ve el mueble entero, y el **doble clic** o **doble toque** sobre un panel acerca la vista a él.
- **Ventanas (PiP)** (Ajustes › Pantalla › Forma de trabajar): el mismo gesto saca el panel a una ventana flotante, que recuerda su sitio y su tamaño. Repite el gesto para devolverlo.

### Atajos de Teclado
Usar el teclado hace la experiencia mucho más fluida:

| Tecla | Acción |
|-------|--------|
| `M` | Silenciar/activar audio (Mute global) |
| `R` | Iniciar/detener grabación |
| `P` | Abrir navegador de Patches |
| `S` | Abrir Ajustes |
| `F` | Pantalla completa |
| `Shift+I` | Reinicializar (Panic) |
| `Ctrl+Z` | Deshacer |
| `Ctrl+U` | Rehacer |
| `1`-`7` | Extraer/devolver rápidamente cada panel usando su última geometría PiP |
| `0` | Extraer/devolver todos los paneles; si una PiP está enfocada, ajustarla a formato cuadrado |
| `←↑→↓` | Panear la PiP enfocada o, si no hay ninguna, el canvas principal |
| `Ctrl+`/`Ctrl-` | Zoom in/out del contenido de la PiP enfocada o del canvas |
| `Ctrl+0` | Restablecer el zoom del contenido de la PiP enfocada o del canvas |
| `+` / `-` / `0` | Con una PiP enfocada: maximizar, restaurar tamaño o ajustar a cuadrado |
| `Esc` (doble) | Cerrar todas las PiP abiertas |
| `Ctrl` + Click | Mover knobs 10 veces más rápido |
| `Shift` + Click | Mover knobs con precisión fina |

> **Versión de escritorio:** todo lo de la barra rápida, los atajos y Ajustes está también en el menú de la aplicación, en el mismo idioma y siempre al día.

### Ajustes

En ☰ › Ajustes, o con la tecla `S`:
- **Idioma**: Cambia el idioma de la interfaz. Actualmente soportamos:
  - 🇪🇸 Español
  - 🇬🇧 English
  - 🇫🇷 Français
  - 🇩🇪 Deutsch
  - 🇮🇹 Italiano
  - 🇵🇹 Português
  - 🇨🇿 Čeština
- **Pantalla**: el mueble entero o solo los paneles, la inclinación del pupitre, el brillo de lo que se mueve y las ayudas.
- **Manejo**: con el dedo, los faders y los atajos de teclado.
- **Audio**: la tarjeta, la latencia, la grabación y a dónde va cada salida y cada entrada, que se recuerda para cada tarjeta.
- **Mandos**: Alterna entre knobs SVG auténticos del Synthi 100 (por defecto) y knobs CSS simplificados.
- **Efecto glow**: Elige entre 4 presets de halo en controles: performance, standard, subtle u off.
- **Flujo de señal**: Activa/desactiva el resaltado visual de conexiones al pasar sobre módulos.
- **MIDI**: Dispositivos detectados, tabla de mappings activos, exportar/importar configuración.
- **Emulación de voltajes**: Activa el comportamiento "analógico" (saturación, imprecisión de componentes) para un sonido más auténtico.

---

## 🔒 Privacidad y Telemetría

SynthiGME incluye un sistema de **reportes anónimos** completamente opcional:

- **Ahora mismo, apagado**: la versión web no envía nada, y por eso no pregunta.
- **Opt-in**: cuando esté en marcha, se te pedirá permiso la primera vez. Si no aceptas, no se envía nada.
- **Anónimo**: un UUID aleatorio identifica la instalación, sin nombre, email ni IP.
- **Mínimo**: solo se reportan errores técnicos y arranques de sesión.
- **Sin datos musicales**: nunca se envían configuraciones de knobs, patches ni contenido.
- **Configurable**: puedes activar/desactivar en cualquier momento desde Ajustes > Avanzado.

Los reportes ayudan a detectar errores en distintas plataformas y mejorar la estabilidad de la aplicación.

---

## 💻 Requisitos del Sistema

No necesitas un ordenador potente, pero el procesamiento de audio en tiempo real requiere ciertos mínimos:

- **Navegador**: Google Chrome, Edge o Brave (recomendados). Firefox y Safari compatibles.
- **CPU**: Procesador de 4 núcleos recomendado para parches complejos.
- **RAM**: 4GB o más.

---

## 🛠️ Para Desarrolladores

Este es un proyecto Open Source. Si quieres ver el código, compilarlo tú mismo o contribuir, consulta la documentación técnica:

1. **[Guía de Desarrollo (DEVELOPMENT.md)](DEVELOPMENT.md)**: Instrucciones para instalar, compilar y ejecutar tests.
2. **[Arquitectura (ARCHITECTURE.md)](ARCHITECTURE.md)**: Explicación profunda de cómo funciona el motor de audio y la UI.
3. **[Protocolo OSC (OSC.md)](OSC.md)**: Documentación para controlar el sintetizador externamente.
4. **[Audio Multicanal (MULTICHANNEL.md)](MULTICHANNEL.md)**: Guía de configuración de salida/entrada multicanal (Linux + PipeWire).

> **Nota:** La carpeta `docs/` se genera automáticamente. No edites archivos allí.

---

## 📢 Comunidad y Soporte

¿Tienes dudas, sugerencias o quieres estar al día de las novedades? ¡Únete a nuestra comunidad!

👉 **[Grupo de Telegram: SynthiGME](https://t.me/synthigme)**

Es un espacio para compartir parches, proponer mejoras, reportar errores y participar como tester en las versiones beta.

---

## Financiación

Este proyecto ha sido desarrollado con financiación pública. Subvencionado por:

<p align="center">
  <img src="resources/funding/funding-logos.jpg" alt="Subvencionado por: Cofinanciado por la Unión Europea, Ministerio de Hacienda y Función Pública, Fondos Europeos, Castilla-La Mancha" width="700">
</p>

<p align="center">
  <img src="resources/funding/uclm-fuzzygab.jpg" alt="Universidad de Castilla-La Mancha (UCLM) – Fuzzy Gab" width="700">
</p>

---

## Licencia y Créditos

Este proyecto es software libre: se distribuye bajo la **[GNU General Public
License, versión 3 o posterior](LICENSE)** (GPL-3.0-or-later), la misma familia
de licencia que el proyecto original en SuperCollider. Cualquier versión
modificada que se distribuya debe seguir siendo libre y con su código
disponible.

Las versiones publicadas hasta la 0.8.0 y el código anterior al 10 de
diciembre de 2026 se distribuyeron con licencia MIT.

- **Autoría y Desarrollo**: Carlos Arturo Guerra Parra.
- **Diseño de iconos**: Sylvia Molina Muro (con la misma licencia que el resto del proyecto).

Basado en la investigación y el proyecto original en SuperCollider: [SynthiGME](https://github.com/mesjetiu/SynthiGME).
