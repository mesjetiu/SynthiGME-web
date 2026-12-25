/** La lista y la tarjeta de los sonidos de ejemplo: están todos, con su texto, y la tarjeta se va cuando ya no toca. */
import { describe, it, before } from 'node:test';
import assert from 'node:assert/strict';
import { JSDOM } from 'jsdom';
import { SONIDOS, textoDe } from '../../src/assets/js/sonidos/catalogo.js';
import { undoRedoManager } from '../../src/assets/js/state/undoRedoManager.js';

const IDIOMAS = ['en', 'es', 'fr', 'de', 'it', 'pt', 'cs'];
let lista, tarjeta;

describe('Sonidos de ejemplo: lista y tarjeta', () => {
  before(async () => {
    const { window } = new JSDOM('<body></body>', { url: 'https://ejemplo.org/synthi/?x' });
    for (const k of ['document', 'CustomEvent', 'location', 'localStorage', 'HTMLElement']) globalThis[k] = window[k];
    lista = await import('../../src/assets/js/sonidos/lista.js');
    tarjeta = await import('../../src/assets/js/sonidos/tarjeta.js');
  });

  it('cada sonido tiene nombre, qué se oye y qué tocar en los siete idiomas', async () => {
    for (const idioma of IDIOMAS) {
      const { default: textos } = await import(`../../src/assets/js/i18n/locales/${idioma}.js`);
      for (const { id } of SONIDOS) for (const que of ['name', 'hear', 'touch']) assert.ok(textos[textoDe(id, que)], `${idioma} ${id} ${que}`);
    }
  });

  it('la lista los enseña todos, y tocar uno lo pide', () => {
    document.body.append(lista.crearLista());
    const botones = [...document.querySelectorAll('[data-sonido]')];
    assert.deepEqual(botones.map(b => b.dataset.sonido).sort(), SONIDOS.map(s => s.id).sort());
    let pedido;
    document.addEventListener('synth:sonidos', (e) => { pedido = e.detail.id; }, { once: true });
    botones[3].click();
    assert.equal(pedido, botones[3].dataset.sonido);
    assert.equal(lista.enlaceDe('viento'), 'https://ejemplo.org/synthi/?sonido=viento');
    assert.match(lista.enlaceDe('viento', { protocol: 'file:' }), /^https:\/\/mesjetiu/);
  });

  it('solo hay una tarjeta, y se va al deshacer', () => {
    let vale = true;
    tarjeta.ponerTarjeta(SONIDOS[0], { escuchar() {} });
    tarjeta.ponerTarjeta(SONIDOS[1], { volver() {}, vale: () => vale });
    assert.equal(document.querySelectorAll('.invitacion--sonido').length, 1);
    undoRedoManager._notifyListeners();
    assert.ok(document.querySelector('.invitacion--sonido'));
    vale = false;
    undoRedoManager._notifyListeners();
    assert.equal(document.querySelector('.invitacion--sonido'), null);
  });

  it('con el Synthi apagado, la de un sonido ya puesto dice que falta la llave, hasta que se gira', async () => {
    const { setEncendido } = await import('../../src/assets/js/utils/corriente.js');
    const visibles = () => [...document.querySelectorAll('.invitacion--sonido button')].filter(b => !b.hidden).map(b => b.className);
    setEncendido(false, { alMomento: true });
    tarjeta.ponerTarjeta(SONIDOS[0], { volver() {} });
    assert.ok(visibles().includes('invitacion__empezar'));
    setEncendido(true, { alMomento: true });
    assert.ok(!visibles().includes('invitacion__empezar'));
  });
});
