/**
 * Tests para OctaveFilterBankModule
 *
 * Verifica la estructura y comportamiento del banco de filtros de 8 octavas.
 * Sin worklet — usa BiquadFilterNode nativos de Web Audio API.
 *
 * DISEÑO CORRECTO:
 *   entrada → filter[i] → ganancia → tope → bandGain[i] → sumNode  (SIEMPRE, para todas las bandas)
 *   El gain del bandGain controla el nivel. El filtro siempre está en la cadena.
 *   NO hay bypass per-banda del BiquadFilter — eso rompería la respuesta espectral.
 */

import { describe, it, beforeEach, mock } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';

// ─────────────────────────────────────────────────────────────────────────────
// 1. STATIC SOURCE INSPECTION
// ─────────────────────────────────────────────────────────────────────────────

const ROOT = resolve(import.meta.dirname, '..');
const moduleSource = readFileSync(resolve(ROOT, 'src/assets/js/modules/octaveFilterBank.js'), 'utf-8');
const configSource = readFileSync(resolve(ROOT, 'src/assets/js/configs/modules/octaveFilterBank.config.js'), 'utf-8');
const panel5Source = readFileSync(resolve(ROOT, 'src/assets/js/panelBlueprints/panel5.audio.blueprint.js'), 'utf-8');
const routingSource = readFileSync(resolve(ROOT, 'src/assets/js/panelRouting.js'), 'utf-8');

