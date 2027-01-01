/**
 * «Una nave que no existe»: música electroacústica sobre la tocata en re menor, BWV 565, sin la fuga. La forma, las dinámicas y de
 * dónde son las notas, en tocata-en-re.md. De momento, las tres primeras partes.
 *
 * Seis barras de bronce (osc/1-6, a los lados), que por dos senos ajenos (osc/7 y 8) son metal (salida/3 y 4) y por un ruido muy grave,
 * roce (salida/5); el gong de debajo (osc/9), el muelle y el eco. No se desmonta: en la 2 las barras se quedan y se hacen acorde, y en la 3
 * cuatro se golpean y las otras dos pasan a ser la lengüeta (teclado de arriba) y el aire (teclado de abajo).
 */
import { Partitura, canal, de, hz, lento, recto, filtro, hercios, midi } from './partitura.mjs';

const p = new Partitura('tocata-en-re', { faderDelAparato: true });
const LLANO = { s: 0, ppm: 60 };
const va = (clave, puntos, curva) => puntos.slice(1).forEach(([s, v], i) => p.gesto(puntos[i][0], s, clave, v, curva));
/** Para medir la afinación: [parte, s0, s1, hercios, canal] (afinacion-partitura.py) */
export const SUENA = [];
/** «la5 .07, - .1, sol5 .09»: dónde cae cada una desde el principio del gesto */
const dicho = (texto) => { let s = 0; return texto.split(',').map(x => { const [n, d] = x.trim().split(/\s+/); const r = n === '-' ? null : [s, midi(n), +d]; s += +d; return r; }).filter(Boolean); };
/** El mando de nivel de un oscilador para esa parte de su amplitud: es logarítmico */
const niv = (a) => Math.log(1 + 99 * a) / Math.log(100);

