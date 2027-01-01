/**
 * «Sobre un bajo de Bach»: música electroacústica sobre el tema de la Passacaglia en do menor, BWV 582. La forma y de dónde son
 * las notas, en sobre-un-bajo-de-bach.md. En segundos de la obra, parte a parte.
 */
import { Partitura, canal, de, hz, lento, recto, filtro, frase, pistaDe, enSegundos, acelera, reloj, hercios, midi, PISTA } from './partitura.mjs';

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

const DO2 = hercios(36);
const p = new Partitura('sobre-un-bajo-de-bach', { faderDelAparato: true });

// ── 1. El soplo ─────────────────────────────────────────────────────────────
// Los dos filtros cantan el tema a una octava; la tensión del teclado les llega por los limitadores de pendiente: portamento
const BRILLO = [1187, 1931];
let t0;
const CANTA = filtro(2 * DO2) - 0.006, CANTA_BAJO = filtro(DO2) - 0.006;
p.parte(0).poner(0, {
  ...de('teclado/upper', { pitchSpread: 9, gateLevel: 5, retrigger: 1 }), ...de('teclado/lower', { pitchSpread: 9, gateLevel: 5, retrigger: 1 }),
  ...de('ruido/1', { colour: 5, level: 8 }), ...de('ruido/2', { colour: 9, level: 8 }),
  ...de('lp/3', { frequency: 7.4, response: 3, level: 7 }), ...de('lp/4', { frequency: 7, response: 3, level: 7 }),
  ...de('slew/1', { rate: 3 }), ...de('slew/2', { rate: 5 }), ...de('invertor', { gain: -5 }),
  ...de('osc/12', { range: 'lo', frequency: lento(0.35), sineLevel: 0.7 }), ...de('osc/11', { range: 'lo', frequency: lento(5.3), sineLevel: 0 }),
  ...canal(3, 9.5, -0.9), ...canal(4, 9.3, 0.9),
  // el metal
  ...de('osc/5', { frequency: hz(0.88 * DO2), sineLevel: 1 }), ...de('osc/6', { frequency: hz(1.88 * DO2), sineLevel: 1 }), ...de('anillo/1', { level: 8 }),
  ...de('env/2', { mode: 2, delay: 0, attack: 0, decay: 8.4, sustain: 0, release: 8.4, signalLevel: 8 }), ...de('reverb', { mix: 5, level: 8 }), ...canal(6, 9.25, 0),
  // su brillo: dos pulsos desafinados por otro anillo, que se apagan antes que el cuerpo
  ...de('osc/7', { frequency: hz(BRILLO[0]), pulseLevel: 1, pulseWidth: 0.5, triangleLevel: 0 }), ...de('osc/8', { frequency: hz(BRILLO[1]), pulseLevel: 1, pulseWidth: 0.5 }), ...de('anillo/2', { level: 9 }),
  ...de('env/1', { mode: 2, delay: 0, attack: 0, decay: 7.4, sustain: 0, release: 7.4, signalLevel: 9 }), ...canal(2, 8.7, -0.4),
  // el aire: dos pasos altos que siguen al tema muy arriba, uno a cada lado
  ...de('hp/3', { frequency: filtro(11000), response: 6, level: 8 }), ...de('hp/4', { frequency: filtro(14000), response: 6.5, level: 8 }), ...canal(5, 9.2, -0.9), ...canal(7, 9.1, 0.9)
});
const METAL = [['audio', 'osc/7/triPulse', 'anillo/2/a'], ['audio', 'osc/8/triPulse', 'anillo/2/b'], ['audio', 'anillo/2', 'env/1'], ['control', 'teclado/lower/gate', 'env/1/key'], ['audio', 'env/1', 'salida/2'], ['audio', 'env/1', 'reverb', 'CYAN']];
const AIRE = [['audio', 'ruido/2', 'hp/3'], ['audio', 'ruido/2', 'hp/4'], ['control', 'slew/1', 'hp/3/frequency'], ['control', 'slew/2', 'hp/4/frequency'], ['audio', 'hp/3', 'salida/5'], ['audio', 'hp/4', 'salida/7'], ['control', 'osc/12/sineSaw', 'salida/5/level', 'PURPLE'], ['control', 'invertor', 'salida/7/level', 'PURPLE']];
p.pines(0, METAL, 0).pines(0, AIRE, 0);
// El aire cae con la cola del golpe, se queda silbando, y se retira cuando la nota ya canta
p.gesto(0.3, 4, 'hp/3/frequency', filtro(8 * DO2)).gesto(0.3, 5.5, 'hp/4/frequency', filtro(12 * DO2)).gesto(8.5, 15.5, 'salida/5/level', 0).gesto(9.5, 16.3, 'salida/7/level', 0).gesto(7, 14, 'hp/3/response', 8);
t0 = 16.4;
for (const x of [...METAL, ...AIRE]) p.quita(t0 += 0.012, ...x);
p.poner(t0 + 0.02, { 'osc/7/pulseLevel': 0, 'osc/8/pulseLevel': 0, 'salida/2/level': 0 });
p.pin(0, 'audio', 'ruido/1', 'lp/3').pin(0, 'audio', 'ruido/1', 'lp/4').pin(0, 'audio', 'lp/3', 'salida/3').pin(0, 'audio', 'lp/4', 'salida/4')
  .pin(0, 'control', 'teclado/upper/pitch', 'slew/1').pin(0, 'control', 'teclado/upper/pitch', 'slew/2').pin(0, 'control', 'slew/1', 'lp/3/frequency').pin(0, 'control', 'slew/2', 'lp/4/frequency')
  .pin(0, 'control', 'osc/12/sineSaw', 'salida/3/level', 'CYAN').pin(0, 'control', 'osc/12/sineSaw', 'invertor', 'CYAN').pin(0, 'control', 'invertor', 'salida/4/level')
  .pin(0, 'control', 'teclado/lower/pitch', 'osc/5/frequency').pin(0, 'control', 'teclado/lower/pitch', 'osc/6/frequency').pin(0, 'control', 'teclado/lower/gate', 'env/2/key')
  .pin(0, 'audio', 'osc/5/sineSaw', 'anillo/1/a').pin(0, 'audio', 'osc/6/sineSaw', 'anillo/1/b').pin(0, 'audio', 'anillo/1', 'env/2').pin(0, 'audio', 'env/2', 'reverb').pin(0, 'audio', 'env/2', 'salida/6').pin(0, 'audio', 'reverb', 'salida/6');
