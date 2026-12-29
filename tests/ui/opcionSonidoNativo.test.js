/**
 * La opción de tocar el teclado superior con el programa de sonido aparte (Ajustes → Audio): apagada de fábrica,
 * invisible donde no hay programa, y si se queda sin él se apaga y lo dice.
 */
import { describe, it, beforeEach, afterEach } from 'node:test';
import assert from 'node:assert/strict';
import { JSDOM } from 'jsdom';
import '../mocks/localStorage.mock.js';

const dom = new JSDOM('<!DOCTYPE html><html><body></body></html>');
for (const k of ['document', 'HTMLElement', 'CustomEvent', 'Event', 'SVGElement']) globalThis[k] = dom.window[k];
globalThis.window = dom.window;
globalThis.requestAnimationFrame = (cb) => setTimeout(cb, 0);

const { setupSonidoNativo } = await import('../../src/assets/js/uiInitializer.js');
const { AudioSettingsModal } = await import('../../src/assets/js/ui/audioSettingsModal.js');
const { KeyboardModule } = await import('../../src/assets/js/modules/keyboard.js');
const { STORAGE_KEYS } = await import('../../src/assets/js/utils/constants.js');
const { setLocale } = await import('../../src/assets/js/i18n/index.js');
await setLocale('es');

const CLAVE = STORAGE_KEYS.SONIDO_NATIVO;
const esperar = () => new Promise(r => setTimeout(r, 0));
const aviso = () => document.getElementById('appToast')?.textContent ?? '';

/** Los Ajustes y el teclado de verdad, con el puente de Electron de mentira. */
function montar({ api = true, arranca = async () => true } = {}) {
  const x = { ordenes: [], web: [], encendidos: 0, apagados: 0 };
  if (api) {
    window.sonidoNativoAPI = {
      posible: api === true, encender: () => { x.encendidos++; return arranca(x); }, apagar: () => { x.apagados++; },
      ordenar: (o) => x.ordenes.push(o), alCaer: (f) => { x.caer = f; }
    };
  }
  const engine = { audioCtx: null, muted: false, puedeSonar: true };
  x.teclado = new KeyboardModule(engine, 'x', 'upper');
  x.teclado.workletNode = { port: { postMessage: (m) => x.web.push(m.type) } };
  x.modal = new AudioSettingsModal({});
  setupSonidoNativo({ engine, audioSettingsModal: x.modal, _keyboardModules: { upper: x.teclado } });
  x.contenido = x.modal.createEmbeddableContent();
  x.casilla = x.contenido.querySelector('#sonidoNativoCheckbox');
  x.poner = async (si) => { x.casilla.checked = si; x.casilla.dispatchEvent(new window.Event('change', { bubbles: true })); await esperar(); };
  x.tocar = () => { x.teclado.noteOn(60, 100); x.teclado.noteOff(60); };
  return x;
}
beforeEach(() => { localStorage.clear(); document.getElementById('appToast')?.remove(); });
afterEach(() => { delete window.sonidoNativoAPI; });

describe('La opción del programa de sonido aparte', () => {
  it('no existe en la web, ni en el escritorio sin el programa, aunque estuviera guardada', () => {
    localStorage.setItem(CLAVE, 'true');
    for (const api of [false, 'sin programa']) {
      const x = montar({ api });
      assert.equal(x.casilla, null);
      x.tocar();
      assert.ok(x.web.includes('noteOn') && x.web.includes('noteOff'), x.web.join());
      assert.deepEqual([x.ordenes, x.encendidos], [[], 0]);
    }
  });

  it('de fábrica está apagada, y el teclado manda lo de siempre', async () => {
    const x = montar();
    await esperar();
    assert.equal(x.casilla.checked, false);
    x.tocar();
    assert.ok(x.web.includes('noteOn') && x.web.includes('noteOff'), x.web.join());
    assert.deepEqual([x.ordenes, x.encendidos], [[], 0]);
  });

  it('encendida, las teclas van al programa; apagada otra vez, a la web', async () => {
    const x = montar();
    await x.poner(true);
    assert.equal(localStorage.getItem(CLAVE), 'true');
    x.web.length = 0;
    x.tocar();
    assert.ok(x.ordenes.some(o => o.startsWith('nota 60')), x.ordenes.join());
    assert.ok(!x.web.includes('noteOn'));
    await x.poner(false);
    assert.equal(localStorage.getItem(CLAVE), 'false');
    assert.equal(x.apagados, 1);
    x.tocar();
    assert.ok(x.web.includes('noteOn'));
  });

  it('guardada, se enciende sola al arrancar', async () => {
    localStorage.setItem(CLAVE, 'true');
    const x = montar();
    await esperar();
    assert.deepEqual([x.encendidos, x.casilla.checked], [1, true]);
  });

  const caidas = {
    'si el programa se cae': async () => { const x = montar(); await x.poner(true); x.caer('se ha cerrado solo (SIGKILL)'); return x; },
    'si no arranca al abrir la aplicación': async () => {
      localStorage.setItem(CLAVE, 'true');
      return montar({ arranca: async (x) => { x.caer('se ha cerrado solo (SIGKILL)'); return false; } });
    },
    'si ni siquiera contesta el puente': async () => {
      localStorage.setItem(CLAVE, 'true');
      return montar({ arranca: async () => { throw new Error('se ha cerrado solo (SIGKILL)'); } });
    }
  };
  for (const [cuando, caer] of Object.entries(caidas)) {
    it(`${cuando}, se apaga, lo dice con el motivo y el teclado vuelve a la web`, async () => {
      const x = await caer();
      await esperar();
      assert.equal(localStorage.getItem(CLAVE), 'false');
      assert.equal(x.casilla.checked, false);
      assert.match(aviso(), /^El programa de sonido aparte se ha parado.*Motivo: se ha cerrado solo \(SIGKILL\)$/);
      x.web.length = 0;
      x.tocar();
      assert.ok(x.web.includes('noteOn'));
    });
  }

  it('al caerse se entera también el menú de escritorio', async () => {
    const x = montar();
    await x.poner(true);
    let cambios = 0;
    x.contenido.addEventListener('change', () => cambios++);
    x.caer('nada');
    assert.equal(cambios, 1);
  });
});
