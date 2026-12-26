/**
 * El teclado bajo la mesa sin WebGL (ui/pintorTeclado2D.js): cae donde lo pone el sombreador de vértices de
 * ui/pintorTeclado.js, y ui/tecladoEnMueble.js lo usa solo si no hay WebGL, y lo repinta con cada tecla.
 * Comparado con el de WebGL, píxel a píxel: design/mueble/probar_teclado_sin_webgl.mjs.
 */

import { after, before, describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { JSDOM } from 'jsdom';
import { POR_VERTICE, mallaTeclado } from '../../src/assets/js/utils/volumenTeclado.js';
import { volumenDelTeclado } from '../../src/assets/js/utils/escenaMueble.js';
import { calcularMueble } from '../../src/assets/js/utils/muebleGeometry.js';
import { carasEnPantalla } from '../../src/assets/js/ui/pintorTeclado2D.js';

const g = calcularMueble({ inclinacion: 67, margenMinimo: 300 });
const vista = { s: .5, x: -120, y: 40, w: 1700, h: 600 };
const dormir = (ms) => new Promise(r => setTimeout(r, ms));

/** Un contexto 2D de mentira: apunta lo que se le pide. */
function contexto2D(canvas, apuntes) {
  const base = { canvas, globalAlpha: 1, globalCompositeOperation: 'source-over' };
  return new Proxy(base, {
    get: (o, k) => (k in o ? o[k] : (...a) => {
      apuntes.push([k, ...a]);
      if (k === 'createLinearGradient') return { addColorStop() {} };
      if (k === 'createImageData') return { data: new Uint8ClampedArray(a[0] * a[1] * 4) };
    }),
    set: (o, k, v) => { o[k] = v; return true; }
  });
}

describe('El teclado en 2D: dónde cae', () => {
  for (const plano of [0, .4, 1]) {
    const volumen = { ...volumenDelTeclado(g), plano };
    const malla = mallaTeclado(volumen.malla);
    const caras = carasEnPantalla(malla, g, vista, volumen);

    it(`cada esquina, donde el sombreador de vértices (plano ${plano})`, () => {
      const mix = (a, b) => a + (b - a) * plano;
      assert.equal(caras.length, malla.length / POR_VERTICE / 6);
      caras.forEach(({ esquinas }, n) => esquinas.forEach((e, i) => {
        const [x, y, z, yp, zp] = malla.subarray((n * 6 + [0, 1, 2, 5][i]) * POR_VERTICE);
        // Término a término, los VERTICES de ui/pintorTeclado.js, y de la ventana (-1 a 1) a píxeles
        const w = 1 - mix(volumen.z + z * volumen.mm, zp * volumen.mm) / volumen.perspectiva;
        const mx = volumen.centro + x * volumen.mm - g.origen.x + g.origen.x * w;
        const my = volumen.suelo - mix(y, yp) * volumen.mm + g.origen.y * w;
        const px = (vista.x * w + vista.s * mx) * 2 / vista.w - w;
        const py = (vista.y * w + vista.s * my) * 2 / vista.h - w;
        assert.ok(Math.abs(e.x - (px / w + 1) / 2 * vista.w) < 1e-3, `x ${e.x}`);
        assert.ok(Math.abs(e.y - (py / w + 1) / 2 * vista.h) < 1e-3, `y ${e.y}`);
      }));
    });

    it(`lo que lleva dibujo tiene los cantos horizontales, que por eso se puede pintar por filas (plano ${plano})`, () => {
      for (const { esquinas: [a, b, c, d], tinta, mancha } of caras) {
        if (tinta >= .999 && !mancha) continue;
        for (const [p, q] of [[a, b], [c, d]]) assert.ok(Math.abs(p.y - q.y) < 1e-3 && Math.abs(p.w - q.w) < 1e-6);
      }
    });
  }
});

describe('El teclado en el mueble, sin WebGL', () => {
  let dom, teclado, apuntes, pedidos;
  const antes = {};
  const poner = (k, v) => { antes[k] = Object.getOwnPropertyDescriptor(globalThis, k); Object.defineProperty(globalThis, k, { value: v, configurable: true, writable: true }); };

  before(async () => {
    dom = new JSDOM('<body><div id="viewportInner"></div></body>', { url: 'http://localhost/', pretendToBeVisual: true });
    const w = dom.window;
    for (const k of ['window', 'document', 'localStorage', 'CustomEvent', 'MutationObserver', 'Element', 'HTMLElement', 'Event']) poner(k, k === 'window' ? w : w[k]);
    poner('Image', class { set src(_) { setTimeout(() => this.onload(), 0); } });
    apuntes = [];
    pedidos = [];
    w.HTMLCanvasElement.prototype.getContext = function (tipo) {
      const suyo = this.classList.contains('mueble-teclado-lienzo');
      if (suyo) pedidos.push(tipo);
      if (tipo !== '2d') return null;
      return this.cx2d ??= contexto2D(this, suyo ? apuntes : []);
    };
    const estado = await import('../../src/assets/js/utils/muebleState.js');
    const { crearTecladoEnMueble } = await import('../../src/assets/js/ui/tecladoEnMueble.js');
    estado.setModoTrabajo('zoom');
    estado.setVistaGeneral('mueble');
    estado.setAplanado(0);
    teclado = crearTecladoEnMueble({ url: 'x.svg', hibrida: () => false });
    const inner = w.document.getElementById('viewportInner');
    inner.append(teclado.lienzo, teclado.caja);
    teclado.caja.querySelector('.mueble-teclado__sitio').innerHTML = '<svg><path id="lower-C4" class="white-key"/></svg>';
    teclado.colocar();
    await dormir(20);
  });
  after(() => { for (const [k, d] of Object.entries(antes)) if (d) Object.defineProperty(globalThis, k, d); else delete globalThis[k]; });

  it('pide WebGL, y sin él lo pinta en 2D', () => {
    assert.deepEqual(pedidos, ['webgl2', 'webgl', '2d']);
    assert.ok(!teclado.lienzo.classList.contains('escondido'));
    assert.ok(apuntes.filter(([que]) => que === 'drawImage').length > 100);
  });

  it('una tecla que baja lo repinta, con una cara más', async () => {
    const cuantas = async (cambio) => { apuntes.length = 0; cambio(); await dormir(5); return apuntes.filter(([que]) => que === 'drawImage').length; };
    const tecla = document.getElementById('lower-C4');
    const baja = await cuantas(() => tecla.classList.add('key-pressed'));
    const sube = await cuantas(() => tecla.classList.remove('key-pressed'));
    assert.ok(sube > 100 && baja > sube, `${baja} y ${sube}`);
  });

  it('al empezar a volver de cerca, el SVG se quita ya: no se ven los dos', () => {
    teclado.caja.classList.remove('en-volumen');
    teclado.animar(() => .5, 0);
    assert.ok(teclado.caja.classList.contains('en-volumen'));
  });
});
