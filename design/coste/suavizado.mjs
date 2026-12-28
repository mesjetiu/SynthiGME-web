#!/usr/bin/env node
// Cómo suavizar los mandos al girarlos a mano: lo de hoy contra varias maneras, en Node y sin navegador (F1i3a).
//   node design/coste/suavizado.mjs [llegar|altura|nivel|coste]
import { OCTAVAS_POR_UNIDAD_DE_DIAL } from '../../src/assets/js/utils/osciladorD100.js';
import { FS, BLOQUE, pedido, FORMAS as F, gira } from './suavizado.js';
const cual = process.argv[2], ms = (n) => +(1000 * n / FS).toFixed(0), log2 = Math.log2;
const nuevas = {}; for (const T of [30, 50, 80]) for (const f of ['uno', 'dos', 'recta', 'dosPorBloque']) nuevas[`${f} ${T}`] = F[f](T / 1000);
for (const v of [1, 1.1, 1.25]) nuevas[`recta 50 a 120, x${v}`] = F.rectaQueEspera(0.05, 0.12, v);
const pide = (n) => !cual || cual === n;
/** La altura, siempre en octavas. Las de hoy suavizan en hercios (base, 1 = 100 Hz). */
const enHz = (f) => (x) => f(x.map(o => 100 * 2 ** o)).map(h => log2(h / 100));
const altura = { 'hoy (Hz)': enHz(F.hoy(0.2 / 3, true)), 'hoy, sin el polo (Hz)': enHz(F.hoy(0.2 / 3)), 'uno 50 (Hz)': enHz(F.uno(0.05)), ...nuevas,
  'filtros, antes (30)': F.hoy(0.03), 'filtros, 15 fijo': F.hoy(0.015), 'filtros, 15 que espera': F.poloQueEspera() };
const nivel = { 'hoy, osciladores': F.hoy(0.01, true), 'hoy, salidas': F.hoy(0.06), 'hoy, filtro y pan': F.hoy(0.2), 'hoy, filtros': F.hoy(0.03), 'uno 69 (constante de 15)': F.hoy(0.015), 'envolventes, 5': F.hoy(0.005), 'de golpe, un bloque': (x) => F.recta(BLOQUE / FS)(x), ...nuevas };

