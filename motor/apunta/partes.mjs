#!/usr/bin/env node
// Lo que gasta una pieza larga, parte por parte: el motor en C++ y los worklets de hoy en Chromium, con las mismas órdenes, alternados y con la misma vara:
// µs de procesador del hilo que calcula, de 8 en 8 bloques, y de cada trozo, la menor de las pasadas (lo que estorba la máquina solo suma). Solo en Linux: lee /proc.
//   node motor/apunta/partes.mjs <grabación> <carpeta> [partes.json] [pasadas]      partes: [[1, bloque en que empieza], …], de grabar.mjs
// Deja en <carpeta>/gasto.json las cifras, con la versión, el procesador y la huella de la grabación: con la misma huella, se comparan entre aparatos y entre versiones.
// La repetición no lleva ninguna sonda en el sonido. A la web se le quita lo que cuesta pararla a mirar cada 8 bloques, medido con una grabación vacía.
import { chromium } from 'playwright';
import { spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { mkdirSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { cpus } from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { grabacion } from './grabacion.js';
import { repetir } from './repetir.mjs';

const CADA = 8;
/** La racha más larga de trozos por encima de un tope. */
const racha = (x, tope) => { let r = 0, mas = 0; for (const v of x) { r = v > tope ? r + 1 : 0; mas = Math.max(mas, r); } return mas; };
const media = (x) => x.reduce((a, b) => a + b, 0) / x.length;
/** La ventana de `n` más cara, de media. */
const ventana = (x, n) => { let s = 0, mas = 0; x.forEach((v, i) => { s += v; if (i >= n) s -= x[i - n]; if (i >= n - 1) mas = Math.max(mas, s / n); }); return mas; };
const lee = (f) => { try { return readFileSync(f, 'utf8'); } catch { return ''; } };
const gastado = (hilo) => +lee(`/proc/${hilo}/schedstat`).split(' ')[0];
/** Los hilos del sonido de un navegador: «pid/task/tid» */
function hilos(raiz) {
  const padres = readdirSync('/proc').filter(p => /^\d+$/.test(p)).map(p => [+p, +lee(`/proc/${p}/stat`).split(') ').at(-1).split(' ')[1]]), suyos = new Set([raiz]);
  for (let antes = 0; antes !== suyos.size;) { antes = suyos.size; for (const [p, de] of padres) if (suyos.has(de)) suyos.add(p); }
  return [...suyos].flatMap(p => { try { return readdirSync(`/proc/${p}/task`).map(t => `${p}/task/${t}`); } catch { return []; } }).filter(h => lee(`/proc/${h}/comm`).includes('AudioWo'));   // el nombre llega cortado a 15 letras
}

const [, , cual, carpeta, fichero, pasadas = '3'] = process.argv;
if (!cual || !carpeta) { console.error('node motor/apunta/partes.mjs <grabación> <carpeta> [partes.json] [pasadas]'); process.exit(2); }
mkdirSync(carpeta, { recursive: true });
const texto = grabacion(cual), bloques = +texto.slice(0, texto.indexOf('\n')).split(' ')[3], trozos = bloques / CADA, ordenes = path.join(carpeta, 'partes.txt'), lector = path.join(carpeta, 'lector'), sale = path.join(carpeta, 'perfil.f64');
writeFileSync(ordenes, texto);
const compila = spawnSync('bash', [path.join(path.dirname(fileURLToPath(import.meta.url)), '../compilar.sh'), 'lector', carpeta], { encoding: 'utf8' });
if (compila.status) throw new Error(compila.stderr);
const menor = (a, b) => (a ? a.map((v, i) => Math.min(v, b[i])) : b);

const servidor = await chromium.launchServer(), navegador = await chromium.connect(servidor.wsEndpoint());
/** µs por bloque en cada trozo */
async function web(que) {
  const mira = []; let hilo, antes;
  await repetir(que, { navegador, cada: CADA, marca: (b) => {
    if (b === 'empieza') { antes = new Map(hilos(servidor.process().pid).map(h => [h, gastado(h)])); return; }
    if (!hilo) {
      hilo = [...antes].map(([h, v]) => [h, gastado(h) - v]).sort((x, y) => y[1] - x[1])[0]?.[0];
      if (!hilo) throw new Error('no encuentro el hilo del sonido');
      mira.push(antes.get(hilo));
    }
    mira.push(gastado(hilo));
  } });
  if (mira.length !== trozos + 1 || !mira.every(Number.isFinite)) throw new Error(`faltan trozos: ${mira.length - 1} de ${trozos}`);
  return mira.slice(1).map((v, i) => (v - mira[i]) / 1000 / CADA);
}
let vacia, suya, motor;
const totales = { motor: [], web: [] };
try {
  for (let i = 0; i < +pasadas; i++) {
    const r = spawnSync(lector, [ordenes, 'perfil', '1', sale], { encoding: 'utf8' }); if (r.status) throw new Error(r.stderr);
    if (!i) console.log(`el motor: ${r.stdout.trim()}`);
    const b = readFileSync(sale), x = [...new Float64Array(b.buffer.slice(b.byteOffset, b.byteOffset + b.length))];
    motor = menor(motor, x); totales.motor.push(media(x));
    const w = await web(texto); suya = menor(suya, w); totales.web.push(media(w));
    vacia = menor(vacia, await web(`motor 1 48000 ${bloques}\n`));
  }
} finally { await navegador.close(); await servidor.close(); }

const parar = media(vacia.slice(1)), W = suya.map(v => v - parar), M = Array.from({ length: trozos }, (_, i) => media(motor.slice(i * CADA, (i + 1) * CADA)));
writeFileSync(path.join(carpeta, 'perfil.json'), JSON.stringify({ parar, motor: motor.map(v => +v.toFixed(2)), web: W.map(v => +v.toFixed(2)) }));
console.log(`pasadas enteras, µs por bloque: motor ${totales.motor.map(v => v.toFixed(1)).join(', ')}; web ${totales.web.map(v => v.toFixed(1)).join(', ')}, de ellos ${parar.toFixed(1)} de pararla a mirar`);
const mm = media(motor), mw = media(W), partes = fichero ? JSON.parse(readFileSync(fichero, 'utf8')) : [];
console.log('| parte | desde, s | motor | web | veces | motor, bloque más caro | motor, los 100 ms más caros | web, los 100 ms más caros | motor, bloques seguidos sobre su media | web, ídem |\n|---|---|---|---|---|---|---|---|---|---|');
const filas = [], r1 = (v) => +v.toFixed(1);
const fila = (nombre, a, b) => {
  const m = motor.slice(a, b), i = Math.ceil(a / CADA), j = Math.floor(b / CADA), w = W.slice(i, j), n = Math.min(5, w.length);
  filas.push({ parte: nombre, desde: a, hasta: b, motor: { media: r1(media(m)), peorBloque: r1(Math.max(...m)), peor100ms: r1(ventana(M.slice(i, j), n)), seguidosSobreLaMedia: racha(m, mm) }, web: { media: r1(media(w)), peor100ms: r1(ventana(w, n)), seguidosSobreLaMedia: racha(w, mw) * CADA } });
  console.log(`| ${nombre} | ${(a * 128 / 48000).toFixed(1)} | ${media(m).toFixed(1)} | ${media(w).toFixed(1)} | ${(media(m) / media(w)).toFixed(2)} | ${Math.max(...m).toFixed(1)} | ${ventana(M.slice(i, j), n).toFixed(1)} | ${ventana(w, n).toFixed(1)} | ${racha(m, mm)} | ${racha(w, mw) * CADA} |`);
};
fila('entera', 0, bloques);
partes.forEach(([n, a], i) => fila(n, a, partes[i + 1]?.[1] ?? bloques));
const git = (...a) => spawnSync('git', ['-C', path.dirname(fileURLToPath(import.meta.url)), ...a], { encoding: 'utf8' }).stdout.trim();
writeFileSync(path.join(carpeta, 'gasto.json'), JSON.stringify({ formato: 'synthigme-gasto', unidad: 'µs de procesador por bloque de 128', caben: 2666.7, version: git('rev-parse', '--short', 'HEAD'), procesador: cpus()[0].model, chromium: navegador.version(), grabacion: createHash('sha256').update(texto).digest('hex').slice(0, 16), bloques, pasadas: +pasadas, partes: filas }, null, 1));
