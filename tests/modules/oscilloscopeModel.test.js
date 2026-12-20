/**
 * De los mandos del Gould OS300 a sus magnitudes (modules/oscilloscopeModel.js).
 * Los números, del manual de servicio y de su esquema:
 * module_research/oscilloscope/NOTAS.md.
 */

import { describe, it } from 'node:test';
import assert from 'node:assert/strict';

import { oscilloscopeConfig } from '../../src/assets/js/configs/index.js';
import {
  channelVoltsPerCm, idleTraces, initialControls, inputLoadGain, normalizeControl,
  oscilloscopeControls, scopeSettings, sweepSecondsPerCm, triggerSource
} from '../../src/assets/js/modules/oscilloscopeModel.js';

const controls = (changes = {}) => ({ ...initialControls(), ...changes });
const settings = (changes) => scopeSettings(controls(changes));
const near = (a, b, tol = 1e-9) => assert.ok(Math.abs(a - b) <= tol, `${a} ≠ ${b}`);

describe('mandos del Gould OS300', () => {
  it('los del aparato: 9 perillas, 4 selectores, 8 botones y 2 deslizantes', () => {
    assert.equal(Object.keys(oscilloscopeControls).length, 23);
    for (const [key, { min, max, initial }] of Object.entries(oscilloscopeControls)) {
      assert.ok(min < max && initial >= min && initial <= max, key);
    }
  });

  it('escalas 1-2-5 del frontal: VOLTS/CM de 10 V a 2 mV y TIME/CM de 0,2 s a 0,5 µs', () => {
    const { voltsPerCm, secondsPerCm } = oscilloscopeConfig;
    assert.deepEqual([voltsPerCm.length, voltsPerCm[0], voltsPerCm.at(-1)], [12, 10, 0.002]);
    assert.deepEqual([secondsPerCm.length, secondsPerCm[0], secondsPerCm.at(-1)], [18, 0.2, 0.5e-6]);
    for (const scale of [voltsPerCm, secondsPerCm]) {
      for (let i = 1; i < scale.length; i++) {
        const ratio = scale[i - 1] / scale[i];
        assert.ok(Math.abs(ratio - 2) < 1e-6 || Math.abs(ratio - 2.5) < 1e-6, `${scale[i - 1]} → ${scale[i]}`);
      }
    }
  });

  it('valores: a su recorrido, los que van a saltos enteros, y lo que no es número fuera', () => {
    assert.equal(normalizeControl('timebase', 3.4), 3);
    assert.equal(normalizeControl('timebase', 99), 17);
    assert.equal(normalizeControl('positionCh1', 1.25), 1.25);
    assert.equal(normalizeControl('slope', true), 1);
    for (const bad of ['x', null, '', undefined, NaN]) assert.equal(normalizeControl('focus', bad), null);
    assert.equal(normalizeControl('timeScale', 1), null);
  });
});

describe('escalas', () => {
  it('con VAR en CAL valen lo que dice la serigrafía', () => {
    near(channelVoltsPerCm(controls({ voltsCh1: 3 }), 1), 1);
    near(sweepSecondsPerCm(controls({ timebase: 7 })), 1e-3);
  });

  it('VAR las estira: 2,5 veces los voltios y 3 el tiempo', () => {
    near(channelVoltsPerCm(controls({ voltsCh2: 3, varSensCh2: 0 }), 2), 2.5);
    near(sweepSecondsPerCm(controls({ timebase: 7, varSweep: 0 })), 3e-3);
  });

  it('a 1 V/cm, el 1,0 digital (4 V) sube 4 cm', () => {
    near(settings({ voltsCh1: 3 }).ch1.gain, 4);
  });
});