p.notas('upper', [{ b: 0, n: midi('do4'), d: 0.05 }], { s: 0, ppm: 60 }).notas('lower', [{ b: 0.03, n: midi('do3'), d: 0.8 }], { s: 0, ppm: 60 });
p.gesto(0.15, 1.1, 'lp/3/frequency', CANTA + 0.018).gesto(0.15, 1.5, 'lp/4/frequency', CANTA_BAJO + 0.016).gesto(5, 12, 'lp/3/frequency', CANTA).gesto(6, 15, 'lp/4/frequency', CANTA_BAJO);   // con poca resonancia, la joroba queda medio semitono por debajo
p.notas('upper', sube(TEMA, 12), P1, { corta: 0 });
// Del aire a la nota: los dos mandos de resonancia, y el ruido que se retira
p.gesto(1, 9, 'lp/3/response', 6.4).gesto(1, 11, 'lp/4/response', 6).gesto(9, 14, 'lp/3/response', 9).gesto(11, 16, 'lp/4/response', 8.8).gesto(8, 15, 'ruido/1/level', 4.5);
// Respira: dos compases que crecen y uno que cede
for (const [b, dura, alto, bajo] of [[0, 3, 9.58, 8.9], [4, 3, 9.58, 8.9], [8, 3, 9.65, 8.8], [12, 3, 9.6, 8.7]]) for (const [c, x] of [[3, 0], [4, 0.4]]) p.gesto(a(P1, b) + x, a(P1, b + dura * 0.55) + x, `salida/${c}/level`, alto).gesto(a(P1, b + dura * 0.6) + x, a(P1, b + 3.7) + x, `salida/${c}/level`, bajo);
p.gesto(6, 10, 'osc/12/frequency', lento(0.9)).gesto(11, 17, 'osc/12/frequency', lento(3.2));
// Al silbido le tiembla la voz
p.pin(10.5, 'control', 'osc/11/sineSaw', 'lp/3/frequency', 'PURPLE').gesto(11, 15, 'osc/11/sineLevel', 0.3);
// Las campanas se asoman, lejos
p.gesto(3, 6, 'salida/6/level', 8.5).gesto(3, 6, 'salida/2/level', 7.9);
p.notas('lower', frase('sol4 2.5, do5 2, sol5 2', { b: 15.5 }), P1);

// ── 2. La campana ───────────────────────────────────────────────────────────
p.parte(a(P2, 0));
p.gesto(17.6, 18.8, 'lp/3/frequency', CANTA + 0.9, recto).gesto(17.6, 18.8, 'lp/4/frequency', CANTA_BAJO - 0.9, recto).gesto(17.8, 18.9, 'salida/3/level', 0).gesto(17.9, 18.9, 'salida/4/level', 0);
p.gesto(18.2, 18.8, 'salida/6/level', 9.02).poner(18.6, { 'env/2/decay': 7.4, 'env/2/release': 7.4 });
p.notas('lower', sube(TEMA, 12), P2, { corta: 0.09 });
// La diferencia de los dos senos es siempre la nota; la suma, el color. Cambia en la cola de cada golpe: se oye torcerse
// Las doce primeras suenan a la octava, y un filtro deja la nota por encima de su metal; las tres últimas, gongs, sin filtro y torcidas
const COLOR = [0.5, 0.88, 1.5, 0.3, 1.9, 0.62, 2.4, 1.2, 3.1, 0.45, 2.05, 3.7, 0.75, 4.6, 0.88].map((r, i) => [r, i < 12 ? 2 : 1]);
// El mando va por milésimas: de las proporciones de al lado, la que deja la diferencia más afinada
const suena = (x) => 250 * 2 ** ((hz(x * DO2) - 6) * 1.6) / DO2;
const justa = (r, d) => Array.from({ length: 41 }, (_, i) => r * (0.98 + i / 1000)).sort((a, b) => Math.abs(suena(a + d) - suena(a) - d) - Math.abs(suena(b + d) - suena(b) - d))[0];
COLOR.forEach(([r, d], i) => { const s = a(P2, TEMA[i].b), antes = i ? a(P2, TEMA[i - 1].b) : s - 0.3, j = justa(r, d); for (const [o, x] of [[5, j], [6, j + d]]) p.gesto(antes + (s - antes) * (i ? 0.5 : 0), s - 0.05, `osc/${o}/frequency`, hz(x * DO2)); });
p.poner(18.5, de('lp/2', { frequency: filtro(700), response: 2, level: 9 })).pin(18.52, 'control', 'teclado/lower/pitch', 'lp/2/frequency', 'CYAN').pin(18.54, 'audio', 'env/2', 'lp/2').pin(18.56, 'audio', 'lp/2', 'salida/6').quita(18.58, 'audio', 'env/2', 'salida/6');
p.pin(a(P2, 18) - 0.03, 'audio', 'env/2', 'salida/6').quita(34.9, 'audio', 'lp/2', 'salida/6').quita(34.91, 'audio', 'env/2', 'lp/2').quita(34.92, 'control', 'teclado/lower/pitch', 'lp/2/frequency');
// El cristal: un seno que otro modula por encima de lo que se oye
p.poner(17, {
  ...de('osc/1', { frequency: hz(DO2 * 2), sineLevel: 1 }), ...de('osc/10', { frequency: hz(DO2 * 2 * 3.53), sineLevel: 0.35 }),
  ...de('env/1', { mode: 2, delay: 0, attack: 0, decay: 5.6, sustain: 1, release: 6, signalLevel: 7.5 }), ...de('eco', { delay: 6, mix: 5, feedback: 5.5, level: 8 }), ...canal(1, 8.72, -0.6), ...canal(8, 8.3, 0.8)
});
p.quita(18.95, 'control', 'teclado/upper/pitch', 'slew/1').quita(19, 'control', 'teclado/upper/pitch', 'slew/2')
  .pin(19.02, 'control', 'teclado/upper/pitch', 'osc/1/frequency').pin(19.04, 'control', 'teclado/upper/pitch', 'osc/10/frequency').pin(19.06, 'control', 'teclado/upper/gate', 'env/1/key')
  .pin(19.08, 'control', 'osc/10/sineSaw', 'osc/1/frequency').pin(19.1, 'audio', 'osc/1/sineSaw', 'env/1').pin(19.12, 'audio', 'env/1', 'salida/1').pin(19.14, 'audio', 'env/1', 'eco').pin(19.16, 'audio', 'eco', 'salida/8');
