// Las dieciséis salidas y las catorce entradas con un PipeWire de verdad:  node nativo/tomas.mjs <programa> <carpeta> [trozo del nombre de la salida]
// Un tono distinto por cada entrada, cada una a su salida, y lo que sale, grabado: el nivel de cada una, lo que se cuela en las demás y si van a la vez.
// Después, lo que tarda Out 1 en volver por input_amp_1. Hacen falta pw-link, pw-play y pw-record, y que no sea el PipeWire con el que se trabaja.
import { execFileSync, spawn } from 'node:child_process';
import { readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { CONTEXTO } from '../motor/contexto.js';
import { TOMAS } from '../src/assets/js/multicanal.js';

const [programa, carpeta, tarjeta = ''] = process.argv.slice(2), ms = (x) => new Promise(r => setTimeout(r, x));
const puertos = (que) => execFileSync('pw-link', [que], { encoding: 'utf8' }).split('\n').map(x => x.trim()).filter(Boolean);
const unir = (a, b) => execFileSync('pw-link', [a, b]);
const wav = (canales, hz, x) => {
  const c = Buffer.alloc(44), b = Buffer.from(x.buffer); c.write('RIFF', 0); c.writeUInt32LE(36 + b.length, 4); c.write('WAVEfmt ', 8); c.writeUInt32LE(16, 16); c.writeUInt16LE(3, 20); c.writeUInt16LE(canales, 22);
  c.writeUInt32LE(hz, 24); c.writeUInt32LE(hz * canales * 4, 28); c.writeUInt16LE(canales * 4, 32); c.writeUInt16LE(32, 34); c.write('data', 36); c.writeUInt32LE(b.length, 40); return Buffer.concat([c, b]);
};
const datos = (f) => { const b = readFileSync(f), i = b.indexOf('data') + 8, n = (b.length - i) >> 2, x = new Float32Array(n); for (let k = 0; k < n; k++) x[k] = b.readFloatLE(i + k * 4); return x; };

const p = spawn(programa, ['--grafo', '--salida', 'jack', '--bloque', '256', ...(tarjeta ? ['--tarjeta', tarjeta] : [])], { stdio: ['pipe', 'pipe', 'inherit'] }), dice = []; let resto = '';
p.stdout.on('data', (x) => { const t = (resto + x).split('\n'); resto = t.pop(); dice.push(...t.map(JSON.parse)); });
const llega = async (f) => { for (let i = 0; i < 500; i++) { const x = dice.find(f); if (x) return x; await ms(10); } throw new Error(JSON.stringify(dice.filter(x => x.hora === undefined))); };
const { listo } = await llega(x => x.listo), { hz } = listo; console.log(JSON.stringify(listo));
let lineas = []; const c = CONTEXTO({ frecuencia: hz, hora: () => 0, mandar: (l) => lineas.push(...l) }), ctx = new c.clases.AudioContext();
const manda = (...antes) => { c.vaciar(); p.stdin.write(`${[...antes, ...lineas].join('\n')}\n! ya\n`); lineas = []; };
ctx.destination.channelCount = 16; ctx.destination.channelInterpretation = 'discrete';
const juntas = ctx.createChannelMerger(16), sueltas = ctx.createChannelSplitter(14); ctx.createMediaStreamSource({ getAudioTracks: () => [{ getSettings: () => ({ channelCount: 14 }) }] }).connect(sueltas); juntas.connect(ctx.destination);
for (let k = 0; k < 14; k++) sueltas.connect(juntas, k, k);
for (const [k, v] of [[14, 0.25], [15, 2]]) { const f = ctx.createConstantSource(); f.offset.value = v; f.connect(juntas, 0, k); f.start(); }
manda('! tomas si', '! entradas 14'); await llega(x => x.entradas === 14); await ms(300);
console.log('por orden:', JSON.stringify(puertos('-o').filter(x => x.startsWith('SynthiGME:')).map(x => x.slice(10))) === JSON.stringify(['salida_1', 'salida_2', ...TOMAS.salidas]), JSON.stringify(puertos('-i').filter(x => x.startsWith('SynthiGME:')).map(x => x.slice(10))) === JSON.stringify(TOMAS.entradas));
console.log(execFileSync('pw-link', ['-l'], { encoding: 'utf8' }).split('\n').filter((x, i, l) => x.startsWith('SynthiGME') && /^\s+\|/.test(l[i + 1] ?? '')).join(', '), '← unidas de serie');

const SEG = 4, t = new Float32Array(14 * hz * SEG); for (let i = 0; i < hz * SEG; i++) for (let k = 0; k < 14; k++) t[i * 14 + k] = 0.5 * Math.sin(2 * Math.PI * 110 * (k + 1) * i / hz);
writeFileSync(join(carpeta, 'tonos.wav'), wav(14, hz, t)); const grabado = join(carpeta, 'grabado.wav');
const nuevos = async (que, hacer, n) => { const antes = new Set(puertos(que)); const x = hacer(); for (let i = 0; i < 200; i++) { const l = puertos(que).filter(y => !antes.has(y)); if (l.length >= n) return [x, l]; await ms(10); } throw new Error(`no salen sus puertos: ${puertos(que)}`); };
const [graba, suyos] = await nuevos('-i', () => spawn('pw-record', ['--target', '0', '--channels', '16', '--format', 'f32', '--rate', String(hz), grabado], { stdio: 'inherit' }), 16);
TOMAS.salidas.forEach((n, k) => unir(`SynthiGME:${n}`, suyos[k]));
for (const de of puertos('-o').filter(x => /^Micro:/.test(x))) for (const n of TOMAS.entradas) try { execFileSync('pw-link', ['-d', de, `SynthiGME:${n}`], { stdio: 'ignore' }); } catch { /* no lo estaban */ }
const [toca, dan] = await nuevos('-o', () => spawn('pw-play', ['--target', '0', join(carpeta, 'tonos.wav')], { stdio: 'inherit' }), 14);
TOMAS.entradas.forEach((n, k) => unir(dan[k], `SynthiGME:${n}`));
await ms(2500); graba.kill('SIGINT'); await new Promise(r => { graba.on('close', r); }); toca.kill();
const g = datos(grabado), n = g.length / 16 | 0, de = n - hz * 1.2 | 0, largo = hz;   // un segundo entero: cada tono cabe justo, y los demás dan cero
let cuela = 0; const fases = [];
for (let k = 0; k < 14; k++) for (let j = 0; j < 16; j++) {
  let s = 0, q = 0; for (let i = 0; i < largo; i++) { const a = 2 * Math.PI * 110 * (k + 1) * i / hz, x = g[(de + i) * 16 + j]; s += x * Math.sin(a); q += x * Math.cos(a); }
  const nivel = 2 * Math.hypot(s, q) / largo; if (j !== k) { cuela = Math.max(cuela, nivel); continue; }
  fases.push(Math.atan2(q, s) / (2 * Math.PI * 110 * (k + 1)) * hz); if (Math.abs(nivel - 0.5) > 1e-5) console.log(`${TOMAS.salidas[k]}: nivel ${nivel}`);
}
const continua = (j) => { let a = Infinity, b = -Infinity; for (let i = 0; i < largo; i++) { const x = g[(de + i) * 16 + j]; a = Math.min(a, x); b = Math.max(b, x); } return `${a} a ${b}`; };
const periodos = fases.map((f, k) => { const T = hz / (110 * (k + 1)), d = f - fases[0]; return Math.abs(d - Math.round(d / T) * T); });   // cada una, módulo su propio periodo
console.log(`lo que se cuela: ${cuela ? (20 * Math.log10(cuela / 0.5)).toFixed(1) : '-∞'} dB; continuas: ${continua(14)} y ${continua(15)}; separación de la primera, módulo un periodo: ${Math.max(...periodos).toFixed(3)} muestras (vale solo si la primera va en su sitio)`);

// De Out 1 a input_amp_1: un escalón que sale por Out 1, y lo que vuelve, por Out 2
sueltas.disconnect(); const f = ctx.createConstantSource(); f.offset.value = 0; f.connect(juntas, 0, 4); f.start(); sueltas.connect(juntas, 0, 5); manda();
unir('SynthiGME:Out 1', 'SynthiGME:input_amp_1'); const vuelta = join(carpeta, 'vuelta.wav');
const [otra, sitios] = await nuevos('-i', () => spawn('pw-record', ['--target', '0', '--channels', '2', '--format', 'f32', '--rate', String(hz), vuelta], { stdio: 'inherit' }), 2);
unir('SynthiGME:Out 1', sitios[0]); unir('SynthiGME:Out 2', sitios[1]); await ms(700); f.offset.value = 0.5; manda(); await ms(700); otra.kill('SIGINT'); await new Promise(r => { otra.on('close', r); });
const v = datos(vuelta); let sale = -1, llegada = -1; for (let i = 0; i < v.length / 2; i++) { if (sale < 0 && v[2 * i] > 0.4) sale = i; if (llegada < 0 && v[2 * i + 1] > 0.4) llegada = i; }
console.log(llegada < 0 || sale < 0 ? 'de Out 1 a input_amp_1: NO VUELVE' : `de Out 1 a input_amp_1: ${llegada - sale} muestras, ${((llegada - sale) / hz * 1000).toFixed(1)} ms; sale ${v[2 * (llegada + 2000)]} y vuelve ${v[2 * (llegada + 2000) + 1]}`);
p.stdin.write('! tomas no\n! cuentas\n'); console.log(JSON.stringify((await llega(x => x.cuentas)).cuentas)); await ms(200);
console.log('al volver:', puertos('-o').filter(x => x.startsWith('SynthiGME:')).join(', ')); p.stdin.write('! fin\n'); console.log('sale con', await new Promise(r => { p.on('close', r); }), JSON.stringify(dice.filter(x => x.aviso)));
