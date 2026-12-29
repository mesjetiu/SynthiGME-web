// ¿Suena la voz del programa (voz.h) igual que la web? Los worklets de verdad, encadenados fuera del navegador, frente a lo que vuelca igual.cpp, módulo a módulo.
//   nativo/compilar.sh igual <carpeta> && node nativo/igual.mjs <carpeta>/igual
import { readFileSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import { FS, cargar } from '../design/motor-wasm/banco.js';
import { PATCH, control, limites, nivelFiltro, opcionesEnvolvente, opcionesFiltro } from './fabrica.mjs';
import { SUAVIZADO_MANDO_S } from '../src/assets/js/configs/suavizado.js';
import tec from '../src/assets/js/configs/modules/keyboard.config.js';
export { FS };
const N = 128, GATED = 2;
const lee = (f) => readFileSync(new URL(f, import.meta.url));
/** Lo que se compara, en el orden de la cadena: el primero que se separe es el que hay que arreglar. */
export const MODULOS = ['altura', 'puerta', 'oscilador, seno y sierra', 'oscilador, triángulo y pulso', 'corte', 'resonancia', 'filtro', 'etapa', 'envolvente', 'salida'];
const ONDAS = ['sawLevel', 'sineLevel', 'triLevel', 'pulseLevel'];

/** Un AudioParam movido con setTargetAtTime, por la fórmula de la norma: en su momento aún vale lo de antes. */
const parametro = (v) => {
  let de = v, a = v, desde = 0;
  const vale = (m) => a + (de - a) * Math.exp(-(m - desde) / (SUAVIZADO_MANDO_S * FS));
  return { vale, ve: (x, m) => { de = vale(m); a = x; desde = m; } };
};

/** Órdenes: [muestra, 'baja' | 'sube' | 'corte' | 'resonancia' | 'onda' | 'ataque' | 'caida', valor]. */
export function web(ordenes, muestras) {
  const dados = new WebAssembly.Instance(new WebAssembly.Module(lee('../design/motor-wasm/motor.wasm')), {}).exports;
  dados.sembrar(0.3, 0.6);
  const w = Object.assign({}, ...['keyboard', 'synthOscillator', 'synthiFilter', 'envelopeShaper'].map((f) => cargar(lee(`../src/assets/js/worklets/${f}.worklet.js`))));
  const teclado = new w.keyboard({ processorOptions: tec.audio });
  const osc = new w['synth-oscillator']({ processorOptions: { mode: 'multi', frequency: PATCH.hz } });
  const filtro = new w['synthi-filter']({ processorOptions: opcionesFiltro });
  const env = new w['envelope-shaper']({ processorOptions: opcionesEnvolvente });
  const di = (nodo, data) => nodo.port.onmessage({ data });
  di(env, { type: 'setMode', value: GATED });
  for (const [type, value] of Object.entries({ setDelay: 0, setAttack: PATCH.ataque, setDecay: PATCH.decay, setSustain: PATCH.sustain, setRelease: PATCH.caida, setSignalLevel: PATCH.nivel })) di(env, { type, value });
  const corte = parametro(control(PATCH.corte)), resonancia = parametro(PATCH.resonancia);
  let onda = 0, k = 0;
  const f32 = () => new Float32Array(N), uno = (x) => new Float32Array([x]);
  const altura = f32(), pulsacion = f32(), puerta = f32(), a = f32(), b = f32(), filtrado = f32(), curva = f32(), sale = f32();
  const fuera = new Float64Array(muestras * MODULOS.length);
  const deVerdad = Math.random;
  Math.random = () => dados.azar();
  try {
    for (let m = 0; m < muestras; m += N) {
      for (; k < ordenes.length && ordenes[k][0] <= m; k++) {
        const [, que, x] = ordenes[k];
        if (que === 'baja') di(teclado, { type: 'noteOn', note: x, velocity: 100 });
        else if (que === 'sube') di(teclado, { type: 'noteOff', note: x });
        else if (que === 'corte') corte.ve(control(x), m);
        else if (que === 'resonancia') resonancia.ve(x, m);
        else if (que === 'onda') onda = x;
        else if (que === 'ataque') di(env, { type: 'setAttack', value: x });
        else if (que === 'caida') di(env, { type: 'setRelease', value: x });
        else throw new Error(`no entiendo «${que}»`);
      }
      teclado.process([], [[altura, pulsacion, puerta]]);
      const niveles = Object.fromEntries(ONDAS.map((n, i) => [n, uno(i === onda ? 1 : 0)]));
      osc.process([[]], [[a], [b]], { frequency: uno(PATCH.hz), minFrequency: uno(limites.min), maxFrequency: uno(limites.max), detune: altura.map((x) => x * 4800),
        pulseWidth: uno(0.5), symmetry: uno(0.5), gain: uno(1), sinMano: uno(0), ...niveles });
      const c = Float32Array.from({ length: N }, (_, i) => corte.vale(m + i)), r = uno(resonancia.vale(m));
      filtro.process([[a.map((x, i) => x + b[i])]], [[filtrado]], { cutoffControl: c, response: r, level: uno(nivelFiltro) });
      env.process([[filtrado], [], [puerta]], [[curva], [sale]]);
      const etapa = env.nudo + 2 * env.subiendo + 4 * env.enDelay;
      for (let i = 0; i < N; i++) fuera.set([altura[i], puerta[i], a[i], b[i], c[i], r[0], filtrado[i], etapa, env.curva[i], sale[i]], (m + i) * MODULOS.length);
    }
  } finally { Math.random = deVerdad; }
  return fuera;
}
export function programa(ejecutable, ordenes, muestras, trozo = N) {
  const r = execFileSync(ejecutable, [String(muestras), String(trozo)], { input: ordenes.map((o) => o.join(' ')).join('\n'), maxBuffer: 1 << 29 });
  return new Float64Array(r.buffer.slice(r.byteOffset, r.byteOffset + r.length));
}
/** De cada módulo, la mayor diferencia en dB respecto al pico de la web, y la primera muestra que pasa de −120. */
export function comparar(deWeb, deC) {
  const M = MODULOS.length;
  if (deWeb.length !== deC.length) throw new Error(`${deC.length / M} muestras, y la web ${deWeb.length / M}`);
  return MODULOS.map((nombre, j) => {
    let pico = 0, peor = 0, desde = -1;
    for (let i = j; i < deWeb.length; i += M) pico = Math.max(pico, Math.abs(deWeb[i]));
    for (let i = j; i < deWeb.length; i += M) {
      const d = Math.abs(deWeb[i] - deC[i]);
      if (!(d <= peor)) peor = d;
      if (desde < 0 && !(d <= pico * 1e-6)) desde = (i - j) / M;
    }
    return { nombre, pico, dB: peor === 0 ? -Infinity : 20 * Math.log10(peor / pico), desde };
  });
}
const en = (s) => Math.round(s * FS / N) * N;
/** Los casos, con sus segundos. */
export const CASOS = {
  'una corta': [1, [[en(0.1), 'baja', 60], [en(0.18), 'sube', 60]]],
  'una larga, con su caída': [4, [[en(0.1), 'baja', 48], [en(2), 'sube', 48]]],
  'dos ligadas': [2.5, [[en(0.1), 'baja', 55], [en(0.6), 'baja', 62], [en(0.7), 'sube', 55], [en(1.2), 'sube', 62]]],
  'repetida, sin soltar del todo la anterior': [1.5, [[en(0.1), 'baja', 64], [en(0.4), 'sube', 64], [en(0.4), 'baja', 64], [en(0.4) + N, 'sube', 64], [en(0.7), 'baja', 67], [en(0.9), 'sube', 67]]],
  'el corte, con la nota sonando': [3, [[en(0.1), 'baja', 43], [en(0.5), 'corte', 9], [en(1), 'corte', 3], [en(1.02), 'corte', 5], [en(1.5), 'resonancia', 6.5], [en(2), 'sube', 43]]],
  'las cuatro ondas': [3, [[en(0.1), 'baja', 57], [en(0.5), 'onda', 1], [en(1), 'onda', 2], [en(1.5), 'onda', 3], [en(1.53), 'onda', 0], [en(2.5), 'sube', 57]]],
  'ataque y caída, movidos': [4, [[en(0.1), 'ataque', 5], [en(0.2), 'baja', 50], [en(0.6), 'ataque', 0], [en(1.2), 'caida', 6], [en(1.3), 'sube', 50], [en(1.7), 'caida', 2], [en(2.2), 'baja', 52], [en(2.5), 'sube', 52]]],
};
export const TROZOS = [64, 100, 480];
/** Para pedir la salida en trozos: las órdenes, donde todos los trozos empiezan a la vez (cada 9600 muestras). */
export const EN_COMUN = [2, [[9600, 'baja', 48], [19200, 'corte', 9], [28800, 'baja', 55], [38400, 'sube', 48], [48000, 'corte', 4], [57600, 'sube', 55]]];
export const largo = (s) => Math.ceil(s * FS / N) * N;

if (process.argv[1]?.endsWith('igual.mjs')) {
  const bin = process.argv[2];
  let mal = 0;
  for (const [nombre, [s, ordenes]] of Object.entries(CASOS)) {
    console.log(nombre);
    for (const x of comparar(web(ordenes, largo(s)), programa(bin, ordenes, largo(s)))) {
      mal += x.desde >= 0;
      console.log(`  ${x.nombre.padEnd(30)}pico ${x.pico.toFixed(3).padStart(7)}  ${x.dB === -Infinity ? 'idéntico' : x.dB.toFixed(0) + ' dB'}${x.desde >= 0 ? `  ← desde la muestra ${x.desde}` : ''}`);
    }
  }
  const n = largo(EN_COMUN[0]), entero = programa(bin, EN_COMUN[1], n).filter((_, i) => i % MODULOS.length === MODULOS.length - 1);
  for (const t of TROZOS) {
    const y = programa(bin, EN_COMUN[1], n, t), donde = entero.findIndex((v, i) => v !== y[i]);
    mal += donde >= 0;
    console.log(`en trozos de ${t}: ${donde < 0 ? 'idéntica' : `distinta desde la muestra ${donde}`}`);
  }
  process.exitCode = mal ? 1 : 0;
}
