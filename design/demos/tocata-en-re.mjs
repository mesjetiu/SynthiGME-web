/**
 * «Una nave que no existe»: música electroacústica sobre la tocata en re menor, BWV 565, sin la fuga. La forma, las dinámicas y de
 * dónde son las notas, en tocata-en-re.md. De momento, las tres primeras partes.
 *
 * Las dos manos en octavas son dos voces: la mano (teclado de arriba, osc/1, env/1, a un lado) y su sombra (teclado de abajo, osc/2,
 * env/2, al otro), que llega cada vez más tarde. Donde se pisan, el anillo las multiplica: la piedra (salida/3). Cada nota de la mano
 * empieza en un golpe de metal (anillo/2, env/3, salida/7).
 */
import { Partitura, canal, de, hz, recto, filtro, hercios, midi } from './partitura.mjs';
import { PRINCIPIOS } from './tocata-principios.mjs';

const p = new Partitura('tocata-en-re', { faderDelAparato: true });
const LLANO = { s: 0, ppm: 60 };
const NOTA_0V = 36;
const voz = (sube) => hz(hercios(NOTA_0V + sube));
const va = (clave, puntos, curva) => puntos.slice(1).forEach(([s, v], i) => p.gesto(puntos[i][0], s, clave, v, curva));
/** Para medir la afinación: [parte, s0, s1, hercios, canal] (afinacion-partitura.py) */
export const SUENA = [];

// ── Lo que hay montado ──────────────────────────────────────────────────────
const MORDIENTE = { mode: 2, delay: 0, attack: 0.6, decay: 6.4, sustain: 6, release: 3.6, envelopeLevel: 0.6, signalLevel: 10 };
const MANOS = {
  ...de('teclado/upper', { pitchSpread: 9, gateLevel: 5, retrigger: 1 }), ...de('teclado/lower', { pitchSpread: 9, gateLevel: 5, retrigger: 1 }),
  ...de('osc/1', { frequency: voz(0.03), sineLevel: 0.85, sawtoothLevel: 1 }), ...de('osc/2', { frequency: voz(-12), sineLevel: 0.85, sawtoothLevel: 1 }),
  ...de('ruido/1', { colour: 7, level: 4 }),
  ...de('lp/1', { frequency: filtro(900), response: 2.5, level: 10 }), ...de('lp/2', { frequency: filtro(600), response: 2.5, level: 10 }),
  ...de('env/1', MORDIENTE), ...de('env/2', MORDIENTE), ...de('anillo/1', { level: 8 }),
  ...canal(1, 7, -0.5), ...canal(2, 7, 0.5), ...canal(3, 7, 0),
  // el golpe: la nota por un seno que no le es armónico, y que la sigue
  ...de('osc/9', { frequency: voz(17.6), sineLevel: 1, sawtoothLevel: 0 }), ...de('anillo/2', { level: 10 }), ...de('env/3', { mode: 2, delay: 0, attack: 0, decay: 5.6, sustain: 0, release: 5.6, envelopeLevel: 0, signalLevel: 10 }), ...canal(7, 7, -0.15)
};
const GOLPE = [['control', 'teclado/upper/pitch', 'osc/9/frequency'], ['audio', 'osc/9/sineSaw', 'anillo/2/b']];
const DOS_MANOS = [
  ['control', 'teclado/upper/pitch', 'osc/1/frequency'], ['control', 'teclado/upper/gate', 'env/1/key'], ['control', 'env/1', 'lp/1/frequency'],
  ['audio', 'osc/1/sineSaw', 'lp/1'], ['audio', 'ruido/1', 'lp/1'], ['audio', 'lp/1', 'env/1'], ['audio', 'env/1', 'salida/1'],
  ['control', 'teclado/lower/pitch', 'osc/2/frequency'], ['control', 'teclado/lower/gate', 'env/2/key'], ['control', 'env/2', 'lp/2/frequency'],
  ['audio', 'osc/2/sineSaw', 'lp/2'], ['audio', 'lp/2', 'env/2'], ['audio', 'env/2', 'salida/2'],
  ['audio', 'env/1', 'anillo/1/a'], ['audio', 'env/2', 'anillo/1/b'], ['audio', 'anillo/1', 'salida/3'],
  ...GOLPE, ['audio', 'osc/1/sineSaw', 'anillo/2/a'], ['audio', 'anillo/2', 'env/3'], ['control', 'teclado/upper/gate', 'env/3/key'], ['audio', 'env/3', 'salida/7']
];
// PRINCIPIO=a|b|c, mientras Carlos no elija; sin decir, el de la primera versión
const OTRO = PRINCIPIOS[process.env.PRINCIPIO];
p.parte(0);
if (!OTRO) p.poner(0, MANOS).pines(0, DOS_MANOS, 0);

