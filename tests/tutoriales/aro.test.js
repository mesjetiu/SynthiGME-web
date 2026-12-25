/** Las ondas del aro: cuánto se extienden, y que solo se muevan con transform y opacity. */
import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import '../mocks/localStorage.mock.js';

const { Aro, alcanceDe, esRedondo, sobresale } = await import('../../src/assets/js/tutoriales/aro.js');
const css = readFileSync(new URL('../../src/assets/css/main.css', import.meta.url), 'utf8');

describe('Tutoriales: las ondas del aro', () => {
  it('salen bastante del mando, también en un móvil, y sin llenar una pantalla grande', () => {
    assert.equal(alcanceDe(764, 324), 44);
    assert.equal(alcanceDe(1440, 810), 81);
    assert.equal(alcanceDe(3840, 2160), 96);
  });

  it('un mando, en un círculo; un deslizador, un aparato o un panel cuadrado, en un marco', () => {
    assert.deepEqual([esRedondo(40, 42, false), esRedondo(20, 90, false), esRedondo(780, 780, true)], [true, false, false]);
  });

  it('lo del panel 7 que sobresale cuenta: también los botones, las palancas y el reloj del secuenciador', () => {
    for (const clave of ['salida/3/level', 'joystick/left/y', 'joystick/right/rangeX', 'secuenciador/clockRate', 'secuenciador/palanca/abKey1', 'boton/runForward']) assert.ok(sobresale(clave) > 0, clave);
    assert.ok(sobresale('boton/stop') > sobresale('secuenciador/palanca/b'), 'un botón, más que una palanca');
    for (const clave of ['osc/1/frequency', 'lp/1/level', 'secuenciador/voltageA', undefined]) assert.equal(sobresale(clave), 0, String(clave));
  });

  it('las animaciones de la luz son solo de transform y opacity: van fluidas en un móvil', () => {
    for (const nombre of ['tutorial-onda', 'tutorial-logro', 'tutorial-corre']) {
      const [, resto] = css.split(`@keyframes ${nombre} {`);
      assert.ok(resto, nombre);
      const cuerpo = resto.slice(0, resto.search(/\n}/));
      const propiedades = new Set([...cuerpo.matchAll(/([a-z-]+):/g)].map(m => m[1]));
      for (const p of propiedades) assert.ok(['transform', 'opacity'].includes(p), `${nombre}: ${p}`);
    }
  });

  it('a quien pide menos movimiento, sin animación', () => {
    const bloque = css.slice(css.lastIndexOf('@media (prefers-reduced-motion: reduce)'));
    assert.match(bloque, /tutorial-luz__onda[\s\S]*animation: none !important/);
  });
});

describe('Tutoriales: el aro sigue al mando', () => {
  it('aunque el lienzo no avise de que la vista se ha movido, y al pararse vuelve a medir el mando', () => {
    const antes = { window: globalThis.window, raf: globalThis.requestAnimationFrame, caf: globalThis.cancelAnimationFrame };
    let turno = null;
    globalThis.requestAnimationFrame = (f) => { turno = f; return 1; };
    globalThis.cancelAnimationFrame = () => {};
    globalThis.window = { innerWidth: 1200, innerHeight: 750, __synthViewTransform: { scale: 1, offsetX: 0, offsetY: 0 } };
    try {
      let veces = 0;
      const aro = Object.create(Aro.prototype, { _aSuAire: { value: false } });
      Object.assign(aro, { _que: { panel: 'panel-3' }, _vista: null, _zona: {}, colocar() { veces++; this._zona ??= {}; } });
      const fotograma = (t) => { const f = turno; turno = null; f(t); };
      aro.seguir();
      fotograma(16);
      fotograma(1000);
      assert.equal(veces, 2, 'al señalar, y al pararse');
      fotograma(1016);
      assert.equal(veces, 2, 'quieto, no hace nada');
      window.__synthViewTransform = { scale: 1, offsetX: -15, offsetY: -4 };
      fotograma(1032);
      assert.equal(veces, 3, 'la vista se ha movido');
      const zona = aro._zona;
      fotograma(1048);
      fotograma(1400);
      assert.equal(veces, 4);
      assert.notEqual(aro._zona, zona, 'medido otra vez');
      aro._que = null;
      fotograma(1416);
      assert.equal(turno, null, 'sin nada que señalar, se para');
    } finally {
      globalThis.window = antes.window;
      globalThis.requestAnimationFrame = antes.raf;
      globalThis.cancelAnimationFrame = antes.caf;
    }
  });
});
