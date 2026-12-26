/** Cuándo se quita la pantalla de carga: con la escena entera, ni antes ni a un tiempo fijo (ui/pantallaCarga.js). */
import { describe, it, beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { JSDOM } from 'jsdom';
import { crearPantallaCarga, FUNDIDO_MS, PARTE_ARRANQUE } from '../../src/assets/js/ui/pantallaCarga.js';
import { dibujoDeCarga, estiloDeCarga } from '../../src/assets/js/utils/dibujoCarga.js';
import { prepararCarga, TOPE_LISTO_MS } from '../../src/assets/js/ui/lienzoDeCarga.js';
import { crearVida, ENTRE_DOS, VOCES } from '../../src/assets/js/utils/vidaDeCarga.js';
import { calcularMueble, PANELES_PUPITRE } from '../../src/assets/js/utils/muebleGeometry.js';
import { STORAGE_KEYS } from '../../src/assets/js/utils/constants.js';

const HTML = readFileSync('src/index.html', 'utf8');
const VACIO = { listas: [], perdidas: [], paneles: { n: 0, total: 0 }, fondosAcabados: true };
const espera = (ms) => new Promise(r => setTimeout(r, ms));
/** De sobra para que se quite, si va a quitarse. */
const DE_SOBRA = FUNDIDO_MS + 250;

let doc, ventana, estado, tarjeta, senales;
beforeEach(() => {
  ventana = new JSDOM(HTML, { pretendToBeVisual: true }).window;
  doc = ventana.document;
  estado = { hechas: 0, total: 10, entera: false, ...VACIO };
  tarjeta = Promise.resolve();
  senales = [];
  doc.addEventListener('synth:escenaLista', e => senales.push(e.detail.motivo));
});
const escena = () => ({ activa: () => true, carga: () => estado, tarjetaAlDia: () => tarjeta });
const puesta = () => !!doc.getElementById('splash') && !doc.querySelector('.splash--hidden');
const barra = () => Number(doc.querySelector('.splash__barra').getAttribute('aria-valuenow'));

describe('pantalla de carga', () => {
  it('sigue puesta mientras falte algo, aunque esté todo cargado, y se quita al estar entera', async () => {
    const carga = crearPantallaCarga({ escena, doc });
    carga.arrancando(1);
    const fin = carga.quitarCuandoEste();
    await espera(DE_SOBRA);
    assert.ok(puesta());
    estado = { ...estado, hechas: 10 };
    await espera(DE_SOBRA);
    assert.ok(puesta());
    assert.deepEqual(senales, []);
    estado.entera = true;
    assert.equal(await fin, 'lista');
    assert.equal(doc.getElementById('splash'), null);
    assert.deepEqual(senales, ['lista']);
    assert.equal(ventana.synthEscenaLista, 'lista');
  });

  it('espera a que la tarjeta acabe; y si entretanto algo cambia, vuelve a esperar', async () => {
    let acabar;
    tarjeta = new Promise(r => { acabar = r; });
    estado = { ...estado, hechas: 10, entera: true };
    const fin = crearPantallaCarga({ escena, doc }).quitarCuandoEste();
    await espera(DE_SOBRA);
    assert.ok(puesta());
    estado.entera = false;
    acabar();
    await espera(DE_SOBRA);
    assert.ok(puesta());
    estado.entera = true;
    assert.equal(await fin, 'lista');
  });

  it('sin tiempo mínimo: si ya está todo, se va enseguida', async () => {
    estado = { ...estado, hechas: 10, entera: true };
    const t = performance.now();
    await crearPantallaCarga({ escena, doc }).quitarCuandoEste();
    assert.ok(performance.now() - t < FUNDIDO_MS + 300);
  });

  it('el tope cuenta lo que lleva sin avanzar, no el total', async () => {
    const atascoMs = 300;
    const fin = crearPantallaCarga({ escena, doc, atascoMs }).quitarCuandoEste();
    for (let i = 1; i <= 6; i++) { await espera(100); estado = { ...estado, hechas: i }; }
    assert.ok(puesta(), 'lleva el doble del tope, pero avanzando');
    assert.equal(await fin, 'atasco');
    assert.deepEqual(senales, ['atasco']);
  });

  it('sin WebGL, o en otro modo, se va al acabar el arranque; y si falla, también', async () => {
    assert.equal(await crearPantallaCarga({ escena: () => null, doc }).quitarCuandoEste(), 'sin-escena');
    doc = new JSDOM(HTML, { pretendToBeVisual: true }).window.document;
    assert.equal(await crearPantallaCarga({ escena: () => ({ activa: () => false }), doc }).quitarCuandoEste(), 'sin-escena');
    doc = new JSDOM(HTML, { pretendToBeVisual: true }).window.document;
    assert.equal(await crearPantallaCarga({ escena, doc }).quitar('error'), 'error');
    assert.equal(doc.getElementById('splash'), null);
  });

  it('la barra va con lo cargado y nunca retrocede', async () => {
    const carga = crearPantallaCarga({ escena, doc });
    assert.equal(barra(), 0);
    carga.arrancando(1);
    assert.equal(barra(), Math.round(PARTE_ARRANQUE * 100));
    const fin = carga.quitarCuandoEste();
    estado = { ...estado, hechas: 5 };
    await espera(100);
    assert.equal(barra(), Math.round(100 * (PARTE_ARRANQUE + (1 - PARTE_ARRANQUE) / 2)));
    estado = { ...estado, hechas: 2 };
    await espera(100);
    assert.equal(barra(), Math.round(100 * (PARTE_ARRANQUE + (1 - PARTE_ARRANQUE) / 2)));
    estado = { ...estado, hechas: 10, entera: true };
    await fin;
  });

  it('el dibujo de index.html es el de la geometría del mueble, y con otra inclinación se rehace', () => {
    const g = calcularMueble();
    assert.ok(HTML.includes(dibujoDeCarga(g)), 'node design/primera-visita/dibujo_carga.mjs');
    assert.ok(HTML.includes(`style="${estiloDeCarga(g)}"`));
    const antes = doc.querySelector('.splash__dibujo').innerHTML;
    globalThis.localStorage = { getItem: (k) => (k === STORAGE_KEYS.INCLINACION_PUPITRE ? '40' : null), setItem() {} };
    try { crearPantallaCarga({ escena, doc }); } finally { delete globalThis.localStorage; }
    assert.notEqual(doc.querySelector('.splash__dibujo').innerHTML, antes);
  });

  it('se enciende lo que ha llegado y nada más, y lo que no va a llegar se marca y se dice', async () => {
    const encendidas = () => [...doc.querySelectorAll('.lista')].map(el => el.dataset.pieza).sort();
    const paso = () => doc.querySelector('.splash__paso').textContent;
    const t = (clave, d) => (d ? `${clave} ${d.n}/${d.total}` : clave);
    const carga = crearPantallaCarga({ escena, doc, t, tardaMs: 150 });
    carga.arrancando(0.3, 'splash.panels');
    assert.equal(paso(), 'splash.panels');
    assert.deepEqual(encendidas(), []);
    estado = { ...estado, listas: [], perdidas: [], paneles: { n: 0, total: 2 }, fondosAcabados: false };
    const fin = carga.quitarCuandoEste();
    await espera(60);
    assert.equal(paso(), 'splash.room');
    estado = { ...estado, hechas: 4, listas: ['armario', 'panel-3'], paneles: { n: 1, total: 2 }, fondosAcabados: true };
    await espera(80);
    assert.deepEqual(encendidas(), ['armario', 'panel-3']);
    assert.equal(paso(), 'splash.photos 1/2');
    await espera(200);
    assert.equal(paso(), 'splash.photos 1/2. splash.slow', 'parada, lo dice');
    estado = { ...estado, hechas: 9, perdidas: [PANELES_PUPITRE[2]], paneles: { n: 2, total: 2 } };
    await espera(80);
    assert.ok(doc.querySelector(`[data-pieza="${PANELES_PUPITRE[2]}"]`).classList.contains('perdida'));
    assert.deepEqual(encendidas(), ['armario', 'panel-3']);
    assert.equal(paso(), 'splash.controls. splash.lost');
    estado = { ...estado, entera: true };
    await fin;
  });

  it('el nombre y nada más escrito de antemano; quieta con «reducir movimiento»; y si se atasca, avisa', () => {
    assert.equal(doc.querySelector('.splash__texto').textContent.trim(), 'Synthi GME');
    const css = readFileSync('src/assets/css/main.css', 'utf8');
    assert.match(css, new RegExp(`\\.splash \\{[^}]*transition: opacity ${FUNDIDO_MS / 1000}s`));
    assert.match(css, /prefers-reduced-motion: reduce\) \{\s*\.splash,\s*\.splash__escena,\s*\.splash__barra,\s*\.splash__barra::after \{\s*animation: none;\s*transition: none/);
    assert.match(readFileSync('src/assets/js/app.js', 'utf8'), /motivo === 'atasco'\) showToast\(t\('toast\.sceneIncomplete'\)/);
  });

  it('la pregunta de restaurar la sesión sale al quitarse, también si el arranque falla', () => {
    const app = readFileSync('src/assets/js/app.js', 'utf8');
    assert.match(app, /\(arrancada \? carga\.quitarCuandoEste\(\) : carga\.quitar\('error'\)\)\.then\(alVerseLaEscena\)/);
    assert.match(app, /function alVerseLaEscena\(motivo\) \{[\s\S]{0,400}?retomarTutorial\(app\)\.catch\([^}]*aMedias \? null : app\?\.triggerRestoreLastState\?\.\(\)/,
      'salvo que haya un tutorial a medias, que ya pregunta él');
  });

  describe('lo vivo', () => {
    const MEDIDAS = { u: 0.25, x: 0, y: 0, escala: 1, linea: { x: 300, y: 500, w: 400, h: 60 } };
    /** Un lienzo que apunta lo que se le pide. */
    const lienzoFalso = () => {
      const pedido = [];
      const ctx = new Proxy({ canvas: { width: 1000, height: 600 }, globalAlpha: 1 }, {
        get: (o, k) => (k in o ? o[k] : (...a) => { pedido.push([k, ...a]); return { addColorStop: (...b) => pedido.push(['addColorStop', ...b]) }; })
      });
      return { ctx, pedido };
    };
    const pintado = (vida, t) => { const { ctx, pedido } = lienzoFalso(); vida.pintar(ctx, t); return pedido; };
    /** Un worker que apunta lo que le mandan. */
    function conWorker() {
      const obreros = [];
      ventana.Worker = class { constructor(url, o) { Object.assign(this, { url, o, recibido: [] }); obreros.push(this); } postMessage(m) { this.recibido.push(m); } terminate() { this.acabado = true; } };
      ventana.HTMLCanvasElement.prototype.transferControlToOffscreen = function () { return { cedido: this }; };
      ventana.HTMLCanvasElement.prototype.getContext = () => null;
      return obreros;
    }

    it('lo pinta un worker, y la página solo le dice qué panel ha llegado de verdad, una vez, y hasta dónde va', async () => {
      const obreros = conWorker();
      const carga = crearPantallaCarga({ escena, doc });
      carga.arrancando(1);
      const fin = carga.quitarCuandoEste();
      estado = { ...estado, hechas: 3, listas: ['armario', 'panel-3'] };
      await espera(120);
      estado = { ...estado, hechas: 5, listas: ['armario', 'panel-3', 'panel-1'], perdidas: ['panel-2'] };
      await espera(120);
      estado = { ...estado, hechas: 10, entera: true };
      await fin;
      assert.equal(obreros.length, 1);
      const [{ url, recibido, acabado }] = obreros;
      assert.ok(readFileSync(`src/${url}`, 'utf8'));
      assert.deepEqual(recibido.map(m => m.panel).filter(p => VOCES[p]), ['panel-3', 'panel-1'], 'el que no llega, no se enciende');
      const partes = recibido.map(m => m.parte).filter(p => p !== undefined);
      assert.deepEqual(partes, [...partes].sort((a, b) => a - b));
      assert.equal(partes.at(-1), 1);
      assert.ok(recibido.at(-1).cierra && acabado, 'se acaba con la pantalla');
    });

    it('con «reducir movimiento», sin worker; y si el worker falla, otro lienzo, quieto', () => {
      const obreros = conWorker();
      ventana.matchMedia = () => ({ matches: true });
      crearPantallaCarga({ escena, doc });
      assert.equal(obreros.length, 0);
      doc.querySelector('.splash__lienzo').remove();
      ventana.matchMedia = () => ({ matches: false });
      crearPantallaCarga({ escena, doc });
      const cedido = doc.querySelector('.splash__lienzo');
      obreros[0].onerror({ message: 'no llega' });
      assert.ok(obreros[0].acabado);
      assert.notEqual(doc.querySelector('.splash__lienzo'), cedido);
      assert.equal(doc.querySelectorAll('.splash__lienzo').length, 1);
    });

    it('los once paneles se dibujan bien en cualquier momento, con otra inclinación también', () => {
      const ids = Object.keys(calcularMueble().huecos);
      assert.deepEqual(Object.keys(VOCES).sort(), [...ids].sort());
      for (const g of [calcularMueble(), calcularMueble({ inclinacion: 40 })]) {
        for (const quieta of [false, true]) {
          const vida = crearVida(g, { quieta });
          vida.medir(MEDIDAS);
          vida.avanzar(0.7);
          assert.equal(vida.llegar('armario'), false, 'el mueble no suena');
          ids.forEach((id, i) => assert.ok(vida.llegar(id, i * 0.1)));
          assert.equal(vida.llegar('panel-1'), false, 'una sola vez');
          for (const t of [0, 0.05, 0.5, 1, 1.7, 2.3, 9.99, 60]) {
            const mal = pintado(vida, t).filter(([, ...a]) => a.some(v => typeof v === 'number' && !Number.isFinite(v)));
            assert.deepEqual(mal, [], `a los ${t} s`);
          }
        }
      }
    });

    it('crece poco a poco desde el principio aunque los paneles lleguen todos juntos al final', () => {
      let semilla = 7;
      const vida = crearVida(calcularMueble(), { azar: () => (semilla = semilla * 16807 % 2147483647) / 2147483647 });
      vida.medir(MEDIDAS);
      vida.calentar(0, 8);
      // Lo que hay pintado, en órdenes al lienzo: a media luz, y sin que haya llegado ninguno
      const cuanto = (t) => pintado(vida, t).length;
      const pasos = [0, 0.3, 1, 2, 3, 4, 5, 6, 7].map(cuanto);
      assert.ok(pasos[1] > pasos[0], 'se mueve desde el primer instante');
      for (let i = 2; i < 8; i++) assert.ok(pasos[i] > pasos[i - 1], `se va llenando: paso ${i}, ${pasos}`);
      assert.ok(pasos[3] < pasos[8] * 0.75, 'repartido, y no de golpe');
      // Nada dice estar listo sin estarlo: la línea sigue plana
      const linea = (t) => { const p = pintado(vida, t); return p.slice(p.findLastIndex(([k]) => k === 'moveTo')).filter(([k]) => /To$/.test(k)); };
      vida.avanzar(1);
      cuanto(7.1);
      assert.ok(linea(7.9).every(([, , y]) => Math.abs(y) === 0));
      // Llegan todos a la vez: el golpe de luz del centro de cada uno, de uno en uno
      Object.keys(VOCES).forEach(id => vida.llegar(id, 8));
      const destellos = (t) => pintado(vida, t).filter(([k, , color]) => k === 'addColorStop' && color === '#fff').length;
      const siete = [8.01, 8 + 3.5 * ENTRE_DOS].map(destellos);
      assert.equal(siete[0], 5, 'el primero y los cuatro de la regleta');
      assert.equal(siete[1], 8);
      // Y si se acaba antes, no se queda nadie sin prender
      vida.cerrar(8.02);
      assert.equal(destellos(8.03), 11);
    });

    it('al paso de lo que duró la última carga, y en marcha antes que app.js', async () => {
      const obreros = conWorker();
      const guardado = new Map([[STORAGE_KEYS.LOAD_MS, '60000']]);
      Object.defineProperty(ventana, 'localStorage', { value: { getItem: k => guardado.get(k) ?? null, setItem: (k, v) => guardado.set(k, v) } });
      const antes = performance.now();
      ventana.__synthCarga = prepararCarga(doc);
      assert.ok(obreros[0].recibido[0].dura <= 20 && obreros[0].recibido[0].dura >= Math.max(0.75, 20 - antes / 1000 - 1), 'con tope');
      estado = { ...estado, entera: true };
      const carga = crearPantallaCarga({ escena, doc });
      assert.equal(obreros.length, 1, 'recoge el que ya estaba');
      await carga.quitarCuandoEste();
      delete ventana.__synthCarga;
      assert.notEqual(guardado.get(STORAGE_KEYS.LOAD_MS), '60000');
      const html = readFileSync('src/index.html', 'utf8');
      assert.ok(html.indexOf('js/carga.js') > 0 && html.indexOf('js/carga.js') < html.indexOf('js/app.js'));
      for (const f of ['src/sw.js', 'scripts/build.mjs']) assert.match(readFileSync(f, 'utf8'), /assets\/js\/carga\.js/);
    });

    it('el arranque espera a que el worker pinte, con tope: si no, no se movía nada hasta que acababa', async () => {
      const obreros = conWorker();
      const cuando = async (carga) => { const t = performance.now(); await carga.enMarcha(); return performance.now() - t; };
      let carga = crearPantallaCarga({ escena, doc });
      let libre = false;
      const enMarcha = carga.enMarcha().then(() => { libre = true; });
      await espera(60);
      assert.equal(libre, false, 'aún no ha pintado');
      obreros[0].onmessage({ data: 'listo' });
      await enMarcha;
      assert.ok(doc.getElementById('splash').classList.contains('splash--viva'));
      // Uno que no contesta nunca no se queda con la carga
      carga = crearPantallaCarga({ escena, doc });
      const tope = await cuando(carga);
      assert.ok(tope > TOPE_LISTO_MS - 100 && tope < TOPE_LISTO_MS + 300, `${tope} ms`);
      // Y roto, o quieta, no se espera a nada
      carga = crearPantallaCarga({ escena, doc });
      obreros[2].onerror({ message: 'roto' });
      assert.ok(await cuando(carga) < 100);
      // En app.js, antes de ponerse con nada de lo que tarda
      const app = readFileSync('src/assets/js/app.js', 'utf8');
      const arranque = app.slice(app.indexOf("addEventListener('DOMContentLoaded'"));
      assert.ok(arranque.indexOf('await carga.enMarcha()') > 0 && arranque.indexOf('await carga.enMarcha()') < arranque.indexOf('initI18n()'));
    });

    it('quieta no se mueve, viva sí, y cada vez es distinta', () => {
      const una = (o) => { const v = crearVida(calcularMueble(), o); v.medir(MEDIDAS); v.avanzar(0.5); v.llegar('panel-3'); v.llegar('panel-5'); return v; };
      const quieta = una({ quieta: true });
      assert.deepEqual(pintado(quieta, 1), pintado(quieta, 5));
      const viva = una();
      assert.notDeepEqual(pintado(viva, 3), pintado(viva, 3.4));
      assert.notDeepEqual(pintado(una({ quieta: true }), 1), pintado(quieta, 1));
    });

    it('la línea empieza plana, llega hasta donde va la carga y no se sale', () => {
      const vida = crearVida(calcularMueble(), { quieta: true });
      vida.medir(MEDIDAS);
      const linea = () => { const p = pintado(vida, 0); return p.slice(p.findLastIndex(([k]) => k === 'moveTo')).filter(([k]) => /To$/.test(k)); };
      vida.avanzar(0.25);
      assert.ok(linea().every(([, , y]) => Math.abs(y) === 0));
      Object.keys(VOCES).forEach(id => vida.llegar(id));
      vida.avanzar(0.75);
      const puntos = linea();
      assert.equal(puntos.at(-1)[1], 0.75 * 400 / 0.25);
      assert.ok(puntos.some(([, , y]) => Math.abs(y) > 20) && puntos.every(([, , y]) => Math.abs(y) <= 60 / 0.25 / 2));
    });

    it('no alarga la carga: en la página no se anima nada más que el punto del principio, y el worker va con lo que se guarda', () => {
      const css = readFileSync('src/assets/css/main.css', 'utf8');
      const splash = css.slice(css.indexOf('.splash {'), css.indexOf('/* Quieta: lo mismo'));
      assert.deepEqual([...splash.matchAll(/animation: (?!none)(\w+)/g)].map(m => m[1]), ['splashAparece', 'splashBarre']);
      assert.match(css, /\.splash--viva \.splash__barra::after \{ display: none/);
      assert.match(readFileSync('src/sw.js', 'utf8'), /'\.\/assets\/js\/workers\/cargaViva\.worker\.js'/);
      assert.match(readFileSync('scripts/build.mjs', 'utf8'), /assets\/js\/workers\/cargaViva\.worker\.js/);
    });
  });
});
