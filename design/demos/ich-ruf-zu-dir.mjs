/**
 * «Te llamo»: música electroacústica sobre «Ich ruf zu dir, Herr Jesu Christ», BWV 639. La forma, las dinámicas y de dónde son las
 * notas, en ich-ruf-zu-dir.md. De momento, las tres primeras partes.
 *
 * Tres voces: el canto, un diente de sierra y un soplo que dicen vocales por el banco de octavas (teclado de arriba, env/1);
 * el hilo, gotas (teclado de abajo, env/2); el paso, un corazón (el pulsador de env/3 y el mando de su oscilador).
 */
import { Partitura, canal, de, hz, lento, recto, filtro, frase, hercios, midi } from './partitura.mjs';

// ── Bach ────────────────────────────────────────────────────────────────────
/** El canto, desde la anacrusa (negra −1) hasta el calderón del compás 4. La repetición, igual, desde la negra 15. */
export const CANTO = frase('do5 1, la-4 1,si-4 1,la-4 .75,sol4 .25,fa4 .75,sol4 .25, la-4 .25,si-4 .25,la-4 .25,si-4 .25,si-4 .75,la-4 .125,si-4 .125,do5 1,do5 .75,re-5 .25,' +
  'mi-5 1,re-5 .25,do5 .5,si-4 .25,la-4 1,si-4 .5,do5 .5, re-5 1.25,mi-5 .125,fa5 .125,re-5 .25,do5 .25,do5 1', { b: -1 });
const grupos = (texto, b) => texto.split(',').flatMap((g, k) => g.trim().split(' ').map((n, i) => ({ b: b + k + i / 4, n: midi(n), d: 0.25 })));
const COMUN = 'la-3 do4 fa4 mi4, fa4 do4 la-3 fa3,sol3 si-3 re-4 do4,fa3 la-3 do4 si-3,la-3 fa3 la-3 do4, fa4 mi4 fa4 la-4,sol4 fa4 mi4 fa4,mi4 do4 sol3 si-3,la-3 do4 fa4 la-4,' +
  'sol4 mi-4 la-4 sol4,la-4 mi-4 fa4 fa+4,fa4 re-4 fa4 la-4,sol4 re-4 do4 fa+4, fa4 si-3 re-4 fa4,si-4 la-4 sol4 la-4,';
/** El hilo: las semicorcheas de en medio, las dos veces. */
export const HILO = [...grupos(COMUN + 'sol4 do4 mi4 si-3', -1), ...grupos(COMUN + 'sol4 si-3 la-3 fa4,sol3 re-4 la-3 do4', 15)];
const corcheas = (texto, b) => texto.split(' ').map((n, i) => ({ b: b + i / 2, n: midi(n), d: 0.5 }));
const PEDAL = 'fa2 fa2 fa3 fa3 fa3 mi3 fa3 fa3 fa3 mi-3 re-3 re-3 re-3 re-3 do3 do3 fa3 fa3 do4 do4 do4 do4 do4 do4 si-3 la3 si-3 la-3 sol3 fa3 mi3 ';
/** El paso: las corcheas del pedal, las dos veces. */
export const PASO = [...corcheas(PEDAL + 'do3', -1), ...corcheas(PEDAL + 'fa3 do3 do3', 15)];
const en = (notas, b, sube = 0) => notas.map(x => ({ ...x, b: x.b + b, n: x.n + sube }));

// ── El tiempo ───────────────────────────────────────────────────────────────
// A 46, cediendo en los calderones; la repetición, algo más viva. T(b): el segundo de cada negra
const CERO = 16.3, CALDERON = [6.4, 15, 22.4, 31.5];
const ppm = (b) => (b < 15 ? 46 : 50) * (1 - CALDERON.reduce((a, c) => a + 0.24 * Math.exp(-(((b - c) / 0.8) ** 2)), 0));
const PASOS = 64, tabla = [0];
for (let i = 1; i <= 40 * PASOS; i++) tabla.push(tabla[i - 1] + 60 / ppm(-2 + (i - 0.5) / PASOS) / PASOS);
const crudo = (b) => { const x = (b + 2) * PASOS, i = Math.max(0, Math.min(tabla.length - 2, Math.floor(x))); return tabla[i] + (tabla[i + 1] - tabla[i]) * (x - i); };
export const T = (b) => CERO + crudo(b) - crudo(0);
const LLANO = { s: 0, ppm: 60 };
const alReloj = (notas, tarde = 0) => notas.map(({ b, n, d }) => ({ b: T(b) + tarde, n, d: T(b + d) - T(b) }));

