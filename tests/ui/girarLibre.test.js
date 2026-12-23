/** Cada uno mira el Synthi como quiera, de pie o tumbado: nada obliga a girar. */
import { it } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const leer = (f) => readFileSync(new URL(`../../src/${f}`, import.meta.url), 'utf8');

it('ni la aplicación instalada, ni el código, ni un aviso encima obligan a ponerlo en horizontal', () => {
  assert.equal(JSON.parse(leer('manifest.webmanifest')).orientation, 'any');
  assert.doesNotMatch(leer('assets/js/app.js'), /orientation\.lock/);
  assert.doesNotMatch(leer('index.html'), /portrait/);
});
