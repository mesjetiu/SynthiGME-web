/**
 * «Te llamo»: música electroacústica sobre «Ich ruf zu dir, Herr Jesu Christ», BWV 639. La forma, las dinámicas y de dónde son las
 * notas, en ich-ruf-zu-dir.md.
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
/** Lo que sigue a las dos llamadas, desde la negra 31: la fe (31), sin aire (47) y el ruego (55). */
const SIGUE = frase('mi-5 1,fa5 1,mi-5 .5,re-5 .125,do5 .125,re-5 .25,do5 .5,si-4 .5,la-4 .5,si-4 .5,do5 1,si-4 1,la-4 .75,- .25, do5 .75,- .25,do5 .75,- .25,do5 1,si-4 1,la-4 1,sol4 2,fa4 1,' +
  'fa4 .75,- .25,la-4 1,sol4 1,fa4 1,fa4 1,mi-4 2.75', { b: 31 });
const HILO_SIGUE = grupos('la-3 do4 si-3 re-4,si-3 re-4 la-4 sol4,la-4 mi-4 re-4 sol4,do4 fa4 la-4 sol4, la-4 mi-4 la-3 fa+4,fa4 la-3 sol3 re-4,do4 la-3 do4 mi-4,sol4 do4 si-3 sol4,' +
  'la3 do4 fa4 sol4,la4 fa4 mi-4 la4,re-4 sol4 la-4 sol4,do4 fa4 sol4 fa4, re-4 fa4 sol4 fa4,mi4 si-3 re-4 do4,la-3 do4 fa4 mi4,fa4 do4 la-3 fa3,' +
  'si-3 fa4 sol4 fa4,si-3 mi-4 fa4 mi-4,do4 mi-4 fa4 mi-4,re4 sol3 si3 re4, sol3 do4 mi-4 re-4,sol3 si-3 re-4 do4,mi-3 la-3 do4 si-3,re-4 si-3 mi-3 re-4,' +
  'fa3 la-3 re-4 do4,fa3 la-3 do4 si-3,fa3 la-3 si-3 la-3,sol3 si-3 re-4 do4, la-3 do4 mi-4 la-4,mi-4 si-4 do5 si-4', 32);
const PASO_SIGUE = corcheas('re-3 re-3 mi-3 mi-3 la-3 mi-3 fa3 re-3 mi-3 do3 re-3 mi-3 la-2 la-2 mi2 mi2 fa2 fa2 fa3 fa3 fa3 mi-3 fa3 re-3 si-2 sol2 do3 do3 re-3 re-3 re-3 re-3 ' +
  're3 re3 mi-3 mi-3 la2 la2 si2 si2 do3 do3 si-2 si-2 la-2 la-2 sol2 sol2 fa2 fa2 mi-2 mi-2 re2 re2 mi-2 mi-2 la-2 la-2 fa+2 fa+2', 32);
const entre = (notas, b0, b1) => notas.filter(({ b }) => b >= b0 && b < b1);
const en = (notas, b, sube = 0) => notas.map(x => ({ ...x, b: x.b + b, n: x.n + sube }));

// ── El tiempo ───────────────────────────────────────────────────────────────
// A 46, cediendo en los calderones; la repetición, algo más viva; la fe se ensancha, el bajo cromático casi se para y el ruego empuja
// hasta el do. T(b): el segundo de cada negra
const LUEGO = [[33, 50], [36, 45], [43, 43], [45, 33], [46, 35], [47.5, 24], [50, 20], [54, 18.5], [55, 17.5], [56, 18.5], [58, 20.5], [60, 24], [61, 28], [80, 28]];
const luego = (b) => { const i = LUEGO.findIndex(([x]) => x > b), [x0, y0] = LUEGO[i - 1], [x1, y1] = LUEGO[i]; return y0 + (y1 - y0) * (b - x0) / (x1 - x0); };
const CERO = 16.3, CALDERON = [6.4, 15, 22.4, 31.5];
const ppm = (b) => b > 33 ? luego(b) : (b < 15 ? 46 : 50) * (1 - CALDERON.reduce((a, c) => a + 0.24 * Math.exp(-(((b - c) / 0.8) ** 2)), 0));
const PASOS = 64, tabla = [0];
for (let i = 1; i <= 74 * PASOS; i++) tabla.push(tabla[i - 1] + 60 / ppm(-2 + (i - 0.5) / PASOS) / PASOS);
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
const BOCA = { u: [0, 0, 6, 8.5, 4.5, 0, 0, 0], o: [0, 0, 4.5, 9.5, 8.5, 3, 0, 0], a: [0, 0, 3, 8.5, 10, 8.5, 6.5, 3], e: [0, 0, 4.5, 8.5, 7, 10, 8.5, 4], i: [0, 0, 6, 7, 4, 10, 10, 6] };
// Una octava arriba la nota ya no cabe en la banda de 250: la misma vocal, con la boca más abierta
const ARRIBA = { u: [0, 0, 3, 8, 6, 0, 0, 0], o: [0, 0, 2, 7.5, 9, 4, 0, 0], a: [0, 0, 1, 6.5, 10, 8.5, 6, 3], e: [0, 0, 2, 7.2, 7.5, 10, 8, 4], i: [0, 0, 3, 7.5, 5, 10, 9.5, 6] };
const boca = (s, vocal, tarda = 0.13, cual = BOCA) => cual[vocal].forEach((x, k) => p.gesto(s, s + tarda, `octava/${k + 1}`, x));
/** Toma aire: el soplo solo, que se abre y se corta */
const aire = (s, dura, cuanto) => { boca(s - 0.1, 'u', 0.05); p.puerta(s, 1, dura).gesto(s, s + dura * 0.75, 'ruido/1/level', cuanto, recto).gesto(s + dura * 0.8, s + dura, 'ruido/1/level', 0); boca(s, 'e', dura * 0.9); };

