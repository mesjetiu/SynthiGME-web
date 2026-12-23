/** Por dónde va un tutorial: avanzar a mano, volver atrás, repetir, reponer lo estropeado y seguir otro día. */
import { describe, it, beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import { synthiDeFabrica } from './comun.js';
import { Metas } from '../../src/assets/js/tutoriales/metas.js';
import { Guia } from '../../src/assets/js/tutoriales/guia.js';
import { tutorialDe } from '../../src/assets/js/tutoriales/catalogo.js';

const tutorial = tutorialDe('primer-sonido');

describe('Tutoriales: la guía', () => {
  let s, metas, guia, avisos;
  const nueva = () => new Guia({ tutorial, metas, leer: s.leer, poner: s.poner, fabrica: s.fabrica, alCambiar: () => { avisos++; } });
  const hacer = () => { metas.hacer(guia.paso.meta); guia.comprobar(); };
  const valor = (clave) => s.mandos.get(clave).leer();
  const pines = () => s.app.largeMatrixAudio.pinesPuestos().length;
  const hasta = async (n) => { while (guia.i < n) { hacer(); await guia.siguiente(); } };

  beforeEach(async () => {
    localStorage.clear();
    avisos = 0;
    s = synthiDeFabrica();
    metas = new Metas(s.app);
    guia = nueva();
  });

  it('empieza con el Synthi de fábrica, tuviera lo que tuviera', async () => {
    s.mandos.get('osc/4/sawtoothLevel').poner(0.8);
    s.app.largeMatrixAudio.ponerPin(3, 3);
    await guia.empezar();
    assert.deepEqual(s.leer().modules, s.fabrica.modules);
  });

  it('hecho el paso, no avanza solo', async () => {
    await guia.empezar();
    hacer();
    guia.comprobar();
    assert.deepEqual([guia.i, guia.cumplido], [0, true]);
    await guia.siguiente();
    assert.deepEqual([guia.i, guia.cumplido], [1, false]);
  });

  it('solo avisa cuando cambia algo de lo que se cuenta', async () => {
    await guia.empezar();
    avisos = 0;
    assert.equal(guia.comprobar(), false);
    s.mandos.get('osc/1/sineLevel').poner(0.1);
    assert.equal(guia.comprobar(), false);
    assert.equal(avisos, 0);
    s.mandos.get('osc/1/sineLevel').poner(0.5);
    assert.equal(guia.comprobar(), true);
    assert.equal(avisos, 1);
  });

  it('Atrás deja el Synthi como al empezar el paso anterior', async () => {
    await guia.empezar();
    await hasta(2);
    hacer();
    assert.equal(pines(), 1);
    await guia.atras();
    assert.deepEqual([guia.i, guia.cumplido, pines(), valor('salida/1/power')], [1, false, 0, false]);
    assert.equal(valor('osc/1/sineLevel'), 0.6, 'lo del primero sigue');
    await guia.atras();
    await guia.atras();
    assert.deepEqual([guia.i, valor('osc/1/sineLevel')], [0, 0]);
  });

  it('Repetir el paso quita lo hecho en él, y también lo que se haya tocado de más', async () => {
    await guia.empezar();
    await hasta(1);
    hacer();
    s.mandos.get('ruido/1/level').poner(9);
    await guia.repetir();
    assert.deepEqual([guia.i, guia.cumplido, pines()], [1, false, 0]);
    assert.deepEqual(s.leer().modules.noise, s.fabrica.modules.noise);
    assert.equal(valor('osc/1/sineLevel'), 0.6);
  });

  it('en el último, Siguiente acaba, y Atrás vuelve a él sin tocar nada', async () => {
    await guia.empezar();
    await hasta(4);
    hacer();
    const antes = s.leer().modules;
    await guia.siguiente();
    assert.ok(guia.fin);
    await guia.atras();
    assert.deepEqual([guia.fin, guia.i, guia.cumplido], [false, 4, true]);
    assert.deepEqual(s.leer().modules, antes);
  });

  it('dice qué se ha estropeado de los pasos de antes, y lo repone', async () => {
    await guia.empezar();
    await hasta(4);
    s.app.largeMatrixAudio.volver([]);
    s.mandos.get('salida/1/level').poner(0);
    guia.comprobar();
    assert.deepEqual(guia.rotos.map(p => p.id), ['subir-fader', 'pin-salida']);
    guia.reponer();
    assert.deepEqual([guia.rotos, pines(), valor('salida/1/level')], [[], 1, 6]);
  });

  it('lo hecho y deshecho en el mismo paso sigue contando como hecho, y se avisa', async () => {
    await guia.empezar();
    hacer();
    s.mandos.get('osc/1/sineLevel').poner(0);
    guia.comprobar();
    assert.deepEqual([guia.cumplido, guia.rotos.map(p => p.id)], [true, ['subir-seno']]);
  });

  it('jugar cuenta hacia los dos lados y volver al sitio no lo deshace', async () => {
    for (const a of [4.8, 5.2]) {
      guia = nueva();
      await guia.empezar();
      await hasta(4);
      s.mandos.get('osc/1/frequency').poner(5.05);
      guia.comprobar();
      assert.equal(guia.cumplido, false);
      s.mandos.get('osc/1/frequency').poner(a);
      guia.comprobar();
      assert.equal(guia.cumplido, true, String(a));
      s.mandos.get('osc/1/frequency').poner(5);
      guia.comprobar();
      assert.deepEqual([guia.cumplido, guia.rotos], [true, []]);
    }
  });

  it('un pin donde no era: dice dónde ha caído, hasta que esté el bueno', async () => {
    await guia.empezar();
    await hasta(1);
    assert.equal(guia.pinPerdido(), null);
    s.app.largeMatrixAudio.ponerPin(24, 37);
    assert.deepEqual(guia.pinPerdido(), { fila: 91, columna: 37 });
    hacer();
    assert.equal(guia.pinPerdido(), null);
  });

  it('cambiando el Synthi no atiende a nada', async () => {
    await guia.empezar();
    await hasta(1);
    const va = guia.atras();
    assert.equal(guia.ocupada, true);
    assert.equal(guia.comprobar(), false);
    await guia.siguiente();
    await va;
    assert.deepEqual([guia.i, guia.ocupada], [0, false]);
  });

  it('si no se puede poner un estado, se dice y no se queda ocupada', async () => {
    guia = new Guia({ tutorial, metas, leer: s.leer, poner: async () => { throw new Error('no'); }, fabrica: s.fabrica });
    await assert.rejects(guia.empezar(), /no/);
    assert.equal(guia.ocupada, false);
  });

  describe('seguir otro día', () => {
    let apunte;
    beforeEach(async () => {
      await guia.empezar();
      await hasta(3);
      s.mandos.get('ruido/1/level').poner(7);
      apunte = JSON.parse(JSON.stringify(guia.apunte()));
      s = synthiDeFabrica();
      metas = new Metas(s.app);
      guia = nueva();
    });

    it('en el mismo paso y con el Synthi igual, y Atrás funciona aunque no haya foto', async () => {
      await guia.empezar(apunte);
      assert.equal(guia.paso.id, 'subir-fader');
      assert.equal(valor('ruido/1/level'), 7);
      await guia.atras();
      assert.deepEqual([guia.i, valor('osc/1/sineLevel'), pines(), valor('salida/1/power')], [2, 0.6, 1, false]);
    });

    it('si el tutorial ha cambiado de versión, se rehace desde fábrica', async () => {
      await guia.empezar({ ...apunte, version: 0 });
      assert.equal(guia.paso.id, 'subir-fader');
      assert.notEqual(valor('ruido/1/level'), 7);
      assert.deepEqual([valor('osc/1/sineLevel'), pines(), valor('salida/1/power')], [0.6, 1, true]);
    });

    it('si el paso ya no existe, desde el principio', async () => {
      await guia.empezar({ ...apunte, paso: 'uno-que-no-esta' });
      assert.equal(guia.i, 0);
      assert.deepEqual(s.leer().modules, s.fabrica.modules);
    });
  });
});