const p = new Partitura('ich-ruf-zu-dir', { faderDelAparato: true });
// Mientras suena, la envolvente tiene la gota doblada: 1,55 semitonos abajo, que es lo que sube al irse. El mando lo compensa
/** La nota del teclado que da 0 V */
export const NOTA_0V = 36;
const voz = (sube) => hz(hercios(NOTA_0V + sube));

// ── La boca ─────────────────────────────────────────────────────────────────
// Qué bandas abre cada vocal (63, 125, 250, 500, 1000, 2000, 4000 y 8000 Hz)
const BOCA = { u: [0, 1, 7.8, 8.5, 4, 0, 0, 0], o: [0, 1, 6.5, 9.5, 7.5, 2, 0, 0], a: [0, 0, 5, 9, 10, 7.5, 5, 2], e: [0, 0, 6.8, 9, 6.5, 9.6, 7.5, 3], i: [0, 1, 7.8, 7.5, 3, 9.6, 9, 5] };
// Una octava arriba la nota ya no cabe en la banda de 250: la misma vocal, con la boca más abierta
const ARRIBA = { u: [0, 0, 5, 9.3, 3, 0, 0, 0], o: [0, 0, 4, 9, 7.5, 1, 0, 0], a: [0, 0, 3, 8.5, 9, 6, 3, 1], e: [0, 0, 4, 8.8, 6, 8.5, 5, 2], i: [0, 0, 5, 9, 2, 8, 7, 3] };
const boca = (s, vocal, tarda = 0.13, cual = BOCA) => cual[vocal].forEach((x, k) => p.gesto(s, s + tarda, `octava/${k + 1}`, x));
/** Toma aire: el soplo solo, que se abre y se corta */
const aire = (s, dura, cuanto) => { boca(s - 0.1, 'u', 0.05); p.puerta(s, 1, dura).gesto(s, s + dura * 0.75, 'ruido/1/level', cuanto, recto).gesto(s + dura * 0.8, s + dura, 'ruido/1/level', 0); boca(s, 'e', dura * 0.9); };

// ── Lo que hay montado ──────────────────────────────────────────────────────
p.parte(0).poner(0, {
  ...de('teclado/upper', { pitchSpread: 9, gateLevel: 5, retrigger: 1 }), ...de('teclado/lower', { pitchSpread: 9, gateLevel: 5, retrigger: 1 }),
  // el canto
  ...de('osc/1', { frequency: voz(-12), sawtoothLevel: 0, sineLevel: 0 }), ...de('ruido/1', { colour: 5, level: 0 }), ...de('slew/1', { rate: 2.5 }), ...de('osc/11', { range: 'lo', frequency: lento(5.1), sineLevel: 0 }),
  ...de('env/1', { mode: 2, delay: 0, attack: 4, decay: 5, sustain: 9, release: 4.6, signalLevel: 9 }), ...Object.fromEntries(BOCA.u.map((x, k) => [`octava/${k + 1}`, x])), ...canal(1, 8.35, 0),
  // el hilo
  ...de('osc/3', { frequency: voz(13.55), sineLevel: 1, sawtoothLevel: 0 }), ...de('env/2', { mode: 2, delay: 0, attack: 2.4, decay: 6.4, sustain: 0, release: 6.4, envelopeLevel: 0.6, signalLevel: 9 }), ...de('invertor', { gain: -5 }), ...canal(3, 0, 0.6),
  // el paso
  ...de('osc/4', { frequency: hz(hercios(41)), sineLevel: 1, sawtoothLevel: 0.2 }), ...de('env/3', { mode: 2, delay: 0, attack: 1.5, decay: 5.5, sustain: 0, release: 5.3, envelopeLevel: 0.5, signalLevel: 10 }), ...canal(5, 0, 0),
  // la distancia
  ...de('reverb', { mix: 10, level: 7 }), ...canal(4, 7.3, -0.3)
});
p.pines(0, [
  ['control', 'teclado/upper/pitch', 'slew/1'], ['control', 'slew/1', 'osc/1/frequency'], ['control', 'osc/11/sineSaw', 'osc/1/frequency', 'PURPLE'], ['control', 'teclado/upper/gate', 'env/1/key'],
  ['audio', 'osc/1/sineSaw', 'octava'], ['audio', 'ruido/1', 'octava'], ['audio', 'octava', 'env/1'], ['audio', 'env/1', 'salida/1'], ['audio', 'env/1', 'reverb', 'PURPLE'],
  ['control', 'teclado/lower/pitch', 'osc/3/frequency'], ['control', 'teclado/lower/gate', 'env/2/key'], ['control', 'env/2', 'invertor'], ['control', 'invertor', 'osc/3/frequency', 'PURPLE'],
  ['audio', 'osc/3/sineSaw', 'env/2'], ['audio', 'env/2', 'salida/3'], ['audio', 'env/2', 'reverb', 'CYAN'],
  ['control', 'env/3', 'osc/4/frequency', 'PURPLE'], ['audio', 'osc/4/sineSaw', 'env/3'], ['audio', 'env/3', 'salida/5'],
  ['audio', 'reverb', 'salida/4']
], 0);

