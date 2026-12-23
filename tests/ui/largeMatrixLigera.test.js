/**
 * Matriz ligera (ui/largeMatrix.js, dic-2026): la rejilla de pines vacíos es
 * una imagen SVG y solo son elementos los pines que hacen falta (puestos, bajo
 * el puntero, con foco o con un efecto). Estos tests fijan que no se pierde
 * nada de lo que hacía la matriz con un botón por pin:
 *
 * - la rejilla pinta cada pin visible, atenúa los inactivos y no pinta los ocultos
 * - el toque, el clic, el menú de color y el teclado van por coordenadas
 * - los pines creados al vuelo se quitan solos cuando nadie los usa
 * - poner, quitar, guardar y cargar conexiones, igual que antes
 * - la capa marca data-prevent-pan solo sobre un pin, como antes el botón
 */
import { describe, it, beforeEach, afterEach } from 'node:test';
import assert from 'node:assert/strict';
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

const { LargeMatrix, pinFromEvent, materializarMuestraDePines, svgRejillaPines, posicionesPines } =
  await import('../../src/assets/js/ui/largeMatrix.js');

const CELDA = 12;
const tic = () => new Promise((r) => setTimeout(r, 0));

/** Matriz pequeña: 6×5, fila 4 sin fuente, columna 3 sin destino, fila 5 y columna 4 ocultas. */
function montar({ showInactive = false } = {}) {
  document.body.innerHTML = '';
  const contenedor = document.createElement('div');
  contenedor.className = 'matrix-container';
  const table = document.createElement('table');
  table.className = 'matrix';
  contenedor.appendChild(table);
  document.body.appendChild(contenedor);
  const sourceMap = new Map([[0, {}], [1, {}], [2, {}], [3, {}], [5, {}]]);
  const destMap = new Map([[0, {}], [1, {}], [2, {}], [4, {}]]);
  const toggles = [];
  const m = new LargeMatrix(table, {
    rows: 6, cols: 5, box: { x: 0, y: 0, w: 60, h: 72 },
    hiddenRows: [5], hiddenCols: [4], sourceMap, destMap, panelId: 'panel-5',
    defaultPinColor: 'WHITE',
    onToggle: (r, c, activo, btn, color) => { toggles.push({ r, c, activo, color, btn }); return true; }
  });
  m.build();
  if (showInactive) m.setShowInactivePins(true);
  return { m, table, capa: table.querySelector('.matrix-pines'), toggles };
}

/** Evento de ratón o puntero sobre la capa en el punto (x, y) de la matriz. */
function eventoEn(tipo, x, y, extra = {}) {
  const ev = new window.MouseEvent(tipo, { bubbles: true, cancelable: true, clientX: x, clientY: y, buttons: extra.buttons ?? 0 });
  Object.defineProperty(ev, 'offsetX', { value: x });
  Object.defineProperty(ev, 'offsetY', { value: y });
  if (extra.pointerType) Object.defineProperty(ev, 'pointerType', { value: extra.pointerType });
  return ev;
}
const centro = (r, c) => [c * CELDA + 6.5, r * CELDA + 6.5];

describe('Matriz ligera: montaje', () => {
  it('sin un elemento por pin: dos imágenes de rejilla y una capa', () => {
    const { m, table } = montar();
    assert.equal(table.querySelectorAll('img.matrix-rejilla').length, 2);
    assert.equal(table.querySelectorAll('.matrix-pines').length, 1);
    assert.equal(table.querySelectorAll('button.pin-btn').length, 0);
    assert.equal(table.querySelectorAll('td, tr').length, 0);
    assert.equal(m.pinesCreados, 0);
  });

  it('la tabla mide lo que medían sus celdas (12 px por fila y columna)', () => {
    const { table } = montar();
    assert.equal(table.style.width, `${5 * CELDA}px`);
    assert.equal(table.style.height, `${6 * CELDA}px`);
    assert.ok(table.classList.contains('matrix-large'));
    assert.ok(table.classList.contains('matrix-ligera'));
  });

  it('construir dos veces no rehace nada', () => {
    const { m, table } = montar();
    const capa = table.querySelector('.matrix-pines');
    m.build();
    assert.equal(table.querySelector('.matrix-pines'), capa);
  });
});

