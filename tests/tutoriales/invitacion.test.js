/** La invitación de la primera visita: a quién le sale, cómo se va y que no vuelve. */
import { it, beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { JSDOM } from 'jsdom';

const { window } = new JSDOM('<!DOCTYPE html><html><body></body></html>', { url: 'https://ejemplo.test/' });
const { document, localStorage } = window;
Object.assign(globalThis, { window, document, localStorage, CustomEvent: window.CustomEvent });
const { STORAGE_KEYS } = await import('../../src/assets/js/utils/constants.js');
const { setLocale, loadLocale } = await import('../../src/assets/js/i18n/index.js');
const { invitar, EL_PRIMERO } = await import('../../src/assets/js/tutoriales/invitacion.js');
const { tutorialDe } = await import('../../src/assets/js/tutoriales/catalogo.js');

const nota = () => document.querySelector('.invitacion');
const pedidos = [];
document.addEventListener('synth:aprender', (e) => pedidos.push(e.detail?.id));

beforeEach(async () => {
  await loadLocale('es');
  localStorage.clear();
  document.body.innerHTML = '<div id="mobileQuickbar"></div>';
  pedidos.length = 0;
});

it('sale a quien llega por primera vez, y al cerrarla no vuelve', () => {
  assert.ok(invitar());
  assert.equal(invitar(), null, 'dos no');
  document.querySelector('.invitacion__cerrar').click();
  assert.equal(nota(), null);
  assert.deepEqual(pedidos, []);
  assert.equal(invitar(), null);
});

it('sin responder, sale otra vez en la visita siguiente', () => {
  invitar();
  nota().remove(); // se fue sin más
  assert.ok(invitar());
});

it('«Empezar» abre el tutorial que hace sonar el Synthi, y la nota se va', () => {
  invitar();
  document.querySelector('.invitacion__empezar').click();
  assert.deepEqual(pedidos, [EL_PRIMERO]);
  assert.equal(nota(), null);
  assert.equal(invitar(), null);
  assert.equal(tutorialDe(EL_PRIMERO).minutos, 3, 'la invitación promete tres minutos');
});

it('quien abre «Aprender» por su cuenta ya no la necesita', () => {
  invitar();
  document.dispatchEvent(new window.CustomEvent('synth:aprender'));
  assert.equal(nota(), null);
  assert.equal(invitar(), null);
});

it('no sale con un tutorial empezado o a la vista, ni sin ☰', () => {
  for (const clave of [STORAGE_KEYS.TUTORIAL_PROGRESO, STORAGE_KEYS.TUTORIAL_COPIA]) {
    localStorage.setItem(clave, '{}');
    assert.equal(invitar(), null, clave);
    localStorage.clear();
  }
  document.getElementById('mobileQuickbar').style.display = 'none';
  assert.equal(invitar(), null);
  document.body.innerHTML = '<div id="mobileQuickbar"></div><section class="tutorial-tarjeta"></section>';
  assert.equal(invitar(), null);
});

it('sigue al idioma, y fuera del español avisa de que el tutorial está en español', async () => {
  invitar();
  await setLocale('cs', false);
  assert.match(nota().textContent, /ve španělštině/);
  assert.match(document.querySelector('.invitacion__cerrar').getAttribute('aria-label'), /Zavřít/);
});

it('al abrir la página, espera a las preguntas y cede ante un tutorial pedido en la dirección', () => {
  const app = readFileSync(new URL('../../src/assets/js/app.js', import.meta.url), 'utf8');
  const cuerpo = app.slice(app.indexOf('async function alVerseLaEscena'), app.indexOf('async function showTelemetryConsentIfNeeded'));
  const orden = ['if (abrirElPedido()) return;', 'await Promise.all([preguntado, permiso]);', 'invitarAlPrimero()'].map(x => cuerpo.indexOf(x));
  assert.ok(orden.every((x, i) => x > (orden[i - 1] ?? 0)), orden.join());
  assert.match(app, /await sessionManager\.maybeRestoreLastState\(/, 'sin el await no se espera a la respuesta');
});
