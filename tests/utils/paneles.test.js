/**
 * La lista única de paneles (utils/paneles.js): que nadie se deje uno. Lo que lee de ella ya no puede;
 * aquí se compara lo que no puede leerla —el menú de escritorio, el CSS, los textos, los dibujos— y que
 * no vuelva a aparecer una lista escrita a mano.
 */
import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync, readdirSync, statSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  ALTO_REGLETA, IDS_DE_PANEL, LADO, PANELES_ARMARIO, PANELES_PUPITRE, PANELES_REGLETA, TODOS_LOS_PANELES,
  esDeLaRegleta, nombreDePanel, panelDe
} from '../../src/assets/js/utils/paneles.js';
import { calcularMueble } from '../../src/assets/js/utils/muebleGeometry.js';
import { PANELES as EN_LA_ESCENA } from '../../src/assets/js/utils/escenaMueble.js';
import { PIEZAS_REGLETA } from '../../src/assets/js/utils/regletaMedidas.js';
import { moduloDe } from '../../src/assets/js/tutoriales/modulos.js';
import { dibujar } from '../../src/assets/js/tutoriales/dibujos.js';

const RAIZ = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const leer = (f) => readFileSync(path.join(RAIZ, f), 'utf8');

describe('La lista de los paneles', () => {
  it('son once: los siete de siempre y los cuatro de la regleta', () => {
    assert.deepEqual(TODOS_LOS_PANELES.map(p => p.rotulo), ['1', '2', '3', '4', '5', '6', '7', 'A', 'B', 'C', 'D']);
    assert.equal(new Set(IDS_DE_PANEL).size, 11);
    assert.deepEqual([...PANELES_ARMARIO, ...PANELES_PUPITRE, ...PANELES_REGLETA], [...IDS_DE_PANEL]);
    assert.equal(nombreDePanel('panel-output'), 'Panel 7');
    assert.equal(nombreDePanel('panel-c'), 'Panel C');
    assert.equal(nombreDePanel('otra-cosa'), 'otra-cosa');
  });

  it('los de la regleta, uno bajo cada panel del armario, igual de anchos y mucho más bajos', () => {
    PANELES_REGLETA.forEach((id, i) => {
      assert.equal(panelDe(id).col, panelDe(PANELES_ARMARIO[i]).col);
      assert.equal(panelDe(id).ancho, LADO);
      assert.equal(panelDe(id).alto, ALTO_REGLETA);
      assert.ok(esDeLaRegleta(id));
    });
    assert.ok(!IDS_DE_PANEL.filter(id => !PANELES_REGLETA.includes(id)).some(esDeLaRegleta));
  });

  it('cada uno tiene su dibujo, con su forma', () => {
    for (const { id, fondo, ancho, alto } of TODOS_LOS_PANELES) {
      const fich = path.join('src', fondo);
      assert.ok(existsSync(path.join(RAIZ, fich)), `${id}: no está ${fondo}`);
      if (!esDeLaRegleta(id)) continue;
      assert.match(leer(fich), new RegExp(`viewBox="0 0 ${ancho} ${alto}"`));
      assert.doesNotMatch(leer(fich), /<text/, 'los rótulos, a trazos');
    }
  });
});

describe('Nadie se deja un panel', () => {
  it('están todos en el mueble, en la escena, en los tutoriales y en su mapa', () => {
    assert.deepEqual(Object.keys(calcularMueble().huecos).sort(), [...IDS_DE_PANEL].sort());
    assert.deepEqual([...EN_LA_ESCENA].sort(), [...IDS_DE_PANEL].sort());
    for (const { id, ancho, alto } of TODOS_LOS_PANELES) {
      assert.deepEqual(moduloDe(id), { panel: id, zona: { x: 0, y: 0, w: ancho, h: alto } });
      assert.equal(dibujar({ mapa: id }).split('cuadro cuadro--este').length, 2, id);
    }
  });

  it('en el menú de escritorio, con el nombre y el atajo de la lista', () => {
    const lista = leer('electron/menuTemplate.cjs').match(/const PANELES = (\[[\s\S]*?\n\]);/)[1];
    // eslint-disable-next-line no-new-func
    assert.deepEqual(Function(`return ${lista}`)(), TODOS_LOS_PANELES.map(p => [p.id, nombreDePanel(p.id), p.accion]));
  });

  it('cada atajo tiene su texto', () => {
    const textos = leer('src/assets/js/i18n/translations.yaml');
    for (const { accion } of TODOS_LOS_PANELES) assert.ok(textos.includes(`\nsettings.shortcuts.${accion}:\n`), accion);
  });

  it('el CSS les da a los de la regleta su forma', () => {
    const css = leer('src/assets/css/main.css');
    assert.ok(css.includes(`height: calc(var(--panel-width) * ${ALTO_REGLETA} / ${LADO});`));
  });

  it('app.js los crea todos, y los de la regleta entre los del armario y los del pupitre', () => {
    const app = leer('src/assets/js/app.js');
    const sitios = [...PANELES_ARMARIO, null, ...PANELES_PUPITRE]
      .map(id => app.indexOf(id ? `createPanel({ id: '${id}' })` : 'PANELES_REGLETA.map('));
    assert.ok(sitios.every(n => n > 0));
    assert.deepEqual(sitios, [...sitios].sort((a, b) => a - b));
  });

  it('no hay otra lista escrita a mano en el código', () => {
    const permitidos = new Set(['utils/paneles.js']);
    const js = path.join(RAIZ, 'src/assets/js');
    const mirar = (dir) => readdirSync(dir).flatMap((n) => {
      const f = path.join(dir, n);
      return statSync(f).isDirectory() ? mirar(f) : n.endsWith('.js') ? [f] : [];
    });
    for (const f of mirar(js)) {
      const nombre = path.relative(js, f);
      if (permitidos.has(nombre)) continue;
      const lineas = readFileSync(f, 'utf8').split('\n').filter(l => !/^\s*(\/\/|\*)/.test(l)).join('\n');
      assert.doesNotMatch(lineas, /['"]panel-1['"][^;]{0,160}['"]panel-2['"][^;]{0,160}['"]panel-3['"][^;]{0,160}['"]panel-4['"]/, `${nombre} lleva su propia lista de paneles`);
    }
  });
});

describe('Lo que se mueve o se toca del panel D', () => {
  it('cae dentro de la placa, y los tutoriales lo saben señalar', () => {
    for (const [nombre, { x, y, ancho, alto }] of Object.entries(PIEZAS_REGLETA)) {
      assert.ok(x >= 0 && y >= 0 && x + ancho <= LADO && y + alto <= ALTO_REGLETA, nombre);
      assert.deepEqual(moduloDe(nombre), { panel: 'panel-d', zona: { x, y, w: ancho, h: alto } });
    }
    assert.deepEqual(Object.keys(PIEZAS_REGLETA).sort(), ['caja', 'llave', 'palanca']);
  });
});