describe('botones', () => {
  it('fuera, lo de debajo; dentro, lo de encima', () => {
    const out = settings({ triggerCh2: 0, triggerDc: 0 });
    assert.deepEqual(
      [out.invert, out.brightLine, out.trigger.source, out.trigger.ac, out.trigger.slope, out.magnification],
      [false, true, 'ch1', false, 1, 1]
    );
    const s = settings({ invert: 1, brightLine: 1, triggerAc: 1, triggerDc: 0, slope: 1, magnifier: 1 });
    assert.deepEqual(
      [s.invert, s.brightLine, s.trigger.ac, s.trigger.slope, s.magnification],
      [true, false, true, -1, 10]
    );
  });

  it('fuente de disparo: CH1, CH2 o, con los dos metidos, EXT', () => {
    assert.equal(triggerSource({ triggerCh1: 1, triggerCh2: 0 }), 'ch1');
    assert.equal(triggerSource({ triggerCh1: 0, triggerCh2: 1 }), 'ch2');
    assert.equal(triggerSource({ triggerCh1: 1, triggerCh2: 1 }), 'ext');
  });

  it('AC y DC metidos, TV: cuadros de 100 µs/cm para abajo, líneas más rápido', () => {
    const tv = { triggerAc: 1, triggerDc: 1 };
    const at = (seconds) => settings({ ...tv, timebase: oscilloscopeConfig.secondsPerCm.indexOf(seconds) }).trigger;
    assert.deepEqual([at(0.1e-3).tv, at(0.1e-3).tvField, at(50e-6).tvField], [true, true, false]);
    assert.equal(settings().trigger.tv, false);
  });

  it('en DUAL trocea de 0,5 ms/cm para abajo y alterna más rápido', () => {
    const at = (seconds) => settings({ timebase: oscilloscopeConfig.secondsPerCm.indexOf(seconds) });
    assert.equal(at(0.5e-3).chopped, true);
    assert.equal(at(0.2e-3).chopped, false);
    assert.ok(at(0.5e-3).holdoff > at(0.2e-3).holdoff);
  });
});

describe('sin señal', () => {
  const lines = (changes) => {
    const { vertices: v, strokes } = idleTraces(controls(changes));
    const list = [];
    for (let s = 0; s < strokes.length; s += 3) {
      const i = strokes[s + 1] * 3;
      list.push({ channel: strokes[s], x0: v[i], y: v[i + 1], x1: v[i + 3] });
    }
    return list;
  };

  it('DUAL enseña una línea por canal, a su altura y de lado a lado', () => {
    const both = lines({ positionCh1: -1, positionCh2: 3 });
    assert.deepEqual(both.map((l) => [l.channel, l.y]), [[1, -1], [2, 3]]);
    for (const l of both) assert.ok(l.x0 <= -5 && l.x1 >= 5);
  });

  it('CH1 o CH2, la suya; ADD, una con las dos posiciones sumadas', () => {
    const mode = (m) => oscilloscopeConfig.modes.indexOf(m);
    assert.deepEqual(lines({ mode: mode('ch1') }).map((l) => l.channel), [1]);
    assert.deepEqual(lines({ mode: mode('ch2') }).map((l) => l.channel), [2]);
    assert.deepEqual(lines({ mode: mode('add'), positionCh1: 1, positionCh2: 2 }).map((l) => l.y), [3]);
  });

  it('X-Y, un punto; con BRIGHT LINE apagada o el aparato apagado, nada', () => {
    const [dot, ...rest] = lines({ mode: 0, positionX: 1, positionCh2: 2 });
    assert.equal(rest.length, 0);
    assert.deepEqual([dot.x0, dot.x1, dot.y], [1, 1, 2]);
    assert.equal(lines({ brightLine: 1 }).length, 0);
    assert.equal(lines({ intensity: 0 }).length, 0);
  });

  it('el barrido mide 11,7 cm: corrido a la izquierda se le ve el final', () => {
    const [line] = lines({ positionX: -4 });
    near(line.x1, 2.7, 1e-6);
  });
});

describe('nudo de entrada: pines contra 1 MΩ', () => {
  it('con un pin de 100 kΩ llega el 91 % y con dos iguales se hace la media', () => {
    near(inputLoadGain([1]), 1 / 1.1);
    near(2 * inputLoadGain([1, 1]), 2 / 2.1);
  });

  it('un pin que invierte carga igual', () => {
    near(inputLoadGain([-1, 1]), inputLoadGain([1, 1]));
  });
});
