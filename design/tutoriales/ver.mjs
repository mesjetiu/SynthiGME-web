#!/usr/bin/env node
// Recorre un tutorial entero en el navegador, tocando de verdad (ratón o dedo), mira que haya señal en la
// salida y deja una captura de cada paso. Sale con 1 si algo no va.
// Uso: node design/tutoriales/ver.mjs <carpeta> [movil] [web compilada]
import { mkdirSync } from 'node:fs';
import { abrir } from './servir.mjs';

const [SALIDA = '/tmp/tutorial', QUE = 'pc', web] = process.argv.slice(2);
mkdirSync(SALIDA, { recursive: true });
const movil = QUE === 'movil';
const { page, ctx, espera, parada, montada, errores, cerrar } = await abrir({
  ...(web && { web }), ...(movil ? { ancho: 764, alto: 324, tactil: true, dpr: 2 } : { ancho: 1440, alto: 810 }), busqueda: '?tutorial=primer-sonido'
});
let mal = 0;
const comprobar = (que, ok, detalle = '') => { if (!ok) mal++; console.log(`${ok ? 'BIEN' : 'MAL '} ${que} ${detalle}`); };
const foto = (nombre) => page.screenshot({ path: `${SALIDA}/${QUE}-${nombre}.png` });
const tarjeta = () => page.evaluate(() => ({
  paso: document.querySelector('.tutorial-tarjeta__paso')?.textContent, hecho: !!document.querySelector('.tutorial-tarjeta.esta-hecho'),
  texto: document.querySelector('.tutorial-tarjeta__cuerpo')?.innerText
}));
const pulsar = async (texto) => {
  const b = page.locator('.tutorial-tarjeta button', { hasText: new RegExp(`^${texto}$`) });
  if (movil) await b.tap({ timeout: 8000 }); else await b.click({ timeout: 8000 });
};
const llegar = async () => { await espera(1300); await parada(); await espera(400); };
const aro = async () => {
  const r = await page.locator('.tutorial-luz__aro').boundingBox();
  return { x: r.x + r.width / 2, y: r.y + r.height / 2, r };
};
const cdp = await ctx.newCDPSession(page);
const dedo = (type, x, y) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints: type === 'touchEnd' ? [] : [{ x, y }] });
/** Arrastra desde lo señalado; al tacto, un toque antes para encenderlo. */
const arrastrar = async (dx, dy, desde = {}) => {
  const a = await aro();
  const [x, y] = [a.x, desde.abajo ? a.r.y + a.r.height - desde.abajo : a.y];
  if (movil) {
    await dedo('touchStart', x, y); await espera(50); await dedo('touchEnd'); await espera(500);
    await dedo('touchStart', x, y);
    for (let i = 1; i <= 20; i++) { await dedo('touchMove', x + dx * Math.min(1, i / 8), y + dy * i / 20); await espera(20); }
    await dedo('touchEnd');
  } else {
    await page.mouse.move(x, y); await page.mouse.down();
    for (let i = 1; i <= 20; i++) { await page.mouse.move(x + dx * Math.min(1, i / 8), y + dy * i / 20); await espera(20); }
    await page.mouse.up();
  }
  await espera(500);
};
const tocar = async () => {
  const { x, y } = await aro();
  if (!movil) await page.mouse.click(x, y);
  else { await dedo('touchStart', x, y); await espera(40); await dedo('touchEnd'); }
  await espera(600);
};
/** Lo fuerte que sale por el canal 1. */
const senal = () => page.evaluate(async () => {
  const { engine } = window._synthApp;
  const an = engine.audioCtx.createAnalyser();
  an.fftSize = 8192;
  engine.outputBuses[0].muteNode.connect(an);
  await new Promise(r => setTimeout(r, 500));
  const d = new Float32Array(an.fftSize);
  an.getFloatTimeDomainData(d);
  an.disconnect();
  let cruces = 0;
  for (let i = 1; i < d.length; i++) if (d[i - 1] <= 0 && d[i] > 0) cruces++;
  return { rms: Math.sqrt(d.reduce((s, v) => s + v * v, 0) / d.length), hz: cruces * engine.audioCtx.sampleRate / d.length };
}).catch(e => ({ rms: NaN, error: e.message.split('\n')[0] }));
const mando = (clave) => page.evaluate(async (c) => (await import('./assets/js/sala/mandos.js')).mandosDe(window._synthApp).get(c).leer(), clave).catch(() => null);

