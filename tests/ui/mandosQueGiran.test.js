/**
 * Girar un mando no rehace su foto (ui/mandosQueGiran.js), con las fotos de verdad (ui/instantaneasPaneles.js) y un fotógrafo de
 * mentira que las cuenta. Que se vea igual lo comprueba, con navegador, design/coste/mandos_que_giran.mjs.
 */
import { describe, it, beforeEach, afterEach } from 'node:test';
import assert from 'node:assert/strict';
import { JSDOM } from 'jsdom';

const dom = new JSDOM('<!DOCTYPE html><body></body>');
for (const q of ['window', 'document', 'MutationObserver', 'getComputedStyle', 'CustomEvent']) global[q] = q === 'window' ? dom.window : dom.window[q];
global.localStorage = { getItem: () => null, setItem() {} };
const { crearInstantaneas } = await import('../../src/assets/js/ui/instantaneasPaneles.js');
const { crearMandosQueGiran, REPOSO_MS, LAMINA_MANDOS } = await import('../../src/assets/js/ui/mandosQueGiran.js');

const medir = (el, x, y, w, h) => { el.getBoundingClientRect = () => ({ left: x, top: y, right: x + w, bottom: y + h, width: w, height: h }); };
const pausa = (ms) => new Promise(r => setTimeout(r, ms));
const MANDO = '<div><div class="knob knob--svg"><div class="knob-inner" style="transform: rotate(150deg)"><svg id="n"></svg></div><div class="knob-center"></div></div></div>';
let inst, girando, fotos, fotogramas, lejos, desfase;
const girar = async (n, grados, cual = '.knob-inner') => { document.querySelectorAll(cual)[n].style.transform = `rotate(${grados}deg)`; await pausa(0); };
const escondidos = (clon) => [...clon.querySelectorAll('.knob-inner')].filter(q => q.style.visibility === 'hidden').length;
/** Pasa ese rato, sin esperarlo. */
const pasar = (ms) => { desfase += ms; };

beforeEach(async () => {
  document.body.innerHTML = `<div id="inner"><div id="panel-1" class="panel">${MANDO.repeat(12)}</div></div>`;
  const p = document.getElementById('panel-1');
  for (const q of ['offsetWidth', 'offsetHeight']) Object.defineProperty(p, q, { value: 760 });
  medir(p, 0, 0, 380, 380);
  [...p.children].forEach((d, i) => { for (const el of [d, ...d.querySelectorAll('*')]) medir(el, 10 + 30 * i, 20, 20, 20); });
  [fotos, fotogramas, lejos, desfase] = [[], 0, true, 0];
  const fotografo = {
    async fotografiar(panel, _, { limpiar }) { const c = panel.cloneNode(true); limpiar(c); fotos.push({ entera: true, sin: escondidos(c) }); return { width: 1 }; },
    async fotografiarTrozo(panel, _, trozo, { limpiar }) { const c = panel.cloneNode(true); limpiar(c); fotos.push({ trozo, sin: escondidos(c) }); return { lienzo: { width: 1 }, x: 0, y: 0, pasos: [1] }; },
    fotografiarLamina: async (piezas, { ancho, alto }) => ({ width: ancho, height: alto })
  };
  girando = crearMandosQueGiran({
    panel: (id) => document.getElementById(id), fotografo, escala: 2, deLejos: () => lejos, alGirar: () => fotogramas++,
    rehacer: (id, cuales) => inst.rehacerEsos(id, cuales), ahora: () => performance.now() + desfase
  });
  await girando.preparar(['panel-1']);
  inst = crearInstantaneas({
    ids: ['panel-1'], inner: document.getElementById('inner'), activo: () => true, alPintar() {}, fotografo, aparte: girando, leer: girando.leer,
    trozos: { cuando: () => 0, poner: (id, { trozo, leido }) => girando.puesta(id, leido, trozo), puesto() {}, esperar() {} }
  });
  inst.estado.get('panel-1').sucio = false;
  inst.estado.get('panel-1').cambiado.clear();
});
afterEach(() => { inst.destruir(); girando.destruir(); });

describe('Los mandos que giran', () => {
  it('al girar, una foto sin él; y desde ahí, ninguna por mucho que gire', async () => {
    for (const a of [151, 152, 153]) await girar(0, a);
    await pausa(200);
    assert.deepEqual(fotos.map(f => f.sin), [1], 'la que ya se pedía, y sin el mando');
    assert.equal(girando.cuantos().sueltos, 1);
    for (let a = 154; a < 174; a++) { await girar(0, a); await pausa(20); }
    await pausa(200);
    assert.equal(fotos.length, 1, 'girar ha vuelto a rehacer la foto');
    assert.equal(fotogramas, 20, 'un fotograma por giro');
    const [gira, fijo] = girando.loDe('panel-1');
    assert.equal(gira.de, LAMINA_MANDOS);
    assert.deepEqual(gira.giro, { grados: 173, x: 40, y: 60 }, 'sobre su centro, en px del panel');
    assert.equal(fijo.giro, undefined, 'el capuchón no gira');
  });

  it('cuando para, una foto con él, y deja de pintarse aparte', async () => {
    for (const a of [151, 152, 153]) await girar(0, a);
    await pausa(200);
    pasar(REPOSO_MS);
    await pausa(REPOSO_MS / 3 + 250);
    assert.deepEqual(fotos.map(f => f.sin), [1, 0]);
    assert.deepEqual(girando.loDe('panel-1'), []);
  });

  it('un patch, que cambia cada mando una vez, cuesta lo de siempre', async () => {
    for (let i = 0; i < 12; i++) await girar(i, 200);
    await pausa(200);
    assert.deepEqual(fotos, [{ entera: true, sin: 0 }]);
    assert.equal(girando.cuantos().sueltos, 0);
  });

  it('de cerca, donde se ve el panel de verdad, también', async () => {
    lejos = false;
    for (const a of [151, 152, 153]) await girar(0, a);
    await pausa(200);
    assert.deepEqual(fotos.map(f => f.sin), [0]);
  });

  it('si cambia otra cosa del mando, su color, la foto se rehace', async () => {
    for (const a of [151, 152, 153]) await girar(0, a);
    await pausa(200);
    document.querySelector('.knob-center').style.setProperty('--knob-center-color', 'red');
    await pausa(200);
    assert.equal(fotos.length, 2);
  });

  it('los mandos iguales comparten dibujo', () => assert.equal(girando.cuantos().dibujos, 2));
});
