/**
 * De las clavijas puestas al árbol de «Cómo está el Synthi»: de quién es cada una, cómo está cada módulo y a dónde llega.
 */
import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { PANELES, arbolDe, clavijasDe, libreAlLado, moduloDeClavija } from '../../src/assets/js/estado/arbol.js';
import { moduloDe } from '../../src/assets/js/tutoriales/modulos.js';
import '../mocks/localStorage.mock.js';
import { DormancyManager } from '../../src/assets/js/core/dormancyManager.js';
import { compilePanelBlueprintMappings } from '../../src/assets/js/core/blueprintMapper.js';
import panel5AudioBlueprint from '../../src/assets/js/panelBlueprints/panel5.audio.blueprint.js';
import panel6ControlBlueprint from '../../src/assets/js/panelBlueprints/panel6.control.blueprint.js';

const TODOS = PANELES.flatMap(p => p.modulos);
const abiertos = Array.from({ length: 8 }, () => ({ encendido: true, nivel: 5 }));
const ver = (clavijas, { duerme = () => false, canales = abiertos } = {}) => {
  const arbol = arbolDe({ clavijas, duerme, canales });
  return { ...arbol, de: id => arbol.paneles.flatMap(p => p.modulos).find(m => m.id === id) };
};
const audio = (source, dest) => ({ source, dest, audio: true });
const osc = (n) => ({ kind: 'panel3Osc', oscIndex: n - 1, channelId: 'sineSaw' });
const salida = (n) => ({ kind: 'outputBus', bus: n });
const LP = { kind: 'filterLP', index: 0 }, LP_ENTRA = { kind: 'filterLPInput', index: 0 };

describe('los módulos', () => {
  it('todos tienen sitio en su panel, y ninguno se repite', () => {
    assert.equal(new Set(TODOS.map(m => m.id)).size, TODOS.length);
    for (const { panel, modulos } of PANELES) {
      for (const { id } of modulos) assert.equal(moduloDe(id)?.panel, panel === 7 ? 'panel-output' : `panel-${panel}`, id);
    }
  });

  it('toda fila y toda columna de las dos matrices es de un módulo del árbol', () => {
    const ids = new Set(TODOS.map(m => m.id));
    for (const f of ['panel5.audio', 'panel6.control']) {
      const texto = readFileSync(new URL(`../../src/assets/js/panelBlueprints/${f}.blueprint.js`, import.meta.url), 'utf8');
      const kinds = new Set([...texto.matchAll(/kind: *'(\w+)'/g)].map(m => m[1]));
      assert.ok(kinds.size > 10);
      for (const kind of kinds) assert.ok(ids.has(moduloDeClavija({ kind })), kind);
    }
  });

  it('sus nombres en core/dormancyManager.js existen', () => {
    const texto = readFileSync(new URL('../../src/assets/js/core/dormancyManager.js', import.meta.url), 'utf8');
    for (const id of new Set(TODOS.flatMap(m => m.duerme).map(d => d.replace(/\d+$/, '').replace(/^(joystick|keyboard)-.*/, '$1-')))) {
      assert.ok(texto.includes(`'${id}'`) || texto.includes(`\`${id}\${`), id);
    }
  });

  it('el canal de salida se numera por su bus, y su control, por su índice', () => {
    assert.equal(moduloDeClavija(salida(3)), 'salida/3');
    assert.equal(moduloDeClavija({ kind: 'outputLevelCV', busIndex: 2 }), 'salida/3');
    assert.equal(moduloDeClavija({ kind: 'octaveFilterBank', index: 5 }), 'octava');
    assert.equal(moduloDeClavija(null), null);
  });
});

