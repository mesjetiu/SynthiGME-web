/** La medida de una demo en un móvil: cuándo no vale, y que la página no ve ni toca lo guardado por la web. */
import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import { resumen } from '../../design/coste/demo_en_movil.mjs';
import { APARTE } from '../../design/coste/aparato_android.mjs';

const DEMO = { partes: 2, duracion: 4000 };
/** Cuatro segundos, dos por parte, con un hueco de 100 ms en la segunda; al final ya está parada. */
const pasada = () => [0, 1, 2, 3, 4].map(t => ({ t, reloj: t > 2 ? t - 0.1 : t, huecos: t > 2 ? 1 : 0, mudo: t > 2 ? 0.1 : 0, parte: t === 4 ? 0 : t < 2 ? 1 : 2, estado: t === 4 ? 'parado' : 'sonando', va: t === 4 ? 0 : 1000 * t, tapada: false, audio: 'running' }));

describe('una demo entera en un móvil', () => {
  it('cuenta cada parte y el total, sin perder nada entre parte y parte', () => {
    const r = resumen(pasada(), DEMO);
    assert.equal(r.falla, null);
    assert.deepEqual(r.partes, [{ parte: 1, segundos: 2, huecos: 0, mudo: 0, reloj: 100 }, { parte: 2, segundos: 2, huecos: 1, mudo: 100, reloj: 95 }]);
    assert.deepEqual(r.entera, { segundos: 4, huecos: 1, mudo: 100, reloj: 97.5 });
  });

  it('no vale sin la cuenta de huecos, tapada, parada antes, en pausa, vuelta atrás o con el sonido parado', () => {
    const falla = (f) => resumen(f(pasada()), DEMO).falla;
    assert.match(falla(m => m.map(x => ({ ...x, huecos: null, mudo: null }))), /no da la cuenta de huecos/);
    assert.match(falla(m => m.map(x => ({ ...x, tapada: x.t > 2 }))), /tapado/);
    assert.match(falla(m => m.slice(0, 3)), /se ha quedado/);
    assert.match(falla(m => [...m.slice(0, 2), m[4]].map((x, i) => ({ ...x, t: i }))), /se ha quedado/);
    assert.match(falla(m => m.map(x => (x.t === 4 ? { ...x, estado: 'pausa' } : x))), /se ha quedado/);
    assert.match(falla(m => m.map(x => (x.t === 3 ? { ...x, va: 500 } : x))), /atrás/);
    assert.match(falla(m => m.map(x => (x.t === 2 ? { ...x, audio: 'suspended' } : x))), /parado/);
  });
});

describe('la página que mide', () => {
  it('lee y escribe en un localStorage y una base de datos que no son los de la web', () => {
    const abiertas = [], suyo = new Map([['synthigme-latency-mode', '0.2']]);
    class IDBFactory { open(nombre) { abiertas.push(nombre); return new EventTarget(); } }
    const window = { localStorage: { getItem: (k) => suyo.get(k) ?? null, setItem: (k, v) => suyo.set(k, v), clear: () => suyo.clear() } }; window.top = window;
    const c = vm.createContext({ window, document: { addEventListener() {} }, IDBFactory, setInterval() {} });
    vm.runInContext(`(${APARTE})({ 'synthigme-language': 'es' }, 'aparte')`, c);
    assert.equal(window.localStorage.getItem('synthigme-latency-mode'), null);
    assert.equal(window.localStorage.getItem('synthigme-language'), 'es');
    window.localStorage.setItem('synthigme-latency-mode', '0.1'); window.localStorage.clear();
    new IDBFactory().open('synthigme-patches', 1);
    assert.deepEqual([...suyo], [['synthigme-latency-mode', '0.2']]);
    assert.deepEqual(abiertas, ['aparte']);
  });
});
