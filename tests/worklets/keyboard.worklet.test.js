/**
 * Tests para keyboard.worklet.js — contra el AudioWorkletProcessor real.
 *
 * Hasta septiembre de 2026 este fichero reimplementaba las fórmulas del
 * worklet («deben coincidir con keyboard.worklet.js») y probaba la copia.
 * Ahora se carga el worklet en Node con un `AudioWorkletProcessor` de
 * juguete, se le mandan los mismos mensajes que le manda `modules/keyboard.js`
 * (noteOn, noteOff, setPitchSpread…) y se mira lo que escribe en sus tres
 * canales de salida: pitch, velocity y gate.
 *
 * Qué se verifica:
 * - Pitch: 0 V en la nota más grave (do, MIDI 36), 1V/Oct a spread=9, spread 0 y 10
 * - Velocity y gate: escala del dial ±5 → ±1.25 digital (±5V)
 * - Prioridad de nota más alta y sample & hold al soltar
 * - Retrigger: Key Release (solo tras soltar todo) y New Pitch (cambio de altura),
 *   con los 20 ms en los que el gate cae a 0
 * - Dormancy y stop
 * - Que los processorOptions de keyboard.config.js llegan al worklet
 * - Escalado hasta el oscilador: 0.25 digital × 4800 = 1200 cents
 */

