/** El prefijo y el modo de Ajustes → OSC se guardaban, pero no los leía nadie. */
import { it, beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import '../mocks/localStorage.mock.js';
import { STORAGE_KEYS } from '../../src/assets/js/utils/constants.js';

const enviados = [];
let llega;
globalThis.window = globalThis;
globalThis.dispatchEvent = () => true;
globalThis.CustomEvent ??= class { constructor(type, init) { this.type = type; this.detail = init?.detail; } };
globalThis.oscAPI = {
  start: async () => ({ success: true, status: {} }),
  send: (address) => { enviados.push(address); return true; },
  onMessage: (cb) => { llega = cb; return () => {}; }
};
const { OSCBridge } = await import('../../src/assets/js/osc/oscBridge.js');

beforeEach(() => { localStorage.clear(); enviados.length = 0; });
const guardar = (clave, valor) => localStorage.setItem(STORAGE_KEYS[clave], valor);

it('el prefijo guardado vale al enviar y al recibir, también para lo que ya escuchaba', async () => {
  const puente = new OSCBridge();
  const recibido = [];
  const cancelar = puente.on('osc/1/frequency', v => recibido.push(v));
  puente.on('mandos/*', v => recibido.push(v));
  guardar('OSC_PREFIX', '/Sala (2)/');
  await puente.start();
  puente.send('osc/1/frequency', 3);
  assert.deepEqual(enviados, ['/Sala (2)/osc/1/frequency']);
  llega('/Sala (2)/osc/1/frequency', [5]);
  llega('/Sala (2)/mandos/7', [6]);
  llega('/SynthiGME/osc/1/frequency', [9]);
  assert.deepEqual(recibido, [5, 6]);
  cancelar();
  llega('/Sala (2)/osc/1/frequency', [5]);
  assert.deepEqual(recibido, [5, 6], 'cancelar sigue sirviendo tras cambiar el prefijo');
});

it('onAny recibe todo', async () => {
  const puente = new OSCBridge();
  let n = 0;
  puente.onAny(() => n++);
  await puente.start();
  llega('/otro/x', [1]);
  assert.equal(n, 1);
});

for (const [modo, envia, recibe] of [['peer', true, true], ['master', true, false], ['slave', false, true]]) {
  it(`modo ${modo}: ${envia ? 'envía' : 'no envía'} y ${recibe ? 'recibe' : 'no recibe'}`, async () => {
    guardar('OSC_MODE', modo);
    const puente = new OSCBridge();
    let n = 0;
    puente.on('a', () => n++);
    await puente.start();
    puente.send('a', 1);
    llega('/SynthiGME/a', [1]);
    assert.deepEqual([enviados.length > 0, n > 0], [envia, recibe]);
  });
}