p.notas('upper', SUSPIROS, P2);
p.gesto(a(P2, 6), a(P2, 20), 'osc/10/sineLevel', 0.8).gesto(a(P2, 12), a(P2, 15), 'eco/feedback', 7).gesto(a(P2, 9), a(P2, 12), 'salida/8/level', 8.65);
// Se derriten, y nada
for (const [o, abajo] of [[1, 2.4], [10, 1.5], [5, 2.2], [6, 2]]) p.gesto(a(P2, 22.3), a(P2, 24.6), `osc/${o}/frequency`, p.va(`osc/${o}/frequency`) - abajo, recto);
p.gesto(a(P2, 24.3), a(P2, 24.8), 'reverb/level', 0).gesto(a(P2, 24.2), a(P2, 24.8), 'eco/level', 0).gesto(a(P2, 24.2), a(P2, 24.8), 'salida/1/level', 0).gesto(a(P2, 24.3), a(P2, 24.8), 'salida/6/level', 0);

// ── 3. El latido ────────────────────────────────────────────────────────────
// Cuatro negras de corazón, el tema a golpes, y veinte de remolino, que es lo que se come el reloj al acelerarse
const REMOLINO = sube([...TEMA, ...TEMA].map((x, i) => ({ b: 28 + i * 0.25, n: x.n + (i > 14 ? 12 : 0), d: 0.25 })), 0);
const BAJO = [{ b: 0, n: midi('do3'), d: 4 }, ...en(TEMA, 4), ...REMOLINO, ...en(REMOLINO, 7.5)];
const LARGO = 43 * 4;
const GOLPES = [7, 3, 5.4, 3.6, 6, 3, 6.4, 4, 5.6, 3.4, 6.2, 4.8];   // un compás, en voltios
const fuerza = Array.from({ length: LARGO }, (_, i) => i < 16 ? 0 : i < 112 ? GOLPES[(i - 16) % 12] : 6.6);
const tictac = Array.from({ length: LARGO }, (_, i) => i < 40 ? 0 : i < 112 ? [0, 3, 4.5, 0, 6.5, 2, 4, 5, 3, 0, 6, 4][(i - 16) % 12] : 5.5);
const corazon = Array.from({ length: LARGO }, (_, i) => i < 112 && [0, 3].includes(i % 12) ? 'x' : i >= 112 && i % 4 === 0 ? 'x' : '.').join('');
p.parte(a(P3, 0));
p.grabar(33.5, { A: pistaDe(sube(BAJO, 12), { largo: LARGO }), D: fuerza, E: tictac, llaves: { 3: corazon } });
p.poner(34.6, {
  ...de('secuenciador', { voltageA: PISTA, voltageD: 9, voltageE: 9, key3: 5 }),
  ...de('osc/3', { frequency: hz(DO2 / 2), pulseLevel: 1, pulseWidth: 0.3 }), ...de('osc/2', { frequency: hz(DO2 * 1.004), sawtoothLevel: 0.8 }),
  ...de('osc/4', { frequency: hz(50), sineLevel: 1 }), ...de('env/3', { mode: 2, delay: 0, attack: 0, decay: 5.5, sustain: 0, release: 5.5, envelopeLevel: 0.7, signalLevel: 9 }),
  ...de('hp/1', { frequency: filtro(6000), response: 5, level: 10 }), 'ruido/2/level': 10, ...de('osc/10', { frequency: hz(4), sineLevel: 0 }),
  ...Object.fromEntries([1, 2, 3, 4, 5, 6, 7, 8].map(n => [`octava/${n}`, n < 3 ? 7 : 3])), ...canal(2, 3.12, 0), ...canal(5, 8.68, 0), ...canal(7, 3.45, 0.5)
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
p.gesto(a(P3, 16), a(P3, 28), 'hp/1/frequency', filtro(9000)).gesto(a(P3, 14), a(P3, 24), 'osc/3/pulseWidth', 0.8);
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
  ...de('osc/10', { frequency: hz(DO2 * 3.5), sineLevel: 0.45 }), ...de('azar', { mean: -1, variance: 2, voltage1: 5, voltage2: 3, key: 3 }),
  ...de('eco', { delay: 7.5, mix: 7, feedback: 6.5, level: 8 }), ...de('reverb', { level: 7 }), ...de('osc/5', { frequency: hz(1.5 * DO2) }), ...de('osc/6', { frequency: hz(2.5 * DO2) }),
  ...de('lp/1', { frequency: filtro(300), response: 5, level: 7 }), ...de('env/2', { decay: 8, release: 8 }), ...de('osc/12', { frequency: lento(0.5), sineLevel: 0.9 }),
  ...canal(5, 3.5, -0.2), ...canal(3, 8.55, -1), ...canal(4, 8.55, 1), ...canal(6, 9.15, 0.2), ...canal(8, 8.65, 0), 'salida/1/power': false
});
p.pin(52.74, 'control', 'secuenciador/voltageC', 'osc/8/frequency').pin(52.76, 'control', 'secuenciador/voltageC', 'osc/7/frequency').pin(52.78, 'control', 'secuenciador/voltageC', 'osc/10/frequency').pin(52.8, 'control', 'osc/10/sineSaw', 'osc/8/frequency').pin(52.82, 'control', 'osc/10/sineSaw', 'osc/7/frequency', 'CYAN')
  .pin(52.84, 'control', 'secuenciador/voltageD', 'salida/5/level').pin(52.86, 'audio', 'osc/8/sineSaw', 'salida/5').pin(52.88, 'audio', 'osc/7/sineSaw', 'salida/5').pin(52.9, 'audio', 'salida/5', 'eco').pin(52.92, 'audio', 'eco', 'salida/3').pin(52.94, 'audio', 'eco', 'salida/4')
  .pin(52.96, 'control', 'secuenciador/voltageF', 'osc/5/frequency').pin(52.98, 'control', 'secuenciador/voltageF', 'osc/6/frequency').pin(53, 'control', 'secuenciador/key4', 'env/2/key')
  .pin(53.02, 'control', 'secuenciador/voltageF', 'osc/9/frequency').pin(53.04, 'audio', 'osc/9/sineSaw', 'lp/1').pin(53.06, 'audio', 'lp/1', 'salida/8').pin(53.08, 'control', 'azar/voltage1', 'lp/1/frequency', 'CYAN');
