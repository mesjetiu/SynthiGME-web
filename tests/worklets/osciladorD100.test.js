/**
 * El oscilador contra los planos de 1982 (D100-02 C1) y la hoja del CEM 3340.
 * De dónde sale cada número: module_research/oscillators/comprobacion_2026-12.md.
 */

import { describe, it, before } from 'node:test';
import assert from 'node:assert/strict';

import {
  frecuenciaPedida, cicloDelPulso, dialParaCiclo, limitesDeFrecuencia,
  VPP_SENO, VPP_SIERRA, VPP_TRIANGULO, VPP_PULSO
} from '../../src/assets/js/utils/osciladorD100.js';

const SR = 48000;
const BLOQUE = 128;
let Oscilador;

before(async () => {
  globalThis.sampleRate = SR;
  globalThis.AudioWorkletProcessor ??= class {
    constructor() { this.port = { onmessage: null, postMessage() {} }; }
  };
  const anterior = globalThis.registerProcessor;
  globalThis.registerProcessor = (nombre, clase) => { if (nombre === 'synth-oscillator') Oscilador = clase; };
  await import('../../src/assets/js/worklets/synthOscillator.worklet.js?d100');
  globalThis.registerProcessor = anterior;
});

const nuevo = () => new Oscilador({ processorOptions: { mode: 'multi' } });

/** Hace sonar el oscilador; `parametros` son números o funciones de la muestra. Voltios de A y de B. */
function sonar(osc, parametros, { muestras = 9600, sincronismo } = {}) {
  const base = {
    frequency: 250, minFrequency: 0.8, maxFrequency: 71000, detune: 0, pulseWidth: 0.5, symmetry: 0.5,
    gain: 1, sineLevel: 0, sawLevel: 0, triLevel: 0, pulseLevel: 0, ...parametros
  };
  const a = new Float32Array(muestras);
  const b = new Float32Array(muestras);
  for (let t = 0; t < muestras; t += BLOQUE) {
    const p = Object.fromEntries(Object.entries(base).map(([k, v]) => [k,
      typeof v === 'function' ? Float32Array.from({ length: BLOQUE }, (_, i) => v(t + i)) : new Float32Array([v])]));
    const salidas = [[new Float32Array(BLOQUE)], [new Float32Array(BLOQUE)]];
    const entrada = sincronismo ? [[Float32Array.from({ length: BLOQUE }, (_, i) => sincronismo(t + i))]] : [[]];
    osc.process(entrada, salidas, p);
    for (let i = 0; i < BLOQUE && t + i < muestras; i++) {
      a[t + i] = salidas[0][0][i] * 4;
      b[t + i] = salidas[1][0][i] * 4;
    }
  }
  return { a, b };
}

const max = x => x.reduce((m, v) => Math.max(m, v), -Infinity);
const min = x => x.reduce((m, v) => Math.min(m, v), Infinity);
const vpp = x => max(x) - min(x);
const media = x => x.reduce((s, v) => s + v, 0) / x.length;
const subidas = x => x.reduce((n, v, i) => n + (i > 0 && x[i - 1] < 0 && v >= 0 ? 1 : 0), 0);
const cerca = (v, esperado, tol, que = '') => assert.ok(Math.abs(v - esperado) <= tol, `${que} ${v}, y no ${esperado}`);

describe('Mando de frecuencia', () => {
  it('250 Hz en el 6, y 1,6 octavas por unidad: dieciséis en diez vueltas', () => {
    cerca(frecuenciaPedida(6), 250, 1e-6);
    cerca(Math.log2(frecuenciaPedida(10) / frecuenciaPedida(0)), 16, 1e-9);
    cerca(frecuenciaPedida(6, { cvVoltage: 1 }), 500, 1e-6);
  });

  it('LO no es la décima parte: el mando solo llega a unos 57 Hz', () => {
    cerca(frecuenciaPedida(10, { rangeLow: true }), 57.2, 0.2);
  });

  it('el suelo es de la suma: una tensión sube desde lo que pide el mando, no desde el suelo', () => {
    const { min: suelo } = limitesDeFrecuencia(false);
    // El 0 del mando pide 0,32 Hz y suena a 0,8: con 4 octavas más son 5,2 Hz, no 12,9
    const frequency = frecuenciaPedida(0);
    const parado = sonar(nuevo(), { frequency, minFrequency: suelo, sawLevel: 1 }, { muestras: SR * 5 });
    cerca(subidas(parado.a), 4, 0.1, 'ciclos en 5 s');
    const movido = sonar(nuevo(), { frequency, minFrequency: suelo, detune: 4800, sawLevel: 1 }, { muestras: SR * 5 });
    cerca(subidas(movido.a) / 5, 5.15, 0.25, 'Hz');
  });

  it('la tensión de la matriz llega en el acto, sin deslizarse', () => {
    const osc = nuevo();
    sonar(osc, { sawLevel: 1 }, { muestras: 1280 });
    sonar(osc, { sawLevel: 1, detune: 1200 }, { muestras: 128 });
    cerca(osc._smoothedDetune, 1200, 1);
  });
});

