/**
 * El pie del mueble en la navegación (module_research/mueble/estudio.md, «El pie, en la
 * aplicación»): la vista de abrir es la de antes, con el mueble igual de grande que sin pie; el
 * pie se ve al bajar o al alejar más. Para eso «la mínima» ya no es «la del encaje»: se puede
 * alejar hasta que caben también el pie y los altavoces de los lados, y los umbrales del aplanado y del doble clic siguen
 * contando desde la del encaje.
 *
 * Con la navegación de verdad sobre jsdom, a la medida del móvil y a la de un escritorio.
 */
import { describe, it, before, after, beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import { JSDOM } from 'jsdom';

const IDS = ['panel-1', 'panel-2', 'panel-3', 'panel-4', 'panel-5', 'panel-6', 'panel-output'];
const dom = new JSDOM(`<!DOCTYPE html><html><body><div id="viewportOuter"><div id="viewportInner">${
  IDS.map(id => `<div class="panel" id="${id}"><div class="fondo"></div></div>`).join('')
}</div></div></body></html>`, { url: 'http://localhost/', pretendToBeVisual: true });
const { window } = dom;
const ventana = { ancho: 764, alto: 324, dpr: 3 };
const antes = {};
const poner = (k, value) => {
  antes[k] = Object.getOwnPropertyDescriptor(globalThis, k);
  Object.defineProperty(globalThis, k, { value, configurable: true, writable: true });
};
const MARGEN = 0.95;

describe('El pie del mueble: al bajar o al alejar más', () => {
  let muebleState, calcularMueble, cajaEntera, cajasDeLosGenelec, outer;
  const vista = () => ({ ...window.__synthViewTransform });
  const nav = () => window.__synthNavState;
  const espera = (ms) => new Promise(r => setTimeout(r, ms));
  const alejar = async (veces) => {
    for (let i = 0; i < veces; i++) document.dispatchEvent(new window.CustomEvent('synth:zoomOut'));
    await espera(500);
  };
  const rueda = async (deltaY, veces = 1) => {
    for (let i = 0; i < veces; i++) {
      outer.dispatchEvent(new window.WheelEvent('wheel', { deltaY, bubbles: true, cancelable: true }));
    }
    await espera(80);
  };

  before(async () => {
    for (const k of ['document', 'localStorage', 'CustomEvent', 'Event', 'HTMLElement', 'Element', 'Node',
      'getComputedStyle', 'MutationObserver']) poner(k, window[k]);
    const fotograma = (cb) => setTimeout(() => cb(performance.now()), 16);
    poner('requestAnimationFrame', fotograma);
    poner('cancelAnimationFrame', clearTimeout);
    Object.assign(window, { requestAnimationFrame: fotograma, cancelAnimationFrame: clearTimeout });
    poner('window', window);
    window.matchMedia ??= () => ({ matches: false, addEventListener() {}, removeEventListener() {} });
    Object.defineProperty(window, 'devicePixelRatio', { get: () => ventana.dpr, configurable: true });
    outer = document.getElementById('viewportOuter');
    Object.defineProperty(outer, 'clientWidth', { get: () => ventana.ancho });
    Object.defineProperty(outer, 'clientHeight', { get: () => ventana.alto });
    muebleState = await import('../../src/assets/js/utils/muebleState.js');
    ({ calcularMueble, cajaEntera, cajasDeLosGenelec } = await import('../../src/assets/js/utils/muebleGeometry.js'));
    const navegacion = await import('../../src/assets/js/navigation/viewportNavigation.js');
    navegacion.initViewportNavigation({ outer, inner: document.getElementById('viewportInner') });
    navegacion.setupPanelDoubleTapZoom();
    await espera(100);
  });
  after(async () => {
    await espera(2200); // la vista se guarda a los 2 s de moverla
    window.close();
    for (const [k, d] of Object.entries(antes)) d ? Object.defineProperty(globalThis, k, d) : delete globalThis[k];
  });

  for (const [nombre, medida] of [
    ['móvil', { ancho: 764, alto: 324, dpr: 3 }], ['escritorio', { ancho: 1900, alto: 1010, dpr: 1 }],
    ['tableta', { ancho: 1280, alto: 800, dpr: 2 }], ['móvil de pie', { ancho: 360, alto: 800, dpr: 3 }]
  ]) {
    describe(nombre, () => {
      let abierta, m;
      const sinPie = () => Math.min(medida.ancho * MARGEN / m.anchoTotal, medida.alto * MARGEN / m.altoTotal);
      const entero = () => Math.min(medida.ancho * MARGEN / cajaEntera(m).ancho, medida.alto * MARGEN / cajaEntera(m).alto);
      beforeEach(async () => {
        Object.assign(ventana, medida);
        document.dispatchEvent(new window.CustomEvent('synth:zoomReset'));
        await espera(50);
        abierta = vista();
        m = calcularMueble({ inclinacion: 67 });
      });

      // De pie manda el ancho: el mueble se abre ya con su pie a la vista
      const siApaisada = medida.ancho > medida.alto ? it : () => {};

      siApaisada('al abrir, el mueble igual de grande que sin pie: el pie no cuenta para encajarlo', () => {
        assert.ok(Math.abs(nav().escalaDeAjuste() - sinPie()) < 1e-9);
        assert.ok(abierta.scale >= sinPie() && abierta.scale < sinPie() * 1.02, `${abierta.scale} y ${sinPie()}`);
        // Y centrado el mueble, no el mueble con su pie
        assert.ok(Math.abs(abierta.offsetY - (medida.alto - m.altoTotal * abierta.scale) / 2) < 1 / medida.dpr);
      });

      it('se puede alejar más que al abrir: hasta que cabe todo, con el pie y los altavoces', async () => {
        await alejar(12);
        const lejos = vista();
        assert.ok(Math.abs(lejos.scale - entero()) < 1e-9, `${lejos.scale} y ${entero()}`);
        assert.ok(Math.abs(nav().getMinScale() - entero()) < 1e-9);
        assert.ok(lejos.scale < abierta.scale * 0.9, 'la mínima ya no es la del encaje');
        assert.ok(m.altoConPie * lejos.scale <= medida.alto && m.anchoTotal * lejos.scale <= medida.ancho, 'cabe hasta el suelo');
        // Y queda a la vista entero: lo mismo por encima de los altavoces que por debajo del pie
        const { arriba } = cajaEntera(m);
        const [encima, debajo] = [lejos.offsetY - arriba * lejos.scale, medida.alto - lejos.offsetY - m.altoConPie * lejos.scale];
        assert.ok(Math.abs(encima - debajo) < 1 && encima > 0, `centrado de alto: ${encima} y ${debajo}`);
        // Los altavoces, dentro de la ventana por los cuatro lados (sin contar su sombra)
        const { x, fuera, alto, arriba: techo, ancho } = m.sala.genelec;
        const [izq, der] = cajasDeLosGenelec(m);
        const k = der.ancho / ancho;
        assert.ok(lejos.offsetX + (der.x + (fuera - x) * k) * lejos.scale < medida.ancho, 'el de la derecha, entero');
        assert.ok(lejos.offsetX + (izq.x + izq.ancho - (fuera - x) * k) * lejos.scale > 0, 'el de la izquierda, entero');
        assert.ok(lejos.offsetY + (der.y + (techo - alto) * k) * lejos.scale > 0, 'y por arriba');
        assert.ok(Math.abs(lejos.offsetX - (medida.ancho - m.anchoTotal * lejos.scale) / 2) < 1, `centrado de ancho: ${lejos.offsetX}`);
        // Alejado sigue con su perspectiva, y «veces el encaje» se cuenta desde la vista de abrir
        assert.equal(muebleState.getAplanado(), 0);
        assert.ok(nav().scale / nav().escalaDeEncaje() < 1);
      });

      it('desde lejos, volver a la vista general es volver a la de abrir', async () => {
        await alejar(12);
        document.dispatchEvent(new window.CustomEvent('synth:zoomReset'));
        await espera(50);
        for (const k of ['scale', 'offsetX', 'offsetY']) assert.ok(Math.abs(vista()[k] - abierta[k]) < 1e-6, k);
      });

      siApaisada('sin alejar, se puede bajar hasta ver el suelo', async () => {
        const sueloEnPantalla = () => vista().offsetY + m.altoConPie * vista().scale;
        assert.ok(sueloEnPantalla() > medida.alto, 'al abrir, el pie queda por debajo de la ventana');
        await rueda(400, 30);
        assert.equal(vista().scale, abierta.scale);
        assert.ok(sueloEnPantalla() < medida.alto, `el suelo, a la vista: ${sueloEnPantalla()} de ${medida.alto}`);
        // Hasta donde antes se podía bajar no se llegaba: el tope era el reposabrazos
        const topeDeAntes = medida.alto * 0.75 - m.altoTotal * abierta.scale;
        assert.ok(vista().offsetY < topeDeAntes - 1, 'se ha bajado más allá del reposabrazos');
      });

      siApaisada('a medio alejar, el margen para moverlo se va cerrando; en la vista de abrir, el de siempre', async () => {
        const subir = () => rueda(-400, 40);
        await subir();
        assert.ok(Math.abs(vista().offsetY - medida.alto * 0.25) < 1, 'en la de abrir, un cuarto de ventana de margen');
        document.dispatchEvent(new window.CustomEvent('synth:zoomReset'));
        await espera(50);
        await alejar(1);
        await subir();
        const s = vista().scale;
        const t = (nav().escalaDeAjuste() - s) / (nav().escalaDeAjuste() - nav().getMinScale());
        assert.ok(t > 0.05 && t <= 1, `a medio camino: ${t}`);
        const centrado = (medida.alto - (m.altoConPie - cajaEntera(m).arriba) * s) / 2;
        const tope = medida.alto * 0.25 + (centrado - medida.alto * 0.25) * t;
        assert.ok(Math.abs(vista().offsetY - tope) < 1, `${vista().offsetY} y ${tope}`);
      });

      it('al ampliar, el umbral del aplanado es el de antes: 1,3 veces la vista de abrir', async () => {
        for (let i = 0; i < 2; i++) document.dispatchEvent(new window.CustomEvent('synth:zoomIn'));
        await espera(600);
        assert.ok(vista().scale / abierta.scale > 1.3);
        assert.equal(muebleState.isMueblePlano(), true);
      });
    });
  }
});