// ── 1. Hay alguien: el bronce ───────────────────────────────────────────────
// Un arco sobre el borde de una campana. Una barra por nota, frotada, y ninguna se apaga del todo: la caída se queda en el aire hecha acorde
p.parte(0);
const BARRAS = [1, 2, 3, 4, 5, 6];
p.poner(0, {
  // el re de abajo, que es el mismo que recoge la parte 2
  ...de('osc/9', { frequency: hz(hercios(midi('re2'))), sineLevel: 0, sawtoothLevel: 0 }), ...canal(6, 8.95, 0),
  ...Object.assign({}, ...BARRAS.map(o => de(`osc/${o}`, { frequency: 6, sineLevel: 0, sawtoothLevel: 0 }))),
  // el metal: todas por dos senos que no les son nada, uno a cada lado
  ...de('osc/7', { frequency: hz(1187), pulseLevel: 1, pulseWidth: 0.5, triangleLevel: 0 }), ...de('osc/8', { frequency: hz(1931), pulseLevel: 1, pulseWidth: 0.5, triangleLevel: 0 }), ...de('lp/2', { frequency: filtro(900), response: 1.5, level: 9 }), ...de('lp/3', { frequency: filtro(1100), response: 1.5, level: 9 }), ...de('eco', { delay: 3.4, mix: 10, feedback: 4.5, level: 8 }), ...de('anillo/1', { level: 9 }), ...de('anillo/2', { level: 9 }),
  // el roce: todas por un ruido muy grave
  ...de('ruido/1', { colour: 2, level: 10 }), ...de('lp/1', { frequency: filtro(70), response: 0, level: 10 }), ...de('anillo/3', { level: 10 }),
  ...de('osc/12', { range: 'lo', frequency: lento(0.31), sineLevel: niv(0.45) }), ...de('invertor', { gain: -5 }), ...de('azar', { mean: 2, variance: 3, voltage1: 8, voltage2: 8, key: 0 }), ...de('slew/1', { rate: 2.5 }),
  ...de('reverb', { mix: 10, level: 9 }), ...canal(1, 7.8, -0.75), ...canal(2, 7.8, 0.75), ...canal(3, 7, -0.95), ...canal(4, 7, 0.95), ...canal(5, 7, 0), ...canal(7, 7.1, 0.8), ...canal(8, 8.8, -0.5)
});
p.pines(0, [
  ...BARRAS.map(o => ['audio', `osc/${o}/sineSaw`, `salida/${o % 2 ? 1 : 2}`]), ...BARRAS.flatMap(o => [1, 2, 3].map(r => ['audio', `osc/${o}/sineSaw`, `anillo/${r}/a`])),
  ['audio', 'osc/7/triPulse', 'anillo/1/b'], ['audio', 'osc/8/triPulse', 'anillo/2/b'], ['audio', 'ruido/1', 'lp/1'], ['audio', 'lp/1', 'anillo/3/b'], ['audio', 'anillo/1', 'lp/2'], ['audio', 'lp/2', 'salida/3'], ['audio', 'anillo/2', 'lp/3'], ['audio', 'lp/3', 'salida/4'], ['audio', 'osc/9/sineSaw', 'anillo/1/a'], ['audio', 'osc/9/sineSaw', 'anillo/2/a'], ['audio', 'reverb', 'eco'], ['audio', 'eco', 'salida/7'],
  ['control', 'slew/1', 'osc/8/frequency', 'PURPLE'], ['audio', 'anillo/3', 'salida/5'],
  ['control', 'osc/12/sineSaw', 'salida/3/level', 'CYAN'], ['control', 'osc/12/sineSaw', 'invertor'], ['control', 'invertor', 'salida/4/level', 'CYAN'], ['control', 'azar/voltage1', 'slew/1'], ['control', 'slew/1', 'salida/5/level', 'CYAN'],
  ...[1, 2, 3, 4, 5].map(c => ['audio', `salida/${c}`, 'reverb']), ['audio', 'reverb', 'salida/8'], ['audio', 'osc/9/sineSaw', 'salida/6']
], 0);
const P2 = 23, libre = {};
/** Una barra: cuándo, nota, lo que tarda en hincharse, hasta cuándo se sostiene, lo que tarda en irse, y cuánto */
const frota = (o, s, n, sube, hasta, cola, a, roza = 0) => {
  const q = typeof n === 'string' ? midi(n) : n;
  if (libre[o] > s) throw new Error(`la barra ${o} suena todavía en ${s}`);
  p.poner(s - 0.03, { [`osc/${o}/frequency`]: hz(hercios(q) + roza) });
  va(`osc/${o}/sineLevel`, [[s, 0], [s + sube, niv(a)], [hasta, niv(a * 0.7)], [hasta + cola, 0]], recto);
  // El arco raspa: un diente, que se va antes que el cuerpo
  va(`osc/${o}/sawtoothLevel`, [[s, 0], [s + sube, niv(a * 0.3)], [hasta, niv(a * 0.1)], [hasta + cola * 0.6, 0]], recto);
  libre[o] = hasta + cola + 0.05;
  if (hasta - s - sube > 0.25 && !roza) SUENA.push(['1 bronce', s + sube, hasta, hercios(q), o % 2 ? 1 : 2]);
};
const METAL = (c, l) => va(`salida/${c}/level`, l);
// Un arco sobre el borde: el la, de la nada a todo en segundo y medio
frota(1, 0.06, 'la4', 0.5, 1.45, 0.06, 0.8); frota(2, 0.06, 'la4', 0.7, 1.45, 0.06, 0.7, 1.1); frota(6, 0.1, 'la5', 0.5, 1.5, 0.5, 0.3);
frota(3, 1.49, 'sol4', 0.05, 1.6, 1.8, 0.8);
frota(1, 1.66, 'la4', 0.04, 3.3, 3.2, 0.85); frota(2, 1.66, 'la4', 0.04, 3.3, 3.6, 0.75, 0.8);
// La caída, que se queda sonando
frota(4, 3.75, 'fa4', 0.05, 4, 3.3, 0.7); frota(5, 3.95, 'mi4', 0.05, 4.2, 1.2, 0.7);
frota(3, 3.55, 'sol4', 0.05, 3.8, 0.6, 0.7);
frota(6, 4.2, 're4', 0.05, 4.5, 2.6, 0.7); frota(3, 4.5, 'do+4', 0.08, 5.5, 2.2, 0.8); frota(5, 5.5, 're4', 0.25, 6.3, 1.9, 0.6);
// Otra, más grave y más lenta
const B = 8.4;
frota(1, B, 'la3', 1.2, B + 1.3, 0.07, 0.9); frota(2, B, 'la3', 1.2, B + 1.3, 0.07, 0.8, 0.7); frota(6, B + 0.2, 'mi5', 1, B + 1.4, 1.2, 0.25);
frota(3, B + 1.34, 'sol3', 0.05, B + 1.47, 2, 0.9);
frota(1, B + 1.54, 'la3', 0.05, B + 3.5, 3, 0.95); frota(2, B + 1.54, 'la3', 0.05, B + 3.5, 3.4, 0.85, 0.6);
frota(4, B + 3.6, 'mi3', 0.06, B + 3.9, 3, 0.85); frota(5, B + 3.9, 'fa3', 0.06, B + 4.2, 3, 0.85); frota(3, B + 4.25, 'do+3', 0.1, B + 5.4, 2.4, 0.95); frota(6, B + 5.4, 're3', 0.3, B + 6.4, 2, 0.8);
// Y la tercera, todo el bronce: el do♯ y el re a la vez, que se pelean, hasta que son uno
const C = 17;
frota(1, C, 'la2', 0.9, C + 2.2, 2.6, 1); frota(2, C, 'la2', 0.9, C + 2.2, 2.6, 0.9, 0.5); frota(6, C + 0.3, 'la3', 1, C + 1.6, 1.2, 0.5);
frota(3, C + 2, 'sol2', 0.1, C + 2.3, 0.5, 0.9); frota(4, C + 2.3, 'fa2', 0.1, C + 2.6, 2, 0.9); frota(5, C + 2.6, 'mi2', 0.1, C + 2.9, 2, 0.9);
frota(3, C + 2.9, 'do+3', 0.2, C + 4.4, 1, 0.9); p.gesto(C + 3.7, C + 4.5, 'osc/3/frequency', hz(hercios(midi('re3')))); frota(6, C + 2.95, 're3', 0.2, C + 4.4, 1.1, 0.9);
METAL(3, [[0, 0], [0.5, 8.05], [1.3, 8.15], [1.9, 7.55], [3.3, 6.85], [4.5, 7.65], [7.4, 6.45], [B, 6.75], [B + 1.3, 8.25], [B + 3.3, 7.05], [B + 4.3, 7.85], [B + 7, 6.65], [C, 7.05], [C + 1, 8.45], [C + 2.9, 8.25], [C + 4.6, 5.45]]);
METAL(4, [[0, 0], [0.6, 7.85], [1.3, 7.95], [2.4, 7.45], [3.6, 6.65], [4.8, 7.65], [7.6, 6.45], [B, 6.75], [B + 1.3, 7.95], [B + 3.6, 6.75], [B + 4.5, 7.75], [B + 7, 6.65], [C, 7.05], [C + 1.2, 8.25], [C + 3, 8.05], [C + 4.6, 5.45]]);
for (const c of [1, 2]) METAL(c, [[0, 0], [0.6, 8.8], [3, 8.7], [6, 8.5], [B + 1.3, 9.1], [B + 4, 9], [C + 1, 8.95], [C + 4, 8.8], [P2 - 0.6, 7]]);
METAL(5, [[0, 0], [1.2, 9], [3, 8], [B + 1.2, 9.3], [B + 3.5, 8.3], [C + 1, 9.3], [C + 3, 8.8]]);
// El arco aprieta, y el metal se abre
for (const [f, x] of [['lp/2', 1], ['lp/3', 1.3]]) va(`${f}/frequency`, [[0.05, 0], [1.3, filtro(5200 * x)], [3.3, filtro(1500 * x)], [3.6, filtro(3800 * x)], [7.5, filtro(700 * x)], [B, filtro(600 * x)], [B + 1.3, filtro(5600 * x)], [B + 3.4, filtro(1200 * x)], [B + 4.3, filtro(3400 * x)], [B + 7.5, filtro(500 * x)], [C, filtro(450 * x)], [C + 1.6, filtro(6000 * x)], [C + 3, filtro(3000 * x)], [C + 5, filtro(500 * x)]]);
// El metal se tuerce despacio, cada lado hacia donde quiere
va('osc/7/frequency', [[0, 0], [1.4, hz(1260)], [3.5, hz(1120)], [B, hz(760)], [B + 3, hz(690)], [C, hz(430)], [C + 4.5, hz(310)]]);
va('osc/8/frequency', [[0, 0], [1.4, hz(2120)], [3.5, hz(1870)], [B, hz(1170)], [B + 3, hz(1240)], [C, hz(640)], [C + 4.5, hz(700)]]);
// El gong de debajo
va('osc/9/sineLevel', [[5.4, 0], [5.6, niv(0.55)], [8.2, niv(0.1)], [B + 5.3, niv(0.05)], [B + 5.5, niv(0.7)], [C, niv(0.15)], [C + 2.8, niv(0.15)], [C + 3.1, niv(0.8)], [P2, niv(0.1)]], recto);