describe('Matriz ligera: la rejilla', () => {
  const circulos = (svg, grupo) => {
    const g = svg.split('<g ').slice(1).find((x) => grupo === 'tenue' ? x.includes('opacity') : !x.includes('opacity'));
    return g ? (g.match(/<circle /g) || []).length : 0;
  };

  it('pinta cada pin visible; atenúa los inactivos y no pinta los ocultos', () => {
    const { m } = montar();
    const svg = m._svgRejilla.cerca;
    // 5 filas visibles × 4 columnas visibles = 20; inactivos: fila 4 (4) + columna 3 en filas 0-3 (4) = 8
    assert.equal(circulos(svg, 'lleno'), 12);
    assert.equal(circulos(svg, 'tenue'), 8);
    assert.match(svg, /opacity="0.2"/);
    assert.match(svg, /fill="#000"/);
  });

  it('cada pin, donde Chrome pintaba el botón en su celda (celda de 12, pin de 7)', () => {
    const svg = svgRejillaPines({ rows: 2, cols: 2, estado: () => 'lleno' });
    assert.match(svg, /width="100%" height="100%"/);
    assert.doesNotMatch(svg, /viewBox/, 'sin viewBox: se pinta al tamaño de la tabla, sin escalar');
    // celda de 12: el botón en 2,5 se pintaba redondeado a 3
    assert.match(svg, /<circle cx="6.5" cy="6.5" r="3.5"\/>/);
    assert.match(svg, /<circle cx="18.5" cy="18.5" r="3.5"\/>/);
  });

  it('con la tabla estrechada a su marco, el reparto de columnas de la tabla de antes', () => {
    // Medido en Chromium con la tabla de botones (panel 5: 779,656 px, 69 columnas):
    // columnas de 723/64 px, la última con el resto, y el botón redondeado a px.
    const { xs, ys, pasoX } = posicionesPines(779.656, 69, 63);
    assert.equal(pasoX, 723 / 64);
    assert.deepEqual(xs.slice(0, 4), [2, 13, 25, 36]);  // 137, 860, 1583, 2306 en 1/64 px
    assert.equal(xs[68], Math.floor((68 * 723 + 143 + 32) / 64));
    assert.deepEqual(ys.slice(0, 3), [3, 15, 27]);
  });

  it('de lejos (is-low-zoom) los pines son #111, como .pin-btn entonces', () => {
    const { m } = montar();
    assert.match(m._svgRejilla.lejos, /fill="#111"/);
  });

  it('mostrar los inactivos los pinta llenos', () => {
    const { m } = montar({ showInactive: true });
    assert.equal(circulos(m._svgRejilla.cerca, 'lleno'), 20);
    assert.equal(circulos(m._svgRejilla.cerca, 'tenue'), 0);
  });

  it('las imágenes no reciben el puntero ni se arrastran', () => {
    const { table } = montar();
    for (const img of table.querySelectorAll('img.matrix-rejilla')) {
      assert.equal(img.draggable, false);
      assert.equal(img.getAttribute('aria-hidden'), 'true');
      assert.ok(img.src.length > 0);
    }
  });
});

