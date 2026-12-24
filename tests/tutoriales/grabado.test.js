/** Lo que un paso pide al secuenciador: arrancarlo y pararlo, grabar un gesto o unas notas, y escribir nota a nota. */
import { describe, it, beforeEach, afterEach } from 'node:test';
import assert from 'node:assert/strict';
import { synthiDeFabrica } from './comun.js';
import { Metas, esDelSecuenciador, metasDe } from '../../src/assets/js/tutoriales/metas.js';
import { tutorialDe } from '../../src/assets/js/tutoriales/catalogo.js';
import { Guia } from '../../src/assets/js/tutoriales/guia.js';
import { grabar, marcaDe, pistaDe } from '../../src/assets/js/tutoriales/grabado.js';
import { pulsados } from '../../src/assets/js/core/pulsados.js';

let s, sec, metas;
beforeEach(() => { localStorage.clear(); s = synthiDeFabrica(); sec = s.app._sequencerModule; metas = new Metas(s.app, s.vista); });
afterEach(() => metas.quitar());
const toque = (b) => pulsados.toque(`boton/${b}`);
const guarda = (nota) => s.mandos.get('teclado/upper/retenida').poner(`${nota}/100`);

describe('Tutoriales: el transporte del secuenciador', () => {
  it('parar, adelante y atrás, se pulse donde se pulse', () => {
    for (const [marcha, boton] of [['forward', 'runForward'], ['stop', 'stop'], ['reverse', 'runReverse']]) {
      assert.ok(metas.existe({ marcha }));
      assert.equal(metas.hecho({ marcha }), false, marcha);
      assert.deepEqual(metas.ahora({ marcha }), { pulsa: `boton/${boton}` });
      sec.pressButton(boton);
      assert.equal(metas.hecho({ marcha }), true, marcha);
    }
    assert.equal(metas.existe({ marcha: 'volando' }), false);
  });

  it('Atrás lo deja donde estaba, y lo grabado también', async () => {
    const tutorial = { id: 'x', version: 1, pasos: [{ id: 'uno', meta: { graba: 'notas', n: 2, toca: [60, 62] } }, { id: 'dos', meta: { marcha: 'forward' } }] };
    const guia = new Guia({ tutorial, metas, leer: s.leer, poner: s.poner, fabrica: s.fabrica });
    toque('runForward');
    await guia.empezar();
    assert.equal(sec.marcha.transporte, 0, 'se empieza parado');
    metas.hacer(guia.meta);
    await guia.siguiente();
    toque('runForward');
    guia.comprobar();
    assert.equal(guia.cumplido, true);
    await guia.repetir();
    assert.deepEqual([sec.marcha.transporte, pistaDe(sec).length > 0, guia.cumplido], [0, true, false]);
    await guia.atras();
    assert.equal(pistaDe(sec).length, 0);
  });

  it('un paso de arrancar, grabar y parar no se da por hecho a medias, aunque se empiece parado', async () => {
    const tutorial = { id: 'x', version: 1, pasos: [{ id: 'uno', meta: [{ pulsa: 'boton/runForward' }, { graba: 'notas', n: 2, toca: [60, 62] }, { marcha: 'stop' }] }] };
    const guia = new Guia({ tutorial, metas, leer: s.leer, poner: s.poner, fabrica: s.fabrica });
    await guia.empezar();
    toque('runForward');
    guia.comprobar();
    metas.hacer(guia.metasDelPaso[1]);
    guia.comprobar();
    assert.deepEqual([guia.parte, guia.cumplido], [2, false]);
    toque('stop');
    guia.comprobar();
    assert.equal(guia.cumplido, true);
    toque('runForward');
    guia.comprobar();
    assert.deepEqual([guia.cumplido, guia.rotos], [true, []], 'arrancarlo después no estropea nada');
  });

  it('acabada la memoria hacia delante se avisa; al principio, yendo hacia atrás, no', () => {
    sec.marcha = { paso: 1023, transporte: 1, desborde: true };
    assert.equal(metas.sinMemoria, true);
    sec.marcha = { paso: 0, transporte: 2, desborde: true };
    assert.equal(metas.sinMemoria, false);
  });
});

describe('Tutoriales: lo que se graba', () => {
  it('un gesto: que se note en voltios, y que dure', () => {
    const meta = { graba: 'gesto', cuanto: 2, pasos: 30, con: 'joystick/left/y' };
    assert.ok(metas.existe(meta));
    assert.equal(metas.existe({ ...meta, con: 'joystick/medio/y' }), false);
    grabar(sec, { graba: 'gesto', cuanto: 1 });
    assert.equal(metas.hecho(meta), false, 'demasiado corto de voltios');
    metas.hacer(meta);
    assert.equal(metas.hecho(meta), true);
    assert.equal(metas.hecho({ ...meta, pasos: 200 }), false);
  });

  it('unas notas: cuentan las que empiezan, no lo que duran', () => {
    metas.hacer({ graba: 'notas', n: 3, toca: [60, 60, 64] });
    assert.equal(metas.hecho({ graba: 'notas', n: 3 }), true, 'la repetida también cuenta: se ha soltado en medio');
    assert.equal(metas.hecho({ graba: 'notas', n: 4 }), false);
  });

  it('brilla lo que hay que tocar: parado, el botón; en marcha, el joystick, las teclas o el visor', () => {
    const [gesto, notas, azar] = [{ graba: 'gesto', con: 'joystick/left/y' }, { graba: 'notas', toca: [60] }, { graba: 'gesto' }];
    for (const m of [gesto, notas, azar]) assert.deepEqual(metas.ahora(m), { pulsa: 'boton/runForward' });
    toque('runForward');
    assert.deepEqual([metas.ahora(gesto).mover, metas.ahora(notas).pulsa, metas.ahora(azar).mira], ['joystick/left/y', 'tecla/upper', 'secuenciador/visor']);
  });
});

