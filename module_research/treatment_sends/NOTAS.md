# Envíos y retornos externos (planos D100-10 y D100-12)

**Fuente: `Synthi 100 Technical Manual`, secciones 1, 6 y 8, y los planos
D100-10 C1 (esquema de los envíos, PDF 39), D100-10 W1 (su cableado, PDF 90),
D100-12 C1 (el amplificador de entrada, que es también el retorno, PDF 41),
D100-12 W1/1 (cableado de las entradas, PDF 91) y D100-12 W1/2 (cableado de
los retornos, PDF 92)**, y D100-12 W1/3 (cableado de los joysticks, PDF 93), leídos a vista el 18 y el 24-dic-2026; la transcripción
afinada está en el repo privado (`transcripciones/manual_tecnico_1982.md`).
Ver `../README.md` para dónde está el manual.

**Implementado el 18-dic-2026**: mandos, ganancias y matriz, y el «equipo
externo» como canales físicos de Ajustes de Audio. Código:
`modules/treatment.js`, `configs/modules/treatment.config.js`, el ruteo en
`core/engine.js`, `audioSetup.js` y `ui/audioSettingsModal.js`. Tests:
`tests/modules/treatment.test.js`, `tests/ui/treatmentRouting.test.js` y los
de blueprint, enrutado, dormancia, patches y OSC. Comprobación en Chromium:
`scripts/tools/comprobar-envios.mjs`; demos: `scripts/tools/demos-envios.mjs`.

## Cuántos son: cuatro y cuatro

El folleto de 1971 decía cuatro, y el D100 lo confirma por tres caminos:

- **Cableado de los envíos (D100-10 W1)**: dos placas PC-10 («2 PER P.C.B.»),
  NODE 1-4, LEVEL 1-4 y CANNON PLUG 1-4.
- **Cableado de los retornos (D100-12 W1/2)**: una placa de cuatro
  amplificadores, CANNON SOCKET 1-4, LEVEL 1-4 y O/P NODES 1-4.
- **Distribución de los racks (PDF 28, OCR)**: «TREATMENT SENDS 1&2 PC-10»,
  «TREATMENT SENDS 3&4 PC-10» y «EXT RETURNS PC-12».

Y en la serigrafía del panel 5 (`design/panels/Matrices/rotulos_panel5.json`):

| Matriz | Rótulo | Número | Qué es |
|---|---|---|---|
| Panel 5 (audio) | columnas «EXTERNAL TREATMENT SEND DEVICES» 1-4 | 44-47 | SEND NODE de cada envío |
| Panel 5 (audio) | filas «EXTERNAL TREATMENT RETURNS» 1-4 | 83-86 | salida de cada retorno |

En la matriz de control (panel 6) no aparecen. Confirma las dos hipótesis de
`QUE-FALTA.md` §2. Y la **columna 56** de audio, el otro hueco que quedaba, es
la de **«FREQUENCY METER»**: la entrada del frecuencímetro.

## Lo que dice el manual

> **Section 6 — Treatment Sends.** This facility allows a mix of signals to be
> sent from the Synthesizer to external audio or processing equipment. The
> amplifier is directly coupled, so that control signals may also be sent.
> The output (+ 20 dBm Max, 600 OHMS) is balanced to match studio equipment,
> and a front panel control allows adjustment of final level.

> **Section 8 — Input Amplifiers.** The Input Amplifier P.C.B's (which are
> interchangeable) are used for three functions. 1. As Joystick Buffer
> Amplifiers 2. As Treatment Returns (1 - 4) 3. As Input Amplifiers (1 - 8).
> The Input stage is differential […]. A level potentiometer (front panel)
> allows the incoming signal level to be equalised over a wide range (16 dBu
> Max.).

Y la sección 1: las conexiones externas son Cannon de tres patas, balanceadas
electrónicamente, con un máximo de +16 dBm sobre 600 Ω.

## El envío, componente a componente (D100-10 C1)

| Etapa | Qué es | Componentes |
|---|---|---|
| Sumador | nodo de la matriz, **inversor** | 3140; 100 K ‖ 33p de realimentación; pata 3 a 0 V |
| Nivel | LEVEL (panel 2, «Send Level») | 10K LOG: CW a la salida del sumador (por 100 R), el otro extremo a 0 V |
| Ganancia | **no inversor ×3,55** | 5534; 1 K a la pata 3; 12 K / 4K7 |
| Balanceo | inversor ×1 para la otra pata | 5534; 10 K / 10 K |
| Salida | Cannon: pata 3 (BLUE) y pata 2 (RED) | 100 R en cada una |

