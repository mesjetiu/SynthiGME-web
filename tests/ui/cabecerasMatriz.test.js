/**
 * Cabeceras fijas de las matrices 5 y 6 y luz de fila y columna
 * (ui/cabecerasMatriz.js; design/cabeceras-matrices/ESTUDIO.md).
 *
 * - los bordes de las franjas son los de las líneas del fondo (panel5_bg.svg y panel6_bg.svg)
 * - las franjas se quedan en el borde visible, sin bajar de su sitio ni salirse de la matriz
 * - el modo se guarda, avisa, carga el fondo solo al ponerse y se quita con el botón
 * - la luz cae en la celda del pin (LargeMatrix.celdaEnPanel) y sigue a la sonda
 * - los enganches: render de la vista general, escala de la PiP y menú contextual
 * La prueba en el navegador de verdad está en design/cabeceras-matrices/probar_cabeceras.mjs.
 */
import { describe, it, beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { JSDOM } from 'jsdom';

const dom = new JSDOM('<!DOCTYPE html><html><body></body></html>', { pretendToBeVisual: true });
global.window = dom.window;
global.document = dom.window.document;
global.CustomEvent = dom.window.CustomEvent;
global.HTMLElement = dom.window.HTMLElement;
global.MutationObserver = dom.window.MutationObserver;
global.getComputedStyle = dom.window.getComputedStyle;
global.requestAnimationFrame = (fn) => setTimeout(fn, 0);
global.cancelAnimationFrame = (id) => clearTimeout(id);
global.localStorage = {
  _data: {},
  getItem(key) { return this._data[key] ?? null; },
  setItem(key, value) { this._data[key] = String(value); },
  removeItem(key) { delete this._data[key]; },
  clear() { this._data = {}; }
};

const RAIZ = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const leer = (r) => readFileSync(path.join(RAIZ, r), 'utf8');

const {
  BORDES_FONDO_MM, PANEL_PX, FONDO_MM, geometriaCabeceras, visibleEnPanel, desplazamientoCabeceras,
  tamBoton, franjasEnTextura, cabecerasEnSuSitio, CabecerasMatriz, apartarCabeceras, getCabecerasFijas, setCabecerasFijas, toggleCabecerasFijas,
  iniciarCabecerasMatrices, _reiniciarCabecerasParaTests
} = await import('../../src/assets/js/ui/cabecerasMatriz.js');
const { NIVELES } = await import('../../src/assets/js/ui/nivelesCabeceras.js');
const { LargeMatrix } = await import('../../src/assets/js/ui/largeMatrix.js');

const CLAVE = 'synthigme-cabeceras-fijas';
const tic = () => new Promise((r) => setTimeout(r, 5));

/** Líneas horizontales (y, x0, x1, trazo) y verticales (x, trazo) del fondo. */
function lineasDelFondo(n) {
  const svg = leer(`src/assets/panels/panel${n}_bg.svg`);
  const trazos = {};
  for (const [, cls, cuerpo] of svg.matchAll(/\.(p\dc\d+)\{([^}]*)\}/g)) {
    const m = cuerpo.match(/stroke-width:([\d.]+)/);
    if (m) trazos[cls] = Number(m[1]);
  }
  const h = [...svg.matchAll(/class="(p\dc\d+)" d="M([\d.]+) ([\d.]+) H([\d.]+)"/g)]
    // Hay líneas trazadas de derecha a izquierda: x0 es siempre el extremo izquierdo
    .map(([, cls, a, y, b]) => ({ y: +y, x0: Math.min(+a, +b), x1: Math.max(+a, +b), trazo: trazos[cls] }));
  const v = [...svg.matchAll(/class="(p\dc\d+)" d="M([\d.]+) ([\d.]+) V([\d.-]+)"/g)]
    .map(([, cls, x]) => ({ x: +x, trazo: trazos[cls] }));
  return { h, v };
}

