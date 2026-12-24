/**
 * Lo que no trabaja no gasta, y despierta entero. Con el sonido de verdad de tests/mocks/motorDeAudio.js.
 */
import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { synthiQueSuena } from '../mocks/motorDeAudio.js';

const pico = (x) => x.reduce((m, v) => Math.max(m, Math.abs(v)), 0);
const nodo = (s, nombre, n = 0) => s.ctx.worklets.filter(w => w.nombre === nombre)[n];

describe('en reposo', () => {
  it('los osciladores 10 a 12 duermen al quitarles el pin de control, y vuelven a sonar', async () => {
    const s = await synthiQueSuena();
    const pin = (poner) => s.pin('control', 'osc/10/triPulse', 'lp/1/frequency', { poner });
    s.poner('osc/10/triangleLevel', 5);
    await pin(true);
    s.reposo.flushPendingUpdate();
    const osc = s.app._panelAudios[3].nodes[9].multiOsc;
    assert.ok(pico(s.ctx.pasar(0.1, { osc: [osc, 1] }).osc) > 0.1);
    await pin(false);
    s.reposo.flushPendingUpdate();
    assert.equal(osc.procesador.dormant, true);
    await pin(true);
    s.reposo.flushPendingUpdate();
    s.ctx.pasar(0.1);
    assert.ok(pico(s.ctx.pasar(0.1, { osc: [osc, 1] }).osc) > 0.1);
  });

  it('una envolvente parada y sin pines no hace cuentas, y el botón GATE la dispara igual', async () => {
    const s = await synthiQueSuena();
    const m = s.modulos('env', 1);
    const env = nodo(s, 'envelope-shaper');
    m.setMode(2); m.setSustain(8); m.setEnvelopeLevel(5);
    s.ctx.pasar(1);
    assert.equal(env.procesador.quieta, true);
    m.setGate(true);
    assert.ok(pico(s.ctx.pasar(0.5, { env: [env, 0] }).env) > 0.5);
    assert.equal(env.procesador.quieta, false);
  });

  it('el reloj del secuenciador dormido sigue a su paso', async () => {
    const s = await synthiQueSuena();
    s.app._sequencerModule.setDormant(true);
    const p = nodo(s, 'sequencer').procesador;
    s.ctx.pasar(0.1);
    assert.equal(p._dormant, true);
    const de = p._clockPhase;
    const r = s.ctx.pasar(0.5);
    assert.ok(Math.abs((((de + p._clockFreq * r.izq.length / 48000) % 1) - p._clockPhase)) < 1e-6);
  });
});
