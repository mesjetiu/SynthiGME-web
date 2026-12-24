# OSC (Open Sound Control) - SynthiGME-web

## Descripción General

El protocolo OSC permite la comunicación entre múltiples instancias de SynthiGME en una red local. La arquitectura es **descentralizada** (peer-to-peer): no hay maestro ni esclavos. Cuando cualquier instancia mueve un control, todas las demás instancias sincronizadas realizan el mismo cambio.

## Estado de Implementación

| Plataforma | Estado | Notas |
|------------|--------|-------|
| **Electron** | 🚧 En desarrollo | Comunicación UDP nativa vía `dgram` |
| **PWA/Browser** | ⏳ Planificado | Requiere bridge WebSocket externo |

## Arquitectura

### Modo Electron (Implementación actual)

```
┌─────────────────┐     UDP Multicast      ┌─────────────────┐
│  Electron A     │◄─────────────────────► │  Electron B     │
│  ┌───────────┐  │     224.0.1.1:57121    │  ┌───────────┐  │
│  │ Renderer  │  │                        │  │ Renderer  │  │
│  │ (UI/Audio)│  │                        │  │ (UI/Audio)│  │
│  └─────┬─────┘  │                        │  └─────┬─────┘  │
│        │ IPC    │                        │        │ IPC    │
│  ┌─────┴─────┐  │                        │  ┌─────┴─────┐  │
│  │   Main    │  │                        │  │   Main    │  │
│  │(OSC Server│  │                        │  │(OSC Server│  │
│  └───────────┘  │                        │  └───────────┘  │
└─────────────────┘                        └─────────────────┘
         │                                          │
         └────────────────────┬─────────────────────┘
                              │
                    ┌─────────┴─────────┐
                    │   SuperCollider   │
                    │   (Compatible)    │
                    └───────────────────┘
```

### Modo PWA/Browser (Futuro)

```
┌─────────────────┐                        ┌─────────────────┐
│   Browser A     │     WebSocket          │   Browser B     │
│   (PWA)         │◄──────────────────────►│   (PWA)         │
└────────┬────────┘          │             └────────┬────────┘
         │                   │                      │
         └───────────┬───────┴───────┬──────────────┘
                     │               │
              ┌──────┴───────┐       │
              │  WS Bridge   │◄──────┘
              │  Server      │
              │  (Node.js)   │
              └──────┬───────┘
                     │ OSC/UDP
              ┌──────┴───────┐
              │ SuperCollider│
              └──────────────┘
```

## Configuración

### Parámetros de red

| Parámetro | Valor por defecto | Descripción |
|-----------|-------------------|-------------|
| `port` | `57121` | Puerto UDP para OSC |
| `multicastGroup` | `224.0.1.1` | Grupo multicast IPv4 (RFC 2365 administratively scoped) |
| `prefix` | `/SynthiGME/` | Prefijo de direcciones OSC |

### Opciones de usuario

| Opción | Tipo | Descripción |
|--------|------|-------------|
| `oscEnabled` | boolean | Activa/desactiva toda comunicación OSC |
| `oscSend` | boolean | Permite enviar mensajes OSC |
| `oscReceive` | boolean | Permite recibir mensajes OSC |
| `oscPrefix` | string | Clave inicial para filtrar mensajes (ej: `/SynthiGME/`) |

---

## Protocolo OSC - Direcciones y Valores

Las direcciones OSC siguen el formato: `{prefix}{módulo}/{instancia}/{parámetro}`

Los valores se transmiten en **escala real** del parámetro (no normalizada 0-1), manteniendo compatibilidad con la implementación en SuperCollider.

### Conversiones de escala

| Tipo de parámetro | Rango real | Rango UI (0-1) |
|-------------------|------------|----------------|
| Level estándar | 0 - 10 | 0 - 1 |
| Bipolar | -5 - 5 | 0 - 1 |
| Range selector | "hi", "lo" | — |
| Boolean/Gate | 0, 1 | 0, 1 |

---

## Módulos y Claves OSC

### 1. Osciladores (`/osc/{1-12}/...`)

```
/osc/{n}/range          # "hi" | "lo"
/osc/{n}/frequency      # 0 - 10
/osc/{n}/pulselevel     # 0 - 10
/osc/{n}/pulseshape     # -5 - 5
/osc/{n}/sinelevel      # 0 - 10
/osc/{n}/sinesymmetry   # -5 - 5
/osc/{n}/trianglelevel  # 0 - 10
/osc/{n}/sawtoothlevel  # 0 - 10
```

**Ejemplo:** `/SynthiGME/osc/1/frequency 5.5`

### 2. Matriz de Audio (`/audio/...`)

Matriz de conexiones de audio del Panel 5 del Synthi 100. Conecta fuentes de señal
(osciladores, ruido, entradas, buses) a destinos de audio (salidas, sync, osciloscopio).

#### Formato de dirección

