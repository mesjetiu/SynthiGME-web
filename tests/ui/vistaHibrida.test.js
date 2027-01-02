/**
 * La vista general híbrida del modo zoom (ui/vistaHibrida.js; design/zoom-general/
 * ESTUDIO.md, «Estudio de la híbrida»): un lienzo WebGL con el mueble como texturas
 * mientras la vista se mueve, y lo vivo encima solo al parar, de cerca y lo que se ve.
 *
 * Aquí se fija la regla, con un pintor y un fotógrafo de mentira (JSDOM no tiene
 * WebGL): durante el movimiento, ni instantáneas ni texturas ni pasar de imagen a
 * vivo; y nunca un estado viejo. Con navegador, lo mismo en el móvil emulado:
 * design/zoom-general/probar_hibrida.mjs.
 */

import { describe, it, before, beforeEach, afterEach } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { JSDOM } from 'jsdom';
import { IDS_DE_PANEL } from '../../src/assets/js/utils/paneles.js';

const RAIZ = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const leer = (r) => readFileSync(path.join(RAIZ, r), 'utf8');

const dom = new JSDOM('<!DOCTYPE html><html><body></body></html>', { url: 'http://localhost/' });
global.window = dom.window;
global.document = dom.window.document;
global.localStorage = dom.window.localStorage;
global.CustomEvent = dom.window.CustomEvent;
global.MutationObserver = dom.window.MutationObserver;
global.HTMLElement = dom.window.HTMLElement;
global.getComputedStyle = dom.window.getComputedStyle;
dom.window.HTMLCanvasElement.prototype.getContext = () => ({ drawImage() {} });

const espera = (ms) => new Promise(r => setTimeout(r, ms));
async function hasta(cond, que, ms = 5000) {
  const fin = performance.now() + ms;
  while (!cond()) {
    if (performance.now() > fin) assert.fail(`no llegó: ${que}`);
    await espera(10);
  }
}

let mod, estadoMueble, panelesALaVista;
before(async () => {
  mod = await import('../../src/assets/js/ui/vistaHibrida.js');
  estadoMueble = await import('../../src/assets/js/utils/muebleState.js');
  ({ panelesALaVista } = await import('../../src/assets/js/utils/escenaMueble.js'));
});

const IDS = IDS_DE_PANEL;
const W = 764;
const H = 268;
/** Lo que mide la textura de cada pieza del mueble al subirla. */
const tamanos = new Map();
/** Por panel, lo que salió en su última foto entera. */
const fotografiado = new Map();
let outer, inner, gordo, pintados, pintor, avisos, hibrida, marcas = 0;

/** Un pintor que apunta lo que se le pide, y con el que se puede perder el contexto. */
function pintorFalso(lienzo, { alPerder, alRecuperar }) {
  const texturas = new Map();
  const mio = gordo;
  pintor = {
    perdido: false, maxTextura: 4096, info: () => 'falso', texturas,
    tiene: (id) => texturas.has(id),
    mosaicos: new Set(),
    subir(id, fuente, { mosaico } = {}) { if (mosaico) this.mosaicos.add(id); mio.push(`textura ${id}`); texturas.set(id, fuente.n ?? 0); if (fuente.width) tamanos.set(id, [fuente.width, fuente.height]); return true; },
    subirTrozo(id, fuente, x, y) { mio.push(`poner ${id} ${Math.round(x)},${Math.round(y)}`); return true; },
    ponerMandos(valores) { mio.push('mandos'); this.mandos = valores; },
    borrar: (id) => texturas.delete(id),
    /** La tarjeta, ocupada hasta que la prueba diga */
    ocupada: false,
    marcar() { marcas++; return () => !pintor.ocupada; },
    pintar(escena, vista) { pintados.push({ ids: escena.piezas.map(p => p.id), piezas: escena.piezas, origen: escena.origen, vista }); },
    destruir() {},
    perder() { this.perdido = true; texturas.clear(); alPerder(); },
    recuperar() { this.perdido = false; alRecuperar(); }
  };
  return pintor;
}

const IMAGENES_SALA = { 'sala-pared': 'f', 'sala-luz': 'g', 'sala-moqueta': 'h', 'sala-suelo': 'i', 'sala-sombra': 'j', 'sala-genelec': 'k', 'sala-rotulo-izq': 'l', 'sala-rotulo-der': 'm' };

/** Una luz de las envolventes en un panel que se ve a la mitad. */
function ponerLuz(p) {
  const medir = (el, x, y, ancho) => { el.getBoundingClientRect = () => ({ left: x, top: y, right: x + ancho, bottom: y + ancho, width: ancho, height: ancho }); };
  Object.defineProperty(p, 'offsetWidth', { value: 760, configurable: true });
  medir(p, 0, 0, 380);
  p.insertAdjacentHTML('beforeend', '<div class="envelope-shaper__led"></div><canvas class="gould-screen"></canvas>');
  medir(p.querySelector('.envelope-shaper__led'), 100, 50, 6);
  medir(p.querySelector('.gould-screen'), 200, 200, 100);
}

/** A qué resolución se ha hecho cada foto. */
let escalas = [];
function montar({ lento = 0, sinSala = false, porPasos = false, leveMs, trozo = null, lamina = null, cargando = false, conMandos = null } = {}) {
  window.synthEscenaLista = cargando ? undefined : 'lista';
  document.body.innerHTML = '<div id="viewportOuter"><div id="viewportInner"></div></div>';
  outer = document.getElementById('viewportOuter');
  inner = document.getElementById('viewportInner');
  for (const id of IDS) {
    const p = document.createElement('div');
    p.className = 'panel';
    p.id = id;
    // El voltímetro de mentira no es un SVG: donde hay lámina, no está
    p.innerHTML = `<div class="mando" data-valor="0"></div>${lamina ? '' : '<i class="voltmeter__needle"></i>'}`;
    if (lamina && id === 'panel-1') ponerLuz(p);
    conMandos?.(p);
    inner.appendChild(p);
  }
  // Lo que dejó a medias la vista de otra prueba no se apunta en esta
  const mio = gordo = [];
  escalas = [];
  pintados = [];
  avisos = { parar: 0, cambiar: 0 };
  let n = 0;
  hibrida = mod.iniciarVistaHibrida({
    outer, inner,
    fondos: { armario: 'a', 'armario-plano': 'b', 'regleta-sombra': 'sombra-regleta', pupitre: 'c', reposabrazos: 'd', pie: 'e', teclado: 't', ...IMAGENES_SALA },
    alParar: () => avisos.parar++,
    alPintar: (g) => { avisos.pintado = g; },
    alCambiar: () => { avisos.cambiar++; hibrida.actualizar(); },
    crearPintor: pintorFalso, leveMs,
    cargarFondo: async (url) => {
      if (sinSala && Object.values(IMAGENES_SALA).includes(url)) throw new Error('no está');
      return {};
    },
    fotografo: {
      async fotografiar(panel, escala, { esperar, limpiar }) {
        mio.push(`foto ${panel.id}`);
        escalas.push([panel.id, escala]);
        const clon = panel.cloneNode(true);
        limpiar(clon);
        fotografiado.set(panel.id, clon);
        if (lento) {
          await espera(lento);
          if (porPasos) { await esperar(); mio.push(`paso ${panel.id}`); await espera(lento); }
        }
        return { n: ++n, width: 10, height: 10 };
      },
      ...(lamina && { fotografiarLamina: lamina }),
      ...(trozo && { async fotografiarTrozo(panel, escala, r, { esperar }) {
        mio.push(`trozo ${panel.id} ${[r.x, r.y, r.ancho, r.alto].map(Math.round).join()}`);
        await trozo(esperar);
        return { lienzo: { width: 10, height: 10 }, x: r.x * escala, y: r.y * escala, pasos: [1] };
      } })
    }
  });
  hibrida.actualizar();
}

const con = (clase) => IDS.filter(id => document.getElementById(id).classList.contains(clase));
/** Los que se ven en HTML. */
const vivos = () => IDS.filter(id => !con('en-lienzo').includes(id) && !con('en-pausa').includes(id));
const piezasEnHtml = () => !inner.classList.contains('solo-lienzo');
const quieta = () => hasta(() => {
  const e = hibrida.estado();
  return !e.moviendo && !e.enseñando && e.fondosListos && e.alDia === IDS.length;
}, 'parada y con todo al día');

const lejos = { s: 0.1, x: 0, y: 0, w: W, h: H };
/** Encima de un panel, del ancho de la ventana. */
function cercaDe(id, ancho = 700) {
  const c = estadoMueble.geometriaVista({ aplanado: 1 }).g.huecos[id];
  const s = ancho / c.ancho;
  return { s, w: W, h: H, x: W / 2 - (c.x + c.ancho / 2) * s, y: H / 2 - (c.y + c.alto / 2) * s };
}
const puntero = (tipo, pointerId = 1) => {
  const ev = new dom.window.Event(tipo, { bubbles: true });
  ev.pointerId = pointerId;
  outer.dispatchEvent(ev);
};
/** Un movimiento de `pasos` fotogramas hasta esa vista. */
async function mover(hastaVista, pasos = 5) {
  for (let i = pasos; i >= 0; i--) {
    hibrida.pintada({ ...hastaVista, x: hastaVista.x + i });
    await espera(5);
  }
}