// ── 2. El montón ────────────────────────────────────────────────────────────
// El bronce no se desmonta: las mismas seis barras, que ahora van llegando y ya no se van, cada una con la mordida de la llamada.
// Se tuercen, se hacen rugido, y el metal, que no era nada de nadie, resbala hasta ser los armónicos del re: lo de dentro era re mayor
p.parte(P2);
/** Azar que sale siempre igual */
const dado = ((x) => () => { x = (x * 1664525 + 1013904223) % 4294967296; return x / 4294967296; })(11);
const mezcla = (a, b, x) => a + (b - a) * x;
const RE1 = hercios(26);
const MONTON = ['do+3', 'mi3', 'sol3', 'si-3', 'do+4', 'mi4'].map(midi), ENTRA = [0.7, 2.7, 4.4, 5.9, 7.2, 8.3].map(x => P2 + x);
const DENTRO = [4, 5, 6, 6, 8, 10];   // veces el re de abajo del todo: las seis, y el metal también, son armónicos suyos
const SE_TUERCE = P2 + 9.5, RUGE = P2 + 14, VACIO = RUGE + 2.2, CALLA2 = VACIO + 4.6, P3 = CALLA2 + 0.8;
p.poner(P2 - 0.4, { ...de('osc/10', { frequency: hz(5.2), sineLevel: 0, sawtoothLevel: 0 }) });
BARRAS.forEach((o, i) => {
  const s = ENTRA[i], n = MONTON[i], f = hz(hercios(n)), L = [], F = [];
  // La mordida, y la barra se queda; respira a su paso, y según se llena aquello aprieta más
  p.poner(s - 0.03, { [`osc/${o}/frequency`]: f });
  F.push([s + 0.13, f], [s + 0.15, hz(hercios(n - (i % 3 ? 2 : 1)))], [s + 0.27, hz(hercios(n - (i % 3 ? 2 : 1)))], [s + 0.3, f]);
  L.push([s, 0], [s + 0.05, 0.5], [s + 0.3, 0.6]);
  const paso = 0.62 + 0.11 * i;
  let t = s + 0.3, lado = 1;
  while (t + paso < RUGE - 0.6) {
    t += paso; lado = -lado;
    const x = Math.max(0, (t - SE_TUERCE) / (RUGE - SE_TUERCE)), lleno = mezcla(0.42, 0.6, (t - P2) / 14);
    L.push([t, lleno * (1 + lado * mezcla(0.5, 0.15, x))]);
    F.push([t, hz(hercios(n + (dado() - 0.5) * 0.14 + x * [-0.7, 0.45, -0.35, 0.6, -0.5, 0.8][i]))]);
  }
  L.push([RUGE - 0.3, 0.72], [RUGE + 0.5, 0.7]); F.push([RUGE, F.at(-1)[1]], [RUGE + 1.3, hz(DENTRO[i] * RE1)]);
  // Dentro: la luz va de una a otra, y de lado a lado
  const vuelta = [1.9, 1.25, 1.55, 1.05, 1.4, 0.9][i]; t = RUGE + 1.3 + 0.2 * i; lado = i % 2 ? 1 : -1;
  // La cuarta se aparta: va a llamar
  const seVa = i === 3 ? VACIO - 0.5 : CALLA2 - [0.5, 1.5, 0.2, 0, 1.2, 1.8][i];
  while (t + vuelta / 2 < seVa) { t += vuelta / 2; lado = -lado; L.push([t, lado > 0 ? 0.46 : 0.1]); F.push([t, hz(DENTRO[i] * RE1 * 2 ** ((dado() - 0.5) * 9 / 1200))]); }
  L.push([seVa + 0.7, 0]);
  va(`osc/${o}/sineLevel`, L.map(([s, a]) => [s, niv(a)]));
  va(`osc/${o}/frequency`, F);
  va(`osc/${o}/sawtoothLevel`, [[s, 0], [s + 0.05, niv(0.2)], [s + 0.9, niv(0.05)], [SE_TUERCE, niv(0.1)], [RUGE - 0.3, niv(0.62)], [RUGE + 0.3, niv(0.5)], [RUGE + 1.5, niv(0.02)], [seVa, 0]]);
  if (i !== 3) SUENA.push(['2 dentro', VACIO + 0.2, seVa - 0.2, DENTRO[i] * RE1, o % 2 ? 1 : 2]);
});
// El temblor que se hace gruñido, y el gruñido, rugido
p.pines(SE_TUERCE - 0.9, BARRAS.map(o => ['control', 'osc/10/sineSaw', `osc/${o}/frequency`, 'CYAN']));
va('osc/10/sineLevel', [[SE_TUERCE - 0.7, 0], [P2 + 11, 0.4], [RUGE, 1], [RUGE + 1.3, 0]]);
va('osc/10/frequency', [[P2 + 9.5, 0], [RUGE - 0.4, hz(118)]]);
BARRAS.forEach((o, i) => p.quita(RUGE + 1.45 + 0.016 * i, 'control', 'osc/10/sineSaw', `osc/${o}/frequency`));
// El metal: barre despacio, los dos lados cruzándose; sube con el rugido, y cae en el re de arriba y en su la
va('osc/7/frequency', [[P2, 0], [P2 + 4, hz(520)], [P2 + 8, hz(410)], [RUGE, hz(1480)], [RUGE + 1.5, hz(16 * RE1)]]);
va('osc/8/frequency', [[P2, 0], [P2 + 3.5, hz(430)], [P2 + 8.5, hz(930)], [RUGE, hz(2350)], [RUGE + 1.5, hz(24 * RE1)]]);
p.gesto(RUGE, VACIO, 'azar/voltage1', 1.5);
/** Oleadas, de un lado a otro, cada vez más seguidas, hasta el rugido: de v0 a v1, y `salto` arriba y abajo */
const olas = (v0, v1, signo, salto = 0.5) => { const l = []; for (let t = SE_TUERCE + 0.5, d = 0.62, s = signo; t < RUGE - 0.2; t += d, d *= 0.87, s = -s) l.push([t, mezcla(v0, v1, (t - SE_TUERCE) / (RUGE - SE_TUERCE)) + s * salto]); return l; };
METAL(3, [[P2 - 0.2, 0], [P2 + 1.2, 7.3], [P2 + 3, 7], [P2 + 5, 7.7], [P2 + 7, 7.2], [SE_TUERCE, 7.7], ...olas(7.5, 8.1, 1), [RUGE, 8.25], [RUGE + 1.5, 7.9], [VACIO + 1.5, 8.3], [VACIO + 2.8, 7.6], [CALLA2, 6.2]]);
METAL(4, [[P2 - 0.2, 0], [P2 + 2, 7.4], [P2 + 4, 6.9], [P2 + 6, 7.8], [P2 + 8, 7.2], [SE_TUERCE + 0.4, 7.6], ...olas(7.5, 8.2, -1), [RUGE, 8.4], [RUGE + 1.5, 7.7], [VACIO + 0.8, 7.5], [VACIO + 2.2, 8.3], [CALLA2, 6.2]]);
for (const c of [1, 2]) METAL(c, [[P2 - 0.1, 0], [P2 + 0.5, 8.1], [P2 + 8, 8.3], [RUGE, 8.7], [VACIO, 8.1], [CALLA2, 8]]);
METAL(5, [[P2 - 0.1, 0], [P2 + 2, 8.6], [P2 + 4.2, 7.6], [P2 + 6.5, 8.7], [P2 + 8.5, 8], [RUGE, 9.2], [VACIO, 7.6], [CALLA2 - 1, 8]]);
for (const [f, x, d] of [['lp/2', 1, 0], ['lp/3', 1.3, 0.7]]) va(`${f}/frequency`, [[P2, 0], [P2 + 1.8 + d, filtro(1500 * x)], [P2 + 3.8 + d, filtro(700 * x)], [P2 + 6 + d, filtro(2300 * x)], [P2 + 8 + d, filtro(900 * x)], ...olas(filtro(1100 * x), filtro(4200 * x), d ? -1 : 1, 0.42), [RUGE, filtro(5600 * x)], [VACIO, filtro(1700 * x)], [VACIO + 1.2 + d, filtro(4200 * x)], [VACIO + 2.4 + d, filtro(1600 * x)], [CALLA2, filtro(600 * x)]]);
// El re de debajo, que también late
va('osc/9/sineLevel', [[P2, 0], [P2 + 2.5, niv(0.3)], [P2 + 4.5, niv(0.16)], [P2 + 7, niv(0.4)], [SE_TUERCE, niv(0.3)], [RUGE - 0.5, niv(0.9)], [VACIO, niv(0.3)], [VACIO + 2, niv(0.14)], [CALLA2, niv(0.25)]]);
va('osc/9/sawtoothLevel', [[P2 + 8, 0], [RUGE, niv(0.6)], [VACIO - 0.6, 0]]);
// Y por encima de la luz, clara y lejos, la llamada entera: la primera vez que se entiende de quién es todo esto
const LLAMADA = dicho('la5 .1,sol5 .1,la5 1.25,sol5 .14,fa+5 .14,mi5 .15,re5 .17,do+5 .42,re5 .9');
const llamada = (o, s, notas, a, parte, c) => {
  const L = [[s, 0]];
  notas.forEach(([x, n, d], i) => { p.poner(s + x - 0.004, { [`osc/${o}/frequency`]: hz(hercios(n)) }); L.push([s + x + 0.04, a], [s + x + d - 0.03, a * (d > 0.3 ? 0.55 : 0.8)]); if (d > 0.3) SUENA.push([parte, s + x, s + x + d, hercios(n), c]); });
  L.push([s + notas.at(-1)[0] + notas.at(-1)[2] + 0.3, 0]);
  va(`osc/${o}/sineLevel`, L.map(([s, a]) => [s, niv(a)]), recto);
};
llamada(4, VACIO + 0.35, LLAMADA, 0.5, '2 llamada', 2);

