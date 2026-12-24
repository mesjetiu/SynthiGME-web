#!/usr/bin/env node
// La aplicación de escritorio en un Linux con PipeWire y una tarjeta de 4 canales, en otro ordenador: el multicanal entero, como lo pone cualquiera (Ajustes ›
// Audio), y lo que llega de verdad a la tarjeta. La aplicación se abre allí con --inspect=9229 --remote-debugging-port=9222, y aquí llegan por un túnel.
//   ALLI='orden a la que se le da lo que hay que ejecutar en la sesión de allí' TARJETA='nodo de la tarjeta' LINEAS='toma1 toma2 toma3 toma4' ABRE='orden que la abre' node aplicacion.mjs
//   TARJETA: el nodo cuyo monitor dice lo que sale (<TARJETA>:monitor_AUX0…). LINEAS: las cuatro tomas de entrada a las que se enlaza Out 1 a 4.
//   EXTRA=guion.mjs   además, uno de design/multicanal/aplicacion (entradas.mjs, largo.mjs)      FOTOS=carpeta
import { execFileSync } from 'node:child_process';
import { chromium } from 'playwright';
import WebSocket from 'ws';

const { ALLI, TARJETA, LINEAS = '', EXTRA, FOTOS, CARPETA = '/tmp' } = process.env;
const espera = (ms) => new Promise(r => setTimeout(r, ms));
const alli = (orden, opciones) => execFileSync('/bin/sh', ['-c', `${ALLI} "$0"`, orden], { maxBuffer: 1 << 28, ...opciones });
const pw = (orden) => { try { return alli(orden, { encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] }).trim(); } catch (e) { return `ERR ${e.stderr}`.trim(); } };
let mal = 0;
const comprobar = (que, ok, detalle = '') => { if (!ok) mal++; console.log(`${ok ? 'BIEN' : 'MAL '} ${que} ${detalle}`); };

let app, p;
const conecta = async () => {
  app = await chromium.connectOverCDP('http://127.0.0.1:9222');
  p = app.contexts()[0].pages()[0];
  await p.waitForFunction(() => window._synthApp?.audioSettingsModal, null, { timeout: 60000 });
  p.on('console', m => /multicanal|error/i.test(m.text()) && console.log('  >', m.text().slice(0, 200)));
};
/** Algo en el proceso principal, por su inspector (`e`: electron). */
const principal = async (expresion) => {
  const [{ webSocketDebuggerUrl }] = await (await fetch('http://127.0.0.1:9229/json/list')).json();
  const ws = new WebSocket(webSocketDebuggerUrl);
  await new Promise((r, m) => { ws.on('open', r); ws.on('error', m); });
  ws.send(JSON.stringify({ id: 1, method: 'Runtime.evaluate', params: { expression: `(async () => { const e = process.mainModule.require('electron'); return JSON.stringify([await (${expresion})]); })()`, awaitPromise: true, returnByValue: true } }));
  const r = await new Promise(f => ws.on('message', m => { const x = JSON.parse(m); if (x.id === 1) f(x.result); }));
  ws.close();
  if (r.exceptionDetails) throw new Error(r.exceptionDetails.exception?.description);
  return JSON.parse(r.result.value)[0];
};
const enLaPagina = (js) => principal(`e.BrowserWindow.getAllWindows()[0].webContents.executeJavaScript(${JSON.stringify(js)}, true)`);
const estado = () => p.evaluate(async () => {
  const a = window._synthApp, m = a.audioSettingsModal, c = a._multicanal, ctx = a.engine.audioCtx;
  const pide = (n) => new Promise(f => { n.port.onmessage = x => f(x.data); n.port.postMessage('estado'); });
  return { api: { ...window.multicanalAPI }, modo: m.outputMode, canales: a.engine.physicalChannels, entradas: !!a._multichannelInputActive, cruce: c && await pide(c.entra),
    leen: c && await Promise.all(c.entradas.map(pide)), hz: ctx.sampleRate, base: +(ctx.baseLatency * 1000).toFixed(1), salida: +(ctx.outputLatency * 1000).toFixed(1), toasts: [...document.querySelectorAll('.toast')].map(x => x.textContent) };
});
const despierta = async () => { await p.mouse.click(720, 3); await p.evaluate(() => window._synthApp.ensureAudio()); await espera(3000); };

