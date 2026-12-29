/**
 * La opción de los bloques de sonido cortos (Ajustes → Audio): solo donde la aplicación de escritorio dice que se
 * puede, apagada de fábrica, y si no se guarda lo dice y vuelve a su sitio.
 */
import { describe, it, beforeEach, afterEach } from 'node:test';
import assert from 'node:assert/strict';
import { JSDOM } from 'jsdom';
import '../mocks/localStorage.mock.js';

const dom = new JSDOM('<!DOCTYPE html><html><body></body></html>');
for (const k of ['document', 'HTMLElement', 'CustomEvent', 'Event', 'SVGElement']) globalThis[k] = dom.window[k];
globalThis.window = dom.window;
globalThis.requestAnimationFrame = (cb) => setTimeout(cb, 0);

const { AudioSettingsModal } = await import('../../src/assets/js/ui/audioSettingsModal.js');
const { setLocale } = await import('../../src/assets/js/i18n/index.js');
await setLocale('es');

const aviso = () => document.getElementById('appToast')?.textContent ?? '';

function montar(api) {
  const x = { pedidos: [], cambios: 0, motivo: '' };
  if (api) window.bloquesCortosAPI = { activo: false, ...api, poner: (si) => { x.pedidos.push(si); return x.motivo; } };
  x.contenido = new AudioSettingsModal({}).createEmbeddableContent();
  x.contenido.addEventListener('change', () => x.cambios++);
  x.casilla = x.contenido.querySelector('#bloquesCortosCheckbox');
  x.poner = (si) => { x.casilla.checked = si; x.casilla.dispatchEvent(new window.Event('change', { bubbles: true })); };
  return x;
}
beforeEach(() => { localStorage.clear(); document.getElementById('appToast')?.remove(); });
afterEach(() => { delete window.bloquesCortosAPI; });

describe('La opción de los bloques de sonido cortos', () => {
  it('no existe en la web, ni en el escritorio que no es Linux', () => {
    assert.equal(montar().casilla, null);
    assert.equal(montar({ posible: false }).casilla, null);
  });

  it('de fábrica está apagada, y dice lo que da, lo que cuesta y cuándo vale', () => {
    const { casilla, pedidos } = montar({ posible: true });
    assert.deepEqual([casilla.checked, pedidos], [false, []]);
    const dicho = casilla.closest('.settings-row').textContent;
    for (const algo of [/suenan antes/, /algún corte/, /al volver a abrir/]) assert.match(dicho, algo);
    assert.doesNotMatch(dicho, /\d/, 'sin cifras: no están medidas en general');
  });

  it('se ve como está guardada, y cada cambio va a la aplicación', () => {
    const x = montar({ posible: true, activo: true });
    assert.equal(x.casilla.checked, true);
    x.poner(false);
    x.poner(true);
    assert.deepEqual(x.pedidos, [false, true]);
    assert.equal(aviso(), '');
  });

  it('si no se guarda, lo dice, vuelve a su sitio y se entera el menú de escritorio', () => {
    const x = montar({ posible: true });
    x.motivo = 'EACCES';
    x.poner(true);
    assert.equal(x.casilla.checked, false);
    assert.match(aviso(), /^No se ha podido guardar.*Motivo: EACCES$/);
    assert.deepEqual([x.pedidos, x.cambios], [[true], 2]);
    x.motivo = '';
    x.poner(true);
    assert.deepEqual([x.casilla.checked, x.pedidos], [true, [true, true]]);
  });
});
