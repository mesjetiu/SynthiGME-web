// La felicitación de 2027: «We Wish You a Merry Christmas», en bucle, montada en marcha en el Synthi 100. Solo datos, sin DOM.
//
// FORMA. Una vuelta son 8 compases de 3/4 (24 negras). El tiempo, en negras; el 0 es cuando arranca el secuenciador.
//  Intro -39  Dos campanas solas dicen el lema, «and a happy new year» (sol sol la re si do): la idea que vuelve al final.
//  V1    -24  Una mano, un oscilador. Do mayor, sin acordes: se le ponen armónicos, segundo oscilador, vibrato.
//  V2      0  Entra el bajo grabado; la mano sigue cantando.      | C  | F   | D/F# | G   | E/G# | Am | F G   | C     |
//  V3     24  La melodía la coge el secuenciador: arpegio y eco.  | C  | F7M | D7   | G   | E7   | Am | Dm G  | C     |
//  V4     48  En menor, con campanas a dos contra tres y acordes que giran:
//                                                                 | Am | Dm  | Bb7M | G/B | C6   | F  | Dm G  | Ab7M  |
//  P      72  «Good tidings»: se vacía, viento, el filtro canta.  | Ab | G/B | F    | C/E | Am   | Eb7M| Dm G | Bb7sus|
//  Corte  96  Un compás de aire: queda una nota, sol, que es quinta de do y tercera de mi bemol.
//  V5     99  Estalla en mi bemol: todo; arpegio a cuatro contra tres.  | Eb | Ab | F7 | Bb | G7 | Cm | Ab Bb | Eb |
//  V6    123  Discanto a mano y hemiola; el lema tres veces:            | Cm | Ab | F7/A| Bb | G/B| Cm | Fm Bb | Cb | Fm Bb | Ab6 | Eb |
//  Final 156  Mi bemol; se apagan las capas y queda el lema en las campanas, como empezó.

export const VUELTAS = { intro: -39, v1: -24, v2: 0, v3: 24, v4: 48, puente: 72, corte: 96, v5: 99, v6: 123, final: 156, fin: 189 };

// ── El tiempo ───────────────────────────────────────────────────────────────
/** [negra, negras por minuto]; de uno a otro se llega girando el reloj del secuenciador. */
export const TEMPO = [[-39, 152], [0, 152], [22, 156], [27, 162], [46, 164], [51, 168], [96, 168], [100, 178], [146, 178], [156, 150], [189, 150]];
export const tempoEn = (b) => {
  const k = TEMPO.findIndex(([x]) => x > b);
  if (k < 0) return TEMPO.at(-1)[1];
  if (k === 0) return TEMPO[0][1];
  const [[a, u], [c, v]] = [TEMPO[k - 1], TEMPO[k]];
  return u + (v - u) * (b - a) / (c - a);
};
/** Segundos desde la primera nota hasta la negra `b`. */
export const segundos = (b) => {
  let t = 0;
  for (let x = TEMPO[0][0]; x < b; x += 0.05) t += 60 / tempoEn(x) * Math.min(0.05, b - x);
  return Math.round(t * 1000) / 1000;
};
/** El mando del reloj para esas negras por minuto: cuatro pasos por negra. */
export const reloj = (ppm) => 10 * Math.log(ppm * 4 / 60 / 0.1) / Math.log(500);

// ── Las notas ───────────────────────────────────────────────────────────────
const SEMI = { do: 0, 're-': 1, re: 2, 'mi-': 3, mi: 4, fa: 5, 'fa+': 6, sol: 7, 'la-': 8, la: 9, 'si-': 10, si: 11, 'do-': -1 };
/** «sol4» → 67 */
export const midi = (n) => { const [, a, o] = /^(\D+)(\d)$/.exec(n); return 12 * (+o + 1) + SEMI[a]; };
/** «sol4 1, do5 1, re5 .5, - 1» desde la negra `b`: [{ b, n, d }] */
export const frase = (b, texto, sube = 0) => texto.split(',').map((x) => {
  const [n, d] = x.trim().split(/\s+/); const nota = n === '-' ? null : { b, n: midi(n) + sube, d: +d };
  b += +d; return nota;
}).filter(Boolean);

