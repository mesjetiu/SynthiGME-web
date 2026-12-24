/** Por dónde va el secuenciador, y colocarlo: de ello dependen Atrás y Repetir en los tutoriales. */
import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { SequencerModule } from '../../src/assets/js/modules/sequencerModule.js';
import { secuenciador } from '../mocks/secuenciador.mock.js';

const visto = (s) => { const v = []; s.sec.onCounterChange = (n) => v.push(n); s.sec.onOverflow = () => v.push('ofof'); return v; };

describe('SequencerModule: por dónde va', () => {
  it('se sabe también fuera de una sala, sin avisar a nadie', () => {
    const s = secuenciador();
    assert.ok(s.sec instanceof SequencerModule);
    s.sec.onMarcha = () => assert.fail('solo el que lo lleva en una sala');
    assert.deepEqual([s.sec.marcha.paso, s.sec.marcha.transporte], [0, 0]);
    s.sec.pressButton('runForward');
    s.pulso(3).entregar();
    assert.deepEqual([s.sec.marcha.paso, s.sec.marcha.transporte], [3, 1]);
    s.sec.pressButton('runReverse');
    s.pulso(5).entregar();
    assert.equal(s.sec.marcha.desborde, true);
  });

  it('se coloca donde estaba, y sigue desde ahí', () => {
    const s = secuenciador();
    s.sec.pressButton('runForward');
    s.pulso(3).entregar();
    const { marcha } = s.sec;
    s.pulso(4).entregar();
    const v = visto(s);
    s.sec.ponerMarcha(marcha);
    assert.deepEqual(v, [3], 'el visor, en el acto');
    s.entregar();
    s.pulso().entregar();
    assert.equal(s.sec.marcha.paso, 4);
  });

  it('sin decir dónde, parado en el 0 y con las salidas a cero', () => {
    const s = secuenciador();
    s.poner(5, 5); s.sec.setSwitch('abKey1', true); s.sec.setKnob('voltageA', 9);
    s.sec.pressButton('runForward');
    s.pulso(3).entregar();
    assert.ok(s.bloques().sale(2) > 4);
    s.sec.ponerMarcha();
    s.pulso(3).entregar();
    assert.deepEqual([s.sec.marcha.paso, s.sec.marcha.transporte], [0, 0]);
    assert.equal(s.sale(2), 0);
  });

  it('sin audio se queda apuntado, y al arrancarlo suena desde ahí', () => {
    const s = secuenciador({ audio: false });
    s.sec.ponerMarcha({ paso: 7, transporte: 1, desborde: false, salida: 0, vista: 0 });
    s.arrancar();
    s.pulso(2).entregar();
    assert.equal(s.sec.marcha.paso, 9);
  });
});