// ── 3. Las carreras ─────────────────────────────────────────────────────────
// Cuatro colores se pasan los tresillos: el bronce, que golpeado se queda sonando; la lengüeta; el aire, que es una nota hecha de ruido,
// y el metal, que los sigue a todos. La sombra de cada nota la da otro
p.parte(P3 - 0.1);
const NOTA_0V = 36, voz = (sube) => hz(hercios(NOTA_0V + sube));
const CORTO = { mode: 2, delay: 0, attack: 0.9, decay: 5.4, sustain: 5, release: 4.2, envelopeLevel: 0.6, signalLevel: 10 };
const M3 = CALLA2 - 0.35;   // la 5 y la 6 ya han callado: pasan a ser la lengüeta y el aire
p.despejaDe(M3 - 0.05, ['osc/5', 'osc/6', 'osc/8', 'osc/10', 'anillo/2', 'lp/3'], 0.008);
p.quita(CALLA2, 'audio', 'anillo/3', 'salida/5'); BARRAS.slice(0, 4).forEach(o => p.quita(CALLA2, 'audio', `osc/${o}/sineSaw`, 'anillo/3/a'));
p.poner(M3 + 0.25, {
  ...de('teclado/upper', { pitchSpread: 9, gateLevel: 5, retrigger: 1 }), ...de('teclado/lower', { pitchSpread: 9, gateLevel: 5, retrigger: 1 }),
  ...de('env/1', CORTO), ...de('env/2', { ...CORTO, attack: 1.2, sustain: 7, envelopeLevel: 0 }), ...de('slew/2', { rate: 1 }),
  ...de('osc/5', { frequency: voz(0.03), sineLevel: niv(0.25), sawtoothLevel: niv(0.9) }), ...de('osc/6', { frequency: voz(0), sineLevel: 1, sawtoothLevel: niv(0.25) }),
  ...de('lp/3', { frequency: filtro(700), response: 2.8, level: 10 }), 'lp/1/frequency': filtro(38), 'anillo/1/level': 9
});
const DIRECTO = [['control', 'teclado/upper/pitch', 'osc/5/frequency']], LIMA = [['control', 'teclado/upper/pitch', 'slew/2'], ['control', 'slew/2', 'osc/5/frequency']];
p.pines(M3 + 0.3, [
  ['control', 'teclado/upper/gate', 'env/1/key'], ['control', 'env/1', 'lp/3/frequency'], ['audio', 'osc/5/sineSaw', 'lp/3'], ['audio', 'lp/3', 'env/1'], ['audio', 'env/1', 'salida/4'], ...DIRECTO,
  ['control', 'teclado/lower/pitch', 'osc/6/frequency'], ['control', 'teclado/lower/gate', 'env/2/key'], ['audio', 'osc/6/sineSaw', 'anillo/3/a'], ['audio', 'anillo/3', 'env/2'], ['audio', 'env/2', 'salida/5'],
  ['audio', 'osc/6/sineSaw', 'env/2', 'PURPLE'],   // un hilo de la nota misma, para que se sepa cuál es
  ['audio', 'env/1', 'anillo/1/a'], ['audio', 'env/1', 'eco']
], 0.008);

