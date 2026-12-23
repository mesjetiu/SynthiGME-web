/** Lo que un tutorial deja escrito, y lo que se pide en la dirección (?tutorial). */
import { describe, it, beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import '../mocks/localStorage.mock.js';

globalThis.window ??= { addEventListener() {}, removeEventListener() {} };
const { leerCopia, guardarCopia, borrarCopia, progresoDe, guardarProgreso, borrarProgreso } = await import('../../src/assets/js/tutoriales/memoria.js');
const { alAbrir, abrirElPedido } = await import('../../src/assets/js/tutoriales/entrada.js');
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

  it('la dirección pide un tutorial o, con ?tutorial a secas, el menú', () => {
    const pedidos = [];
    const antes = [globalThis.document, globalThis.location];
    globalThis.document = { dispatchEvent: (e) => pedidos.push([e.type, e.detail.id]) };
    try {
      for (const search of ['', '?tutorial', '?tutorial=primer-sonido']) {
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