import { describe, test, beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import keyboardConfig from '../../src/assets/js/configs/modules/keyboard.config.js';
import { DIGITAL_TO_VOLTAGE } from '../../src/assets/js/utils/voltageConstants.js';

const SAMPLE_RATE = 48000;
const BLOCK = 128;

// ═══════════════════════════════════════════════════════════════════════════
// Entorno de worklet en Node
// ═══════════════════════════════════════════════════════════════════════════

function createWorkletEnvironment() {
  globalThis.sampleRate = SAMPLE_RATE;
  globalThis.currentTime = 0;
  globalThis.currentFrame = 0;

  if (!globalThis.AudioWorkletProcessor) {
    globalThis.AudioWorkletProcessor = class AudioWorkletProcessor {
      constructor() {
        this.port = { onmessage: null, postMessage: () => {} };
      }
    };
  }

  const registered = {};
  globalThis.registerProcessor = (name, cls) => {
    registered[name] = cls;
  };
  return registered;
}

let KeyboardProcessor;

async function loadProcessor() {
  const registered = createWorkletEnvironment();
  await import(`../../src/assets/js/worklets/keyboard.worklet.js?t=${Date.now()}_${Math.random()}`);
  KeyboardProcessor = registered['keyboard'];
  assert.ok(KeyboardProcessor, 'el worklet debe registrarse como "keyboard"');
}

/** Procesador con las opciones reales de keyboard.config.js. */
function createProcessor(processorOptions = keyboardConfig.audio) {
  return new KeyboardProcessor({ processorOptions });
}

/** Manda un mensaje por el port, como hace modules/keyboard.js. */
function send(proc, message) {
  proc.port.onmessage({ data: message });
}

function noteOn(proc, note, velocity = 100) {
  send(proc, { type: 'noteOn', note, velocity });
}

function noteOff(proc, note) {
  send(proc, { type: 'noteOff', note });
}

/**
 * Procesa un bloque y devuelve el valor de cada canal (altura y pulsación son
 * DC: se comprueba que el bloque es constante) y, del disparo, cómo acaba.
 */
function render(proc, length = BLOCK) {
  const outputs = [[new Float32Array(length), new Float32Array(length), new Float32Array(length)]];
  const keepAlive = proc.process([], outputs);
  const [pitch, velocity] = outputs[0].slice(0, 2).map(ch => {
    for (let i = 1; i < ch.length; i++) {
      assert.equal(ch[i], ch[0], 'la salida DC debe ser constante en el bloque');
    }
    return ch[0];
  });
  return { pitch, velocity, gate: outputs[0][2][length - 1], keepAlive };
}

/** Bloques de sobra para que pase el pulso mínimo del disparo, o la caída del redisparo. */
function reposar(proc) {
  for (let i = 0; i < 16; i++) render(proc);
}

/** El disparo en los próximos bloques, por tramos: ['alto', 128], ['bajo', 96]… */
function tramos(proc, bloques = 16) {
  const out = [];
  for (let b = 0; b < bloques; b++) {
    const canales = [new Float32Array(BLOCK), new Float32Array(BLOCK), new Float32Array(BLOCK)];
    proc.process([], [canales]);
    for (const v of canales[2]) {
      const que = v ? 'alto' : 'bajo';
      if (out.at(-1)?.[0] === que) out.at(-1)[1]++; else out.push([que, 1]);
    }
  }
  return out;
}

/** Lo que da la pulsación con el mando a +5: de -5 a +5 V, en digital. */
const pulsacion = (velocity) => (2 * velocity / 127 - 1) * 5 / DIGITAL_TO_VOLTAGE;

function assertClose(actual, expected, tolerance = 1e-6) {
  // Las salidas son Float32: la tolerancia va acorde
  assert.ok(Math.abs(actual - expected) < tolerance, `esperado ${expected}, obtenido ${actual}`);
}

// ═══════════════════════════════════════════════════════════════════════════
// TESTS
// ═══════════════════════════════════════════════════════════════════════════

describe('Keyboard Worklet — Pitch', () => {
  beforeEach(loadProcessor);

  test('la nota más grave (do, MIDI 36) → 0 V a spread=9', () => {
    const proc = createProcessor();
    noteOn(proc, 36);
    assert.equal(render(proc).pitch, 0);
  });

  test('una octava más arriba (48) → 0.25 digital a spread=9 (1V/Oct = 0.25 digital/Oct)', () => {
    const proc = createProcessor();
    noteOn(proc, 48);
    assertClose(render(proc).pitch, 0.25);
  });

  test('todo el teclado da de 0 a 5 V, y cada do, un voltio justo (manual de 1982, secc. 8 y 23)', () => {
    // Sin voltajes negativos: el secuenciador graba de 0 a 7 V y se comería
    // como un cero todo lo que quedara por debajo.
    [36, 48, 60, 72, 84, 96].forEach((nota, voltios) => {
      const otro = createProcessor();
      noteOn(otro, nota);
      assertClose(render(otro).pitch * DIGITAL_TO_VOLTAGE, voltios);
    });
  });

  test('1 semitono → 1/48 digital a spread=9', () => {
    const proc = createProcessor();
    noteOn(proc, 37);
    assertClose(render(proc).pitch, 1 / 12 / DIGITAL_TO_VOLTAGE);
  });

  test('spread=0 → todas las notas dan 0', () => {
    const proc = createProcessor();
    send(proc, { type: 'setPitchSpread', value: 0 });
    noteOn(proc, 60);
    assert.equal(render(proc).pitch, 0);
    noteOn(proc, 72);
    assert.equal(render(proc).pitch, 0);
  });

  test('spread=10 → intervalo expandido (>0.25 digital/Oct)', () => {
    const proc = createProcessor();
    send(proc, { type: 'setPitchSpread', value: 10 });
    noteOn(proc, 48);
    assert.ok(render(proc).pitch > 0.25);
  });

  test('cambiar el spread con una nota sostenida recalcula el pitch', () => {
    const proc = createProcessor();
    noteOn(proc, 48);
    assertClose(render(proc).pitch, 0.25);
    send(proc, { type: 'setPitchSpread', value: 4.5 });
    assertClose(render(proc).pitch, 0.125);
  });

  test('sin ninguna nota pulsada, 0 V', () => {
    const proc = createProcessor();
    assert.equal(render(proc).pitch, 0);
  });
});

describe('Keyboard Worklet — Velocity', () => {
  beforeEach(loadProcessor);

  test('velocity 127 con level +5 → 1.25 digital (5V)', () => {
    const proc = createProcessor();
    noteOn(proc, 60, 127);
    assertClose(render(proc).velocity, 5 / DIGITAL_TO_VOLTAGE);
  });

  test('la tecla más lenta con level +5 → -5V: es bipolar (manual de 1982, plano D100-07 C1)', () => {
    const proc = createProcessor();
    noteOn(proc, 60, 0);
    assertClose(render(proc).velocity, -5 / DIGITAL_TO_VOLTAGE);
  });

  test('velocity 127 con level -5 → -1.25 digital (inversión)', () => {
    const proc = createProcessor();
    send(proc, { type: 'setVelocityLevel', value: -5 });
    noteOn(proc, 60, 127);
    assertClose(render(proc).velocity, -5 / DIGITAL_TO_VOLTAGE);
  });

  test('velocityLevel 0 → sin efecto', () => {
    const proc = createProcessor();
    send(proc, { type: 'setVelocityLevel', value: 0 });
    noteOn(proc, 60, 127);
    assert.equal(render(proc).velocity, 0);
  });

  test('una pulsación media con level +5 → casi 0 V', () => {
    const proc = createProcessor();
    noteOn(proc, 60, 64);
    assertClose(render(proc).velocity, pulsacion(64));
    assert.ok(Math.abs(render(proc).velocity) < 0.01);
  });

  test('antes de la primera tecla, 0 V, y no -5', () => {
    assert.equal(render(createProcessor()).velocity, 0);
  });

  test('cambiar el level con la velocity retenida recalcula la salida', () => {
    const proc = createProcessor();
    noteOn(proc, 60, 127);
    noteOff(proc, 60);
    send(proc, { type: 'setVelocityLevel', value: 2 });
    assertClose(render(proc).velocity, 2 / DIGITAL_TO_VOLTAGE);
  });
});

describe('Keyboard Worklet — Gate', () => {
  beforeEach(loadProcessor);

  test('gate ON con level +5 → 1.25 digital; OFF → 0 (sin memoria)', () => {
    const proc = createProcessor();
    noteOn(proc, 60);
    assertClose(render(proc).gate, 5 / DIGITAL_TO_VOLTAGE);
    reposar(proc);
    noteOff(proc, 60);
    assert.equal(render(proc).gate, 0);
  });

  test('gate ON con level -5 → -1.25 digital; OFF → 0', () => {
    const proc = createProcessor();
    send(proc, { type: 'setGateLevel', value: -5 });
    noteOn(proc, 60);
    assertClose(render(proc).gate, -5 / DIGITAL_TO_VOLTAGE);
    reposar(proc);
    noteOff(proc, 60);
    assert.equal(render(proc).gate, 0);
  });

  test('gate level 0 → 0 en ambos estados', () => {
    const proc = createProcessor();
    send(proc, { type: 'setGateLevel', value: 0 });
    noteOn(proc, 60);
    assert.equal(render(proc).gate, 0);
    reposar(proc);
    noteOff(proc, 60);
    assert.equal(render(proc).gate, 0);
  });

  test('cambiar el level con el gate ON actualiza la salida en el acto', () => {
    const proc = createProcessor();
    noteOn(proc, 60);
    send(proc, { type: 'setGateLevel', value: 2.5 });
    assertClose(render(proc).gate, 2.5 / DIGITAL_TO_VOLTAGE);
  });

  test('sin tecla pulsada el gate arranca en 0', () => {
    const proc = createProcessor();
    assert.equal(render(proc).gate, 0);
  });
});

describe('Keyboard Worklet — High-note priority y Sample & Hold', () => {
  beforeEach(loadProcessor);

  test('con varias teclas suena la más alta, en cualquier orden de pulsación', () => {
    const proc = createProcessor();
    [60, 64, 67, 72].forEach(n => noteOn(proc, n));
    assertClose(render(proc).pitch, (72 - 36) / 12 / DIGITAL_TO_VOLTAGE);

    const proc2 = createProcessor();
    [72, 67, 60].forEach(n => noteOn(proc2, n));
    assertClose(render(proc2).pitch, (72 - 36) / 12 / DIGITAL_TO_VOLTAGE);
  });

  test('pitch y velocity se mantienen tras soltar (S&H); solo cae el gate', () => {
    const proc = createProcessor();
    noteOn(proc, 72, 80);
    const held = render(proc);
    reposar(proc);
    noteOff(proc, 72);
    const released = render(proc);
    assert.equal(released.pitch, held.pitch);
    assert.equal(released.velocity, held.velocity);
    assert.equal(released.gate, 0);
  });

  test('ligando sin redisparo (modo 0) la pulsación sigue siendo la de la primera tecla', () => {
    const proc = createProcessor();
    noteOn(proc, 60, 50);
    noteOn(proc, 72, 100);
    assertClose(render(proc).velocity, pulsacion(50));
  });

  test('con redisparo (modo 1), una nota más baja no cambia la velocity; una más alta sí', () => {
    const proc = createProcessor();
    send(proc, { type: 'setRetrigger', value: 1 });
    noteOn(proc, 72, 100);
    noteOn(proc, 60, 50);
    assertClose(render(proc).velocity, pulsacion(100));

    const proc2 = createProcessor();
    send(proc2, { type: 'setRetrigger', value: 1 });
    noteOn(proc2, 60, 50);
    noteOn(proc2, 72, 100);
    assertClose(render(proc2).velocity, pulsacion(100));
  });

  test('soltar la nota alta con la baja retenida → pitch baja, gate sigue ON', () => {
    const proc = createProcessor();
    noteOn(proc, 60);
    noteOn(proc, 72);
    noteOff(proc, 72);
    const out = render(proc);
    assertClose(out.pitch, (60 - 36) / 12 / DIGITAL_TO_VOLTAGE);
    assertClose(out.gate, 5 / DIGITAL_TO_VOLTAGE);
  });

  test('soltar todas → gate OFF y pitch de la última nota sonante', () => {
    const proc = createProcessor();
    noteOn(proc, 60);
    noteOn(proc, 72);
    noteOff(proc, 72);
    noteOff(proc, 60);
    reposar(proc);
    const out = render(proc);
    assert.equal(out.gate, 0);
    assertClose(out.pitch, (60 - 36) / 12 / DIGITAL_TO_VOLTAGE);
  });

  test('tras soltar todo, la siguiente nota más grave que la retenida sí cambia la velocity', () => {
    const proc = createProcessor();
    noteOn(proc, 72, 100);
    noteOff(proc, 72);
    noteOn(proc, 60, 30); // primera tecla de un grupo nuevo
    assertClose(render(proc).velocity, pulsacion(30));
  });
});

describe('Keyboard Worklet — Retrigger', () => {
  beforeEach(loadProcessor);

  const GATE_ON = 5 / DIGITAL_TO_VOLTAGE;

  test('la caída del disparo es de 20 ms: 960 muestras a 48 kHz', () => {
    const proc = createProcessor();
    assert.equal(proc._retriggerGapSamples, 960);
  });

  test('Key Release (0): primera nota enciende el gate sin gap', () => {
    const proc = createProcessor();
    noteOn(proc, 60);
    assertClose(render(proc).gate, GATE_ON);
  });

  test('Key Release (0): legato hacia arriba NO redispara', () => {
    const proc = createProcessor();
    noteOn(proc, 60);
    render(proc);
    noteOn(proc, 72);
    assertClose(render(proc).gate, GATE_ON);
  });

  test('Key Release (0): soltar la alta con la baja retenida NO redispara', () => {
    const proc = createProcessor();
    noteOn(proc, 60);
    noteOn(proc, 72);
    render(proc);
    noteOff(proc, 72);
    assertClose(render(proc).gate, GATE_ON);
  });

  test('Key Release (0): soltar todo y volver a pulsar enciende el gate de nuevo', () => {
    const proc = createProcessor();
    noteOn(proc, 60);
    reposar(proc);
    noteOff(proc, 60);
    assert.equal(render(proc).gate, 0);
    noteOn(proc, 72);
    assertClose(render(proc).gate, GATE_ON);
  });

  test('Key Release or New Pitch (1): primera nota enciende el gate sin gap', () => {
    const proc = createProcessor();
    send(proc, { type: 'setRetrigger', value: 1 });
    noteOn(proc, 60);
    assertClose(render(proc).gate, GATE_ON);
  });

  test('Key Release or New Pitch (1): al ligar hacia arriba cae 20 ms y vuelve, ya con la nota nueva', () => {
    const proc = createProcessor();
    send(proc, { type: 'setRetrigger', value: 1 });
    noteOn(proc, 60);
    reposar(proc);
    noteOn(proc, 72);
    const out = render(proc, 1);
    assert.equal(out.gate, 0);
    assertClose(out.pitch, (72 - 36) / 12 / DIGITAL_TO_VOLTAGE);
    assertClose(out.velocity, pulsacion(100));
    assert.deepEqual(tramos(proc), [['bajo', 959], ['alto', 16 * BLOCK - 959]]);
  });

  test('Key Release or New Pitch (1): una nota más baja NO redispara (el pitch no cambia)', () => {
    const proc = createProcessor();
    send(proc, { type: 'setRetrigger', value: 1 });
    noteOn(proc, 72);
    render(proc);
    noteOn(proc, 60);
    assertClose(render(proc).gate, GATE_ON);
  });

  test('Key Release or New Pitch (1): soltar la alta con la baja retenida SÍ redispara', () => {
    const proc = createProcessor();
    send(proc, { type: 'setRetrigger', value: 1 });
    noteOn(proc, 60);
    noteOn(proc, 72);
    reposar(proc);
    noteOff(proc, 72);
    assert.equal(render(proc, 1).gate, 0);
    reposar(proc);
    const after = render(proc);
    assertClose(after.gate, GATE_ON);
    assertClose(after.pitch, (60 - 36) / 12 / DIGITAL_TO_VOLTAGE);
  });

  test('Key Release or New Pitch (1): la misma nota dos veces NO redispara', () => {
    const proc = createProcessor();
    send(proc, { type: 'setRetrigger', value: 1 });
    noteOn(proc, 60);
    render(proc);
    noteOn(proc, 60);
    assertClose(render(proc).gate, GATE_ON);
  });

  test('Key Release or New Pitch (1): soltar una nota que no era la más alta NO redispara', () => {
    const proc = createProcessor();
    send(proc, { type: 'setRetrigger', value: 1 });
    noteOn(proc, 60);
    noteOn(proc, 72);
    render(proc); render(proc);
    noteOff(proc, 60);
    assertClose(render(proc).gate, GATE_ON);
  });

  test('Key Release or New Pitch (1): el gap respeta el gateLevel vigente al terminar', () => {
    const proc = createProcessor();
    send(proc, { type: 'setRetrigger', value: 1 });
    noteOn(proc, 60);
    noteOn(proc, 72);
    send(proc, { type: 'setGateLevel', value: -5 });
    render(proc); // gap
    assertClose(render(proc).gate, -5 / DIGITAL_TO_VOLTAGE);
  });
});

describe('Keyboard Worklet — soltar varias teclas a la vez', () => {
  beforeEach(loadProcessor);

  test('en New Pitch, si todo se suelta durante el hueco del retrigger, el gate no se queda puesto', () => {
    const proc = createProcessor();
    send(proc, { type: 'setRetrigger', value: 1 });
    noteOn(proc, 60);
    noteOn(proc, 64);
    render(proc);
    noteOff(proc, 64); // cambia la altura: abre el hueco
    noteOff(proc, 60);
    assert.deepEqual(tramos(proc).map(([que]) => que), ['bajo']);
  });
});

describe('Keyboard Worklet — varios mensajes entre dos bloques', () => {
  beforeEach(loadProcessor);

  for (const modo of [0, 1]) {
    test(`modo ${modo}: soltar y pulsar otra tecla, aunque lleguen juntos, redispara`, () => {
      const proc = createProcessor();
      send(proc, { type: 'setRetrigger', value: modo });
      noteOn(proc, 72);
      reposar(proc);
      noteOff(proc, 72);
      noteOn(proc, 60);
      assert.deepEqual(tramos(proc).map(([que]) => que), ['bajo', 'alto']);
    });
  }

  test('una pulsación entera entre dos bloques se oye: un pulso de unos 5 ms', () => {
    const proc = createProcessor();
    noteOn(proc, 60);
    noteOff(proc, 60);
    assert.deepEqual(tramos(proc)[0], ['alto', 256]);
  });

  test('un glissando rápido no deja el disparo caído hasta el final', () => {
    const proc = createProcessor();
    noteOn(proc, 60);
    reposar(proc);
    let altos = 0;
    for (let n = 60; n < 72; n++) {
      noteOff(proc, n);
      noteOn(proc, n + 1);
      altos += tramos(proc, 4).filter(([que]) => que === 'alto').length;
    }
    assert.ok(altos >= 3, `solo sube ${altos} veces`);
  });
});

describe('Keyboard Worklet — Dormancy y stop', () => {
  beforeEach(loadProcessor);

  test('dormant: las tres salidas a 0 aunque haya nota pulsada', () => {
    const proc = createProcessor();
    noteOn(proc, 48, 127);
    send(proc, { type: 'setDormant', dormant: true });
    const out = render(proc);
    assert.deepEqual([out.pitch, out.velocity, out.gate], [0, 0, 0]);
    assert.equal(out.keepAlive, true);
  });

  test('al despertar recupera el estado retenido', () => {
    const proc = createProcessor();
    noteOn(proc, 48, 127);
    send(proc, { type: 'setDormant', dormant: true });
    render(proc);
    send(proc, { type: 'setDormant', dormant: false });
    const out = render(proc);
    assertClose(out.pitch, 0.25);
    assertClose(out.velocity, 5 / DIGITAL_TO_VOLTAGE);
    assertClose(out.gate, 5 / DIGITAL_TO_VOLTAGE);
  });

  test('dormant durante el gap de retrigger también silencia', () => {
    const proc = createProcessor();
    send(proc, { type: 'setRetrigger', value: 1 });
    noteOn(proc, 60);
    noteOn(proc, 72);
    send(proc, { type: 'setDormant', dormant: true });
    const out = render(proc, 64);
    assert.deepEqual([out.pitch, out.velocity, out.gate], [0, 0, 0]);
  });

  test('stop: process devuelve false y el nodo puede recogerse', () => {
    const proc = createProcessor();
    assert.equal(render(proc).keepAlive, true);
    send(proc, { type: 'stop' });
    assert.equal(render(proc).keepAlive, false);
  });

  test('un mensaje desconocido no rompe nada', () => {
    const proc = createProcessor();
    assert.doesNotThrow(() => send(proc, { type: 'loQueSea', value: 1 }));
  });
});

describe('Keyboard Worklet — processorOptions', () => {
  beforeEach(loadProcessor);

  test('keyboard.config.js define 0 V en la nota más grave, spread unidad 9, 12 semitonos y 20 ms', () => {
    assert.equal(keyboardConfig.audio.pivotNote, 36);
    assert.equal(keyboardConfig.audio.spreadUnity, 9);
    assert.equal(keyboardConfig.audio.semitonesPerOctave, 12);
    assert.equal(keyboardConfig.audio.retriggerGapMs, 20);
    assert.equal(DIGITAL_TO_VOLTAGE, 4.0);
  });

  test('sin processorOptions se aplican los mismos valores por defecto', () => {
    const proc = new KeyboardProcessor();
    assert.equal(proc._pivotNote, 36);
    assert.equal(proc._spreadUnity, 9);
    assert.equal(proc._semitonesPerOctave, 12);
    assert.equal(proc._retriggerGapSamples, 960);
  });

  test('un pivote distinto mueve el 0V a esa nota', () => {
    const proc = createProcessor({ ...keyboardConfig.audio, pivotNote: 60 });
    noteOn(proc, 60);
    assert.equal(render(proc).pitch, 0);
    noteOn(proc, 72);
    assertClose(render(proc).pitch, 0.25);
  });

  test('el gap se calcula con el sampleRate del contexto', () => {
    const proc = createProcessor({ ...keyboardConfig.audio, retriggerGapMs: 10 });
    assert.equal(proc._retriggerGapSamples, 480);
  });
});

describe('Keyboard Worklet — Cadena de audio (escalado CV hasta el oscilador)', () => {
  beforeEach(loadProcessor);

  // Cadena: worklet → GainNode(1) → pin de matriz (1) → freqCVInput(×4800) → detune
  // freqCVInput.gain = CENTS_PER_OCTAVE × DIGITAL_TO_VOLTAGE (panelRouting.js)
  const CENTS_PER_OCTAVE = 1200;
  const FREQ_CV_GAIN = CENTS_PER_OCTAVE * DIGITAL_TO_VOLTAGE;

  function detuneCents(note) {
    const proc = createProcessor();
    noteOn(proc, note);
    return render(proc).pitch * FREQ_CV_GAIN;
  }

  test('freqCVInput gain es 4800 (1200 × 4)', () => {
    assert.equal(FREQ_CV_GAIN, 4800);
  });

  // Tolerancia de una milésima de cent: el pitch sale en Float32
  test('una octava → 1200 cents; dos → 2400', () => {
    assertClose(detuneCents(48), 1200, 1e-3);
    assertClose(detuneCents(60), 2400, 1e-3);
  });

  test('1 semitono → 100 cents', () => {
    assertClose(detuneCents(37), 100, 1e-3);
  });

  test('5 octavas de teclado (MIDI 36→96) → 6000 cents', () => {
    assertClose(detuneCents(96) - detuneCents(36), 6000, 1e-3);
  });

  test('gate y velocity a dial +5 → 5V reales', () => {
    const proc = createProcessor();
    noteOn(proc, 60, 127);
    const out = render(proc);
    assertClose(out.gate * DIGITAL_TO_VOLTAGE, 5);
    assertClose(out.velocity * DIGITAL_TO_VOLTAGE, 5);
  });
});

describe('KeyboardWorklet: notas con hora (REG1)', () => {
  let p;
  const bloque = (n) => {
    globalThis.currentFrame = n * BLOCK;
    const s = [0, 1, 2].map(() => new Float32Array(BLOCK));
    p.process([], [s]);
    return s;
  };
  const manda = (m) => p.port.onmessage({ data: m });
  beforeEach(async () => { await loadProcessor(); p = new KeyboardProcessor({}); });

  test('sale en su muestra, con la altura a la vez', () => {
    manda({ type: 'noteOn', note: 48, velocity: 100, hora: (BLOCK + 40) / SAMPLE_RATE });
    assert.ok(bloque(0)[2].every(v => v === 0));
    const [altura, , gate] = bloque(1);
    assert.deepEqual([gate[39], gate[40], altura[39], altura[40]], [0, 1.25, 0, 0.25]);
  });

  test('dos notas del mismo bloque, cada una en la suya; la que llega tarde, ya', () => {
    manda({ type: 'noteOn', note: 48, velocity: 100, hora: 0 });
    manda({ type: 'noteOff', note: 48, hora: (5 * BLOCK + 10) / SAMPLE_RATE });
    manda({ type: 'noteOn', note: 60, velocity: 100, hora: (5 * BLOCK + 90) / SAMPLE_RATE });
    const [altura] = bloque(5);
    assert.deepEqual([altura[0], altura[89], altura[90]], [0.25, 0.25, 0.5]);
  });

  test('anular quita lo que no ha sonado, y una tecla sin hora quita lo entregado de esa tecla', () => {
    manda({ type: 'noteOn', note: 48, velocity: 100, hora: BLOCK / SAMPLE_RATE });
    manda({ type: 'anular' });
    assert.ok(bloque(2)[2].every(v => v === 0));
    manda({ type: 'noteOff', note: 50, hora: 4 * BLOCK / SAMPLE_RATE });
    manda({ type: 'noteOn', note: 50, velocity: 100 });
    bloque(3);
    assert.ok(bloque(20)[2].every(v => v === 1.25));
  });
});
