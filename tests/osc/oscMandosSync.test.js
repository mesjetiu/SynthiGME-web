/**
 * OSC de los filtros, el banco de octavas y los voltímetros: lo que llega se le
 * pone al mando, y lo que se mueve aquí se cuenta una vez y sin eco.
 */

import { describe, it, before, after } from 'node:test';
import assert from 'node:assert/strict';

import { oscBridge } from '../../src/assets/js/osc/oscBridge.js';
import { filterOSCSync, filterBankOSCSync, voltmeterOSCSync, FILTROS, BANDAS } from '../../src/assets/js/osc/oscMandosSync.js';
import { MODULE_PARAMETERS } from '../../src/assets/js/osc/oscAddressMap.js';
import { octaveFilterBankConfig, filterConfig } from '../../src/assets/js/configs/index.js';

const syncs = [filterOSCSync, filterBankOSCSync, voltmeterOSCSync];
const puesto = {};
const enviado = [];
const mando = (nombre, alMover) => ({ setValue: (v) => { puesto[nombre] = v; alMover?.(v); } });
const llega = (direccion, valor) => oscBridge._notifyListeners(`/SynthiGME/${direccion}`, valor);

describe('OSC de filtros, banco de octavas y voltímetros', () => {
  const enviar = oscBridge.send;
  before(() => {
    Object.defineProperty(oscBridge, 'connected', { configurable: true, writable: true, value: true });
    oscBridge.send = (...a) => enviado.push(a);
    const app = {
      _panel1FilterUIs: Object.fromEntries(FILTROS.map((id, i) => [`${id}-module`, {
        knobs: Object.fromEntries(['frequency', 'response', 'level'].map(k =>
          [k, mando(`${id}.${k}`, (v) => filterOSCSync.sendChange(k, v, i))]))
      }])),
      _octaveFilterBankUI: { knobs: BANDAS.map((hz) => mando(hz)) },
      _panel4Data: { voltmeters: Object.fromEntries(FILTROS.map((_, i) =>
        [`voltmeter${i + 1}`, { deserialize: ({ mode }) => { puesto[`v${i + 1}`] = mode; } }])) }
    };
    syncs.forEach(s => s.init(app));
  });
  after(() => { syncs.forEach(s => s.destroy()); oscBridge.send = enviar; delete oscBridge.connected; });

  it('los filtros van en el orden de la matriz: 1-4 paso bajo, 5-8 paso alto', () => {
    llega('filter/1/frequency', 3.5);
    llega('filter/8/level', 99);
    assert.equal(puesto['flp1.frequency'], 3.5);
    assert.equal(puesto['fhp4.level'], 10, 'se queda en el tope');
    assert.deepEqual(enviado, [], 'lo que llega no se devuelve');
  });

  it('cada banda del banco, por su frecuencia', () => {
    llega('filterBank/8000', 7);
    assert.equal(puesto['8000'], 7);
    assert.deepEqual(BANDAS.map(Number), octaveFilterBankConfig.centerFrequencies);
  });

  it('los voltímetros: 0 señal, 1 tensión de control', () => {
    llega('voltmeter/3/mode', 1);
    assert.equal(puesto.v3, 'control');
    llega('voltmeter/3/mode', 0);
    assert.equal(puesto.v3, 'signal');
  });

  it('lo que se mueve aquí se envía, y una sola vez', () => {
    filterOSCSync.sendChange('response', 6, 5);
    filterOSCSync.sendChange('response', 6, 5);
    filterBankOSCSync.sendChange('63', 2);
    voltmeterOSCSync.sendChange('mode', 1, 7);
    assert.deepEqual(enviado, [['filter/6/response', 6], ['filterBank/63', 2], ['voltmeter/8/mode', 1]]);
  });

  it('el recorrido declarado es el de los mandos', () => {
    for (const [k, { min, max }] of Object.entries(MODULE_PARAMETERS.filter.parameters)) {
      assert.deepEqual({ min, max }, { min: filterConfig.knobs[k].min, max: filterConfig.knobs[k].max });
    }
  });
});
