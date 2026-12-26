/**
 * Lo que se abre encima del Synthi es de la misma familia: el fondo, el borde, la sombra y la letra
 * salen de las variables --ventana-*, no de cada hoja. Había tres épocas distintas a la vez, y los
 * botones de los diálogos salían en otra letra.
 */
import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const css = readFileSync(new URL('../../src/assets/css/main.css', import.meta.url), 'utf8');
const regla = (selector) => {
  const i = css.indexOf(`\n${selector} {\n`);
  assert.notEqual(i, -1, `falta la regla de ${selector}`);
  return css.slice(i, css.indexOf('\n}', i));
};

const VENTANAS = ['.settings-modal', '.confirm-dialog', '.input-dialog', '.ventana', '.osc-log-window', '.patch-browser-modal'];
const MENUS = ['.pip-context-menu', '.panel-note__context-menu', '.keyboard-context-menu'];

describe('una sola familia de ventanas', () => {
  for (const quien of [...VENTANAS, ...MENUS]) {
    it(`${quien}: fondo, borde, sombra y letra, de las variables comunes`, () => {
      const r = regla(quien);
      assert.match(r, /\n {2}background: var\(--ventana-fondo\);/);
      assert.match(r, /\n {2}border: 1px solid var\(--ventana-borde\);/);
      assert.match(r, /\n {2}box-shadow: var\(--ventana-sombra\);/);
      assert.match(r, /\n {2}color: var\(--ventana-letra\);/);
    });
  }

  it('el mismo velo detrás de todos los diálogos', () => {
    for (const velo of ['.settings-overlay', '.confirm-dialog-overlay', '.input-dialog-overlay']) {
      assert.match(regla(velo), /background: var\(--ventana-velo\);/, velo);
    }
  });

  it('los botones de los diálogos llevan la letra de la interfaz, no la del navegador', () => {
    for (const boton of ['.confirm-dialog__btn', '.input-dialog__btn']) assert.match(regla(boton), /font: [^;]*var\(--font-ui\);/, boton);
  });

  it('los diálogos no llegan al borde de un móvil de pie', () => {
    for (const d of ['.confirm-dialog', '.input-dialog', '.sala-dialog']) assert.match(regla(d), /width: min\(\d+px, 100vw - 32px/, d);
  });

  it('los desplegables de las ventanas se leen en Safari, y los avisos no salen en columna', () => {
    assert.match(regla('.sesion-espera select'), /\n {2}appearance: none;[^}]*color: var\(--ventana-letra\);/);
    assert.match(css, /\.resolution-toast \{[^}]*width: max-content;\s*max-width: min\(/);
  });

  it('un solo amarillo, el del acento, y ningún botón azul', () => {
    // De la ventana de la sesión al final de Patches. Los de los pines, los paneles y el brillo de los mandos son otra cosa
    const ventanas = css.slice(css.indexOf('.sesion-avance {'), css.indexOf('.patch-browser__footer {'));
    assert.ok(ventanas.length > 10000);
    assert.doesNotMatch(ventanas, /#ffd54f|#ffe082|255, ?213, ?79/i);
    assert.doesNotMatch(css, /\.patch-browser__btn--overwrite/, '«Sobrescribir» es un botón corriente');
  });

  it('los menús de las notas ponen el icono como los demás contextuales', () => {
    for (const item of ['.pip-context-menu__item', '.panel-note__ctx-item']) {
      assert.match(regla(item), /display: flex;\s*align-items: center;\s*gap: 8px;\s*width: 100%;\s*padding: 8px 12px;/, item);
    }
  });

  it('la sala, tumbado el móvil, pone los dos campos en una línea para caber', () => {
    assert.match(css, /@media \(max-height: 450px\) and \(min-width: 600px\) \{\s*\.sala-dialog \{[^@]*\.sala-dialog__campos \{ display: grid; grid-template-columns: 1fr 1fr;/);
  });
});