const ESTRIBILLO = 'sol4 1, do5 1,do5 .5,re5 .5,do5 .5,si4 .5, la4 1,la4 1,la4 1, re5 1,re5 .5,mi5 .5,re5 .5,do5 .5, si4 1,sol4 1,sol4 1, mi5 1,mi5 .5,fa5 .5,mi5 .5,re5 .5, do5 1,la4 1,sol4 .5,sol4 .5, la4 1,re5 1,si4 1, do5 2';
const PUENTE = 'sol4 1, do5 1,do5 1,do5 1, si4 2,si4 1, do5 1,si4 1,la4 1, sol4 2,re5 1, mi5 1,re5 1,do5 1, sol5 1,sol4 1,sol4 .5,sol4 .5, la4 1,re5 1,si4 1, do5 2';
const LEMA = 'sol4 .5,sol4 .5, la4 1,re5 1,si4 1';

// Lo que lleva grabado el secuenciador
const MELODIA = [
  ...frase(23, ESTRIBILLO), ...frase(47, ESTRIBILLO), ...frase(71, PUENTE),
  { b: 95, n: 67, d: 3 },                                              // la nota que cruza el corte
  ...frase(98, ESTRIBILLO, 3), ...frase(122, ESTRIBILLO, 3),
  ...frase(146, LEMA, 3), { b: 150, n: 75, d: 2 }, ...frase(152, LEMA, 15), { b: 156, n: 87, d: 6 }
];
// La mano: la primera vuelta entera y la segunda
const MANO = [...frase(-25, ESTRIBILLO), ...frase(-1, ESTRIBILLO)];

/** De cada compás: [negra, bajo, notas del acorde (de abajo arriba)] */
const acordes = (b, lista) => lista.split('|').flatMap((c, i) => c.split('/').map((x, k, t) => {
  const [bajo, ...notas] = x.trim().split(/\s+/);
  return { b: b + 3 * i + k * (t.length > 1 ? 2 : 0), d: t.length > 1 ? (k ? 1 : 2) : 3, bajo: midi(bajo), notas: notas.map(midi) };
}));
export const ARMONIA = [
  ...acordes(0, 'do2 mi4 sol4 do5 | fa2 fa4 la4 do5 | fa+2 fa+4 la4 re5 | sol2 sol4 si4 re5 | la-2 mi4 la-4 si4 | la2 mi4 la4 do5 | fa2 fa4 la4 do5 / sol2 fa4 sol4 si4 | do2 mi4 sol4 do5'),
  ...acordes(24, 'do2 mi4 sol4 do5 mi5 | fa2 mi4 la4 do5 mi5 | re2 fa+4 la4 do5 re5 | sol2 sol4 si4 re5 sol5 | mi2 la-4 si4 re5 mi5 | la2 la4 do5 mi5 la5 | re2 fa4 la4 do5 re5 / sol2 fa4 sol4 si4 re5 | do2 mi4 sol4 do5 mi5'),
  ...acordes(48, 'la1 mi4 sol4 la4 do5 | re2 fa4 la4 do5 re5 | si-1 fa4 la4 si-4 re5 | si1 sol4 si4 re5 sol5 | do2 mi4 sol4 la4 do5 | fa2 fa4 la4 do5 mi5 | re2 fa4 la4 do5 re5 / sol2 fa4 sol4 si4 re5 | la-1 mi-4 sol4 la-4 do5'),
  ...acordes(72, 'la-1 mi-4 sol4 la-4 do5 | si1 sol4 si4 re5 sol5 | fa2 fa4 la4 do5 fa5 | mi2 sol4 do5 re5 mi5 | la1 mi4 sol4 la4 do5 | mi-2 sol4 si-4 re5 sol5 | re2 fa4 la4 do5 re5 / sol2 fa4 sol4 si4 re5 | si-1 fa4 la-4 do5 mi-5'),
  ...acordes(99, 'mi-2 sol4 si-4 mi-5 sol5 | la-2 la-4 do5 mi-5 la-5 | fa2 la4 do5 mi-5 fa5 | si-1 si-4 re5 fa5 si-5 | sol2 si4 re5 fa5 sol5 | do2 sol4 do5 mi-5 sol5 | la-1 la-4 do5 mi-5 la-5 / si-1 la-4 si-4 re5 fa5 | mi-2 sol4 si-4 mi-5 sol5'),
  ...acordes(123, 'do2 sol4 si-4 do5 mi-5 | la-1 sol4 do5 mi-5 sol5 | la1 la4 do5 mi-5 fa5 | si-1 si-4 re5 fa5 si-5 | si1 si4 re5 fa5 sol5 | do2 sol4 do5 mi-5 sol5 | fa2 la-4 do5 mi-5 fa5 / si-1 la-4 si-4 re5 fa5 | do-2 mi-4 sol-4 si-4 mi-5'.replace('sol-4', 'fa+4')),
  ...acordes(147, 'fa2 la-4 do5 mi-5 la-5 / si-1 la-4 si-4 re5 la-5 | la-1 mi-4 la-4 do-5 mi-5 | la-1 la-4 do5 mi-5 fa5 / si-1 la-4 si-4 re5 fa5'),
  { b: 156, d: 9, bajo: midi('mi-2'), notas: ['sol4', 'si-4', 'mi-5', 'sol5'].map(midi) }
];
export const acordeEn = (b) => ARMONIA.findLast(a => a.b <= b + 1e-6);

