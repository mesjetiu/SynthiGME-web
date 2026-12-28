/**
 * La llave (encendido.js): se abre apagado, al girarla entra el sonido, y al quitarla se para el motor sin perder nada.
 */
import { beforeEach, describe, it } from 'node:test';
import assert from 'node:assert/strict';
import './mocks/localStorage.mock.js';
import { synthiQueSuena } from './mocks/motorDeAudio.js';

const doc = new EventTarget();
doc.body = { classList: { toggle() {} } };
globalThis.document ??= doc;
globalThis.window ??= globalThis;
const { abrirApagado, apagar, encender, getEncenderAlAbrir, iniciarEncendido, setEncenderAlAbrir } = await import('../src/assets/js/encendido.js');
const { isEncendido, setEncendido } = await import('../src/assets/js/utils/corriente.js');

let hecho, app, energia;
beforeEach(() => {
  setEncendido(true, { alMomento: true });
  localStorage.clear();
  hecho = [];
  energia = [];
  window.powerAPI = { allowSleep: () => energia.push('allowSleep') };
  const contexto = (nombre) => ({
    state: 'suspended',
    async resume() { hecho.push(`${nombre} suena`); this.state = 'running'; },
    async suspend() { hecho.push(`${nombre} para`); this.state = 'suspended'; }
  });
  const engine = {
    audioCtx: contexto('motor'),
    seguirLaLlave: () => hecho.push(`nivel ${isEncendido() ? 'sube' : 'baja'}`),
    despertar() { if (isEncendido()) this.audioCtx.resume(); }
  };
  app = {
    engine,
    _multicanal: { otro: contexto('segundo') },
    _panel4Data: { voltmeters: { voltmeter1: { disconnect: () => hecho.push('aguja a cero') } } },
    ensureAudio: async () => hecho.push('ensureAudio')
  };
  iniciarEncendido(app);
});

describe('La llave', () => {
  it('se abre siempre apagado, salvo que se pida otra cosa en Ajustes', () => {
    assert.equal(getEncenderAlAbrir(), false);
    abrirApagado();
    assert.equal(isEncendido(), false);
    setEncenderAlAbrir(true);
    abrirApagado();
    assert.equal(isEncendido(), true);
  });

  it('girarla reanuda el motor dentro del mismo toque: si no, el navegador no deja sonar', async () => {
    abrirApagado();
    const espera = encender();
    assert.deepEqual(hecho, ['motor suena', 'segundo suena', 'nivel sube']);
    await espera;
    assert.equal(hecho.at(-1), 'ensureAudio');
  });

  it('quitarla baja el sonido antes de parar los dos motores, deja las agujas a cero y suelta el ordenador', async () => {
    await encender();
    app.engine.audioCtx.state = app._multicanal.otro.state = 'running';
    hecho.length = 0;
    const espera = apagar();
    await null;
    assert.deepEqual(hecho, ['nivel baja', 'aguja a cero']);
    assert.deepEqual(energia, ['allowSleep']);
    await espera;
    assert.deepEqual(hecho.slice(2), ['motor para', 'segundo para']);
    assert.equal(isEncendido(), false);
  });

  it('en Firefox el sonido empieza a irse más tarde, y el motor le espera', async () => {
    const cuantoEspera = async (esFirefox) => {
      window.__synthIsFirefox = esFirefox;
      setEncendido(true, { alMomento: true });
      const t = performance.now();
      await apagar();
      return performance.now() - t;
    };
    try {
      const deMas = await cuantoEspera(true) - await cuantoEspera(false);
      assert.ok(deMas > 80, `espera ${deMas} ms más`);
    } finally { delete window.__synthIsFirefox; }
  });

  it('si se vuelve a girar mientras se iba el sonido, no se para', async () => {
    app.engine.audioCtx.state = 'running';
    const espera = apagar();
    await encender();
    await espera;
    assert.equal(app.engine.audioCtx.state, 'running');
    assert.ok(!hecho.includes('motor para'));
  });

  it('lo que se estuviera grabando se cierra bien antes', async () => {
    let encendidoAlParar;
    app._recordingEngine = { isRecording: true, toggle: async () => { encendidoAlParar = isEncendido(); } };
    await apagar();
    assert.equal(encendidoAlParar, true);
  });

  it('con el motor de verdad: apagado no sale nada, y al encender entra sin golpe', async () => {
    const s = await synthiQueSuena();
    const maestro = (seg) => s.ctx.pasar(seg, { g: s.engine.masterGains[0].gain }).g;
    setEncendido(false, { alMomento: true });
    s.engine.seguirLaLlave();
    maestro(0.5);
    assert.ok(maestro(0.1).at(-1) < 0.001);
    s.engine.setMute(false);
    maestro(0.2);
    assert.ok(maestro(0.1).at(-1) < 0.001, 'quitar el silencio no lo enciende');
    assert.equal(s.engine.puedeSonar, false);
    setEncendido(true, { alMomento: true });
    s.engine.seguirLaLlave();
    const sube = maestro(2);
    assert.ok(sube.at(-1) > 0.99);
    let salto = 0;
    for (let i = 1; i < sube.length; i++) salto = Math.max(salto, Math.abs(sube[i] - sube[i - 1]));
    assert.ok(salto < 0.02, `sube de ${salto} en ${salto}`);
  });

  it('apagado, un toque en cualquier sitio no pone el motor en marcha', async () => {
    const s = await synthiQueSuena();
    let veces = 0;
    const ctx = s.engine.audioCtx;
    Object.defineProperty(ctx, 'state', { value: 'suspended', configurable: true });
    ctx.resume = async () => { veces++; };
    setEncendido(false, { alMomento: true });
    s.engine.despertar();
    assert.equal(veces, 0);
    setEncendido(true, { alMomento: true });
    s.engine.despertar();
    assert.equal(veces, 1);
  });
});
