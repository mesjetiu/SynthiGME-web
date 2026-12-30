/**
 * Un Synthi de mentira para probar la sala: los osciladores, las matrices y los
 * teclados son los de verdad; el audio solo apunta lo que se le manda. Crea la
 * página (jsdom): hay que importarlo antes que nada que la use.
 */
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

const { SGME_Oscillator } = await import('../../src/assets/js/ui/sgmeOscillator.js');
const { LargeMatrix } = await import('../../src/assets/js/ui/largeMatrix.js');
const { PARAMETROS } = await import('../../src/assets/js/sala/mandos.js');
const { KeyboardModule } = await import('../../src/assets/js/modules/keyboard.js');

export const espera = (ms = 5) => new Promise(r => setTimeout(r, ms));

/** Un Synthi con sus osciladores y sus dos matrices, y un audio que solo apunta. `conexionLenta`: ms que tarda un pin, o con qué esperar. */
export function synthi({ conexionLenta = 0, teclados = false, osciladores = 12 } = {}) {
  const audio = [];
  const conectados = new Set();
  const app = { engine: { dspEnabled: true, ensureWorkletReady: async () => true }, _oscillatorUIs: {} };
  for (let n = 1; n <= osciladores; n++) {
    const ui = new SGME_Oscillator({
      id: `panel3-osc-${n}`,
      knobOptions: PARAMETROS.map((p) => ({
        min: 0, max: p === 'frequency' ? 10 : 1, initial: p === 'frequency' ? 5 : 0,
        onChange: v => audio.push([`osc/${n}/${p}`, v])
      })),
      onRangeChange: r => audio.push([`osc/${n}/range`, r])
    });
    document.body.appendChild(ui.createElement());
    app._oscillatorUIs[ui.id] = ui;
  }
  const matriz = (nombre, defecto) => {
    const marco = document.createElement('div');
    marco.className = 'matrix-container';
    const tabla = document.createElement('table');
    marco.appendChild(tabla);
    document.body.appendChild(marco);
    const mapa = new Map([...Array(6).keys()].map(i => [i, {}]));
    const m = new LargeMatrix(tabla, {
      rows: 8, cols: 8, box: { x: 0, y: 0, w: 96, h: 96 }, hiddenRows: [7], sourceMap: mapa, destMap: mapa, defaultPinColor: defecto,
      onToggle: async (r, c, activo, btn, color) => {
        if (activo && conexionLenta) await (typeof conexionLenta === 'function' ? conexionLenta() : espera(conexionLenta));
        if (activo) conectados.add(`${nombre}/${r}/${c}`); else conectados.delete(`${nombre}/${r}/${c}`);
        audio.push([`${nombre}/${r}/${c}`, activo ? color : null]);
        return true;
      }
    });
    m.onPinColorChange = (r, c, color) => audio.push([`${nombre}/${r}/${c}`, color]);
    m.build();
    return m;
  };
  if (teclados) app._keyboardModules = { upper: new KeyboardModule(app.engine, 'u', 'upper'), lower: new KeyboardModule(app.engine, 'l', 'lower') };
  app.largeMatrixAudio = matriz('audio', 'WHITE');
  app.largeMatrixControl = matriz('control', 'GREEN');
  return { app, audio, conectados };
}

export const clic = (m, r, c) => {
  const btn = m.getPinElement(r, c);
  btn.dispatchEvent(new window.MouseEvent('click', { bubbles: true }));
};