// El bajo: en cada vuelta anda más. [dentro del compás, duración, salto]
const BAJO = {
  v2: [[0, 1.5, 0], [2, 0.5, 12], [2.5, 0.5, 7]],
  v3: [[0, 1, 0], [1, 0.5, 12], [1.5, 0.5, 0], [2, 0.5, 12], [2.5, 0.5, 7]],
  v4: [[0, 1, 0], [1, 0.5, 12], [1.5, 1, 0], [2.5, 0.5, 12]],
  puente: [[0, 2.5, 0]],
  v5: [[0, 0.5, 0], [0.5, 0.5, 12], [1, 0.5, 0], [1.5, 0.5, 12], [2, 0.5, 0], [2.5, 0.5, 12]]
};
const vueltaDe = (b) => b < 24 ? 'v2' : b < 48 ? 'v3' : b < 72 ? 'v4' : b < 96 ? 'puente' : 'v5';
const NOTAS_BAJO = [];
for (let c = 0; c < 156; c += 3) {
  if (c === 96) continue;
  for (const [x, d, salto] of BAJO[vueltaDe(c)]) {
    const a = acordeEn(c + x);
    NOTAS_BAJO.push({ b: c + x, d, n: a.bajo + (a.d < 3 && salto === 7 ? 12 : salto) });
  }
}
NOTAS_BAJO.push({ b: 156, d: 8, n: midi('mi-2') });

// El arpegio: corcheas; en el estallido, grupos de tres semicorcheas, cuatro contra tres
const ARPEGIO = [];
const arpegia = (de, a, cada, orden, sube) => { let i = 0; for (let b = de; b < a - 1e-6; b += cada, i++) { const { notas } = acordeEn(b); ARPEGIO.push({ b, d: cada, n: notas[orden[i % orden.length] % notas.length] + sube(b), acento: i % (3 / cada) === 0 }); } };
arpegia(24, 48, 0.5, [0, 1, 2, 3, 2, 1], () => 0);
arpegia(48, 72, 0.5, [3, 1, 2, 0, 3, 2], () => 12);
arpegia(84, 96, 0.5, [0, 1, 2, 3, 2, 1], (b) => b < 90 ? 0 : 12);
arpegia(99, 123, 0.75, [0, 2, 1, 3], () => 12);
arpegia(123, 156, 0.25, [0, 1, 2, 3, 1, 2, 3, 0, 2, 3, 1, 2], () => 12);

// Las campanas grabadas: a dos contra tres en la vuelta en menor, y repique al final
const CAMPANAS = [
  ...[...Array(16)].map((_, i) => ({ b: 48 + 1.5 * i, i })).filter(x => x.b < 69).map(({ b, i }) => ({ b, d: 1.5, n: acordeEn(b).notas[[3, 2, 1, 2][i % 4]] + 12 })),
  ...frase(69, 'do6 1, sol5 1, mi-5 1'), ...frase(84, 'mi6 1.5, sol5 1.5, sol6 1.5, re6 1.5, la5 1.5, re6 1.5'),
  ...frase(90, 're6 2, si5 1, si-5 3'), { b: 96, d: 3, n: midi('sol6') },
  ...[...Array(24)].map((_, i) => ({ b: 99 + i, d: 1, n: acordeEn(99 + i).notas[[3, 1, 2][i % 3]] + 12 })),
  ...[...Array(11)].map((_, i) => ({ b: 123 + 2 * i, d: 2, n: acordeEn(123 + 2 * i).notas[[3, 2, 3, 1][i % 4]] + 12 })),
  ...frase(146, LEMA, 15), { b: 150, d: 2, n: midi('mi-6') }, ...frase(152, LEMA, 15), { b: 156, d: 1, n: midi('mi-6') }
].filter(x => x.b !== 69 || x.n);

