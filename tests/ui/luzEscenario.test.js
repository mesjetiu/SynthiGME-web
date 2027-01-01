/** La luz de lo que se toca: con el Synthi entero en una pantalla grande, se ve; y sin nada que enseñar, no hay nada en marcha. */
import { describe, it, beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { JSDOM } from 'jsdom';
import '../mocks/localStorage.mock.js';

const dom = new JSDOM('<!DOCTYPE html><body><div class="panel" id="panel-5"></div></body>', { pretendToBeVisual: true });
Object.assign(globalThis, { window: dom.window, document: dom.window.document, CustomEvent: dom.window.CustomEvent });
Object.defineProperty(dom.window, 'innerHeight', { value: 1080, configurable: true });
dom.window.HTMLElement.prototype.animate = function (curva, { duration }) {
  const a = { curva, duration, currentTime: 0, cancel() {} };
  (this.animadas ??= []).push(a);
  return a;
};

const { LuzEscenario, medidasDeLaLuz, yaSeVe, porDondeSigue, TOPE, TOPE_PINES, BULTO, TRAS_BULTO_MS, QUIETA_MS, SUBE_MS, REPASO_MS } = await import('../../src/assets/js/ui/luzEscenario.js');
const { GLOW_PRESETS, alBrillar, flashGlow, flashPinGlow, seMueve, setGlowPreset, getLuz } = await import('../../src/assets/js/ui/glowManager.js');
const leer = (f) => readFileSync(new URL(`../../src/assets/${f}`, import.meta.url), 'utf8');

const ALTO = 1080;
const panel = document.getElementById('panel-5');
/** Una luz con el reloj y los fotogramas a mano. Los mandos miden `mide` px de la ventana. */
function montar({ mide = 8, escala = 0.3 } = {}) {
  const r = { ahora: 0, cola: [] };
  r.luz = new LuzEscenario({
    doc: document,
    proyectar: () => ({ escala, objeto: (z) => [{ x: z.x, y: z.y }, { x: z.x + mide, y: z.y + mide }] }),
    medir: (_, el) => ({ x: Number(el.dataset.x), y: 100, w: 1, h: 1 }),
    pedir: (f) => r.cola.push(f),
    reloj: () => r.ahora
  });
  r.fotograma = () => { for (const f of r.cola.splice(0)) f(); };
  return r;
}
const mando = (x = 50) => {
  const el = document.createElement('div');
  el.dataset.x = x;
  panel.append(el);
  return el;
};
const luces = () => [...document.querySelectorAll('.luz-escenario')];
const sale = (el) => parseFloat(el.style.getPropertyValue('--luz-sale'));

describe('La luz de lo que se toca', () => {
  beforeEach(() => { panel.replaceChildren(); document.querySelector('.luces-escenario')?.remove(); setGlowPreset('standard'); });

  it('de lejos mide una parte de la ventana, no del panel: 40 px o más a 1080, también en la intensidad normal', () => {
    for (const id of ['standard', 'performance', 'audience']) {
      const { lado, dura } = GLOW_PRESETS[id].luz;
      const m = medidasDeLaLuz({ x: 0, y: 0, w: 2, h: 2 }, lado * ALTO);
      assert.ok(m.w + 2 * m.sale >= 40, `${id}: ${m.w + 2 * m.sale}`);
      // Y se ve más de un segundo: entera, y luego apagándose
      assert.ok(QUIETA_MS + dura / 2 >= 1000, id);
    }
    assert.equal(GLOW_PRESETS.off.luz, null);
  });

  it('para el público, más que en ninguna otra', () => {
    for (const id of ['standard', 'performance', 'subtle']) assert.ok(GLOW_PRESETS.audience.luz.lado > GLOW_PRESETS[id].luz.lado, id);
    assert.ok(GLOW_PRESETS.audience.luz.dura >= 1500 && GLOW_PRESETS.audience.luz.dura <= 2000);
  });

  it('el mando se queda en medio, sin tapar: la luz sale de su borde', () => {
    assert.deepEqual(medidasDeLaLuz({ x: 10, y: 20, w: 10, h: 60 }, 50), { x: 10, y: 20, w: 10, h: 60, sale: 20, radio: 5 });
    // Grande, asoma lo justo
    assert.equal(medidasDeLaLuz({ x: 0, y: 0, w: 300, h: 300 }, 50).sale, 8);
  });

  it('de cerca ya se ve el brillo del mando, y no se pone otra encima; para el público, sí', () => {
    assert.equal(yaSeVe({ w: 60, h: 60 }, 1, { propio: 20 }, 48), true);
    assert.equal(yaSeVe({ w: 8, h: 8 }, 0.3, { propio: 20 }, 48), false);
    const r = montar({ mide: 80, escala: 2 });
    r.luz.encender(mando());
    r.fotograma();
    assert.equal(luces().length, 0);
    setGlowPreset('audience');
    r.luz.encender(mando());
    r.fotograma();
    assert.equal(luces().length, 1);
  });

  it('mientras se mueve es la misma luz, y vuelve a estar entera; al acabar no queda nada', () => {
    const r = montar();
    const m = mando();
    r.luz.encender(m);
    r.fotograma();
    const [una] = luces();
    const [a] = una.firstChild.animadas;
    a.currentTime = 1200;
    r.luz.encender(m);
    r.fotograma();
    assert.deepEqual([luces().length, luces()[0] === una], [1, true]);
    assert.ok(a.currentTime > 0 && a.currentTime < SUBE_MS);
    a.onfinish();
    assert.equal(document.querySelector('.luces-escenario'), null);
    assert.equal(r.luz.encendidas, 0);
    // Un solo fotograma más, el que ya estaba pedido fuera del lienzo: y no pide otro
    r.fotograma();
    assert.equal(r.cola.length, 0);
  });

  it('un pin que se pone y uno que se quita son gestos distintos', () => {
    const r = montar();
    const m = mando();
    r.luz.encender(m, 'pone');
    r.fotograma();
    assert.deepEqual([...luces()[0].children].map(i => i.className), ['luz-escenario__foco', 'luz-escenario__onda']);
    r.luz.encender(m, 'quita');
    r.fotograma();
    assert.deepEqual([...luces()[0].children].map(i => i.className), ['luz-escenario__aro']);
    assert.equal(luces().length, 1);
  });

  it('la que vuelve a medio apagar sube desde donde estaba, sin saltar; y con los cambios seguidos no se toca a cada uno', () => {
    assert.equal(porDondeSigue(SUBE_MS + REPASO_MS - 1, 2000), null);
    assert.equal(porDondeSigue(SUBE_MS + QUIETA_MS, 2000), SUBE_MS);
    assert.equal(porDondeSigue(SUBE_MS + QUIETA_MS + 1000, 2000), SUBE_MS / 2);
    assert.equal(porDondeSigue(1e6, 2000), 0);
    assert.ok(REPASO_MS < QUIETA_MS / 2);
  });

  it('con veinte mandos moviéndose a la vez no parpadea: cada uno se enciende una vez, y nadie le quita el sitio', () => {
    const r = montar();
    const mandos = Array.from({ length: 20 }, (_, i) => mando(i));
    const vistas = new Set();
    for (let vuelta = 0; vuelta < 40; vuelta++) {
      // No cambian todos en el mismo fotograma: de tres en tres
      for (let i = 0; i < 20; i += 3) {
        for (const m of mandos.slice(i, i + 3)) r.luz.encender(m);
        r.fotograma();
        r.ahora += 16;
        for (const l of luces()) vistas.add(l);
      }
      assert.equal(luces().length, 20);
    }
    assert.equal(vistas.size, 20);
  });

  it('el que llega con todo ocupado espera: entra cuando una se apaga sola, si se sigue moviendo', () => {
    const r = montar();
    const mandos = Array.from({ length: TOPE }, (_, i) => mando(i));
    for (const m of mandos) { r.luz.encender(m); r.fotograma(); }
    const primeras = luces();
    const tarde = mando(99);
    const moverTarde = () => { r.luz.encender(tarde); r.fotograma(); };
    moverTarde();
    assert.deepEqual(luces(), primeras);
    primeras[0].firstChild.animadas[0].onfinish();
    moverTarde();
    assert.equal(luces().length, TOPE);
    assert.ok(luces().at(-1).style.transform.startsWith('translate(99.0px'));
  });

  it('los pines tienen su sitio aunque los mandos lo llenen; si sobran, el más viejo se va deprisa, sin saltar', () => {
    const r = montar();
    for (let i = 0; i < TOPE; i++) { r.luz.encender(mando(i)); r.fotograma(); }
    for (let i = 0; i < TOPE_PINES + 1; i++) { r.luz.encender(mando(100 + i), 'pone'); r.fotograma(); }
    const pines = [...document.querySelectorAll('.luz-escenario--pone')];
    assert.equal(luces().length, TOPE + TOPE_PINES + 1);
    assert.deepEqual(pines.map(l => l.animadas?.length ?? 0), [1, ...new Array(TOPE_PINES).fill(0)]);
    assert.deepEqual(pines[0].animadas[0].curva.map(c => c.opacity), [1, 0]);
    pines[0].animadas[0].onfinish();
    assert.equal(luces().length, TOPE + TOPE_PINES);
  });

  it('muchos mandos que empiezan juntos y siguen no son un patch: se encienden enseguida', () => {
    const r = montar();
    const mandos = Array.from({ length: BULTO + 4 }, (_, i) => mando(i));
    for (; r.ahora < TRAS_BULTO_MS; r.ahora += 50) { for (const m of mandos) r.luz.encender(m); r.fotograma(); }
    assert.equal(luces().length, 0);
    for (const m of mandos) r.luz.encender(m);
    r.fotograma();
    assert.equal(luces().length, BULTO + 4);
  });

  it('un patch entero no es un espectáculo, ni lo que llega pegado detrás', () => {
    const r = montar();
    for (let i = 0; i <= BULTO; i++) r.luz.encender(mando(i), 'pone');
    r.fotograma();
    assert.equal(luces().length, 0);
    r.ahora = TRAS_BULTO_MS / 2;
    r.luz.encender(mando());
    r.fotograma();
    assert.equal(luces().length, 0);
    r.ahora = TRAS_BULTO_MS + 1;
    r.luz.encender(mando());
    r.fotograma();
    assert.equal(luces().length, 1);
  });

  it('apagado, nada', () => {
    setGlowPreset('off');
    assert.equal(getLuz(), null);
    const r = montar();
    r.luz.encender(mando());
    assert.equal(r.cola.length, 0);
  });

  it('se entera de la mano, de lo que llega de fuera y de los pines, con el rótulo a la vista también', () => {
    const oido = [];
    const dejar = alBrillar((el, que) => oido.push(que));
    const m = mando();
    m.className = 'is-tooltip-active is-tooltip-target';
    flashGlow(m);
    seMueve(m);
    flashPinGlow(m);
    m.classList.add('active');
    flashPinGlow(m);
    dejar();
    flashGlow(m);
    assert.deepEqual(oido, ['mueve', 'mueve', 'quita', 'pone']);
  });

  it('la perilla, el deslizador y el joystick lo cuentan mientras se arrastran', () => {
    for (const f of ['ui/knob.js', 'modules/outputChannel.js', 'panelAssembler.js']) assert.match(leer(`js/${f}`), /\bseMueve\(/, f);
  });

  it('no se lleva el ratón, y lo que se anima no se repinta', () => {
    const css = leer('css/main.css');
    assert.match(css, /\.luces-escenario \{[^}]*pointer-events: none/);
    const r = montar();
    r.luz.encender(mando(), 'pone');
    r.fotograma();
    for (const i of luces()[0].children) for (const paso of i.animadas[0].curva) {
      assert.deepEqual(Object.keys(paso).filter(k => !['opacity', 'transform', 'offset'].includes(k)), []);
    }
  });
});
