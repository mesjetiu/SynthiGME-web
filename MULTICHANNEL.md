# Audio Multicanal en SynthiGME

Todas las tomas del Synthi por separado, en Linux y sin instalar nada: **16 salidas** (los 8 canales, las 2 mezclas estéreo y los 4 envíos) y **14 entradas** (los 8 amplificadores de
entrada, los 4 retornos y los 2 de micrófono). Cómo se llegó hasta aquí y lo que se ha medido, en `MULTICANAL-WEB.md`.

## Dónde se puede

| Plataforma | Salidas | Entradas | Notas |
|------------|---------|----------|-------|
| **Linux + PipeWire** (Electron) | 16 | 14 | La aplicación pone las tarjetas al abrirse y las quita al cerrarse |
| **Linux sin PipeWire** (Electron) | 2 | 2 | Estéreo |
| **Windows y macOS** (Electron) | las de la tarjeta elegida | 2 | No hay modo multicanal, ni lo había con el programa nativo, que era solo de Linux. En Windows, probado con una tarjeta de 4 y el navegador Edge; en macOS, según el código de Chromium, **sin probar** |
| **Web (navegador)** | las que dé el sistema | 2 | Con más de dos canales, cada uno va ya por el suyo |

## Uso en Linux con PipeWire

Hace falta que el sonido lo lleve **PipeWire** (viene de serie en las distribuciones de hoy). Las tomas se conectan desde el propio Synthi; también vale **qpwgraph** o **Helvum**.

### Activarlo

1. En la aplicación de escritorio, **Ajustes → Audio**, modo **Multicanal**.
2. La aplicación pregunta si se puede cerrar y volver a abrir: el canal con el sistema de sonido se elige al arrancar.
3. Al abrirse ya están las tomas. Se queda así para las demás veces, hasta volver a Estéreo, que es al momento.

Si algo falla, avisa y sigue en estéreo; se puede volver a pedir cuando se quiera.

### Las tomas

| En qpwgraph | Tomas |
|---|---|
| **SynthiGME Out 1-8** | `Out_1` a `Out_8`: cada canal de salida por separado |
| **SynthiGME Pan+Send** | `Pan_1-4_L/R` y `Pan_5-8_L/R`, las dos mezclas estéreo; `Send_1` a `Send_4`, los envíos |
| **SynthiGME Input** | `input_amp_1` a `input_amp_8`: a los amplificadores de entrada |
| **SynthiGME Return** | `Return_1` a `Return_4`: los retornos |
| **SynthiGME Mic** | `Mic_1` y `Mic_2`: a los amplificadores de micrófono (MIC AMP) |

Al abrir, las primeras salidas se enlazan solas con la tarjeta por defecto (en estéreo, la mezcla Pan 1-4) y su micrófono con las primeras entradas; si se cambia de tarjeta por defecto, la siguen.

### Unirlas, desde la regleta

Los enchufes de debajo de los paneles (los paneles A, B y C) son esas tomas, y su etiqueta dice a dónde va cada una. **Tocar un enchufe** abre su caja de conexiones, con las tarjetas y los programas abiertos: Ardour,
un navegador, otra tarjeta. Se une tocando un sitio, o llevando el cable de un lado al otro; se quita tocando el cable. Con el botón derecho: desconectar, dejar como de serie y ver en Ajustes.

- Es el cable del sistema: lo que se mueva desde qpwgraph se mueve también aquí, y al revés.
- **Lo elegido se recuerda por su nombre.** Al volver a abrir el programa, el cable vuelve solo. Mientras esté cerrado, una salida que se quedaría muda va a la tarjeta por defecto.
- Un programa sale mientras tenga el sonido abierto. Si no está, abrirlo y ponerlo a sonar.
- Lo de los demás programas entre sí no se toca.

Hace falta `pw-dump`, que viene con PipeWire. Sin él, la caja enseña solo las tomas, y los cables se ponen por fuera.

Qué sale o entra por cada toma se cambia en **Ajustes → Audio**, en «Conexiones de salida» y «Conexiones de entrada». De serie, cada cosa por la suya, también los envíos y los retornos. En estéreo, los envíos no salen y los
retornos callan hasta que se les pone una casilla.

### Retardo

El de Web Audio que se elija en Ajustes, y unos milisegundos más. Medido con la latencia más baja, saliendo por una toma y volviendo a entrar por otra: **61 ms** (72 si la máquina va justa).

### Continua

Los envíos sacan tensión continua, exacta, como en el aparato. El tope de la tarjeta, ±1, son los ±10,5 V de su amplificador: lo que pase, se recorta. En las entradas y los retornos, ±1 son 6,9 V.

## Cómo está hecho

| Qué | Dónde |
|---|---|
| El servidor de sonido propio, con las tarjetas y las tuberías | `electron/multicanal.cjs` |
| Los cables con los programas y las tarjetas abiertos | `electron/patchbay.cjs` |
| El lector de las entradas, en un proceso aparte | `electron/entradas.cjs` |
| La página: abrir y cerrar salidas y entradas | `src/assets/js/multicanal.js` |
| El paso de un contexto a otro (Out 1-8 por una tarjeta, el resto por la otra) | `src/assets/js/worklets/cruce.worklet.js` |
| Las entradas dentro del sonido | `src/assets/js/worklets/entradasMulticanal.worklet.js` |

El porqué de cada pieza, en `MULTICANAL-WEB.md`.

Hasta diciembre de 2026 había además un programa nativo (un *addon* de PipeWire, con 12 salidas y 8 entradas). Se quitó porque esto lo iguala o lo mejora; está en la historia de git,
en `electron/native/`, hasta el commit `6b8e519b`.

## Solución de problemas

- **No aparece el modo multicanal**: ha de ser la aplicación de escritorio, en Linux, y con PipeWire (`systemctl --user status pipewire`).
- **Se oyen cortes**: subir la latencia en Ajustes → Audio.
- **No suena nada**: mirar que el Synthi esté encendido (la llave), que las etiquetas de la regleta digan a dónde van las salidas, y que no esté puesto el silencio (tecla `M`).
- **Avisa de que no se ha podido poner**: el porqué sale en el terminal, si se abre desde él, en una línea que empieza por `[Multicanal]`.

## Referencias

- [PipeWire Documentation](https://docs.pipewire.org/)
- [Web Audio API: AudioWorklet](https://developer.mozilla.org/en-US/docs/Web/API/AudioWorklet)
- [SharedArrayBuffer](https://developer.mozilla.org/en-US/docs/Web/JavaScript/Reference/Global_Objects/SharedArrayBuffer)