describe('Cabeceras: los bordes de las franjas, sobre el fondo', () => {
  for (const n of [5, 6]) {
    it(`panel ${n}: cada borde es el canto exterior de su línea`, () => {
      const { h, v } = lineasDelFondo(n);
      const cerca = (a, b) => Math.abs(a - b) < 0.02;
      // Bajo los números de columna: la horizontal que cruza todo el panel
      const arriba = h.find((l) => cerca(l.y + l.trazo / 2, BORDES_FONDO_MM.arriba));
      assert.ok(arriba && arriba.x0 < 1 && arriba.x1 > 195, 'línea bajo los números de columna');
      const abajo = h.find((l) => cerca(l.y + l.trazo / 2, BORDES_FONDO_MM.abajo));
      assert.ok(abajo, 'línea que cierra la última fila');
      assert.ok(cerca(abajo.x1 + 0.13, BORDES_FONDO_MM.derecha), 'las filas acaban donde la franja de arriba');
      // Tras los números de fila: la primera vertical de la rejilla
      const izquierda = v.find((l) => cerca(l.x + l.trazo / 2, BORDES_FONDO_MM.izquierda));
      assert.ok(izquierda, 'vertical tras los números de fila');
    });
  }

  it('en px del panel: el panel mide 760 y el fondo 210 mm', () => {
    assert.equal(PANEL_PX, 760);
    assert.equal(FONDO_MM, 210);
    const g = geometriaCabeceras();
    assert.ok(Math.abs(g.arriba.h - 86.93) < 0.05, `alto de la franja de arriba: ${g.arriba.h}`);
    assert.ok(Math.abs(g.izquierda.w - 88.93) < 0.05, `ancho de la franja izquierda: ${g.izquierda.w}`);
    assert.deepEqual(g.esquina, { x: 0, y: 0, w: g.izquierda.w, h: g.arriba.h });
    assert.equal(g.arriba.x, g.izquierda.w);
    assert.equal(g.izquierda.y, g.arriba.h);
  });

  it('la rejilla de pines empieza donde acaban las franjas (marco del blueprint)', () => {
    // Panel 5: marco 12,72 + (779,66 − 628,3)/2 ≈ 88,4 a la izquierda y 85,9 arriba
    const g = geometriaCabeceras();
    const m = new LargeMatrix(null, { rows: 63, cols: 69, box: { x: 12.71875, y: 85.578125, w: 779.65625, h: 609.640625 } });
    m._anchoTabla = 69 * 11.296875;
    m._escalaTabla = 0.999 * 609.640625 / 756;
    const c = m.celdaEnPanel(0, 0);
    assert.ok(Math.abs(c.x - g.izquierda.w) < 1, `primera columna en x ${c.x}`);
    assert.ok(Math.abs(c.y - g.arriba.h) < 1.5, `primera fila en y ${c.y}`);
    const u = m.celdaEnPanel(62, 68);
    assert.ok(Math.abs(u.y + u.h - (g.izquierda.y + g.izquierda.h)) < 1.5, 'la última fila acaba con la franja izquierda');
  });
});

describe('Cabeceras: dónde se quedan', () => {
  const geo = geometriaCabeceras();

  it('con el panel entero a la vista, en su sitio', () => {
    assert.deepEqual(desplazamientoCabeceras({ left: -50, top: -20 }, geo), { tx: 0, ty: 0 });
    assert.deepEqual(desplazamientoCabeceras(null, geo), { tx: 0, ty: 0 });
  });

  it('salido por arriba y por la izquierda, pegadas al borde visible', () => {
    assert.deepEqual(desplazamientoCabeceras({ left: 120, top: 300 }, geo), { tx: 120, ty: 300 });
  });

  it('nunca fuera de la matriz', () => {
    const { tx, ty } = desplazamientoCabeceras({ left: 5000, top: 5000 }, geo);
    assert.equal(tx, geo.maxX);
    assert.equal(ty, geo.maxY);
    assert.ok(Math.abs(ty + geo.arriba.h - (geo.izquierda.y + geo.izquierda.h)) < 1e-9);
  });

  it('lo visible, en px del panel, con la escala de la pantalla', () => {
    const v = visibleEnPanel({ left: -1520, top: -760, width: 3040 }, { left: 0, top: 40 });
    assert.equal(v.escala, 4);
    assert.equal(v.left, 380);
    assert.equal(v.top, 200);
    assert.equal(visibleEnPanel({ left: 0, top: 0, width: 0 }, { left: 0, top: 0 }), null);
  });

  it('el botón mide unos 28 px en pantalla, entre 8 y 22 px del panel', () => {
    assert.equal(tamBoton(1), 22);
    assert.equal(tamBoton(2), 14);
    assert.equal(tamBoton(4), 8);
    assert.equal(tamBoton(0.3), 22);
    assert.equal(tamBoton(0), 14);
  });
});

