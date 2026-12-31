/** Un panel, por bandas que la tarjeta pueda pintar de una en una (utils/bandasPanel.js). */
import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { JSDOM } from 'jsdom';
import { bandasDePanel, crearRitmo, destaparPanel, esSoloRecorte, recortarPanel } from '../../src/assets/js/utils/bandasPanel.js';

const doc = new JSDOM('').window.document;
/** Un panel con hijos en [de dónde, cuánto de alto]. */
function panel(...hijos) {
  const p = doc.createElement('div');
  p.className = 'panel';
  for (const [offsetTop, offsetHeight] of hijos) {
    const h = doc.createElement('div');
    Object.defineProperties(h, { offsetTop: { value: offsetTop }, offsetHeight: { value: offsetHeight } });
    p.append(h);
  }
  return p;
}

describe('Bandas de un panel', () => {
  const hueco = { x: 0, y: 100, ancho: 800, alto: 800 };
  const v = { s: 1, x: 0, y: -300, w: 764, h: 320 };   // se ve de 200 a 520 del panel

  it('lo que se ve, en cuartos de ventana; luego lo de debajo y lo de encima, sin dejar huecos', () => {
    const b = bandasDePanel(hueco, v);
    const seVen = b.filter(x => x.seVe);
    assert.deepEqual(seVen.map(x => [x.desde, x.hasta]), [[200, 280], [200, 360], [200, 440], [200, 520]]);
    assert.ok(b.slice(0, 4).every(x => x.seVe), 'primero');
    let antes = { desde: 200, hasta: 200 };
    for (const x of b) {
      assert.ok(x.desde <= antes.desde && x.hasta >= antes.hasta, 'nunca vuelve a tapar');
      assert.ok((antes.desde - x.desde) + (x.hasta - antes.hasta) <= 80 + 1e-6, 'ninguna pasa de un cuarto');
      antes = x;
    }
    assert.deepEqual([antes.desde, antes.hasta], [0, 800]);
  });

  it('el panel va ampliado en el mueble: los cortes, en lo que mide por dentro', () => {
    const b = bandasDePanel(hueco, v, 400);
    assert.deepEqual(b.filter(x => x.seVe).map(x => [x.desde, x.hasta]), [[100, 140], [100, 180], [100, 220], [100, 260]]);
    assert.deepEqual([b.at(-1).desde, b.at(-1).hasta], [0, 400]);
  });

  it('estrecho en pantalla, la tarjeta usa azulejos el doble de altos: la mitad de bandas', () => {
    const lejos = { ...v, s: 0.4, y: 0 };
    assert.equal(bandasDePanel(hueco, lejos).filter(x => x.seVe).length, 2);
  });

  it('entero a la vista, no queda nada fuera', () => {
    const b = bandasDePanel(hueco, { s: 0.3, x: 0, y: 0, w: 764, h: 320 });
    assert.ok(b.length && b.every(x => x.seVe));
    assert.equal(b.at(-1).hasta, 800);
  });

  it('el recorte cuenta desde el sitio de cada hijo, y se quita del todo', () => {
    const p = panel([0, 800], [100, 300]);
    recortarPanel(p, { desde: 150, hasta: 250 });
    const bordes = [...p.children].map(e => e.style.clipPath.match(/[\d.]+/g).map(Number));
    assert.deepEqual(bordes, [[150, 0, 550, 0], [50, 0, 150, 0]]);
    destaparPanel(p);
    assert.ok([...p.children].every(e => !e.style.clipPath));
  });

  it('de las cabeceras se recortan las piezas y no la caja, que se iría debajo de los pines', () => {
    const p = panel([0, 800], [0, 800]);
    const caja = p.lastChild;
    caja.className = 'matriz-cabeceras is-fijas';
    // La franja de arriba corrida 70 px, la de la izquierda, una línea apagada
    const piezas = [...panel([0, 100], [100, 700], [0, 0]).children];
    piezas[0].style.transform = 'translate(0px, 70px)';
    caja.append(...piezas);
    recortarPanel(p, { desde: 90, hasta: 250 });
    assert.equal(caja.style.clipPath, '', 'la caja recortada es un contexto de apilado aparte');
    const recorte = (e) => e.style.clipPath.match(/-?[\d.]+/g)?.map(Number);
    assert.deepEqual(piezas.map(recorte), [[20, -20, -20, -20], [-20, -20, 550, -20], undefined]);
    assert.ok(p.firstChild.style.clipPath, 'lo demás, como siempre');
    destaparPanel(p);
    assert.ok([p.firstChild, caja, ...piezas].every(e => !e.style.clipPath));
  });

  it('recortar no es un cambio del panel; cualquier otro estilo, sí', () => {
    const p = panel([0, 10]);
    const h = p.firstChild;
    const cambio = (antes, ahora, target = h) => {
      target.setAttribute('style', ahora);
      return esSoloRecorte({ type: 'attributes', attributeName: 'style', oldValue: antes, target });
    };
    assert.ok(cambio(null, 'clip-path: inset(1px 0 2px 0);'));
    assert.ok(cambio('color: red; clip-path: inset(1px 0 2px 0);', 'color: red;'));
    assert.ok(!cambio('color: red;', 'color: blue; clip-path: inset(1px 0 2px 0);'));
    const nieto = doc.createElement('i');
    h.append(nieto);
    assert.ok(!cambio(null, 'clip-path: inset(1px 0 2px 0);', nieto), 'solo los hijos del panel');
  });
});

describe('Ritmo de las bandas', () => {
  it('empieza de una en una; si va holgada, el doble; si se alarga, la mitad', () => {
    const r = crearRitmo({ holgada: 70, larga: 110 });
    const con = (ms) => { r.anotar(ms); return r.cuantas; };
    assert.equal(r.cuantas, 1);
    assert.deepEqual([50, 50, 90, 200, 200, 200, 200].map(con), [2, 4, 4, 2, 1, 1, 1]);
  });
});