p.arrancar(a(P4, 0), P4.ppm);
// El azar: el color del cristal y lo largo del eco no se repiten
p.pin(a(P4, 6), 'control', 'azar/voltage2', 'eco/delay', 'PURPLE').pin(a(P4, 9), 'control', 'azar/voltage1', 'osc/10/frequency', 'PURPLE');
p.gesto(a(P4, 3), a(P4, 14), 'osc/10/sineLevel', 1).gesto(a(P4, 8), a(P4, 20), 'eco/feedback', 7).gesto(a(P4, 10), a(P4, 23), 'osc/12/frequency', lento(5)).gesto(a(P4, 6), a(P4, 22), 'lp/1/frequency', filtro(1400)).gesto(a(P4, 12), a(P4, 23), 'osc/7/triangleLevel', 0.8).gesto(a(P4, 2), a(P4, 20), 'osc/6/frequency', hz(4.1 * DO2));
// Se la traga el aire, en medio segundo
for (const [c, hasta] of [[3, 7], [4, 7], [5, 1.5], [6, 7], [8, 6.5]]) p.gesto(a(P4, 23.1), a(P4, 23.85), `salida/${c}/level`, hasta, recto);
p.gesto(a(P4, 23), a(P4, 23.9), 'lp/1/frequency', filtro(6000), recto);

// ── 5. El rugido ────────────────────────────────────────────────────────────
// Un solo giro del mando del reloj lo acelera de punta a punta. El tema dos veces, y otra a la mitad que se queda en la sensible
const P5 = acelera(a(P4, 24), 138, 206, 64), S5 = P5.s;
const MITAD = TEMA.slice(0, 11).map(x => ({ b: x.b / 2, n: x.n, d: x.d / 2 }));
export const GRITO = [...TEMA, ...en(TEMA, 24), ...en(MITAD, 48)];
// La segunda vez, a saltos de octava
const SALTA = GRITO.flatMap(({ b, n, d }) => b < 24 || b >= 55.5 ? [{ b, n, d }] : Array.from({ length: d * 4 }, (_, i) => ({ b: b + i / 4, n: n + [0, 12, 0, 12, 24, 12][i % 6], d: 0.25 })));
// Los arpegios: como son; una octava arriba los agudos; y sobre la sensible, una escalera
const SOBRE_SI = 'si3 sol4 re5 fa5 re4 si4 fa5 sol5 fa4 re5 sol5 si5 sol4 fa5 si5 re6'.split(' ').map(midi);
const DEPRISA = [...ARPEGIOS, ...en(ARPEGIOS.map(x => ({ ...x, n: x.n + (x.n < 72 ? 12 : 0) })), 24), ...en(ARPEGIOS.filter(x => x.b < 7.5), 48), ...Array.from({ length: 34 }, (_, i) => ({ b: 55.5 + i / 4, n: SOBRE_SI[i % 16], d: 0.25 }))];
const L5 = 256, lleno = (f) => Array.from({ length: L5 }, (_, i) => f(i / 4, i));
p.parte(S5);
// Lo que no suena en la nube se prepara durante la nube
p.despejaDe(62, ['osc/2', 'osc/3', 'osc/4', 'env/3', 'env/1', 'hp/1', 'ruido/2', 'ruido/1', 'osc/1', 'secuenciador/voltageE', 'octava', 'salida/7']);
p.poner(62.6, {
  ...de('osc/2', { frequency: hz(DO2), sawtoothLevel: 0.9 }), ...de('osc/3', { frequency: hz(DO2 / 2), pulseLevel: 1, pulseWidth: 0.35 }), ...de('osc/4', { frequency: hz(56), sineLevel: 1 }),
  ...de('osc/11', { range: 'hi', frequency: hz(31), sineLevel: 0.1 }), ...de('lp/2', { frequency: filtro(450), response: 6.2, level: 8 }), ...de('lp/4', { frequency: filtro(90), response: 1, level: 10 }),
  ...de('ruido/1', { colour: 5, level: 10 }), ...de('ruido/2', { colour: 9, level: 10 }), ...de('anillo/2', { level: 9 }), ...de('anillo/3', { level: 8.5 }),
  ...de('env/3', { decay: 5.5, release: 5.5, envelopeLevel: 0.6, signalLevel: 9 }), ...de('seguidor/1', { level: 4.1 }), ...de('seguidor/2', { level: 5.7 }),
  ...de('hp/1', { frequency: filtro(5200), response: 4, level: 10 }), ...canal(1, 0, 0.9), ...canal(2, 0, 0), ...canal(7, 0, -0.4),
  ...Object.fromEntries(BOCA.a.map((x, k) => [`octava/${k + 1}`, x]))
});
p.pines(63, [
  ['control', 'secuenciador/voltageA', 'osc/2/frequency'], ['control', 'secuenciador/voltageA', 'osc/3/frequency'], ['control', 'osc/11/sineSaw', 'osc/2/frequency'], ['control', 'osc/11/sineSaw', 'osc/3/frequency'],
  ['audio', 'osc/2/sineSaw', 'lp/2'], ['audio', 'osc/3/triPulse', 'lp/2', 'CYAN'], ['audio', 'osc/3/triPulse', 'octava'], ['audio', 'octava', 'salida/2'],
  ['audio', 'ruido/1', 'lp/4'], ['audio', 'lp/4', 'anillo/2/a'], ['audio', 'osc/7/triPulse', 'anillo/2/b'], ['audio', 'osc/8/sineSaw', 'anillo/2/b'],
  ['audio', 'osc/8/sineSaw', 'anillo/3/a'], ['audio', 'osc/3/triPulse', 'anillo/3/b'], ['audio', 'anillo/3', 'salida/1'],
  ['audio', 'osc/4/sineSaw', 'env/3'], ['control', 'env/3', 'osc/4/frequency'], ['audio', 'env/3', 'seguidor/1'], ['audio', 'anillo/2', 'seguidor/2'], ['control', 'seguidor/2', 'lp/2/frequency'],
  ['audio', 'ruido/2', 'hp/1'], ['audio', 'hp/1', 'salida/7']
], 0.1);
// El segundo de aire antes del golpe: lo que era de la nube cambia de manos
let t = S5 - 0.1;
p.grabar(t, {
  A: pistaDe(sube(SALTA, 12), { largo: L5 }), C: pistaDe(DEPRISA, { largo: L5 }), F: pistaDe(sube(GRITO, 12), { largo: L5 }),
  D: lleno((b, i) => b >= 55.5 ? 5.2 + (b - 55.5) * 0.04 : [6.1, 5.2, 5.7, 5.4][i % 4] + (b >= 24 ? 0.3 : 0)),
  E: lleno((b, i) => b >= 55.5 ? 4 + (b - 55.5) * 0.3 : (b < 24 ? [6.5, 0, 3, 0, 4.5, 0, 3, 3.6] : [6.5, 3, 4.5, 3.5, 6, 3.3, 5, 4])[i % 8]),
  llaves: {
    3: lleno((b, i) => (b < 24 ? [0, 3, 6, 10].includes(i % 12) : b < 48 ? i % 4 === 0 || i % 12 === 10 : b < 55.5 ? i % 2 === 0 : i % 4 === 0) ? 'x' : '.').join(''),
    4: lleno((b) => GRITO.some(x => x.b === b) || b > 56 && b % 1 === 0 ? 'x' : '.').join('')
  }
});
p.poner(t + 0.02, {
  'secuenciador/key3': 5, 'secuenciador/voltageA': PISTA, ...de('osc/9', { frequency: hz(DO2 / 2), sawtoothLevel: 1 }), ...de('osc/8', { frequency: hz(DO2), sineLevel: 1 }), ...de('osc/10', { frequency: hz(DO2 * 1.41), sineLevel: 0.6 }),
  ...de('env/2', { decay: 6.4, release: 6.4 }), ...de('osc/5', { frequency: hz(1.5 * DO2) }), ...de('osc/6', { frequency: hz(3.5 * DO2) }), ...de('anillo/1', { level: 7 }),
  ...de('lp/3', { frequency: filtro(DO2 * 4) - 0.005, response: 9.2, level: 8 }), ...de('eco', { delay: 5.2, feedback: 6.8, mix: 7, level: 8 }), ...de('reverb', { mix: 6, level: 8 }), ...de('osc/12', { frequency: lento(6) })
});
p.quita(t + 0.03, 'audio', 'osc/8/sineSaw', 'salida/5').quita(t + 0.035, 'audio', 'osc/7/sineSaw', 'salida/5').quita(t + 0.04, 'audio', 'osc/9/sineSaw', 'lp/1').quita(t + 0.045, 'audio', 'lp/1', 'salida/8').quita(t + 0.05, 'control', 'azar/voltage2', 'eco/delay').quita(t + 0.052, 'audio', 'eco', 'salida/4');
p.pines(t + 0.055, [['audio', 'lp/2', 'salida/4'], ['control', 'seguidor/1', 'salida/4/level'], ['audio', 'anillo/2', 'salida/5'], ['audio', 'env/3', 'salida/8'], ['audio', 'osc/9/sineSaw', 'lp/2'], ['control', 'secuenciador/key3', 'env/3/key'], ['control', 'secuenciador/voltageE', 'salida/7/level'], ['control', 'seguidor/1', 'salida/2/level'],
  ['control', 'secuenciador/voltageF', 'lp/3/frequency'], ['audio', 'lp/3', 'salida/6'], ['audio', 'lp/3', 'reverb', 'CYAN']], 0.004);