describe('Cabeceras: las franjas en el panel', () => {
  let panel, c;
  beforeEach(() => {
    document.body.innerHTML = '<div id="panel-5" class="panel"></div>';
    panel = document.getElementById('panel-5');
    c = new CabecerasMatriz({ panel, niveles: NIVELES[5], urlFondo: './fondo.svg',
      textos: () => ({ activar: 'Fijar', desactivar: 'Soltar' }) });
  });

  /** La única luz encendida de una franja. */
  const encendida = (franja) => {
    const luces = c.franjas[franja].franja.querySelectorAll('.matriz-cabecera__luz.is-encendida');
    assert.equal(luces.length, 1, `${franja}: una luz encendida`);
    return luces[0];
  };

  it('tres ventanas al fondo, cada una con su trozo, y sin cargarlo hasta poner el modo', () => {
    const host = panel.querySelector(':scope > .matriz-cabeceras');
    assert.ok(host);
    const g = geometriaCabeceras();
    for (const nombre of ['arriba', 'izquierda', 'esquina']) {
      const f = host.querySelector(`.matriz-cabecera--${nombre}`);
      assert.equal(f.style.left, `${g[nombre].x}px`);
      assert.equal(f.style.height, `${g[nombre].h}px`);
      const img = f.querySelector('img');
      assert.equal(img.style.left, `${-g[nombre].x}px`);
      assert.equal(img.getAttribute('src'), null);
    }
    c.setFijas(true);
    for (const img of host.querySelectorAll('img')) assert.equal(img.getAttribute('src'), './fondo.svg');
    assert.ok(host.classList.contains('is-fijas'));
  });

  it('se mueven solo con transform: la de arriba en vertical, la izquierda en horizontal, la esquina en las dos', () => {
    c.setFijas(true);
    assert.equal(c.colocar(30, 200), true);
    assert.equal(c.franjas.arriba.franja.style.transform, 'translate(0, 200px)');
    assert.equal(c.franjas.izquierda.franja.style.transform, 'translate(30px, 0)');
    assert.equal(c.franjas.esquina.franja.style.transform, 'translate(30px, 200px)');
    assert.ok(c.franjas.arriba.franja.classList.contains('is-despegada'));
    assert.equal(c.colocar(30, 200), false, 'sin cambios, no se toca nada');
    c.setFijas(false);
    assert.equal(c.franjas.arriba.franja.style.transform, '');
    assert.equal(c.franjas.esquina.franja.style.transform, '');
  });

  it('la luz cae en las casillas del pin, dentro de cada franja, y llega hasta él por la rejilla', () => {
    const g = geometriaCabeceras();
    const mm = PANEL_PX / FONDO_MM;
    const es = (el, prop, px) => assert.ok(Math.abs(parseFloat(el.style[prop]) - px) < 0.01, `${prop}: ${el.style[prop]} y no ${px}`);
    // Fila 70 (INPUT AMPLIFIERS, 4) y columna 6 (RING MODULATORS, 2, B)
    c.iluminar({ r: 3, c: 5 });
    const luzColumna = encendida('arriba'), luzFila = encendida('izquierda');
    assert.ok(c.host.classList.contains('is-iluminada'));
    es(luzColumna, 'left', 29.51 * mm - g.arriba.x);
    es(luzColumna, 'width', (44.62 - 29.51) * mm);
    es(luzFila, 'top', 23.89 * mm - g.izquierda.y);
    es(luzFila, 'height', (45.19 - 23.89) * mm);
    // Y por la rejilla, en ángulo: la columna desde arriba hasta el pin
    // (incluido) y la fila desde la izquierda hasta él, bajo las franjas
    es(c.cruzColumna, 'left', 37.01 * mm);
    es(c.cruzColumna, 'width', (39.57 - 37.01) * mm);
    es(c.cruzColumna, 'top', g.izquierda.y);
    es(c.cruzColumna, 'height', 34.59 * mm - g.izquierda.y);
    es(c.cruzFila, 'top', 31.94 * mm);
    es(c.cruzFila, 'height', (34.59 - 31.94) * mm);
    es(c.cruzFila, 'left', g.arriba.x);
    es(c.cruzFila, 'width', 37.01 * mm - g.arriba.x);
    const hijos = [...c.host.children];
    assert.ok(hijos.indexOf(c.cruzFila) < hijos.indexOf(c.franjas.izquierda.franja), 'las franjas tapan la cruz');
    // Otro pin de la misma columna: solo cambian la fila y hasta dónde baja
    c.iluminar({ r: 4, c: 5 });
    assert.equal(encendida('arriba'), luzColumna);
    assert.notEqual(encendida('izquierda'), luzFila);
    es(c.cruzColumna, 'height', 37.41 * mm - g.izquierda.y);
    es(c.cruzFila, 'top', 34.59 * mm);
    c.iluminar(null);
    assert.ok(!c.host.classList.contains('is-iluminada'));
  });

  it('cada luz se hace una vez: al volver a un pin solo se apaga una y se enciende otra', () => {
    const luces = () => [...c.host.querySelectorAll('.matriz-cabecera__luz')];
    assert.equal(luces().length, 0, 'ninguna hasta que hace falta');
    c.iluminar({ r: 3, c: 5 });
    const primera = encendida('arriba');
    c.iluminar({ r: 4, c: 6 });
    c.iluminar(null);
    assert.equal(luces().length, 4);
    const estilos = luces().map((l) => l.getAttribute('style'));
    c.iluminar({ r: 3, c: 5 });
    assert.equal(encendida('arriba'), primera);
    encendida('izquierda');
    assert.equal(luces().length, 4, 'no se hacen más');
    assert.deepEqual(luces().map((l) => l.getAttribute('style')), estilos, 'ni se reescriben');
  });

  it('en un hueco de la matriz no se ilumina nada', () => {
    c.iluminar({ r: 3, c: 5 });
    c.iluminar({ r: 31, c: 5 });
    assert.ok(!c.host.classList.contains('is-iluminada'), 'fila sin pines');
    c.iluminar({ r: 3, c: 5 });
    c.iluminar({ r: 3, c: 33 });
    assert.ok(!c.host.classList.contains('is-iluminada'), 'columna sin pines');
    c.iluminar({ r: 3, c: 5 });
    assert.ok(c.host.classList.contains('is-iluminada'));
  });

  it('el botón dice lo que hará, no deja arrastrar la vista y avisa al pulsarlo', () => {
    let pulsado = 0;
    document.body.innerHTML = '<div id="panel-6"></div>';
    const otra = new CabecerasMatriz({ panel: document.getElementById('panel-6'), niveles: NIVELES[6], urlFondo: 'x.svg',
      alPulsarBoton: () => pulsado++, textos: () => ({ activar: 'Fijar', desactivar: 'Soltar' }) });
    assert.equal(otra.boton.getAttribute('aria-label'), 'Fijar');
    assert.equal(otra.boton.dataset.preventPan, 'true');
    otra.setFijas(true);
    assert.equal(otra.boton.getAttribute('aria-label'), 'Soltar');
    assert.equal(otra.boton.getAttribute('aria-pressed'), 'true');
    otra.boton.click();
    assert.equal(pulsado, 1);
  });

  it('en la vista general sin zoom ni PiP, nada se mueve', () => {
    assert.equal(c.actualizar(), false);
    c.setFijas(true);
    c.colocar(10, 10);
    document.body.classList.remove('modo-zoom');
    assert.equal(c.actualizar(), true);
    assert.equal(c.tx, 0);
    assert.equal(c.ty, 0);
  });
});

