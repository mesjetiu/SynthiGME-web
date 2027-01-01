// La ventana de mentira con el motor detrás, para ver que lo de la web entiende lo que le llega: contexto.js, y el programa vivo.prueba.cpp, que se repite
// entero en cada paso (da siempre lo mismo). De uno en uno, que hay un solo contexto por página.
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { CONTEXTO } from '../../motor/contexto.js';

/** Compila el motor. `cerrar` borra lo suyo y devuelve lo que había en globalThis */
export function ventana() {
  const que = process.env.ASAN ? 'vivo-asan' : 'vivo';
  const carpeta = mkdtempSync(path.join(tmpdir(), 'synthi-ventana-')), antes = { nodo: globalThis.AudioWorkletNode, registrar: globalThis.registerProcessor };
  globalThis.registerProcessor = undefined;
  const r = spawnSync('bash', [path.join(import.meta.dirname, '../../motor/compilar.sh'), que, carpeta], { encoding: 'utf8' });
  assert.equal(r.status, 0, r.stderr); assert.equal(r.stderr, '', 'sin quejas del compilador');
  return {
    /** Un contexto nuevo: `ctx`; `anda(segundos)` deja correr el sonido y reparte los avisos; `fuente(voltios, nodo)`, una continua; `lineas`, lo mandado. `entra`, lo que da la tarjeta: una lista por canal; `dicho()`, sus quejas; `suena()`, lo que ha salido, por canales */
    async abrir(fs, { canales = 2, entra = [] } = {}) {
      const trae = path.join(carpeta, 'entra'), n = entra.length;
      if (n) { const m = new Float32Array(n * entra[0].length); entra.forEach((c, k) => c.forEach((x, i) => { m[i * n + k] = x; })); writeFileSync(trae, m); }
      let b = 0; const lineas = [], c = CONTEXTO({ frecuencia: fs, canales, hora: () => b * 128 / fs, mandar: (l) => lineas.push(...l), modulos: (f) => import(new URL(`../../src/${f.replace('./', '')}?v${Math.random()}`, import.meta.url)) });
      globalThis.AudioWorkletNode = c.clases.AudioWorkletNode; const ctx = new c.clases.AudioContext(); await ctx.resume();
      let queja = '';
      return {
        ctx, lineas, dicho: () => queja,
        anda(segundos) {
          c.vaciar(); lineas.push(`! ${b = Math.round(b + segundos * fs / 128)}`);
          const r = spawnSync(path.join(carpeta, que), [String(fs), String(b), path.join(carpeta, 'sale'), String(canales), ...(n ? [trae, String(n)] : [])], { input: `${lineas.join('\n')}\n`, encoding: 'utf8', maxBuffer: 1 << 28 }); assert.equal(r.status, 0, r.stderr); queja = r.stderr;
          const dichos = r.stdout.split('.\n').at(-2).split('\n').filter(Boolean).map(l => JSON.parse(l));
          for (const { id, ...d } of dichos) c.aviso(id, d);
          return dichos;
        },
        suena() { const m = readFileSync(path.join(carpeta, 'sale')), x = new Float32Array(m.buffer, m.byteOffset, m.length / 4), l = x.length / canales; return Array.from({ length: canales }, (_, k) => x.subarray(k * l, (k + 1) * l)); },
        continua(nodo, v) { const k = ctx.createConstantSource(); k.offset.value = v; k.connect(nodo); k.start(); return k; }
      };
    },
    cerrar() { globalThis.AudioWorkletNode = antes.nodo; globalThis.registerProcessor = antes.registrar; rmSync(carpeta, { recursive: true, force: true }); }
  };
}
