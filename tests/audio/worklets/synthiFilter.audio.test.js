import { test, expect } from '@playwright/test';
import { setupAudioPage } from '../testHelpers.js';

/**
 * Los filtros y el banco de octavas, con sus módulos de verdad en un contexto sin altavoz. Lo fino se
 * mide en Node (tests/worklets/synthiFilter.worklet.test.js); aquí, que en el navegador sale lo mismo.
 */
test.describe('Filtros y banco de octavas — audio real', () => {
  test.beforeEach(async ({ page }) => {
    await setupAudioPage(page);
    await page.evaluate(async () => {
      const raiz = '/src/assets/js/';
      const { SynthiFilterModule } = await import(`${raiz}modules/synthiFilter.js`);
      const { OctaveFilterBankModule } = await import(`${raiz}modules/octaveFilterBank.js`);
      const sr = 48000;

      /** Pasa un seno de 0,1 V (o nada, sin `hz`) y devuelve el último medio segundo, en voltios. */
      window.pasar = async ({ tipo, hz, valores, bandas, cv = 0 }) => {
        const ctx = new OfflineAudioContext(1, sr * 1.5, sr);
        await ctx.audioWorklet.addModule(`${raiz}worklets/synthiFilter.worklet.js`);
        const engine = { audioCtx: ctx };
        const m = tipo === 'octavas'
          ? new OctaveFilterBankModule(engine, 'prueba')
          : new SynthiFilterModule(engine, 'prueba', { mode: tipo, initialValues: valores });
        bandas?.forEach((v, i) => { m.values.bands[i] = v; });
        m.getOutputNode().connect(ctx.destination);
        if (hz) {
          const osc = new OscillatorNode(ctx, { frequency: hz });
          osc.connect(new GainNode(ctx, { gain: 0.1 / 4 })).connect(m.getInputNode());
          osc.start();
        }
        if (cv) {
          const fuente = new ConstantSourceNode(ctx, { offset: cv / 4 });
          fuente.connect(m.getCutoffCVParam());
          fuente.start();
        }
        return (await ctx.startRendering()).getChannelData(0).slice(sr).map(v => v * 4);
      };
      window.db = x => 20 * Math.log10(Math.hypot(...x) / Math.sqrt(x.length) * Math.SQRT2 / 0.1);
      window.hz = x => x.reduce((n, v, i) => n + (i > 0 && x[i - 1] < 0 && v >= 0), 0) / (x.length / sr);
    });
  });

  test('paso bajo y paso alto: 24 dB por octava, y ×4,3 donde pasan', async ({ page }) => {
    const r = await page.evaluate(async () => {
      const valores = { frequency: 5, response: 0, level: 10 };
      const mide = async (tipo, hz) => window.db(await window.pasar({ tipo, hz, valores }));
      return {
        pasa: await mide('lowpass', 100), una: await mide('lowpass', 2500), dos: await mide('lowpass', 5000),
        alto: await mide('highpass', 6000), bajo: await mide('highpass', 100)
      };
    });
    expect(r.pasa).toBeGreaterThan(12);
    expect(r.pasa).toBeLessThan(12.8);
    expect(r.una - r.dos).toBeGreaterThan(21);
    expect(r.una - r.dos).toBeLessThan(24);
    expect(r.alto).toBeGreaterThan(12);
    expect(r.bajo).toBeLessThan(-30);
  });

  test('oscilan a 1 kHz con el mando a 5, y una octava más arriba con 1 V en la matriz', async ({ page }) => {
    for (const tipo of ['lowpass', 'highpass']) {
      const [f, octava] = await page.evaluate(async (t) => {
        const valores = { frequency: 5, response: 10, level: 6 };
        return [window.hz(await window.pasar({ tipo: t, valores })), window.hz(await window.pasar({ tipo: t, valores, cv: 1 }))];
      }, tipo);
      expect(Math.abs(f / 1000 - 1)).toBeLessThan(0.04);
      expect(Math.abs(octava / f - 2)).toBeLessThan(0.05);
    }
  });

  test('banco de octavas: lo que dan sus condensadores, banda a banda y sumadas', async ({ page }) => {
    const r = await page.evaluate(async () => {
      const mide = async (hz, bandas) => window.db(await window.pasar({ tipo: 'octavas', hz, bandas }));
      const sola = i => Array.from({ length: 8 }, (_, k) => (k === i ? 10 : 0));
      const todas = Array(8).fill(10);
      return {
        centro: await mide(433, sola(3)), octavaAbajo: await mide(216.5, sola(3)), agudo: await mide(7924, sola(7)),
        alto: await mide(239, todas), hoyo: await mide(2977, todas), cerrado: await mide(433, sola(0))
      };
    });
    // design/filtros/circuito.mjs: 12,4 dB en el centro; con todas, de 8,3 a 14,5 dB
    expect(Math.abs(r.centro - 12.4)).toBeLessThan(0.3);
    expect(Math.abs(r.octavaAbajo - 2.3)).toBeLessThan(0.5);
    expect(Math.abs(r.agudo - 12.4)).toBeLessThan(0.3);
    expect(Math.abs(r.alto - 14.5)).toBeLessThan(0.4);
    expect(Math.abs(r.hoyo - 8.3)).toBeLessThan(0.4);
    expect(r.cerrado).toBeLessThan(0);
  });
});
