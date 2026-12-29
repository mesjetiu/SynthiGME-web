/**
 * El teclado va y viene entre su ventana (ui/keyboardWindow.js) y su sitio en el mueble
 * (ui/tecladoEnMueble.js): es un solo dibujo, y nunca falta ni está dos veces. Y en el mueble, quién
 * se queda con cada toque. El navegador de verdad: design/mueble/probar_teclado.mjs.
 */

import { after, afterEach, before, beforeEach, describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { JSDOM } from 'jsdom';

const SVG = `<svg xmlns="http://www.w3.org/2000/svg"><g id="front-panel"><rect/></g>
  <g id="keyboard-upper"><path id="upper-C4" class="white-key"/><path id="upper-D4" class="white-key"/></g><g id="keyboard-lower"><path id="lower-Fs3" class="black-key"/></g></svg>`;
let dom, ventana, mueble, estado, teclado, idas, pulsos;
let ancho = 600;
const antes = {};
const poner = (k, v) => { antes[k] = Object.getOwnPropertyDescriptor(globalThis, k); Object.defineProperty(globalThis, k, { value: v, configurable: true, writable: true }); };
const $ = (q) => document.querySelector(q);
const dormir = (ms) => new Promise(r => setTimeout(r, ms));

/** Un toque entero sobre el elemento. `t`, cuándo (el timeStamp del navegador). */
function tocar(el, t, y = 50) {
  for (const tipo of ['pointerdown', 'pointerup']) {
    const e = new dom.window.MouseEvent(tipo, { bubbles: true, clientX: 50, clientY: y, button: 0 });
    Object.defineProperty(e, 'pointerId', { value: 1 });
    Object.defineProperty(e, 'timeStamp', { value: t });
    el.dispatchEvent(e);
  }
}

before(async () => {
  dom = new JSDOM('<body><div id="viewportInner"></div></body>', { url: 'http://localhost/', pretendToBeVisual: true });
  const w = dom.window;
  for (const k of ['window', 'document', 'localStorage', 'CustomEvent', 'MutationObserver', 'Element', 'HTMLElement', 'Event']) poner(k, k === 'window' ? w : w[k]);
  poner('ResizeObserver', class { observe() {} disconnect() {} });
  poner('fetch', async () => ({ text: async () => SVG }));
  poner('requestAnimationFrame', (f) => setTimeout(f, 5));
  poner('cancelAnimationFrame', clearTimeout);
  Object.assign(w.Element.prototype, { setPointerCapture() {}, releasePointerCapture() {} });
  w.__synthNavLocks = { panLocked: false, zoomLocked: false };
  w.__synthAnimateToPanel = (a) => idas.push(a);
  w.Element.prototype.getBoundingClientRect = function () { return { x: 0, y: 0, left: 0, top: 0, right: ancho, bottom: 100, width: ancho, height: 100 }; };
  ventana = await import('../../src/assets/js/ui/keyboardWindow.js');
  mueble = await import('../../src/assets/js/ui/tecladoEnMueble.js');
  estado = await import('../../src/assets/js/utils/muebleState.js');
  teclado = mueble.crearTecladoEnMueble({ url: '', hibrida: () => true, alPulsar: () => { pulsos++; } });
  $('#viewportInner').append(teclado.caja);
  ventana.initKeyboardWindow();
  await dormir(5);
});
after(() => { for (const [k, d] of Object.entries(antes)) if (d) Object.defineProperty(globalThis, k, d); else delete globalThis[k]; });

beforeEach(async () => {
  ventana.closeKeyboard();
  estado.setModoTrabajo('zoom');
  estado.setVistaGeneral('mueble');
  estado.setAplanado(1);
  ancho = 600;
  // La pausa de después de acercarlo o sacarlo
  await dormir(710);
  idas = [];
  pulsos = 0;
});

describe('El teclado, uno solo', () => {
  it('cerrada la ventana, está en el mueble; abierta, en ella', () => {
    const donde = () => [...document.querySelectorAll('#upper-C4')].map(k => (k.closest('#keyboardWindow') ? 'ventana' : 'mueble'));
    assert.deepEqual(donde(), ['mueble']);
    ventana.openKeyboard();
    assert.deepEqual(donde(), ['ventana']);
    assert.equal(teclado.estado().fuera, true);
    ventana.closeKeyboard();
    assert.deepEqual(donde(), ['mueble']);
    assert.equal(teclado.estado().fuera, false);
  });

  it('las teclas que bajan, suyas, del MIDI o de otro aparato, se dicen al lienzo', async () => {
    document.dispatchEvent(new CustomEvent('synth:keyboardMIDI', { detail: { keyboardId: 'keyboard-upper', type: 'noteon', note: 60, velocity: 90 } }));
    await dormir(5);
    assert.deepEqual(teclado.estado().pulsadas, ['upper-C4']);
    $('#lower-Fs3').classList.add('key-pressed-ajena');
    await dormir(5);
    assert.deepEqual(teclado.estado().pulsadas, ['upper-C4', 'lower-Fs3']);
    assert.equal(pulsos, 2);
    document.dispatchEvent(new CustomEvent('synth:keyboardMIDI', { detail: { keyboardId: 'keyboard-upper', type: 'noteoff', note: 60 } }));
    $('#lower-Fs3').classList.remove('key-pressed-ajena');
    await dormir(40); // lo menos que se ve bajada
    assert.deepEqual(teclado.estado().pulsadas, []);
  });
});

describe('El teclado en el mueble: de quién es el toque', () => {
  it('plano y de un tamaño que se pueda tocar, la tecla es suya; si no, no', () => {
    const tecla = $('#upper-C4');
    assert.equal(mueble.esDeTeclaViva(tecla), true);
    assert.equal(mueble.esDeTeclaViva($('#front-panel rect')), false, 'por la madera y el cuero se mueve la vista');
    ancho = mueble.VIVO_MIN_PX - 1;
    assert.equal(mueble.esDeTeclaViva(tecla), false, 'pequeño');
    ancho = 600;
    estado.setAplanado(0);
    assert.equal(mueble.esDeTeclaViva(tecla), false, 'en perspectiva');
    estado.setAplanado(1);
    ventana.openKeyboard();
    assert.equal(mueble.esDeTeclaViva(tecla), false, 'en su ventana');
  });

  it('de lejos, un toque lo acerca, y el segundo de un doble toque no hace nada', () => {
    estado.setAplanado(0);
    tocar(teclado.caja, 1000);
    tocar(teclado.caja, 1150);
    assert.deepEqual(idas, [mueble.ID_TECLADO]);
  });

  it('de cerca, una tecla no mueve la vista; el doble toque en el cuero la aleja', () => {
    tocar($('#upper-C4'), 1000);
    tocar($('#upper-C4'), 1100);
    tocar($('#front-panel rect'), 2000);
    assert.deepEqual(idas, []);
    tocar($('#front-panel rect'), 2150);
    assert.deepEqual(idas, [null]);
  });

  it('con la vista quieta por el candado, ni se acerca ni se aleja', () => {
    estado.setAplanado(0);
    window.__synthNavLocks.panLocked = true;
    tocar(teclado.caja, 1000);
    window.__synthNavLocks.panLocked = false;
    assert.deepEqual(idas, []);
  });

  it('un botón que se suelta fuera (encima del menú) no deja el siguiente toque sin efecto', () => {
    const e = new dom.window.MouseEvent('pointerdown', { bubbles: true, button: 2 });
    Object.defineProperty(e, 'pointerId', { value: 9 });
    teclado.caja.dispatchEvent(e);
    const f = new dom.window.MouseEvent('pointerup', { bubbles: true, button: 2 });
    Object.defineProperty(f, 'pointerId', { value: 9 });
    document.body.dispatchEvent(f);
    estado.setAplanado(0);
    tocar(teclado.caja, 1000);
    assert.deepEqual(idas, [mueble.ID_TECLADO]);
  });

  it('en el modo Ventanas, un toque lo saca, y otro en su sitio lo devuelve', async () => {
    estado.setModoTrabajo('pip');
    tocar(teclado.caja, 1000);
    assert.equal(ventana.isKeyboardOpen(), true);
    await dormir(710);
    tocar(teclado.caja, 3000);
    assert.equal(ventana.isKeyboardOpen(), false);
    assert.deepEqual(idas, []);
  });
});

describe('El menú: en la madera, nunca en las teclas (Carlos, 27-dic-2026)', () => {
  const FUERA = 150;     // las teclas de esta prueba llegan hasta 100
  const manda = (el, tipo, { y = FUERA, pointerType = 'touch', pointerId = 1, isPrimary = true, x = 50 } = {}) => {
    const e = new dom.window.MouseEvent(tipo, { bubbles: true, cancelable: true, clientX: x, clientY: y, button: 0 });
    for (const [k, v] of Object.entries({ pointerType, pointerId, isPrimary })) Object.defineProperty(e, k, { value: v });
    el.dispatchEvent(e);
    return e;
  };
  const menu = () => $('.keyboard-context-menu');
  const sitios = [['en su ventana', () => ventana.openKeyboard()], ['en el mueble', () => {}]];
  beforeEach(() => menu()?.remove());
  after(() => menu()?.remove());

  for (const [donde, poner] of sitios) {
    it(`${donde}, el dedo quieto en una tecla mantiene la nota y no abre nada; ni el botón derecho`, async () => {
      poner();
      const notas = [];
      const oir = (e) => notas.push(e.detail.type);
      document.addEventListener('synth:keyboardMIDI', oir);
      manda($('#upper-C4'), 'pointerdown', { y: 50 });
      // El que manda Android, y el de un navegador que no dice de quién es
      for (const pointerType of ['touch', undefined, 'mouse']) {
        assert.equal(manda($('#upper-C4'), 'contextmenu', { y: 50, pointerType }).defaultPrevented, true, 'ni el del navegador');
        assert.equal(menu(), null);
      }
      // La rendija entre dos teclas también suena: cuenta el sitio, no lo que haya dibujado
      manda($('#front-panel rect'), 'contextmenu', { y: 50 });
      await dormir(700);
      assert.equal(menu(), null);
      assert.deepEqual(notas, ['noteon']);
      manda($('#upper-C4'), 'pointerup', { y: 50 });
      assert.deepEqual(notas, ['noteon', 'noteoff']);
      document.removeEventListener('synth:keyboardMIDI', oir);
    });

    it(`${donde}, en la madera sale: con el dedo, lo mande el navegador o no, y con el botón derecho`, async () => {
      poner();
      const madera = $('#front-panel rect');
      manda(madera, 'contextmenu', { pointerType: 'mouse' });
      assert.ok(menu());
      menu().remove();
      manda(madera, 'pointerdown');
      await dormir(700);
      const uno = menu();
      assert.ok(uno, 'sin contextmenu, como en un iPhone');
      manda(madera, 'contextmenu');
      assert.equal(menu(), uno, 'el del navegador, detrás, no abre otro');
      manda(madera, 'pointerup');
      assert.equal(menu(), uno);
    });

    it(`${donde}, un dedo que se mueve, o que acompaña a otro, no pide el menú`, async () => {
      poner();
      const madera = $('#front-panel rect');
      manda(madera, 'pointerdown');
      manda(madera, 'pointermove', { x: 70 });
      await dormir(700);
      assert.equal(menu(), null);
      manda(madera, 'pointerup');
      manda(madera, 'pointerdown', { pointerId: 2, isPrimary: false });
      await dormir(700);
      assert.equal(menu(), null);
      manda(madera, 'pointerup', { pointerId: 2 });
    });
  }
});

describe('La fuerza de un dedo', () => {
  it('sale de la altura a la que toca la tecla: arriba flojo, en el borde fuerte', () => {
    const fuerzas = [];
    const oir = ({ detail: { type, velocity } }) => { if (type === 'noteon') fuerzas.push(velocity); };
    document.addEventListener('synth:keyboardMIDI', oir);
    for (const y of [0, 50, 100]) tocar($('#upper-C4'), 1000 * (y + 1), y);
    document.removeEventListener('synth:keyboardMIDI', oir);
    assert.deepEqual(fuerzas, [1, 64, 127]);
  });
});

describe('El teclado en Legato', () => {
  it('la tecla nueva baja antes de que suba la vieja; la misma se suelta y se repite; y cada teclado, lo suyo', () => {
    const dicho = [];
    const oir = ({ detail: { type, note, mano } }) => { if (mano === 'retenida') dicho.push(`${type} ${note}`); };
    document.addEventListener('synth:keyboardMIDI', oir);
    ventana.ponerModoDeToque('legato');
    // Las teclas de mentira miden lo mismo: se aparta a las que no se tocan
    const rect = dom.window.Element.prototype.getBoundingClientRect;
    const teclas = ['upper-C4', 'upper-D4', 'lower-Fs3'].map(id => $(`#${id}`));
    let reloj = 0;
    for (const id of ['upper-C4', 'upper-D4', 'upper-D4', 'lower-Fs3', 'upper-C4']) {
      for (const k of teclas) k.getBoundingClientRect = () => ({ ...rect.call(null), ...(k.id === id ? {} : { top: 900, bottom: 901 }) });
      tocar($(`#${id}`), reloj += 1000);
    }
    ventana.ponerModoDeToque('normal');
    document.removeEventListener('synth:keyboardMIDI', oir);
    for (const k of teclas) delete k.getBoundingClientRect;
    assert.deepEqual(dicho, [
      'noteon 60', 'noteon 62', 'noteoff 60', 'noteoff 62', 'noteon 62',
      // Una abajo: la de arriba se queda
      'noteon 54', 'noteon 60', 'noteoff 62', 'noteoff 54', 'noteoff 60'
    ]);
  });
});

describe('La rendija entre dos teclas blancas', () => {
  it('toca la de la izquierda: ningún clic se pierde', () => {
    const notas = [];
    const oir = ({ detail: { type, note } }) => { if (type === 'noteon') notas.push(note); };
    document.addEventListener('synth:keyboardMIDI', oir);
    const poner = (id, left, right, top = 0) => { $(`#${id}`).getBoundingClientRect = () => ({ left, right, top, bottom: top + 100, width: right - left, height: 100 }); };
    poner('upper-C4', 27, 49.5);
    poner('upper-D4', 50.5, 73);
    poner('lower-Fs3', 27, 73, 900);
    tocar($('#front-panel rect'), 9000, 50);
    document.removeEventListener('synth:keyboardMIDI', oir);
    for (const id of ['upper-C4', 'upper-D4', 'lower-Fs3']) delete $(`#${id}`).getBoundingClientRect;
    assert.deepEqual(notas, [60]);
  });
});

describe('Dónde está cada tecla al pulsarla (W2b2a4, 29-dic-2026)', () => {
  // Tres teclas de verdad, con un sitio que se puede mover, ampliar y girar; y por cuáles se pregunta
  const PLANO = { 'upper-C4': [0, 0, 20, 100], 'upper-D4': [21, 0, 41, 100], 'lower-Fs3': [10, 200, 20, 260] };
  const IDS = Object.keys(PLANO);
  let vista, sueltas, preguntas, notas;
  const punto = (x, y) => vista(x, y);
  function caja(id) {
    const [l, t, r, b] = sueltas[id] ?? PLANO[id];
    const p = [[l, t], [r, t], [l, b], [r, b]].map(([x, y]) => punto(x, y));
    const xs = p.map(q => q[0]), ys = p.map(q => q[1]);
    const c = { left: Math.min(...xs), right: Math.max(...xs), top: Math.min(...ys), bottom: Math.max(...ys) };
    return { ...c, width: c.right - c.left, height: c.bottom - c.top };
  }
  const oir = ({ detail: { type, note, velocity } }) => notas.push([type, note, velocity]);
  const manda = (tipo, [x, y], pointerId = 1) => {
    const e = new dom.window.MouseEvent(tipo, { bubbles: true, cancelable: true, clientX: x, clientY: y, button: 0 });
    Object.defineProperty(e, 'pointerId', { value: pointerId });
    $('#upper-C4').dispatchEvent(e);
  };
  /** Pulsa y suelta en ese sitio del dibujo, y dice qué nota ha sonado y qué teclas se han medido */
  function toca(x, y) {
    notas = [];
    preguntas = [];
    manda('pointerdown', punto(x, y));
    const medidas = new Set(preguntas);
    manda('pointerup', punto(x, y));
    return { nota: notas.find(n => n[0] === 'noteon')?.[1], fuerza: notas.find(n => n[0] === 'noteon')?.[2], medidas };
  }

  beforeEach(() => {
    vista = (x, y) => [x, y];
    sueltas = {};
    notas = [];
    for (const id of IDS) $(`#${id}`).getBoundingClientRect = () => { preguntas.push(id); return caja(id); };
    ventana.openKeyboard();
    document.addEventListener('synth:keyboardMIDI', oir);
    toca(5, 50);
  });
  afterEach(() => {
    ventana.ponerModoDeToque('normal');
    document.removeEventListener('synth:keyboardMIDI', oir);
    for (const id of IDS) delete $(`#${id}`).getBoundingClientRect;
  });

  it('si nada se ha movido, no se miden todas: solo las dos blancas de las puntas y la que se toca', () => {
    for (const [x, y, nota, medidas] of [[5, 50, 60, 2], [30, 50, 62, 2], [15, 230, 54, 3]]) {
      const r = toca(x, y);
      assert.equal(r.nota, nota);
      assert.equal(r.medidas.size, medidas);
    }
  });

  const MOVIDAS = {
    'movida': (x, y) => [x + 300, y - 40],
    'ampliada': (x, y) => [x * 2.5, y * 2.5],
    'ampliada desde una punta que no se mueve': (x, y) => [x * 1.1, y * 1.1],
    'encogida': (x, y) => [x * 0.4 + 7, y * 0.4 + 9],
    'estirada solo a lo ancho': (x, y) => [x * 2, y],
    'puesta de lado': (x, y) => [300 - y, x],
    'boca abajo': (x, y) => [500 - x, 500 - y]
  };
  it('movido, ampliado, encogido o girado, la primera pulsación ya acierta; y de vuelta en su sitio, también', () => {
    const TOQUES = [[5, 50, 60], [30, 50, 62], [15, 230, 54]];
    // La primera pulsación después de cada cambio, en cada una de las tres
    for (const [como, f] of Object.entries(MOVIDAS)) {
      for (const [x, y, nota] of TOQUES) {
        vista = f;
        assert.equal(toca(x, y).nota, nota, como);
        vista = (x, y) => [x, y];
        assert.equal(toca(x, y).nota, nota, `de vuelta de «${como}»`);
      }
    }
  });

  it('la fuerza sale de la tecla donde está ahora', () => {
    vista = (x, y) => [x, y * 3 + 100];
    assert.deepEqual([0, 50, 100].map(y => toca(5, y).fuerza), [1, 64, 127]);
  });

  it('si es una tecla suelta la que se ha movido, no suena donde ya no está, y sí donde está', () => {
    // La negra, que no es de las puntas
    sueltas['lower-Fs3'] = [500, 200, 510, 260];
    assert.equal(toca(15, 230).nota, undefined);
    assert.equal(toca(505, 230).nota, 54);
    sueltas = {};
    assert.equal(toca(15, 230).nota, 54);
  });

  it('con teclas retenidas (Latch y Legato), aunque se dibujen algo hundidas', () => {
    ventana.ponerModoDeToque('latch');
    toca(5, 50);
    sueltas['upper-C4'] = [0, 1, 20, 101];
    assert.equal(toca(30, 50).nota, 62);
    toca(5, 50);
    assert.deepEqual(notas.filter(n => n[0] === 'noteoff').map(n => n[1]), [60], 'la de Latch, otra vez, se suelta');
    toca(30, 50);
    ventana.ponerModoDeToque('legato');
    assert.equal(toca(5, 50).nota, 60);
    assert.equal(toca(30, 50).nota, 62);
    assert.ok(notas.some(n => n[0] === 'noteoff' && n[1] === 60));
  });

  it('el glissando va por donde está el teclado ahora', () => {
    vista = (x, y) => [x + 100, y + 100];
    notas = [];
    manda('pointerdown', punto(5, 50));
    manda('pointermove', punto(35, 50));
    manda('pointerup', punto(35, 50));
    assert.deepEqual(notas.filter(n => n[0] === 'noteon').map(n => n[1]), [60, 62]);
  });

  it('el menú mira lo mismo: con el teclado movido, no sale en una tecla y sí fuera', async () => {
    vista = (x, y) => [x + 100, y + 100];
    $('.keyboard-context-menu')?.remove();
    const madera = $('#front-panel rect');
    const pide = ([x, y]) => madera.dispatchEvent(new dom.window.MouseEvent('contextmenu', { bubbles: true, cancelable: true, clientX: x, clientY: y }));
    pide(punto(5, 50));
    assert.equal($('.keyboard-context-menu'), null);
    pide([5, 50]);
    assert.ok($('.keyboard-context-menu'));
    // Lo que deja para luego: el menú y levantar las teclas
    await dormir(40);
    $('.keyboard-context-menu').remove();
  });
});
