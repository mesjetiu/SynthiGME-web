/**
 * «Sobre un bajo de Bach»: música electroacústica sobre el tema de la Passacaglia en do menor, BWV 582. La forma y de dónde son
 * las notas, en sobre-un-bajo-de-bach.md. Escrito: las cuatro primeras partes.
 */
import { Partitura, canal, de, hz, lento, recto, filtro, frase, pistaDe, enSegundos, hercios, midi, PISTA } from './partitura.mjs';

// ── Bach ────────────────────────────────────────────────────────────────────
export const TEMA = frase('do3 1, sol3 2, mi-3 1, fa3 2, sol3 1, la-3 2, fa3 1, sol3 2, re3 1, mi-3 2, si2 1, do3 2, fa2 1, sol2 3, do2 2');
/** Variación 1, la voz de arriba: los suspiros */
export const SUSPIROS = frase('- .5, do5 1.25,re5 .25,si4 1, - .5, mi-5 1.25,fa5 .25,re5 1, - .5, re5 1.25,mi-5 .25,do5 1, - .5, do5 1.25,re5 .25,si4 1, - .5, la-5 1.25,si-5 .25,sol5 1, - .5, fa5 1.25,sol5 .25,mi-5 1, - .5, mi-5 1.25,fa5 .25,re5 1, - .5, re5 1.25,mi-5 .25,do5 1');
/** Variación 15: los arpegios, que suben desde el bajo. Cada grupo, desde su negra. */
export const ARPEGIOS = [
  [0, 'do5 mi-5 sol5 do6'], [1, 'sol2 sol3 si3 re4 sol4 si4 re5 sol5'], [3, 'mi-4 do5 sol5 do6'], [4, 'fa2 fa3 la-3 do4 fa4 la-4 do5 fa5'],
  [6, 'sol4 mi-5 sol5 si5'], [7, 'la-2 la-3 do4 mi-4 la-4 do5 mi-5 la-5'], [9, 'fa4 re5 la-5 do6'], [10, 'sol2 sol3 si3 re4 sol4 si4 re5 sol5'],
  [12, 're4 re5 fa5 si5'], [13, 'mi-2 mi-3 sol3 do4 mi-4 sol4 do5 mi-5'], [15, 'si3 sol4 re5 fa5'], [16, 'do2 do3 mi-3 sol3 do4 mi-4 sol4 do5'],
  [18, 'fa3 re4 la-4 fa5'], [19, 'sol2 sol3 do4 mi-4 sol4 do5 mi-5 sol5'], [21, 'sol3 re5 fa5 si5'], [22, 'do3 do4 mi-4 sol4 do5 mi-5 sol5 do6']
].flatMap(([b, notas]) => notas.split(' ').map((n, i) => ({ b: b + i / 4, n: midi(n), d: 0.25 })));
const sube = (notas, n) => notas.map(x => ({ ...x, n: x.n + n }));
const en = (notas, b) => notas.map(x => ({ ...x, b: x.b + b }));

// ── El tiempo ───────────────────────────────────────────────────────────────
export const PULSO = { soplo: { s: 0.9, ppm: 84 }, campana: { s: 18.9, ppm: 96 }, latido: { s: 35.6, ppm: 132 }, nube: { s: 53.2, ppm: 100 } };
const [P1, P2, P3, P4] = Object.values(PULSO);
const a = (p, b) => enSegundos(p, b);
export const FIN = a(P4, 24);

const DO2 = hercios(36);
const p = new Partitura('sobre-un-bajo-de-bach', { faderDelAparato: true });

