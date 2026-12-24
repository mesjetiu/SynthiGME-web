#!/usr/bin/env node
// Recorre los tutoriales con «Acércame», «Hazlo por mí» y «Siguiente», con una captura de cada paso, y mide lo
// que dicen que se oye (`OIDO`). También que la tarjeta quepa y que comparar vaya y vuelva. Sale con 1 si algo no va.
// Uso: node design/tutoriales/recorrer.mjs <carpeta> [pc|movil|pie] [tutorial…]
import { mkdirSync } from 'node:fs';
import { abrir } from './servir.mjs';

const [SALIDA = '/tmp/tutoriales', QUE = 'pc', ...cuales] = process.argv.slice(2);
// Con SOLO_TARJETA=1 no mide el sonido ni compara: solo mira que quepa
const corto = !!process.env.SOLO_TARJETA;
mkdirSync(SALIDA, { recursive: true });
const TAMANO = { pc: { ancho: 1440, alto: 810 }, movil: { ancho: 764, alto: 324, tactil: true, dpr: 2 }, pie: { ancho: 390, alto: 780, tactil: true, dpr: 2 } };
const { page, espera, parada, errores, cerrar } = await abrir({ ...TAMANO[QUE], busqueda: '?tutorial' });
let mal = 0;
const comprobar = (que, ok, detalle = '') => { if (!ok) mal++; console.log(`${ok ? 'BIEN' : 'MAL '} ${que} ${detalle}`); };
const foto = (nombre) => page.screenshot({ path: `${SALIDA}/${QUE}-${nombre}.png` });
const llegar = async () => { await espera(1300); await parada(); await espera(300); };
const boton = (texto) => page.locator('.tutorial-tarjeta button', { hasText: new RegExp(`^${texto}$`) });
const pulsar = async (texto) => (QUE === 'pc' ? boton(texto).click({ timeout: 8000 }) : boton(texto).tap({ timeout: 8000 }));

/** El canal 1: lo fuerte, los armónicos (dB) y, siguiéndola `seg`, entre qué frecuencias va la nota. */
const oye = (seg = 0) => page.evaluate(async (seg) => {
  const { engine } = window._synthApp;
  const ctx = engine.audioCtx;
  await ctx.resume();
  const an = new AnalyserNode(ctx, { fftSize: 32768, smoothingTimeConstant: 0 });
  engine.outputBuses[0].outputNode.connect(an);
  await new Promise(r => setTimeout(r, 1000));
  const d = new Float32Array(an.fftSize);
  const f = new Float32Array(an.frequencyBinCount);
  an.getFloatTimeDomainData(d);
  an.getFloatFrequencyData(f);
  const rms = Math.sqrt(d.reduce((s, v) => s + v * v, 0) / d.length);
  let mx = 20;
  for (let i = 20; i < f.length; i++) if (f[i] > f[mx]) mx = i;
  const pico = (c) => Math.max(...f.slice(Math.max(0, Math.round(c) - 6), Math.round(c) + 7));
  const arm = Array.from({ length: 8 }, (_, i) => Math.round(pico((i + 1) * mx) - f[mx]));
  const hz = [];
  for (const hasta = performance.now() + seg * 1000; performance.now() < hasta; await new Promise(r => setTimeout(r, 500))) {
    an.getFloatTimeDomainData(d);
    let antes = null;
    for (let i = 1; i < d.length; i++) {
      if (d[i - 1] > 0 || d[i] <= 0) continue;
      const x = i - 1 + d[i - 1] / (d[i - 1] - d[i]);
      if (antes !== null) hz.push([x, ctx.sampleRate / (x - antes)]);
      antes = x;
    }
  }
  an.disconnect();
  const orden = hz.map(h => h[1]).sort((a, b) => a - b);
  const q = (p) => orden[Math.floor(p * (orden.length - 1))];
  let vueltas = 0;
  const [bajo, alto] = [q(0.35), q(0.65)];
  // En la última ventana: cuántas veces pasa de lo bajo a lo alto
  let abajo = false;
  let tramo = 0;
  for (let i = 1; i < hz.length; i++) {
    if (hz[i][0] < hz[i - 1][0]) { vueltas = 0; tramo = 0; abajo = false; continue; }
    tramo += hz[i][0] - hz[i - 1][0];
    if (hz[i][1] < bajo) abajo = true;
    else if (hz[i][1] > alto && abajo) { vueltas++; abajo = false; }
  }
  return { rms: +rms.toFixed(4), hz: +(mx * ctx.sampleRate / an.fftSize).toFixed(1), arm,
    ...(seg && { semitonos: +(12 * Math.log2(q(0.99) / q(0.01))).toFixed(1), porSegundo: +(vueltas * ctx.sampleRate / tramo).toFixed(1) }) };
}, seg);