p.boton(S5 - 0.08, 'stop').arrancar(S5, P5.p0);   // sin pararlo antes, sale con una negra de adelanto
p.gesto(S5 + 0.02, P5.fin, 'secuenciador/clockRate', reloj(P5.p1), recto);
// Crece por dentro hasta el corte: entra el tema, a dos lados, con sitio alrededor; cada vuelta trae más, y la última, todo.
// Canal: a qué lado, y el nivel al entrar y al acabar la primera vuelta, la segunda, la de la mitad y el grito
const CRECE = { 1: [1, 8.3, 8.8, 9.15, 9.35, 9.4], 2: [-0.35, 9.15, 9.25, 9.4, 9.45, 9.1], 3: [1, 8.1, 8.4, 8.65, 8.6, 8.25], 4: [0.35, 9.9, 9.9, 10, 10, 10], 5: [-1, 3.9, 4.2, 4.3, 4.3, 4.3], 6: [0.1, 9.05, 9.2, 9.5, 9.65, 9.75], 7: [-0.6, 3.1, 3.4, 3.6, 3.65, 3.6], 8: [0, 8.55, 8.55, 8.55, 8.4, 8.1] };
for (const [c, [pan, ...n]] of Object.entries(CRECE)) {
  p.poner(S5 - 0.01, canal(+c, n[0], pan));
  [[1, 22], [24, 46], [48, 54], [55.5, 63.5]].forEach(([b, z], i) => p.gesto(P5(b), P5(z), `salida/${c}/level`, n[i + 1]));
}
const entre = (x) => Math.max(0, Math.min(10, x));
// La boca, a gritos: una vocal por nota del tema
GRITO.forEach(({ b }, i) => BOCA['aeoaieaoaieaoea'[i % 15]].forEach((x, k) => { const s = P5(b); if (i) p.gesto(s, s + 0.08, `octava/${k + 1}`, entre(k < 3 ? x - [9, 3, 1.5][k] : x + (b >= 24 ? 1 : 0))); }));   // sin lo más grave, que gasta nivel y no se oye
// De dónde a dónde: el filtro se abre, el ruido se ensancha, el gruñido se hace chirrido, todo gira más deprisa
p.gesto(P5(2), P5(22), 'lp/2/frequency', filtro(900)).gesto(P5(24), P5(47), 'lp/2/frequency', filtro(2400)).gesto(P5(48), P5(63), 'lp/2/frequency', filtro(8000));
p.gesto(P5(6), P5(24), 'lp/4/frequency', filtro(200)).gesto(P5(24), P5(48), 'lp/4/frequency', filtro(700)).gesto(P5(55), P5(63), 'lp/4/frequency', filtro(4000));
p.gesto(P5(12), P5(30), 'osc/11/frequency', hz(66)).gesto(P5(36), P5(62), 'osc/11/frequency', hz(247)).gesto(P5(24), P5(46), 'osc/11/sineLevel', 0.3).gesto(P5(55), P5(62), 'osc/11/sineLevel', 0.9);
p.gesto(P5(10), P5(40), 'osc/12/frequency', lento(11)).gesto(P5(24), P5(50), 'eco/feedback', 7.4).gesto(P5(54), P5(62), 'eco/feedback', 8).gesto(P5(54), P5(63.5), 'eco/delay', 2.5);
p.gesto(P5(14), P5(40), 'osc/6/frequency', hz(5.5 * DO2)).gesto(P5(30), P5(60), 'osc/5/frequency', hz(2.9 * DO2));
p.gesto(P5(55), P5(59), 'seguidor/1/level', 4.7);
// Sobre la sensible, el silbido sube dos octavas, y todo con él
p.gesto(P5(56), P5(63.6), 'lp/3/frequency', filtro(DO2 * 16), recto);

