/**
 * Las páginas de prueba de techo del zoom (src/pruebas/techo/; design/zoom-general/ESTUDIO.md,
 * «las dos pruebas de techo»): el mueble entero como imágenes, en HTML y en WebGL, para decidir
 * en el móvil si hace falta migrar a un motor de lienzo.
 *
 * Aquí se fija lo que no necesita navegador: que la escena que usan es la del mueble de la
 * aplicación (misma geometría, mismas imágenes en disco), las cuentas del zoom y del resumen
 * de fotogramas, y que las páginas se publican sin entrar en la PWA. Lo demás (que montan, que
 * el pellizco amplía, que se afina al soltar) lo comprueba, con navegador,
 * design/zoom-general/techo/medir_techo.mjs.
 */

import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

import { describirEscena, NIVELES_MUEBLE, NIVELES_PANEL } from '../../design/zoom-general/techo/escena.mjs';
import { calcularMueble, cajaProyectada, proyectarPupitre } from '../../src/assets/js/utils/muebleGeometry.js';
import {
  centro, encaje, esquinas, estadoCentrado, estadoDeEncaje, estadoIntermedio, limitar, lineaDeResumen,
  nivelPara, proyectar, resumirFotogramas, seVe, zoomEnPunto, ZOOM_MAX
} from '../../src/pruebas/techo/nucleo.js';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const TECHO = path.join(ROOT, 'src/pruebas/techo');
const escena = JSON.parse(readFileSync(path.join(TECHO, 'escena.json'), 'utf8'));
const movil = { w: 800, h: 360 };
const cerca = (a, b, tol = 1e-6) => Math.abs(a - b) <= tol;

describe('Pruebas de techo: la escena es el mueble de la aplicación', () => {
  it('escena.json es la que sale hoy de la geometría del mueble (si cambian las proporciones, regenerar)', () => {
    assert.deepEqual(escena, JSON.parse(JSON.stringify(describirEscena())),
      'regenerar con: node design/zoom-general/techo/generar.mjs');
  });

  it('lleva el armario, el pupitre, el reposabrazos y los once paneles, en el orden de pintado', () => {
    assert.deepEqual(escena.piezas.map(p => p.id), [
      'armario', 'panel-1', 'panel-2', 'panel-3', 'panel-4',
      'panel-a', 'panel-b', 'panel-c', 'panel-d',
      'pupitre', 'panel-5', 'panel-6', 'panel-output', 'reposabrazos'
    ]);
    assert.deepEqual(escena.piezas.filter(p => p.plano === 'pupitre').map(p => p.id),
      ['pupitre', 'panel-5', 'panel-6', 'panel-output']);
  });

  it('cada pieza tiene sus niveles de detalle, de menor a mayor, y sus imágenes existen', () => {
    for (const p of escena.piezas) {
      const esperados = p.id.startsWith('panel-') ? NIVELES_PANEL : NIVELES_MUEBLE;
      assert.deepEqual(p.niveles.map(n => n.px), esperados, p.id);
      for (const n of p.niveles) assert.ok(existsSync(path.join(TECHO, n.f)), n.f);
    }
  });

  it('la proyección del pupitre es la de la aplicación (perspective + rotateX con su origen)', () => {
    const m = calcularMueble();
    for (const [x, y] of [[300, 1100], [1884.785, 1500], [3300, 1990]]) {
      const a = proyectarPupitre(m, x, y);
      const b = proyectar(escena, x, y);
      assert.ok(cerca(a.x, b.x, 0.01) && cerca(a.y, b.y, 0.01), `(${x}, ${y})`);
    }
    // Y las esquinas de un panel del pupitre caen donde la aplicación pone su trapecio
    const p5 = escena.piezas.find(p => p.id === 'panel-5');
    const caja = cajaProyectada(m, m.huecos['panel-5']);
    const xs = esquinas(escena, p5).map(e => e.x);
    assert.ok(cerca(Math.min(...xs), caja.x, 0.01) && cerca(Math.max(...xs) - Math.min(...xs), caja.ancho, 0.01));
  });

  it('el mueble entero cabe en la caja de la escena', () => {
    for (const p of escena.piezas) {
      for (const e of esquinas(escena, p)) {
        assert.ok(e.x >= -0.5 && e.x <= escena.ancho + 0.5 && e.y >= -0.5 && e.y <= escena.alto + 0.5, p.id);
      }
    }
  });
});

