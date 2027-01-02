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
const { crearMandosQueGiran, REPOSO_MS, LAMINA_MANDOS, COMPUESTOS, CHAPA_VIEJA_MS, chapasDe } = await import('../../src/assets/js/ui/mandosQueGiran.js');
const { Knob } = await import('../../src/assets/js/ui/knob.js');

const medir = (el, x, y, w, h) => { el.getBoundingClientRect = () => ({ left: x, top: y, right: x + w, bottom: y + h, width: w, height: h }); };
const pausa = (ms) => new Promise(r => setTimeout(r, ms));
const MANDO = '<div class="gould-knob"><div class="knob knob--svg"><div class="knob-inner" style="transform: rotate(150deg)"><svg id="n"></svg></div><div class="knob-center"></div></div><div class="knob-value"></div></div>';
/** El panel 7: sus mandos no se pintan aparte */
const PANEL_7 = `<div id="panel-output" class="panel">${MANDO}<div class="fader" role="slider" aria-valuenow="0"></div></div>`;
let inst, girando, fotos, fotogramas, lejos, desfase, copias, hechos, pintor, revelado;
const girar = async (n, grados, cual = '.knob-inner') => { document.querySelectorAll(cual)[n].style.transform = `rotate(${grados}deg)`; await pausa(0); };
const escondidos = (clon) => [...clon.querySelectorAll('.knob-inner')].filter(q => q.style.visibility === 'hidden').length;
/** Pasa ese rato, sin esperarlo. */
const pasar = (ms) => { desfase += ms; };

