/**
 * La vida de la conexión de un pin: ponerlo, cambiarle el color, repetirlo,
 * quitarlo, y ponerlo cuando el audio aún no está (o está apagado).
 */
import { describe, it, beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import './mocks/localStorage.mock.js';

if (typeof globalThis.window === 'undefined') globalThis.window = { ontouchstart: undefined };
if (typeof globalThis.navigator === 'undefined') globalThis.navigator = { userAgent: '', maxTouchPoints: 0 };

const { createMockAudioContext, createMockGainNode } = await import('./mocks/audioContext.mock.js');
const { handlePanel5AudioToggle, handlePanel6ControlToggle, cambiarColorPin, refrescarGananciaDePines, getPanel5PinGain, getPanel6PinGain } =
  await import('../src/assets/js/panelRouting.js');
const { STORAGE_KEYS } = await import('../src/assets/js/utils/constants.js');
const { matrixOSCSync } = await import('../src/assets/js/osc/oscMatrixSync.js');

/** Nodo que lleva la cuenta de a quién alimenta, para ver qué queda colgando. */
function fuente() {
  const nodo = createMockGainNode();
  nodo.destinos = new Set();
  nodo.connect = (d) => { nodo.destinos.add(d); return d; };
  nodo.disconnect = (d) => { if (d === undefined) nodo.destinos.clear(); else nodo.destinos.delete(d); };
  return nodo;
}
const modulo = () => ({
  isStarted: true, start() {}, entrada: createMockGainNode(), salida: fuente(),
  getInputNode() { return this.entrada; }, getOutputNode() { return this.salida; }
});

let app; let enviado;
beforeEach(() => {
  enviado = [];
  matrixOSCSync.sendAudioPinChange = (...a) => enviado.push(['audio', ...a]);
  matrixOSCSync.sendControlPinChange = (...a) => enviado.push(['control', ...a]);
  app = {
    engine: { dspEnabled: true, workletReady: true, audioCtx: createMockAudioContext(), start() {} },
    ensureAudio() {},
    _getPanel5PinGain: (r, c, d, color) => getPanel5PinGain(r, c, app, d, color),
    _getPanel6PinGain: (r, c, d, color) => getPanel6PinGain(r, c, app, d, color),
    _getOscConfig: () => ({ knobs: { pulseWidth: { min: 0.1, max: 0.9 } } }),
    _panel1EchoModule: modulo(),
    _slewLimiterModules: [modulo(), modulo()],
    _envelopeFollowerModules: [modulo()]
  };
  app._panel3Routing = {
    connections: {},
    sourceMap: new Map([[0, { kind: 'echo' }]]),
    destMap: new Map([[0, { kind: 'envelopeFollowerInput', index: 0 }], [1, { kind: 'oscPWM', oscIndex: 0 }]])
  };
  app._panel6Routing = {
    connections: {},
    sourceMap: new Map([[0, { kind: 'slewLimiter', index: 0 }]]),
    destMap: new Map([[0, { kind: 'slewLimiterInput', index: 1 }]])
  };
});

const CASOS = [
  ['audio', () => app._panel3Routing, () => app._panel1EchoModule.salida, (...a) => handlePanel5AudioToggle(...a, app)],
  ['control', () => app._panel6Routing, () => app._slewLimiterModules[0].salida, (...a) => handlePanel6ControlToggle(...a, app)]
];

for (const [matriz, routing, salida, poner] of CASOS) {
  describe(`Conexión de un pin de ${matriz}`, () => {
    it('es una resistencia: un solo nodo de ganancia entre la fuente y su destino, sin filtro', async () => {
      const creados = [];
      const { audioCtx } = app.engine;
      for (const fabrica of ['createGain', 'createBiquadFilter']) {
        const real = audioCtx[fabrica].bind(audioCtx);
        audioCtx[fabrica] = () => { creados.push(fabrica); return real(); };
      }
      for (const color of ['WHITE', 'PURPLE']) {
        creados.length = 0;
        await poner(0, 0, true, color);
        assert.deepEqual(creados, ['createGain']);
        assert.deepEqual([...salida().destinos], [routing().connections['0:0'].gain]);
      }
    });

    it('al quitarlo, su fuente deja de alimentar el nodo del pin', async () => {
      for (let i = 0; i < 3; i++) {
        await poner(0, 0, true, 'GREY');
        assert.equal(salida().destinos.size, 1);
        await poner(0, 0, false, null);
        assert.equal(salida().destinos.size, 0);
      }
    });

    it('puesto dos veces, solo hay una conexión, y al quitarlo no queda ninguna', async () => {
      await poner(0, 0, true, 'GREY');
      await poner(0, 0, true, 'RED');
      assert.equal(salida().destinos.size, 1);
      assert.equal(routing().connections['0:0'].pinColor, 'RED');
      await poner(0, 0, false, null);
      assert.equal(salida().destinos.size, 0);
    });

    it('cambiarle el color lo deja como recién puesto con ese color', async () => {
      await poner(0, 0, true, 'RED');
      const directo = routing().connections['0:0'].gain.gain.value;
      await poner(0, 0, true, 'GREY');
      cambiarColorPin(matriz, 0, 0, 'RED', app);
      assert.equal(routing().connections['0:0'].gain.gain.value, directo);
      assert.equal(routing().connections['0:0'].pinColor, 'RED');
    });

    it('la casilla de la tolerancia cambia los pines ya puestos, y la vuelve a dejar igual', async () => {
      await poner(0, 0, true, 'WHITE');
      const { gain } = routing().connections['0:0'].gain;
      gain.setTargetAtTime = (v) => { gain.value = v; };
      const conTolerancia = gain.value;
      assert.notEqual(conTolerancia, 1);
      localStorage.setItem(STORAGE_KEYS.VOLTAGE_PIN_TOLERANCE_ENABLED, 'false');
      refrescarGananciaDePines(app);
      assert.equal(gain.value, 1);
      localStorage.removeItem(STORAGE_KEYS.VOLTAGE_PIN_TOLERANCE_ENABLED);
      refrescarGananciaDePines(app);
      assert.equal(gain.value, conTolerancia);
    });

    it('antes de que los worklets estén, espera por ellos en vez de quedarse mudo', async () => {
      let listo;
      const espera = new Promise((r) => { listo = r; });
      app.engine.workletReady = false;
      app.engine.ensureWorkletReady = () => espera;
      const real = salida();
      const mod = matriz === 'audio' ? app._panel1EchoModule : app._slewLimiterModules[0];
      mod.salida = null; // el módulo no tiene nodo hasta que hay worklets
      const puesto = poner(0, 0, true, 'GREY');
      mod.salida = real;
      app.engine.workletReady = true;
      listo(true);
      assert.equal(await puesto, true);
      assert.equal(real.destinos.size, 1);
    });

    it('lo que llegó por OSC no se devuelve por OSC, aunque haya que esperar al audio', async () => {
      app.engine.workletReady = false;
      app.engine.ensureWorkletReady = async () => {};
      matrixOSCSync._ignoreOSCUpdates = true;
      const puesto = poner(0, 0, true, 'GREY');
      matrixOSCSync._ignoreOSCUpdates = false;
      await puesto;
      assert.deepEqual(enviado, []);
    });

    it('con el DSP apagado la matriz sigue mandando por OSC: poner, cambiar de color y quitar', async () => {
      app.engine.dspEnabled = false;
      app.engine.audioCtx = null;
      assert.equal(await poner(0, 0, true, 'GREY'), true);
      cambiarColorPin(matriz, 0, 0, 'RED', app);
      await poner(0, 0, false, null);
      assert.deepEqual(enviado, [
        [matriz, 0, 0, true, 'GREY'], [matriz, 0, 0, true, 'RED'], [matriz, 0, 0, false, null]
      ]);
    });
  });
}

describe('Pin a la entrada PWM de un oscilador', () => {
  it('1 V mueve un cuarto de ciclo, y cambiarle el color no lo estropea', async () => {
    const pw = {};
    app._ensurePanel3Nodes = () => ({ multiOsc: { parameters: new Map([['pulseWidth', pw]]) } });
    await handlePanel5AudioToggle(0, 1, true, 'GREY', app);
    const { gain } = app._panel3Routing.connections['0:1'];
    const alPoner = gain.gain.value;
    assert.ok(Math.abs(alPoner - 1) < 0.01, `una unidad (4 V), el ciclo entero: ${alPoner}`);
    cambiarColorPin('audio', 0, 1, 'WHITE', app);
    cambiarColorPin('audio', 0, 1, 'GREY', app);
    assert.equal(gain.gain.value, alPoner);
  });
});

describe('Las seis columnas de cada envolvente en el panel 6', async () => {
  const { default: blueprint } = await import('../src/assets/js/panelBlueprints/panel6.control.blueprint.js');
  const columnas = blueprint.destinations.filter(({ dest }) => dest.kind.startsWith('envelopeShaper'));

  it('cada una llega a su toma del módulo: la puerta, los cuatro tiempos y el sustain', async () => {
    assert.equal(columnas.length, 18);
    for (const { dest } of columnas) {
      const pedidas = [];
      app._envelopeShaperModules = [0, 1, 2].map((n) => ({
        ...modulo(),
        getInputNode(toma) { pedidas.push([n, toma]); return this.entrada; }
      }));
      app._panel6Routing.destMap = new Map([[0, dest]]);
      assert.equal(await handlePanel6ControlToggle(0, 0, true, 'GREY', app), true, dest.kind);
      const toma = dest.kind.replace(/^envelopeShaper|CV$/g, '').toLowerCase();
      assert.deepEqual(pedidas, [[dest.index, toma]]);
      await handlePanel6ControlToggle(0, 0, false, null, app);
    }
  });
});
