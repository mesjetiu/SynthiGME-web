/**
 * Un Synthi pequeño, de verdad, para probar las sesiones: dos osciladores, una matriz, un teclado y un joystick, con su
 * grabadora, su reproductor, su historial y un reloj que se mueve a mano. Los temporizadores los pone quien prueba.
 */
import { mock } from 'node:test';
import { JSDOM } from 'jsdom';

const dom = new JSDOM('<!DOCTYPE html><html><body></body></html>', { pretendToBeVisual: true });
for (const k of ['document', 'CustomEvent', 'Event', 'HTMLElement', 'MutationObserver', 'getComputedStyle']) global[k] = dom.window[k];
global.window = dom.window;
global.requestAnimationFrame = (fn) => setTimeout(fn, 0);
global.cancelAnimationFrame = (id) => clearTimeout(id);
global.localStorage = { getItem: () => null, setItem() {}, removeItem() {} };

const { SGME_Oscillator } = await import('../../src/assets/js/ui/sgmeOscillator.js');
const { LargeMatrix } = await import('../../src/assets/js/ui/largeMatrix.js');
const { UndoRedoManager } = await import('../../src/assets/js/state/undoRedoManager.js');
const { KeyboardModule } = await import('../../src/assets/js/modules/keyboard.js');
const { JoystickModule } = await import('../../src/assets/js/modules/joystick.js');
const { Pulsados } = await import('../../src/assets/js/core/pulsados.js');
const { serializeCurrentState, applyPatch } = await import('../../src/assets/js/stateSerializer.js');
export const { PARAMETROS } = await import('../../src/assets/js/sala/mandos.js');
const { Grabadora } = await import('../../src/assets/js/sesion/grabadora.js');
const { Reproductor } = await import('../../src/assets/js/sesion/reproductor.js');

let ahora = 1000;
export const reloj = () => ahora;
/** La página dormida: pasa el tiempo y no corre nada. */
export const dormir = (ms) => { ahora += ms; };
export const nuevoReloj = () => { ahora = 1000; };
/** Pasa el tiempo, de poco en poco y con los turnos de las promesas. */
export async function pasar(ms, paso = 5) {
  for (let t = 0; t < ms; t += paso) {
    const d = Math.min(paso, ms - t);
    ahora += d;
    mock.timers.tick(d);
    for (let i = 0; i < 12; i++) await Promise.resolve();
  }
}

export function montar() {
  const app = { engine: null, _oscillatorUIs: {} };
  for (const n of [1, 2]) {
    const ui = new SGME_Oscillator({
      id: `panel3-osc-${n}`,
      knobOptions: PARAMETROS.map(() => ({ min: 0, max: 1, initial: 0 }))
    });
    document.body.appendChild(ui.createElement());
    app._oscillatorUIs[ui.id] = ui;
  }
  const marco = document.createElement('div');
  const tabla = marco.appendChild(document.createElement('table'));
  document.body.appendChild(marco);
  const mapa = new Map([...Array(6).keys()].map(i => [i, {}]));
  app.largeMatrixAudio = new LargeMatrix(tabla, {
    rows: 8, cols: 8, box: { x: 0, y: 0, w: 96, h: 96 }, sourceMap: mapa, destMap: mapa, defaultPinColor: 'WHITE', onToggle: async () => true
  });
  app.largeMatrixAudio.build();
  app._keyboardModules = { upper: new KeyboardModule({}, 'u', 'upper') };
  app._joystickModules = { left: new JoystickModule({}, 'j', 'left') };
  app._serializeCurrentState = (o) => serializeCurrentState(app, o);
  app._applyPatch = (p, o) => applyPatch(p, app, o);
  app.pulsados = new Pulsados();
  app.sonado = [];
  for (const tipo of ['tecla', 'gate', 'boton']) {
    app.pulsados.registrar(tipo, {
      pulsar: (r, v) => app.sonado.push([ahora, `${tipo}/${r}`, v]), soltar: (r) => app.sonado.push([ahora, `${tipo}/${r}`, null])
    });
  }
  app.historial = new UndoRedoManager();
  app.historial.init(() => serializeCurrentState(app), (p) => applyPatch(p, app, { soloDiferencias: true }));
  app.knob = (n, p = 'sineLevel') => app._oscillatorUIs[`panel3-osc-${n}`].knobs[PARAMETROS.indexOf(p)];
  app.pines = () => app.largeMatrixAudio.pinesPuestos();
  app.grabadora = new Grabadora(app, { pulsados: app.pulsados, reloj });
  app.osc = [];
  app.reproductor = new Reproductor(app, {
    historial: app.historial, pulsados: app.pulsados, reloj, osc: { recibir: (...m) => app.osc.push([ahora, ...m]) }
  });
  return app;
}
