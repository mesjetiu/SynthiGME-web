/**
 * El «montaje típico» del Handbook del Synthi 100 (PDF 83), entero y con los
 * worklets de verdad: el teclado, el secuenciador y su reloj.
 *
 *   Reloj del secuenciador a su entrada; el tono del teclado a la capa A y su
 *   puerta a la llave 1; la salida A al oscilador 1 y la llave 1 a la envolvente.
 *   Reloj a 8, solo la palanca A+K1 abajo, «pitch spread» y nivel A a 9.
 *   Afinar: primero el «spread» y luego el nivel. Grabar, parar, proteger,
 *   volver al principio y oírlo; y al revés, a pasos, y grabando encima.
 *
 * Lo del oscilador es lineal (1 V por octava), así que aquí basta con los
 * voltios. Con los pines puestos y midiendo hercios está en
 * design/secuenciador/comprobar.mjs.
 */

import { describe, it, before, beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import sequencerConfig from '../../src/assets/js/configs/modules/sequencer.config.js';

const V = 4, BLOCK = 128, SR = 48000;
const A = 2, KEY1 = 4, C = 5, RELOJ = 12;
const E_RELOJ = 0, E_FORWARD = 2, E_ACE = 5, E_TECLA = 7;
// Las cinco octavas del teclado, del do 36 (0 V) al 96 (5 V): caben enteras en
// los 0-7 V que se graban
const GRAVE = 36, AGUDA = 96;

let Teclado, Secuenciador, teclado, sec, reloj, tocado;
before(async () => {
  globalThis.sampleRate = SR;
  globalThis.AudioWorkletProcessor = class {
    constructor() { this.port = { onmessage: null, sent: [], postMessage(m) { this.sent.push(m); } }; }
  };
  globalThis.registerProcessor = (_n, c) => { Teclado = c; };
  await import('../../src/assets/js/worklets/keyboard.worklet.js?montaje');
  globalThis.registerProcessor = (_n, c) => { Secuenciador = c; };
  await import('../../src/assets/js/worklets/sequencer.worklet.js?montaje');
});

const alTeclado = (data) => teclado.port.onmessage({ data });
const alSec = (data) => sec.port.onmessage({ data });
const boton = (value) => alSec({ type: 'button', value });
const mando = (knob, value) => alSec({ type: 'setKnob', knob, value });
const palanca = (nombre, abajo) => alSec({ type: 'setSwitch', switch: nombre, value: abajo });
const visor = () => sec.port.sent.filter(m => ['counter', 'reset', 'overflow', 'testMode'].includes(m.type)).at(-1);

/** Suena `seg` segundos con los pines puestos. Devuelve lo que dan A, la llave 1 y C al final. */
function sonar(seg, { arranca = false } = {}) {
  let s;
  for (let b = 0; b < Math.ceil(seg * SR / BLOCK); b++) {
    const t = [Array.from({ length: 3 }, () => new Float32Array(BLOCK))];
    teclado.process([], t);
    const e = Array.from({ length: 8 }, () => []);
    e[E_RELOJ] = [reloj];
    e[E_ACE] = [t[0][0]];
    e[E_TECLA] = [t[0][2]];
    if (arranca) e[E_FORWARD] = [t[0][2]];
    s = [Array.from({ length: 13 }, () => new Float32Array(BLOCK))];
    sec.process(e, s, {});
    reloj = s[0][RELOJ];
  }
  tocado = { a: s[0][A][127] * V, puerta: s[0][KEY1][127] * V, c: s[0][C][127] * V };
  return tocado;
}
function tecla(nota, seg) {
  alTeclado({ type: 'noteOn', note: nota, velocity: 100 });
  const s = sonar(seg);
  alTeclado({ type: 'noteOff', note: nota });
  return s;
}
/** Cents de más o de menos en la salida A para una nota, con el oscilador afinado en la central. */
const cents = (volts, nota, referencia) => (volts - referencia) * 1200 - (nota - 66) * 100;

/** Lo que se desafina cada nota del teclado respecto a la de en medio. */
function desafinacion() {
  const v = {};
  boton('masterReset');
  boton('runForward');
  for (let n = GRAVE; n <= AGUDA; n++) v[n] = tecla(n, 0.1).a;
  boton('stop');
  return Object.entries(v).map(([n, x]) => cents(x, +n, v[66]));
}
const peor = (x) => Math.max(...x.map(Math.abs));

beforeEach(() => {
  teclado = new Teclado();
  sec = new Secuenciador({ processorOptions: sequencerConfig.audio });
  reloj = new Float32Array(BLOCK);
  alTeclado({ type: 'setPitchSpread', value: 9 });
  alTeclado({ type: 'setGateLevel', value: 5 });
  for (const k of 'ABCDEF') mando(`voltage${k}`, 9);
  mando('key1', 5);
  alSec({ type: 'setClockRate', value: 8 });
  palanca('abKey1', true);
});

describe('«A typical arrangement» del Handbook', () => {
  it('con todo a 9 suena ya algo parecido: lo que entra sale, a poco más de medio peldaño', () => {
    boton('masterReset');
    boton('runForward');
    for (const n of [GRAVE + 4, 60, 66, 79, AGUDA]) {
      const s = tecla(n, 0.2);
      assert.ok(Math.abs(s.a - ((n - GRAVE) / 12)) <= 7 / 255 * (0.5 + sequencerConfig.audio.adcNoise), `nota ${n}: ${s.a}`);
      assert.equal(s.puerta, 5);
      assert.equal(sonar(0.2).puerta, 0, 'al soltar, la llave se apaga');
    }
  });

  it('«almost certainly tuning will not be correct»: a 9 y 9 hay notas a un octavo de tono', () => {
    const d = peor(desafinacion());
    assert.ok(d > 15 && d < 35, `${d} cents`);
  });

  it('«some fluctuation in pitch when a note is held down»: a 9 bailan unas notas y otras no; a tres peldaños por semitono, ninguna', () => {
    // Las notas que, sostenidas, no dan siempre lo mismo
    const bailan = () => {
      boton('masterReset');
      boton('runForward');
      const cuales = [];
      for (let n = GRAVE; n <= AGUDA; n++) {
        alTeclado({ type: 'noteOn', note: n, velocity: 100 });
        const v = Array.from({ length: 10 }, () => sonar(0.08).a);
        alTeclado({ type: 'noteOff', note: n });
        const [min, max] = [Math.min(...v), Math.max(...v)];
        assert.ok(max - min < 7 / 255 * 1.01, `nota ${n}: baila entre dos peldaños, no más`);
        if (max > min) cuales.push(n);
      }
      return cuales;
    };
    const a9 = bailan();
    assert.ok(a9.includes(50) && a9.includes(78), `las que caen entre dos peldaños: ${a9}`);
    assert.ok(![GRAVE, 38, 60, 64, 72].some(n => a9.includes(n)), `y no las demás: ${a9}`);
    alTeclado({ type: 'setPitchSpread', value: 9 * 3 * 12 * 7 / 255 });
    assert.deepEqual(bailan(), []);
  });

  it('«then set the layer output control to give the correct musical intervals»: se puede, y queda a menos de 2 cents', () => {
    // Tres peldaños por semitono: 3 × 7/255 V × 12 = 0,988 V por octava. El
    // nivel ha de devolver lo que falta, y eso es pasar de 9
    const porOctava = 3 * 12 * 7 / 255;
    alTeclado({ type: 'setPitchSpread', value: 9 * porOctava });
    const nivel = 9 / porOctava;
    assert.ok(nivel > 9 && nivel < 10, `el mando llega: ${nivel}`);
    mando('voltageA', nivel);
    const d = peor(desafinacion());
    assert.ok(d < 2, `${d} cents`);
  });

  it('grabar, parar, proteger, volver al principio y oír lo mismo', () => {
    const melodia = [[60, 0.3], [64, 0.3], [67, 0.6], [72, 0.3], [65, 0.9]];
    boton('masterReset');
    boton('runForward');
    const alGrabar = [];
    for (const [n, seg] of melodia) {
      tecla(n, seg);
      sonar(0.15);
    }
    const hasta = sec._counter;
    boton('stop');
    assert.ok(hasta > 35 && hasta < 50, `14 pasos por segundo: ${hasta}`);
    for (let p = 1; p <= hasta; p++) alGrabar.push([...sec._eventMemory.subarray(p * 8, p * 8 + 8)].join());
    // Quieto, no pasa nada más
    tecla(80, 0.5);
    assert.equal(sec._counter, hasta);

    palanca('abKey1', false);
    boton('resetSequence');
    assert.equal(visor().text, '0000');
    boton('runForward');
    // Se toca otra cosa encima: ya no se graba
    alTeclado({ type: 'noteOn', note: 90, velocity: 100 });
    const oido = [];
    let paso = 0;
    while (sec._counter < hasta) {
      const s = sonar(BLOCK / SR);
      if (sec._counter !== paso && s) { paso = sec._counter; oido.push(sonar(0.01)); }
    }
    boton('stop');
    const notas = [];
    for (const { a, puerta } of oido) {
      const n = puerta > 1 ? Math.round(a * 12) + GRAVE : null;
      if (n !== null && n !== notas.at(-1)?.[0]) notas.push([n, 0]);
      if (n !== null) notas.at(-1)[1]++;
    }
    assert.deepEqual(notas.map(([n]) => n), melodia.map(([n]) => n));
    notas.forEach(([n, pasos], i) => assert.ok(Math.abs(pasos - melodia[i][1] * 14.4) <= 1.5, `la nota ${n} dura ${pasos} pasos`));
    for (let p = 1; p <= hasta; p++) assert.equal([...sec._eventMemory.subarray(p * 8, p * 8 + 8)].join(), alGrabar[p - 1], `paso ${p} intacto`);
  });

  it('al revés, a pasos hacia delante y atrás, y grabar encima de uno solo', () => {
    boton('masterReset');
    for (const n of [60, 62, 64, 65, 67]) {
      alTeclado({ type: 'noteOn', note: n, velocity: 100 });
      sonar(0.01);
      boton('stepForward');
      alTeclado({ type: 'noteOff', note: n });
    }
    palanca('abKey1', false);
    const nota = () => Math.round(sonar(0.01).a * 12) + GRAVE;
    assert.equal(nota(), 67);
    const vistas = [];
    boton('runReverse');
    while (sec._counter > 1) { sonar(BLOCK / SR); if (nota() !== vistas.at(-1)) vistas.push(nota()); }
    boton('stop');
    assert.deepEqual(vistas.filter(n => n !== 67), [65, 64, 62, 60]);
    boton('stepForward');
    assert.equal(nota(), 62);
    boton('stepReverse');
    assert.equal(nota(), 60);

    // El tercero, otra nota
    boton('stepForward');
    palanca('abKey1', true);
    alTeclado({ type: 'noteOn', note: 71, velocity: 100 });
    sonar(0.01);
    boton('stepForward');
    palanca('abKey1', false);
    alTeclado({ type: 'noteOff', note: 71 });
    boton('resetSequence');
    const quedan = [1, 2, 3, 4, 5].map(() => { boton('stepForward'); return nota(); });
    assert.deepEqual(quedan, [60, 62, 71, 65, 67]);
  });

  it('otra capa encima, mientras suena la primera', () => {
    boton('masterReset');
    boton('runForward');
    tecla(60, 0.5);
    boton('stop');
    palanca('abKey1', false);
    palanca('cdKey2', true);
    boton('resetSequence');
    boton('runForward');
    const s = tecla(72, 0.3);
    assert.equal(Math.round(s.a * 12) + GRAVE, 60);
    assert.equal(Math.round(s.c * 12) + GRAVE, 72);
  });

  it('«start from first key down»: la puerta del teclado también a Run Forward', () => {
    boton('masterReset');
    sonar(0.5, { arranca: true });
    assert.equal(sec._counter, 0, 'espera');
    alTeclado({ type: 'noteOn', note: 60, velocity: 100 });
    sonar(0.5, { arranca: true });
    assert.ok(sec._counter >= 6, `va por el ${sec._counter}`);
    assert.ok(sec._eventMemory[8] > 0, 'la nota que arranca queda en el paso 1');
  });
});