describe('Vista híbrida', () => {
  beforeEach(async () => {
    estadoMueble.setModoTrabajo('zoom');
    estadoMueble.setVistaGeneral('mueble');
    estadoMueble.setAplanado(0);
    montar();
    hibrida.pintada(lejos);
    await quieta();
  });
  afterEach(() => hibrida?.destruir());

  it('lejos: solo el lienzo, con las texturas de los once paneles, los fondos y la sala', () => {
    assert.deepEqual(vivos(), []);
    assert.equal(piezasEnHtml(), false);
    assert.ok(outer.classList.contains('con-hibrida'));
    assert.equal(outer.firstChild.id, 'vistaHibrida');
    assert.equal(pintor.texturas.size, 27);
    const ultima = pintados.at(-1).ids;
    for (const id of IDS) assert.ok(ultima.includes(id), id);
    assert.ok(mod.hibridaActiva());
  });

  it('la sala, lo primero que se sube y lo primero que se pinta; sus mosaicos se repiten', () => {
    const sala = Object.keys(IMAGENES_SALA);
    assert.deepEqual(gordo.filter(q => q.startsWith('textura') && !/panel/.test(q)).slice(0, 8).map(q => q.slice(8)).sort(), [...sala].sort());
    const { ids } = pintados.at(-1);
    assert.deepEqual([...new Set(ids.slice(0, ids.indexOf('pie')))].sort(), [...sala].sort());
    assert.deepEqual([...pintor.mosaicos].sort(), ['sala-moqueta', 'sala-pared']);
  });

  it('sin las imágenes de la sala, lo demás sale igual', async () => {
    hibrida.destruir();
    montar({ sinSala: true });
    hibrida.pintada(lejos);
    await quieta();
    assert.equal(pintor.texturas.size, 19);
    assert.equal(piezasEnHtml(), false);
  });

  describe('lo que lleva cargado, para la pantalla de carga', () => {
    const entera = () => hasta(() => hibrida.carga().entera, 'entera');

    it('entera: los once paneles, los fondos, la sala y los mandos en relieve, y nada por colocar', async () => {
      hibrida.destruir();
      montar({ lento: 30 });
      hibrida.pintada(lejos);
      let antes = -1;
      await hasta(() => {
        const { hechas, total, entera: ya } = hibrida.carga();
        assert.ok(hechas >= antes && hechas <= total);
        antes = hechas;
        if (ya) {
          assert.equal(hechas, total);
          assert.equal(pintor.texturas.size, 27);
          assert.ok(pintor.mandos !== undefined);
          assert.deepEqual(vivos(), []);
          assert.equal(piezasEnHtml(), false);
        }
        return ya;
      }, 'entera');
    });

    it('con la vista en marcha, o un panel cambiado sin rehacer, no lo está', async () => {
      await entera();
      document.querySelector('#panel-3 .mando').dataset.valor = '1';
      await espera(0);
      assert.equal(hibrida.carga().entera, false);
      await entera();
      hibrida.pintada({ ...lejos, x: 3 });
      assert.equal(hibrida.carga().entera, false);
    });

    it('lo que no llega no se espera para siempre', async () => {
      hibrida.destruir();
      montar({ sinSala: true });
      hibrida.pintada(lejos);
      await entera();
      const { hechas, total } = hibrida.carga();
      assert.ok(hechas < total);
    });
  });

  it('el pie va en el lienzo, debajo del resto del mueble, con su textura a media resolución', () => {
    const ultima = pintados.at(-1).ids;
    assert.equal(ultima.find(id => !id.startsWith('sala-')), 'pie');
    const { piezas } = estadoMueble.geometriaVista({ aplanado: 0 }).g;
    assert.deepEqual(tamanos.get('pie'), [Math.round(piezas.pie.ancho / 2), Math.round(piezas.pie.alto / 2)]);
    assert.deepEqual(tamanos.get('reposabrazos'), [Math.round(piezas.reposabrazos.ancho), Math.round(piezas.reposabrazos.alto)]);
  });

  it('moviéndose no se hace nada gordo, ni aunque cambie un panel; al parar, sí', async () => {
    puntero('pointerdown');
    const antes = gordo.length;
    hibrida.pintada({ ...lejos, x: 1 });
    document.querySelector('#panel-2 .mando').setAttribute('data-valor', '7');
    for (let i = 2; i < 40; i++) { hibrida.pintada({ ...lejos, x: i }); await espera(10); }
    assert.equal(gordo.length, antes, gordo.slice(antes).join());
    assert.ok(hibrida.enMovimiento() && mod.hibridaEnMovimiento());
    assert.ok(pintados.length >= 39, 'cada fotograma se pinta');
    // Con el dedo puesto y quieto, tampoco
    await espera(mod.REPOSO_MS * 2);
    assert.equal(gordo.length, antes);
    assert.ok(hibrida.enMovimiento(), 'con un dedo puesto no se da por parada');
    puntero('pointerup');
    await quieta();
    assert.deepEqual(gordo.slice(antes), ['foto panel-2', 'textura panel-2']);
  });

  it('una instantánea que acaba en pleno gesto no se sube hasta parar', async () => {
    hibrida.destruir();
    montar({ lento: 60 });
    hibrida.pintada(lejos);
    await quieta();
    document.querySelector('#panel-1 .mando').setAttribute('data-valor', '3');
    await hasta(() => gordo.at(-1) === 'foto panel-1', 'la foto del panel 1');
    puntero('pointerdown');
    const antes = gordo.length;
    for (let i = 1; i < 20; i++) { hibrida.pintada({ ...lejos, x: i }); await espera(10); }
    assert.equal(gordo.length, antes);
    puntero('pointerup');
    await quieta();
    assert.deepEqual(gordo.slice(antes), ['textura panel-1']);
  });

  it('con la pantalla de carga delante, las fotos van a media resolución; luego, en reposo y una vez, las buenas', async () => {
    hibrida.destruir();
    montar({ cargando: true, trozo: async () => {} });
    hibrida.pintada(lejos);
    await quieta();
    const [medias, buenas] = [mod.ESCALA_BORRADOR, mod.ESCALA_TEXTURA].map(e => IDS.map(id => [id, e]).sort());
    assert.deepEqual([...escalas].sort(), medias);
    assert.deepEqual([hibrida.carga().entera, hibrida.estado().borradores], [true, IDS.length], 'para la carga, ya están');
    window.synthEscenaLista = 'lista';
    document.dispatchEvent(new window.CustomEvent('synth:escenaLista'));
    await hasta(() => !hibrida.estado().borradores, 'las buenas');
    assert.deepEqual(escalas.slice(IDS.length).sort(), buenas);
    assert.deepEqual([hibrida.estado().alDia, vivos()], [IDS.length, []]);
  });

  it('un mando girado justo cuando llega la foto buena espera a que esté en la tarjeta: a medias, el trozo no cabría', async () => {
    hibrida.destruir();
    montar({ cargando: true, lento: 40, trozo: async () => {} });
    const p = document.getElementById('panel-1');
    const mando = p.querySelector('.mando');
    for (const k of ['offsetWidth', 'offsetHeight']) Object.defineProperty(p, k, { value: 760, configurable: true });
    p.getBoundingClientRect = () => ({ left: 0, top: 0, right: 760, bottom: 760, width: 760, height: 760 });
    mando.getBoundingClientRect = () => ({ left: 100, top: 50, right: 120, bottom: 70, width: 20, height: 20 });
    hibrida.pintada(lejos);
    await quieta();
    window.synthEscenaLista = 'lista';
    document.dispatchEvent(new window.CustomEvent('synth:escenaLista'));
    const cuantas = (que) => gordo.filter(q => q === que).length;
    // La del panel 1 ya está hecha, y no se sube hasta que estén todas
    await hasta(() => cuantas('foto panel-2') === 2, 'la buena del panel 2');
    mando.setAttribute('data-valor', '9');
    await hasta(() => gordo.some(q => q.startsWith('poner panel-1')), 'el trozo');
    assert.equal(gordo.slice(0, gordo.findIndex(q => q.startsWith('poner panel-1'))).filter(q => q === 'textura panel-1').length, 2, 'antes, su textura buena');
  });

  it('una instantánea a medias se para al apoyar un dedo y sigue al parar', async () => {
    hibrida.destruir();
    montar({ lento: 60, porPasos: true });
    hibrida.pintada(lejos);
    await quieta();
    document.querySelector('#panel-1 .mando').setAttribute('data-valor', '3');
    await hasta(() => gordo.at(-1) === 'foto panel-1', 'la foto del panel 1');
    const antes = gordo.length;
    puntero('pointerdown');
    await espera(100);
    assert.equal(gordo.length, antes, 'con el dedo apoyado, aunque aún no se mueva');
    for (let i = 1; i < 20; i++) { hibrida.pintada({ ...lejos, x: i }); await espera(5); }
    assert.equal(gordo.length, antes);
    puntero('pointerup');
    await quieta();
    assert.deepEqual(gordo.slice(antes), ['paso panel-1', 'textura panel-1']);
    // Un toque sin mover nada tampoco la deja colgada
    document.querySelector('#panel-1 .mando').setAttribute('data-valor', '4');
    await hasta(() => gordo.at(-1) === 'foto panel-1', 'otra foto');
    puntero('pointerdown');
    await espera(100);
    puntero('pointerup');
    await quieta();
    assert.equal(gordo.at(-1), 'textura panel-1');
  });

  it('parada de cerca: vivos solo los paneles que se ven, y entonces las piezas', async () => {
    estadoMueble.setAplanado(1);
    const v = cercaDe('panel-3');
    let piezasAntesDeTiempo = false;
    const mira = setInterval(() => {
      if (piezasEnHtml() && vivos().length < panelesALaVista(estadoMueble.geometriaVista().g, v).length) piezasAntesDeTiempo = true;
    }, 2);
    await mover(v);
    assert.deepEqual(vivos(), [], 'moviéndose, nada vivo');
    await quieta();
    clearInterval(mira);
    const esperados = panelesALaVista(estadoMueble.geometriaVista().g, v);
    assert.ok(esperados.length < 7);
    assert.deepEqual(vivos(), [...esperados].sort());
    assert.equal(piezasEnHtml(), true);
    assert.equal(piezasAntesDeTiempo, false, 'las piezas en HTML taparían los paneles que siguen en el lienzo');
    assert.ok(avisos.parar >= 1, 'lo aplazado, al parar');
  });

  it('si solo se desplaza, lo vivo se esconde en pausa, sin tirar lo pintado, y al parar vuelve a la vez', async () => {
    estadoMueble.setAplanado(1);
    const v = cercaDe('panel-3', 300);
    await mover(v);
    await quieta();
    const habia = vivos();
    assert.ok(habia.length > 1);
    puntero('pointerdown');
    for (let i = 1; i < 10; i++) {
      hibrida.pintada({ ...v, x: v.x + i });
      assert.deepEqual(vivos(), [], 'moviéndose, solo el lienzo');
      assert.deepEqual(con('en-pausa'), habia);
      assert.ok(!habia.some(id => con('en-lienzo').includes(id)), 'content-visibility obligaría a volver a pintarlo');
      await espera(5);
    }
    let vuelven = null;
    const alParar = hibrida.escuchar('parar', () => queueMicrotask(() => { vuelven = vivos(); }));
    puntero('pointerup');
    await quieta();
    alParar();
    assert.deepEqual(vuelven, habia, 'todos en cuanto para, no de uno en uno');
    assert.deepEqual([vivos(), con('en-pausa'), piezasEnHtml()], [habia, [], true]);
  });

  it('si a mitad del arrastre cambia la escala, lo guardado no vale: al lienzo', async () => {
    estadoMueble.setAplanado(1);
    const v = cercaDe('panel-3');
    await mover(v);
    await quieta();
    puntero('pointerdown');
    hibrida.pintada({ ...v, x: v.x + 5 });
    assert.ok(con('en-pausa').length);
    hibrida.pintada({ ...v, s: v.s * 1.02 });
    assert.deepEqual([con('en-pausa'), con('en-lienzo')], [[], IDS]);
    puntero('pointerup');
    await quieta();
  });

  it('si el pupitre empieza a inclinarse, tampoco vale lo guardado, aunque la escala sea la misma', async () => {
    estadoMueble.setAplanado(1);
    const v = cercaDe('panel-3');
    await mover(v);
    await quieta();
    estadoMueble.setAplanado(0.9);
    hibrida.pintada({ ...v });
    assert.deepEqual([con('en-pausa'), con('en-lienzo')], [[], IDS]);
    estadoMueble.setAplanado(1);
    await quieta();
  });

  it('un pellizco desde el principio no guarda nada', async () => {
    estadoMueble.setAplanado(1);
    const v = cercaDe('panel-3');
    await mover(v);
    await quieta();
    hibrida.pintada({ ...v, s: v.s * 1.1 });
    assert.deepEqual(con('en-lienzo'), IDS);
    await quieta();
  });

  it('el panel que se sale de la ventana se queda en pausa; al volver, ya está; y al ampliar se suelta', async () => {
    estadoMueble.setAplanado(1);
    const v = cercaDe('panel-3');
    await mover(v);
    await quieta();
    const lejosDeAqui = { ...v, x: v.x - 5000 };
    await mover(lejosDeAqui);
    await quieta();
    assert.deepEqual(con('en-pausa'), ['panel-3']);
    assert.deepEqual(vivos(), [...panelesALaVista(estadoMueble.geometriaVista().g, lejosDeAqui)].sort());
    hibrida.pintada(v);
    assert.ok(con('en-pausa').includes('panel-3'), 'otro desplazamiento no lo tira');
    await quieta();
    assert.deepEqual(vivos(), ['panel-3']);
    await mover(lejosDeAqui);
    await quieta();
    hibrida.pintada({ ...lejosDeAqui, s: v.s * 1.1 });
    assert.deepEqual([con('en-pausa'), con('en-lienzo')], [[], IDS]);
    await quieta();
  });

  it('en pausa y se pierde el WebGL, o se cambia de modo: todo a la vista', async () => {
    estadoMueble.setAplanado(1);
    const v = cercaDe('panel-3');
    await mover(v);
    await quieta();
    hibrida.pintada({ ...v, x: v.x + 5 });
    assert.ok(con('en-pausa').length);
    pintor.perder();
    assert.deepEqual([vivos(), piezasEnHtml()], [IDS, true]);
  });

  it('de cerca pero pequeño (menos de VIVO_MIN_PX), sigue en el lienzo', async () => {
    estadoMueble.setAplanado(1);
    await mover(cercaDe('panel-3', mod.VIVO_MIN_PX - 10));
    await quieta();
    assert.deepEqual(vivos(), []);
    assert.equal(piezasEnHtml(), false);
  });

  it('un mando movido y, en el acto, un gesto: su panel sigue vivo, no se ve el estado viejo', async () => {
    estadoMueble.setAplanado(1);
    const v = cercaDe('panel-3');
    await mover(v);
    await quieta();
    const antes = gordo.length;
    document.querySelector('#panel-3 .mando').setAttribute('data-valor', '9');
    await espera(0);
    puntero('pointerdown');
    hibrida.pintada({ ...v, x: v.x + 30 });
    assert.deepEqual(vivos(), ['panel-3']);
    assert.equal(piezasEnHtml(), false);
    puntero('pointerup');
    await quieta();
    assert.deepEqual(gordo.slice(antes), ['foto panel-3', 'textura panel-3']);
    // Con su textura nueva, el siguiente gesto ya lo esconde
    hibrida.pintada({ ...v, x: v.x + 60 });
    assert.deepEqual(vivos(), []);
  });

  describe('un mando movido y, en el acto, un zoom: de su panel va vivo solo el trozo que ha cambiado', () => {
    const recorte = () => document.getElementById('panel-3').style.clipPath;
    const medir = (el, x, y, ancho) => { el.getBoundingClientRect = () => ({ left: x, top: y, right: x + ancho, bottom: y + ancho, width: ancho, height: ancho }); };
    let v, mando;
    beforeEach(async () => {
      estadoMueble.setAplanado(1);
      v = cercaDe('panel-3');
      await mover(v);
      await quieta();
      const p = document.getElementById('panel-3');
      for (const k of ['offsetWidth', 'offsetHeight']) Object.defineProperty(p, k, { value: 760, configurable: true });
      medir(p, 0, 0, 1520);
      mando = p.querySelector('.mando');
      medir(mando, 200, 100, 40);
    });
    const alejar = (k) => hibrida.pintada({ ...v, s: v.s * k });
    const SUYO = 'inset(44.0px 634.0px 684.0px 94.0px)';

    it('y al parar, entero', async () => {
      mando.setAttribute('data-valor', '9');
      await espera(0);
      alejar(0.9);
      assert.deepEqual(vivos(), ['panel-3']);
      assert.equal(recorte(), SUYO);
      await hasta(() => !hibrida.estado().moviendo, 'parada');
      assert.equal(recorte(), '');
    });

    it('al desplazar va entero, que ya está pintado; y si entra el segundo dedo, el trozo', async () => {
      mando.setAttribute('data-valor', '9');
      await espera(0);
      hibrida.pintada({ ...v, x: v.x + 30 });
      assert.equal(recorte(), '');
      alejar(0.9);
      assert.equal(recorte(), SUYO);
    });

    it('si cambia otro en pleno zoom, también se ve', async () => {
      const otro = document.createElement('div');
      otro.className = 'mando';
      document.getElementById('panel-3').appendChild(otro);
      medir(otro, 600, 100, 40);
      await espera(0);
      await quieta();
      mando.setAttribute('data-valor', '9');
      await espera(0);
      alejar(0.9);
      otro.setAttribute('data-valor', '3');
      await espera(0);
      assert.equal(recorte(), 'inset(44.0px 434.0px 684.0px 94.0px)');
    });

    it('lo que ya salió en su textura no cuenta', async () => {
      const otro = document.createElement('div');
      document.getElementById('panel-3').appendChild(otro);
      medir(otro, 600, 100, 40);
      await espera(0);
      otro.setAttribute('data-valor', '3');
      await espera(0);
      await quieta();
      mando.setAttribute('data-valor', '9');
      await espera(0);
      alejar(0.9);
      assert.equal(recorte(), SUYO);
    });

    it('si no se sabe dónde ha sido (algo que se ha quitado), entero: nunca un estado viejo', async () => {
      mando.appendChild(document.createElement('i'));
      await espera(0);
      await quieta();
      mando.firstChild.remove();
      await espera(0);
      alejar(0.9);
      assert.deepEqual(vivos(), ['panel-3']);
      assert.equal(recorte(), '');
    });

    it('lo que se desplaza deja hueco donde estaba: cuenta también lo que lo contiene', async () => {
      const cursor = document.createElement('i');
      mando.appendChild(cursor);
      medir(cursor, 210, 110, 4);
      await espera(0);
      await quieta();
      cursor.style.top = '3px';
      await espera(0);
      alejar(0.9);
      assert.equal(recorte(), SUYO);
    });
  });

  describe('al soltar un mando, de la textura se rehace solo ese trozo, y en el acto', () => {
    const medir = (el, x, y, ancho) => { el.getBoundingClientRect = () => ({ left: x, top: y, right: x + ancho, bottom: y + ancho, width: ancho, height: ancho }); };
    /** Que el cambio llegue al observador, y a esperar. */
    const puesta = async () => { await espera(0); await quieta(); };
    let v, p, mando, otro, aguja, antes;
    const suyo = () => gordo.slice(antes);
    const girar = (el, valor) => { puntero('pointerdown'); el.setAttribute('data-valor', valor); };
    async function preparar(opciones) {
      hibrida.destruir();
      montar({ trozo: async () => {}, ...opciones });
      p = document.getElementById('panel-3');
      for (const k of ['offsetWidth', 'offsetHeight']) Object.defineProperty(p, k, { value: 760, configurable: true });
      medir(p, 0, 0, 1520);
      mando = p.querySelector('.mando');
      medir(mando, 200, 100, 40);
      aguja = p.querySelector('.voltmeter__needle');
      medir(aguja, 800, 800, 20);
      otro = p.appendChild(document.createElement('div'));
      medir(otro, 600, 900, 40);
      hibrida.pintada(lejos);
      estadoMueble.setAplanado(1);
      v = cercaDe('panel-3');
      await mover(v);
      await puesta();
      antes = gordo.length;
    }
    beforeEach(() => preparar());
    const TROZO = 'trozo panel-3 94,44,32,32';

    it('con el dedo puesto, nada; al soltarlo, el trozo y ninguna foto entera, mucho antes de la calma', async () => {
      girar(mando, '9');
      await espera(mod.TROZO_MS * 3);
      assert.deepEqual(suyo(), []);
      const t = performance.now();
      puntero('pointerup');
      await puesta();
      assert.ok(performance.now() - t < mod.QUIETO_MS / 2, `${performance.now() - t} ms`);
      assert.deepEqual(suyo(), [TROZO, 'poner panel-3 188,88']);
      // Y el arrastre que viene ya no lo lleva vivo
      hibrida.pintada({ ...v, x: v.x + 30 });
      assert.deepEqual(vivos(), []);
      await puesta();
      await espera(mod.QUIETO_MS + 300);
      assert.equal(suyo().length, 2, 'ni después');
    });

    it('dos mandos lejos uno del otro, dos trozos; si se pisan, uno', async () => {
      girar(mando, '9');
      otro.setAttribute('data-valor', '9');
      puntero('pointerup');
      await puesta();
      assert.deepEqual(suyo().filter(q => /^trozo/.test(q)), [TROZO, 'trozo panel-3 294,444,32,32']);
      antes = gordo.length;
      medir(otro, 220, 100, 40);
      girar(mando, '3');
      otro.setAttribute('data-valor', '3');
      puntero('pointerup');
      await puesta();
      assert.deepEqual(suyo().filter(q => /^trozo/.test(q)), ['trozo panel-3 94,44,42,32']);
    });

    it('un pin de matriz, lo suyo y no la matriz entera; y también si se quita del todo', async () => {
      const capa = p.appendChild(document.createElement('div'));
      capa.className = 'matrix-pines';
      await puesta();
      medir(capa, 100, 100, 1400);
      antes = gordo.length;
      const pin = document.createElement('button');
      pin.className = 'pin-btn active pin-white';
      pin.style.left = '60px';
      pin.style.top = '30px';
      medir(pin, 220, 160, 22);
      capa.append(pin);
      capa.setAttribute('tabindex', '-1');
      await puesta();
      assert.deepEqual(suyo(), ['trozo panel-3 104,74,23,23', 'poner panel-3 208,148'], 'puesto');
      antes = gordo.length;
      // Al quitarlo, la matriz tira el elemento (largeMatrix.js)
      pin.className = 'pin-btn';
      pin.remove();
      await puesta();
      assert.deepEqual(suyo().filter(q => /^trozo|^foto/.test(q)), ['trozo panel-3 104,74,26,26'], 'quitado: donde estaba');
    });

    it('si no se sabe dónde ha sido, o es medio panel: la foto entera', async () => {
      otro.appendChild(document.createElement('i')).remove();
      await puesta();
      assert.deepEqual(suyo(), ['foto panel-3', 'textura panel-3'], 'algo que ya no está');
      antes = gordo.length;
      medir(mando, 0, 0, 1000);
      mando.setAttribute('data-valor', '9');
      await puesta();
      assert.deepEqual(suyo(), ['foto panel-3', 'textura panel-3'], 'medio panel');
    });

    it('en perspectiva también va por trozos; y el pupitre, inclinado, se mide sin su postura', async () => {
      estadoMueble.setAplanado(0);
      hibrida.pintada(lejos);
      await puesta();
      antes = gordo.length;
      mando.setAttribute('data-valor', '1');
      await puesta();
      assert.deepEqual(suyo(), [TROZO, 'poner panel-3 188,88'], 'en el armario');
      const p5 = document.getElementById('panel-5');
      for (const k of ['offsetWidth', 'offsetHeight']) Object.defineProperty(p5, k, { value: 760, configurable: true });
      medir(p5, 0, 0, 1520);
      p5.style.transform = 'rotateX(40deg)';
      const suyos = p5.querySelector('.mando');
      const posturas = [];
      suyos.getBoundingClientRect = () => { posturas.push(p5.style.transform); return { left: 200, top: 100, right: 240, bottom: 140, width: 40, height: 40 }; };
      antes = gordo.length;
      suyos.setAttribute('data-valor', '1');
      await puesta();
      assert.deepEqual(suyo(), ['trozo panel-5 94,44,32,32', 'poner panel-5 188,88'], 'en el pupitre');
      assert.deepEqual([...new Set(posturas)], ['none']);
      assert.equal(p5.style.transform, 'rotateX(40deg)', 'y se le devuelve');
    });

    it('un gesto que empieza con el trozo a medias lo para: no se sube nada hasta que acaba, y mientras va vivo', async () => {
      await preparar({ trozo: async (esperar) => { await espera(60); await esperar(); } });
      girar(mando, '9');
      puntero('pointerup');
      await hasta(() => suyo().length === 1, 'el trozo empezado');
      puntero('pointerdown');
      hibrida.pintada({ ...v, x: v.x + 30 });
      assert.deepEqual(vivos(), ['panel-3']);
      await espera(300);
      assert.deepEqual(suyo(), [TROZO]);
      puntero('pointerup');
      await puesta();
      assert.deepEqual(suyo(), [TROZO, 'poner panel-3 188,88']);
    });

    it('lo que se mueve mientras se hace el trozo no se da por fotografiado', async () => {
      await preparar({ trozo: () => espera(80) });
      girar(mando, '9');
      puntero('pointerup');
      await hasta(() => suyo().length === 1, 'el trozo empezado');
      mando.setAttribute('data-valor', '10');
      await hasta(() => suyo().includes('poner panel-3 188,88'), 'puesto');
      assert.equal(hibrida.estado().alDia, IDS.length - 1, 'sigue vivo: falta lo último');
      await puesta();
      assert.equal(suyo().filter(q => q === TROZO).length, 2);
    });

    it('la aguja que mueve ese mando, cuando se asienta, también: si no, al moverse la vista saltaría atrás', async () => {
      girar(mando, '9');
      puntero('pointerup');
      // Se mueve y para antes de que se haga el trozo del mando: queda pendiente igual
      aguja.setAttribute('transform', 'rotate(1)');
      const AGUJA = 'trozo panel-3 394,394,22,22';
      await hasta(() => suyo().includes(AGUJA), 'la aguja', 4000);
      antes = gordo.length;
      girar(mando, '8');
      puntero('pointerup');
      for (let i = 0; i < 6; i++) { aguja.setAttribute('transform', `rotate(${i})`); await espera(50); }
      await hasta(() => suyo().includes(TROZO), 'el mando');
      assert.ok(!suyo().includes(AGUJA), 'aún se está moviendo');
      await hasta(() => suyo().includes(AGUJA), 'la aguja', 4000);
      assert.ok(!suyo().some(q => /^foto/.test(q)));
    });

    it('una foto entera que estaba a medias no borra el trozo que se ha puesto después', async () => {
      await preparar({ leveMs: 100, lento: 150, porPasos: true });
      // De lejos pero plano, la aguja sin parar: la entera
      hibrida.pintada({ ...v, s: 0.05 });
      let sigue = true;
      (async () => { for (let i = 0; sigue; i++) { aguja.setAttribute('transform', `rotate(${i})`); await espera(20); } })();
      await hasta(() => suyo().includes('foto panel-3'), 'la entera empezada', 5000);
      mando.setAttribute('data-valor', '9');
      await hasta(() => suyo().some(q => /^poner/.test(q)), 'el trozo', 5000);
      const puesto = suyo().findIndex(q => /^poner/.test(q));
      await espera(400);
      sigue = false;
      const despues = suyo().slice(puesto + 1);
      const entera = despues.indexOf('textura panel-3');
      assert.ok(entera < 0 || despues.lastIndexOf('foto panel-3', entera) >= 0, `sube una más vieja: ${suyo().join(' · ')}`);
    });

    it('si el navegador no puede, va entera, y a la tercera deja de intentarlo', async () => {
      await preparar({ trozo: async () => { throw new Error('no sé'); } });
      for (let i = 1; i <= 4; i++) {
        mando.setAttribute('data-valor', `1${i}`);
        await puesta();
      }
      assert.equal(suyo().filter(q => q === TROZO).length, 3);
      assert.equal(suyo().filter(q => q === 'textura panel-3').length, 4, 'y siempre acaba al día');
    });
  });

  describe('las cabeceras fijas de las matrices (ui/cabecerasMatriz.js)', () => {
    let cabeceras;
    before(async () => { cabeceras = await import('../../src/assets/js/ui/cabecerasMatriz.js'); });
    // El dedo, levantado también si la prueba falla: con él puesto no para nunca
    afterEach(() => { puntero('pointerup'); cabeceras.setCabecerasFijas(false); });
    const trozos = (id) => pintados.at(-1).piezas.filter(p => p.id === id && p.trozo);
    /** Plano, con la esquina del panel fuera de la ventana. */
    const ampliada = () => { estadoMueble.setAplanado(1); return cercaDe('panel-5', 2000); };

    it('con la vista en marcha se ven, pegadas al borde; sin el modo, no', async () => {
      cabeceras.setCabecerasFijas(true);
      puntero('pointerdown');
      await mover(ampliada());
      assert.ok(hibrida.enMovimiento());
      assert.ok(con('en-lienzo').concat(con('en-pausa')).includes('panel-5'), 'lo que se ve es el lienzo');
      const esquina = trozos('panel-5').find(p => p.trozo.x === 0 && p.trozo.y === 0);
      const { vista } = pintados.at(-1);
      assert.ok(Math.abs(vista.x + esquina.x * vista.s) < 0.01 && Math.abs(vista.y + esquina.y * vista.s) < 0.01, 'en la esquina de la ventana');
      const { ids } = pintados.at(-1);
      assert.ok(ids.lastIndexOf('panel-5') < ids.indexOf('panel-6') || ids.indexOf('panel-5') > ids.lastIndexOf('panel-6'), 'justo después de su panel');
      assert.deepEqual(trozos('panel-3'), [], 'solo las matrices');
      cabeceras.setCabecerasFijas(false);
      await mover({ ...ampliada(), y: ampliada().y - 30 });
      assert.deepEqual(trozos('panel-5'), []);
    });

    it('ponerlas no ensucia la matriz: el arrastre siguiente la lleva en su textura', async () => {
      const boton = document.createElement('button');
      boton.className = 'matriz-cabeceras__boton';
      const host = document.createElement('div');
      host.className = 'matriz-cabeceras';
      host.append(boton);
      const dentro = document.createElement('div');
      document.getElementById('panel-5').append(dentro);
      dentro.append(host);
      await hasta(() => fotografiado.get('panel-5')?.querySelector('.matriz-cabeceras__boton'), 'la foto con el botón');
      await quieta();
      await mover(ampliada());
      await quieta();
      await hasta(() => vivos().includes('panel-5'), 'de cerca, viva');
      boton.setAttribute('aria-pressed', 'true');
      cabeceras.setCabecerasFijas(true);
      await espera(20);
      puntero('pointerdown');
      await mover({ ...ampliada(), y: ampliada().y - 20 });
      assert.ok(con('en-pausa').includes('panel-5'));
      assert.deepEqual(hibrida.vivosEnMarcha(), []);
    });

    it('con un pin recién puesto, al arrastrar va vivo solo su trozo: entera se repintaría en cada fotograma', async () => {
      const panel = document.getElementById('panel-5');
      const mando = panel.querySelector('.mando');
      for (const k of ['offsetWidth', 'offsetHeight']) Object.defineProperty(panel, k, { value: 760, configurable: true });
      const medir = (el, x, y, lado) => { el.getBoundingClientRect = () => ({ left: x, top: y, right: x + lado, bottom: y + lado, width: lado, height: lado }); };
      medir(panel, 0, 0, 760);
      medir(mando, 100, 200, 20);
      const arrastre = async () => {
        await mover(ampliada());
        await quieta();
        await hasta(() => vivos().includes('panel-5'), 'de cerca, viva');
        mando.setAttribute('data-valor', String(Math.random()));
        await espera(5);
        puntero('pointerdown');
        hibrida.pintada({ ...ampliada(), y: ampliada().y - 5 });
        const r = [panel.style.clipPath, hibrida.vivosEnMarcha()];
        puntero('pointerup');
        await quieta();
        return r;
      };
      const [sin, enterosSin] = await arrastre();
      assert.deepEqual([sin, enterosSin], ['', ['panel-5']], 'sin cabeceras, entera: ya está pintada');
      cabeceras.setCabecerasFijas(true);
      const [recorte, enteros] = await arrastre();
      assert.match(recorte, /^inset/);
      assert.deepEqual(enteros, []);
      assert.equal(panel.style.clipPath, '', 'y al parar, entera');
    });

    it('en perspectiva, no: ahí se ve el panel entero', async () => {
      cabeceras.setCabecerasFijas(true);
      const vista = ampliada();
      estadoMueble.setAplanado(0);
      await mover(vista);
      assert.deepEqual(trozos('panel-5'), []);
    });

    it('una foto hecha estando ampliado no se las lleva pegadas donde estaban', async () => {
      const host = document.createElement('div');
      host.className = 'matriz-cabeceras is-fijas';
      host.innerHTML = '<div class="matriz-cabecera is-despegada" style="transform: translate(30px, 0)"></div>';
      document.getElementById('panel-5').append(host);
      document.querySelector('#panel-5 .mando').setAttribute('data-valor', '5');
      await hasta(() => fotografiado.get('panel-5')?.querySelector('.matriz-cabecera'), 'la foto del panel 5');
      const franja = fotografiado.get('panel-5').querySelector('.matriz-cabecera');
      assert.equal(franja.style.transform, '');
      assert.ok(!franja.classList.contains('is-despegada'));
    });
  });

  it('un gesto nada más parar corta lo que se estaba enseñando', async () => {
    estadoMueble.setAplanado(1);
    const v = cercaDe('panel-3', 300);
    await mover(v);
    await hasta(() => hibrida.estado().enseñando, 'enseñando');
    hibrida.pintada({ ...v, x: v.x + 5 });
    assert.deepEqual(vivos(), []);
    await espera(60);
    assert.deepEqual(vivos(), [], 'lo de la parada de antes no puede aparecer en pleno gesto');
  });

  it('con un dedo apoyado no aparece ningún panel más; al levantarlo, los que faltaban', async () => {
    estadoMueble.setAplanado(1);
    const v = cercaDe('panel-3', 300);
    const esperados = panelesALaVista(estadoMueble.geometriaVista().g, v);
    assert.ok(esperados.length > 2);
    await mover(v);
    await hasta(() => con('en-pausa').length === 1, 'el primero, preparado');
    puntero('pointerdown');
    await espera(100);
    assert.deepEqual([vivos().length, con('en-pausa').length], [0, 1]);
    puntero('pointerup');
    await quieta();
    assert.deepEqual(vivos(), [...esperados].sort());
  });

  it('las agujas que se mueven solas no rehacen su textura de cerca, ni dejan su panel vivo', async () => {
    estadoMueble.setAplanado(1);
    const v = cercaDe('panel-4');
    await mover(v);
    await quieta();
    const antes = gordo.length;
    const aguja = document.querySelector('#panel-4 .voltmeter__needle');
    for (let i = 0; i < 10; i++) { aguja.setAttribute('transform', `rotate(${i})`); await espera(20); }
    await espera(300);
    assert.equal(gordo.length, antes);
    hibrida.pintada({ ...v, x: v.x + 30 });
    assert.deepEqual(vivos(), []);
  });

  describe('lo que se mueve solo va en capas, encima de la foto (ui/capasVivas.js)', () => {
    let luz, laminas;
    const LED = 'envelope-shaper__led--active';
    const enLaUltima = (id) => pintados.at(-1).piezas.filter(q => q.id === id);
    beforeEach(async () => {
      hibrida.destruir();
      laminas = [];
      montar({ lamina: async (piezas, medidas) => { laminas.push([piezas, medidas]); return { width: 10, height: 10 }; } });
      luz = document.querySelector(`.${LED.split('--')[0]}`);
      hibrida.pintada(lejos);
      await quieta();
      await hasta(() => pintor.tiene('lamina'), 'la lámina');
      await espera(50);
    });

    it('de lejos, una luz que se enciende sale en el fotograma siguiente, en su sitio, y sin ninguna foto', async () => {
      const [n, fotogramas] = [gordo.length, pintados.length];
      assert.deepEqual(enLaUltima('lamina'), []);
      luz.classList.add(LED);
      await hasta(() => pintados.length > fotogramas, 'otro fotograma', 200);
      const [pieza] = enLaUltima('lamina');
      const suPanel = enLaUltima('panel-1')[0];
      const k = suPanel.w / 760;
      // En el panel está en 200,100 y mide 12; alrededor, 14 de aire para el halo
      assert.ok(Math.abs(pieza.x - (suPanel.x + 186 * k)) < 1e-6 && Math.abs(pieza.w - 40 * k) < 1e-6, JSON.stringify(pieza));
      assert.ok(suPanel.luz < 1 && pieza.luz === 1, 'con la suya: no se oscurece con el armario');
      luz.classList.remove(LED);
      await espera(60);
      assert.deepEqual(enLaUltima('lamina'), []);
      await espera(mod.QUIETO_MS);
      assert.equal(gordo.length, n);
    });

    it('con la vista en marcha también, aunque el dedo no se mueva', async () => {
      hibrida.pintada({ ...lejos, x: 5 });
      puntero('pointerdown');
      luz.classList.add(LED);
      await espera(80);
      assert.ok(hibrida.estado().moviendo);
      assert.equal(enLaUltima('lamina').length, 1);
      puntero('pointerup');
    });

    it('el tubo se sube cuando el haz lo cambia, y solo entonces', async () => {
      const tubo = document.querySelector('.gould-screen');
      const subidas = () => gordo.filter(q => /tubo/.test(q));
      assert.deepEqual(subidas(), ['textura tubo-panel-1']);
      tubo.dispatchEvent(new dom.window.Event('dibujado'));
      await espera(60);
      assert.deepEqual(subidas(), ['textura tubo-panel-1', 'poner tubo-panel-1 0,0']);
      hibrida.repintar();
      assert.equal(subidas().length, 2);
      assert.equal(enLaUltima('tubo-panel-1').length, 1);
    });

    it('quieto todo, ni un fotograma; y de cerca, que se ve el panel de verdad, tampoco', async () => {
      const n = pintados.length;
      await espera(300);
      assert.equal(pintados.length, n);
      estadoMueble.setAplanado(1);
      await mover(cercaDe('panel-1'));
      await hasta(() => vivos().includes('panel-1') && !hibrida.estado().enseñando && !hibrida.estado().telon, 'vivo de cerca');
      const m = pintados.length;
      luz.classList.add(LED);
      await espera(100);
      assert.equal(pintados.length, m);
      // Y al empezar a moverse, el lienzo sale ya con ella
      hibrida.pintada({ ...cercaDe('panel-1'), x: 3 });
      assert.equal(enLaUltima('lamina').length, 1);
    });

    it('en la foto no sale: si no, al apagarse se quedaría encendida', async () => {
      luz.classList.add(LED);
      document.querySelector('#panel-1 .mando').setAttribute('data-valor', '7');
      await espera(0);
      await quieta();
      const foto = fotografiado.get('panel-1');
      assert.equal(foto.querySelector('.mando').dataset.valor, '7');
      assert.equal(foto.querySelector(`.${LED}`), null);
      assert.equal(foto.querySelector('.gould-screen').style.visibility, 'hidden');
      assert.ok(luz.classList.contains(LED), 'y la de verdad sigue encendida');
    });

    it('si se pierde el contexto, vuelven todas', async () => {
      luz.classList.add(LED);
      pintor.perder();
      pintor.recuperar();
      await quieta();
      await hasta(() => pintor.tiene('lamina') && pintor.tiene('tubo-panel-1'), 'otra vez en la tarjeta');
      assert.equal(enLaUltima('lamina').length, 1);
    });

    it('si la lámina no se puede hacer, todo vuelve a ir en la foto', async () => {
      hibrida.destruir();
      const { error } = console;
      console.error = () => {};
      try {
        montar({ lamina: async () => { throw new Error('no'); } });
        hibrida.pintada(lejos);
        await espera(50);
        await quieta();
      } finally { console.error = error; }
      document.querySelector(`.${LED.split('--')[0]}`).classList.add(LED);
      await espera(0);
      await quieta();
      assert.ok(fotografiado.get('panel-1').querySelector(`.${LED}`));
    });
  });

  it('con el repaso de las agujas a medio hacer, su panel no se queda vivo en el gesto', async () => {
    hibrida.destruir();
    montar({ lento: 60, porPasos: true, leveMs: 600 });
    hibrida.pintada(lejos);
    await quieta();
    const e = () => gordo.filter(g => g === 'foto panel-4').length;
    document.querySelector('#panel-4 .voltmeter__needle').setAttribute('transform', 'rotate(9)');
    await hasta(() => e() === 2, 'el repaso de las agujas', 4000);
    estadoMueble.setAplanado(1);
    const v = cercaDe('panel-4');
    puntero('pointerdown');
    await mover(v);
    puntero('pointerup');
    await hasta(() => vivos().includes('panel-4'), 'vivo de cerca');
    hibrida.pintada({ ...v, x: v.x + 30 });
    assert.deepEqual(vivos(), []);
    await quieta();
  });

  it('un pellizco a mano por encima de los mandos y de una matriz no ensucia nada', async () => {
    const mando = document.querySelector('#panel-3 .mando');
    const capa = document.createElement('div');
    capa.className = 'matrix-pines';
    document.getElementById('panel-5').appendChild(capa);
    await espera(0);
    await quieta();
    const antes = gordo.length;
    // Lo que de verdad pasa bajo los dedos: el cartelito del mando y el pin de paso de la matriz
    mando.classList.add('is-tooltip-active');
    const pin = document.createElement('button');
    pin.className = 'pin-btn';
    capa.dataset.preventPan = 'true';
    capa.appendChild(pin);
    await espera(20);
    assert.equal(hibrida.estado().alDia, IDS.length);
    mando.classList.remove('is-tooltip-active');
    delete capa.dataset.preventPan;
    pin.remove();
    await espera(mod.QUIETO_MS + 400);
    assert.deepEqual(gordo.slice(antes), []);
    // Un pin puesto de verdad, sí
    capa.appendChild(pin);
    pin.classList.add('active');
    await hasta(() => gordo.includes('foto panel-5', antes), 'la foto del pin puesto');
  });

  describe('el brillo del mando encendido (ui/brilloMando.js)', () => {
    const brillos = () => [...document.querySelectorAll('.brillo-mando')];
    const conMedidas = (el, ancho, caja) => {
      Object.defineProperty(el, 'offsetWidth', { value: ancho, configurable: true });
      Object.defineProperty(el, 'offsetHeight', { value: ancho, configurable: true });
      el.getBoundingClientRect = () => ({ left: caja.x, top: caja.y, width: caja.w, height: caja.w });
      return el;
    };
    let iluminar, mando;
    beforeEach(async () => {
      ({ iluminar } = await import('../../src/assets/js/ui/brilloMando.js'));
      estadoMueble.setAplanado(1);
      hibrida.pintada(cercaDe('panel-3'));
      await hasta(() => vivos().length && !hibrida.estado().moviendo, 'cerca y parada');
      mando = conMedidas(document.querySelector('#panel-3 .mando'), 20, { x: 100, y: 50, w: 200 });
    });

    it('va encima de la vista y no en el panel: ni lo repinta ni lo ensucia, ampliado como el mando', async () => {
      const antes = gordo.length;
      iluminar(mando, 'is-tooltip-active', true);
      iluminar(mando, 'is-tooltip-active', true);
      assert.equal(brillos().length, 1, 'uno, aunque se encienda dos veces');
      assert.equal(brillos()[0].parentElement, outer);
      assert.match(brillos()[0].style.transform, /translate\(100px, 50px\) scale\(10\)/);
      assert.ok(mando.classList.contains('is-tooltip-active') && mando.classList.contains('brillo-aparte'));
      await espera(20);
      assert.equal(hibrida.estado().alDia, IDS.length);
      iluminar(mando, 'is-tooltip-active', false);
      assert.equal(brillos().length, 0);
      assert.equal(mando.className, 'mando');
      await espera(mod.QUIETO_MS + 300);
      assert.deepEqual(gordo.slice(antes), []);
    });

    it('si la vista se mueve sin apagar el mando, el brillo no se queda atrás', async () => {
      iluminar(mando, 'is-tooltip-active', true);
      hibrida.pintada({ ...cercaDe('panel-3'), x: 7 });
      assert.equal(brillos().length, 0);
      iluminar(mando, 'is-tooltip-active', false);
    });

    it('en una ventana, o con el mueble en perspectiva, el de siempre', async () => {
      const ventana = conMedidas(document.createElement('div'), 20, { x: 0, y: 0, w: 20 });
      document.body.appendChild(ventana);
      iluminar(ventana, 'is-tooltip-active', true);
      estadoMueble.setAplanado(0);
      iluminar(mando, 'is-tooltip-active', true);
      assert.equal(brillos().length, 0);
      for (const el of [ventana, mando]) {
        assert.ok(el.classList.contains('is-tooltip-active') && !el.classList.contains('brillo-aparte'));
      }
      iluminar(mando, 'is-tooltip-active', false);
    });

    it('el pin elegido de una matriz también, y deja de brillar al elegir otro', async () => {
      const { MatrixTooltip } = await import('../../src/assets/js/ui/matrixTooltip.js');
      const [a, b] = [0, 1].map(() => {
        const pin = document.createElement('button');
        pin.className = 'pin-btn active';
        document.getElementById('panel-5').appendChild(pin);
        return conMedidas(pin, 10, { x: 0, y: 0, w: 100 });
      });
      const cartel = new MatrixTooltip();
      cartel.show(a, 'A → B', { autoHide: false });
      assert.ok(a.classList.contains('brillo-aparte'));
      assert.match(brillos()[0].style.boxShadow, /--glow-pin-shadow/);
      cartel.show(b, 'A → C', { autoHide: false });
      assert.ok(!a.classList.contains('brillo-aparte') && b.classList.contains('brillo-aparte'));
      assert.equal(brillos().length, 1);
      cartel.hide();
      assert.equal(brillos().length, 0);
    });
  });

  it('una foto a medias no sigue en el hueco entre dos toques: espera la misma calma que para empezar', async () => {
    hibrida.destruir();
    montar({ lento: 60, porPasos: true });
    hibrida.pintada(lejos);
    await quieta();
    await espera(mod.QUIETO_MS);
    const antes = gordo.length;
    document.querySelector('#panel-2 .mando').setAttribute('data-valor', '7');
    await hasta(() => gordo.includes('foto panel-2', antes), 'la foto empezada', 4000);
    puntero('pointerdown');
    await espera(100);
    puntero('pointerup');
    await espera(mod.QUIETO_MS / 2);
    assert.deepEqual(gordo.slice(antes), ['foto panel-2'], 'recién levantado el dedo, nada');
    await quieta();
    assert.deepEqual(gordo.slice(antes), ['foto panel-2', 'paso panel-2', 'textura panel-2']);
  });

  it('entre gesto y gesto seguidos no se rehace ninguna textura, aunque algo haya cambiado', async () => {
    const antes = gordo.length;
    document.querySelector('#panel-2 .mando').setAttribute('data-valor', '7');
    for (let g = 0; g < 4; g++) {
      puntero('pointerdown');
      await mover({ ...lejos, y: g * 10 });
      puntero('pointerup');
      await espera(600);
      assert.deepEqual(gordo.slice(antes), [], `tras el gesto ${g + 1}`);
    }
    await quieta();
    assert.deepEqual(gordo.slice(antes), ['foto panel-2', 'textura panel-2']);
  });

  it('reescribir el mismo valor no cuenta como cambio', async () => {
    const mando = document.querySelector('#panel-6 .mando');
    const antes = gordo.length;
    for (let i = 0; i < 5; i++) mando.setAttribute('data-valor', '0');
    await espera(300);
    assert.equal(gordo.length, antes);
  });

  it('el pupitre se ve desde donde se mira: en cada fotograma, frente al centro de la ventana', async () => {
    const centro = (v) => (v.w / 2 - v.x) / v.s;
    for (const x of [40, -15, -90]) {
      const v = { ...lejos, x };
      hibrida.pintada(v);
      assert.ok(Math.abs(pintados.at(-1).origen.x - centro(v)) < 1e-9, `${pintados.at(-1).origen.x} y ${centro(v)}`);
      // Y a lo que siga vivo se le da ese mismo mueble, no el de la hoja
      assert.equal(avisos.pintado.origen.x, pintados.at(-1).origen.x);
    }
    await quieta();
    assert.equal(estadoMueble.geometriaVista().g.origen.x, centro({ ...lejos, x: -90 }));
    // Sin el lienzo, otra vez desde el centro: lo demás (2D, animaciones) no sabe moverse
    pintor.perder();
    assert.equal(estadoMueble.getPuntoDeVista(), null);
    pintor.recuperar();
    await quieta();
  });

  describe('los mandos del panel 7 en relieve (ui/pintorRelieve.js)', () => {
    const salida = () => document.getElementById('panel-output');
    const deslizar = (valor) => {
      const s = salida().querySelector('input');
      s.value = valor;
      salida().querySelector('.mando').setAttribute('data-valor', valor);
    };
    const sitio = (valor) => Math.round((697.2 - 113.5 * valor / 10) * 100) / 100;
    const enTextura = () => Math.round(pintor.mandos.asa[0].y * 100) / 100;
    const relieve = () => pintados.at(-1).piezas.filter(p => p.relieve).map(p => [p.id, p.relieve]);
    const ponerDeslizador = () => salida().insertAdjacentHTML('beforeend', '<input class="output-channel__slider" type="range" min="0" max="10" value="0">');

    it('en perspectiva salen; según se aplana, menos; plano, o con el panel en su ventana, no', async () => {
      assert.deepEqual(relieve(), [['panel-output', 1]]);
      estadoMueble.setAplanado(0.75);
      hibrida.pintada({ ...lejos, x: 1 });
      assert.deepEqual(relieve(), [['panel-output', 0.25]]);
      estadoMueble.setAplanado(1);
      hibrida.pintada({ ...lejos, x: 2 });
      assert.deepEqual(relieve(), []);
      estadoMueble.setAplanado(0);
      document.body.appendChild(salida());
      hibrida.pintada(lejos);
      assert.deepEqual(relieve(), []);
    });

    it('la forma se sube con su textura, y es la de cuando se hizo la foto', async () => {
      hibrida.destruir();
      montar({ lento: 60 });
      ponerDeslizador();
      hibrida.pintada(lejos);
      await quieta();
      const antes = gordo.length;
      deslizar(4);
      await hasta(() => gordo.slice(antes).includes('foto panel-output'), 'la foto');
      // Se mueve con la foto a medio hacer: en ella no sale
      deslizar(8);
      await hasta(() => gordo.slice(antes).includes('mandos'), 'la textura');
      assert.deepEqual(gordo.slice(antes), ['foto panel-output', 'textura panel-output', 'mandos']);
      assert.equal(enTextura(), sitio(4));
      await quieta();
      assert.equal(enTextura(), sitio(8));
    });

    it('un mando movido y, en el acto, un zoom que inclina el pupitre: vivo mientras está plano; luego, su textura', async () => {
      estadoMueble.setAplanado(1);
      const v = cercaDe('panel-output');
      await mover(v);
      await quieta();
      salida().querySelector('.mando').setAttribute('data-valor', '9');
      await espera(0);
      hibrida.pintada({ ...v, s: v.s * 0.9 });
      assert.deepEqual(vivos(), ['panel-output']);
      estadoMueble.empezarTransicionAplanado(0, { duracion: 300, inicio: 0 });
      estadoMueble.avanzarAplanado(0.9);
      hibrida.pintada({ ...v, s: v.s * 0.8 });
      assert.deepEqual(vivos(), [], 'taparía el relieve');
      assert.equal(relieve().length, 1);
      const antes = gordo.length;
      estadoMueble.setAplanado(0);
      hibrida.pintada(lejos);
      await quieta();
      assert.deepEqual(vivos(), []);
      assert.deepEqual(gordo.slice(antes).filter(x => x !== 'mandos'), ['foto panel-output', 'textura panel-output'], 'y en cuanto hay calma, al día');
    });

    it('al quedar plano pide la foto con las asas, que inclinado las pone el relieve; y mientras llega, las sigue poniendo', async () => {
      hibrida.destruir();
      montar({ lamina: async () => ({ width: 10, height: 10 }), trozo: async () => {} });
      Object.assign(pintor, { conRelieve: true, moverMandos(v) { this.movidos = v; } });
      salida().insertAdjacentHTML('beforeend', '<div class="output-channel-module"><div class="knob"><input class="output-channel__slider" type="range" min="0" max="10" value="0"><span class="output-channel__value"></span></div></div>');
      const asas = () => [!pintor.mandos.asa[0].aparte, fotografiado.get('panel-output').querySelector('.output-channel__slider').style.visibility !== 'hidden'];
      const fotos = () => gordo.filter(x => x === 'foto panel-output').length;
      const correr = async (valor) => {
        salida().querySelector('.output-channel__slider').value = valor;
        salida().querySelector('.output-channel__value').textContent = valor;
        await espera(0);
      };
      hibrida.pintada(lejos);
      await quieta();
      assert.deepEqual(asas(), [false, false]);
      let antes = fotos();
      await correr(4);
      await quieta();
      assert.equal(fotos(), antes, 'inclinado, se corre en el relieve');

      estadoMueble.setAplanado(1);
      hibrida.pintada({ ...lejos, x: 1 });
      assert.equal(relieve().length, 1, 'hasta que llega la foto');
      assert.ok(relieve()[0][1] < 0.001, 'sin sobresalir');
      await quieta();
      assert.equal(fotos(), antes + 1, 'una, y sin que se mueva nada');
      assert.deepEqual(asas(), [true, true]);
      assert.equal(enTextura(), sitio(4));
      assert.deepEqual(relieve(), []);

      // De vuelta vale la que hay; al primer fader, la entera, sin asas: un trozo dejaría las de los otros
      estadoMueble.setAplanado(0);
      hibrida.pintada({ ...lejos, x: 2 });
      await quieta();
      assert.equal(fotos(), antes + 1);
      await correr(7);
      await quieta();
      assert.equal(fotos(), antes + 2);
      assert.ok(!gordo.some(x => x.startsWith('trozo panel-output')));
      assert.deepEqual(asas(), [false, false]);
    });

    it('sin textura no hay relieve, y se ve vivo aunque esté inclinado', async () => {
      pintor.texturas.delete('panel-output');
      hibrida.pintada({ ...lejos, x: 5 });
      assert.deepEqual([vivos(), relieve()], [['panel-output'], []]);
    });

    it('con un trozo de la textura, solo los mandos de ese trozo', async () => {
      hibrida.destruir();
      montar({ trozo: async () => {} });
      ponerDeslizador();
      const medir = (el, x, y, w, h) => { el.getBoundingClientRect = () => ({ left: x, top: y, right: x + w, bottom: y + h, width: w, height: h }); };
      for (const k of ['offsetWidth', 'offsetHeight']) Object.defineProperty(salida(), k, { value: 760, configurable: true });
      medir(salida(), 0, 0, 760, 760);
      const mando = salida().querySelector('.mando');
      medir(mando, 60, 580, 40, 160);
      hibrida.pintada(lejos);
      estadoMueble.setAplanado(1);
      await mover(cercaDe('panel-output'));
      await quieta();
      assert.equal(enTextura(), sitio(0));
      deslizar(6);
      await espera(0);
      await quieta();
      assert.deepEqual(gordo.slice(-2), ['poner panel-output 108,1148', 'mandos']);
      assert.equal(enTextura(), sitio(6));
      // El trozo de otra cosa no trae el deslizador, que se ha movido sin que salga en él
      medir(mando, 400, 100, 40, 40);
      deslizar(9);
      await espera(0);
      await quieta();
      assert.equal(enTextura(), sitio(6));
    });
  });

  it('sin el contexto WebGL, todo vivo como antes; al recuperarlo, texturas nuevas', async () => {
    const antes = gordo.length;
    pintor.perder();
    assert.equal(mod.hibridaActiva(), false);
    assert.deepEqual(vivos(), IDS);
    assert.equal(piezasEnHtml(), true);
    assert.equal(outer.classList.contains('con-hibrida'), false);
    assert.equal(avisos.cambiar, 1);
    assert.equal(hibrida.pintada({ ...lejos, x: 9 }), false);
    pintor.recuperar();
    assert.equal(mod.hibridaActiva(), true);
    await quieta();
    assert.deepEqual(vivos(), []);
    assert.equal(gordo.slice(antes).filter(g => g.startsWith('foto')).length, IDS.length);
  });

  it('una instantánea que acaba en el modo Ventanas se sube al volver, aunque la vista no se mueva', async () => {
    hibrida.destruir();
    montar({ lento: 60 });
    hibrida.pintada(lejos);
    await quieta();
    document.querySelector('#panel-1 .mando').setAttribute('data-valor', '3');
    await hasta(() => gordo.at(-1) === 'foto panel-1', 'la foto del panel 1');
    estadoMueble.setModoTrabajo('pip');
    hibrida.actualizar();
    await espera(150);
    assert.equal(gordo.at(-1), 'foto panel-1', 'en ese modo no se sube nada');
    estadoMueble.setModoTrabajo('zoom');
    hibrida.actualizar();
    hibrida.pintada(lejos);
    await quieta();
    assert.equal(gordo.at(-1), 'textura panel-1');
  });

  it('en el modo Ventanas se quita y deja todo vivo', () => {
    estadoMueble.setModoTrabajo('pip');
    hibrida.actualizar();
    assert.deepEqual(vivos(), IDS);
    assert.equal(piezasEnHtml(), true);
    assert.equal(outer.classList.contains('con-hibrida'), false);
  });

  // ── Lo nítido tras un zoom (ESTUDIO.md, «Quinta vuelta») ──
  const recortados = () => IDS.filter(id => [...document.getElementById(id).children].some(e => e.style.clipPath));
  const conTelon = () => outer.classList.contains('con-telon');
  /** Un zoom hasta el panel 3, ya parado y preparado, pero sin lo nítido. */
  async function recienAmpliado(ancho = 700) {
    estadoMueble.setAplanado(1);
    const v = cercaDe('panel-3', ancho);
    await mover(v);
    await hasta(() => con('en-pausa').includes('panel-3'), 'preparado');
    return v;
  }

  it('tras un zoom, lo nítido espera; y mientras, los mandos ya reciben el toque', async () => {
    const antes = marcas;
    await recienAmpliado();
    const t = performance.now();
    assert.ok(!con('en-lienzo').includes('panel-3'), 'con content-visibility, sus mandos no oyen el toque');
    assert.deepEqual([vivos(), conTelon(), piezasEnHtml(), marcas], [[], false, false, antes]);
    await hasta(conTelon, 'el telón');
    assert.ok(performance.now() - t > (mod.NITIDO_MS - mod.REPOSO_MS) / 2, 'no justo al parar');
    await quieta();
    assert.deepEqual([vivos(), conTelon(), piezasEnHtml()], [['panel-3'], false, true]);
  });

  it('por bandas: otra no se manda hasta que la tarjeta acaba con la anterior, y el telón no se va antes', async () => {
    await recienAmpliado();
    pintor.ocupada = true;
    const antes = marcas;
    await hasta(() => marcas > antes, 'la primera banda');
    const recorte = () => document.querySelector('#panel-3 .mando').style.clipPath;
    const primera = recorte();
    assert.match(primera, /^inset/);
    await espera(250);
    assert.deepEqual([marcas, recorte(), conTelon(), piezasEnHtml()], [antes + 1, primera, true, false]);
    pintor.ocupada = false;
    await quieta();
    await hasta(() => !recortados().length, 'todo descubierto');
    assert.ok(marcas - antes >= 2, 'en más de una tanda');
    assert.equal(conTelon(), false);
    assert.deepEqual(gordo.filter(g => g === 'foto panel-3').length, 1, 'recortar no es un cambio del panel');
  });

  it('el panel va ampliado en el mueble, y las bandas descubren justo lo que se ve de él', async () => {
    const p = document.getElementById('panel-3');
    const mando = p.querySelector('.mando');
    const lado = 600;
    for (const el of [p, mando]) Object.defineProperty(el, 'offsetHeight', { value: lado, configurable: true });
    const v = await recienAmpliado(3000);
    pintor.ocupada = true;
    const antes = marcas;
    await hasta(() => marcas > antes, 'la primera banda');
    const caja = estadoMueble.geometriaVista().g.huecos['panel-3'];
    const seVeDesde = (-v.y / v.s - caja.y) * lado / caja.alto;
    assert.ok(seVeDesde > 100 && caja.alto > lado, 'sale por arriba y va ampliado');
    assert.ok(Math.abs(parseFloat(mando.style.clipPath.slice(6)) - seVeDesde) < 0.1, `${mando.style.clipPath} y se ve desde ${seVeDesde}`);
    pintor.ocupada = false;
    await quieta();
    await hasta(() => !recortados().length, 'todo descubierto');
  });

  it('otro zoom con el telón puesto lo quita en el acto, sin esperar a la tarjeta', async () => {
    const v = await recienAmpliado();
    pintor.ocupada = true;
    await hasta(conTelon, 'el telón');
    hibrida.pintada({ ...v, s: v.s * 1.1 });
    assert.deepEqual([conTelon(), vivos(), con('en-lienzo'), recortados()], [false, [], IDS, []]);
    const antes = marcas;
    await espera(100);
    assert.equal(marcas, antes, 'lo que quedaba del zoom de antes no sigue');
    pintor.ocupada = false;
    await quieta();
    assert.ok(vivos().includes('panel-3'));
  });

  it('un dedo posado para las bandas; al levantarlo siguen, pasada la ventana del doble toque, y nada sale de golpe', async () => {
    await recienAmpliado();
    pintor.ocupada = true;
    const antes = marcas;
    await hasta(() => marcas > antes, 'la primera banda');
    puntero('pointerdown');
    pintor.ocupada = false;
    await espera(150);
    assert.deepEqual([marcas, conTelon()], [antes + 1, true]);
    puntero('pointerup');
    await espera(mod.DOBLE_TOQUE_MS - 60);
    assert.deepEqual([marcas, conTelon(), piezasEnHtml()], [antes + 1, true, false], 'aún no: puede venir el segundo toque');
    await quieta();
    await hasta(() => !recortados().length, 'todo descubierto');
    assert.ok(marcas - antes >= 2, 'por bandas, no de golpe');
    assert.deepEqual([conTelon(), vivos(), piezasEnHtml()], [false, ['panel-3'], true]);
  });

  it('un toque antes de que llegue lo nítido no lo enseña de golpe: llega a su hora, por bandas', async () => {
    // Rematar eran, en un móvil, los paneles y las piezas del mueble de una vez: más de un segundo
    // sin que se viera girar el mando recién tocado (estudio.md del mueble)
    await recienAmpliado();
    const antes = marcas;
    puntero('pointerdown');
    puntero('pointerup');
    const t = performance.now();
    await espera(mod.DOBLE_TOQUE_MS + 30);
    assert.deepEqual([vivos(), con('en-pausa'), piezasEnHtml(), marcas], [[], ['panel-3'], false, antes], 'ni pasada la ventana del doble toque');
    await hasta(conTelon, 'el telón');
    assert.ok(performance.now() - t > mod.NITIDO_MS - 50, 'lo nítido cuenta desde el toque');
    await quieta();
    assert.deepEqual([vivos(), con('en-pausa'), conTelon()], [['panel-3'], [], false]);
  });

  it('entre los dos toques de un doble toque no sale ninguna banda: lo que va a la tarjeta espera a saber si se aleja', async () => {
    // En su móvil, la última tanda (las piezas del mueble, 50 a 80 teselas) salía entre los dos toques
    const v = await recienAmpliado();
    pintor.ocupada = true;
    const antes = marcas;
    await hasta(() => marcas > antes, 'la primera banda');
    puntero('pointerdown');
    puntero('pointerup');
    pintor.ocupada = false;
    await espera(mod.DOBLE_TOQUE_MS / 2);
    assert.deepEqual([marcas, piezasEnHtml()], [antes + 1, false], 'tras el primer toque');
    puntero('pointerdown');
    puntero('pointerup');
    await espera(mod.DOBLE_TOQUE_MS / 2);
    assert.deepEqual([marcas, piezasEnHtml()], [antes + 1, false], 'tras el segundo');
    hibrida.pintada({ ...v, s: v.s * 0.8 });
    await espera(mod.DOBLE_TOQUE_MS + 30);
    assert.deepEqual([marcas, piezasEnHtml(), vivos()], [antes + 1, false, []], 'y alejándose, nada de lo de cerca');
  });

  it('el primer toque de un doble toque no remata lo nítido: la vuelta no arranca con la tarjeta pintándolo', async () => {
    // En su móvil, rematar en el primer toque eran 50 a 150 teselas de golpe (paneles y piezas del
    // mueble a escala de cerca) y la vuelta se atascaba hasta 0,9 s (estudio.md del mueble)
    const v = await recienAmpliado();
    const nada = () => assert.deepEqual([vivos(), piezasEnHtml(), conTelon()], [[], false, false]);
    puntero('pointerdown');
    puntero('pointerup');
    await espera(mod.DOBLE_TOQUE_MS / 3);
    nada();
    puntero('pointerdown');
    puntero('pointerup');
    await espera(mod.DOBLE_TOQUE_MS / 3);
    nada();
    // El doble toque aleja: empieza el gesto, y lo nítido de cerca ya no se remata
    hibrida.pintada({ ...v, s: v.s * 0.8 });
    await espera(mod.DOBLE_TOQUE_MS + 30);
    nada();
    // Al parar, lejos, las piezas siguen en el lienzo
    hibrida.pintada(lejos);
    estadoMueble.setAplanado(0);
    hibrida.pintada({ ...lejos, x: 1 });
    await quieta();
    assert.equal(piezasEnHtml(), false);
  });

  it('si cambia algo del panel mientras espera, o con el telón, se ve en el acto: nunca lo de antes', async () => {
    for (const conEl of [false, true]) {
      const v = await recienAmpliado(conEl ? 600 : 700);
      pintor.ocupada = true;
      if (conEl) await hasta(conTelon, 'el telón');
      document.querySelector('#panel-3 .mando').setAttribute('data-valor', conEl ? '8' : '7');
      await espera(0);
      assert.deepEqual([conTelon(), vivos().includes('panel-3'), recortados()], [false, true, []]);
      pintor.ocupada = false;
      await quieta();
      hibrida.pintada({ ...v, x: v.x + 1 });
      await quieta();
    }
  });

  it('un arrastre antes de lo nítido no da por pintado lo que no lo está: vuelve a ir por bandas', async () => {
    const v = await recienAmpliado();
    const antes = marcas;
    hibrida.pintada({ ...v, x: v.x + 8 });
    assert.deepEqual(hibrida.estado().porPintar, ['panel-3']);
    await hasta(() => !hibrida.estado().moviendo, 'parada');
    assert.deepEqual([vivos(), marcas], [[], antes], 'no aparece de golpe al parar');
    await hasta(conTelon, 'el telón');
    await quieta();
    assert.deepEqual(vivos(), ['panel-3']);
  });

  describe('lo que se toca justo después de un zoom se ve ya, y solo eso', () => {
    const medir = (el, x, y, ancho) => { el.getBoundingClientRect = () => ({ left: x, top: y, right: x + ancho, bottom: y + ancho, width: ancho, height: ancho }); };
    const recorte = () => document.getElementById('panel-3').style.clipPath;
    /** El mando y lo que le rodea (MARGEN_MANDO_PX), y lo que cambia en él (el margen de las instantáneas). */
    const DEL_MANDO = 'inset(40.0px 630.0px 680.0px 90.0px)';
    const DEL_CAMBIO = 'inset(44.0px 634.0px 684.0px 94.0px)';
    let mandos, p, mando, encendido, v;
    /** Un suceso de puntero en ese elemento, con su sitio. */
    function suceso(tipo, el, { tactil = true, id = 1 } = {}) {
      const ev = new dom.window.Event(tipo, { bubbles: true });
      Object.assign(ev, { pointerId: id, pointerType: tactil ? 'touch' : 'mouse', isPrimary: true, clientX: 220, clientY: 120 });
      el.dispatchEvent(ev);
      return ev;
    }
    before(async () => { mandos = await import('../../src/assets/js/utils/mandosAlTacto.js'); });
    beforeEach(() => {
      hibrida.destruir();
      montar({ trozo: async () => {} });
      p = document.getElementById('panel-3');
      for (const k of ['offsetWidth', 'offsetHeight']) Object.defineProperty(p, k, { value: 760, configurable: true });
      medir(p, 0, 0, 1520);
      mando = p.querySelector('.mando');
      medir(mando, 200, 100, 40);
      encendido = false;
      mandos.registrarMando(mando, { encendido: () => encendido, encender: () => { encendido = true; }, apagar: () => { encendido = false; } });
      mandos.ponerArbitro(() => true);
      inner.id = 'viewportInner';
      hibrida.pintada(lejos);
    });
    afterEach(() => { delete document.elementFromPoint; mandos.ponerArbitro(() => false); });
    const ampliar = async () => { await quieta(); v = await recienAmpliado(); };
    const soloElTrozo = (cual) => assert.deepEqual(
      [recorte(), vivos(), hibrida.estado().alToque, hibrida.estado().porPintar, piezasEnHtml(), conTelon()],
      [cual, ['panel-3'], ['panel-3'], ['panel-3'], false, false]);

    it('lo que cambia en un panel preparado: vivo solo su rectángulo, sin pintar de golpe el resto; lo demás, luego, por bandas', async () => {
      await ampliar();
      const antes = marcas;
      mando.setAttribute('data-valor', '9');
      await espera(0);
      soloElTrozo(DEL_CAMBIO);
      // Sin dedo, su textura se pone al día (un trozo), y el panel vuelve a quedar preparado, entero
      await hasta(() => !hibrida.estado().alToque.length, 'la textura del trozo');
      assert.deepEqual([recorte(), vivos(), con('en-pausa'), marcas], ['', [], ['panel-3'], antes]);
      assert.ok(gordo.some(q => /^poner panel-3/.test(q)) && !gordo.slice(-3).some(q => q === 'foto panel-3'), 'con un trozo, no con una foto entera');
      await hasta(conTelon, 'el telón');
      await quieta();
      assert.deepEqual([vivos(), recorte(), piezasEnHtml()], [['panel-3'], '', true]);
    });

    it('el mando que se agarra (con el ratón, o con el dedo si ya está encendido) va vivo antes de moverse; el que no, es de la vista', async () => {
      await ampliar();
      suceso('pointerdown', mando);
      assert.deepEqual([recorte(), vivos()], ['', []], 'apagado, el dedo es de la vista');
      suceso('pointerup', mando);
      encendido = true;
      suceso('pointerdown', mando);
      soloElTrozo(DEL_MANDO);
      // Mientras se gira, sigue en su trozo: ni se remata ni salen las bandas
      mando.setAttribute('data-valor', '4');
      await espera(mod.NITIDO_MS + 100);
      soloElTrozo(DEL_MANDO);
      suceso('pointerup', mando);
      encendido = false;
      await quieta();
      assert.deepEqual([vivos(), recorte()], [['panel-3'], '']);
      // Con el ratón, al primer clic
      hibrida.pintada({ ...v, s: v.s * 1.01 });
      await hasta(() => con('en-pausa').includes('panel-3'), 'preparado otra vez');
      suceso('pointerdown', mando, { tactil: false });
      soloElTrozo(DEL_MANDO);
      suceso('pointerup', mando, { tactil: false });
      await quieta();
    });

    it('un botón apretado cuando su panel aún no oye recibe el clic, una vez; soltado fuera, no', async () => {
      await ampliar();
      let clics = 0;
      mando.addEventListener('click', () => { clics++; });
      // El navegador da el clic a lo común entre donde se apretó y donde se soltó: el panel
      const pulsar = (suelta) => {
        document.elementFromPoint = () => mando;
        suceso('pointerdown', p, { tactil: false });
        suceso('pointerup', suelta, { tactil: false });
        document.elementFromPoint = () => suelta;
        suceso('click', p, { tactil: false });
      };
      pulsar(mando);
      assert.equal(clics, 1);
      pulsar(p);
      assert.equal(clics, 1, 'soltado fuera');
      suceso('click', p, { tactil: false });
      assert.equal(clics, 1, 'y lo apretado no se guarda para otro clic');
      await quieta();
    });

    it('el mando que un toque enciende se pinta ya, en su trozo, y lo nítido espera a que se apague', async () => {
      await ampliar();
      const abajo = suceso('pointerdown', mando);
      assert.equal(mandos.repartirDedo(abajo), true);
      const arriba = suceso('pointerup', mando);
      assert.equal(mandos.levantarDedo(arriba), true);
      assert.equal(encendido, true);
      soloElTrozo(DEL_MANDO);
      await espera(mod.NITIDO_MS + mod.MANDO_MS + 100);
      assert.deepEqual([conTelon(), piezasEnHtml(), hibrida.estado().porPintar], [false, false, ['panel-3']], 'encendido, sin telón: taparía el mando');
      encendido = false;
      await hasta(conTelon, 'el telón');
      assert.deepEqual([recorte(), hibrida.estado().alToque], ['', []], 'bajo el telón ya no hace falta el trozo');
      await quieta();
      assert.deepEqual([vivos(), recorte()], [['panel-3'], '']);
    });

    it('con el telón puesto, lo que cambia lo aparta y se ve en su trozo; las bandas esperan donde estaban', async () => {
      await ampliar();
      pintor.ocupada = true;
      await hasta(conTelon, 'el telón');
      mando.setAttribute('data-valor', '8');
      await espera(0);
      assert.deepEqual([hibrida.estado().apartado, conTelon(), recorte()], ['panel-3', false, DEL_CAMBIO]);
      assert.ok(recortados().includes('panel-3') && vivos().includes('panel-3'), 'lo ya pintado no se tira');
      pintor.ocupada = false;
      await quieta();
      assert.deepEqual([vivos(), recorte(), conTelon()], [['panel-3'], '', false]);
    });

    it('un mando que se agarra bajo el telón: se ve en su trozo sin tirar las bandas, y al apagarse vuelve el telón y siguen', async () => {
      await ampliar();
      pintor.ocupada = true;
      await hasta(conTelon, 'el telón');
      const bandas = p.firstElementChild.style.clipPath;
      encendido = true;
      suceso('pointerdown', mando);
      assert.deepEqual([hibrida.estado().apartado, conTelon(), recorte()], ['panel-3', false, DEL_MANDO]);
      assert.ok(vivos().includes('panel-3') && recortados().includes('panel-3') && bandas, 'lo ya pintado no se tira');
      suceso('pointerup', mando);
      encendido = false;
      await hasta(conTelon, 'el telón otra vez');
      assert.equal(recorte(), '');
      pintor.ocupada = false;
      await hasta(() => !recortados().length, 'todo descubierto');
      assert.deepEqual([vivos(), recorte(), conTelon()], [['panel-3'], '', false]);
    });

    it('un mando que se toca con el telón aún puesto y el mueble ya en HTML: el mueble se esconde, que taparía el lienzo, y vuelve al apagarse', async () => {
      await ampliar();
      await hasta(conTelon, 'el telón');
      // Lo último de la cola, el mueble, ya mandado a la tarjeta, que aún no ha acabado con él
      await hasta(() => { pintor.ocupada = piezasEnHtml(); return pintor.ocupada; }, 'el mueble en HTML');
      assert.equal(conTelon(), true, 'con el telón todavía encima');
      encendido = true;
      suceso('pointerdown', mando);
      assert.deepEqual([hibrida.estado().apartado, conTelon(), recorte()], ['panel-3', false, DEL_MANDO]);
      assert.equal(piezasEnHtml(), false, 'si no, el resto del panel se ve negro: el fondo del mueble');
      suceso('pointerup', mando);
      await espera(mod.MANDO_MS * 2);
      assert.deepEqual([conTelon(), piezasEnHtml()], [false, false], 'mientras siga encendido');
      encendido = false;
      pintor.ocupada = false;
      await quieta();
      assert.deepEqual([vivos(), recorte(), conTelon(), piezasEnHtml()], [['panel-3'], '', false, true]);
    });

    it('si no se sabe dónde está lo que ha cambiado, todo de una vez: nunca lo de antes', async () => {
      await ampliar();
      medir(mando, 0, 0, 0);
      mando.setAttribute('data-valor', '9');
      await espera(0);
      assert.deepEqual([recorte(), vivos(), piezasEnHtml(), hibrida.estado().alToque], ['', ['panel-3'], true, []]);
    });

    it('un dedo que cae con la vista ya quieta, antes de darla por parada: su panel se prepara ahí mismo y el toque enciende el mando', async () => {
      await quieta();
      estadoMueble.setAplanado(1);
      v = cercaDe('panel-3');
      await mover(v);
      document.elementFromPoint = () => mando;
      // Recién movida, no: sería del gesto
      let abajo = suceso('pointerdown', p);
      assert.equal(mandos.loTocado(abajo), p);
      assert.ok(con('en-lienzo').includes('panel-3'));
      suceso('pointerup', p);
      await espera(mod.QUIETA_MS + 10);
      assert.deepEqual([hibrida.estado().moviendo, con('en-lienzo').includes('panel-3')], [true, true], 'aún no se ha dado por parada');
      abajo = suceso('pointerdown', p);
      assert.equal(mandos.loTocado(abajo), mando, 'lo que hay bajo el dedo, no el panel');
      assert.deepEqual([con('en-lienzo').includes('panel-3'), con('en-pausa')], [false, ['panel-3']], 'preparado: oye, y no se pinta');
      assert.equal(mandos.repartirDedo(abajo), true);
      const arriba = suceso('pointerup', p);
      assert.equal(mandos.levantarDedo(arriba), true);
      assert.equal(encendido, true, 'el toque no se pierde');
      assert.deepEqual([recorte(), vivos()], [DEL_MANDO, ['panel-3']]);
      await hasta(() => !hibrida.estado().moviendo, 'parada');
      assert.deepEqual([recorte(), vivos(), piezasEnHtml()], [DEL_MANDO, ['panel-3'], false], 'al parar sigue en su trozo');
      encendido = false;
      await quieta();
      assert.deepEqual([vivos(), recorte()], [['panel-3'], '']);
    });

    it('si el dedo que cayó era de un gesto y la vista sigue, lo preparado vuelve al lienzo', async () => {
      await quieta();
      estadoMueble.setAplanado(1);
      v = cercaDe('panel-3');
      await mover(v);
      await espera(mod.QUIETA_MS + 10);
      document.elementFromPoint = () => mando;
      suceso('pointerdown', p);
      assert.deepEqual(con('en-pausa'), ['panel-3']);
      hibrida.pintada({ ...v, x: v.x + 12 });
      assert.deepEqual([con('en-pausa'), con('en-lienzo').includes('panel-3'), vivos()], [[], true, []]);
      suceso('pointerup', p);
      await quieta();
    });

    it('fuera del trozo el panel no recibe los toques: se mira qué hay debajo, y con la textura al día el trozo se quita', async () => {
      await ampliar();
      encendido = true;
      suceso('pointerdown', mando);
      suceso('pointerup', mando);
      soloElTrozo(DEL_MANDO);
      const otro = p.appendChild(document.createElement('button'));
      await espera(0);
      medir(otro, 900, 900, 40);
      p.getBoundingClientRect = () => ({ left: 0, top: 0, right: 1520, bottom: 1520, width: 1520, height: 1520 });
      document.elementFromPoint = () => otro;
      // El toque cae fuera del recorte: el suceso llega a la vista, no al panel
      const abajo = suceso('pointerdown', inner);
      assert.equal(mandos.loTocado(abajo), otro);
      suceso('pointerup', inner);
      encendido = false;
      await quieta();
      assert.deepEqual([vivos(), recorte()], [['panel-3'], '']);
    });
  });

  it('un panel que se saca a su ventana a medio descubrir no se lleva el recorte', async () => {
    await recienAmpliado();
    pintor.ocupada = true;
    await hasta(() => recortados().length, 'recortado');
    const p = document.getElementById('panel-3');
    document.body.appendChild(p);
    window.dispatchEvent(new dom.window.CustomEvent('pip:opening', { detail: { panelId: 'panel-3' } }));
    await espera(30);
    assert.ok(![...p.children].some(e => e.style.clipPath));
    pintor.ocupada = false;
  });

  it('avisa de cuánto tarda lo vivo al parar (para el contador)', async () => {
    const dichos = [];
    hibrida.escuchar('vivo', d => dichos.push(d));
    estadoMueble.setAplanado(1);
    await mover(cercaDe('panel-3'));
    await quieta();
    assert.equal(dichos.length, 1);
    assert.ok(dichos[0].paneles >= 1 && dichos[0].ms >= 0);
    assert.ok(dichos[0].tandas >= 1 && dichos[0].mayor > 0, 'y en cuántas tandas');
  });
});

