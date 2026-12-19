/**
 * Ajustes de la vista general (utils/muebleState.js): mueble o plana, y la
 * inclinación del pupitre, guardados en localStorage y avisados con eventos.
 */
import { describe, it, beforeEach } from 'node:test';
import assert from 'node:assert/strict';

const guardado = new Map();
globalThis.localStorage = {
  getItem: (k) => (guardado.has(k) ? guardado.get(k) : null),
  setItem: (k, v) => guardado.set(k, String(v)),
  removeItem: (k) => guardado.delete(k),
  clear: () => guardado.clear()
};
const avisos = [];
globalThis.document = { dispatchEvent: (e) => avisos.push(e) };
if (typeof globalThis.CustomEvent === 'undefined') {
  globalThis.CustomEvent = class extends Event {
    constructor(type, opts = {}) { super(type); this.detail = opts.detail; }
  };
}

const estado = await import('../../src/assets/js/utils/muebleState.js');
const { STORAGE_KEYS } = await import('../../src/assets/js/utils/constants.js');

describe('muebleState', () => {
  beforeEach(() => { guardado.clear(); avisos.length = 0; });

  it('por defecto, la vista de mueble con el pupitre a 40°', () => {
    assert.equal(estado.getVistaGeneral(), 'mueble');
    assert.equal(estado.isVistaMueble(), true);
    assert.equal(estado.getInclinacionPupitre(), 40);
    assert.equal(estado.INCLINACION_POR_DEFECTO, 40);
  });

  it('la vista se guarda, se avisa y sobrevive a releerla', () => {
    assert.equal(estado.setVistaGeneral('plana'), true);
    assert.equal(guardado.get(STORAGE_KEYS.VISTA_GENERAL), 'plana');
    assert.equal(estado.getVistaGeneral(), 'plana');
    assert.equal(avisos.at(-1).type, 'synth:vistaChange');
    assert.deepEqual(avisos.at(-1).detail, { vista: 'plana' });
    // Repetir el mismo valor no vuelve a avisar
    estado.setVistaGeneral('plana');
    assert.equal(avisos.length, 1);
  });

  it('una vista desconocida no se guarda, y lo guardado roto cae en la de mueble', () => {
    assert.equal(estado.setVistaGeneral('3d'), false);
    assert.equal(guardado.has(STORAGE_KEYS.VISTA_GENERAL), false);
    guardado.set(STORAGE_KEYS.VISTA_GENERAL, 'basura');
    assert.equal(estado.getVistaGeneral(), 'mueble');
  });

  it('la inclinación se guarda recortada a sus límites y se avisa', () => {
    assert.equal(estado.setInclinacionPupitre(55), 55);
    assert.equal(guardado.get(STORAGE_KEYS.INCLINACION_PUPITRE), '55');
    assert.equal(estado.getInclinacionPupitre(), 55);
    assert.equal(avisos.at(-1).type, 'synth:inclinacionChange');
    assert.equal(estado.setInclinacionPupitre(999), 70);
    guardado.set(STORAGE_KEYS.INCLINACION_PUPITRE, 'nada');
    assert.equal(estado.getInclinacionPupitre(), 40);
  });

  it('la luz del armario: un 70 % por defecto, recortada a sus límites, y se avisa', () => {
    assert.equal(estado.getLuzArmario(), 70);
    assert.equal(estado.setLuzArmario(55.4), 55);
    assert.equal(guardado.get(STORAGE_KEYS.LUZ_ARMARIO), '55');
    assert.equal(avisos.at(-1).type, 'synth:luzArmarioChange');
    assert.deepEqual(avisos.at(-1).detail, { luz: 55 });
    assert.equal(estado.setLuzArmario(500), 100);
    assert.equal(estado.setLuzArmario(0), 40);
    guardado.set(STORAGE_KEYS.LUZ_ARMARIO, 'nada');
    assert.equal(estado.getLuzArmario(), 70);
  });

  it('inclinacionDePanel: solo los del pupitre, y solo en la vista de mueble', () => {
    estado.setInclinacionPupitre(30);
    assert.equal(estado.inclinacionDePanel('panel-5'), 30);
    assert.equal(estado.inclinacionDePanel('panel-output'), 30);
    assert.equal(estado.inclinacionDePanel('panel-1'), 0);
    estado.setVistaGeneral('plana');
    assert.equal(estado.inclinacionDePanel('panel-5'), 0);
  });

  it('modo de trabajo: zoom por defecto; lo elegido se guarda, se avisa y se respeta', () => {
    assert.equal(estado.getModoTrabajo(), 'zoom');
    assert.equal(estado.isModoZoom(), true);
    assert.equal(estado.setModoTrabajo('pip'), true);
    assert.equal(guardado.get(STORAGE_KEYS.MODO_TRABAJO), 'pip');
    assert.equal(estado.isModoZoom(), false);
    assert.equal(avisos.at(-1).type, 'synth:modoTrabajoChange');
    assert.deepEqual(avisos.at(-1).detail, { modo: 'pip' });
    estado.setModoTrabajo('pip');
    assert.equal(avisos.length, 1);
    assert.equal(estado.setModoTrabajo('lupa'), false);
    guardado.set(STORAGE_KEYS.MODO_TRABAJO, 'basura');
    assert.equal(estado.getModoTrabajo(), 'zoom');
  });

  it('modo zoom: con todo a la vista, la perspectiva de Ajustes; aplanado, pupitre a 0° y toda la luz', () => {
    estado.setInclinacionPupitre(55);
    estado.setLuzArmario(60);
    estado.setModoTrabajo('pip');
    estado.setAplanado(1);
    // En el modo PiP el aplanado no cuenta
    assert.equal(estado.getInclinacionEfectiva(), 55);
    assert.equal(estado.getLuzEfectiva(), 60);
    assert.equal(estado.isMueblePlano(), false);
    estado.setModoTrabajo('zoom');
    estado.setAplanado(0);
    assert.equal(estado.getInclinacionEfectiva(), 55);
    assert.equal(estado.getLuzEfectiva(), 60);
    assert.equal(estado.inclinacionDePanel('panel-5'), 55);
    assert.equal(estado.isMueblePlano(), false);
    estado.setAplanado(0.5);
    assert.equal(estado.getInclinacionEfectiva(), 27.5);
    assert.equal(estado.getLuzEfectiva(), 80);
    estado.setAplanado(7);
    assert.equal(estado.getAplanado(), 1, 'recortado');
    assert.equal(estado.getInclinacionEfectiva(), 0);
    assert.equal(estado.getLuzEfectiva(), 100);
    assert.equal(estado.isMueblePlano(), true);
    // Lo elegido en Ajustes se conserva
    assert.equal(estado.getInclinacionPupitre(), 55);
    assert.equal(estado.getLuzArmario(), 60);
    estado.setAplanado(0);
  });

  it('el aplanado avisa solo cuando cambia y no se guarda', () => {
    estado.setAplanado(0);
    avisos.length = 0;
    estado.setAplanado(0.25);
    estado.setAplanado(0.25);
    assert.equal(avisos.length, 1);
    assert.equal(avisos[0].type, 'synth:aplanadoChange');
    assert.deepEqual(avisos[0].detail, { aplanado: 0.25 });
    assert.equal(guardado.size, 0);
    estado.setAplanado(0);
  });

  it('la animación del aplanado: avisa al empezar, avanza sin avisos y acaba con un aviso', () => {
    estado.setModoTrabajo('zoom');
    estado.setAplanado(0);
    avisos.length = 0;
    estado.empezarTransicionAplanado(1, { duracion: 360, inicio: 1000 });
    assert.equal(avisos.length, 1);
    assert.equal(avisos[0].type, 'synth:aplanadoTransicion');
    assert.deepEqual(avisos[0].detail, { desde: 0, hasta: 1, inicio: 1000, duracion: 360 });
    assert.equal(estado.isAplanadoEnTransicion(), true);
    assert.equal(estado.getAplanadoObjetivo(), 1);
    // Cada fotograma, sin avisos (las piezas se mueven solas en el compositor)
    estado.avanzarAplanado(0.4);
    estado.avanzarAplanado(1);
    assert.equal(avisos.length, 1);
    assert.equal(estado.getAplanado(), 1);
    // Aun a 1, mientras dura la animación no cuenta como plano
    assert.equal(estado.isMueblePlano(), false);
    // Al acabar, un aviso aunque el valor ya fuera el final (rehace la hoja una vez)
    estado.setAplanado(1);
    assert.equal(avisos.length, 2);
    assert.equal(avisos[1].type, 'synth:aplanadoChange');
    assert.equal(estado.isAplanadoEnTransicion(), false);
    assert.equal(estado.isMueblePlano(), true);
    estado.setAplanado(0);
    estado.setModoTrabajo('pip');
  });

  it('dar la vuelta a medias: la nueva animación sale de donde iba la otra', () => {
    estado.setModoTrabajo('zoom');
    estado.setAplanado(0);
    estado.empezarTransicionAplanado(1, { duracion: 360, inicio: 0 });
    estado.avanzarAplanado(0.6);
    avisos.length = 0;
    estado.empezarTransicionAplanado(0, { duracion: 360, inicio: 200 });
    assert.deepEqual(avisos[0].detail, { desde: 0.6, hasta: 0, inicio: 200, duracion: 360 });
    assert.equal(estado.getAplanadoObjetivo(), 0);
    // Cortarla desde fuera (encajar, cambiar de modo): quieta en el valor dado
    estado.setAplanado(0);
    assert.equal(estado.isAplanadoEnTransicion(), false);
    assert.equal(estado.getAplanadoObjetivo(), 0);
    estado.setModoTrabajo('pip');
  });

  it('el punto de vista: solo cuenta en el modo zoom, y sin él se mira desde el centro', () => {
    estado.setModoTrabajo('zoom');
    const centro = estado.geometriaVista().g.origen.x;
    estado.setPuntoDeVista(700);
    assert.equal(estado.geometriaVista().g.origen.x, 700);
    assert.equal(estado.geometriaVista({ mira: null }).g.origen.x, centro);
    estado.setModoTrabajo('pip');
    assert.ok(estado.geometriaVista().g.origen.x > 1500);
    estado.setModoTrabajo('zoom');
    estado.setPuntoDeVista(NaN);
    assert.equal(estado.geometriaVista().g.origen.x, centro);
  });

  it('geometriaVista: en el modo zoom el armario no se mueve al aplanar y la caja es la del plano', () => {
    estado.setModoTrabajo('zoom');
    estado.setInclinacionPupitre(40);
    const p0 = estado.geometriaVista({ aplanado: 0 });
    const p1 = estado.geometriaVista({ aplanado: 1 });
    assert.equal(p0.g.inclinacion, 40);
    assert.equal(p1.g.inclinacion, 0);
    assert.equal(p1.g.margenX, p0.g.margenX);
    assert.deepEqual(p1.g.huecos['panel-2'], p0.g.huecos['panel-2']);
    assert.equal(p0.alto, p1.g.altoTotal);
    assert.ok(p1.g.altoTotal > p0.g.altoTotal, 'plano, el pupitre es más alto');
    estado.setModoTrabajo('pip');
    assert.equal(estado.geometriaVista().alto, undefined);
  });
});
