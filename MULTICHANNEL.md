# Audio Multicanal en SynthiGME

Todas las tomas del Synthi por separado, en Linux y sin instalar nada: **16 salidas** (los 8 canales, las 2 mezclas estéreo y los 4 envíos) y **12 entradas** (los 8 amplificadores de
entrada y los 4 retornos). Cómo se llegó hasta aquí y lo que se ha medido, en `MULTICANAL-WEB.md`.

## Dónde se puede

| Plataforma | Salidas | Entradas | Notas |
|------------|---------|----------|-------|
| **Linux + PipeWire** (Electron) | 16 | 12 | La aplicación pone las tarjetas al abrirse y las quita al cerrarse |
| **Linux + PipeWire**, si lo anterior falla | 12 | 8 | El programa nativo de antes, si está compilado (viene en el AppImage) |
| **Linux sin PipeWire** (Electron) | 2 | 2 | Estéreo |
| **Windows y macOS** (Electron) | las de la tarjeta elegida | 2 | Según el código de Chromium; **sin probar** |
| **Web (navegador)** | las que dé el sistema | 2 | Con más de dos canales, cada uno va ya por el suyo |

## Uso en Linux con PipeWire

Hace falta que el sonido lo lleve **PipeWire** (viene de serie en las distribuciones de hoy), y **qpwgraph** o **Helvum** para conectar las tomas.

### Activarlo

1. En la aplicación de escritorio, **Ajustes → Audio**, modo **Multicanal**.
2. La aplicación pregunta si se puede cerrar y volver a abrir: el canal con el sistema de sonido se elige al arrancar.
3. Al abrirse ya están las tomas. Se queda así para las demás veces, hasta volver a Estéreo, que es al momento.

Si algo falla, avisa y sigue en estéreo; la próxima vez que se pida, se usa el programa nativo.

### Las tomas

| En qpwgraph | Tomas |
|---|---|
| **SynthiGME Out 1-8** | `Out_1` a `Out_8`: cada canal de salida por separado |
| **SynthiGME Pan+Send** | `Pan_1-4_L/R` y `Pan_5-8_L/R`, las dos mezclas estéreo; `Send_1` a `Send_4`, los envíos |
| **SynthiGME Input** | `input_amp_1` a `input_amp_8`: a los amplificadores de entrada |
| **SynthiGME Return** | `Return_1` a `Return_4`: los retornos |

Al abrir, las primeras salidas se enlazan solas con la tarjeta por defecto (en estéreo, la mezcla Pan 1-4) y el micrófono con las primeras entradas. Lo demás se conecta a mano. Si se
cambia de tarjeta por defecto con la aplicación abierta, hay que mover los cables.

Qué sale o entra por cada toma se cambia en **Ajustes → Audio**, en «Conexiones de salida» y «Conexiones de entrada». De serie, cada cosa por la suya, también los envíos y los retornos. En estéreo, los envíos no salen y los
retornos callan hasta que se les pone una casilla.

### Retardo

El de Web Audio que se elija en Ajustes, y unos milisegundos más. Medido con la latencia más baja, saliendo por una toma y volviendo a entrar por otra: **61 ms** (72 si la máquina va justa). Con el programa
nativo, 181 a 187.

### Continua

Los envíos sacan tensión continua, exacta, como en el aparato. El tope de la tarjeta, ±1, son los ±10,5 V de su amplificador: lo que pase, se recorta. En las entradas y los retornos, ±1 son 6,9 V.

## Cómo está hecho

| Qué | Dónde |
|---|---|
| El servidor de sonido propio, con las tarjetas y las tuberías | `electron/multicanal.cjs` |
| El lector de las entradas, en un proceso aparte | `electron/entradas.cjs` |
| La página: abrir y cerrar salidas y entradas | `src/assets/js/multicanal.js` |
| El paso de un contexto a otro (Out 1-8 por una tarjeta, el resto por la otra) | `src/assets/js/worklets/cruce.worklet.js` |
| Las entradas dentro del sonido | `src/assets/js/worklets/entradasMulticanal.worklet.js` |

El porqué de cada pieza, en `MULTICANAL-WEB.md`.

## El programa nativo, el de respaldo

Todo lo que sigue es del programa nativo (*addon* de PipeWire): 12 salidas y 8 entradas, con los envíos y los retornos repartidos entre ellas desde Ajustes. Lleva su propio ajuste de
latencia («Buffer multicanal»), que solo se ve cuando es él quien está en marcha.

### Flujo de Audio - Salida (Linux + PipeWire)

```
┌─────────────────────────────────────────────────────────────────┐
│                        Electron                                  │
│  ┌──────────────────┐      ┌─────────────────────────────────┐  │
│  │   Web Audio      │      │   Addon Nativo (C++)            │  │
│  │   (renderer)     │      │                                 │  │
│  │                  │ SAB  │   SharedArrayBuffer (lock-free) │  │
│  │  AudioWorklet    │─────▶│   Ring buffer (8192 frames)     │  │
│  │  12ch capture    │      │   PipeWire playback stream      │  │
│  └──────────────────┘      └─────────────────────────────────┘  │
│                                       │                          │
└───────────────────────────────────────┼──────────────────────────┘
                                        ▼
                              ┌──────────────────┐
                              │    PipeWire      │
                              │  12 puertos OUT  │
                              │  Pan_1-4_L/R...  │
                              │  Out_1 - Out_8   │
                              └──────────────────┘
```