```
/audio/{source}/{Dest}  {pin|0}
       ─minúsc─  ─Mayúsc─
```

La convención **minúsculas → Mayúscula** marca visualmente la transición source → destino.

#### Sources (fuentes de señal — minúsculas)

| Dirección | Descripción |
|-----------|-------------|
| `in/{1-8}` | Amplificadores de entrada |
| `bus/{1-8}` | Buses de salida (feedback post-fader) |
| `noise/{1-2}` | Generadores de ruido |
| `osc/{1-9}/sinSaw` | Oscilador — salida sine + sawtooth |
| `osc/{1-9}/triPul` | Oscilador — salida triangle + pulse |

#### Destinations (destinos — Mayúscula inicial)

| Dirección | Descripción |
|-----------|-------------|
| `Out/{1-8}` | Canales de salida |
| `Sync/{1-12}` | Hard sync de oscilador (resetea fase) |
| `PWM/{1-6}` | Modulación de ancho de pulso (osciladores 1-6) |
| `Scope/{Y,X}` | Osciloscopio (Y=vertical, X=Lissajous) |

#### Ejemplos

```
/SynthiGME/audio/osc/1/sinSaw/Out/1     WHITE    # Osc 1 sine+saw → Out 1
/SynthiGME/audio/osc/3/triPul/Out/2     GREEN    # Osc 3 tri+pulse → Out 2 (atenuado)
/SynthiGME/audio/noise/1/Out/4          GREY     # Ruido 1 → Out 4 (precisión)
/SynthiGME/audio/in/2/Out/1             WHITE    # Input 2 → Out 1
/SynthiGME/audio/bus/1/Out/5            RED      # Bus 1 feedback → Out 5 (alta ganancia)
/SynthiGME/audio/osc/5/sinSaw/Sync/2    GREY     # Osc 5 sin+saw → Hard sync Osc 2
/SynthiGME/audio/osc/1/triPul/Scope/Y   RED      # Osc 1 tri+pulse → Osciloscopio Y
/SynthiGME/audio/noise/1/PWM/3          GREY     # Ruido 1 → PWM Osc 3 (precisión)
/SynthiGME/audio/osc/1/sinSaw/Out/1     0        # Desconectar
```

### 3. Matriz de Control (`/cv/...`)

Matriz de conexiones de voltaje de control del Panel 6 del Synthi 100. Conecta fuentes
de señal de control (osciladores 10-12, joysticks, entradas, buses) a destinos modulables
(frecuencia de osciladores, nivel de salidas, osciloscopio).

#### Formato de dirección

```
/cv/{source}/{Dest}  {pin|0}
    ─minúsc─  ─Mayúsc─
```

#### Sources (fuentes CV — minúsculas)

| Dirección | Descripción |
|-----------|-------------|
| `in/{1-8}` | Amplificadores de entrada (audio como CV) |
| `bus/{1-8}` | Buses de salida (feedback post-fader) |
| `osc/{10-12}/sinSaw` | Oscilador — salida sine + sawtooth |
| `osc/{10-12}/triPul` | Oscilador — salida triangle + pulse |
| `joy/{L,R}/{y,x}` | Joystick (L=izquierdo, R=derecho) |

#### Destinations (destinos CV — Mayúscula inicial)

| Dirección | Descripción |
|-----------|-------------|
| `Out/{1-4}` | Voltage input de canales de salida (mismo bus que Panel 5) |
| `Freq/{1-12}` | Frecuencia CV de oscilador |
| `Level/{1-8}` | Control CV del nivel de salida |
| `Scope/{Y,X}` | Osciloscopio (Y=vertical, X=Lissajous) |

#### Ejemplos

```
/SynthiGME/cv/joy/L/y/Freq/1            GREY     # Joystick L eje Y → Osc 1 freq CV
/SynthiGME/cv/osc/10/sinSaw/Freq/3      WHITE    # Osc 10 sin+saw → Osc 3 freq CV
/SynthiGME/cv/joy/R/x/Level/1           GREEN    # Joystick R eje X → Out 1 level CV
/SynthiGME/cv/in/1/Out/1                GREY     # Input 1 → Voltage input Out Ch 1
/SynthiGME/cv/bus/2/Scope/X             RED      # Bus 2 → Osciloscopio X
/SynthiGME/cv/osc/12/triPul/Level/8     PURPLE   # Osc 12 tri+pulse → Out 8 level CV
/SynthiGME/cv/joy/L/y/Freq/1            0        # Desconectar
```

### Valores de conexión (pines)

Las matrices del Synthi 100 usan **pines con resistencias** que determinan la ganancia
de cada conexión. Cada color de pin corresponde a un valor de resistencia específico
del sintetizador original de Cuenca (Datanomics 1982).

#### Formato por defecto: color del pin (string)

