#!/usr/bin/env node
// Lo que tarda de verdad un navegador en Windows: le pide el ruido de vuelta.ps1 (que graba y da la hora, con `-Modo nada -Reloj 9555`) y apunta cuándo lo pidió.
//   node design/tarjetas/vuelta.mjs <puerto del navegador> <peticiones.json>      y luego: vuelta.py <prefijo> <peticiones.json>
//   VECES=12 · COLCHON=interactive|0.003|… · NIVEL=0.03 (por debajo no se ve la fuga; con los altavoces sin corriente y nadie con cascos)
//   WEB=<dirección>   el ruido, por el contexto del Synthi de verdad, abierto allí y casi mudo, en vez de por uno pelado
//   SONIDO=ritmo SEGUNDOS=90   con WEB: después de medir, lo deja sonando y cuenta los huecos (VECES=0, solo eso) · ANTES=<orden> lo que se hace aquí al empezar a contar
//   APP=1              la aplicación de escritorio, por su puerto: su propia ventana, en vez de una pestaña nueva, y sin la norma que no le deja preguntar la hora · CANAL=4   con los 16: el ruido, por la entrada 4 de su mezcla, que es Out 1
//   con WEB o APP dice además cuándo cae cada hueco, en segundos desde que el sonido arranca (mira el contador cada medio segundo)
//   SALIDA=<trozo del nombre>   la tarjeta; sin ella, la de por omisión
import { writeFileSync } from 'node:fs';
import { execSync } from 'node:child_process';
import { chromium } from 'playwright';
const [puerto = 9333, fuera = 'peticiones.json'] = process.argv.slice(2);
const { VECES = 12, COLCHON = 'interactive', NIVEL = 0.03, APP, CANAL, SALIDA = '', RELOJ = 9555, SONIDO, SEGUNDOS = 90, ANTES } = process.env;
let { WEB } = process.env;
const hora = `http://127.0.0.1:${RELOJ}/`;
const nav = await chromium.connectOverCDP(`http://127.0.0.1:${puerto}`);
while (APP && !nav.contexts()[0].pages().length) await new Promise(r => setTimeout(r, 500));
const page = APP ? nav.contexts()[0].pages()[0] : await nav.contexts()[0].newPage();
if (APP) { WEB = page.url(); await (await nav.contexts()[0].newCDPSession(page)).send('Page.setBypassCSP', { enabled: true }); }
// La salida, al nacer el contexto, y que nadie la cambie: el Synthi vuelve solo a la que tiene guardada
await page.addInitScript(() => { window._salida = sessionStorage._salida; const A = window.AudioContext; window.AudioContext = class extends A { constructor(o) { super({ ...o, ...(window._salida ? { sinkId: window._salida } : {}) }); } setSinkId(id) { return window._salida ? Promise.resolve() : super.setSinkId(id); } }; });
if (WEB) {
  await page.addInitScript((c) => { for (const [k, v] of Object.entries({ 'synthigme-telemetry-enabled': 'false', 'synthigme-encender-al-abrir': 'true', 'synthigme-invitacion-vista': 'true', 'synthigme-restore-on-start': 'false', 'synthigme-language': 'es', 'synthigme-latency-mode': c })) localStorage.setItem(k, v); }, COLCHON);
  await page.goto(WEB, { timeout: 120000 });
  await page.waitForFunction(() => window._synthApp?.audioSettingsModal && !document.querySelector('.splash, #splash'), null, { timeout: 120000 });
  await page.waitForTimeout(3000);
} else {
  for (let i = 0; ; i++) try { await page.goto(`${hora}pagina`); break; } catch (e) { if (i > 40) throw e; await page.waitForTimeout(500); }
}
if (SALIDA) await nav.contexts()[0].grantPermissions(['microphone'], { origin: new URL(page.url()).origin });   // para ver los nombres de las salidas; el micrófono no se abre
if (SALIDA) await page.evaluate(async (t) => {
  const d = (await navigator.mediaDevices.enumerateDevices()).find(x => x.kind === 'audiooutput' && x.label.includes(t) && !/^(default|communications)$/.test(x.deviceId));
  if (!d) throw new Error(`no hay ninguna salida con «${t}»`);
  window._salida = sessionStorage._salida = d.deviceId;
}, SALIDA);
// El Synthi crea el suyo al cargar: se recarga con la salida ya sabida
if (SALIDA && WEB) { await page.reload({ timeout: 120000 }); await page.waitForFunction(() => window._synthApp?.audioSettingsModal && !document.querySelector('.splash, #splash'), null, { timeout: 120000 }); await page.waitForTimeout(3000); }
await page.mouse.click(720, 3);
const res = await page.evaluate(async ({ VECES, COLCHON, NIVEL, WEB, CANAL, hora }) => {
  const espera = (ms) => new Promise(r => setTimeout(r, ms));
  let c;
  if (WEB) {
    window._synthApp.ensureAudio();
    while (window._synthApp.engine.audioCtx?.state !== 'running' || !window._synthApp.engine.workletReady) await espera(200);
    c = window._synthApp.engine.audioCtx;
    const caen = window._caen = []; let van = 0, ms = 0;
    setInterval(() => { const p = c.playbackStats; if (p && p.underrunEvents !== van) { caen.push([+c.currentTime.toFixed(1), p.underrunEvents - van, +(1000 * p.underrunDuration - ms).toFixed(1)]); van = p.underrunEvents; ms = 1000 * p.underrunDuration; } }, 500);
    for (const g of window._synthApp.engine.masterGains) g.gain.value = 0.0005;
  } else {
    c = new AudioContext({ latencyHint: isNaN(COLCHON) ? COLCHON : Number(COLCHON) }); await c.resume();
  }
  // Que no suelte la tarjeta entre petición y petición
  const k = c.createConstantSource(), kg = c.createGain(); kg.gain.value = 1e-5; k.connect(kg).connect(c.destination); k.start();
  const b = c.createBuffer(1, 48000, 48000), r = b.getChannelData(0);
  for (let i = 0, x = 1; i < 48000; i++) { x ^= x << 13; x >>>= 0; x ^= x >>> 17; x ^= x << 5; x >>>= 0; r[i] = (x & 1 ? 1 : -1) * NIVEL; }
  // La hora de la sonda: la ida y vuelta más corta de 40, partida por la mitad
  const ajusta = async () => { let m = { v: 1e9 }; for (let i = 0; i < 40; i++) { const a = performance.now(), q = Number(await (await fetch(hora + 'hora', { cache: 'no-store' })).text()), z = performance.now(); if (z - a < m.v) m = { v: z - a, d: q / 1e4 - (a + z) / 2 }; } return m; };
  await espera(2500);
  const a1 = VECES ? await ajusta() : { v: 0, d: 0 }, pide = [];
  for (let i = 0; i < VECES; i++) {
    const s = c.createBufferSource(); s.buffer = b; if (CANAL) s.connect(window._synthApp.engine.merger, 0, Number(CANAL)); else s.connect(c.destination);
    const t = performance.now(); s.start(); pide.push(t); await espera(1250 + Math.random() * 40);
  }
  const a2 = VECES ? await ajusta() : a1, p = c.playbackStats;
  return { a1, a2, base: 1000 * c.baseLatency, sale: 1000 * c.outputLatency, hz: c.sampleRate, estado: c.state, huecos: p?.underrunEvents ?? null, perdido: p ? 1000 * p.underrunDuration : null, pide: pide.map(t => Math.round((t + (a1.d + a2.d) / 2) * 1e4)) };
}, { VECES: Number(VECES), COLCHON, NIVEL: Number(NIVEL), WEB, CANAL, hora });
writeFileSync(fuera, JSON.stringify(res.pide));
console.log(`${nav.version()} · colchón ${COLCHON}: base ${res.base.toFixed(1)}, declara ${res.sale.toFixed(1)} ms, ${res.hz} Hz, ${res.estado}, huecos ${res.huecos} (${res.perdido?.toFixed(0)} ms) · reloj ±${(res.a1.v / 2).toFixed(2)}, deriva ${(res.a2.d - res.a1.d).toFixed(2)} ms`);
if (WEB && SONIDO) {
  const pide = await page.evaluate((id) => { document.dispatchEvent(new CustomEvent('synth:sonidos', { detail: { id } })); return window._synthApp.engine.audioCtx.currentTime; }, SONIDO);
  await page.waitForTimeout(6000);
  const pines = await page.evaluate(() => Object.keys(window._synthApp._panel3Routing.connections).length + Object.keys(window._synthApp._panel6Routing.connections).length);
  if (!pines) throw new Error(`${SONIDO}: no hay ningún pin puesto`);
  if (ANTES) { console.log(`  ${execSync(ANTES, { encoding: 'utf8' }).trim()}`); await page.waitForTimeout(3000); }
  const mira = () => page.evaluate(() => { const c = window._synthApp.engine.audioCtx, p = c.playbackStats; return { t: c.currentTime, r: performance.now() / 1000, base: 1000 * c.baseLatency, sale: 1000 * c.outputLatency, n: p?.underrunEvents ?? null, d: 1000 * (p?.underrunDuration ?? 0) }; });
  const a = await mira(); await page.waitForTimeout(1000 * SEGUNDOS); const z = await mira();
  console.log(`${SONIDO}, ${pines} pines, colchón ${COLCHON}: base ${z.base.toFixed(1)}, declara ${z.sale.toFixed(1)} · reloj ${(100 * (z.t - a.t) / (z.r - a.r)).toFixed(2)} % · ${z.n === null ? 'huecos: no los dice' : `${z.n - a.n} huecos (${(z.d - a.d).toFixed(1)} ms) en ${(z.r - a.r).toFixed(0)} s`} · pedido en el segundo ${pide.toFixed(1)}, contado del ${a.t.toFixed(1)} al ${z.t.toFixed(1)}`);
}
if (WEB) console.log(`huecos, [segundo, cuántos, ms]: ${JSON.stringify(await page.evaluate(() => window._caen))}`);
if (!APP) await page.close();
await nav.close();