// ── 1. Hay alguien ──────────────────────────────────────────────────────────
/** Un gesto, a las dos voces: [cuánto después, nota, dura]. La sombra, una octava abajo y `tarde`; `seDespega`, lo que se retrasa de más al acabar */
const gesto = (s, notas, tarde = 0, seDespega = 0, parte = '1') => {
  const fin = notas.at(-1)[0] + notas.at(-1)[2];
  for (const [lado, baja, c, t] of [['upper', 0, 1, () => 0], ['lower', 12, 2, (x) => tarde + seDespega * x / fin]]) {
    const l = notas.map(([x, n, d]) => { const b = s + x + t(x); return { b, n, d: s + x + d + t(x + d) - b }; });
    p.notas(lado, l, LLANO, { corta: 0.006 });
    SUENA.push(...l.filter(({ d }) => d > 0.1).map(({ b, n, d }) => [`${parte} ${c === 1 ? 'mano' : 'sombra'}`, b, b + d, hercios(n - baja), c]));
  }
};
/** «la5 .07, - .1, sol5 .09»: dónde cae cada una desde el principio del gesto */
const dicho = (texto) => { let s = 0; return texto.split(',').map(x => { const [n, d] = x.trim().split(/\s+/); const r = n === '-' ? null : [s, midi(n), +d]; s += +d; return r; }).filter(Boolean); };
const L1 = 0.6, L2 = L1 + 4.2, L3 = L2 + 4.4;
const nivel = (s, a, b, c, d) => p.poner(s, { 'salida/1/level': a, 'salida/2/level': b, 'salida/3/level': c, 'salida/7/level': d });
/** La sombra se va de tono mientras dura el calderón, y vuelve */
const seVa = (a, z, cuanto) => p.gesto(a, a + (z - a) * 0.8, 'osc/2/frequency', voz(-12 - cuanto)).gesto(a + (z - a) * 0.8, z, 'osc/2/frequency', voz(-12));
if (!OTRO) {
  nivel(0.1, 7.5, 7.5, 6.8, 7.8);
  gesto(L1, dicho('la5 .075,sol5 .075,la5 .95,- .13,sol5 .085,fa5 .085,mi5 .09,re5 .1,do+5 .24,re5 .5'));
  nivel(L2 - 0.5, 7.9, 7.9, 7.6, 8.3);
  p.poner(L2 - 0.5, { 'lp/1/frequency': filtro(1000), 'lp/2/frequency': filtro(800), 'anillo/1/level': 9 });
  gesto(L2, dicho('la4 .08,sol4 .08,la4 1.05,- .15,mi4 .12,fa4 .13,do+4 .3,re4 .6'), 0.05);
  seVa(L2 + 0.4, L2 + 1.25, 0.1);
  nivel(L3 - 0.5, 8.3, 8.3, 8.2, 8.8);
  p.poner(L3 - 0.5, { 'lp/1/frequency': filtro(1300), 'lp/2/frequency': filtro(1000), 'anillo/1/level': 10 });
  gesto(L3, dicho('la3 .085,sol3 .085,la3 1.3,- .16,sol3 .11,fa3 .12,mi3 .14,re3 .17,do+3 .42,re3 .75'), 0.09, 0.09);
  seVa(L3 + 0.45, L3 + 1.6, 0.22);
}

