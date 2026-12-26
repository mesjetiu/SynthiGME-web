/** Las últimas órdenes: qué se dice de cada clave, cómo se junta lo seguido y hasta dónde llega la lista. */
import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { leerOrden, moduloDeClave, Ordenes, TOPE } from '../../src/assets/js/estado/ordenes.js';

describe('leerOrden', () => {
  it('el módulo, por el principio de la clave', () => {
    for (const [clave, modulo] of [['osc/12/frequency', 'osc/12'], ['octava/3', 'octava'], ['envio/2/level', 'envio'], ['tecla/upper/60', 'teclado/upper'],
      ['gate/2', 'env/2'], ['boton/stop', 'secuenciador'], ['joystick/left/rangeX', 'joystick/left'], ['voltimetro/1', null], ['audio/1/2', null]]) {
      assert.equal(moduloDeClave(clave), modulo, clave);
    }
  });
  it('el mando y lo que marca, como se anuncian', () => {
    assert.deepEqual(leerOrden('osc/1/pulseWidth', 0.55, { etiqueta: 'Osc 1: Pulse shape', marca: '5.5' }), { tipo: 'mando', modulo: 'osc/1', mando: 'Pulse shape', valor: '5.5' });
    const palanca = leerOrden('teclado/upper/retrigger', 1, { etiqueta: 'Upper Keyboard: Retrigger: Key Release' });
    assert.deepEqual([palanca.mando, palanca.valor], ['Retrigger', 'Key Release']);
    assert.equal(leerOrden('osc/1/range', 'lo', { etiqueta: 'Osc 1 range' }).valor, 'Lo');
    assert.equal(leerOrden('salida/3/power', true).valor, true);
    assert.equal(leerOrden('joystick/left/x', 0.5, { etiqueta: 'Joystick L', marca: 'X 0.50, Y 0.00' }).mando, 'X');
  });
  it('teclas y botones; soltar y la nota retenida no se cuentan', () => {
    assert.equal(leerOrden('tecla/upper/61', 100).valor, 'C♯4');
    assert.equal(leerOrden('tecla/upper/61', null), null);
    assert.equal(leerOrden('gate/1', null), null);
    assert.equal(leerOrden('teclado/upper/retenida', '60'), null);
    assert.equal(leerOrden('boton/resetSequence', true).mando, 'Reset Sequence');
  });
});

describe('Ordenes', () => {
  const claves = (o) => o.lista.map(x => x.clave);
  it('lo seguido de un mando es una línea, con lo último', () => {
    const o = new Ordenes();
    for (let i = 0; i < 5; i++) o.apuntar([['osc/1/frequency', i, 'mano']], i * 10000);
    assert.equal(o.lista.length, 1);
    assert.deepEqual([o.lista[0].valor, o.lista[0].hora], ['4.0', 40000]);
  });
  it('dos a la vez son dos líneas; y volver a uno más tarde, otra', () => {
    const o = new Ordenes();
    for (let i = 0; i < 20; i++) o.apuntar([['osc/1/frequency', i, 'mano'], ['osc/2/frequency', i, 'mano']], i * 200);
    assert.deepEqual(claves(o), ['osc/2/frequency', 'osc/1/frequency']);
    o.apuntar([['osc/1/frequency', 1, 'mano']], 60000);
    assert.equal(o.lista.length, 3);
  });
  it('el mismo mando desde otro sitio es otra orden', () => {
    const o = new Ordenes();
    o.apuntar([['osc/1/frequency', 1, 'mano']], 0);
    o.apuntar([['osc/1/frequency', 2, 'midi']], 100);
    assert.deepEqual(o.lista.map(x => x.origen), ['midi', 'mano']);
  });
  it('las teclas de un teclado y los trozos de la memoria van juntos', () => {
    const o = new Ordenes();
    o.apuntar([['tecla/upper/60', 90, 'mano']], 0);
    o.apuntar([['tecla/upper/64', 90, 'mano']], 100);
    o.apuntar([['secuenciador/memoria/0', 'x', 'mano'], ['secuenciador/memoria/1', 'y', 'mano']], 200);
    assert.deepEqual(o.lista.map(x => x.tipo), ['memoria', 'tecla']);
    assert.equal(o.lista[1].valor, 'E4');
  });
  it('un aluvión no borra lo anterior, y hay tope', () => {
    const o = new Ordenes();
    o.apuntar([['osc/1/frequency', 1, 'mano']], 0);
    o.apuntar(Array.from({ length: 200 }, (_, i) => [`audio/${i}/1`, 'WHITE', 'sala']), 100);
    assert.deepEqual(o.lista.map(x => x.tipo), ['muchos', 'mando']);
    assert.equal(o.lista[0].valor, 200);
    for (let i = 0; i < 300; i++) o.apuntar([[`audio/${i % 60}/${i % 7}`, 'WHITE', 'mano']], 1000 + i * 5000);
    assert.equal(o.lista.length, TOPE);
  });
});