describe('Matriz ligera: pines al vuelo', () => {
  it('getPinElement crea el botón en su sitio, con su fila y columna', () => {
    const { m } = montar();
    const btn = m.getPinElement(2, 1);
    assert.equal(btn.tagName, 'BUTTON');
    assert.ok(btn.classList.contains('pin-btn'));
    assert.equal(btn.dataset.row, '2');
    assert.equal(btn.dataset.col, '1');
    assert.equal(btn.style.left, `${1 * CELDA + 3}px`);
    assert.equal(btn.style.top, `${2 * CELDA + 3}px`);
    assert.equal(m.getPinElement(2, 1), btn, 'el mismo botón cada vez');
  });

  it('marca ocultos e inactivos como antes (clase y disabled)', () => {
    const { m } = montar();
    const oculto = m.getPinElement(5, 0);
    assert.ok(oculto.classList.contains('is-hidden-pin'));
    assert.equal(oculto.disabled, true);
    const inactivo = m.getPinElement(4, 0);
    assert.ok(inactivo.classList.contains('is-inactive-pin'));
    assert.equal(inactivo.disabled, true);
    const normal = m.getPinElement(0, 0);
    assert.equal(normal.disabled, false);
  });

  it('fuera de la matriz no hay pin', () => {
    const { m } = montar();
    assert.equal(m.getPinElement(-1, 0), null);
    assert.equal(m.getPinElement(0, 5), null);
    assert.equal(m.getPinElement(6, 0), null);
  });

  it('un pin creado que nadie usa se quita solo; uno puesto se queda', async () => {
    const { m, table } = montar();
    m.getPinElement(0, 0);
    const puesto = m.getPinElement(1, 1);
    puesto.classList.add('active');
    await tic();
    assert.equal(m.pinesCreados, 1);
    assert.equal(table.querySelector('button.pin-btn'), puesto);
  });

  it('un pin con una clase ajena (tooltip, glow, flujo) se queda hasta que se la quitan', async () => {
    const { m } = montar();
    const btn = m.getPinElement(0, 0);
    btn.classList.add('is-tooltip-target');
    await tic();
    assert.equal(m.pinesCreados, 1);
    btn.classList.remove('is-tooltip-target');
    await tic(); await tic();
    assert.equal(m.pinesCreados, 0);
    assert.equal(btn.isConnected, false);
  });

  it('materializarMuestraDePines crea pines de verdad, que luego se van', async () => {
    const { m } = montar();
    materializarMuestraDePines(8);
    assert.ok(m.pinesCreados > 0);
    await tic();
    assert.equal(m.pinesCreados, 0);
  });

  it('el evento synth:muestraDePines (el del easter egg) también los crea', () => {
    const { m } = montar();
    document.dispatchEvent(new window.CustomEvent('synth:muestraDePines', { detail: { n: 8 } }));
    assert.ok(m.pinesCreados > 0);
  });
});

describe('Matriz ligera: clic y toque por coordenadas', () => {
  it('un clic en el pin lo pone, con su color, y otro lo quita', () => {
    const { m, capa, toggles } = montar();
    capa.dispatchEvent(eventoEn('click', ...centro(1, 2)));
    assert.equal(toggles.length, 1);
    assert.deepEqual([toggles[0].r, toggles[0].c, toggles[0].activo], [1, 2, true]);
    const btn = m.getPinElement(1, 2);
    assert.ok(btn.classList.contains('active'));
    assert.equal(toggles[0].btn, btn, 'onToggle recibe el botón');
    assert.ok([...btn.classList].some((c) => c.startsWith('pin-') && c !== 'pin-btn'), 'lleva clase de color');
    btn.dispatchEvent(new window.MouseEvent('click', { bubbles: true }));
    assert.equal(toggles.length, 2);
    assert.equal(toggles[1].activo, false);
    assert.equal(btn.classList.contains('active'), false);
  });

  it('con ratón, el hueco entre pines no es un pin', () => {
    const { capa, toggles } = montar();
    capa.dispatchEvent(eventoEn('click', 0.5, 0.5));
    capa.dispatchEvent(eventoEn('click', CELDA, CELDA));
    assert.equal(toggles.length, 0);
  });

  it('al tacto, toda la celda cuenta (como el ajuste de toque a los botones cercanos)', () => {
    const { capa, toggles } = montar();
    capa.dispatchEvent(eventoEn('click', 0.5, 0.5, { pointerType: 'touch' }));
    assert.equal(toggles.length, 1);
    assert.deepEqual([toggles[0].r, toggles[0].c], [0, 0]);
  });

  it('los inactivos y los ocultos no se ponen; mostrando los inactivos, sí', () => {
    const a = montar();
    a.capa.dispatchEvent(eventoEn('click', ...centro(4, 0)));
    a.capa.dispatchEvent(eventoEn('click', ...centro(0, 3)));
    a.capa.dispatchEvent(eventoEn('click', ...centro(5, 0)));
    assert.equal(a.toggles.length, 0);
    const b = montar({ showInactive: true });
    b.capa.dispatchEvent(eventoEn('click', ...centro(4, 0)));
    assert.equal(b.toggles.length, 1);
    b.capa.dispatchEvent(eventoEn('click', ...centro(5, 0)));
    assert.equal(b.toggles.length, 1, 'los ocultos, nunca');
  });

  it('onToggle puede negarse y el pin no se pone', () => {
    const { m, capa } = montar();
    m.setToggleHandler(() => false);
    capa.dispatchEvent(eventoEn('click', ...centro(0, 0)));
    assert.equal(m.serialize().connections.length, 0);
  });

  it('clic derecho abre el menú de color para ese pin', () => {
    const { m, capa } = montar();
    let abierto = null;
    m._showColorMenu = (btn, x, y) => { abierto = { r: btn.dataset.row, c: btn.dataset.col }; };
    const ev = eventoEn('contextmenu', ...centro(2, 2));
    capa.dispatchEvent(ev);
    assert.deepEqual(abierto, { r: '2', c: '2' });
    assert.equal(ev.defaultPrevented, true);
  });

  it('el color elegido en el menú va al pin aunque su botón se haya quitado mientras', async () => {
    const { m, toggles } = montar();
    const btn = m.getPinElement(0, 1);
    let onSelect;
    const menu = (await import('../../src/assets/js/ui/pinColorMenu.js')).getPinColorMenu();
    const showOriginal = menu.show;
    menu.show = (x, y, b, opts) => { onSelect = opts.onSelect; };
    try {
      m._showColorMenu(btn, 0, 0);
      await tic();
      assert.equal(btn.isConnected, false, 'el botón ya no está');
      onSelect('RED', true);
      const nuevo = m.getPinElement(0, 1);
      assert.ok(nuevo.classList.contains('active'));
      assert.ok(nuevo.classList.contains('pin-red'));
      assert.equal(toggles.at(-1).color, 'RED');
    } finally {
      menu.show = showOriginal;
    }
  });
});

