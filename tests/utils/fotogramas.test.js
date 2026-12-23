/**
 * El contador de fotogramas de la vista general (utils/fotogramas.js y
 * ui/contadorVista.js, `?contador=1`): tiene que dar los mismos números que las
 * páginas de prueba de techo, que son las que decidieron pasar a WebGL, y
 * partir bien los gestos mirando solo si la vista cambia.
 */

import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

import * as app from '../../src/assets/js/utils/fotogramas.js';
import * as techo from '../../src/pruebas/techo/nucleo.js';
import { contadorPedido } from '../../src/assets/js/ui/contadorVista.js';

const RAIZ = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');

describe('Contador: las mismas cuentas que las páginas de techo', () => {
  const casos = [
    [],
    [0, 8],
    [0, 8, 16, 25, 33, 41],
    [0, 8, 16, 60, 68, 77, 85, 120, 128],
    Array.from({ length: 200 }, (_, i) => i * 16.7 + (i % 37 === 0 ? 9 : 0))
  ];
  it('resumen y línea iguales, con periodo medido y sin él', () => {
    assert.equal(app.LARGO, techo.LARGO);
    for (const c of casos) {
      for (const periodo of [0, 8.3, 16.7]) {
        const a = app.resumirFotogramas(c, periodo);
        const b = techo.resumirFotogramas(c, periodo);
        assert.deepEqual(a, b);
        if (!a) continue;
        const quien = { tipo: 'dedos', de: 1, a: 5.94 };
        assert.equal(app.lineaDeResumen({ ...a, ...quien }), techo.lineaDeResumen({ ...b, ...quien }));
      }
    }
  });
});

