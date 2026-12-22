/**
 * Envelope Shaper: lo que pasa al tocar sus mandos con la envolvente en marcha,
 * al soltar antes de tiempo y al cambiar de modo a medias.
 *
 * Contra el worklet real. Referencias: manual técnico de 1982, sección 10
 * («if the triggering input is removed in the Gated mode, the cycle will be
 * aborted»; «Hold: … remain in the sustain phase until reset by changing the
 * function selector switch setting»).
 */

import { describe, it, before } from 'node:test';
import assert from 'node:assert/strict';

const SR = 48000;
const BLOQUE = 128;
const [GATED_FR, FREE_RUN, GATED, TRIGGERED, HOLD] = [0, 1, 2, 3, 4];
let Processor;

before(async () => {
  globalThis.sampleRate = SR;
  globalThis.AudioWorkletProcessor ??= class {
    constructor() { this.port = { onmessage: null, postMessage() {} }; }
  };
  const anterior = globalThis.registerProcessor;
  globalThis.registerProcessor = (_n, clase) => { Processor = clase; };
  await import('../../src/assets/js/worklets/envelopeShaper.worklet.js?en-marcha');
  globalThis.registerProcessor = anterior;
});

/** Dial (0-10) que da un tiempo en ms: 1 ms · 20000^(dial/10). */
const dial = (ms) => 10 * Math.log(ms) / Math.log(20000);

function crear(ajustes = {}) {
  const p = new Processor();
  const enviar = (type, value) => p.port.onmessage({ data: { type, value } });
  const valores = {
    setMode: GATED, setDelay: 0, setAttack: 0, setDecay: dial(100), setSustain: 7,
    setRelease: dial(100), setEnvelopeLevel: 4, setSignalLevel: 10, ...ajustes
  };
  for (const [tipo, valor] of Object.entries(valores)) enviar(tipo, valor);
  /** Avanza ms y devuelve la envolvente (Envelope Level 4 → 1.0 = tope). */
  const avanzar = (ms, { audio = 0, gate = null } = {}) => {
    const cv = [];
    const vca = [];
    for (let b = 0; b < Math.ceil(ms * SR / 1000 / BLOQUE); b++) {
      const salida = [new Float32Array(BLOQUE), new Float32Array(BLOQUE)];
      const entrada = [new Float32Array(BLOQUE).fill(audio)];
      if (gate !== null) entrada.push(new Float32Array(BLOQUE).fill(gate));
      p.process([entrada], [salida], {});
      cv.push(...salida[0]);
      vca.push(...salida[1]);
    }
    return { cv, vca, final: cv.at(-1), maximo: Math.max(...cv) };
  };
  return { p, enviar, avanzar };
}

/** Mayor salto entre dos muestras seguidas. */
const salto = (xs) => xs.reduce((m, x, i) => (i ? Math.max(m, Math.abs(x - xs[i - 1])) : 0), 0);

describe('Envelope Shaper: tocar los tiempos con la envolvente en marcha', () => {
  it('bajar Decay a mitad de la caída no dispara el nivel', () => {
    const { enviar, avanzar } = crear({ setDecay: dial(5000), setSustain: 3 });
    enviar('gate', true);
    avanzar(500);
    enviar('setDecay', dial(10));
    const { maximo, final } = avanzar(50);
    assert.ok(maximo <= 1.0001, `la envolvente llegó a ${maximo}`);
    assert.ok(Math.abs(final - 0.3) < 0.01, `acaba en el sustain: ${final}`);
  });

  it('bajar Release a mitad de la caída tampoco, y acaba antes', () => {
    const { enviar, avanzar } = crear({ setRelease: dial(5000) });
    enviar('gate', true);
    const antes = avanzar(300).final;
    enviar('gate', false);
    avanzar(500);
    enviar('setRelease', dial(10));
    const { maximo, final } = avanzar(50);
    assert.ok(maximo <= antes, `la envolvente llegó a ${maximo}`);
    assert.equal(final, 0);
  });

  for (const [mando, fase] of [['setAttack', 'la subida'], ['setDecay', 'la caída'], ['setRelease', 'el final']]) {
    it(`mover ${mando} en ${fase} sigue desde donde estaba, sin saltos`, () => {
      const { enviar, avanzar } = crear({ [mando]: dial(1000), setSustain: 5 });
      enviar('gate', true);
      if (mando === 'setRelease') { avanzar(300); enviar('gate', false); }
      const antes = avanzar(300);
      enviar(mando, dial(3000));
      const despues = avanzar(20);
      assert.ok(Math.abs(despues.cv[0] - antes.final) < 0.01, `${antes.final} → ${despues.cv[0]}`);
    });
  }
});

