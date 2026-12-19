/**
 * La escena que pinta el lienzo WebGL de la vista general (utils/escenaMueble.js;
 * design/zoom-general/ESTUDIO.md, «Estudio de la híbrida»): cada pieza tiene que
 * caer donde la pone la hoja de estilos del mueble, porque al parar lo vivo
 * aparece encima y no puede saltar. `enVentana` es la cuenta del sombreador.
 */

import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

import { PANELES, FONDOS, enVentana, escenaMueble, panelesALaVista } from '../../src/assets/js/utils/escenaMueble.js';
import { cajaColgada, calcularMueble, esquinasProyectadas, posturaAplanado, proyectarPupitre } from '../../src/assets/js/utils/muebleGeometry.js';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const cerca = (a, b, tol = 0.01) => Math.abs(a - b) <= tol;
const vista = { s: 0.37, x: -120, y: 45, w: 764, h: 268 };
const enMueble = (p) => ({ x: (p.x - vista.x) / vista.s, y: (p.y - vista.y) / vista.s });

describe('Escena del mueble: cada cosa en su sitio', () => {
  // Desde el centro, y desde los dos lados
  for (const [grados, mira] of [[0, null], [15, null], [40, null], [60, null], [40, 900], [40, 3100]]) {
    const g = calcularMueble({ inclinacion: grados, mira });
    const escena = escenaMueble(g);
    const inclinacion = mira === null ? grados : `${grados}° mirado desde ${mira}`;

    it(`pupitre a ${inclinacion}°: sus paneles caen donde los proyecta la geometría del mueble`, () => {
      for (const p of escena.piezas.filter(q => q.pupitre)) {
        for (const [x, y] of [[p.x, p.y], [p.x + p.w, p.y], [p.x, p.y + p.h], [p.x + p.w, p.y + p.h]]) {
          const a = enMueble(enVentana(escena, true, x, y, vista));
          const b = proyectarPupitre(g, x, y);
          assert.ok(cerca(a.x, b.x) && cerca(a.y, b.y), `${p.id} (${x}, ${y}): ${JSON.stringify(a)} y ${JSON.stringify(b)}`);
        }
      }
    });

    it(`pupitre a ${inclinacion}°: el armario, de frente, en su hueco`, () => {
      for (const id of ['panel-1', 'panel-2', 'panel-3', 'panel-4']) {
        const p = escena.piezas.find(q => q.id === id);
        assert.equal(p.pupitre, false);
        const h = g.huecos[id];
        const a = enMueble(enVentana(escena, false, p.x, p.y, vista));
        const b = enMueble(enVentana(escena, false, p.x + p.w, p.y + p.h, vista));
        assert.ok(cerca(a.x, h.x) && cerca(a.y, h.y) && cerca(b.x, h.x + h.ancho) && cerca(b.y, h.y + h.alto), id);
      }
    });

    it(`pupitre a ${inclinacion}°: el reposabrazos, con la misma transformación que su animación en CSS`, () => {
      const rb = g.piezas.reposabrazos;
      const p = escena.piezas.find(q => q.id === 'reposabrazos');
      const css = posturaAplanado(g).reposabrazos;
      const [, dy, k] = /translate\(0px, (-?[\d.]+)px\) scale\(([\d.]+)\)/.exec(css).map(Number);
      const { x: ox, y: oy } = g.origen;
      assert.ok(cerca(p.x, ox + (rb.x - ox) * k) && cerca(p.y, oy + dy + (rb.y - oy) * k), css);
      assert.ok(cerca(p.w, rb.ancho * k) && cerca(p.h, rb.alto * k), css);
    });

    it(`pupitre a ${inclinacion}°: el pie, de frente, con la misma transformación que en CSS, y pintado antes que el reposabrazos`, () => {
      const pz = g.piezas.pie;
      const p = escena.piezas.find(q => q.id === 'pie');
      assert.equal(p.pupitre, false);
      const [, dy, k] = /translate\(0px, (-?[\d.]+)px\) scale\(([\d.]+)\)/.exec(posturaAplanado(g).pie).map(Number);
      const { x: ox, y: oy } = g.origen;
      assert.ok(cerca(p.x, ox + (pz.x - ox) * k) && cerca(p.y, oy + dy + (pz.y - oy) * k));
      assert.ok(cerca(p.w, pz.ancho * k) && cerca(p.h, pz.alto * k));
      const ids = escena.piezas.map(q => q.id);
      assert.ok(ids.indexOf('pie') < ids.indexOf('reposabrazos'), 'el reposabrazos le tapa el borde de arriba');
      // Con toda su luz y opaco: la sombra va en su dibujo
      assert.deepEqual([p.luz, p.alfa], [1, 1]);
      const c = cajaColgada(g, 'pie');
      assert.deepEqual([p.x, p.y, p.w, p.h], [c.x, c.y, c.ancho, c.alto]);
    });
  }

  it('aplanado del todo es el plano: sin perspectiva', () => {
    const escena = escenaMueble(calcularMueble({ inclinacion: 0 }), { aplanado: 1 });
    assert.ok(cerca(escena.cos, 1, 1e-9) && cerca(escena.senP, 0, 1e-9));
  });
});

