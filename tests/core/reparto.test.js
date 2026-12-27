/**
 * Los repartos que valen cero, fuera del camino (core/reparto.js): quién está unido a su maestro y
 * cuándo, con los nodos apuntando cada cable y cada rampa en el orden en que llegan.
 */
import { describe, it, beforeEach, afterEach, mock } from 'node:test';
import assert from 'node:assert/strict';
import { Reparto, ESPERA_AL_SEPARAR_MS } from '../../src/assets/js/core/reparto.js';
import { AudioEngine } from '../../src/assets/js/core/engine.js';
import { createMockAudioContext } from '../mocks/audioContext.mock.js';

/** El contexto de los demás tests, pero que sabe qué está unido a qué. */
function contexto(maxChannelCount = 2) {
  const ctx = createMockAudioContext({ maxChannelCount }), hecho = [];
  const crear = ctx.createGain.bind(ctx);
  ctx.createGain = () => {
    const g = crear(), conectar = g.connect.bind(g), ponerRampa = g.gain.setTargetAtTime.bind(g.gain);
    g.van = new Set();
    g.connect = (a, ...r) => { g.van.add(a); hecho.push(['unir', g]); return conectar(a, ...r); };
    g.disconnect = (a) => { if (a) g.van.delete(a); else g.van.clear(); hecho.push(['separar', g]); };
    g.gain.setTargetAtTime = (...a) => { hecho.push(['rampa', g]); return ponerRampa(...a); };
    return g;
  };
  return { ctx, hecho };
}
const unidas = (ganancias, maestros) => ganancias.flatMap((g, ch) => (g.van.has(maestros[ch]) ? [ch] : []));

describe('Reparto', () => {
  let ctx, hecho, maestros, fuente;
  beforeEach(() => {
    mock.timers.enable({ apis: ['setTimeout'] });
    ({ ctx, hecho } = contexto());
    fuente = ctx.createGain();
    maestros = [0, 1, 2, 3].map(() => ctx.createGain());
  });
  afterEach(() => mock.timers.reset());

  it('a cero no está unida a su maestro, y la fuente llega a todas', () => {
    const g = new Reparto(ctx, fuente).montar(maestros, [0, 1, 0, 0.5]);
    assert.deepEqual(unidas(g, maestros), [1, 3]);
    assert.deepEqual(g.map(x => x.gain.value), [0, 1, 0, 0.5]);
    assert.ok(g.every(x => fuente.van.has(x)));
  });

  it('al subir se une antes de la rampa', () => {
    const r = new Reparto(ctx, fuente), g = r.montar(maestros);
    hecho.length = 0;
    r.poner(2, 1);
    assert.deepEqual(hecho, [['unir', g[2]], ['rampa', g[2]]]);
  });

  it('al bajar se separa cuando la rampa ha acabado, y no antes', () => {
    const r = new Reparto(ctx, fuente), g = r.montar(maestros, [1]);
    r.poner(0, 0);
    mock.timers.tick(ESPERA_AL_SEPARAR_MS - 1);
    assert.deepEqual(unidas(g, maestros), [0]);
    mock.timers.tick(1);
    assert.deepEqual(unidas(g, maestros), []);
    assert.ok(ESPERA_AL_SEPARAR_MS >= 15 * 30, 'quince constantes de la rampa: por debajo de -130 dB');
  });

  it('bajar y volver a subir deprisa no la deja suelta', () => {
    const r = new Reparto(ctx, fuente), g = r.montar(maestros, [1]);
    for (let i = 0; i < 5; i++) {
      r.poner(0, 0); mock.timers.tick(200);
      r.poner(0, 1); mock.timers.tick(200);
    }
    mock.timers.tick(5000);
    assert.deepEqual(unidas(g, maestros), [0]);
    r.poner(0, 0); r.poner(0, 0); mock.timers.tick(ESPERA_AL_SEPARAR_MS);
    assert.deepEqual(unidas(g, maestros), []);
  });

  it('repetir el cero no hace nada: una suelta no gasta sus rampas, y se le amontonarían', () => {
    const r = new Reparto(ctx, fuente); r.montar(maestros);
    hecho.length = 0;
    for (let i = 0; i < 50; i++) r.poner(1, 0);
    assert.equal(hecho.length, 0);
  });

  it('dice si la tarjeta tiene ese canal', () => {
    const r = new Reparto(ctx, fuente); r.montar(maestros);
    assert.deepEqual([r.poner(3, 0), r.poner(3, 1), r.poner(4, 1)], [true, true, false]);
  });

  it('vivo y con todo a cero, queda una unida; y se va cuando otra lleva sonido', () => {
    const r = new Reparto(ctx, fuente, { vivo: true }), g = r.montar(maestros);
    assert.deepEqual(unidas(g, maestros), [0]);
    r.poner(2, 1); mock.timers.tick(ESPERA_AL_SEPARAR_MS);
    assert.deepEqual(unidas(g, maestros), [2]);
    r.poner(2, 0); mock.timers.tick(ESPERA_AL_SEPARAR_MS);
    assert.deepEqual(unidas(g, maestros), [0]);
    r.mantener(false); mock.timers.tick(ESPERA_AL_SEPARAR_MS);
    assert.deepEqual(unidas(g, maestros), []);
  });

  it('al rehacer los canales tira las viejas, y lo que esperaba a separarse no toca a las nuevas', () => {
    const r = new Reparto(ctx, fuente), viejas = r.montar(maestros, [1]);
    r.poner(0, 0);
    const otros = [ctx.createGain(), ctx.createGain()], g = r.montar(otros, [1, 0]);
    mock.timers.tick(ESPERA_AL_SEPARAR_MS);
    assert.deepEqual(unidas(viejas, maestros), []);
    assert.deepEqual(unidas(g, otros), [0]);
  });
});

