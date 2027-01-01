# Lo que el Synthi pide al navegador

El primer trozo del motor en C++ (N1 de `MOTOR-NATIVO.md`): el apuntador, la lista, el formato, y dos grabaciones que repetidas suenan como la web.

- `apuntar.js`: envuelve el audio del navegador, deja pasar todo y lo apunta. No toca `src/`.
- `lista.mjs <carpeta>`: abre la web en Chromium y la toca: los 14 sonidos, mandos de tope a tope, 150 acciones al azar con semilla, apagar y encender.
- `formato.js`: lee las órdenes y da error con lo que esté fuera de la lista. Su test, `tests/motor/apunta.test.js`.
- `grabaciones/`: las órdenes de `organo` (16 s) y `dos-voces` (14 s) tocados en la web, con notas, mandos girando y pines quitados y puestos. Su test, sin navegador, `tests/motor/grabaciones.test.js`.
- `repetir.mjs <grabación> <salida.f32>`: **contra esto se compara el motor nuevo**. Repite una grabación en Chromium sin tarjeta y sin la web, con los worklets de hoy. Desde otro guion, `repetir(texto)` da los dos canales, y `comparar` (`grabacion.js`), los dB.
- `grabar.mjs <sonido> <carpeta> [--guardar]`: toca un guion en la web, lo graba, hace las comparaciones de abajo y solo lo guarda si pasan. Para otro sonido se añade su guion en `GUIONES`. Los `lazo-…`, con lazos en la matriz, no: Chromium no los corta siempre por el mismo sitio, y se graban y comparan con `tests/motor/lazos.comparar.mjs`.
- `llevar.js`: la web con el sonido sin tarjeta y los relojes de la página a su compás. `azar.js`: `Math.random` con semilla, uno por módulo.
- `uniones.mjs <grabación>`: piezas en marcha, mezclas de canales y lazos.

## Lo que hay fuera de lo previsto

Una pasada, 30-dic-2026: 13 930 líneas, y ninguna que el formato no sepa decir. El supuesto se sostiene, con esto de más:

| Qué | Propuesta |
|---|---|
| **`cancelScheduledValues`**, 2 826 veces: va delante de casi cada cita | una cita más, para N2 |
| **`AnalyserNode`**, 8, leídos 3 008 veces con `getFloatTimeDomainData` | ya estaba previsto; en el motor, cada lectura pide la siguiente y llega en una hoja (`analizador.h`) |
| **Entra señal en cinco parámetros de worklet**: `synth-oscillator.detune` y `pulseWidth`, `synthi-filter.cutoffControl`, `spring-reverb.mixControl`, `slew-limiter.slewCV` | N2: el valor del parámetro más la suma de lo que le llega, en mono |
| **Conectar lo ya conectado**, 16 veces | el navegador no hace nada; el contexto de mentira, tampoco |
| **Soltar** de tres maneras: todo, de un nodo, de un nodo y una salida | el contexto de mentira lleva la cuenta y manda cada unión suelta |
| **Las copias de `utils/calentar.js`**: módulos de más al encender | en el motor nuevo no hacen falta |
| **El `OfflineAudioContext` de `core/lazos.js`**, para saber si el navegador calla los lazos | el de mentira contesta que no |
| **`ui/easterEgg.js`** (leído, no pasado): osciladores, convolución, rampas, compresor | se queda en el navegador, con su propio contexto |

Se lee mucho: `currentTime` (6 484 veces), `state` y el valor de los parámetros. El de mentira ha de contestarlo sin preguntar al motor.

## Cuántas cosas

Creadas en toda la pasada, incluidas las copias de calentar: 468 `GainNode`, 28 `WaveShaperNode`, 8 `BiquadFilterNode` (`bandpass`), 8 `AnalyserNode`, 4 `ChannelSplitterNode`, 4 `DelayNode`, 3 `ConstantSourceNode`, 1 `ChannelMergerNode`. Worklets, con sus entradas, salidas y canales: `synth-oscillator` 14 (1>2), `output-channel` 11 (2>4), `synthi-filter` 8 (1>1), `envelope-shaper` 6 (8>2), `noise-generator` 4 (0>1), `ring-modulator` 3 (2>1), `sequencer` 2 (8>1, de 13 canales), `keyboard` 2 (0>1, de 3 canales), `echo-adl` 2 (1>1), y uno de `spring-reverb`, `random-cv` (0>3), `pitch-to-voltage-converter`, `slew-limiter` y `scope-capture` (2>1).

Sin recoger por el navegador a la vez: 159 nodos al abrir, 297 al final. La tanda mayor, 1 166 órdenes.