const flojo = (arm, ns, db) => ns.every(n => arm[n - 1] < db);
const PARES = [2, 4, 6, 8];
/** Lo que dice cada paso que se oye. */
const OIDO = {
  'primer-sonido/subir-fader': async () => { const o = await oye(); return [Math.abs(o.hz - 250) < 3 && o.rms > 0.05, o]; },
  'de-londres-a-cuenca/sonar': async () => { const o = await oye(); return [o.rms > 0.05, o]; },
  'cuatro-ondas/seno': async () => { const o = await oye(); return [o.rms > 0.05 && flojo(o.arm, [2, 3, 4, 5], -35), o]; },
  'cuatro-ondas/triangulo': async () => { const o = await oye(); return [flojo(o.arm, PARES, -60) && o.arm[2] > -25 && o.arm[2] < -14, o]; },
  'cuatro-ondas/sierra': async () => { const o = await oye(); return [o.arm.every(a => a > -22) && o.arm[1] > -8, o]; },
  'cuatro-ondas/pulso': async () => { const o = await oye(); return [flojo(o.arm, PARES, -60) && o.arm[2] > -12 && o.rms > 0.28, o]; },
  'quitar-agudos/pin-salida': async () => { const o = await oye(); return [o.rms > 0.05 && o.arm.every(a => a > -26), o]; },
  'quitar-agudos/cerrar': async () => { const o = await oye(); return [o.rms > 0.03 && o.arm[1] < -8 && o.arm[3] < -20 && Math.abs(o.hz - 250) < 3, o]; },
  'vibrato-y-sirena/pin-control': async () => { const o = await oye(2); return [o.semitonos < 0.1, o]; },
  'vibrato-y-sirena/vibrato': async () => { const o = await oye(3); return [o.semitonos > 1 && o.semitonos < 3 && o.porSegundo > 5 && o.porSegundo < 7.5, o]; },
  'vibrato-y-sirena/frenar': async () => { const o = await oye(5); return [o.semitonos > 1 && o.semitonos < 3 && o.porSegundo < 3, o]; },
  'vibrato-y-sirena/sirena': async () => { const o = await oye(5); return [o.semitonos > 12, o]; }
};

/** Lo que se ve de la tarjeta, y si algo se sale o no cabe. */
const tarjeta = () => page.evaluate(() => {
  const el = document.querySelector('.tutorial-tarjeta');
  const [m, r] = [el.querySelector('.tutorial-tarjeta__medio'), el.getBoundingClientRect()];
  // Lo que hay que ver sin mover la tarjeta: el texto y el dibujo. El dato, el pie y la fuente pueden quedar debajo
  const cajas = [...el.querySelectorAll('.tutorial-tarjeta__cuerpo :is(h2, svg, .tutorial-tarjeta__texto:not(.tutorial-tarjeta__texto--dato, .tutorial-tarjeta__texto--fuente))')]
    .map(e => e.getBoundingClientRect()).filter(r => r.height);
  const c = cajas.length && { top: Math.min(...cajas.map(r => r.top)), bottom: Math.max(...cajas.map(r => r.bottom)) };
  const visto = m.getBoundingClientRect();
  return {
    paso: el.querySelector('.tutorial-tarjeta__paso')?.textContent, hecho: el.classList.contains('esta-hecho'),
    dentro: r.left >= 0 && r.top >= 0 && r.right <= innerWidth && r.bottom <= innerHeight,
    // Lo que se queda sin ver del paso de ahora (px)
    cortado: c ? Math.round(Math.max(0, c.bottom - visto.bottom) + Math.max(0, visto.top - c.top)) : 0,
    ancho: el.scrollWidth <= el.clientWidth + 1, texto: el.innerText
  };
});
const estado = () => page.evaluate(() => JSON.stringify(window._synthApp._serializeCurrentState().modules));
const cabe = async (que) => {
  const t = await tarjeta();
  comprobar(`${que}: la tarjeta cabe`, t.dentro && t.ancho && t.cortado <= 2, t.cortado > 2 ? `faltan ${t.cortado} px` : '');
  return t;
};