1. **Sumador.** Cada pin de 100 K de la matriz entra con ganancia −1 (100 K de
   realimentación). Como en el resto de nodos, un pin de otro valor da otra
   ganancia.
2. **Ganancia tras el mando**: ×(1 + 12K/4K7) = **×3,55** (+11 dB) por pata;
   **×7,1** (+17 dB) entre las dos patas.
3. **Polaridad.** La pata 3 lleva −×3,55 del nodo (sumador inversor y luego no
   inversor) y la 2, la misma invertida: **la pata 2 va en fase con el nodo**.
   Con la norma de «pata 2 caliente», el envío no invierte.
4. **En continua.** No hay condensadores en serie: pasa el CV («control
   signals may also be sent»). Los 33p de los operacionales ponen los polos
   muy por encima de 100 kHz.
5. **Recorte.** Los 5534 a ±12 V se quedan en unos ±10,5 V por pata: con el
   mando al tope, recorta un nodo por encima de ~3 V de pico (≈ 0,74 en la
   escala digital de la web, 1 = 4 V).

## El retorno, componente a componente (D100-12 C1)

La misma placa que los ocho Input Amplifiers (y que los buffers de los
joysticks). El plano dice «ALSO USED FOR: EXTERNAL RETURNS AND JOYSTICK
BUFFERS. (4 PER P.C.B.)».

| Etapa | Qué es | Componentes |
|---|---|---|
| Entrada | **diferencial ×1** | IC1 3140; R1-R4 10K de bajo coeficiente térmico (H8) |
| Nivel | LEVEL (panel 2, «Return Level») | 10K LOG: CW a la salida de IC1 (por R5 100 R), el otro extremo a 0 V |
| Ganancia | **no inversor ×3,55** | IC2 3140; R8 1K a la pata 3; R7 12 K ‖ C1 100p / R6 4K7 |
| Salida | a la matriz (O/P NODE) | R9 100 R |

1. **Polaridad.** La pata 2 del Cannon (RED) entra por la no inversora (R2):
   **en fase**. Sin acoplo en alterna: también pasa continua.
2. **Ganancia**: ×1 en la entrada, el mando, y ×3,55 (+11 dB) detrás. Máximo
   de entrada, +16 dBu (4,9 V eficaces).
3. **C1 100p** con R7: polo a ~133 kHz. Inaudible.

## Lo que se implementó

Sin worklet: son operacionales en continua con los polos lejos, y queda una
ganancia por mando y un tope. **Un `GainNode`** (el LEVEL con su ×3,55) y **un
`WaveShaper`** con una recta de dos puntos, que es el tope (`utils/topeD100.js`).

1. **LEVEL 10K LOG** con la curva de todos los Level de la web
   (`dialToLogGain`, base 100): a 5, 21 dB menos que a 10; a 0, silencio. Empieza
   cerrado, como los Input Amplifiers.
2. **La ganancia y el tope del plano** (24-dic-2026; antes, ganancia 1 al tope y
   sin límite): ×3,55 detrás del mando y ±10,5 V. Los números, en `placas`, de
   `treatment.config.js`, y en `placa`, de `inputAmplifier.config.js`.
   Con los dos LEVEL a tope, un bucle envío → aparato a ×1 → retorno gana ×8,3
   y se queda en los topes.

   **Cuánto vale el 1,0 de la tarjeta**, que no lo dice ningún plano: lo más que
   el manual da a cada conector.

   | | El 1,0 de la tarjeta | De la tarjeta a la matriz, o al revés, con LEVEL a 10 |
   |---|---|---|
   | Entradas y retornos | +16 dBu, 6,9 V de pico | ×6,1 (+15,7 dB sobre lo de antes) |
   | Envíos | ±10,5 V, el tope de cada pata | ×1,35 (+2,6 dB): un oscilador a tope recorta desde 9,3 |

3. **El nodo nace con el valor del mando**: sin rampa desde otro valor, la
   lección del eco y los slews.
4. **Reposo**: un envío duerme si no tiene ningún pin en su columna; un
   retorno, si no tiene ninguno en su fila. Dormido, su salida va a 0.