if (pide('llegar')) {   // un salto: hasta quedarse a menos de `cerca`
  const llega = (f, de, a, cerca) => { const y = f(pedido([[0, de], [0.1, a]], 2.5)); let n = y.length; while (n && Math.abs(y[n - 1] - a) < cerca) n--; return ms(n - Math.ceil(0.1 * FS / BLOQUE) * BLOQUE); };
  console.log('\nLlegar, en ms: al 99 %, y a 5 cents de la nota tras saltar cuatro octavas');
  console.table(Object.fromEntries(Object.entries(altura).map(([k, f]) => [k, { 'subiendo, 99 %': llega(f, 0, 1, 0.01), 'bajando, 99 %': llega(f, 1, 0, 0.01), '4 octavas arriba, 5 cents': llega(f, 0, 4, 5 / 1200), '4 octavas abajo, 5 cents': llega(f, 4, 0, 5 / 1200) }])));
}
/** Lo que queda de los escalones: en la parte central del giro, lo que se aparta de una recta, de pico a pico. */
function resto(y, de, a) {
  const n = a - de, x = (i) => i - (n - 1) / 2; let sy = 0, sxy = 0, sxx = 0;
  for (let i = 0; i < n; i++) { sy += y[de + i]; sxy += x(i) * y[de + i]; sxx += x(i) ** 2; }
  let lo = Infinity, hi = -Infinity;
  for (let i = 0; i < n; i++) { const r = y[de + i] - sy / n - sxy / sxx * x(i); lo = Math.min(lo, r); hi = Math.max(hi, r); }
  return hi - lo;
}
/** El chasquido: el pico de lo que hay por encima de 2 kHz (cuatro polos), en dB, con un seno de 200 Hz a tope. */
function chasquido(onda) {
  const w = 2 * Math.PI * 2000 / FS, c = Math.cos(w); let y = onda, pico = 0;
  for (const Q of [0.5412, 1.3066]) {
    const al = Math.sin(w) / (2 * Q), a0 = 1 + al, b = (1 + c) / 2 / a0, a1 = -2 * c / a0, a2 = (1 - al) / a0, z = new Float64Array(y.length);
    for (let n = 2; n < y.length; n++) z[n] = b * (y[n] - 2 * y[n - 1] + y[n - 2]) - a1 * z[n - 1] - a2 * z[n - 2];
    y = z;
  }
  for (let n = 2400; n < y.length; n++) pico = Math.max(pico, Math.abs(y[n]));
  return +(20 * Math.log10(pico)).toFixed(0);
}
// El dial entero, 16 octavas: el mando pide más de lo que da el chip, que tiene suelo y techo
const OCT = 10 * OCTAVAS_POR_UNIDAD_DE_DIAL, MIDI = (dura) => ({ de: 0, a: OCT, pasos: 127, cada: dura / 127, dura });
const RATON = [1 / 60], DEDO = [1 / 60, 1 / 60, 2 / 60, 1 / 60, 3 / 60];
if (pide('altura')) {
  const octRaton = 1500 / 10000 * OCT;   // a 1500 px/s: 10.000 px, todo el dial
  const gestos = { 'ratón, 1.500 px/s': { de: 0, a: octRaton, dura: 1, cada: RATON }, 'dedo, con fotogramas perdidos': { de: 0, a: octRaton, dura: 1, cada: DEDO }, 'ratón, diez veces más rápido': { de: 0, a: octRaton * 5, dura: 0.5, cada: RATON },
    'MIDI, todo en 1 s': MIDI(1), 'MIDI, en 3 s': MIDI(3), 'MIDI, en 10 s': MIDI(10), 'MIDI, 10 s, a destiempo': { ...MIDI(10), cada: [0.07, 0.085, 0.079, 0.09, 0.071] }, 'MIDI, en 13 s': MIDI(13), 'MIDI, en 20 s': MIDI(20) };
  console.log('\nLa altura: cents de escalera que quedan al girar, de pico a pico');
  console.table(Object.fromEntries([['de golpe', F.recta(1 / FS)], ...Object.entries(altura)].map(([k, f]) => [k, Object.fromEntries(Object.entries(gestos).map(([g, o]) => {
    const y = f(pedido(gira(o), o.dura + 0.2)); return [g, +(1200 * resto(y, Math.round((0.1 + o.dura * 0.5) * FS), Math.round((0.1 + o.dura) * FS))).toFixed(1)]; }))])));
  console.log('Lo que la altura va por detrás del mando mientras se gira, en ms (ratón)');
  console.log(Object.entries(altura).map(([k, f]) => { const o = gestos['ratón, 1.500 px/s'], y = f(pedido(gira({ ...o, cada: 1 / 1000 }), 1.2)), n = Math.round(0.9 * FS); return `${k}: ${((n / FS - 0.1 - y[n] / o.a) * 1000).toFixed(0)}`; }).join(' · '));
}
if (pide('nivel')) {
  const gestos = { 'ratón, 1.500 px/s': { de: 1, a: 0.1, dura: 0.54, cada: RATON }, 'MIDI, todo en 1 s': { de: 1, a: 0, pasos: 127, cada: 1 / 127, dura: 1 }, 'MIDI, en 3 s': { de: 1, a: 0, pasos: 127, cada: 3 / 127, dura: 3 } };
  const suena = (f, g, dura) => { const y = f(pedido(g, dura)); let peor = -Infinity; for (let k = 0; k < 8; k++) peor = Math.max(peor, chasquido(y.map((v, n) => v * Math.sin(2 * Math.PI * (200 * n / FS + k / 8))))); return peor; };
  console.log('\nUn nivel: dB por encima de 2 kHz, un seno de 200 Hz a tope, en la peor de ocho fases; y el rizo del nivel, en dB, a media altura');
  console.table(Object.fromEntries([['de golpe', F.recta(1 / FS)], ...Object.entries(nivel)].map(([k, f]) => [k, { '1 a 0 de golpe': suena(f, [[0, 1], [0.1, 0]], 0.6), '0,5 a 0,51': suena(f, [[0, 0.5], [0.1, 0.51]], 0.6),
    ...Object.fromEntries(Object.entries(gestos).map(([g, o]) => [g, suena(f, gira(o), o.dura + 0.3)])),
    ...Object.fromEntries(Object.entries(gestos).map(([g, o]) => { const y = f(pedido(gira(o), o.dura + 0.2)); return [`rizo ${g}`, +(20 * Math.log10(1 + resto(y, Math.round((0.1 + o.dura * 0.45) * FS), Math.round((0.1 + o.dura * 0.75) * FS)) / (1 - 0.6 * (1 - o.a)))).toFixed(2)]; })) }])));
}
if (pide('coste')) {   // un bloque con el mando moviéndose, hasta los hercios de cada muestra: alternando, y la mediana de los cocientes
  const n = BLOQUE, hz = new Float64Array(n), sale = new Float64Array(n), a = 1 - Math.exp(-2 * Math.PI * 5 / FS), param = new Float32Array(n);
  let v = 0, o = 0, vel = 0, meta = 1; const w = 6.638 / 0.05, h = n / FS, e = Math.exp(-w * h);
  const hoy = () => { let m = false; for (let i = 1; i < n && !m; i++) m = param[i] !== param[0]; for (let i = 0; i < n; i++) sale[i] = v += a * (param[i] - v); for (let i = 0; i < n; i++) hz[i] = sale[i]; };
  const porMuestra = () => { const b = 1 - Math.exp(-w / FS); for (let i = 0; i < n; i++) { vel += b * (meta - vel); o += b * (vel - o); hz[i] = 2 ** o; } };
  let r = 1; const porBloque = () => { const d = o - meta, c = vel + w * d, fin = meta + (d + c * h) * e; vel = (vel - w * c * h) * e; const k = 2 ** ((fin - o) / n); r = 2 ** o; for (let i = 0; i < n; i++) hz[i] = r *= k; o = fin; };
  let quedan = 0, antes = NaN, razon = 1; const recta = () => { if (meta !== antes) { antes = meta; quedan = 2400; razon = 2 ** ((meta - o) / quedan); r = 2 ** o; } for (let i = 0; i < n; i++) hz[i] = r *= razon; quedan -= n; o += n * (meta - o) / (quedan + n); };
  const mide = (f) => { const t = process.hrtime.bigint(); for (let i = 0; i < 4000; i++) { meta = i & 1; param[127] = i & 7; f(); } return Number(process.hrtime.bigint() - t) / 4000; };
  const x = { porMuestra: [], porBloque: [], recta: [] }; for (let i = 0; i < 150; i++) { const base = mide(hoy); x.porMuestra.push(mide(porMuestra) / base); x.porBloque.push(mide(porBloque) / base); o = 0; x.recta.push(mide(recta) / base); }
  const med = (l) => +l.slice(30).sort((p, q) => p - q)[60].toFixed(2);
  console.log('\nLo que cuesta un bloque con la altura moviéndose, contra lo de hoy (1): dos polos en octavas, muestra a muestra', med(x.porMuestra), '; por bloque', med(x.porBloque), '; la recta', med(x.recta));
}
