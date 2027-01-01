/**
 * Los rótulos de los mandos, como se pidan en Ajustes: qué dice cada uno, que se nota al momento, y que sin ellos un mando se enciende,
 * se ilumina, obedece y se apaga igual.
 */
import { describe, it, beforeEach, afterEach } from 'node:test';
import assert from 'node:assert/strict';
import { JSDOM } from 'jsdom';
import '../mocks/localStorage.mock.js';

const dom = new JSDOM('<!DOCTYPE html><html><body></body></html>');
global.window = dom.window;
dom.window.matchMedia = () => ({ matches: false });
global.document = dom.window.document;
global.CustomEvent = dom.window.CustomEvent;
global.requestAnimationFrame = () => 0;
global.cancelAnimationFrame = () => {};

const { STORAGE_KEYS: K } = await import('../../src/assets/js/utils/constants.js');
const { Knob } = await import('../../src/assets/js/ui/knob.js');
const { Toggle } = await import('../../src/assets/js/ui/toggle.js');
const { Voltmeter } = await import('../../src/assets/js/ui/voltmeter.js');
const { MatrixTooltip } = await import('../../src/assets/js/ui/matrixTooltip.js');
const { hideAllTooltips } = await import('../../src/assets/js/ui/tooltipManager.js');
const { mandoDe } = await import('../../src/assets/js/utils/mandosAlTacto.js');
const { getLevelTooltipInfo } = await import('../../src/assets/js/utils/tooltipUtils.js');

const SUELTOS = [K.TOOLTIP_SHOW_POSITION, K.TOOLTIP_SHOW_VOLTAGE, K.TOOLTIP_SHOW_AUDIO_VALUES, K.TOOLTIP_DRAWINGS, K.TOOLTIP_CABLES];
const poner = (clave, valor) => {
  localStorage.setItem(clave, String(valor));
  document.dispatchEvent(new CustomEvent('synth:settingChanged', { detail: { key: 'tooltips', value: valor } }));
};
const soloCon = (...claves) => SUELTOS.forEach(k => poner(k, claves.includes(k)));
const rotulos = () => [...document.querySelectorAll('.knob-tooltip, .matrix-tooltip')].map(r => [...(r.children.length ? r.children : [r])].map(l => l.textContent).join(' | '));

function perilla(opciones = { tooltipLabel: 'Sine', getTooltipInfo: getLevelTooltipInfo(8) }) {
  const el = document.createElement('div');
  el.innerHTML = '<div class="knob-inner"></div>';
  document.body.appendChild(el);
  return new Knob(el, { initial: 0.5, ...opciones });
}
function pin() {
  const tabla = document.createElement('table');
  tabla.innerHTML = '<tr><td><button class="pin-btn active pin-grey" data-row="0" data-col="0"></button></td></tr>';
  document.body.appendChild(tabla);
  const rotulo = new MatrixTooltip();
  rotulo.attachToMatrix(tabla, { sourceMap: new Map([[0, { kind: 'noiseGen', index: 0 }]]), destMap: new Map(), rowBase: 1, colBase: 1 });
  return [rotulo, tabla.querySelector('button')];
}

