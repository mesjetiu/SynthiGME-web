/**
 * Un ordenador sin tarjeta de sonido: en Firefox, `resume()` ni se cumple ni falla. Esperándolo, no se cargaba
 * ningún sonido ni empezaba ningún tutorial (24-dic-2026).
 */
import { afterEach, beforeEach, describe, it, mock } from 'node:test';
import assert from 'node:assert/strict';
import '../mocks/localStorage.mock.js';
import { noHayPorDonde, reanudar } from '../../src/assets/js/utils/audio.js';

/** Un contexto que solo arranca cuando se le dice. */
function contexto() {
  const ctx = new EventTarget();
  let suena;
  ctx.state = 'suspended';
  ctx.resume = () => new Promise(r => { suena = r; });
  ctx.arrancar = () => { ctx.state = 'running'; suena(); ctx.dispatchEvent(new Event('statechange')); };
  return ctx;
}

const pasa = async (ms) => {
  for (let t = 0; t < ms; t += 100) {
    mock.timers.tick(100);
    for (let i = 0; i < 10; i++) await Promise.resolve();
  }
};

describe('Reanudar el sonido', () => {
  let avisos;
  let antes;
  let gesto;
  beforeEach(() => {
    mock.timers.enable({ apis: ['setTimeout'] });
    antes = ['document', 'navigator'].map(k => [k, Object.getOwnPropertyDescriptor(globalThis, k)]);
    avisos = [];
    gesto = { hasBeenActive: false };
    const document = new EventTarget();
    for (const que of ['synth:sinSalida', 'synth:conSalida']) document.addEventListener(que, () => avisos.push(que));
    Object.defineProperty(globalThis, 'document', { value: document, configurable: true, writable: true });
    Object.defineProperty(globalThis, 'navigator', { value: { userActivation: gesto }, configurable: true, writable: true });
  });
  afterEach(() => {
    mock.timers.reset();
    for (const [k, d] of antes) d ? Object.defineProperty(globalThis, k, d) : delete globalThis[k];
  });

  it('sin gesto espera lo que haga falta, y sin avisar: es el navegador, que no deja', async () => {
    const ctx = contexto();
    let da;
    reanudar(ctx).then(r => { da = r; });
    await pasa(60000);
    assert.equal(da, undefined);
    ctx.arrancar();
    await pasa(100);
    assert.equal(da, true);
    assert.deepEqual(avisos, []);
  });

  it('con gesto y sin por dónde sonar, sigue adelante y lo dice una vez', async () => {
    gesto.hasBeenActive = true;
    const ctx = contexto();
    let da;
    reanudar(ctx).then(r => { da = r; });
    await pasa(3500);
    assert.equal(da, undefined, 'a un altavoz dormido se le da tiempo');
    await pasa(1000);
    assert.equal(da, false);
    assert.ok(noHayPorDonde(ctx));
    // La siguiente vez no se espera otra vez, ni se repite el aviso
    da = undefined;
    reanudar(ctx).then(r => { da = r; });
    await pasa(100);
    assert.equal(da, false);
    assert.deepEqual(avisos, ['synth:sinSalida']);
  });

  it('si luego se conecta algo y arranca, también se dice', async () => {
    gesto.hasBeenActive = true;
    const ctx = contexto();
    reanudar(ctx);
    await pasa(4500);
    ctx.arrancar();
    assert.ok(!noHayPorDonde(ctx));
    assert.deepEqual(avisos, ['synth:sinSalida', 'synth:conSalida']);
  });
});