describe('Matriz ligera: el puntero', () => {
  afterEach(() => { window.dispatchEvent(new window.MouseEvent('pointermove')); });

  it('pasar el ratón por un pin lo crea bajo el puntero (para hover y tooltip)', async () => {
    const { m, capa } = montar();
    capa.dispatchEvent(eventoEn('pointermove', ...centro(1, 1), { pointerType: 'mouse' }));
    assert.equal(m.pinesCreados, 1);
    assert.equal(m._sonda, m.getPinElement(1, 1));
    capa.dispatchEvent(eventoEn('pointermove', 0.5, 0.5, { pointerType: 'mouse' }));
    await tic();
    assert.equal(m.pinesCreados, 0, 'al salir del pin, se va');
  });

  it('arrastrando (con botones) no crea pines', () => {
    const { m, capa } = montar();
    capa.dispatchEvent(eventoEn('pointermove', ...centro(1, 1), { pointerType: 'mouse', buttons: 4 }));
    assert.equal(m.pinesCreados, 0);
  });

  it('al tacto, solo al apoyar el dedo; mover el dedo no crea pines', () => {
    const { m, capa } = montar();
    capa.dispatchEvent(eventoEn('pointermove', ...centro(1, 1), { pointerType: 'touch' }));
    assert.equal(m.pinesCreados, 0);
    capa.dispatchEvent(eventoEn('pointerdown', ...centro(1, 1), { pointerType: 'touch' }));
    assert.equal(m.pinesCreados, 1);
  });

  it('data-prevent-pan solo sobre un pin usable, como antes el botón', () => {
    const { capa } = montar();
    capa.dispatchEvent(eventoEn('pointerdown', ...centro(0, 0), { pointerType: 'mouse' }));
    assert.equal(capa.dataset.preventPan, 'true');
    capa.dispatchEvent(eventoEn('pointerdown', 0.5, 0.5, { pointerType: 'mouse' }));
    assert.equal(capa.dataset.preventPan, undefined, 'con ratón, el hueco entre pines no');
    // Al tacto, toda la celda: el ajuste de toque llevaba el dedo al botón de su celda
    capa.dispatchEvent(eventoEn('pointerdown', 0.5, 0.5, { pointerType: 'touch' }));
    assert.equal(capa.dataset.preventPan, 'true');
    capa.dispatchEvent(eventoEn('pointerdown', ...centro(4, 0), { pointerType: 'touch' }));
    assert.equal(capa.dataset.preventPan, undefined, 'un inactivo no frena el gesto');
  });

  it('un TouchEvent (sin offsetX) se resuelve con el pointerdown que lo precede', () => {
    const { capa } = montar();
    capa.dispatchEvent(eventoEn('pointerdown', ...centro(2, 1), { pointerType: 'touch' }));
    const toque = new window.Event('touchstart', { bubbles: true });
    Object.defineProperty(toque, 'touches', { value: [{ clientX: 0, clientY: 0 }] });
    capa.dispatchEvent(toque);
    const btn = pinFromEvent(toque);
    capa.dispatchEvent(new window.Event('touchend', { bubbles: true }));  // sin pulsación larga
    assert.ok(btn);
    assert.deepEqual([btn.dataset.row, btn.dataset.col], ['2', '1']);
  });

  // Tablet (13-dic-2026): Chrome lleva el toque al botón más cercano bajo el
  // dedo (ajuste de toque), y en la matriz ligera los botones son los pines
  // puestos. Tocar junto a uno conectado enseñaba su tooltip y el segundo
  // toque lo desconectaba: el pin que se quería no se ponía casi nunca.
  describe('un toque que Chrome lleva a un pin vecino ya puesto', () => {
    /** La capa ocupa en pantalla su tamaño por `escala`, desde (dx, dy), como en una PiP. */
    const enPantalla = (capa, escala, dx = 100, dy = 50) => {
      Object.defineProperty(capa, 'offsetWidth', { configurable: true, value: 60 });
      Object.defineProperty(capa, 'offsetHeight', { configurable: true, value: 72 });
      capa.getBoundingClientRect = () => ({ left: dx, top: dy, width: 60 * escala, height: 72 * escala, x: dx, y: dy });
      return (x, y) => [dx + x * escala, dy + y * escala];
    };
    /** Evento de toque sobre un elemento, con el punto del dedo en pantalla. */
    const toqueSobre = (el, tipo, [clientX, clientY]) => {
      const ev = new window.MouseEvent(tipo, { bubbles: true, cancelable: true, clientX, clientY });
      Object.defineProperty(ev, 'pointerType', { value: 'touch' });
      el.dispatchEvent(ev);
      return ev;
    };

    it('el clic va al pin bajo el dedo, no al vecino (y no lo desconecta)', () => {
      const { m, capa, toggles } = montar();
      capa.dispatchEvent(eventoEn('click', ...centro(1, 1)));
      const pantalla = enPantalla(capa, 0.67);
      const vecino = m.getPinElement(1, 1);
      assert.ok(vecino.classList.contains('active'));
      toggles.length = 0;
      // El dedo en la celda (2, 2), el evento en el botón de (1, 1)
      toqueSobre(vecino, 'pointerdown', pantalla(2 * CELDA + 3, 2 * CELDA + 3));
      toqueSobre(vecino, 'click', pantalla(2 * CELDA + 3, 2 * CELDA + 3));
      assert.deepEqual(toggles.map((t) => [t.r, t.c, t.activo]), [[2, 2, true]]);
      assert.ok(vecino.classList.contains('active'), 'el vecino sigue puesto');
    });

    it('pinFromEvent (tooltip, resaltado) da el pin del dedo, también en un TouchEvent', () => {
      const { m, capa } = montar();
      const pantalla = enPantalla(capa, 2);
      capa.dispatchEvent(eventoEn('click', ...centro(0, 0)));
      const vecino = m.getPinElement(0, 0);
      const punto = pantalla(CELDA + 1, CELDA + 11);  // esquina de la celda (1, 1)
      const abajo = toqueSobre(vecino, 'pointerdown', punto);
      assert.deepEqual([pinFromEvent(abajo).dataset.row, pinFromEvent(abajo).dataset.col], ['1', '1']);
      const toque = new window.Event('touchstart', { bubbles: true });
      Object.defineProperty(toque, 'touches', { value: [{ clientX: punto[0], clientY: punto[1] }] });
      vecino.dispatchEvent(toque);
      const btn = pinFromEvent(toque);
      vecino.dispatchEvent(new window.Event('touchend', { bubbles: true }));  // sin pulsación larga
      assert.deepEqual([btn.dataset.row, btn.dataset.col], ['1', '1']);
      assert.equal(capa.dataset.preventPan, 'true', 'y el gesto de la PiP no se lo lleva');
    });

    // Tablet real (Samsung Internet y Chrome en Android, PiP ampliada): el
    // offsetX de la capa salía unas tres veces mayor que el punto, fuera de la
    // matriz, y ningún toque hacía nada, ni el tooltip.
    it('con la caja de la capa, manda clientX aunque offsetX venga mal', () => {
      const { capa, toggles } = montar();
      const pantalla = enPantalla(capa, 2.4, -3, -209);
      const [x, y] = pantalla(...centro(2, 1));
      const ev = new window.MouseEvent('click', { bubbles: true, cancelable: true, clientX: x, clientY: y });
      Object.defineProperty(ev, 'offsetX', { value: x * 1.24 });
      Object.defineProperty(ev, 'offsetY', { value: y * 1.24 });
      Object.defineProperty(ev, 'pointerType', { value: 'touch' });
      capa.dispatchEvent(ev);
      assert.deepEqual(toggles.map((t) => [t.r, t.c, t.activo]), [[2, 1, true]]);
    });

    it('con ratón, el botón bajo el puntero sigue siendo el pin', () => {
      const { m, capa } = montar();
      capa.dispatchEvent(eventoEn('click', ...centro(1, 1)));
      enPantalla(capa, 1);
      const btn = m.getPinElement(1, 1);
      const ev = new window.MouseEvent('click', { bubbles: true, clientX: 999, clientY: 999 });
      btn.dispatchEvent(ev);
      assert.equal(btn.classList.contains('active'), false, 'el clic en el botón lo quita');
    });
  });

  it('pinFromEvent: el botón si el evento cae en uno; nada fuera de la matriz', () => {
    const { m } = montar();
    const btn = m.getPinElement(0, 2);
    const ev = new window.MouseEvent('mouseover', { bubbles: true });
    btn.dispatchEvent(ev);
    assert.equal(pinFromEvent(ev), btn);
    const fuera = new window.MouseEvent('mouseover', { bubbles: true });
    document.body.dispatchEvent(fuera);
    assert.equal(pinFromEvent(fuera), null);
  });
});

