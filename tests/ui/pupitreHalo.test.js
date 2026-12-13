/**
 * El halo del resaltado sobre el pupitre (ui/pupitreHalo.js): qué cambios son
 * solo del resaltado, quitarlo del clon de la instantánea, dónde cae cada cosa
 * resaltada en el pupitre plano, en qué capa va y cómo se pinta (halo
 * difuminado o, en modo rendimiento, el contorno grueso del panel vivo).
 */

import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { JSDOM } from 'jsdom';
import {
  esSoloResaltado, quitarResaltado, formasDelPanel, formasDeCapa, filasDeFormas, pintarFormas, CAPAS
} from '../../src/assets/js/ui/pupitreHalo.js';

const dom = new JSDOM('<!DOCTYPE html><html><body></body></html>');
const { document, MutationObserver } = dom.window;

/** Los cambios que ve un MutationObserver al hacer `accion` sobre `el`. */
async function cambiosDe(el, accion) {
  const vistos = [];
  const o = new MutationObserver(cs => vistos.push(...cs));
  o.observe(el, { subtree: true, childList: true, attributes: true, attributeOldValue: true });
  accion(el);
  await new Promise(r => setTimeout(r, 0));
  o.disconnect();
  return vistos;
}

describe('pupitreHalo', () => {
  it('distingue los cambios que solo son del resaltado', async () => {
    const el = document.createElement('div');
    el.className = 'modulo';
    const solo = async (accion) => (await cambiosDe(el, accion)).map(esSoloResaltado);
    assert.deepEqual(await solo(e => e.classList.add('signal-flow-source')), [true]);
    assert.deepEqual(await solo(e => e.classList.replace('signal-flow-source', 'signal-flow-both')), [true]);
    assert.deepEqual(await solo(e => e.classList.remove('signal-flow-both')), [true]);
    assert.deepEqual(await solo(e => e.classList.add('active')), [false], 'otra clase cambia el dibujo');
    assert.deepEqual(await solo(e => e.className = 'modulo signal-flow-dest pin-red'), [false], 'mezclado, también');
    assert.deepEqual(await solo(e => e.setAttribute('data-valor', '3')), [false]);
    assert.deepEqual(await solo(e => e.appendChild(document.createElement('span'))), [false]);
    assert.deepEqual(await solo(e => e.setAttribute('class', e.getAttribute('class'))), [false], 'sin cambio, nada que repintar');
  });

  it('quita el resaltado del clon, dentro y fuera, y deja lo demás', () => {
    const raiz = document.createElement('div');
    raiz.className = 'panel signal-flow-active';
    raiz.innerHTML = '<div class="mod signal-flow-dest"><button class="pin-btn active signal-flow-pin-source"></button></div>';
    quitarResaltado(raiz);
    assert.equal(raiz.className, 'panel');
    assert.equal(raiz.querySelector('.mod').className, 'mod');
    assert.equal(raiz.querySelector('button').className, 'pin-btn active');
  });

  it('lleva lo resaltado a su sitio en el pupitre plano, aunque el panel esté estirado', () => {
    const panel = document.createElement('div');
    panel.innerHTML = '<div class="mod signal-flow-source"></div><div class="capa"><button class="pin-btn signal-flow-pin-dest"></button></div><div class="otro"></div>';
    Object.defineProperty(panel, 'offsetWidth', { value: 760 });
    Object.defineProperty(panel, 'offsetHeight', { value: 760 });
    // En pantalla, el panel a la mitad (380 × 380) en (100, 50)
    panel.getBoundingClientRect = () => ({ left: 100, top: 50, width: 380, height: 380 });
    panel.querySelector('.mod').getBoundingClientRect = () => ({ left: 150, top: 100, width: 40, height: 100 });
    const capa = panel.querySelector('.capa');
    Object.defineProperty(capa, 'offsetWidth', { value: 200 });
    capa.getBoundingClientRect = () => ({ left: 100, top: 50, width: 100, height: 100 });
    const pin = panel.querySelector('.pin-btn');
    Object.defineProperty(pin, 'offsetWidth', { value: 7 });
    // A mitad de la transición del scale(1.6): mide más que en reposo, pero no se usa su tamaño
    pin.getBoundingClientRect = () => ({ left: 300 - 3, top: 200 - 3, width: 6, height: 6 });
    // El hueco: 1000 × 760 px del mueble (más ancho que el panel), en (1000, 500); el pupitre en (900, 400)
    const hueco = { x: 1000, y: 500, ancho: 1000, alto: 760 };
    const formas = formasDelPanel(panel, hueco, { x: 900, y: 400 });
    assert.equal(formas.length, 2, 'lo no resaltado no cuenta');
    const [mod, p] = formas;
    const sx = 1000 / 380;
    const sy = 760 / 380;
    assert.equal(mod.tipo, 'modulo');
    assert.equal(mod.color, 'fuente');
    assert.ok(Math.abs(mod.x - (100 + 50 * sx)) < 1e-9);
    assert.ok(Math.abs(mod.y - (100 + 50 * sy)) < 1e-9);
    assert.ok(Math.abs(mod.ancho - 40 * sx) < 1e-9);
    assert.ok(Math.abs(mod.alto - 100 * sy) < 1e-9);
    assert.ok(Math.abs(mod.k - Math.sqrt((1000 / 760) * 1)) < 1e-9);
    assert.equal(p.tipo, 'pin');
    assert.equal(p.color, 'destino');
    // 7 px de reposo, a la mitad en pantalla, por 1.6; centrado donde está el pin
    const lado = 7 * 0.5 * 1.6;
    assert.ok(Math.abs(p.ancho - lado * sx) < 1e-9 && Math.abs(p.alto - lado * sy) < 1e-9);
    assert.ok(Math.abs(p.x + p.ancho / 2 - (100 + 200 * sx)) < 1e-9);
    assert.ok(Math.abs(p.y + p.alto / 2 - (100 + 150 * sy)) < 1e-9);
  });

  it('sin nada resaltado o sin maquetar, ninguna forma', () => {
    const panel = document.createElement('div');
    panel.innerHTML = '<div class="mod"></div>';
    assert.deepEqual(formasDelPanel(panel, { x: 0, y: 0, ancho: 1, alto: 1 }, { x: 0, y: 0 }), []);
    panel.firstChild.classList.add('signal-flow-dest');
    assert.deepEqual(formasDelPanel(panel, { x: 0, y: 0, ancho: 1, alto: 1 }, { x: 0, y: 0 }), [], 'JSDOM: caja vacía');
  });

  it('reparte por capas: lo que envía y recibe alterna, salvo en modo rendimiento', () => {
    assert.deepEqual(CAPAS, ['fijo', 'ambos-fuente', 'ambos-destino']);
    const formas = [
      { tipo: 'modulo', color: 'fuente' }, { tipo: 'pin', color: 'destino' }, { tipo: 'modulo', color: 'ambos' }
    ];
    const tintas = (capa, r) => formasDeCapa(formas, capa, r).map(f => `${f.color}:${f.tinta}`);
    assert.deepEqual(tintas('fijo', false), ['fuente:fuente', 'destino:destino']);
    assert.deepEqual(tintas('ambos-fuente', false), ['ambos:fuente']);
    assert.deepEqual(tintas('ambos-destino', false), ['ambos:destino']);
    assert.deepEqual(tintas('fijo', true), ['fuente:fuente', 'destino:destino', 'ambos:ambos']);
    assert.deepEqual(tintas('ambos-fuente', true), []);
  });

  it('las filas del halo incluyen lo que se difumina alrededor', () => {
    assert.equal(filasDeFormas([]), null);
    const [v0, v1] = filasDeFormas([{ y: 100, alto: 50, k: 1 }, { y: 400, alto: 10, k: 2 }]);
    assert.equal(v0, 100 - 30);
    assert.equal(v1, 410 + 60);
  });

  it('pinta el halo difuminado como el panel vivo y, en modo rendimiento, el contorno', () => {
    const registro = [];
    const ctx = new Proxy({ canvas: { width: 500, height: 500 } }, {
      get(t, k) {
        if (k in t) return t[k];
        return (...a) => registro.push([k, ...a.map(x => (typeof x === 'number' ? Math.round(x * 100) / 100 : x))]);
      },
      set(t, k, v) { t[k] = v; registro.push([`=${String(k)}`, v]); return true; }
    });
    const mod = { tipo: 'modulo', color: 'destino', tinta: 'destino', x: 10, y: 20, ancho: 100, alto: 200, k: 1 };
    pintarFormas(ctx, [mod], 0.5, { colores: { fuente: '0, 229, 255', destino: '255, 23, 68' } });
    assert.ok(registro.some(([k, v]) => k === '=shadowBlur' && v === 9), 'blur 18 px del panel, a la mitad');
    assert.ok(registro.some(([k, v]) => k === '=shadowColor' && v === 'rgba(255, 23, 68, 0.85)'));
    assert.ok(registro.some(([k]) => k === 'clip'), 'sin pintar dentro del módulo');
    registro.length = 0;
    pintarFormas(ctx, [{ ...mod, color: 'ambos', tinta: 'ambos' }], 0.5, { rendimiento: true });
    assert.ok(!registro.some(([k, v]) => k === '=shadowBlur' && v > 0), 'nada difuminado');
    assert.ok(registro.some(([k, v]) => k === '=lineWidth' && v === 1.5), 'contorno de 3 px a la mitad');
    assert.ok(registro.some(([k]) => k === 'setLineDash'), 'a trazos, como signal-flow-both');
    registro.length = 0;
    pintarFormas(ctx, [{ tipo: 'pin', color: 'fuente', tinta: 'fuente', x: 0, y: 0, ancho: 10, alto: 8, k: 1 }], 1);
    assert.ok(registro.some(([k, cx, cy, rx, ry]) => k === 'ellipse' && cx === 5 && cy === 4 && rx === 5 && ry === 4), 'el pin, una elipse en su sitio');
  });
});