describe('Escena del mueble: orden, luz y lo que falta', () => {
  const g = calcularMueble({ inclinacion: 30 });

  it('en el orden de la hoja: el pie, el armario, sus paneles, el pupitre, los suyos y el reposabrazos', () => {
    assert.deepEqual(escenaMueble(g, { aplanado: 0.5 }).piezas.map(p => p.id), [
      'pie', 'armario', 'armario-plano', 'panel-1', 'panel-2', 'panel-3', 'panel-4',
      'pupitre', 'panel-5', 'panel-6', 'panel-output', 'reposabrazos'
    ]);
    assert.deepEqual([...PANELES, ...FONDOS].length, 12);
    // El pie se carga el último: es lo que menos falta hace
    assert.equal(FONDOS.at(-1), 'pie');
  });

  it('el armario plano se funde sobre el hundido y, plano, es el único', () => {
    const de = (aplanado) => escenaMueble(g, { aplanado }).piezas.filter(p => p.id.startsWith('armario')).map(p => [p.id, p.alfa]);
    assert.deepEqual(de(0), [['armario', 1]]);
    assert.deepEqual(de(0.25), [['armario', 1], ['armario-plano', 0.25]]);
    assert.deepEqual(de(1), [['armario-plano', 1]]);
  });

  it('el velo oscurece el armario y sus paneles, nunca el pupitre', () => {
    for (const p of escenaMueble(g, { velo: 0.4 }).piezas) {
      const delArmario = p.id === 'armario' || ['panel-1', 'panel-2', 'panel-3', 'panel-4'].includes(p.id);
      assert.ok(cerca(p.luz, delArmario ? 0.6 : 1, 1e-9), p.id);
    }
  });

  it('lo que no tiene textura no entra', () => {
    const ids = escenaMueble(g, { hay: (id) => id !== 'panel-3' }).piezas.map(p => p.id);
    assert.ok(!ids.includes('panel-3') && ids.includes('panel-4'));
  });

  it('el sombreador hace la cuenta de enVentana (si cambia uno, cambiar el otro)', () => {
    const pintor = readFileSync(path.join(ROOT, 'src/assets/js/ui/pintorMueble.js'), 'utf8');
    assert.match(pintor, /vec2 r = uCaja\.xy \+ aEsquina \* uCaja\.zw - uOrigen;\s*float w = 1\.0 - r\.y \* uSenP;\s*vec2 m = vec2\(r\.x, r\.y \* uCos\) \+ uOrigen \* w;\s*vec2 p = \(uVista\.xy \* w \+ uVista\.z \* m\) \* 2\.0 \/ uTam - vec2\(w\);/);
  });
});

describe('Qué paneles se ven', () => {
  const g = calcularMueble({ inclinacion: 0 });

  it('con todo a la vista, los siete', () => {
    const s = 0.1;
    assert.deepEqual([...panelesALaVista(g, { s, x: 0, y: 0, w: 2000, h: 2000 })].sort(), [...PANELES].sort());
  });

  it('encima de un panel, ese el primero; y lo de fuera no está', () => {
    const c = g.huecos['panel-3'];
    const s = 700 / c.ancho;
    const v = { s, w: 764, h: 268, x: 382 - (c.x + c.ancho / 2) * s, y: 134 - (c.y + c.alto / 2) * s };
    const ids = panelesALaVista(g, v);
    assert.equal(ids[0], 'panel-3');
    assert.ok(!ids.includes('panel-5') && !ids.includes('panel-output') && !ids.includes('panel-1'), ids.join());
  });

  it('solo entre los que se le dan (un panel en su PiP no está)', () => {
    assert.deepEqual(panelesALaVista(g, { s: 0.1, x: 0, y: 0, w: 2000, h: 2000 }, ['panel-6']), ['panel-6']);
  });
});

// La caja proyectada y las esquinas son de muebleGeometry: que sigan de acuerdo con enVentana
describe('Escena y esquinasProyectadas', () => {
  it('las cuatro esquinas de un panel del pupitre coinciden', () => {
    const g = calcularMueble({ inclinacion: 35 });
    const escena = escenaMueble(g);
    const h = g.huecos['panel-5'];
    const e = esquinasProyectadas(g, h);
    const mias = [[h.x, h.y], [h.x + h.ancho, h.y], [h.x, h.y + h.alto], [h.x + h.ancho, h.y + h.alto]]
      .map(([x, y]) => enMueble(enVentana(escena, true, x, y, vista)));
    const suyas = Array.isArray(e) ? e : Object.values(e);
    for (const m of mias) assert.ok(suyas.some(q => cerca(q.x, m.x) && cerca(q.y, m.y)), JSON.stringify(m));
  });
});
