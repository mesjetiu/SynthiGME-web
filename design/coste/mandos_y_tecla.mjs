#!/usr/bin/env node
// Un mando y una tecla en el mismo momento de una sesión: ¿en qué muestra le llega cada uno al sonido? El mando ha de estar antes que la tecla, y no más de un bloque. Callado.
//   PUERTO=9791 node design/coste/mandos_y_tecla.mjs [web=../../src] [freno=4] [vueltas=2]
// Se monta con los pines de «Ich ruf zu dir». Se mira dentro del hilo del sonido: el parámetro, en el primer bloque en que cambia; lo que va por mensaje, cuando lo atiende; la ganancia de una octava, por lo que deja pasar. Sale con 1 si alguno llega detrás.
// Una rampa vale aún lo de antes en la muestra en que empieza: si el valor sigue cambiando en el bloque siguiente, empezó un bloque antes de verse, y así se cuenta (lleva una «r»).
// De cada mando se mira SU parámetro: los demás se mueven solos con lo que entra por los cables.
import { abrir } from '../tutoriales/servir.mjs';
import { calentado, VIGIA } from './calor.mjs';

const [web = '../../src', freno = '4', vueltas = '2'] = process.argv.slice(2);
const DEMO = 'ich-ruf-zu-dir', DESDE = 108000, CADA = 500;

