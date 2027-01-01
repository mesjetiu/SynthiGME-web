/** Las notas de una sesión se entregan con la hora del reloj del sonido: salen puntuales aunque la página esté ocupada (REG1). */
import { describe, test, beforeEach, afterEach, mock } from 'node:test';
import assert from 'node:assert/strict';
import { montar, pasar, dormir, reloj, nuevoReloj } from './_synthi.js';

const { setParamSmooth } = await import('../../src/assets/js/core/engine.js');

/** Un parámetro que apunta lo que se le pide, y quita lo que se anula. */
const parametro = () => ({
  pedido: [],
  setTargetAtTime(v, t) { this.pedido.push([t, v]); },
  setValueAtTime(v, t) { this.pedido.push([t, v]); },
  cancelScheduledValues(t) { this.pedido = this.pedido.filter(p => p[0] < t); }
});
const cerca = (a, b, m = 0.0001) => assert.ok(Math.abs(a - b) <= m, `${a} y no ${b}`);

describe('Sesión: el sonido, con su hora', () => {
  let app, param, mensajes, ctx;
  const T0 = 5;                                   // lo que marca el reloj del sonido al empezar
  const notas = () => mensajes.filter(m => /^note/.test(m.type));
  const sesion = (eventos, duracion = 5000) => {
    const claves = [...new Set(eventos.map(e => e[1]))];
    return { duracion, claves, eventos: eventos.map(([t, c, v]) => [t, claves.indexOf(c), v]) };
  };

  beforeEach(() => {
    mock.timers.enable({ apis: ['setTimeout', 'setInterval'] });
    nuevoReloj();
    app = montar();
    ctx = { state: 'running', sampleRate: 48000, get currentTime() { return T0 + (reloj() - 1000) / 1000; } };
    app.engine = { audioCtx: ctx };
    param = parametro();
    app.knob(1).onChange = (v) => setParamSmooth(param, v, ctx);
    mensajes = [];
    const teclado = app._keyboardModules.upper;
    teclado.workletNode = { port: { postMessage: (m) => mensajes.push(m) } };
    app.pulsados.registrar('tecla', {
      pulsar: (r, v) => teclado.noteOn(Number(r.split('/')[1]), v), soltar: (r) => teclado.noteOff(Number(r.split('/')[1]))
    });
  });
  afterEach(() => { app.reproductor.parar(); mock.timers.reset(); });

  test('la tecla lleva su hora, una sola vez, y el mando no llega detrás de ella', async () => {
    app.reproductor.cargar(sesion([[500, 'osc/1/sineLevel', 0.5], [500, 'tecla/upper/60', 100], [567, 'tecla/upper/60', null]]));
    await app.reproductor.tocar();
    assert.equal(app.knob(1).getValue(), 0, 'lo que se ve, a su hora');
    await pasar(700);
    assert.deepEqual(notas().map(m => [m.type, m.note]), [['noteOn', 60], ['noteOff', 60]]);
    cerca(notas()[0].hora, T0 + 0.5);
    cerca(notas()[1].hora, T0 + 0.567);
    assert.equal(param.pedido.length, 1);
    assert.ok(param.pedido[0][0] <= notas()[0].hora && param.pedido[0][0] > notas()[0].hora - 0.003);
    assert.equal(app.knob(1).getValue(), 0.5);
  });

  test('con la página parada 600 ms, las horas son las mismas', async () => {
    app.reproductor.cargar(sesion([...Array(20).keys()].map(i => [1000 + 67 * i, `tecla/upper/${60 + i}`, 100])));
    await app.reproductor.tocar();
    await pasar(900); dormir(600); await pasar(1500);
    const horas = notas().map(m => m.hora);
    assert.equal(horas.length, 20);
    horas.forEach((h, i) => cerca(h, T0 + 1 + 0.067 * i));
  });

  test('en pausa se anula lo entregado, y al seguir vuelve con su hora nueva', async () => {
    app.reproductor.cargar(sesion([[500, 'osc/1/sineLevel', 0.5], [500, 'tecla/upper/60', 100]]));
    await app.reproductor.tocar();
    await pasar(100);
    mensajes.length = 0;
    app.reproductor.pausar();
    assert.ok(mensajes.some(m => m.type === 'anular'));
    assert.ok(param.pedido.every(p => p[0] <= ctx.currentTime && p[1] === 0), 'solo lo que marca el mando');
    await pasar(1000);
    assert.equal(notas().length, 0);
    await app.reproductor.tocar();
    await pasar(600);
    assert.equal(notas().length, 1);
    cerca(notas()[0].hora, T0 + 1.5);
    assert.equal(app.knob(1).getValue(), 0.5);
  });

  test('el dedo manda: lo que mueve quita lo entregado, y lo siguiente suena a su hora', async () => {
    app.reproductor.cargar(sesion([[500, 'osc/1/sineLevel', 0.5], [600, 'osc/1/sineLevel', 0.6]]));
    await app.reproductor.tocar();
    await pasar(100);
    app.knob(1).setValue(0.9);
    assert.deepEqual(param.pedido.map(p => p[1]), [0.9]);
    await pasar(450);
    assert.equal(param.pedido.at(-1)[1], 0.5, 'la sesión lo vuelve a mover, y suena');
    await pasar(100);
    assert.equal(param.pedido.at(-1)[1], 0.6);
  });

  test('sin el sonido en marcha, todo como siempre: sin hora', async () => {
    ctx.state = 'suspended';
    app.reproductor.cargar(sesion([[300, 'tecla/upper/60', 100]]));
    await app.reproductor.tocar();
    await pasar(400);
    assert.deepEqual(notas().map(m => m.hora), [undefined]);
  });
});