describe('los rótulos, como se pidan en Ajustes', () => {
  beforeEach(() => { document.body.innerHTML = ''; localStorage.clear(); });
  afterEach(() => hideAllTooltips());

  it('de fábrica, todo: el nombre con su cifra, y debajo los voltios y la ganancia', () => {
    perilla()._showTooltip();
    assert.deepEqual(rotulos(), ['Sine: 5.0 | 4.00 Vp-p · ×0.50 · -6.0 dB']);
  });

  it('cada suelto quita lo suyo, al momento y con el rótulo a la vista; el nombre va con cualquiera', () => {
    perilla()._showTooltip();
    for (const [clave, dice] of [[SUELTOS[0], 'Sine: 5.0'], [SUELTOS[1], 'Sine | 4.00 Vp-p'], [SUELTOS[2], 'Sine | ×0.50 · -6.0 dB'], [SUELTOS[3], 'Sine']]) {
      soloCon(clave);
      assert.deepEqual(rotulos(), [dice]);
    }
    soloCon();
    assert.deepEqual(rotulos(), []);
    soloCon(...SUELTOS);
    assert.deepEqual(rotulos(), ['Sine: 5.0 | 4.00 Vp-p · ×0.50 · -6.0 dB']);
  });

  it('un mando sin nombre y sin nada que decir no saca un rótulo vacío', () => {
    soloCon(SUELTOS[1]);
    const k = perilla({});
    k._showTooltip();
    assert.deepEqual(rotulos(), []);
    assert.equal(k.encendida, true);
  });

  it('sin rótulos, el primer toque enciende la perilla igual, y se ilumina, gira y se apaga', () => {
    poner(K.TOOLTIPS, false);
    const k = perilla();
    const mando = mandoDe(k.rootEl);
    assert.equal(mando.encendido(), false);
    mando.encender();
    assert.equal(mando.encendido(), true);
    assert.ok(k.rootEl.classList.contains('is-tooltip-active'));
    k.setValue(0.7);
    k._updateTooltip();
    assert.deepEqual(rotulos(), []);
    const otra = perilla();
    mandoDe(otra.rootEl).encender();
    assert.deepEqual([mando.encendido(), k.rootEl.classList.contains('is-tooltip-active')], [false, false], 'encender otra la apaga');
    poner(K.TOOLTIPS, true);
    assert.deepEqual(rotulos(), ['Sine: 5.0 | 4.00 Vp-p · ×0.50 · -6.0 dB'], 'vuelve en la que está encendida, y solo en ella');
  });

  it('el general no toca lo que tenían los sueltos', () => {
    soloCon(SUELTOS[0]);
    poner(K.TOOLTIPS, false);
    poner(K.TOOLTIPS, true);
    perilla()._showTooltip();
    assert.deepEqual(rotulos(), ['Sine: 5.0']);
  });

  it('un conmutador: su nombre y su posición; lo que lee un lector de pantalla no cambia', () => {
    const el = new Toggle({ name: 'Range', labelA: 'HI', labelB: 'LO' }).createElement();
    document.body.appendChild(el);
    const entrar = new window.Event('pointerenter');
    el.dispatchEvent(entrar);
    assert.deepEqual(rotulos(), ['Range: HI']);
    poner(SUELTOS[0], false);
    assert.deepEqual(rotulos(), ['Range']);
    poner(K.TOOLTIPS, false);
    assert.deepEqual(rotulos(), []);
    assert.equal(el.getAttribute('aria-label'), 'Range: HI');
  });

  it('el voltímetro: la aguja es su posición', () => {
    const v = new Voltmeter({ id: 'v', channelIndex: 0 });
    document.body.appendChild(v.createElement());
    v._showTooltip();
    assert.match(rotulos()[0], /^Voltmeter 1 \(Signal\): 0\.0 \/ 10 \| 0\.0 Vp-p$/);
    poner(SUELTOS[0], false);
    assert.deepEqual(rotulos(), ['Voltmeter 1 | 0.0 Vp-p']);
    poner(K.TOOLTIPS, false);
    v._updateTooltip();
    assert.deepEqual(rotulos(), []);
  });

  it('un pin: la ruta es su nombre; y sin rótulos, el segundo toque lo sigue poniendo', () => {
    const [rotulo, btn] = pin();
    assert.equal(rotulo._elegirPin(btn), true, 'el primero lo enseña');
    assert.match(rotulos()[0], / \| .*Ω · ×/);
    poner(SUELTOS[2], false);
    assert.match(rotulos()[0], /Ω$/);
    poner(SUELTOS[1], false);
    assert.doesNotMatch(rotulos()[0], /Ω|×|\|/);
    poner(K.TOOLTIPS, false);
    assert.deepEqual(rotulos(), []);
    assert.equal(rotulo._elegirPin(btn), false, 'el segundo lo pone');
    rotulo.hide();
    assert.equal(btn.classList.contains('is-tooltip-target'), false);
    assert.equal(rotulo._elegirPin(btn), true);
    assert.ok(btn.classList.contains('is-tooltip-target'));
    assert.deepEqual(rotulos(), []);
  });
});
