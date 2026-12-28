#!/usr/bin/env node
// En cuánto manda una tensión que llega de golpe por la matriz, entrada a entrada (ms al 95 %). Sin navegador.
//   node design/coste/voltaje.mjs [dest.kind,…]
import { TENSIONES, tardaLaTension } from '../../tests/mocks/escalonDeTension.js';
const cuales = process.argv[2]?.split(',') ?? Object.keys(TENSIONES);
for (const k of cuales) {
  try { console.log(k.padEnd(26), (await tardaLaTension(TENSIONES[k])).toFixed(1).padStart(7), 'ms, y puede hasta', TENSIONES[k].ms); } catch (e) { console.log(k.padEnd(26), e.message.slice(0, 200)); }
}