/** Lo que pasa por estas tomas, grabado allí un momento: un valor tras otro, por canales. */
function graba(tomas, segundos = 1.5) {
  const n = tomas.length, f = `${CARPETA}/oye.raw`;
  const orden = [
    `pw-cat --record --raw --target 0 --channels ${n} --channel-map ${tomas.map((_, i) => `AUX${i}`).join()} --format f32 --rate 48000 -P '{ node.name=grabadora node.autoconnect=false }' ${f} >/dev/null 2>&1 &`,
    'g=$!; sleep 0.6;', ...tomas.map((t, i) => `pw-link '${t}' grabadora:input_AUX${i};`), `sleep ${segundos + 0.4}; kill -INT $g; wait $g; cat ${f}; rm ${f}`
  ].join(' ');
  const b = alli(orden);
  return new Float32Array(b.buffer.slice(b.byteOffset, b.byteOffset + Math.floor(b.length / 4 / n) * 4 * n));
}
/** Las notas que suenan en cada una. */
async function oye(tomas, notas) {
  const x = graba(tomas), n = tomas.length;
  const largo = 48000, ini = x.length / n - largo - 4800;
  return tomas.map((_, c) => {
    const suenan = notas.filter(hz => { let s = 0, q = 0; for (let k = 0; k < largo; k++) { const v = x[(ini + k) * n + c], w = 2 * Math.PI * hz * k / 48000; s += v * Math.sin(w); q += v * Math.cos(w); } return 2 * Math.hypot(s, q) / largo > 0.004; });
    return suenan;
  });
}
const NOTAS = [...[300, 400, 500, 600, 700, 800, 900, 1000], ...[2000, 2100, 2200, 2300]];
const tonos = () => p.evaluate(() => {
  if (window.__tonos) return;   // dos veces la misma nota se anulan según el instante
  window.__tonos = true;
  const a = window._synthApp, e = a.engine, c = e.audioCtx;
  const tono = (nodo, f) => { const o = c.createOscillator(), g = c.createGain(); o.frequency.value = f; g.gain.value = 0.03; o.connect(g).connect(nodo); o.start(); };
  e.outputBuses.forEach((b, i) => { tono(b.input, 300 + 100 * i); e.setOutputLevel(i, 1); e.setOutputMute(i, false); });
  a._treatmentSendModules.forEach((m, i) => { m.start(); m.setLevel(10); tono(m.getInputNode(), 2000 + 100 * i); });
});
const monitores = [0, 1, 2, 3].map(i => `${TARJETA}:monitor_AUX${i}`);

// ── En estéreo, recién puesta ──
await conecta();
await despierta();
console.log('estéreo', JSON.stringify(await estado()));
await tonos();
await espera(500);
if (TARJETA) console.log('  por la tarjeta salen:', JSON.stringify(await oye(monitores, NOTAS)));
if (FOTOS) await p.screenshot({ path: `${FOTOS}/linux-estereo.png` });

