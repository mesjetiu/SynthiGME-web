/** El oído de las últimas órdenes: en reposo no mira; lo que avisa se mira una vez, y se sabe de quién es. Y lo de un tutorial, en una sesión, como de la mano. */
import { describe, it, beforeEach, afterEach, mock } from 'node:test';
import assert from 'node:assert/strict';
import { JSDOM } from 'jsdom';

const dom = new JSDOM('<!DOCTYPE html><html><body></body></html>', { pretendToBeVisual: true });
for (const k of ['document', 'CustomEvent', 'Event', 'HTMLElement', 'MutationObserver', 'getComputedStyle']) global[k] = dom.window[k];
global.window = dom.window;
global.requestAnimationFrame = (fn) => setTimeout(fn, 0);
global.cancelAnimationFrame = (id) => clearTimeout(id);
global.localStorage = { getItem: () => null, setItem() {}, removeItem() {} };

const { SGME_Oscillator } = await import('../../src/assets/js/ui/sgmeOscillator.js');
const { PARAMETROS } = await import('../../src/assets/js/sala/mandos.js');
const { Pulsados } = await import('../../src/assets/js/core/pulsados.js');
const { desde, TUTORIAL } = await import('../../src/assets/js/core/origen.js');
const { Oido } = await import('../../src/assets/js/estado/oido.js');
const { Grabadora } = await import('../../src/assets/js/sesion/grabadora.js');
const { Metas } = await import('../../src/assets/js/tutoriales/metas.js');
const { alLlegar } = await import('../../src/assets/js/core/origen.js');
const { ORIGENES } = await import('../../src/assets/js/core/origen.js');

describe('Oido', () => {
  let app, mando;
  beforeEach(() => {
    mock.timers.enable({ apis: ['setTimeout', 'setInterval', 'Date'] });
    const ui = new SGME_Oscillator({ id: 'panel3-osc-1', knobOptions: PARAMETROS.map(() => ({ min: 0, max: 1, initial: 0 })) });
    document.body.appendChild(ui.createElement());
    app = { engine: null, _oscillatorUIs: { [ui.id]: ui }, _serializeCurrentState: () => ({ modules: {} }) };
    mando = ui.knobs[0];
  });
  afterEach(() => mock.timers.reset());

  it('en reposo no mira; girando, como mucho cinco veces por segundo', () => {
    const oido = new Oido(app, { pulsados: new Pulsados() });
    let veces = 0;
    const leer = oido.leer.bind(oido);
    oido.leer = () => { veces++; return leer(); };
    mock.timers.tick(10000);
    assert.equal(veces, 0);
    for (let i = 1; i <= 100; i++) { mando.setValue(i / 100); mock.timers.tick(10); }
    mock.timers.tick(300);
    assert.ok(veces > 0 && veces <= 6, `${veces}`);
    const [orden, ...mas] = oido.ordenes.lista;
    assert.equal(mas.length, 0);
    assert.deepEqual([orden.modulo, orden.origen, orden.valor], ['osc/1', 'mano', '10.0']);
  });
  it('de dónde viene cada cosa', () => {
    const oido = new Oido(app, { pulsados: new Pulsados() });
    desde('midi', () => mando.setValue(0.3, { avisar: false }));
    mock.timers.tick(300);
    desde(TUTORIAL, () => mando.setValue(0.6, { avisar: false }));
    mock.timers.tick(300);
    assert.deepEqual(oido.ordenes.lista.map(o => o.origen), ['tutorial', 'midi']);
  });
  it('«Hazlo por mí» viene de un tutorial', () => {
    const metas = new Metas(app, {});
    const vistos = [];
    const baja = alLlegar(o => vistos.push(o));
    metas.bajar({ clave: 'gate/1', valor: true });
    metas.subir({ clave: 'gate/1' });
    baja();
    metas.quitar();
    assert.deepEqual(vistos, ['tutorial', 'tutorial']);
  });
  it('una sesión guarda lo de un tutorial como de la mano, que las versiones de antes la abran', () => {
    const g = new Grabadora(app, { pulsados: new Pulsados(), reloj: () => 0 });
    g.empezar();
    desde(TUTORIAL, () => mando.setValue(0.6, { avisar: false }));
    const { eventos } = g.parar();
    assert.equal(eventos.length, 1);
    assert.equal(eventos[0].length, 3);
    assert.ok(!ORIGENES.has(TUTORIAL));
  });
});