// ── 1. El soplo ─────────────────────────────────────────────────────────────
// Los dos filtros cantan el tema a una octava; la tensión del teclado les llega por los limitadores de pendiente: portamento
const CANTA = filtro(2 * DO2), CANTA_BAJO = filtro(DO2);
p.parte(0).poner(0, {
  ...de('teclado/upper', { pitchSpread: 9, gateLevel: 5, retrigger: 1 }), ...de('teclado/lower', { pitchSpread: 9, gateLevel: 5, retrigger: 1 }),
  ...de('ruido/1', { colour: 5, level: 8 }), ...de('ruido/2', { colour: 9, level: 8 }),
  ...de('lp/3', { frequency: 7.4, response: 3, level: 7 }), ...de('lp/4', { frequency: 7, response: 3, level: 7 }),
  ...de('slew/1', { rate: 3 }), ...de('slew/2', { rate: 5 }), ...de('invertor', { gain: -5 }),
  ...de('osc/12', { range: 'lo', frequency: lento(0.35), sineLevel: 0.7 }), ...de('osc/11', { range: 'lo', frequency: lento(5.3), sineLevel: 0 }),
  ...canal(3, 9.5, -0.9), ...canal(4, 9.3, 0.9),
  // el metal
  ...de('osc/5', { frequency: hz(0.88 * DO2), sineLevel: 1 }), ...de('osc/6', { frequency: hz(1.88 * DO2), sineLevel: 1 }), ...de('anillo/1', { level: 8 }),
  ...de('env/2', { mode: 2, delay: 0, attack: 0, decay: 8.4, sustain: 0, release: 8.4, signalLevel: 8 }), ...de('reverb', { mix: 5, level: 8 }), ...canal(6, 9.9, 0)
});
p.pin(0, 'audio', 'ruido/1', 'lp/3').pin(0, 'audio', 'ruido/1', 'lp/4').pin(0, 'audio', 'lp/3', 'salida/3').pin(0, 'audio', 'lp/4', 'salida/4')
  .pin(0, 'control', 'teclado/upper/pitch', 'slew/1').pin(0, 'control', 'teclado/upper/pitch', 'slew/2').pin(0, 'control', 'slew/1', 'lp/3/frequency').pin(0, 'control', 'slew/2', 'lp/4/frequency')
  .pin(0, 'control', 'osc/12/sineSaw', 'salida/3/level', 'CYAN').pin(0, 'control', 'osc/12/sineSaw', 'invertor', 'CYAN').pin(0, 'control', 'invertor', 'salida/4/level')
  .pin(0, 'control', 'teclado/lower/pitch', 'osc/5/frequency').pin(0, 'control', 'teclado/lower/pitch', 'osc/6/frequency').pin(0, 'control', 'teclado/lower/gate', 'env/2/key')
  .pin(0, 'audio', 'osc/5/sineSaw', 'anillo/1/a').pin(0, 'audio', 'osc/6/sineSaw', 'anillo/1/b').pin(0, 'audio', 'anillo/1', 'env/2').pin(0, 'audio', 'env/2', 'reverb').pin(0, 'audio', 'env/2', 'salida/6').pin(0, 'audio', 'reverb', 'salida/6');
p.notas('upper', [{ b: 0, n: midi('do4'), d: 0.05 }], { s: 0, ppm: 60 }).notas('lower', [{ b: 0.03, n: midi('do3'), d: 0.8 }], { s: 0, ppm: 60 });
p.gesto(0.15, 1.1, 'lp/3/frequency', CANTA).gesto(0.15, 1.5, 'lp/4/frequency', CANTA_BAJO);
p.notas('upper', sube(TEMA, 12), P1, { corta: 0 });
// Del aire a la nota: los dos mandos de resonancia, y el ruido que se retira
p.gesto(1, 9, 'lp/3/response', 6.4).gesto(1, 11, 'lp/4/response', 6).gesto(9, 14, 'lp/3/response', 9).gesto(11, 16, 'lp/4/response', 8.8).gesto(8, 15, 'ruido/1/level', 4.5);
// Respira: dos compases que crecen y uno que cede
for (const [b, dura, alto, bajo] of [[0, 3, 9.9, 9.1], [4, 3, 9.9, 9.1], [8, 3, 10, 9], [12, 3, 9.9, 8.9]]) for (const [c, x] of [[3, 0], [4, 0.4]]) p.gesto(a(P1, b) + x, a(P1, b + dura * 0.55) + x, `salida/${c}/level`, alto).gesto(a(P1, b + dura * 0.6) + x, a(P1, b + 3.7) + x, `salida/${c}/level`, bajo);
p.gesto(6, 10, 'osc/12/frequency', lento(0.9)).gesto(11, 17, 'osc/12/frequency', lento(3.2));
// Al silbido le tiembla la voz
p.pin(10.5, 'control', 'osc/11/sineSaw', 'lp/3/frequency', 'PURPLE').gesto(11, 15, 'osc/11/sineLevel', 0.5);
// Las campanas se asoman, lejos
p.gesto(3, 6, 'salida/6/level', 9.3);
p.notas('lower', frase('sol4 2.5, do5 2, sol5 2', { b: 15.5 }), P1);