describe('Contador: parte los gestos', () => {
  const PASO = 10;
  /** Corre fotogramas; `vista(i)` da { firma, veces, dedos }. `dt(i)`, lo que tarda en llegar el i. */
  function correr(m, n, vista, { t = 1000, dt = () => PASO } = {}) {
    const salen = [];
    for (let i = 0; i < n; i++) {
      t += dt(i);
      const r = m.fotograma(t, { tipo: 'dedos', dedos: false, veces: 1, ...vista(i) });
      if (r) salen.push(r);
    }
    return { t, salen };
  }

  it('en reposo mide la pantalla y no saca nada', () => {
    const m = app.crearMedidor();
    const { salen } = correr(m, 100, () => ({ firma: 'a' }));
    assert.deepEqual(salen, []);
    assert.equal(m.periodo(), PASO);
  });

  it('un gesto: del fotograma anterior al primer cambio al siguiente al último, de una escala a otra', () => {
    const m = app.crearMedidor();
    const { t } = correr(m, 30, () => ({ firma: 'a' }));
    // El primer fotograma del gesto tarda 50 ms (el trabajo de empezar): tiene que contar
    const { salen } = correr(m, 60, i => ({ firma: i < 20 ? `g${i}` : 'g19', veces: i < 20 ? 1 + (i + 1) * 0.1 : 3 }),
      { t, dt: i => (i === 0 ? 50 : PASO) });
    assert.equal(salen.length, 1);
    const g = salen[0];
    assert.equal(g.de, 1);
    assert.ok(Math.abs(g.a - 3) < 1e-9);
    assert.equal(g.peor, 50);
    assert.equal(g.largos, 1);
    assert.equal(g.n, 21, 'ni la espera para darlo por acabado, ni lo de después');
  });

  it('dice en qué fotograma del gesto cae el peor, y los demás largos por orden', () => {
    const m = app.crearMedidor();
    const { t } = correr(m, 30, () => ({ firma: 'a' }));
    const { salen: [g] } = correr(m, 60, i => ({ firma: `g${Math.min(i, 20)}` }), { t, dt: i => ({ 0: 40, 7: 90, 12: 25 }[i] ?? PASO) });
    assert.deepEqual(g.cuales.map(c => [c.n, c.ms]), [[8, 90], [1, 40], [13, 25]]);
    assert.match(app.lineaDeResumen(g), /peor 90 ms \(el 8\) · largos 3\/22/);
    const otro = app.crearMedidor();
    const reposo = correr(otro, 30, () => ({ firma: 'a' }));
    const { salen: [fino] } = correr(otro, 60, i => ({ firma: `h${Math.min(i, 20)}` }), { t: reposo.t });
    assert.deepEqual(fino.cuales, []);
    assert.match(app.lineaDeResumen(fino), /peor 10 ms · largos/);
    assert.equal(app.lineaDeLargos(fino), '');
  });

  it('en qué se fue un fotograma largo: JavaScript, la página y lo que no es del hilo principal', () => {
    const largo = { n: 1, ms: 100, desde: 1000 };
    const e = { startTime: 1000, duration: 60, renderStart: 1010, styleAndLayoutStart: 1020 };
    assert.deepEqual(app.repartoDeLargo(largo, [e]), { js: 20, pagina: 40, fuera: 40 });
    // Uno que empezó antes y otro que no tiene que ver
    assert.deepEqual(app.repartoDeLargo(largo, [{ ...e, startTime: 960, styleAndLayoutStart: 1010, duration: 60 }, { ...e, startTime: 3000, styleAndLayoutStart: 3010 }]),
      { js: 10, pagina: 10, fuera: 80 });
    // Sin pintar: todo JavaScript
    assert.deepEqual(app.repartoDeLargo(largo, [{ ...e, styleAndLayoutStart: 0 }]), { js: 60, pagina: 0, fuera: 40 });
    assert.equal(app.repartoDeLargo(largo, []), null, 'no dice nada de él: no se inventa');
    // Quién fue: lo más largo de lo que cae dentro de ese fotograma, no de lo de antes
    const con = app.repartoDeLargo(largo, [{ ...e, scripts: [
      { startTime: e.startTime, duration: 5, invoker: 'DIV#viewportOuter.onpointermove' },
      { startTime: e.startTime + 5, duration: 14, invoker: 'FileReader.onload' },
      { startTime: largo.desde - 500, duration: 400, invoker: 'IMG.onload' }
    ] }]);
    assert.equal(con.quien.que, 'FileReader.onload');
    assert.match(app.lineaDeLargos({ n: 45, cuales: [{ ...largo, reparto: con }] }), /fuera; lo más largo, FileReader\.onload \d+\)/);
    assert.equal(con.sinScript, 1, '20 de JavaScript, y 19 son de los dos primeros');
    // Esperando a la tarjeta, o recogiendo memoria: el hilo está ocupado y no es de ningún script
    const sin = app.repartoDeLargo(largo, [{ ...e, styleAndLayoutStart: 1060, scripts: [{ startTime: 1000, duration: 8, invoker: 'FrameRequestCallback' }] }]);
    assert.equal(sin.sinScript, 52);
    assert.match(app.lineaDeLargos({ n: 45, cuales: [{ ...largo, reparto: sin }] }), /FrameRequestCallback 8; 52 sin script: la tarjeta o la memoria\)/);
    assert.equal(app.lineaDeLargos({ n: 45, cuales: [{ ...largo, reparto: { js: 20, pagina: 40, fuera: 40 } }, { n: 9, ms: 33.4, reparto: null }] }),
      'largos: el 1 de 45, 100 ms (20 JS, 40 estilos y pintado, 40 fuera) · el 9 de 45, 33 ms');
  });

  it('lo que se atasca ya parado no cuenta en el gesto', () => {
    const m = app.crearMedidor();
    const { t } = correr(m, 30, () => ({ firma: 'a' }));
    const { salen } = correr(m, 40, i => ({ firma: `g${Math.min(i, 10)}` }), { t, dt: i => (i === 20 ? 90 : PASO) });
    assert.equal(salen.length, 1);
    assert.equal(salen[0].peor, PASO);
  });

  it('con un dedo puesto y quieto, el gesto sigue', () => {
    const m = app.crearMedidor();
    const { t } = correr(m, 30, () => ({ firma: 'a' }));
    const quieto = (i) => ({ firma: i < 10 ? `g${i}` : i < 60 ? 'g9' : `h${Math.min(i, 70)}`, dedos: i < 75 });
    const { salen } = correr(m, 120, quieto, { t });
    assert.equal(salen.length, 1);
    assert.ok(salen[0].n > 60);
  });

  it('con la pestaña oculta a medias, se tira', () => {
    const m = app.crearMedidor();
    const { t } = correr(m, 30, () => ({ firma: 'a' }));
    correr(m, 5, i => ({ firma: `g${i}` }), { t });
    m.cortar();
    const { salen } = correr(m, 40, () => ({ firma: 'z' }), { t: t + 60000 });
    assert.deepEqual(salen, []);
    assert.equal(m.enGesto(), false);
  });

  it('un salto suelto (el encaje al arrancar) no es un gesto', () => {
    const m = app.crearMedidor();
    const { salen } = correr(m, 80, i => ({ firma: i < 30 ? 'a' : 'b' }));
    assert.deepEqual(salen, []);
  });

  it('la prueba automática se junta en una línea', () => {
    const r = (x) => ({ tipo: 'auto', de: 1, a: 3, n: 100, dur: 1000, fps: 100, peor: 12, p95: 11, largos: 1, periodo: 10, ...x });
    const j = app.juntarTramos([r({}), r({ a: 5, peor: 40, largos: 4, dur: 3000 })]);
    assert.deepEqual([j.n, j.dur, j.fps, j.peor, j.largos, j.a], [200, 4000, 50, 40, 5, 5]);
    assert.equal(app.juntarTramos([]), null);
  });
});