// ── 1. La llamada ───────────────────────────────────────────────────────────
/** Unas notas de voz: [segundo, nota, dura, vocal, cuánto soplo queda]. Empieza en el soplo y se vuelve voz */
const canta = (notas, lleno) => {
  p.notas('upper', notas.map(([b, n, d]) => ({ b, n: midi(n), d })), LLANO, { corta: 0 });
  notas.forEach(([s, , d, v, soplo]) => { boca(s - 0.06, v); p.gesto(s, s + Math.min(0.5, d), 'ruido/1/level', soplo); });
  p.gesto(notas[0][0], notas[0][0] + 0.7, 'osc/1/sawtoothLevel', lleno);
};
const gota = (s, n) => p.notas('lower', [{ b: s, n: midi(n), d: 0.25 }], LLANO);

aire(0.15, 0.85, 8.5);
canta([[1.15, 'do5', 1.25, 'i', 4.5], [2.4, 'la-4', 1.9, 'u', 3.5]], 0.65);
p.gesto(3.3, 4.3, 'osc/1/sawtoothLevel', 0.15).gesto(3.6, 4.5, 'ruido/1/level', 4.6).gesto(4.5, 4.9, 'ruido/1/level', 0);
p.poner(4, { 'salida/3/level': 7.7 });
gota(5.5, 'do5');
aire(6.5, 0.75, 9);
p.poner(6.3, { 'salida/1/level': 8.3 });
canta([[7.35, 'do5', 1.05, 'i', 4], [8.4, 'la-4', 1, 'u', 3.5], [9.4, 'si-4', 1.25, 'u', 3.2], [10.65, 'la-4', 1.6, 'i', 3]], 0.75);
p.gesto(8.6, 9.6, 'osc/11/sineLevel', 0.25).gesto(11.2, 12.2, 'osc/1/sawtoothLevel', 0.2).gesto(11.3, 12.3, 'ruido/1/level', 4.4).gesto(12.3, 12.8, 'ruido/1/level', 0);
gota(11.9, 'la-4'); gota(13, 'fa5'); gota(13.35, 'do5');

// ── 2. El trío ──────────────────────────────────────────────────────────────
p.parte(T(-1));
// La letra, vocal a vocal: «Ich ruf zu dir, Herr Jesu Christ, ich bitt, erhör mein Klagen»; y «verleih mir Gnad zu dieser Frist, lass mich doch nicht verzagen»
const LETRA = [[[-1, 'i'], [0, 'u'], [1, 'u'], [2, 'i'], [3, 'e'], [4, 'e'], [5, 'u'], [6, 'i'], [7, 'i'], [8, 'i'], [9, 'e'], [10, 'o'], [10.9, 'a'], [12, 'a'], [13.25, 'e'], [14, 'e']],
  [[-1, 'e'], [0, 'a'], [1, 'i'], [2, 'a'], [3, 'u'], [4, 'i'], [5, 'e'], [6, 'i'], [7, 'a'], [8, 'i'], [9, 'o'], [10, 'i'], [11, 'e'], [12, 'a'], [13.25, 'e'], [14, 'e']]];
LETRA.forEach((l, k) => l.forEach(([b, v]) => boca(T(b + 16 * k) - 0.05, v, 0.16, k ? ARRIBA : BOCA)));
p.notas('upper', alReloj([...CANTO, ...en(CANTO, 16)], 0.02), LLANO, { corta: 0 });
p.gesto(T(-1), T(-0.5), 'osc/1/sawtoothLevel', 0.8).gesto(T(-1), T(0), 'ruido/1/level', 3);
p.notas('lower', alReloj(HILO), LLANO, { corta: 0.05 });
// Las gotas caen cada una en un sitio, sin azar
HILO.forEach(({ b }, i) => p.poner(T(b) - 0.03, { 'salida/3/pan': [0.75, -0.55, 0.35, -0.85, 0.6, -0.3, 0.9, -0.7][(i * 3 + (i >> 3)) % 8] * (b < 15 ? 1 : 0.6) }));
/** El nivel de un canal, por puntos [negra, nivel] */
const nivel = (canalN, puntos) => puntos.slice(1).forEach(([b, v], i) => p.gesto(Math.max(T(puntos[i][0]), i ? 0 : T(puntos[0][0])), T(b), `salida/${canalN}/level`, v));
// El paso: fuerte, flojo; y la segunda vez, más hondo
const HONDO = { 2: [8.5, 9], 3: [8.8, 9.2] };
PASO.forEach(({ b, n }, i) => {
  const dos = b >= 15, [de0, a0] = HONDO[dos ? 3 : 2], x = dos ? (b - 15) / 17 : (b + 1) / 16, s = T(b);
  p.poner(s - 0.035, { 'osc/4/frequency': hz(hercios(n - (dos && n > 50 ? 12 : 0) - 0.38)), 'salida/5/level': Math.round(1e3 * (de0 + (a0 - de0) * x - (i % 2 ? 0.3 : 0))) / 1e3 }).puerta(s, 3, 0.1);
});
nivel(3, [[-1, 7.5], [5, 8.1], [7, 7.7], [12, 8.35], [14.6, 7.8]]);
nivel(1, [[-1, 8], [0, 8.1], [5, 8.5], [6.6, 7.9], [8.2, 8.6], [12, 8.85], [14.9, 7.9]]);
p.gesto(T(4.3), T(5), 'osc/11/sineLevel', 0.5).gesto(T(6.5), T(7), 'osc/11/sineLevel', 0.2).gesto(T(11), T(12), 'osc/11/sineLevel', 0.55).gesto(T(13.5), T(14), 'osc/11/sineLevel', 0.25);