| Color | Resistencia | Tolerancia | Ganancia (Rf=100kΩ) | Uso típico |
|-------|------------|------------|---------------------|------------|
| `WHITE` | 100 kΩ | ±10% | 1.0× | Audio general |
| `GREY` | 100 kΩ | ±0.5% | 1.0× | CV de precisión (intervalos afinados) |
| `GREEN` | 68 kΩ | ±10% | 1.47× | Mezcla atenuada |
| `RED` | 2.7 kΩ | ±10% | 37× | Osciloscopio / señal fuerte |
| `BLUE` | 10 kΩ | ±10% | 10× | Alta ganancia (legacy Belgrado) |
| `YELLOW` | 22 kΩ | ±10% | 4.5× | Jumpers / boost de señal |
| `CYAN` | 250 kΩ | ±10% | 0.4× | Mezcla muy atenuada |
| `PURPLE` | 1 MΩ | ±10% | 0.1× | Influencia mínima |

> **Nota:** La ganancia se calcula como `Rf / Rpin` donde Rf = 100 kΩ es la resistencia
> de realimentación estándar del nodo de suma de tierra virtual del Synthi 100.
> Los valores de tolerancia se aplican opcionalmente para emular las variaciones
> del hardware real.

#### Desconexión

Enviar `0` (entero o float) como valor desconecta el pin:

```
/SynthiGME/audio/osc/1/sinSaw/Out/1  0
```

#### Formato alternativo: ganancia + tolerancia (2 floats)

Configurable en Ajustes → OSC. En lugar de enviar el nombre del color, se envían
dos valores numéricos: ganancia y tolerancia.

```
/SynthiGME/audio/osc/1/sinSaw/Out/1  1.0 0.10     # ≈ WHITE (gain=1.0, tol=±10%)
/SynthiGME/audio/osc/1/sinSaw/Out/1  37.0 0.10    # ≈ RED (gain=37, tol=±10%)
/SynthiGME/audio/osc/1/sinSaw/Out/1  1.0 0.005    # ≈ GREY (gain=1.0, tol=±0.5%)
/SynthiGME/audio/osc/1/sinSaw/Out/1  0.1 0.10     # ≈ PURPLE (gain=0.1, tol=±10%)
```

El receptor siempre acepta ambos formatos:
- **String** (`WHITE`, `RED`...) → aplica resistencia y tolerancia del color
- **Float + Float** (ganancia, tolerancia) → aplica directamente; al mostrar en la UI,
  busca el color más cercano
- **`0`** → desconecta

#### Alias de coordenadas (compatibilidad)

Para compatibilidad con la implementación original de SuperCollider, el receptor
también acepta direcciones con coordenadas Synthi (números de serigrafía):

```
/SynthiGME/audio/91/36   WHITE      # ≡ /audio/osc/1/sinSaw/Out/1 WHITE
/SynthiGME/cv/117/30     GREY       # ≡ /cv/joy/L/y/Freq/1 GREY
```

Cuando los dos segmentos tras `audio`/`cv` son numéricos, se resuelven automáticamente
consultando los blueprints de Panel 5 y Panel 6. El envío siempre usa formato semántico
por defecto (configurable para enviar coordenadas si se desea compatibilidad SC).

### 4. Canales de Salida (`/out/{1-8}/...`)

```
/out/{n}/level          # 0 - 10
/out/{n}/filter         # -5 - 5
/out/{n}/on             # 0 | 1
/out/{n}/pan            # 0 - 10
```

**Ejemplo:** `/SynthiGME/out/1/level 7.5`

### 5. Amplificadores de Entrada (`/in/{1-8}/...`)

```
/in/{n}/level           # 0 - 10
```

**Ejemplo:** `/SynthiGME/in/1/level 5.0`

### 6. Envíos y Retornos de Tratamiento Externo (`/send/{1-4}/...`, `/return/{1-4}/...`)

Los mandos Send Level y Return Level del panel 2 (cuatro y cuatro, planos
D100-10 y D100-12).

```
/send/{n}/level         # 0 - 10
/return/{n}/level       # 0 - 10
```

**Ejemplo:** `/SynthiGME/send/2/level 7.5`, `/SynthiGME/return/1/level 6.0`

### 7. Generadores de Envolvente (`/env/{1-3}/...`)

```
/env/{n}/delay          # 0 - 10
/env/{n}/attack         # 0 - 10
/env/{n}/decay          # 0 - 10
/env/{n}/sustain        # 0 - 10
/env/{n}/release        # 0 - 10
/env/{n}/envelopeLevel  # -5 - 5
/env/{n}/signalLevel    # 0 - 10
/env/{n}/gate           # >0 = gate on, 0 = gate off
/env/{n}/selector       # 0-4 (Gated F/R, Free Run, Gated, Triggered, Hold)
```

**Ejemplo:** `/SynthiGME/env/1/attack 3.2`

### 8. Moduladores de Anillo (`/ring/{1-3}/...`)