describe('Matriz ligera: teclado', () => {
  it('las flechas mueven el foco de pin en pin, saltando inactivos', () => {
    const { m } = montar();
    m.getPinElement(0, 2).focus();
    const flecha = (key) => document.activeElement.dispatchEvent(new window.KeyboardEvent('keydown', { key, bubbles: true }));
    flecha('ArrowRight');
    // la columna 3 no tiene destino y la 4 está oculta: no hay a dónde ir
    assert.deepEqual([document.activeElement.dataset.row, document.activeElement.dataset.col], ['0', '2']);
    flecha('ArrowDown');
    assert.deepEqual([document.activeElement.dataset.row, document.activeElement.dataset.col], ['1', '2']);
    flecha('ArrowLeft');
    assert.deepEqual([document.activeElement.dataset.row, document.activeElement.dataset.col], ['1', '1']);
  });

  it('un solo punto de Tab: la capa sale del orden mientras un pin tiene el foco', () => {
    const { m, capa } = montar();
    assert.equal(capa.tabIndex, 0);
    const btn = m.getPinElement(1, 1);
    btn.tabIndex = 0;
    btn.focus();
    assert.equal(capa.tabIndex, -1);
    document.body.focus();
    btn.blur();
    assert.equal(capa.tabIndex, 0);
  });

  it('el pin con foco no se quita aunque nadie más lo use', async () => {
    const { m } = montar();
    const btn = m.getPinElement(1, 1);
    btn.focus();
    await tic();
    assert.equal(btn.isConnected, true);
  });
});