const MOTIVO = [['re4', 'mi4', 'do+4'], ['fa4', 'sol4', 'mi4'], ['la4', 'si-4', 'sol4']].map(l => l.map(midi));
/** Los tresillos de Bach, repetidos lo que se diga, con las dos semicorcheas de paso, hasta el la */
const sigue = (veces, sube) => [midi('do+4'), ...MOTIVO.flatMap((m, i) => [...Array(veces[i]).fill(m).flat(), ...(i < 2 ? m.slice(0, 2) : [m[0]])])].map(n => n + sube);
/** Las pone en el tiempo, de r0 a r1 notas por segundo */
const corre = (notas, r0, r1, queda = 0.1) => { let x = 0; return notas.map((n, i) => { const d = 1 / (r0 * (r1 / r0) ** (i / (notas.length - 1))), r = [x, n, d]; x += d; return i === notas.length - 1 ? [r[0], n, queda] : r; }); };
const finDe = (l) => l.at(-1)[0] + l.at(-1)[2];
/** Un teclado toca esas notas desde `s`: la lengüeta (upper) o el aire (lower) */
const toca = (lado, s, notas, parte) => {
  p.notas(lado, notas.map(([x, n, d]) => ({ b: s + x, n, d })), LLANO, { corta: 0.006 });
  SUENA.push(...notas.filter(([, , d]) => d > 0.14).map(([x, n, d]) => [parte, s + x, s + x + d, hercios(n), lado === 'upper' ? 4 : 5]));
};
/** Un golpe de bronce: se apunta, y al final se reparten entre las cuatro barras, la que lleve más tiempo sonando */
const GOLPES = [];
const golpe = (s, n, a, cola) => GOLPES.push({ s, n, a, cola });
/** De grupo en grupo: quién toca cada uno. b, bronce; l, lengüeta; a, aire; B, el bronce una octava abajo, como la otra mano */
const reparte = (s, notas, quien, { a0, a1, cola0, cola1, parte }) => {
  const voces = { l: [], a: [] };
  notas.forEach(([x, n, d], i) => {
    const q = quien(i), k = i / notas.length;
    // La primera de cada grupo deja siempre una barra sonando: es lo que llena el aire
    if (q.includes('b') || i % 3 === 1) golpe(s + x, n - (q.includes('B') ? 12 : 0), mezcla(a0, a1, k) * (q.includes('b') ? 1 : 0.55), mezcla(cola0, cola1, k));
    for (const v of ['l', 'a']) if (q.includes(v)) voces[v].push([x, n, d]);
  });
  toca('upper', s, voces.l, `${parte} lengüeta`); toca('lower', s, voces.a, `${parte} aire`);
};
const grupo = (i) => Math.floor((i + 2) / 3);
const van = (a, z, l) => l.forEach(([c, v]) => p.gesto(a, z, c, v));