// El ruido (voltios, uno por semicorchea) y el bombo, por compases
const E_ = {
  v2: '7...5...6.5.', v3: '6.4.7.4.7.46', v4: '6.547.447.56', v5: '735473547465', v6: '735353753535', nada: '............', viento: '4.......3...'
};
const GOLPES = { v3: 'x...........', v4: 'x.....x.....', v5: 'x.....x...x.', v6: 'x.......x...', nada: '............', v6b: '....x.......' };

// ── Las pistas ──────────────────────────────────────────────────────────────
export const PASOS_POR_NEGRA = 4;
const LARGO = VUELTAS.fin * 4;
const PELDANO = 7 / 255;
/** Tres peldaños por semitono: con el mando de la pista en su sitio, afinación exacta. */
const v = (n, cero = 36) => 3 * (n - cero) * PELDANO;
const vacia = () => Array(LARGO).fill(0);
const p = (b) => Math.round(b * 4);
const pistaDe = (notas, cero) => { const t = vacia(); notas.forEach((x, i) => { for (let k = p(x.b); k < Math.min(LARGO, p(notas[i + 1]?.b ?? 999)); k++) t[k] = v(x.n, cero); }); return t; };
const llaveDe = (notas, suelta = 1) => { const t = Array(LARGO).fill('.'); for (const x of notas) for (let k = p(x.b); k < p(x.b + x.d) - suelta || k === p(x.b); k++) t[k] = 'x'; return t.join(''); };

const D = vacia();
for (const x of ARPEGIO) for (let k = 0; k < p(x.d); k++) D[p(x.b) + k] = (x.acento ? 7 : 6.2) - (x.d < 0.5 ? 0 : 2 * k);
const E = vacia(); const bombo = Array(LARGO).fill('.');
for (let c = 0; c < 156; c += 3) {
  const [r, g] = c < 12 ? ['nada', 'nada'] : c < 24 ? ['v2', 'nada'] : c < 48 ? ['v3', 'v3'] : c < 72 ? ['v4', 'v4'] : c < 84 ? ['nada', 'nada'] : c < 96 ? ['v3', 'v3'] : c < 99 ? ['nada', 'nada'] : c < 123 ? ['v5', 'v5'] : ['v6', (c / 3) % 2 ? 'v6' : 'v6b'];
  [...E_[r]].forEach((x, k) => { if (x !== '.') E[c * 4 + k] = +x; });
  [...GOLPES[g]].forEach((x, k) => { bombo[c * 4 + k] = x; });
}
E[p(156)] = 7; bombo[p(156)] = 'x';
// Redoble de entrada al estallido
for (let k = 0; k < 12; k++) E[p(96) + k] = k < 4 ? 0 : 3 + k * 0.33;

export const GRABADO = {
  A: pistaDe(MELODIA, 36).map((x, i) => i < p(23) ? 0 : x),
  B: pistaDe(NOTAS_BAJO, 24), C: pistaDe(ARPEGIO, 36), D, E, F: pistaDe(CAMPANAS, 36).map((x, i) => i < p(48) || i > p(157) ? 0 : x),
  llaves: { 1: llaveDe(MELODIA), 2: llaveDe(NOTAS_BAJO), 3: bombo.join(''), 4: llaveDe(CAMPANAS, 2) }
};

