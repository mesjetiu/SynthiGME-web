#!/usr/bin/env node
// Lo que dicen los tutoriales de las ondas, medido en el Synthi de verdad antes de escribirlo: niveles, armónicos y batidos a la
// salida del canal 1, y lo que marca el frecuencímetro. No comprueba nada: enseña números.
// Uso: node design/tutoriales/medir_ondas.mjs [trozo del nombre]
import { abrir } from './servir.mjs';
import { ponerOido } from './oido.mjs';

const { page, errores, cerrar } = await abrir({ ancho: 1440, alto: 810 });
const solo = process.argv[2];

await ponerOido(page);
await page.evaluate(() => {
  window.FABRICA = JSON.stringify(S.app._serializeCurrentState());
  S.hzDe = (dial) => 250 * 2 ** ((dial - 6) * 1.6);
  S.mide = async (fs, ms = 600) => { await S.espera(300); const { x } = await S.graba(() => S.espera(ms)); return [S.en(x, fs).map(Math.round).join(' '), 'rms', S.db(S.rms(x))]; };
  S.serie = (f, n) => Array.from({ length: n }, (_, i) => f * (i + 1));
});

async function mide(nombre, fn) {
  if (solo && !nombre.includes(solo)) return;
  await page.evaluate(async () => {
    await S.app._applyPatch(JSON.parse(FABRICA));
    S.m('salida/1/level', 6); S.m('salida/1/power', true);
    await S.espera(400);
  });
  console.log(`\n— ${nombre}`);
  const r = await page.evaluate(fn);
  for (const [k, v] of Object.entries(r)) console.log(`   ${k}: ${typeof v === 'string' ? v : JSON.stringify(v)}`);
}

await mide('volumen', async () => {
  const r = {};
  S.pin('audio', 'osc/1/sineSaw', 'salida/1');
  for (const n of [1, 0.9, 0.8, 0.753, 0.7, 0.6, 0.5, 0.43, 0.3, 0.2, 0.1]) { S.m('osc/1/sineLevel', n); r[`seno a ${n}`] = await S.mide([250]); }
  return r;
});

await mide('hasta dónde', async () => {
  const r = {};
  S.pin('audio', 'osc/1/sineSaw', 'salida/1'); S.pin('audio', 'osc/1/sineSaw', 'frecuencimetro');
  for (const onda of ['sineLevel', 'sawtoothLevel']) {
    S.m('osc/1/sineLevel', 0); S.m('osc/1/sawtoothLevel', 0); S.m(`osc/1/${onda}`, 0.9);
    for (const d of [3, 3.3, 3.7, 4.5]) {
      const f = S.hzDe(d); S.m('osc/1/frequency', d); await S.espera(600);
      r[`${onda} a ${d}, ${f.toFixed(1)} Hz: armónicos 1, 2, 5, 10, 20, 50, 100`] = await S.mide([1, 2, 5, 10, 20, 50, 100].map(n => n * f), 1500);
    }
  }
  // Al frecuencímetro le hace falta el seno a tope: por arriba recorta
  S.m('osc/1/sawtoothLevel', 0); S.m('osc/1/sineLevel', 1); S.m('salida/1/level', 5); S.m('frecuencimetro/range', 2);
  for (const d of [3.4, 6, 6.625, 8.5, 9, 9.3, 9.5, 9.7, 9.9, 10]) {
    S.m('osc/1/frequency', d); await S.espera(2800);
    r[`seno a ${d}, ${Math.round(S.hzDe(d))} Hz`] = [await S.mide([S.hzDe(d)]), 'frecuencímetro', document.querySelector('.freq-meter-display').getAttribute('aria-label')];
  }
  return r;
});

await mide('armónicos sumados', async () => {
  const r = {};
  for (const n of [1, 2, 3, 4]) S.pin('audio', `osc/${n}/sineSaw`, 'salida/1');
  S.m('osc/1/sineLevel', 0.9);
  const f = 250;
  for (const [n, d] of [[2, 6.625], [3, 6.991], [4, 7.25]]) S.m(`osc/${n}/frequency`, d);
  r.seno = await S.mide(S.serie(f, 8));
  S.m('osc/2/sineLevel', 0.75); r['y el segundo'] = await S.mide(S.serie(f, 8));
  S.m('osc/3/sineLevel', 0.67); S.m('osc/4/sineLevel', 0.61); r['y el tercero y el cuarto'] = await S.mide(S.serie(f, 8));
  S.m('osc/3/frequency', 7.1); await S.espera(400); r[`el tercero, fuera de sitio (${S.hzDe(7.1).toFixed(0)} Hz)`] = await S.mide([250, 500, S.hzDe(7.1), 750, 1000]);
  for (const n of [1, 2, 3, 4]) S.m(`osc/${n}/sineLevel`, 0);
  S.m('osc/1/sawtoothLevel', 0.9); r.sierra = await S.mide(S.serie(f, 12));
  return r;
});

