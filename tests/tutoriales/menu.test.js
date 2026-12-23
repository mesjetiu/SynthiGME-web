/** El menú: los cursos, el estado de cada tutorial y los botones. */
import { describe, it, beforeEach, afterEach } from 'node:test';
import assert from 'node:assert/strict';
import { JSDOM } from 'jsdom';

const { Menu } = await import('../../src/assets/js/tutoriales/menu.js');
const { default: es } = await import('../../src/assets/js/tutoriales/textos/es.js');

describe('Tutoriales: el menú', () => {
  let antes, dom, pulsado;
  const uno = (id, mas) => ({ id, titulo: id, dato: '3 minutos', estado: 'nuevo', avance: 0, hacer: () => pulsado.push(id), ...mas });
  const cursos = () => [
    { titulo: 'Conocer', cuantos: '1 de 2', completo: false, tutoriales: [uno('a', { estado: 'hecho', dato: 'Hecho' }), uno('b', { estado: 'medias', avance: 0.4 })] },
    { titulo: 'Ondas', cuantos: '1 de 1', completo: true, tutoriales: [uno('c', { estado: 'hecho' })] }
  ];
  const abrir = (mas = {}) => new Menu(es.ui, { cursos: cursos(), cerrar: () => pulsado.push('cerrar'), ...mas });
  beforeEach(() => {
    antes = globalThis.document;
    dom = new JSDOM('<body></body>');
    globalThis.document = dom.window.document;
    pulsado = [];
  });
  afterEach(() => { globalThis.document = antes; });

  it('cada curso con lo que lleva hecho, y cada tutorial con su estado', () => {
    const { el } = abrir();
    assert.deepEqual([...el.querySelectorAll('h3')].map(h => h.textContent), ['Conocer1 de 2', 'Ondas1 de 1']);
    assert.equal(el.querySelectorAll('.tutorial-tarjeta__cuantos.esta-hecho').length, 1);
    const b = (id) => el.querySelector(`[data-tutorial="${id}"]`);
    assert.ok(b('a').classList.contains('esta-hecho') && b('b').classList.contains('esta-medias'));
    assert.equal(b('a').querySelector('.tutorial-tarjeta__senal').textContent, '✓');
    assert.equal(b('b').querySelector('.tutorial-tarjeta__senal').style.getPropertyValue('--avance'), '40%');
    assert.match(b('a').textContent, /Hecho/, 'también con palabras, no solo con el color');
  });

  it('los botones avisan, y olvidar solo sale si hay algo que olvidar', () => {
    const { el } = abrir();
    el.querySelector('[data-tutorial="b"]').click();
    el.querySelector('.tutorial-tarjeta__boton--salir').click();
    assert.deepEqual(pulsado, ['b', 'cerrar']);
    assert.equal(el.querySelector('.tutorial-tarjeta__boton--borrar'), null);
    abrir({ borrar: () => pulsado.push('borrar') }).el.querySelector('.tutorial-tarjeta__boton--borrar').click();
    assert.equal(pulsado.at(-1), 'borrar');
  });

  it('lo que hay que saber antes va lo primero, y sin nada que decir no sale', () => {
    assert.equal(abrir().el.querySelector('.tutorial-tarjeta__texto--aviso'), null);
    const { el } = abrir({ aviso: 'Only in Spanish' });
    assert.equal(el.querySelector('.tutorial-tarjeta__medio').firstChild.textContent, 'Only in Spanish');
  });

  it('Escape lo cierra, y quitado ya no escucha', () => {
    const menu = abrir();
    const escape = () => document.dispatchEvent(new dom.window.KeyboardEvent('keydown', { key: 'Escape' }));
    escape();
    menu.quitar();
    escape();
    assert.deepEqual([pulsado, document.querySelector('.es-menu')], [['cerrar'], null]);
  });
});