### Flujo de Audio - Entrada (Linux + PipeWire)

```
                              ┌──────────────────┐
                              │    PipeWire      │
                              │   8 puertos IN   │
                              │  input_amp_1..8  │
                              └──────────────────┘
                                        │
┌───────────────────────────────────────┼──────────────────────────┐
│                        Electron       ▼                          │
│  ┌──────────────────┐      ┌─────────────────────────────────┐  │
│  │   Web Audio      │      │   Addon Nativo (C++)            │  │
│  │   (renderer)     │      │                                 │  │
│  │                  │ SAB  │   SharedArrayBuffer (lock-free) │  │
│  │  AudioWorklet    │◀─────│   Ring buffer (8192 frames)     │  │
│  │  8ch playback    │      │   PipeWire capture stream       │  │
│  └──────────────────┘      └─────────────────────────────────┘  │
│          │                                                       │
│          ▼                                                       │
│  ┌──────────────────┐                                            │
│  │   Matriz 8×8     │  (Ajustes de Audio)                        │
│  └──────────────────┘                                            │
│          │                                                       │
│          ▼                                                       │
│  ┌──────────────────┐                                            │
│  │ Input Amplifiers │                                            │
│  │    (Ch1..Ch8)    │                                            │
│  └──────────────────┘                                            │
└──────────────────────────────────────────────────────────────────┘
```

### Componentes Clave

| Componente | Archivo | Descripción |
|------------|---------|-------------|
| AudioWorklet (salida) | `src/assets/js/worklets/multichannelCapture.worklet.js` | Captura 12 canales desde Web Audio, escribe a SAB |
| AudioWorklet (entrada) | `src/assets/js/worklets/multichannelPlayback.worklet.js` | Lee 8 canales desde SAB, produce audio para Input Amplifiers |
| Addon nativo | `electron/native/src/` | PwStream bidireccional (playback + capture) |
| Gestión audio multicanal | `electron/multichannelAudio.cjs` | Detección de PipeWire, gestión del ciclo de vida |
| Integración nativa | `electron/multichannelAudioNative.cjs` | Puente entre Electron y addon C++ |
| Preload API | `electron/preload.cjs` | Expone `window.multichannelAPI` y `window.multichannelInputAPI` |
| UI ruteo | `src/assets/js/ui/audioSettingsModal.js` | Matrices de ruteo salida (12×N) y entrada (8×8), radio buttons estéreo/multicanal |

### SharedArrayBuffer

La comunicación entre AudioWorklet y el addon nativo usa SharedArrayBuffer para transferencia **lock-free** (sin bloqueos):

```
┌─────────────────────────────────────────────────────────┐
│              SharedArrayBuffer (262KB)                  │
├─────────────────────────────────────────────────────────┤
│ Bytes 0-3: writeIndex (Int32, Atomics)                 │
│ Bytes 4-7: readIndex (Int32, Atomics)                  │
│ Bytes 8+:  Audio data (Float32 × 12ch × 8192 frames)   │
└─────────────────────────────────────────────────────────┘
```

## Compilar el Addon Nativo (Desarrollo)

Si necesitas compilar el addon manualmente (no viene en AppImage):

### Requisitos

```bash
# Ubuntu/Debian
sudo apt install build-essential libpipewire-0.3-dev pkg-config

# Arch/Manjaro
sudo pacman -S base-devel pipewire
```

### Compilación

```bash
cd electron/native
npm install   # Compila automáticamente con node-gyp
```

### Test Standalone

```bash
cd electron/native
node test.js
# Genera tonos en 8 canales durante 5 segundos
# Abrir qpwgraph para verificar
```

## Solución de problemas

- **No aparece el modo multicanal**: ha de ser la aplicación de escritorio, en Linux, y con PipeWire (`systemctl --user status pipewire`).
- **Se oyen cortes**: subir la latencia en Ajustes → Audio.
- **No suena nada**: mirar en qpwgraph que las tomas estén conectadas, y que no esté puesto el silencio (tecla `M`).
- **Falló una vez y ya solo sale el nativo**: se vuelve a intentar con la versión siguiente. Para hacerlo antes, borrar `multicanal.json` de la carpeta de datos de la aplicación.

## Referencias

- [PipeWire Documentation](https://docs.pipewire.org/)
- [Web Audio API: AudioWorklet](https://developer.mozilla.org/en-US/docs/Web/API/AudioWorklet)
- [SharedArrayBuffer](https://developer.mozilla.org/en-US/docs/Web/JavaScript/Reference/Global_Objects/SharedArrayBuffer)