describe('cómo está cada uno', () => {
  it('sin clavijas: suelto, o dormido si lo está', () => {
    assert.equal(ver([]).de('osc/1').estado, 'suelto');
    assert.equal(ver([], { duerme: () => true }).de('osc/1').estado, 'duerme');
    // Las envolventes también, desde que salen del grafo
    assert.equal(ver([], { duerme: () => true }).de('env/1').estado, 'duerme');
  });

  it('un oscilador por un filtro a un canal: los tres en marcha, y se sabe a dónde llega', () => {
    const v = ver([audio(osc(1), LP_ENTRA), audio(LP, salida(2))]);
    for (const id of ['osc/1', 'lp/1', 'salida/2']) assert.equal(v.de(id).estado, 'marcha', id);
    assert.deepEqual(v.de('osc/1').llega, [2]);
    assert.deepEqual(v.salen, [2]);
    assert.deepEqual(v.de('lp/1').entra.map(c => c.modulo), ['osc/1']);
    assert.deepEqual(v.de('lp/1').sale.map(c => c.modulo), ['salida/2']);
  });

  it('un filtro al que no le entra nada: ni él ni su canal tienen señal', () => {
    const v = ver([audio(LP, salida(1))]);
    assert.equal(v.de('lp/1').estado, 'sinSenal');
    assert.equal(v.de('salida/1').estado, 'sinSenal');
    assert.deepEqual(v.salen, []);
  });

  it('un lazo de filtros sin fuente no se da señal a sí mismo', () => {
    const v = ver([audio(LP, { kind: 'filterHPInput', index: 0 }), audio({ kind: 'filterHP', index: 0 }, LP_ENTRA)]);
    assert.equal(v.de('hp/1').estado, 'sinSenal');
  });

  it('gobernar no es dar señal: un oscilador en el corte de un filtro no lo alimenta', () => {
    const v = ver([{ source: osc(1), dest: { kind: 'filterLPCutoffCV', index: 0 } }, audio(LP, salida(1))]);
    assert.equal(v.de('lp/1').estado, 'sinSenal');
    assert.deepEqual(v.de('osc/1').llega, []);
  });

  it('el modulador en anillo necesita las dos entradas', () => {
    const uno = [audio(osc(1), { kind: 'ringModInputA', index: 0 }), audio({ kind: 'ringModulator', index: 0 }, salida(1))];
    assert.equal(ver(uno).de('anillo/1').estado, 'sinSenal');
    assert.equal(ver([...uno, audio(osc(2), { kind: 'ringModInputB', index: 0 })]).de('anillo/1').estado, 'marcha');
  });

  it('una envolvente da tensión sin que le entre sonido, pero no sonido', () => {
    const env = { kind: 'envelopeShaper', index: 0 };
    assert.equal(ver([{ source: env, dest: { kind: 'oscFreqCV', oscIndex: 0 } }]).de('env/1').estado, 'marcha');
    assert.equal(ver([audio(env, salida(1))]).de('env/1').estado, 'sinSenal');
  });

  it('un canal apagado, o a cero sin nada que lo gobierne, está cerrado', () => {
    const c = [audio(osc(1), salida(1))];
    const con = (canal) => ({ canales: [canal, ...abiertos.slice(1)] });
    assert.deepEqual(ver(c, con({ encendido: false, nivel: 9 })).cerrados, [1]);
    const aCero = con({ encendido: true, nivel: 0 });
    assert.equal(ver(c, aCero).de('salida/1').estado, 'cerrado');
    const cv = { source: { kind: 'envelopeShaper', index: 0 }, dest: { kind: 'outputLevelCV', busIndex: 0 } };
    assert.equal(ver([...c, cv], aCero).de('salida/1').estado, 'marcha');
  });
});

it('las clavijas, de las conexiones de la matriz; las de filas o columnas vacías no cuentan', () => {
  const r = { connections: { '3:4': {}, '3:5': {} }, sourceMap: new Map([[3, osc(1)]]), destMap: new Map([[4, salida(1)]]) };
  assert.deepEqual(clavijasDe(r, true), [audio(osc(1), salida(1))]);
  assert.deepEqual(clavijasDe(undefined), []);
});

it('la vista va al lado de la ventana: a la derecha tumbado, encima de pie', () => {
  assert.deepEqual(libreAlLado({ x: 0, y: 0, w: 764, h: 324 }, { x: 12, y: 12, w: 300, h: 300 }), { x: 312, y: 0, w: 452, h: 324 });
  assert.deepEqual(libreAlLado({ x: 0, y: 0, w: 390, h: 780 }, { x: 12, y: 400, w: 340, h: 368 }), { x: 0, y: 0, w: 390, h: 400 });
});

describe('con el sistema que duerme módulos de verdad', () => {
  const rutas = [panel5AudioBlueprint, panel6ControlBlueprint].map(p => ({ ...compilePanelBlueprintMappings(p), connections: {} }));
  const [_panel3Routing, _panel6Routing] = rutas;
  const app = { _panel3Routing, _panel6Routing };
  // Azar con semilla: si falla, falla siempre
  let semilla = 7;
  const azar = (n) => { semilla = (semilla * 48271) % 2147483647; return semilla % n; };

  it('lo que duerme no tiene de dónde sacar nada, y lo que se oye no duerme: 300 patches al azar', () => {
    globalThis.document ??= { hidden: false };
    const dm = new DormancyManager(app);
    // Sin los módulos de verdad delante, vale lo que apunta
    dm._findModule = () => ({});
    dm._enabled = true;
    const vistos = new Set();
    for (let vez = 0; vez < 300; vez++) {
      for (const ruta of rutas) {
        const [filas, columnas] = [[...ruta.sourceMap.keys()], [...ruta.destMap.keys()]];
        ruta.connections = Object.fromEntries(Array.from({ length: 1 + azar(8) }, () => [`${filas[azar(filas.length)]}:${columnas[azar(columnas.length)]}`, {}]));
      }
      dm.updateAllStates();
      const clavijas = [...clavijasDe(_panel3Routing, true), ...clavijasDe(_panel6Routing)];
      const { paneles } = arbolDe({ clavijas, duerme: id => dm.isDormant(id), canales: abiertos });
      for (const m of paneles.flatMap(p => p.modulos)) {
        vistos.add(m.estado);
        const pines = JSON.stringify(rutas.map(r => Object.keys(r.connections)));
        if (m.estado === 'duerme') {
          assert.deepEqual(m.llega, [], `${m.id} duerme y se oye: ${pines}`);
          // De un canal al que no le entra nada se puede sacar un pin, y no lleva nada
          if (m.sale.length) assert.ok(m.id.startsWith('salida/') && !m.entra.some(c => c.por.kind === 'outputBus'), `${m.id} duerme y alguien lo usa: ${pines}`);
        }
        if (m.estado === 'suelto') assert.deepEqual(m.duerme.filter(d => dm._moduleStates.has(d)), [], `${m.id}: suelto, y debería dormir: ${pines}`);
      }
    }
    assert.deepEqual([...vistos].sort(), ['duerme', 'marcha', 'sinSenal']);
  });
});
