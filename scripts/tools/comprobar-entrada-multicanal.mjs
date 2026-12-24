#!/usr/bin/env node
/**
 * Comprobación en Chromium de la entrada multicanal (8 puertos de PipeWire)
 * con la app entera, su worklet de reproducción de verdad y la matriz de
 * Ajustes de Audio. Solo es falso el puente nativo: en vez de PipeWire, un
 * temporizador escribe en el SharedArrayBuffer un nivel continuo distinto por
 * puerto (0,01 el puerto 1, 0,02 el puerto 2…), así que lo que sale de cada
 * Input Amplifier dice qué puertos le llegan.
 *
 * Uso (desde la raíz del repo):
 *   npx http-server -p 8767 -c-1 &      # sirve la raíz
 *   node scripts/tools/comprobar-entrada-multicanal.mjs [http://localhost:8767]
 *
 * Sale con código 1 si algo no cuadra.
 */

import { chromium } from 'playwright';

const base = process.argv[2] || 'http://localhost:8767';
const browser = await chromium.launch({
  args: [
    '--autoplay-policy=no-user-gesture-required',
    '--use-fake-device-for-media-stream',
    '--use-fake-ui-for-media-stream'
  ]
});
const context = await browser.newContext({ permissions: ['microphone'], serviceWorkers: 'block' });
// SharedArrayBuffer solo existe con la página aislada, como en Electron
await context.route('**/*', async (route) => {
  const response = await route.fetch();
  await route.fulfill({
    response,
    headers: {
      ...response.headers(),
      'cross-origin-opener-policy': 'same-origin',
      'cross-origin-embedder-policy': 'require-corp',
      'cross-origin-resource-policy': 'same-origin'
    }
  });
});
const page = await context.newPage();
const errors = [];
page.on('pageerror', (e) => errors.push(String(e)));

await page.goto(`${base}/src/index.html`);
await page.waitForFunction(() => window._synthApp?.audioSettingsModal?.inputMultichannelRouting?.length === 8, null, { timeout: 60000 });

const result = await page.evaluate(async () => {
  const app = window._synthApp;
  const modal = app.audioSettingsModal;
  const out = { isolated: crossOriginIsolated };
  const sleep = (ms) => new Promise(r => setTimeout(r, ms));
  await app.ensureAudio();
  await app.engine.ensureWorkletReady?.();

  // El puente nativo falso: llena el búfer según se vacía
  let timer = null;
  window.multichannelInputAPI = {
    open: async () => ({ success: true, info: '8ch (falso)' }),
    close: async () => clearInterval(timer),
    attachSharedBuffer: (sab, frames) => {
      const control = new Int32Array(sab, 0, 2);
      const data = new Float32Array(sab, 8, frames * 8);
      for (let f = 0; f < frames; f++) for (let p = 0; p < 8; p++) data[f * 8 + p] = (p + 1) / 100;
      timer = setInterval(() => {
        Atomics.store(control, 0, (Atomics.load(control, 1) + frames - 1) % frames);
      }, 10);
      return true;
    }
  };

  out.activation = await app._activateMultichannelInput();
  for (let ch = 0; ch < 8; ch++) app._inputAmplifierUIs['input-amplifiers'].knobs[ch].setValue(10);

  // Pinchar el Input Amplifier 1 (hacia la salida 1) no debe traer el micrófono
  const find = (map, pred) => [...map.entries()].find(([, v]) => pred(v))?.[0];
  const p5 = app._panel3Routing;
  const row = find(p5.sourceMap, s => s.kind === 'inputAmp' && s.channel === 0);
  const col = find(p5.destMap, d => d.kind === 'outputBus' && d.bus === 1);
  app.largeMatrixAudio.getPinElement(row, col).click();
  await sleep(500);
  app.dormancyManager?.flushPendingUpdate?.();
  out.mic = !!app._systemAudioConnected;

  const ctx = app.engine.audioCtx;
  const probes = Array.from({ length: 8 }, (_, ch) => {
    const a = new AnalyserNode(ctx, { fftSize: 2048 });
    app.inputAmplifiers.getOutputNode(ch).connect(a);
    return a;
  });
  // Mediana de nueve lecturas: si la página se atasca, el puente falso deja de
  // escribir un momento y alguna lectura suelta sale a cero
  const levels = async () => {
    await sleep(500);
    const reads = probes.map(() => []);
    for (let k = 0; k < 9; k++) {
      await sleep(120);
      probes.forEach((a, ch) => {
        const buf = new Float32Array(a.fftSize);
        a.getFloatTimeDomainData(buf);
        reads[ch].push(buf.reduce((s, v) => s + v, 0) / buf.length);
      });
    }
    return reads.map(r => Math.round(r.sort((x, y) => x - y)[4] * 1000) / 1000);
  };

  out.diagonal = await levels();
  modal._cambiar('inputMultichannelRouting', 0, 0);   // puerto 1 fuera de Ch1
  modal._cambiar('inputMultichannelRouting', 7, 0);   // puerto 8 → Ch1
  modal._cambiar('inputMultichannelRouting', 2, 1);   // puerto 3 → Ch2, sumado al 2
  out.rerouted = await levels();
  app._inputAmplifierUIs['input-amplifiers'].knobs[7].setValue(5);
  out.knobAt5 = (await levels())[7];
  clearInterval(timer);
  return out;
});

await browser.close();

console.log(JSON.stringify(result, null, 2));
// En decenas de la entrada del puerto 1, que con el mando a tope sale amplificada
const k = result.diagonal[0] * 10;
const near = (a, b) => Math.abs(a / k - b) < 0.005;
const ok = result.isolated && result.activation.success && !result.mic
  && k > 0.1 && result.diagonal.every((v, i) => near(v, (i + 1) / 10))
  && near(result.rerouted[0], 0.8) && near(result.rerouted[1], 0.5)
  && result.rerouted.slice(2).every((v, i) => near(v, (i + 3) / 10))
  && near(result.knobAt5, 0.8 * (10 - 1) / 99)
  && errors.length === 0;
if (errors.length) console.log('Errores en la página:\n' + errors.join('\n'));
console.log(ok ? 'OK' : 'FALLA');
process.exit(ok ? 0 : 1);
