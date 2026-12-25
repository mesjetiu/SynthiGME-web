/**
 * Al tacto, en la vista general del modo zoom, manda la vista: un mando solo
 * obedece encendido (utils/mandosAlTacto.js; design/zoom-general/ESTUDIO.md,
 * «Encender antes de mover»). Aquí, con la navegación y los mandos de verdad en
 * JSDOM; con dedos en un navegador, design/zoom-general/probar_mandos.mjs.
 */
import { describe, it, before, beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import { JSDOM } from 'jsdom';

const dom = new JSDOM('<!DOCTYPE html><html><body></body></html>', { url: 'http://localhost/', pretendToBeVisual: true });
global.window = dom.window;
global.document = dom.window.document;
global.localStorage = dom.window.localStorage;
for (const c of ['CustomEvent', 'Event', 'HTMLElement', 'MutationObserver']) global[c] = dom.window[c];
global.getComputedStyle = dom.window.getComputedStyle;
global.requestAnimationFrame = dom.window.requestAnimationFrame;
global.cancelAnimationFrame = dom.window.cancelAnimationFrame;
dom.window.HTMLCanvasElement.prototype.getContext = function (tipo) {
  // Un 2D que traga con todo: sin él, la navegación no llega a colocar la vista
  return tipo === '2d' ? new Proxy({ canvas: this }, { get: (o, k) => (k in o ? o[k] : () => ({})), set: () => true }) : null;
};
// Una pantalla táctil
dom.window.ontouchstart = null;
dom.window.matchMedia = () => ({ matches: true, addEventListener() {}, removeEventListener() {} });
dom.window.HTMLElement.prototype.setPointerCapture = function (id) { capturas.push([this.id || this.className, id]); };
dom.window.HTMLElement.prototype.releasePointerCapture = () => {};
let capturas = [];

const espera = (ms) => new Promise(r => setTimeout(r, ms));
let Knob, OutputChannel, setupJoystickPad, mandos, bloqueo, estado;
let inner, flotante, reloj = 1000;

const W = 800, H = 400;
before(async () => {
  ({ Knob } = await import('../../src/assets/js/ui/knob.js'));
  ({ OutputChannel } = await import('../../src/assets/js/modules/outputChannel.js'));
  ({ setupJoystickPad } = await import('../../src/assets/js/panelAssembler.js'));
  mandos = await import('../../src/assets/js/utils/mandosAlTacto.js');
  bloqueo = await import('../../src/assets/js/navigation/bloqueoVista.js');
  estado = await import('../../src/assets/js/utils/muebleState.js');
  const { initViewportNavigation } = await import('../../src/assets/js/navigation/viewportNavigation.js');
  estado.setModoTrabajo('zoom');
  estado.setVistaGeneral('plana');
  document.body.innerHTML = '<div id="viewportOuter"><div id="viewportInner"></div></div><div id="flotante" class="pip-container"></div>';
  const outer = document.getElementById('viewportOuter');
  inner = document.getElementById('viewportInner');
  flotante = document.getElementById('flotante');
  Object.defineProperty(outer, 'clientWidth', { value: W });
  Object.defineProperty(outer, 'clientHeight', { value: H });
  Object.defineProperty(inner, 'scrollWidth', { value: 3000 });
  Object.defineProperty(inner, 'scrollHeight', { value: 1500 });
  initViewportNavigation({ outer, inner });
  await espera(40);
});

/** Un evento de puntero táctil (o de ratón), con su hora. */
function puntero(tipo, el, x, y, { id = 1, tactil = true, primero = true, dt = 10 } = {}) {
  const ev = new dom.window.Event(tipo, { bubbles: true, cancelable: true });
  reloj += dt;
  Object.defineProperties(ev, {
    timeStamp: { value: reloj }, pointerId: { value: id }, clientX: { value: x }, clientY: { value: y },
    pointerType: { value: tactil ? 'touch' : 'mouse' }, isPrimary: { value: primero }, button: { value: 0 }, buttons: { value: tipo === 'pointerup' ? 0 : 1 }
  });
  el.dispatchEvent(ev);
  return ev;
}
const vista = () => {
  const v = window.__synthViewTransform;
  assert.ok(Number.isFinite(v?.offsetX), 'la vista está colocada');
  return { ...v };
};
async function arrastrar(el, dx, dy, { tactil = true, pasos = 8 } = {}) {
  puntero('pointerdown', el, 300, 200, { tactil });
  for (let i = 1; i <= pasos; i++) puntero('pointermove', el, 300 + dx * i / pasos, 200 + dy * i / pasos, { tactil });
  await espera(30);
  puntero('pointerup', el, 300 + dx, 200 + dy, { tactil });
  await espera(30);
}
async function tocar(el, { ms = 60, tiembla = 0 } = {}) {
  puntero('pointerdown', el, 300, 200);
  if (tiembla) puntero('pointermove', el, 300 + tiembla, 200);
  puntero('pointerup', el, 300 + tiembla, 200, { dt: ms });
  await espera(5);
}

function ponerPerilla(donde = inner) {
  const el = document.createElement('div');
  el.className = 'knob';
  el.innerHTML = '<div class="knob-inner"></div>';
  donde.appendChild(el);
  return { el, mando: new Knob(el, { initial: 0.5 }) };
}
function ponerDeslizador() {
  const canal = new OutputChannel({ outputPans: [], getOutputLevel() {}, getOutputFilter() {}, setOutputLevel() {}, setOutputFilter() {}, setOutputPan() {}, setOutputMute() {} }, 0);
  const el = canal._createSlider();
  inner.appendChild(el);
  canal.slider.getBoundingClientRect = () => ({ left: 290, right: 310, top: 100, bottom: 300, width: 20, height: 200, x: 290, y: 100 });
  Object.defineProperty(canal.slider, 'offsetHeight', { value: 200 });
  return { el: canal.slider, valor: () => Number(canal.slider.value), encendido: () => !!canal._sliderTooltip };
}
function ponerJoystick() {
  const el = document.createElement('div');
  el.className = 'panel7-joystick-pad';
  inner.appendChild(el);
  let [x, y] = [0, 0];
  const modulo = { isStarted: true, start() {}, getX: () => x, getY: () => y, setPosition(a, b) { x = a; y = b; } };
  el.getBoundingClientRect = () => ({ left: 250, right: 350, top: 150, bottom: 250, width: 100, height: 100, x: 250, y: 150 });
  setupJoystickPad(el, modulo, 0, { ensureAudio() {}, _getJoystickPadTooltipContent: () => 'XY' });
  // La palanca, lejos del dedo: encendido se coge desde cualquier punto
  el.querySelector('.joystick-handle').getBoundingClientRect = () => ({ left: 250, top: 150, width: 4, height: 4 });
  return { el, valor: () => y, encendido: () => el.classList.contains('is-tooltip-active') };
}
const MANDOS = {
  perilla: () => { const { el, mando } = ponerPerilla(); return { el, valor: () => mando.value, encendido: () => el.classList.contains('is-tooltip-active') }; },
  deslizador: ponerDeslizador,
  joystick: ponerJoystick
};

describe('Al tacto manda la vista: el mando, encendido', () => {
  beforeEach(async () => {
    document.dispatchEvent(new CustomEvent('synth:dismissTooltips'));
    inner.innerHTML = '';
    flotante.innerHTML = '';
    capturas = [];
    if (!estado.isModoZoom()) estado.setModoTrabajo('zoom');
    bloqueo.bloquearVista({ panLocked: false, zoomLocked: false });
    document.dispatchEvent(new CustomEvent('synth:zoomReset'));
    document.dispatchEvent(new CustomEvent('synth:zoomIn'));
    await espera(40);
  });

  for (const [que, poner] of Object.entries(MANDOS)) {
    it(`${que}: apagado, arrastrar desde él mueve la vista y no su valor; no captura el dedo ni lo enciende`, async () => {
      const m = poner();
      const [v, a] = [m.valor(), vista()];
      await arrastrar(m.el, 60, -40);
      const b = vista();
      assert.equal(m.valor(), v);
      assert.ok(Math.abs(b.offsetX - a.offsetX) > 40, `la vista se ha movido (${b.offsetX - a.offsetX})`);
      assert.ok(!m.encendido());
      assert.deepEqual(capturas.map(c => c[0]), ['viewportOuter'], 'el dedo, para la vista, y solo cuando ya es un arrastre');
    });

    it(`${que}: un toque, aunque tiemble, solo lo enciende`, async () => {
      const m = poner();
      const [v, a] = [m.valor(), vista()];
      await tocar(m.el, { tiembla: 6 });
      assert.ok(m.encendido());
      assert.equal(m.valor(), v);
      assert.deepEqual(vista(), a, 'sin mover la vista');
    });

    it(`${que}: encendido, arrastrar desde él lo mueve, y la vista no`, async () => {
      const m = poner();
      await tocar(m.el);
      const [v, a] = [m.valor(), vista()];
      await arrastrar(m.el, 0, -30);
      assert.notEqual(m.valor(), v);
      assert.deepEqual(vista(), a);
      assert.ok(m.encendido(), 'y sigue encendido');
    });

    it(`${que}: con la vista bloqueada, obedece al primer toque`, async () => {
      const m = poner();
      bloqueo.bloquearVista({ panLocked: true, zoomLocked: true });
      // Sin encender, cada uno se coge como siempre: el deslizador por su asa y el joystick por su palanca
      if (que === 'deslizador') m.el.getBoundingClientRect = () => ({ top: 0, bottom: 200, height: 200, left: 290, width: 20 });
      if (que === 'joystick') m.el.querySelector('.joystick-handle').getBoundingClientRect = () => ({ left: 290, top: 190, width: 20, height: 20 });
      const [v, a] = [m.valor(), vista()];
      if (que === 'deslizador') {
        // El recorrido lo lleva el navegador: aquí, el input que él mandaría
        puntero('pointerdown', m.el, 300, 195);
        m.el.value = '4';
        m.el.dispatchEvent(new Event('input'));
        puntero('pointerup', m.el, 300, 150);
      } else await arrastrar(m.el, 0, -30);
      assert.notEqual(m.valor(), v);
      assert.deepEqual(vista(), a);
    });
  }

  it('encendido uno, tocar otra cosa lo apaga; y mover la vista, también', async () => {
    const [a, b] = [MANDOS.perilla(), MANDOS.perilla()];
    await tocar(a.el);
    await tocar(b.el);
    assert.ok(!a.encendido() && b.encendido(), 'solo hay uno encendido');
    puntero('pointerdown', inner, 10, 10);
    assert.ok(!b.encendido());
    puntero('pointerup', inner, 10, 10);
    await tocar(a.el);
    document.dispatchEvent(new CustomEvent('synth:dismissTooltips'));
    assert.ok(!a.encendido());
  });

  it('dura encendido lo que un pin; fuera de la vista general, lo de siempre', () => {
    const dentro = MANDOS.perilla().el;
    const fuera = ponerPerilla(flotante).el;
    assert.equal(mandos.ENCENDIDO_MS, 5000);
    assert.equal(mandos.esperaDeApagado(dentro, 3000), 5000);
    assert.equal(mandos.esperaDeApagado(fuera, 3000), 3000);
    bloqueo.bloquearVista({ panLocked: true });
    assert.equal(mandos.esperaDeApagado(dentro, 3000), 3000);
  });

  it('una pulsación larga es del menú del panel: no lo enciende', async () => {
    const m = MANDOS.perilla();
    await tocar(m.el, { ms: 700 });
    assert.ok(!m.encendido());
  });

  it('dos dedos no encienden nada, aunque no se muevan', async () => {
    const [a, b] = [MANDOS.perilla(), MANDOS.perilla()];
    puntero('pointerdown', a.el, 300, 200, { id: 1 });
    puntero('pointerdown', b.el, 400, 200, { id: 2, primero: false });
    puntero('pointerup', a.el, 300, 200, { id: 1 });
    puntero('pointerup', b.el, 400, 200, { id: 2, primero: false });
    await espera(5);
    assert.ok(!a.encendido() && !b.encendido());
  });

  it('el ratón y las ventanas flotantes, como siempre: al primer toque', async () => {
    const m = MANDOS.perilla();
    const a = vista();
    await arrastrar(m.el, 0, -30, { tactil: false });
    assert.notEqual(m.valor(), 0.5);
    const { el, mando } = ponerPerilla(flotante);
    await arrastrar(el, 0, -30);
    assert.notEqual(mando.value, 0.5);
    assert.deepEqual(vista(), a);
  });

  it('si un dedo no desplaza la vista (Ajustes), no hay que encender nada', async () => {
    const m = MANDOS.perilla();
    document.dispatchEvent(new CustomEvent('synth:singleFingerPanChange', { detail: { enabled: false } }));
    await arrastrar(m.el, 0, -30);
    document.dispatchEvent(new CustomEvent('synth:singleFingerPanChange', { detail: { enabled: true } }));
    assert.notEqual(m.valor(), 0.5);
  });

  it('un botón: un toque llega; arrastrar mueve la vista y no lo pulsa', async () => {
    const b = document.createElement('button');
    b.className = 'switch';
    let pulsado = 0;
    b.addEventListener('click', () => pulsado++);
    inner.appendChild(b);
    const clic = () => { const ev = new Event('click', { bubbles: true, cancelable: true }); Object.defineProperty(ev, 'timeStamp', { value: reloj + 5 }); b.dispatchEvent(ev); };
    await tocar(b);
    clic();
    assert.equal(pulsado, 1);
    const a = vista();
    await arrastrar(b, 60, 0);
    clic();
    assert.equal(pulsado, 1, 'el clic que pudiera llegar al soltar no cuenta');
    assert.ok(vista().offsetX - a.offsetX > 40);
  });

  it('las notas pegadas en un panel se siguen moviendo ellas', () => {
    const n = document.createElement('div');
    n.className = 'panel-note';
    n.dataset.preventPan = 'true';
    inner.appendChild(n);
    puntero('pointerdown', n, 300, 200);
    assert.ok(!mandos.esDedoDeLaVista(1));
    puntero('pointerup', n, 300, 200);
  });
});

describe('Un panel que aún no oye (acaba de terminar un zoom): el toque es de lo que tiene debajo', () => {
  // El panel está escondido con content-visibility y el suceso se queda en él: la vista híbrida
  // dice qué hay debajo (ponerOido). Antes, ese toque se perdía (estudio.md del mueble)
  let panel, perilla, encendidos;
  beforeEach(async () => {
    document.dispatchEvent(new CustomEvent('synth:dismissTooltips'));
    inner.innerHTML = '<div class="panel" id="panel-3"></div>';
    panel = inner.firstChild;
    perilla = ponerPerilla(panel);
    encendidos = [];
    mandos.avisarAlEncender(el => encendidos.push(el));
    if (!estado.isModoZoom()) estado.setModoTrabajo('zoom');
    bloqueo.bloquearVista({ panLocked: false, zoomLocked: false });
    document.dispatchEvent(new CustomEvent('synth:zoomReset'));
    await espera(40);
  });
  const fin = () => { mandos.ponerOido(null); mandos.avisarAlEncender(null); };

  it('el toque enciende el mando que hay bajo el dedo, y se avisa de cuál es', async () => {
    try {
      mandos.ponerOido(ev => (ev.target === panel ? perilla.el.firstChild : null));
      await tocar(panel);
      assert.ok(perilla.el.classList.contains('is-tooltip-active'));
      assert.deepEqual(encendidos, [perilla.el]);
      assert.equal(mandos.hayMandoEncendido(), true);
    } finally { fin(); }
  });

  it('si al caer el dedo aún no se sabía qué había debajo, se mira otra vez al levantarlo', async () => {
    try {
      let oye = false;
      mandos.ponerOido(ev => (oye && ev.target === panel ? perilla.el : null));
      puntero('pointerdown', panel, 300, 200);
      oye = true;
      puntero('pointerup', panel, 300, 200, { dt: 60 });
      assert.ok(perilla.el.classList.contains('is-tooltip-active'));
      assert.deepEqual(encendidos, [perilla.el]);
    } finally { fin(); }
  });

  it('sin nadie que diga qué hay debajo, el toque en el panel no enciende nada, como siempre', async () => {
    await tocar(panel);
    assert.ok(!perilla.el.classList.contains('is-tooltip-active'));
    assert.equal(mandos.hayMandoEncendido(), false);
    fin();
  });

  it('un dedo es del mando si este está encendido o si no manda la vista; el ratón, siempre', () => {
    const ev = (tipo) => ({ pointerType: tipo });
    assert.equal(mandos.esDelMando(ev('touch'), perilla.el), false);
    assert.equal(mandos.esDelMando(ev('mouse'), perilla.el), true);
    bloqueo.bloquearVista({ panLocked: true, zoomLocked: true });
    assert.equal(mandos.esDelMando(ev('touch'), perilla.el), true);
    bloqueo.bloquearVista({ panLocked: false, zoomLocked: false });
    assert.equal(mandos.elementoDeMando(perilla.el.firstChild), perilla.el);
    assert.equal(mandos.elementoDeMando(panel), null);
    fin();
  });
});

describe('Posar el dedo no repinta la vista', () => {
  // Cambiar el will-change de la capa la vuelve a pintar entera, y el arrastre que empezaba
  // en un mando salía tarde (ESTUDIO.md, «El arrastre que empieza en un mando»)
  it('en la vista híbrida, la capa no cambia de estilo ni al posarlo ni al arrastrar; sin ella, como siempre', async () => {
    const { applyRenderMode } = await import('../../src/assets/js/utils/gpuDetect.js');
    const outer = document.getElementById('viewportOuter');
    inner.innerHTML = '';
    const { el } = ponerPerilla();
    applyRenderMode('performance');
    try {
      const alArrastrar = async () => {
        inner.style.willChange = '';
        puntero('pointerdown', el, 300, 200);
        const posado = inner.style.willChange;
        puntero('pointermove', el, 340, 200);
        const movido = inner.style.willChange;
        puntero('pointerup', el, 340, 200);
        await espera(340);
        return [posado, movido, inner.style.willChange];
      };
      outer.classList.add('con-hibrida');
      assert.deepEqual(await alArrastrar(), ['', '', '']);
      outer.classList.remove('con-hibrida');
      assert.deepEqual(await alArrastrar(), ['transform', 'transform', '']);
    } finally {
      outer.classList.remove('con-hibrida');
      applyRenderMode('quality');
    }
  });
});

describe('El candado de la vista general', () => {
  beforeEach(async () => {
    inner.innerHTML = '';
    if (!estado.isModoZoom()) estado.setModoTrabajo('zoom');
    bloqueo.bloquearVista({ panLocked: false, zoomLocked: false });
    await espera(30);
  });

  it('echado, ni un dedo, ni las flechas, ni el menú mueven la vista', async () => {
    bloqueo.bloquearVista({ panLocked: true, zoomLocked: true });
    const a = vista();
    await arrastrar(inner, 80, 40);
    window.dispatchEvent(new dom.window.KeyboardEvent('keydown', { key: 'ArrowLeft', bubbles: true }));
    for (const ev of ['synth:zoomIn', 'synth:zoomOut', 'synth:zoomReset']) document.dispatchEvent(new CustomEvent(ev));
    await espera(40);
    assert.deepEqual(vista(), a);
  });

  it('echado, dos mandos a la vez, cada uno con su dedo; sin él, dos dedos son un gesto', async () => {
    const [a, b] = [ponerPerilla(), ponerPerilla()];
    const dosDedos = async () => {
      puntero('pointerdown', a.el, 100, 200, { id: 1 });
      puntero('pointerdown', b.el, 400, 200, { id: 2, primero: false });
      const gesto = window.__synthNavGestureActive;
      puntero('pointermove', a.el, 100, 180, { id: 1 });
      puntero('pointermove', b.el, 400, 220, { id: 2, primero: false });
      await espera(30);
      puntero('pointerup', a.el, 100, 180, { id: 1 });
      puntero('pointerup', b.el, 400, 220, { id: 2, primero: false });
      await espera(10);
      return gesto;
    };
    assert.equal(await dosDedos(), true);
    assert.deepEqual([a.mando.value, b.mando.value], [0.5, 0.5]);
    bloqueo.bloquearVista({ panLocked: true, zoomLocked: true });
    assert.equal(await dosDedos(), false);
    assert.ok(a.mando.value > 0.5 && b.mando.value < 0.5);
  });

  it('en el modo Ventanas no hay candado que echar; al volver al modo zoom, suelto', () => {
    bloqueo.bloquearVista({ panLocked: true, zoomLocked: true });
    estado.setModoTrabajo('pip');
    assert.deepEqual(bloqueo.getBloqueoVista(), { sePuede: false, panLocked: false, zoomLocked: false });
    assert.ok(!bloqueo.vistaQuieta());
    assert.ok(window.__synthNavLocks.panLocked && window.__synthNavLocks.zoomLocked, 'bloqueada por el modo, como siempre');
    estado.setModoTrabajo('zoom');
    assert.deepEqual(bloqueo.getBloqueoVista(), { sePuede: true, panLocked: false, zoomLocked: false });
  });

  it('los botones de la barra rápida lo echan y lo quitan; en el modo Ventanas, apagados', async () => {
    const { setupMobileQuickActionsBar } = await import('../../src/assets/js/ui/quickbar.js');
    setupMobileQuickActionsBar();
    const [pan, zoom] = ['hand-stop', 'zoom-cancel'].map(i => document.querySelector(`#mobileQuickbar use[href$="#ti-${i}"]`).closest('button'));
    const ver = () => [pan, zoom].map(b => `${b.disabled ? 'apagado' : 'vale'} ${b.getAttribute('aria-pressed')}`);
    assert.deepEqual(ver(), ['vale false', 'vale false']);
    pan.click();
    assert.deepEqual(bloqueo.getBloqueoVista(), { sePuede: true, panLocked: true, zoomLocked: false });
    zoom.click();
    assert.ok(bloqueo.vistaQuieta());
    assert.deepEqual(ver(), ['vale true', 'vale true']);
    estado.setModoTrabajo('pip');
    assert.deepEqual(ver(), ['apagado false', 'apagado false']);
    pan.click();
    estado.setModoTrabajo('zoom');
    assert.deepEqual(ver(), ['vale false', 'vale false']);
  });

  it('avisa al cambiar, para que los botones de la barra se pongan al día', () => {
    let avisos = 0;
    const f = () => avisos++;
    document.addEventListener('synth:bloqueoVistaChange', f);
    bloqueo.bloquearVista({ panLocked: true });
    document.removeEventListener('synth:bloqueoVistaChange', f);
    assert.equal(avisos, 1);
    assert.deepEqual(bloqueo.getBloqueoVista(), { sePuede: true, panLocked: true, zoomLocked: false });
  });
});

describe('De dos dedos a uno', () => {
  let suelo;
  before(() => { suelo = document.createElement('div'); inner.appendChild(suelo); });
  beforeEach(() => bloqueo.bloquearVista({ panLocked: false, zoomLocked: false }));
  const dos = (tipo, id, x, y, dt = 10) => puntero(tipo, suelo, x, y, { id, primero: id === 11, dt });
  /** Uno, luego otro, y los dos se mueven */
  async function gesto() {
    dos('pointerdown', 11, 300, 200);
    dos('pointermove', 11, 320, 200);
    dos('pointerdown', 12, 500, 200);
    dos('pointermove', 11, 310, 200);
    dos('pointermove', 12, 510, 200);
    await espera(30);
  }

  for (const [seVa, x] of [[11, 510], [12, 310]]) {
    it(`al levantar el ${seVa === 11 ? 'primero' : 'segundo'}, el otro sigue con la vista, sin salto`, async () => {
      await gesto();
      const antes = vista();
      dos('pointerup', seVa, seVa === 11 ? 310 : 510, 200);
      const queda = seVa === 11 ? 12 : 11;
      dos('pointermove', queda, x - 14, 200, 60);
      await espera(30);
      assert.deepEqual(vista(), antes, 'el primer paso solo dice por dónde sigue');
      dos('pointermove', queda, x - 54, 220);
      await espera(30);
      const v = vista();
      assert.equal(v.scale, antes.scale);
      assert.ok(Math.abs(v.offsetX - antes.offsetX + 40) <= 1 && Math.abs(v.offsetY - antes.offsetY - 20) <= 1, `${v.offsetX - antes.offsetX}, ${v.offsetY - antes.offsetY}`);
      dos('pointerup', queda, x - 54, 220);
    });
  }

  it('al soltar un pellizco, lo que tarda en irse el segundo dedo no mueve la vista', async () => {
    await gesto();
    const antes = vista();
    dos('pointerup', 11, 310, 200);
    dos('pointermove', 12, 525, 206, 15);
    dos('pointermove', 12, 518, 203, 60);
    dos('pointerup', 12, 518, 203);
    await espera(30);
    assert.deepEqual([vista().offsetX, vista().offsetY], [antes.offsetX, antes.offsetY]);
  });

  it('con el desplazamiento bloqueado, no', async () => {
    await gesto();
    bloqueo.bloquearVista({ panLocked: true });
    const antes = vista();
    dos('pointerup', 11, 310, 200);
    dos('pointermove', 12, 450, 200, 60);
    dos('pointermove', 12, 400, 200);
    await espera(30);
    assert.equal(vista().offsetX, antes.offsetX);
    dos('pointerup', 12, 400, 200);
  });
});