describe('Tutoriales: escribir nota a nota', () => {
  const meta = { escribe: [60, 64, 64] };
  /** Lo que hace Step Forward con la palanca abajo. */
  const escribe = (nota) => { guarda(nota); toque('stepForward'); grabar(sec, { escribe: [nota], desde: sec.marcha.paso }, 9); };

  it('se turnan la tecla y el botón; la nota larga es solo el botón', () => {
    assert.deepEqual(metas.ahora(meta), { pulsa: 'tecla/upper/60' });
    guarda(60);
    assert.deepEqual(metas.ahora(meta), { pulsa: 'boton/stepForward' });
    escribe(60);
    assert.deepEqual(metas.ahora(meta), { pulsa: 'tecla/upper/64' });
    escribe(64);
    assert.deepEqual([metas.ahora(meta), metas.hecho(meta)], [{ pulsa: 'boton/stepForward' }, false]);
    escribe(64);
    assert.equal(metas.hecho(meta), true);
  });

  it('una nota que no era se dice; ir por buen camino, no', () => {
    escribe(60);
    assert.equal(metas.otraNota(meta), false);
    escribe(65);
    assert.equal(metas.otraNota(meta), true);
  });

  it('vale con el teclado afinado para el secuenciador, un poco por debajo del 9', () => {
    s.mandos.get('teclado/upper/pitchSpread').poner(8.89);
    const alta = { escribe: [96] };
    metas.hacer(alta);
    assert.equal(metas.hecho(alta), true);
    assert.equal(metas.hecho({ escribe: [95] }), false);
  });

  it('lo del final de la escritura no borra lo de antes ni las llaves de las otras pistas', () => {
    metas.hacer({ escribe: [60, 62] });
    metas.hacer({ escribe: [64], desde: 3 });
    assert.equal(metas.hecho({ escribe: [60, 62, 64] }), true);
  });
});

it('la vista va sola con la luz en los pasos de manejar el secuenciador, y en los demás no', () => {
  const solos = (id) => tutorialDe(id).pasos.filter(p => metasDe(p).some(esDelSecuenciador)).map(p => p.id);
  assert.deepEqual(solos('graba-una-melodia'), ['tocar', 'escuchar', 'despacio']);
  assert.deepEqual(solos('teclado-altura'), []);
});

describe('Tutoriales: llegar a un paso, marcarlo y grabar otra pista', () => {
  it('brilla el botón que acerca al paso, y solo cuenta parado', () => {
    const meta = { paso: 7 };
    toque('runForward');
    assert.deepEqual(metas.ahora(meta), { pulsa: 'boton/stop' });
    for (const [paso, boton] of [[3, 'stepForward'], [9, 'stepReverse'], [300, 'resetSequence']]) {
      sec.ponerMarcha({ paso, transporte: 0, desborde: false });
      assert.deepEqual(metas.ahora(meta), { pulsa: `boton/${boton}` });
      assert.equal(metas.hecho(meta), false);
    }
    metas.hacer(meta);
    assert.equal(metas.hecho(meta), true);
  });

  it('la marca de la llave 4, en su paso y en ninguno de antes, sin tocar las notas', () => {
    const meta = { marca: 4, en: 8 };
    grabar(sec, { escribe: [60, 62, 64] });
    const antes = pistaDe(sec);
    sec.ponerMarcha({ paso: 7, transporte: 0, desborde: false });
    assert.deepEqual(metas.ahora(meta), { pulsa: 'boton/stepForward' });
    metas.hacer({ marca: 4, en: 5 });
    assert.deepEqual([metas.hecho(meta), metas.marcaDeMas(meta)], [false, true]);
    metas.hacer(meta);
    assert.deepEqual([metas.hecho(meta), metas.marcaDeMas(meta), marcaDe(sec, 4)], [true, false, 8]);
    assert.deepEqual(pistaDe(sec), antes);
  });

  it('un gesto en la pista B no toca la A', () => {
    grabar(sec, { graba: 'notas', toca: [60, 62] });
    const antes = JSON.stringify(pistaDe(sec));
    const meta = { graba: 'gesto', pista: 'B', cuanto: 1.5, pasos: 40, con: 'joystick/left/y' };
    assert.equal(metas.hecho(meta), false);
    metas.hacer(meta);
    assert.deepEqual([metas.hecho(meta), JSON.stringify(pistaDe(sec))], [true, antes]);
  });
});