Propiedades: `channelCount` 1 con `channelCountMode` `explicit` en oscilador, canal de salida, envolvente, secuenciador y conversor; la salida, a 2 canales y `speakers`; `curve`, `type` y `fftSize`.

## Los parámetros

| Parámetro | `value=` | `setValueAtTime` | `setTargetAtTime` | `cancelScheduledValues` | Le entra señal |
|---|---|---|---|---|---|
| `BiquadFilterNode.Q` | 8 |  |  |  |  |
| `BiquadFilterNode.frequency` | 8 |  |  |  |  |
| `ConstantSourceNode.offset` | 3 | 45 |  | 45 |  |
| `DelayNode.delayTime` | 4 |  |  |  |  |
| `GainNode.gain` | 445 | 215 | 127 | 248 |  |
| `echo-adl.delayCV` | 2 | 1 | 3 |  |  |
| `echo-adl.level` | 2 | 5 | 4 | 4 |  |
| `echo-adl.mixCV` | 2 | 1 | 3 |  |  |
| `noise-generator.colour` | 4 | 15 | 8 | 13 |  |
| `noise-generator.level` | 4 | 22 | 8 | 20 |  |
| `output-channel.abierto` | 11 | 516 | 9 | 513 |  |
| `output-channel.fader` | 11 | 458 | 99 | 455 |  |
| `output-channel.filtro` | 11 | 457 | 100 | 454 |  |
| `output-channel.pan` | 11 | 579 | 103 | 498 |  |
| `pitch-to-voltage-converter.spread` | 1 | 4 |  | 4 |  |
| `random-cv.key` | 1 | 9 | 1 | 9 |  |
| `random-cv.mean` | 1 | 8 |  | 8 |  |
| `random-cv.variance` | 1 | 8 |  | 8 |  |
| `random-cv.voltage1` | 1 | 8 |  | 8 |  |
| `random-cv.voltage2` | 1 | 8 |  | 8 |  |
| `ring-modulator.level` | 3 | 26 |  | 26 |  |
| `slew-limiter.slewCV` | 1 |  |  |  | 1 |
| `spring-reverb.level` | 1 | 25 |  | 25 |  |
| `spring-reverb.mixControl` | 1 | 29 |  | 29 | 1 |
| `synth-oscillator.detune` |  |  |  |  | 16 |
| `synth-oscillator.frequency` | 14 | 139 | 7 | 85 |  |
| `synth-oscillator.maxFrequency` | 12 | 137 |  |  |  |
| `synth-oscillator.minFrequency` | 12 | 137 |  |  |  |
| `synth-oscillator.pulseLevel` | 14 | 105 | 6 | 51 |  |
| `synth-oscillator.pulseWidth` | 12 | 7 | 51 | 7 | 1 |
| `synth-oscillator.sawLevel` | 14 | 109 | 6 | 55 |  |
| `synth-oscillator.sinMano` |  | 16 |  |  |  |
| `synth-oscillator.sineLevel` | 14 | 133 | 7 | 81 |  |
| `synth-oscillator.symmetry` | 12 | 54 |  |  |  |
| `synth-oscillator.triLevel` | 14 | 117 | 7 | 66 |  |
| `synthi-filter.cutoffControl` | 8 | 40 | 9 | 38 | 16 |
| `synthi-filter.level` | 8 | 36 | 9 | 34 |  |
| `synthi-filter.response` | 8 | 36 | 9 | 34 |  |

## Los mensajes

`deGolpe` acompaña a cualquiera mientras se abre algo. De los que llevan muchos campos, los cinco primeros.

