/** Cargar un patch o reiniciar baja el sonido un momento: sin eso, arrancar todos los pines de golpe chascaba. */
import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { FS, synthiQueSuena } from '../mocks/motorDeAudio.js';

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

/** El suavizado de los mandos es para la mano: al cargar se oía un glissando cuando el sonido ya había vuelto. */
describe('al cargar, los valores se ponen de golpe', () => {
  const vueltas = (x) => { let n = 0; for (let i = 1; i < x.length; i++) if (x[i - 1] < 0 && x[i] >= 0) n++; return n * FS / x.length; };
  const montar = async () => {
    const s = await synthiQueSuena();
    for (const [k, v] of [['osc/1/sineLevel', 1], ['salida/1/level', 10], ['salida/1/power', true]]) s.poner(k, v);
    await s.pin('audio', 'osc/1/sineSaw', 'salida/1');
    const osc = s.app._panel3Audio.nodes[0].multiOsc;
    osc.setFrequency(4000); s.ctx.pasar(1);
    const [slew, eco, env] = [s.modulos('slew', 1), s.modulos('eco'), s.modulos('env', 1)];
    for (const m of [slew, eco, env]) { m.start(); m.setDormant(false); }
    const cambiar = () => {
      osc.setFrequency(400, 0.2); osc.setSineLevel(0.5);
      s.poner('salida/1/filter', 5); s.poner('salida/1/level', 5);
      slew.setRate(9); eco.setDelay(9); env.setSignalLevel(10); env.setEnvelopeLevel(5);
    };
    const canal = s.engine.outputBuses[0].channelNode.parameters, p = osc.parameters;
    /** Lo que vale cada cosa en los 20 ms que siguen, y la altura que suena */
    const ahora = () => {
      const r = s.ctx.pasar(0.02, { filtro: canal.get('filtro'), seno: p.get('sineLevel'), hz: p.get('frequency'), suena: [osc, 0] });
      return { filtro: r.filtro.at(-1), seno: r.seno.at(-1), hz: r.hz.at(-1), altura: vueltas(r.suena) };
    };
    return { s, cambiar, ahora, internos: { slew, eco, env } };
  };

  it('cuando vuelve el volumen, la altura y los niveles están en su sitio', async () => {
    const { s, cambiar, ahora } = await montar();
    await s.engine.conElSonidoBajado(cambiar);
    s.ctx.pasar(0.01);
    const { filtro, seno, hz, altura } = ahora();
    assert.deepEqual([filtro, seno, hz], [1, 0.5, 400]);
    assert.ok(Math.abs(altura - 400) <= 50, `suena a ${altura} Hz`);
  });

  it('también con el audio parado, que se oiría al arrancar', async () => {
    const { s, cambiar, ahora } = await montar();
    s.ctx.state = 'suspended';
    await s.engine.conElSonidoBajado(cambiar);
    s.ctx.state = 'running'; s.ctx.pasar(0.01);
    assert.equal(ahora().hz, 400);
  });

  it('y los mensajes a los worklets que suavizan por su cuenta lo dicen', async () => {
    const { s, cambiar, internos } = await montar();
    const dichos = {};
    for (const [k, m] of Object.entries(internos)) { const { port } = m.workletNode, manda = port.postMessage; port.postMessage = (d) => { (dichos[k] ??= []).push(d.deGolpe); return manda.call(port, d); }; }
    await s.engine.conElSonidoBajado(cambiar);
    for (const k of Object.keys(internos)) assert.ok(dichos[k]?.length && dichos[k].every(Boolean), `${k}: ${dichos[k]}`);
    await espera(90);
    for (const k of Object.keys(dichos)) dichos[k].length = 0;
    cambiar();
    for (const k of Object.keys(internos)) assert.ok(dichos[k].every(x => x === undefined), k);
  });

  it('a mano sigue suavizado, también justo después de cargar', async () => {
    const { s, cambiar, ahora } = await montar();
    await s.engine.conElSonidoBajado(() => {});
    await espera(90);
    s.ctx.pasar(0.1);
    cambiar();
    const { filtro, seno, hz, altura } = ahora();
    assert.ok(filtro < 1 && seno > 0.5 && hz > 1500 && altura > 2500, `${[filtro, seno, hz, altura]}`);
  });
});
