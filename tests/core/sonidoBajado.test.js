/** Cargar un patch o reiniciar baja el sonido un momento: sin eso, arrancar todos los pines de golpe chascaba. */
import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { synthiQueSuena } from '../mocks/motorDeAudio.js';

const espera = (ms) => new Promise(r => setTimeout(r, ms));

describe('conElSonidoBajado', () => {
  const maestro = (s) => s.ctx.pasar(0.1, { g: s.engine.masterGains[0].gain }).g.at(-1);

  it('cambia a oscuras, y el sonido vuelve', async () => {
    const s = await synthiQueSuena();
    let durante;
    assert.equal(await s.engine.conElSonidoBajado(() => { durante = maestro(s); return 'hecho'; }), 'hecho');
    assert.ok(durante < 0.001);
    await espera(90);
    assert.ok(maestro(s) > 0.999);
  });

  it('vuelve aunque el cambio falle, y no si se ha silenciado', async () => {
    const s = await synthiQueSuena();
    await assert.rejects(s.engine.conElSonidoBajado(() => { throw new Error('patch roto'); }));
    await espera(90);
    assert.ok(maestro(s) > 0.999);
    await s.engine.conElSonidoBajado(() => s.engine.setMute(true));
    await espera(90);
    assert.ok(maestro(s) < 0.001);
  });
});
