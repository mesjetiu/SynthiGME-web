#!/usr/bin/env node
// Los lazos del Synthi (los guiones `lazo-…` de motor/apunta/grabar.mjs), en la web, en Chromium sin tarjeta y en el motor.
//   node tests/motor/lazos.comparar.mjs <carpeta> [veces=6] [lazo…]      graba cada uno, lo repite `veces` en Chromium y dice qué corte del motor da lo mismo
// Chromium no corta el lazo siempre por el mismo sitio, así que no basta una pasada: el motor barajado (tests/motor/lector.prueba.cpp) da los cortes que hay.
import { chromium } from 'playwright';
import { spawnSync } from 'node:child_process';
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { GUIONES, REGLA, tocar } from '../../motor/apunta/grabar.mjs';
import { comparar } from '../../motor/apunta/grabacion.js';
import { repetir } from '../../motor/apunta/repetir.mjs';
import { recorrer } from '../../motor/apunta/uniones.mjs';

const [, , carpeta, veces = 6, ...cuales] = process.argv, SEMILLAS = 9;
if (!carpeta) { console.error('node tests/motor/lazos.comparar.mjs <carpeta> [veces] [lazo…]'); process.exit(2); }
mkdirSync(carpeta, { recursive: true });
const corre = (que, ...a) => { const r = spawnSync(que, a, { encoding: 'utf8' }); if (r.status !== 0 || r.stderr) throw new Error(`${que}: ${r.stderr}`); return r.stdout; };
corre('bash', new URL('../../motor/compilar.sh', import.meta.url).pathname, 'lector', carpeta);
const motor = (f, semilla) => { const sale = path.join(carpeta, 'motor.f32'); corre(path.join(carpeta, 'lector'), f, sale, String(semilla)); const b = readFileSync(sale), x = new Float32Array(b.buffer.slice(b.byteOffset, b.byteOffset + b.length)); return [x.subarray(0, x.length / 2), x.subarray(x.length / 2)]; };
const navegador = await chromium.launch(); let mal = 0;
try {
  for (const cual of cuales.length ? cuales : Object.keys(GUIONES).filter(k => k.startsWith('lazo-'))) {
    const web = await tocar(cual, true), f = path.join(carpeta, `${cual}.txt`); writeFileSync(f, web.texto);
    const { lazos } = recorrer(web.texto); if (!lazos.length) throw new Error(`${cual}: no hay ningún lazo`);
    const cortes = []; for (let s = 0; s < SEMILLAS; s++) { const x = motor(f, s); if (!cortes.some(c => comparar(c, x).dB === -Infinity)) cortes.push(x); }
    const pasadas = [web.canales]; for (let i = 0; i < +veces; i++) pasadas.push(await repetir(web.texto, { navegador }));
    const de = pasadas.map(p => { const d = cortes.map(c => comparar(p, c).dB), k = d.indexOf(Math.min(...d)); if (d[k] > REGLA) mal++; return d[k] === -Infinity ? `corte ${k + 1}` : `corte ${k + 1} a ${d[k].toFixed(1)} dB`; });
    console.log(`${cual}: ${cortes.length} corte(s)${cortes[1] ? ` a ${comparar(...cortes).dB.toFixed(1)} dB uno de otro` : ''}. La web: ${de[0]}. Chromium: ${de.slice(1).join(', ')}`);
  }
} finally { await navegador.close(); }
if (mal) { console.error(`NO PASA: ${mal} por encima de ${REGLA} dB`); process.exit(1); }