describe('Cabeceras: con la vista en movimiento (la textura del panel, ui/vistaHibrida.js)', () => {
  const geo = geometriaCabeceras();
  const hueco = { x: 1000, y: 500, w: 890, h: 890 };
  const k = 890 / PANEL_PX;
  /** La vista con la esquina de la ventana en ese punto del panel (px del panel), a esa escala en pantalla. */
  const vistaEn = (x, y, escala = 1) => {
    const s = escala / k;
    return { s, x: -(hueco.x + x * k) * s, y: -(hueco.y + y * k) * s, w: 764, h: 324 };
  };
  const cerca = (a, b, que) => assert.ok(Math.abs(a - b) < 1e-6, `${que}: ${a} y no ${b}`);
  const solidas = (piezas) => piezas.filter(p => p.luz === undefined);

  it('las tres franjas, del trozo de la textura donde están sus rótulos al mismo sitio que en el panel vivo', () => {
    const { tx, ty } = desplazamientoCabeceras({ left: 120, top: 200 }, geo);
    const piezas = solidas(franjasEnTextura(hueco, vistaEn(120, 200)));
    assert.equal(piezas.length, 3);
    for (const [i, nombre, dx, dy] of [[0, 'izquierda', tx, 0], [1, 'arriba', 0, ty], [2, 'esquina', tx, ty]]) {
      const [p, f] = [piezas[i], geo[nombre]];
      for (const [a, b] of [[p.trozo.x, f.x], [p.trozo.y, f.y], [p.trozo.w, f.w], [p.trozo.h, f.h]]) cerca(a * PANEL_PX, b, `${nombre}, de dónde`);
      cerca(p.x, hueco.x + (f.x + dx) * k, `${nombre}, x`);
      cerca(p.y, hueco.y + (f.y + dy) * k, `${nombre}, y`);
      cerca(p.w, f.w * k, `${nombre}, ancho`);
      cerca(p.h, f.h * k, `${nombre}, alto`);
    }
  });

  it('solo la que se ha salido; con el panel entero a la vista, o fuera de ella, ninguna', () => {
    assert.equal(solidas(franjasEnTextura(hueco, vistaEn(50, -10))).length, 2, 'la de la izquierda y la esquina');
    assert.deepEqual(franjasEnTextura(hueco, vistaEn(-10, -10)), []);
    assert.deepEqual(franjasEnTextura(hueco, vistaEn(900, 100)), [], 'a la izquierda de la ventana');
    assert.deepEqual(franjasEnTextura(hueco, vistaEn(100, -400)), [], 'por debajo');
  });

  it('con su sombra, como paradas: negro que se aclara al alejarse', () => {
    const sombras = franjasEnTextura(hueco, vistaEn(-10, 200)).filter(p => p.luz === 0);
    assert.ok(sombras.length > 4);
    const deLaFranja = sombras.filter(p => Math.abs(p.w - geo.arriba.w * k) < 1e-6);
    assert.ok(deLaFranja.every((p, i) => p.alfa > 0 && p.alfa < 0.35 && (!i || p.alfa < deLaFranja[i - 1].alfa)));
    cerca(deLaFranja[0].y, hueco.y + (200 + geo.arriba.h) * k, 'empieza donde acaba la franja');
  });

  it('muy ampliado, el botón al tamaño que tiene vivo, y sin rastro del de la textura', () => {
    const piezas = solidas(franjasEnTextura(hueco, vistaEn(120, 200, 2.8)));
    assert.equal(piezas.length, 5);
    const [tapa, boton] = piezas.slice(3);
    cerca(boton.w / k, tamBoton(2.8), 'lado');
    cerca((boton.x - hueco.x) / k, 120 + 0.3 * tamBoton(2.8), 'sitio');
    cerca(boton.trozo.w * PANEL_PX, 22, 'de la textura, el grande');
    const grande = { x: hueco.x + (120 + 6.6) * k, w: 22 * k };
    assert.ok(tapa.x < grande.x && tapa.x + tapa.w > grande.x + grande.w, 'lo tapa entero, con sus bordes');
  });

  it('en la foto van en su sitio aunque al hacerla estuvieran corridas; el panel no se toca', () => {
    document.body.innerHTML = '<div id="panel-5" class="panel"></div>';
    const panel = document.getElementById('panel-5');
    const c = new CabecerasMatriz({ panel, niveles: NIVELES[5], urlFondo: './fondo.svg' });
    c.setFijas(true);
    c.colocar(30, 200);
    c.colocarBoton(30, 200);
    c.iluminar({ r: 1, c: 1 });
    const clon = panel.cloneNode(true);
    cabecerasEnSuSitio(clon);
    assert.deepEqual([...clon.querySelectorAll('.matriz-cabecera, .matriz-cabeceras__boton')].map(e => e.style.transform), ['', '', '', '']);
    assert.equal(clon.querySelector('.is-despegada, .is-iluminada'), null);
    assert.ok(clon.querySelector('.is-fijas'), 'el botón, como está');
    assert.equal(clon.querySelector('.matriz-cabeceras').style.getPropertyValue('--matriz-cabeceras-boton'), '22px');
    assert.equal(c.franjas.izquierda.franja.style.transform, 'translate(30px, 0)');
  });
});

