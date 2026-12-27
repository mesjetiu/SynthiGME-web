/**
 * Tests del ruteo de los envíos y retornos para equipo externo (panel 2) en
 * Ajustes de Audio: el «equipo externo» son los canales físicos.
 *
 * - Motor: cuatro salidas de envío con sus channelGains hacia los
 *   masterGains, todo a 0 por defecto, que sobreviven a un cambio de canales.
 * - Módulo de envío: su LEVEL sale por esa salida del motor.
 * - Modal (de verdad, con JSDOM): filas Send 1-4 en la matriz de salida y
 *   columnas Ret1-4 en las dos de entrada; apagado por defecto (un retorno sin
 *   nada, en silencio), persistencia por modo y avisos al motor.
 * - audioSetup: la matriz entrada física → retorno y su desconexión.
 */

import { describe, it, beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import { JSDOM } from 'jsdom';

import '../mocks/localStorage.mock.js';
import { createMockAudioContext } from '../mocks/audioContext.mock.js';

const dom = new JSDOM('<!DOCTYPE html><html><body></body></html>');
global.window = dom.window;
global.document = dom.window.document;
global.HTMLElement = dom.window.HTMLElement;
global.CustomEvent = dom.window.CustomEvent;
global.requestAnimationFrame = (cb) => setTimeout(cb, 16);

const { AudioEngine, TREATMENT_SEND_COUNT } = await import('../../src/assets/js/core/engine.js');
const { TreatmentSendModule, TreatmentReturnModule } = await import('../../src/assets/js/modules/treatment.js');
const { AudioSettingsModal } = await import('../../src/assets/js/ui/audioSettingsModal.js');
const { STORAGE_KEYS } = await import('../../src/assets/js/utils/constants.js');
const {
  createTreatmentReturnGains, setRoutingRowGains, disconnectRoutingGains
} = await import('../../src/assets/js/audioSetup.js');

/** Motor mínimo: los métodos reales del prototipo sobre un contexto falso. */
function makeEngine(channelCount = 2) {
  const engine = Object.create(AudioEngine.prototype);
  engine.audioCtx = createMockAudioContext();
  engine.masterGains = Array.from({ length: channelCount }, () => engine.audioCtx.createGain());
  engine.treatmentSendOutputs = [];
  engine._treatmentSendRoutingMatrix = null;
  return engine;
}

const connectedTo = (node, dest) => node._connections.some(c => c.destination === dest);

describe('Motor: salidas de los envíos', () => {
  it('cuatro salidas, cada una con un channelGain por canal físico, todo a 0', () => {
    const engine = makeEngine(2);
    engine._createTreatmentSendOutputs(engine.audioCtx, 2);
    assert.equal(TREATMENT_SEND_COUNT, 4);
    assert.equal(engine.treatmentSendOutputs.length, 4);
    engine.treatmentSendOutputs.forEach((send) => {
      assert.equal(send.channelGains.length, 2);
      send.channelGains.forEach((g, ch) => {
        assert.equal(g.gain.value, 0);
        assert.ok(connectedTo(send.input, g));
        assert.ok(!connectedTo(g, engine.masterGains[ch]), 'a cero no se une: core/reparto.js');
      });
    });
  });

  it('getTreatmentSendOutputNode da la entrada de cada salida', () => {
    const engine = makeEngine(2);
    engine._createTreatmentSendOutputs(engine.audioCtx, 2);
    assert.strictEqual(engine.getTreatmentSendOutputNode(2), engine.treatmentSendOutputs[2].input);
    assert.equal(engine.getTreatmentSendOutputNode(7), null);
  });

  it('setTreatmentSendRouting abre los canales pedidos y lo recuerda', () => {
    const engine = makeEngine(2);
    engine._createTreatmentSendOutputs(engine.audioCtx, 2);
    engine.setTreatmentSendRouting(1, [0, 1]);
    assert.equal(engine.treatmentSendOutputs[1].channelGains[0].gain.value, 0);
    assert.equal(engine.treatmentSendOutputs[1].channelGains[1].gain.value, 1);
    assert.deepEqual(engine.getTreatmentSendRouting(1), [0, 1]);
    engine.setTreatmentSendRouting(9, [1, 1]);            // fuera de rango: nada
    engine.setTreatmentSendRouting(0, 'no');               // no es array: nada
    assert.deepEqual(engine.getTreatmentSendRouting(0), [0, 0]);
  });

  it('al pasar a 12 canales se reconectan a los masterGains nuevos conservando el ruteo', () => {
    const engine = makeEngine(2);
    engine._createTreatmentSendOutputs(engine.audioCtx, 2);
    engine.setTreatmentSendRouting(3, [1, 0]);
    const oldGain = engine.treatmentSendOutputs[3].channelGains[0];
    engine.masterGains = Array.from({ length: 12 }, () => engine.audioCtx.createGain());
    engine._rebuildTreatmentSendConnections(12);
    const send = engine.treatmentSendOutputs[3];
    assert.equal(send.channelGains.length, 12);
    assert.ok(oldGain._calls.disconnect > 0);
    assert.equal(send.channelGains[0].gain.value, 1);
    assert.equal(send.channelGains[11].gain.value, 0);
    assert.ok(connectedTo(send.channelGains[0], engine.masterGains[0]));
    engine.setTreatmentSendRouting(3, [1, ...Array(10).fill(0), 1]);
    assert.ok(connectedTo(send.channelGains[11], engine.masterGains[11]));
  });
});

describe('Módulo de envío → salida del motor', () => {
  it('el LEVEL sale por el «Cannon plug» del motor', () => {
    const engine = makeEngine(2);
    engine._createTreatmentSendOutputs(engine.audioCtx, 2);
    const send = new TreatmentSendModule(engine, 'treatment-send-3', 2);
    send.start();
    assert.ok(connectedTo(send.tope, engine.getTreatmentSendOutputNode(2)));
  });

  it('sin salida en el motor, arranca igual (no sale)', () => {
    const send = new TreatmentSendModule({ audioCtx: createMockAudioContext() }, 'treatment-send-1', 0);
    send.start();
    assert.equal(send.isStarted, true);
    assert.equal(send.tope._connections.length, 0);
  });

  it('el retorno no conecta su salida a nada fuera de la matriz', () => {
    const engine = makeEngine(2);
    engine._createTreatmentSendOutputs(engine.audioCtx, 2);
    const ret = new TreatmentReturnModule(engine, 'treatment-return-1', 0);
    ret.start();
    assert.equal(ret.tope._connections.length, 0);
  });
});

function makeModal(extra = {}) {
  const calls = { send: [], ret: [], retMc: [] };
  const modal = new AudioSettingsModal({
    onTreatmentSendRoutingChange: (i, g) => calls.send.push([i, g]),
    onTreatmentReturnRoutingChange: (i, g) => calls.ret.push([i, g]),
    onTreatmentReturnMultichannelRoutingChange: (i, g) => calls.retMc.push([i, g]),
    ...extra
  });
  modal.updatePhysicalChannels(2, ['L', 'R']);
  return { modal, calls };
}

describe('Ajustes de Audio: Send 1-4 y Ret1-4', () => {
  beforeEach(() => localStorage.clear());

  it('por defecto nada ruteado: el envío no sale y el retorno queda en silencio', () => {
    const { modal } = makeModal();
    assert.deepEqual(modal.treatmentSendRouting, [[false, false], [false, false], [false, false], [false, false]]);
    assert.ok(modal.treatmentReturnRouting.every(row => row.length === 4 && row.every(v => v === false)));
    for (let i = 0; i < 4; i++) assert.equal(modal.isTreatmentReturnRouted(i, false), false);
  });

  it('la matriz de salida lleva Send 1-4 detrás de Out 1-8, y el clic avisa al motor y guarda', () => {
    const { modal, calls } = makeModal();
    modal.createEmbeddableContent();
    const labels = [...modal.matrixContainer.querySelectorAll('.connections__row')].map(e => e.textContent);
    assert.deepEqual(labels.slice(-5), ['Out 8', 'Send 1', 'Send 2', 'Send 3', 'Send 4']);
    const btn = modal.matrixContainer.querySelector('[title="Send 2 → R"]');
    btn.click();
    assert.equal(btn.getAttribute('aria-pressed'), 'true');
    assert.deepEqual(calls.send.at(-1), [1, [0, 1]]);
    assert.deepEqual(JSON.parse(localStorage.getItem(STORAGE_KEYS.TREATMENT_SEND_ROUTING))[1], [false, true]);
  });

  it('applyTreatmentSendRoutingToEngine manda las cuatro filas', () => {
    const { modal } = makeModal();
    modal.treatmentSendRouting[0][0] = true;
    const applied = [];
    modal.applyTreatmentSendRoutingToEngine((i, g) => applied.push([i, g]));
    assert.deepEqual(applied, [[0, [1, 0]], [1, [0, 0]], [2, [0, 0]], [3, [0, 0]]]);
  });

  it('el ruteo de los envíos es independiente en estéreo y en multicanal', () => {
    const { modal } = makeModal();
    modal._cambiar('treatmentSendRouting', 0, 1);
    modal.updatePhysicalChannels(12, undefined, true);
    assert.equal(modal.treatmentSendRouting[0].length, 12);
    assert.ok(modal.treatmentSendRouting.every(row => row.every(v => v === false)));
    modal._cambiar('treatmentSendRouting', 2, 7);
    modal.updatePhysicalChannels(2, ['L', 'R']);
    assert.deepEqual(modal.treatmentSendRouting[0], [false, true]);
    assert.deepEqual(modal.treatmentSendRouting[2], [false, false]);
    assert.equal(JSON.parse(localStorage.getItem(STORAGE_KEYS.TREATMENT_SEND_ROUTING_MULTICHANNEL))[2][7], true);
  });

  it('con las tarjetas de la aplicación, cada envío y cada retorno sale ya por su toma', () => {
    window.multicanalAPI = { posible: true, activo: true };
    try {
      const { modal } = makeModal();
      modal.updatePhysicalChannels(16, undefined, true);
      const donde = (filas) => filas.map(fila => fila.flatMap((puesto, i) => puesto ? [i] : []));
      assert.deepEqual(donde(modal.treatmentSendRouting), [[12], [13], [14], [15]]);
      assert.deepEqual(donde(modal.treatmentReturnMultichannelRouting), [...Array(8).fill([]), [0], [1], [2], [3], [], []]);
    } finally { delete window.multicanalAPI; }
  });

  it('una tarjeta de dieciséis canales en estéreo no se confunde con el multicanal', () => {
    const { modal } = makeModal();
    modal._cambiar('treatmentSendRouting', 0, 1);
    modal.updatePhysicalChannels(16);
    assert.equal(modal.treatmentSendRouting[0][1], true);
    assert.equal(localStorage.getItem(STORAGE_KEYS.TREATMENT_SEND_ROUTING_MULTICHANNEL), null);
  });

  it('las matrices de entrada llevan Ret1-4 y el clic avisa con las ganancias de esa entrada', () => {
    const { modal, calls } = makeModal();
    modal.createEmbeddableContent();
    const headers = [...modal.inputMatrixContainer.querySelectorAll('.connections__column')].map(e => e.textContent);
    assert.deepEqual(headers.slice(-7), ['In 8', 'Ret 1', 'Ret 2', 'Ret 3', 'Ret 4', 'Mic 1', 'Mic 2']);
    modal.inputMatrixContainer.querySelector('[title="R → Ret 4"]').click();
    assert.deepEqual(calls.ret.at(-1), [1, [0, 0, 0, 1]]);
    assert.equal(modal.isTreatmentReturnRouted(3, false), true);
    assert.equal(JSON.parse(localStorage.getItem(STORAGE_KEYS.TREATMENT_RETURN_ROUTING))[1][3], true);
    // El ruteo de los Input Amplifiers no se toca
    assert.deepEqual(modal.inputRouting[1], [false, true, false, false, false, false, false, false]);

    modal.updatePhysicalChannels(12, undefined, true);
    modal.inputMatrixContainer.querySelector('[title="input amp 6 → Ret 1"]').click();
    assert.deepEqual(calls.retMc.at(-1), [5, [1, 0, 0, 0]]);
    assert.equal(modal.isTreatmentReturnRouted(0, true), true);
    assert.equal(modal.isTreatmentReturnRouted(0, false), false);
  });

  it('se recupera de localStorage y se adapta a las entradas detectadas', () => {
    localStorage.setItem(STORAGE_KEYS.TREATMENT_RETURN_ROUTING, JSON.stringify([[true, false, false, false]]));
    const { modal } = makeModal();
    assert.deepEqual(modal.treatmentReturnRouting[0], [true, false, false, false]);
    modal.updatePhysicalInputChannels(1, ['Mono']);
    assert.equal(modal.treatmentReturnRouting.length, 1);
    modal.updatePhysicalInputChannels(4);
    assert.equal(modal.treatmentReturnRouting.length, 4);
    assert.deepEqual(modal.treatmentReturnRouting[3], [false, false, false, false]);
    assert.deepEqual(modal.treatmentReturnRouting[0], [true, false, false, false]);
  });

  it('restablecer deja los envíos y los retornos sin rutear, y en multicanal cada retorno por su toma', () => {
    const { modal, calls } = makeModal();
    modal.treatmentSendRouting[1][0] = true;
    modal.treatmentReturnRouting[0][2] = true;
    modal.treatmentReturnMultichannelRouting[3][1] = true;
    modal.resetRoutingToDefaults();
    modal.resetInputRoutingToDefaults();
    modal.resetInputMultichannelRoutingToDefaults();
    assert.ok(modal.treatmentSendRouting.every(r => r.every(v => !v)));
    assert.equal(modal.isTreatmentReturnRouted(2, false), false);
    assert.deepEqual(modal.treatmentReturnMultichannelRouting.map(f => f.indexOf(true)), [...Array(8).fill(-1), 0, 1, 2, 3, -1, -1]);
    assert.deepEqual(calls.send.at(-1), [3, [0, 0]]);
    assert.deepEqual(calls.ret.at(-1)[1], [0, 0, 0, 0]);
    assert.equal(calls.retMc.length, 14);
  });
});

describe('Reiniciar un panel de la regleta', () => {
  it('devuelve a su sitio lo de sus enchufes, y nada de lo de los otros', () => {
    const { modal } = makeModal();
    const poner = () => {
      modal.stereoBusRouting[0] = [false, true];
      modal.treatmentSendRouting[1][0] = true;
      modal.treatmentReturnRouting[0][2] = true;
      modal.inputRouting[0][5] = true;
    };
    const comoEsta = () => [modal.stereoBusRouting[0][1], modal.treatmentSendRouting[1][0], modal.treatmentReturnRouting[0][2], modal.inputRouting[0][5]];
    poner();
    modal.resetPanelRoutingToDefaults('panel-a');
    assert.deepEqual(comoEsta(), [false, true, true, true]);
    poner();
    modal.resetPanelRoutingToDefaults('panel-b');
    assert.deepEqual(comoEsta(), [true, false, false, true]);
    poner();
    modal.resetPanelRoutingToDefaults('panel-c');
    assert.deepEqual(comoEsta(), [true, true, true, false]);
  });
});

describe('audioSetup: entradas físicas → retornos', () => {
  it('una fila de cuatro ganancias por entrada, a 0, del canal del splitter al «Cannon socket»', () => {
    const ctx = createMockAudioContext();
    const engine = { audioCtx: ctx };
    const app = {
      _treatmentReturnModules: [0, 1, 2, 3].map(i => new TreatmentReturnModule(engine, `treatment-return-${i + 1}`, i))
    };
    // Un nodo que apunte las conexiones con su outputIndex (el splitter del mock no lo hace)
    const splitter = ctx.createGain();
    const gains = createTreatmentReturnGains(app, ctx, splitter, 2);
    assert.equal(gains.length, 2);
    gains.forEach(row => {
      assert.equal(row.length, 4);
      row.forEach((g, r) => {
        assert.equal(g.gain.value, 0);
        assert.ok(connectedTo(g, app._treatmentReturnModules[r].getInputNode()));
      });
    });
    const fromSplitter = splitter._connections.filter(c => c.destination === gains[1][2]);
    assert.equal(fromSplitter[0].outputIndex, 1);

    setRoutingRowGains(ctx, gains[1], [0, 0, 1, 0]);
    assert.equal(gains[1][2].gain.value, 1);
    assert.equal(gains[1][0].gain.value, 0);

    app._treatmentReturnRoutingGains = gains;
    disconnectRoutingGains(app, '_treatmentReturnRoutingGains');
    assert.equal(app._treatmentReturnRoutingGains, null);
    assert.ok(gains[1][2]._calls.disconnect > 0);
  });
});
