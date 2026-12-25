/**
 * Ningún `container-type` en las hojas de estilo.
 *
 * Los paneles se esconden con `content-visibility: hidden`, y ahí dentro Chromium
 * no puede medir un contenedor de consultas: se lo salta, y si después un diálogo
 * recibe el foco, la página de la aplicación de escritorio se cae entera
 * (`!GetStyleEngine().SkippedContainerRecalc()`, visto con Electron 45). El tamaño
 * que haga falta dentro de un panel se pasa con una variable.
 */
import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';

const CSS = new URL('../../src/assets/css/', import.meta.url);
const sinComentarios = (t) => t.replace(/\/\*[\s\S]*?\*\//g, '');

describe('contenedores de consultas CSS', () => {
  for (const f of readdirSync(CSS).filter(n => n.endsWith('.css'))) {
    it(`${f} no los usa`, () => {
      const css = sinComentarios(readFileSync(new URL(f, CSS), 'utf8'));
      assert.doesNotMatch(css, /(?<![\w.#-])container(-type|-name)?\s*:|@container\b|[\d.]cq(i|b|w|h|min|max)\b/);
    });
  }

  it('el contador del mando de vuelta recibe su tamaño por variable', () => {
    const css = sinComentarios(readFileSync(new URL('main.css', CSS), 'utf8'));
    assert.match(css.match(/\.vernier-counter \{[^}]*\}/)[0], /font-size: calc\(var\(--vernier-size, var\(--osc-knob-size/);
    const js = readFileSync(new URL('../../src/assets/js/panelAssembler.js', import.meta.url), 'utf8');
    const creados = js.match(/createVernierElements\(\{/g).length;
    assert.equal(js.match(/setProperty\('--vernier-size'/g).length, creados);
  });
});
