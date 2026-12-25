/**
 * Teclas, gates y botones (core/pulsados.js): con varias manos en lo mismo se
 * pulsa con la primera y se suelta con la última.
 */
import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { Pulsados, pulsacionValida, AQUI, OSC, SESION } from '../../src/assets/js/core/pulsados.js';

function nuevo() {
  const p = new Pulsados();
  const actos = [], gestos = [], pintado = [];
  p.registrar('tecla', { pulsar: (r, v, q) => actos.push(['on', r, v, q]), soltar: (r) => actos.push(['off', r]) });
  p.registrar('boton', { pulsar: (r, _, q) => actos.push(['boton', r, q]) });
  p.alGesto((clave, accion, valor) => gestos.push([clave, accion, valor]));
  p.alCambiar((clave) => pintado.push([clave, p.deOtros(clave)]));
  return { p, actos, gestos, pintado };
}

describe('Pulsados', () => {
  it('solo cuenta como gesto lo de aquí; lo de otro se pinta', () => {
    const { p, actos, gestos, pintado } = nuevo();
    p.pulsar('tecla/upper/60', 90);
    p.soltar('tecla/upper/60');
    p.pulsar('tecla/upper/62', 50, 'sala:b');
    p.soltar('tecla/upper/62', 'sala:b');
    assert.deepEqual(actos, [['on', 'upper/60', 90, AQUI], ['off', 'upper/60'], ['on', 'upper/62', 50, 'sala:b'], ['off', 'upper/62']]);
    assert.deepEqual(gestos, [['tecla/upper/60', 'pulsar', 90], ['tecla/upper/60', 'soltar', null]]);
    assert.deepEqual(pintado, [['tecla/upper/62', true], ['tecla/upper/62', false]]);
  });

  it('dos manos en la misma tecla: no se corta hasta que la sueltan las dos', () => {
    const { p, actos } = nuevo();
    p.pulsar('tecla/lower/40', 80);
    p.pulsar('tecla/lower/40', 30, 'sala:b');
    p.soltar('tecla/lower/40');
    assert.deepEqual(actos, [['on', 'lower/40', 80, AQUI]]);
    assert.ok(p.esta('tecla/lower/40'));
    p.soltar('tecla/lower/40', 'sala:b');
    assert.deepEqual(actos.at(-1), ['off', 'lower/40']);
  });

  it('la misma mano otra vez vuelve a atacar, con su velocidad', () => {
    const { p, actos } = nuevo();
    p.pulsar('tecla/upper/60', 20);
    p.pulsar('tecla/upper/60', 120);
    assert.deepEqual(actos.map(a => a[2]), [20, 120]);
  });

  it('soltar lo que no se tiene no hace nada', () => {
    const { p, actos, gestos } = nuevo();
    p.pulsar('tecla/upper/60', 20, 'sala:b');
    p.soltar('tecla/upper/60');
    p.soltar('tecla/upper/61');
    assert.equal(actos.length, 1);
    assert.deepEqual(gestos, []);
  });

  it('un botón es un toque: ni se queda ni se suelta', () => {
    const { p, actos, gestos } = nuevo();
    p.toque('boton/stop');
    p.toque('boton/stop', 'sala:b');
    assert.deepEqual(actos, [['boton', 'stop', AQUI], ['boton', 'stop', 'sala:b']]);
    assert.deepEqual(gestos, [['boton/stop', 'toque', true]]);
    assert.equal(p.esta('boton/stop'), false);
  });

  it('quien se va lo suelta todo, y solo lo suyo', () => {
    const { p, actos } = nuevo();
    p.pulsar('tecla/upper/60', 1);
    p.pulsar('tecla/upper/60', 1, 'sala:b');
    p.pulsar('tecla/upper/64', 1, 'sala:b');
    p.pulsar('tecla/upper/67', 1, 'sala:c');
    p.soltarTodo('sala:b');
    assert.deepEqual(actos.filter(a => a[0] === 'off'), [['off', 'upper/64']]);
    assert.deepEqual(p.deAqui(), [['tecla/upper/60', 1]]);
    assert.deepEqual(p.ajenas(), ['tecla/upper/67']);
  });

  it('un acto que falla no estropea la cuenta', () => {
    const p = new Pulsados();
    p.registrar('gate', { pulsar() { throw new Error('sin audio'); } });
    assert.doesNotThrow(() => { p.pulsar('gate/1'); p.soltar('gate/1'); p.pulsar('raro/1'); });
    assert.equal(p.esta('gate/1'), false);
  });

  it('lo que llega de fuera se comprueba', () => {
    for (const [k, v] of [['tecla/upper/0', 1], ['tecla/lower/127', 127], ['gate/3', true], ['boton/testOP', true]]) assert.ok(pulsacionValida(k, v), k);
    for (const [k, v] of [['tecla/upper/128', 1], ['tecla/upper/007', 1], ['tecla/otro/60', 1], ['tecla/upper/60', 0], ['tecla/upper/60', 1.5],
      ['tecla/upper/60', true], ['gate/4', true], ['gate/1', 1], ['boton/', true], ['boton/a/b', true], [null, true], ['', true]]) {
      assert.equal(pulsacionValida(k, v), false, `${k} ${v}`);
    }
  });
});

describe('Pulsados: lo que suena, venga de quien venga', () => {
  it('con dos manos en una tecla, la primera que baja y la última que sube', () => {
    const p = new Pulsados();
    const suena = [];
    p.alSonar((...g) => suena.push(g));
    p.pulsar('tecla/upper/60', 90);
    p.pulsar('tecla/upper/60', 50, OSC);
    p.soltar('tecla/upper/60');
    assert.deepEqual(p.bajadas(), [['tecla/upper/60', 50]]);
    p.soltar('tecla/upper/60', OSC);
    p.toque('boton/stop', 'sala:x');
    assert.deepEqual(suena, [['tecla/upper/60', 90, 'aqui'], ['tecla/upper/60', null, 'osc'], ['boton/stop', true, 'sala:x']]);
  });

  it('lo de una sesión cuenta como gesto de aquí, para la sala, y se pinta', () => {
    const p = new Pulsados();
    const gestos = [];
    const pintado = [];
    p.alGesto((clave, accion, valor, quien) => gestos.push([accion, quien]));
    p.alCambiar((clave) => pintado.push(p.deOtros(clave)));
    p.pulsar('gate/1', true, SESION);
    p.soltar('gate/1', SESION);
    assert.deepEqual(gestos, [['pulsar', 'sesion'], ['soltar', 'sesion']]);
    assert.deepEqual(pintado, [true, false]);
  });
});
