/** Abrir una demo desde el programa (demos/index.js, Sesiones.ponerDemo): se toca sola, dice qué se oye y no pisa nada callando. */
import { before, beforeEach, describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { JSDOM } from 'jsdom';

const ID = 'del-pulso-a-la-nota';
const texto = await readFile(new URL(`../../src/assets/demos/${ID}.sesion.json`, import.meta.url), 'utf8');
const dom = new JSDOM('<!DOCTYPE html><html><body></body></html>', { pretendToBeVisual: true, url: 'http://localhost/' });
for (const k of ['document', 'CustomEvent', 'Event', 'HTMLElement', 'MutationObserver', 'getComputedStyle', 'localStorage', 'location']) global[k] = dom.window[k];
global.window = dom.window;

const { initSesiones } = await import('../../src/assets/js/sesion/index.js');
const { abrir, conSusFaders } = await import('../../src/assets/js/demos/index.js');
const { elSonidoPedido } = await import('../../src/assets/js/sonidos/entrada.js');
const { textoDe } = await import('../../src/assets/js/demos/catalogo.js');
const { posicionDelFader } = await import('../../src/assets/js/sonidos/montar.js');
const { leerSesion } = await import('../../src/assets/js/sesion/fichero.js');
const { setEncendido } = await import('../../src/assets/js/utils/corriente.js');
const { default: es } = await import('../../src/assets/js/i18n/locales/es.js');
const { setLocale } = await import('../../src/assets/js/i18n/index.js');

const linea = () => document.querySelector('.ventana--sesion .sesion-parte');
const tarjeta = () => document.querySelector('.invitacion--sonido');
const turno = () => new Promise(r => setTimeout(r, 5));

describe('abrir una demo', () => {
  let app, tocadas, contesta;
  before(async () => {
    await setLocale('es');
    app = { _serializeCurrentState: () => ({ modules: {} }), _oscillatorUIs: {}, patchBrowser: { close() {} } };
    app.sesiones = initSesiones(app);
    // Que ponga y mueva de verdad ya lo prueba tests/sesion: aquí, lo que se le pide
    app.sesiones.reproductor.tocar = async function () { tocadas++; this._pasar('sonando'); };
  });
  beforeEach(() => {
    app.sesiones.reproductor.cargar(null);
    app.sesiones._guardada = true;
    app.sesiones.ventana.cerrar?.();
    app.sesiones._contar();
    app.patchBrowser.antesDeCargar = undefined;
    tarjeta()?.querySelector('.invitacion__cerrar').click();
    tocadas = 0;
    contesta = async () => ({ ok: true, text: async () => texto });
    global.fetch = (url) => { assert.equal(url, `./assets/demos/${ID}.sesion.json`); return contesta(); };
  });

  it('se toca, con las esperas enteras y la ventana delante', async () => {
    app.sesiones.reproductor.ponerEspera(1000);
    assert.equal(await abrir(app, ID), true);
    assert.equal(tocadas, 1);
    assert.equal(app.sesiones.estado.espera, null);
    assert.equal(app.sesiones.estado.demo, ID);
    assert.equal(app.sesiones.sinGuardar, false);
    assert.equal(app.sesiones.ventana.abierta, true);
    assert.equal(document.querySelector('.sesion-avance__como').textContent, es[textoDe(ID, 'name')]);
  });

  it('la línea dice qué se está oyendo, y sin demo no está', async () => {
    assert.equal(linea().hidden, true);
    await abrir(app, ID);
    assert.equal(linea().textContent, es[textoDe(ID, 'hear')]);
    app.sesiones.reproductor.parte = 3;
    app.sesiones._contar();
    assert.equal(linea().textContent, es[textoDe(ID, '3')]);
    app.sesiones.reproductor.parte = 99;
    app.sesiones._contar();
    assert.equal(linea().textContent, es[textoDe(ID, 'hear')]);
    app.sesiones.reproductor.cargar({ demo: 'otra', duracion: 1, inicio: null, claves: [], eventos: [] });
    app.sesiones._contar();
    assert.equal(linea().hidden, true, 'la de un fichero que no se conoce');
  });

  it('con un tutorial con el que se quiere seguir, queda abierta y parada', async () => {
    app.patchBrowser.antesDeCargar = async (nombre) => { assert.equal(nombre, es[textoDe(ID, 'name')]); return false; };
    assert.equal(await abrir(app, ID), true);
    assert.equal(tocadas, 0);
    assert.equal(app.sesiones.estado.estado, 'parado');
  });

  it('si no se puede cargar, lo dice y deja lo que había', async () => {
    contesta = async () => ({ ok: false, status: 504 });
    assert.equal(await abrir(app, ID), false);
    assert.equal(app.sesiones.estado.hay, false);
    assert.ok(document.body.textContent.includes(es['demos.failed']));
    assert.equal(await abrir(app, 'no-existe'), false);
  });

  it('los faders de salida quedan donde suenen igual, y lo demás no cambia', () => {
    const s = leerSesion(texto);
    const otra = conSusFaders(s, (v) => posicionDelFader(v, false));
    const nivel = s.claves.indexOf('salida/1/level');
    let faders = 0;
    otra.eventos.forEach((e, i) => {
      const antes = s.eventos[i];
      if (!/^salida\/\d\/level$/.test(s.claves[e[1]])) return assert.equal(e, antes);
      faders++;
      assert.deepEqual(e, [antes[0], antes[1], posicionDelFader(antes[2], false)]);
      if (antes[1] === nivel && antes[2] === 7) assert.notEqual(e[2], 7);
    });
    assert.ok(faders > 2);
    assert.deepEqual(conSusFaders(s, (v) => posicionDelFader(v, true)).eventos, s.eventos);
  });

  it('por la dirección sale su tarjeta, y suena con el botón', async () => {
    assert.equal(await elSonidoPedido(app, `?demo=${ID}`), true);
    assert.equal(tocadas, 0);
    assert.ok(tarjeta().textContent.includes(es[textoDe(ID, 'hear')]));
    const visibles = [...tarjeta().querySelectorAll('button:not([hidden])')].map(b => b.textContent);
    assert.deepEqual(visibles, ['✕', es['sounds.listen']], 'ni «otros» ni nada más');
    assert.equal(tarjeta().querySelector('.invitacion__tocar, .invitacion__luego'), null);
    tarjeta().querySelector('.invitacion__empezar').click();
    await turno();
    assert.equal(tocadas, 1);
    assert.equal(tarjeta(), null);
  });

  it('si falla, la tarjeta sigue ahí para volver a probar; y girar la llave vale por el botón', async () => {
    contesta = async () => { throw new TypeError('sin conexión'); };
    await elSonidoPedido(app, `?demo=${ID}`);
    setEncendido(false, { alMomento: true });
    setEncendido(true, { alMomento: true });
    await turno();
    assert.ok(tarjeta());
    contesta = async () => ({ ok: true, text: async () => texto });
    tarjeta().querySelector('.invitacion__empezar').click();
    await turno();
    assert.equal(tocadas, 1);
  });

  it('una que no existe no tapa la entrada de siempre', async () => {
    assert.equal(await elSonidoPedido(app, '?demo=no-existe'), false);
    assert.equal(await elSonidoPedido(app, '?demo='), false);
    assert.equal(tarjeta(), null);
  });
});