5. **Mandos del panel 2**: los ocho que ya estaban dibujados (Send Level y
   Return Level), ahora vivos. OSC: `/send/{1-4}/level` y
   `/return/{1-4}/level`, las mismas direcciones que usaba el quark de
   SuperCollider. Patches: `modules.treatmentSends` y
   `modules.treatmentReturns`.

### Lo que no se modela

- **El tope del primer amplificador**, antes del LEVEL: con lo que da una
  tarjeta no se llega.
- **La salida balanceada como tal**: la web saca una señal, la de la pata 2.

## Qué es el «equipo externo» en la web

**Decidido el 18-dic-2026: los canales físicos, elegidos en Ajustes de
Audio**, con lo que ya había para el audio multicanal. Se descartaron, por
ahora, un `AudioWorklet` del usuario, otra pestaña o un plugin: son más
interesantes, pero los canales físicos ya permiten sacar la señal a un aparato
de verdad (o a otro programa por PipeWire) y volverla a meter.

- **Envíos**: cuatro filas más, **Send 1-4**, en la matriz de salida, hacia
  cualquier canal físico (L/R en el navegador; los 12 puertos en Linux
  multicanal). En el motor, cada envío tiene su nodo de salida y un
  `channelGain` por canal hacia los `masterGains`
  (`engine.getTreatmentSendOutputNode`, `setTreatmentSendRouting`). El ruteo se
  guarda aparte en estéreo y en multicanal, como el de los stereo buses.
- **Retornos**: cuatro columnas más, **Ret1-4**, en las dos matrices de
  entrada (la del navegador y la de PipeWire). Cada entrada física llega a cada
  retorno por su `GainNode` (`createTreatmentReturnGains` en `audioSetup.js`).
- **Por defecto, nada ruteado.** Un envío no sale de la máquina y **un retorno
  sin nada está en silencio**, como un retorno sin cable. Por lo mismo,
  pinchar un retorno en la matriz no pide el micrófono salvo que tenga alguna
  entrada ruteada; rutearle una en Ajustes conecta la entrada del sistema.
- **El envío sale en continua**, como en el plano («control signals may also
  be sent»): no pasa por el filtro de continua de los Output Channels. Un CV
  enviado llega tal cual a la tarjeta (que, eso sí, la mayoría corta en
  alterna a la salida). Si molestara, se le pondría un filtro en el motor.

### De paso: la entrada multicanal hacia los Input Amplifiers

La matriz de Ajustes de Audio (PipeWire → Input Amplifiers) no llegaba al
motor: los ocho puertos iban siempre 1:1. Y pinchar un Input Amplifier en
multicanal le sumaba el micrófono del sistema. Arreglado el 18-dic-2026;
comprobación en Chromium con el worklet de verdad:
`scripts/tools/comprobar-entrada-multicanal.mjs`.

## Los Input Amplifiers: el mismo LEVEL

El cableado de las entradas (D100-12 W1/1) dice que los ocho LEVEL son
también **10K LOG**, y la placa la misma: entrada diferencial ×1 y ×3,55
detrás. En la web son los mismos números que los retornos
(`modules/inputAmplifier.js`), desde el 24-dic-2026 también en ganancia y tope.

## Los joysticks: la misma placa, y ya estaban bien

El tercer uso de la placa (D100-12 W1/3, PDF 93; comprobado el 24-dic-2026). El
palo son dos potenciómetros de 10K LIN entre +12 y −12 V; con la pata − al aire
la entrada queda en ×0,5; detrás, el Range, **10K LIN**, y el ×3,55.

- Con todo el giro del potenciómetro saldrían ±21 V, recortados en 10,5. El
  Handbook (PDF 64 y 65) dice **±8 V**: cuadra con un palo que solo mueve el
  37 % del giro, que es lo normal en un joystick.
- Lo que hay en la web es eso mismo: ±8 V con el Range a 10, recto en los dos
  mandos y 0 V en el centro. **No se ha cambiado nada.**
- En el plano los rótulos ↕ y ↔ del palo y de los niveles están cruzados. Se ha
  dejado como en el panel.

## Pendiente de confirmar en la máquina

- Que la pata 2 de las Cannon de envío vaya en fase con el nodo (por el
  plano, sí).
- El nivel de recorte del envío con el mando al tope.
- Los ±8 V de los joysticks: con el voltímetro del panel, en un momento.
