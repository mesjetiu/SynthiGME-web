/**
 * La regleta en el multicanal de Linux (regleta/sistema.js): cada enchufe es una toma del sistema, y se une con las tarjetas y
 * los programas abiertos. Lo del sistema, en tests/electron/patchbay.test.js.
 */
import { beforeEach, describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { JSDOM } from 'jsdom';
import '../mocks/localStorage.mock.js';

const dom = new JSDOM('<!DOCTYPE html><html lang="es"><body></body></html>');
globalThis.window = dom.window;
for (const k of ['document', 'HTMLElement', 'CustomEvent']) globalThis[k] = dom.window[k];
const { AudioSettingsModal } = await import('../../src/assets/js/ui/audioSettingsModal.js');
const { UndoRedoManager } = await import('../../src/assets/js/state/undoRedoManager.js');
const { ENCHUFES, enchufeDe } = await import('../../src/assets/js/regleta/enchufes.js');
const { Conexiones } = await import('../../src/assets/js/regleta/conexiones.js');
const { Sistema, tomaDe } = await import('../../src/assets/js/regleta/sistema.js');
const { TOMAS } = await import('../../src/assets/js/multicanal.js');
const { setLocale } = await import('../../src/assets/js/i18n/index.js');
await setLocale('es');

const sitios = (id, puertos) => puertos.map(p => ({ id: `${id}:${p}`, puerto: p, canal: '' }));
const ALTAVOCES = { id: 'altavoces', clase: 'tarjeta', nombre: 'Audio interno', sitios: sitios('altavoces', ['playback_FL', 'playback_FR']) };
const INTERFAZ = { id: 'interfaz', clase: 'tarjeta', nombre: 'Scarlett 18i20', sitios: sitios('interfaz', ['playback_AUX0', 'playback_AUX1', 'playback_AUX2']) };
const ARDOUR = { id: 'ardour', clase: 'programa', nombre: 'Ardour', sitios: sitios('ardour', ['audio 1/in', 'audio 2/in']) };
const FIREFOX = { id: 'firefox', clase: 'programa', nombre: 'Firefox', sitios: sitios('firefox', ['output_FL', 'output_FR']) };

let modal, conexiones, historial, cables, estado, mandado;
const llega = async (cambios) => { estado = { ...estado, ...cambios }; cables.llega(estado); await Promise.resolve(); };
beforeEach(async () => {
  localStorage.clear();
  historial = new UndoRedoManager();
  historial.init(() => ({}), () => {});
  modal = new AudioSettingsModal({ historial });
  modal.outputMode = 'multichannel';
  modal.updatePhysicalChannels(16, TOMAS.salidas, true);
  mandado = [];
  const nada = { unidos: [], quiere: [], elegido: null };
  estado = {
    vivo: true, salidas: [ALTAVOCES, ARDOUR], entradas: [FIREFOX],
    tomas: { ...Object.fromEntries(ENCHUFES.map(e => [tomaDe(e), nada])), 'Pan_1-4_L': { unidos: ['altavoces:playback_FL'], quiere: ['altavoces:playback_FL'], elegido: null } }
  };
  cables = {
    alCambiar(f) { this.llega = f; }, estado: async () => estado,
    poner: async (toma, lista) => { mandado.push([toma, lista]); await llega({ tomas: { ...estado.tomas, [toma]: { unidos: lista ?? [], quiere: lista ?? [], elegido: lista } } }); }
  };
  conexiones = new Conexiones({ modal, sistema: new Sistema({ cables, historial }) });
  await Promise.resolve();
});

const un = enchufeDe;
describe('La regleta con el sistema', () => {
  it('cada enchufe es su toma, por el nombre que tiene en PipeWire', () => {
    assert.deepEqual(['pan-1', 'out-3', 'send-4', 'in-2', 'return-1', 'mic-2'].map(id => tomaDe(un(id))), ['Pan_1-4_L', 'Out_3', 'Send_4', 'input_amp_2', 'Return_1', 'Mic_2']);
  });

  it('a los que salen, tarjetas y programas donde se puede entrar; a los que entran, de donde sale algo', () => {
    assert.deepEqual(conexiones.grupos(un('out-1')).map(g => [g.nombre, ...g.sitios.map(s => s.nombre)]),
      [['Audio interno', 'Altavoz izquierdo', 'Altavoz derecho'], ['Ardour', 'audio 1/in', 'audio 2/in']]);
    assert.deepEqual(conexiones.grupos(un('in-1')).map(g => [g.nombre, ...g.sitios.map(s => s.nombre)]), [['Firefox', 'L', 'R']]);
  });

  it('la etiqueta dice a dónde va, corto', async () => {
    assert.equal(conexiones.cinta(un('pan-1')), 'Altavoz izq.');
    assert.equal(conexiones.cinta(un('out-1')), '');
    await conexiones.unir(un('out-1'), 'ardour:audio 2/in');
    assert.equal(conexiones.cinta(un('out-1')), 'Ardour 2');
    assert.equal(conexiones.descripcion(un('out-1')), 'Ardour, audio 2/in');
    await llega({ salidas: [ALTAVOCES, INTERFAZ, ARDOUR] });
    await conexiones.unir(un('out-2'), 'interfaz:playback_AUX2');
    assert.equal(conexiones.cinta(un('out-2')), 'Scarlett 3', 'con dos tarjetas, por su nombre');
  });

  it('unir, llevar, desconectar y dejar como de serie; y deshacerlo', async () => {
    await conexiones.unir(un('pan-1'), 'ardour:audio 1/in');
    await conexiones.llevar(un('pan-1'), 'altavoces:playback_FL', 'altavoces:playback_FR');
    await conexiones.desconectar(un('pan-1'));
    await conexiones.deSerie(un('pan-1'));
    const pasos = [['altavoces:playback_FL', 'ardour:audio 1/in'], ['ardour:audio 1/in', 'altavoces:playback_FR'], [], null];
    assert.deepEqual(mandado, pasos.map(l => ['Pan_1-4_L', l]));
    mandado.length = 0;
    for (let i = 0; i < 4; i++) { historial.undo(); await Promise.resolve(); }
    assert.deepEqual(mandado, [[], pasos[1], pasos[0], null].map(l => ['Pan_1-4_L', l]));
  });

  it('lo que cambie en el sistema llega a quien mira', async () => {
    let veces = 0;
    const dejar = conexiones.escuchar(() => veces++);
    await llega({ salidas: [ALTAVOCES] });
    await new Promise(ok => setTimeout(ok, 5));
    assert.equal(veces, 1);
    dejar();
    await llega({ salidas: [] });
    await new Promise(ok => setTimeout(ok, 5));
    assert.equal(veces, 1);
  });

  it('si en la tabla va a la toma de otro, se ve eso; y de serie vuelve a la suya', () => {
    modal.ponerCruce('outputRouting', 0, 0, true);
    assert.deepEqual(conexiones.unidos(un('out-1')).map(s => s.nombre), ['Pan 1-4 L', 'Out 1']);
    conexiones.deSerie(un('out-1'));
    assert.equal(conexiones.porElSistema(un('out-1')), true);
  });

  it('sin pw-dump, o en estéreo, como en la tabla', async () => {
    await llega({ vivo: false });
    assert.equal(conexiones.cinta(un('out-1')), 'Out 1');
    await llega({ vivo: true });
    modal.outputMode = 'stereo';
    assert.equal(conexiones.porElSistema(un('out-1')), false);
  });
});