beforeEach(async () => {
  document.body.innerHTML = `<div id="inner"><div id="panel-1" class="panel">${MANDO.repeat(12)}</div>${PANEL_7}</div><style>.esconde .knob-value { display: none }</style>`;
  const p = document.getElementById('panel-1');
  const siete = document.getElementById('panel-output');
  for (const q of ['offsetWidth', 'offsetHeight']) for (const r of [p, siete]) Object.defineProperty(r, q, { value: 760 });
  medir(p, 0, 0, 380, 380);
  for (const el of [siete, ...siete.querySelectorAll('*')]) medir(el, 400, 20, el === siete ? 380 : 20, el === siete ? 380 : 20);
  [...p.children].forEach((d, i) => { for (const el of [d, ...d.querySelectorAll('*')]) medir(el, 10 + 30 * i, 20, 20, 20); });
  [fotos, fotogramas, lejos, desfase, hechos] = [[], 0, true, 0, []];
  revelado = null;
  const tiene = new Set(['panel-1', 'panel-output']);
  pintor = {
    tiene: (id) => tiene.has(id), subir: (id) => tiene.add(id), borrar: (id) => tiene.delete(id),
    componer: (id, medidas, lista) => { tiene.add(id); hechos.push({ id, medidas, lista }); }
  };
  const fotografo = {
    async fotografiar(panel, _, { limpiar }) { const c = panel.cloneNode(true); limpiar(c); fotos.push({ entera: true, sin: escondidos(c) }); return { width: 1 }; },
    async fotografiarTrozo(panel, _, trozo, { limpiar }) { const c = panel.cloneNode(true); limpiar(c); fotos.push({ trozo, sin: escondidos(c) }); await revelado?.(); return { lienzo: { width: 1 }, x: 0, y: 0, pasos: [1] }; },
    fotografiarLamina: async (piezas, { ancho, alto }) => { copias = piezas; return { width: ancho, height: alto }; }
  };
  girando = crearMandosQueGiran({
    panel: (id) => document.getElementById(id), fotografo, escala: 2, deLejos: () => lejos, alGirar: () => fotogramas++,
    rehacer: (id, cuales) => inst.rehacerEsos(id, cuales), ahora: () => performance.now() + desfase,
    enTanda: () => inst.enTanda()
  });
  await girando.preparar(['panel-1']);
  inst = crearInstantaneas({
    ids: ['panel-1', 'panel-output'], inner: document.getElementById('inner'), activo: () => true, alPintar() {}, fotografo, aparte: girando, leer: girando.leer,
    trozos: { cuando: () => 0, poner: (id, { trozo, leido }) => girando.puesta(id, leido, trozo), puesto() {}, esperar() {} }
  });
  for (const e of inst.estado.values()) { e.sucio = false; e.cambiado.clear(); }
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
    girando.componer(pintor);
    const [chapa, gira, fijo] = hechos[0].lista;
    assert.deepEqual([chapa.de, gira.de, fijo.de], ['panel-1', LAMINA_MANDOS, LAMINA_MANDOS]);
    const dx = chapa.trozo.x * 760 - chapa.x, dy = chapa.trozo.y * 760 - chapa.y;
    assert.deepEqual({ grados: gira.giro.grados, x: gira.giro.x + dx, y: gira.giro.y + dy }, { grados: 173, x: 40, y: 60 }, 'sobre su centro, en px del panel');
    assert.equal(fijo.giro, undefined, 'el capuchón no gira');
  });

  it('se compone en la rejilla de la foto, para que al reducirse salgan los mismos bordes', async () => {
    for (const a of [151, 152, 153]) for (const n of [0, 3, 7]) await girar(n, a);
    await pausa(200);
    girando.componer(pintor);
    const { medidas, lista } = hechos[0];
    const chapas = lista.filter(q => q.fondo);
    assert.equal(chapas.length, 3);
    const entero = (v) => Math.abs(v - Math.round(v)) < 1e-9;
    for (const q of chapas) {
      for (const v of [q.x, q.y, q.trozo.x * 760, q.trozo.y * 760]) assert.ok(entero(v / 8), `${v} se sale de la rejilla`);
      assert.ok(entero(q.trozo.w * 760 - q.ancho) && q.ancho === q.alto, 'a su tamaño');
    }
    for (const v of [medidas.ancho, medidas.alto]) assert.ok(entero(v / 8), 'las medidas también, o las reducciones se corren');
    const puestos = girando.loDe('panel-1');
    assert.equal(puestos.length, 3);
    for (const q of puestos) {
      assert.equal(q.de, COMPUESTOS);
      assert.equal(q.giro, undefined, 'el giro ya va dentro');
      const suya = chapas.find(k => Math.abs(k.trozo.x * 760 - k.x - (q.x - q.trozo.x * medidas.ancho)) < 1e-6);
      assert.ok(suya, 'se pone donde estaba su chapa');
    }
  });

  it('sin girar no se vuelve a componer; con otra chapa, sí; y al acabar se suelta', async () => {
    for (const a of [151, 152, 153]) await girar(0, a);
    await pausa(200);
    for (let i = 0; i < 3; i++) girando.componer(pintor);
    assert.equal(hechos.length, 1);
    girando.puesta('panel-1', girando.leer('panel-1'));
    girando.componer(pintor);
    assert.equal(hechos.length, 2);
    pasar(REPOSO_MS);
    await pausa(REPOSO_MS / 3 + 250);
    girando.componer(pintor);
    assert.equal(pintor.tiene(COMPUESTOS), false);
  });

  it('cada copia va dentro de los suyos: el capuchón del osciloscopio salía verde', () => {
    assert.ok(copias.length);
    for (const { nodo } of copias) assert.ok(nodo.querySelector('.gould-knob .knob'), nodo.outerHTML);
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

  describe('mientras otro espera su trozo, un fotograma lo retrasaría (design/coste/LEEME.md, «IMG5»)', () => {
    let sueltan;
    /** El 0 ya gira aparte; los otros acaban de empezar, y sus trozos no salen hasta que se diga. Recién pintado. */
    async function enPlenaTanda(...otros) {
      for (const a of [151, 152, 153]) await girar(0, a);
      await pausa(200);
      sueltan = [];
      revelado = () => new Promise((bien, mal) => sueltan.push({ bien, mal }));
      for (const a of [151, 152, 153]) for (const n of otros) await girar(n, a);
      await pausa(200);
      assert.equal(sueltan.length, 1, 'el primer trozo, haciéndose');
      girando.componer(pintor);
      fotogramas = 0;
    }
    const giroPintado = () => { hechos.length = 0; girando.componer(pintor); return hechos.flatMap(h => h.lista).filter(q => q.giro).map(q => q.giro.grados); };

    it('el que ya gira no pide fotograma, salvo que lleve 300 ms sin pintarse', async () => {
      await enPlenaTanda(5);
      for (const a of [160, 161, 162]) await girar(0, a);
      assert.equal(fotogramas, 0, 'se ha metido delante del trozo');
      pasar(300);
      await girar(0, 163);
      assert.equal(fotogramas, 1);
      sueltan[0].bien();
    });

    it('lo callado sale aunque no se mueva nadie más, y una sola vez', async () => {
      await enPlenaTanda(5);
      await girar(0, 160);
      await pausa(400);
      assert.equal(fotogramas, 1, 'se ha quedado sin salir');
      assert.deepEqual(giroPintado(), [160]);
      sueltan[0].bien();
      await pausa(400);
      assert.equal(fotogramas, 1);
    });

    for (const [como, acabar] of [['acaba mal', () => sueltan[0].mal(new Error('a propósito'))], ['se cancela', () => { inst.estado.get('panel-1').deCuando = 1; sueltan[0].bien(); }]]) {
      it(`si la tanda ${como}, también; y desde ahí, un fotograma por giro`, async () => {
        await enPlenaTanda(5);
        await girar(0, 160);
        revelado = () => new Promise(() => {});
        acabar();
        await pausa(0);
        assert.equal(inst.enTanda(), false);
        await girar(0, 161);
        assert.equal(fotogramas, 1);
      });
    }

    it('el que se suelta a media tanda sale con su último giro', async () => {
      await enPlenaTanda(5, 9);
      sueltan[0].bien();
      await pausa(0);
      assert.equal(sueltan.length, 2, 'el segundo trozo, haciéndose');
      assert.equal(girando.cuantos().sueltos, 2);
      await girar(5, 170);
      assert.equal(fotogramas, 0, 'el 9 aún espera');
      await pausa(400);
      assert.equal(fotogramas, 1);
      assert.deepEqual(giroPintado(), [153, 170], 'los dos: la chapa es otra');
      sueltan[1].bien();
      await pausa(0);
      assert.equal(giroPintado().length, 3, 'y el 9, ya con ellos');
    });

    it('si nadie espera (todos vuelven a la foto), no se calla', async () => {
      await enPlenaTanda(5);
      sueltan[0].bien();
      await pausa(0);
      pasar(REPOSO_MS);
      await girar(0, 170);
      await pausa(REPOSO_MS / 3 + 200);
      assert.equal(sueltan.length, 2, 'el 5, volviendo a la foto');
      girando.componer(pintor);
      fotogramas = 0;
      await girar(0, 171);
      assert.equal(fotogramas, 1);
      sueltan[1].bien();
    });

    it('quitado todo, no pide nada', async () => {
      await enPlenaTanda(5);
      await girar(0, 160);
      girando.destruir();
      await pausa(400);
      assert.equal(fotogramas, 0);
      sueltan[0].bien();
    });
  });

  describe('con mandos de verdad (ui/knob.js), que al girar cambian también lo que dicen', () => {
    /** Uno de esos, ya puesto y con su foto hecha. */
    async function deVerdad(id, esconde) {
      const p = document.getElementById(id);
      p.classList.toggle('esconde', esconde);
      const [rootEl, innerEl, valueElement] = ['.knob', '.knob-inner', '.knob-value'].map(q => p.querySelector(q));
      const mando = new Knob(rootEl, { innerEl, valueElement, min: 0, max: 1, initial: 0.1, scaleMin: 0, scaleMax: 10, scaleDecimals: 2 });
      await pausa(300);
      fotos.length = 0;
      let v = 0.1;
      return { rootEl, valueElement, girar: async (veces) => { for (let i = 0; i < veces; i++) { mando.setValue(v += 0.01); await pausa(20); } await pausa(200); } };
    }

    it('lo que cambia sin verse no pide foto: ni su valor para quien no ve, ni el número escondido', async () => {
      const m = await deVerdad('panel-1', true);
      await m.girar(3);
      assert.equal(girando.cuantos().sueltos, 1);
      fotos.length = 0;
      const antes = m.rootEl.getAttribute('aria-valuenow');
      await m.girar(20);
      assert.deepEqual(fotos, []);
      assert.notEqual(m.rootEl.getAttribute('aria-valuenow'), antes, 'se sigue diciendo');
      assert.equal(m.valueElement.textContent, m.rootEl.getAttribute('aria-valuenow'));
    });

    it('el número que sí se ve, sí la pide', async () => {
      const m = await deVerdad('panel-1', false);
      await m.girar(3);
      assert.equal(girando.cuantos().sueltos, 1);
      fotos.length = 0;
      await m.girar(5);
      assert.ok(fotos.length > 0, 'la foto se queda con el número viejo');
    });

    it('en el panel 7, la perilla y el fader la siguen pidiendo al moverse', async () => {
      const m = await deVerdad('panel-output', true);
      await m.girar(5);
      assert.ok(fotos.length > 0, 'la perilla');
      fotos.length = 0;
      const fader = document.querySelector('.fader');
      fader.setAttribute('aria-valuenow', '5');
      await pausa(200);
      assert.deepEqual(fotos, [], 'decirlo no es moverse');
      fader.style.top = '5px';
      fader.setAttribute('aria-valuenow', '6');
      await pausa(200);
      assert.equal(fotos.length, 1, 'el fader');
    });
  });

  describe('con la chapa de debajo hecha de antemano (design/coste/LEEME.md, «IMG5»)', () => {
    let hechas, subidas, rato, crear, alHacer;
    /** Lo que hay pintado debajo: un color por columna, salvo lo que se ponga en `manchas`. */
    let manchas;
    beforeEach(async () => {
      [hechas, subidas, rato, alHacer, manchas] = [[], [], async () => true, null, new Map()];
      crear = document.createElement;
      document.createElement = function (que, ...x) {
        if (que !== 'canvas') return crear.call(document, que, ...x);
        return {
          width: 0, height: 0, getContext: () => ({
            drawImage() {}, putImageData() {},
            getImageData: (x, y, width, height) => ({ width, height, data: new Uint8ClampedArray(width * height * 4).fill(manchas.get(x) ?? 9) })
          })
        };
      };
      girando.destruir();
      inst.destruir();
      const fotografo = {
        async fotografiar(panel, _, { limpiar }) { const c = panel.cloneNode(true); limpiar(c); fotos.push({ entera: true, sin: escondidos(c) }); return { width: 1 }; },
        async fotografiarTrozo(panel, _, trozo, { limpiar }) { const c = panel.cloneNode(true); limpiar(c); fotos.push({ trozo, sin: escondidos(c) }); await revelado?.(); return { lienzo: { width: 1 }, x: 0, y: 0, pasos: [1] }; },
        fotografiarLamina: async (piezas, { ancho, alto }) => ({ width: ancho, height: alto })
      };
      girando = crearMandosQueGiran({
        panel: (id) => document.getElementById(id), fotografo, escala: 2, deLejos: () => lejos, alGirar: () => fotogramas++,
        rehacer: (id, cuales) => inst.rehacerEsos(id, cuales), ahora: () => performance.now() + desfase, enTanda: () => inst.enTanda(),
        chapas: {
          ratoLibre: () => rato(),
          async fotografiar(id, quitar) { const c = document.getElementById(id).cloneNode(true); quitar(c); hechas.push({ id, sin: escondidos(c) }); await alHacer?.(); return { width: 1520, height: 1520 }; },
          subir: (nombre, { width, height }) => { subidas.push({ nombre, width, height }); pintor.subir(nombre); },
          tiene: (nombre) => pintor.tiene(nombre), olvidar: (id, mando) => inst.olvidar(id, mando)
        }
      });
      inst = crearInstantaneas({
        ids: ['panel-1', 'panel-output'], inner: document.getElementById('inner'), activo: () => true, alPintar() {}, fotografo, aparte: girando, leer: girando.leer,
        alCambiar: (id, _, donde) => girando.tocado(id, donde),
        trozos: { cuando: () => 0, poner: (id, { trozo, leido }) => girando.puesta(id, leido, trozo), puesto() {}, esperar() {} }
      });
      for (const e of inst.estado.values()) { e.sucio = false; e.cambiado.clear(); }
    });
    afterEach(() => { document.createElement = crear; });
    const listas = async () => { await girando.preparar(['panel-1']); await pausa(5); };

    it('se hacen todas en una foto sin ningún mando, y las iguales van una vez', async () => {
      manchas.set(158, 20);                     // debajo del tercero hay otra cosa
      await listas();
      assert.deepEqual(hechas, [{ id: 'panel-1', sin: 12 }]);
      assert.equal(girando.cuantos().chapas, 12);
      const [{ nombre, width, height }] = subidas;
      assert.equal(nombre, chapasDe('panel-1'));
      // 40 de caja y uno de borde a cada lado, a dos píxeles: dos distintas
      assert.deepEqual([width, height], [512, 84]);
      assert.equal(girando.cuantos().bytesChapas, 512 * 84 * 4);
    });

    it('la chapa no pisa la caja del mando de al lado, que se quedaría sin su canto', async () => {
      // Como en el panel 3: a medio px, y uno más arriba que otro. En px del panel, el doble que aquí. Los demás, lejos
      const cajas = [[60.25, 20, 22.5, 22.5], [37.5, 32, 22.5, 22.5], [200, 100, 20, 20], [207, 120.25, 20, 20]].map(c => c.map(v => v * 2));
      const todos = [...document.querySelectorAll('#panel-1 .knob')];
      cajas.forEach(([x, y, w, h], i) => medir(todos[i], x / 2, y / 2, w / 2 - 0.00004, h / 2));
      todos.slice(4).forEach((el, i) => medir(el, 10 + 30 * i, 250, 20, 20));
      await listas();
      for (const g of [151, 152]) for (const i of [0, 1, 2, 3, 4]) await girar(i, g);
      girando.componer(pintor);
      const { lista } = hechos.at(-1);
      const chapas = lista.flatMap((q, i) => {
        if (q.de !== chapasDe('panel-1')) return [];
        const [dx, dy] = [lista[i - 1].trozo.x * 760 - lista[i - 1].x, lista[i - 1].trozo.y * 760 - lista[i - 1].y];
        return [[q.x + dx, q.y + dy, q.x + dx + q.ancho, q.y + dy + q.alto].map(v => +v.toFixed(6))];
      });
      assert.equal(chapas.length, 5);
      for (const [i, [x, y, x2, y2]] of chapas.entries()) for (const [j, [a, b, w, h]] of cajas.entries()) {
        if (i !== j) assert.ok(x >= a + w || x2 <= a || y >= b + h || y2 <= b, `la chapa ${i}, ${[x, y, x2, y2]}, entra en la caja ${j}`);
      }
      // Solo por ese lado, y hasta el píxel en que empieza el otro: entre los dos no queda nada sin tapar
      assert.deepEqual(chapas, [[120.5, 39, 167, 86], [74, 63, 120.5, 110], [399, 199, 441, 240.5], [413, 240.5, 455, 282], [19, 499, 61, 541]]);
    });

    it('al segundo cambio ya se pinta aparte, sobre su chapa, y no pide foto ninguna', async () => {
      await listas();
      await girar(0, 151);
      assert.equal(girando.cuantos().sueltos, 0, 'uno suelto es un patch');
      await girar(0, 152);
      assert.equal(girando.cuantos().sueltos, 1);
      assert.equal(fotogramas, 1, 'en el fotograma siguiente');
      girando.componer(pintor);
      const [panel, chapa, gira] = hechos[0].lista;
      assert.deepEqual([panel.de, chapa.de, gira.de], ['panel-1', chapasDe('panel-1'), LAMINA_MANDOS]);
      assert.ok(chapa.fondo, 'sustituye a la foto, que aún lleva el mando donde estaba');
      const [dx, dy] = [panel.trozo.x * 760 - panel.x, panel.trozo.y * 760 - panel.y];
      assert.deepEqual([chapa.x + dx, chapa.y + dy, chapa.ancho, chapa.alto], [19, 39, 42, 42], 'su caja y un px de borde');
      await pausa(200);
      assert.deepEqual(fotos, [], 'ni la que ya estaba pedida');
      assert.equal(inst.estado.get('panel-1').sucio, false);
    });

    it('si lo que había pedido foto era también otra cosa, la foto se hace, y sin él', async () => {
      await listas();
      document.querySelectorAll('.knob-value')[5].style.color = 'red';
      await girar(0, 151);
      await girar(0, 152);
      await pausa(200);
      assert.equal(fotos.length, 1);
      assert.ok(fotos[0].trozo.x > 100, 'solo lo otro');
    });

    it('con una foto ya sin él, se compone sobre ella; si luego sale una con él, otra vez sobre su chapa', async () => {
      await listas();
      await girar(0, 151);
      await girar(0, 152);
      const deQue = () => { girando.componer(pintor); return hechos.at(-1).lista.map(q => q.de); };
      assert.ok(deQue().includes(chapasDe('panel-1')));
      girando.puesta('panel-1', girando.leer('panel-1'));
      assert.ok(!deQue().includes(chapasDe('panel-1')));
      girando.puesta('panel-1', new Set());
      assert.ok(deQue().includes(chapasDe('panel-1')));
    });

    it('para, y vuelve a girar antes de que salga su foto: esa foto no lo deja doble', async () => {
      await listas();
      await girar(0, 151);
      await girar(0, 152);
      let soltar;
      revelado = () => new Promise(r => { soltar = r; });
      pasar(REPOSO_MS);
      await pausa(REPOSO_MS / 3 + 200);
      assert.equal(fotos.length, 1, 'la de volver');
      await girar(0, 153);
      await girar(0, 154);
      soltar();
      revelado = null;
      await pausa(200);
      assert.equal(girando.cuantos().sueltos, 1);
      assert.equal(fotos.length, 1, 'sin otra foto');
      girando.componer(pintor);
      assert.ok(hechos.at(-1).lista.some(q => q.de === chapasDe('panel-1')), 'la foto lo lleva: se tapa');
    });

    it('sin la chapa hecha, espera a su foto, como antes', async () => {
      rato = () => new Promise(() => {});
      await listas();
      for (const a of [151, 152]) await girar(0, a);
      assert.equal(girando.cuantos().sueltos, 0);
      await pausa(200);
      assert.deepEqual(fotos.map(f => f.sin), [1]);
      assert.equal(girando.cuantos().sueltos, 1);
    });

    it('si la tarjeta ha perdido las chapas, también', async () => {
      await listas();
      pintor.borrar(chapasDe('panel-1'));
      for (const a of [151, 152]) await girar(0, a);
      assert.equal(girando.cuantos().sueltos, 0);
    });

    it('lo que cambia debajo de un mando deja vieja su chapa y no las otras; un mando no toca ninguna', async () => {
      await listas();
      const debajo = document.createElement('i');
      document.querySelector('#panel-1 > div').appendChild(debajo);
      medir(debajo, 15, 25, 3, 3);
      await pausa(0);
      assert.equal(girando.cuantos().chapas, 0, 'algo nuevo, que no se sabe dónde va: todas');
      await new Promise(r => setTimeout(r, CHAPA_VIEJA_MS + 50));
      assert.equal(girando.cuantos().chapas, 12, 'y se rehacen solas, cuando se está quieto');
      assert.equal(hechas.length, 2);
      debajo.style.color = 'red';
      await pausa(0);
      assert.equal(girando.cuantos().chapas, 11);
      document.querySelectorAll('.knob')[4].style.color = 'red';
      await girar(5, 151);
      assert.equal(girando.cuantos().chapas, 11, 'los mandos no salen en ellas');
    });

    it('si eso pasa mientras se hacen, no vale la que se estaba haciendo', async () => {
      let soltar;
      const debajo = document.querySelectorAll('.knob-value')[0];
      alHacer = () => new Promise(r => { soltar = r; });
      await listas();
      debajo.style.color = 'red';
      await pausa(0);
      soltar();
      await pausa(5);
      assert.equal(girando.cuantos().chapas, 11);
    });

    it('si pasa con el mando girando sobre ella, se pide una foto sin él', async () => {
      // Más pequeño que el mando: su trozo de foto no lo abarca, y solo no bastaría
      const marco = document.createElement('b');
      marco.innerHTML = '<i></i>';
      document.querySelector('#panel-1 > div').appendChild(marco);
      const debajo = marco.firstChild;
      for (const el of [marco, debajo]) medir(el, 11, 21, 2, 2);
      await pausa(300);
      // Aquí nadie sube la entera que eso pide
      inst.estado.get('panel-1').cambiado.clear();
      fotos.length = 0;
      await listas();
      for (const a of [151, 152]) await girar(0, a);
      debajo.style.color = 'red';
      await pausa(200);
      assert.deepEqual(fotos.map(f => f.sin), [1]);
      girando.componer(pintor);
      assert.ok(!hechos.at(-1).lista.some(q => q.de === chapasDe('panel-1')), 'y desde ahí, sobre la foto');
    });

    it('si no se pueden hacer, todo va como sin ellas', async () => {
      rato = async () => { throw new Error('sin memoria'); };
      await listas();
      for (const a of [151, 152]) await girar(0, a);
      await pausa(200);
      assert.equal(girando.cuantos().sueltos, 1);
      assert.equal(fotos.length, 1);
    });
  });

  it('los mandos iguales comparten dibujo', () => assert.equal(girando.cuantos().dibujos, 2));
});