```
/ring/{n}/level         # 0 - 10
```

**Ejemplo:** `/SynthiGME/ring/1/level 8.0`

### 9. Generadores de Ruido (`/noise/{1-2}/...`)

```
/noise/{n}/colour       # 0 - 10
/noise/{n}/level        # 0 - 10
```

**Ejemplo:** `/SynthiGME/noise/1/colour 2.5`

### 10. Generador Aleatorio (`/random/...`)

Módulo único (sin índice).

```
/random/mean            # -5 - 5
/random/variance        # -5 - 5
/random/voltage1        # 0 - 10
/random/voltage2        # 0 - 10
/random/key             # -5 - 5
```

**Ejemplo:** `/SynthiGME/random/variance 1.8`

### 11. Limitadores de Slew (`/slew/{1-3}/...`)

```
/slew/{n}/rate          # 0 - 10 (0 = lo más rápido, ~92 V/s; pasado ~9,5 la salida se congela)
```

Mando «Slew Rate» del panel 4 (plano D100-06). La pendiente baja lineal con el
mando; el CV de la columna SLEW CONTROL suma: positivo frena, negativo acelera.

**Routing en matrices:**

| Matriz | Función | Fila/Columna |
|--------|---------|--------------|
| Panel 6 (Control) | VOLTAGE I/P (entrada) | Cols 54, 55, 56 |
| Panel 6 (Control) | SLEW CONTROL (CV de la pendiente) | Cols 57, 58, 59 |
| Panel 6 (Control) | VOLTAGE O/P (salida) | Filas 94, 95, 96 |

**Ejemplo:** `/SynthiGME/slew/1/rate 4.5`

### 12. Filtros (`/filter/{1-8}/...`)

Los ocho del panel 1, en el orden de la matriz de audio: **1 a 4, paso bajo; 5 a 8,
paso alto**.

```
/filter/{n}/frequency   # 0 - 10
/filter/{n}/response    # 0 - 10
/filter/{n}/level       # 0 - 10
```

**Ejemplo:** `/SynthiGME/filter/2/frequency 6.3`

### 13. Banco de Filtros Octava (`/filterBank/...`)

```
/filterBank/63          # 0 - 10
/filterBank/125         # 0 - 10
/filterBank/250         # 0 - 10
/filterBank/500         # 0 - 10
/filterBank/1000        # 0 - 10
/filterBank/2000        # 0 - 10
/filterBank/4000        # 0 - 10
/filterBank/8000        # 0 - 10
```

**Ejemplo:** `/SynthiGME/filterBank/1000 5.0`

### 14. Reverberación (`/reverb/...`)

Módulo único.

```
/reverb/mix             # 0 - 10
/reverb/level           # 0 - 10
```

**Ejemplo:** `/SynthiGME/reverb/mix 4.0`

### 15. Echo A.D.L. (`/echo/...`)

Módulo único (BBD de 4096 celdas, plano D100-09).

```
/echo/delay             # 0 - 10  (10 = retardo máximo, ~571 ms; 0 = ~28 ms)
/echo/mix               # 0 - 10  (0 = solo directa; 10 = directa + eco)
/echo/feedback          # 0 - 10  (cerca del tope autooscila)
/echo/level             # 0 - 10  (curva LOG)
```

**Ejemplo:** `/SynthiGME/echo/feedback 3.5`

### 16. Osciloscopio (`/oscilloscope/...`)

Módulo único: los mandos del Gould OS300 del panel 2. Cada dirección mueve su mando. Los de posiciones (`int`) reciben el número de la posición, contando desde el tope izquierdo.

```
/oscilloscope/mode          # 0 X-Y, 1 CH1, 2 Dual, 3 CH2, 4 Add
/oscilloscope/voltsCh1      # 0 - 11  (VOLTS/CM: 10, 5, 2, 1 V … 5, 2 mV)
/oscilloscope/voltsCh2      # 0 - 11
/oscilloscope/timebase      # 0 - 17  (TIME/CM: 0,2 s … 0,5 µs)
/oscilloscope/varSensCh1    # 0 - 10  (10 = CAL; 0 = 2,5 veces menos sensible)
/oscilloscope/varSensCh2    # 0 - 10
/oscilloscope/varSweep      # 0 - 10  (10 = CAL; 0 = 3 veces más lento)
/oscilloscope/positionCh1   # -10 - 10  (cm)
/oscilloscope/positionCh2   # -10 - 10  (cm)
/oscilloscope/positionX     # -7 - 7    (cm)
/oscilloscope/triggerLevel  # -3.6 - 3.6  (cm)
/oscilloscope/couplingCh1   # 0 AC, 1 Gnd, 2 DC
/oscilloscope/couplingCh2   # 0 AC, 1 Gnd, 2 DC
/oscilloscope/intensity     # 0 - 10  (0 = apagado)
/oscilloscope/focus         # 0 - 10  (5 = enfocado)
/oscilloscope/invert        # 0 - 1   (CH2 Inv)
/oscilloscope/magnifier     # 0 ×1, 1 ×10
/oscilloscope/brightLine    # 0 puesta, 1 quitada (botón metido: «Off»)
/oscilloscope/slope         # 0 subida (+), 1 bajada (−)
/oscilloscope/triggerCh1    # 0 - 1   botones de la fuente de disparo: solo CH2 metido, CH2;
/oscilloscope/triggerCh2    # 0 - 1   los dos, Ext (nada enchufado); si no, CH1
/oscilloscope/triggerAc     # 0 - 1   metido, disparo en alterna; con DC también metido,
/oscilloscope/triggerDc     # 0 - 1   disparo de TV
```