// La primera: se cuentan las notas, en bronce solo; entran los otros, y acaba sin poderse contar
p.poner(P3 - 0.15, { 'salida/1/level': 9.15, 'salida/2/level': 9.15, 'salida/3/level': 7, 'salida/4/level': 7.2, 'salida/5/level': 8.9, 'salida/6/level': 8.95 });
const C1 = corre(sigue([3, 5, 8], 0), 4.2, 24, 0.5), F1 = P3 + finDe(C1) - 0.36;
reparte(P3, C1, (i) => { const k = grupo(i); return i === C1.length - 1 ? 'bl' : k < 3 ? 'b' : ['l', 'a', 'b', 'la', 'bB', 'l'][k % 6]; }, { a0: 0.6, a1: 0.85, cola0: 1.6, cola1: 0.7, parte: '3a' });
van(P3 + 0.5, F1, [['salida/3/level', 7.9], ['salida/4/level', 8.15], ['salida/5/level', 9.4], ['lp/3/frequency', filtro(1700)], ['lp/2/frequency', filtro(4200)], ['osc/7/frequency', hz(1187)]]);
// Se corta, y cae en el gong. La sombra, que no se ha enterado, sigue sola, de aire, yéndose
va('osc/9/sineLevel', [[F1 - 0.1, 0], [F1 - 0.02, niv(0.8)], [F1 + 2.2, niv(0.12)]], recto);
const SOLA = corre([...Array(4).fill(MOTIVO[2]).flat(), midi('la4')], 17, 9, 0.5);
toca('lower', F1 + 0.3, SOLA, '3a sombra');
va('salida/5/level', [[F1 + 0.2, 0], [F1 + 1.5, 8.3]]); p.gesto(F1 + 0.1, F1 + 1.5, 'salida/5/pan', 0.85);

