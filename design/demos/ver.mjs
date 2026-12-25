// Abre una demo por su enlace en el navegador de verdad, le da a escuchar y mira que suene, desde el principio, que diga
// por qué parte va, y que al pararla y deshacer quede todo como toca. Sobre lo compilado, servido por http.
// Firefox puede no dar sonido en una máquina sin tarjeta (audio «suspended» también en una página vacía): allí, solo lo que se ve.
// Uso: WEB=http://127.0.0.1:8123/ NAVEGADOR=chromium|firefox|webkit [WEBKIT=ruta] node design/demos/ver.mjs <carpeta> pc|tumbado|pie [id] [--sin-red]
import * as playwright from 'playwright';

const [carpeta, forma = 'pc', id = 'del-pulso-a-la-nota'] = process.argv.slice(2).filter(a => !a.startsWith('--'));
const sinRed = process.argv.includes('--sin-red');
const cual = process.env.NAVEGADOR ?? 'chromium';
const [width, height] = { pc: [1280, 720], tumbado: [764, 324], pie: [390, 780] }[forma];
const dedo = forma !== 'pc';
const GUARDADO = { 'synthigme-invitacion-vista': 'true', 'synthigme-telemetry-enabled': 'false', 'synthigme-language': process.env.IDIOMA ?? 'es' };
const dormir = (ms) => new Promise(r => setTimeout(r, ms));
let mal = 0;
const ver = (que, bien, dato = '') => { if (!bien) mal++; console.log(bien ? 'bien' : 'MAL ', que, dato); };

const navegador = await playwright[cual].launch(process.env.WEBKIT ? { executablePath: process.env.WEBKIT } : {});
const ctx = await navegador.newContext({ viewport: { width, height }, hasTouch: dedo, ...(cual === 'firefox' ? {} : { isMobile: dedo }), serviceWorkers: sinRed ? 'allow' : 'block' });
await ctx.addInitScript((g) => { for (const k in g) localStorage.setItem(k, g[k]); }, GUARDADO);
const p = await ctx.newPage();
const errores = [];
p.on('pageerror', e => errores.push(e.message));
const foto = (n) => p.screenshot({ path: `${carpeta}/${cual}-${forma}-${n}.png` });
const estado = () => p.evaluate(() => window._synthApp.sesiones.estado);
const linea = () => p.textContent('.sesion-parte');
const puesto = () => p.evaluate(() => { const { modules } = window._synthApp._serializeCurrentState(); return JSON.stringify([modules.matrixAudio, modules.matrixControl, modules.oscillators]); });
const cargada = () => p.waitForSelector('.invitacion--sonido .invitacion__empezar', { timeout: 120000 });
const abrir = async () => { await p.goto(`${process.env.WEB}?demo=${id}`, { waitUntil: 'load' }); await cargada(); await dormir(1500); };
/** Lo que sale en ms milisegundos: el pico, y cuántas de las miradas tenían sonido. */
const oir = (ms) => p.evaluate(async (ms) => {
  const { engine } = window._synthApp, { audioCtx: ctx } = engine;
  const oido = window.__oido ??= (() => { const a = ctx.createAnalyser(); a.fftSize = 32768; (engine.merger ?? engine.masterOut ?? engine.outputBuses[0].panLeft).connect(a); return a; })();
  const x = new Float32Array(oido.fftSize);
  let pico = 0, con = 0, n = 0;
  for (const fin = performance.now() + ms; performance.now() < fin; n++) {
    await new Promise(r => setTimeout(r, 500));
    oido.getFloatTimeDomainData(x);
    const m = x.reduce((a, v) => Math.max(a, Math.abs(v)), 0);
    if (m > 0.005) con++;
    pico = Math.max(pico, m);
  }
  return { audio: ctx.state, pico: +pico.toFixed(3), con, n };
}, ms);

await abrir();
if (sinRed) {
  // La primera visita no pasa aún por el service worker
  await p.waitForFunction(() => navigator.serviceWorker.controller || navigator.serviceWorker.ready, null, { timeout: 60000 });
  await dormir(3000);
  await abrir();
}
await foto('tarjeta');
const antes = await puesto();
const pulsar = () => p.click('.invitacion__empezar:not([hidden])');
await pulsar();
await p.waitForFunction(() => window._synthApp.sesiones.estado.parte === 1, null, { timeout: 30000 });
const primero = await oir(4000);
ver('suena desde el principio', primero.pico > 0.02, JSON.stringify(primero));
ver('la tarjeta se ha ido', !(await p.$('.invitacion--sonido')));
await foto('parte1');
ver('dice la parte 1', (await estado()).parte === 1, await linea());
const caja = await p.evaluate(() => {
  const v = document.querySelector('.ventana--sesion').getBoundingClientRect(), l = document.querySelector('.sesion-parte');
  return { dentro: v.left >= 0 && v.right <= innerWidth && v.top >= 0 && v.bottom <= innerHeight, cabe: l.scrollHeight <= l.clientHeight + 1 && l.scrollWidth <= l.clientWidth + 1, ventana: [v.width, v.height].map(Math.round), linea: [l.clientWidth, l.clientHeight] };
});
ver('la ventana y la línea caben', caja.dentro && caja.cabe, JSON.stringify(caja));
if (!sinRed) {
  await p.waitForFunction(() => window._synthApp.sesiones.reproductor.posicion > 36500, null, { timeout: 60000 });
  ver('dice la parte 3', (await estado()).parte === 3, await linea());
  const nota = await oir(3000);
  ver('suena la nota', nota.pico > 0.02 && nota.con === nota.n, JSON.stringify(nota));
  await foto('parte3');
  await p.click('.ventana--sesion [data-pide=tocar]');
  await dormir(500);
  const parada = await puesto(), va = (await p.evaluate(() => window._synthApp.sesiones.momento.va));
  const sigue = await oir(2500);
  ver('parada, el Synthi se queda como está y sigue sonando', (await puesto()) === parada && parada !== antes && sigue.pico > 0.02, JSON.stringify(sigue));
  ver('y el tiempo no corre', (await estado()).estado === 'pausa' && va === await p.evaluate(() => window._synthApp.sesiones.momento.va));
  await p.evaluate(() => document.dispatchEvent(new CustomEvent('synth:undo')));
  await dormir(2500);
  ver('un solo deshacer devuelve lo que había', (await puesto()) === antes && (await estado()).estado === 'parado');
} else {
  await ctx.setOffline(true);
  await p.goto(`${process.env.WEB}?demo=${id}`, { waitUntil: 'load' });
  // Lo que dejó puesto la vez anterior: se pregunta antes que nada
  await p.getByRole('button', { name: 'Empezar de nuevo' }).click({ timeout: 60000 });
  await cargada();
  await dormir(1500);
  await pulsar();
  await p.waitForFunction(() => window._synthApp.sesiones.estado.parte === 1, null, { timeout: 30000 }).catch(() => {});
  ver('sin conexión se vuelve a abrir y suena', (await estado()).parte === 1 && (await oir(3000)).pico > 0.02);
}
ver('sin errores', !errores.length, [...new Set(errores)].join(' | ').slice(0, 400));
await navegador.close();
process.exit(mal ? 1 : 0);