**Ejemplo:** `/SynthiGME/oscilloscope/timebase 6` (2 ms/cm)

### 17. Teclados (`/keyboard/{upper|lower}/...`)

2 teclados: `upper` (superior, 5 octavas) y `lower` (inferior, 5 octavas).

```
/keyboard/{side}/pitchSpread    # 0 - 10  (rango de afinación)
/keyboard/{side}/velocityLevel  # -5 - 5  (pulsación, bipolar: de -5 V lenta a +5 V rápida)
/keyboard/{side}/gateLevel      # -5 - 5  (nivel de envelope trigger)
/keyboard/{side}/retrigger      # 0 o 1   (0 = Key Release, arriba; 1 = Key Release or New Pitch, abajo)
/keyboard/{side}/noteOn         # [nota, velocity] (Int array, nota MIDI 36-96: las 61 teclas)
/keyboard/{side}/noteOff        # nota            (Int, nota MIDI 36-96)
```

**Ejemplo:** `/SynthiGME/keyboard/upper/pitchSpread 5.0`
**Ejemplo nota:** `/SynthiGME/keyboard/lower/noteOn 60 100`

### 18. Inversor (`/invertor/...`)

Módulo único: el Invertor/Buffer del panel 4.

```
/invertor/gain          # -5 - 5   (-5, del revés; 0, nada; 5, igual que entra)
/invertor/offset        # -5 - 5   (de -12 a +12 V, sumados a la entrada)
```

**Ejemplo:** `/SynthiGME/invertor/gain 2.0`

### 19. Joysticks (`/joy/{1-2}/...`)

2 joysticks (1=izquierdo, 2=derecho). Cada uno con pad XY y knobs de rango.

```
/joy/{n}/positionX      # -1 - 1 (posición normalizada del pad)
/joy/{n}/positionY      # -1 - 1 (posición normalizada del pad)
/joy/{n}/rangeX         # 0 - 10 (rango del eje X)
/joy/{n}/rangeY         # 0 - 10 (rango del eje Y)
```

**Ejemplo:** `/SynthiGME/joy/1/positionX 0.5`

### 20. Digital Sequencer 1000 (`/seq/...`)

Secuenciador digital único (basado en Z80). Memoria de 1024 eventos con 6 pistas de voltaje (A-F, 0-7V, DAC 8-bit) y 4 pistas de key/gate. 11 knobs, 8 switches de grabación y 8 botones de transporte.

**Knobs (float, continuo):**

Los knobs de voltaje (A-F) escalan la salida de cada pista: `output = memoryValue × knob/9` (a 9 devuelven lo grabado). Los knobs de key son bipolares: `output = keyState × knobValue`.

```
/seq/clockRate          # 0 - 10 (frecuencia del clock interno, exponencial 0.1-50 Hz)
/seq/voltageA           # 0 - 10 (nivel de salida pista A)
/seq/voltageB           # 0 - 10 (nivel de salida pista B)
/seq/voltageC           # 0 - 10 (nivel de salida pista C)
/seq/voltageD           # 0 - 10 (nivel de salida pista D)
/seq/voltageE           # 0 - 10 (nivel de salida pista E)
/seq/voltageF           # 0 - 10 (nivel de salida pista F)
/seq/key1               # -5 - 5 (nivel de salida key 1, bipolar)
/seq/key2               # -5 - 5 (nivel de salida key 2, bipolar)
/seq/key3               # -5 - 5 (nivel de salida key 3, bipolar)
/seq/key4               # -5 - 5 (nivel de salida key 4, bipolar)
```

**Switches (int, 0|1):**

Controlan qué pistas se graban. Dos conversores A/D compartidos: A, C y E graban de voltageACE; B, D y F, de voltageBDF. Los nombres cdKey2 y efKey3 son históricos: no tocan D ni F. Activar varios permite overdubbing selectivo.

