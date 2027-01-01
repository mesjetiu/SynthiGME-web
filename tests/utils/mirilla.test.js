/**
 * La mirilla: el worklet solo cuenta por dónde va mientras se le mira, y con el sonido parado no se dice nada.
 */
import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { Mirilla } from '../../src/assets/js/utils/mirilla.js';

function montaje(estado = 'running') {
  const ctx = Object.assign(new EventTarget(), { state: estado });
  const port = Object.assign(new EventTarget(), { mandado: [], start() {}, postMessage(m) { this.mandado.push(m.value); } });
  const contar = (data) => port.dispatchEvent(Object.assign(new Event('message'), { data }));
  const poner = (state) => { ctx.state = state; ctx.dispatchEvent(new Event('statechange')); };
  return { ctx, nodo: { port }, port, contar, poner, m: new Mirilla() };
}

describe('la mirilla', () => {
  it('pide al mirar, avisa con lo que llega, y al dejarlo manda callar y no oye más', () => {
    const { ctx, nodo, port, contar, m } = montaje();
    m.enchufar(ctx, nodo);
    contar({ type: 'aqui', v: 1 });
    assert.deepEqual([m.lo, port.mandado], [null, []], 'sin mirar, nada');
    let avisos = 0;
    m.mirar(() => avisos++);
    contar({ type: 'active', value: true });
    contar({ type: 'aqui', v: 2 });
    assert.deepEqual([m.lo.v, avisos], [2, 1]);
    m.dejar();
    m.dejar();
    contar({ type: 'aqui', v: 3 });
    assert.deepEqual([m.lo, avisos, port.mandado], [null, 1, [true, false]]);
  });

  it('con el sonido parado no dice nada, y al volver pregunta otra vez', () => {
    const { ctx, nodo, port, contar, poner, m } = montaje('suspended');
    m.enchufar(ctx, nodo);
    let avisos = 0;
    m.mirar(() => avisos++);
    contar({ type: 'aqui', v: 0 });
    assert.deepEqual([m.lo, avisos], [null, 0]);
    poner('running');
    contar({ type: 'aqui', v: 4 });
    assert.equal(m.lo.v, 4);
    poner('interrupted');
    assert.deepEqual([m.lo, avisos], [null, 2]);
    assert.deepEqual(port.mandado, [true, true]);
  });

  it('se puede mirar antes de que haya sonido, y quitar el worklet mientras', () => {
    const { ctx, nodo, port, contar, m } = montaje();
    m.mirar(() => {});
    m.enchufar(ctx, nodo);
    assert.deepEqual(port.mandado, [true]);
    contar({ type: 'aqui', v: 1 });
    m.desenchufar();
    contar({ type: 'aqui', v: 2 });
    assert.equal(m.lo, null);
    m.dejar();
  });
});