// ── A multicanal, por Ajustes: se cierra y se vuelve a abrir ──
if ((await estado()).modo !== 'multichannel') {
  const cual = async () => (await (await fetch('http://127.0.0.1:9229/json/list', { signal: AbortSignal.timeout(2000) })).json())[0].id;
  const antes = await cual();
  await principal('(e.dialog.showMessageBox = async () => ({ response: 0 }), 1)');   // «¿Volver a abrir?»: sí
  await p.evaluate(() => document.querySelector('.settings-modal__tab')?.checkVisibility({ visibilityProperty: true }) || document.dispatchEvent(new CustomEvent('synth:toggleSettings')));
  await p.locator('.settings-modal__tab', { hasText: 'Audio' }).click();
  const t = Date.now();
  p.selectOption('#output-mode', 'multichannel').catch(() => {});
  let vuelve = false;
  for (; !vuelve && Date.now() - t < 60000; await espera(200)) vuelve = await cual().then(id => id !== antes, () => false);
  console.log('  ha tardado', Date.now() - t, 'ms');
  await espera(8000);
  // El puerto de la página lo hereda la copia vieja y no contesta: se mira por el otro, y se abre una sin herencias
  const r = JSON.parse(await enLaPagina('(async () => { const a = window._synthApp; await a.ensureAudio(); await new Promise(r => setTimeout(r, 3000)); return JSON.stringify({ activo: window.multicanalAPI.activo, modo: a.audioSettingsModal.outputMode, canales: a.engine.physicalChannels, entradas: !!a._multichannelInputActive, audio: a.engine.audioCtx.state }); })()'));
  comprobar('se cierra, se vuelve a abrir sola y da las 16 y las 12', vuelve && r.activo && r.canales === 16 && r.entradas, JSON.stringify(r));
  await principal('(setTimeout(() => e.app.quit(), 300), e.app.removeAllListeners("before-quit"), e.BrowserWindow.getAllWindows()[0].destroy(), 1)').catch(() => {});
  await espera(4000);
  comprobar('al cerrar no queda nada', !pw('pw-link -o; ls $XDG_RUNTIME_DIR').includes('ynthi'));
  execFileSync('/bin/sh', ['-c', process.env.ABRE]);
  await espera(9000);
  await conecta();
  await despierta();
}
const e = await estado();
console.log('multicanal', JSON.stringify(e));
comprobar('16 salidas y 12 entradas', e.modo === 'multichannel' && e.api.activo && e.canales === 16 && e.entradas);
const enlaces = pw('pw-link -l');
const salidas = pw('pw-link -o').split('\n').filter(l => /^SynthiGME-(Out|Pan)/.test(l)), entradas = pw('pw-link -i').split('\n').filter(l => /^SynthiGME-(Input|Return)/.test(l));
comprobar('las tomas en PipeWire', salidas.length === 16 && entradas.length === 12, `${salidas.length} y ${entradas.length}`);
const deSerie = [];
let toma = '';
for (const l of enlaces.split('\n')) { if (/^\S/.test(l)) toma = l; else if (/\|->/.test(l) && toma.startsWith('SynthiGME')) deSerie.push([toma, l.replace(/.*\|-> /, '')]); else if (/\|<-/.test(l) && /^SynthiGME-(Input|Return)/.test(toma)) deSerie.push([l.replace(/.*\|<- /, ''), toma]); }
console.log('  enlazadas solas:', deSerie.map(x => x.join(' → ')).join(' | '));

// Lo de Out 1 y lo de Pan 1-4, que van por tarjetas distintas, ¿a la vez? Un chasquido por segundo, y las muestras que se llevan
await p.evaluate(() => {
  const e = window._synthApp.engine, c = e.audioCtx, s = window.__chasquido = c.createBufferSource();
  s.buffer = c.createBuffer(1, 48000, 48000);
  s.buffer.getChannelData(0)[0] = 0.5;
  s.loop = true;
  s.connect(e.outputBuses[0].input);
  e.setOutputLevel(0, 1);
  s.start();
});
await espera(1500);
const x = graba(['SynthiGME-Out-1-8:monitor_Out_1', 'SynthiGME-Pan-Send:monitor_Pan_1-4_L'], 2.2);
const pico = (canal, desde, hasta) => { let m = desde; for (let k = desde; k < hasta; k++) if (Math.abs(x[2 * k + canal]) > Math.abs(x[2 * m + canal])) m = k; return [m, Math.abs(x[2 * m + canal])]; };
const [en, alto] = pico(0, 24000, x.length / 2 - 24000), [en2, alto2] = pico(1, en - 8000, en + 8000);
comprobar('las dos tarjetas, clavadas', alto > 0.001 && alto2 > 0.0005 && en === en2, `${en2 - en} muestras (${alto.toFixed(4)} y ${alto2.toFixed(4)})`);
const faltaban = (await estado()).cruce.faltas;
await espera(10000);
const c = (await estado()).cruce;
comprobar('sin faltas en diez segundos', c.faltas === faltaban, JSON.stringify(c));
await p.evaluate(() => window.__chasquido.stop());

