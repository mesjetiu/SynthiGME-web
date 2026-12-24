// Un canal de salida resuelto en el papel (D100-08 C1 y W1, D100-20 C1, D100-13 C1) y comparado con
// lo que hace de verdad el worklet:
//   node design/salidas/circuito.mjs
import { outputChannelConfig } from '../../src/assets/js/configs/index.js';
import { nuevoCanal, FS } from './banco.mjs';

const dB = (x) => 20 * Math.log10(x);
const n = (x, d = 1, a = 7) => x.toFixed(d).padStart(a);
const c = outputChannelConfig.circuito;

// ── Números complejos, los justos ────────────────────────────────────────────────────────────────
const C = (re, im = 0) => ({ re, im });
const mas = (...xs) => xs.reduce((a, b) => C(a.re + b.re, a.im + b.im));
const por = (a, b) => C(a.re * b.re - a.im * b.im, a.re * b.im + a.im * b.re);
const neg = (a) => C(-a.re, -a.im);
const inv = (a) => { const m = a.re ** 2 + a.im ** 2; return C(a.re / m, -a.im / m); };
const mod = (a) => Math.hypot(a.re, a.im);
/** Gauss con pivote: resuelve A·x = b */
function resolver(A, b) {
  const M = A.map((f, i) => [...f, b[i]]);
  for (let k = 0; k < b.length; k++) {
    let p = k;
    for (let i = k + 1; i < b.length; i++) if (mod(M[i][k]) > mod(M[p][k])) p = i;
    [M[k], M[p]] = [M[p], M[k]];
    const d = inv(M[k][k]);
    M[k] = M[k].map((x) => por(x, d));
    M.forEach((f, i) => { if (i !== k) { const q = f[k]; M[i] = f.map((x, j) => mas(x, neg(por(q, M[k][j])))); } });
  }
  return M.map((f) => f.at(-1));
}

// ── El filtro, con C10 y el ×2 de IC6: de IC5 a IC6 ──────────────────────────────────────────────
/** @param {number} dial - de −5 a +5 */
export function filtro(f, dial) {
  const s = C(0, 2 * Math.PI * f);
  const G = C(1 / 2700);
  const yC = por(s, C(47e-9));
  const y10 = por(s, C(10e-6));
  const giro = (dial + 5) / 10;
  const gx = C(1 / Math.max(0.01, 1e4 * giro));        // el cursor, a masa: el trozo de cada lado
  const gy = C(1 / Math.max(0.01, 1e4 * (1 - giro)));
  const o = C(0);
  //            N                X                    Y                    S
  const A = [
    [mas(y10, G, G), neg(G), neg(G), o],
    [neg(G), mas(G, gx, yC), o, neg(yC)],
    [neg(G), o, mas(G, G, gy, yC), neg(G)],
    [o, neg(yC), neg(G), mas(yC, G)]
  ];
  return 2 * mod(resolver(A, [y10, o, o, o])[3]);
}

// ── El ajuste del manual: 8 V p-p en la matriz, fader a tope, +16 dBm en 600 Ω ───────────────────
export function ajuste(f) {
  const enCarga = 0.7746 * 10 ** (16 / 20) * Math.SQRT2;       // V de pico
  const r = 1 / (1 / 600 + 1 / 20000);                         // con R25 y R26
  const ic6 = enCarga * (r + 200) / r / 2;                     // la salida es equilibrada: cada hilo, la mitad
  return { ic6, ganancia: ic6 / filtro(f, 0) / 4 };
}