// ── 2. La campana ───────────────────────────────────────────────────────────
p.parte(a(P2, 0));
p.gesto(17.6, 18.8, 'lp/3/frequency', CANTA + 0.9, recto).gesto(17.6, 18.8, 'lp/4/frequency', CANTA_BAJO - 0.9, recto).gesto(17.8, 18.9, 'salida/3/level', 0).gesto(17.9, 18.9, 'salida/4/level', 0);
p.gesto(18.2, 18.8, 'salida/6/level', 10).poner(18.6, { 'env/2/decay': 7.4, 'env/2/release': 7.4 });
p.notas('lower', sube(TEMA, 12), P2, { corta: 0.09 });
// La diferencia de los dos senos es siempre la nota; la suma, el color. Cambia en la cola de cada golpe: se oye torcerse
const COLOR = [0.88, 0.88, 1.5, 0.3, 1.9, 0.62, 2.4, 1.2, 3.1, 0.45, 2.05, 3.7, 0.75, 4.6, 0.88];
COLOR.forEach((r, i) => { if (!i) return; const s = a(P2, TEMA[i].b); const antes = a(P2, TEMA[i - 1].b); for (const [o, x] of [[5, r], [6, r + 1]]) p.gesto(antes + (s - antes) * 0.35, s - 0.05, `osc/${o}/frequency`, hz(x * DO2)); });
// El cristal: un seno que otro modula por encima de lo que se oye
p.poner(17, {
  ...de('osc/1', { frequency: hz(DO2 * 2), sineLevel: 1 }), ...de('osc/10', { frequency: hz(DO2 * 2 * 3.53), sineLevel: 0.35 }),
  ...de('env/1', { mode: 2, delay: 0, attack: 0, decay: 5.6, sustain: 1, release: 6, signalLevel: 7.5 }), ...de('eco', { delay: 6, mix: 5, feedback: 5.5, level: 8 }), ...canal(1, 9.7, -0.5), ...canal(8, 9.1, 0.7)
});
p.quita(18.95, 'control', 'teclado/upper/pitch', 'slew/1').quita(19, 'control', 'teclado/upper/pitch', 'slew/2')
  .pin(19.02, 'control', 'teclado/upper/pitch', 'osc/1/frequency').pin(19.04, 'control', 'teclado/upper/pitch', 'osc/10/frequency').pin(19.06, 'control', 'teclado/upper/gate', 'env/1/key')
  .pin(19.08, 'control', 'osc/10/sineSaw', 'osc/1/frequency').pin(19.1, 'audio', 'osc/1/sineSaw', 'env/1').pin(19.12, 'audio', 'env/1', 'salida/1').pin(19.14, 'audio', 'env/1', 'eco').pin(19.16, 'audio', 'eco', 'salida/8');
p.notas('upper', SUSPIROS, P2);
p.gesto(a(P2, 6), a(P2, 20), 'osc/10/sineLevel', 0.8).gesto(a(P2, 12), a(P2, 15), 'eco/feedback', 7).gesto(a(P2, 9), a(P2, 12), 'salida/8/level', 9.4);
// Se derriten, y nada
for (const [o, abajo] of [[1, 2.4], [10, 1.5], [5, 2.2], [6, 2]]) p.gesto(a(P2, 22.3), a(P2, 24.6), `osc/${o}/frequency`, p.va(`osc/${o}/frequency`) - abajo, recto);
p.gesto(a(P2, 24.3), a(P2, 24.8), 'reverb/level', 0).gesto(a(P2, 24.2), a(P2, 24.8), 'eco/level', 0).gesto(a(P2, 24.2), a(P2, 24.8), 'salida/1/level', 0).gesto(a(P2, 24.3), a(P2, 24.8), 'salida/6/level', 0);