| Worklet | Mensajes de ida: tipo(campos) |
|---|---|
| `scope-capture` | setDormant(dormant), settings(settings.power,settings.mode,settings.ch1.gain,settings.ch1.coupling,settings.ch1.position) |
| `output-channel` | enableMeter, avisaQuieto(turno), stop |
| `envelope-shaper` | setMode(value), setDelay(value), setAttack(value), setDecay(value), setSustain(value), setRelease(value), setEnvelopeLevel(value), setSignalLevel(value), gate(value), avisaQuieto(turno), stop, setMode(value,deGolpe), setAttack(value,deGolpe), setSustain(value,deGolpe), setRelease(value,deGolpe), setEnvelopeLevel(value,deGolpe), setDecay(value,deGolpe), setSignalLevel(value,deGolpe) |
| `sequencer` | setClockRate(value), setKnob(value,knob), setSwitch(value,switch), setRunClock(value), setMemoria(paso,datos,tanda), setKnob(knob,value), button(value), setDormant(value), avisaQuieto(turno), stop, setClockRate(value,deGolpe), setKnob(value,knob,deGolpe), setSwitch(value,switch,deGolpe), setRunClock(value,deGolpe), button(value,deGolpe), setMemoria(paso,datos,tanda,deGolpe), setPapel(papel,marcha.paso,marcha.transporte,marcha.desborde,marcha.salida), setDormant(value,deGolpe) |
| `synth-oscillator` | setDormant(dormant), stop, deGolpe(si) |
| `noise-generator` | setDormant(dormant), stop, setDormant(dormant,deGolpe) |
| `synthi-filter` | setDormant(dormant), stop, setDormant(dormant,deGolpe) |
| `echo-adl` | setDormant(dormant), stop, setDelay(value,deGolpe), setMix(value,deGolpe), setFeedback(value,deGolpe), setDormant(dormant,deGolpe) |
| `keyboard` | setPitchSpread(value), setVelocityLevel(value), setGateLevel(value), setRetrigger(value), setMemoria(teclas,nota,velocidad), noteOn(note,velocity), noteOff(note), setMemoria(teclas,nota,velocidad,deGolpe), setDormant(dormant,deGolpe), setPitchSpread(value,deGolpe), setVelocityLevel(value,deGolpe), setGateLevel(value,deGolpe), setRetrigger(value,deGolpe), setDormant(dormant) |
| `random-cv` | setDormant(dormant,deGolpe), setDormant(dormant) |
| `spring-reverb` | setDormant(dormant,deGolpe) |
| `ring-modulator` | setDormant(dormant,deGolpe), setDormant(dormant) |
| `pitch-to-voltage-converter` | setDormant(dormant,deGolpe) |
| `slew-limiter` | setRate(value,deGolpe), setDormant(dormant,deGolpe), setDormant(dormant) |

| Aviso de vuelta | Veces | Campos |
|---|---|---|
| `sequencer marcha` | 198 | paso: number, transporte: number, desborde: boolean, salida: number, vista: number |
| `output-channel meter` | 2144 | peak: number, rms: number, signal: number, dc: number |
| `envelope-shaper quieto` | 26 | turno: number |
| `sequencer quieto` | 57 | turno: number |
| `output-channel quieto` | 20 | turno: number |
| `sequencer reset` | 11 | value: number, text: string |
| `envelope-shaper active` | 238 | value: boolean |
| `sequencer tick` | 329 |  |
| `sequencer counter` | 154 | value: number, text: string |
| `sequencer testMode` | 2 | value: boolean |
| `sequencer overflow` | 17 | value: boolean |

## El formato

Texto, una orden por línea, palabras separadas por un espacio. Primera línea: `motor 1 <frecuencia> <bloques>`. Los números, como los escribe JavaScript: se leen exactos. `<param>` es `12.gain`; la salida del sistema es el nodo 0.

| Línea | Qué |
|---|---|
| `@ b` | empieza una tanda: lo que sigue entra junto, al empezar el bloque `b` de 128 |
| `d k f32 base64` | datos (`f32`, `f64`, `u8`, `i32`, `u32`), una sola vez; luego se nombran `#k` |
| `n id Pieza clave=valor…` | nace una pieza, con los valores de fábrica del navegador |
| `n id worklet nombre entradas salidas canales clave=valor…` | nace un módulo; `canales`, `1,1` o `-`; lo demás, sus `processorOptions` aplanadas (`a.b.0=…`) |
| `v id propiedad valor` | una propiedad |
| `p <param> valor` | su valor, ya |
| `e <param> cita …` | una cita, con los argumentos del navegador |
| `+ id salida id entrada`, `+ id salida <param>` | unir; con `-`, soltar justo eso |
| `s id start t` | arrancar o parar una fuente |
| `m id clave=valor…` | un mensaje, aplanado |
| `k resume` | el contexto: `resume`, `suspend`, `close` |
| `x id` | se tira: la página la ha olvidado y ya no se puede oír. Las dos grabaciones, que son de antes, no la traen |

Una tanda es una tarea de JavaScript con sus promesas. Abrir un sonido puede ser más de una: si han de entrar juntas, el contexto de mentira las guarda hasta el final del gesto.

## El contexto de mentira

`motor/contexto.js` (N7a): las clases de Web Audio que usa el Synthi, sin navegador debajo. Lo demás de Web Audio da error diciendo qué es; `setSinkId`, `sinkId` y `playbackStats` no están y no dan error, porque la web pregunta antes si existen.

