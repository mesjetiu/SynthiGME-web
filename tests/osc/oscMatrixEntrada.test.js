/**
 * Pines que llegan por OSC, con la matriz y las rutas de verdad.
 */
import { describe, it, beforeEach, after } from 'node:test';
import assert from 'node:assert/strict';
import { JSDOM } from 'jsdom';

const dom = new JSDOM('<!DOCTYPE html><html><body></body></html>', { pretendToBeVisual: true });
global.window = dom.window;
global.document = dom.window.document;
global.CustomEvent = dom.window.CustomEvent;
global.HTMLElement = dom.window.HTMLElement;
global.MutationObserver = dom.window.MutationObserver;
global.getComputedStyle = dom.window.getComputedStyle;
global.requestAnimationFrame = (fn) => setTimeout(fn, 0);
global.cancelAnimationFrame = (id) => clearTimeout(id);
global.localStorage = { getItem: () => null, setItem() {}, removeItem() {} };
const enviados = [];
dom.window.oscAPI = { send: (address, args) => { enviados.push([address, ...args]); return true; } };

const { LargeMatrix } = await import('../../src/assets/js/ui/largeMatrix.js');
const { oscBridge } = await import('../../src/assets/js/osc/oscBridge.js');
const { MatrixOSCSync } = await import('../../src/assets/js/osc/oscMatrixSync.js');
const { setupAudioRouting, setupControlRouting } = await import('../../src/assets/js/routingSetup.js');

const { log } = console;
console.log = () => {};
after(() => { console.log = log; });

const llega = (address, value) => oscBridge._notifyListeners(`/SynthiGME/${address}`, value, 'otro');

/** Las dos matrices, y un audio apagado: no llega a haber conexiones */
function montar() {
  document.body.innerHTML = '';
  const app = { avisos: [] };
  const matriz = (nombre, ruta) => {
    const marco = document.createElement('div');
    const tabla = document.createElement('table');
    marco.className = 'matrix-container';
    marco.appendChild(tabla);
    document.body.appendChild(marco);
    const m = new LargeMatrix(tabla, {
      rows: ruta.rows, cols: ruta.cols, box: { x: 0, y: 0, w: 900, h: 900 },
      hiddenRows: ruta.hiddenRows, hiddenCols: ruta.hiddenCols,
      sourceMap: ruta.sourceMap, destMap: ruta.destMap, defaultPinColor: 'WHITE',
      onToggle: (r, c, activo) => { app.avisos.push([nombre, r, c, activo]); return true; }
    });
    m.build();
    return m;
  };
  setupAudioRouting(app);
  setupControlRouting(app);
  app.largeMatrixAudio = matriz('audio', app._panel3Routing);
  app.largeMatrixControl = matriz('cv', app._panel6Routing);
  const sync = new MatrixOSCSync();
  sync.init(app);
  return { app, sync, puestos: (m) => app[m].serialize().connections };
}

beforeEach(() => {
  oscBridge._listeners.clear();
  oscBridge.connected = true;
  oscBridge.config.sendEnabled = true;
  enviados.length = 0;
});

describe('pines por OSC', () => {
  it('se ponen, cambian de color y se quitan aunque el audio esté apagado', () => {
    const { app, puestos } = montar();
    llega('audio/osc/1/sinSaw/Out/1', 'RED');
    assert.equal(puestos('largeMatrixAudio').length, 1);
    assert.equal(puestos('largeMatrixAudio')[0][2], 'RED');
    llega('audio/osc/1/sinSaw/Out/1', 'GREEN');
    assert.equal(puestos('largeMatrixAudio')[0][2], 'GREEN');
    llega('audio/osc/1/sinSaw/Out/1', 0);
    assert.deepEqual(puestos('largeMatrixAudio'), []);
    assert.equal(app.avisos.length, 2, 'una conexión y una desconexión');
  });

  it('varios seguidos se ponen todos, y el mismo dos veces es uno', () => {
    const { app, puestos } = montar();
    for (const n of [1, 2, 3, 3]) llega(`audio/osc/${n}/sinSaw/Out/1`, 'WHITE');
    assert.equal(puestos('largeMatrixAudio').length, 3);
    assert.equal(app.avisos.length, 3);
  });

  it('el pin que llega parpadea, como todo lo que se mueve desde fuera', () => {
    const { app } = montar();
    llega('audio/osc/1/sinSaw/Out/1', 'WHITE');
    const [[r, c]] = app.largeMatrixAudio.serialize().connections;
    assert.ok(app.largeMatrixAudio.getPinElement(r, c).classList.contains('glow-flash-pin'));
  });

  it('las coordenadas de la serigrafía son las de OSC.md, también pasado el hueco de filas', () => {
    const { puestos } = montar();
    for (const [m, coordenadas, semantica] of [
      ['largeMatrixAudio', 'audio/91/36', 'audio/osc/1/sinSaw/Out/1'],
      ['largeMatrixControl', 'cv/117/30', 'cv/joy/L/y/Freq/1']
    ]) {
      llega(coordenadas, 'WHITE');
      const conCoordenadas = puestos(m);
      assert.equal(conCoordenadas.length, 1, coordenadas);
      llega(coordenadas, 0);
      llega(semantica, 'WHITE');
      assert.deepEqual(puestos(m), conCoordenadas, coordenadas);
    }
  });

  it('lo recibido no se devuelve, y quitar aquí un pin que puso otro sí se envía', () => {
    const { app, sync } = montar();
    llega('audio/osc/1/sinSaw/Out/1', 'RED');
    const [[r, c]] = app.largeMatrixAudio.serialize().connections;
    sync.sendAudioPinChange(r, c, true, 'RED');
    assert.deepEqual(enviados, []);
    sync.sendAudioPinChange(r, c, false, null);
    assert.deepEqual(enviados, [['/SynthiGME/audio/osc/1/sinSaw/Out/1', 0]]);
  });
});