// ── 3. El latido ────────────────────────────────────────────────────────────
// Cuatro negras de corazón, el tema a golpes, y veinte de remolino, que es lo que se come el reloj al acelerarse
const REMOLINO = sube([...TEMA, ...TEMA].map((x, i) => ({ b: 28 + i * 0.25, n: x.n + (i > 14 ? 12 : 0), d: 0.25 })), 0);
const BAJO = [{ b: 0, n: midi('do3'), d: 4 }, ...en(TEMA, 4), ...REMOLINO, ...en(REMOLINO, 7.5)];
const LARGO = 43 * 4;
const GOLPES = [7, 3, 5.4, 3.6, 6, 3, 6.4, 4, 5.6, 3.4, 6.2, 4.8];   // un compás, en voltios
const fuerza = Array.from({ length: LARGO }, (_, i) => i < 16 ? 0 : i < 112 ? GOLPES[(i - 16) % 12] : 7);
const tictac = Array.from({ length: LARGO }, (_, i) => i < 40 ? 0 : i < 112 ? [0, 3, 4.5, 0, 6.5, 2, 4, 5, 3, 0, 6, 4][(i - 16) % 12] : 5.5);
const corazon = Array.from({ length: LARGO }, (_, i) => i < 112 && [0, 3].includes(i % 12) ? 'x' : i >= 112 && i % 4 === 0 ? 'x' : '.').join('');
p.parte(a(P3, 0));
p.grabar(33.5, { A: pistaDe(sube(BAJO, 12), { largo: LARGO }), D: fuerza, E: tictac, llaves: { 3: corazon } });
p.poner(34.6, {
  ...de('secuenciador', { voltageA: PISTA, voltageD: 9, voltageE: 9, key3: 5 }),
  ...de('osc/3', { frequency: hz(DO2 / 2), pulseLevel: 1, pulseWidth: 0.3 }), ...de('osc/2', { frequency: hz(DO2 * 1.004), sawtoothLevel: 0.8 }),
  ...de('osc/4', { frequency: hz(46), sineLevel: 1 }), ...de('env/3', { mode: 2, delay: 0, attack: 0, decay: 4.6, sustain: 0, release: 4.6, envelopeLevel: 1.6, signalLevel: 9 }),
  ...de('hp/1', { frequency: 6, response: 3, level: 8 }), ...de('osc/10', { frequency: hz(4), sineLevel: 0 }),
  ...Object.fromEntries([1, 2, 3, 4, 5, 6, 7, 8].map(n => [`octava/${n}`, n < 3 ? 7 : 3])), ...canal(2, 3.8, 0), ...canal(5, 9.7, 0), ...canal(7, 3.2, 0.5)
});
p.quita(34.95, 'audio', 'env/1', 'salida/1').quita(34.96, 'control', 'osc/10/sineSaw', 'osc/1/frequency').quita(34.97, 'control', 'teclado/upper/pitch', 'osc/10/frequency');
p.pin(35, 'audio', 'secuenciador/clock', 'secuenciador/clock')
  .pin(35.02, 'control', 'secuenciador/key3', 'env/3/key').pin(35.04, 'control', 'env/3', 'osc/4/frequency').pin(35.06, 'audio', 'osc/4/sineSaw', 'env/3').pin(35.08, 'audio', 'env/3', 'salida/5')
  .pin(35.1, 'control', 'secuenciador/voltageA', 'osc/3/frequency').pin(35.12, 'control', 'secuenciador/voltageA', 'osc/2/frequency').pin(35.14, 'control', 'secuenciador/voltageD', 'salida/2/level')
  .pin(35.16, 'control', 'osc/10/sineSaw', 'osc/3/frequency').pin(35.18, 'control', 'osc/10/sineSaw', 'osc/2/frequency').pin(35.2, 'audio', 'octava', 'salida/2')
  .pin(35.22, 'control', 'secuenciador/voltageE', 'salida/7/level').pin(35.24, 'audio', 'hp/1', 'salida/7').pin(35.26, 'audio', 'ruido/2', 'hp/1');