// La segunda ya no son notas: una cinta que tiembla, y a su lado las barras en bandada, cada una por donde quiere, que arriba se juntan en el la
const P3B = F1 + 0.3 + finDe(SOLA) + 0.55, C2 = corre(sigue([4, 8, 14], 12), 12, 30, 0.1), F2 = P3B + finDe(C2);
p.pines(P3B - 0.3, LIMA, 0.008); DIRECTO.forEach(x => p.quita(P3B - 0.26, ...x));
toca('upper', P3B, C2, '3b'); toca('lower', P3B + 0.22, C2.map(([x, n, d]) => [x * 1.06, n, d * 1.06]).filter(([x]) => x < finDe(C2) - 0.25), '3b aire');
va('slew/2/rate', [[P3B + 0.8, 0], [F2, 3.4]]);
p.poner(P3B - 0.3, { 'salida/4/level': 7.6, 'lp/3/frequency': filtro(1000), 'salida/5/pan': -0.6 });
van(P3B, F2, [['salida/3/level', 8.15], ['salida/4/level', 8.2], ['salida/5/level', 9.4], ['salida/5/pan', 0.6], ['lp/3/frequency', filtro(3400)], ['osc/7/frequency', hz(1760)]]);
va('lp/2/frequency', [[F1 + 0.1, 0], [P3B, filtro(1400)], [F2, filtro(6000)]]);
const va2 = (t) => { const l = C2.filter(([x]) => Math.abs(x - t) < 0.13); return l.length ? l.reduce((a, [, n]) => a + n, 0) / l.length : C2.at(-1)[1]; };
const CIMA = F2 + 0.06, BANDADA = [];
[1, 2, 3, 4].forEach((o, i) => {
  const F = [], L = [], baja = [12, 0, 24, 12][i], tarde = [0.1, 0.3, 0.2, 0.45][i];
  let t = P3B + 0.05 * i, lado = 1;
  for (; t < F2 - 0.15; t += 0.11 + 0.1 * dado()) {
    const x = (t - P3B) / (F2 - P3B), abre = mezcla(9, 2, x);
    F.push([t, hz(hercios(va2(t - P3B - tarde) - baja + (dado() - 0.5) * abre))]); L.push([t, L.length ? mezcla(0.5, 0.75, x) * ((lado = -lado) > 0 ? 1.25 : 0.45) : 0]);
  }
  BANDADA.push([o, F, L]);
});
// Arriba, otra vez la llamada, ahora de bronce y a la cara: la mordida y el la, y lo que cae detrás ya es la caída de Bach
const AGUANTA = 1.5, P3C = CIMA + 0.3 + AGUANTA;
for (const [o, F, L] of BANDADA) {
  const la = [midi('la4'), midi('la5'), midi('la3'), midi('la4')][o - 1], roza = [0, 0.9, 0, 1.1][o - 1], f = (n) => hz(hercios(n) + roza);
  F.push([CIMA, f(la)], [CIMA + 0.12, f(la)], [CIMA + 0.14, f(la - 2)], [CIMA + 0.26, f(la - 2)], [CIMA + 0.29, f(la)]);
  L.push([CIMA + 0.03, 0.85], [CIMA + 0.3, 0.95], [P3C - 0.25, 0.7], [P3C + (o < 3 ? 0.1 : -0.02), 0]);
  BANDADA[o - 1] = () => { p.poner(F[0][0] - 0.03, { [`osc/${o}/frequency`]: F[0][1] }); va(`osc/${o}/frequency`, F); va(`osc/${o}/sineLevel`, L.map(([s, a]) => [s, niv(a)])); va(`osc/${o}/sawtoothLevel`, [[CIMA - 0.3, 0], [CIMA + 0.03, niv(0.3)], [P3C - 0.3, niv(0.12)], [P3C, 0]]); };
  SUENA.push(['3 llamada', CIMA + 0.3, P3C - 0.25, hercios(la), o % 2 ? 1 : 2]);
}
va('osc/9/sineLevel', [[CIMA - 0.2, 0], [CIMA, niv(0.75)], [P3C + 1, niv(0.1)]], recto);