const { TUTORIALES } = await page.evaluate(() => import('./assets/js/tutoriales/catalogo.js').then(m => JSON.parse(JSON.stringify(m))));
await page.waitForSelector('.es-menu');
await espera(500);
await foto('menu');
const fabrica = await estado();
for (const t of TUTORIALES.filter(t => !cuales.length || cuales.includes(t.id))) {
  console.log(`\n— ${t.id}`);
  await page.evaluate(id => document.querySelector(`.es-menu [data-tutorial="${id}"]`).click(), t.id);
  await espera(600);
  await foto(`${t.id}-0-portada`);
  await cabe('portada');
  await pulsar('Empezar');
  for (const [i, p] of t.pasos.entries()) {
    await llegar();
    const n = i + 1;
    await foto(`${t.id}-${n}-${p.id}`);
    const antes = await cabe(p.id);
    comprobar(`${p.id}: es el paso ${n}`, antes.paso === `Paso ${n} de ${t.pasos.length}` && !antes.hecho, antes.paso);
    if (/undefined|\{/.test(antes.texto)) comprobar(`${p.id}: texto roto`, false, antes.texto);
    if (p.meta.mira) {
      if (await boton('Acércame').isEnabled()) { await pulsar('Acércame'); await llegar(); await foto(`${t.id}-${n}-${p.id}-cerca`); }
    } else {
      await pulsar('Hazlo por mí');
      await espera(p.meta.mover ? 6000 : 4500);
      await foto(`${t.id}-${n}-${p.id}-hecho`);
      comprobar(`${p.id}: hecho`, (await cabe(`${p.id}, hecho`)).hecho);
    }
    const oido = OIDO[`${t.id}/${p.id}`];
    if (oido && !corto) { const [ok, o] = await oido(); comprobar(`${p.id}: suena como dice`, ok, JSON.stringify(o)); }
    if (p.compara && !corto) {
      const ahora = await estado();
      const comparar = page.locator('.tutorial-tarjeta__fila button').first();
      const ir = () => (QUE === 'pc' ? comparar.click() : comparar.tap());
      await ir(); await espera(300);
      if (i === 1) await foto(`${t.id}-${n}-${p.id}-comparando`);
      const otro = await estado();
      await ir(); await espera(300);
      comprobar(`${p.id}: comparar va y vuelve`, otro !== ahora && await estado() === ahora);
    }
    await pulsar('Siguiente');
  }
  await espera(600);
  await foto(`${t.id}-fin`);
  const fin = await cabe('final');
  if (/undefined|\{/.test(fin.texto)) comprobar('final: texto roto', false, fin.texto);
  await pulsar('Ver todos los tutoriales');
  await page.waitForSelector('.es-menu');
  await espera(700);
  comprobar('queda hecho en el menú', await page.locator(`.es-menu [data-tutorial="${t.id}"].esta-hecho`).count() === 1);
  comprobar('y el Synthi, como estaba', await estado() === fabrica);
}
await foto('menu-hecho');
const suyos = errores.filter(e => !/404|ServiceWorker/i.test(e));
comprobar('sin errores en la consola', !suyos.length, suyos.slice(0, 4).join(' | '));
await cerrar();
console.log(mal ? `\n${mal} mal` : '\ntodo bien');
process.exit(mal ? 1 : 0);