p.arrancar(a(P3, 0), P3.ppm);
p.pin(a(P3, 3.5), 'audio', 'osc/3/triPulse', 'octava').pin(a(P3, 3.7), 'audio', 'osc/2/sineSaw', 'octava');
// La boca: qué bandas abre cada vocal (63, 125, 250, 500, 1000, 2000, 4000 y 8000 Hz)
const BOCA = { u: [8, 9, 10, 3, 0, 0, 0, 0], o: [6, 8, 7, 10, 5, 0, 0, 0], a: [5, 7, 5, 8, 10, 6, 3, 0], e: [5, 7, 6, 9, 3, 9, 6, 2], i: [4, 7, 10, 3, 0, 9, 9, 4] };
[...'uoaoueiaeoaeiaei'].forEach((v, i) => BOCA[v].forEach((x, k) => { const s = a(P3, 4 + i * 1.5); p.gesto(s, s + 0.16, `octava/${k + 1}`, x); }));
// Del temblor al gruñido: un solo giro de mando
p.gesto(a(P3, 8), a(P3, 11), 'osc/10/sineLevel', 0.12).gesto(a(P3, 11), a(P3, 20), 'osc/10/frequency', hz(38)).gesto(a(P3, 18), a(P3, 27), 'osc/10/sineLevel', 0.42).gesto(a(P3, 20), a(P3, 28), 'osc/10/frequency', hz(98));
p.gesto(a(P3, 16), a(P3, 28), 'hp/1/frequency', 7).gesto(a(P3, 14), a(P3, 24), 'osc/3/pulseWidth', 0.8);
// El reloj se embala hasta hacerse nota, y todo sube con él
const ALOCA = [a(P3, 28), 52.5];
p.gesto(...ALOCA, 'secuenciador/clockRate', 10, recto);
for (const k of [1, 2, 3]) p.gesto(...ALOCA, `octava/${k}`, 2);
for (const k of [4, 5, 6, 7]) p.gesto(...ALOCA, `octava/${k}`, 10);
p.gesto(...ALOCA, 'osc/3/frequency', hz(DO2 * 2), recto).gesto(...ALOCA, 'osc/2/frequency', hz(DO2 * 4), recto).gesto(ALOCA[0], ALOCA[1], 'osc/10/frequency', hz(700), recto).gesto(ALOCA[0], ALOCA[1], 'osc/10/sineLevel', 0.7);
p.poner(52.55, { 'salida/2/power': false, 'salida/7/power': false }).boton(52.56, 'stop');

// ── 4. La nube ──────────────────────────────────────────────────────────────
p.parte(a(P4, 0));
const LARGO4 = 25 * 4;
const gota = Array(LARGO4).fill(0); for (const { b } of ARPEGIOS) gota[Math.round(b * 4)] = 4.5 + (b % 1 ? 0 : 1.5) + b * 0.04;
p.grabar(52.58, { C: pistaDe(ARPEGIOS, { largo: LARGO4 }), D: gota, F: pistaDe(sube(TEMA, 12), { largo: LARGO4 }), llaves: { 4: TEMA.reduce((t, { b }) => { t[b * 4] = 'x'; return t; }, Array(LARGO4).fill('.')).join('') } });
p.quita(52.6, 'control', 'secuenciador/voltageD', 'salida/2/level').quita(52.61, 'control', 'secuenciador/key3', 'env/3/key').quita(52.62, 'control', 'osc/10/sineSaw', 'osc/3/frequency').quita(52.63, 'control', 'osc/10/sineSaw', 'osc/2/frequency')
  .quita(52.64, 'control', 'teclado/lower/pitch', 'osc/5/frequency').quita(52.65, 'control', 'teclado/lower/pitch', 'osc/6/frequency').quita(52.66, 'control', 'teclado/lower/gate', 'env/2/key')
  .quita(52.67, 'audio', 'env/3', 'salida/5').quita(52.68, 'audio', 'eco', 'salida/8').quita(52.69, 'audio', 'lp/3', 'salida/3').quita(52.7, 'audio', 'lp/4', 'salida/4').quita(52.71, 'audio', 'env/1', 'eco');
