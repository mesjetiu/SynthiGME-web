/**
 * Una demo, sonando en Node de principio a fin: recorre sus eventos sobre el Synthi de prueba. Dice cuánto suena cada
 * parte, si topa y si se calla. `node design/demos/medir.mjs [id…]`; con --cada N, un renglón cada N segundos.
 */
import { readFile } from 'node:fs/promises';
import { pathToFileURL } from 'node:url';
import { synthiQueSuena, FS } from '../../tests/mocks/motorDeAudio.js';
import { posicionDelFader } from '../../src/assets/js/sonidos/montar.js';
import { leerSesion } from '../../src/assets/js/sesion/fichero.js';
import { MATRICES } from '../../src/assets/js/tutoriales/filas.js';
import { DEMOS } from '../../src/assets/js/demos/catalogo.js';

const deMatriz = Object.fromEntries(Object.entries(MATRICES).map(([m, { filas, columnas }]) => [m, [filas, columnas].map(x => new Map([...x].map(([n, { i }]) => [i, n])))]));

export const leerDemo = async (id) => leerSesion(await readFile(new URL(`../../src/assets/demos/${id}.sesion.json`, import.meta.url), 'utf8'));

/**
 * @param {object} sesion
 * @param {{ hasta?: number, oir?: (s) => object, trozo?: number }} [opciones] - `trozo`: cada cuánto se ponen los mandos (s); `oir`: qué más se escucha (ctx.pasar)
 * @returns {Promise<{ izq: Float32Array, der: Float32Array, partes: number[], desconocidas: string[] }>}
 */
export async function sonarDemo(sesion, { hasta = sesion.duracion / 1000, trozo = 0.04, oir = null } = {}) {
  const s = await synthiQueSuena();
  const n = Math.round(hasta / trozo);
  const izq = [], der = [], partes = [], canales = {};
  let i = 0;
  for (let k = 0; k < n; k++) {
    const mandos = new Map();
    const pines = [];
    while (i < sesion.eventos.length && sesion.eventos[i][0] <= k * trozo * 1000) {
      const [ms, c, v] = sesion.eventos[i++];
      const clave = sesion.claves[c];
      const pin = /^(audio|control)\/(\d+)\/(\d+)$/.exec(clave);
      const tecla = /^tecla\/(upper|lower)\/(\d+)$/.exec(clave);
      if (clave === 'parte') partes.push(ms / 1000);
      else if (tecla) { const t = s.modulos('teclado', tecla[1]); if (v === null) t.noteOff(+tecla[2]); else t.noteOn(+tecla[2], v); }
      else if (clave.startsWith('gate/')) s.modulos('env', +clave[5]).setGate(v !== null);
      else if (clave.startsWith('boton/')) s.app._sequencerModule.pressButton(clave.slice(6));
      else if (clave.startsWith('secuenciador/memoria/')) s.app._sequencerModule.setBloque(+clave.slice(21), v);
      else if (pin) pines.push([pin[1], deMatriz[pin[1]][0].get(+pin[2]), deMatriz[pin[1]][1].get(+pin[3]), { color: v, poner: v !== null }]);
      else mandos.set(clave, /^salida\/\d\/level$/.test(clave) ? posicionDelFader(v, false) : v);
    }
    for (const [clave, v] of mandos) s.poner(clave, v);
    for (const p of pines) await s.pin(...p);
    // Al montar, los nodos nacen con los pines: otra vez los mandos, como hace la aplicación
    if (pines.length) for (const [clave, v] of mandos) s.poner(clave, v);
    const r = s.ctx.pasar(trozo, oir?.(s));
    izq.push(r.izq); der.push(r.der);
    for (const c of Object.keys(r)) if (c !== 'izq' && c !== 'der') (canales[c] ??= []).push(r[c]);
  }
  const junta = (l) => { const x = new Float32Array(l.reduce((t, a) => t + a.length, 0)); let p = 0; for (const a of l) { x.set(a, p); p += a.length; } return x; };
  return { izq: junta(izq), der: junta(der), partes, canales: Object.fromEntries(Object.entries(canales).map(([c, l]) => [c, junta(l)])) };
}

export const pico = (x) => x.reduce((m, v) => Math.max(m, Math.abs(v)), 0);
/** Sin la continua, que no se oye */
export const eficaz = (x) => { const m = x.reduce((s, v) => s + v, 0) / x.length; return Math.sqrt(x.reduce((s, v) => s + (v - m) ** 2, 0) / x.length); };
export const dB = (v) => (v > 0 ? 20 * Math.log10(v) : -99);

if (import.meta.url === pathToFileURL(process.argv[1]).href) {
  const { tonos } = await import('../sonidos/tonos.mjs');
  const args = process.argv.slice(2);
  const saca = (nombre, si) => { const j = args.indexOf(nombre); return j < 0 ? si : args.splice(j, 2)[1]; };
  const cada = Number(saca('--cada', 4)), wav = saca('--wav', null);
  for (const { id } of DEMOS.filter(d => !args.length || args.includes(d.id))) {
    const antes = Date.now();
    const { izq, der, partes } = await sonarDemo(await leerDemo(id));
    console.log(`\n${id}: ${(izq.length / FS).toFixed(0)} s, calculados en ${((Date.now() - antes) / 1000).toFixed(0)} · pico ${pico(izq).toFixed(2)} / ${pico(der).toFixed(2)} · partes en ${partes.join(', ')}`);
    for (let t = 0; t < izq.length; t += cada * FS) {
      const [a, b] = [izq, der].map(x => x.subarray(t, t + cada * FS));
      console.log(`${String(t / FS).padStart(4)} s  pico ${pico(a).toFixed(2)} ${pico(b).toFixed(2)}  eficaz ${dB(eficaz(a)).toFixed(0)} ${dB(eficaz(b)).toFixed(0)} dB  ${tonos(a.map((v, k) => (v + b[k]) / 2), 5).join(' ')}`);
    }
    if (wav) {
      const { writeFile } = await import('node:fs/promises');
      const b = Buffer.alloc(44 + izq.length * 4);
      b.write('RIFF', 0); b.writeUInt32LE(b.length - 8, 4); b.write('WAVEfmt ', 8); b.writeUInt32LE(16, 16); b.writeUInt16LE(1, 20); b.writeUInt16LE(2, 22);
      b.writeUInt32LE(FS, 24); b.writeUInt32LE(FS * 4, 28); b.writeUInt16LE(4, 32); b.writeUInt16LE(16, 34); b.write('data', 36); b.writeUInt32LE(izq.length * 4, 40);
      izq.forEach((v, k) => { for (const [x, d] of [[v, 0], [der[k], 2]]) b.writeInt16LE(Math.round(Math.max(-1, Math.min(1, x)) * 32767), 44 + k * 4 + d); });
      await writeFile(wav, b);
    }
  }
}
