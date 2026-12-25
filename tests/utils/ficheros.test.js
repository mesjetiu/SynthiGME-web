/**
 * Guardar y abrir ficheros: en el navegador y en la aplicación de Android, donde una descarga no hace nada.
 */
import { describe, it, beforeEach, afterEach } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { JSDOM } from 'jsdom';

const antes = {};
let dom, descargas, llamadas, fallaEn, respuestas;
const { guardarFichero, elegirFichero, TROZO } = await import('../../src/assets/js/utils/ficheros.js');
const esperar = (ms = 20) => new Promise(r => setTimeout(r, ms));
const $ = (q) => dom.window.document.querySelector(q);

beforeEach(() => {
  dom ??= new JSDOM('<body></body>', { url: 'https://localhost/' });
  const poner = (k, value) => {
    antes[k] ??= Object.getOwnPropertyDescriptor(globalThis, k) ?? null;
    Object.defineProperty(globalThis, k, { value, configurable: true, writable: true });
  };
  poner('window', dom.window); poner('document', dom.window.document); poner('localStorage', dom.window.localStorage);
  poner('requestAnimationFrame', f => setTimeout(f, 0));
  poner('FileReader', class {
    readAsDataURL(b) { b.arrayBuffer().then(a => { this.result = `data:x;base64,${Buffer.from(a).toString('base64')}`; this.onload(); }); }
  });
  descargas = []; llamadas = []; fallaEn = null;
  respuestas = { empezarFichero: { id: 'f1' }, acabarFichero: { nombre: 'a (1).json', enDescargas: true } };
  URL.createObjectURL = () => 'blob:x';
  dom.window.HTMLAnchorElement.prototype.click = function () { descargas.push(this.download); };
  delete dom.window.Capacitor;
});
afterEach(() => { for (const [k, d] of Object.entries(antes)) d ? Object.defineProperty(globalThis, k, d) : delete globalThis[k]; });

const enElMovil = () => {
  dom.window.Capacitor = {
    isNativePlatform: () => true,
    nativePromise: async (plugin, metodo, datos) => {
      assert.equal(plugin, 'Synthi');
      llamadas.push([metodo, datos]);
      if (metodo === fallaEn) throw new Error('disco lleno');
      return respuestas[metodo] ?? {};
    }
  };
};

describe('guardarFichero', () => {
  it('en el navegador, una descarga con su nombre', async () => {
    assert.equal(await guardarFichero('a.json', '{}'), true);
    assert.deepEqual(descargas, ['a.json']);
  });

  it('en el escritorio espera a saber cómo acaba: cancelar no es guardar, y un fallo se dice', async () => {
    let oyen = [];
    dom.window.descargasAPI = { alAcabar: (f) => { oyen.push(f); return () => { oyen = oyen.filter(x => x !== f); }; } };
    try {
      for (const [estado, queda] of [['completed', true], ['cancelled', false], ['interrupted', false]]) {
        let dicho;
        const p = guardarFichero('a.json', '{}').then(r => { dicho = r; });
        await esperar();
        oyen.forEach(f => f({ url: 'blob:otra', estado: 'completed' }));
        await esperar();
        assert.equal(dicho, undefined, 'no ha esperado a la suya');
        oyen.forEach(f => f({ url: 'blob:x', estado }));
        await p;
        assert.deepEqual([dicho, oyen.length], [queda, 0], estado);
      }
    } finally { delete dom.window.descargasAPI; }
  });

  it('en Android no descarga: lo pasa entero, a trozos y en orden, y ofrece compartirlo', async () => {
    enElMovil();
    const bytes = Uint8Array.from({ length: TROZO * 2 + 5 }, (_, i) => i % 251);
    assert.equal(await guardarFichero('a.wav', new Blob([bytes], { type: 'audio/wav' })), true);
    assert.deepEqual(descargas, []);
    assert.deepEqual(llamadas.map(l => l[0]), ['empezarFichero', 'escribirFichero', 'escribirFichero', 'escribirFichero', 'acabarFichero']);
    assert.equal(llamadas[0][1].nombre, 'a.wav');
    const llegado = Buffer.concat(llamadas.slice(1, 4).map(l => Buffer.from(l[1].datos, 'base64')));
    assert.ok(llegado.equals(Buffer.from(bytes)));
    await esperar();
    // El nombre que se enseña es el que le ha quedado, no el pedido
    assert.equal($('.confirm-dialog__message').textContent, 'a (1).json');
    $('.confirm-dialog__btn--confirm').click();
    await esperar();
    assert.deepEqual(llamadas.at(-1), ['compartirFichero', { id: 'f1' }]);
  });

  it('en Android, si falla a medias lo dice, borra lo escrito y devuelve false', async () => {
    enElMovil(); fallaEn = 'escribirFichero';
    assert.equal(await guardarFichero('a.json', '{}'), false);
    assert.equal(llamadas.at(-1)[0], 'tirarFichero');
    assert.ok($('.toast--error'), 'sin fallos silenciosos');
  });

  it('si se cancela al elegir dónde (Android viejos), false y nada más', async () => {
    enElMovil(); respuestas.empezarFichero = {};
    assert.equal(await guardarFichero('a.json', '{}'), false);
    assert.equal(llamadas.length, 1);
  });
});

describe('elegirFichero', () => {
  it('null al cancelar, y no deja el selector en la página', async () => {
    const p = elegirFichero();
    const input = $('input[type=file]');
    assert.match(input.accept, /octet-stream/);
    input.oncancel();
    assert.equal(await p, null);
    assert.equal($('input[type=file]'), null);
  });
});

it('nadie guarda ni abre ficheros por su cuenta', () => {
  const raiz = 'src/assets/js/';
  const sueltos = readdirSync(raiz, { recursive: true })
    .filter(f => f.endsWith('.js') && !f.endsWith('utils/ficheros.js') && !f.startsWith('i18n/'))
    .filter(f => /\.download\s*=|type\s*[=:]\s*["']file["']|show(Save|Open)FilePicker/.test(readFileSync(raiz + f, 'utf8')));
  assert.deepEqual(sueltos, [], 'por utils/ficheros.js, que en Android es la única manera');
});
