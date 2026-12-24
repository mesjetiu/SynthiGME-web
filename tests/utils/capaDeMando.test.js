/**
 * El mando que se mueve, en su capa (utils/capaDeMando.js): se pinta el último de su panel,
 * no se tocan las cajas que no apilan aparte, y nada de eso cuenta como un cambio del panel.
 */
import { describe, it, beforeEach, after } from 'node:test';
import assert from 'node:assert/strict';
import { JSDOM } from 'jsdom';

const antes = globalThis.getComputedStyle;
const { aSuCapa, deSuCapa, esSoloOrden, EN_SU_CAPA } = await import('../../src/assets/js/utils/capaDeMando.js');
const orden = (el) => Number(el.style.zIndex) || 0;

describe('capaDeMando', () => {
  let $;
  after(() => { globalThis.getComputedStyle = antes; });
  beforeEach(() => {
    const { window } = new JSDOM(`<div class="panel"><div class="lamina">
      <div id="m1" style="transform: scale(1)"><div id="caja"><div id="a"></div><div id="b"></div></div></div>
      <div id="m2" style="transform: scale(1)"><div id="c"></div></div>
    </div></div>`);
    globalThis.getComputedStyle = window.getComputedStyle.bind(window);
    $ = (id) => window.document.getElementById(id);
  });

  it('el mando y su módulo pasan a pintarse los últimos; la caja que no apila aparte se queda igual', () => {
    aSuCapa($('a'));
    assert.ok($('a').classList.contains(EN_SU_CAPA));
    assert.ok(orden($('a')) > 0 && orden($('m1')) > 0);
    assert.equal($('caja').style.zIndex, '');
    aSuCapa($('c'));
    assert.ok(orden($('m2')) > orden($('m1')));
    aSuCapa($('b'));
    assert.ok(orden($('b')) > orden($('a')) && orden($('m1')) > orden($('m2')));
  });

  it('al apagarse deja la capa y no el sitio, y volver a encenderlo no lo mueve', () => {
    aSuCapa($('a'));
    const [propio, modulo] = [orden($('a')), orden($('m1'))];
    deSuCapa($('a'));
    assert.ok(!$('a').classList.contains(EN_SU_CAPA));
    aSuCapa($('a'));
    assert.deepEqual([orden($('a')), orden($('m1'))], [propio, modulo]);
  });

  it('cambiar de orden no es un cambio del panel; girar, sí', () => {
    const m = (oldValue) => ({ type: 'attributes', attributeName: 'style', oldValue, target: $('m1') });
    $('m1').style.zIndex = '12';
    assert.ok(esSoloOrden(m('transform: scale(1)')));
    assert.ok(esSoloOrden(m('transform: scale(1); z-index: 11;')));
    assert.ok(!esSoloOrden(m('transform: scale(0.9);')));
  });
});
