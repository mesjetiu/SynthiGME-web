# Los teclados, comprobados cosa por cosa (diciembre de 2026) — A MEDIAS

> **Estado (23-dic-2026):** leídos los libros y el código entero; **ningún arreglo hecho todavía**. Lo de abajo son los hallazgos, para
> arreglarlos uno a uno (test que falle, arreglo, commit) y convertir luego esto en la tabla definitiva, como la del secuenciador
> (`module_research/sequencer/comprobacion_2026-12.md`).

Las páginas son las del PDF, y están afinadas a vista en el repo de los manuales (`transcripciones/`):

- **MT**: manual técnico de 1982, secc. 23 (PDF 17 y 18). **C1**: su plano D100-07 C1 (PDF 36). **W1/2**: D100-15 W1/2 (PDF 96), los mandos.
  En electrónica mandan estos.
- **HB**: Handbook, secc. 3 (PDF 58 y 60 a 63), el uso. **BEL**: manual del estudio de Radio Belgrado (PDF 80 a 83), una máquina anterior:
  solo para lo que los otros callan. El esquema de EMS de 1977 (PDF 24), igual.

## Lo que hace el de verdad

- Altura: la nota más aguda de las pulsadas (MT; HB 63: «the voltages given are those of the upper note»). 0 V en la más grave, 5 V en la más
  aguda, octavas a 0, 1, 2, 3, 4 y 5 V con el Pitch a 9 (MT). Se queda al soltar, mientras haya corriente (MT; HB 60).
- Disparo: reposo a 0 V, y positivo mientras haya una tecla (HB 60); el mando ENV CTL va de −5 a +5 V y es 0 en el centro (W1/2). Sin memoria.
- Retrigger: el interruptor está **en el teclado**, por detrás (MT; HB 58 y 62). **Arriba, «Retrigger Key Release»**: hay que soltarlo todo
  para que vuelva a disparar. **Abajo, «Key Release or New Pitch»**: también al cambiar de nota. Fig. 22 de HB 63: (a) fa tenido y sol-la-si
  ligadas, redispara; (b) do tenido y si-la-sol por debajo, no.
- Pulsación: **bipolar**, de −5 V la más lenta a +5 V la más rápida, según C1 (BEL: de −3 a +4 V). Se queda hasta la tecla siguiente (MT; HB 60).
  El mando, sin efecto en el centro y a la inversa por debajo (HB 60). Mientras el disparo siga en alto, C5 está quieto: **una tecla ligada
  que no redispara no cambia la pulsación** (C1).

## Hallazgos por arreglar

1. **La pulsación es unipolar en el nuestro** (`vel/127 · nivel`, de 0 a +5). Ha de ser `nivel · (2·vel/127 − 1)`. Tooltip y documentos.
   Antes de la primera tecla: 0 V, y «no consta».
2. **Pulsación en ligado**: en Key Release (modo 0) se queda la de la primera tecla hasta soltarlo todo; en New Pitch (modo 1), una nota nueva más
   aguda trae la suya; una más grave no la cambia nunca. *A nuestra manera*: en C1, durante la caída del disparo C5 sigue cargando la de antes
   en vez de medir la tecla nueva. **La cuenta está dos veces**, en `keyboard.worklet.js` y en `modules/keyboard.js` (`keyboardRetenida.test.js`
   las compara): cambiar las dos.
3. **La caída del disparo al redisparar dura 2 ms**; la única cifra escrita es de unos 20 ms (BEL 82, fig. 3.7.15.3); EMS 1977, unos 50. La de 1982 la
   pone el programa del procesador: no consta. Pasar a 20 (`retriggerGapMs`).
4. **Soltar y pulsar dentro del mismo bloque de audio** (deslizar el dedo, tocar con el móvil cargado) no deja caer el disparo, y no redispara en ningún modo.
   Y una pulsación entera dentro de un bloque se pierde. Si sube y el último bloque quedó en alto, forzar la caída; y un pulso mínimo (el botón
   de los formadores ya tiene uno de 256 muestras).
5. **Modo «legato» de los dedos**: suelta la tecla vieja antes de pulsar la nueva. Al revés.
6. **Dos dedos en la misma tecla**, o ratón y MIDI a la vez: el primero que suelta corta la nota (y le quita la clase `key-pressed`).
7. **Notas colgadas**: aparato MIDI que se desenchufa con teclas puestas (`midi/midiAccess.js`, `_onStateChange`); asignación que se borra o se
   reaprende; CC 120 y 123, que se ignoran.
8. **Notas de fuera de 36 a 96** por MIDI y OSC: suenan, con tensiones que el de verdad no puede dar (61 teclas). Decidir.
9. **Las notas que entran por OSC** no bajan la tecla en la pantalla: `oscKeyboardSync.js` llama al módulo sin pasar por `core/pulsados.js`. Que no
   pasen a la sala es a propósito (`SALA-DISTRIBUIDA.md`).
10. **El selector Retrigger está mal leído**: es ▲ arriba «Retrigger Key Release» (modo 0) y ▼ abajo «Key Release or New Pitch» (modo 1). El «ON KBD» de la foto es la
    tapa del hueco: quiere decir que el interruptor está en el teclado. No son dos posiciones On / Kbd. Cambiar rótulos, tooltip, dibujo y comentarios
    (`panel4.blueprint.js`, `keyboard.config.js`, `rotarySwitch`), sin tocar los valores 0 y 1, que están en los patches, en OSC y en la sala.
11. **Con ratón y dedos la pulsación es siempre 100**: sacarla de la altura a la que se toca la tecla (arriba flojo, en el borde fuerte). Solo se nota con Key
    Velocity fuera del centro. Para que Carlos lo juzgue.
12. `pitchOffset` e `invert` del código no son del teclado: son del **Invertor/Buffer** (W1/2, HB 60), que falta y no está en `QUE-FALTA.md`. Apuntarlo.
13. Por mirar: teclas del ordenador (no se ha visto que toquen notas); cargar un patch o reiniciar con teclas puestas; comentarios que
    hablan del fa sostenido, y «C5» en `KEYBOARD_MAX_VOLTAGE` (`utils/voltageConstants.js`); los nombres del teclado en `oscAddressMap.js` contra los de
    `oscKeyboardSync.js`; que el teclado despierte si estaba dormido.

## Lo que falta por hacer además

*(Carlos, 23-dic: antes la implementación que el testeo. Lo primero son los arreglos; de esto, lo justo, y lo demás con los tutoriales.)*

- `design/teclados/comprobar.mjs`, en el navegador y con los pines puestos (modelo, `design/secuenciador/comprobar.mjs`): los dos teclados, con ratón, dedos,
  MIDI, OSC y sala; en el mueble y en su ventana; y con el secuenciador. `WEB=../../docs` para lo publicado.
- El montaje de la **fig. 21** del Handbook como test que se queda: osc. 1 (seno) → formador 1 → salida 1, y osc. 7 (triángulo) → formador 2 → salida 2;
  del teclado de arriba, Pitch al osc. 1, Velocity a la salida 1 y Envelope al formador 1; del de abajo, lo mismo a los suyos. Y las dos partes de la fig. 22.
- La cabecera de `voltageConstants`, `OSC.md` y los tests que fijan lo viejo (`keyboard.worklet.test`, `keyboard.config.test`, `tooltipKeyboard.test`,
  `panel4Blueprint.test`, `rotarySwitch.test`) cambian con los arreglos.