// ── El panorama ──────────────────────────────────────────────────────────────────────────────────
export function panorama(pan) {
  const lado = (giro) => {
    const r = 1e4 * giro;
    const p = r * 1e4 / (r + 1e4);                             // el mando, en paralelo con la de 10K que va al sumador
    return 33e3 * p / (1e4 + p) / 1e4;
  };
  return { izq: lado((1 - pan) / 2), der: lado((1 + pan) / 2) };
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const frecuencias = [20, 50, 100, 200, 400, 700, 1000, 2500, 5000, 10000, 20000];
  const seno = (f, v = 0.05) => (t) => v * Math.sin(2 * Math.PI * f * t);

  console.log('EL FILTRO, de IC5 a IC6 (dB). Debajo, lo que se aparta el worklet');
  console.log('dial ', ...frecuencias.map((f) => String(f).padStart(7)));
  for (const dial of [-5, -2.5, 0, 2.5, 5]) {
    const papel = frecuencias.map((f) => dB(filtro(f, dial)));
    const medido = frecuencias.map((f) => {
      const canal = nuevoCanal({ fader: 0, filtro: dial / 5 });
      const { vuelta, salida } = canal.tocar(1.2, seno(f), { desde: 0.7 });
      return dB(canal.nivel(salida, f) * c.topes.ic6 / (canal.nivel(vuelta, f) * 4));
    });
    console.log(n(dial, 1, 5), ...papel.map((x) => n(x)));
    console.log('     ', ...medido.map((x, i) => n(x - papel[i], 2)));
  }

  console.log('\nEL AJUSTE: la ganancia de la columna a IC5, con el fader a tope');
  for (const f of [50, 1000]) console.log(`  a ${f} Hz: ${ajuste(f).ganancia.toFixed(3)}  (IC6, ${ajuste(f).ic6.toFixed(2)} V de pico)`);
  console.log(`  aquí: ${c.vca.ganancia}. Un oscilador de 8 V p-p sale a`,
    [50, 1000].map((f) => `${dB(4 * c.vca.ganancia * filtro(f, 0) / c.topes.ic6).toFixed(1)} dBFS a ${f} Hz`).join(' y '));
  console.log(`  con un pin de 68K: ×${(c.vca.ganancia / 0.68).toFixed(2)}; una salida enchufada en sí misma se clava si pasa de 1`);

  console.log('\nEL FADER (dB respecto a tope): el papel, 9 dB/V, y el worklet');
  const tope = nuevoCanal({ fader: 0 }).tocar(0.3, seno(1000)).vuelta;
  for (const dial of [10, 9, 8, 7, 5]) {
    const v = -12 + 1.2 * dial;
    const canal = nuevoCanal({ fader: v });
    const { vuelta } = canal.tocar(0.3, seno(1000));
    console.log(`  ${String(dial).padStart(2)}: ${n(9 * v)}  ${n(dB(canal.nivel(vuelta, 1000) / canal.nivel(tope, 1000)))}`);
  }

  console.log('\nEL PANORAMA (izquierda, derecha): el papel y el worklet');
  for (const pan of [-1, -0.5, 0, 0.5, 1]) {
    const p = panorama(pan);
    const canal = nuevoCanal({ fader: 0, pan });
    const r = canal.tocar(0.5, seno(1000), { desde: 0.3 });
    const s = canal.nivel(r.salida, 1000);
    console.log(`  ${n(pan * 5, 1, 5)}: ${n(p.izq, 3)} ${n(p.der, 3)}   ${n(canal.nivel(r.izq, 1000) / s, 3)} ${n(canal.nivel(r.der, 1000) / s, 3)}`);
  }

  console.log('\nEL MEDIDOR EN SIG (de 0 a 1): seno de 1 kHz de p-p en la vuelta a la matriz, y a 100 y 30 Hz');
  console.log('  Belgrado, "approximately": 1 V p-p → 0,25; 2,1 → 0,85; 3 → 1');
  for (const vpp of [0.5, 1, 2.1, 2.7, 3]) {
    const lee = [1000, 100, 30].map((f) => {
      const canal = nuevoCanal({ fader: 0, medir: true });
      canal.tocar(1, seno(f, vpp / 2 / 4 / c.vca.ganancia));
      return canal.medidas.at(-1).signal * 4 / outputChannelConfig.voltmeter.signalFullScale;
    });
    console.log(`  ${n(vpp, 1, 4)} V p-p: ${lee.map((x) => n(x, 2, 6)).join('')}`);
  }
  console.log(`\n(a ${FS} Hz)`);
}
