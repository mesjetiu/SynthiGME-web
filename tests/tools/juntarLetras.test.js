/** Las letras sueltas de un fondo, en un solo trazado (scripts/tools/juntar-letras.mjs). */
import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { juntarLetras } from '../../scripts/tools/juntar-letras.mjs';

const svg = (cuerpo) => '<svg><defs><path id="p5g65" d="M0-10L10-10H20V10Q5 5 0-10Z"/><path id="p5g66" d="M0 0C1 2 3 4 5 6Z"/></defs>'
  + `<g class="p5c1">${cuerpo}</g><path class="p5c2" d="M1 1H2"/></svg>`;

describe('Juntar las letras de un fondo', () => {
  it('cada una en su sitio, en centésimas y en relativo, y lo demás sin tocar', () => {
    const { svg: s, letras } = juntarLetras(svg(
      '<g transform="translate(1,2) scale(0.10000)"><use href="#p5g65"/><use href="#p5g66" x="30" y="-5"/></g>'
      + '<g transform="translate(5,5) scale(0.10000)"><use href="#p5g66"/></g>'));
    assert.equal(letras, 3);
    assert.equal(s, '<svg><g class="p5c1"><path transform="scale(0.01)" d="'
      + 'm100 100l100 0h100v200q-150-50-200-200z'      // A: de (1, 1) a (3, 3)
      + 'm300 50c10 20 30 40 50 60z'                   // B: en (4, 1,5), desde el inicio de la A
      + 'm100 350c10 20 30 40 50 60z'                  // B: en (5, 5), otro rótulo
      + '"/></g><path class="p5c2" d="M1 1H2"/></svg>');
  });

  it('un fondo sin letras sueltas sale igual', () => {
    const sin = '<svg><path d="M0 0H1"/></svg>';
    assert.deepEqual(juntarLetras(sin), { svg: sin, letras: 0 });
  });

  it('lo que no sabe colocar, falla: nada de letras perdidas', () => {
    assert.throws(() => juntarLetras(svg('<g transform="translate(1,2) scale(0.1)"><use href="#p5g99"/></g>')), /letra sin prever/);
    assert.throws(() => juntarLetras(svg('<g transform="translate(1,2) scale(0.1)"><use href="#p5g65" fill="red"/></g>')), /letra sin prever/);
  });
});
