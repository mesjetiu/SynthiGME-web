/**
 * El pupitre como una sola imagen (ui/pupitreLienzo.js): el lienzo pinta la
 * instantánea de cada panel del pupitre en su hueco y oculta el panel vivo
 * (`en-lienzo`) solo mientras la instantánea está al día. Cualquier cambio
 * dentro de un panel la rehace; un panel desplegado no se pinta; al volver se
 * ve vivo hasta tener la nueva; si la instantánea falla, se queda vivo.
 */

import { describe, it, before, beforeEach, afterEach } from 'node:test';
import assert from 'node:assert/strict';
import { JSDOM } from 'jsdom';

const dom = new JSDOM('<!DOCTYPE html><html><body></body></html>', { url: 'http://localhost/' });
global.window = dom.window;
global.document = dom.window.document;
global.CustomEvent = dom.window.CustomEvent;
global.MutationObserver = dom.window.MutationObserver;
global.HTMLElement = dom.window.HTMLElement;

// JSDOM no pinta: un contexto 2D por lienzo que apunta lo que se le pide
const contextos = [];
dom.window.HTMLCanvasElement.prototype.getContext = function () {
  if (!this.__ctx) {
    const ctx = {
      lienzo: this, canvas: this, dibujos: [], textos: [], figuras: 0,
      clearRect() { this.dibujos = []; this.textos = []; },
      drawImage(img, ...args) {
        const [x, y, w, h] = args.length === 8 ? args.slice(4) : args;
        this.dibujos.push({ img, x, y, w, h });
      },
      fillText(t, x, y) { this.textos.push({ t, x, y }); },
      save() {}, restore() {},
      // Lo que usa el halo (ui/pupitreHalo.js): basta con contar lo que pinta
      beginPath() {}, rect() {}, clip() {}, ellipse() {}, setLineDash() {},
      fill() { this.figuras++; }, fillRect() { this.figuras++; }, strokeRect() { this.figuras++; }
    };
    contextos.push(ctx);
    this.__ctx = ctx;
  }
  return this.__ctx;
};
// Lo que hay pintado ahora en todos los lienzos
const dibujosDe = () => contextos.flatMap(c => c.dibujos);
global.getComputedStyle = dom.window.getComputedStyle;

const IDS = ['panel-5', 'panel-6', 'panel-output'];
const espera = (ms) => new Promise(r => setTimeout(r, ms));

let crearLienzoPupitre, DEMORA_MS, INTERVALO_MIN_MS, calcularMueble;
before(async () => {
  ({ crearLienzoPupitre, DEMORA_MS, INTERVALO_MIN_MS } = await import('../../src/assets/js/ui/pupitreLienzo.js'));
  ({ calcularMueble } = await import('../../src/assets/js/utils/muebleGeometry.js'));
});

let inner, fuera, lienzo, fotos, activo, falla, limpiezas;

function montar() {
  contextos.length = 0;
  document.body.innerHTML = '<div id="viewportInner"></div><div id="capaPip"></div>';
  inner = document.getElementById('viewportInner');
  fuera = document.getElementById('capaPip');
  for (const id of IDS) {
    const p = document.createElement('div');
    p.className = 'panel';
    p.id = id;
    p.innerHTML = '<div class="mando" data-valor="0"></div>';
    inner.appendChild(p);
  }
  fotos = [];
  limpiezas = [];
  activo = true;
  falla = new Set();
  const geometria = calcularMueble({ inclinacion: 40 });
  lienzo = crearLienzoPupitre({
    inner,
    fondoUrl: 'data:image/gif;base64,R0lGODlhAQABAAAAACw=',
    getGeometria: () => geometria,
    activo: () => activo,
    fotografo: {
      async fotografiar(panel, escala, opciones) {
        fotos.push(panel.id);
        limpiezas.push(opciones?.limpiar);
        if (falla.has(panel.id)) throw new Error('no se pudo');
        return { foto: panel.id, n: fotos.length };
      }
    }
  });
  return geometria;
}

const enLienzo = () => IDS.filter(id => document.getElementById(id).classList.contains('en-lienzo'));