// La tercera: la caída de Bach, y dos octavas más, hasta donde no quedan notas. Los colores se la pasan de lado a lado; abajo se cansa
const CAE = 'sol5 si-5 mi5,fa5 la5 re5,mi5 sol5 do5,re5 fa5 si-4,do5 mi5 la4,si-4 re5 sol4,la4 do5 fa4,sol4 si-4 mi4,fa4 la4 re4,mi4 sol4 do+4'.split(',').map(g => g.trim().split(' ').map(midi));
const MAS = CAE.slice(3).map(g => g.map(n => n - 12)), CAIDA = [...CAE.flatMap(g => [...g, ...g]), ...MAS.flat(), ...MAS.flat().map(n => n - 12)];
const rapida = corre(CAIDA.slice(0, -9), 12, 25), x0 = rapida.at(-1)[0] + 0.04;
let x = x0; const lenta = CAIDA.slice(-9).map((n, i) => { const d = 0.055 * 1.34 ** i, r = [x, n, d]; x += d; return r; });
lenta.at(-1)[2] = 1.2;
const C3 = [...rapida.slice(0, -1), [rapida.at(-1)[0], rapida.at(-1)[1], 0.04], ...lenta], F3 = P3C + finDe(C3);
p.pines(CIMA + 0.5, DIRECTO); LIMA.forEach(x => p.quita(CIMA + 0.55, ...x));
p.poner(P3C - 0.3, { 'salida/3/level': 7.9, 'salida/4/level': 8.15, 'lp/3/frequency': filtro(2600) });
reparte(P3C, C3, (i) => (i >= C3.length - 9 ? (i % 2 ? 'b' : 'bl') : ['b', 'l', 'ab', 'l', 'b', 'la'][Math.floor(i / 3) % 6]), { a0: 0.95, a1: 0.9, cola0: 0.6, cola1: 2, parte: '3c' });
// La sombra de la caída, medio segundo detrás, arriba y en bronce flojo: lo que ya ha pasado sigue pasando
C3.forEach(([x, n], i) => { if (i % 6 === 0 && i < C3.length - 9) golpe(P3C + x + 0.5, n + 12, 0.35, 0.9); });
va('salida/4/pan', [[P3C - 0.3, 0], [P3C, 0.9], ...[1, 2, 3, 4, 5].map(k => [P3C + k * 0.8, k % 2 ? -0.9 : 0.9])]);
va('salida/5/pan', [[P3C - 0.3, 0], [P3C, -0.9], ...[1, 2, 3, 4, 5].map(k => [P3C + k * 0.8, k % 2 ? 0.9 : -0.9])]);
van(P3C + 0.8, F3, [['salida/3/level', 7.4], ['salida/4/level', 7.2], ['salida/5/level', 8.4], ['lp/3/frequency', filtro(420)], ['osc/7/frequency', hz(310)]]);
va('lp/2/frequency', [[P3C, 0], [F3, filtro(500)]]);
va('osc/9/sineLevel', [[F3 - 1.3, 0], [F3 - 1.15, niv(0.7)], [F3 + 1.6, 0]], recto);
for (const c of [1, 2]) METAL(c, [[P3C + 1, 0], [F3, 8]]);

// Las barras: cada golpe, en la que más tiempo lleve; lo que sonaba en ella se corta ahí
const ULTIMO = { 1: 0, 2: 0, 3: 0, 4: 0 }, DE_CADA = { 1: [], 2: [], 3: [], 4: [] };
GOLPES.sort((a, b) => a.s - b.s).forEach((g) => { if (g.s >= P3C && ULTIMO[1] < P3C) ULTIMO[1] = ULTIMO[2] = P3C;   // ahí sigue el la
  const o = +Object.keys(ULTIMO).reduce((m, k) => (ULTIMO[k] < ULTIMO[m] ? k : m)); ULTIMO[o] = g.s; DE_CADA[o].push(g); });
for (const [o, l] of Object.entries(DE_CADA)) {
  let volado = false;
  l.forEach(({ s, n, a, cola }, i) => {
    if (s > P3B && !volado) { BANDADA[o - 1](); volado = true; }
    const tope = Math.min(l[i + 1]?.s ?? Infinity, s < F1 - 0.1 ? F1 + 0.03 : Infinity, s < P3B ? P3B - 0.1 : Infinity) - 0.012, z = Math.min(tope, s + cola);
    p.poner(s, { [`osc/${o}/frequency`]: hz(hercios(n)), [`osc/${o}/sineLevel`]: niv(a), [`osc/${o}/sawtoothLevel`]: niv(a * 0.3) });
    const queda = (x, c) => niv(a * x) * Math.max(0, 1 - (z - s) / c);
    p.gesto(s + 0.03, z, `osc/${o}/sineLevel`, queda(1, cola), recto).gesto(s + 0.03, Math.min(z, s + cola * 0.4), `osc/${o}/sawtoothLevel`, 0, recto);
    if (!l[i + 1] || l[i + 1].s - z > 0.02) p.gesto(z, z + 0.06, `osc/${o}/sineLevel`, 0, recto);
  });
}
export const FIN = F3 + 1.2;
export const SITIOS = { B, C, P2, RUGE, VACIO, CALLA2, P3, F1, P3B, F2, P3C, F3, FIN };

export default p.sesion({ nombre: 'Una nave que no existe', fecha: '2027-01-01T12:00:00.000Z', duracion: FIN + 1.2 });