// ── 3. Bajo el agua ─────────────────────────────────────────────────────────
p.parte(T(15));
// El canto sube su octava y se va: de cerca a su eco
p.poner(T(15) - 0.05, { 'osc/1/frequency': voz(0) }).pin(T(15) - 0.03, 'audio', 'env/1', 'reverb', 'CYAN');
nivel(1, [[15, 8.2], [20, 8], [24, 8], [31.5, 7.6]]);
p.gesto(T(16), T(30), 'salida/1/pan', -0.55).gesto(T(16), T(30), 'salida/4/pan', 0.5);
nivel(4, [[15, 7.9], [24, 8.4], [31.5, 8.3]]);
// Las gotas se pegan y corren
p.poner(T(15) - 0.02, { 'slew/2/rate': 1, 'lp/1/frequency': filtro(700), 'lp/1/response': 3, 'lp/1/level': 8 });
p.pin(T(15) - 0.06, 'control', 'teclado/lower/pitch', 'slew/2').pin(T(15) - 0.05, 'control', 'slew/2', 'osc/3/frequency').quita(T(15) - 0.05, 'control', 'teclado/lower/pitch', 'osc/3/frequency')
  .pin(T(15) - 0.04, 'audio', 'env/2', 'lp/1').pin(T(15) - 0.03, 'audio', 'lp/1', 'salida/3').quita(T(15) - 0.03, 'audio', 'env/2', 'salida/3');
p.gesto(T(16), T(26), 'env/2/sustain', 6.5).gesto(T(16), T(26), 'slew/2/rate', 2.6).gesto(T(16), T(25), 'osc/3/sawtoothLevel', 0.7).gesto(T(17), T(28), 'lp/1/frequency', filtro(2400)).gesto(T(29), T(32), 'lp/1/frequency', filtro(500)).gesto(T(15.2), T(17), 'env/2/envelopeLevel', 0).gesto(T(15.2), T(17), 'osc/3/frequency', voz(11.9)).quita(T(17.1), 'control', 'env/2', 'invertor').quita(T(17.1), 'control', 'invertor', 'osc/3/frequency');
nivel(3, [[15, 8], [22, 8.35], [28, 8.75], [30.5, 8.85], [32.9, 7.5]]);
export const FIN = T(33);
p.gesto(FIN, FIN + 2.5, 'salida/3/level', 0).gesto(FIN, FIN + 1, 'salida/1/level', 0).gesto(FIN + 0.3, FIN + 3, 'salida/4/level', 0);

/** Lo que tiene que sonar, para medir la afinación: [parte, s0, s1, hercios, canal] (afinacion-partitura.py) */
export const SUENA = [
  ...alReloj(CANTO, 0.02).map(({ b, n, d }) => ['2 canto', b, b + d, hercios(n - 12), 1]), ...alReloj(en(CANTO, 16), 0.02).map(({ b, n, d }) => ['3 canto', b, b + d, hercios(n), 1]),
  ...alReloj(HILO).map(({ b, n, d }) => [b < T(15) ? '2 hilo' : '3 hilo', b, b + d, hercios(n + 12), 3]),
  ...PASO.map(({ b, n }) => [b < 15 ? '2 paso' : '3 paso', T(b), T(b + 0.5), hercios(n - (b >= 15 && n > 50 ? 12 : 0)), 5])
];

export default p.sesion({ nombre: 'Te llamo', fecha: '2027-01-01T12:00:00.000Z', duracion: FIN + 3.2 });
