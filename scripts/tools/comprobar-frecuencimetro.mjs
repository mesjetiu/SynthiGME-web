#!/usr/bin/env node
/**
 * Comprobación en Chromium del frecuencímetro del panel 2 dentro de la app
 * entera: que un pin en la columna 56 lo despierta, que lee tonos conocidos en
 * cada RANGE y en PERIOD, que UNIT COUNTER cuenta, que OSC FREQUENCY da su
 * autoprueba, que RATIO espera a la entrada B, que sin pin duerme y se queda a
 * cero, y que con la misma lectura no toca el DOM.
 *
 * Los tonos salen de un OscillatorNode a la entrada del módulo: la afinación
 * del oscilador del Synthi no es exacta y aquí se mide el medidor. También
 * mide el oscilador 1 de la app, por su pin, contra su propio detector.
 *
 * Uso (desde la raíz del repo):
 *   npx http-server -p 8767 -c-1 &      # sirve la raíz
 *   node scripts/tools/comprobar-frecuencimetro.mjs [http://localhost:8767] [captura.png]
 *
 * Sale con código 1 si algo no cuadra.
 */

import { chromium } from 'playwright';

const base = process.argv[2] || 'http://localhost:8767';
const shot = process.argv[3];
const browser = await chromium.launch({ args: ['--autoplay-policy=no-user-gesture-required'] });
const page = await browser.newPage({ viewport: { width: 1280, height: 900 }, deviceScaleFactor: 2, serviceWorkers: 'block' });
const errors = [];
page.on('pageerror', (e) => errors.push(String(e)));
page.on('console', (m) => {
  // Chromium sin pantalla no da permiso de MIDI: no tiene que ver con esto
  if (/MIDI/.test(m.text())) return;
  // El service worker lo bloquea esta prueba, para no medir una copia guardada
  if (/\[ServiceWorker\]/.test(m.text())) return;
  if (m.type() === 'error' || /process-error/.test(m.text())) errors.push(m.text());
});

await page.goto(`${base}/src/index.html`);
await page.waitForFunction(() => window._synthApp?._frequencyMeterUI && window._synthApp?._panel3Routing?.destMap, null, { timeout: 60000 });

const result = await page.evaluate(async () => {
  const app = window._synthApp;
  const out = {};
  const sleep = (ms) => new Promise(r => setTimeout(r, ms));
  await app.ensureAudio();
  await app.engine.ensureWorkletReady?.();
  const { knobs, display, module } = app._frequencyMeterUI;
  const ctx = app.engine.audioCtx;
  /**
   * Espera a que el display lea lo que toca, y da lo que lee (si no llega, lo
   * último que había). No se espera un tiempo fijo: con todo el mueble a la
   * vista, que es como arranca la app, el display cambia como mucho cada 2 s.
   */
  const until = async (pred, timeout = 20000) => {
    const end = performance.now() + timeout;
    while (performance.now() < end && !pred(display.text)) await sleep(20);
    return display.text;
  };
  const near = (w, tol) => (text) => Math.abs(Number(text) - w) <= tol;

  out.boot = { text: display.text, started: module.isStarted };

  // El pin: oscilador 1 → columna 56
  const find = (map, pred) => [...map.entries()].find(([, v]) => pred(v))?.[0];
  const row = find(app._panel3Routing.sourceMap, s => s.kind === 'panel3Osc' && s.oscIndex === 0 && s.channelId === 'sineSaw');
  const col = find(app._panel3Routing.destMap, d => d.kind === 'frequencyMeterInput');
  const pin = app.largeMatrixAudio.getPinElement(row, col);
  pin.click();
  await sleep(300);
  app.dormancyManager?.flushPendingUpdate?.();
  out.pin = {
    active: pin.classList.contains('active'),
    started: module.isStarted,
    awake: !app.dormancyManager.isDormant('frequency-meter')
  };

  // Tonos conocidos, a la entrada del módulo (el oscilador 1 está cerrado)
  const osc = new OscillatorNode(ctx, { frequency: 440 });
  const gain = new GainNode(ctx, { gain: 1 });
  osc.connect(gain).connect(module.getInputNode());
  osc.start();
  out.frequency = {};
  for (const [hz, range, gate] of [[440, 0, 0.01], [440, 1, 0.1], [440, 2, 1], [1000, 2, 1], [55, 2, 1], [4186, 1, 0.1], [440, 3, 10]]) {
    osc.frequency.value = hz;
    knobs.range.setValue(range);
    const step = 1 / gate / 1000;
    // Con el punto del rango puesto, y la cifra de la puerta entera (±1)
    out.frequency[`${hz}@${gate}s`] = { text: await until(near(hz / 1000, step * 1.001), 40000), khz: hz / 1000, step };
  }

  // Sin señal, a cero; y con la misma lectura, ni una mutación
  gain.gain.value = 0;
  knobs.range.setValue(1);
  await until(t => t === '0.00');
  await sleep(1500);
  let mutations = 0;
  const obs = new MutationObserver(l => { mutations += l.length; });
  obs.observe(document.getElementById('frequency-meter'), { attributes: true, childList: true, subtree: true });
  await sleep(1500);
  out.silent = { text: display.text, mutations };
  obs.disconnect();
  gain.gain.value = 1;

  knobs.function.setValue(1);
  out.period = {};
  for (const range of [0, 1, 2]) {
    knobs.range.setValue(range);
    out.period[10 ** range] = await until(t => near(1e6 / 440, 0.5)(t) && t.split('.')[1].length === range + 1);
  }

  // UNIT COUNTER: una ráfaga de un segundo justo de 440 Hz son 440 unidades
  gain.gain.value = 0;
  await sleep(500);
  knobs.function.setValue(4);
  await until(t => t === '0');
  await sleep(500);
  const start = ctx.currentTime + 0.5;
  gain.gain.setValueAtTime(1, start);
  gain.gain.setValueAtTime(0, start + 1);
  out.units = await until(near(440, 1));
  await sleep(500);
  out.unitsAfter = display.text;

  knobs.function.setValue(5);
  knobs.range.setValue(1);
  out.oscillator = await until(t => t === '10000.00');

  // RATIO, sin entrada B: se queda con lo que había
  knobs.function.setValue(2);
  await sleep(1500);
  out.ratioHolds = display.text;

  // Quitar el pin: duerme y, en FREQUENCY, cae a cero
  gain.gain.value = 1;
  knobs.function.setValue(0);
  out.unplugged = { before: await until(near(0.44, 0.0101)) };
  pin.click();
  await sleep(100);
  app.dormancyManager?.flushPendingUpdate?.();
  out.unplugged.text = await until(t => t === '0.00');
  out.unplugged.dormant = app.dormancyManager.isDormant('frequency-meter');
  gain.disconnect();
  osc.stop();

  pin.click(); // para lo que sigue: el oscilador 1 por su pin
  return out;
});

