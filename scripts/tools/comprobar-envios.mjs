#!/usr/bin/env node
/**
 * Comprobación en Chromium de los envíos y retornos para equipo externo
 * dentro de la app entera: que los módulos existen, que los mandos del panel 2
 * los mueven con su curva LOG, que los pines de la matriz de audio conectan y
 * los despiertan, y que la señal pasa con la ganancia del mando.
 *
 * Uso (desde la raíz del repo):
 *   npx http-server -p 8767 -c-1 &      # sirve la raíz
 *   node scripts/tools/comprobar-envios.mjs [http://localhost:8767]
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
await page.waitForFunction(() => window._synthApp?._treatmentReturnModules?.length === 4, null, { timeout: 60000 });

const result = await page.evaluate(async () => {
  const app = window._synthApp;
  const out = {};
  await app.ensureAudio();
  await app.engine.ensureWorkletReady?.();

  out.modules = {
    sends: app._treatmentSendModules.length,
    returns: app._treatmentReturnModules.length,
    sendUIs: Object.keys(app._treatmentSendUIs),
    returnUIs: Object.keys(app._treatmentReturnUIs)
  };

  // Mandos → módulos
  app._treatmentSendUIs['extTreatmentSend1-module'].knobs.level.setValue(10);
  app._treatmentReturnUIs['extTreatmentReturn2-module'].knobs.level.setValue(5);
  out.knobs = {
    send1: app._treatmentSendModules[0].getLevel(),
    return2: app._treatmentReturnModules[1].getLevel()
  };

  // Pines: la fila y la columna físicas por lo que hay detrás
  const find = (map, pred) => [...map.entries()].find(([, v]) => pred(v))?.[0];
  const p5 = app._panel3Routing;
  const rowOsc1 = find(p5.sourceMap, s => s.kind === 'panel3Osc' && s.oscIndex === 0 && s.channelId === 'sineSaw');
  const colSend1 = find(p5.destMap, d => d.kind === 'treatmentSendInput' && d.index === 0);
  const rowReturn2 = find(p5.sourceMap, s => s.kind === 'treatmentReturn' && s.index === 1);
  const colOut1 = find(p5.destMap, d => d.kind === 'outputBus' && d.bus === 1);
  out.coords = { rowOsc1, colSend1, rowReturn2, colOut1 };

  const click = (matrix, r, c) => {
    const btn = matrix.getPinElement(r, c);
    btn?.click();
    return !!btn?.classList.contains('active');
  };
  out.pins = {
    osc1ToSend1: click(app.largeMatrixAudio, rowOsc1, colSend1),
    return2ToOut1: click(app.largeMatrixAudio, rowReturn2, colOut1)
  };
  await new Promise(r => setTimeout(r, 100));
  app.dormancyManager?.flushPendingUpdate?.();
  out.awake = {
    send1: !app.dormancyManager.isDormant('treatment-send-1'),
    return2: !app.dormancyManager.isDormant('treatment-return-2'),
    send2: !app.dormancyManager.isDormant('treatment-send-2'),
    return1: !app.dormancyManager.isDormant('treatment-return-1')
  };
  out.started = {
    send1: app._treatmentSendModules[0].isStarted,
    return2: app._treatmentReturnModules[1].isStarted
  };

  // Que pase la señal: un tono de 440 Hz a 0,5 a la entrada de cada uno; a
  // la salida, el envío 1 (LEVEL 10) lo deja igual y el retorno 2 (LEVEL 5)
  // lo baja ~21 dB
  const ctx = app.engine.audioCtx;
  const osc = new OscillatorNode(ctx, { frequency: 440 });
  const g = new GainNode(ctx, { gain: 0.5 });
  osc.connect(g);
  g.connect(app._treatmentSendModules[0].getInputNode());
  g.connect(app._treatmentReturnModules[1].getInputNode());
  osc.start();
  const probe = (node) => {
    const a = new AnalyserNode(ctx, { fftSize: 4096 });
    node.connect(a);
    return a;
  };
  const aSend = probe(app._treatmentSendModules[0].getOutputNode());
  const aRet = probe(app._treatmentReturnModules[1].getOutputNode());
  const rms = (a) => {
    const buf = new Float32Array(a.fftSize);
    a.getFloatTimeDomainData(buf);
    return Math.sqrt(buf.reduce((s, v) => s + v * v, 0) / buf.length);
  };
  await new Promise(r => setTimeout(r, 500));
  const ref = 0.5 / Math.SQRT2;
  out.gainDb = {
    send1: 20 * Math.log10(rms(aSend) / ref),
    return2: 20 * Math.log10(rms(aRet) / ref)
  };
  osc.stop();

  // Tooltips de la matriz
  const { getLabelForSource, getLabelForDest } = await import('./assets/js/ui/matrixTooltip.js');
  out.labels = {
    send: getLabelForDest({ kind: 'treatmentSendInput', index: 2 }),
    ret: getLabelForSource({ kind: 'treatmentReturn', index: 3 })
  };

  out.ctxState = ctx.state;
  return out;
});

await browser.close();

console.log(JSON.stringify(result, null, 2));
const ok = result.modules.sends === 4 && result.modules.returns === 4
  && result.knobs.send1 === 10 && result.knobs.return2 === 5
  && result.pins.osc1ToSend1 && result.pins.return2ToOut1
  && result.awake.send1 && result.awake.return2 && !result.awake.send2 && !result.awake.return1
  && result.started.send1 && result.started.return2
  && Math.abs(result.gainDb.send1) < 0.2
  && Math.abs(result.gainDb.return2 - (-20.9)) < 0.3
  && !!result.labels.send && !!result.labels.ret
  && errors.length === 0;
if (errors.length) console.log('Errores en la página:\n' + errors.join('\n'));
console.log(ok ? 'OK' : 'FALLA');
process.exit(ok ? 0 : 1);