// ── Lo que está puesto antes de empezar: las campanas ───────────────────────
export const hz = (f) => 6 + Math.log2(f / 250) / 1.6;
export const lento = (f) => 6 + Math.log2(f / 0.678) / 1.6;
const DO = 65.4064;
const de = (m, x) => Object.fromEntries(Object.entries(x).map(([k, y]) => [`${m}/${k}`, y]));
const PISTA = 9.107, TECLADO = 9;
/** Los ajustes de la aplicación que hacen falta: los faders como los del aparato, 10,8 dB por unidad (con la respuesta lineal, las tensiones los desbordan). */
export const AJUSTES = { 'synthigme-fader-linear-response': 'false' };
export const MANDOS = {
  ...de('teclado/upper', { pitchSpread: TECLADO, gateLevel: 5, retrigger: 1 }), ...de('teclado/lower', { pitchSpread: TECLADO, gateLevel: 5, retrigger: 1 }),
  ...de('secuenciador', { voltageA: PISTA, voltageB: PISTA, voltageC: PISTA, voltageD: 9, voltageE: 9, voltageF: PISTA, key1: 5, key2: 5, key3: 5, key4: 5, clockRate: reloj(152) }),
  // campana: la diferencia de los dos senos da la nota; la suma, el parcial de 2,76, el de una barra de metal
  ...de('osc/5', { frequency: hz(0.88 * DO), sineLevel: 1 }), ...de('osc/6', { frequency: hz(1.88 * DO), sineLevel: 1 }), ...de('anillo/1', { level: 8 }),
  ...de('env/2', { mode: 2, delay: 0, attack: 0, decay: 7.6, sustain: 0, release: 7.6, signalLevel: 8 }), ...de('reverb', { mix: 4, level: 8 }),
  ...de('salida/6', { power: true, level: 9.3, pan: 0.45 }),
  // la pantalla, más sensible: es solo para verla
  'osciloscopio/voltsCh1': 3, 'osciloscopio/voltsCh2': 3,
  // lo demás, afinado y callado
  ...de('osc/1', { frequency: hz(DO) }), ...de('osc/2', { frequency: hz(DO * 1.003) }), ...de('osc/3', { frequency: hz(DO / 2), pulseWidth: 0.3 }), ...de('osc/11', { range: 'lo', frequency: lento(5.6) }),
  ...de('osc/7', { frequency: hz(DO) }), ...de('osc/10', { frequency: hz(DO * 1.5) }), ...de('osc/9', { frequency: hz(DO * 0.996) }), ...de('osc/4', { frequency: hz(48) }), ...de('osc/8', { frequency: hz(DO) }), ...de('osc/12', { range: 'lo', frequency: lento(0.6) }),
  ...de('env/1', { mode: 2, delay: 0, attack: 1, decay: 7, sustain: 7, release: 5, signalLevel: 8 }), ...de('env/3', { mode: 2, delay: 0, attack: 0, decay: 5.6, sustain: 0, release: 5.6, envelopeLevel: 1, signalLevel: 9 }),
  ...de('lp/1', { frequency: 6, response: 3, level: 8 }), ...de('lp/2', { frequency: 3.5, response: 4, level: 8 }), ...de('lp/3', { frequency: 5, response: 3, level: 8 }), ...de('lp/4', { frequency: 3, response: 7.5, level: 0 }),
  ...de('hp/1', { frequency: 7, response: 2, level: 8 }), ...de('ruido/1', { colour: 8, level: 8 }), ...de('ruido/2', { colour: 5, level: 8 }), ...de('eco', { delay: 3, mix: 10, feedback: 4, level: 8.5 }), ...de('invertor', { gain: -5 }),
  ...de('salida/1', { level: 9.4 }), ...de('salida/2', { level: 5.45 }), ...de('salida/7', { level: 4.35, pan: 0.6 }), ...de('salida/5', { level: 3.6, pan: -0.8 }), ...de('salida/3', { level: 8.6, pan: -1 }), ...de('salida/4', { level: 8.15, pan: 1 }), ...de('salida/8', { level: 4.6, pan: 0 })
};
export const PINES = [
  ['control', 'teclado/lower/pitch', 'osc/5/frequency'], ['control', 'teclado/lower/pitch', 'osc/6/frequency'], ['control', 'teclado/lower/gate', 'env/2/key'],
  ['audio', 'osc/5/sineSaw', 'anillo/1/a'], ['audio', 'osc/6/sineSaw', 'anillo/1/b'], ['audio', 'anillo/1', 'env/2'], ['audio', 'env/2', 'reverb'], ['audio', 'reverb', 'salida/6'],
  // para la vista: las dos trazas del osciloscopio, la voz y las campanas con los acordes. Solo escucha; a la mezcla no va
  ['audio', 'salida/1', 'osciloscopio/Y'], ['audio', 'salida/6', 'osciloscopio/X'], ['audio', 'salida/3', 'osciloscopio/X'],
  // y el reloj, consigo mismo: lo que hace andar al secuenciador
  ['audio', 'secuenciador/clock', 'secuenciador/clock']
];

// ── Lo que se hace en marcha ────────────────────────────────────────────────
const S = [];
const nota = (lado, notas, corta = 0.12) => notas.forEach(x => S.push({ b: x.b, que: 'nota', lado, n: x.n, d: Math.max(0.1, x.d - corta) }));
const pin = (b, m, o, d, color) => S.push({ b, que: 'pin', pin: [m === 'a' ? 'audio' : 'control', o, d], ...(color && { color }) });
const quita = (b, m, o, d) => S.push({ b, que: 'quita', pin: [m === 'a' ? 'audio' : 'control', o, d] });
/** Un mando, de uno a otro valor en `dura` negras. */
const mueve = (b, mando, de, a, dura = 1) => S.push({ b, que: 'mando', mando, de, a, dura });
const pon = (b, mando, valor) => S.push({ b, que: 'mando', mando, a: valor, dura: 0 });
const boton = (b, cual) => S.push({ b, que: 'boton', boton: cual });