p.poner(52.72, {
  'secuenciador/voltageC': PISTA, 'secuenciador/voltageF': PISTA, 'secuenciador/key4': 5,
  ...de('osc/8', { frequency: hz(DO2), sineLevel: 1 }), ...de('osc/7', { frequency: hz(DO2 * 2.006), sineLevel: 0.6, triangleLevel: 0 }), ...de('osc/9', { frequency: hz(DO2 * 0.5), sawtoothLevel: 0.7 }),
  ...de('osc/10', { frequency: hz(DO2 * 3.5), sineLevel: 0.2 }), ...de('azar', { mean: -1, variance: 2, voltage1: 5, voltage2: 3, key: 3 }),
  ...de('eco', { delay: 7.5, mix: 7, feedback: 6.5, level: 8 }), ...de('reverb', { level: 7 }), ...de('osc/5', { frequency: hz(1.5 * DO2) }), ...de('osc/6', { frequency: hz(2.5 * DO2) }),
  ...de('lp/1', { frequency: filtro(300), response: 5, level: 7 }), ...de('env/2', { decay: 8, release: 8 }), ...de('osc/12', { frequency: lento(0.5), sineLevel: 0.9 }),
  ...canal(5, 3.8, -0.2), ...canal(3, 9.2, -1), ...canal(4, 9.2, 1), ...canal(6, 10, 0.2), ...canal(8, 9.5, 0), 'salida/1/power': false
});
p.pin(52.74, 'control', 'secuenciador/voltageC', 'osc/8/frequency').pin(52.76, 'control', 'secuenciador/voltageC', 'osc/7/frequency').pin(52.78, 'control', 'secuenciador/voltageC', 'osc/10/frequency').pin(52.8, 'control', 'osc/10/sineSaw', 'osc/8/frequency').pin(52.82, 'control', 'osc/10/sineSaw', 'osc/7/frequency', 'CYAN')
  .pin(52.84, 'control', 'secuenciador/voltageD', 'salida/5/level').pin(52.86, 'audio', 'osc/8/sineSaw', 'salida/5').pin(52.88, 'audio', 'osc/7/sineSaw', 'salida/5').pin(52.9, 'audio', 'salida/5', 'eco').pin(52.92, 'audio', 'eco', 'salida/3').pin(52.94, 'audio', 'eco', 'salida/4')
  .pin(52.96, 'control', 'secuenciador/voltageF', 'osc/5/frequency').pin(52.98, 'control', 'secuenciador/voltageF', 'osc/6/frequency').pin(53, 'control', 'secuenciador/key4', 'env/2/key')
  .pin(53.02, 'control', 'secuenciador/voltageF', 'osc/9/frequency').pin(53.04, 'audio', 'osc/9/sineSaw', 'lp/1').pin(53.06, 'audio', 'lp/1', 'salida/8').pin(53.08, 'control', 'azar/voltage1', 'lp/1/frequency', 'CYAN');
p.arrancar(a(P4, 0), P4.ppm);
// El azar: el color del cristal y lo largo del eco no se repiten
p.pin(a(P4, 6), 'control', 'azar/voltage2', 'eco/delay', 'PURPLE').pin(a(P4, 9), 'control', 'azar/voltage1', 'osc/10/frequency', 'PURPLE');
p.gesto(a(P4, 3), a(P4, 14), 'osc/10/sineLevel', 0.75).gesto(a(P4, 8), a(P4, 20), 'eco/feedback', 7.2).gesto(a(P4, 10), a(P4, 23), 'osc/12/frequency', lento(5)).gesto(a(P4, 6), a(P4, 22), 'lp/1/frequency', filtro(1400)).gesto(a(P4, 12), a(P4, 23), 'osc/7/triangleLevel', 0.8).gesto(a(P4, 2), a(P4, 20), 'osc/6/frequency', hz(4.1 * DO2));
p.boton(a(P4, 24), 'stop').gesto(a(P4, 24), a(P4, 24) + 0.5, 'salida/5/level', 0).gesto(a(P4, 24), a(P4, 24) + 3, 'salida/8/level', 0).gesto(a(P4, 24), a(P4, 24) + 4, 'eco/level', 0).gesto(a(P4, 24) + 1, a(P4, 24) + 4.5, 'salida/6/level', 0);

export const DURACION = FIN + 5;
export default p.sesion({ nombre: 'Sobre un bajo de Bach', fecha: '2027-01-01T12:00:00.000Z', duracion: DURACION });
