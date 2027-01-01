// La ventana de mentira con el motor detrás, para ver que lo de la web entiende lo que le llega: contexto.js, y el programa vivo.prueba.cpp, que se repite
// entero en cada paso (da siempre lo mismo). De uno en uno, que hay un solo contexto por página.
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { mkdtempSync, rmSync } from 'node:fs';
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
    /** Un contexto nuevo: `ctx`; `anda(segundos)` deja correr el sonido y reparte los avisos; `fuente(voltios, nodo)`, una continua; `lineas`, lo mandado */
    async abrir(fs) {
      let b = 0; const lineas = [], c = CONTEXTO({ frecuencia: fs, hora: () => b * 128 / fs, mandar: (l) => lineas.push(...l), modulos: (f) => import(new URL(`../../src/${f.replace('./', '')}?v${Math.random()}`, import.meta.url)) });
      globalThis.AudioWorkletNode = c.clases.AudioWorkletNode; const ctx = new c.clases.AudioContext(); await ctx.resume();
      return {
        ctx, lineas,
        anda(segundos) {
          c.vaciar(); lineas.push(`! ${b = Math.round(b + segundos * fs / 128)}`);
          const r = spawnSync(path.join(carpeta, que), [String(fs), String(b), path.join(carpeta, 'sale')], { input: `${lineas.join('\n')}\n`, encoding: 'utf8', maxBuffer: 1 << 28 }); assert.equal(r.status, 0, r.stderr);
          const dichos = r.stdout.split('.\n').at(-2).split('\n').filter(Boolean).map(l => JSON.parse(l));
          for (const { id, ...d } of dichos) c.aviso(id, d);
          return dichos;
        },
        continua(nodo, v) { const k = ctx.createConstantSource(); k.offset.value = v; k.connect(nodo); k.start(); return k; }
      };
    },
    cerrar() { globalThis.AudioWorkletNode = antes.nodo; globalThis.registerProcessor = antes.registrar; rmSync(carpeta, { recursive: true, force: true }); }
  };
}