describe('Vista híbrida: un mando que gira mientras otro espera su trozo de foto', () => {
  afterEach(() => hibrida?.destruir());

  it('no mete fotogramas; con el dedo puesto, que tiene la tanda parada, sí: es lo que se está tocando', async () => {
    estadoMueble.setModoTrabajo('zoom');
    estadoMueble.setVistaGeneral('mueble');
    estadoMueble.setAplanado(0);
    let soltar = null, lento = false;
    montar({
      lamina: async () => ({ width: 10, height: 10 }),
      trozo: async () => { if (lento) await new Promise(r => { soltar = r; }); },
      conMandos: (p) => {
        if (p.id !== 'panel-1') {
          p.getBoundingClientRect = () => ({ left: 0, top: 0, right: 380, bottom: 380, width: 380, height: 380 });
          return;
        }
        Object.defineProperty(p, 'offsetHeight', { value: 760, configurable: true });
        p.insertAdjacentHTML('beforeend', '<div class="knob"><div class="knob-inner"><svg></svg></div></div>'.repeat(2));
        p.querySelectorAll('.knob').forEach((k, i) => { for (const el of [k, ...k.querySelectorAll('*')]) el.getBoundingClientRect = () => ({ left: 20, top: 100 + 100 * i, right: 40, bottom: 120 + 100 * i, width: 20, height: 20 }); });
      }
    });
    hibrida.pintada(lejos);
    await quieta();
    await hasta(() => hibrida.girando.lamina, 'la lámina');
    const giran = [...document.querySelectorAll('#panel-1 .knob-inner')];
    pintor.componer = (id) => pintor.texturas.set(id, 0);
    let grados = 0;
    const girar = async (n, veces) => { for (let i = 0; i < veces; i++) { giran[n].style.transform = `rotate(${++grados}deg)`; await espera(40); } };
    await girar(0, 3);
    await hasta(() => hibrida.girando.cuantos().sueltos === 1, 'el primero, aparte');
    await espera(400);
    lento = true;
    await girar(1, 3);
    await hasta(() => soltar, 'el trozo del segundo, haciéndose');
    await girar(0, 1);
    await espera(350);
    let antes = pintados.length;
    await girar(0, 4);
    assert.ok(pintados.length - antes <= 1, `${pintados.length - antes} fotogramas delante del trozo`);
    puntero('pointerdown');
    antes = pintados.length;
    await girar(0, 4);
    assert.ok(pintados.length - antes >= 4, `${pintados.length - antes} fotogramas de cuatro giros con el dedo puesto`);
    puntero('pointerup');
    lento = false;
    soltar();
    await hasta(() => hibrida.girando.cuantos().sueltos === 2, 'los dos, aparte');
  });
});