```
/seq/abKey1             # 0|1 (graba pistas A, B y Key 1)
/seq/b                  # 0|1 (graba solo pista B)
/seq/cdKey2             # 0|1 (graba la pista C y Key 2)
/seq/d                  # 0|1 (graba solo pista D)
/seq/efKey3             # 0|1 (graba la pista E y Key 3)
/seq/f                  # 0|1 (graba solo pista F)
/seq/key4Sw             # 0|1 (graba Key 4; sufijo Sw para evitar colisión con knob key4)
/seq/runClock           # 0|1 (0: no cuenta ningún clock, ni el de dentro ni uno de fuera)
```

**Botones (trigger, sin valor):**

```
/seq/masterReset        # trigger (reset total: counter a 0, stop, limpia outputs)
/seq/runForward         # trigger (inicia avance automático)
/seq/runReverse         # trigger (inicia retroceso automático)
/seq/stop               # trigger (detiene el transporte)
/seq/resetSequence      # trigger (counter a 0 sin cambiar estado de transporte)
/seq/stepForward        # trigger (avanza 1 posición, graba si switches activos)
/seq/stepReverse        # trigger (retrocede 1 posición, graba si switches activos)
/seq/testOP             # trigger (modo test: todas las salidas al máximo, display "CAll")
```

**Routing en matrices:**

El secuenciador requiere parcheo explícito entre su salida de clock y su entrada de clock para que funcione, igual que en el hardware real.

| Matriz | Función | Filas/Columnas |
|--------|---------|----------------|
| Panel 5 (Audio) | Salidas | Filas 87 (key4), 88 (clock) |
| Panel 5 (Audio) | Entradas transporte | Cols 51 (clock), 52 (reset), 53 (forward), 54 (reverse), 55 (stop) |
| Panel 6 (Control) | Salidas CV | Filas 100-110 (voltageA-F, key1-4, clockRate) |
| Panel 6 (Control) | Entradas grabación | Cols 60 (voltageACE), 61 (voltageBDF), 62 (key) |

**Ejemplo patching:** Para que el clock interno avance el secuenciador, parchear pin fila 88 × col 51 en Panel 5.

**Ejemplo OSC:** `/SynthiGME/seq/clockRate 7.5`

---

### 21. Pitch to Voltage Converter (`/pvc/...`)

Convertidor Pitch-a-Voltaje (placa PC-25). Detecta la frecuencia fundamental de una señal de audio y genera un voltaje de control proporcional (1V/Octava).

**Knobs (float, continuo):**

```
/pvc/range              # 0 - 10 (Pitch Spread)
```

A 0 no sale nada, a 5 media octava por octava y a 10 una por una. 0 V son 320 Hz.

**Routing en matrices:**

| Matriz | Función | Fila/Columna |
|--------|---------|--------------|
| Panel 5 (Audio) | Entrada audio | Col 50 |
| Panel 6 (Control) | Salida CV (1V/Oct) | Fila 121 |

**Ejemplo OSC:** `/SynthiGME/pvc/range 5.0`

---

### 22. Envelope Followers (`/follower/{1-2}/...`)

Seguidores de envolvente (plano D100-14): rectificador logarítmico de diodos
seguido de un diferencial con dos polos (~33 y ~41 Hz). Salida en voltaje de
control, ~0,9 V por cada 6 dB de la entrada.

```
/follower/{n}/range     # 0 - 10 (0 invierte, 5 anula la salida, 10 salida plena)
```

**Routing en matrices:**

| Matriz | Función | Fila/Columna |
|--------|---------|--------------|
| Panel 5 (Audio) | Entrada | Cols 48, 49 |
| Panel 6 (Control) | Salida CV | Filas 92, 93 |

**Ejemplo OSC:** `/SynthiGME/follower/1/range 8.0`

---

### 23. Frecuencímetro (`/freqMeter/...`)

Módulo único. Los dos selectores del «FREQUENCY - COUNTER - TIMER» del panel 2,
por su posición (enteros).

```
/freqMeter/function     # 0 Frequency, 1 Period, 2 Frequency ratio, 3 Time interval,
                        # 4 Unit counter, 5 Osc frequency
/freqMeter/range        # 0: 0,01 s / 1 ciclo, 1: 0,1 s / 10, 2: 1 s / 100, 3: 10 s / 1000
```

**Routing en matrices:**

| Matriz | Función | Fila/Columna |
|--------|---------|--------------|
| Panel 5 (Audio) | Entrada | Col 56 |

La lectura no se envía por OSC.

**Ejemplo:** `/SynthiGME/freqMeter/range 2`

### 24. Voltímetros (`/voltmeter/{1-8}/...`)

El interruptor de cada uno de los ocho del panel 4: qué mide.

```
/voltmeter/{n}/mode     # 0 nivel de señal, 1 tensión de control
```

Lo que marca la aguja no se envía por OSC.

**Ejemplo:** `/SynthiGME/voltmeter/3/mode 1`

---

## Mecanismo Anti-Loop

Para evitar bucles infinitos cuando un mensaje OSC recibido dispara un nuevo envío:

