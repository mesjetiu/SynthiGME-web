/** Cargar un patch o reiniciar baja el sonido un momento: sin eso, arrancar todos los pines de golpe chascaba. */
import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { FS, synthiQueSuena } from '../mocks/motorDeAudio.js';
import { relojDelSonido } from '../../src/assets/js/core/engine.js';
import { alMomento, deGolpe } from '../../src/assets/js/utils/deGolpe.js';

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

  it('silenciar mientras se baja y cargar otro: queda el último, y los mandos vuelven a ir suaves', async () => {
    const s = await synthiQueSuena(), puestos = [];
    const uno = s.engine.conElSonidoBajado(() => puestos.push('uno'));
    s.engine.setMute(true);
    await Promise.all([uno, s.engine.conElSonidoBajado(() => puestos.push('dos'))]);
    await espera(90);
    assert.deepEqual(puestos, ['uno', 'dos']);
    assert.equal(deGolpe(), false);
  });

  it('si el sistema para el motor con el volumen bajado y se carga otro, al seguir se oye', async () => {
    const s = await synthiQueSuena();
    await s.engine.conElSonidoBajado(() => {});
    maestro(s);                              // ya ha bajado
    s.ctx.state = 'interrupted';
    await s.engine.conElSonidoBajado(() => {});
    await espera(90);
    s.ctx.state = 'running';
    assert.ok(maestro(s) > 0.999);
  });
});

/** Al girar la llave la subida queda pedida para tres décimas después: lo que se toque entretanto manda. */
describe('el altavoz, recién girada la llave', () => {
  const nivel = (s, seg) => s.ctx.pasar(seg, { g: s.engine.masterGains[0].gain }).g.at(-1);

  it('silenciado se queda, y si se le quita el silencio, suena', async () => {
    const s = await synthiQueSuena();
    s.engine.seguirLaLlave();
    nivel(s, 0.1);
    s.engine.setMute(true);
    assert.ok(nivel(s, 2) < 0.001);
    s.engine.seguirLaLlave();
    nivel(s, 0.1);
    s.engine.setMute(false);
    assert.ok(nivel(s, 2) > 0.999);
  });
});