// ── Lo que hay montado ──────────────────────────────────────────────────────
p.parte(0).poner(0, {
  ...de('teclado/upper', { pitchSpread: 9, gateLevel: 5, retrigger: 1 }), ...de('teclado/lower', { pitchSpread: 9, gateLevel: 5, retrigger: 1 }),
  // el canto
  ...de('osc/1', { frequency: voz(-12), sawtoothLevel: 0, sineLevel: 0 }), ...de('ruido/1', { colour: 5, level: 0 }), ...de('slew/1', { rate: 2.5 }), ...de('osc/11', { range: 'lo', frequency: lento(5.1), sineLevel: 0 }),
  ...de('env/1', { mode: 2, delay: 0, attack: 4, decay: 5, sustain: 9, release: 4.6, signalLevel: 9 }), ...Object.fromEntries(BOCA.u.map((x, k) => [`octava/${k + 1}`, x])), ...canal(1, 8.65, 0),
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
p.poner(6.3, { 'salida/1/level': 8.65 });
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
nivel(1, [[-1, 8.3], [0, 8.4], [5, 8.8], [6.6, 8.2], [8.2, 8.75], [12, 8.9], [14.9, 8.2]]);
p.gesto(T(4.3), T(5), 'osc/11/sineLevel', 0.5).gesto(T(6.5), T(7), 'osc/11/sineLevel', 0.2).gesto(T(11), T(12), 'osc/11/sineLevel', 0.55).gesto(T(13.5), T(14), 'osc/11/sineLevel', 0.25);

// ── 3. Bajo el agua ─────────────────────────────────────────────────────────
p.parte(T(15));
// El canto sube su octava y se va: de cerca a su eco
p.poner(T(15) - 0.05, { 'osc/1/frequency': voz(0) }).pin(T(15) - 0.03, 'audio', 'env/1', 'reverb', 'CYAN');
nivel(1, [[15, 8.6], [20, 8.5], [24, 8.5], [31.5, 8.15]]);
p.gesto(T(16), T(30), 'salida/1/pan', -0.55).gesto(T(16), T(30), 'salida/4/pan', 0.5);
nivel(4, [[15, 7.9], [24, 8.4], [31.5, 8.3]]);
// Las gotas se pegan y corren. El brillo lo pone el diente de sierra del propio oscilador: un filtro gasta lo que la reverberación
p.poner(T(15) - 0.02, { 'slew/2/rate': 1 });
p.pin(T(15) - 0.06, 'control', 'teclado/lower/pitch', 'slew/2').pin(T(15) - 0.05, 'control', 'slew/2', 'osc/3/frequency').quita(T(15) - 0.05, 'control', 'teclado/lower/pitch', 'osc/3/frequency');
p.gesto(T(16), T(26), 'env/2/sustain', 6.5).gesto(T(16), T(26), 'slew/2/rate', 2.6).gesto(T(16), T(28), 'osc/3/sawtoothLevel', 0.4).gesto(T(29), T(32), 'osc/3/sawtoothLevel', 0).gesto(T(15.2), T(17), 'env/2/envelopeLevel', 0).gesto(T(15.2), T(17), 'osc/3/frequency', voz(11.9)).quita(T(17.1), 'control', 'env/2', 'invertor').quita(T(17.1), 'control', 'invertor', 'osc/3/frequency');
nivel(3, [[15, 7.9], [22, 8.2], [28, 8.55], [30.5, 8.65], [32.9, 8.2]]);

// ── 4. La fe ────────────────────────────────────────────────────────────────
// Empieza en el verso, con el agua de la 3 todavía corriendo
p.parte(T(31));
const dice = (texto, cual) => texto.split(',').forEach((x) => { const [b, v] = x.trim().split(' '); boca(T(+b) - 0.05, v, 0.16, cual); });
dice('31 e,32 e,33 e,34 a,34.5 u,35 e,36 e,37 i,38 a, 39 e,40 o,41 e,42 u,43 i,44 e,46 e', ARRIBA);
p.notas('upper', alReloj(entre(SIGUE, 31, 47), 0.02), LLANO, { corta: 0 });
// Dos voces en la misma boca, y en el segundo verso tres: ninguna afina igual. En el segundo verso la segunda se va a la
// cuarta de abajo, como un órgano antiguo, y no vuelve hasta la última nota
p.poner(T(31) - 0.4, { ...de('osc/2', { frequency: voz(0.14), sawtoothLevel: 0, sineLevel: 0 }), ...de('osc/6', { frequency: voz(-12.1), sawtoothLevel: 0, sineLevel: 0 }) });
p.pines(T(31) - 0.35, [['control', 'teclado/upper/pitch', 'osc/2/frequency'], ['audio', 'osc/2/sineSaw', 'octava']]);
p.pines(T(38.8), [['control', 'teclado/upper/pitch', 'osc/6/frequency'], ['audio', 'osc/6/sineSaw', 'octava']]);
p.gesto(T(31), T(33), 'osc/2/sawtoothLevel', 0.6).gesto(T(38.9), T(40), 'osc/6/sawtoothLevel', 0.6).gesto(T(31), T(31.6), 'ruido/1/level', 0).gesto(T(31), T(31.6), 'osc/11/sineLevel', 0);
// Para que quepa, lo que ya no se oye se quita: el soplo, el vibrato y el portamento de las gotas
p.quita(T(31.7), 'audio', 'ruido/1', 'octava').quita(T(31.7), 'control', 'osc/11/sineSaw', 'osc/1/frequency').pin(T(46.2), 'audio', 'ruido/1', 'octava');
p.quita(T(32) + 0.01, 'control', 'slew/1', 'osc/1/frequency').pin(T(32) + 0.01, 'control', 'teclado/upper/pitch', 'osc/1/frequency').poner(T(32) + 0.01, { 'osc/1/frequency': voz(0.02) }).quita(T(32) + 0.03, 'control', 'teclado/upper/pitch', 'slew/1');
p.gesto(T(38.8), T(39.2), 'osc/2/frequency', voz(-4.9)).gesto(T(45.9), T(46.3), 'osc/2/frequency', voz(0.14));
p.gesto(T(31), T(35), 'salida/1/pan', 0).gesto(T(31), T(35), 'salida/4/pan', -0.3);
nivel(1, [[31.5, 8.15], [33, 8.65], [38, 8.75], [41, 9.05], [44, 9], [47, 8.2]]);
nivel(4, [[31.5, 8.3], [40, 8]]);
// El agua se hiela: a la gota le salen por el anillo los dos parciales de una copa (2,3 y 4,3 veces la nota)
p.poner(T(31) - 0.3, { ...de('osc/5', { frequency: hz(hercios(NOTA_0V + 12) * 3.3), sineLevel: 1 }), ...de('anillo/1', { level: 0 }) });
p.pines(T(31.8), [['control', 'slew/2', 'osc/5/frequency'], ['audio', 'osc/3/sineSaw', 'anillo/1/a'], ['audio', 'osc/5/sineSaw', 'anillo/1/b'], ['audio', 'anillo/1', 'env/2']]);
p.gesto(T(32), T(35), 'anillo/1/level', 8).gesto(T(32), T(34), 'env/2/sustain', 0).gesto(T(32), T(32.9), 'slew/2/rate', 0.5).gesto(T(33), T(35), 'env/2/attack', 1.2);
['osc/3', 'osc/5'].forEach(o => p.quita(T(33) - 0.045, 'control', 'slew/2', `${o}/frequency`).pin(T(33) - 0.045, 'control', 'teclado/lower/pitch', `${o}/frequency`)); p.quita(T(33) - 0.04, 'control', 'teclado/lower/pitch', 'slew/2'); p.poner(T(33) - 0.045, { 'osc/3/frequency': voz(12.06) });   // sin el limitador, la tensión llega un pelo más baja
p.notas('lower', alReloj(entre(HILO_SIGUE, 32, 47)), LLANO, { corta: 0.05 });
entre(HILO_SIGUE, 32, 47).forEach(({ b }, i) => p.poner(T(b) - 0.03, { 'salida/3/pan': [0.8, -0.6, 0.3, -0.9][(i + (i >> 2)) % 4] }));
nivel(3, [[32.9, 8.2], [36, 8.65], [43, 9], [47, 8.4]]);
// El corazón, a contratiempo: llega tarde, y el golpe fuerte es el segundo
const HONDO4 = (b) => 8.95 + 0.2 * (b - 32) / 15;
entre(PASO_SIGUE, 32, 47).forEach(({ b, n }, i) => p.poner(T(b + 0.25) - 0.035, { 'osc/4/frequency': hz(hercios(n - (n > 50 ? 12 : 0) - 0.38)), 'salida/5/level': Math.round(1e3 * (HONDO4(b) - (i % 2 ? 0 : 0.35))) / 1e3 }).puerta(T(b + 0.25), 3, 0.1));

// ── 5. Sin aire ─────────────────────────────────────────────────────────────
p.parte(T(47));
// La voz se apaga en su última nota y queda la boca: las sílabas, con el soplo
p.gesto(T(46.2), T(47), 'osc/1/sawtoothLevel', 0).gesto(T(46.4), T(47.1), 'osc/2/sawtoothLevel', 0).gesto(T(46.3), T(47), 'osc/6/sawtoothLevel', 0).gesto(T(46.3), T(47.1), 'ruido/1/level', 7.5);
const VOCES = [['audio', 'osc/1/sineSaw', 'octava'], ['audio', 'osc/2/sineSaw', 'octava'], ['audio', 'osc/6/sineSaw', 'octava']];
VOCES.forEach((x, i) => p.quita(T(47.4) + 0.016 * i, ...x));
dice('47 i,48 u,49 e,50 e,51 a,52 i,52.6 u', BOCA);
const SOPLO = entre(SIGUE, 47, 55);
p.notas('upper', alReloj(SOPLO.map(x => ({ ...x, d: x.d * (x.b < 50 ? 0.62 : 0.45) })), 0.02), LLANO, { corta: 0 });
p.gesto(T(48), T(52), 'ruido/1/level', 6.3).gesto(T(52.5), T(53.2), 'ruido/1/level', 0);
nivel(1, [[47, 8.2], [48, 8.9], [52, 8.7]]);
// De cada grupo quedan unas notas, y cada una se hunde mientras se apaga
const QUEDAN = [[0, 2, 3], [0, 2], [0, 1, 3], [0, 2], [0, 3], [0, 2], [0], [0]];
const COLGADAS = QUEDAN.flatMap((l, k) => l.map(i => HILO_SIGUE[4 * (15 + k) + i])).map((x, i, l) => ({ ...x, d: (l[i + 1]?.b ?? 55) - x.b }));
p.notas('lower', alReloj(COLGADAS), LLANO, { corta: 0.08 });
COLGADAS.forEach(({ b }, i) => p.poner(T(b) - 0.03, { 'salida/3/pan': [0.7, -0.7, 0.2, -0.3][i % 4] }));
p.poner(T(47) - 0.06, { 'env/2/envelopeLevel': 0 }).pin(T(47) - 0.05, 'control', 'env/2', 'osc/3/frequency', 'PURPLE');
p.gesto(T(46.5), T(48), 'env/2/decay', 8).gesto(T(46.5), T(48), 'env/2/release', 8).gesto(T(48), T(53), 'env/2/envelopeLevel', 0.6).gesto(T(48), T(53), 'osc/3/frequency', voz(10.46));
nivel(3, [[47, 8.4], [49, 8.2], [51, 8], [54.5, 7.8]]);
nivel(4, [[47, 8], [52, 7.6], [54.5, 6]]);
// El bajo cromático, a su altura; el corazón se salta golpes
const LATE = [1, 1, 1, 0, 1, 1, 1, 0, 1, 0, 1, 1, 0, 0, 1, 0];
entre(PASO_SIGUE, 47, 55).forEach(({ b, n }, i) => LATE[i] && p.poner(T(b) - 0.035, { 'osc/4/frequency': hz(hercios(n - 0.38)), 'salida/5/level': Math.round(1e3 * (8.9 - 0.9 * (b - 47) / 8 - (i % 2 ? 0.3 : 0))) / 1e3 }).puerta(T(b), 3, 0.1));

// ── 6. El ruego ─────────────────────────────────────────────────────────────
p.parte(T(55));
// Toma aire, como al principio, y se queda sin sala: la reverberación se quita, y las tres voces están encima
aire(T(54), T(54.85) - T(54), 9);
p.despejaDe(T(54.86), ['reverb']);
const DO = T(60), ROTO = T(61);
// Cada nota se vuelve a pedir, cada vez más veces: [negra, nota, cuántas, vocal]
const PIDE = [[55, 'mi-4', 1, 'i'], [56, 'la-4', 2, 'e'], [57, 'la-4', 3, 'e'], [58, 'si-4', 4, 'a'], [59, 'si-4', 6, 'a'], [60, 'do5', 1, 'a']];
const RUEGO = PIDE.flatMap(([b, n, veces, v]) => Array.from({ length: veces }, (_, i) => ({ b: b + i / veces, n: midi(n), d: b < 60 ? 1 / veces : 2.3, v })));
p.notas('upper', alReloj(RUEGO), LLANO, { corta: 0.09 });
RUEGO.forEach(({ b, v }) => { if (b < 60 && b % 1) boca(T(b) - 0.1, 'o', 0.06, ARRIBA); boca(T(b) - 0.03, v, 0.12, ARRIBA); });
p.poner(T(55) - 0.05, { 'osc/6/frequency': voz(-12), 'osc/2/frequency': voz(0.03), ...de('env/1', { attack: 3, decay: 4.5, sustain: 7.5, release: 3 }) });
p.pines(T(54.84), [...VOCES, ['control', 'osc/11/sineSaw', 'osc/1/frequency', 'PURPLE']]);
p.gesto(T(55), T(55.5), 'osc/1/sawtoothLevel', 0.8).gesto(T(55.5), T(57), 'osc/2/sawtoothLevel', 0.7).gesto(T(56), T(58), 'osc/6/sawtoothLevel', 0.8).gesto(T(55), T(55.9), 'ruido/1/level', 0).quita(T(56), 'audio', 'ruido/1', 'octava').pin(T(60.5), 'audio', 'ruido/1', 'octava');
p.gesto(T(55), T(59), 'osc/11/sineLevel', 0.6);
nivel(1, [[54, 8.7], [55, 8.75], [58, 8.95], [60, 9.2]]);
/** Golpes cada vez más seguidos entre dos negras: [segundo, negra] */
const corre = (b0, b1, r0, r1) => { const l = []; for (let t = T(b0), b = b0; ;) { while (T(b + 1 / 64) < t) b += 1 / 64; if (b >= b1) return l; l.push([t, b]); t += 1 / (r0 * (r1 / r0) ** ((b - b0) / (b1 - b0))); } };
// El hilo ya no para: las cuatro notas de cada acorde, dando vueltas cada vez más deprisa, por un filtro que se abre
p.poner(T(54.8), { ...de('lp/1', { frequency: filtro(700), response: 4, level: 8 }) });
p.quita(T(54.8) - 0.02, 'audio', 'anillo/1', 'env/2').quita(T(54.8), 'control', 'env/2', 'osc/3/frequency').pines(T(54.82), [['audio', 'env/2', 'lp/1'], ['audio', 'lp/1', 'salida/3']]).quita(T(54.84), 'audio', 'env/2', 'salida/3').despejaDe(T(54.86) + 0.06, ['anillo/1', 'osc/5']);
p.poner(T(55) - 0.05, { 'osc/3/frequency': voz(12.06), 'salida/3/pan': 0, ...de('env/2', { attack: 1, sustain: 8, release: 4 }) });
const CORRIENTE = corre(55, 61, 5, 17).map(([t, b], i) => ({ b: t, n: HILO_SIGUE[4 * (Math.floor(b) - 32) + i % 4].n }));
p.notas('lower', CORRIENTE.map((x, i, l) => ({ ...x, d: (l[i + 1]?.b ?? ROTO) - x.b })), LLANO, { corta: 0.008 });
p.gesto(T(55), T(58), 'osc/3/sawtoothLevel', 0.8).gesto(T(55), T(60), 'lp/1/frequency', filtro(5000));
nivel(3, [[54.5, 7.8], [55, 8.7], [58, 9], [60, 9.35]]);
// El corazón, desbocado, hasta que es un temblor
corre(55, 61.4, 1.7, 14).forEach(([t, b], i) => p.poner(t - 0.035, { 'osc/4/frequency': hz(hercios(PASO_SIGUE[2 * (Math.floor(b) - 32)].n - 0.38)) }).puerta(t, 3, 0.035));
p.gesto(T(56), T(60), 'env/3/decay', 4.6).gesto(T(56), T(60), 'env/3/release', 4.6);
nivel(5, [[55, 8.7], [58, 8.95], [60, 9.15]]);
// Llega al do y ahí se rompe: la de abajo salta a la octava de arriba, las otras se sueltan, el temblor le entra en la garganta, y no queda voz
p.gesto(DO + 0.5, ROTO, 'osc/11/sineLevel', 2.2).gesto(DO + 0.5, ROTO + 0.6, 'osc/11/frequency', lento(17));
p.gesto(ROTO - 0.05, ROTO + 0.03, 'osc/6/frequency', voz(12.3)).gesto(ROTO, ROTO + 1.2, 'osc/2/frequency', voz(-6)).gesto(ROTO + 0.3, ROTO + 1.5, 'osc/1/frequency', voz(-2.5));
p.gesto(ROTO - 0.2, ROTO + 0.4, 'ruido/1/level', 8).gesto(ROTO + 0.25, ROTO + 0.32, 'osc/6/sawtoothLevel', 0).gesto(ROTO + 0.5, ROTO + 0.58, 'osc/6/sawtoothLevel', 0.5).gesto(ROTO + 0.75, ROTO + 0.85, 'osc/6/sawtoothLevel', 0);
p.gesto(ROTO + 0.3, ROTO + 1, 'osc/2/sawtoothLevel', 0).gesto(ROTO + 0.6, ROTO + 1.5, 'osc/1/sawtoothLevel', 0);
p.gesto(ROTO, ROTO + 0.12, 'salida/3/level', 0);
p.poner(ROTO - 0.5, { 'env/1/sustain': 9, 'env/1/release': 4.6 }); boca(ROTO + 0.5, 'o', 1, ARRIBA); boca(ROTO + 1.6, 'u', 0.9, ARRIBA);
p.gesto(ROTO + 1, ROTO + 2.6, 'ruido/1/level', 0);
// ── 7. Sin peso ─────────────────────────────────────────────────────────────
// El último verso, lejísimos: solo llega lo que devuelve la reverberación. Aquí el tiempo ya no es de negras: cada una dura lo suyo
const FLOTA = [[62, 126.4], [63, 129.8], [64, 133.1], [65, 136.2], [66, 139.5], [67, 143], [67.75, 145.8], [68, 147], [69, 151], [70, 156.2]];
const F = (b) => { const i = Math.max(1, FLOTA.findIndex(([x]) => x >= b)), [x0, y0] = FLOTA[i - 1], [x1, y1] = FLOTA[i]; return y0 + (y1 - y0) * (b - x0) / (x1 - x0); };
const flotando = (notas) => notas.map(({ b, n, d }) => ({ b: F(b), n, d: F(b + d) - F(b) }));
const CALLA = ROTO + 3.5;
p.parte(CALLA);
// Nadie suena: se desmonta la garganta, y vuelve la sala
p.despejaDe(CALLA, ['octava', 'lp/1', 'osc/2', 'osc/6', 'osc/11']);
p.poner(CALLA + 0.2, {
  'salida/1/level': 0, 'salida/4/pan': 0.25, 'salida/4/level': 0, 'osc/1/frequency': voz(12), 'osc/2/frequency': voz(12.012), 'osc/1/sineLevel': 0, 'osc/2/sineLevel': 0, 'slew/1/rate': 9.47, 'teclado/upper/retrigger': 0,
  ...de('env/1', { attack: 6.2, decay: 6, sustain: 8, release: 6.6 }), ...de('env/2', { attack: 5.4, decay: 7, sustain: 4, release: 7 }), 'osc/3/sawtoothLevel': 0, 'osc/3/sineLevel': 0.6,
  ...de('osc/5', { frequency: hz(hercios(75)), sineLevel: 0 }), ...de('osc/6', { frequency: hz(hercios(69)), sineLevel: 0, sawtoothLevel: 0 })
});
p.quita(CALLA + 0.25, 'control', 'teclado/upper/pitch', 'osc/1/frequency');
p.pines(CALLA + 0.27, [
  ['control', 'teclado/upper/pitch', 'slew/1'], ['control', 'slew/1', 'osc/1/frequency'], ['control', 'slew/1', 'osc/2/frequency'], ['audio', 'osc/1/sineSaw', 'env/1'], ['audio', 'osc/2/sineSaw', 'env/1'], ['audio', 'env/1', 'reverb', 'CYAN'],
  ['audio', 'env/2', 'salida/3'], ['audio', 'env/2', 'reverb', 'CYAN'], ['audio', 'osc/5/sineSaw', 'reverb', 'CYAN'], ['audio', 'osc/6/sineSaw', 'reverb', 'CYAN'], ['audio', 'reverb', 'salida/4']
]);
p.gesto(CALLA + 0.6, CALLA + 1.6, 'salida/4/level', 8.75);
// La nube: dos senos que van de acorde en acorde resbalando, uno antes que otro, y se recogen mientras resbalan. Las voces de dentro
// de Bach; las dos últimas, mi y si♭, son la pregunta que se queda sin contestar
const NUBE = [[62, 75, 69], [63, 73, 70], [64, 76, 67], [65, 73, 65], [66, 72, 63], [67, 70, 65], [68, 71, 65], [69, 70, 64]];
const ALTO = 0.5;
NUBE.forEach(([b, alta, baja], i) => [['osc/5', alta, 0], ['osc/6', baja, 0.9]].forEach(([o, n, tarde]) => {
  const s = F(b) + tarde - 0.35;
  if (i) p.gesto(s - 0.5, s, `${o}/sineLevel`, ALTO * 0.45).gesto(s, s + 0.7, `${o}/frequency`, hz(hercios(n)));
  p.gesto(s + 0.7, s + 1.5, `${o}/sineLevel`, ALTO);
}));
// El hilo: las mismas semicorcheas, tan despacio que ya no corren. En la cadencia se van parando
const HILO_FIN = grupos('la4 mi-4 fa+4 la3,si-3 sol4 la-3 fa4,sol3 mi4 fa4 mi-4,fa3 re-4 mi-4 re-4,mi-3 do4 re-4 do4,si-3 fa4 sol4 fa4,re4 fa4 sol4 fa4,mi4 re-4 si-3 sol3', 62);
const PARADAS = [['mi4', 156.6, 1.9], ['si-3', 158.5, 2.1]].map(([n, b, d]) => ({ b, n: midi(n), d }));
const QUIETO = [...flotando(HILO_FIN), ...PARADAS];
p.notas('lower', QUIETO, LLANO, { corta: 0.25 });
QUIETO.forEach(({ b }, i) => p.poner(b - 0.1, { 'salida/3/pan': [-0.8, 0.5, -0.3, 0.9][i % 4] }));
p.gesto(CALLA + 1, CALLA + 3, 'salida/3/level', 8.1);
// El canto: un hilo de seno, dos octavas por encima de la voz, que resbala de nota en nota sin volver a empezar. El sol es la penúltima nota, y no hay última: se parte en dos y se va
const LEJOS = frase('re-5 1,do5 1,si-4 1,la-4 1,fa4 .75,sol4 .25,la-4 1,sol4 1', { b: 63 });
const VERSO = flotando(LEJOS); VERSO.at(-1).d = 7;
p.notas('upper', VERSO, LLANO, { corta: -0.04 });
p.gesto(F(63) - 1, F(63) - 0.2, 'osc/1/sineLevel', 0.7).gesto(F(63) - 1, F(63) - 0.2, 'osc/2/sineLevel', 0.5);
p.gesto(F(69) + 1, F(69) + 6, 'osc/2/frequency', voz(11.88)).gesto(F(69) + 3, F(69) + 7, 'osc/1/sineLevel', 0).gesto(F(69) + 4, F(69) + 7.6, 'osc/2/sineLevel', 0);
const SUSPENSO = F(69) + 9.2;
['osc/5', 'osc/6'].forEach((o, i) => p.gesto(F(69) + 5 + i, SUSPENSO - 0.6 + 0.4 * i, `${o}/sineLevel`, 0));

// ── 8. La respuesta ─────────────────────────────────────────────────────────
const OTRO = SUSPENSO + 2.6, LA = OTRO + 2.4;
p.parte(OTRO - 1.2);
// Otra garganta: más grande, de pulsos, y solo se le oye el eco
p.quita(OTRO - 1.2, 'audio', 'osc/1/sineSaw', 'env/1').quita(OTRO - 1.18, 'audio', 'osc/2/sineSaw', 'env/1').quita(OTRO - 1.16, 'control', 'slew/1', 'osc/1/frequency');
p.poner(OTRO - 1.1, { 'osc/2/frequency': voz(-24.09), ...de('osc/2', { pulseLevel: 0, pulseWidth: 0.3 }), 'slew/1/rate': 2.8, ...de('env/1', { attack: 6, decay: 5, sustain: 9, release: 6.8 }), 'salida/3/level': 0, 'salida/3/pan': 0.3 });
p.pines(OTRO - 1, [['audio', 'osc/2/triPulse', 'octava'], ['audio', 'octava', 'env/1'], ['audio', 'ruido/1', 'octava'], ['audio', 'env/1', 'reverb', 'PURPLE']]);
boca(OTRO - 0.9, 'u', 0.3);
p.notas('upper', [{ b: OTRO, n: midi('do5'), d: 2.4 }, { b: LA, n: midi('la4'), d: 4.2 }], LLANO, { corta: -0.04 }).poner(OTRO + 0.6, { 'slew/1/rate': 9.38 });
p.gesto(OTRO - 0.3, OTRO + 0.6, 'osc/2/pulseLevel', 0.9); boca(OTRO + 0.2, 'o', 1); boca(LA - 0.1, 'a', 0.9); boca(LA + 2.6, 'o', 1.6);
p.gesto(LA + 3, LA + 4.4, 'osc/2/pulseLevel', 0);
// Mi y si♭ caen por fin donde tenían que caer: fa y la
p.poner(OTRO - 1, { 'osc/5/frequency': hz(hercios(69)), 'osc/6/frequency': hz(hercios(65)) });
p.gesto(LA + 0.4, LA + 2, 'osc/5/sineLevel', ALTO).gesto(LA + 0.9, LA + 2.4, 'osc/6/sineLevel', ALTO).gesto(LA + 4, LA + 7, 'osc/5/sineLevel', 0).gesto(LA + 3.6, LA + 6.4, 'osc/6/sineLevel', 0);
// Dos latidos, fuerte y flojo, en fa
const LATIDOS = [LA + 3.4, LA + 4.15];
// El canal baja ya: venía del ruego, 13 dB más arriba, y en Firefox el primer latido salía con aquel nivel
p.poner(OTRO, { 'salida/5/level': 7.9, ...de('env/3', { decay: 5.5, release: 5.3 }), 'osc/4/frequency': hz(hercios(41 - 0.38)) });
LATIDOS.forEach((s, i) => p.poner(s - 0.035, { 'salida/5/level': i ? 7.6 : 7.9 }).puerta(s, 3, 0.1));
// Una gota, cerca: el mismo la
const GOTA = LA + 7.2;
p.poner(LA + 1, { 'osc/3/frequency': voz(13.55), 'osc/3/sineLevel': 1, ...de('env/2', { attack: 2.4, decay: 6.4, sustain: 0, release: 6.4, envelopeLevel: 0.6 }) });
p.pines(LA + 1.1, [['control', 'env/2', 'invertor'], ['control', 'invertor', 'osc/3/frequency', 'PURPLE']]).poner(LA + 1.2, { 'salida/3/level': 7.7 });
p.gesto(LA + 6.4, LA + 7, 'salida/4/level', 7.6);
gota(GOTA, 'la4');
// Y alguien, aquí al lado, suelta el aire
const SUELTA = GOTA + 2;
p.quita(SUELTA - 0.5, 'audio', 'env/1', 'reverb').poner(SUELTA - 0.4, { ...de('env/1', { attack: 5, sustain: 9, release: 5 }), 'salida/1/level': 8.3, 'salida/1/pan': 0 });
boca(SUELTA - 0.3, 'a', 0.2); p.puerta(SUELTA, 1, 4);
p.gesto(SUELTA, SUELTA + 0.5, 'ruido/1/level', 8).gesto(SUELTA + 0.6, SUELTA + 3.4, 'ruido/1/level', 0); boca(SUELTA + 0.5, 'o', 1.2); boca(SUELTA + 1.9, 'u', 1.2);
p.gesto(SUELTA + 3.5, SUELTA + 4.5, 'salida/4/level', 0).gesto(SUELTA + 3.5, SUELTA + 4, 'salida/1/level', 0);
export const FIN = SUELTA + 5;
for (const c of [1, 3, 4, 5]) p.poner(FIN + 0.02 * c, { [`salida/${c}/power`]: false });

/** Lo que tiene que sonar, para medir la afinación: [parte, s0, s1, hercios, canal] (afinacion-partitura.py) */
export const SUENA = [
  ...alReloj(CANTO, 0.02).map(({ b, n, d }) => ['2 canto', b, b + d, hercios(n - 12), 1]), ...alReloj(en(CANTO, 16), 0.02).map(({ b, n, d }) => ['3 canto', b, b + d, hercios(n), 1]),
  ...alReloj(HILO).map(({ b, n, d }) => [b < T(15) ? '2 hilo' : '3 hilo', b, b + d, hercios(n + 12), 3]),
  ...alReloj(entre(SIGUE, 31, 47), 0.02).map(({ b, n, d }) => ['4 canto', b, b + d, hercios(n), 1]), ...alReloj(RUEGO).map(({ b, n, d }) => ['6 canto', b, Math.min(b + d, ROTO), hercios(n), 1]),
  ...alReloj(entre(HILO_SIGUE, 32, 47)).map(({ b, n, d }) => ['4 hilo', b, b + d, hercios(n + 12), 3]), ...alReloj(COLGADAS).map(({ b, n, d }) => ['5 hilo', b, b + Math.min(d, 0.6), hercios(n + 12), 3]),
  ...CORRIENTE.filter((x, i) => i < 24).map(({ b, n }) => ['6 hilo', b, b + 0.12, hercios(n + 12), 3]),
  ...entre(PASO_SIGUE, 32, 47).map(({ b, n }) => ['4 paso', T(b + 0.25), T(b + 0.7), hercios(n - (n > 50 ? 12 : 0)), 5]), ...entre(PASO_SIGUE, 47, 55).filter((_, i) => LATE[i]).map(({ b, n }) => ['5 paso', T(b), T(b) + 0.62, hercios(n), 5]),
  ...VERSO.map(({ b, n, d }) => ['7 canto', b + 0.4, b + Math.min(d, 4), hercios(n + 12), 4]), ...QUIETO.map(({ b, n, d }) => ['7 hilo', b, b + d - 0.25, hercios(n + 12), 3]),
  ['8 otro', OTRO + 0.5, LA, hercios(48), 4], ['8 otro', LA + 0.5, LA + 3, hercios(45), 4], ...LATIDOS.map(s => ['8 paso', s, s + 0.6, hercios(41), 5]), ['8 gota', GOTA, GOTA + 0.4, hercios(81), 3],
  ...PASO.map(({ b, n }) => [b < 15 ? '2 paso' : '3 paso', T(b), T(b + 0.5), hercios(n - (b >= 15 && n > 50 ? 12 : 0)), 5])
];

export default p.sesion({ nombre: 'Te llamo', fecha: '2027-01-01T12:00:00.000Z', duracion: FIN + 0.3 });