describe('Contador: lo que tarda la vista en salir detrás del dedo', () => {
  const posar = { t: 100, x: 50, y: 50, en: 'un mando', primero: true };

  it('desde el toque y desde que el dedo se mueve, y por dónde iba; una vez por gesto', () => {
    const s = app.crearSalida();
    s.posar(posar);
    s.mover({ t: 140, x: 53, y: 54 });
    s.mover({ t: 170, x: 59, y: 62 });
    s.vista(180);
    s.mover({ t: 190, x: 90, y: 90 });
    s.vista(200);
    const salida = s.recoger();
    assert.deepEqual(salida, { en: 'un mando', ms: 80, trasMoverse: 40, px: 15 });
    assert.equal(s.recoger(), null);
    assert.equal(app.lineaDeSalida({ salida }),
      'empieza en un mando: la vista sale a los 80 ms del toque, 40 ms tras moverse el dedo, que ya iba por 15 px');
    assert.equal(app.lineaDeSalida({}), '');
  });

  it('si la vista se mueve sola bajo un dedo quieto, nada', () => {
    const s = app.crearSalida();
    s.posar(posar);
    s.vista(120);
    assert.equal(s.recoger(), null, 'el dedo aún no se ha movido');
  });

  it('con dos dedos, desde que se posa el segundo y se mueve cualquiera; con tres, nada', () => {
    const s = app.crearSalida();
    s.posar({ ...posar, id: 1 });
    s.mover({ id: 1, t: 130, x: 60, y: 50 });
    s.posar({ ...posar, id: 2, t: 140, x: 200, y: 50, primero: false });
    s.vista(145);
    s.mover({ id: 1, t: 150, x: 57, y: 54 });
    s.mover({ id: 2, t: 152, x: 212, y: 50 });
    s.vista(400);
    const salida = s.recoger();
    assert.deepEqual(salida, { en: 'dos dedos', ms: 260, trasMoverse: 250, px: 12 });
    assert.equal(app.lineaDeSalida({ salida }),
      'con dos dedos: la vista sale a los 260 ms del segundo toque, 250 ms tras moverse el dedo, que ya iba por 12 px');
    s.posar({ ...posar, id: 3, t: 500, primero: false });
    s.mover({ id: 3, t: 510, x: 0, y: 0 });
    s.vista(520);
    assert.equal(s.recoger(), null);
  });

  it('los paneles que fueron vivos en el gesto', () => {
    assert.equal(app.lineaDeVivosEnMarcha({ vivos: ['panel-5'] }), 'en marcha, en vivo: panel-5');
    assert.equal(app.lineaDeVivosEnMarcha({ vivos: [] }), '');
    assert.equal(app.lineaDeVivosEnMarcha({}), '');
  });

  it('lo vivo al parar y, tras un zoom, en cuántas tandas', () => {
    assert.equal(app.lineaDeLoVivo({ paneles: 1, ms: 17.2 }), 'al parar: 1 panel vivo en 17 ms');
    assert.equal(app.lineaDeLoVivo({ paneles: 2, ms: 900, tandas: 5, mayor: 66.6 }),
      'al parar: 2 paneles vivos en 900 ms (5 tandas, la mayor de 67 ms)');
  });

  it('cuánto tarda la textura en estar al día tras soltar un mando', () => {
    assert.equal(app.lineaDelTrozo({ trozos: 1, ms: 171.6, mayor: 38.2, tarjeta: 4.4 }),
      'tras el mando: textura al día en 172 ms (paso mayor 38 ms, tarjeta 4 ms)');
    assert.equal(app.lineaDelTrozo({ trozos: 2, ms: 300, mayor: 40 }), 'tras el mando: textura al día en 300 ms (2 trozos, paso mayor 40 ms)');
  });
});

describe('Contador: solo si se pide', () => {
  const almacen = () => {
    const m = new Map();
    return { getItem: k => m.get(k) ?? null, setItem: (k, v) => m.set(k, v), removeItem: k => m.delete(k) };
  };

  it('sale con ?contador=1 y solo esa vez, también si se recordaba de antes', () => {
    const a = almacen();
    a.setItem('synthigme-contador', '1');
    assert.equal(contadorPedido({ busqueda: '', almacen: a }), false);
    assert.equal(a.getItem('synthigme-contador'), null);
    assert.equal(contadorPedido({ busqueda: '?contador=1', almacen: a }), true);
    assert.equal(contadorPedido({ busqueda: '', almacen: a }), false);
    assert.equal(contadorPedido({ busqueda: '?hibrida=0&contador=0', almacen: a }), false);
    assert.equal(contadorPedido({ busqueda: '?contador=1', almacen: null }), true);
  });

  it('la aplicación solo lo monta si se pidió, tras la navegación', () => {
    const js = readFileSync(path.join(RAIZ, 'src/assets/js/app.js'), 'utf8');
    assert.match(js, /initViewportNavigation\(\);\s*(\/\/[^\n]*\n\s*)*if \(contadorPedido\(\)\) iniciarContadorVista\(\);/);
  });
});
