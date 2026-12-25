/**
 * La luz que le llega a cada panel cuando se ve en HTML (ui/velosPaneles.js): un velo con agujeros donde algo luce solo.
 */
import { beforeEach, describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { JSDOM } from 'jsdom';

const dom = new JSDOM('<!DOCTYPE html><body></body>', { url: 'https://ejemplo.test/' });
for (const k of ['document', 'CustomEvent', 'localStorage', 'MutationObserver']) globalThis[k] = dom.window[k];
globalThis.window = dom.window;
const { setEncendido, setPanelLights, setSalaAOscuras } = await import('../../src/assets/js/utils/corriente.js');
const { aplicarVelos, iniciarVelos } = await import('../../src/assets/js/ui/velosPaneles.js');

const medir = (el, x, y, w, h) => { el.getBoundingClientRect = () => ({ left: x, top: y, right: x + w, bottom: y + h, width: w, height: h }); };
const velo = (id) => document.querySelector(`#${id} > .panel-velo`);

beforeEach(() => {
  setSalaAOscuras(false);
  setPanelLights(true);
  setEncendido(true, { alMomento: true });
  document.body.innerHTML = '<div class="panel" id="panel-4"><div class="voltmeter__window"></div></div><div class="panel" id="panel-5"></div><div class="panel" id="panel-d"></div>';
  const p = document.getElementById('panel-4');
  Object.defineProperty(p, 'offsetWidth', { value: 760 });
  medir(p, 100, 50, 380, 380);
  medir(p.querySelector('.voltmeter__window'), 120, 70, 40, 20);
  iniciarVelos();
});

describe('Los velos de los paneles', () => {
  it('con toda la luz no se pinta ninguno', () => {
    assert.ok(['panel-4', 'panel-5', 'panel-d'].every(id => velo(id).hidden));
  });

  it('apagado con la sala iluminada: el armario y la regleta, no el pupitre', () => {
    setEncendido(false, { alMomento: true });
    aplicarVelos();
    assert.deepEqual(['panel-4', 'panel-5', 'panel-d'].map(id => velo(id).hidden), [false, true, false]);
    assert.equal(velo('panel-4').style.clipPath, '', 'sin corriente, los voltímetros tampoco lucen');
  });

  it('encendido y a oscuras, el voltímetro sigue con su luz: un agujero en su sitio, a la escala del panel', () => {
    setSalaAOscuras(true);
    aplicarVelos();
    assert.ok(velo('panel-4').dataset.recorte.includes('M40 40h80v40h-80Z'), velo('panel-4').dataset.recorte);
    assert.equal(velo('panel-5').dataset.recorte ?? '', '');
    assert.ok(Number(velo('panel-5').style.opacity) > Number(velo('panel-4').style.opacity), 'al pupitre le llega menos');
  });

  it('la hoja de estilos no le quita su sitio al velo: lo tapaba todo menos los paneles del 1 al 6', () => {
    const css = readFileSync(new URL('../../src/assets/css/main.css', import.meta.url), 'utf8');
    const reglas = [...css.matchAll(/(#panel-[1-6][^{}]*>\s*\*?:not\([^{}]*)\{[^}]*position:\s*relative/g)].map(m => m[1]);
    assert.ok(reglas.length > 0, 'ya no hay reglas de esas: sobra este test');
    for (const r of reglas) for (const s of r.split(',')) assert.match(s, /:not\(\.panel-velo\)/, s.trim());
  });
});
