/**
 * Lo que se toca del panel D (ui/panelD.js) y la llave que brilla mientras el Synthi está apagado (ui/llave.js).
 */
import { beforeEach, describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { JSDOM } from 'jsdom';

const dom = new JSDOM('<!DOCTYPE html><body></body>', { url: 'https://ejemplo.test/' });
for (const k of ['document', 'CustomEvent', 'localStorage', 'MutationObserver', 'HTMLElement', 'getComputedStyle']) globalThis[k] = dom.window[k];
globalThis.window = dom.window;
globalThis.ResizeObserver = dom.window.ResizeObserver = class { observe() {} disconnect() {} unobserve() {} };
globalThis.requestAnimationFrame = dom.window.requestAnimationFrame = () => 0;
globalThis.cancelAnimationFrame = dom.window.cancelAnimationFrame = () => {};
dom.window.matchMedia = () => ({ matches: true, addEventListener() {}, removeEventListener() {} });
const { loadLocale } = await import('../../src/assets/js/i18n/index.js');
const { getPanelLights, isEncendido, setEncendido, setPanelLights } = await import('../../src/assets/js/utils/corriente.js');
const { montarPanelD } = await import('../../src/assets/js/ui/panelD.js');
const { iniciarLlave } = await import('../../src/assets/js/ui/llave.js');
const { reiniciarRegleta } = await import('../../src/assets/js/ui/reiniciarRegleta.js');
const { PIEZAS_REGLETA } = await import('../../src/assets/js/utils/regletaMedidas.js');

const $ = (s) => document.querySelector(s);
document.addEventListener('synth:alternarEncendido', (e) => setEncendido(e.detail?.encendido ?? !isEncendido(), { alMomento: true }));

beforeEach(async () => {
  await loadLocale('es');
  setEncendido(false, { alMomento: true });
  setPanelLights(true);
  document.body.innerHTML = '<div class="panel" id="panel-d"></div>';
  montarPanelD($('#panel-d'));
});

describe('El panel D', () => {
  it('la llave, la palanca y la caja, donde las dibuja la placa', () => {
    for (const [cual, clase] of [['llave', '.regleta-llave'], ['palanca', '.regleta-palanca'], ['caja', '.regleta-caja']]) {
      const { style } = $(clase);
      const { x, y, ancho, alto } = PIEZAS_REGLETA[cual];
      assert.deepEqual([style.left, style.top, style.width, style.height], [x, y, ancho, alto].map(v => `${v}px`), cual);
      assert.ok($(clase).getAttribute('aria-label'), `${cual} se dice con palabras`);
    }
  });

  it('la llave enciende y apaga, y se ve girada', () => {
    $('.regleta-llave').click();
    assert.equal(isEncendido(), true);
    assert.ok($('.regleta-llave').classList.contains('esta-girada'));
    $('.regleta-llave').click();
    assert.equal(isEncendido(), false);
    assert.equal($('.regleta-llave').getAttribute('aria-pressed'), 'false');
  });

  it('la palanca sube y baja la luz de los paneles, y «Reiniciar panel» la sube sin tocar la llave', async () => {
    $('.regleta-palanca').click();
    assert.equal(getPanelLights(), false);
    assert.ok($('.regleta-palanca').classList.contains('esta-bajada'));
    assert.equal(await reiniciarRegleta('panel-d', {}), true);
    assert.equal(getPanelLights(), true);
    assert.equal(isEncendido(), false);
  });
});

describe('La llave, desde lejos', () => {
  it('apagado, la línea lo dice y tocarla lo enciende; encendido, se va, y al apagarlo vuelve', () => {
    const llave = iniciarLlave();
    assert.equal($('.llave-linea').textContent, 'Gira la llave para encenderlo');
    assert.ok($('.llave-boton') && $('.llave-luz'));
    $('.llave-linea').click();
    assert.equal(isEncendido(), true);
    assert.equal($('.llave-linea'), null);
    assert.ok($('.llave-boton').classList.contains('esta-girando'), 'se ve girar');
    setEncendido(false, { alMomento: true });
    assert.ok($('.llave-linea'));
    assert.equal(document.querySelectorAll('.llave-boton').length, 1);
    llave.quitar();
  });

  it('con la llave a la vista, el sitio donde se toca no baja de lo que mide un dedo, y la línea no se sale', () => {
    const llave = iniciarLlave();
    Object.defineProperties(llave.linea, { offsetWidth: { value: 240, configurable: true }, offsetHeight: { value: 40, configurable: true } });
    const donde = (el) => el.style.transform.match(/translate\(([-\d.]+)px, ?([-\d.]+)px\)/).slice(1).map(Number);
    const [ancho, alto] = [window.innerWidth, window.innerHeight];
    llave.colocar({ x: ancho - 12, y: 300, w: 6, h: 6 });
    assert.equal(llave.boton.hidden, false);
    assert.deepEqual([llave.boton.style.width, llave.boton.style.height], ['44px', '44px']);
    assert.ok(donde(llave.linea)[0] + 240 <= ancho && donde(llave.linea)[1] > 303);
    llave.colocar({ x: 400, y: alto - 20, w: 6, h: 6 });
    assert.ok(donde(llave.linea)[1] + 40 < alto - 20, 'sin sitio debajo, encima');
    llave.colocar(null);
    assert.equal(llave.boton.hidden, true);
    assert.ok(donde(llave.linea)[1] + 40 < alto, 'sin la llave a la vista, abajo');
    llave.quitar();
  });
});