describe('pupitreLienzo', () => {
  let geometria;
  beforeEach(() => { geometria = montar(); });
  afterEach(() => lienzo.destruir());

  it('pinta la instantánea de cada panel en su hueco y oculta los paneles vivos', async () => {
    lienzo.activar();
    await espera(30);
    assert.deepEqual(fotos.sort(), [...IDS].sort());
    assert.deepEqual(enLienzo(), IDS);
    const pz = geometria.piezas.pupitre;
    for (const id of IDS) {
      const d = dibujosDe().find(x => x.img?.foto === id);
      assert.ok(d, `falta la instantánea de ${id}`);
      assert.equal(d.x, geometria.huecos[id].x - pz.x);
      assert.equal(d.y, geometria.huecos[id].y - pz.y);
      assert.equal(d.w, geometria.huecos[id].ancho, 'a la medida de su hueco (las matrices, mayores que 760)');
      assert.equal(d.h, geometria.huecos[id].alto);
    }
    // El visible: el mueble entero de ancho (proyectado), pintado fila a fila desde el plano
    assert.equal(lienzo.lienzo.width, Math.round(geometria.anchoTotal));
    const filas = contextos.find(c => c.lienzo === lienzo.lienzo).dibujos;
    assert.equal(filas.length, lienzo.lienzo.height, 'una fila de pantalla, un dibujo');
    assert.ok(filas.every(f => f.h === 1));
    assert.ok(filas[filas.length - 1].w > filas[0].w, 'la fila de delante, más ancha');
  });

  it('un cambio dentro de un panel rehace su instantánea (y solo la suya)', async () => {
    lienzo.activar();
    await espera(INTERVALO_MIN_MS + 20);
    fotos = [];
    document.querySelector('#panel-6 .mando').setAttribute('data-valor', '7');
    await espera(DEMORA_MS + 60);
    assert.deepEqual(fotos, ['panel-6']);
    assert.deepEqual(enLienzo(), IDS, 'mientras se rehace se sigue viendo la anterior');
  });

  it('lo que se le hace al propio panel (su clase) no la rehace', async () => {
    lienzo.activar();
    await espera(INTERVALO_MIN_MS + 20);
    fotos = [];
    document.getElementById('panel-5').classList.add('otra');
    await espera(DEMORA_MS + 60);
    assert.deepEqual(fotos, []);
  });

  it('el resaltado del flujo de señal no rehace la instantánea, y se hace sin él', async () => {
    lienzo.activar();
    await espera(INTERVALO_MIN_MS + 20);
    fotos = [];
    const mando = document.querySelector('#panel-output .mando');
    mando.classList.add('signal-flow-dest', 'signal-flow-active');
    await espera(DEMORA_MS + 60);
    mando.classList.remove('signal-flow-dest', 'signal-flow-active');
    await espera(DEMORA_MS + 60);
    assert.deepEqual(fotos, [], 'encender y apagar el resaltado no la rehace');
    // Un cambio de verdad junto con el resaltado, sí
    mando.classList.add('signal-flow-source', 'activo');
    await espera(DEMORA_MS + 60);
    assert.deepEqual(fotos, ['panel-output']);
    // Y la instantánea se hace sin el resaltado (va en las capas del halo)
    const limpiar = limpiezas.at(-1);
    assert.equal(typeof limpiar, 'function');
    const clon = document.getElementById('panel-output').cloneNode(true);
    limpiar(clon);
    assert.equal(clon.querySelector('.mando').className, 'mando activo');
  });

  it('el halo: con algo resaltado en el pupitre se llena su capa; sin nada, se vacía', async () => {
    const [fijo, ambosFuente, ambosDestino] = lienzo.halos;
    assert.deepEqual(lienzo.halos.map(h => h.className.split(' ').at(-1)), ['vacio', 'vacio', 'vacio']);
    lienzo.activar();
    await espera(30);
    // JSDOM no maqueta: el panel de salida, a escala 1 en (0, 0); el mando, dentro
    const p7 = document.getElementById('panel-output');
    const mando = p7.querySelector('.mando');
    p7.getBoundingClientRect = () => ({ left: 0, top: 0, width: 760, height: 760 });
    mando.getBoundingClientRect = () => ({ left: 100, top: 200, width: 80, height: 300 });
    mando.classList.add('signal-flow-dest');
    await espera(40);
    assert.ok(!fijo.classList.contains('vacio'), 'la capa fija, con el canal');
    assert.ok(ambosFuente.classList.contains('vacio') && ambosDestino.classList.contains('vacio'));
    assert.equal(fijo.width, lienzo.lienzo.width, 'del tamaño del pupitre');
    const ctx = contextos.find(c => c.lienzo === fijo);
    assert.ok(ctx.dibujos.length > 0, 'proyectado fila a fila');
    assert.ok(ctx.dibujos.length < fijo.height, 'solo las filas del halo');
    // Fuente y destino a la vez: alterna en las otras dos capas
    mando.classList.replace('signal-flow-dest', 'signal-flow-both');
    await espera(40);
    assert.ok(fijo.classList.contains('vacio'));
    assert.ok(!ambosFuente.classList.contains('vacio') && !ambosDestino.classList.contains('vacio'));
    mando.classList.remove('signal-flow-both');
    await espera(40);
    assert.ok(lienzo.halos.every(h => h.classList.contains('vacio')), 'apagado, vacías');
    assert.equal(fijo.width, 1, 'y sin ocupar memoria');
  });

  it('el halo no se pinta sobre un panel vivo ni desplegado (el panel ya lleva el suyo)', async () => {
    falla.add('panel-output');
    lienzo.activar();
    await espera(30);
    const p7 = document.getElementById('panel-output');
    p7.getBoundingClientRect = () => ({ left: 0, top: 0, width: 760, height: 760 });
    const mando = p7.querySelector('.mando');
    mando.getBoundingClientRect = () => ({ left: 100, top: 200, width: 80, height: 300 });
    mando.classList.add('signal-flow-source');
    await espera(40);
    assert.ok(lienzo.halos.every(h => h.classList.contains('vacio')));
  });

  it('muchos cambios seguidos no la rehacen más de una vez cada intervalo mínimo', async () => {
    lienzo.activar();
    await espera(30);
    fotos = [];
    const mando = document.querySelector('#panel-output .mando');
    for (let i = 0; i < 12; i++) {
      mando.setAttribute('data-valor', String(i));
      await espera(40);
    }
    await espera(INTERVALO_MIN_MS + DEMORA_MS + 60);
    assert.ok(fotos.length >= 1 && fotos.length <= 3, `${fotos.length} instantáneas`);
    assert.ok(fotos.every(id => id === 'panel-output'));
  });

  it('mientras cambia a menudo no salta al panel vivo: sigue la instantánea anterior (el parpadeo)', async () => {
    lienzo.activar();
    await espera(30);
    const p7 = document.getElementById('panel-output');
    const mando = p7.querySelector('.mando');
    let vivo = 0;
    const vigia = new MutationObserver(() => { if (!p7.classList.contains('en-lienzo')) vivo++; });
    vigia.observe(p7, { attributes: true, attributeFilter: ['class'] });
    // Dos paneles cambiando a la vez: el que espera su intervalo no se queda vivo
    // cuando se repinta el otro
    for (let i = 0; i < 20; i++) {
      mando.setAttribute('data-valor', String(i));
      document.querySelector('#panel-5 .mando').setAttribute('data-valor', String(i));
      await espera(30);
    }
    await espera(INTERVALO_MIN_MS + DEMORA_MS + 60);
    vigia.disconnect();
    assert.equal(vivo, 0, 'el panel de salida pasó a vivo mientras se rehacía');
    assert.ok(fotos.filter(id => id === 'panel-output').length >= 2, 'y sí se rehízo');
    assert.ok(dibujosDe().some(d => d.img?.foto === 'panel-output'));
  });

  it('un panel desplegado no se pinta; al volver se ve vivo hasta tener la nueva', async () => {
    lienzo.activar();
    await espera(30);
    const p5 = document.getElementById('panel-5');
    const hueco = document.createElement('div');
    hueco.id = 'pip-placeholder-panel-5';
    hueco.innerHTML = '<span class="pip-placeholder__title">Panel 5</span>';
    inner.insertBefore(hueco, p5);
    window.dispatchEvent(new CustomEvent('pip:opening', { detail: { panelId: 'panel-5' } }));
    fuera.appendChild(p5);
    await espera(10);
    assert.ok(!dibujosDe().some(d => d.img?.foto === 'panel-5'), 'el hueco queda vacío');
    assert.ok(contextos.some(c => c.textos.some(t => t.t === 'Panel 5')), 'con el nombre del panel tenue');
    // Desplegado, se maneja: cambia, pero no se fotografía fuera del pupitre
    fotos = [];
    p5.querySelector('.mando').setAttribute('data-valor', '3');
    await espera(DEMORA_MS + 60);
    assert.deepEqual(fotos, []);
    // Vuelve
    hueco.remove();
    inner.appendChild(p5);
    window.dispatchEvent(new CustomEvent('pip:close', { detail: { panelId: 'panel-5' } }));
    assert.ok(!p5.classList.contains('en-lienzo'), 'recién vuelto, vivo');
    await espera(30);
    assert.deepEqual(fotos, ['panel-5']);
    assert.ok(p5.classList.contains('en-lienzo'));
    assert.ok(dibujosDe().some(d => d.img?.foto === 'panel-5'));
  });

  it('si la instantánea falla, se reintenta y luego sí se pinta', async () => {
    let veces = 0;
    lienzo.destruir();
    const geometria = calcularMueble({ inclinacion: 40 });
    lienzo = crearLienzoPupitre({
      inner, fondoUrl: 'data:image/gif;base64,R0lGODlhAQABAAAAACw=', getGeometria: () => geometria,
      activo: () => true,
      fotografo: { async fotografiar(p) { if (p.id === 'panel-6' && veces++ === 0) throw new Error('abortada'); return { foto: p.id }; } }
    });
    lienzo.activar();
    await espera(30);
    assert.deepEqual(enLienzo(), ['panel-5', 'panel-output'], 'mientras, vivo');
    await espera(1100);
    assert.deepEqual(enLienzo(), IDS);
  });

  it('si la instantánea falla, el panel se queda vivo', async () => {
    falla.add('panel-output');
    lienzo.activar();
    await espera(30);
    assert.deepEqual(enLienzo(), ['panel-5', 'panel-6']);
    assert.ok(!dibujosDe().some(d => d.img?.foto === 'panel-output'));
  });

  it('en la vista plana no hace nada', async () => {
    activo = false;
    lienzo.activar();
    document.querySelector('#panel-6 .mando').setAttribute('data-valor', '1');
    await espera(DEMORA_MS + 60);
    assert.deepEqual(fotos, []);
    assert.deepEqual(enLienzo(), []);
  });
});
