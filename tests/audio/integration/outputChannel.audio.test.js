/**
 * El canal de salida dentro de Chromium, con su worklet de verdad. La cuenta se comprueba en
 * tests/worklets/outputChannel.worklet.test.js; aquí, lo que solo se ve con el grafo de audio:
 * que las entradas y salidas son las que son, que un canal puede volver sobre sí mismo por la
 * matriz y que con un control de audio hay modulación.
 */
import { test, expect } from '@playwright/test';
import { setupAudioPage } from '../testHelpers.js';

/** Rinde un segundo con uno o varios canales y devuelve lo que sale, medido en la segunda mitad. */
const rendir = (page, montaje) => page.evaluate(async (montaje) => {
  const { default: config } = await import('/src/assets/js/configs/modules/outputChannel.config.js');
  const FS = 48000;
  const ctx = new OfflineAudioContext({ numberOfChannels: 4, length: FS, sampleRate: FS });
  await ctx.audioWorklet.addModule('/src/assets/js/worklets/outputChannel.worklet.js');
  const canal = (mandos) => new AudioWorkletNode(ctx, 'output-channel', {
    numberOfInputs: 2, numberOfOutputs: 4, outputChannelCount: [1, 1, 1, 1],
    channelCount: 1, channelCountMode: 'explicit',
    parameterData: { fader: 0, filtro: 0, abierto: 1, pan: 0, ...mandos },
    processorOptions: config.circuito
  });
  const seno = (frequency, amplitud) => {
    const o = new OscillatorNode(ctx, { frequency });
    const g = new GainNode(ctx, { gain: amplitud });
    o.connect(g); o.start();
    return g;
  };
  const salida = new ChannelMergerNode(ctx, { numberOfInputs: 4 });
  salida.connect(ctx.destination);

  const c = canal(montaje.mandos);
  if (montaje.seno) seno(1000, montaje.seno).connect(c, 0, 0);
  if (montaje.control) seno(300, montaje.control).connect(c, 0, 1);
  if (montaje.bucle) {
    // Un chispazo para arrancar, y Out 1 a su propia columna con un pin de esta ganancia
    const chispa = new ConstantSourceNode(ctx, { offset: 0.01 });
    chispa.connect(c, 0, 0); chispa.start(); chispa.stop(0.01);
    const pin = new GainNode(ctx, { gain: montaje.bucle });
    c.connect(pin, 0); pin.connect(c, 0, 0);
  }
  for (let i = 0; i < 4; i++) c.connect(salida, i, i);

  const rendido = await ctx.startRendering();
  const nivel = (x, f) => {
    let re = 0, im = 0;
    for (let i = 0; i < x.length; i++) {
      re += x[i] * Math.cos(2 * Math.PI * f * i / FS);
      im += x[i] * Math.sin(2 * Math.PI * f * i / FS);
    }
    return 2 * Math.hypot(re, im) / x.length;
  };
  return [0, 1, 2, 3].map((i) => {
    const x = rendido.getChannelData(i).slice(FS / 2);
    return {
      pico: x.reduce((m, v) => Math.max(m, Math.abs(v)), 0),
      a1000: nivel(x, 1000),
      a1300: nivel(x, 1300)
    };
  });
}, montaje);

test.describe('Canal de salida en el navegador', () => {
  test.beforeEach(async ({ page }) => { await setupAudioPage(page); });

  test('cada salida es la suya: la vuelta a la matriz, la individual y los dos lados', async ({ page }) => {
    const [vuelta, individual, izq, der] = await rendir(page, { seno: 0.1, mandos: { pan: -1 } });
    expect(vuelta.a1000).toBeCloseTo(0.09, 3);
    expect(izq.a1000 / individual.a1000).toBeCloseTo(1.1, 2);
    expect(der.pico).toBeLessThan(1e-6);
  });

  test('apagado calla lo que sale y no lo que vuelve', async ({ page }) => {
    const [vuelta, individual, izq] = await rendir(page, { seno: 0.1, mandos: { abierto: 0 } });
    expect(vuelta.a1000).toBeCloseTo(0.09, 3);
    expect(individual.pico).toBe(0);
    expect(izq.pico).toBe(0);
  });

  test('con un control de audio salen las bandas laterales', async ({ page }) => {
    const [vuelta] = await rendir(page, { seno: 0.1, control: 0.1, mandos: { fader: -3 } });
    expect(vuelta.a1300 / vuelta.a1000).toBeGreaterThan(0.15);
  });

  test('un canal vuelve sobre sí mismo: por debajo de 1 se apaga y por encima se clava en su tope', async ({ page }) => {
    const [apagado] = await rendir(page, { bucle: 1, mandos: {} });
    expect(apagado.pico).toBeLessThan(1e-4);
    const [clavado] = await rendir(page, { bucle: 1.47, mandos: {} });
    expect(clavado.pico).toBeCloseTo(10.5 / 4, 2);
  });
});
