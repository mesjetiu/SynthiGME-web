#!/usr/bin/env node
// Lo publicado, no src/: hace tutoriales enteros en la web de Pages entrando por el menú Aprender, y mide si suena el canal 1
// al acabar cada paso. No usa los módulos sueltos, que en lo compilado no están. Sale con 1 si algo no va.
// Uso: node design/tutoriales/publicado.mjs <carpeta> [pc|movil|pie] tutorial…   (WEB=otra dirección; NAVEGADOR=webkit o firefox)
// CDP=http://127.0.0.1:<puerto>: en un navegador ya abierto, aunque sea en otro ordenador por un túnel (design/tarjetas/LEEME.md), y sin que apenas salga sonido.
// ESCRITORIO=1, además de CDP: la aplicación de escritorio abierta (design/electron/probar_escritorio.mjs dice cómo), en su misma ventana.
// Por el micrófono, en Chromium, la voz de voz.mjs, y en Firefox, un pitido suyo; WebKit no tiene. MICROFONO=negado (Chromium) o falta.
import { mkdirSync } from 'node:fs';
import * as playwright from 'playwright';
import { argumentosDelMicrofono, sinMicrofono } from './voz.mjs';

const [SALIDA = '/tmp/publicado', QUE = 'pc', ...cuales] = process.argv.slice(2);
const WEB = process.env.WEB ?? 'https://mesjetiu.github.io/SynthiGME-web/';
mkdirSync(SALIDA, { recursive: true });
const [width, height] = { pc: [1440, 810], movil: [764, 324], pie: [390, 780] }[QUE];
const tactil = QUE !== 'pc';
let mal = 0;
const comprobar = (que, ok, detalle = '') => { if (!ok) mal++; console.log(`${ok ? 'BIEN' : 'MAL '} ${que} ${detalle}`); };
const espera = (ms) => new Promise(r => setTimeout(r, ms));

// WEBKIT=<ruta>: el instalado, si no es el de esta versión de Playwright
const cual = process.env.NAVEGADOR ?? 'chromium';
const { CDP, ESCRITORIO, MICROFONO = 'voz' } = process.env;
const navegador = CDP ? await playwright.chromium.connectOverCDP(CDP) : await playwright[cual].launch(cual === 'chromium' ? { args: ['--autoplay-policy=no-user-gesture-required', ...await argumentosDelMicrofono(MICROFONO)] }
  : { executablePath: process.env.WEBKIT, firefoxUserPrefs: { 'media.navigator.streams.fake': true, 'media.navigator.permission.disabled': true } });
const ctx = ESCRITORIO ? navegador.contexts()[0] : await navegador.newContext({ viewport: { width, height }, hasTouch: tactil, ...(cual !== 'firefox' && { isMobile: tactil }), deviceScaleFactor: tactil ? 2 : 1 });
await ctx.addInitScript(() => {
  for (const [k, v] of Object.entries({ 'synthigme-telemetry-enabled': 'false', 'synthigme-encender-al-abrir': 'true', 'synthigme-invitacion-vista': 'true', 'synthigme-language': 'es' })) localStorage.setItem(k, v);
});
if (MICROFONO === 'falta') await ctx.addInitScript(sinMicrofono);
const page = ESCRITORIO ? ctx.pages()[0] : await ctx.newPage();
const errores = [];
page.on('pageerror', e => errores.push(e.message));
// La aplicación ya tenía una sesión, y pregunta si la recupera
if (ESCRITORIO) await page.addLocatorHandler(page.locator('.confirm-dialog-overlay--visible'), () => page.locator('.confirm-dialog__btn--cancel').click());
await page.goto(`${ESCRITORIO ? new URL('/', page.url()) : WEB}?tutorial`);
await page.waitForSelector('.es-menu [data-tutorial]', { timeout: 120000 });
if (CDP) await page.evaluate(() => { const e = window._synthApp.engine; e.masterBaseGain = 0.0005; for (const g of e.masterGains ?? []) g.gain.value = 0.0005; });
const boton = (texto) => page.locator('.tutorial-tarjeta button', { hasText: new RegExp(`^${texto}$`) });
const pulsar = (texto) => (tactil ? boton(texto).tap({ timeout: 15000 }) : boton(texto).click({ timeout: 15000 }));

