/**
 * Los nombres de los paneles, «3 · Osciladores»: que estén los once en los siete idiomas, con su número delante, y que las
 * ventanas, el menú de la web, el del escritorio, los avisos y Ajustes digan lo mismo (Carlos, 25-dic-2026).
 */
import { describe, it, before } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { JSDOM } from 'jsdom';
import { TODOS_LOS_PANELES, claveDePanel } from '../../src/assets/js/utils/paneles.js';

const { plantillaMenu, ESTADO_INICIAL } = createRequire(import.meta.url)('../../electron/menuTemplate.cjs');
const leer = (f) => readFileSync(new URL(`../../${f}`, import.meta.url), 'utf8');

const IDIOMAS = ['en', 'es', 'fr', 'de', 'it', 'pt', 'cs'];
const EN_CASTELLANO = [
  '1 · Filtros y envolventes', '2 · Osciloscopio y entradas', '3 · Osciladores', '4 · Teclados y voltímetros',
  '5 · Matriz de audio', '6 · Matriz de control', '7 · Salidas y joysticks',
  'A · Salidas', 'B · Tratamiento externo', 'C · Entradas', 'D · Teclado, llave y corriente'
];

let i18n, nombres;
before(async () => {
  const dom = new JSDOM('<!DOCTYPE html><html><body></body></html>', { url: 'http://localhost/' });
  global.window = dom.window;
  global.document = dom.window.document;
  global.localStorage = dom.window.localStorage;
  global.CustomEvent = dom.window.CustomEvent;
  i18n = await import('../../src/assets/js/i18n/index.js');
  nombres = await import('../../src/assets/js/ui/nombrePanel.js');
});

const enElMenuDelEscritorio = () => {
  const textos = i18n.getTextos();
  const menus = plantillaMenu({ t: (k) => textos[k], estado: ESTADO_INICIAL, idiomas: { todos: IDIOMAS, actual: 'es' }, enviar() {}, sistema: {} });
  const { submenu } = menus.find(m => m.id === 'paneles');
  return TODOS_LOS_PANELES.map(({ id }) => submenu.find(o => o.id === `pip-${id}`).label);
};

describe('Los nombres de los paneles', () => {
  it('en castellano, los que aprobó Carlos', async () => {
    await i18n.setLocale('es', false);
    assert.deepEqual(TODOS_LOS_PANELES.map(p => nombres.nombreDePanel(p.id)), EN_CASTELLANO);
    assert.equal(nombres.nombreDePanel('otra-cosa'), 'otra-cosa');
  });

  for (const idioma of IDIOMAS) {
    it(`${idioma}: los once, con su número delante, y lo mismo en la página y en el menú del escritorio`, async () => {
      await i18n.setLocale(idioma, false);
      const { default: textos } = await import(`../../src/assets/js/i18n/locales/${idioma}.js`);
      const suyos = TODOS_LOS_PANELES.map(({ id, rotulo }) => {
        const nombre = textos[claveDePanel(id)];
        assert.match(nombre ?? '', new RegExp(`^${rotulo} · \\S.{4,}$`), `${idioma} ${id}`);
        return nombre;
      });
      assert.equal(new Set(suyos).size, 11);
      assert.deepEqual(TODOS_LOS_PANELES.map(({ id }) => {
        const el = document.createElement('span');
        nombres.rotularPanel(el, id);
        return el.textContent;
      }), suyos);
      assert.deepEqual(enElMenuDelEscritorio(), suyos);
      assert.ok(i18n.t('contextMenu.resetSockets', { panel: nombres.nombreDePanel('panel-c') }).includes(suyos[9]));
    });
  }

  it('lo ya escrito sigue al idioma', async () => {
    await i18n.setLocale('es', false);
    const el = document.body.appendChild(document.createElement('span'));
    nombres.rotularPanel(el, 'panel-output');
    await i18n.setLocale('de', false);
    assert.equal(el.textContent, '7 · Ausgänge und Joysticks');
    assert.equal(el.querySelector('.nombre-panel__numero').textContent, '7', 'el número, aparte: donde no cabe, queda él');
  });

  it('las ventanas, su hueco y el menú los escriben con rotularPanel, y Ajustes, con la clave del atajo', () => {
    const pip = leer('src/assets/js/ui/pipManager.js');
    for (const clase of ['pip-title', 'pip-marco__titulo', 'pip-placeholder__title']) {
      assert.ok(pip.includes(`querySelector('.${clase}'), panelId)`), clase);
    }
    assert.match(leer('src/assets/js/ui/quickbar.js'), /rotularPanel\(item, id\)/);
    assert.match(leer('src/assets/js/ui/ajustes/atajos.js'), /const nombre = `settings\.shortcuts\.\$\{actionId\}`/);
    for (const { id, accion } of TODOS_LOS_PANELES) assert.equal(claveDePanel(id), `settings.shortcuts.${accion}`);
  });

  it('nadie vuelve a escribir «Panel 3» a mano', () => {
    for (const f of ['src/assets/js/ui/pipManager.js', 'src/assets/js/ui/quickbar.js', 'electron/menuTemplate.cjs']) {
      assert.doesNotMatch(leer(f), /['"`>]Panel ([1-7A-D]\b|\$\{(rotulo|p\.rotulo))/, f);
    }
  });
});
