/**
 * Un módulo del motor en C++ contra su worklet de hoy: lo mismo les entra a los dos, y ha de salir lo mismo, muestra a muestra, con
 * los mismos avisos en el mismo bloque y en el mismo orden. La otra mitad, modulo.prueba.cpp. Cómo se usa, en motor/LEEME.md.
 *
 * Un CASO es un objeto:
 *   { modulo, fs, bloques, opciones, semilla, señales: [[canal, canal…]…], gestos: [{ b, … }…] }
 * y un gesto, que entra antes del bloque `b`, uno de estos (`donde`: el número de una entrada, o el nombre de un parámetro):
 *   { b, valor: [parámetro, v] }  { b, enchufa: [señal, donde] }  { b, suelta: [señal, donde] }  { b, mensaje: {…} }
 * Un MÓDULO dice cómo es: { nombre, fichero, entradas, salidas: [canales de cada una], mezcla?: { canales, explicita, discreta } }.
 */
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { cpSync, existsSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, renameSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { deserialize } from 'node:v8';
import { clasesDe } from '../mocks/motorDeAudio.js';
import { azar } from './azar.mjs';

export { azar };

export const BLOQUE = 128;
export const FRECUENCIAS = [48000, 44100];
export const salta = spawnSync('g++', ['--version']).status !== 0 ? 'no hay g++ en este ordenador' : false;
const RAIZ = fileURLToPath(new URL('../../', import.meta.url));
const f32 = Math.fround;


// --- El programa

const ficheros = (dir) => readdirSync(dir).filter(f => /\.(h|cpp|sh)$/.test(f)).sort().map(f => path.join(dir, f));
/**
 * El programa, compilado una vez para todos los tests: se guarda por lo que dice el código. `asan`, con AddressSanitizer y UBSan.
 * `sabotaje`, [fichero de motor/, lo que dice, lo que ha de decir], y otros tres detrás si hace falta: para comprobar que la comparación se entera.
 */
export function compilar({ asan = false, sabotaje } = {}) {
  const que = asan ? 'modulos-asan' : 'modulos';
  const huella = createHash('sha256').update(JSON.stringify([que, sabotaje]));
  for (const f of [...ficheros(path.join(RAIZ, 'motor')), path.join(RAIZ, 'tests/motor/modulo.prueba.cpp')]) huella.update(readFileSync(f));
  const casa = path.join(tmpdir(), 'synthi-modulos'), hecho = path.join(casa, huella.digest('hex').slice(0, 16));
  if (existsSync(hecho)) return path.join(hecho, que);
  mkdirSync(casa, { recursive: true });
  for (const f of readdirSync(casa)) if (Date.now() - statSync(path.join(casa, f), { throwIfNoEntry: false })?.mtimeMs > 864e5) rmSync(path.join(casa, f), { recursive: true, force: true });
  const aqui = mkdtempSync(path.join(casa, 'a-medias-'));
  let raiz = RAIZ;
  if (sabotaje) {
    raiz = path.join(aqui, 'copia');
    for (const d of ['motor', 'tests/motor']) cpSync(path.join(RAIZ, d), path.join(raiz, d), { recursive: true });
    for (let i = 0; i < sabotaje.length; i += 3) {
      const f = path.join(raiz, 'motor', sabotaje[i]), antes = readFileSync(f, 'utf8'), luego = antes.replace(sabotaje[i + 1], sabotaje[i + 2]);
      assert.notEqual(luego, antes, 'el sabotaje no encuentra dónde');
      writeFileSync(f, luego);
    }
  }
  const { status, stderr } = spawnSync('bash', [path.join(raiz, 'motor/compilar.sh'), que, aqui], { encoding: 'utf8' });
  assert.equal(status, 0, stderr);
  try { renameSync(aqui, hecho); } catch { rmSync(aqui, { recursive: true, force: true }); }   // otro test ha llegado antes
  return path.join(hecho, que);
}

const enTexto = (x) => (Number.isNaN(x) ? 'nan' : x === Infinity ? 'inf' : x === -Infinity ? '-inf' : String(x));
/** Un objeto, aplanado como en motor/ficha.h: [clave, valor]… Una lista de números tipada va entera, a `trozos`. */
function aplanar(o, trozos, delante = '') {
  return Object.entries(o ?? {}).flatMap(([k, v]) => {
    const clave = delante + k;
    if (v === undefined || v === null) return [];
    if (ArrayBuffer.isView(v)) return [[clave, `*${trozos.poner(v) * 4}:${v.byteLength}`]];
    if (typeof v === 'object') return aplanar(v, trozos, `${clave}.`);
    return [[clave, typeof v === 'string' ? `"${v}` : enTexto(Number(v))]];
  });
}

/** Lo que ha de leer el programa: el texto y las muestras */
function escribir(modulo, caso) {
  const partes = []; let van = 0;
  const trozos = { poner(v) {
    const octetos = new Uint8Array(v.buffer, v.byteOffset, v.byteLength), desde = van;
    const lleno = new Uint8Array(Math.ceil(octetos.length / 4) * 4); lleno.set(octetos);
    partes.push(lleno); van += lleno.length / 4;
    return desde;
  } };
  const donde = (d) => (typeof d === 'number' ? `e\t${d}` : `p\t${d}`);
  const { canales = 2, explicita = false, discreta = false } = modulo.mezcla ?? {};
  const l = [`fs\t${caso.fs}`, `bloques\t${caso.bloques}`, ['crear', modulo.nombre, modulo.entradas, modulo.salidas.length, ...modulo.salidas].join('\t'),
    `mezcla\t${canales}\t${+explicita}\t${+discreta}`];
  for (const [k, v] of aplanar({ ...caso.opciones, azar: caso.semilla ?? 1 }, trozos)) l.push(`opcion\t${k}\t${v}`);
  for (const s of caso.señales ?? []) { const [de] = s.map(c => trozos.poner(c)); l.push(`señal\t${s.length}\t${s[0].length}\t${de}`); }
  if (caso.ignora) l.push('ignora');
  let b = 0;
  l.push('@\t0');
  for (const g of enOrden(caso)) {
    if (g.b !== b) l.push(`@\t${b = g.b}`);
    if (g.valor) l.push(`valor\t${g.valor[0]}\t${enTexto(f32(g.valor[1]))}`);
    if (g.enchufa) l.push(`enchufa\t${g.enchufa[0]}\t${donde(g.enchufa[1])}`);
    if (g.suelta) l.push(`suelta\t${g.suelta[0]}\t${donde(g.suelta[1])}`);
    if (g.mensaje) l.push(['mensaje', ...aplanar(g.mensaje, trozos).flat()].join('\t'));
  }
  return { texto: `${l.join('\n')}\n`, muestras: Buffer.concat(partes) };
}
const enOrden = (caso) => (caso.gestos ?? []).filter(g => g.b < caso.bloques).sort((x, y) => x.b - y.b);

/** Un montón de números de una hoja (motor/ficha.h), como llega a la ventana */
const deHoja = (_, v) => {
  const [que, C] = v?.f32 !== undefined ? [v.f32, Float32Array] : v?.i32 !== undefined ? [v.i32, Int32Array] : [];
  if (!C) return v;
  const b = Buffer.from(que, 'base64'); return new C(b.buffer.slice(b.byteOffset, b.byteOffset + b.length));
};
/** El caso, en C++: { sale: Float32Array, avisos: [{ b, type, … }] }, o { ns: Float64Array, avisos } si `medir`, que no guarda lo que suena y vale para casos muy largos; con 'vacio', los del banco sin el módulo */
export function enC(programa, modulo, caso, { medir = false } = {}) {
  const carpeta = mkdtempSync(path.join(tmpdir(), 'synthi-caso-'));
  try {
    const { texto, muestras } = escribir(modulo, caso), entra = path.join(carpeta, 'entra'), sale = path.join(carpeta, 'sale');
    writeFileSync(entra, muestras);
    const { status, signal, stdout, stderr } = spawnSync(programa, [entra, sale, ...(medir ? [medir === 'vacio' ? 'vacio' : 'medir'] : [])], { input: texto, encoding: 'utf8', maxBuffer: 1 << 30 });
    assert.equal(status, 0, `${caso.nombre ?? ''}: ${signal ?? ''} ${stderr}`);
    const b = readFileSync(sale), datos = b.buffer.slice(b.byteOffset, b.byteOffset + b.length);
    const leer = () => stdout.split('\n').filter(Boolean).map(l => JSON.parse(l, deHoja));
    if (medir) return { ns: new Float64Array(datos), get avisos() { return leer(); } };
    const avisos = leer();
    return { sale: new Float32Array(datos), avisos };
  } finally { rmSync(carpeta, { recursive: true, force: true }); }
}

// --- El worklet

const acotar = (x, min, max) => (x < min ? min : x > max ? max : x);
/** Un AudioParam como lo da motor/grafo.h (y Chromium): su valor y lo que le entra, sumado en simple y recortado; una muestra si no cambia */
class Param {
  constructor({ defaultValue = 0, minValue = -3.4028234663852886e38, maxValue = 3.4028234663852886e38, automationRate = 'a-rate' }) {
    Object.assign(this, { defecto: f32(defaultValue), min: f32(minValue), max: f32(maxValue), porBloque: automationRate === 'k-rate', valor: f32(defaultValue), señal: null });
  }
  poner(v) { this.valor = acotar(f32(v), this.min, this.max); }
  bloque(trama) {
    if (!this.señal) return Float32Array.of(this.valor);
    const n = this.porBloque ? 1 : BLOQUE, v = new Float32Array(n), [c, d] = this.señal;
    for (let i = 0; i < n; i++) {
      const k = (trama + i) % c.length, x = d ? f32(f32(this.valor + f32(0.5 * c[k])) + f32(0.5 * d[k])) : f32(this.valor + c[k]);
      v[i] = x !== x ? this.defecto : acotar(x, this.min, this.max);
    }
    return v.every(x => x === v[0]) ? v.slice(0, 1) : v;
  }
}
/** De estéreo a mono, y al revés, como la norma */
function mezclar(señal, canales) {
  if (señal.length === 2 && canales === 1) return [señal[0].map((x, i) => f32(f32(0.5 * x) + f32(0.5 * señal[1][i])))];
  if (señal.length === 1 && canales === 2) return [señal[0], señal[0]];
  return Array.from({ length: canales }, (_, k) => señal[k] ?? new Float32Array(señal[0].length));
}

/** El caso, por el worklet de hoy en Node. Con `medir`, además los ns de cada `process`. */
export async function enJs(modulo, caso, { medir = false } = {}) {
  const { fs, bloques, opciones, señales = [] } = caso;
  const Clase = (await clasesDe(path.resolve(RAIZ, modulo.fichero)))[modulo.nombre];
  const antes = { azar: Math.random, sr: globalThis.sampleRate, frame: Object.getOwnPropertyDescriptor(globalThis, 'currentFrame'), time: Object.getOwnPropertyDescriptor(globalThis, 'currentTime'), Base: globalThis.AudioWorkletProcessor };
  const Base = Object.getPrototypeOf(Clase), avisos = [], ns = medir ? new Float64Array(bloques) : null;
  let b = 0;
  const port = { onmessage: null, postMessage: (m) => avisos.push({ b, ...structuredClone(m) }) };
  const proto = Object.getOwnPropertyDescriptor(Base.prototype, 'port');
  Object.defineProperty(Base.prototype, 'port', { configurable: true, get: () => port, set() {} });   // la base la pone el mock que la cargó
  globalThis.sampleRate = fs;
  Object.defineProperty(globalThis, 'currentFrame', { configurable: true, get: () => b * BLOQUE });
  Object.defineProperty(globalThis, 'currentTime', { configurable: true, get: () => b * BLOQUE / fs });
  Math.random = azar(caso.semilla ?? 1);
  try {
    const p = new Clase({ numberOfInputs: modulo.entradas, numberOfOutputs: modulo.salidas.length, outputChannelCount: modulo.salidas, processorOptions: structuredClone(opciones ?? {}) });
    const params = Object.fromEntries((Clase.parameterDescriptors ?? []).map(d => [d.name, new Param(d)]));
    const entradas = Array.from({ length: modulo.entradas }, () => null), gestos = enOrden(caso);
    const total = modulo.salidas.reduce((x, y) => x + y, 0), sale = medir ? null : new Float32Array(total * BLOQUE * bloques);
    const { canales = 2, explicita = false } = modulo.mezcla ?? {};
    let va = 0, vive = true;
    for (; b < bloques; b++) {
      const trama = b * BLOQUE;
      for (; gestos[va]?.b === b; va++) {
        const g = gestos[va];
        if (g.valor) params[g.valor[0]].poner(g.valor[1]);
        for (const [n, donde] of [g.suelta, g.enchufa].filter(Boolean)) {
          const poner = g.suelta ? null : explicita && typeof donde === 'number' ? mezclar(señales[n], canales) : señales[n];
          if (typeof donde === 'number') entradas[donde] = poner; else params[donde].señal = poner;
        }
        if (g.mensaje) p.port.onmessage?.({ data: structuredClone(g.mensaje) });
      }
      const entran = entradas.map(s => (s ? s.map(c => Float32Array.from({ length: BLOQUE }, (_, i) => c[(trama + i) % c.length])) : []));
      const suyos = Object.fromEntries(Object.entries(params).map(([k, q]) => [k, q.bloque(trama)]));
      const salen = modulo.salidas.map(n => Array.from({ length: n }, () => new Float32Array(BLOQUE)));
      const t = medir ? process.hrtime.bigint() : 0n;
      if (vive) vive = p.process(entran, salen, suyos) !== false;
      if (medir) ns[b] = Number(process.hrtime.bigint() - t);
      else salen.flat().forEach((c, k) => sale.set(c, (b * total + k) * BLOQUE));
    }
    return { sale, avisos, ns };
  } finally {
    Math.random = antes.azar; globalThis.sampleRate = antes.sr;
    for (const [k, d] of [['currentFrame', antes.frame], ['currentTime', antes.time]]) if (d) Object.defineProperty(globalThis, k, d); else delete globalThis[k];
    if (proto) Object.defineProperty(Base.prototype, 'port', proto); else delete Base.prototype.port;
  }
}

// --- La comparación

/** Un aviso, para comparar, como llega por JSON: lo que no lleva, fuera; lo que no es un número, null; los octetos, en una lista */
const llano = (a) => JSON.parse(JSON.stringify(a, (_, v) => (ArrayBuffer.isView(v) ? [...v] : v)));

/** Pasa el caso por los dos. `distintas`, cuántas muestras; `dB`, la peor contra el pico; `donde`, la primera. */
export async function comparar(programa, modulo, caso, { otro = caso } = {}) {
  const js = await enJs(modulo, caso), c = enC(programa, modulo, otro), canales = modulo.salidas.reduce((x, y) => x + y, 0);
  assert.equal(c.sale.length, js.sale.length);
  let pico = 0, peor = 0, distintas = 0, primera = -1;
  for (let i = 0; i < js.sale.length; i++) {
    const x = js.sale[i], y = c.sale[i];
    pico = Math.max(pico, Math.abs(x) || 0);
    if (x === y || (x !== x && y !== y)) continue;
    distintas++; if (primera < 0) primera = i;
    peor = Math.max(peor, Number.isFinite(x - y) ? Math.abs(x - y) : Infinity);
  }
  const avisos = [js, c].map(r => r.avisos.map(llano)), n = Math.max(avisos[0].length, avisos[1].length);
  let avisoMal = null;
  for (let i = 0; i < n && !avisoMal; i++) try { assert.deepEqual(avisos[1][i], avisos[0][i]); } catch { avisoMal = { worklet: avisos[0][i], motor: avisos[1][i] }; }
  const bloque = Math.floor(primera / BLOQUE / canales);
  return {
    distintas, pico, avisos: js.avisos.length, avisoMal,
    dB: distintas ? 20 * Math.log10(peor / (pico || 1)) : -Infinity,
    donde: primera < 0 ? null : { bloque, canal: Math.floor(primera / BLOQUE) % canales, muestra: primera % BLOQUE, worklet: js.sale[primera], motor: c.sale[primera] }
  };
}

/** Falla si no da lo mismo. `dB`, hasta cuánto se perdona: solo con la causa demostrada y escrita. */
export async function exigir(programa, modulo, caso, dB = -Infinity) {
  const r = await comparar(programa, modulo, caso);
  assert.ok(r.dB <= dB && !r.avisoMal, `${caso.nombre ?? 'caso'} a ${caso.fs}: ${JSON.stringify({ ...r, dB: String(r.dB) })}`);
  return r;
}

/** Los parámetros de la ficha, los mismos que los del worklet, en su orden */
export async function exigirFicha(programa, modulo) {
  const Clase = (await clasesDe(path.resolve(RAIZ, modulo.fichero)))[modulo.nombre];
  const suyos = (Clase.parameterDescriptors ?? []).map(d => new Param(d)).map((p, i) => [Clase.parameterDescriptors[i].name, p.defecto, p.min, p.max, +p.porBloque]);
  const nuestros = spawnSync(programa, ['fichas'], { encoding: 'utf8' }).stdout.split('\n').map(l => l.split('\t')).filter(l => l[0] === modulo.nombre)
    .map(([, nombre, ...n]) => [nombre, ...n.map(x => f32(Number(x)))]);
  assert.deepEqual(nuestros, suyos);
}

/** Lo que cuesta un bloque, en ns: de cada bloque, lo menos de `veces` pasadas. En C++ entra también lo que cuesta el grafo. */
export async function gasto(programa, modulo, caso, veces = 7) {
  const cuenta = (pasadas) => {
    const n = Array.from(pasadas[0], (_, i) => Math.min(...pasadas.map(p => p[i]))).slice(caso.fs / BLOQUE | 0).sort((a, b) => a - b);   // el primer segundo, fuera: calienta
    return { mediana: n[n.length >> 1], peor: n.at(-1) };
  };
  const js = [], c = [], vacio = [];
  for (let i = 0; i < veces; i++) { js.push((await enJs(modulo, caso, { medir: true })).ns); c.push(enC(programa, modulo, caso, { medir: true }).ns); vacio.push(enC(programa, modulo, caso, { medir: 'vacio' }).ns); }
  return { worklet: cuenta(js), motor: cuenta(c), banco: cuenta(vacio) };   // `motor` lleva dentro `banco`: repetir las señales y calcular los parámetros, que al worklet no se le cuentan
}

// --- Señales y casos al azar

/** `largo` muestras de f(i, t). Se repiten hasta que acabe el caso. */
export const llena = (largo, fs, f) => Float32Array.from({ length: largo }, (_, i) => f(i, i / fs));
export const seno = (fs, hz, v = 1, centro = 0) => llena(Math.round(Math.max(1, Math.round(hz)) * fs / hz), fs, (_, t) => centro + v * Math.sin(2 * Math.PI * hz * t));
export const ruido = (fs, v = 1, semilla = 5, centro = 0) => { const a = azar(semilla); return llena(fs / 2 | 0, fs, () => centro + v * (2 * a() - 1)); };

/**
 * Todo mezclado al azar: parámetros a saltos y girando, señales que se enchufan y se sueltan donde caben, y los mensajes.
 * El módulo dice además:
 *   variantes: [opciones…]                       con cuáles se crea; `inicio`: { parámetro: valor }, puestos al crearlo
 *   gira: { parámetro: [min, max] }              por dónde se mueven (si falta, los topes de su ficha no sirven: hay que decirlo)
 *   admite: { parámetro o entrada: [min, max] }  dónde se enchufa señal, y entre qué valores
 *   mensajes: [(azar) => mensaje…]               los que se le mandan; `final`, uno que lo acaba (stop)
 */
export function alAzar(modulo, semilla, fs, segundos = 10) {
  const a = azar(semilla * 7919), entre = (x, y) => x + (y - x) * a(), uno = (l) => l[Math.floor(a() * l.length)];
  const bloques = Math.ceil(segundos * fs / BLOQUE), gestos = [], señales = [];
  const admite = Object.entries(modulo.admite ?? {}).map(([k, v]) => [/^\d+$/.test(k) ? Number(k) : k, v]), gira = Object.entries(modulo.gira ?? {}), puestas = new Map();
  for (const [, [min, max]] of admite) {
    const c = (min + max) / 2, v = (max - min) / 2;
    señales.push([seno(fs, entre(0.5, 30), v, c)], [seno(fs, 40 * 100 ** a(), v * a(), c)], [ruido(fs, v, semilla, c)], [llena(1024, fs, () => c + v * a())],
      [llena(1000 + 3000 * a() | 0, fs, (i) => (i % 700 < 350 ? min : max))], [new Float32Array(1)], [seno(fs, 100, v), ruido(fs, v, semilla)]
        .map((x, _, l) => x.slice(0, Math.min(...l.map(y => y.length)))));
  }
  const deUna = admite.length ? señales.length / admite.length : 0;
  for (const [p, v] of Object.entries(modulo.inicio ?? {})) gestos.push({ b: 0, valor: [p, v] });
  for (let b = 0; b < bloques; b += Math.floor(a() ** 3 * fs / 200)) {
    const dado = a();
    if (dado < 0.3 && gira.length) { const [p, r] = uno(gira); gestos.push({ b, valor: [p, a() < 0.2 ? uno(r) : entre(...r)] }); }
    else if (dado < 0.55 && gira.length) {   // un mando girando, con un valor cada pocos bloques
      const [p, r] = uno(gira), de = entre(...r), a_ = entre(...r), n = 2 + a() * 60 | 0, cada = 1 + a() * 8 | 0;
      for (let i = 0; i <= n; i++) gestos.push({ b: b + i * cada, valor: [p, de + (a_ - de) * i / n] });
    } else if (dado < 0.8 && admite.length) {
      const i = Math.floor(a() * admite.length), [donde] = admite[i], antes = puestas.get(donde);
      if (antes !== undefined) gestos.push({ b, suelta: [antes, donde] });
      if (antes === undefined || a() < 0.4) { const n = Math.floor((i + a()) * deUna); puestas.set(donde, n); gestos.push({ b, enchufa: [n, donde] }); } else puestas.delete(donde);
    } else if (modulo.mensajes?.length) gestos.push({ b, mensaje: uno(modulo.mensajes)(a) });
    if (a() < 0.7) b++;
  }
  if (modulo.final && a() < 0.2) gestos.push({ b: bloques * 0.9 | 0, mensaje: modulo.final });
  return { nombre: `al azar ${semilla}`, fs, bloques, opciones: uno(modulo.variantes ?? [{}]), semilla, señales, gestos };
}

/** De lo apuntado, un caso: lo que en un bloque no cambia es un valor, y lo que cambia, una señal */
function casoDe(modulo, { semilla, fs, opciones, bloques, mensajes }) {
  const igual = (v) => v.every(x => x === v[0]), señales = [], gestos = [], puesta = new Map();
  const hilo = (k, canales) => {   // la señal de esa toma, del largo del caso; se llena según va
    if (!puesta.has(k)) { puesta.set(k, { n: señales.length, unida: false }); señales.push(Array.from({ length: canales }, () => new Float32Array(BLOQUE * bloques.length))); }
    return puesta.get(k);
  };
  bloques.forEach(({ valores, entrada }, b) => {
    const poner = (donde, canales) => {
      const h = hilo(donde, canales?.length || 1);
      if (!canales) { if (h.unida) gestos.push({ b, suelta: [h.n, donde] }); h.unida = false; return; }
      canales.forEach((c, i) => señales[h.n][i].set(c, b * BLOQUE));
      if (!h.unida) gestos.push({ b, enchufa: [h.n, donde] });
      h.unida = true;
    };
    for (const [k, v] of Object.entries(valores)) {
      if (igual(v)) { if (puesta.get(k)?.unida) poner(k, null); gestos.push({ b, valor: [k, v[0]] }); }
      else { gestos.push({ b, valor: [k, 0] }); poner(k, [v]); }
    }
    for (let e = 0; e < modulo.entradas; e++) if (entrada[e]?.length) poner(e, entrada[e]); else if (puesta.get(e)?.unida) poner(e, null);
  });
  return { semilla, ignora: true, fs, opciones, bloques: bloques.length, señales, gestos: [...gestos, ...mensajes] };
}

/** Un test de hoy del worklet, pasado también al módulo (modulo.testsDeHoy.mjs): cuántos dan lo mismo, cuáles no, y los que no se pueden */
export function testsDeHoy(programa, modulo, fichero) {
  const carpeta = mkdtempSync(path.join(tmpdir(), 'synthi-hoy-')), APUNTADO = path.join(carpeta, 'apuntado');
  const { NODE_TEST_CONTEXT, NODE_OPTIONS, ...entorno } = process.env;
  try {
    const { status, stdout, stderr } = spawnSync(process.execPath, ['--import', fileURLToPath(new URL('./modulo.testsDeHoy.mjs', import.meta.url)), path.join(RAIZ, 'tests', fichero)],
      { encoding: 'utf8', cwd: RAIZ, maxBuffer: 1 << 28, env: { ...entorno, MODULO: JSON.stringify(modulo), APUNTADO } });
    assert.equal(status, 0, `${fichero}: ${stderr || stdout.slice(-2000)}`);
    const r = { iguales: 0, bloques: 0, sinPasar: {}, distintos: [] };
    for (const v of deserialize(readFileSync(APUNTADO))) {
      const porque = v.porque ?? (v.bloques.length ? null : 'sin pasar por process');
      if (porque) { r.sinPasar[porque] = (r.sinPasar[porque] ?? 0) + 1; continue; }
      const { sale } = enC(programa, { ...modulo, salidas: v.salidas }, casoDe(modulo, v)), n = v.salidas.reduce((x, y) => x + y, 0);
      let mal = null;
      v.bloques.forEach((b, i) => b.sale.forEach((c, k) => c.forEach((x, j) => {
        const y = sale[(i * n + k) * BLOQUE + j];
        if (x !== y && !(x !== x && y !== y)) mal ??= { bloque: i, canal: k, muestra: j, worklet: x, motor: y };
      })));
      if (mal) r.distintos.push({ cual: v.semilla, de: v.bloques.length, ...mal }); else { r.iguales++; r.bloques += v.bloques.length; }
    }
    return r;
  } finally { rmSync(carpeta, { recursive: true, force: true }); }
}
