/** El diálogo de la sala: a la vista quién es el máster, cogerlo y el candado. */
import { describe, it, beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import { JSDOM } from 'jsdom';

const dom = new JSDOM('<!DOCTYPE html><html><body></body></html>');
global.window = dom.window;
global.document = dom.window.document;
global.localStorage = { getItem: () => null, setItem() {}, removeItem() {} };
const { SalaDialog } = await import('../../src/assets/js/ui/salaDialog.js');
const { setLocale, t } = await import('../../src/assets/js/i18n/index.js');

describe('Diálogo de la sala: el máster', () => {
  let sala, dialogo, hecho;
  beforeEach(async () => {
    await setLocale('es');
    document.body.innerHTML = '';
    hecho = [];
    sala = {
      estado: 'dentro', aviso: null, nombre: 'x', aparato: 'Móvil', m: { soy: true, candado: false }, otros: [],
      alCambiar(fn) { this.avisar = fn; }, aparatos() { return this.otros; }, maestro() { return this.m; },
      tomarMaestro: () => hecho.push('tomar'), ponerCandado: (v) => hecho.push(v)
    };
    dialogo = new SalaDialog(sala);
    dialogo.abrir();
  });
  const filas = () => [...dialogo.overlay.querySelectorAll('.sala-dialog__lista li')].map(li => [...li.children].map(x => x.textContent));
  const boton = () => dialogo.overlay.querySelector('.sala-dialog__maestro');
  const nota = () => dialogo._explicaMaestro.textContent;
  const poner = (m, otros = sala.otros) => { sala.m = m; sala.otros = otros; sala.avisar(); };

  it('a solas lo es este, y puede echar y quitar el candado', () => {
    assert.deepEqual(filas(), [['Móvil', 'este · máster']]);
    assert.equal(boton().textContent, t('sala.master.lock'));
    boton().click();
    poner({ soy: true, candado: true });
    assert.deepEqual(filas(), [['Móvil', 'este · máster 🔒']]);
    assert.equal(boton().textContent, t('sala.master.unlock'));
    boton().click();
    assert.deepEqual(hecho, [true, false]);
  });

  it('si lo es otro, se dice cuál y se puede coger; con candado, no', () => {
    const otro = { id: 'b', nombre: 'Tablet', callado: false, otraVersion: false, maestro: true };
    poner({ soy: false, candado: false }, [otro]);
    assert.deepEqual(filas(), [['Móvil', 'este'], ['Tablet', 'máster']]);
    assert.equal(boton().textContent, t('sala.master.take'));
    assert.equal(boton().disabled, false);
    boton().click();
    assert.deepEqual(hecho, ['tomar']);
    poner({ soy: false, candado: true });
    assert.equal(boton().disabled, true);
    assert.ok(nota().includes(t('sala.master.locked')));
  });

  it('si no se le ve, también se dice', () => {
    poner({ soy: false, candado: false }, [{ id: 'b', nombre: 'Tablet', maestro: false }]);
    assert.ok(nota().includes(t('sala.master.far')));
  });

  it('fuera de la sala no hay máster', () => {
    Object.assign(sala, { estado: 'fuera', m: null });
    sala.avisar();
    assert.equal(boton().hidden, true);
    assert.deepEqual(filas(), []);
  });

  it('antes de entrar dice qué ven los servidores; dentro ya no hace falta', () => {
    Object.assign(sala, { estado: 'fuera', m: null });
    sala.avisar();
    assert.match(dialogo._privacidad.textContent, /dirección IP/);
    assert.equal(dialogo._privacidad.closest('[hidden]'), null);
    Object.assign(sala, { estado: 'dentro', m: { soy: true, candado: false } });
    sala.avisar();
    assert.ok(dialogo._privacidad.closest('[hidden]'));
  });

  it('si no cabe entero, se nota que hay más; al llegar abajo, ya no', () => {
    const modal = dialogo.overlay.querySelector('.sala-dialog');
    const medidas = { scrollHeight: 420, clientHeight: 290, scrollTop: 0 };
    for (const k of Object.keys(medidas)) Object.defineProperty(modal, k, { configurable: true, get: () => medidas[k] });
    sala.avisar();
    assert.ok(modal.classList.contains('hay-mas'));
    assert.ok(modal.querySelector('.input-dialog__buttons > .sala-dialog__mas[aria-hidden="true"]'));
    medidas.scrollTop = 130;
    modal.dispatchEvent(new dom.window.Event('scroll'));
    assert.ok(!modal.classList.contains('hay-mas'));
    medidas.scrollTop = 0; medidas.clientHeight = 420;
    dom.window.dispatchEvent(new dom.window.Event('resize'));
    assert.ok(!modal.classList.contains('hay-mas'));
  });
});
