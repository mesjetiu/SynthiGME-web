/**
 * Los enchufes de la regleta: a qué tabla de Ajustes › Audio va cada uno (regleta/enchufes.js), qué dice su etiqueta y
 * cómo se une, se quita y se deshace (regleta/conexiones.js). Es la misma conexión que la de la tabla, no otra.
 */

import { beforeEach, describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { JSDOM } from 'jsdom';
import '../mocks/localStorage.mock.js';

const dom = new JSDOM('<!DOCTYPE html><html lang="es"><body></body></html>');
global.window = dom.window;
global.document = dom.window.document;
global.HTMLElement = dom.window.HTMLElement;
global.CustomEvent = dom.window.CustomEvent;

const { AudioSettingsModal } = await import('../../src/assets/js/ui/audioSettingsModal.js');
const { UndoRedoManager } = await import('../../src/assets/js/state/undoRedoManager.js');
const { ENCHUFES, cruceDe, enchufeDe, enchufesDe, tablaDe } = await import('../../src/assets/js/regleta/enchufes.js');
const { Conexiones, nombreDeEnchufe } = await import('../../src/assets/js/regleta/conexiones.js');
const { TOMAS } = await import('../../src/assets/js/multicanal.js');
const { STORAGE_KEYS } = await import('../../src/assets/js/utils/constants.js');
const { setLocale } = await import('../../src/assets/js/i18n/index.js');
await setLocale('es');

let modal, conexiones, historial, estado, avisos;
beforeEach(() => {
  localStorage.clear();
  avisos = [];
  estado = { mando: 0 };
  historial = new UndoRedoManager();
  historial.init(() => ({ ...estado }), (e) => { estado = { ...e }; });
  modal = new AudioSettingsModal({
    historial,
    onRoutingChange: (...a) => avisos.push(['out', ...a]),
    onStereoBusRoutingChange: (...a) => avisos.push(['pan', ...a]),
    onInputRoutingChange: (...a) => avisos.push(['in', ...a]),
    onMicRoutingChange: (...a) => avisos.push(['mic', ...a]),
    onMicDestinationChange: (...a) => avisos.push(['destino', ...a])
  });
  modal.updatePhysicalChannels(2, ['L', 'R']);
  conexiones = new Conexiones({ modal });
});
const con = (id) => enchufeDe(id);
const van = (id) => conexiones.unidos(con(id)).map(s => s.nombre);

describe('Los enchufes', () => {
  it('son los de las placas A, B y C, con su nombre', () => {
    assert.equal(ENCHUFES.length, 30);
    assert.deepEqual(['panel-a', 'panel-b', 'panel-c', 'panel-d'].map(p => enchufesDe(p).length), [12, 8, 10, 0]);
    assert.deepEqual(['pan-1', 'pan-4', 'out-8', 'send-1', 'return-4', 'in-3', 'mic-2'].map(id => nombreDeEnchufe(con(id))),
      ['Pan 1-4 L', 'Pan 5-8 R', 'Out 8', 'Send 1', 'Return 4', 'Input 3', 'Mic Amp 2']);
  });

  it('cada uno tiene en el multicanal una toma suya, y es la que le toca de serie', () => {
    modal.updatePhysicalChannels(16, TOMAS.salidas, true);
    for (const sale of [true, false]) {
      const suyos = ENCHUFES.filter(e => e.sale === sale);
      const tomas = sale ? TOMAS.salidas : TOMAS.entradas;
      assert.deepEqual(suyos.map(e => e.toma).sort((a, b) => a - b), tomas.map((_, i) => i));
      for (const e of suyos) {
        const puestos = tomas.map((_, i) => i).filter(i => modal.esDeSerie(tablaDe(e, true), ...cruceDe(e, i)));
        assert.deepEqual(puestos, [e.toma], e.id);
        assert.equal(conexiones.cinta(e), tomas[e.toma].replace(/_/g, ' '));
      }
    }
  });
});

describe('A dónde va cada uno', () => {
  it('de serie, en estéreo: las mezclas a los altavoces, las dos primeras entradas, y nada más', () => {
    assert.deepEqual(ENCHUFES.map(e => [e.id, conexiones.cinta(e)]).filter(([, c]) => c), [
      ['pan-1', 'Altavoz izq.'], ['pan-2', 'Altavoz dcho.'], ['pan-3', 'Altavoz izq.'], ['pan-4', 'Altavoz dcho.'],
      ['in-1', 'Entrada 1'], ['in-2', 'Entrada 2']
    ]);
    assert.equal(conexiones.descripcion(con('pan-1')), 'Altavoz izquierdo');
    assert.equal(conexiones.descripcion(con('out-1')), 'sin conectar');
  });

  it('unir y quitar cambian la tabla de Ajustes, la guardan y la aplican', () => {
    assert.equal(conexiones.unir(con('out-3'), '1'), true);
    assert.equal(modal.outputRouting[2][1], true);
    assert.equal(JSON.parse(localStorage.getItem(STORAGE_KEYS.AUDIO_ROUTING))[2][1], true);
    assert.deepEqual(avisos.at(-1), ['out', 2, [0, 1]]);
    assert.equal(conexiones.unir(con('out-3'), '1'), false, 'ya estaba');
    conexiones.quitar(con('out-3'), '1');
    assert.deepEqual(van('out-3'), []);
    // Al revés: en las entradas, el canal es la fila
    conexiones.unir(con('in-5'), '1');
    assert.equal(modal.inputRouting[1][4], true);
    assert.deepEqual(avisos.at(-1), ['in', 1, [0, 1, 0, 0, 1, 0, 0, 0]]);
  });

  it('lo que cambia en la tabla se ve aquí, con un solo aviso', async () => {
    modal.createEmbeddableContent();
    await new Promise(r => setTimeout(r, 5));
    let veces = 0;
    const dejar = conexiones.escuchar(() => veces++);
    modal.matrixContainer.querySelector('[title="Out 1 → R"]').click();
    modal.matrixContainer.querySelector('[title="Out 1 → L"]').click();
    await new Promise(r => setTimeout(r, 5));
    assert.equal(veces, 1);
    assert.deepEqual(van('out-1'), ['Altavoz izquierdo', 'Altavoz derecho']);
    conexiones.quitar(con('out-1'), '0');
    assert.equal(modal.matrixContainer.querySelector('[title="Out 1 → L"]').getAttribute('aria-pressed'), 'false');
    dejar();
  });

  it('la etiqueta dice los dos sitios, o el primero y cuántos más', () => {
    modal.updatePhysicalChannels(8);
    const e = con('out-1');
    const poner = (...canales) => { conexiones.desconectar(e); canales.forEach(c => conexiones.unir(e, String(c))); return conexiones.cinta(e); };
    assert.equal(poner(2), 'Tarjeta 3');
    assert.equal(poner(2, 4), 'Tarjeta 3+5');
    assert.equal(poner(0, 1, 2, 3), 'Tarjeta 1 +3');
    assert.equal(van('out-1')[0], 'Canal 1 (FL)');
    modal.updatePhysicalChannels(2, ['L', 'R']);
    conexiones.unir(e, '0');
    conexiones.unir(e, '1');
    assert.equal(conexiones.cinta(e), 'Altavoces');
  });

  it('desconectar y dejar como de serie, solo lo de ese enchufe', () => {
    conexiones.desconectar(con('pan-1'));
    assert.deepEqual([van('pan-1'), van('pan-3')], [[], ['Altavoz izquierdo']]);
    conexiones.unir(con('pan-1'), '1');
    conexiones.unir(con('out-2'), '0');
    conexiones.deSerie(con('pan-1'));
    assert.deepEqual([van('pan-1'), van('out-2')], [['Altavoz izquierdo'], ['Altavoz izquierdo']]);
  });
});

describe('MIC AMP', () => {
  it('de serie no se usa, y va al INPUT de su número; se elige otro, y se recuerda', () => {
    const mic = con('mic-2');
    assert.deepEqual(van('mic-2'), []);
    assert.equal(conexiones.destinoDe(mic), 1);
    conexiones.unir(mic, '0');
    assert.deepEqual(avisos.at(-1), ['mic', 0, [0, 1]]);
    conexiones.ponerDestino(mic, 6);
    assert.deepEqual(avisos.at(-1), ['destino', 1, 6]);
    assert.deepEqual(new AudioSettingsModal().micDestinos, [0, 6]);
    historial.undo();
    assert.equal(conexiones.destinoDe(mic), 1);
    historial.redo();
    conexiones.deSerie(mic);
    assert.deepEqual([van('mic-2'), conexiones.destinoDe(mic)], [[], 1]);
  });
});

describe('Deshacer', () => {
  it('cada cambio es un paso, y no mueve los mandos', () => {
    estado.mando = 5;
    historial.commitInteraction();
    conexiones.unir(con('out-1'), '0');
    estado.mando = 7;
    historial.commitInteraction();
    historial.undo();
    assert.deepEqual([estado.mando, van('out-1')], [5, ['Altavoz izquierdo']]);
    historial.undo();
    assert.deepEqual([estado.mando, van('out-1')], [5, []]);
    assert.equal(localStorage.getItem(STORAGE_KEYS.AUDIO_ROUTING), null, 'como si no se hubiera tocado nunca');
    historial.redo();
    assert.deepEqual(van('out-1'), ['Altavoz izquierdo']);
    historial.redo();
    assert.equal(estado.mando, 7);
  });

  it('desconectar varios de una vez es un solo paso, y reiniciar el panel también', () => {
    modal.updatePhysicalChannels(8);
    for (const c of '0123') conexiones.unir(con('out-1'), c);
    const antes = historial.undoCount;
    conexiones.desconectar(con('out-1'));
    assert.equal(historial.undoCount, antes + 1);
    modal.resetPanelRoutingToDefaults('panel-a');
    historial.undo();
    historial.undo();
    assert.equal(van('out-1').length, 4);
  });

  it('con otra tarjeta puesta, deshace lo de la suya y no toca esta', () => {
    conexiones.unir(con('out-1'), '0');
    modal.ponerTarjetaSalida('otra');
    assert.deepEqual(van('out-1'), ['Altavoz izquierdo'], 'la hereda');
    historial.undo();
    assert.deepEqual(van('out-1'), ['Altavoz izquierdo']);
    modal.ponerTarjetaSalida('default');
    assert.deepEqual(van('out-1'), []);
  });

  it('un paso de estos no se pierde al limpiar los que ya no cambian nada', () => {
    conexiones.unir(con('out-1'), '0');
    historial.corregir('x', (e) => { e.mando = 3; });
    assert.equal(historial.canUndo, true);
    historial.undo();
    assert.deepEqual(van('out-1'), []);
  });
});
