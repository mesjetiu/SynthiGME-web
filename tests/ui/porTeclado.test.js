/** Los mandos con el teclado: qué tecla hace qué, y de quién son las flechas. */
import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { conTeclas, comoBoton, valorTrasTecla } from '../../src/assets/js/ui/porTeclado.js';

const elemento = () => {
  const oyentes = {};
  return {
    deTeclado: true,
    attrs: {},
    matches() { return this.deTeclado; },
    setAttribute(k, v) { this.attrs[k] = v; },
    addEventListener: (tipo, f) => { oyentes[tipo] = f; },
    lanza(tipo, key, extra = {}) {
      const ev = { key, parado: false, preventDefault() {}, stopPropagation() { this.parado = true; }, ...extra };
      oyentes[tipo](ev);
      return ev.parado;
    }
  };
};

describe('Mandos con el teclado', () => {
  it('flechas, mayúsculas, páginas, topes y posiciones', () => {
    const m = { value: 5, min: 0, max: 10 };
    const tras = (key, extra) => valorTrasTecla({ key, ...extra }, m);
    assert.deepEqual([tras('ArrowUp'), tras('ArrowLeft'), tras('PageUp'), tras('Home'), tras('End')], [5.1, 4.9, 6, 0, 10]);
    assert.equal(tras('ArrowUp', { shiftKey: true }), 5.01);
    assert.equal(tras('m'), null);
    assert.equal(valorTrasTecla({ key: 'ArrowUp' }, { value: 9.99, min: 0, max: 10 }), 10);
    assert.equal(valorTrasTecla({ key: 'ArrowRight' }, { value: 1, min: 0, max: 4, steps: 5 }), 2);
  });

  it('mantener una flecha es un solo gesto, que acaba al soltarla', () => {
    const el = elemento();
    let pasos = 0, gestos = 0;
    conTeclas(el, (ev) => ev.key === 'ArrowUp' && !!++pasos, () => gestos++);
    el.lanza('focus');
    for (let i = 0; i < 5; i++) assert.equal(el.lanza('keydown', 'ArrowUp'), true, 'la vista no se entera');
    assert.equal(el.lanza('keydown', 'm'), false, 'los atajos siguen');
    assert.equal(el.lanza('keydown', 'ArrowUp', { ctrlKey: true }), false);
    el.lanza('keyup', 'ArrowUp');
    el.lanza('blur');
    assert.deepEqual([pasos, gestos], [5, 1]);
  });

  it('tras un clic, las flechas son de la vista', () => {
    const el = elemento();
    el.deTeclado = false;
    conTeclas(el, () => assert.fail('no es suya'));
    el.lanza('focus');
    assert.equal(el.lanza('keydown', 'ArrowUp'), false);
  });

  it('Enter y espacio pulsan una vez aunque se mantengan', () => {
    const el = elemento();
    let veces = 0;
    comoBoton(el, () => veces++);
    el.lanza('focus');
    el.lanza('keydown', ' ');
    el.lanza('keydown', ' ', { repeat: true });
    el.lanza('keydown', 'Enter');
    assert.deepEqual([veces, el.attrs.role, el.tabIndex], [2, 'button', 0]);
  });
});