- **Cuándo se tira una pieza**: cuando la página la ha olvidado (`FinalizationRegistry`: ya nadie la puede volver a unir) y, además, nada suyo va a ningún sitio, o no tiene memoria y nada le llega. Un retardo, un filtro, un módulo o una fuente que siguen unidos no se tiran aunque estén olvidados: podrían estar sonando.
- **Leer un parámetro** da el valor de la última muestra calculada, con sus citas y dentro de sus topes. No imita: que Chromium deja quieto el valor mientras la pieza no va a la salida (aquí sigue su curso), ni que redondea una cita en marcha bloque a bloque (aquí, de una vez).
- **Los parámetros de cada módulo** los saca cargando su worklet en la página, sin crearlo.
- **La prueba**: `node motor/contexto.probar.mjs <sonido> <carpeta>`: la web de verdad con él, y el motor en C++ detrás, a pasos de 8 bloques, contestando sus avisos. Con `abrir`, 200 sonidos abiertos seguidos y las piezas que quedan.

## Las grabaciones, comprobadas

30-dic-2026, Chromium. La regla, puesta antes: −100 dB del pico o menos.

| | `organo` | `dos-voces` |
|---|---|---|
| La grabación repetida, contra la web | −130,0 dB | idéntica |
| La web sin apuntador, contra con él | −130,0 dB | idéntica |
| La web sin apuntador, dos veces | −130,0 dB | idéntica |
| Quitada una nota de la grabación | +1,0 dB | −16,2 dB |
| Movida una nota un bloque | +3,9 dB | −10,4 dB |
| Tamaño, comprimida | 10 KB | 8 KB |

- **El apuntador no cambia el sonido**: con él y sin él se separan lo mismo que la web de sí misma.
- **`organo` no sale idéntico ni a sí mismo**: el último bit cambia de una vez a otra. Lo más probable es que Chromium sume en distinto orden lo que llega a una misma entrada (seis osciladores a la envolvente); no se ha comprobado. Al motor nuevo no se le puede pedir ahí más de unos −130 dB.
- **`viento` (18 s, 1-ene-2027) no se repite en la web**: dos pasadas suyas se separan −33,8 dB del pico; la grabación repetida, −38,9. Es el orden en que se suman los cables: de 60 órdenes al azar en el motor (`lector <grabación> <sale.f32> <baraja>`), la 12 sale idéntica, muestra a muestra, a una pasada de la web, y la 10 y la 56, a otra. Por eso aquí la comparación con la web **no aprueba ni suspende: es un aviso**, con sus dos cifras (el motor contra la web, y la web contra la web), y así lo dice `grabar.mjs`. Los −100 dB se quedan para los sonidos en que la web sí se repite. Lo que aprueba es el plan de pruebas (`tests/motor/sonidos.test.js`).
- «Mover» mueve la tanda entera de esa nota.
- **Ninguno de los dos lleva módulos con azar.** La semilla está puesta, pero no la ha probado ningún sonido: queda para el primero que lleve ruido, filtro o eco (N4 y N9). El motor en C++ ha de sacar los números de `azar.js`.
- La web, al abrir, hace copias de módulos para calentarse: se cortan antes de grabar, como al tocar algo, para que `organo` no pida módulos que no usa.
- Los relojes: la web se para cada 8 bloques (21 ms), así que las órdenes caen siempre en un bloque múltiplo de 8.

## Qué hay en marcha

Lo que llega a la salida, por donde sea, en las dos grabaciones:

| | `organo` | `dos-voces` |
|---|---|---|
| Módulos | 10: 6 osciladores, teclado, envolvente, reverberación, canal | 8: 2 osciladores, 2 teclados, 2 envolventes, 2 canales |
| Piezas | 53: 47 `GainNode`, 4 `WaveShaperNode`, 1 `ChannelSplitterNode`, 1 `ChannelMergerNode` | 43: 36, 4, 2 y 1 |
| Uniones | 75 | 59 |
| Lazos | ninguno | ninguno |

- **Nacen más de los que suenan** (en total, unos 200 nodos): todos los de la web al abrir, también filtros, ruido o secuenciador. El motor que repita `organo` ha de saber crearlos, o dejarlos pasar sin hacer nada mientras no lleguen a la salida.
- **El secuenciador llega a la salida, dormido, hasta el bloque 136** (al abrir el sonido).
- **Mezclas de canales, solo a la salida del sistema**: de 1 a 2, varios `GainNode`; y de 13 a 2, el del secuenciador, hasta ese bloque. Todo lo demás va de mono a mono, y el estéreo lo hace el `ChannelMergerNode`. Ninguna de 2 a 1.

## Lo que falta

- **Las mezclas, los lazos y el recuento de los otros 12 sonidos**, y del peor: aquí solo están estos dos. Los lazos de la matriz, con los módulos que ya están en C++, los tienen los guiones `lazo-…` (N3i, `motor/LEEME.md`).
- **Lo que no ha creado nadie**: seguidor de envolvente, frecuencímetro, micrófonos, grabar a fichero y el multicanal del escritorio. Se apuntan en N11, N14, N15 y N16.
