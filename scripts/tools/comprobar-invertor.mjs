#!/usr/bin/env node
/**
 * Comprobación en Chromium del Invertor/Buffer dentro de la aplicación entera: sus dos pines del panel 6
 * (columna 65 y fila 122) lo despiertan, y los mandos del panel 4 corren e invierten la tensión que entra.
 *
 * Uso (desde la raíz del repo):
 *   npx http-server -p 8767 -c-1 &
 *   node scripts/tools/comprobar-invertor.mjs [http://localhost:8767/src/index.html]
 *
 * Sale con código 1 si algo no cuadra.
 */

import { chromium } from 'playwright';

const url = process.argv[2] || 'http://localhost:8767/src/index.html';
const browser = await chromium.launch({ args: ['--autoplay-policy=no-user-gesture-required'] });
const page = await browser.newPage({ viewport: { width: 1280, height: 900 } });
const errors = [];
page.on('pageerror', (e) => errors.push(String(e)));
page.on('console', (m) => {
  // Chromium sin pantalla no da permiso de MIDI: no tiene que ver con esto
  if (m.type() === 'error' && !/MIDI/.test(m.text())) errors.push(m.text());
});

await page.goto(url);
await page.waitForFunction(() => window._synthApp?._invertorBufferUI?.knobs?.offset, null, { timeout: 60000 });

const r = await page.evaluate(async () => {
  const app = window._synthApp;
  const espera = (ms) => new Promise(ok => setTimeout(ok, ms));
  await app.ensureAudio();
  await app.engine.ensureWorkletReady?.();
  const { sourceMap, destMap, connections } = app._panel6Routing;
  const donde = (mapa, vale) => [...mapa].find(([, x]) => vale(x))[0];
  const pin = async (fila, columna) => {
    app.largeMatrixControl.getPinElement(fila, columna).click();
    for (let i = 0; i < 100 && !connections[`${fila}:${columna}`]; i++) await espera(20);
  };
  const invertor = app._invertorBufferModule;
  const out = { paradoAlAbrir: !invertor.isStarted };

  // Joystick izquierdo (quieto, 0 V) → invertor → frecuencia del oscilador 1
  await pin(donde(sourceMap, s => s.kind === 'joystick' && s.side === 'left' && s.axis === 'x'),
    donde(destMap, d => d.kind === 'invertorBufferInput'));
  await pin(donde(sourceMap, s => s.kind === 'invertorBuffer'),
    donde(destMap, d => d.kind === 'oscFreqCV' && d.oscIndex === 0));
  await espera(100);
  out.despierto = !app.dormancyManager.isDormant('invertor-buffer');

  const ctx = app.engine.audioCtx;
  const fija = new ConstantSourceNode(ctx, { offset: 0.5 }); // 2 V, junto a lo que traiga el pin
  fija.connect(invertor.getInputNode());
  fija.start();
  const medidor = new AnalyserNode(ctx, { fftSize: 256 });
  invertor.getOutputNode().connect(medidor);
  const { gain, offset } = app._invertorBufferUI.knobs;
  const lee = async (g, o) => {
    gain.setValue(g);
    offset.setValue(o);
    await espera(500);
    const b = new Float32Array(256);
    medidor.getFloatTimeDomainData(b);
    return +(4 * b[128]).toFixed(4);
  };
  out.voltios = {
    igual: await lee(5, 0), nada: await lee(0, 0), reves: await lee(-5, 0),
    corrida: await lee(5, 1), corridaYDelReves: await lee(-5, 1), tope: await lee(5, 5)
  };
  const patch = app._invertorBufferUI.serialize();
  app._invertorBufferUI.deserialize({ gain: 1, offset: -1 });
  app._invertorBufferUI.deserialize(patch);
  out.patch = app._invertorBufferUI.serialize();
  return out;
});
await browser.close();
console.log(JSON.stringify(r, null, 2));

const cerca = (a, b) => Math.abs(a - b) < 0.01;
const v = r.voltios;
const ok = r.paradoAlAbrir && r.despierto && errors.length === 0
  && cerca(v.igual, 2 * 0.9697) && cerca(v.nada, 0) && cerca(v.reves, -2 * 0.9901)
  && cerca(v.corrida, 4.4 * 0.9697) && cerca(v.corridaYDelReves, -4.4 * 0.9901) && cerca(v.tope, 10.5 * 0.9697)
  && r.patch.gain === 5 && r.patch.offset === 5;
if (errors.length) console.log('Errores en la página:\n' + errors.join('\n'));
console.log(ok ? 'OK' : 'FALLA');
process.exit(ok ? 0 : 1);
