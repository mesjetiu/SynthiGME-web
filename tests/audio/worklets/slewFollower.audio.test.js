/**
 * Tests de audio real: Slew Limiter (D100-06) y Envelope Follower (D100-14)
 *
 * Los worklets, cargados en un OfflineAudioContext de Chromium, tienen que dar
 * lo mismo que dan en los tests de Node (tests/worklets/): ahí se fijan las
 * cuentas; aquí, que el navegador los carga y los hace sonar igual, con el
 * AudioParam slewCV y el tamaño de bloque de verdad.
 *
 * @requires Playwright con Chromium
 */

import { test, expect } from '@playwright/test';
import { setupAudioPage } from '../testHelpers.js';

const SR = 48000;

test.describe('Slew Limiter y Envelope Follower - Audio Real', () => {

  test.beforeEach(async ({ page }) => {
    await setupAudioPage(page);
  });

  test('slew: un escalón de 4 V sube en rampa recta a ~92 V/s', async ({ page }) => {
    const r = await page.evaluate(async (sr) => {
      const ctx = new OfflineAudioContext(1, sr / 10, sr);
      await ctx.audioWorklet.addModule('/src/assets/js/worklets/slewLimiter.worklet.js');
      const node = new AudioWorkletNode(ctx, 'slew-limiter', {
        outputChannelCount: [1], processorOptions: { initialRate: 0 }
      });
      const src = new ConstantSourceNode(ctx, { offset: 1 });   // 1 = 4 V
      src.connect(node).connect(ctx.destination);
      src.start();
      const y = (await ctx.startRendering()).getChannelData(0);
      const reach = (v) => y.findIndex(s => s * 4 >= v) / sr;
      return { t1: reach(1), t3: reach(3), end: y[y.length - 1] * 4 };
    }, SR);
    const rate = 2 / (r.t3 - r.t1);
    expect(rate).toBeGreaterThan(88);
    expect(rate).toBeLessThan(96);
    expect(Math.abs(r.end - 4)).toBeLessThan(1e-3);
  });

  test('slew: un CV positivo en slewCV frena la subida', async ({ page }) => {
    const times = await page.evaluate(async (sr) => {
      const measure = async (cv) => {
        const ctx = new OfflineAudioContext(1, sr / 5, sr);
        await ctx.audioWorklet.addModule('/src/assets/js/worklets/slewLimiter.worklet.js');
        const node = new AudioWorkletNode(ctx, 'slew-limiter', {
          outputChannelCount: [1], parameterData: { slewCV: 0 },
          processorOptions: { initialRate: 0 }
        });
        const input = new ConstantSourceNode(ctx, { offset: 0.5 });
        const cvSrc = new ConstantSourceNode(ctx, { offset: cv });
        input.connect(node).connect(ctx.destination);
        cvSrc.connect(node.parameters.get('slewCV'));
        input.start();
        cvSrc.start();
        const y = (await ctx.startRendering()).getChannelData(0);
        return y.findIndex(s => s * 4 >= 1.99) / sr;
      };
      return { t0: await measure(0), tcv: await measure(1) };
    }, SR);
    expect(times.t0).toBeGreaterThan(0);
    expect(times.tcv).toBeGreaterThan(1.3 * times.t0);
  });

  test('follower: ~0,9 V por cada 6 dB y 0 V sin señal', async ({ page }) => {
    const r = await page.evaluate(async (sr) => {
      const settled = async (amp) => {
        const ctx = new OfflineAudioContext(1, sr / 2, sr);
        await ctx.audioWorklet.addModule('/src/assets/js/worklets/envelopeFollower.worklet.js');
        // El mando, por processorOptions: un mensaje del puerto llegaría con el
        // render ya empezado
        const node = new AudioWorkletNode(ctx, 'envelope-follower', {
          outputChannelCount: [1], processorOptions: { initialLevel: 10 }
        });
        node.connect(ctx.destination);
        if (amp > 0) {
          const osc = new OscillatorNode(ctx, { frequency: 440 });
          const g = new GainNode(ctx, { gain: amp });
          osc.connect(g).connect(node);
          osc.start();
        }
        const y = (await ctx.startRendering()).getChannelData(0);
        let s = 0;
        for (let i = sr / 4; i < sr / 2; i++) s += y[i];
        return 4 * s / (sr / 4);
      };
      return { silence: await settled(0), a: await settled(0.01), b: await settled(0.02) };
    }, SR);
    expect(r.silence).toBe(0);
    const step = r.b - r.a;
    expect(step).toBeGreaterThan(0.85);
    expect(step).toBeLessThan(0.98);
  });
});
