#!/usr/bin/env node
// ¿Se mueve el trazo del osciloscopio? Pincha en él un oscilador, una envolvente que se repite, el reloj del secuenciador y un canal de salida, y quita y pone el pin.
//   node design/coste/trazo.mjs [web=../../src]     NAVEGADOR=webkit WEBKIT=<su pw_run.sh>
// De cada caso: los barridos que llegan, entre qué alturas va el trazo (cm) y cuántas caras distintas enseña la pantalla en quince miradas.
import { abrir } from '../tutoriales/servir.mjs';
import { celdaDe } from '../../src/assets/js/tutoriales/filas.js';

const [web = '../../src'] = process.argv.slice(2);
const OSC = { 'osc/1/frequency': 4, 'osc/1/sineLevel': 8, 'osc/1/sawtoothLevel': 0 };
const Y = (de, m = 'audio') => [m, de, 'osciloscopio/Y'];
const PASOS = [
  ['sin nada', {}, [], []],
  ['oscilador 1', OSC, [Y('osc/1/sineSaw')], []],
  ['sin el pin', {}, [], [Y('osc/1/sineSaw')]],
  ['otra vez el pin', {}, [Y('osc/1/sineSaw')], []],
  ['envolvente que se repite', { 'env/1/mode': 1, 'env/1/attack': 2, 'env/1/decay': 2, 'env/1/sustain': 5, 'env/1/release': 2, 'env/1/envelopeLevel': 5 }, [Y('env/1', 'control')], [Y('osc/1/sineSaw')]],
  ['envolvente, con el oscilador dentro', { 'env/1/signalLevel': 8 }, [['audio', 'osc/1/sineSaw', 'env/1'], Y('env/1')], [Y('env/1', 'control')]],
  ['reloj del secuenciador', { 'secuenciador/clockRate': 7, 'secuenciador/palanca/runClock': true }, [Y('secuenciador/clock')], [Y('env/1'), ['audio', 'osc/1/sineSaw', 'env/1']]],
  ['salida 1, callada', { 'salida/1/level': 8 }, [Y('salida/1')], [Y('secuenciador/clock')]],
  ['salida 1, con el oscilador', {}, [['audio', 'osc/1/sineSaw', 'salida/1']], []],
  ['salida 1, callada otra vez', {}, [], [['audio', 'osc/1/sineSaw', 'salida/1']]],
  ['salida 1, y vuelve', {}, [['audio', 'osc/1/sineSaw', 'salida/1']], []]
];
const celda = ([m, de, a]) => { const c = celdaDe([m, de, a]); if (!c) throw new Error(`no hay pin ${m} ${de} → ${a}`); return [m, c.r, c.c]; };
const { page, errores, cerrar } = await abrir({ web });
await page.evaluate(async () => {
  const app = window._synthApp;
  app._mandosDeCoste = (window.__mandosDe ?? (await import('./assets/js/sala/mandos.js')).mandosDe)(app);
  app._mandosDeCoste = new Map(app._mandosDeCoste);
  await app.ensureAudio(); await app.engine.audioCtx.resume(); await app.engine.ensureWorkletReady();
});
for (const [nombre, mandos, pon, quita] of PASOS) {
  const r = await page.evaluate(async ({ mandos, pon, quita }) => {
    const app = window._synthApp, espera = (ms) => new Promise(f => setTimeout(f, ms));
    const pin = ([m, r, c], si) => (m === 'audio' ? app._handlePanel5AudioToggle : app._handlePanel6ControlToggle).call(app, r, c, si);
    for (const [k, v] of Object.entries(mandos)) { const x = app._mandosDeCoste.get(k); if (!x) throw new Error(`no hay mando ${k}`); x.poner(v); }
    for (const p of quita) await pin(p, false);
    for (const p of pon) await pin(p, true);
    await espera(2500);
    const o = app.oscilloscope, r = { barridos: 0, min: Infinity, max: -Infinity, caras: 0 };
    const oye = ({ data }) => { if (data?.type !== 'traces') return; r.barridos++; for (let i = 1; i < data.vertices.length; i += 3) { r.min = Math.min(r.min, data.vertices[i]); r.max = Math.max(r.max, data.vertices[i]); } };
    o?.captureNode?.port.addEventListener('message', oye);
    const caras = new Set(), lienzos = [...document.querySelectorAll('canvas')].filter(c => /scope|oscil/i.test(`${c.className} ${c.id} ${c.closest('[class*=scope],[id*=scope],[class*=oscil],[id*=oscil]')?.className ?? ''}`));
    for (let k = 0; k < 15; k++) { caras.add(lienzos.map(c => { try { return c.toDataURL(); } catch { return ''; } }).join()); await espera(200); }
    o?.captureNode?.port.removeEventListener('message', oye);
    return { ...r, caras: caras.size, lienzos: lienzos.length, dormido: o?._isDormant };
  }, { mandos, pon: pon.map(celda), quita: quita.map(celda) });
  console.log(`${nombre.padEnd(36)} barridos ${String(r.barridos).padStart(3)} · trazo ${r.barridos ? `de ${r.min.toFixed(2)} a ${r.max.toFixed(2)}` : 'en reposo'} · ${r.caras} caras en ${r.lienzos} lienzos${r.dormido ? ' · dormido' : ''}`);
}
if (errores.length) console.log('errores:', [...new Set(errores)].slice(0, 3).join(' | ').slice(0, 400));
await cerrar();
process.exit(0);