/** El canal 1: cuánto suena (rms) y su frecuencia más fuerte. */
const oye = () => page.evaluate(async () => {
  const { engine } = window._synthApp;
  const an = new AnalyserNode(engine.audioCtx, { fftSize: 32768, smoothingTimeConstant: 0 });
  engine.outputBuses[0].outputNode.connect(an);
  await new Promise(r => setTimeout(r, 1000));
  const d = new Float32Array(an.fftSize);
  const f = new Float32Array(an.frequencyBinCount);
  an.getFloatTimeDomainData(d);
  an.getFloatFrequencyData(f);
  an.disconnect();
  const mx = f.reduce((m, v, i) => (i > 20 && v > f[m] ? i : m), 21);
  return { rms: +Math.sqrt(d.reduce((s, v) => s + v * v, 0) / d.length).toFixed(4), hz: Math.round(mx * engine.audioCtx.sampleRate / an.fftSize) };
});

/** Lo más fuerte que ha sonado desde la última vez que se preguntó: una nota puede haberse apagado cuando el paso acaba. */
const tope = () => page.evaluate(() => {
  if (!window.__tope) {
    const { engine } = window._synthApp;
    const an = new AnalyserNode(engine.audioCtx, { fftSize: 4096 });
    engine.outputBuses[0].outputNode.connect(an);
    const d = new Float32Array(an.fftSize);
    window.__tope = { rms: 0 };
    setInterval(() => { an.getFloatTimeDomainData(d); window.__tope.rms = Math.max(window.__tope.rms, Math.sqrt(d.reduce((s, v) => s + v * v, 0) / d.length)); }, 60);
  }
  const { rms } = window.__tope;
  window.__tope.rms = 0;
  return +rms.toFixed(4);
});

for (const id of cuales) {
  console.log(`\n— ${id}`);
  await page.evaluate(que => document.querySelector(`.es-menu [data-tutorial="${que}"]`).click(), id);
  await espera(800);
  await pulsar('Empezar');
  await espera(2000);
  const paso = () => page.locator('.tutorial-tarjeta__paso').innerText();
  const pasos = +(await paso()).match(/de (\d+)/)[1];
  for (let n = 1; n <= pasos; n++) {
    await tope();
    comprobar(`paso ${n}`, (await paso()).startsWith(`Paso ${n} `), await paso());
    if (!await boton('Siguiente').isEnabled()) await pulsar(await boton('Acércame').count() ? 'Acércame' : 'Hazlo por mí');
    const hecho = await page.waitForFunction(() => [...document.querySelectorAll('.tutorial-tarjeta button')].some(b => b.textContent === 'Siguiente' && !b.disabled), null, { timeout: 60000 }).then(() => true, () => false);
    const suena = { ...await oye(), tope: await tope() };
    // Lo grabado puede empezar con unos segundos en blanco, los que tardó en llegar la primera nota
    if (!suena.tope) { await espera(6000); suena.tope = await tope(); }
    comprobar('   hecho', hecho, JSON.stringify(suena));
    await page.screenshot({ path: `${SALIDA}/${QUE}-${id}-${n}.png` });
    if (!hecho) break;
    await pulsar('Siguiente');
    await espera(1500);
  }
  await pulsar('Ver todos los tutoriales');
  await page.waitForSelector('.es-menu');
  await espera(700);
  comprobar('queda hecho en el menú', await page.locator(`.es-menu [data-tutorial="${id}"].esta-hecho`).count() === 1);
}
comprobar('sin errores', !errores.length, errores.slice(0, 3).join(' | '));
await ctx.close();
await navegador.close();
console.log(mal ? `\n${mal} mal` : '\ntodo bien');
process.exit(mal ? 1 : 0);
