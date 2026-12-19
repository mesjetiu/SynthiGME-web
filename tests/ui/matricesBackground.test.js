/**
 * Fondos vectoriales de las matrices (paneles 5 y 6): la letra de los rótulos.
 *
 * Fija lo que se dio por bueno al pasar los números y rótulos de la sans-serif
 * de cada máquina (y, en el 6, curvas sueltas de DejaVu) a la letra de la chapa
 * (design/panels/Matrices/generar_matrices.py, module_research/matrices/fuente.md):
 * - ninguna fuente: los rótulos van a trazos (Roboto; en el fuente, un <use> por
 *   letra; en la web, todas en un solo trazado) y el título también (Microgramma). El
 *   título fue <text> hasta que el fondo pasó a cargarse como imagen (plan
 *   «Firefox fluido», 12-dic-2026): una imagen no ve las fuentes de la
 *   página, y el SVG tiene que bastarse solo;
 * - text-rendering="geometricPrecision" (ver el panel 4);
 * - los verticales, en letras apiladas de pie: nada girado;
 * - ids y clases con el prefijo del panel (el SVG fue en línea en la página, y
 *   así puede volver a ir);
 * - las líneas de la rejilla, exactamente las de antes (los pines y la
 *   rejilla no se mueven: decisión del 26-nov).
 */

import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createHash } from 'node:crypto';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const leer = (rel) => readFileSync(path.join(ROOT, rel), 'utf8');

/** Huella de las líneas de la rejilla (trazados sin relleno), ordenadas. */
function huellaLineas(svg) {
  const css = Object.fromEntries([...svg.matchAll(/\.(p\dc\d+)\{([^}]*)\}/g)].map(m => [m[1], m[2]]));
  const ds = [...svg.matchAll(/<path ([^>]*)\/>/g)]
    .map(m => m[1])
    .filter(a => (a.match(/class="([^"]*)"/)?.[1] ?? '').split(' ').some(c => (css[c] ?? '').includes('fill:none')))
    .map(a => a.match(/ d="([^"]*)"/)[1])
    .sort();
  return [ds.length, createHash('sha256').update(ds.join('\n')).digest('hex').slice(0, 16)];
}

const PANELES = [
  // panel, título, rótulos de la tabla, líneas (número y huella de antes del cambio)
  { n: 5, titulo: ['AUDIO', 'SIGNALS'], rotulos: 434, lineas: [219, 'db2743ba6e5240dc'] },
  { n: 6, titulo: ['CONTROL', 'VOLTAGES'], rotulos: 437, lineas: [234, 'cdc29bb4ecc0649c'] },
];

for (const { n, titulo, rotulos, lineas } of PANELES) {
  const svg = leer(`src/assets/panels/panel${n}_bg.svg`);
  const tabla = JSON.parse(leer(`design/panels/Matrices/rotulos_panel${n}.json`));

  describe(`Panel ${n} - letra de la matriz`, () => {

    it('la web lo pone como imagen y el service worker lo precachea', () => {
      const app = leer('src/assets/js/app.js');
      assert.match(app,
        new RegExp(`^\\s*injectPanelSvgImageBackground\\('panel-${n}', '\\./assets/panels/panel${n}_bg\\.svg'\\)`, 'm'));
      assert.doesNotMatch(app, new RegExp(`injectInlinePanelSvgBackground\\('panel-${n}'`));
      assert.match(leer('src/sw.js'), new RegExp(`'\\./assets/panels/panel${n}_bg\\.svg'`));
    });

    it('con las letras donde dicen sus métricas (geometricPrecision)', () => {
      assert.match(svg, /^<svg text-rendering="geometricPrecision"[^>]* viewBox="0 0 210 210"/);
    });

    it('ninguna fuente: como imagen no vería las de la página', () => {
      assert.doesNotMatch(svg, /font-family|@font-face/);
      assert.doesNotMatch(svg, /Nubolts|sans-serif|DejaVu|Roboto/);
    });

    it('ningún <text>: el título también va a trazos', () => {
      assert.doesNotMatch(svg, /<text\b/);
      // las dos palabras del título, un trazado cada una (su etiqueta la quita el optimizador)
      const gen = leer('design/panels/Matrices/generar_matrices.py');
      assert.match(gen, /out\.append\(trazos\(/);
      assert.equal(titulo.length, 2);
    });

    it('los rótulos, a trazos: en el fuente un <use> por letra, y en la web todas en un solo trazado', () => {
      // Una letra, un <use>: así se generan (design/panels/Matrices/generar_matrices.py)
      const fuente = leer(`design/panels/Panel${n}/panel${n}_source.svg`);
      const glifos = new Map([...fuente.matchAll(/<path id="(p\d+g\d+)" d="([^"]*)"/g)].map(m => [m[1], m[2]]));
      const usos = [...fuente.matchAll(/<use href="#(p\d+g\d+)"/g)].map(m => m[1]);
      const letras = tabla.reduce((s, e) =>
        s + (e.clase === 'apilado' ? e.lineas.map(l => l[0]).join('') : e.s).replace(/ /g, '').length, 0);
      assert.equal(usos.length, letras);
      assert.equal(tabla.length, rotulos);
      // 1400 dibujos sueltos eran casi todo lo que costaba pintar el panel tras un zoom
      assert.doesNotMatch(svg, /<use\b/);
      const juntas = [...svg.matchAll(/<path transform="scale\(0\.01\)" d="([^"]*)"/g)];
      assert.equal(juntas.length, 1);
      const contornos = (d) => d.match(/m/gi).length;
      assert.equal(contornos(juntas[0][1]), usos.reduce((s, u) => s + contornos(glifos.get(u)), 0), 'están todas');
    });

    it('los verticales, apilados de pie: nada girado', () => {
      assert.doesNotMatch(svg, /rotate\(/);
      assert.ok(tabla.some(e => e.clase === 'apilado'));
      for (const e of tabla.filter(e => e.clase === 'apilado')) {
        assert.ok(e.lineas.length > 1 && typeof e.y0 === 'number', `${e.s}: sin líneas o sin arranque`);
      }
    });

    it('ids y clases con el prefijo del panel (va en línea en la página)', () => {
      for (const m of svg.matchAll(/ id="([^"]+)"/g)) assert.ok(m[1].startsWith(`p${n}`), `id: ${m[1]}`);
      for (const m of svg.matchAll(/class="([^"]+)"/g)) {
        for (const c of m[1].split(/\s+/)) assert.ok(c.startsWith(`p${n}c`), `clase: ${c}`);
      }
    });

    it('las líneas de la rejilla, exactamente las de antes', () => {
      assert.deepEqual(huellaLineas(svg), lineas);
    });

    it('la numeración, al centro de su casilla y cada fila a la misma altura', () => {
      const col = tabla.filter(e => e.clase === 'col');
      assert.equal(col.length, 132);              // 66 arriba y 66 abajo
      const alturas = new Set(col.map(e => e.cy));
      assert.equal(alturas.size, 2, `numeración de columnas a ${alturas.size} alturas`);
      const fila = tabla.filter(e => e.clase === 'fila');
      assert.equal(fila.length, 120);             // 60 a cada lado
      assert.equal(new Set(fila.map(e => e.cx)).size, 2);
    });
  });
}
