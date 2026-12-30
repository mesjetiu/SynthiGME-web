/**
 * Las rampas, en Firefox: `currentTime` va por detrás de lo que ya ha sonado, y todo lo que se programe para «ahora» llega tarde y salta. Aquí,
 * que nadie programe nada para antes del adelanto, ni quite una rampa que quizá ya haya empezado; y que en los demás navegadores
 * todo siga siendo para ya. Medido con design/coste/mandos.mjs.
 */
import { describe, it, beforeEach, afterEach } from 'node:test';
import assert from 'node:assert/strict';
import { readdir, readFile } from 'node:fs/promises';
import '../mocks/audioContext.mock.js';

globalThis.localStorage ??= { getItem: () => null, setItem() {}, removeItem() {} };
const { AudioEngine, Module } = await import('../../src/assets/js/core/engine.js');
const { setEncendido } = await import('../../src/assets/js/utils/corriente.js');
const { JoystickModule } = await import('../../src/assets/js/modules/joystick.js');
const { RecordingEngine } = await import('../../src/assets/js/core/recordingEngine.js');
const { setRoutingRowGains } = await import('../../src/assets/js/audioSetup.js');

const AHORA = 2, MINIMO = AHORA + 0.04;      // dos vueltas de 20 ms del hilo del sonido
const ctx = { currentTime: AHORA };
let pedido;
const parametro = (value = 0) => ({
  value,
  setTargetAtTime: (v, t, tau) => pedido.push(['rampa', t, v, tau]),
  setValueAtTime: (v, t) => pedido.push(['valor', t, v]),
  linearRampToValueAtTime: (v, t) => pedido.push(['lineal', t, v]),
  cancelScheduledValues: (t) => pedido.push(['cancelar', t])
});
const nodo = () => ({ gain: parametro(), offset: parametro() });

const palanca = () => {
  const j = new JoystickModule({ audioCtx: ctx }, 'joystick-left');
  Object.assign(j, { isStarted: true, xConst: nodo(), yConst: nodo(), xGain: nodo(), yGain: nodo() });
  return j;
};
const grabadora = () => Object.assign(Object.create(RecordingEngine.prototype), {
  engine: { audioCtx: ctx }, trackCount: 1, _routingMatrix: [[0]], _outputGains: [[nodo()]], _saveRoutingMatrix() {}
});

const CASOS = {
  'la palanca del joystick': () => palanca().setPosition(0.5, -0.3),
  'dormir cualquier módulo': () => Module.prototype._rampGain(nodo(), 0, AHORA, 0.01),
  'una fila de entradas': () => setRoutingRowGains(ctx, [nodo(), nodo()], [1, 0]),
  'una pista de la grabación': () => grabadora().setRouting(0, 0, 1)
};

describe('Las rampas en Firefox', () => {
  const antes = Object.getOwnPropertyDescriptor(globalThis, 'window');
  const navegador = (esFirefox) => { globalThis.window = { __synthIsFirefox: esFirefox }; };
  beforeEach(() => { pedido = []; });
  afterEach(() => {
    if (antes) Object.defineProperty(globalThis, 'window', antes); else delete globalThis.window;
  });

  for (const [nombre, mover] of Object.entries(CASOS)) {
    it(`${nombre}: en Firefox, por delante; en los demás, para ya`, () => {
      navegador(true); mover();
      assert.ok(pedido.some(([que]) => que === 'rampa'), 'pide una rampa');
      for (const [que, cuando] of pedido) assert.ok(cuando >= MINIMO, `${que} para ${cuando}`);
      pedido = []; navegador(false); mover();
      assert.ok(pedido.length);
      for (const [que, cuando] of pedido) if (que !== 'lineal') assert.equal(cuando, AHORA, que);
    });
  }

  it('dormir y despertar el joystick no lleva rampa: va de golpe, y para ya', () => {
    for (const esFirefox of [true, false]) for (const [dormir, cuantos] of [[true, 2], [false, 4]]) {
      pedido = []; navegador(esFirefox); palanca()._onDormancyChange(dormir);
      assert.equal(pedido.filter(([que]) => que === 'valor').length, cuantos);
      for (const [que, cuando] of pedido) assert.ok(que !== 'rampa' && cuando === AHORA, que);
    }
  });

  it('arrastrando la palanca, una posición no pisa la rampa pendiente de la anterior', () => {
    navegador(true);
    const j = palanca();
    j.setPosition(0.1, 0); j.setPosition(0.2, 0);
    assert.ok(pedido.every(([que]) => que === 'rampa'), 'ni cancela ni vuelve a partir de un valor leído');
  });

  for (const esFirefox of [true, false]) {
    it(`la llave, ${esFirefox ? 'en Firefox, aún más por delante: repinta los paneles en la misma tarea' : 'en los demás, para ya'}; y sin fijar un valor leído, que chasquea al girarla dos veces seguidas`, () => {
      navegador(esFirefox);
      const motor = Object.assign(Object.create(AudioEngine.prototype), { audioCtx: ctx, masterGains: [nodo()], masterBaseGain: 1, muted: false });
      const girar = (si) => { pedido = []; setEncendido(si, { alMomento: true }); motor.seguirLaLlave(); return pedido; };
      const desde = esFirefox ? AHORA + 0.1 : AHORA;
      assert.deepEqual(girar(false), [['cancelar', desde], ['rampa', desde, 0, 0.05]]);
      assert.deepEqual(girar(true), [['cancelar', desde], ['rampa', AHORA + 0.3, 1, 0.25]]);
    });
  }

  it('nadie pide una rampa por su cuenta: todas por setParamSmooth, menos los osciladores, la llave y el volumen al cargar', async () => {
    const raiz = new URL('../../src/assets/js/', import.meta.url), sueltas = [];
    for (const f of await readdir(raiz, { recursive: true })) {
      if (!f.endsWith('.js') || f.startsWith('worklets/')) continue;
      const n = (await readFile(new URL(f, raiz), 'utf8')).match(/\.setTargetAtTime\(/g)?.length;
      if (n) sueltas.push([f, n]);
    }
    // En engine.js, la suya, la de la llave, que se adelanta más, y la del ancho de pulso de los osciladores
    // (`moverOscilador`): su worklet lo suaviza y no salta, así que adelantarla solo lo haría contestar más tarde. Los demás mandos
    // del oscilador van sin rampa (mandosOscilador.test.js)
    // Y la del volumen al cargar un patch, que se adelanta con otro reloj (sonidoBajado.test.js)
    // En calentar.js, las de las copias calladas: van a una ganancia a cero, y un salto suyo no sale por ningún sitio
    assert.deepEqual(sueltas.sort(), [['core/engine.js', 4], ['utils/calentar.js', 4]]);
  });
});