// ── 6. Nada ─────────────────────────────────────────────────────────────────
const S6 = P5(64);
p.parte(S6 + 0.01).poner(S6, { 'salida/1/power': false, 'salida/2/power': false, 'salida/3/power': false, 'salida/4/power': false, 'salida/5/power': false, 'salida/7/power': false, 'salida/8/power': false });
p.quita(S6, 'audio', 'lp/3', 'salida/6').quita(S6, 'audio', 'lp/3', 'reverb').quita(S6, 'audio', 'env/2', 'salida/6').quita(S6, 'audio', 'env/2', 'reverb').boton(S6, 'stop');
const COLA = [['audio', 'reverb', 'salida/6']];
p.poner(S6 + 0.1, { 'eco/level': 0, 'eco/feedback': 0 });
t = p.despeja(S6 + 0.2, COLA);

// ── 7. El hielo ─────────────────────────────────────────────────────────────
// Cada nota del tema, un oscilador quieto; el que se mueve lo hace con la mano, tan despacio que no se ve
const S7 = S6 + 4.6, F7 = 28;
p.parte(S7);
const H = (n) => hz(hercios(midi(n)));
p.poner(t + 0.1, {
  ...de('osc/9', { frequency: H('do3'), sineLevel: 0.8, sawtoothLevel: 0.5 }), ...de('osc/4', { frequency: H('fa3'), sineLevel: 0, triangleLevel: 0.9 }), ...de('osc/5', { frequency: H('la-3'), sineLevel: 0, sawtoothLevel: 0.5 }),
  ...de('osc/6', { frequency: H('si3'), sineLevel: 0, sawtoothLevel: 0.5 }), ...de('osc/8', { frequency: H('re4'), sineLevel: 0, sawtoothLevel: 0.45 }), ...de('osc/7', { frequency: H('mi-4'), sineLevel: 0, triangleLevel: 0, sawtoothLevel: 0.45 }),
  ...de('osc/1', { frequency: hz(hercios(midi('sol3')) * 1.003), sineLevel: 0, sawtoothLevel: 0.45 }), ...de('osc/2', { frequency: H('fa5'), sineLevel: 0.7, sawtoothLevel: 0, pulseLevel: 0.5, pulseWidth: 0.3 }), ...de('osc/3', { frequency: H('la-5'), sineLevel: 0.7, pulseLevel: 0.5, pulseWidth: 0.4 }),
  ...de('osc/10', { range: 'lo', frequency: lento(0.07), sineLevel: 0.7 }), ...de('osc/11', { range: 'lo', frequency: lento(0.11), sineLevel: 0.8 }), ...de('osc/12', { range: 'lo', frequency: lento(0.17), sineLevel: 0.7 }),
  ...de('lp/1', { frequency: filtro(300), response: 5.5, level: 8 }), ...de('lp/2', { frequency: filtro(900), response: 5.5, level: 8 }), ...de('lp/3', { frequency: filtro(1900), response: 8, level: 8 }), ...de('lp/4', { frequency: filtro(2600), response: 8, level: 8 }),
  ...de('env/1', { mode: 3, delay: 0, attack: 0, decay: 4.4, sustain: 0, release: 4.4, signalLevel: 9 }), ...de('env/3', { mode: 3, delay: 5, attack: 0, decay: 5, sustain: 0, release: 5, signalLevel: 9 }), ...de('ruido/1', { colour: 5, level: 9 }), ...de('azar', { mean: -2.2, variance: 3, voltage1: 7, voltage2: 7, key: 4 }),
  ...de('eco', { delay: 8, feedback: 6.3, mix: 6, level: 7 }), ...de('reverb', { mix: 7, level: 8 }), ...de('invertor', { gain: -5 }),
  ...Object.fromEntries([1, 2, 3, 4, 5, 6, 7, 8].map(k => [`octava/${k}`, 0])), ...de('hp/2', { frequency: filtro(12000), response: 6, level: 9 }),
  ...canal(1, 0, -0.6), ...canal(2, 0, 0.6), ...canal(3, 0, -1), ...canal(4, 0, 1), ...canal(5, 0, 0), ...canal(7, 0, -0.3), ...canal(8, 0, 0.4)
});
p.pines(t + 0.15, [
  ['audio', 'osc/5/sineSaw', 'lp/1'], ['audio', 'osc/8/sineSaw', 'lp/1'], ['audio', 'osc/1/sineSaw', 'lp/1'], ['audio', 'osc/4/triPulse', 'lp/1'], ['audio', 'lp/1', 'salida/3'],
  ['audio', 'osc/6/sineSaw', 'lp/2'], ['audio', 'osc/7/sineSaw', 'lp/2'], ['audio', 'osc/1/sineSaw', 'lp/2'], ['audio', 'osc/4/triPulse', 'lp/2', 'CYAN'], ['audio', 'lp/2', 'salida/4'],
  ['audio', 'osc/9/sineSaw', 'salida/5'], ['audio', 'osc/2/sineSaw', 'salida/1'], ['audio', 'osc/3/sineSaw', 'salida/2'], ['control', 'osc/10/sineSaw', 'salida/3/level', 'PURPLE'],
  // los filtros y los agudos respiran, cada lado al revés del otro
  ['control', 'osc/11/sineSaw', 'lp/1/frequency', 'CYAN'], ['control', 'osc/12/sineSaw', 'lp/2/frequency', 'CYAN'], ['control', 'osc/12/sineSaw', 'salida/1/level', 'PURPLE'], ['control', 'osc/12/sineSaw', 'invertor'], ['control', 'invertor', 'salida/2/level', 'PURPLE'],
  // la luz: lo de arriba de las mismas notas, por el banco a un lado y por un paso alto al otro
  ...[5, 6, 7, 8].map(o => ['audio', `osc/${o}/sineSaw`, 'octava']), ['audio', 'octava', 'salida/1'], ...['osc/2/triPulse', 'osc/3/triPulse', 'osc/6/sineSaw', 'osc/7/sineSaw', 'osc/1/sineSaw'].map(o => ['audio', o, 'hp/2']), ['audio', 'hp/2', 'salida/2'],
  // el hielo cruje cuando quiere
  ['control', 'azar/key', 'env/1/key'], ['control', 'azar/voltage1', 'lp/3/frequency', 'CYAN'], ['control', 'azar/voltage2', 'lp/4/frequency', 'CYAN'], ['control', 'azar/key', 'env/3/key'], ['audio', 'ruido/1', 'lp/3'], ['audio', 'ruido/1', 'lp/4'], ['audio', 'lp/3', 'env/1'], ['audio', 'lp/4', 'env/3'],
  ['audio', 'env/1', 'salida/7'], ['audio', 'env/3', 'salida/8'], ['audio', 'env/1', 'eco'], ['audio', 'env/3', 'eco'], ['audio', 'eco', 'salida/6'], ['audio', 'salida/1', 'reverb'], ['audio', 'salida/2', 'reverb']
], 0.03);
const h = (x) => S7 + x;
p.gesto(h(-2), h(-0.5), 'salida/6/level', 8.8);
// Entran como se hiela un charco: primero el borde
p.gesto(h(-1.6), h(1.4), 'salida/1/level', 9.05).gesto(h(0.6), h(5), 'salida/2/level', 8.95).gesto(h(1), h(6.5), 'salida/3/level', 9.1).gesto(h(2), h(8), 'salida/4/level', 9).gesto(h(0), h(1.5), 'salida/7/level', 9).gesto(h(0), h(1.5), 'salida/8/level', 9);
p.gesto(h(4), h(16), 'lp/1/frequency', filtro(900)).gesto(h(3), h(13), 'lp/2/frequency', filtro(450)).gesto(h(13), h(23), 'lp/2/frequency', filtro(1700)).gesto(h(17), h(25), 'lp/1/frequency', filtro(1300));
// La luz aparece y se va, dos veces, cruzándose de lado; la tercera es la del do mayor, y se queda
for (const [k, x, z, n] of [[5, 2, 6, 7], [6, 4, 7, 9], [7, 5, 8, 9], [8, 6, 9, 8], [8, 9, 11, 0], [7, 9.5, 12, 2], [6, 10, 13, 3], [6, 15, 18, 8], [7, 16, 18.5, 7], [7, 19, 21, 3], [5, 21, 24.5, 9], [6, 21, 24.5, 10], [7, 21.5, 24.8, 10], [8, 22, 25, 9]]) p.gesto(h(x), h(z), `octava/${k}`, n);
for (const [x, z, f] of [[6, 11, 1800], [12, 15, 9000], [18, 20.5, 3500], [21, 24.8, 1300]]) p.gesto(h(x), h(z), 'hp/2/frequency', filtro(f));
p.gesto(h(21), h(24.8), 'osc/7/sawtoothLevel', 0.65).gesto(h(21), h(24.8), 'osc/2/sineLevel', 0.9);
// Y se sueltan, una a una. La tercera, la última: del menor al mayor
const SUELTA = [[7, 11, 'osc/2', 'mi5'], [9.5, 13.5, 'osc/5', 'sol3'], [12, 16.5, 'osc/3', 'sol5'], [13.5, 17, 'osc/4', 'mi3'], [15, 19, 'osc/8', 'do4'], [18.5, 22, 'osc/6', 'do4'], [20.5, 24.5, 'osc/7', 'mi4']];
export const ACORDE = SUELTA.map(([, , o, n]) => [o, n]);
for (const [x, z, o, n] of SUELTA) p.gesto(h(x), h(z), `${o}/frequency`, H(n));
// El do que faltaba desde el corte
p.gesto(h(15), h(20), 'salida/5/level', 9.5).gesto(h(20.6), h(23.8), 'osc/9/frequency', H('do2'));
p.gesto(h(22), h(26), 'osc/11/frequency', lento(0.3)).gesto(h(22), h(25), 'osc/12/frequency', lento(0.45));