// El oscilador 1 del instrumento, por la matriz, contra los cruces por cero
// de la propia señal que entra en el módulo
const real = await page.evaluate(async () => {
  const app = window._synthApp;
  const sleep = (ms) => new Promise(r => setTimeout(r, ms));
  const { knobs, display, module } = app._frequencyMeterUI;
  const ctx = app.engine.audioCtx;
  const ui = app._oscillatorUIs['panel3-osc-1'];
  const data = ui.serialize();
  const values = [...data.knobs];
  values[2] = 1; // nivel de la seno
  ui.deserialize({ ...data, knobs: values });
  knobs.range.setValue(2);
  const a = new AnalyserNode(ctx, { fftSize: 32768 });
  module.getInputNode().connect(a);
  const buf = new Float32Array(a.fftSize);
  const hzNow = () => {
    a.getFloatTimeDomainData(buf);
    const ups = [];
    for (let i = 1; i < buf.length; i++) {
      if (buf[i - 1] < 0 && buf[i] >= 0) ups.push(i - 1 + buf[i - 1] / (buf[i - 1] - buf[i]));
    }
    return ups.length > 1 ? (ups.length - 1) / (ups.at(-1) - ups[0]) * ctx.sampleRate : 0;
  };
  let hz = 0;
  for (let k = 0; k < 400; k++) {
    await sleep(50);
    hz = hzNow();
    if (hz > 0 && display.text !== '0.000' && Math.abs(Number(display.text) - hz / 1000) <= 0.002) break;
  }
  return { text: display.text, hz, peakV: 4 * Math.max(...buf) };
});

if (shot) {
  // El panel 2 a pantalla, midiendo
  await page.getByRole('button', { name: 'No, gracias' }).click({ timeout: 2000 }).catch(() => {});
  await page.evaluate(() => window.__synthAnimateToPanel('panel-2', 300));
  await page.waitForTimeout(4000);
  await page.screenshot({ path: shot });
}
await browser.close();

console.log(JSON.stringify({ ...result, real }, null, 2));
const near = (v, w, tol) => Math.abs(Number(v) - w) <= tol;
const checks = {
  arranque: result.boot.text === '0.00' && !result.boot.started,
  pin: result.pin.active && result.pin.started && result.pin.awake,
  frequency: Object.values(result.frequency).every(m => near(m.text, m.khz, m.step * 1.001)),
  silencio: result.silent.text === '0.00' && result.silent.mutations === 0,
  period: [1, 10, 100].every((n, i) => near(result.period[n], 1e6 / 440, 0.5) && result.period[n].split('.')[1].length === i + 1),
  units: near(result.units, 440, 1) && result.unitsAfter === result.units,
  oscillator: result.oscillator === '10000.00',
  ratio: result.ratioHolds.replace('.', '') === '1000000',
  reposo: near(result.unplugged.before, 0.44, 0.0101) && result.unplugged.text === '0.00' && result.unplugged.dormant,
  oscilador1: real.hz > 0 && near(real.text, real.hz / 1000, 0.002),
  errores: errors.length === 0
};
if (errors.length) console.log('Errores en la página:\n' + errors.join('\n'));
for (const [k, v] of Object.entries(checks)) console.log(`${v ? 'ok   ' : 'FALLA'} ${k}`);
const ok = Object.values(checks).every(Boolean);
console.log(ok ? 'OK' : 'FALLA');
process.exit(ok ? 0 : 1);
