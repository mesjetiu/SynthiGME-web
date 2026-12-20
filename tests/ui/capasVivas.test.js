/**
 * Lo que el Synthi enseña y se mueve solo, en capas encima de la foto de su panel (ui/capasVivas.js):
 * qué se pinta, dónde y con qué giro, y cuándo hace falta otro fotograma. Que se vea como en el
 * panel de verdad lo comprueba, con navegador, design/zoom-general/probar_vivo.mjs.
 */
import { describe, it, beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import { JSDOM } from 'jsdom';

const dom = new JSDOM('<!DOCTYPE html><body></body>');
global.window = dom.window;
global.document = dom.window.document;
global.localStorage = { getItem: () => null, setItem() {} };
const { crearCapasVivas, enLaEscena, esDeUnaCapa, quitarLoVivo, GIRO_MINIMO } = await import('../../src/assets/js/ui/capasVivas.js');

const medir = (el, x, y, w, h) => { el.getBoundingClientRect = () => ({ left: x, top: y, right: x + w, bottom: y + h, width: w, height: h }); };
let p, capas, avisos, aguja, segmentos;

beforeEach(async () => {
  document.body.innerHTML = `<div id="panel-4">
    <div class="voltmeter__window"><svg viewBox="0 0 73 50"><g><line class="voltmeter__needle" x1="38" y1="44.75" x2="38" y2="6.75" transform="rotate(-50, 38, 44.75)"/></g></svg></div>
    <div class="seq-7seg">${[...'abcdefg'].map(s => `<div class="seq-7seg__seg --${s}"></div>`).join('')}</div></div>`;
  p = document.getElementById('panel-4');
  Object.defineProperty(p, 'offsetWidth', { value: 760 });
  medir(p, 0, 0, 760, 760);
  medir(p.querySelector('.voltmeter__window'), 51, 184, 73, 30.5);
  medir(p.querySelector('svg'), 51, 184, 73, 50);
  medir(p.querySelector('.seq-7seg'), 300, 308, 22, 38);
  aguja = p.querySelector('.voltmeter__needle');
  segmentos = [...p.querySelectorAll('.seq-7seg__seg')];
  avisos = 0;
  capas = crearCapasVivas({ panel: (id) => document.getElementById(id), fotografo: { fotografiarLamina: async () => ({ width: 1, height: 1 }) }, alCambiar: () => avisos++ });
  await capas.preparar(['panel-4']);
  avisos = 0;
});
const cambio = (target) => capas.cambio('panel-4', [{ target }]);

describe('Capas vivas', () => {
  it('la aguja gira alrededor de su eje, y lo que asoma por debajo del cristal lo tapa el panel', () => {
    const [sprite, tapa] = capas.loDe('panel-4');
    assert.deepEqual(sprite.giro, { grados: -50, x: 89, y: 228.75 });
    assert.equal(sprite.x + sprite.ancho / 2, 89, 'centrada en su eje');
    assert.equal(tapa.de, 'panel');
    assert.equal(tapa.y, 215);
    assert.ok(tapa.y + tapa.alto >= 228.75 + 1, 'hasta pasado el eje');
    assert.equal(tapa.trozo.y, 215 / 760, 'con lo mismo que hay ahí');
  });

  it('otro fotograma solo si la aguja se ha movido lo que se ve', () => {
    capas.loDe('panel-4');
    aguja.setAttribute('transform', `rotate(${-50 + GIRO_MINIMO / 2}, 38, 44.75)`);
    cambio(aguja);
    assert.equal(avisos, 0);
    aguja.setAttribute('transform', 'rotate(-49, 38, 44.75)');
    cambio(aguja);
    assert.equal(avisos, 1);
    assert.equal(capas.loDe('panel-4')[0].giro.grados, -49);
  });

  it('de una cifra se pintan los segmentos encendidos', () => {
    const cuantos = () => capas.loDe('panel-4').filter(q => !q.giro && q.de === 'lamina').length;
    assert.equal(cuantos(), 0);
    segmentos[1].classList.add('--on');
    segmentos[2].classList.add('--on');
    cambio(segmentos[1]);
    assert.equal(avisos, 1);
    assert.equal(cuantos(), 2);
    cambio(segmentos[1]);
    assert.equal(avisos, 1, 'sin cambio, nada');
  });

  it('la copia que se fotografía va sin nada de eso, y sus cambios no son de la foto', () => {
    segmentos[0].classList.add('--on');
    const copia = p.cloneNode(true);
    quitarLoVivo(copia);
    assert.equal(copia.querySelector('.--on'), null);
    assert.equal(copia.querySelector('.voltmeter__needle').style.visibility, 'hidden');
    assert.ok(esDeUnaCapa({ target: aguja }) && esDeUnaCapa({ target: segmentos[0] }));
    assert.ok(!esDeUnaCapa({ target: p }));
  });

  it('en la escena, en el sitio de su panel y con su escala, su plano y su luz', () => {
    const [q] = enLaEscena({ id: 'panel-4', x: 1000, y: 500, w: 1520, h: 1520, plano: 'frente', luz: 0.7, alfa: 1 }, [{ de: 'lamina', x: 10, y: 20, ancho: 30, alto: 40, giro: { grados: 90, x: 15, y: 25 } }]);
    assert.deepEqual([q.x, q.y, q.w, q.h, q.plano, q.luz], [1020, 540, 60, 80, 'frente', 0.7]);
    assert.ok(Math.abs(q.giro[0]) < 1e-9 && q.giro[1] === 1);
    assert.deepEqual(q.giro.slice(2), [1030, 550]);
  });
});
