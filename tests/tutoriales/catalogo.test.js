/**
 * Todos los tutoriales del catálogo, recorridos de principio a fin sobre un Synthi de mentira: que lo que
 * señalan exista, que ningún paso venga ya hecho, que «Hazlo por mí» lo haga y que no falte un texto.
 * Uno nuevo queda cubierto con solo añadirlo al catálogo.
 */
import { describe, it, afterEach } from 'node:test';
import assert from 'node:assert/strict';
import { synthiDeFabrica } from './comun.js';
import { Metas, celdaDe, numerosDe } from '../../src/assets/js/tutoriales/metas.js';
import { Guia } from '../../src/assets/js/tutoriales/guia.js';
import { TUTORIALES } from '../../src/assets/js/tutoriales/catalogo.js';

const { default: es } = await import('../../src/assets/js/tutoriales/textos/es.js');
const { oscillatorConfig } = await import('../../src/assets/js/configs/index.js');
const LOG = 'synthigme-fader-linear-response';

describe('Tutoriales: el catálogo', () => {
  afterEach(() => localStorage.clear());

  it('los nombres no se repiten, ni los de los pasos de uno', () => {
    assert.equal(new Set(TUTORIALES.map(t => t.id)).size, TUTORIALES.length);
    for (const t of TUTORIALES) {
      assert.equal(new Set(t.pasos.map(p => p.id)).size, t.pasos.length, t.id);
      assert.ok(t.version >= 1 && t.minutos >= 1 && t.categoria, t.id);
    }
  });

  for (const lineal of [true, false]) {
    for (const tutorial of TUTORIALES) {
      it(`«${tutorial.id}» se recorre entero, con los faders ${lineal ? 'lineales' : 'logarítmicos'}`, async () => {
        localStorage.setItem(LOG, String(lineal));
        const { app, leer, poner, fabrica } = synthiDeFabrica();
        const metas = new Metas(app);
        const guia = new Guia({ tutorial, metas, leer, poner, fabrica });
        await guia.empezar();
        for (const [i, paso] of tutorial.pasos.entries()) {
          assert.equal(guia.paso, paso);
          assert.ok(metas.existe(paso.meta), `${paso.id}: no hay lo que pide`);
          guia.comprobar();
          assert.equal(guia.cumplido, false, `${paso.id} ya viene hecho`);
          metas.hacer(paso.meta);
          guia.comprobar();
          assert.equal(guia.cumplido, true, `${paso.id}: «Hazlo por mí» no lo hace`);
          assert.deepEqual(guia.rotos, [], `${paso.id} estropea uno de antes`);
          await guia.siguiente();
          assert.equal(guia.fin, i === tutorial.pasos.length - 1);
        }
      });
    }
  }

  it('lo que piden cabe en el recorrido del mando', () => {
    for (const t of TUTORIALES) for (const { id, meta } of t.pasos) {
      if (meta.pin || 'es' in meta) continue;
      const { mandos } = synthiDeFabrica();
      const mando = mandos.get(meta.mando ?? meta.mover);
      const valores = [...(meta.entre ?? []), ...(meta.log?.entre ?? []), meta.poner, meta.log?.poner, meta.de, meta.a].filter(v => v !== undefined);
      for (const v of valores) {
        mando.poner(v);
        assert.ok(Math.abs(mando.leer() - v) < 1e-9, `${id}: el mando no llega a ${v}`);
      }
    }
  });

  it('el Synthi de mentira tiene los recorridos de los osciladores de verdad', () => {
    const { mandos } = synthiDeFabrica();
    const knobs = oscillatorConfig.defaults?.knobs ?? oscillatorConfig.knobs;
    for (const [k, clave] of [['sineLevel', 'osc/1/sineLevel'], ['frequency', 'osc/1/frequency']]) {
      const m = mandos.get(clave);
      m.poner(999);
      assert.equal(m.leer(), knobs[k].max, k);
    }
  });

  it('no falta ni sobra un texto', () => {
    assert.deepEqual(Object.keys(es.tutoriales), TUTORIALES.map(t => t.id));
    for (const t of TUTORIALES) {
      const x = es.tutoriales[t.id];
      for (const k of ['titulo', 'portada', 'aviso']) assert.ok(x[k], `${t.id}: ${k}`);
      for (const k of ['titulo', 'texto', 'dato']) assert.ok(x.fin[k], `${t.id}: fin.${k}`);
      assert.deepEqual(Object.keys(x.pasos), t.pasos.map(p => p.id));
      for (const { id, meta } of t.pasos) {
        for (const k of ['titulo', 'nombre', 'donde', 'raton', 'dedo', 'hecho']) assert.ok(x.pasos[id][k], `${t.id}/${id}: ${k}`);
        // Los números de un pin los pone la matriz: ni escritos a mano, ni huecos donde no hay pin
        const huecos = Object.values(x.pasos[id]).join(' ').match(/\{\w+\}/g) ?? [];
        assert.deepEqual([...new Set(huecos)].sort(), meta.pin ? ['{columna}', '{fila}'] : [], `${t.id}/${id}`);
      }
    }
  });
});

describe('Tutoriales: los pines', () => {
  it('el oscilador 1 al canal 1 es la fila 91, columna 36 de la serigrafía', () => {
    const p = celdaDe(['audio', { osc: 1, salida: 'sineSaw' }, { canal: 1 }]);
    assert.deepEqual([p.panel, p.fila, p.columna], ['panel-5', 91, 36]);
    assert.deepEqual(numerosDe('audio', p.r, p.c), { fila: 91, columna: 36 });
  });

  it('lo que no existe no tiene celda', () => {
    assert.equal(celdaDe(['audio', { osc: 40, salida: 'sineSaw' }, { canal: 1 }]), null);
    assert.equal(celdaDe(['otra', { osc: 1, salida: 'sineSaw' }, { canal: 1 }]), null);
    assert.equal(numerosDe('audio', 9999, 0), null);
  });
});
