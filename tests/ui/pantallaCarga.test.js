/** Cuándo se quita la pantalla de carga: con la escena entera, ni antes ni a un tiempo fijo (ui/pantallaCarga.js). */
import { describe, it, beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { JSDOM } from 'jsdom';
import { crearPantallaCarga, FUNDIDO_MS, PARTE_ARRANQUE } from '../../src/assets/js/ui/pantallaCarga.js';
import { dibujoDeCarga, estiloDeCarga } from '../../src/assets/js/utils/dibujoCarga.js';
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
    assert.match(css, /prefers-reduced-motion: reduce\) \{\s*\.splash,\s*\.splash__escena,\s*\.splash__barra > span \{\s*animation: none;\s*transition: none/);
    assert.match(readFileSync('src/assets/js/app.js', 'utf8'), /motivo === 'atasco'\) showToast\(t\('toast\.sceneIncomplete'\)/);
  });

  it('la pregunta de restaurar la sesión sale al quitarse, también si el arranque falla', () => {
    const app = readFileSync('src/assets/js/app.js', 'utf8');
    assert.match(app, /\(arrancada \? carga\.quitarCuandoEste\(\) : carga\.quitar\('error'\)\)\.then\(alVerseLaEscena\)/);
    assert.match(app, /function alVerseLaEscena\(motivo\) \{[\s\S]{0,400}?retomarTutorial\(app\)\.catch\([^}]*aMedias \? null : app\?\.triggerRestoreLastState\?\.\(\)/,
      'salvo que haya un tutorial a medias, que ya pregunta él');
  });
});