await tonos();
await espera(500);
const cada = await oye(salidas, NOTAS);
const debe = (t) => { const m = t.match(/Out_(\d)|Send_(\d)|Pan_(\d)/); return m[1] ? [200 + 100 * m[1]] : m[2] ? [1900 + 100 * m[2]] : m[3] === '1' ? NOTAS.slice(0, 4) : NOTAS.slice(4, 8); };
const buenas = salidas.filter((t, i) => String(cada[i]) === String(debe(t)));
comprobar('cada salida en su toma, y nada más en ella', buenas.length === 16, `${buenas.length}/16 ${buenas.length === 16 ? '' : JSON.stringify(salidas.map((t, i) => [t, cada[i]]))}`);
if (TARJETA) console.log('  por la tarjeta salen, de serie:', JSON.stringify(await oye(monitores, NOTAS)));

if (LINEAS) {
  for (const [de, a] of deSerie.filter(([, a]) => !a.startsWith('SynthiGME'))) pw(`pw-link -d '${de}' '${a}'`);
  const lineas = LINEAS.split(' ');
  const cable = (i) => [salidas.find(s => s.endsWith(`Out_${i + 1}`)), lineas[i]];
  lineas.forEach((_, i) => pw(`pw-link '${cable(i)[0]}' '${cable(i)[1]}'`));
  await espera(500);
  const r = await oye(monitores, NOTAS);
  comprobar('Out 1 a 4, cada una por su canal de la tarjeta', String(r) === '300,400,500,600', JSON.stringify(r));
  lineas.forEach((_, i) => pw(`pw-link -d '${cable(i)[0]}' '${cable(i)[1]}'`));
}

// ── Las doce entradas: cada una con una salida distinta. Lo que ya traían enlazado (un micrófono), se suelta y se vuelve a poner ──
const puestas = deSerie.filter(([, a]) => /^SynthiGME-(Input|Return)/.test(a));
for (const [de, a] of puestas) pw(`pw-link -d '${de}' '${a}'`);
const vuelta = entradas.map(t => { const m = t.match(/amp_(\d)|Return_(\d)/); return [salidas.find(s => s.endsWith(m[1] ? `Out_${m[1]}` : `Send_${m[2]}`)), t]; });
for (const [de, a] of vuelta) pw(`pw-link '${de}' '${a}'`);
await espera(1500);
const llega = await p.evaluate(async () => {
  const a = window._synthApp, c = a.engine.audioCtx;
  const oye = (n) => { const x = c.createAnalyser(); x.fftSize = 16384; n.connect(x); return x; };
  const doce = [...Array.from({ length: 8 }, (_, i) => a.inputAmplifiers.getInputNode(i)), ...a._treatmentReturnModules.map(r => r.getInputNode())];
  for (const g of a.inputAmplifiers.gainNodes) g.gain.value = 1;
  for (const r of a._treatmentReturnModules) r.getInputNode().gain.value = 1;
  const x = doce.map(oye);
  await new Promise(q => setTimeout(q, 1200));
  return x.map(n => { const f = new Float32Array(n.frequencyBinCount); n.getFloatFrequencyData(f); const m = f.reduce((q, v, k) => v > f[q] ? k : q, 1); return f[m] > -70 ? Math.round(m * c.sampleRate / n.fftSize) : 0; });
});
comprobar('las doce entradas, cada una con lo suyo', llega.every((f, i) => Math.abs(f - NOTAS[i]) < 5), JSON.stringify(llega));
for (const [de, a] of vuelta) pw(`pw-link -d '${de}' '${a}'`);
if (EXTRA) await (await import(EXTRA)).default({ app, p, pw, estado });
console.log('al final', JSON.stringify(await estado()));
if (FOTOS) await p.screenshot({ path: `${FOTOS}/linux-multicanal.png` });
console.log(mal ? `\n${mal} mal` : '\ntodo bien');
process.exit(mal ? 1 : 0);
