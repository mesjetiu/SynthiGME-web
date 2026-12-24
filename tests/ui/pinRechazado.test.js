/** Un pin que no se puede conectar no se queda dibujado, ni en el historial, y se dice por qué. */
import { describe, it, beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import { JSDOM } from 'jsdom';
import '../mocks/localStorage.mock.js';

const dom = new JSDOM('<!DOCTYPE html><html><body></body></html>', { pretendToBeVisual: true });
for (const k of ['window', 'document', 'CustomEvent', 'HTMLElement', 'MutationObserver']) global[k] = k === 'window' ? dom.window : dom.window[k];
global.requestAnimationFrame = (fn) => setTimeout(fn, 0);
global.cancelAnimationFrame = clearTimeout;

const { LargeMatrix } = await import('../../src/assets/js/ui/largeMatrix.js');
const { pinRechazado } = await import('../../src/assets/js/ui/pinRechazado.js');
const { undoRedoManager } = await import('../../src/assets/js/state/undoRedoManager.js');
const { initI18n, setLocale } = await import('../../src/assets/js/i18n/index.js');

const espera = (ms = 0) => new Promise((r) => setTimeout(r, ms));
const routing = {
  sourceMap: new Map([[0, { kind: 'echo' }], [1, { kind: 'reverberation' }]]),
  destMap: new Map([[0, { kind: 'outputBus', bus: 1 }], [1, { kind: 'outputBus', bus: 2 }]]),
  fallos: new Map([['0:0', 'origen'], ['0:1', 'motor']])
};
let m, contesta;
beforeEach(async () => {
  await initI18n?.(); await setLocale('es');
  document.body.innerHTML = '<div class="matrix-container"><table></table></div>';
  m = new LargeMatrix(document.querySelector('table'), {
    rows: 2, cols: 2, box: { x: 0, y: 0, w: 60, h: 72 }, sourceMap: routing.sourceMap, destMap: routing.destMap,
    panelId: 'panel-5', defaultPinColor: 'WHITE', onToggle: (r, c, activo) => (activo ? contesta(r, c) : true)
  });
  m.build();
  m.onPinRechazado = (r, c) => pinRechazado('audio', routing, r, c);
  const foto = () => ({ modules: { matrixAudio: m.serialize() } });
  undoRedoManager.init(foto, (e) => m.deserialize(e.modules.matrixAudio));
  undoRedoManager.clear();
  document.addEventListener('synth:userInteraction', () => undoRedoManager.commitInteraction());
});
const puestos = () => m.serialize().connections.map(([r, c]) => `${r}:${c}`);

describe('Un pin que no se puede conectar', () => {
  it('se quita al saberlo, no deja paso en el historial y dice quién ha fallado', async () => {
    contesta = async () => { await espera(5); return false; };
    m.getPinElement(0, 0).click();
    assert.deepEqual(puestos(), ['0:0']);
    assert.equal(undoRedoManager.canUndo, true);
    await espera(20);
    assert.deepEqual(puestos(), []);
    assert.equal(undoRedoManager.canUndo, false);
    await espera(260);
    const aviso = document.querySelector('.toast').textContent;
    assert.match(aviso, /Out 1|Salida 1/);
    assert.match(aviso, /no ha arrancado/);
  });

  it('un error al conectar cuenta como que no', async () => {
    contesta = async () => { throw new Error('nada'); };
    m.ponerPin(0, 1, 'RED');
    await espera(300);
    assert.deepEqual(puestos(), []);
    assert.match(document.querySelector('.toast').textContent, /motor de audio/);
  });

  it('si ya se quitó y se volvió a poner, vale la última respuesta', async () => {
    const respuestas = [false, true];
    contesta = async () => { const ok = respuestas.shift(); await espera(5); return ok; };
    m.ponerPin(1, 1, 'WHITE'); m.ponerPin(1, 1, null); m.ponerPin(1, 1, 'WHITE');
    await espera(40);
    assert.deepEqual(puestos(), ['1:1']);
  });

  it('el que ha puesto otro aparato de la sala se queda: allí suena', async () => {
    contesta = async () => false;
    m.ponerPin(1, 0, 'WHITE', { ajeno: true });
    await espera(10);
    assert.deepEqual(puestos(), ['1:0']);
  });

  it('un patch entero rechazado se dice una vez', async () => {
    contesta = async () => false;
    m.deserialize({ connections: [[0, 0], [0, 1], [1, 1]] });
    await espera(300);
    assert.deepEqual(puestos(), []);
    assert.match(document.querySelector('.toast').textContent, /3 pines/);
  });
});