// Lo que alguien tuviera puesto antes: ha de volver
await page.evaluate(() => { window._synthApp._oscillatorUIs['panel3-osc-4'].knobs[5].setValue(0.33); document.dispatchEvent(new CustomEvent('synth:userInteraction')); });
await page.waitForSelector('.tutorial-tarjeta');
await espera(400);
await foto('0-portada');
await pulsar('Empezar');
const PASOS = {
  'subir-seno': () => arrastrar(movil ? 110 : 160, movil ? -130 : -110),
  'pin-salida': async () => { await tocar(); if (movil) await tocar(); },
  encender: tocar,
  'subir-fader': async () => {
    const h = (await aro()).r.height;
    await arrastrar(0, -h * 0.5, { abajo: movil ? 14 : 5 + h * 0.13 });
  },
  jugar: () => arrastrar(movil ? 110 : 160, movil ? 130 : 110)
};
let n = 0;
for (const [id, hacer] of Object.entries(PASOS)) {
  n++;
  await llegar();
  await foto(`${n}-${id}`);
  const antes = await tarjeta();
  comprobar(`${id}: sin hacer al llegar`, !antes.hecho && antes.paso === `Paso ${n} de 5`, antes.paso);
  await hacer();
  const despues = await tarjeta();
  comprobar(`${id}: hecho al tocarlo`, despues.hecho, despues.hecho ? '' : JSON.stringify(despues));
  await foto(`${n}-${id}-hecho`);
  if (!despues.hecho) { await pulsar('Hazlo por mí'); await espera(2500); }
  if (n >= 4) { const s = await senal(); comprobar(`${id}: hay señal en el canal 1`, s.rms > 0.01, JSON.stringify(s)); }
  if (n < 5) await pulsar('Siguiente');
}
// Estropear algo, y Atrás
await page.evaluate(() => { window._synthApp._outputFadersModule.channels[0].ponerNivel(0); });
await espera(500);
comprobar('si se baja el fader, lo dice', /Ha cambiado algo de antes: el volumen/.test((await tarjeta()).texto));
await foto('6-roto');
await pulsar('Reponerlo');
await espera(400);
comprobar('Reponerlo lo sube', !/Ha cambiado/.test((await tarjeta()).texto));
await pulsar('Atrás');
await llegar();
comprobar('Atrás vuelve al fader, bajado', !(await tarjeta()).hecho && (await tarjeta()).paso === 'Paso 4 de 5');
await pulsar('Hazlo por mí');
await espera(1200);
comprobar('Hazlo por mí lo sube', (await tarjeta()).hecho);
// De lejos: el aro sigue en su sitio, y Llévame
await page.evaluate(() => window.__synthAnimateToPanel(null, 300));
await espera(900); await parada(); await espera(500);
await foto('7-de-lejos');
await page.reload();
await montada();
await espera(600);
await foto('8-a-medias');
comprobar('al volver, pregunta', await page.locator('.confirm-dialog-overlay--visible').isVisible());
const conf = page.locator('.confirm-dialog__btn--confirm');
if (movil) await conf.tap(); else await conf.click();
await llegar();
comprobar('Continuar sigue en su paso', (await tarjeta()).paso === 'Paso 4 de 5' && (await tarjeta()).hecho, (await tarjeta()).paso);
await pulsar('Siguiente'); await llegar();
await pulsar('Hazlo por mí'); await espera(2500);
await pulsar('Siguiente'); await espera(500);
await foto('9-fin');
await pulsar('Recuperar lo que tenía');
await espera(900);
const v = await page.evaluate(() => ({ sierra: window._synthApp._oscillatorUIs['panel3-osc-4'].knobs[5].getValue(), seno: window._synthApp._oscillatorUIs['panel3-osc-1'].knobs[2].getValue(),
  pines: window._synthApp.largeMatrixAudio.pinesPuestos().length, copia: localStorage.getItem('synthigme-tutorial-copia'), tarjeta: !!document.querySelector('.tutorial-tarjeta, .tutorial-luz') }));
comprobar('vuelve lo que había', v.sierra === 0.33 && v.seno === 0 && v.pines === 0 && v.copia === null && !v.tarjeta, JSON.stringify(v));
const suyos = errores.filter(e => !/404|ServiceWorker/i.test(e));
comprobar('sin errores en la consola', !suyos.length, suyos.slice(0, 4).join(' | '));
await cerrar();
console.log(mal ? `\n${mal} mal` : '\ntodo bien');
process.exit(mal ? 1 : 0);
