/** Al abrir el primer sonido, el volumen no vuelve hasta que el motor alcanza el retraso (utils/ponerseAlDia.js). */
import { afterEach, beforeEach, describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { synthiQueSuena } from '../mocks/motorDeAudio.js';
import { TOPE_MS, dejarDeEsperar, vigilarElRetraso } from '../../src/assets/js/utils/ponerseAlDia.js';
import { setEncendido } from '../../src/assets/js/utils/corriente.js';
import { deGolpe } from '../../src/assets/js/utils/deGolpe.js';

const espera = (ms) => new Promise(r => setTimeout(r, ms));
/** Con esto el motor va en hora; con más de medio colchón, atrasado. */
const COLCHON = 40;

describe('El primer sonido que se abre', () => {
  let window0, document0, win, doc;
  beforeEach(() => {
    ({ window: window0, document: document0 } = globalThis);
    win = globalThis.window = new EventTarget();
    doc = globalThis.document = Object.assign(new EventTarget(), { hidden: false });
  });
  afterEach(() => { dejarDeEsperar(); setEncendido(true, { alMomento: true }); globalThis.window = window0; globalThis.document = document0; });

  /** Un Synthi que suena, con un reloj que anda a colchones y se puede atrasar: `s.atraso`, en colchones, y a qué horas se pide el volumen. */
  const montar = async ({ conCuenta = true } = {}) => {
    const s = await synthiQueSuena(), { ctx, engine } = s, oye = new EventTarget(), cero = performance.now();
    s.atraso = 0; s.pedido = [];
    Object.defineProperty(ctx, 'currentTime', { get: () => Math.floor((performance.now() - cero) / COLCHON - s.atraso) * COLCHON / 1000 + 10 });
    Object.defineProperty(ctx, 'baseLatency', { value: COLCHON / 1000 });
    if (conCuenta) ctx.playbackStats = { underrunEvents: 0 };
    ctx.addEventListener = oye.addEventListener.bind(oye); ctx.removeEventListener = oye.removeEventListener.bind(oye);
    engine.masterGains = [{ gain: { value: 1, setTargetAtTime: (v) => s.pedido.push([v, performance.now()]), cancelScheduledValues() {} } }];
    vigilarElRetraso(ctx);
    s.abrir = async (cambiar = () => {}, opciones = { abrir: true }) => { s.pedido.length = 0; s.puesto = null; await engine.conElSonidoBajado(async () => { try { await cambiar(); } finally { s.puesto = performance.now(); } }, opciones); };
    s.vuelto = () => s.pedido.at(-1)?.[0] === 1;
    s.tardo = async (hasta = TOPE_MS + 500) => { while (!s.vuelto() && performance.now() < s.puesto + hasta) await espera(5); return s.vuelto() ? s.pedido.at(-1)[1] - s.puesto : Infinity; };
    await espera(300);   // que se haya visto en hora
    return s;
  };
  const toca = (evento, donde) => win.dispatchEvent(Object.defineProperty(new Event(evento), 'target', { value: donde ?? { closest: () => ({}) } }));

  it('si el motor se atrasa, el volumen espera a que lo alcance', async () => {
    const s = await montar();
    await s.abrir(() => { s.atraso = 3; });
    await espera(400);
    assert.equal(s.vuelto(), false, 'con el motor atrasado sigue bajado');
    s.atraso = 0;
    const alcanzado = performance.now() - s.puesto, ms = await s.tardo();
    assert.ok(ms > alcanzado && ms < alcanzado + 8 * COLCHON, `${ms}`);
  });

  it('si va en hora, vuelve como siempre', async () => {
    const s = await montar();
    await s.abrir();
    const ms = await s.tardo();
    assert.ok(ms < 130, `${ms}`);
  });

  it('nunca pasa del tope', async () => {
    const s = await montar();
    let vivo = true; const cae = (async () => { while (vivo) { s.atraso += 0.05; await espera(10); } })();   // no lo alcanza nunca
    await s.abrir(() => { s.atraso = 3; });
    const ms = await s.tardo(); vivo = false; await cae;
    assert.ok(ms >= TOPE_MS - 5 && ms < TOPE_MS + 200, `${ms}`);
  });

  it('si lo apuntado ya no valía, no se queda hasta el tope', async () => {
    const s = await montar();
    await s.abrir(() => { s.atraso = 3; });   // se corre el reloj y ahí se queda: no es retraso
    const ms = await s.tardo();
    assert.ok(ms > 900 && ms < 1300, `${ms}`);   // medio segundo quieto sí puede ser retraso
  });

  for (const [que, hacer] of [
    ['tocar un mando', () => toca('pointerdown')], ['una tecla', () => toca('keydown')], ['MIDI, OSC o la sala', () => dejarDeEsperar()],
    ['esconder la página', () => doc.dispatchEvent(new Event('visibilitychange'))]
  ]) {
    it(`${que}: el volumen vuelve en el acto`, async () => {
      const s = await montar();
      await s.abrir(() => { s.atraso = 3; });
      await espera(200);
      assert.equal(s.vuelto(), false);
      hacer();
      await espera(5);
      assert.equal(s.vuelto(), true);
    });
  }

  it('pasear la vista no lo corta', async () => {
    const s = await montar();
    await s.abrir(() => { s.atraso = 3; });
    toca('pointerdown', { closest: () => null });
    await espera(100);
    assert.equal(s.vuelto(), false);
  });

  it('lo que se mueva mientras se espera, suavizado como siempre', async () => {
    const s = await montar();
    await s.abrir(() => { s.atraso = 3; });
    await espera(100);
    assert.equal(s.vuelto(), false);
    assert.equal(deGolpe(), false);
  });

  it('el segundo no espera, aunque llegue a mitad del primero', async () => {
    for (const mitad of [true, false]) {
      const s = await montar();
      await s.abrir(() => { s.atraso = 3; });
      if (mitad) await espera(100); else { s.atraso = 0; await s.tardo(); }
      await s.abrir(() => { s.atraso = 6; });
      const ms = await s.tardo();
      assert.ok(ms < 130, `${ms}`);
      await espera(500);
      assert.equal(s.vuelto(), true, 'y el primero no lo vuelve a bajar');
    }
  });

  it('lo que no es abrir (reiniciar, deshacer) no espera, ni gasta la vez', async () => {
    const s = await montar();
    await s.abrir(() => { s.atraso = 3; }, {});
    assert.ok(await s.tardo() < 130);
    s.atraso = 0; await espera(100);
    await s.abrir(() => { s.atraso = 3; });
    await espera(200);
    assert.equal(s.vuelto(), false);
  });

  it('si el cambio falla, vuelve en el acto', async () => {
    const s = await montar();
    await assert.rejects(s.abrir(() => { s.atraso = 3; throw new Error('patch roto'); }));
    assert.ok(await s.tardo() < 130);
  });

  it('apagar la llave a mitad no lo deja bajado: al volver a girarla, suena', async () => {
    const s = await montar(), { engine, ctx } = s;
    await s.abrir(() => { s.atraso = 3; });
    await espera(100);
    setEncendido(false, { alMomento: true }); engine.seguirLaLlave(); ctx.state = 'suspended';
    await espera(100);
    assert.equal(s.vuelto(), false, 'apagado, callado');
    ctx.state = 'running'; setEncendido(true, { alMomento: true }); engine.seguirLaLlave();
    await espera(100);
    assert.equal(s.vuelto(), true);
  });

  it('donde no hay con qué medirlo, como siempre', async () => {
    const s = await montar({ conCuenta: false });
    await s.abrir(() => { s.atraso = 3; });
    assert.ok(await s.tardo() < 130);
  });
});

describe('Quién lo pide', () => {
  it('abrir un patch, sí; deshacer o rehacer el audio, no', async () => {
    const { applyPatch } = await import('../../src/assets/js/stateSerializer.js'), dichos = [];
    const app = { engine: { conElSonidoBajado: async (_, o) => { dichos.push(o); } } }, sessionManager = { applyingPatch() {} };
    await applyPatch({ modules: {} }, app, { sessionManager, abrir: true });
    await applyPatch({ modules: {} }, app, { sessionManager });
    assert.deepEqual(dichos, [{ abrir: true }, { abrir: false }]);
  });
});
