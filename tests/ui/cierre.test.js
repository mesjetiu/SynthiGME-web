/**
 * El «×» que cierra es uno solo (ui/cierre.js). Había diez distintos: de 22 a 44 px, en «×» o en «✕», a
 * distinta altura, y dos sin nombre para quien no los ve.
 */
import { describe, it, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';
import { JSDOM } from 'jsdom';

const raiz = new URL('../../src/assets/', import.meta.url);
const leer = (f) => readFileSync(new URL(f, raiz), 'utf8');
const css = leer('css/main.css');
const js = readdirSync(new URL('js/', raiz), { recursive: true }).filter(f => f.endsWith('.js'));

/** Cada ventana: su fichero y la clase por la que se encuentra su cierre */
const CIERRES = {
  'ui/ventanaFlotante.js': 'ventana__cerrar',
  'ui/oscLogWindow.js': 'osc-log-window__close',
  'ui/patchBrowser.js': 'patch-browser__close',
  'ui/cajaDeConexiones.js': 'conexiones-caja__cerrar',
  'ui/settingsModal.js': 'settings-modal__close',
  'ui/pipManager.js': 'pip-marco__cerrar',
  'midi/midiLearnOverlay.js': 'midi-learn-overlay__cancel',
  'sonidos/tarjeta.js': 'invitacion__cerrar',
  'tutoriales/invitacion.js': 'invitacion__cerrar',
  'tutoriales/menu.js': 'tutorial-tarjeta__cerrar'
};
/** Los demás «×» no cierran una ventana: borran un atajo, una entrada MIDI o una nota. El de .pip-header no se ve nunca. */
const OTROS = ['settings-shortcut-clear', 'deleteBtn.innerHTML', 'class="pip-close"'];

describe('un solo «×» para cerrar', () => {
  let antes, i18n, cierre;
  before(async () => {
    antes = globalThis.document;
    globalThis.document = new JSDOM('<body></body>').window.document;
    i18n = await import('../../src/assets/js/i18n/index.js');
    cierre = await import('../../src/assets/js/ui/cierre.js');
  });
  after(() => { globalThis.document = antes; });

  for (const [fichero, clase] of Object.entries(CIERRES)) {
    it(`${fichero} lleva el común`, () => {
      const codigo = leer(`js/${fichero}`);
      assert.match(codigo, /(crear|poner)Cierre\(/);
      assert.ok(codigo.includes(clase), `falta ${clase}`);
    });
  }

  it('ninguna ventana se pinta el suyo', () => {
    const sueltos = js.flatMap(f => leer(`js/${f}`).split('\n')
      .filter(l => /['"`>](×|✕|✖|&times;)['"`<]/.test(l) && !OTROS.some(o => l.includes(o))).map(l => `${f}: ${l.trim()}`));
    assert.deepEqual(sueltos, []);
  });

  it('44 px para el dedo, y ninguna ventana le cambia el tamaño ni el dibujo', () => {
    const comun = css.match(/\n\.cierre \{([^}]*)\}/)?.[1] ?? '';
    assert.match(comun, /position: absolute/);
    assert.match(comun, /\n {2}width: 44px;\n {2}height: 44px;/);
    for (const clase of new Set(Object.values(CIERRES))) {
      for (const [, regla] of css.matchAll(new RegExp(`\\.${clase}[^{}]*\\{([^}]*)\\}`, 'g'))) {
        assert.doesNotMatch(regla, /width|height|font|position|display/, clase);
      }
    }
  });

  it('es un botón con nombre, que sigue al idioma, y el dibujo no se lee', async () => {
    let veces = 0;
    await i18n.setLocale('es', false);
    const b = cierre.crearCierre('ventana__cerrar', 'common.close', () => veces++);
    document.body.append(b);
    b.click();
    assert.deepEqual([b.type, b.className, b.getAttribute('aria-label'), b.textContent, veces], ['button', 'ventana__cerrar cierre', 'Cerrar', '', 1]);
    assert.equal(b.firstElementChild.getAttribute('aria-hidden'), 'true');
    await i18n.setLocale('en', false);
    assert.equal(b.getAttribute('aria-label'), 'Close');
  });
});

describe('en los tutoriales, «Salir» y «Ahora no» son palabras, pero con forma de botón', () => {
  it('con borde y sin subrayar', () => {
    const regla = [...css.matchAll(/\n\.tutorial-tarjeta__boton--salir \{([^}]*)\}/g)].map(m => m[1]).join('');
    assert.match(regla, /border: 1px solid/);
    assert.doesNotMatch(regla, /underline/);
  });
});