describe('Envelope Shaper: modo Gated al soltar', () => {
  it('soltar durante el Delay aborta el ciclo: no suena ni se queda colgada', () => {
    const { enviar, avanzar } = crear({ setDelay: dial(200) });
    enviar('gate', true);
    avanzar(50);
    enviar('gate', false);
    assert.equal(avanzar(1000).maximo, 0);
  });

  it('igual con el gate de la matriz', () => {
    const { avanzar } = crear({ setDelay: dial(200) });
    avanzar(50, { gate: 1 });
    assert.equal(avanzar(1000, { gate: 0 }).maximo, 0);
  });

  it('en Triggered, en cambio, el ciclo sigue solo hasta el final', () => {
    const { enviar, avanzar } = crear({ setMode: TRIGGERED, setDelay: dial(200) });
    enviar('gate', true);
    avanzar(50);
    enviar('gate', false);
    const { maximo, final } = avanzar(1000);
    assert.ok(maximo > 0.99);
    assert.equal(final, 0);
  });

  it('un toque que llega y se va entre dos bloques suena y termina', () => {
    const { enviar, avanzar } = crear();
    enviar('gate', true);
    enviar('gate', false);
    const { maximo, final } = avanzar(1000);
    assert.ok(maximo > 0.5, `suena (${maximo})`);
    assert.equal(final, 0, 'y no se queda sonando');
  });

  it('pulsar otra vez entre dos bloques vuelve a atacar en el Release', () => {
    const { enviar, avanzar } = crear({ setRelease: dial(2000) });
    enviar('gate', true);
    avanzar(300);
    enviar('gate', false);
    avanzar(500);
    enviar('gate', true);
    assert.ok(avanzar(50).maximo > 0.99);
  });
});

describe('Envelope Shaper: cambiar de modo con la envolvente en marcha', () => {
  for (const [nombre, modo] of [['Gated', GATED], ['Triggered', TRIGGERED], ['Gated F/R', GATED_FR]]) {
    it(`de Hold a ${nombre}, sin gate, cae y se apaga`, () => {
      const { enviar, avanzar } = crear({ setMode: HOLD });
      enviar('gate', true);
      avanzar(20);
      enviar('gate', false);
      assert.ok(Math.abs(avanzar(2000).final - 0.7) < 0.001, 'Hold se queda en el sustain');
      enviar('setMode', modo);
      assert.equal(avanzar(500).final, 0);
    });
  }

  it('de Hold a Free Run empieza a repetirse', () => {
    const { enviar, avanzar } = crear({ setMode: HOLD });
    enviar('gate', true);
    avanzar(20);
    enviar('gate', false);
    avanzar(500);
    enviar('setMode', FREE_RUN);
    const { cv } = avanzar(1000);
    assert.ok(Math.max(...cv) > 0.99 && Math.min(...cv) < 0.01);
  });
});

describe('Envelope Shaper: mandos de nivel sin chasquidos', () => {
  for (const [mando, desde, hasta, canal] of [
    ['setSustain', 9, 1, 'cv'], ['setEnvelopeLevel', 4, -4, 'cv'], ['setSignalLevel', 10, 0, 'vca']
  ]) {
    it(`${mando} de ${desde} a ${hasta} de golpe llega sin saltar`, () => {
      const { enviar, avanzar } = crear({ [mando]: desde });
      enviar('gate', true);
      const antes = avanzar(300, { audio: 1 })[canal];
      enviar(mando, hasta);
      const despues = avanzar(200, { audio: 1 })[canal];
      const recorrido = Math.abs(despues.at(-1) - antes.at(-1));
      assert.ok(recorrido > 0.1, 'el mando hace efecto');
      assert.ok(salto([antes.at(-1), ...despues]) < recorrido * 0.02, 'sin saltos');
    });
  }

  it('en reposo los niveles valen desde la primera muestra', () => {
    const { enviar, avanzar } = crear({ setEnvelopeLevel: -4, setSustain: 10 });
    enviar('gate', true);
    const { cv } = avanzar(5);
    assert.ok(Math.abs(Math.min(...cv) + 1) < 0.001);
  });
});