describe('Vista híbrida: las chapas de debajo de los mandos', () => {
  afterEach(() => hibrida?.destruir());

  it('se hacen con la página ya abierta y en un rato libre, y con ellas un mando se pinta al segundo cambio', async () => {
    estadoMueble.setModoTrabajo('zoom');
    estadoMueble.setVistaGeneral('mueble');
    estadoMueble.setAplanado(0);
    const crear = document.createElement;
    document.createElement = function (que, ...x) {
      const el = crear.call(document, que, ...x);
      if (que === 'canvas') el.getContext = () => ({ drawImage() {}, putImageData() {}, getImageData: (_x, _y, width, height) => ({ width, height, data: new Uint8ClampedArray(width * height * 4) }) });
      return el;
    };
    try {
      montar({
        cargando: true,
        lamina: async () => ({ width: 10, height: 10 }),
        trozo: async () => {},
        conMandos: (p) => {
          p.getBoundingClientRect = () => ({ left: 0, top: 0, right: 380, bottom: 380, width: 380, height: 380 });
          if (p.id !== 'panel-1') return;
          for (const q of ['offsetWidth', 'offsetHeight']) Object.defineProperty(p, q, { value: 760, configurable: true });
          p.insertAdjacentHTML('beforeend', '<div class="knob"><div class="knob-inner"><svg></svg></div></div>');
          for (const el of p.querySelectorAll('.knob, .knob *')) el.getBoundingClientRect = () => ({ left: 20, top: 100, right: 40, bottom: 120, width: 20, height: 20 });
        }
      });
      hibrida.pintada(lejos);
      await quieta();
      await hasta(() => hibrida.girando.lamina, 'la lámina');
      await espera(700);
      assert.equal(hibrida.girando.cuantos().chapas, 0, 'abriendo la página no');
      window.synthEscenaLista = 'lista';
      document.dispatchEvent(new CustomEvent('synth:escenaLista'));
      await hasta(() => hibrida.girando.cuantos().chapas === 1, 'la chapa');
      assert.ok(pintor.texturas.has('chapas-panel-1'));
      pintor.componer = (id) => pintor.texturas.set(id, 0);
      await quieta();
      const gira = document.querySelector('#panel-1 .knob-inner');
      const van = gordo.length;
      for (const a of [1, 2]) { gira.style.transform = `rotate(${a}deg)`; await espera(0); }
      assert.equal(hibrida.girando.cuantos().sueltos, 1, 'ya, sin esperar a nada');
      await espera(400);
      assert.deepEqual(gordo.slice(van).filter(x => /foto|poner/.test(x)), [], 'y sin foto');
    } finally { document.createElement = crear; }
  });
});