1. Cada mensaje incluye implícitamente un origen (`source`)
2. Los cambios con `source === 'osc'` NO se reenvían
3. Solo cambios con `source === 'local'` (interacción de usuario) se envían

```javascript
// Pseudocódigo del flujo
onKnobChange(value, source = 'local') {
  updateAudio(value);
  updateUI(value);
  
  if (source !== 'osc' && oscEnabled && oscSend) {
    oscBridge.send(address, value);
  }
}

onOscMessage(address, value) {
  if (oscEnabled && oscReceive) {
    const control = findControl(address);
    control.setValue(value, 'osc'); // source = 'osc' evita reenvío
  }
}
```

---

## Historial de deshacer

Lo que llega se puede deshacer, igual que lo que se toca aquí. Una rampa es un solo paso: se apunta cuando pasa
medio segundo sin mensajes. Lo que se toque aquí entretanto es otro paso. Con el MIDI pasa lo mismo.

---

## Sincronización Inicial

### Fase 1 (Implementación actual)
- Solo cambios futuros se sincronizan
- Cada instancia mantiene su estado al conectarse

### Fase 2 (Planificado)
- Opción de solicitar estado completo de otra instancia
- Mensaje especial: `/sync/request` y `/sync/full`
- Requiere mecanismo de selección de fuente

---

## Integración con SuperCollider

### Configuración en SynthiGME

1. Abrir **Ajustes → OSC**
2. Encender **Activar OSC**
3. En la sección SuperCollider:
   - **Enviar a SuperCollider**: Activa el envío de mensajes a SC (127.0.0.1:57120)
   - **Recibir desde SuperCollider**: Permite que SC controle SynthiGME

### Código para SuperCollider

#### Recibir mensajes de SynthiGME

```supercollider
// Monitor simple de mensajes OSC
(
thisProcess.removeOSCRecvFunc(~synthiGMEfunc);

~synthiGMEfunc = { |msg, time, addr|
    var path = msg[0].asString;
    if(path.contains("SynthiGME")) {
        "% → % %".format(time.round(0.01), msg[0], msg[1..]).postln;
    };
};

thisProcess.addOSCRecvFunc(~synthiGMEfunc);
"═══ SynthiGME Monitor activo (puerto %) ═══".format(NetAddr.langPort).postln;
)

// Para detener:
// thisProcess.removeOSCRecvFunc(~synthiGMEfunc);
```

#### Monitor detallado

```supercollider
(
thisProcess.removeOSCRecvFunc(~synthiGMEfunc);

~synthiGMEfunc = { |msg, time, addr|
    var path = msg[0].asString;
    if(path.contains("SynthiGME")) {
        var parts = path.split($/);
        var module = parts[2] ? "?";
        var param = parts[3] ? "?";
        var value = msg[1];
        
        "% | %-12s %-15s = %".format(
            time.round(0.01),
            module,
            param,
            value.round(0.001)
        ).postln;
    };
};

thisProcess.addOSCRecvFunc(~synthiGMEfunc);
"═══════════════════════════════════════════════".postln;
"  SynthiGME OSC Monitor activo".postln;
"  Puerto: %".format(NetAddr.langPort).postln;
"═══════════════════════════════════════════════".postln;
)
```

#### Enviar mensajes a SynthiGME

SynthiGME escucha en el grupo multicast `224.0.1.1:57121`:

```supercollider
// Crear NetAddr para multicast
~synthi = NetAddr("224.0.1.1", 57121);

// ─── Control de módulos ───
~synthi.sendMsg('/SynthiGME/osc/1/frequency', 5.0);
~synthi.sendMsg('/SynthiGME/osc/1/sinelevel', 7.5);
~synthi.sendMsg('/SynthiGME/osc/1/range', "hi");
~synthi.sendMsg('/SynthiGME/filter/2/frequency', 3.0);
~synthi.sendMsg('/SynthiGME/reverb/mix', 4.0);

// ─── Conexiones en matrices ───
// Conectar Osc 1 sine+saw → Out 1 con pin blanco
~synthi.sendMsg('/SynthiGME/audio/osc/1/sinSaw/Out/1', "WHITE");

// Conectar Joystick L eje Y → Osc 1 freq CV con pin gris (precisión)
~synthi.sendMsg('/SynthiGME/cv/joy/L/y/Freq/1', "GREY");

// Desconectar
~synthi.sendMsg('/SynthiGME/audio/osc/1/sinSaw/Out/1', 0);

// Alias de coordenadas (compatibilidad con SuperCollider original)
~synthi.sendMsg('/SynthiGME/audio/91/36', "WHITE");  // ≡ osc/1/sinSaw/Out/1
```

#### Automatización desde SC

```supercollider
// Ejemplo: LFO controlando frecuencia del oscilador 1
(
~synthi = NetAddr("224.0.1.1", 57121);

fork {
    var freq = 0;
    loop {
        freq = (sin(thisThread.seconds * 0.5) + 1) * 5; // 0-10
        ~synthi.sendMsg('/SynthiGME/osc/1/frequency', freq);
        0.05.wait;
    };
};
)
```