// Intro: el lema, a mano, en el teclado de abajo
nota('lower', [...frase(-39, 'sol5 .5,sol5 .5, la5 1,re6 1,si5 1, do6 2.5'), ...frase(-32.5, 'mi6 .5, sol6 .5,la5 .5,re6 1,si5 1, sol5 2')]);
// La voz que canta
pin(-36, 'c', 'teclado/upper/pitch', 'osc/1/frequency'); pin(-34.5, 'c', 'teclado/upper/gate', 'env/1/key');
pin(-33, 'a', 'lp/1', 'env/1'); pin(-31.5, 'a', 'env/1', 'salida/1'); pon(-30, 'salida/1/power', true); pin(-28.5, 'a', 'osc/1/sineSaw', 'lp/1'); mueve(-27.5, 'osc/1/sineLevel', 0, 1, 1.5);
nota('upper', MANO);
mueve(-22, 'salida/6/level', 9.3, 8.6, 2);
mueve(-18, 'osc/1/sawtoothLevel', 0, 0.71, 4);
pin(-13, 'c', 'teclado/upper/pitch', 'osc/2/frequency'); pin(-11.5, 'a', 'osc/2/triPulse', 'lp/1'); mueve(-10.5, 'osc/2/pulseLevel', 0, 0.71, 3);
pin(-6.5, 'c', 'osc/11/sineSaw', 'osc/1/frequency', 'PURPLE'); pin(-5.5, 'c', 'osc/11/sineSaw', 'osc/2/frequency', 'PURPLE'); mueve(-5, 'osc/11/sineLevel', 0, 0.3, 2);
// El bajo
pin(-3.5, 'c', 'secuenciador/voltageB', 'osc/3/frequency'); pin(-3, 'c', 'secuenciador/key2', 'salida/2/level'); pin(-2.5, 'c', 'secuenciador/key2', 'lp/2/frequency'); pin(-2, 'a', 'lp/2', 'salida/2'); pon(-1.5, 'salida/2/power', true); pin(-1, 'a', 'osc/3/triPulse', 'lp/2');
boton(-0.15, 'runForward'); mueve(-0.5, 'osc/3/pulseLevel', 0, 1, 0.6);
mueve(4, 'lp/2/frequency', 3.5, 4.6, 5);
// Escobillas
pin(9, 'c', 'secuenciador/voltageE', 'salida/7/level'); pin(10, 'a', 'hp/1', 'salida/7'); pon(10.8, 'salida/7/power', true); pin(11.6, 'a', 'ruido/1', 'hp/1');
// La melodía pasa al secuenciador en el hueco del último compás
pin(14, 'c', 'secuenciador/voltageA', 'osc/1/frequency'); pin(15, 'c', 'secuenciador/voltageA', 'osc/2/frequency'); pin(16, 'c', 'secuenciador/key1', 'env/1/key');
// Arpegio
pin(18, 'c', 'secuenciador/voltageC', 'osc/8/frequency'); pin(19, 'c', 'secuenciador/voltageD', 'salida/5/level'); pin(20, 'a', 'osc/8/triPulse', 'salida/5');
quita(22.35, 'c', 'teclado/upper/pitch', 'osc/1/frequency'); quita(22.65, 'c', 'teclado/upper/pitch', 'osc/2/frequency');
pon(23.6, 'salida/5/power', true); mueve(23.5, 'osc/8/triangleLevel', 0, 1, 1.5);
quita(26, 'c', 'teclado/upper/gate', 'env/1/key');
mueve(27, 'osc/8/pulseLevel', 0, 0.43, 3);
pin(30, 'a', 'salida/5', 'eco'); pin(31, 'a', 'eco', 'salida/4'); pin(32, 'a', 'eco', 'salida/3', 'CYAN'); pon(32.6, 'salida/4/power', true); pon(33, 'salida/3/power', true);
mueve(35, 'lp/1/frequency', 6, 7.6, 6); mueve(36, 'salida/1/level', 9.4, 8.85, 4);
// Bombo
pin(29, 'c', 'secuenciador/key3', 'env/3/key'); pin(33.5, 'c', 'env/3', 'osc/4/frequency'); pin(34, 'a', 'osc/4/sineSaw', 'env/3'); pin(34.5, 'a', 'env/3', 'salida/1'); mueve(35, 'osc/4/sineLevel', 0, 1, 1);
// Las campanas, al secuenciador; el teclado de abajo se queda con los acordes
quita(40, 'c', 'teclado/lower/pitch', 'osc/5/frequency'); quita(40.5, 'c', 'teclado/lower/pitch', 'osc/6/frequency'); quita(41, 'c', 'teclado/lower/gate', 'env/2/key');
pin(41.5, 'c', 'secuenciador/voltageF', 'osc/5/frequency'); pin(42, 'c', 'secuenciador/voltageF', 'osc/6/frequency'); pin(42.5, 'c', 'secuenciador/key4', 'env/2/key');
pin(43, 'c', 'teclado/lower/pitch', 'osc/7/frequency'); pin(43.5, 'c', 'teclado/lower/pitch', 'osc/10/frequency'); pin(44, 'a', 'osc/7/sineSaw', 'lp/3'); pin(44.5, 'c', 'osc/10/triPulse', 'salida/3'); pin(44.7, 'c', 'osc/10/triPulse', 'salida/4'); pin(45, 'a', 'lp/3', 'salida/3'); pin(45.5, 'a', 'lp/3', 'salida/4');
mueve(46, 'osc/7/sawtoothLevel', 0, 0.71, 3); mueve(48.5, 'osc/10/triangleLevel', 0, 0.43, 3);
const raices = ARMONIA.filter(a => a.b >= 48).map(a => ({ b: a.b, d: a.d, n: a.bajo + (a.bajo < midi('mi2') ? 24 : 12) }));
nota('lower', raices, 0.08);
// Que giren
pin(53, 'c', 'osc/12/sineSaw', 'salida/3/level', 'CYAN'); pin(54, 'c', 'osc/12/sineSaw', 'invertor', 'CYAN'); pin(55, 'c', 'invertor', 'salida/4/level'); mueve(56, 'osc/12/sineLevel', 0, 0.9, 3);
mueve(60, 'osc/12/frequency', lento(0.6), lento(2.4), 8);
mueve(62, 'lp/3/frequency', 5, 6.6, 7);
mueve(68, 'eco/feedback', 4, 6.5, 3);
// Puente: se vacía, y el filtro canta
mueve(72, 'osc/12/frequency', lento(2.4), lento(0.35), 4); mueve(72, 'lp/1/frequency', 7.6, 5.2, 2); mueve(73, 'lp/1/response', 3, 6.5, 2);
pin(74, 'a', 'ruido/2', 'lp/4'); pin(75, 'a', 'lp/4', 'salida/3'); pin(75.5, 'a', 'lp/4', 'salida/4'); mueve(76, 'lp/4/level', 0, 6, 3); mueve(76, 'lp/4/frequency', 3, 6, 7);
mueve(78, 'lp/1/frequency', 5.2, 7.2, 5); mueve(83, 'lp/1/frequency', 7.2, 6, 3); mueve(84, 'lp/4/frequency', 6, 4.5, 4);
mueve(80, 'osc/2/pulseWidth', 0.55, 0.85, 3); mueve(84, 'osc/2/pulseWidth', 0.85, 0.3, 4);
// Las tripas del discanto
pin(86, 'c', 'teclado/upper/pitch', 'osc/9/frequency'); pin(86.6, 'c', 'teclado/upper/gate', 'salida/8/level'); pin(87.2, 'c', 'osc/11/sineSaw', 'osc/9/frequency', 'PURPLE'); pin(88.4, 'a', 'osc/9/triPulse', 'salida/8'); pon(89, 'salida/8/power', true); pin(89.6, 'a', 'salida/8', 'eco'); pin(90.2, 'a', 'salida/8', 'reverb', 'GREEN');
mueve(88, 'lp/1/frequency', 6, 8.2, 8); mueve(91, 'lp/4/frequency', 4.5, 8.2, 7.8); mueve(92, 'lp/4/level', 6, 9, 6); mueve(93, 'osc/12/frequency', lento(0.35), lento(6), 6);
// En el corte, el segundo oscilador sube una octava: de ahí al final canta arriba
mueve(96.4, 'osc/2/frequency', hz(DO * 1.003), hz(DO * 2.006), 2.2);
// Estalla
mueve(97.5, 'salida/1/level', 8.85, 8.93, 1.2); mueve(98, 'salida/6/level', 8.6, 8.8, 1);
pon(99, 'lp/4/level', 0); mueve(99, 'lp/3/frequency', 6.6, 8.2, 1); mueve(99, 'lp/1/response', 6.5, 3, 1); mueve(99, 'lp/2/frequency', 4.6, 6, 1); mueve(100, 'osc/12/frequency', lento(6), lento(1.5), 3); mueve(101, 'osc/1/sawtoothLevel', 0.71, 1, 1);
pin(102, 'a', 'osc/3/sineSaw', 'lp/2'); mueve(102.5, 'osc/3/sawtoothLevel', 0, 0.86, 1); mueve(104, 'osc/9/pulseLevel', 0, 0.86, 2);
mueve(98.6, 'hp/1/frequency', 7, 6, 0.5); mueve(100, 'osc/8/pulseLevel', 0.43, 1, 2); mueve(107, 'osc/10/pulseLevel', 0, 0.21, 1); mueve(109, 'eco/delay', 3, 4.5, 2);
pin(110, 'a', 'anillo/1', 'eco', 'GREEN'); mueve(111, 'env/2/decay', 7.6, 6.6, 1); mueve(112, 'osc/12/sineLevel', 0.9, 1, 2);
pin(113, 'a', 'osc/7/sineSaw', 'anillo/2/a'); pin(113.4, 'a', 'osc/8/triPulse', 'anillo/2/b'); pin(113.8, 'a', 'anillo/2', 'salida/4'); mueve(114, 'anillo/2/level', 0, 3.5, 3);
mueve(117, 'lp/3/frequency', 8.2, 5.5, 3); mueve(120, 'lp/3/frequency', 5.5, 9, 3); mueve(121, 'osc/12/frequency', lento(1.5), lento(5), 4);
// El discanto, a mano: baja en notas largas mientras la melodía corre
nota('upper', frase(111, 'si5 1.5,re6 1.5, mi-6 3, do6 2,re6 1, si-5 2.7'), 0.1);
nota('upper', frase(123, 'mi-6 2,do6 1, do6 2,mi-6 1, mi-6 1.5,do6 1.5, re6 3, si5 1.5,re6 1.5, mi-6 3, do6 2,si-5 1, si-5 2,mi-6 1, do6 2,re6 1, si5 2,mi-6 1, la-5 2,si-5 1, si-5 6'), 0.1);
mueve(129, 'lp/1/frequency', 8.2, 9, 4); mueve(133, 'eco/feedback', 6.5, 5, 2); mueve(135, 'lp/3/frequency', 9, 6, 3); mueve(138, 'lp/3/frequency', 6, 9.4, 6); mueve(141, 'osc/2/pulseLevel', 0.71, 1, 2); mueve(144, 'osc/12/frequency', lento(5), lento(0.5), 9);
// Final: se cierra todo menos las campanas, que repiten el lema a mano
for (const [i, m] of ['pitch', 'pitch', 'gate'].entries()) { quita(158.2 + i * 0.3, 'c', i < 2 ? 'secuenciador/voltageF' : 'secuenciador/key4', ['osc/5/frequency', 'osc/6/frequency', 'env/2/key'][i]); pin(159.2 + i * 0.3, 'c', `teclado/lower/${m}`, ['osc/5/frequency', 'osc/6/frequency', 'env/2/key'][i]); }
mueve(158, 'salida/3/level', 8.6, 2, 8); mueve(158.2, 'salida/4/level', 8.15, 2, 8); mueve(160, 'env/2/decay', 6.6, 8.2, 1); mueve(160.5, 'env/2/release', 7.6, 8.2, 1);
nota('lower', [...frase(161, 'sol6 1.5,mi-6 1.5,si-5 2, do6 1.5,sol5 1.5,mi-5 2, sol5 1.5,si-5 2'), ...frase(175, 'si-5 .5,si-5 .5, do6 1,fa6 1,re6 1.25, mi-6 6')]);
mueve(158.8, 'salida/6/level', 8.8, 9.15, 3);
boton(185, 'stop');
// El reloj, a mano: el tempo sube de vuelta en vuelta
for (let k = 1; k < TEMPO.length; k++) if (TEMPO[k - 1][0] >= 0 && TEMPO[k][1] !== TEMPO[k - 1][1]) mueve(TEMPO[k - 1][0], 'secuenciador/clockRate', TEMPO[k - 1][1], TEMPO[k][1], TEMPO[k][0] - TEMPO[k - 1][0]);
S.filter(x => x.mando === 'secuenciador/clockRate').forEach(x => { x.de = reloj(x.de); x.a = reloj(x.a); });

export const SUCESOS = S.sort((x, y) => x.b - y.b).map(x => ({ ...x, t: segundos(x.b) }));
export { MELODIA, MANO, NOTAS_BAJO, ARPEGIO, CAMPANAS };
