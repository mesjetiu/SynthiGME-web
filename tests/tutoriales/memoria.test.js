/** Lo que un tutorial deja escrito, y la puerta provisional (?tutorial). */
import { describe, it, beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import '../mocks/localStorage.mock.js';

globalThis.window ??= { addEventListener() {}, removeEventListener() {} };
const { leerCopia, guardarCopia, borrarCopia, progresoDe, guardarProgreso, borrarProgreso } = await import('../../src/assets/js/tutoriales/memoria.js');
const { tutorialesALaVista, alAbrir, abrirElPedido } = await import('../../src/assets/js/tutoriales/entrada.js');
const { STORAGE_KEYS } = await import('../../src/assets/js/utils/constants.js');

describe('Tutoriales: la memoria', () => {
  beforeEach(() => localStorage.clear());

  it('la copia va y vuelve, y no toca el autoguardado', () => {
    localStorage.setItem(STORAGE_KEYS.LAST_STATE, 'lo suyo');
    assert.equal(leerCopia(), null);
    const copia = { tutorial: 'primer-sonido', estado: { modules: { a: 1 } }, sucio: true, fecha: 5 };
    assert.equal(guardarCopia(copia), true);
    assert.deepEqual(leerCopia(), copia);
    borrarCopia();
    assert.equal(leerCopia(), null);
    assert.equal(localStorage.getItem(STORAGE_KEYS.LAST_STATE), 'lo suyo');
  });

  it('una copia rota o sin Synthi dentro no vale', () => {
    for (const v of ['{', '3', 'null', '{"estado":{}}']) {
      localStorage.setItem(STORAGE_KEYS.TUTORIAL_COPIA, v);
      assert.equal(leerCopia(), null, v);
    }
  });

  it('si no cabe, lo dice', () => {
    const { setItem } = localStorage;
    localStorage.setItem = () => { throw new Error('QuotaExceededError'); };
    try {
      assert.equal(guardarCopia({ estado: { modules: {} } }), false);
    } finally {
      localStorage.setItem = setItem;
    }
  });

  it('cada tutorial tiene su sitio', () => {
    assert.deepEqual(progresoDe('uno'), {});
    guardarProgreso('uno', { paso: 'a', version: 1 });
    guardarProgreso('dos', { hecho: 9 });
    assert.deepEqual([progresoDe('uno'), progresoDe('dos')], [{ paso: 'a', version: 1 }, { hecho: 9 }]);
  });

  it('olvidar lo hecho los deja todos sin empezar, y no toca la copia', () => {
    guardarCopia({ estado: { modules: { a: 1 } } });
    guardarProgreso('uno', { hecho: 9 });
    borrarProgreso();
    assert.deepEqual(progresoDe('uno'), {});
    assert.ok(leerCopia());
  });
});

describe('Tutoriales: la entrada', () => {
  beforeEach(() => localStorage.clear());
  const vista = (busqueda) => tutorialesALaVista({ busqueda });

  it('sin pedirlos no se ven; pedidos, se recuerda, hasta que se olvida', () => {
    assert.equal(vista(''), false);
    assert.equal(vista('?tutorial'), true);
    assert.equal(vista(''), true);
    assert.equal(vista('?tutorial=0'), false);
    assert.equal(vista('?otra=1'), false);
    assert.equal(vista('?tutorial=primer-sonido'), true);
  });

  it('sin poder escribir en el navegador, no se rompe', () => {
    assert.equal(tutorialesALaVista({ busqueda: '?tutorial', almacen: { setItem() { throw new Error('no'); } } }), false);
  });

  it('la dirección pide un tutorial o, con ?tutorial a secas, el menú', () => {
    const pedidos = [];
    const antes = [globalThis.document, globalThis.location];
    globalThis.document = { dispatchEvent: (e) => pedidos.push([e.type, e.detail.id]) };
    try {
      for (const search of ['', '?tutorial', '?tutorial=primer-sonido', '?tutorial=0']) {
        globalThis.location = { search };
        abrirElPedido();
      }
    } finally {
      [globalThis.document, globalThis.location] = antes;
    }
    assert.deepEqual(pedidos, [['synth:aprender', ''], ['synth:aprender', 'primer-sonido']]);
  });

  it('sin tutorial a medias, al abrir no se carga nada', async () => {
    assert.equal(await alAbrir({}), false);
  });
});
