/**
 * El mueble como imágenes con todo a la vista (modo zoom; design/zoom-general/
 * ESTUDIO.md, «el paso 1 de la opción A»): el lienzo del armario pinta la
 * instantánea de cada panel del armario en su hueco y deja de pintar el panel
 * vivo (`en-lienzo`); inactivo (ampliado, aplanándose o en el modo Ventanas),
 * todo vivo y el lienzo sin memoria. Al volver a la vista general solo se
 * rehacen las instantáneas de lo que cambió mientras tanto, y hasta entonces
 * esos paneles se ven vivos, nunca con un estado viejo. Lo común con el
 * pupitre está en ui/instantaneasPaneles.js.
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
global.getComputedStyle = dom.window.getComputedStyle;

// JSDOM no pinta: un contexto 2D por lienzo que apunta lo que se le pide
dom.window.HTMLCanvasElement.prototype.getContext = function () {
  if (!this.__ctx) {
    this.__ctx = {
      canvas: this, dibujos: [],
      clearRect() { this.dibujos = []; },
      drawImage(img, x, y, w, h) { this.dibujos.push({ img, x, y, w, h }); },
      save() {}, restore() {}, beginPath() {}, rect() {}, clip() {}, ellipse() {}, setLineDash() {},
      fill() {}, fillRect() {}, strokeRect() {}
    };
  }
  return this.__ctx;
};

const IDS = ['panel-1', 'panel-2', 'panel-3', 'panel-4'];
const espera = (ms) => new Promise(r => setTimeout(r, ms));

let crearLienzoArmario, esDeLaVista, calcularMueble;
before(async () => {
  ({ crearLienzoArmario } = await import('../../src/assets/js/ui/armarioLienzo.js'));
  ({ esDeLaVista } = await import('../../src/assets/js/ui/instantaneasPaneles.js'));
  ({ calcularMueble } = await import('../../src/assets/js/utils/muebleGeometry.js'));
});

let inner, svgArmario, lienzo, fotos, activo, geometria;

function montar() {
  document.body.innerHTML = '<div id="viewportInner"><img class="mueble-pieza mueble-armario"></div>';
  inner = document.getElementById('viewportInner');
  svgArmario = inner.firstElementChild;
  for (const id of IDS) {
    const p = document.createElement('div');
    p.className = 'panel';
    p.id = id;
    p.innerHTML = '<div class="mando" data-valor="0"></div><div class="matriz-cabeceras"><button></button></div>';
    inner.appendChild(p);
  }
  fotos = [];
  activo = true;
  geometria = calcularMueble({ inclinacion: 40 });
  lienzo = crearLienzoArmario({
    inner,
    fondoUrl: 'data:image/gif;base64,R0lGODlhAQABAAAAACw=',
    getGeometria: () => geometria,
    activo: () => activo,
    resolucion: () => 0.5,
    tapar: [svgArmario],
    fotografo: {
      async fotografiar(panel) {
        fotos.push(panel.id);
        return { foto: panel.id, n: fotos.length };
      }
    }
  });
  inner.prepend(lienzo.lienzo);
}

const enLienzo = () => IDS.filter(id => document.getElementById(id).classList.contains('en-lienzo'));
const dibujos = () => lienzo.lienzo.getContext('2d').dibujos;

describe('armarioLienzo', () => {
  beforeEach(montar);
  afterEach(() => lienzo.destruir());

  it('pinta cada instantánea en su hueco, a la resolución pedida, y deja de pintar los paneles vivos', async () => {
    lienzo.reanudar();
    await espera(30);
    assert.deepEqual(fotos.sort(), [...IDS].sort());
    assert.deepEqual(enLienzo(), IDS);
    const ar = geometria.piezas.armario;
    assert.equal(lienzo.lienzo.width, Math.round(ar.ancho * 0.5));
    assert.equal(lienzo.lienzo.height, Math.round(ar.alto * 0.5));
    for (const id of IDS) {
      const d = dibujos().find(x => x.img?.foto === id);
      assert.ok(d, `falta la instantánea de ${id}`);
      const h = geometria.huecos[id];
      assert.equal(d.x, (h.x - ar.x) * 0.5);
      assert.equal(d.y, (h.y - ar.y) * 0.5);
      assert.equal(d.w, h.ancho * 0.5);
    }
    // El SVG del armario solo se tapa cuando el lienzo ya lleva su fondo (aquí, JSDOM no lo carga)
    assert.equal(svgArmario.classList.contains('tapado'), false);
  });

  it('inactivo: todo vivo y el lienzo sin memoria', async () => {
    lienzo.reanudar();
    await espera(30);
    activo = false;
    lienzo.pintar();
    assert.deepEqual(enLienzo(), []);
    assert.equal(lienzo.lienzo.width, 1);
    assert.equal(svgArmario.classList.contains('tapado'), false);
  });

  it('al volver solo se rehace lo que cambió, y eso se ve vivo hasta tenerla', async () => {
    lienzo.reanudar();
    await espera(30);
    activo = false;
    lienzo.pintar();
    fotos = [];
    document.querySelector('#panel-3 .mando').dataset.valor = '7';
    await espera(10);
    assert.deepEqual(fotos, [], 'inactivo no se fotografía nada');
    activo = true;
    lienzo.reanudar();
    assert.deepEqual(enLienzo(), ['panel-1', 'panel-2', 'panel-4'], 'el que cambió, vivo: nunca con el estado viejo');
    await espera(450); // no más de una cada INTERVALO_MIN_MS por panel
    assert.deepEqual(fotos, ['panel-3']);
    assert.deepEqual(enLienzo(), IDS);
  });

  it('lo que quedó pendiente al dejar de enseñarlas no se enseña viejo al volver', async () => {
    lienzo.reanudar();
    await espera(30);
    // Cambia estando activo y, antes de rehacerla, se amplía
    document.querySelector('#panel-2 .mando').dataset.valor = '3';
    await espera(5);
    activo = false;
    lienzo.pintar();
    activo = true;
    lienzo.reanudar();
    assert.equal(enLienzo().includes('panel-2'), false);
  });

  it('las cabeceras de las matrices, que siguen a la vista, no rehacen la instantánea', async () => {
    lienzo.reanudar();
    await espera(30);
    fotos = [];
    document.querySelector('#panel-1 .matriz-cabeceras button').style.transform = 'translate(40px, 0px)';
    await espera(600);
    assert.deepEqual(fotos, []);
    assert.equal(esDeLaVista({ type: 'attributes', target: document.querySelector('#panel-1 .mando') }), false);
    // Poner o quitar el modo sí se ve
    const boton = document.createElement('button');
    boton.className = 'matriz-cabeceras__boton';
    const host = document.createElement('div');
    host.className = 'matriz-cabeceras';
    host.append(boton);
    assert.equal(esDeLaVista({ type: 'attributes', attributeName: 'style', target: boton }), true);
    assert.equal(esDeLaVista({ type: 'attributes', attributeName: 'aria-pressed', target: boton }), false);
  });
});