// ── 2. El montón ────────────────────────────────────────────────────────────
const P2 = OTRO ? OTRO(p, SUENA) : L3 + 5.9;
p.parte(P2);
// Las dos manos callan: fuera sus pines, que calladas gastan igual
if (!OTRO) DOS_MANOS.forEach((x, i) => p.quita(P2 - 1.9 + 0.016 * i, ...x));
// El re de debajo, y las seis negras de Ringk, cada una en un oscilador
const RE1 = hercios(26);
const MONTON = ['do+3', 'mi3', 'sol3', 'si-3', 'do+4', 'mi4'].map(midi), ENTRA = [2.2, 4, 5.5, 6.8, 7.9, 8.8].map(x => P2 + x);
// Lo que había dentro: re mayor, justo, para que no bata nada
const DENTRO = [2, 2.5, 3, 3, 4, 5].map(x => x * 2 * hercios(26));
const RUGE = P2 + 14, VACIO = RUGE + 2.4, CALLA2 = VACIO + 3.4;
if (!OTRO) p.poner(P2 - 1, de('osc/9', { frequency: hz(2 * RE1), sineLevel: 0, sawtoothLevel: 0 }));
p.poner(P2 - 0.1, { ...de('osc/12', { range: 'hi', frequency: hz(5.2), sineLevel: 0 }), ...canal(4, 8.95, -0.6), ...canal(5, 8.95, 0.6), ...canal(6, 8.95, 0) });
MONTON.forEach((n, i) => p.poner(P2 - 0.1, de(`osc/${i + 3}`, { frequency: hz(hercios(n - 2)), sineLevel: 0, sawtoothLevel: 0 })));
p.pines(P2 + 0.05, [['audio', 'osc/9/sineSaw', 'salida/6'], ...MONTON.flatMap((_, i) => [['audio', `osc/${i + 3}/sineSaw`, `salida/${4 + i % 2}`], ['control', 'osc/12/sineSaw', `osc/${i + 3}/frequency`, 'CYAN']])]);
va('osc/9/sineLevel', [[P2, 0], [P2 + 2.5, 0.45], [P2 + 8, 0.7], [RUGE - 0.5, 1], [VACIO, 0.6], [CALLA2 - 0.6, 0.55], [CALLA2, 0]]);
va('osc/9/sawtoothLevel', [[P2 + 8, 0], [RUGE, 1], [VACIO - 0.6, 0]]);
MONTON.forEach((n, i) => {
  const o = `osc/${i + 3}`, s = ENTRA[i];
  // Resbala hasta su nota desde dos semitonos por debajo, y luego se tuerce, cada una por su lado
  va(`${o}/frequency`, [[s, 0], [s + 0.8, hz(hercios(n))]]);
  va(`${o}/frequency`, [[P2 + 10.5, 0], [RUGE, hz(hercios(n + [-0.7, 0.45, -0.35, 0.6, -0.5, 0.8][i]))], [RUGE + 1.1, hz(DENTRO[i])]]);
  va(`${o}/sineLevel`, [[s, 0], [s + 0.5, 0.55], [P2 + 10.5, 0.75], [RUGE - 0.5, 1], [VACIO, 0.7], [CALLA2 - 1, 0.66], [CALLA2 - 0.1 * i, 0]]);
  va(`${o}/sawtoothLevel`, [[s + 0.6, 0], [P2 + 10.5, 0.45], [RUGE - 0.3, 1], [RUGE + 1.3, 0]]);
  SUENA.push(['2 entra', s + 0.8, P2 + 10.3, hercios(n), 4 + i % 2], ['2 dentro', VACIO, CALLA2 - 1, DENTRO[i], 4 + i % 2]);
});
// El temblor que se hace gruñido, y el gruñido, rugido
va('osc/12/sineLevel', [[P2 + 8.8, 0], [P2 + 11, 0.4], [RUGE, 1], [RUGE + 1.4, 0]]);
va('osc/12/frequency', [[P2 + 9.5, 0], [RUGE - 0.4, hz(118)]]);

