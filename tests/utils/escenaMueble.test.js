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

import { PANELES, FONDOS, MOSAICOS, SALA, enVentana, escenaMueble, panelesALaVista } from '../../src/assets/js/utils/escenaMueble.js';
import { POR_VERTICE, mallaTeclado } from '../../src/assets/js/utils/volumenTeclado.js';
import { cajaColgada, cajaDelRotulo, cajaDelTeclado, cajaEntera, cajasDeLaSala, cajasDeLosGenelec, calcularMueble, esquinasProyectadas, filaDelSuelo, cssDelMueble, posturaAplanado, proyectarPupitre } from '../../src/assets/js/utils/muebleGeometry.js';
import { PANELES_ARMARIO, PANELES_REGLETA } from '../../src/assets/js/utils/paneles.js';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const cerca = (a, b, tol = 0.01) => Math.abs(a - b) <= tol;
const vista = { s: 0.37, x: -120, y: 45, w: 764, h: 268 };
const enMueble = (p) => ({ x: (p.x - vista.x) / vista.s, y: (p.y - vista.y) / vista.s });

describe('Escena del mueble: los mandos del panel 7 sobresalen', () => {
  const conRelieve = (o) => escenaMueble(calcularMueble({ inclinacion: 67 * (1 - (o?.aplanado || 0)) }), o).piezas.filter(p => p.relieve);

  it('solo los de ese panel, y lo que quede de perspectiva; plano, o con él en su ventana, nada', () => {
    assert.deepEqual(conRelieve().map(p => [p.id, p.relieve]), [['panel-output', 1]]);
    assert.deepEqual(conRelieve({ aplanado: 0.75 }).map(p => p.relieve), [0.25]);
    assert.deepEqual(conRelieve({ aplanado: 1 }), []);
    assert.deepEqual(conRelieve({ hay: (id) => id !== 'panel-output' }), []);
  });

  it('lo que sobresale cae donde lo pondría la perspectiva de la hoja de estilos', () => {
    // perspective(P) rotateX(a) translateZ(alto), alrededor del origen
    const g = calcularMueble({ inclinacion: 40 });
    const escena = escenaMueble(g);
    const a = (40 * Math.PI) / 180;
    const P = g.perspectiva;
    const { x, y } = g.huecos['panel-output'];
    for (const alto of [0, 14, 38]) {
      const ry = y + 200 - g.origen.y;
      const k = P / (P - (ry * Math.sin(a) + alto * Math.cos(a)));
      const donde = enMueble(enVentana(escena, 'pupitre', x + 100, y + 200, vista, alto));
      assert.ok(cerca(donde.x, g.origen.x + (x + 100 - g.origen.x) * k) && cerca(donde.y, g.origen.y + (ry * Math.cos(a) - alto * Math.sin(a)) * k), `${alto} px: ${JSON.stringify(donde)}`);
    }
  });
});

describe('Escena del mueble: las luces', () => {
  it('cada sitio, con la luz que le llega; el velo del armario se suma a la suya', () => {
    const luces = { armario: 0.8, regleta: 0.6, pupitre: 0.4, mueble: 0.3, sala: 0.2 };
    const { piezas } = escenaMueble(calcularMueble({ inclinacion: 40 }), { luces, velo: 0.5 });
    const de = (id) => Math.round(piezas.find(p => p.id === id).luz * 1000) / 1000;
    assert.deepEqual(['armario', 'panel-1', 'panel-d', 'pupitre', 'panel-5', 'pie', 'teclado', 'reposabrazos'].map(de), [0.4, 0.4, 0.3, 0.4, 0.4, 0.3, 0.3, 0.3]);
    assert.ok(piezas.filter(p => SALA.includes(p.id)).every(p => p.luz === 0.2));
  });
});

