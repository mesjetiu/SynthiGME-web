#!/usr/bin/env node
/**
 * Comprobación en Chromium de los slew limiters y los envelope followers
 * dentro de la app entera (no solo los worklets, que ya cubren los tests de
 * audio): que los módulos existen, que sus mandos del panel 4 los mueven, que
 * los pines de las matrices conectan y los despiertan, y que suenan.
 *
 * Uso (desde la raíz del repo):
 *   npx http-server -p 8767 -c-1 &      # sirve la raíz
 *   node scripts/tools/comprobar-slew-follower.mjs [http://localhost:8767]
 *
 * Sale con código 1 si algo no cuadra.
 */

import { chromium } from 'playwright';

const base = process.argv[2] || 'http://localhost:8767';
const browser = await chromium.launch({
  args: ['--autoplay-policy=no-user-gesture-required']
});
const page = await browser.newPage();
const errors = [];
page.on('pageerror', (e) => errors.push(String(e)));
page.on('console', (m) => {
  // Chromium sin pantalla no da permiso de MIDI: no tiene que ver con esto
  if (/MIDI/.test(m.text())) return;
  if (m.type() === 'error' || /process-error/.test(m.text())) errors.push(m.text());
});

await page.goto(`${base}/src/index.html`);
await page.waitForFunction(() => window._synthApp?._slewLimiterModules?.length === 3, null, { timeout: 60000 });

const result = await page.evaluate(async () => {
  const app = window._synthApp;
  const out = {};
  await app.ensureAudio();
  await app.engine.ensureWorkletReady?.();

  out.modules = {
    slew: app._slewLimiterModules.length,
    follower: app._envelopeFollowerModules.length,
    slewUIs: Object.keys(app._slewLimiterUIs),
    followerUIs: Object.keys(app._envelopeFollowerUIs)
  };

  // Mandos → módulos
  app._slewLimiterUIs['slewLimiter2-module'].knobs.rate.setValue(4);
  app._envelopeFollowerUIs['envelopeFollower1-module'].knobs.level.setValue(10);
  out.knobs = {
    slew2: app._slewLimiterModules[1].values.rate,
    follower1: app._envelopeFollowerModules[0].values.level
  };

  // Pines: busca la fila y la columna físicas por lo que hay detrás
  const find = (map, pred) => [...map.entries()].find(([, v]) => pred(v))?.[0];
  const p6 = app._panel6Routing;
  const p5 = app._panel3Routing;
  const rowFollower1 = find(p6.sourceMap, s => s.kind === 'envelopeFollower' && s.index === 0);
  const colSlew2In = find(p6.destMap, d => d.kind === 'slewLimiterInput' && d.index === 1);
  const colFollower1In = find(p5.destMap, d => d.kind === 'envelopeFollowerInput' && d.index === 0);
  out.coords = { rowFollower1, colSlew2In, colFollower1In };

  const click = (matrix, r, c) => {
    const btn = matrix.getPinElement(r, c);
    btn?.click();
    return !!btn?.classList.contains('active');
  };
  out.pins = {
    follower1ToSlew2: click(app.largeMatrixControl, rowFollower1, colSlew2In)
  };
  // El pin conecta cuando sus módulos han arrancado, unos milisegundos después
  for (let i = 0; i < 100 && !p6.connections[`${rowFollower1}:${colSlew2In}`]; i++) await new Promise(r => setTimeout(r, 20));
  app.dormancyManager?.flushPendingUpdate?.();
  out.awake = {
    slew2: !app.dormancyManager.isDormant('slew-limiter-2'),
    follower1: !app.dormancyManager.isDormant('envelope-follower-1'),
    slew1: !app.dormancyManager.isDormant('slew-limiter-1')
  };
  out.started = {
    slew2: app._slewLimiterModules[1].isStarted,
    follower1: app._envelopeFollowerModules[0].isStarted,
    worklet: app._slewLimiterModules[1].workletNode?.constructor?.name
  };

  // Que suene: un tono de 1 kHz a la entrada del follower 1 (Range a 10) y,
  // detrás, el slew 2 (Slew Rate 4) por el pin de la matriz
  const ctx = app.engine.audioCtx;
  const osc = new OscillatorNode(ctx, { frequency: 1000 });
  const g = new GainNode(ctx, { gain: 0.05 });
  osc.connect(g).connect(app._envelopeFollowerModules[0].getInputNode());
  osc.start();
  const probe = (node) => {
    const a = new AnalyserNode(ctx, { fftSize: 2048 });
    node.connect(a);
    return a;
  };
  const aFollower = probe(app._envelopeFollowerModules[0].getOutputNode());
  const aSlew = probe(app._slewLimiterModules[1].getOutputNode());
  const read = (a) => {
    const buf = new Float32Array(a.fftSize);
    a.getFloatTimeDomainData(buf);
    return 4 * buf.reduce((s, v) => s + v, 0) / buf.length;
  };
  const t0 = performance.now();
  await new Promise(r => setTimeout(r, 600));
  out.volts = { follower1: read(aFollower), slew2: read(aSlew), ms: Math.round(performance.now() - t0) };
  osc.stop();
  out.ctxState = ctx.state;
  return out;
});

await browser.close();

console.log(JSON.stringify(result, null, 2));
const ok = result.modules.slew === 3 && result.modules.follower === 2
  && result.knobs.slew2 === 4 && result.knobs.follower1 === 10
  && result.pins.follower1ToSlew2
  && result.awake.slew2 && result.awake.follower1 && !result.awake.slew1
  && result.started.worklet === 'AudioWorkletNode'
  && result.volts.follower1 > 1 && result.volts.slew2 > 1
  && errors.length === 0;
if (errors.length) console.log('Errores en la página:\n' + errors.join('\n'));
console.log(ok ? 'OK' : 'FALLA');
process.exit(ok ? 0 : 1);
