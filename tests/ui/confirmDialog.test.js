import { it, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { JSDOM } from 'jsdom';
import { ConfirmDialog } from '../../src/assets/js/ui/confirmDialog.js';

const claves = ['document', 'localStorage', 'requestAnimationFrame']; const antes = {};
let doc;
before(() => {
  const { window } = new JSDOM('<body></body>', { url: 'https://ejemplo.test/' }); doc = window.document;
  for (const k of claves) antes[k] = Object.getOwnPropertyDescriptor(globalThis, k);
  Object.defineProperty(globalThis, 'document', { value: doc, configurable: true });
  Object.defineProperty(globalThis, 'localStorage', { value: window.localStorage, configurable: true });
  Object.defineProperty(globalThis, 'requestAnimationFrame', { value: f => f(), configurable: true });
});
after(() => { for (const k of claves) antes[k] ? Object.defineProperty(globalThis, k, antes[k]) : delete globalThis[k]; });
const respirar = () => new Promise(r => setTimeout(r, 2));

it('dos preguntas a la vez salen de una en una, y las dos tienen respuesta', async () => {
  const una = ConfirmDialog.show({ title: 'Una' }); const dos = ConfirmDialog.show({ title: 'Dos' });
  const titulo = () => doc.querySelector('.confirm-dialog-overlay--visible h2')?.textContent;
  await respirar(); assert.equal(titulo(), 'Una');
  doc.querySelector('.confirm-dialog__btn--confirm').click();
  assert.equal((await una).confirmed, true);
  await respirar(); assert.equal(titulo(), 'Dos');
  doc.querySelector('.confirm-dialog__btn--cancel').click();
  assert.equal((await dos).confirmed, false);
});
