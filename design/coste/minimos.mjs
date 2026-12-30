#!/usr/bin/env node
// Lo que cuesta cada módulo de los montajes a medio hacer, con la máquina ocupada: el mínimo de muchas tandas de 20 ms, que es la que no ha pisado nadie. En Node.
//   node design/coste/minimos.mjs
import { synthiQueSuena, azarFijo } from '../../tests/mocks/motorDeAudio.js';
import { sinSalida, otraRama } from './montajes.mjs';

const NIVELES = { arriba: ['sineLevel', 'sawtoothLevel'], abajo: ['triangleLevel', 'pulseLevel'] };
/** Con la cadena llevada a una salida, que si no aquí no se calcula. */
const casos = {
  'sin salida': { mandos: sinSalida.mandos, pines: [...sinSalida.pines, ['audio', 'reverb', 'salida/8']] },
  'otra rama': { mandos: otraRama.mandos, pines: [...otraRama.pines, ['audio', 'eco', 'salida/8']] }
};
for (const [nombre, m] of Object.entries(casos)) for (const callar of [null, 'abajo']) {
  const s = await synthiQueSuena();
  azarFijo(7);
  for (const [a, b, c] of m.pines) await s.pin(a, b, c);
  const mandos = { ...m.mandos };
  // Todas sus salidas de arriba tienen pin, menos la del 10, que usa la de abajo
  if (callar) for (const k of Object.keys(mandos)) { const [o, n, que] = k.split('/'); if (o === 'osc' && NIVELES[n === '10' ? 'arriba' : 'abajo'].includes(que)) mandos[k] = 0; }
  for (const [k, v] of Object.entries(mandos)) s.poner(k, v);
  s.ctx.pasar(2);
  s.ctx.medir = true;
  const menos = new Map();
  for (let i = 0; i < 400; i++) {
    for (const w of s.ctx.worklets) w.ns = 0;
    s.ctx.pasar(0.02);
    for (const w of s.ctx.worklets) if (w.ns) menos.set(w, Math.min(menos.get(w) ?? Infinity, w.ns));
  }
  const real = Math.round(0.02 * 48000 / 128) * 128 / 48000, suma = {};
  for (const [w, ns] of menos) (suma[w.nombre] ??= []).push(+(ns / 1e7 / real).toFixed(2));
  console.log(`${nombre}${callar ? ', sin las ondas que nadie usa' : ''}: ${Object.entries(suma).filter(([k]) => !/sequencer|envelope|output/.test(k)).map(([k, l]) => `${k} ${l.join(' + ')}`).join(' · ')}`);
}
process.exit(0);
