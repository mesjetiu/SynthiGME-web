/**
 * Tocar una cabecera de las matrices 5 y 6 deja encendida su fila o su columna (ui/toqueCabeceras.js
 * y CabecerasMatriz.fijar; design/cabeceras-matrices/ESTUDIO.md, «Tocar una cabecera»).
 * La prueba en el navegador, con dedo y con ratón, está en design/cabeceras-matrices/probar_toque.mjs.
 */
import { afterEach, describe, it, beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { JSDOM } from 'jsdom';

const dom = new JSDOM('<!DOCTYPE html><html><body></body></html>', { pretendToBeVisual: true });
global.window = dom.window;
global.document = dom.window.document;
global.CustomEvent = dom.window.CustomEvent;
global.HTMLElement = dom.window.HTMLElement;
global.requestAnimationFrame = (fn) => setTimeout(fn, 0);
global.cancelAnimationFrame = (id) => clearTimeout(id);
global.localStorage = { getItem: () => null, setItem() {}, removeItem() {} };

const { apartarCabeceras, cabecerasEnSuSitio, cabecerasEnTextura, iniciarCabecerasMatrices, _reiniciarCabecerasParaTests,
  setCabecerasFijas } = await import('../../src/assets/js/ui/cabecerasMatriz.js');
const { NIVELES, caminoDeCabecera, caminoDeCasilla, casillaDeCabecera, mismaCasilla } = await import('../../src/assets/js/ui/nivelesCabeceras.js');
const { esDeLaVista } = await import('../../src/assets/js/ui/instantaneasPaneles.js');

const K = 760 / 210;
/** La pantalla: el panel a ×2, con su esquina en (100, 50). */
let caja;
const punto = (xmm, ymm) => ({ x: caja.left + xmm * K * caja.width / 760, y: caja.top + ymm * K * caja.width / 760 });
/** En la casilla del número de una fila o de una columna (serigrafía) del panel 5. */
const medio = (eje, n) => {
  const t = eje.tramos.find((x) => n >= x.numero && n < x.numero + x.bordes.length - 1);
  return (t.bordes[n - t.numero] + t.bordes[n - t.numero + 1]) / 2;
};
const columna = (n) => punto(medio(NIVELES[5].columnas, n), 22);
const fila = (n) => punto(22, medio(NIVELES[5].filas, n));
/** En el rótulo de grupo que hay sobre un número, a `largo` mm del canto: FILTERS a 4, (LOW PASS) a 12. */
const grupoCol = (n, largo) => punto(medio(NIVELES[5].columnas, n), largo);
const grupoFila = (n, largo = 5) => punto(largo, medio(NIVELES[5].filas, n));
/** De la columna 15 a la 22, FILTERS, y de la 15 a la 18, (LOW PASS); las filas 91 y 92, OSCILLATOR 1. */
const [FILTERS, LOW_PASS, OSC_1] = [[14, 21], [14, 17], [24, 25]];

let panel, matriz, c, hora;
function suceso(tipo, { x, y }, { en = panel, raton = false, id = 1, primario = true, boton = 0 } = {}) {
  const ev = new dom.window.Event(tipo, { bubbles: true, cancelable: true });
  Object.assign(ev, { clientX: x, clientY: y, pointerId: id, isPrimary: primario, pointerType: raton ? 'mouse' : 'touch', button: boton });
  Object.defineProperty(ev, 'timeStamp', { value: hora });
  en.dispatchEvent(ev);
  return ev;
}
function tocar(p, { dura = 60, luego = 1000, ...como } = {}) {
  suceso('pointerdown', p, como);
  hora += dura;
  suceso('pointerup', p, como);
  hora += luego;
}
const encendidas = () => ({ ...c.fijadas });
/** De la numeración de la matriz: la columna 27 es la 26; la fila 88, la 21. */
const [C27, C30, F88, F91] = [26, 29, 21, 24];

beforeEach(() => {
  _reiniciarCabecerasParaTests();
  document.body.innerHTML = '<div id="panel-5" class="panel"><div class="fondo"></div><button class="otro"></button></div>';
  document.body.className = '';
  hora = 1000;
  caja = { left: 100, top: 50, width: 1520, height: 1520, right: 1620, bottom: 1570 };
  panel = document.getElementById('panel-5');
  panel.getBoundingClientRect = () => caja;
  matriz = {};
  [c] = iniciarCabecerasMatrices([{ panel, matriz, numero: 5, urlFondo: 'x.svg' }]);
});

describe('Tocar una cabecera: qué casilla es', () => {
  it('la del número y su rótulo, una; el rótulo de grupo, las suyas', () => {
    const { columnas, filas } = NIVELES[5];
    const x = medio(columnas, 17);
    assert.equal(casillaDeCabecera(columnas, x, 22), 16, 'el número');
    assert.equal(casillaDeCabecera(columnas, x, 17), 16, 'su «3»');
    assert.deepEqual(casillaDeCabecera(columnas, x, 12), LOW_PASS, '«(LOW PASS)»');
    assert.deepEqual(casillaDeCabecera(columnas, x, 4), FILTERS, '«FILTERS»');
    const y = medio(filas, 91);
    assert.equal(casillaDeCabecera(filas, y, 14), F91, '«Sine/Saw»');
    assert.deepEqual(casillaDeCabecera(filas, y, 5), OSC_1, '«OSCILLATOR 1»');
    assert.equal(casillaDeCabecera(filas, 108, 22), null, 'el hueco de en medio');
    assert.equal(casillaDeCabecera(columnas, medio(columnas, 1), 4), 0, '«REVERB» solo abarca una: es esa');
  });

  it('el rótulo de grupo que cruza el hueco de la matriz vale también encima de él; el hueco, no', () => {
    const { columnas } = NIVELES[5];
    const hueco = (columnas.tramos[0].bordes.at(-1) + columnas.tramos[1].bordes[0]) / 2;
    assert.deepEqual(casillaDeCabecera(columnas, hueco, 8), [23, 35], 'OSCILLATORS, de la 24 a la 35');
    assert.equal(casillaDeCabecera(columnas, hueco, 22), null);
    for (const ancho of [5, 200]) for (const largo of [4, 22]) assert.equal(casillaDeCabecera(columnas, ancho, largo), null);
  });

  it('cada rótulo de grupo de los dos paneles da sus filas o columnas y solo esas, y su luz acaba en él', () => {
    let grupos = 0;
    for (const p of [5, 6]) for (const cual of ['columnas', 'filas']) {
      const eje = NIVELES[p][cual];
      const todas = eje.tramos.flatMap(({ fisica, bordes }) => bordes.slice(1).map((_, i) => fisica + i));
      for (const n of todas) {
        const { niveles } = caminoDeCabecera(eje, n);
        const ancho = (niveles.at(-1).ini + niveles.at(-1).fin) / 2;
        for (const nivel of niveles.slice(0, -1)) {
          const que = casillaDeCabecera(eje, ancho, (nivel.desde + nivel.hasta) / 2);
          const suyas = todas.filter((m) => caminoDeCabecera(eje, m).niveles.some((l) => l.rotulo === nivel.rotulo && l.ini === nivel.ini));
          assert.deepEqual(que, [suyas[0], suyas.at(-1)], `panel ${p}, ${cual}, ${nivel.rotulo}`);
          const ultimo = caminoDeCasilla(eje, que).niveles.at(-1);
          assert.deepEqual(ultimo, { ...nivel, hasta: eje.fin });
          grupos++;
        }
      }
    }
    assert.ok(grupos > 100);
    assert.ok(mismaCasilla([1, 2], [1, 2]) && !mismaCasilla([1, 2], 1) && !mismaCasilla(null, 0));
  });

  it('cada fila y cada columna de los dos paneles se puede tocar en su número', () => {
    for (const p of [5, 6]) for (const cual of ['columnas', 'filas']) {
      const eje = NIVELES[p][cual];
      for (const { fisica, bordes } of eje.tramos) for (let i = 0; i < bordes.length - 1; i++) {
        assert.equal(casillaDeCabecera(eje, (bordes[i] + bordes[i + 1]) / 2, eje.fin - 1), fisica + i);
      }
    }
  });

  it('con las franjas corridas, donde se ven; y bajo la esquina, nada', () => {
    c.colocar(200, 300);
    const p = columna(40);
    assert.equal(c.casillaEn(p.x, p.y), null, 'su sitio de antes ya es rejilla');
    assert.deepEqual(c.casillaEn(p.x, p.y + 600), { cual: 'columnas', indice: 40 });
    const q = columna(17);
    assert.equal(c.casillaEn(q.x, q.y + 600), null, 'tapada por la esquina');
  });

  it('por pequeño que se vea el panel, la que está debajo; y nunca con el mueble en perspectiva, como los pines', () => {
    for (const ancho of [90, 150, 300, 569, 1200]) {
      caja = { left: 0, top: 0, width: ancho, height: ancho };
      for (const n of [1, 27, 60]) {
        const p = columna(n);
        const casilla = c.casillaEn(p.x, p.y);
        assert.equal(casilla?.cual, 'columnas', `${ancho} px`);
        assert.equal(casilla.indice, c.casillaEn(p.x + 0.1, p.y).indice);
        caja = { left: 0, top: 0, width: 760, height: 760 };
        const grande = columna(n);
        assert.equal(casilla.indice, c.casillaEn(grande.x, grande.y).indice, `columna ${n} a ${ancho} px`);
        caja = { left: 0, top: 0, width: ancho, height: ancho };
      }
    }
    document.body.className = 'mueble-en-perspectiva';
    const p = columna(27);
    assert.equal(c.casillaEn(p.x, p.y), null);
  });
});

describe('Tocar una cabecera: se queda encendida', () => {
  for (const raton of [false, true]) {
    it(`con ${raton ? 'el ratón' : 'el dedo'}: una fila y una columna, cambiar y apagar`, () => {
      tocar(columna(27), { raton });
      assert.deepEqual(encendidas(), { columnas: C27, filas: null });
      tocar(fila(88), { raton });
      assert.deepEqual(encendidas(), { columnas: C27, filas: F88 });
      assert.ok(c.host.classList.contains('con-columna') && c.host.classList.contains('con-fila'));
      tocar(fila(91), { raton });
      assert.deepEqual(encendidas(), { columnas: C27, filas: F91 }, 'cambia solo la fila');
      assert.equal(c.host.querySelectorAll('.is-fija').length, 2);
      tocar(fila(91), { raton });
      assert.deepEqual(encendidas(), { columnas: C27, filas: null });
      tocar(columna(27), { raton });
      assert.equal(c.luzFija(), null);
      assert.equal(c.host.querySelectorAll('.is-fija').length, 0);
      assert.ok(!c.host.matches('.con-columna, .con-fila'));
    });
  }

  for (const raton of [false, true]) {
    it(`un rótulo de grupo, con ${raton ? 'el ratón' : 'el dedo'}: todas las suyas; el piso, otro grupo, una de dentro y apagar`, () => {
      const tras = (p, columnas, filas, que) => { tocar(p, { raton }); assert.deepEqual(encendidas(), { columnas, filas }, que); };
      tras(grupoCol(17, 4), FILTERS, null, 'FILTERS');
      tras(grupoCol(21, 4), null, null, 'el mismo rótulo, por otra parte, lo apaga');
      tras(grupoCol(17, 4), FILTERS, null, 'y otra vez');
      tras(grupoCol(17, 12), LOW_PASS, null, 'el piso de dentro, solo las suyas');
      tras(grupoFila(91), LOW_PASS, OSC_1, 'las filas, aparte');
      tras(columna(16), 15, OSC_1, 'una de dentro, solo esa');
      tras(grupoCol(17, 4), FILTERS, OSC_1, 'y del grupo entero');
      tras(fila(88), FILTERS, F88, 'una fila sustituye al grupo de filas');
      assert.equal(c.host.querySelectorAll('.is-fija').length, 2, 'una luz por eje');
      tras(fila(88), FILTERS, null);
      tras(grupoCol(17, 4), null, null);
      assert.equal(c.host.querySelectorAll('.is-fija').length, 0);
      assert.ok(!c.host.matches('.con-columna, .con-fila'));
    });
  }

  it('un grupo se enciende en una banda, y el cruce es un solo recuadro alrededor de todo', () => {
    const px = (el, q) => parseFloat(el.style[q]);
    c.fijar({ columnas: FILTERS, filas: OSC_1 });
    const { columnas, filas, cruce } = c.lineas;
    const [b, f] = [NIVELES[5].columnas.tramos[0].bordes, NIVELES[5].filas.tramos[0].bordes];
    assert.ok(Math.abs(px(columnas, 'left') - b[14] * K) < 0.01 && Math.abs(px(columnas, 'width') - (b[22] - b[14]) * K) < 0.01);
    assert.ok(Math.abs(px(filas, 'top') - f[24] * K) < 0.01 && Math.abs(px(filas, 'height') - (f[26] - f[24]) * K) < 0.01);
    assert.ok(Math.abs(px(cruce, 'width') - px(columnas, 'width') - 3) < 0.01 && Math.abs(px(cruce, 'height') - px(filas, 'height') - 3) < 0.01);
    assert.equal(c.host.querySelectorAll('.matriz-cabeceras__cruce').length, 1);
  });

  it('el hueco de la matriz que cruza un grupo se queda sin luz, y al pasar a otra no lo deja marcado', () => {
    c.fijar({ columnas: [23, 35] });
    const fondo = c.lineas.columnas.style.background;
    assert.match(fondo, /^linear-gradient\(to right, rgba\(255, 166, 0, 0\.3\) 0px .*transparent .*rgba\(255, 166, 0, 0\.3\)/);
    assert.equal(c.lineas.columnas.style.clipPath, '', 'sin recorte, que encarece dibujar el panel entero');
    const { rejilla } = c.luzFija();
    const { tramos } = NIVELES[5].columnas;
    assert.equal(rejilla.length, 2);
    assert.ok(Math.abs(rejilla[0].x + rejilla[0].w - tramos[0].bordes.at(-1) * K) < 0.01);
    assert.ok(Math.abs(rejilla[1].x - tramos[1].bordes[0] * K) < 0.01);
    c.fijar({ columnas: C27 });
    assert.equal(c.lineas.columnas.style.background, '');
  });

  it('la línea va de punta a punta y el cruce rodea su casilla', () => {
    c.fijar({ columnas: C27, filas: F88 });
    const px = (el, q) => parseFloat(el.style[q]);
    const { columnas, filas, cruce } = c.lineas;
    assert.equal(px(columnas, 'height'), c.geo.izquierda.h);
    assert.equal(px(filas, 'width'), c.geo.arriba.w);
    assert.ok(px(cruce, 'left') < px(columnas, 'left') && px(cruce, 'top') < px(filas, 'top'));
    assert.ok(px(cruce, 'width') > px(columnas, 'width') && px(cruce, 'height') > px(filas, 'height'));
  });

  it('no para ni toca el suceso, ni pone ningún pin', () => {
    let clics = 0;
    matriz.onToggle = () => { clics++; };
    const abajo = suceso('pointerdown', columna(27));
    hora += 50;
    assert.equal(abajo.defaultPrevented || suceso('pointerup', columna(27)).defaultPrevented, false);
    tocar(fila(88));
    assert.equal(clics, 0);
    assert.equal(document.querySelectorAll('.pin-btn').length, 0);
  });

  it('un arrastre, dos dedos, una pulsación larga o el botón derecho no encienden nada', () => {
    const p = columna(27);
    suceso('pointerdown', p);
    suceso('pointermove', { x: p.x + 40, y: p.y });
    suceso('pointermove', p);
    suceso('pointerup', p);
    assert.deepEqual(encendidas(), { columnas: null, filas: null }, 'arrastre de ida y vuelta');
    suceso('pointerdown', p);
    suceso('pointerdown', { x: p.x, y: p.y + 200 }, { id: 2, primario: false });
    suceso('pointerup', p);
    assert.deepEqual(encendidas(), { columnas: null, filas: null }, 'dos dedos');
    tocar(p, { dura: 600 });
    tocar(p, { raton: true, boton: 2 });
    tocar(p, { en: panel.querySelector('.otro') });
    suceso('pointerdown', p, { raton: true });
    suceso('wheel', p);
    suceso('pointerup', p, { raton: true });
    assert.deepEqual(encendidas(), { columnas: null, filas: null });
  });

  it('un doble toque, que amplía el panel, deja las luces como estaban', () => {
    tocar(columna(30));
    const antes = encendidas();
    assert.equal(antes.columnas, C30);
    tocar(columna(27), { luego: 100 });
    tocar(columna(28));
    assert.deepEqual(encendidas(), antes);
    tocar(columna(27), { raton: true, luego: 100 });
    tocar(columna(27), { raton: true, luego: 10 });
    suceso('dblclick', columna(27), { raton: true });
    assert.deepEqual(encendidas(), antes, 'y con el ratón');
    tocar(grupoCol(17, 4));
    tocar(grupoCol(17, 4), { luego: 100 });
    tocar(grupoCol(17, 4));
    assert.deepEqual(encendidas(), { columnas: FILTERS, filas: null }, 'y con un grupo');
  });

  it('la luz de paso va encima, y al irse la fija sigue', () => {
    c.fijar({ columnas: C27, filas: F88 });
    matriz.alCambiarSonda({ r: F88, c: 3 });
    assert.ok(c.host.classList.contains('is-iluminada'));
    matriz.alCambiarSonda({ r: 2, c: C27 });
    matriz.alCambiarSonda(null);
    assert.ok(!c.host.classList.contains('is-iluminada'));
    assert.deepEqual(encendidas(), { columnas: C27, filas: F88 });
    assert.equal(c.host.querySelectorAll('.matriz-cabecera__luz.is-fija').length, 2);
  });

  it('se apaga con otro patch y al empezar un tutorial; no al fijar o soltar las cabeceras', () => {
    c.fijar({ columnas: C27, filas: F88 });
    setCabecerasFijas(false);
    setCabecerasFijas(true);
    assert.deepEqual(encendidas(), { columnas: C27, filas: F88 });
    document.dispatchEvent(new CustomEvent('synth:patchPuesto'));
    assert.deepEqual(encendidas(), { columnas: null, filas: null });
    c.fijar({ filas: F88 });
    apartarCabeceras(true);
    assert.equal(c.fijadas.filas, null);
    apartarCabeceras(false);
  });
});

describe('Tocar una cabecera: con la vista en movimiento', () => {
  const pieza = { id: 'panel-5', x: 1000, y: 500, w: 760, h: 760 };
  const entera = { s: 1, x: -1000, y: -500, w: 800, h: 800 };
  const corrida = { s: 3, x: -3600, y: -2100, w: 800, h: 600 };

  it('el lienzo pinta lo mismo que hay en el panel, y nada si no hay nada', () => {
    assert.deepEqual(cabecerasEnTextura(pieza, entera, true), []);
    c.fijar({ columnas: C27 });
    assert.ok(cabecerasEnTextura(pieza, entera, true).every((p) => p.tinte));
    c.fijar({ filas: F88 });
    const piezas = cabecerasEnTextura(pieza, entera, true);
    const px = (el, q) => parseFloat(el.style[q]);
    assert.ok(Math.abs(piezas[0].x - 1000 - px(c.lineas.columnas, 'left')) < 0.01);
    assert.ok(Math.abs(piezas[1].y - 500 - px(c.lineas.filas, 'top')) < 0.01);
    for (const { tinte } of piezas) assert.ok(tinte.length === 3 && tinte.every((v) => v >= 0 && v <= 1));
    setCabecerasFijas(false);
    assert.deepEqual(cabecerasEnTextura(pieza, corrida, true), piezas, 'sin fijar, en su sitio');
    assert.deepEqual(cabecerasEnTextura(pieza, entera, false), piezas, 'y de lejos, en perspectiva');
  });

  it('con las cabeceras fijas: la rejilla debajo de las franjas, y cada franja con su luz', () => {
    const sin = cabecerasEnTextura(pieza, corrida, true);
    c.fijar({ columnas: C27, filas: F88 });
    const con = cabecerasEnTextura(pieza, corrida, true);
    assert.deepEqual(con.filter((p) => !p.tinte), sin, 'las franjas, como sin ella');
    const primera = con.findIndex((p) => p.trozo);
    assert.ok(con.slice(0, primera).every((p) => p.tinte) && primera === 6, 'las dos líneas y los cuatro lados del cruce');
    const deArriba = con.filter((p, i) => p.tinte && i > primera && p.h > p.w);
    assert.ok(deArriba.length && deArriba.every((p) => p.y >= 700), 'corrida con su franja');
  });

  it('no sale en la foto del panel, ni hace que haya que rehacerla', () => {
    c.fijar({ columnas: C27, filas: F88 });
    const clon = panel.cloneNode(true);
    cabecerasEnSuSitio(clon);
    assert.equal(clon.querySelectorAll('.is-fija, .con-fila, .con-columna').length, 0);
    assert.equal(panel.querySelectorAll('.is-fija').length, 2, 'el panel no se toca');
    assert.equal(esDeLaVista({ type: 'childList', target: c.franjas.arriba.franja }), true);
    assert.equal(esDeLaVista({ type: 'childList', target: panel }), false);
  });

  it('avisa una vez al cambiar, y ninguna si no cambia nada', () => {
    let avisos = 0;
    const oir = () => { avisos++; };
    document.addEventListener('synth:luzDeMatriz', oir);
    c.fijar({ columnas: C27 });
    c.fijar({ columnas: C27 });
    c.fijar({ filas: null });
    document.removeEventListener('synth:luzDeMatriz', oir);
    assert.equal(avisos, 1);
    c.fijar({ columnas: [14, 21] });
    document.addEventListener('synth:luzDeMatriz', oir);
    c.fijar({ columnas: [14, 21] });
    document.removeEventListener('synth:luzDeMatriz', oir);
    assert.equal(avisos, 1, 'el mismo grupo tampoco');
  });
});

/**
 * Multiplicar solo alcanza hasta el contexto de apilado en el que se está: si la luz queda dentro de
 * uno que no es el del panel, no llega a los pines, y los negros se ven marrones (y cambian de color
 * al mover la vista, que el lienzo sí multiplica). jsdom no pinta, pero sí dice qué regla gana.
 */
describe('la luz multiplica los pines, no los vela', () => {
  const css = readFileSync(new URL('../../src/assets/css/main.css', import.meta.url), 'utf8');
  const trozo = css.slice(css.indexOf('.matriz-cabeceras {'), css.indexOf('.matriz-cabeceras__boton svg {'));
  let hoja;
  beforeEach(() => { hoja = document.createElement('style'); hoja.textContent = trozo; document.head.append(hoja); });
  afterEach(() => hoja.remove());
  const estilo = (el) => dom.window.getComputedStyle(el);
  const nivel = (el) => estilo(el).getPropertyValue('z-index') || 'auto';
  const mezcla = (el) => estilo(el).getPropertyValue('mix-blend-mode') || 'normal';

  for (const fijas of [true, false]) {
    it(`con las cabeceras ${fijas ? 'fijas' : 'sueltas'}`, () => {
      setCabecerasFijas(fijas);
      c.fijar({ columnas: 26, filas: 21 });
      for (const el of [c.lineas.columnas, c.lineas.filas, c.lineas.cruce, c.cruzColumna, c.cruzFila]) {
        assert.equal(mezcla(el), 'multiply', el.className);
        for (let p = el.parentElement; p !== c.panel; p = p.parentElement) {
          assert.ok(nivel(p) === 'auto' || mezcla(p) === 'multiply', `${p.className} aísla ${el.className}`);
        }
      }
    });
  }

  it('y fijas, las franjas y el botón van por encima de los pines y de la luz', () => {
    setCabecerasFijas(true);
    c.fijar({ columnas: 26, filas: 21 });
    const orden = [...c.host.children];
    const PINES = 1; // #panel-5 > :not(…)
    const encima = (a, b) => Number(nivel(a)) > Number(nivel(b)) || (nivel(a) === nivel(b) && orden.indexOf(a) > orden.indexOf(b));
    for (const franja of Object.values(c.franjas).map((f) => f.franja)) {
      assert.ok(Number(nivel(franja)) > PINES, franja.className);
      for (const luz of Object.values(c.lineas)) assert.ok(encima(franja, luz), `${franja.className} sobre ${luz.className}`);
      assert.ok(encima(c.boton, franja), `el botón sobre ${franja.className}`);
    }
    const { esquina, arriba, izquierda } = c.franjas;
    assert.ok(encima(esquina.franja, arriba.franja) && encima(esquina.franja, izquierda.franja), 'la esquina sobre las otras dos');
  });
});
