/**
 * El mueble entero en la navegación (module_research/mueble/estudio.md, «La vista de abrir, con todo»):
 * en el modo zoom se abre con el mueble hasta el suelo y un altavoz a cada lado (Carlos, 20-dic-2026),
 * y se puede alejar algo más, hasta que caben también las patas del teclado. «La del encaje» es otra,
 * más cercana (el mueble sin el pie): de ella salen los umbrales del aplanado y del doble clic.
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

describe('El mueble entero: al abrir y al alejar más', () => {
  let muebleState, calcularMueble, cajaEntera, cajaDeAbrir, cajasDeLosGenelec, outer;
  const vista = () => ({ ...window.__synthViewTransform });
  const nav = () => window.__synthNavState;
  const espera = (ms) => new Promise(r => setTimeout(r, ms));
  const alejar = async (veces) => {
    for (let i = 0; i < veces; i++) document.dispatchEvent(new window.CustomEvent('synth:zoomOut'));
    await espera(500);
  };
  const acercar = async () => {
    document.dispatchEvent(new window.CustomEvent('synth:zoomIn'));
    await espera(80);
  };
  /** Acercar hasta la del encaje, sin llegar a aplanarlo. */
  const hastaElEncaje = async () => { while (vista().scale < nav().escalaDeAjuste()) await acercar(); };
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
    ({ calcularMueble, cajaEntera, cajaDeAbrir, cajasDeLosGenelec } = await import('../../src/assets/js/utils/muebleGeometry.js'));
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

      /** Los bordes de la pantalla por los que caen los altavoces, sin contar su sombra. */
      const altavoces = (v) => {
        const { x, fuera, ancho } = m.sala.genelec;
        const [izq, der] = cajasDeLosGenelec(m);
        const k = der.ancho / ancho;
        return [v.offsetX + (izq.x + izq.ancho - (fuera - x) * k) * v.scale, v.offsetX + (der.x + (fuera - x) * k) * v.scale];
      };
      const apaisada = medida.ancho > medida.alto;
      const siApaisada = apaisada ? it : () => {};

      it('se abre con el mueble hasta el suelo, centrado y llenando la ventana', () => {
        const caja = cajaDeAbrir(m, apaisada);
        const [ancho, alto] = [caja.ancho * abierta.scale, caja.alto * abierta.scale];
        const k = caja.margen;
        assert.ok(ancho <= medida.ancho * k + 1e-6 && alto <= medida.alto * k + 1e-6, 'cabe');
        assert.ok(ancho > medida.ancho * k - 1 || alto > medida.alto * k - 1, 'y llena la ventana');
        // De pie, hasta donde apoya el pie: la pieza, colgada del reposabrazos y agrandada por lo adelantada que está
        if (!apaisada) assert.ok(Math.abs(caja.alto - (m.yPupitre + m.suelo * m.ensanchePie)) < 1e-9);
        const pixel = 1 / medida.dpr;
        assert.ok(Math.abs(abierta.offsetY + caja.arriba * abierta.scale - (medida.alto - alto) / 2) < pixel, 'centrado de alto');
        assert.ok(Math.abs(abierta.offsetX - (medida.ancho - m.anchoTotal * abierta.scale) / 2) < pixel, 'y de ancho');
        assert.equal(muebleState.getAplanado(), 0, 'con su perspectiva');
        // El encaje, del que salen los umbrales, sigue siendo el del mueble sin pie
        assert.ok(Math.abs(nav().escalaDeAjuste() - sinPie()) < 1e-9);
      });

      siApaisada('con el encuadre de Carlos: algo de aire arriba, el pie cortado y los altavoces casi enteros', () => {
        assert.ok(abierta.offsetY > 0, 'aire por encima del armario');
        // En una ventana tan apaisada como su móvil, el pie cortado; en las menos, se ve más
        if (medida.ancho / medida.alto > 2) assert.ok(abierta.offsetY + (m.yPupitre + m.suelo * m.ensanchePie) * abierta.scale > medida.alto, 'el pie, cortado');
        const [izq, der] = altavoces(abierta);
        const ancho = cajasDeLosGenelec(m)[1].ancho * abierta.scale;
        assert.ok(izq > -ancho * 0.1 && der < medida.ancho + ancho * 0.1, `${izq} y ${der}`);
      });

      it('al tocarla, la vista de abrir no se mueve sola', async () => {
        await rueda(1);
        assert.equal(vista().scale, abierta.scale);
        assert.ok(Math.abs(vista().offsetY - abierta.offsetY) < 2, `${vista().offsetY} y ${abierta.offsetY}`);
        assert.ok(Math.abs(vista().offsetX - abierta.offsetX) < 1);
      });

      it('se puede alejar hasta que cabe todo, con las patas del teclado y los altavoces', async () => {
        await alejar(12);
        const lejos = vista();
        assert.ok(Math.abs(lejos.scale - entero()) < 1e-9, `${lejos.scale} y ${entero()}`);
        assert.ok(Math.abs(nav().getMinScale() - entero()) < 1e-9);
        assert.ok(lejos.scale < nav().escalaDeAjuste() * 0.9 && lejos.scale < abierta.scale + 1e-9, 'la mínima no es la del encaje');
        assert.ok(m.altoConPie * lejos.scale <= medida.alto && m.anchoTotal * lejos.scale <= medida.ancho, 'cabe hasta el suelo');
        // Y queda a la vista entero: lo mismo por encima de los altavoces que por debajo de las patas
        const { arriba } = cajaEntera(m);
        const [encima, debajo] = [lejos.offsetY - arriba * lejos.scale, medida.alto - lejos.offsetY - m.altoConPie * lejos.scale];
        // De alto queda algo de juego (un 10 % de la ventana arriba o abajo), para encuadrarlo a gusto;
        // centrado, cabe entero
        assert.ok(Math.abs(encima - debajo) / 2 <= medida.alto * 0.1 + 1, `casi centrado de alto: ${encima} y ${debajo}`);
        assert.ok(encima + debajo > 0, 'cabe entero');
        // Los altavoces, dentro de la ventana por los cuatro lados (sin contar su sombra)
        const { alto, arriba: techo, ancho } = m.sala.genelec;
        const [, der] = cajasDeLosGenelec(m);
        const k = der.ancho / ancho;
        assert.ok(altavoces(lejos)[0] > 0 && altavoces(lejos)[1] < medida.ancho, 'los dos, enteros');
        assert.ok(lejos.offsetY + (der.y + (techo - alto) * k) * lejos.scale > 0, 'y por arriba');
        assert.ok(Math.abs(lejos.offsetX - (medida.ancho - m.anchoTotal * lejos.scale) / 2) < 1, `centrado de ancho: ${lejos.offsetX}`);
        // Alejado sigue con su perspectiva, y «veces el encaje» es menos de una
        assert.equal(muebleState.getAplanado(), 0);
        assert.ok(nav().scale / nav().escalaDeEncaje() < 1);
      });

      siApaisada('alejado del todo, aún se puede bajar o subir un poco, y de lado no', async () => {
        await alejar(12);
        const lejos = vista();
        await rueda(-400, 40);
        const abajo = vista().offsetY;
        await rueda(400, 80);
        const arriba = vista().offsetY;
        assert.ok(abajo - arriba > medida.alto * 0.1, `juego de ${abajo - arriba} px`);
        assert.ok(Math.abs(vista().offsetX - lejos.offsetX) < 1, 'de lado, quieto');
      });

      it('desde lejos, volver a la vista general es volver a la de abrir', async () => {
        await alejar(12);
        document.dispatchEvent(new window.CustomEvent('synth:zoomReset'));
        await espera(50);
        for (const k of ['scale', 'offsetX', 'offsetY']) assert.ok(Math.abs(vista()[k] - abierta[k]) < 1e-6, k);
      });

      siApaisada('en la del encaje, un cuarto de ventana de margen por arriba, y se baja hasta ver el suelo', async () => {
        await hastaElEncaje();
        assert.equal(muebleState.getAplanado(), 0);
        await rueda(-400, 40);
        assert.ok(Math.abs(vista().offsetY - medida.alto * 0.25) < 1, `${vista().offsetY}`);
        await rueda(400, 60);
        const suelo = vista().offsetY + m.altoConPie * vista().scale;
        assert.ok(suelo < medida.alto, `el suelo, a la vista: ${suelo} de ${medida.alto}`);
      });

      siApaisada('entre la de abrir y la del encaje, el margen para moverlo se va cerrando', async () => {
        await acercar();
        await rueda(-400, 40);
        const s = vista().scale;
        const t = Math.min(0.6, (nav().escalaDeAjuste() - s) / (nav().escalaDeAjuste() - nav().getMinScale()));
        assert.ok(t > 0.05, `a medio camino: ${t}`);
        const { arriba, alto } = cajaDeAbrir(m, true);
        const centrado = (medida.alto - alto * s) / 2 - arriba * s;
        const tope = medida.alto * 0.25 + (centrado - medida.alto * 0.25) * t;
        assert.ok(Math.abs(vista().offsetY - tope) < 1, `${vista().offsetY} y ${tope}`);
      });

      it('al ampliar, se aplana a 1,3 veces la del encaje, no la de abrir', async () => {
        const veces = () => vista().scale / nav().escalaDeEncaje();
        while (veces() * 1.25 < 1.3) await acercar();
        await espera(500);
        assert.equal(muebleState.isMueblePlano(), false, `a ${veces()} todavía no`);
        await acercar();
        await espera(500);
        assert.ok(veces() >= 1.3);
        assert.equal(muebleState.isMueblePlano(), true);
      });
    });
  }
});