// ── 3. Las carreras ─────────────────────────────────────────────────────────
const P3 = CALLA2 + 1.9;
p.despejaDe(CALLA2 + 0.3, ['osc/12', 'osc/3', 'osc/4', 'osc/5', 'osc/6', 'osc/7', 'osc/8', 'osc/9']);
// Las manos, que con otro principio no han sonado todavía; y fuera el muelle
if (OTRO) p.poner(CALLA2 + 0.5, MANOS).poner(CALLA2 + 0.52, { 'anillo/1/level': 10, 'salida/8/level': 0 }).quita(CALLA2 + 0.55, 'audio', 'reverb', 'salida/8');
p.pines(P3 - 1.2, DOS_MANOS).poner(P3 - 0.7, { 'osc/9/frequency': voz(17.6), 'osc/9/sineLevel': 1 });
p.parte(P3 - 0.1);
const MOTIVO = [['re4', 'mi4', 'do+4'], ['fa4', 'sol4', 'mi4'], ['la4', 'si-4', 'sol4']].map(l => l.map(midi));
/** Los tresillos de Bach, repetidos lo que se diga, con las dos semicorcheas de paso, hasta el la */
const sigue = (veces, sube) => [midi('do+4'), ...MOTIVO.flatMap((m, i) => [...Array(veces[i]).fill(m).flat(), ...(i < 2 ? m.slice(0, 2) : [m[0]])])].map(n => n + sube);
/** Las pone en el tiempo, de r0 a r1 notas por segundo */
const corre = (notas, r0, r1, queda = 0.1) => { let x = 0; return notas.map((n, i) => { const d = 1 / (r0 * (r1 / r0) ** (i / (notas.length - 1))), r = [x, n, d]; x += d; return i === notas.length - 1 ? [r[0], n, queda] : r; }); };
const finDe = (l) => l.at(-1)[0] + l.at(-1)[2];
p.poner(P3 - 0.6, { ...de('env/1', { decay: 5.4, sustain: 5, release: 3.8 }), ...de('env/2', { decay: 5.4, sustain: 5, release: 3.8 }), 'ruido/1/level': 2, 'lp/1/response': 3, 'lp/2/response': 3, 'lp/1/frequency': filtro(700), 'lp/2/frequency': filtro(500), 'anillo/1/level': 5 });
const C1 = corre(sigue([3, 5, 8], 0), 4, 24, 0.14), F1 = P3 + finDe(C1);
gesto(P3, C1, 0.04, 0.46, '3a');
nivel(P3 - 0.5, 7.4, 7.4, 7.5, 7.2);
const sube3 = (a, z, l) => l.forEach(([c, v]) => p.gesto(a, z, c, v));
sube3(P3 + 0.5, F1, [['salida/1/level', 8.5], ['salida/2/level', 8.5], ['salida/3/level', 8.8], ['salida/7/level', 8.1], ['lp/1/frequency', filtro(1900)], ['lp/2/frequency', filtro(1500)]]);
// La segunda: con portamento, la escalera se hace rampa
const P3B = F1 + 0.5 + 1.9, C2 = corre(sigue([4, 8, 14], 12), 12, 30, 0.16), F2 = P3B + finDe(C2);
nivel(P3B - 0.5, 7.9, 7.9, 8, 7.6);
p.poner(P3B - 0.5, { 'anillo/1/level': 6.5, 'lp/1/frequency': filtro(1200), 'lp/2/frequency': filtro(900) });
const LIMA = [['upper', 1], ['lower', 2]].flatMap(([l, n]) => [['control', `teclado/${l}/pitch`, `slew/${n}`], ['control', `slew/${n}`, `osc/${n}/frequency`]]), DIRECTO = [['control', 'teclado/upper/pitch', 'osc/1/frequency'], ['control', 'teclado/lower/pitch', 'osc/2/frequency']];
p.poner(P3B - 0.5, { 'slew/1/rate': 1, 'slew/2/rate': 1 }).pines(P3B - 0.48, LIMA); DIRECTO.forEach(x => p.quita(P3B - 0.4, ...x));
gesto(P3B, C2, 0.25, 0.65, '3b');
p.gesto(P3B + 0.8, F2, 'slew/1/rate', 3.4).gesto(P3B + 1.2, F2 + 0.6, 'slew/2/rate', 3.4).pines(F2 + 1.3, DIRECTO); LIMA.forEach(x => p.quita(F2 + 1.4, ...x));
sube3(P3B + 0.3, F2, [['salida/1/level', 8.75], ['salida/2/level', 8.85], ['salida/3/level', 9], ['salida/7/level', 8.3], ['lp/1/frequency', filtro(3200)], ['lp/2/frequency', filtro(2600)]]);
// La tercera: la caída de Bach, y dos octavas más, hasta donde no quedan notas. Abajo se cansa
const CAE = 'sol5 si-5 mi5,fa5 la5 re5,mi5 sol5 do5,re5 fa5 si-4,do5 mi5 la4,si-4 re5 sol4,la4 do5 fa4,sol4 si-4 mi4,fa4 la4 re4,mi4 sol4 do+4'.split(',').map(g => g.trim().split(' ').map(midi));
const MAS = CAE.slice(3).map(g => g.map(n => n - 12)), CAIDA = [...CAE.flatMap(g => [...g, ...g]), ...MAS.flat(), ...MAS.flat().map(n => n - 12)];
const P3C = F2 + 0.9 + 1.6, rapida = corre(CAIDA.slice(0, -9), 13, 26), x0 = rapida.at(-1)[0] + 0.04;
let x = x0; const lenta = CAIDA.slice(-9).map((n, i) => { const d = 0.045 * 1.32 ** i, r = [x, n, d]; x += d; return r; });
lenta.at(-1)[2] = 0.9;
const C3 = [...rapida.slice(0, -1), [rapida.at(-1)[0], rapida.at(-1)[1], 0.04], ...lenta], F3 = P3C + finDe(C3);
nivel(P3C - 0.5, 8.6, 8.4, 8.7, 8.3);
p.poner(P3C - 0.5, { 'anillo/1/level': 6.5, 'lp/1/frequency': filtro(2800), 'lp/2/frequency': filtro(2200) });
gesto(P3C, C3, 0.4, 0.9, '3c');
sube3(P3C + 1, F3, [['salida/1/level', 7.4], ['salida/3/level', 7.2], ['salida/7/level', 7.4], ['lp/1/frequency', filtro(420)], ['salida/1/pan', 0.4]]);
sube3(P3C + 1.5, F3 + 0.9, [['salida/2/level', 7.2], ['lp/2/frequency', filtro(300)], ['salida/2/pan', -0.4]]);
export const FIN = F3 + 1.3;
export const SITIOS = { L1, L2, L3, P2, RUGE, VACIO, CALLA2, P3, F1, P3B, F2, P3C, F3, FIN };

export default p.sesion({ nombre: 'Una nave que no existe', fecha: '2027-01-01T12:00:00.000Z', duracion: FIN + 1.2 });