describe('Pruebas de techo: las cuentas del zoom', () => {
  it('arranca con todo a la vista, como la aplicación: el 95 % de la ventana y centrado', () => {
    const e = estadoDeEncaje(movil, escena);
    assert.ok(cerca(e.s, Math.min(800 * 0.95 / escena.ancho, 360 * 0.95 / escena.alto)));
    assert.ok(cerca(e.x, (800 - escena.ancho * e.s) / 2) && cerca(e.y, (360 - escena.alto * e.s) / 2));
  });

  it('la escala no baja del encaje ni pasa de ×6', () => {
    const min = encaje(movil, escena);
    assert.ok(cerca(limitar({ x: 0, y: 0, s: min / 10 }, movil, escena).s, min));
    assert.ok(cerca(limitar({ x: 0, y: 0, s: min * 100 }, movil, escena).s, min * ZOOM_MAX));
    assert.equal(ZOOM_MAX, 6);
  });

  it('ampliado, el mueble no se sale de la ventana por ningún lado', () => {
    const s = encaje(movil, escena) * 4;
    const izq = limitar({ x: 500, y: 500, s }, movil, escena);
    assert.ok(cerca(izq.x, 0) && cerca(izq.y, 0));
    const der = limitar({ x: -1e6, y: -1e6, s }, movil, escena);
    assert.ok(cerca(der.x, 800 - escena.ancho * s) && cerca(der.y, 360 - escena.alto * s));
  });

  it('el zoom deja quieto lo que hay bajo los dedos', () => {
    const a = { x: -120, y: -40, s: 0.5 };
    const b = zoomEnPunto(a, 300, 200, 0.9);
    assert.ok(cerca((300 - a.x) / a.s, (300 - b.x) / b.s) && cerca((200 - a.y) / a.s, (200 - b.y) / b.s));
  });

  it('la prueba automática va de un encuadre a otro: escala geométrica, extremos exactos', () => {
    const c = centro(escena, escena.piezas.find(p => p.id === 'panel-3'));
    const a = estadoDeEncaje(movil, escena);
    const b = estadoCentrado(movil, escena, c.x, c.y, 6);
    assert.ok(cerca(b.s / a.s, 6));
    const medio = estadoIntermedio(a, b, 0.5, movil);
    assert.ok(cerca(medio.s, Math.sqrt(a.s * b.s)));
    const fin = estadoIntermedio(a, b, 1, movil);
    assert.ok(cerca(fin.x, b.x) && cerca(fin.y, b.y) && cerca(fin.s, b.s));
  });

  it('con todo a la vista bastan las imágenes pequeñas; de cerca, la grande de lo que se ve y solo de eso', () => {
    const lejos = estadoDeEncaje(movil, escena);
    for (const p of escena.piezas) assert.equal(nivelPara(escena, p, lejos, movil, 3), 0, p.id);
    const p3 = escena.piezas.find(p => p.id === 'panel-3');
    const c = centro(escena, p3);
    const cercaDe3 = estadoCentrado(movil, escena, c.x, c.y, 6);
    assert.equal(nivelPara(escena, p3, cercaDe3, movil, 3), 2);
    const p5 = escena.piezas.find(p => p.id === 'panel-5');
    assert.equal(seVe(escena, p5, cercaDe3, movil), false);
    assert.equal(nivelPara(escena, p5, cercaDe3, movil, 3), 0);
  });
});

describe('Pruebas de techo: el resumen de fotogramas de un gesto', () => {
  it('un gesto a 60 por segundo, sin tirones', () => {
    const t = Array.from({ length: 61 }, (_, i) => i * (1000 / 60));
    const r = resumirFotogramas(t, 1000 / 60);
    assert.equal(r.n, 60);
    assert.ok(cerca(r.fps, 60, 0.01) && cerca(r.peor, 1000 / 60, 0.01));
    assert.equal(r.largos, 0);
  });

  it('un tirón cuenta como fotograma largo y es el peor', () => {
    const t = [0, 16.7, 33.3, 50, 150, 166.7, 183.3];
    const r = resumirFotogramas(t, 16.7);
    assert.equal(r.largos, 1);
    assert.ok(cerca(r.peor, 100));
    assert.ok(r.fps < 40);
  });

  it('en una pantalla de 120 Hz, ir a 60 son todos largos', () => {
    const t = Array.from({ length: 31 }, (_, i) => i * (1000 / 60));
    assert.equal(resumirFotogramas(t, 1000 / 120).largos, 30);
  });

  it('sin fotogramas bastantes no hay resumen', () => {
    assert.equal(resumirFotogramas([0, 16], 16.7), null);
    assert.equal(resumirFotogramas([], 16.7), null);
  });

  it('la línea que se lee en pantalla lleva los fps, el peor fotograma y los largos', () => {
    const linea = lineaDeResumen({ tipo: 'dedos', de: 1, a: 3.4, fps: 58.6, peor: 34.2, largos: 3, n: 120, dur: 2140 });
    assert.equal(linea, 'dedos ×1,0→×3,4 · 59 fps · peor 34 ms · largos 3/120 · 2,1 s');
  });
});

describe('Pruebas de techo: se publican, fuera de la PWA', () => {
  it('las dos páginas existen, con su contador a la vista, y no cargan nada de fuera', () => {
    for (const f of ['html.html', 'webgl.html', 'index.html']) {
      const html = readFileSync(path.join(TECHO, f), 'utf8');
      assert.ok(!/https?:\/\//.test(html), `${f} no debe cargar nada externo`);
      if (f !== 'index.html') assert.match(html, /id="contador"/);
    }
    for (const f of ['html.js', 'webgl.js', 'comun.js', 'nucleo.js']) {
      assert.ok(!/from\s+['"](?!\.\/)/.test(readFileSync(path.join(TECHO, f), 'utf8')), `${f}: solo módulos de la carpeta`);
    }
  });

  it('el build de la web copia src/pruebas a docs/pruebas (y no a la aplicación de escritorio)', () => {
    const build = readFileSync(path.join(ROOT, 'scripts/build.mjs'), 'utf8');
    assert.match(build, /if \(outDirName === 'docs'\) \{[\s\S]*?copyDirectory\(path\.join\(srcDir, 'pruebas'\), path\.join\(outDir, 'pruebas'\)\)/);
  });

  it('el service worker deja pasar pruebas/ sin guardarlo ni servirlo de la caché', () => {
    const sw = readFileSync(path.join(ROOT, 'src/sw.js'), 'utf8');
    const fetchHandler = sw.slice(sw.indexOf("addEventListener('fetch'"));
    const salida = fetchHandler.indexOf("includes('/pruebas/')");
    assert.ok(salida > 0 && salida < fetchHandler.indexOf('event.respondWith'), 'la salida va antes de respondWith');
    assert.ok(!/pruebas/.test(sw.slice(0, sw.indexOf("addEventListener('install'"))), 'pruebas/ no está en lo que se precarga');
  });
});