describe('Vista híbrida: cuándo no la hay', () => {
  it('sin WebGL, null: se sigue con lo de antes', () => {
    document.body.innerHTML = '<div id="o"><div id="i"></div></div>';
    const r = mod.iniciarVistaHibrida({
      outer: document.getElementById('o'), inner: document.getElementById('i'), fondos: {}, crearPintor: () => null
    });
    assert.equal(r, null);
    assert.equal(document.getElementById('vistaHibrida'), null);
    assert.equal(mod.hibridaActiva(), false);
    assert.equal(mod.vistaPintada({ s: 1, x: 0, y: 0, w: 1, h: 1 }), false);
  });

  it('?hibrida=0 la quita y se recuerda; ?hibrida=1 la devuelve', () => {
    const almacen = dom.window.localStorage;
    almacen.clear();
    assert.equal(mod.hibridaPermitida({ busqueda: '', almacen }), true);
    assert.equal(mod.hibridaPermitida({ busqueda: '?hibrida=0', almacen }), false);
    assert.equal(mod.hibridaPermitida({ busqueda: '', almacen }), false);
    assert.equal(mod.hibridaPermitida({ busqueda: '?hibrida=1', almacen }), true);
    assert.equal(mod.hibridaPermitida({ busqueda: '', almacen }), true);
    // Sin almacenamiento, puesta
    assert.equal(mod.hibridaPermitida({ busqueda: '', almacen: null }), true);
  });
});