describe('Cabeceras: la vista general en perspectiva', () => {
  it('con el mueble en perspectiva no se mueven; plano y con zoom, sí', () => {
    document.body.innerHTML = '<div id="viewportOuter"><div id="panel-5"></div></div>';
    const panel = document.getElementById('panel-5');
    Object.defineProperty(panel, 'offsetWidth', { value: 760, configurable: true });
    // El panel a ×4, salido 400 px por la izquierda y 800 por arriba
    panel.getBoundingClientRect = () => ({ left: -400, top: -800, width: 3040, height: 3040 });
    document.getElementById('viewportOuter').getBoundingClientRect = () => ({ left: 0, top: 0, right: 1600, bottom: 1000 });
    const c = new CabecerasMatriz({ panel, niveles: NIVELES[5], urlFondo: 'x.svg' });
    c.setFijas(true);
    document.body.classList.add('modo-zoom', 'mueble-en-perspectiva');
    c.actualizar();
    assert.deepEqual([c.tx, c.ty], [0, 0]);
    document.body.classList.remove('mueble-en-perspectiva');
    c.actualizar();
    assert.deepEqual([c.tx, c.ty], [100, 200]);
    document.body.classList.remove('modo-zoom');
  });

  it('sin el modo, el botón sigue pegado a la esquina visible y las franjas se quedan', () => {
    document.body.innerHTML = '<div id="viewportOuter"><div id="panel-5"></div></div>';
    const panel = document.getElementById('panel-5');
    Object.defineProperty(panel, 'offsetWidth', { value: 760, configurable: true });
    panel.getBoundingClientRect = () => ({ left: -400, top: -800, width: 3040, height: 3040 });
    document.getElementById('viewportOuter').getBoundingClientRect = () => ({ left: 0, top: 0, right: 1600, bottom: 1000 });
    const c = new CabecerasMatriz({ panel, niveles: NIVELES[5], urlFondo: 'x.svg' });
    document.body.classList.add('modo-zoom');
    assert.equal(c.fijas, false);
    assert.equal(c.actualizar(), true);
    assert.equal(c.boton.style.transform, 'translate(100px, 200px)');
    assert.deepEqual([c.tx, c.ty], [0, 0]);
    assert.ok(c.host.contains(c.boton) && !c.franjas.esquina.franja.contains(c.boton));
    document.body.classList.remove('modo-zoom');
    c.actualizar();
    assert.equal(c.boton.style.transform, '');
  });

  it('la vista general las avisa también sin el modo (el botón la sigue)', () => {
    const src = leer('src/assets/js/ui/cabecerasMatriz.js');
    assert.match(src, /export function actualizarCabeceras\(\) \{\s*\/\/[^\n]*\n\s*if \(!instancias\.length\) return;/);
    assert.match(src, /if \(rafPendiente !== null \|\| !instancias\.length\) return;/);
  });

  it('se recolocan cuando el mueble se aplana', () => {
    const src = leer('src/assets/js/ui/cabecerasMatriz.js');
    assert.match(src, /\['synth:modoTrabajoChange', 'synth:aplanadoChange'\]\) document\.addEventListener\(tipo, pedir\)/);
  });
});