describe('OctaveFilterBank — static source inspection', () => {

  it('módulo extiende Module', () => {
    assert.match(moduleSource, /extends\s+Module/);
  });

  it('no usa AudioWorkletNode (usa BiquadFilter nativos)', () => {
    assert.doesNotMatch(moduleSource, /AudioWorkletNode/);
    assert.match(moduleSource, /createBiquadFilter/);
  });

  it('implementa setBandLevel con clamp 0-10', () => {
    assert.match(moduleSource, /setBandLevel\s*\(\s*bandIndex\s*,\s*value\s*\)/);
    assert.match(moduleSource, /clamp\(value,\s*0,\s*10\)/);
  });

  it('implementa start, stop, getInputNode, getOutputNode', () => {
    assert.match(moduleSource, /start\s*\(\s*\)/);
    assert.match(moduleSource, /stop\s*\(\s*\)/);
    assert.match(moduleSource, /getInputNode\s*\(\s*\)/);
    assert.match(moduleSource, /getOutputNode\s*\(\s*\)/);
  });

  it('implementa _onDormancyChange', () => {
    assert.match(moduleSource, /_onDormancyChange\s*\(\s*dormant\s*\)/);
  });

  it('registra output con kind octaveFilterBank', () => {
    assert.match(moduleSource, /kind:\s*this\.sourceKind/);
  });

  it('NO tiene bypass por BiquadFilter — el filtro siempre está en la cadena', () => {
    // El bypass per-banda del BiquadFilter fue eliminado porque provocaba
    // que las bandas bypaseadas pasasen señal broadband, rompiendo la respuesta espectral.
    assert.doesNotMatch(moduleSource, /_bypassBand\s*\(/);
    assert.doesNotMatch(moduleSource, /_unbypassBand\s*\(/);
    assert.doesNotMatch(moduleSource, /BYPASS_THRESHOLD/);
  });

  // Config
  it('config tiene las 8 frecuencias centrales', () => {
    assert.match(configSource, /centerFrequencies.*\[63.*125.*250.*500.*1000.*2000.*4000.*8000\]/);
  });

  it('config define matrix panel5 con fila 109 y columna 23', () => {
    assert.match(configSource, /rowSynth:\s*109/);
    assert.match(configSource, /colSynth:\s*23/);
  });

  it('config no tiene conexiones en panel 6', () => {
    assert.doesNotMatch(configSource, /panel6/);
  });

  it('config tiene initial: 10', () => {
    assert.match(configSource, /initial:\s*10/);
  });

  // Blueprint panel5
  it('panel5 blueprint registra fila 109 como octaveFilterBank', () => {
    assert.match(panel5Source, /rowSynth:\s*109.*kind:\s*'octaveFilterBank'/);
  });

  it('panel5 blueprint registra columna 23 como octaveFilterBankInput', () => {
    assert.match(panel5Source, /colSynth:\s*23.*kind:\s*'octaveFilterBankInput'/);
  });

  // Routing
  it('panelRouting.js maneja octaveFilterBankInput (destino)', () => {
    assert.match(routingSource, /dest\.kind\s*===\s*'octaveFilterBankInput'/);
  });

  it('panelRouting.js maneja octaveFilterBank como source (salida)', () => {
    assert.match(routingSource, /source\.kind\s*===\s*'octaveFilterBank'/);
  });
});

// ─────────────────────────────────────────────────────────────────────────────
// 2. UNIT TESTS (con mock de Web Audio API)
// ─────────────────────────────────────────────────────────────────────────────

// Mock mínimo de Web Audio
function createMockGainNode() {
  return {
    gain: { value: 0, setTargetAtTime: mock.fn(), setValueAtTime: mock.fn(), cancelScheduledValues: mock.fn() },
    connect: mock.fn(),
    disconnect: mock.fn()
  };
}

function createMockBiquadFilter() {
  return {
    type: '',
    frequency: { value: 0 },
    Q: { value: 0 },
    connect: mock.fn(),
    disconnect: mock.fn()
  };
}

function createMockAudioCtx() {
  return {
    currentTime: 0,
    sampleRate: 48000,
    createGain: mock.fn(() => createMockGainNode()),
    createBiquadFilter: mock.fn(() => createMockBiquadFilter()),
    createWaveShaper: mock.fn(() => createMockGainNode())
  };
}

function createMockEngine(ctx) {
  return {
    audioCtx: ctx,
    getAudioCtx: () => ctx,
    addModule: mock.fn(),
    removeModule: mock.fn()
  };
}

// Importar después de los mocks
import './mocks/localStorage.mock.js';

if (typeof globalThis.window === 'undefined') {
  globalThis.window = { ontouchstart: undefined };
}

const { OctaveFilterBankModule } = await import('../src/assets/js/modules/octaveFilterBank.js');

describe('OctaveFilterBankModule — unit tests', () => {
  let ctx, engine, ofb;

  beforeEach(() => {
    ctx = createMockAudioCtx();
    engine = createMockEngine(ctx);
    ofb = new OctaveFilterBankModule(engine, 'ofb-test', {
      sourceKind: 'octaveFilterBank'
    });
  });

  describe('constructor', () => {
    it('inicializa 8 bandas a 0 (sin initialBandLevel)', () => {
      assert.equal(ofb.values.bands.length, 8);
      assert.ok(ofb.values.bands.every(v => v === 0));
    });

    it('acepta initialBandLevel personalizado', () => {
      const ofb10 = new OctaveFilterBankModule(engine, 'ofb-10', {
        sourceKind: 'octaveFilterBank',
        initialBandLevel: 10
      });
      assert.ok(ofb10.values.bands.every(v => v === 10));
    });

    it('no inicia los nodos de audio', () => {
      assert.equal(ofb.filters, null);
      assert.equal(ofb.isStarted, false);
    });

    it('usa sourceKind del config', () => {
      assert.equal(ofb.sourceKind, 'octaveFilterBank');
    });
  });

  describe('start()', () => {
    it('crea 8 BiquadFilters y 8 GainNodes', () => {
      ofb.start();
      assert.equal(ofb.filters.length, 8);
      assert.equal(ofb.bandGains.length, 8);
      assert.equal(ofb.isStarted, true);
    });

    it('cada banda, donde la ponen sus condensadores (D100-22 C1), no donde dice el rótulo', () => {
      ofb.start();
      const centros = [59.1, 116, 241, 433, 955, 1969, 4332, 7924];
      ofb.filters.forEach((f, i) => {
        assert.equal(f.type, 'bandpass');
        assert.ok(Math.abs(f.frequency.value / centros[i] - 1) < 0.002, `${f.frequency.value}`);
      });
      // Q 2,04; en las agudas, algo menos, para que el biquad dé el mismo ancho
      assert.ok(Math.abs(ofb.filters[0].Q.value - 2.041) < 0.001);
      assert.ok(ofb.filters[7].Q.value < 1.8);
    });

    it('cada banda gana ×4,17 y da la vuelta; los tres pasos topan en 10 V', () => {
      ofb.start();
      for (const tope of [ofb.inputClip, ...ofb.filterClips, ofb.outputGain]) {
        assert.deepEqual([...tope.curve], [-2.5, 2.5], 'una recta: exacta hasta el tope');
      }
      const escala = 2.5;
      assert.ok(Math.abs(ofb.inputGain.gain.value * escala - 1) < 1e-9);
      assert.ok(Math.abs(ofb.sumNode.gain.value * escala - 1) < 1e-9);
      for (const g of ofb.filterGains) assert.ok(Math.abs(g.gain.value * escala + 1e6 / 240e3) < 1e-6);
    });

    it('registra una salida con kind octaveFilterBank', () => {
      ofb.start();
      assert.equal(ofb.outputs.length, 1);
      assert.equal(ofb.outputs[0].kind, 'octaveFilterBank');
      assert.equal(ofb.outputs[0].id, 'audio');
    });

    it('no reinicializa si ya está iniciado', () => {
      ofb.start();
      const filters1 = ofb.filters;
      ofb.start();
      assert.strictEqual(ofb.filters, filters1);
    });
  });

  describe('stop()', () => {
    it('limpia todos los nodos', () => {
      ofb.start();
      ofb.stop();
      assert.equal(ofb.filters, null);
      assert.equal(ofb.bandGains, null);
      assert.equal(ofb.sumNode, null);
      assert.equal(ofb.outputGain, null);
      assert.equal(ofb.inputGain, null);
      assert.equal(ofb.isStarted, false);
      assert.equal(ofb.outputs.length, 0);
    });

    it('no falla si no estaba iniciado', () => {
      assert.doesNotThrow(() => ofb.stop());
    });
  });

  describe('setBandLevel()', () => {
    it('actualiza el valor de la banda (clamp 0-10)', () => {
      ofb.setBandLevel(3, 7.5);
      assert.equal(ofb.values.bands[3], 7.5);
    });

    it('clampea valores fuera de rango', () => {
      ofb.setBandLevel(0, -5);
      assert.equal(ofb.values.bands[0], 0);
      ofb.setBandLevel(0, 15);
      assert.equal(ofb.values.bands[0], 10);
    });

    it('ignora índices fuera de rango', () => {
      ofb.setBandLevel(-1, 5);
      ofb.setBandLevel(8, 5);
      assert.ok(ofb.values.bands.every(v => v === 0));
    });

    it('aplica gain al bandGain cuando está iniciado', () => {
      ofb.start();
      ofb.setBandLevel(2, 8);
      assert.equal(ofb.values.bands[2], 8);
      // El gain se aplica vía setParamSmooth → setTargetAtTime
      assert.equal(ofb.bandGains[2].gain.setTargetAtTime.mock.calls.length, 1);
    });

    it('dial=0 aplica gain=0 (silencio)', () => {
      ofb.start();
      ofb.setBandLevel(0, 0);
      const calls = ofb.bandGains[0].gain.setTargetAtTime.mock.calls;
      assert.ok(calls.length > 0);
      assert.equal(calls[calls.length - 1].arguments[0], 0);
    });

    it('dial=10 aplica gain=1.0 (máximo)', () => {
      ofb.start();
      ofb.setBandLevel(5, 10);
      const calls = ofb.bandGains[5].gain.setTargetAtTime.mock.calls;
      assert.ok(calls.length > 0);
      assert.ok(Math.abs(calls[calls.length - 1].arguments[0] - 1.0) < 0.001);
    });
  });

  describe('getInputNode() / getOutputNode()', () => {
    it('inicializa los nodos lazy si no están creados', () => {
      assert.equal(ofb.inputGain, null);
      const input = ofb.getInputNode();
      assert.ok(input !== null);
    });

    it('devuelve el nodo de salida', () => {
      const output = ofb.getOutputNode();
      assert.ok(output !== null);
    });
  });

  describe('curva logarítmica de potenciómetros (spec: 10K LOG)', () => {
    it('dial 0 → ganancia 0 (silencio absoluto)', () => {
      assert.equal(ofb._bandDialToGain(0), 0);
    });

    it('dial 10 → ganancia 1.0 (máximo)', () => {
      assert.ok(Math.abs(ofb._bandDialToGain(10) - 1.0) < 0.001);
    });

    it('dial 5 → ganancia << 0.5 (curva log, no lineal)', () => {
      const gain5 = ofb._bandDialToGain(5);
      assert.ok(gain5 > 0, 'debe ser mayor que 0');
      assert.ok(gain5 < 0.15, `debe ser << 0.5 para curva log (actual: ${gain5})`);
    });

    it('la curva es monótonamente creciente', () => {
      let prev = 0;
      for (let d = 1; d <= 10; d++) {
        const g = ofb._bandDialToGain(d);
        assert.ok(g > prev, `dial ${d} (${g}) debe ser > dial ${d - 1} (${prev})`);
        prev = g;
      }
    });
  });

  describe('spec: no controlado por voltaje', () => {
    it('no tiene getMixCVParam ni getFreqCVParam', () => {
      assert.equal(typeof ofb.getMixCVParam, 'undefined');
      assert.equal(typeof ofb.getFreqCVParam, 'undefined');
    });
  });

  describe('dormancy', () => {
    it('_onDormancyChange(true) pone sumNode.gain a 0', () => {
      ofb.start();
      ofb._onDormancyChange(true);
      const calls = ofb.sumNode.gain.setTargetAtTime.mock.calls;
      assert.ok(calls.length > 0);
      assert.equal(calls[calls.length - 1].arguments[0], 0);
    });

    it('_onDormancyChange(false) devuelve la suma a su sitio', () => {
      ofb.start();
      ofb._onDormancyChange(false);
      const calls = ofb.sumNode.gain.setValueAtTime.mock.calls;
      assert.equal(calls[0].arguments[0], 1 / 2.5);
    });

    it('_onDormancyChange(false) reaplica gain de todas las bandas', () => {
      const ofb10 = new OctaveFilterBankModule(engine, 'ofb-wakeup', {
        sourceKind: 'octaveFilterBank',
        initialBandLevel: 10
      });
      ofb10.start();
      ofb10._onDormancyChange(false);
      // De golpe: con rampa se oiría llegar un mando movido mientras dormía
      for (let i = 0; i < 8; i++) {
        const { setValueAtTime, setTargetAtTime } = ofb10.bandGains[i].gain;
        assert.deepEqual(setValueAtTime.mock.calls.map(c => c.arguments[0]), [1], `banda ${i}`);
        assert.equal(setTargetAtTime.mock.calls.length, 0, `banda ${i}`);
      }
    });

    it('setBandLevel no aplica audio cuando dormant', () => {
      ofb.start();
      ofb._isDormant = true;
      const prevCalls = ofb.bandGains[0].gain.setTargetAtTime.mock.calls.length;
      ofb.setBandLevel(0, 7);
      assert.equal(ofb.values.bands[0], 7); // valor actualizado
      assert.equal(ofb.bandGains[0].gain.setTargetAtTime.mock.calls.length, prevCalls); // audio no tocado
    });
  });

  describe('conexiones de audio — filtro SIEMPRE en la cadena', () => {
    it('de la entrada al mando de cada banda no hay más camino que su filtro', () => {
      ofb.start();
      const destinos = (nodo) => nodo.connect.mock.calls.map(c => c.arguments[0]);
      assert.deepEqual(destinos(ofb.inputGain), [ofb.inputClip]);
      assert.deepEqual(destinos(ofb.inputClip), ofb.filters);
      for (let i = 0; i < 8; i++) {
        assert.deepEqual(destinos(ofb.filters[i]), [ofb.filterGains[i]]);
        assert.deepEqual(destinos(ofb.filterGains[i]), [ofb.filterClips[i]]);
        assert.deepEqual(destinos(ofb.filterClips[i]), [ofb.bandGains[i]]);
      }
    });

    it('cada bandGain se conecta al sumNode', () => {
      ofb.start();
      for (let i = 0; i < 8; i++) {
        assert.equal(ofb.bandGains[i].connect.mock.calls.length, 1);
        assert.equal(ofb.bandGains[i].connect.mock.calls[0].arguments[0], ofb.sumNode);
      }
    });

    it('sumNode se conecta al outputGain', () => {
      ofb.start();
      assert.equal(ofb.sumNode.connect.mock.calls.length, 1);
      assert.equal(ofb.sumNode.connect.mock.calls[0].arguments[0], ofb.outputGain);
    });

    it('bajar una banda de 10 a 0 SÍ cambia el gain (cada knob es independiente)', () => {
      const ofb10 = new OctaveFilterBankModule(engine, 'ofb-perband', {
        sourceKind: 'octaveFilterBank',
        initialBandLevel: 10
      });
      ofb10.start();
      // Bajar banda 3 (500Hz) a 0 debe cambiar solo el gain de bandGain[3]
      ofb10.setBandLevel(3, 0);
      const calls3 = ofb10.bandGains[3].gain.setTargetAtTime.mock.calls;
      assert.ok(calls3.length > 0, 'setBandLevel(3,0) debe llamar setTargetAtTime en bandGain[3]');
      assert.equal(calls3[calls3.length - 1].arguments[0], 0, 'gain[3] debe ser 0');
      // Las otras bandas NO deben haber cambiado
      for (let i = 0; i < 8; i++) {
        if (i !== 3) {
          assert.equal(ofb10.bandGains[i].gain.setTargetAtTime.mock.calls.length, 0,
            `bandGain[${i}] no debe verse afectado al cambiar solo banda 3`);
        }
      }
    });
  });
});