describe('Matriz ligera: guardar y cargar', () => {
  it('serialize da las conexiones por filas y columnas, sea cual sea el orden en que se pusieron', () => {
    const { m, capa } = montar();
    capa.dispatchEvent(eventoEn('click', ...centro(2, 2)));
    capa.dispatchEvent(eventoEn('click', ...centro(0, 1)));
    capa.dispatchEvent(eventoEn('click', ...centro(2, 0)));
    const filas = m.serialize().connections.map(([r, c]) => [r, c]);
    assert.deepEqual(filas, [[0, 1], [2, 0], [2, 2]]);
  });

  it('deserialize pone y quita pines, con su color, y los ocultos o inactivos se ignoran', async () => {
    const { m, toggles } = montar();
    m.deserialize({ connections: [[0, 0], [1, 2, 'GREEN'], [4, 0], [5, 1]] });
    await tic();
    assert.deepEqual(m.serialize().connections, [[0, 0], [1, 2, 'GREEN']]);
    assert.ok(m.getPinElement(1, 2).classList.contains('pin-green'));
    m.deserialize({ connections: [[3, 1]] });
    assert.deepEqual(m.serialize().connections, [[3, 1]]);
    assert.equal(toggles.filter((t) => !t.activo).length, 2);
  });

  it('ponerPin sin decir el color pone el que le toca, y null lo quita', () => {
    const { m } = montar();
    assert.ok(m.ponerPin(0, 0));
    assert.deepEqual(m.pinesPuestos().map(([r, c]) => [r, c]), [[0, 0]]);
    assert.equal(m.pinesPuestos()[0][2], m._getEffectivePinColor(0, 0));
    assert.equal(m.ponerPin(0, 0, null), null);
    assert.deepEqual(m.pinesPuestos(), []);
  });

  it('con soloDiferencias no toca los pines que siguen igual (deshacer no corta el sonido)', () => {
    const { m, toggles } = montar();
    const cambios = [];
    m.onPinColorChange = (row, col, color) => cambios.push([row, col, color]);
    m.deserialize({ connections: [[0, 0], [1, 1, 'RED'], [1, 2, 'GREEN'], [2, 2]] });
    toggles.length = 0;
    m.deserialize({ connections: [[0, 0], [1, 1], [1, 2, 'GREEN'], [3, 1, 'BLUE']] }, { soloDiferencias: true });
    assert.deepEqual(toggles.map(({ r, c, activo }) => [r, c, activo]), [[2, 2, false], [3, 1, true]]);
    assert.deepEqual(cambios, [[1, 1, m.defaultPinColor || 'WHITE']]);
    assert.deepEqual(m.serialize().connections, [[0, 0], [1, 1], [1, 2, 'GREEN'], [3, 1, 'BLUE']]);
    // Sin la opción se rehacen todas: es lo que reconecta al encender el audio
    toggles.length = 0;
    m.deserialize(m.serialize());
    assert.equal(toggles.length, 8);
  });

  it('un color que no existe no rompe la carga: el pin va con el suyo por defecto', () => {
    const { m } = montar();
    m.deserialize({ connections: [[0, 0, 'verde pistacho'], [1, 1, 7], [1, 2, 'GREEN']] });
    assert.deepEqual(m.serialize().connections, [[0, 0], [1, 1], [1, 2, 'GREEN']]);
  });

  it('clearAll quita todo y los botones se van cuando acaba el destello', async () => {
    const { m } = montar();
    m.deserialize({ connections: [[0, 0], [1, 1]] });
    m.clearAll();
    assert.deepEqual(m.serialize().connections, []);
    for (const b of document.querySelectorAll('button.pin-btn')) b.classList.remove('glow-flash-pin');
    await tic(); await tic();
    assert.equal(m.pinesCreados, 0);
  });

  it('setShowInactivePins actualiza los pines ya creados', () => {
    const { m } = montar();
    const btn = m.getPinElement(4, 0);
    btn.classList.add('is-tooltip-target');
    assert.equal(btn.disabled, true);
    m.setShowInactivePins(true);
    assert.equal(btn.disabled, false);
    assert.equal(btn.classList.contains('is-inactive-pin'), false);
    m.setShowInactivePins(false);
    assert.equal(btn.disabled, true);
  });
});
