/** La tarjeta: la lista de pasos (hechos, el de ahora y los que quedan), releer uno hecho y plegarla. */
import { describe, it, beforeEach, afterEach } from 'node:test';
import assert from 'node:assert/strict';
import { JSDOM } from 'jsdom';

const { Tarjeta } = await import('../../src/assets/js/tutoriales/tarjeta.js');
const { default: es } = await import('../../src/assets/js/tutoriales/textos/es.js');

const de = (el, q) => [...el.querySelectorAll(q)];
const textos = (el, q) => de(el, `${q} .tutorial-tarjeta__que`).map(e => e.textContent);
const HECHOS = '.tutorial-tarjeta__releer';
const QUEDAN = '.tutorial-tarjeta__luego';

const paso3 = (mas = {}) => ({
  ante: 'Tutorial', nombre: 'Uno', paso: 'Paso 3 de 5', n: 3, quedan: 'Quedan 2', titulo: 'Tres',
  avance: { hechos: 2, de: 5, ahora: 2 },
  antes: [{ id: 'a', titulo: 'Uno', texto: 'aprendido a' }, { id: 'b', titulo: 'Dos', texto: 'aprendido b' }],
  despues: [{ titulo: 'Cuatro' }, { titulo: 'Cinco' }],
  parrafos: [{ texto: 'Haz esto' }], botones: [{ texto: 'Siguiente', hacer() {}, principal: true }], ...mas
});

describe('Tutoriales: la tarjeta', () => {
  let tarjeta;
  let corta;
  let antes;
  const montar = (matches) => {
    const { window } = new JSDOM('<body></body>');
    corta = { matches, oyentes: new Set(), addEventListener(_, f) { this.oyentes.add(f); }, removeEventListener(_, f) { this.oyentes.delete(f); } };
    window.matchMedia = () => corta;
    globalThis.window = window;
    globalThis.document = window.document;
    tarjeta = new Tarjeta(es.ui);
    return tarjeta.el;
  };
  beforeEach(() => { antes = [globalThis.window, globalThis.document]; });
  afterEach(() => { [globalThis.window, globalThis.document] = antes; });

  it('enseña los pasos hechos, el de ahora y los que quedan, con su número', () => {
    const el = montar(false);
    tarjeta.pintar(paso3());
    assert.ok(el.classList.contains('ve-pasos'));
    assert.deepEqual(textos(el, HECHOS), ['Uno', 'Dos']);
    assert.deepEqual(textos(el, QUEDAN), ['Cuatro', 'Cinco']);
    assert.deepEqual(de(el, `${QUEDAN} .tutorial-tarjeta__numero`).map(e => e.textContent), ['4', '5']);
    assert.equal(el.querySelector('h2').textContent, 'Tres');
    assert.equal(el.querySelector('.tutorial-tarjeta__quedan').textContent, 'Quedan 2');
    const tramos = de(el, '.tutorial-tarjeta__tramo').map(e => (e.classList.contains('esta-hecho') ? 'h' : e.classList.contains('es-ahora') ? 'a' : '-'));
    assert.equal(tramos.join(''), 'hha--');
  });

  it('una página de fuera se abre en otra pestaña', () => {
    const el = montar(false);
    tarjeta.pintar(paso3({ parrafos: [{ texto: 'Más:', enlaces: [{ texto: 'La web', url: 'https://example.org/' }] }] }));
    const [a] = de(el, 'a');
    assert.deepEqual([a.textContent, a.href, a.target, a.rel], ['La web', 'https://example.org/', '_blank', 'noopener noreferrer']);
  });

  it('un paso hecho se relee al pulsarlo, uno cada vez, y no se cierra al repintar', () => {
    const el = montar(false);
    tarjeta.pintar(paso3());
    const abiertos = () => de(el, '.tutorial-tarjeta__aprendido').filter(p => !p.hidden).map(p => p.textContent);
    assert.deepEqual(abiertos(), []);
    de(el, HECHOS)[0].click();
    assert.deepEqual(abiertos(), ['aprendido a']);
    de(el, HECHOS)[1].click();
    assert.deepEqual(abiertos(), ['aprendido b']);
    tarjeta.pintar(paso3({ hecho: true }));
    assert.deepEqual(abiertos(), ['aprendido b']);
    de(el, HECHOS)[1].click();
    assert.deepEqual(abiertos(), []);
  });

  it('un paso que se ha estropeado no lleva la marca de hecho', () => {
    const el = montar(false);
    const que = paso3();
    que.antes[1].roto = true;
    tarjeta.pintar(que);
    assert.deepEqual(de(el, `${HECHOS} .tutorial-tarjeta__numero`).map(e => e.textContent), ['✓', '!']);
  });

  it('con poco alto la lista está plegada, se abre, y al cambiar de paso se vuelve a plegar', () => {
    const el = montar(true);
    tarjeta.pintar(paso3());
    const boton = el.querySelector('.tutorial-tarjeta__paso');
    assert.equal(boton.getAttribute('aria-expanded'), 'false');
    boton.click();
    assert.ok(el.classList.contains('ve-pasos'));
    assert.equal(boton.getAttribute('aria-expanded'), 'true');
    tarjeta.pintar(paso3({ paso: 'Paso 4 de 5', titulo: 'Cuatro' }));
    assert.ok(!el.classList.contains('ve-pasos'));
  });

  it('con un botón apretado no se repinta hasta soltarlo: el clic llega a donde se apretó', async () => {
    const el = montar(false);
    tarjeta.pintar(paso3());
    const boton = el.querySelector('.tutorial-tarjeta__boton--principal');
    const mandar = (tipo) => boton.dispatchEvent(new window.Event(tipo, { bubbles: true }));
    mandar('pointerdown');
    // Al pasar del dedo al ratón el texto cambia con el mismo pointerdown (index.js)
    tarjeta.pintar(paso3({ parrafos: [{ texto: 'Con el ratón' }] }));
    assert.ok(boton.isConnected);
    mandar('pointerup');
    assert.ok(boton.isConnected);
    await new Promise(r => setTimeout(r, 5));
    assert.equal(el.querySelector('.tutorial-tarjeta__texto').textContent, 'Con el ratón');
  });

  it('al quitarla no deja nada escuchando', () => {
    montar(false);
    assert.equal(corta.oyentes.size, 1);
    tarjeta.quitar();
    assert.equal(corta.oyentes.size, 0);
    assert.equal(document.querySelector('.tutorial-tarjeta'), null);
  });
});
