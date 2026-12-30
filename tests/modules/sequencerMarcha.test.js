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

describe('SequencerModule: botones apretados antes de que haya sonido', () => {
  const marcha = (s) => { const { paso, transporte } = s.bloques().entregar().sec.marcha; return { paso, transporte }; };

  it('se cumplen, y por su orden, en cuanto llega el worklet', () => {
    const s = secuenciador({ audio: false });
    for (const b of ['stepForward', 'stepForward', 'runForward']) s.sec.pressButton(b);
    s.arrancar();
    const con = secuenciador();
    for (const b of ['stepForward', 'stepForward', 'runForward']) con.sec.pressButton(b);
    assert.equal(marcha(con).transporte, 1);
    assert.deepEqual(marcha(s), marcha(con), 'igual que con el sonido ya puesto');
    s.pulso(); con.pulso();
    assert.deepEqual(marcha(s), marcha(con), 'y una sola vez');
  });

  it('lo que se coloca después manda: ni un patch ni una sala arrastran botones de antes', () => {
    const s = secuenciador({ audio: false });
    s.sec.pressButton('runForward');
    s.sec.ponerMarcha();
    s.arrancar();
    assert.deepEqual(marcha(s), { paso: 0, transporte: 0 });

    const otro = secuenciador({ audio: false });
    otro.sec.pressButton('runForward');
    otro.sec.setPapel('seguidor');
    otro.arrancar();
    otro.sec.setPapel('solo');
    assert.equal(marcha(otro).transporte, 0);
  });
});
