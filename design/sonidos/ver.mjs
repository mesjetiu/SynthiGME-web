/**
 * Abre cada sonido de ejemplo en el navegador, por el camino de cualquiera (la lista, un clic), y mide lo que sale:
 * `node design/sonidos/ver.mjs [id…] [--web ../../docs] [--fotos carpeta] [--movil | --tumbado]`. Comprueba también que
 * deshacer devuelve lo que había, con lo grabado.
 */
import { abrir } from '../tutoriales/servir.mjs';
import { memoriaDe } from '../../src/assets/js/sonidos/memoria.js';
import { sonidoDe } from '../../src/assets/js/sonidos/catalogo.js';

const args = process.argv.slice(2);
const saca = (n) => { const i = args.indexOf(n); return i < 0 ? null : args.splice(i, 2)[1]; };
const web = saca('--web') ?? undefined, fotos = saca('--fotos');
const bandera = (n) => { const i = args.indexOf(n); if (i >= 0) args.splice(i, 1); return i >= 0; };
const forma = bandera('--movil') ? { ancho: 390, alto: 800, tactil: true, dpr: 2 } : bandera('--tumbado') ? { ancho: 800, alto: 360, tactil: true, dpr: 2 } : {};

const { page, errores, espera, cerrar } = await abrir({ ...(web ? { web } : {}), ...forma, busqueda: '?sonido' });
const foto = (n) => (fotos ? page.screenshot({ path: `${fotos}/${n}.png` }) : null);
await page.waitForSelector('.patch-browser-modal--ejemplos.patch-browser-modal--visible');
await espera(500);
await foto('lista');

/** Lo que hay puesto, entero. */
const estado = () => page.evaluate(() => { const { modules } = window._synthApp._serializeCurrentState(); return JSON.stringify(modules); });
const ids = await page.$$eval('[data-sonido]', bs => bs.map(b => b.dataset.sonido));
// Con algo grabado, que es lo que el historial no llevaba
await page.evaluate((m) => window._synthApp._sequencerModule.setMemoria(m), memoriaDe({ A: [1, 2, 3], llaves: { 1: 'x.x' } }));
const antes = await estado();
for (const id of ids.filter(i => !args.length || args.includes(i))) {
  if (!await page.$('.patch-browser-modal--visible')) await page.evaluate(() => document.dispatchEvent(new CustomEvent('synth:sonidos')));
  await espera(300);
  await page.click(`[data-sonido="${id}"]`);
  await page.waitForSelector('.invitacion--sonido');
  await espera(600);
  const r = await page.evaluate(async (conTeclas) => {
    const app = window._synthApp, ctx = app.engine.audioCtx;
    const oido = window.__oido ??= (() => { const a = ctx.createAnalyser(); a.fftSize = 32768; (app.engine.merger ?? app.engine.masterOut ?? app.engine.outputBuses[0].panLeft).connect(a); return a; })();
    const teclado = document.querySelector('.invitacion--sonido') && app._keyboardModules;
    const espera = (ms) => new Promise(r => setTimeout(r, ms));
    let pico = 0, suma = 0, n = 0;
    const x = new Float32Array(oido.fftSize);
    for (let i = 0; i < 6; i++) {
      const [lado, nota] = [i % 2 ? 'lower' : 'upper', 55 + 3 * i];
      if (conTeclas) teclado[lado].noteOn(nota, 90);
      await espera(500);
      if (conTeclas) teclado[lado].noteOff(nota);
      oido.getFloatTimeDomainData(x);
      for (const v of x) { pico = Math.max(pico, Math.abs(v)); suma += v * v; n++; }
    }
    return { audio: ctx.state, pico, eficaz: Math.sqrt(suma / n), pines: app._serializeCurrentState().modules.matrixAudio.connections.length, marcha: app._sequencerModule.marcha };
  }, sonidoDe(id).para === 'teclado');
  console.log(id.padEnd(16), r.audio, 'pico', r.pico.toFixed(2), 'eficaz', (20 * Math.log10(r.eficaz || 1e-9)).toFixed(0), 'dB · pines', r.pines, '· paso', r.marcha?.paso, r.marcha?.transporte);
  await foto(id);
}
await page.click('.invitacion__otro');
await espera(1500);
console.log('deshecho el último:', (await page.$('.invitacion--sonido')) ? 'LA TARJETA SIGUE' : 'sin tarjeta');
while (await page.evaluate(() => { const b = document.getElementById('btnUndo'); if (b.disabled) return false; document.dispatchEvent(new CustomEvent('synth:undo')); return true; })) await espera(300);
await espera(1500);
console.log('deshecho todo, igual que al empezar:', (await estado()) === antes);
if (errores.length) console.log('ERRORES', [...new Set(errores)].join('\n'));
await cerrar();