describe('Escena del mueble: cada cosa en su sitio', () => {
  // Desde el centro, y desde los dos lados
  for (const [grados, mira] of [[0, null], [15, null], [40, null], [60, null], [40, 900], [40, 3100]]) {
    const g = calcularMueble({ inclinacion: grados, mira });
    const escena = escenaMueble(g);
    const inclinacion = mira === null ? grados : `${grados}° mirado desde ${mira}`;

    it(`pupitre a ${inclinacion}°: sus paneles caen donde los proyecta la geometría del mueble`, () => {
      for (const p of escena.piezas.filter(q => q.plano === 'pupitre')) {
        for (const [x, y] of [[p.x, p.y], [p.x + p.w, p.y], [p.x, p.y + p.h], [p.x + p.w, p.y + p.h]]) {
          const a = enMueble(enVentana(escena, 'pupitre', x, y, vista));
          const b = proyectarPupitre(g, x, y);
          assert.ok(cerca(a.x, b.x) && cerca(a.y, b.y), `${p.id} (${x}, ${y}): ${JSON.stringify(a)} y ${JSON.stringify(b)}`);
        }
      }
    });

    it(`pupitre a ${inclinacion}°: el armario, de frente, en su hueco`, () => {
      for (const id of ['panel-1', 'panel-2', 'panel-3', 'panel-4']) {
        const p = escena.piezas.find(q => q.id === id);
        assert.equal(p.plano, 'frente');
        const h = g.huecos[id];
        const a = enMueble(enVentana(escena, 'frente', p.x, p.y, vista));
        const b = enMueble(enVentana(escena, 'frente', p.x + p.w, p.y + p.h, vista));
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
      assert.equal(p.plano, 'frente');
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
    assert.deepEqual(escena.planos.pupitre, escena.planos.frente);
  });
});

describe('Escena del mueble: orden, luz y lo que falta', () => {
  const g = calcularMueble({ inclinacion: 30 });

  it('en el orden de la hoja: la sala, el pie, el armario, sus paneles, la regleta y su sombra, el pupitre, los suyos, el teclado y el reposabrazos', () => {
    assert.deepEqual([...new Set(escenaMueble(g, { aplanado: 0.5 }).piezas.map(p => p.id))], [
      'sala-pared', 'sala-luz', 'sala-moqueta', 'sala-suelo', 'sala-sombra', 'sala-genelec', 'sala-rotulo-izq', 'sala-rotulo-der',
      'pie', 'armario', 'armario-plano', 'panel-1', 'panel-2', 'panel-3', 'panel-4',
      'panel-a', 'panel-b', 'panel-c', 'panel-d', 'regleta-sombra',
      'pupitre', 'panel-5', 'panel-6', 'panel-output', 'teclado', 'reposabrazos'
    ]);
    assert.deepEqual([...PANELES, ...FONDOS].length, 18);
    // Los últimos en cargarse, los que menos falta hacen al abrir
    assert.deepEqual(FONDOS.slice(-2), ['pie', 'teclado']);
  });

  it('el armario plano se funde sobre el hundido y, plano, es el único', () => {
    const de = (aplanado) => escenaMueble(g, { aplanado }).piezas.filter(p => p.id.startsWith('armario')).map(p => [p.id, p.alfa]);
    assert.deepEqual(de(0), [['armario', 1]]);
    assert.deepEqual(de(0.25), [['armario', 1], ['armario-plano', 0.25]]);
    assert.deepEqual(de(1), [['armario-plano', 1]]);
  });

  it('el velo oscurece el armario y sus paneles, nunca el pupitre', () => {
    for (const p of escenaMueble(g, { velo: 0.4 }).piezas) {
      const delArmario = ['armario', 'regleta-sombra', ...PANELES_ARMARIO, ...PANELES_REGLETA].includes(p.id);
      assert.ok(cerca(p.luz, delArmario ? 0.6 : 1, 1e-9), p.id);
    }
  });

  it('lo que no tiene textura no entra', () => {
    const ids = escenaMueble(g, { hay: (id) => id !== 'panel-3' }).piezas.map(p => p.id);
    assert.ok(!ids.includes('panel-3') && ids.includes('panel-4'));
  });

  it('el sombreador hace la cuenta de enVentana (si cambia uno, cambiar el otro)', () => {
    const pintor = readFileSync(path.join(ROOT, 'src/assets/js/ui/pintorMueble.js'), 'utf8');
    assert.match(pintor, /vec2 d = uCaja\.xy \+ aEsquina \* uCaja\.zw - uGiro\.zw;\s*vec2 r = uGiro\.zw \+ vec2\(.+\) - uOrigen;\s*float w = uPlano\.z - r\.y \* uPlano\.w;\s*vec2 m = vec2\(r\.x, uPlano\.x \+ r\.y \* uPlano\.y\) \+ uOrigen \* w;\s*vec2 p = \(uVista\.xy \* w \+ uVista\.z \* m\) \* 2\.0 \/ uTam - vec2\(w\);/);
  });
});

describe('La sala', () => {
  /** La pieza, o la caja de todas sus partes. */
  const de = (escena, id) => {
    const ps = escena.piezas.filter(p => p.id === id);
    const [x, y] = [Math.min(...ps.map(p => p.x)), Math.min(...ps.map(p => p.y))];
    return { ...ps[0], x, y, w: Math.max(...ps.map(p => p.x + p.w)) - x, h: Math.max(...ps.map(p => p.y + p.h)) - y };
  };
  /** Las cuatro esquinas de una pieza, en px del mueble: arriba (lejos) y abajo (cerca). */
  const esquinas = (escena, p) => [[p.x, p.y], [p.x + p.w, p.y], [p.x, p.y + p.h], [p.x + p.w, p.y + p.h]]
    .map(([x, y]) => enMueble(enVentana(escena, p.plano, x, y, vista)));

  for (const [grados, mira] of [[67, null], [67, 900], [0, null], [0, 3100]]) {
    const g = calcularMueble({ inclinacion: grados, mira });
    const escena = escenaMueble(g);

    it(`a ${grados}°${mira ? `, desde ${mira}` : ''}: el suelo empieza donde acaba la pared que se ve, y el pie se apoya en él`, () => {
      const suelo = de(escena, 'sala-moqueta');
      const pared = de(escena, 'sala-pared');
      const [a, , c] = esquinas(escena, suelo);
      assert.ok(cerca(a.y, filaDelSuelo(g, 0)), 'la línea del rincón');
      assert.ok(cerca(a.x, pared.x) && cerca(esquinas(escena, suelo)[1].x, pared.x + pared.w), 'con el mismo ancho que la pared');
      assert.ok(pared.y + pared.h > a.y, 'sin hueco entre los dos');
      assert.ok(c.y > 8000, 'hacia quien mira, hasta muy por debajo de la ventana');
      // El pie: su profundidad en el suelo da su borde de abajo
      const pie = de(escena, 'pie');
      assert.ok(cerca(filaDelSuelo(g, g.sala.fondo + g.zPie), pie.y + pie.h), 'ni flota ni se hunde');
      assert.ok(pie.y + pie.h <= g.altoConPie);
    });
  }

  it('con la inclinación, la pared no se mueve y el suelo sigue al pie', () => {
    const [a, b] = [67, 0].map(inclinacion => calcularMueble({ inclinacion, margenMinimo: 300 }));
    assert.deepEqual(cajasDeLaSala(a).pared, cajasDeLaSala(b).pared);
    assert.ok(filaDelSuelo(b, 0) > filaDelSuelo(a, 0) + 300);
  });

  it('al moverse de lado, la pared se corre al revés que el pupitre, un 15 % de lo que se mueve quien mira', () => {
    const [a, b] = [1000, 2000].map(mira => cajasDeLaSala(calcularMueble({ mira })).pared.x);
    assert.ok(cerca((b - a) / 1000, 1 - 6000 / 7050, 1e-9), String((b - a) / 1000));
  });

  it('las juntas, donde caen en la foto: una a `primera` del centro, y cada `junta`', () => {
    const g = calcularMueble();
    const { trozo, w } = de(escenaMueble(g, { hay: (id) => id !== 'pie' }), 'sala-pared');
    const enTextura = (x) => trozo.x + trozo.w * (x + g.sala.alcance) / (w / cajasDeLaSala(g).k);
    for (const n of [0, 1, -2]) {
      const u = enTextura(g.sala.primera + n * g.sala.junta);
      assert.ok(cerca(u - Math.floor(u), 0.5, 1e-9), 'la junta va en el centro del mosaico');
    }
  });

  it('solo se pinta lo que asoma: ni una rendija en lo que se ve, y nada detrás del mueble', () => {
    for (const [inclinacion, mira, aplanado] of [[67, null, 0], [67, 900, 0], [67, 2900, 0], [30, 700, 0.5], [0, null, 1], [0, 3300, 1]]) {
      const g = calcularMueble({ inclinacion, mira, margenMinimo: 300 });
      const de67 = `${inclinacion}° desde ${mira}`;
      const escena = escenaMueble(g, { aplanado });
      const entera = escenaMueble(g, { aplanado, hay: (id) => id !== 'pie' });
      /** Cuántas partes de esa pieza caen en el punto (x, y) de la pantalla, en px del mueble, y con qué sitio de su textura. */
      const en = (esc, id, x, y) => esc.piezas.filter(p => p.id === id).flatMap(p => {
        const [a, , c] = [...esquinas(esc, p)];
        if (y < a.y || y > c.y) return [];
        // La fila del plano en la que cae: en el suelo, por su profundidad
        const [y0, , w0, senP] = esc.planos[p.plano];
        const fila = p.plano === 'frente' ? y : g.origen.y + (w0 - y0 / (y - g.origen.y)) / senP;
        const w = p.plano === 'frente' ? 1 : w0 - (fila - g.origen.y) * senP;
        const px = g.origen.x + (x - g.origen.x) * w;
        if (px < p.x || px > p.x + p.w) return [];
        const t = p.trozo || { x: 0, y: 0, w: 1, h: 1 };
        return [[t.x + t.w * (px - p.x) / p.w, t.y + t.h * (fila - p.y) / p.h]];
      });
      const pie = cajaColgada(g, 'pie');
      const ar = g.piezas.armario;
      const opaco = (x, y) => (x > ar.x && x < ar.x + ar.ancho && y > 0 && y < ar.alto)
        || (x > pie.x && x < pie.x + pie.ancho && y > pie.y && y < pie.y + pie.alto * (1 - g.sala.ruedas / g.piezas.pie.alto))
        || (x > Math.max(ar.x, pie.x) && x < Math.min(ar.x + ar.ancho, pie.x + pie.ancho) && y >= ar.alto && y <= pie.y);
      for (let x = -2500; x < 6000; x += 97) {
        for (let y = -900; y < 4000; y += 61) {
          for (const id of ['sala-pared', 'sala-luz', 'sala-moqueta', 'sala-suelo']) {
            const antes = en(entera, id, x, y);
            const ahora = en(escena, id, x, y);
            if (!opaco(x, y)) {
              assert.equal(Math.min(1, ahora.length), antes.length, `${de67}: ${id} en ${x}, ${y}`);
              for (const t of ahora) assert.ok(cerca(t[0], antes[0][0], 1e-6) && cerca(t[1], antes[0][1], 1e-6), `${de67}: ${id}, la textura corrida`);
            }
            // La luz se multiplica: pisarse se vería
            if (!['sala-pared', 'sala-moqueta'].includes(id)) assert.ok(ahora.length <= 1, `${de67}: ${id}, dos veces en ${x}, ${y}`);
          }
        }
      }
      // Y en medio del mueble, nada
      for (const y of [400, 900, 1500, 2300]) {
        for (const p of escena.piezas.filter(q => q.id.startsWith('sala-'))) assert.equal(en(escena, p.id, g.margenX + g.ancho / 2, y).length, 0, `${de67}: ${p.id} tapada`);
      }
    }
  });

  it('la sombra del mueble llega hasta su pie y no tapa la moqueta de delante', () => {
    for (const inclinacion of [0, 40, 67]) {
      const g = calcularMueble({ inclinacion });
      const { sombra } = cajasDeLaSala(g);
      const fin = sombra.v + sombra.alto - g.sala.fondo - g.zPie;
      assert.ok(sombra.alto > 0 && fin > 0 && fin < 100, `${inclinacion}°: ${fin}`);
    }
  });

  it('en HTML, las mismas cajas que en el lienzo mirando desde el centro', () => {
    for (const inclinacion of [0, 67]) {
      const g = calcularMueble({ inclinacion, margenMinimo: 300 });
      const css = cssDelMueble(g);
      const regla = (n) => css.split('\n').find(l => l.includes(`.mueble-sala-${n} `));
      const num = (r, k) => Number(new RegExp(`[ {]${k}: (-?[\\d.]+)px`).exec(r)[1]);
      const { pared } = cajasDeLaSala(g);
      const p = regla('pared');
      assert.ok(cerca(num(p, 'left'), pared.x) && cerca(num(p, 'top'), pared.y) && cerca(num(p, 'width'), pared.ancho) && cerca(num(p, 'height'), pared.alto));
      const s = regla('suelo');
      const [, oy] = /transform-origin: 0px (-?[\d.]+)px/.exec(s);
      const [, sy] = /transform: scaleY\(([\d.]+)\)/.exec(s);
      assert.equal(`scaleY(${sy})`, posturaAplanado(g).sueloDeLaSala);
      const arriba = num(s, 'top') + Number(oy) * (1 - Number(sy));
      assert.ok(cerca(arriba, filaDelSuelo(g, 0), 0.02), `${arriba} y ${filaDelSuelo(g, 0)}`);
    }
  });

  it('los dos altavoces, a los lados, se apoyan en el suelo y bajan con él', () => {
    for (const inclinacion of [0, 40, 67]) {
      const g = calcularMueble({ inclinacion });
      const { z, arriba } = g.sala.genelec;
      const k = g.perspectiva / (g.perspectiva - z);
      const [izq, der] = cajasDeLosGenelec(g);
      for (const c of [izq, der]) assert.ok(cerca(c.y + arriba * k, filaDelSuelo(g, g.sala.fondo + z)), `${inclinacion}°: ni flotan ni se hunden`);
      // Mirando desde el centro, uno es el espejo del otro
      const centro = g.margenX + g.ancho / 2;
      assert.ok(cerca(centro - izq.x, der.x + der.ancho - centro) && cerca(izq.ancho, der.ancho));
      const piezas = escenaMueble(g).piezas.filter(p => p.id === 'sala-genelec');
      assert.deepEqual(piezas.map(p => [p.x, p.y, p.w, p.h]), [izq, der].map(c => [c.x, c.y, c.ancho, c.alto]));
      assert.deepEqual(piezas.map(p => [p.trozo.x, p.trozo.w]), [[1, -1], [0, 1]], 'el de la izquierda, del revés');
    }
  });

  it('están dibujados desde la altura de los ojos que hay al abrir', () => {
    const g = calcularMueble();
    assert.ok(cerca(g.sala.genelec.ojos, g.suelo, 0.01), `${g.sala.genelec.ojos} y ${g.suelo}: cambiarla en proporciones.json y pasar genelec.py`);
  });

  it('la sala llena la ventana también alejando del todo, hasta en un móvil muy alargado o una pantalla muy ancha', () => {
    for (const inclinacion of [0, 67]) {
      const g = calcularMueble({ inclinacion });
      const c = cajaEntera(g);
      for (const [ancho, alto] of [[1, 2.3], [2.3, 1], [4, 1], [4, 3]]) {
        const s = Math.min(ancho * 0.95 / c.ancho, alto * 0.95 / c.alto);
        const centro = { x: g.margenX + g.ancho / 2, y: c.alto / 2 - c.arriba };
        const { pared, suelo } = cajasDeLaSala(g);
        const de67 = `${inclinacion}°, ${ancho}:${alto}`;
        assert.ok(pared.y < centro.y - alto / s / 2, `${de67}: por arriba`);
        assert.ok(filaDelSuelo(g, suelo.alto) > centro.y + alto / s / 2, `${de67}: por abajo`);
        assert.ok(pared.x < centro.x - ancho / s / 2 && pared.x + pared.ancho > centro.x + ancho / s / 2, `${de67}: por los lados`);
      }
    }
  });

  it('en HTML, los altavoces caen donde en el lienzo, también al aplanarse', () => {
    for (const inclinacion of [0, 40, 67]) {
      const g = calcularMueble({ inclinacion, margenMinimo: 300 });
      cajasDeLosGenelec(g).forEach((c, i) => {
        const r = cssDelMueble(g).split('\n').find(l => l.includes(`.mueble-sala-genelec-${i} `));
        const [, top] = /top: (-?[\d.]+)px/.exec(r);
        const [, left] = /left: (-?[\d.]+)px/.exec(r);
        const [, sube, reves] = /translateY\((-?[\d.]+)px\) scaleX\((-?1)\)/.exec(posturaAplanado(g).genelec[i]);
        assert.ok(r.includes(`transform: ${posturaAplanado(g).genelec[i]}`));
        assert.ok(cerca(Number(left), c.x) && cerca(Number(top) + Number(sube), c.y, 0.02), `${inclinacion}°: ${r}`);
        assert.equal(Number(reves), c.reves ? -1 : 1);
      });
    }
  });

  it('sus imágenes están, y los mosaicos tienen los lados potencia de dos (WebGL 1 no repite otra cosa)', () => {
    const tamano = (f) => {
      const b = readFileSync(path.join(ROOT, 'src/assets/panels', f));
      if (f.endsWith('.png')) return [b.readUInt32BE(16), b.readUInt32BE(20)];
      for (let i = 2; ; i += 2 + b.readUInt16BE(i + 2)) {
        if (b[i + 1] >= 0xc0 && b[i + 1] <= 0xc2) return [b.readUInt16BE(i + 7), b.readUInt16BE(i + 5)];
      }
    };
    for (const id of SALA.filter(q => !/genelec|rotulo/.test(q))) {
      const [w, h] = tamano(`${id.replace('-', '_')}.${MOSAICOS.includes(id) ? 'jpg' : 'png'}`);
      assert.ok([w, h].every(n => n && (n & (n - 1)) === 0), `${id}: ${w}×${h}`);
      assert.ok(w * h <= 2 ** 19, `${id}: pequeña`);
    }
    // La pared se pinta a ocho de ancho por uno de alto
    assert.deepEqual(tamano('sala_pared.jpg'), [2048, 256]);
  });
});

describe('El rótulo de los cajones', () => {
  it('cada altavoz el suyo, en el sitio de la lámina para el que se dibujó, y en los dos al derecho', () => {
    const g = calcularMueble();
    const { rotulo: r } = g.sala.genelec;
    const { piezas } = escenaMueble(g);
    cajasDeLosGenelec(g).forEach((c, i) => {
      const p = piezas.find(q => q.id === ['sala-rotulo-izq', 'sala-rotulo-der'][i]);
      const caja = cajaDelRotulo(g, c);
      assert.deepEqual([p.x, p.y, p.w, p.h], [caja.x, caja.y, caja.ancho, caja.alto]);
      // La lámina del izquierdo va del revés, y su rótulo con ella: ya está dibujado así
      const desde = c.reves ? c.x + c.ancho - (p.x + p.w) : p.x - c.x;
      assert.ok(cerca(desde / c.ancho, r.x, 1e-9) && cerca((p.y - c.y) / c.alto, r.y, 1e-9));
      assert.equal(p.trozo.w, c.reves ? -1 : 1);
    });
  });

  it('en HTML, el segundo fondo cae en el mismo sitio de la lámina', () => {
    const { rotulo: r } = calcularMueble().sala.genelec;
    const css = readFileSync(path.join(ROOT, 'src/assets/css/main.css'), 'utf8');
    const [x, y, w, h] = /sala_rotulo_der\.webp'\) ([\d.]+)% ([\d.]+)% \/ ([\d.]+)% ([\d.]+)%/.exec(css).slice(1).map(n => n / 100);
    assert.ok(cerca(w, r.ancho, 1e-5) && cerca(h, r.alto, 1e-5));
    assert.ok(cerca(x * (1 - w), r.x, 1e-4) && cerca(y * (1 - h), r.y, 1e-4));
  });
});

describe('El teclado, en la escena', () => {
  it('lleva las teclas pulsadas y si está en su ventana; y quien mira, en mm desde el centro', () => {
    const g = calcularMueble({ mira: 1000 });
    const p = escenaMueble(g, { teclado: { pulsadas: ['upper-C4'], fuera: true } }).piezas.find(q => q.id === 'teclado');
    assert.deepEqual([p.volumen.malla.pulsadas, p.volumen.malla.fuera, p.volumen.plano], [['upper-C4'], true, 0]);
    assert.ok(cerca(p.volumen.malla.ojo * p.volumen.mm, 1000 - p.volumen.centro, 1e-9));
  });

  it('el sombreador lo pone donde la hoja pone su caja (si cambia uno, cambiar el otro)', () => {
    const pintor = readFileSync(path.join(ROOT, 'src/assets/js/ui/pintorTeclado.js'), 'utf8');
    assert.match(pintor, /float w = 1\.0 - z \/ uForma\.y;\s*vec2 m = vec2\(uSitio\.x \+ aSitio\.x \* uSitio\.w - uOrigen\.x, uSitio\.y - alto\) \+ uOrigen \* w;/);
    for (const [inclinacion, mira] of [[67, null], [67, 900], [30, 2500], [0, null]]) {
      const g = calcularMueble({ inclinacion, mira });
      const { volumen: v } = escenaMueble(g).piezas.find(q => q.id === 'teclado');
      const datos = mallaTeclado(v.malla);
      const c = cajaDelTeclado(g);
      const xs = [];
      const ys = [];
      for (let i = 0; i < datos.length; i += POR_VERTICE) {
        const [x, alto, z, altoPlano, zPlano] = datos.subarray(i, i + 5);
        // La caja, sin sombras ni patas: lo que lleva dibujo o madera por encima de las patas
        if (datos[i + 11] > 0 || datos[i + 2] === 0 && alto === 0 || alto < 600) continue;
        const w = 1 - ((v.z + z * v.mm) * (1 - v.plano) + zPlano * v.mm * v.plano) / v.perspectiva;
        xs.push(g.origen.x + (v.centro + x * v.mm - g.origen.x) / w);
        ys.push(g.origen.y + (v.suelo - (alto + (altoPlano - alto) * v.plano) * v.mm) / w);
      }
      const de67 = `${inclinacion}° desde ${mira}`;
      assert.ok(cerca(Math.min(...xs), c.x, 1) && cerca(Math.max(...xs), c.x + c.ancho, 1), `${de67}: los lados`);
      assert.ok(cerca(Math.min(...ys), c.y, 1), `${de67}: por arriba`);
      assert.ok(Math.max(...ys) <= c.y + c.alto + 4, `${de67}: por abajo`);
    }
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
      .map(([x, y]) => enMueble(enVentana(escena, 'pupitre', x, y, vista)));
    const suyas = Array.isArray(e) ? e : Object.values(e);
    for (const m of mias) assert.ok(suyas.some(q => cerca(q.x, m.x) && cerca(q.y, m.y)), JSON.stringify(m));
  });
});