const contesta = `if (!this.__oye) { this.__oye = true; this.port.addEventListener('message', (e) => { if (e.data.type === '__dime') { this.port.postMessage({ __van: this.__van ?? [] }); this.__van = []; } }); this.port.start(); }`;
/** Un procesador que apunta en qué bloque cambia cada uno de sus parámetros. */
const miraParametros = (s) => s.replace(/registerProcessor\(('[^']+'),\s*(\w+)\)/, (todo, n, clase) => `
;{ const P = ${clase}.prototype.process; ${clase}.prototype.process = function (e, s, p) { ${contesta}
  const ve = (this.__ve ??= {}); for (const k in p) { const v = p[k][0]; if (k in ve && Math.abs(v - ve[k]) > 1e-6) (this.__van ??= []).push([currentFrame, k]); ve[k] = v; }
  return P.call(this, e, s, p); }; }
${todo}`);
const miraMetodo = (s, clase, metodo) => s.replace(/registerProcessor\(/, `
;{ const de = ${clase}.prototype, era = de.${metodo}, P = de.process; de.${metodo} = function (...a) { (this.__van ??= []).push([currentFrame + (this.enMuestra ?? 0), String(a[0]?.type ?? a[0])]); return era.apply(this, a); };
  de.process = function (...a) { ${contesta} return P.apply(this, a); }; }
registerProcessor(`);
const MIRA = `registerProcessor('__mira', class extends AudioWorkletProcessor { process(e) { ${contesta} const v = e[0][0]?.[0] ?? 0; if (Math.abs(v - (this.ve ?? v)) > 20) (this.__van ??= []).push([currentFrame, 'pasa']); this.ve = v; return true; } });\n`;
/** El parámetro que mueve cada mando; los que no están van por mensaje o se miran por lo que dejan pasar. */
const SUYO = { 'osc/1/frequency': 'frequency', 'osc/1/sineLevel': 'sineLevel', 'osc/1/sawtoothLevel': 'sawLevel', 'osc/1/sineSymmetry': 'symmetry', 'ruido/1/level': 'level', 'ruido/1/colour': 'colour', 'lp/1/frequency': 'cutoffControl',
  'lp/1/response': 'response', 'lp/1/level': 'level', 'hp/1/frequency': 'cutoffControl', 'hp/1/level': 'level', 'anillo/1/level': 'level', 'salida/1/level': 'fader', 'salida/1/pan': 'pan', 'octava/3': 'pasa' };
const parches = {
  'keyboard.worklet.js': (s) => MIRA + miraMetodo(s, 'KeyboardProcessor', '_handleNoteOn'),
  'envelopeShaper.worklet.js': (s) => miraMetodo(s, 'EnvelopeShaperProcessor', 'mensaje'),
  ...Object.fromEntries(['synthOscillator', 'noiseGenerator', 'synthiFilter', 'ringModulator', 'outputChannel'].map(n => [`${n}.worklet.js`, miraParametros]))
};

const tocar = async ({ DEMO, DESDE, CADA }) => {
  const s = await (await fetch(`./assets/demos/${DEMO}.sesion.json`)).json(), app = window._synthApp, r = app.sesiones.reproductor, c = app.engine.audioCtx;
  const antes = new Map();
  for (const [t, k, v] of s.eventos) if (t < DESDE && !/^(tecla|gate|boton)\//.test(s.claves[k])) { antes.delete(k); antes.set(k, v); }
  const P1 = app._panel1FilterModules, panel = app._panel3LayoutData.noiseAudioModules;
  const nodos = { 'osc/1': () => app._panelAudios[3].nodes[0]?.multiOsc, 'ruido/1': () => panel.noise1.workletNode, 'lp/1': () => P1.flp1.workletNode ?? P1.flp1.filterNode, 'hp/1': () => P1.fhp1.workletNode ?? P1.fhp1.filterNode,
    'anillo/1': () => app._panel1RingModModules[0].workletNode, 'salida/1': () => app.engine.outputBuses[0].channelNode, 'env/1': () => app._envelopeShaperModules[0].workletNode, octava: () => window.__octava };
  const pares = [['osc/1/frequency', 3, 6], ['osc/1/sineLevel', 0.3, 0.7], ['osc/1/sawtoothLevel', 0.3, 0.7], ['osc/1/sineSymmetry', 0.3, 0.7], ['ruido/1/level', 3, 7], ['ruido/1/colour', 3, 7], ['lp/1/frequency', 3, 7], ['lp/1/response', 2, 5], ['lp/1/level', 3, 7],
    ['hp/1/frequency', 3, 7], ['hp/1/level', 3, 7], ['anillo/1/level', 3, 7], ['salida/1/level', 4, 8], ['salida/1/pan', -3, 3], ['env/1/attack', 3, 7], ['env/1/release', 3, 7], ['env/1/signalLevel', 3, 7], ['octava/3', 2, 9]];
  const claves = [...s.claves], k = (x) => { if (!claves.includes(x)) claves.push(x); return claves.indexOf(x); }, eventos = [...antes].map(([q, v]) => [0, q, v]);
  for (const [clave, a] of pares) eventos.push([100, k(clave), a]);
  eventos.push([100, k('salida/1/power'), true]);
  // Las teclas, cuando ya se ha vaciado lo de antes: eso puede tardar cuatro segundos
  let t = 6000; const pasos = [];
  for (const [clave, , b] of pares) { eventos.push([t, k(clave), b], [t, k('tecla/upper/60'), 100], [t + 100, k('tecla/upper/60'), null]); pasos.push(clave); t += CADA; }
  // El que duerme no contesta: se le deja, que si no se espera para siempre
  const dime = (n) => new Promise(ok => { setTimeout(ok, 2000, null); n.port.addEventListener('message', function oye(e) { if (e.data.__van) { n.port.removeEventListener('message', oye); ok(e.data.__van); } }); n.port.start(); n.port.postMessage({ type: '__dime' }); });
  r.cargar({ ...s, claves, duracion: t + 200, eventos }); r.ponerEspera(Infinity);
  const suena = r.tocar(); await suena;
  await new Promise(ok => setTimeout(ok, 1500));
  // Una octava no es un worklet: se mira lo que deja pasar
  if (!window.__octava) {
    const banda = app.octaveFilterBank.bandGains?.[2];
    if (banda) { const uno = new ConstantSourceNode(c, { offset: 1e5 }), calla = new GainNode(c, { gain: 0 }); uno.connect(banda); uno.start(); window.__octava = new AudioWorkletNode(c, '__mira'); banda.connect(window.__octava).connect(calla).connect(c.destination); }
  }
  const teclado = app._keyboardModules.upper.workletNode, todos = Object.entries(nodos).map(([n, f]) => [n, f()]);
  const faltan = todos.filter(([, n]) => !n).map(([n]) => n); await new Promise(ok => setTimeout(ok, 500));
  await Promise.all(todos.map(([, n]) => n && dime(n)));
  await dime(teclado);
  while (r.estado === 'sonando') await new Promise(ok => setTimeout(ok, 50));
  const teclas = await dime(teclado) ?? [], van = {}, callan = [];
  for (const [q, n] of todos) if (n) { van[q] = await dime(n); if (!van[q]) callan.push(q); }
  return { pasos, teclas: teclas.map(x => x[0]), van, faltan, callan, kHz: c.sampleRate / 1000 };
};

const { page, cerrar, errores } = await abrir({ web, parches, antes: { content: VIGIA } });
let mal = 0;
try {
  await page.waitForFunction(() => window._synthApp.engine.audioCtx?.state === 'running', null, { timeout: 30000 });
  console.log(`${web}, freno ${freno} · ${await calentado(page)}`);
  await (await page.context().newCDPSession(page)).send('Emulation.setCPUThrottlingRate', { rate: +freno });
  for (let v = 1; v <= +vueltas; v++) {
    const d = await page.evaluate(tocar, { DEMO, DESDE, CADA });
    if (d.faltan.length) console.log(`  sin mirar, que no están: ${d.faltan.join(', ')}`);
    if (d.callan.length) console.log(`  no contestan, dormidos o sin mirar: ${d.callan.join(', ')}`);
    if (d.teclas.length !== d.pasos.length) throw new Error(`llegan ${d.teclas.length} teclas y tocaban ${d.pasos.length}`);
    const sale = d.pasos.map((clave, i) => {
      const de = clave.startsWith('octava') ? 'octava' : clave.split('/').slice(0, 2).join('/'), F = d.teclas[i], todos = d.van[de] ?? [], suyos = todos.filter(([, k]) => !SUYO[clave] || k === SUYO[clave]), cerca = suyos.filter(([f]) => Math.abs(f - F) < 200 * d.kHz);
      if (!d.van[de]) return `${clave} sin mirar`;
      const rampa = !!SUYO[clave] && cerca.length > 1 && suyos.some(([f]) => f === cerca[0][0] + 128), llega = cerca.length ? cerca[0][0] - (rampa ? 128 : 0) : undefined;
      if (process.env.VER) console.log(`    ${clave}: ${cerca.slice(0, 4).map(([f]) => f - F)} de ${cerca.length} · cerca cambian ${[...new Set(todos.filter(([f]) => Math.abs(f - F) < 200 * d.kHz).map(x => x[1]))].join(' ')}`);
      const antes = llega === undefined ? null : F - llega;
      if (antes === null || antes < 0 || antes > 127) mal = 1;
      return `${clave} ${antes === null ? 'NO LLEGA' : antes}${rampa ? 'r' : ''}`;
    });
    console.log(`  ${v}: muestras que el mando le lleva a su tecla (de 0 a 127, bien): ${sale.join(' · ')}`);
  }
  const nuestros = errores.filter(e => !/404/.test(e));
  if (nuestros.length) console.log(`  errores de la página: ${nuestros.length} · ${nuestros[0].slice(0, 200)}`);
} catch (e) { console.error(`FALLO: ${e.stack}`); mal = 1; } finally { await cerrar(); }
process.exit(mal);
