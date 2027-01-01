#!/usr/bin/env node
// Lo que gasta un sonido entero, en µs de procesador por bloque: el motor en C++ y los worklets de hoy en Chromium, con las mismas órdenes y alternados.
//   node motor/apunta/gasto.mjs <organo|dos-voces|viento|batalla|secuencia> <carpeta> [pasadas]
// De Chromium se cuenta el hilo que calcula (el del AudioWorklet, fuera de línea: ahí van también las piezas del navegador), y dos veces: como es, y
// callando lo que el motor todavía no tiene, que si no él jugaría con ventaja. Solo en Linux: lee /proc.
import { chromium } from 'playwright';
import { spawnSync } from 'node:child_process';
import { mkdirSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { grabacion } from './grabacion.js';
import { repetir } from './repetir.mjs';

const [, , cual, carpeta, pasadas = '5'] = process.argv;
if (!cual || !carpeta) { console.error('node motor/apunta/gasto.mjs <sonido> <carpeta> [pasadas]'); process.exit(2); }
mkdirSync(carpeta, { recursive: true });
const texto = grabacion(cual), bloques = +texto.slice(0, texto.indexOf('\n')).split(' ')[3], ordenes = path.join(carpeta, 'gasto.txt'), lector = path.join(carpeta, 'lector');
writeFileSync(ordenes, texto);
const compila = spawnSync('bash', [path.join(path.dirname(fileURLToPath(import.meta.url)), '../compilar.sh'), 'lector', carpeta], { encoding: 'utf8' });
if (compila.status) throw new Error(compila.stderr);

const lee = (f) => { try { return readFileSync(f, 'utf8'); } catch { return ''; } };   // un hilo puede acabar mientras se mira
/** Los hilos del navegador → ns de procesador de cada uno */
function hilos(raiz) {
  const padres = readdirSync('/proc').filter(p => /^\d+$/.test(p)).map(p => [+p, +lee(`/proc/${p}/stat`).split(') ').at(-1).split(' ')[1]]), suyos = new Set([raiz]);
  for (let antes = 0; antes !== suyos.size;) { antes = suyos.size; for (const [p, de] of padres) if (suyos.has(de)) suyos.add(p); }
  return new Map([...suyos].flatMap(p => readdirSync(`/proc/${p}/task`).map(t => [`${p}/${t} ${lee(`/proc/${p}/task/${t}/comm`).trim()}`, +lee(`/proc/${p}/task/${t}/schedstat`).split(' ')[0]])));
}
const servidor = await chromium.launchServer(), navegador = await chromium.connect(servidor.wsEndpoint());
const web = async (mudos) => {
  let antes, gasto;
  await repetir(texto, { navegador, mudos, marca: (que) => {
    const h = hilos(servidor.process().pid); if (que === 'empieza') { antes = h; return; }
    const suyos = [...h].filter(([k]) => / .*AudioWo/.test(k)   /* el nombre llega cortado a 15 letras */).map(([k, v]) => v - (antes.get(k) ?? 0));
    if (!suyos.length) throw new Error(`no encuentro el hilo del sonido: ${[...h].map(([k, v]) => [k, Math.round((v - (antes.get(k) ?? 0)) / 1e6)]).sort((a, b) => b[1] - a[1]).slice(0, 6).map(([k, ms]) => `${k} ${ms} ms`).join(', ')}`);
    gasto = Math.max(...suyos) / 1000 / bloques;
  } });
  return gasto;
};
const da = { motor: [], web: [], 'web sin lo que falta': [] };
try {
  for (let i = 0; i < +pasadas; i++) {
    const r = spawnSync(lector, [ordenes, 'gasto', '1'], { encoding: 'utf8' }); if (r.status) throw new Error(r.stderr);
    da.motor.push(+r.stderr);
    da.web.push(await web([])); da['web sin lo que falta'].push(await web(Object.keys(JSON.parse(r.stdout).faltas).filter(k => !/Node$/.test(k))));
  }
} finally { await navegador.close(); await servidor.close(); }
const media = (x) => x.toSorted((a, b) => a - b)[x.length >> 1];
for (const [k, x] of Object.entries(da)) console.log(`${cual}, ${k}: ${media(x).toFixed(1)} µs por bloque, de ${Math.min(...x).toFixed(1)} a ${Math.max(...x).toFixed(1)}; el motor, ${(media(da.motor) / media(x)).toFixed(2)} veces`);