// ── 8. El soplo, otra vez ───────────────────────────────────────────────────
const P8 = { s: S7 + F7, ppm: 74 };
p.parte(a(P8, 0));
p.gesto(h(25.5), h(27.5), 'salida/7/level', 0).gesto(h(25.5), h(27.5), 'salida/8/level', 0);
t = h(27.55);
for (const x of [['audio', 'env/1', 'salida/7'], ['audio', 'env/3', 'salida/8'], ['audio', 'env/1', 'eco'], ['audio', 'env/3', 'eco'], ['control', 'azar/voltage1', 'lp/3/frequency'], ['control', 'azar/voltage2', 'lp/4/frequency'], ['audio', 'lp/3', 'env/1'], ['audio', 'lp/4', 'env/3'], ['control', 'azar/key', 'env/1/key'], ['control', 'azar/key', 'env/3/key']]) p.quita(t += 0.012, ...x);
p.poner(t, { ...de('lp/3', { frequency: CANTA, response: 9.1, level: 7 }), ...de('lp/4', { frequency: CANTA_BAJO, response: 8.9, level: 7 }), 'ruido/1/level': 4, ...de('slew/1', { rate: 3 }), ...de('slew/2', { rate: 5 }), 'salida/7/pan': -0.8, 'salida/8/pan': 0.8 });
p.pines(t + 0.02, [['control', 'teclado/upper/pitch', 'slew/1'], ['control', 'teclado/upper/pitch', 'slew/2'], ['control', 'slew/1', 'lp/3/frequency'], ['control', 'slew/2', 'lp/4/frequency'], ['audio', 'lp/3', 'salida/7'], ['audio', 'lp/4', 'salida/8'], ['audio', 'lp/3', 'reverb', 'CYAN']]);
p.notas('upper', sube(TEMA.slice(0, 14), 12), P8, { corta: 0 });
p.gesto(a(P8, -0.3), a(P8, 1.2), 'salida/7/level', 9.4).gesto(a(P8, 0.3), a(P8, 2.5), 'salida/8/level', 9);
// El hielo se va: primero la tercera, y lo último el do
p.gesto(a(P8, -1), a(P8, 3), 'osc/7/sawtoothLevel', 0).gesto(a(P8, -1), a(P8, 3), 'osc/4/triangleLevel', 0).gesto(a(P8, -1), a(P8, 3), 'osc/2/sineLevel', 0);
p.gesto(a(P8, 1), a(P8, 6), 'salida/1/level', 0).gesto(a(P8, 2), a(P8, 7), 'salida/2/level', 0).gesto(a(P8, 2), a(P8, 10), 'salida/4/level', 0).gesto(a(P8, 3), a(P8, 11), 'salida/3/level', 0).gesto(a(P8, 6), a(P8, 14), 'salida/5/level', 0);
// De la nota al aire: la 1, al revés
p.gesto(a(P8, 9), a(P8, 16), 'lp/4/response', 5).gesto(a(P8, 10), a(P8, 19), 'lp/3/response', 5.5).gesto(a(P8, 16), a(P8, 21), 'lp/4/response', 3).gesto(a(P8, 19), a(P8, 21.5), 'lp/3/response', 3).gesto(a(P8, 9), a(P8, 17), 'ruido/1/level', 8).gesto(a(P8, 11.5), a(P8, 20), 'lp/3/frequency', CANTA + 0.018).gesto(a(P8, 10), a(P8, 17.5), 'lp/4/frequency', CANTA_BAJO + 0.018);
for (const [b, alto, bajo] of [[3, 9.45, 8.8], [6, 9.45, 8.7], [9, 9.55, 8.7], [12, 9.7, 8.8], [15, 9.8, 8.7]]) for (const [c, x] of [[7, 0], [8, 0.4]]) p.gesto(a(P8, b) + x, a(P8, b + 1.5) + x, `salida/${c}/level`, alto).gesto(a(P8, b + 1.6) + x, a(P8, b + 2.8) + x, `salida/${c}/level`, bajo);
p.gesto(a(P8, 19), a(P8, 21.8), 'salida/7/level', 0).gesto(a(P8, 19.4), a(P8, 21.9), 'salida/8/level', 0);
// El golpe del principio, que es la última nota
t = p.despeja(a(P8, 14.5), [...COLA, ['audio', 'lp/3', 'salida/7'], ['audio', 'lp/4', 'salida/8'], ['control', 'teclado/upper/pitch', 'slew/1'], ['control', 'teclado/upper/pitch', 'slew/2'], ['control', 'slew/1', 'lp/3/frequency'], ['control', 'slew/2', 'lp/4/frequency'], ['audio', 'ruido/1', 'lp/3'], ['audio', 'ruido/1', 'lp/4']], 0.03);
p.poner(t, { ...de('osc/5', { frequency: hz(0.88 * DO2), sineLevel: 1, sawtoothLevel: 0 }), ...de('osc/6', { frequency: hz(1.88 * DO2), sineLevel: 1, sawtoothLevel: 0 }), ...de('anillo/1', { level: 8 }), ...de('env/2', { decay: 8.4, release: 8.4 }), ...de('reverb', { mix: 5, level: 8 }), ...canal(6, 9.3, 0), 'eco/level': 0,
  ...de('osc/7', { frequency: hz(BRILLO[0]), pulseLevel: 1, pulseWidth: 0.5, sawtoothLevel: 0 }), ...de('osc/8', { frequency: hz(BRILLO[1]), pulseLevel: 1, pulseWidth: 0.5, sawtoothLevel: 0 }), ...de('anillo/2', { level: 9 }), ...de('env/1', { mode: 2, decay: 7.4, release: 7.4 }), ...canal(2, 8.75, -0.4) });