describe('El reparto en el motor', () => {
  let motor, ctx;
  const deCanales = () => motor.outputBuses.map(b => unidas(b.channelGains, motor.masterGains));
  const dePan = () => motor.stereoBusOutputs.map(s => unidas(s.channelGains, motor.masterGains));
  const deEnvios = () => motor.treatmentSendOutputs.map(s => unidas(s.channelGains, motor.masterGains));
  const abrir = async (canales) => {
    ({ ctx } = contexto(canales));
    motor = new AudioEngine({ outputChannels: 8 });
    motor.start({ audioContext: ctx });
    await motor._workletLoadPromise;
  };
  beforeEach(() => mock.timers.enable({ apis: ['setTimeout'] }));
  afterEach(() => mock.timers.reset());

  it('con todo a cero solo quedan los buses, que tienen en marcha a los canales', async () => {
    await abrir(2);
    for (let b = 0; b < 8; b++) motor.setOutputRouting(b, [0, 0]);
    for (let f = 0; f < 4; f++) motor.setStereoBusRouting(f, [0, 0]);
    mock.timers.tick(ESPERA_AL_SEPARAR_MS);
    assert.deepEqual(deCanales(), Array(8).fill([]));
    assert.deepEqual(dePan(), Array(4).fill([0]));
    assert.deepEqual(deEnvios(), Array(4).fill([]));
  });

  it('cada reparto une lo suyo, y nada más', async () => {
    await abrir(2);
    for (let b = 0; b < 8; b++) motor.setOutputRouting(b, [0, 0]);
    motor.setOutputRouting(3, [0, 1]);
    [[1, 0], [0, 1], [1, 0], [0, 1]].forEach((g, f) => motor.setStereoBusRouting(f, g));
    motor.setTreatmentSendRouting(2, [1, 0]);
    mock.timers.tick(ESPERA_AL_SEPARAR_MS);
    assert.deepEqual(deCanales(), [[], [], [], [1], [], [], [], []]);
    assert.deepEqual(dePan(), [[0], [1], [0], [1]]);
    assert.deepEqual(deEnvios(), [[], [], [0], []]);
  });

  it('un envío con algo enchufado sigue en marcha aunque no salga por ningún canal', async () => {
    await abrir(2);
    motor.setTreatmentSendEnUso(1, true);
    assert.deepEqual(deEnvios(), [[], [0], [], []]);
    motor.setTreatmentSendEnUso(1, false);
    mock.timers.tick(ESPERA_AL_SEPARAR_MS);
    assert.deepEqual(deEnvios(), Array(4).fill([]));
  });

  it('con 16 canales, uno a uno: 8 unidas de 128, y Pan y envíos donde se les diga', async () => {
    await abrir(2);
    motor.setStereoBusRouting(0, [1, 0]);
    motor.forcePhysicalChannels(16, null, true);
    motor.setStereoBusRouting(1, Array.from({ length: 16 }, (_, ch) => +(ch === 9)));
    motor.setTreatmentSendRouting(0, Array.from({ length: 16 }, (_, ch) => +(ch === 12)));
    assert.deepEqual(deCanales(), Array.from({ length: 8 }, (_, b) => [b]));
    mock.timers.tick(ESPERA_AL_SEPARAR_MS);
    assert.deepEqual(dePan().slice(0, 2), [[0], [9]]);
    assert.deepEqual(deEnvios(), [[12], [], [], []]);
  });

  it('el latido quita y pone el canal sin tocar qué está unido', async () => {
    await abrir(2);
    const bus = motor.outputBuses[0], llega = () => bus.channelGains.map(g => bus.outputNode.van.has(g));
    motor.setOutputRouting(0, [1, 0]);
    mock.timers.tick(ESPERA_AL_SEPARAR_MS);
    assert.ok(bus.latido, 'el canal tiene su worklet');
    bus.latido.quitar();
    assert.deepEqual(llega(), [false, false]);
    motor.setOutputRouting(0, [0, 1]);         // mientras duerme
    mock.timers.tick(ESPERA_AL_SEPARAR_MS);
    bus.latido.poner();
    assert.deepEqual(llega(), [true, true]);
    assert.deepEqual(deCanales()[0], [1]);
  });
});
