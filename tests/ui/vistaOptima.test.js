/**
 * La vista óptima (Carlos, 19-dic-2026): se abre con el mueble entero a la vista y
 * el pupitre a 67°, y el doble clic o el doble toque, estando ampliado, vuelve
 * exactamente a ella, se haya ampliado como se haya ampliado.
 *
 * Con la navegación de verdad sobre jsdom, a la medida del móvil y a la de un
 * escritorio.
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

describe('La vista óptima: al abrir y con el doble clic', () => {
  let muebleState, proporciones, calcularMueble, cajaDeAbrir, outer;
  const vista = () => ({ ...window.__synthViewTransform });
  /** Lo que tarda en llegar: el zoom (600 ms) y, si acaba de cruzar el umbral, la perspectiva (360 ms más). */
  const LLEGAR = 1100;
  const espera = (ms) => new Promise(r => setTimeout(r, ms));
  const igual = (a, b, que) => {
    for (const k of ['scale', 'offsetX', 'offsetY']) {
      assert.ok(Math.abs(a[k] - b[k]) < 1e-6, `${que}: ${k} ${a[k]}, y al abrir ${b[k]}`);
    }
  };
  const dobleClic = async (id) => {
    document.querySelector(`#${id} .fondo`).dispatchEvent(new window.MouseEvent('dblclick', { bubbles: true, cancelable: true }));
    await espera(LLEGAR);
  };
  const dobleToque = async (id) => {
    for (let i = 0; i < 2; i++) {
      const ev = new window.Event('touchend', { bubbles: true, cancelable: true });
      ev.touches = [];
      ev.changedTouches = [{ clientX: 300, clientY: 100 }];
      document.querySelector(`#${id} .fondo`).dispatchEvent(ev);
    }
    await espera(LLEGAR);
  };
  /** Ampliar sin ir a ningún panel, como con el menú, el pellizco o la rueda. */
  const ampliarSuelto = async (veces) => {
    for (let i = 0; i < veces; i++) document.dispatchEvent(new window.CustomEvent('synth:zoomIn'));
    await espera(500);
  };

  before(async () => {
    for (const k of ['document', 'localStorage', 'CustomEvent', 'Event', 'HTMLElement', 'Element', 'Node',
      'getComputedStyle', 'MutationObserver']) poner(k, window[k]);
    // Los fotogramas, con el mismo reloj que performance.now() (el de jsdom lleva otro origen)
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
    ({ PROPORCIONES_MUEBLE: proporciones } = await import('../../src/assets/js/utils/muebleProporciones.js'));
    ({ calcularMueble, cajaDeAbrir } = await import('../../src/assets/js/utils/muebleGeometry.js'));
    const nav = await import('../../src/assets/js/navigation/viewportNavigation.js');
    nav.initViewportNavigation({ outer, inner: document.getElementById('viewportInner') });
    nav.setupPanelDoubleTapZoom();
    await espera(100);
  });
  after(async () => {
    await espera(2200); // la vista se guarda a los 2 s de moverla
    window.close();
    for (const [k, d] of Object.entries(antes)) d ? Object.defineProperty(globalThis, k, d) : delete globalThis[k];
  });

  describe('al girar el móvil', () => {
    const girar = async (ancho, alto) => {
      Object.assign(ventana, { ancho, alto });
      window.dispatchEvent(new window.Event('resize'));
      await espera(LLEGAR);
    };
    /** Los px que ocupa el panel 5, y dónde cae su centro. */
    const panel5 = () => {
      const h = muebleState.geometriaVista({ aplanado: 1 }).g.huecos['panel-5'], v = vista();
      return { lado: h.ancho * v.scale, x: v.offsetX + (h.x + h.ancho / 2) * v.scale, y: v.offsetY + (h.y + h.alto / 2) * v.scale };
    };
    beforeEach(async () => {
      Object.assign(ventana, { ancho: 852, alto: 393, dpr: 3 });
      document.dispatchEvent(new window.CustomEvent('synth:zoomReset'));
      await espera(50);
    });

    it('en un panel, se sigue en él, entero y centrado; y a la vuelta, también', async () => {
      await dobleClic('panel-5');
      const tumbado = vista();
      await girar(393, 852);
      const { lado, x, y } = panel5();
      assert.ok(lado > 330 && lado <= 393, `llena el ancho: ${lado}`);
      assert.ok(Math.abs(x - 393 / 2) < 2 && Math.abs(y - 852 / 2) < 2, `centrado: ${x}, ${y}`);
      await girar(852, 393);
      igual(vista(), tumbado, 'tras girar dos veces');
    });

    it('con la vista puesta a mano, lo del centro sigue en el centro y del mismo tamaño', async () => {
      await ampliarSuelto(5);
      const a = vista();
      await girar(393, 852);
      const b = vista();
      assert.ok(Math.abs(b.scale / a.scale - 1) < 0.05, `de ${a.scale} a ${b.scale}`);
      assert.ok(Math.abs((852 / 2 - a.offsetX) / a.scale - (393 / 2 - b.offsetX) / b.scale) < 5, 'el centro');
    });

    it('en la vista general, se vuelve a encajar', async () => {
      const a = vista();
      await girar(393, 852);
      assert.ok(vista().scale < a.scale);
      await girar(852, 393);
      igual(vista(), a, 'tras girar dos veces');
    });
  });

  for (const [nombre, medida] of [
    ['móvil', { ancho: 764, alto: 324, dpr: 3 }], ['escritorio', { ancho: 1900, alto: 1010, dpr: 1 }]
  ]) {
    describe(nombre, () => {
      let abierta;
      beforeEach(async () => {
        Object.assign(ventana, medida);
        document.dispatchEvent(new window.CustomEvent('synth:zoomReset'));
        await espera(50);
        abierta = vista();
      });

      it('se abre con el mueble a 67°, entero y centrado', () => {
        assert.equal(proporciones.inclinacion.porDefecto, 67);
        const { g } = muebleState.geometriaVista();
        assert.equal(Math.round(g.inclinacion), 67);
        const m = calcularMueble({ inclinacion: 67 });
        const caja = cajaDeAbrir(m, true);
        const ancho = m.anchoTotal * abierta.scale;
        const alto = caja.alto * abierta.scale;
        assert.ok(caja.ancho * abierta.scale <= medida.ancho + 1e-6 && alto <= medida.alto + 1e-6, 'cabe el encuadre');
        assert.ok(caja.ancho * abierta.scale > medida.ancho - 1 || alto > medida.alto - 1, 'y llena la ventana');
        // El desplazamiento va a píxeles enteros de la pantalla
        const pixel = 1 / medida.dpr;
        assert.ok(Math.abs(abierta.offsetX - (medida.ancho - ancho) / 2) < pixel, 'centrado de lado');
        assert.ok(Math.abs(abierta.offsetY + caja.arriba * abierta.scale - (medida.alto - alto) / 2) < pixel, 'y de alto');
      });

      it('doble clic en un panel, lo acerca; otro, vuelve a la vista de abrir', async () => {
        await dobleClic('panel-5');
        assert.ok(vista().scale > abierta.scale * 1.3, 'se ha acercado');
        assert.equal(muebleState.isMueblePlano(), true);
        await dobleClic('panel-5');
        igual(vista(), abierta, 'tras el doble clic');
        assert.equal(muebleState.getAplanado(), 0, 'y con su perspectiva');
      });

      it('ampliado sin ir a un panel, el doble clic también vuelve a ella', async () => {
        await ampliarSuelto(4);
        assert.ok(vista().scale > abierta.scale * 1.3, 'ampliado');
        await dobleClic('panel-2');
        igual(vista(), abierta, 'tras el doble clic');
        assert.equal(muebleState.getAplanado(), 0);
      });

      it('y el doble toque en otro panel que el que se acercó, igual', async () => {
        await dobleToque('panel-1');
        assert.ok(vista().scale > abierta.scale * 1.3, 'se ha acercado');
        await dobleToque('panel-2');
        igual(vista(), abierta, 'tras el doble toque');
        // Y desde ahí, el siguiente vuelve a acercar, aunque sea el mismo panel
        await dobleToque('panel-2');
        assert.ok(vista().scale > abierta.scale * 1.3, 'se acerca otra vez');
      });
    });
  }
});