p.pines(t + 0.1, [['control', 'teclado/lower/pitch', 'osc/5/frequency'], ['control', 'teclado/lower/pitch', 'osc/6/frequency'], ['control', 'teclado/lower/gate', 'env/2/key'], ['audio', 'osc/5/sineSaw', 'anillo/1/a'], ['audio', 'osc/6/sineSaw', 'anillo/1/b'], ['audio', 'anillo/1', 'env/2'], ['audio', 'env/2', 'reverb'], ['audio', 'env/2', 'salida/6'], ...METAL], 0.04);
const ULTIMA = a(P8, 22);
p.notas('lower', [{ b: 0, n: midi('do3'), d: 0.8 }], { s: ULTIMA, ppm: 60 });
p.gesto(ULTIMA + 4, ULTIMA + 6.5, 'salida/6/level', 0);
export const FIN = ULTIMA + 6.5;
for (const c of [1, 2, 3, 4, 5, 6, 7, 8]) p.poner(FIN + 0.02 * c, { [`salida/${c}/power`]: false });

export const PARTES = [0, P2.s, P3.s, P4.s, S5, S6, S7, P8.s];
export { P5, P8 };
export const DURACION = FIN + 0.5;
export default p.sesion({ nombre: 'Sobre un bajo de Bach', fecha: '2027-01-01T12:00:00.000Z', duracion: DURACION });
