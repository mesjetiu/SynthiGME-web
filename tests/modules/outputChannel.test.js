/**
 * Tests para modules/outputChannel.js: estado inicial desde el engine y la config,
 * serialize/deserialize y formatos de patch. El sonido del canal, en
 * tests/worklets/outputChannel.worklet.test.js; cómo le llegan los mandos, en
 * tests/core/engine.test.js.
 *
 * El módulo importa UI (ModuleFrame, Knob, tooltips), pero el constructor y la lógica de
 * estado no tocan el DOM: basta un `document` mínimo para importarlo. `createPanel()` queda
 * fuera (necesita DOM real).
 */

import { describe, it, beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import '../mocks/localStorage.mock.js';
import { SUAVIZADO_MANDO_S } from '../../src/assets/js/configs/suavizado.js';

globalThis.CustomEvent ??= class CustomEvent {
  constructor(type, options = {}) { this.type = type; this.detail = options.detail; }
};
globalThis.document ??= {
  dispatchEvent() { return true; },
  addEventListener() {},
  getElementById() { return null; },
  createElement() { throw new Error('createElement no debería usarse en estos tests'); },
  body: { appendChild() {} }
};
globalThis.window ??= {
  addEventListener() {},
  matchMedia: () => ({ matches: false, addEventListener() {} })
};

const { OutputChannel, OutputChannelsPanel } = await import('../../src/assets/js/modules/outputChannel.js');
const { outputChannelConfig } = await import('../../src/assets/js/configs/index.js');
const { faderToGain } = await import('../../src/assets/js/utils/voltageConstants.js');

const FADER_MODE_KEY = 'synthigme-fader-linear-response';

/** Engine falso: solo lo que OutputChannel le pide. */
function createFakeEngine({ levels = [], filters = [], pans = [] } = {}) {
  const calls = [];
  return {
    calls,
    outputPans: pans,
    getOutputLevel: i => levels[i],
    getOutputFilter: i => filters[i],
    setOutputLevel(i, gain, options) { calls.push({ method: 'setOutputLevel', i, gain, options }); },
    setOutputFilter(i, value) { calls.push({ method: 'setOutputFilter', i, value }); },
    setOutputPan(i, value) { calls.push({ method: 'setOutputPan', i, value }); },
    setOutputMute(i, muted) { calls.push({ method: 'setOutputMute', i, muted }); }
  };
}

function levelCalls(engine) {
  return engine.calls.filter(c => c.method === 'setOutputLevel');
}

function setFaderLinear(enabled) {
  localStorage.setItem(FADER_MODE_KEY, String(enabled));
}

describe('OutputChannel', () => {
  let engine;

  beforeEach(() => {
    localStorage.clear();
    engine = createFakeEngine();
  });

  // ─────────────────────────────────────────────────────────────────────────
  describe('Construcción', () => {
    it('id y título derivan del índice (base 1)', () => {
      const ch = new OutputChannel(engine, 2);
      assert.equal(ch.id, 'output-channel-3');
      assert.equal(ch.name, 'Out 3');
      assert.equal(ch.channelIndex, 2);
    });

    it('acepta un título propio', () => {
      const ch = new OutputChannel(engine, 0, { title: 'Main L' });
      assert.equal(ch.name, 'Main L');
    });

    it('sin estado en el engine, arranca con los valores iniciales de la config', () => {
      const ch = new OutputChannel(engine, 0);
      assert.deepEqual(ch.values, {
        level: outputChannelConfig.faders.level.initial,
        filter: outputChannelConfig.knobs.filter.initial,
        pan: outputChannelConfig.knobs.pan.initial,
        power: outputChannelConfig.switches.power.initial
      });
    });

    it('si el engine ya tiene estado para ese canal, lo toma de ahí', () => {
      engine = createFakeEngine({ levels: [0, 7.5], filters: [0, -3], pans: [0, 0.4] });
      const ch = new OutputChannel(engine, 1);
      assert.equal(ch.values.level, 7.5);
      assert.equal(ch.values.filter, -3);
      assert.equal(ch.values.pan, 0.4);
    });

    it('un engine sin getOutputFilter no rompe: el filtro sale de la config', () => {
      delete engine.getOutputFilter;
      const ch = new OutputChannel(engine, 0);
      assert.equal(ch.values.filter, outputChannelConfig.knobs.filter.initial);
    });

    it('no toca el engine ni el DOM al construirse', () => {
      const ch = new OutputChannel(engine, 0);
      assert.deepEqual(engine.calls, []);
      assert.equal(ch.frame, null);
      assert.equal(ch.slider, null);
      assert.equal(ch.filterKnobUI, null);
      assert.equal(ch.panKnobUI, null);
      assert.equal(ch.powerSwitch, null);
    });
  });

  // ─────────────────────────────────────────────────────────────────────────
  describe('serialize / deserialize', () => {
    it('serialize devuelve level, filter, pan y power', () => {
      const ch = new OutputChannel(engine, 0);
      ch.values.level = 6;
      ch.values.filter = -2;
      ch.values.pan = 0.5;
      ch.values.power = true;
      assert.deepEqual(ch.serialize(), { level: 6, filter: -2, pan: 0.5, power: true });
    });

    it('deserialize(level) guarda el valor y lo lleva al fader con rampa de 60 ms', () => {
      const ch = new OutputChannel(engine, 3);
      ch.deserialize({ level: 5 });
      assert.equal(ch.values.level, 5);
      const [call] = levelCalls(engine);
      assert.equal(call.i, 3);
      assert.equal(call.gain, 0.5);
      assert.deepEqual(call.options, { ramp: SUAVIZADO_MANDO_S });
    });

    it('deserialize(filter) y deserialize(pan) van al engine sin transformar', () => {
      const ch = new OutputChannel(engine, 1);
      ch.deserialize({ filter: -4, pan: 0.25 });
      assert.equal(ch.values.filter, -4);
      assert.equal(ch.values.pan, 0.25);
      assert.deepEqual(engine.calls, [
        { method: 'setOutputFilter', i: 1, value: -4 },
        { method: 'setOutputPan', i: 1, value: 0.25 }
      ]);
    });

    it('deserialize(power) cambia el estado aunque no haya UI', () => {
      const ch = new OutputChannel(engine, 0);
      ch.deserialize({ power: true });
      assert.equal(ch.values.power, true);
      ch.deserialize({ power: false });
      assert.equal(ch.values.power, false);
    });

    it('deserialize(power) enciende y calla el canal de verdad, no solo la palanca', () => {
      const ch = new OutputChannel(engine, 4);
      ch.deserialize({ power: true });
      ch.deserialize({ power: false });
      assert.deepEqual(engine.calls, [
        { method: 'setOutputMute', i: 4, muted: false },
        { method: 'setOutputMute', i: 4, muted: true }
      ]);
    });

    it('ignora campos ausentes o con tipo incorrecto', () => {
      const ch = new OutputChannel(engine, 0);
      const before = { ...ch.values };
      ch.deserialize({ level: '5', filter: null, pan: undefined, power: 'true' });
      ch.deserialize(null);
      ch.deserialize({});
      assert.deepEqual(ch.values, before);
      assert.deepEqual(engine.calls, []);
    });

    it('round-trip: lo que serialize produce, deserialize lo restaura', () => {
      const a = new OutputChannel(engine, 0);
      a.deserialize({ level: 8, filter: 3, pan: -0.6, power: true });
      const b = new OutputChannel(createFakeEngine(), 0);
      b.deserialize(a.serialize());
      assert.deepEqual(b.serialize(), { level: 8, filter: 3, pan: -0.6, power: true });
    });
  });

  it('la respuesta del fader es la de Ajustes en ese momento', () => {
    const ch = new OutputChannel(engine, 0);
    ch.deserialize({ level: 5 });
    setFaderLinear(false);
    ch._aplicarNivel();
    const [lineal, real] = levelCalls(engine).map(c => c.gain);
    assert.equal(lineal, 0.5);
    assert.equal(real, faderToGain(5, false));
    assert.ok(Math.abs(20 * Math.log10(real) + 54) < 1e-9, 'la del aparato: 6 V a 9 dB/V');
  });
});

// ═══════════════════════════════════════════════════════════════════════════
describe('OutputChannelsPanel', () => {
  let engine;

  beforeEach(() => {
    localStorage.clear();
    engine = createFakeEngine();
  });

  /** Panel con canales ya construidos, sin pasar por createPanel (DOM). */
  function panelWithChannels(count) {
    const panel = new OutputChannelsPanel(engine, count);
    for (let i = 0; i < count; i++) panel.channels.push(new OutputChannel(engine, i));
    return panel;
  }

  describe('número de canales', () => {
    it('sin argumento usa outputChannelConfig.count (8)', () => {
      assert.equal(outputChannelConfig.count, 8);
      assert.equal(new OutputChannelsPanel(engine).channelCount, 8);
    });

    it('con argumento explícito lo respeta, incluido 0', () => {
      assert.equal(new OutputChannelsPanel(engine, 4).channelCount, 4);
      assert.equal(new OutputChannelsPanel(engine, 0).channelCount, 0);
    });

    it('null cuenta como "sin argumento"', () => {
      assert.equal(new OutputChannelsPanel(engine, null).channelCount, 8);
    });

    it('empieza sin canales creados: los crea createPanel', () => {
      assert.deepEqual(new OutputChannelsPanel(engine).channels, []);
    });
  });

  describe('serialize / deserialize', () => {
    it('serialize agrupa el estado de cada canal en channels[]', () => {
      const panel = panelWithChannels(2);
      panel.channels[1].deserialize({ level: 4, pan: 0.5 });
      const data = panel.serialize();
      assert.equal(data.channels.length, 2);
      assert.deepEqual(data.channels[1], { level: 4, filter: 0, pan: 0.5, power: false });
    });

    it('formato nuevo { channels: [...] } restaura cada canal por índice', () => {
      const panel = panelWithChannels(3);
      panel.deserialize({ channels: [{ level: 1 }, { level: 2, power: true }, { filter: 5 }] });
      assert.equal(panel.channels[0].values.level, 1);
      assert.equal(panel.channels[1].values.level, 2);
      assert.equal(panel.channels[1].values.power, true);
      assert.equal(panel.channels[2].values.filter, 5);
    });

    it('formato antiguo { levels: [...] } solo restaura niveles y salta los no numéricos', () => {
      const panel = panelWithChannels(3);
      panel.deserialize({ levels: [3, 'x', 7] });
      assert.equal(panel.channels[0].values.level, 3);
      assert.equal(panel.channels[1].values.level, 0);
      assert.equal(panel.channels[2].values.level, 7);
      assert.equal(levelCalls(engine).length, 2);
    });

    it('más entradas que canales no revienta', () => {
      const panel = panelWithChannels(1);
      assert.doesNotThrow(() => panel.deserialize({ channels: [{ level: 1 }, { level: 2 }] }));
      assert.doesNotThrow(() => panel.deserialize({ levels: [1, 2, 3] }));
      assert.equal(panel.channels[0].values.level, 1);
    });

    it('datos vacíos o de otro formato no hacen nada', () => {
      const panel = panelWithChannels(1);
      panel.deserialize(null);
      panel.deserialize({});
      panel.deserialize({ channels: 'no' });
      assert.deepEqual(engine.calls, []);
    });
  });

  it('getChannel devuelve el canal por índice o null', () => {
    const panel = panelWithChannels(2);
    assert.strictEqual(panel.getChannel(1), panel.channels[1]);
    assert.equal(panel.getChannel(2), null);
    assert.equal(panel.getChannel(-1), null);
  });
});