### Notas técnicas

- **Puerto SC por defecto**: 57120 (sclang recibe aquí)
- **Puerto SynthiGME**: 57121 (grupo multicast)
- **Cortafuegos**: para que entre lo que mandan otros aparatos, ese puerto (UDP) ha de estar abierto. En Ubuntu con `ufw`: `sudo ufw allow 57121/udp`
- Los valores OSC usan escala real (0-10, -5 a 5), no normalizada (0-1)
- SC debe enviar al grupo multicast para que SynthiGME reciba

---

## Testing con SuperCollider

Para verificar que la implementación funciona, usar este código en SuperCollider:

```supercollider
// ─── Test de módulos ───
OSCdef(\synthiTest, { |msg, time, addr|
    "Recibido: % desde %".format(msg, addr).postln;
}, '/SynthiGME/osc/1/frequency');

n = NetAddr("224.0.1.1", 57121);
n.sendMsg('/SynthiGME/osc/1/frequency', 5.0);

// ─── Test de matrices ───
// Conectar Osc 1 sine+saw → Out 1 con pin blanco
n.sendMsg('/SynthiGME/audio/osc/1/sinSaw/Out/1', "WHITE");

// Conectar Joystick L eje Y → Osc 1 freq CV con pin gris
n.sendMsg('/SynthiGME/cv/joy/L/y/Freq/1', "GREY");

// Desconectar
n.sendMsg('/SynthiGME/audio/osc/1/sinSaw/Out/1', 0);
```

---

## Archivos de Implementación

```
electron/
├── main.cjs                    # Proceso principal, inicializa OSC server
├── preload.cjs                 # Expone oscAPI al renderer
└── oscServer.cjs               # Servidor UDP OSC

src/assets/js/
└── osc/
    ├── oscBridge.js             # API unificada para renderer
    ├── oscAddressMap.js         # Mapeo de direcciones OSC a controles
    ├── oscOscillatorSync.js     # Sincronización de osciladores (Panel 3)
    ├── oscInputAmplifierSync.js # Sincronización de input amplifiers (Panel 2)
    ├── oscOutputChannelSync.js  # Sincronización de output channels (Panel 7)
    ├── oscNoiseGeneratorSync.js # Sincronización de noise generators (Panel 3)
    ├── oscJoystickSync.js       # Sincronización de joysticks (Panel 7)
    ├── oscKeyboardSync.js       # Sincronización de teclados (Panel 4)
    ├── oscRandomCVSync.js       # Sincronización de random CV generator (Panel 3)
    ├── oscRingModSync.js        # Sincronización de ring modulators (Panel 1)
    ├── oscReverbSync.js         # Sincronización de spring reverb (Panel 1)
    ├── oscMandosSync.js         # Filtros (Panel 1), banco de octavas (Panel 2) y voltímetros (Panel 4)
    └── oscMatrixSync.js         # Sincronización de matrices audio/control + PWM

tests/
└── osc/
    ├── oscAddressMap.test.js
    ├── oscControlSync.test.js
    ├── oscKeyboardSync.test.js
    ├── oscMandosSync.test.js
    ├── oscMatrixSync.test.js
    ├── oscOscillatorSync.test.js
    ├── oscRandomCVSync.test.js
    ├── oscReverbSync.test.js
    ├── oscRingModSync.test.js
    └── oscServer.test.js
```

---

## Dependencias

### Electron (producción)

```json
{
  "dependencies": {
    "osc": "^2.4.4"
  }
}
```

### Browser/PWA (futuro)

Requiere servidor bridge externo con WebSocket.

---

## Referencias

- [Especificación OSC](https://opensoundcontrol.stanford.edu/spec-1_0.html)
- [Librería osc.js](https://github.com/colinbdclark/osc.js)
- [SynthiGME SuperCollider](https://github.com/mesjetiu/SynthiGME) - Implementación original

---

## Historial de Cambios

| Versión | Fecha | Cambios |
|---------|-------|---------|| 0.4.0 | 2026-02-26 | PWM como destino de matriz audio (`/audio/.../PWM/{1-6}`), `oscMatrixSync.js` para sincronización de matrices |
| 0.3.0 | 2026-02-18 | Nuevo protocolo semántico para matrices (`/audio/`, `/cv/`): direcciones legibles con convención minúsculas→Mayúscula (source→Dest), valores por color de pin con resistencias reales, formato alternativo ganancia+tolerancia, alias de coordenadas Synthi para compatibilidad SC || 0.2.0 | 2026-02-17 | OSC sync para input amplifiers, output channels, noise generators y joysticks |
| 0.1.0 | 2026-01-27 | Documentación inicial, claves OSC de SuperCollider |
