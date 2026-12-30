#!/usr/bin/env node
// La web de verdad con el contexto de mentira (contexto.js) en el sitio del suyo, sin tocar src/, y el motor en C++ detrás: los gestos de apunta/grabar.mjs,
// y lo que suena, contra la grabación del repo tocada por el mismo motor.
//   node motor/contexto.probar.mjs <organo|dos-voces> <carpeta>
//   node motor/contexto.probar.mjs abrir <carpeta>      abre los dos por turnos, 200 veces, y cuenta las piezas vivas
import { spawn, spawnSync } from 'node:child_process';
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { createInterface } from 'node:readline';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { GUIONES, tocar } from './apunta/grabar.mjs';
import { comparar, grabacion } from './apunta/grabacion.js';
import { leer } from './apunta/formato.js';
import { LLEVAR } from './apunta/llevar.js';
import { CONTEXTO } from './contexto.js';

/** En la página, antes que llevar.js: su «sin tarjeta» es el contexto de mentira, y cada paso lo da el motor. */
function MENTIRA(CONTEXTO, bloques) {
  let b = 0, cola = [], para = null; window.__ordenes = [];
  const c = window.__contexto = CONTEXTO({ hora: () => b * 128 / 48000, mandar: (l) => { window.__ordenes.push(...l); cola.push(...l); } });
  c.poner(window);
  const anda = async () => {
    c.vaciar(); const hasta = para?.b ?? bloques, van = cola.join('\n'); cola = [];
    const avisos = await window.__motor(van, hasta); b = hasta;
    for (const { id, ...d } of avisos) c.aviso(id, d);
    const p = para; para = null; p?.hecho();
  };
  window.OfflineAudioContext = class extends c.clases.AudioContext {
    suspend(t) { return new Promise((hecho) => { para = { b: Math.round(t * 48000 / 128), hecho }; }); }
    resume() { return anda(); }
    async startRendering() { await anda(); return { getChannelData: () => new Float32Array(1) }; }
  };
}

const [, , cual, donde] = process.argv;
if (!donde) { console.error('node motor/contexto.probar.mjs <organo|dos-voces> <carpeta>'); process.exit(2); }
const carpeta = path.resolve(donde), aqui = path.dirname(fileURLToPath(import.meta.url)), en = (f) => path.join(carpeta, f); mkdirSync(carpeta, { recursive: true });
for (const que of ['lector', 'vivo']) { const r = spawnSync('bash', [path.join(aqui, 'compilar.sh'), que, carpeta], { encoding: 'utf8' }); if (r.status) throw new Error(r.stderr); }
const canales = (f) => { const b = readFileSync(f), x = new Float32Array(b.buffer.slice(b.byteOffset, b.byteOffset + b.length)); return [x.subarray(0, x.length / 2), x.subarray(x.length / 2)]; };

GUIONES.abrir = { segundos: 42, gestos: Array.from({ length: 200 }, (_, i) => [300 + 200 * i, 'sonido', i % 2 ? 'organo' : 'dos-voces']) };

let motor, dice = '', acaba;
const r = await tocar(cual, {
  antes: ({ bloques, cada }) => `(${MENTIRA})(${CONTEXTO}, ${bloques});(${LLEVAR})(${JSON.stringify({ bloques, cada })});window.OfflineAudioContext = window.__contexto.clases.OfflineAudioContext;`,
  async conPagina(page, { bloques }) {
    motor = spawn(en('vivo'), ['48000', bloques, en(`${cual}-mentira.f32`)]); acaba = new Promise(s => motor.on('exit', s)); motor.stderr.on('data', (x) => { dice += x; });
    let avisos = [], espera = null;
    createInterface({ input: motor.stdout }).on('line', (l) => { if (l === '.') { espera(avisos); avisos = []; } else avisos.push(JSON.parse(l)); });
    await page.exposeFunction('__motor', (ordenes, hasta) => new Promise((s) => { espera = s; motor.stdin.write(`${ordenes ? `${ordenes}\n` : ''}! ${hasta}\n`); }));
  }
});
motor.stdin.end(); const salio = await acaba;
writeFileSync(en(`${cual}-mentira.txt`), r.texto);
if (cual === 'abrir') {
  let vivas = 0, b = 0; const van = [];   // las más que ha habido a la vez, en cada tramo de 20 aperturas (4 s)
  for (const l of r.texto.split('\n')) { if (l[0] === '@') b = +l.slice(2); vivas += (l[0] === 'n') - (l[0] === 'x'); const k = Math.floor(b / 1500); van[k] = Math.max(van[k] ?? 0, vivas); }
  console.log(`el motor: ${dice.trim()}\nnacidas ${r.texto.match(/^n /gm).length}, tiradas ${r.texto.match(/^x /gm)?.length ?? 0}; las más vivas a la vez, cada 20 aperturas: ${van.join(' ')}`);
  process.exit(salio);
}
writeFileSync(en(`${cual}-main.txt`), grabacion(cual));
console.log(r.hechos.join('\n')); console.log(`el motor: ${dice.trim() || 'nada que decir'}`);

// Las órdenes, sin las que tiran piezas, que la grabación no trae
const cuenta = (t) => { const l = t.split('\n').slice(1).filter(x => !/^(@|x) /.test(x)), m = new Map(); for (const x of l) m.set(x, (m.get(x) ?? 0) + 1); return { l, m }; };
const suyas = cuenta(r.texto), main = cuenta(grabacion(cual)), faltan = (a, b) => [...a.m].flatMap(([k, n]) => (n > (b.m.get(k) ?? 0) ? [k] : []));
const menos = faltan(main, suyas), mas = faltan(suyas, main);
leer(r.texto);
console.log(`${suyas.l.length} órdenes, y ${main.l.length} en main; ${suyas.l.join('\n') === main.l.join('\n') ? 'las mismas y en el mismo orden' : `faltan ${menos.length} y sobran ${mas.length}`}`);
for (const [que, l] of [['falta', menos], ['sobra', mas]]) for (const x of l.slice(0, 6)) console.log(`  ${que}: ${x.slice(0, 110)}`);
const ref = spawnSync(en('lector'), [en(`${cual}-main.txt`), en(`${cual}-main.f32`)], { encoding: 'utf8' }); if (ref.status) throw new Error(ref.stderr);
const c = comparar(canales(en(`${cual}-main.f32`)), canales(en(`${cual}-mentira.f32`)));
console.log(`el sonido, contra la grabación de main por el mismo motor: ${c.dB.toFixed(1)} dB (${c.distintas} muestras distintas${c.distintas ? `, desde el bloque ${c.desde}` : ''}, pico ${c.pico.toFixed(4)})`);
if (salio || !(c.dB <= -100)) { console.error('NO PASA'); process.exit(1); }