await mide('torcer', async () => {
  const r = {};
  for (const fila of ['sineSaw', 'triPulse']) S.pin('audio', `osc/1/${fila}`, 'salida/1');
  S.m('osc/1/sineLevel', 0.9);
  for (const s of [0.5, 0.55, 0.6, 0.65, 0.7, 0.75, 0.8, 1, 0.4, 0.35, 0.3, 0.25]) { S.m('osc/1/sineSymmetry', s); r[`seno, simetría ${s}`] = await S.mide(S.serie(250, 8)); }
  S.m('osc/1/sineLevel', 0); S.m('osc/1/pulseLevel', 0.9);
  for (const w of [0.55, 0.5, 0.45, 0.4, 0.35, 0.32, 0.3, 0.28, 0.27, 0.26, 0.25, 0.24, 0.7, 0.8, 0.85]) { S.m('osc/1/pulseWidth', w); r[`pulso, ancho ${w}`] = await S.mide(S.serie(250, 12)); }
  return r;
});

await mide('dos osciladores', async () => {
  const r = {};
  for (const n of [1, 2]) for (const fila of ['sineSaw', 'triPulse']) S.pin('audio', `osc/${n}/${fila}`, 'salida/1');
  // Lo que ondula el volumen: cuántas veces por segundo pasa de su media, y de cuánto a cuánto (dB)
  const late = async (ms = 3000) => {
    await S.espera(500);
    const { x } = await S.graba(() => S.espera(ms));
    const n = S.niveles(x, 0.02), v = Array.from(n, d => 10 ** (d / 20)), m = v.reduce((a, b) => a + b, 0) / v.length;
    let sube = 0, abajo = v[0] < m;
    for (const y of v) { if (y < m * 0.95) abajo = true; else if (y > m * 1.05 && abajo) { sube++; abajo = false; } }
    return { porSegundo: +(sube / (ms / 1000)).toFixed(1), db: [Math.min(...n), Math.max(...n)] };
  };
  const pon = (onda, v) => { for (const n of [1, 2]) S.m(`osc/${n}/${onda}`, v); };
  pon('triangleLevel', 0.76);
  for (const d of [6.03, 6.02, 6.01, 6.005, 6.002, 6]) { S.m('osc/2/frequency', d); r[`triángulos, el 2 a ${d}`] = await late(); }
  pon('triangleLevel', 0); pon('sawtoothLevel', 0.76);
  for (const [que, d0] of [['unísono', 6], ['octava', 6.625], ['quinta', 6.3656], ['cuarta', 6.2594]]) for (const mas of [0.03, 0.01, 0.005, 0]) {
    S.m('osc/2/frequency', +(d0 + mas).toFixed(3)); r[`sierras, ${que}, a ${(d0 + mas).toFixed(3)}`] = await late();
  }
  return r;
});

await mide('ruido', async () => {
  const r = {};
  S.pin('audio', 'ruido/1', 'salida/1');
  const bandas = [63, 125, 250, 500, 1000, 2000, 4000, 8000, 16000];
  // La potencia de cada octava, a trozos cortos: el ruido no tiene rayas
  const octavas = async () => {
    await S.espera(1500);
    const { x } = await S.graba(() => S.espera(3000));
    const N = 1024, p = new Float64Array(bandas.length);
    for (let i = 0; i + N < x.length; i += N * 4) {
      const y = x.subarray(i, i + N);
      for (const [k, f] of bandas.entries()) for (const g of [0.75, 0.9, 1, 1.15, 1.35]) p[k] += (10 ** (S.en(y, [f * g])[0] / 20)) ** 2 * f;
    }
    return [Array.from(p, v => Math.round(10 * Math.log10(v / p[4]))).join(' '), 'rms', S.db(S.rms(x))];
  };
  r['octavas, sobre la de 1000'] = bandas;
  for (const n of [5, 7, 9]) { S.m('ruido/1/level', n); r[`level ${n}`] = await S.mide([]); }
  S.m('ruido/1/level', 7);
  for (const c of [5, 0, 0.2, 0.5, 1, 3, 7, 9, 9.5, 9.8, 10]) { S.m('ruido/1/colour', c); r[`colour ${c}`] = await octavas(); }
  return r;
});

const suyos = errores.filter(e => !/404|ServiceWorker/i.test(e));
if (suyos.length) console.log('ERRORES', suyos.slice(0, 5));
await cerrar();