describe('Cabeceras: el modo, para todas las matrices', () => {
  beforeEach(() => {
    _reiniciarCabecerasParaTests();
    localStorage.clear();
    document.body.innerHTML = '<div id="panel-5"></div><div id="panel-6"></div>';
  });

  it('puesto de serie; quien lo quita lo sigue teniendo quitado', () => {
    assert.equal(getCabecerasFijas(), true);
    _reiniciarCabecerasParaTests();
    localStorage.setItem(CLAVE, 'false');
    assert.equal(getCabecerasFijas(), false);
  });

  it('un tutorial las aparta y vuelven solas, sin tocar lo guardado', () => {
    apartarCabeceras(true);
    assert.equal(getCabecerasFijas(), false);
    assert.equal(localStorage.getItem(CLAVE), null);
    apartarCabeceras(false);
    assert.equal(getCabecerasFijas(), true);
    setCabecerasFijas(false);
    apartarCabeceras(true);
    apartarCabeceras(false);
    assert.equal(getCabecerasFijas(), false, 'a quien las tiene quitadas no se le ponen');
    const tutoriales = readFileSync(new URL('../../src/assets/js/tutoriales/index.js', import.meta.url), 'utf8');
    assert.match(tutoriales, /async empezar\(progreso\) \{\n    apartarCabeceras\(true\)/);
    assert.match(tutoriales, /\n  quitar\(\) \{\n    apartarCabeceras\(false\)/);
  });

  it('se guarda y avisa al cambiar', () => {
    const avisos = [];
    document.addEventListener('synth:cabecerasFijasChange', (e) => avisos.push(e.detail.fijas));
    setCabecerasFijas(false);
    assert.equal(localStorage.getItem(CLAVE), 'false');
    toggleCabecerasFijas();
    assert.equal(localStorage.getItem(CLAVE), 'true');
    assert.deepEqual(avisos.slice(-2), [false, true]);
  });

  it('al montar, las dos matrices toman el modo guardado y la luz sigue a la sonda', async () => {
    localStorage.setItem(CLAVE, 'true');
    const m5 = {};
    const m6 = {};
    const [c5, c6] = iniciarCabecerasMatrices([
      { panel: document.getElementById('panel-5'), matriz: m5, numero: 5, urlFondo: 'a.svg' },
      { panel: document.getElementById('panel-6'), matriz: m6, numero: 6, urlFondo: 'b.svg' }
    ]);
    assert.ok(c5.fijas && c6.fijas);
    m5.alCambiarSonda({ r: 1, c: 2 });
    assert.ok(c5.host.classList.contains('is-iluminada'));
    assert.ok(!c6.host.classList.contains('is-iluminada'));
    m5.alCambiarSonda(null);
    assert.ok(!c5.host.classList.contains('is-iluminada'));
    // El botón de una matriz cambia el modo de las dos
    c6.boton.click();
    assert.ok(!c5.fijas && !c6.fijas);
    await tic();
  });
});

describe('Cabeceras: LargeMatrix avisa del pin bajo el puntero', () => {
  it('alCambiarSonda recibe la fila y la columna, y null al salir', () => {
    document.body.innerHTML = '';
    const cont = document.createElement('div');
    cont.className = 'matrix-container';
    const table = document.createElement('table');
    cont.appendChild(table);
    document.body.appendChild(cont);
    const m = new LargeMatrix(table, { rows: 4, cols: 4, box: { x: 0, y: 0, w: 48, h: 48 },
      sourceMap: new Map([[0, {}], [1, {}], [2, {}], [3, {}]]), destMap: new Map([[0, {}], [1, {}], [2, {}], [3, {}]]) });
    m.build();
    const vistos = [];
    m.alCambiarSonda = (pin) => vistos.push(pin);
    m._ponerSonda(m.getPinElement(2, 3));
    m._ponerSonda(null);
    assert.deepEqual(vistos, [{ r: 2, c: 3 }, null]);
  });

  it('celdaEnPanel: null sin escala o fuera de la rejilla', () => {
    const m = new LargeMatrix(null, { rows: 4, cols: 4, box: { x: 0, y: 0, w: 48, h: 48 } });
    assert.equal(m.celdaEnPanel(0, 0), null);
    m._escalaTabla = 1;
    m._anchoTabla = 48;
    assert.deepEqual(m.celdaEnPanel(1, 2), { x: 24, y: 12, w: 12, h: 12 });
    assert.equal(m.celdaEnPanel(4, 0), null);
  });
});

describe('Cabeceras: los enganches', () => {
  it('la vista general las recoloca al dibujarse (modo zoom)', () => {
    const nav = leer('src/assets/js/navigation/viewportNavigation.js');
    assert.match(nav, /import \{ actualizarCabeceras \} from '\.\.\/ui\/cabecerasMatriz\.js';/);
    const i = nav.indexOf('window.__synthViewTransform = { scale, offsetX, offsetY };');
    assert.ok(i > 0);
    // Con la vista híbrida moviéndose y nada vivo a la vista, no hay cabeceras que mover…
    assert.match(nav.slice(i, i + 600), /const todoEnElLienzo = vistaPintada\([\s\S]*if \(!todoEnElLienzo\) actualizarCabeceras\(\);/);
    // …y se ponen en su sitio al parar, antes de enseñar lo vivo
    const vista = leer('src/assets/js/ui/muebleView.js');
    const j = vista.indexOf('function alParar()');
    assert.ok(j > 0);
    assert.match(vista.slice(j, vista.indexOf('\n}\n', j)), /actualizarCabeceras\(\);/);
  });

  it('la PiP las recoloca al cambiar de escala y al moverse con el teclado', () => {
    const pip = leer('src/assets/js/ui/pipManager.js');
    const i = pip.indexOf('function updatePipScale(');
    const cuerpo = pip.slice(i, pip.indexOf('\n}\n', i));
    assert.match(cuerpo, /actualizarCabeceras\(\);/);
    const j = pip.indexOf('window.__synthPanFocusedPip =');
    assert.match(pip.slice(j, j + 1200), /actualizarCabeceras\(\);/);
  });

  it('el menú contextual de los paneles 5 y 6 pone y quita el modo', () => {
    const menu = leer('src/assets/js/ui/contextMenuManager.js');
    assert.match(menu, /PANELES_CON_CABECERAS = new Set\(\['panel-5', 'panel-6'\]\)/);
    assert.match(menu, /getCabecerasFijas\(\) \? t\('matrix\.headers\.unfix'\) : t\('matrix\.headers\.fix'\)/);
    assert.match(menu, /toggleCabecerasFijas\(\)/);
  });

  it('se montan en las dos matrices con el fondo de su panel', () => {
    const asm = leer('src/assets/js/panelAssembler.js');
    assert.match(asm, /panel: document\.getElementById\('panel-5'\), matriz: app\.largeMatrixAudio, numero: 5, urlFondo: '\.\/assets\/panels\/panel5_bg\.svg'/);
    assert.match(asm, /panel: document\.getElementById\('panel-6'\), matriz: app\.largeMatrixControl, numero: 6, urlFondo: '\.\/assets\/panels\/panel6_bg\.svg'/);
  });

  it('CSS: fuera de la regla que hace relativos los hijos del panel; opacas y tocables solo con el modo', () => {
    const css = leer('src/assets/css/main.css');
    assert.match(css, /#panel-5 > :not\(\.panel-inline-bg\)[^{]*:not\(\.matriz-cabeceras\)/);
    assert.match(css, /\.matriz-cabeceras \{[^}]*position: absolute;[^}]*pointer-events: none;/);
    assert.match(css, /\.matriz-cabeceras\.is-fijas \.matriz-cabecera \{[^}]*background-color: var\(--synthi-bg-color\);[^}]*pointer-events: auto;/);
  });
});
