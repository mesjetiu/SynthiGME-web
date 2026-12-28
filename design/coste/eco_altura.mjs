#!/usr/bin/env node
// Lo que se desvía la altura de lo que hay dentro del eco mientras se mueve su retardo, según cómo se suavice el mando (F1i3c2).
//   node design/coste/eco_altura.mjs [worklet]    en Node, sin navegador; con `worklet`, además lo comprueba con el eco de verdad y un seno
// Una muestra entra en la línea con un reloj y sale 2.048 ciclos después con otro: suena a `reloj al salir / reloj al entrar`.
globalThis.sampleRate = 48000;
globalThis.AudioWorkletProcessor ??= class { constructor() { this.port = { postMessage() {} }; } };
let Eco; globalThis.registerProcessor = (_, clase) => { Eco = clase; };
await import('../../src/assets/js/worklets/echoADL.worklet.js');
const { FS, BLOQUE, pedido, FORMAS: F, gira } = await import('./suavizado.js');
const { DEFAULTS: O, clockFrequency } = globalThis.__echoADLMath;
const formas = { 'de golpe': F.recta(1 / FS), '25, lo de antes': F.hoy(0.025), '15': F.hoy(0.015), 'recta (50 a 120)': F.rectaQueEspera(0.05, 0.12), '15 que espera': F.poloQueEspera() };
const cents = (r) => 1200 * Math.log2(r);

/** La desviación en cada muestra, en cents, del dial ya suavizado. */
function desvia(dial) {
  const n = dial.length, f = new Float64Array(n), fase = new Float64Array(n), y = new Float64Array(n), ciclos = O.bbdStages / 2;
  for (let i = 0, s = 0; i < n; i++) { f[i] = clockFrequency(dial[i], 0, O); fase[i] = s += f[i] / FS; }
  for (let i = 0, j = 0; i < n; i++) { while (fase[i] - fase[j + 1] >= ciclos) j++; y[i] = cents(f[i] / (fase[i] < ciclos ? f[0] : f[j])); }
  return y;
}
const pico = (y) => y.reduce((p, v) => Math.abs(v) > Math.abs(p) ? v : p, 0), T0 = 0.6;
/** Lo que tarda en cambiar de altura al empezar: del 5 al 95 % del salto (ms). */
function entra(y, meta) { let a = 0, b = 0; for (let i = 0; i < y.length && !b; i++) { const p = y[i] / meta; if (!a && p > 0.05) a = i; if (p > 0.95) b = i; } return 1000 * (b - a) / FS; }
/** Los cents de más o de menos por ir a escalones: contra el mismo suavizado con un giro continuo, de pico a pico y en eficaz. */
function escalera(y, liso) { let lo = 0, hi = 0, s = 0, k = 0; for (let i = 0; i < y.length; i++) { const d = y[i] - liso[i]; lo = Math.min(lo, d); hi = Math.max(hi, d); if (Math.abs(liso[i]) > 1) { s += d * d; k++; } } return [hi - lo, Math.sqrt(s / Math.max(1, k))]; }
const r1 = (x) => +x.toFixed(1), MIDI = 10 / 127, RATON = 1 / 60;
const saltos = { 'un paso de MIDI, en 5': [5, 5 + MIDI], 'un paso de MIDI, en 8,5': [8.5, 8.5 + MIDI], 'salto de 2 a 8': [2, 8], 'salto de 8 a 2': [8, 2] };
for (const [k, [de, a]] of Object.entries(saltos)) {
  console.log(`\n${k}`);
  console.table(Object.fromEntries(Object.entries(formas).map(([n, f]) => { const y = desvia(f(pedido([[0, de], [T0, a]], 2.5))), p = pico(y); return [n, { 'pico, cents': r1(p), 'más de 5 cents, ms': Math.round(1000 * y.filter(v => Math.abs(v) > 5).length / FS), 'entra en, ms': Math.round(entra(y, p)) }]; })));
}
const giros = { 'ratón, de 4 a 6 en 0,5 s': { de: 4, a: 6, dura: 0.5, cada: RATON }, 'ratón, de 4 a 6 en 2 s': { de: 4, a: 6, dura: 2, cada: RATON }, 'ratón, de 7 a 9 en 0,5 s': { de: 7, a: 9, dura: 0.5, cada: RATON },
  ...Object.fromEntries([1, 3, 10].map(s => [`MIDI, de 4 a 6 a ${s} s la vuelta`, { de: 4, a: 4 + 25 * MIDI, pasos: 25, dura: s * 25 / 127, cada: s / 127 }])) };
for (const [k, g] of Object.entries(giros)) {
  console.log(`\n${k}`);
  const dura = T0 + g.dura + 1.2, hace = (f, o) => desvia(f(pedido(gira({ empieza: T0, ...o }), dura)));
  console.table(Object.fromEntries(Object.entries(formas).map(([n, f]) => {
    // El continuo, con la constante fija de 15 en los que esperan: con valores tan seguidos no se alargan
    const y = hace(f, g), [pp, ef] = escalera(y, hace(f, { ...g, pasos: 0, cada: BLOQUE / FS }));
    return [n, { 'pico, cents': r1(pico(y)), 'más de 5 cents, ms': Math.round(1000 * y.filter(v => Math.abs(v) > 5).length / FS), 'escalera, pico a pico': r1(pp), 'escalera, eficaz': r1(ef) }];
  })));
}
if (process.argv[2] === 'worklet') {   // el eco de verdad con un seno de 1 kHz: con la mezcla y sin ella, y la resta es lo que sale de la línea
  console.log('\nEl worklet, un paso y un salto: cents en el centro de la desviación, y lo de la cuenta');
  for (const ms of [25, 15]) for (const [de, a] of [[5, 5 + MIDI], [2, 8]]) {
    const sale = [10, 0].map(mezcla => {
      const p = new Eco({ processorOptions: { initialDelay: de, initialMix: mezcla, initialFeedback: 0, knobSmoothingMs: ms, bbdNoiseV: 0 } }), y = new Float64Array(FS * 1.5);
      for (let n = 0; n < y.length; n += BLOQUE) {
        if (n === FS * T0) p.port.onmessage({ data: { type: 'setDelay', value: a } });
        const x = Float32Array.from({ length: BLOQUE }, (_, i) => 0.02 * Math.sin(2 * Math.PI * 1000 * (n + i) / FS)), o = new Float32Array(BLOQUE);
        p.process([[x]], [[o]], { delayCV: [0], mixCV: [0], level: [1] }); y.set(o.subarray(0, Math.min(BLOQUE, y.length - n)), n);
      }
      return y;
    });
    const y = sale[0].map((v, i) => v - sale[1][i]), cruces = [], cuenta = desvia(F.hoy(ms / 1000)(pedido([[0, de], [T0, a]], 1.5)));
    for (let i = 1; i < y.length; i++) if (y[i - 1] < 0 && y[i] >= 0) cruces.push(i - y[i] / (y[i] - y[i - 1]));
    const en = [10, 20, 40, 60].map(t => { const c = (T0 + t / 1000) * FS, i = cruces.findIndex(x => x > c); const k = 3; return [t, r1(cents(FS / ((cruces[i + k] - cruces[i - k - 1]) / (2 * k + 1)) / 1000)), r1(cuenta[Math.round(c)])]; });
    console.log(`${ms} ms, de ${de} a ${r1(a)}:`, en.map(([t, m, c]) => `a ${t} ms, ${m} (cuenta ${c})`).join('; '));
  }
}