/** En Firefox `currentTime` se atrasa si la página está ocupada, y las rampas del volumen llegaban ya empezadas: saltaba. */
describe('conElSonidoBajado, en Firefox', () => {
  const enFirefox = async (hacer) => {
    const w = globalThis.window, mia = !w;
    if (mia) globalThis.window = {};
    window.__synthIsFirefox = true;
    try { await hacer(); } finally { if (mia) delete globalThis.window; else delete window.__synthIsFirefox; }
  };

  it('el reloj cuenta desde lo más en hora que lo ha visto, y no se atrasa con él', () => enFirefox(async () => {
    const ctx = { currentTime: 10 }, reloj = relojDelSonido(ctx);
    reloj();
    await espera(50);                        // la página, ocupada: currentTime no se ha movido
    assert.ok(reloj() >= 10.045, `${reloj()}`);
    ctx.currentTime = 10.3;                  // se pone al día
    assert.ok(reloj() >= 10.3 && reloj() < 10.31);
  }));

  it('baja y sube con margen, también con el reloj parado, y la marca dura hasta que empieza a subir', () => enFirefox(async () => {
    const s = await synthiQueSuena(), { gain } = s.engine.masterGains[0], pedido = [], deSerie = gain.setTargetAtTime;
    const t0 = s.ctx.currentTime, p0 = performance.now(), va = () => t0 + (performance.now() - p0) / 1000;
    gain.setTargetAtTime = function (v, t, tau) { pedido.push([v, t - va()]); return deSerie.call(this, v, t, tau); };
    await s.engine.conElSonidoBajado(() => { assert.equal(deGolpe(), true); });
    assert.equal(pedido.length, 1);
    await espera(100);
    assert.equal(pedido.length, 2, 'ya se ha pedido que suba');
    assert.equal(deGolpe(), true, 'pero aún no ha empezado');
    await espera(120);
    assert.equal(deGolpe(), false);
    assert.deepEqual(pedido.map(([v]) => v), [0, 1]);
    for (const [, margen] of pedido) assert.ok(margen > 0.07, `con ${margen} s`);
  }));

  it('silenciar mientras vuelve, no lo deshace la subida', () => enFirefox(async () => {
    const s = await synthiQueSuena();
    await s.engine.conElSonidoBajado(() => {});
    await espera(90);
    s.engine.setMute(true);
    await espera(120);
    assert.ok(s.ctx.pasar(1, { g: s.engine.masterGains[0].gain }).g.at(-1) < 0.001);
  }));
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
    // Los mandos del oscilador llegan ya a su valor: quien los suaviza es su worklet, y se mira en lo que suena
    const { filtro, altura } = ahora();
    assert.ok(filtro < 1 && altura > 2500, `${[filtro, altura]}`);
  });

  it('sin una mano y con el sonido puesto (deshacer, un tutorial, reiniciar), llega ya: la altura de golpe y los niveles en 5 ms', async () => {
    const { s, cambiar, ahora } = await montar();
    alMomento(cambiar);
    assert.equal(deGolpe(), false);
    s.ctx.pasar(0.0054);
    const canal = s.engine.outputBuses[0].channelNode.parameters;
    assert.ok(canal.get('filtro').value > 0.95, `filtro ${canal.get('filtro').value}`);
    const { altura } = ahora();
    assert.ok(Math.abs(altura - 400) <= 50, `suena a ${altura} Hz`);
    // Y la mano que venga detrás, suave
    s.app._panel3Audio.nodes[0].multiOsc.setFrequency(4000);
    assert.ok(ahora().altura < 2500);
  });

  it('y la marca no se queda puesta si el cambio falla, ni quita la de una carga', () => {
    assert.throws(() => alMomento(() => { throw new Error('a propósito'); }));
    assert.equal(deGolpe(), false);
    assert.equal(alMomento(() => alMomento(() => deGolpe())), 'momento');
  });
});

/** En WebKit la orden del volumen llega a veces hasta 38 ms tarde, y sin margen la rampa salía ya empezada. */
describe('conElSonidoBajado, en WebKit', () => {
  const conMargen = async (webkit) => {
    const w = globalThis.window, mia = !w;
    if (mia) globalThis.window = {};
    window.__synthIsWebKit = webkit;
    try {
      const s = await synthiQueSuena(), { gain } = s.engine.masterGains[0], pedido = [], deSerie = gain.setTargetAtTime;
      gain.setTargetAtTime = function (v, t, tau) { pedido.push([v, t - s.ctx.currentTime]); return deSerie.call(this, v, t, tau); };
      const p0 = performance.now();
      await s.engine.conElSonidoBajado(() => { assert.equal(deGolpe(), true); });
      const tarda = performance.now() - p0;
      await espera(90);
      assert.equal(deGolpe(), webkit, 'la marca dura hasta que empieza a subir');
      await espera(60);
      assert.equal(deGolpe(), false);
      assert.deepEqual(pedido.map(([v]) => v), [0, 1]);
      return { margenes: pedido.map(([, m]) => m), tarda };
    } finally { if (mia) delete globalThis.window; else delete window.__synthIsWebKit; }
  };

  it('baja y sube con más margen de lo que tarda la orden, y sin pasar de una décima entre los dos', async () => {
    const { margenes, tarda } = await conMargen(true);
    for (const m of margenes) assert.ok(m > 0.04, `con ${m} s`);
    assert.ok(margenes[0] + margenes[1] < 0.101, `${margenes}`);
    assert.ok(tarda >= 70, `el patch se pone con el volumen ya bajado, y no a los ${tarda} ms`);
  });

  it('en Chromium, que la empieza al llegar, sin esperar', async () => {
    for (const m of (await conMargen(false)).margenes) assert.ok(Math.abs(m) < 0.001, `con ${m} s`);
  });
});
