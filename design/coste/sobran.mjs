#!/usr/bin/env node
// Lo que está despierto para nada: (a) módulos cuyo sonido no llega a nada que se oiga o se vea, y (b) ondas de un oscilador con su nivel subido y sin pin en su salida.
// En cada sonido de ejemplo y en dos montajes a medio hacer. Donde sobra algo, lo que gasta tal cual y sin ello, sin navegador.
// Aquí solo se calcula lo que tira de la salida. Si el navegador entra o no en lo demás, entran.mjs.
//   [SEGUNDOS=4] [VECES=5] node design/coste/sobran.mjs [id,…]
import { synthiQueSuena, azarFijo } from '../../tests/mocks/motorDeAudio.js';
import { celdaDe } from '../../src/assets/js/tutoriales/filas.js';
import { SONIDOS } from '../../src/assets/js/sonidos/catalogo.js';
import { MATRICES, duerme } from '../../tests/worklets/dormirAlAzar.js';
import { sinSalida, otraRama } from './montajes.mjs';

const TODOS = { ...Object.fromEntries(SONIDOS.map(s => [s.id, s])), 'a medio: sin salida': sinSalida, 'a medio: otra rama': otraRama };

/** Lo que se oye, se ve o lleva memoria: ahí acaba la cadena, y nunca duerme por ella. */
const SE_NOTA = /^(output-channel|oscilloscope|frequency-meter|treatment-send|envelope-shaper|sequencer|keyboard|random-cv|joystick|input-amplifiers)/;
const ONDAS = { sineSaw: ['sineLevel', 'sawtoothLevel'], triPulse: ['triangleLevel', 'pulseLevel'] };

function sobra({ mandos, pines }) {
  const hilos = pines.map((p) => {
    const m = p[0] === 'audio' ? 0 : 1, c = celdaDe(p), f = MATRICES[m].sourceMap.get(c.r);
    return { p, f, de: duerme(f), a: duerme(MATRICES[m].destMap.get(c.c)) };
  });
  const llegan = new Set(hilos.flatMap(h => [h.de, h.a]).filter(x => SE_NOTA.test(x)));
  for (let antes = -1; antes !== llegan.size;) { antes = llegan.size; for (const h of hilos) if (llegan.has(h.a)) llegan.add(h.de); }
  const modulos = [...new Set(hilos.flatMap(h => [h.de, h.a]))].filter(x => !llegan.has(x));
  const ondas = [];
  for (let n = 1; n <= 12; n++) {
    const salidas = new Set(hilos.filter(h => h.f.kind === 'panel3Osc' && h.f.oscIndex === n - 1).map(h => h.f.channelId));
    if (salidas.size) for (const [s, niveles] of Object.entries(ONDAS)) if (!salidas.has(s)) ondas.push(...niveles.map(k => `osc/${n}/${k}`).filter(k => mandos[k] > 0));
  }
  return { modulos, ondas, sinCadena: hilos.filter(h => !modulos.includes(h.a) && !modulos.includes(h.de)).map(h => h.p) };
}

const conocidos = new Set(), NADA = () => {};
async function gasto({ mandos, pines }) {
  const s = await synthiQueSuena();
  azarFijo(7);
  const pon = () => { for (const [k, v] of Object.entries(mandos)) try { s.poner(k, v); } catch { conocidos.add(k); } };
  pon();
  for (const [m, a, b, color] of pines) await s.pin(m, a, b, { color });
  const c = console.log; console.log = NADA; s.reposo.flushPendingUpdate(); console.log = c;
  pon();
  s.ctx.pasar(2);
  s.ctx.medir = true;
  const seg = Number(process.env.SEGUNDOS || 4);
  for (const w of s.ctx.worklets) w.ns = 0;
  s.ctx.pasar(seg);
  return s.ctx.worklets.reduce((t, w) => t + w.ns, 0) / 1e7 / seg;
}
const media = (l) => l.sort((a, b) => a - b)[l.length >> 1];

const cuales = process.argv[2]?.split(',') ?? Object.keys(TODOS);
for (const id of cuales) {
  const m = { mandos: TODOS[id].mandos ?? {}, pines: TODOS[id].pines ?? [] }, { modulos, ondas, sinCadena } = sobra(m);
  let mide = '';
  if ((modulos.length || ondas.length) && process.env.SEGUNDOS !== '0') {
    const callada = { ...m.mandos, ...Object.fromEntries(ondas.map(k => [k, 0])) };
    const casos = { ahora: m, cadena: modulos.length && { mandos: m.mandos, pines: sinCadena }, ondas: ondas.length && { mandos: callada, pines: m.pines } }, t = {};
    for (let v = 0; v < Number(process.env.VECES || 5); v++) for (const [k, x] of Object.entries(casos)) if (x) (t[k] ??= []).push(await gasto(x));
    const a = media(t.ahora);
    mide = ` · ${a.toFixed(2)} % de un núcleo` + Object.keys(t).slice(1).map(k => { const b = media(t[k]); return `; sin ${k}, ${b.toFixed(2)} (−${(a - b).toFixed(2)}, ${((a - b) / a * 100).toFixed(1)} %)`; }).join('');
  }
  console.log(`${id}: ${m.pines.length} pines · módulos de sobra, ${modulos.length}${modulos.length ? ` (${modulos})` : ''} · ondas, ${ondas.length}${ondas.length ? ` (${ondas})` : ''}${mide}`);
}
if (conocidos.size) console.log(`mandos que motorDeAudio.js no conoce: ${[...conocidos]}`);
process.exit(0);