describe('Ondas y voltios', () => {
  it('cada una con los suyos, a tope', () => {
    cerca(vpp(sonar(nuevo(), { sineLevel: 1 }).a), VPP_SENO, 0.05, 'seno');
    cerca(vpp(sonar(nuevo(), { sawLevel: 1 }).a), VPP_SIERRA, 0.2, 'sierra');
    cerca(vpp(sonar(nuevo(), { triLevel: 1 }).b), VPP_TRIANGULO, 0.1, 'triángulo');
    cerca(vpp(sonar(nuevo(), { pulseLevel: 1 }).b), VPP_PULSO, 0.2, 'pulso');
  });

  it('el seno tiene en torno a un 1,4 % de distorsión, como el del circuito ajustado', () => {
    const { a } = sonar(nuevo(), { sineLevel: 1 }, { muestras: 192 * 100 });
    const cola = a.subarray(192 * 50);
    const armonico = n => {
      let re = 0; let im = 0;
      cola.forEach((v, i) => { re += v * Math.cos(2 * Math.PI * n * i / 192); im += v * Math.sin(2 * Math.PI * n * i / 192); });
      return Math.hypot(re, im);
    };
    const thd = Math.hypot(...[2, 3, 4, 5, 6, 7, 8, 9].map(armonico)) / armonico(1);
    assert.ok(thd > 0.008 && thd < 0.02, `${thd}`);
  });

  it('Sine Shape: a la derecha picos hacia arriba, a la izquierda hacia abajo, y en los topes casi nada', () => {
    const cola = symmetry => sonar(nuevo(), { sineLevel: 1, symmetry }).a.subarray(4800);
    const derecha = cola(0.7);
    const izquierda = cola(0.3);
    assert.ok(max(derecha) - media(derecha) > 1.3 * (media(derecha) - min(derecha)));
    assert.ok(media(izquierda) - min(izquierda) > 1.3 * (max(izquierda) - media(izquierda)));
    for (const [tope, continua] of [[1, -4.05], [0, 4.05]]) {
      assert.ok(vpp(cola(tope)) < 0.02);
      cerca(media(cola(tope)), continua, 0.02);
    }
  });
});

describe('Ancho del pulso', () => {
  const arriba = parametros => {
    const cola = sonar(nuevo(), { pulseLevel: 1, ...parametros }).b.subarray(4800);
    return cola.reduce((n, v) => n + (v > 0 ? 1 : 0), 0) / cola.length;
  };

  it('la cuadrada, en 5,5; en los dos extremos del recorrido no hay onda', () => {
    cerca(cicloDelPulso(5.5), 0.5, 1e-9);
    cerca(dialParaCiclo(0.25), 4, 1e-9);
    assert.equal(arriba({ pulseWidth: cicloDelPulso(2) }), 0);
    assert.equal(arriba({ pulseWidth: cicloDelPulso(9) }), 1);
    cerca(arriba({ pulseWidth: cicloDelPulso(7) }), 0.75, 0.01);
  });

  it('una tensión rápida también lo mueve: a 100 Hz queda más de tres cuartas partes', () => {
    const osc = nuevo();
    let alto = 0;
    let bajo = 1;
    const pulseWidth = n => 0.5 + 0.2 * Math.sin(2 * Math.PI * 100 * n / SR);
    sonar(osc, { pulseWidth }, { muestras: 4800 });
    for (let bloque = 0; bloque < 15; bloque++) {
      const t0 = 4800 + bloque * BLOQUE;
      sonar(osc, { pulseWidth: n => pulseWidth(n + t0) }, { muestras: BLOQUE });
      alto = Math.max(alto, osc._smoothedPulseWidth);
      bajo = Math.min(bajo, osc._smoothedPulseWidth);
    }
    assert.ok(alto - bajo > 0.3, `${alto - bajo}`);
  });
});

describe('Sincronismo', () => {
  const cuadrada = hz => n => (((n * hz / SR) % 1) < 0.5 ? 1 : -1);
  const seno = hz => n => Math.sin(2 * Math.PI * hz * n / SR);
  const saltos = sincronismo => {
    const osc = nuevo();
    const original = osc._sync.bind(osc);
    let n = 0;
    osc._sync = x => { const antes = osc.phase; original(x); if (osc.phase !== antes) n++; };
    sonar(osc, { frequency: 330, triLevel: 1 }, { muestras: SR, sincronismo });
    return n;
  };

  it('un flanco le da la vuelta a la onda; no la pone a cero', () => {
    const osc = nuevo();
    // Un flanco de bajada solo actúa mientras el triángulo del chip sube (primera mitad)
    osc.phase = 0.2;
    for (let i = 0; i < 10; i++) osc._sync(1);
    osc.phase = 0.2;
    osc._sync(-1);
    cerca(osc.phase, 0.8, 1e-9);
    // Y ahora que baja, uno de subida se la da otra vez
    for (let i = 0; i < 10; i++) osc._sync(-1);
    osc._sync(1);
    cerca(osc.phase, 0.2, 1e-9);
  });

  it('un pulso engancha al oscilador a su frecuencia', () => {
    const osc = nuevo();
    const { b } = sonar(osc, { frequency: 330, triLevel: 1 }, { muestras: SR * 2, sincronismo: cuadrada(300) });
    const cola = b.subarray(SR);
    const periodo = SR / 300;
    let distinto = 0;
    for (let i = 0; i + periodo < cola.length; i++) distinto = Math.max(distinto, Math.abs(cola[i] - cola[i + periodo]));
    assert.ok(distinto < 0.5, `se repite cada ciclo del maestro, con ${distinto} V de diferencia`);
  });

  it('un seno lento o una señal floja no lo mueven', () => {
    assert.equal(saltos(seno(50)), 0);
    assert.equal(saltos(n => 0.02 * cuadrada(300)(n)), 0);
    assert.ok(saltos(cuadrada(300)) > 200);
  });
});