describe('Vista híbrida: los enganches', () => {
  const nav = leer('src/assets/js/navigation/viewportNavigation.js');
  const vista = leer('src/assets/js/ui/muebleView.js');
  const css = leer('src/assets/css/main.css');

  it('la navegación la pinta en cada fotograma, sin el lienzo 2D de fondo ni la vista lejana', () => {
    // El lienzo 2D se pintaba de negro en cada fotograma, sin ningún fondo que poner (quitado el 30-dic-2026)
    for (const [que, texto] of [['navegación', nav], ['app', leer('src/assets/js/app.js')], ['css', css]]) {
      assert.doesNotMatch(texto, /canvasBg|CanvasBg/, que);
    }
    assert.match(nav, /const nextLowZoom = pedido && !hibridaActiva\(\);/);
    assert.match(nav, /vistaPintada\(\{\s*s: scale, x: offsetX, y: offsetY, w: metrics\.outerWidth, h: metrics\.outerHeight\s*\}\)/);
  });

  it('la hoja del mueble no se toca durante el gesto: se aplaza y se pone al parar', () => {
    assert.match(vista, /if \(!ya && hibridaEnMovimiento\(\)\) \{ aplazado = true; return; \}/);
    const j = vista.indexOf('function alParar()');
    assert.match(vista.slice(j, vista.indexOf('\n}\n', j)), /if \(aplazado\) aplicarAplanado\(\{ ya: true \}\);/);
  });

  it('las instantáneas van por data: (una blob: ensucia el lienzo y WebGL la rechaza) y sin esquinas redondas', () => {
    const inst = leer('src/assets/js/utils/instantaneaPanel.js');
    // Y antes de cada paso gordo (serializar, interpretar, pintar) se puede parar
    for (const paso of ['const xhtml = new XMLSerializer()', 'try {\n        img = await cargarImagen(url)', "const lienzo = doc.createElement('canvas');"]) {
      assert.ok(inst.includes(`await esperar?.();\n    ${paso}`) || inst.includes(`await esperar?.();\n      ${paso}`), paso);
    }
    assert.match(inst, /const url = paraTextura \? await blobADataUrl\(blob\) : URL\.createObjectURL\(blob\);/);
    assert.match(inst, /const hoja = await css\(\) \+ compartirImagenes\(clon\);/, 'cada imagen, una vez, y sus reglas en la hoja');
    assert.match(inst, /if \(paraTextura\) \{[\s\S]{0,260}borderRadius = '0';\s*clon\.style\.boxShadow = 'none';/);
    assert.match(leer('src/assets/js/ui/vistaHibrida.js'), /paraTextura: true/);
  });

  it('el brillo late solo con opacidad, y el mando deja de animar su sombra', () => {
    assert.match(css, /\.brillo-mando \{[^}]*pointer-events: none;[^}]*will-change: opacity;[^}]*animation: brillo-mando-late/);
    const i = css.indexOf('@keyframes brillo-mando-late');
    assert.doesNotMatch(css.slice(i, css.indexOf('\n}', i)), /shadow|transform|filter/);
    assert.match(css, /\.knob\.brillo-aparte,[^{]*slider-shell,[^{]*joystick-pad\.brillo-aparte,[^{]*\.pin-btn\.brillo-aparte \{\s*animation: none !important;/);
    for (const [f, n] of [['ui/knob.js', 2], ['modules/outputChannel.js', 2], ['panelAssembler.js', 1], ['ui/matrixTooltip.js', 3]]) {
      const js = leer(`src/assets/js/${f}`);
      assert.equal((js.match(/iluminar\(/g) || []).length, n, f);
      assert.match(js, /\nimport \{ iluminar \} from '[./a-z]+brilloMando\.js';/, f);
    }
  });

  it('en modo rendimiento el mando encendido también se distingue (antes, nada: su brillo era solo una animación)', () => {
    for (const [sel, sombra] of [['\\.knob\\.is-tooltip-active', 'knob'], ['\\.output-channel__slider-wrap\\.is-tooltip-active', 'slider'],
      ['\\.panel7-joystick-pad\\.is-tooltip-active', 'pad'], ['\\.pin-btn\\.is-tooltip-target', 'pin']]) {
      assert.match(css, new RegExp(`html:not\\(\\.glow-disabled\\) body\\.render-performance [^{]*${sel}[^{]*\\{\\s*box-shadow: var\\(--glow-${sombra}-shadow\\);`), sel);
    }
    assert.match(css, /body\.render-performance \.brillo-mando \{\s*animation: none;/);
  });

  it('en modo rendimiento la vista conserva su capa: sin ella, un panel vivo se repinta entero en cada fotograma del arrastre', () => {
    const quitan = [...css.matchAll(/([^{}]*#viewportInner[^{}]*)\{[^}]*will-change: auto/g)].map(m => m[1].replace(/\/\*[\s\S]*?\*\//g, '').trim());
    assert.deepEqual(quitan, ['body.render-performance #viewportOuter:not(.con-hibrida) > #viewportInner']);
  });

  it('el contador dice qué versión se está probando', () => {
    assert.match(leer('src/assets/js/ui/contadorVista.js'), /const lineas = \[cabecera\(\), `versión \$\{VERSION\}`/);
  });

  it('el lienzo va debajo de lo vivo, sin recibir toques, y solo-lienzo esconde las piezas', () => {
    assert.match(css, /#vistaHibrida \{[^}]*display: none;[^}]*z-index: 0;[^}]*pointer-events: none;/);
    assert.match(css, /#viewportOuter\.con-hibrida > #vistaHibrida \{\s*display: block;/);
    // El telón, encima y un pelo transparente: opaco, el navegador pinta lo tapado cuando quiere
    assert.match(css, /#viewportOuter\.con-hibrida\.con-telon > #vistaHibrida \{\s*z-index: 2;\s*opacity: 0\.999;/);
    // Con opacidad y en su propia capa: con visibility, la tarjeta las vuelve a pintar al parar
    assert.match(css, /#viewportInner\.solo-lienzo > \.mueble-pieza,\s*[^{]*\.panel\.en-pausa \{\s*opacity: 0 !important;\s*\}/);
    assert.match(css, /\.con-hibrida > #viewportInner > \.mueble-pieza,\s*[^{]*\.con-hibrida > #viewportInner > \.panel \{\s*will-change: opacity;/);
    assert.match(leer('src/assets/js/utils/instantaneaPanel.js'), /clon\.classList\.remove\('en-lienzo', 'en-pausa'\)/);
  });
});
