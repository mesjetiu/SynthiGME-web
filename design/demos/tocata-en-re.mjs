/**
 * «Una nave que no existe»: música electroacústica sobre la tocata en re menor, BWV 565, sin la fuga. La forma, las dinámicas y de
 * dónde son las notas, en tocata-en-re.md.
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

// ── 4. Ya hay nave ──────────────────────────────────────────────────────────
// El eco vuelve al muelle, y el muelle al eco: lo que entra ahí da vueltas y tarda en irse. Ese es el sitio. Las barras se alejan: van
// al muelle sin pasar por su canal. La lengüeta se hace gota: el filtro de la caña, que canta solo, y la envolvente lo deja oír un momento
const P4 = F3 + 1.2;
p.parte(P4 - 0.05);
/** Golpes de bronce repartidos entre las barras que se digan, como en la 3: { s, n, a, cola, sube?, roza?, va?: [segundos, a dónde se tuerce (semitonos)] } */
const repica = (golpes, barras, desde, dura = Infinity) => {
  const ult = new Map(barras.map(o => [o, desde])), por = new Map(barras.map(o => [o, []]));
  for (const g of [...golpes].sort((a, b) => a.s - b.s)) { const o = g.o ?? [...ult.keys()].reduce((m, k) => (ult.get(k) < ult.get(m) ? k : m)); ult.set(o, g.s + (g.guarda ?? 0)); por.get(o).push(g); }
  for (const [o, l] of por) l.forEach(({ s, n, a, cola, sube = 0.012, roza = 0, va: gira, raspa = 0.3, aguanta = 0.03 }, i) => {
    const z = Math.min((l[i + 1]?.s ?? dura) - 0.014, s + sube + cola), f = hz(hercios(n) + roza), k = Math.max(0, 1 - (z - s - sube) / cola);
    p.poner(s - 0.012, { [`osc/${o}/frequency`]: f, [`osc/${o}/sineLevel`]: 0, [`osc/${o}/sawtoothLevel`]: 0 });
    p.gesto(s - 0.008, s + sube, `osc/${o}/sineLevel`, niv(a), recto).gesto(s - 0.008, s + sube, `osc/${o}/sawtoothLevel`, niv(a * raspa), recto);
    if (gira) p.gesto(s + 0.3, Math.min(z, s + gira[0]), `osc/${o}/frequency`, hz(hercios(n + gira[1]) + roza));
    p.gesto(s + sube + aguanta, z, `osc/${o}/sineLevel`, niv(a) * k, recto).gesto(s + sube + aguanta, Math.min(z, s + sube + cola * 0.45), `osc/${o}/sawtoothLevel`, 0, recto);
  });
};
// El sitio se abre mientras se acaba la caída, y toma aire: el mismo acorde, al revés, creciendo desde la nada
p._lista = p._lista.filter(([ms, c]) => !(c === 'osc/9/sineLevel' && ms > (P4 - 0.03) * 1000));   // lo que quedaba del gong de antes, que se pisaría con el golpe
p.pin(F3 + 0.02, 'audio', 'eco', 'reverb', 'PURPLE');
va('eco/level', [[F3 + 0.01, 0], [F3 + 0.5, 4], [P4 + 0.4, 4.1]]); va('eco/delay', [[F3 + 0.1, 0], [P4 - 0.3, 9.4]]);
va('salida/7/level', [[F3 + 0.01, 0], [P4 - 0.1, 8.3]]); va('salida/8/level', [[F3, 0], [P4, 8.4]]);
p.poner(F3 + 0.01, { 'salida/5/level': 5, 'salida/4/level': 5, 'salida/5/pan': 0.7, 'salida/4/pan': -0.7, 'lp/3/response': 1.8, 'osc/7/frequency': hz(1187), 'env/1/release': 2.5, 'env/2/release': 5 });
p.notas('lower', [{ b: F3 + 0.03, n: midi('sol4'), d: 1.2 }], LLANO).notas('upper', [{ b: F3 + 0.05, n: midi('si-3'), d: 1.17 }], LLANO);
va('salida/5/level', [[F3, 0], [P4 - 0.02, 9.3]]); va('salida/4/level', [[F3 + 0.1, 0], [P4 - 0.02, 8.3]], (x) => x * x); va('lp/3/frequency', [[F3, 0], [P4, filtro(2400)]], (x) => x * x);
// El acorde, de golpe, y el sitio contesta: una vez más, más arriba y de lado, y otra, que se va
p.pines(P4 - 0.09, [1, 2, 3, 4].map(o => ['audio', `osc/${o}/sineSaw`, 'reverb']), 0.01);
p.poner(P4 - 0.03, { 'salida/1/level': 8.7, 'salida/2/level': 8.7, 'salida/3/level': 7.6, 'lp/2/frequency': filtro(3600) });
const Q = P4 + 9.1, CUATRO = [];
const acorde = (s, notas, a, cola, gira = 0.3, roza = 0) => notas.split(' ').forEach((n, i) => CUATRO.push({ s: s + 0.014 * i, n: midi(n), a: a * (1 - 0.06 * i), cola, sube: 0.01, roza: roza * (i % 2 ? 1 : -1), va: [cola, i % 2 ? gira : -gira], raspa: 0.5 }));
acorde(P4, 'do+3 sol3 si-3 mi4', 1, 2.5, 0.12);
acorde(P4 + 2.35, 'mi3 si-3 do+4 sol4', 0.75, 2, 0.2, 0.5);
va('osc/9/sineLevel', [[P4 - 0.02, 0], [P4 + 0.03, niv(0.95)], [P4 + 2.3, niv(0.2)], [P4 + 2.4, niv(0.5)], [Q - 2.9, niv(0.12)], [Q - 2.8, niv(0.6)], [Q + 2, niv(0.15)]], recto);
p.notas('lower', [{ b: P4 + 0.02, n: midi('mi5'), d: 0.9 }, { b: P4 + 1.25, n: midi('do+5'), d: 0.8 }, { b: P4 + 2.4, n: midi('si-4'), d: 1.3 }], LLANO);
va('salida/5/level', [[P4, 0], [P4 + 0.9, 7.8], [P4 + 1.2, 8.3], [P4 + 2.3, 7.9], [P4 + 2.45, 8.7], [P4 + 3.9, 7.6]]);
va('salida/5/pan', [[P4 + 0.1, 0], [P4 + 1.2, -0.8], [P4 + 3.4, 0.8]]);
va('osc/7/frequency', [[P4 + 0.3, 0], [P4 + 2.2, hz(930)], [P4 + 2.5, hz(1560)], [P4 + 6, hz(1187)]]);
va('salida/3/level', [[P4 + 0.05, 0], [P4 + 2.2, 7], [P4 + 2.4, 7.7], [P4 + 4.4, 7.1]]); va('lp/2/frequency', [[P4 + 0.1, 0], [P4 + 2.2, filtro(900)], [P4 + 2.4, filtro(3900)], [P4 + 4.6, filtro(1000)]]);
// La gota: se queda la caña en un hilo, y el filtro canta el la
const GOTA = 1.0115;   // lo que canta por debajo de lo que dice el mando
p.poner(P4 + 0.35, { 'salida/4/level': 3, 'osc/5/sineLevel': 0, 'osc/5/sawtoothLevel': 0, 'lp/3/response': 5.2, 'lp/3/frequency': filtro(880 * GOTA), ...de('env/1', { ...CORTO, attack: 0.5, decay: 3.1, sustain: 0, release: 3.1, envelopeLevel: -0.05 }) });
p.poner(P4 + 1, { 'salida/4/level': 8.1 });
p.quita(P4 + 1, 'audio', 'osc/5/sineSaw', 'lp/3'); DIRECTO.forEach(x => p.quita(P4 + 1.02, ...x));   // la caña, a dormir
const gota = (s, n, pan, toque = -0.012, deja = 3.1) => { p.poner(s - 0.02, { 'lp/3/frequency': filtro(hercios(n) * GOTA), 'salida/4/pan': pan, 'env/1/envelopeLevel': toque, 'env/1/decay': deja }); p.puerta(s, 1, 0.1); };
const LA5 = midi('la5');
gota(P4 + 3.5, LA5, 0.5, -0.04, 3.6);
// La rúbrica, de bronce flojo y con el aire una octava arriba; y re menor, que es donde empieza a gotear
const RUBRICA = dicho('la4 .1,sol4 .08,fa4 .08,mi4 .08,re4 .08,do+4 .09,si3 .1,do+4 .16,la3 .13,do+4 .12,mi4 .1,sol4 .1,fa4 .42,mi4 .2');
RUBRICA.forEach(([x, n], i) => CUATRO.push({ s: P4 + 4.55 + x, n, a: 0.6 + 0.02 * i, cola: 0.9 }));
p.notas('lower', RUBRICA.map(([x, n, d]) => ({ b: P4 + 4.67 + x, n: n + 12, d: d * 1.02 })), LLANO, { corta: 0.008 });
acorde(Q - 2.75, 're3 la3 fa4 re4', 0.75, 3.4, 0.08, 0.35);
va('salida/5/level', [[P4 + 4.5, 0], [P4 + 6.3, 8.4], [Q - 1, 7.2]]); va('salida/5/pan', [[P4 + 4.6, 0], [P4 + 6.5, -0.7]]);
// Las gotas llaman: la sol la, y ya no paran
gota(Q - 2.2, LA5, -0.6, -0.03, 3.3); gota(Q - 1.3, LA5, 0.6); gota(Q - 1.14, LA5 - 2, 0.3); gota(Q - 0.98, LA5, 0.6, -0.012, 3.7);
// Lo que baja contra él, tres octavas. Cada nota vuelve: una octava arriba y de otro color, y luego otra vez, ya casi nada. Lo escrito, a pares: nota, la, nota, la
const BAJA = 'la4 re5 mi5 fa5 re5 mi5 fa5 sol5 mi5 fa5 sol5 la5 fa5 sol5 la5 si-5 sol5 la5 fa5 sol5 mi5 fa5 re5 mi5 do+5 re5 la4 si-4 sol4 la4 fa4 sol4 mi4 fa4 re4 sol4 mi4 fa4 re4 mi4 do+4 re4 la3 si-3 sol3 la3 fa3 sol3 mi3 fa3 re3 sol3 mi3 fa3 re3 mi3 do+3'.split(' ').map(midi);
let q = Q; const AIRES = [];
const PASOS = BAJA.map((n, i) => { const k = i / (BAJA.length - 1), d = mezcla(0.33, 0.25, Math.min(1, k * 3)) * (1 + Math.max(0, k - 0.55) * 1.5) * (1 + 0.05 * (dado() - 0.5)), r = { s: q, n, k, d }; q += d; return r; });
PASOS.forEach(({ s, n, k, d }, i) => {
  const g = Math.floor((i + 1) / 4) % 4, lejos = mezcla(0.85, 0.5, k);
  CUATRO.push({ s, n, a: lejos * (i % 4 === 0 ? 1 : 0.8), cola: 1.1 + k, roza: 0.4 * (dado() - 0.5) });
  if (i % 2 === 0 || k > 0.6) CUATRO.push({ s: s + d * 1.5, n: n + (k > 0.7 ? 24 : 12), a: lejos * 0.34, cola: 0.8 + k, sube: 0.05 });
  if (g === 1 || g === 2) AIRES.push({ b: s + 0.015, n: g === 1 ? n : n + 12, d: d * 1.03 });   // el aire se la lleva de dos en dos grupos
  // la gota, siempre detrás; de vez en cuando, en otra octava, y a veces dos
  const sube = [0, 0, 0, 12, 0, -12, 0, 0, 0, 0, 12][i % 11] - (k > 0.5 ? 12 : 0);
  gota(s + d / 2, LA5 + sube - 0, 0.75 * Math.sin(i * 1.9), -0.008 - 0.035 * dado() ** 2, 2.7 + 0.8 * dado());
});
const FONDO = q;
p.notas('lower', AIRES, LLANO, { corta: 0.01 });
va('salida/5/level', [[Q - 0.3, 0], [Q + 1.2, 8.5], [Q + 7, 8.2], [FONDO - 1, 7.5]]);
va('salida/5/pan', [[Q, 0], ...[1, 2, 3, 4, 5].map(i => [Q + i * 2.9, i % 2 ? 0.8 : -0.8])]);
for (const c of [1, 2]) METAL(c, [[P4 + 0.4, 0], [P4 + 4, 8.2], [Q, 8.5], [Q + 4, 8.3], [FONDO - 0.5, 7.5]]);
METAL(3, [[Q - 1, 0], [Q + 2, 7.5], [Q + 4.6, 6.9], [Q + 7, 7.5], [Q + 10, 6.8], [FONDO - 1, 7.3]]);
va('lp/2/frequency', [[Q - 1, 0], [Q + 2.2, filtro(2600)], [Q + 4.8, filtro(900)], [Q + 7.2, filtro(2300)], [Q + 10.5, filtro(700)], [FONDO - 1, filtro(1500)]]);
va('osc/7/frequency', [[Q, 0], [Q + 5, hz(1480)], [Q + 10, hz(820)], [FONDO, hz(587)]]);
METAL(4, [[P4 + 2, 0], [Q, 8.7], [Q + 6, 8.5], [FONDO, 8.2], [FONDO + 2.4, 8.9]]);
METAL(8, [[P4 + 0.6, 0], [P4 + 2.3, 8.1], [Q, 7.8], [Q + 6, 7.5], [FONDO, 7.3]]); 
va('salida/8/pan', [[P4, 0], [P4 + 3, 0.45], [Q + 3, -0.45], [Q + 9, 0.4], [FONDO, 0]]); va('salida/7/pan', [[P4, 0], [P4 + 3, -0.8], [Q + 3, 0.8], [Q + 9, -0.8], [FONDO, 0.5]]);
va('salida/7/level', [[P4 + 1, 0], [Q, 8.1], [FONDO, 7.8]]); va('eco/level', [[FONDO - 2, 0], [FONDO + 0.5, 3.7]]);
// El fondo se va, y vuelve cuando la línea llega a él
va('osc/9/sineLevel', [[Q + 2, 0], [Q + 3.5, 0], [Q + 9.5, 0], [Q + 11.5, niv(0.3)], [Q + 13.5, niv(0.12)], [FONDO - 0.6, niv(0.45)], [FONDO + 1.5, niv(0.15)]]);
const P5 = FONDO + 3.1;
// Abajo no se para: el do♯ y el re se frotan, creciendo, y las gotas corren y suben hasta la llamada
CUATRO.push(...[['do+3', 0, 1], ['re3', 1.3, 2], ['do+4', 0.6, 3], ['re4', 0.9, 4]].map(([n, roza, o], i) => ({ s: FONDO + 0.35 + 0.22 * i, n: midi(n), a: [1, 1, 0.45, 0.45][i], sube: 2 - 0.1 * i, cola: 1.2, roza, o, raspa: 0.6, va: [2.3, i % 2 ? -0.35 : 0.35] })));
for (let s = FONDO + 0.3, i = 0, d = 0.44; s < P5 - 0.75; s += d, d *= 0.86, i++) gota(s, LA5 - 12 + [0, 0, 12, 0, 12, 12, 0, 24][i % 8], i % 2 ? 0.8 : -0.8, -0.02, 2.9);
[[0.6, 12], [0.47, 10], [0.34, 12]].forEach(([x, n]) => gota(P5 - x, LA5 + n, 0, -0.012, 3.4));
for (const c of [1, 2]) METAL(c, [[FONDO + 0.3, 0], [P5 - 0.1, 8.9]]); METAL(3, [[FONDO, 0], [P5 - 0.1, 8]]); va('lp/2/frequency', [[FONDO, 0], [P5 - 0.1, filtro(4200)]]);
repica(CUATRO, [1, 2, 3, 4], P4 - 1);

// ── 5. Contestan ────────────────────────────────────────────────────────────
// Lo de cerca: bronce golpeado por su canal y la caña encima, junto al oído. Lo de lejos no pasa por ahí: va por el muelle y el eco, y
// cada vez lo dice otro. Las preguntas se acortan, y las respuestas no: acaban llegando antes
p.parte(P5 - 0.05);
p._lista = p._lista.filter(([ms, c]) => !(/^osc\/[1-4]\/(sineLevel|sawtoothLevel|frequency)$/.test(c) && ms > (P5 - 0.02) * 1000));   // el frote de abajo, hasta el primer golpe
const CINCO = [], CANA5 = [], AIRE5 = [], PEDAL = [];
/** La caña otra vez: el oscilador al filtro, que deja de cantar solo */
const cana = (s) => { p.poner(s, { 'lp/3/response': 2.8, 'lp/3/frequency': filtro(620), ...de('env/1', CORTO), 'osc/5/sineLevel': niv(0.25), 'osc/5/sawtoothLevel': niv(0.9) }); DIRECTO.forEach(x => p.pin(s + 0.004, ...x)); p.pin(s + 0.008, 'audio', 'osc/5/sineSaw', 'lp/3'); };
/** Y la gota: el filtro solo, y el oscilador a dormir */
const agua = (s) => { p.quita(s, 'audio', 'osc/5/sineSaw', 'lp/3'); DIRECTO.forEach(x => p.quita(s + 0.004, ...x)); p.poner(s + 0.008, { 'osc/5/sineLevel': 0, 'osc/5/sawtoothLevel': 0, 'lp/3/response': 5.2, 'env/1/attack': 0.5, 'env/1/sustain': 0, 'env/1/release': 3.1 }); };
const gotea = (s, notas, d, deja = 2.5) => notas.forEach((n, i) => { const t = s + i * d; p.poner(t - 0.014, { 'lp/3/frequency': filtro(hercios(n) * GOTA), 'env/1/envelopeLevel': -0.012, 'env/1/decay': deja }); p.puerta(t, 1, Math.min(0.08, d * 0.55)); });
/** Dónde está quien toca, en `d` segundos: 0, a un palmo; 1, al fondo */
const SITIO = { 1: [9.5, 7.6], 2: [9.5, 7.6], 3: [8.1, 8], 4: [7.95, 8.9], 5: [8.2, 8.9], 7: [7.5, 8], 8: [7.1, 8] };
const aqui = (s, lejos, d = 0.1, sube = 0) => {
  for (const [c, [a, b]] of Object.entries(SITIO)) p.gesto(s - d, s, `salida/${c}/level`, mezcla(a, b, lejos) + sube);
  p.gesto(s - d, s, 'salida/1/pan', lejos ? -1 : -0.45).gesto(s - d, s, 'salida/2/pan', lejos ? 1 : 0.45);
};
// Lo que no suena, a dormir: la voz de arriba (caña o gota) y el aire se desenchufan mientras callan
const ARRIBA5 = [['audio', 'lp/3', 'env/1'], ['audio', 'env/1', 'salida/4'], ['audio', 'env/1', 'anillo/1/a'], ['audio', 'env/1', 'eco']], ABAJO5 = [['audio', 'anillo/3', 'env/2'], ['audio', 'osc/6/sineSaw', 'env/2', 'PURPLE'], ['audio', 'env/2', 'salida/5']];
const duerme = (s, l) => l.forEach(([m, a, b], i) => p.quita(s + i * 0.008, m, a, b)), despierta = (s, l) => p.pines(s - 0.05, l, 0.008);
duerme(P5 - 0.03, [['control', 'azar/voltage1', 'slew/1'], ['control', 'slew/1', 'salida/5/level']]);
const ARPA = 're4 fa4 si-4 fa4 do4 mi4 la4 mi4 si-3 re4 sol4 re4 la3 do+4 mi4 la4 re4'.split(' ').map(midi);
const ESCALON = [['re3', 'fa4 si-4 re5'], ['do3', 'la3 mi4 la4'], ['si-2', 'si-3 re4 sol4'], ['la2', 'la3 do+4 mi4 la4']].map(([b, l]) => [midi(b), l.split(' ').map(midi)]);
/** Los cuatro acordes a contratiempo, y el pedal que baja: re do si♭ la */
const baja = (s, d, { a, sube = 0, cola = 0.9, cuales = [0, 1, 2, 3], roza = 0.3, raspa = 0.4, pedal = 0, ataque = 0.01 }) => cuales.forEach((k, i) => {
  const [b, l] = ESCALON[k], t = s + i * d;
  if (pedal) PEDAL.push([t, b, pedal, d]);
  l.slice(0, 3).forEach((n, j) => CINCO.push({ s: t + d / 2 + 0.011 * j, n: n + sube, a: a * (1 - 0.08 * j), cola, sube: ataque, roza: roza * (j % 2 ? 1 : -1), raspa, va: [cola, j % 2 ? 0.12 : -0.12] }));
});
const golpea = (s, notas, d, a, cola, sube = 0) => notas.forEach((n, i) => CINCO.push({ s: s + i * d, n: n + sube, a: a * (i % 4 ? 0.72 : 1), cola, roza: 0.5 * (dado() - 0.5) }));
const teclas = (lista, s, notas, d, sube = 0, liga = 1.02) => notas.forEach((n, i) => lista.push({ b: s + i * d, n: n + sube, d: d * liga }));
const abre = (s, d, ...puntos) => puntos.forEach((f, i) => p.gesto(s + d * i / puntos.length, s + d * (i + 1) / puntos.length - 0.01, 'lp/2/frequency', filtro(f)));
const gira = (s, d, f) => p.gesto(s, s + d, 'osc/7/frequency', hz(f));

duerme(P5, ABAJO5);
// Una. Cerca, los acordes partidos y los otros detrás. Lejos, lo mismo una octava arriba y hecho de aire, y el bronce, que no llega a golpear
let w = P5, neg = 0.72;
cana(w - 0.035); aqui(w, 0, 0.06, -0.2); p.poner(w - 0.03, { 'salida/4/pan': 0.25, 'eco/level': 3.5 });
golpea(w, ARPA, neg / 8, 0.95, 1); teclas(CANA5, w, ARPA.slice(0, 16), neg / 8); baja(w + 2 * neg, neg / 2, { a: 0.95, pedal: 0.8 }); teclas(CANA5, w + 2.25 * neg, [74, 69, 67, 69], neg / 2, 0, 0.55);
abre(w, 4.4 * neg, 3800, 1500, 3600, 1100); gira(w + 0.1, 3, 1320); w += 4.5 * neg;
aqui(w, 1, 0.16, -0.25); despierta(w, ABAJO5); duerme(w + 0.3, ARRIBA5); p.gesto(w - 0.1, w + 1, 'eco/level', 3.9);
teclas(AIRE5, w, ARPA, neg / 8, 12); baja(w + 2 * neg, neg / 2, { a: 0.55, sube: 12, pedal: 0.3, ataque: 0.07, raspa: 0.15, cola: 1.1 }); teclas(AIRE5, w + 2.25 * neg, [86, 81, 79, 81], neg / 2, 0, 0.9);
[0, 4, 8, 12].forEach((i) => CINCO.push({ s: w + i * neg / 8, n: ARPA[i + 2], a: 0.5, cola: 1.3, sube: 0.12, roza: 0.4, raspa: 0.15 }));
va('salida/5/pan', [[w - 0.1, 0], [w + 1, 0.85], [w + 2.1, -0.85], [w + 3, 0.3]]); abre(w, 3, 2200, 800, 2600); gira(w, 3, 2090);

// Otra, más corta. Cerca, la carrera, de bronce; lejos, la misma del revés, de agua, y debajo un acorde que crece hasta la pregunta siguiente
w += 4.25 * neg; neg = 0.66;
const VUELA = 'do+5 sol4 fa4 mi4 re4 do+4 si3 do+4 la3 si3 do+4 re4 mi4 fa4 sol4 la4 sol4 fa4 mi4 fa4 re4 fa4 la4 do+5'.split(' ').map(midi);
aqui(w, 0, 0.1, -0.15); despierta(w, ARRIBA5); PEDAL.push([w, midi('la2'), 0.85, 1.4]);
golpea(w, VUELA, neg / 7, 0.95, 0.8); teclas(CANA5, w + neg * 8 / 7, VUELA.slice(8), neg / 7); [57, 64].forEach((n, j) => AIRE5.push({ b: w + 0.02 + j * 0.5, n: n + 12, d: 0.45 }));
abre(w, 2.1, 1400, 2400, 4400); gira(w, 2.1, 1180); w += neg * 24.5 / 7;
aqui(w, 1, 0.16, -0.15); duerme(w, ABAJO5); agua(w - 0.05); p.poner(w - 0.02, { 'salida/4/pan': -0.8 }); p.gesto(w, w + 2, 'salida/4/pan', 0.8);
gotea(w + 0.04, VUELA.toReversed().map(n => n + 12), neg / 7.4);
['la3', 'do+4', 'mi4', 'sol4'].forEach((n, j) => CINCO.push({ s: w + 0.25 + 0.12 * j, n: midi(n), a: 0.7, sube: 1.7 - 0.12 * j, cola: 0.5, roza: j % 2 ? 0.9 : -0.9, raspa: 0.5, va: [1.9, j % 2 ? 0.3 : -0.3] }));
for (const c of [1, 2]) p.gesto(w + 0.3, w + 1.9, `salida/${c}/level`, 8.9);
PEDAL.push([w + 0.1, midi('la2') - 12, 0.3, 2]); abre(w, 2, 900, 1400, 3800); gira(w, 2, 760);

// Otra: los acordes, arriba, con su arranque; y lejos no contesta ya el golpe, sino su metal, una octava más abajo, torcido
w += 2.16; neg = 0.74;
const ARRANCA = 'la4 si4 do+5 re5 mi5 fa5 sol5 la5'.split(' ').map(midi);
aqui(w, 0, 0.1, -0.1); cana(w - 0.045); p.poner(w - 0.04, { 'salida/4/pan': -0.3 });
golpea(w, ARRANCA, 0.05, 0.85, 0.5); teclas(CANA5, w, ARRANCA, 0.05); baja(w + 0.34, neg / 2, { a: 1, sube: 12, pedal: 0.9, cola: 0.7 }); teclas(CANA5, w + 0.34 + neg / 4, [89, 88, 86, 85], neg / 2, 0, 0.5);
abre(w, 1.7, 5200, 2600, 4200); gira(w, 1.7, 1760); w += 0.34 + 2 * neg + 0.12;
aqui(w, 1, 0.12, -0.1); despierta(w, ABAJO5); p.gesto(w + 0.01, w + 0.08, 'salida/3/level', 8.3).gesto(w + 0.01, w + 0.08, 'salida/1/level', 5.5).gesto(w + 0.01, w + 0.08, 'salida/2/level', 5.5);
baja(w, neg / 2, { a: 0.75, sube: -12, pedal: 0.4, cola: 0.8, raspa: 0.5, ataque: 0.03 }); teclas(AIRE5, w + neg / 4, [86, 81, 79, 76], neg / 2, 0, 0.95);
gira(w, 0.8, 2450); gira(w + 0.8, 0.7, 1560); abre(w, 1.5, 3000, 4600); w += 2 * neg + 0.1;

// Otra: solo lo partido, arriba. Contestan dos a la vez, el agua por un lado y el aire por el otro
const ALTA = 'do5 mi5 la5 mi5 si-4 re5 sol5 re5 la4 do+5 mi5 la5'.split(' ').map(midi);
aqui(w, 0, 0.08, -0.08); golpea(w, ALTA, 0.1, 1, 0.8); teclas(CANA5, w, ALTA, 0.1); PEDAL.push([w, 48, 0.8, 0.4], [w + 0.4, 46, 0.8, 0.4], [w + 0.8, 45, 0.9, 0.5]); abre(w, 1.1, 3000, 5400); gira(w, 1, 1320); w += 1.24;
aqui(w, 1, 0.1, 0); agua(w - 0.05); p.poner(w - 0.03, { 'salida/4/pan': -0.9, 'salida/5/pan': 0.9 }); gotea(w + 0.03, ALTA.map(n => n + 12), 0.1); teclas(AIRE5, w + 0.05, ALTA.toReversed(), 0.1, 12);
baja(w, 0.4, { a: 0.6, cuales: [1, 2, 3], ataque: 0.05, pedal: 0.4 }); abre(w, 1.1, 1600, 3000); gira(w, 1, 980); w += 1.22;

// Y otra, un acorde y otro. Y ya no se sabe quién pregunta: contestan antes, cada vez más cerca, y el pedal baja un escalón más (sol♯)
p.gesto(w - 0.1, w + 3, 'eco/level', 4.05); cana(w - 0.045); p.poner(w - 0.03, { 'salida/4/pan': 0 });
const JUNTOS = [0.46, 0.44, 0.4, 0.36, 0.31, 0.27, 0.24, 0.21, 0.19, 0.17];
JUNTOS.forEach((d, i) => {
  const lejos = i % 2, k = [0, 0, 1, 1, 2, 2, 3, 3, 3, 3][i], [b, l] = ESCALON[k], x = i / 9, ten = mezcla(0.95, 0, x);
  aqui(w, lejos * ten, 0.06, -0.1 + 0.15 * x);
  if (!lejos) PEDAL.push([w, i === 8 ? 44 : b, 0.9, d * 2]);
  l.slice(-3).forEach((n, j) => CINCO.push({ s: w - lejos * 0.05 + 0.008 * j, n: n + (lejos ? 12 : 0), a: lejos ? mezcla(0.6, 0.95, x) : 0.95, cola: 0.7, roza: j - 1, raspa: lejos ? 0.25 : 0.5 }));
  (lejos ? AIRE5 : CANA5).push({ b: w - lejos * 0.05, n: l.at(-1) + 12, d: d * 1.2 });
  p.gesto(w - 0.03, w + 0.03, 'lp/2/frequency', filtro(lejos ? 2400 + 2400 * x : 4600)); gira(w, d * 0.9, lejos ? 2090 : 1240);
  w += d;
});
// La que se escapa: la carrera larga, todos, y la sombra a cinco centésimas, una octava arriba. Cae en el temblor
const ESCAPA = 'do+5 si4 la4 do+5 mi5 sol5 si-5 la5 sol5 fa5 mi5 fa5 mi5 re5 do+5 re5 do5 si-4 la4 sol4 fa4 mi4 re4'.split(' ').map(midi), SUELTA = corre(ESCAPA, 7.5, 15);
aqui(w, 0, 0.06, 0); PEDAL.push([w, midi('la2') - 12, 1, finDe(SUELTA)]);
SUELTA.forEach(([x, n, d], i) => { CINCO.push({ s: w + x, n, a: 0.95, cola: 0.7, roza: 0.5 * (dado() - 0.5) }); CANA5.push({ b: w + x, n, d: d * 1.02 }); AIRE5.push({ b: w + x + 0.05, n: n + 12, d: d * 1.02 }); });
p.gesto(w + 0.1, w + 0.8, 'salida/5/level', 8.8); p.gesto(w, w + 0.8, 'lp/2/frequency', filtro(5600)).gesto(w + 0.85, w + finDe(SUELTA), 'lp/2/frequency', filtro(1300)); gira(w, 0.9, 1976); gira(w + 0.95, 1, 523);
const P6 = w + finDe(SUELTA) - 0.02;
for (const c of [1, 2, 3]) p.gesto(P6 - 0.9, P6, `salida/${c}/level`, c === 3 ? 7 : 8.2);
const teclea = (lado, l) => { l.sort((a, b) => a.b - b.b).forEach((x, i) => { if (l[i + 1]) x.d = Math.min(x.d, l[i + 1].b - x.b + 0.004); }); p.notas(lado, l, LLANO, { corta: 0.008 }); };
teclea('upper', CANA5); teclea('lower', AIRE5);
// El pedal es el gong, que ahora anda
const gong = (notas, hasta) => notas.sort((a, b) => a[0] - b[0]).forEach(([s, n, a, d], i) => {
  const z = Math.min(notas[i + 1]?.[0] ?? hasta, s + d + 1.2) - 0.016;
  if (i === 0) p._lista = p._lista.filter(([ms, c]) => !(/^osc\/9\/(sine|sawtooth)Level$/.test(c) && ms > (s - 0.05) * 1000));
  p.gesto(s - 0.014, s - 0.002, 'osc/9/sineLevel', niv(a * 0.15), recto).poner(s, { 'osc/9/frequency': hz(hercios(n)) });
  p.gesto(s, s + 0.03, 'osc/9/sineLevel', niv(a), recto).gesto(s, s + 0.03, 'osc/9/sawtoothLevel', niv(a * 0.2), recto);
  p.gesto(s + 0.04, z, 'osc/9/sineLevel', niv(a * (z - s > 1 ? 0.15 : 0.5)), recto).gesto(s + 0.04, Math.min(z, s + 0.5), 'osc/9/sawtoothLevel', 0, recto);
});
gong(PEDAL, P6);
repica(CINCO, [1, 2, 3, 4], P5 - 1, P6 - 0.01);

// ── 6. El temblor ───────────────────────────────────────────────────────────
// Un solo acorde, el disminuido. Las cuatro barras trinan con una sola onda cuadrada, una tercera menor: el acorde cae en sí mismo. La caña y
// el aire tocan los tresillos de Bach. Baja al fondo, y desde abajo sube apretando hasta que el trino es un tono. Y cuatro golpes
p.parte(P6 - 0.05);
const P6B = P6 + 1.7, ABAJO = P6B + 6, SUBE6 = ABAJO + 1.3, G1 = SUBE6 + 9.2;
p.poner(P6 - 0.3, { ...de('osc/10', { frequency: hz(3.1), pulseLevel: 0, pulseWidth: 0.5, triangleLevel: 0, sineLevel: 0 }) });
p.pines(P6 - 0.25, [1, 2, 3, 4].map(o => ['control', 'osc/10/triPulse', `osc/${o}/frequency`, 'GREY']), 0.01);
va('osc/10/pulseLevel', [[P6 + 0.5, 0], [P6B, 0.3]]);
// A qué altura va, en semitonos: dos octavas abajo de tercera en tercera, y tres arriba, cada vez más deprisa
const ALTO = [[P6B, 0]];
for (let i = 1; i <= 7; i++) ALTO.push([P6B + 6 * i / 7 - 0.3, -3 * i]);
for (let i = 1, x = 0; i <= 11; i++) { x += 1.28 * 0.885 ** (i - 1); ALTO.push([SUBE6 + x, -21 + 3 * i]); }
const ARRIBA = ALTO.at(-1)[0];
const altoEn = (s) => ALTO.reduce((a, [t, n]) => (t <= s ? n : a), 0), fuerte = (s) => (s < ABAJO ? mezcla(0.62, 0.5, (s - P6) / (ABAJO - P6)) : mezcla(0.5, 1, Math.min(1, (s - SUBE6) / (G1 - SUBE6))));
['sol3', 'do+4', 'mi4', 'si-4'].map(midi).forEach((n, j) => {
  const o = j + 1, L = [[P6, 0], [P6 + 0.04, 0.6], [P6 + 0.5, 0.35], [P6 + 1.5, 0.75]], S = [[P6, 0], [P6 + 0.04, 0.45], [P6 + 0.6, 0.08], [P6 + 1.5, 0.3]], F = [];
  p.poner(P6 - 0.005, { [`osc/${o}/frequency`]: hz(hercios(n)) });
  F.push([P6 + 0.5, hz(hercios(n))], [P6B, hz(hercios(n + 1.5))]);   // el trino va a los dos lados: la nota y su tercera
  for (const [t, x] of ALTO.slice(1)) { const s = t + 0.05 * j; F.push([s, hz(hercios(n + 1.5 + altoEn(t - 0.01) + 0.25 * (dado() - 0.5)))], [s + 0.09, hz(hercios(n + 1.5 + x))]); }
  // Oleadas: la fuerza va de una a otra
  for (let s = P6B, i = 0; s < G1 - 1; i++) { const d = mezcla(0.5, 0.2, Math.max(0, (s - ABAJO) / (G1 - ABAJO))); s += d; const a = fuerte(s), va1 = (i + j) % 2 ? 1 : 0.45; L.push([s, a * va1]); S.push([s, a * va1 * mezcla(0.25, 0.85, Math.max(0, (s - SUBE6) / (G1 - SUBE6)))]); }
  L.push([G1 - 0.2, 1], [G1 - 0.06, 0.25]); S.push([G1 - 0.2, 0.9], [G1 - 0.06, 0.1]);
  va(`osc/${o}/frequency`, F); va(`osc/${o}/sineLevel`, L.map(([s, a]) => [s, niv(a)]), recto); va(`osc/${o}/sawtoothLevel`, S.map(([s, a]) => [s, niv(a)]), recto);
});
// El trino, de tres veces por segundo a un tono
va('osc/10/frequency', [[P6B, 0], [ABAJO, hz(3.9)], [SUBE6 + 2, hz(5.5)], [SUBE6 + 5.5, hz(13)], [G1 - 1.2, hz(52)], [G1 - 0.15, hz(147)]], recto);
// Los tresillos, como están escritos: do♯ mi do♯ si♭ do♯ si♭. La mano de abajo, de aire, entra media nota tarde
const SEIS6 = [0, 3, 0, -3, 0, -3], SUBEN6 = [0, 3, 0, 3, 6, 3], ARR = [], ABJ = [];
for (let s = P6B - 0.5, i = 0; s < G1 - 0.14; i++) {
  const x = Math.max(0, (s - SUBE6) / (G1 - SUBE6)), d = 1 / (s < SUBE6 ? mezcla(7, 8.5, (s - P6B) / 7) : 8.5 * (24 / 8.5) ** x), f = (s < ABAJO ? SEIS6 : SUBEN6)[i % 6];
  ARR.push({ b: s, n: midi('do+5') + altoEn(s) + f, d }); ABJ.push({ b: s + d / 2, n: midi('mi4') + altoEn(s) + f + (x > 0.3 ? 12 : 0), d }); s += d;
}
teclea('upper', [{ b: P6, n: midi('do+5'), d: 0.9 }, ...ARR]); teclea('lower', [{ b: P6 + 0.02, n: midi('mi5'), d: 1.1 }, ...ABJ]);
// Cuatro golpes, con su silencio: la sobre sol, re menor sobre fa, sol menor sobre si♭, y otra vez la, con la séptima
const GOLPE = [[G1, 'sol2', 'la3 do+4 mi4 la4', 'do+5', 'la5', 1], [G1 + 2.25, 'fa2', 'la3 re4 fa4 la4', 're5', 'la5', 0.92], [G1 + 4.4, 'si-1', 'si-3 re4 sol4 si-4', 're5', 'sol5', 0.8], [G1 + 6.8, 'la1', 'la3 do+4 mi4 sol4', 'do+5', 'mi5', 0.62]];
const SEIS = [], P7 = G1 + 9.9;
va('osc/10/pulseLevel', [[G1 - 0.12, 0], [G1 - 0.03, 0]], recto);
[1, 2, 3, 4].forEach((o, i) => p.quita(G1 - 0.02 + 0.003 * i, 'control', 'osc/10/triPulse', `osc/${o}/frequency`));
const CANTA = [], SOPLA = [], BAJO6 = [[P6, midi('sol2'), 0.75, 1.5], [P6B + 3.4, midi('sol2') - 12, 0.5, 2.5], [SUBE6, midi('do+2'), 0.6, 2.5], [SUBE6 + 2.6, midi('mi2'), 0.7, 2.4], [SUBE6 + 5, midi('sol2'), 0.85, 2.1], [SUBE6 + 7.1, midi('si-2'), 1, 1.95]];
GOLPE.forEach(([s, b, l, c, r, a], i) => {
  l.split(' ').forEach((n, j) => SEIS.push({ s: s + 0.017 * j, n: midi(n), a: 0.72 * a, cola: 2.3, sube: 0.012, aguanta: [0.62, 0.45, 0.4, 0.3][i] - 0.017 * j, roza: j % 2 ? 0.8 : -0.8, raspa: 1.38, va: [1.9, j % 2 ? 0.35 : -0.35] }));
  // En el silencio, lo que queda del acorde contesta de lejos, una octava arriba, sin golpe
  const z = (GOLPE[i + 1]?.[0] ?? P7) - s;
  duerme(s + 1.05, ARRIBA5); duerme(s + 1.35, ABAJO5); if (i < 3) { despierta(s + z - 0.05, ARRIBA5); despierta(s + z - 0.05, ABAJO5); }
  l.split(' ').slice(1).forEach((n, j) => SEIS.push({ s: s + z * 0.42 + 0.13 * j, n: midi(n) + 12, a: 0.5 * a, cola: z * 0.35, sube: z * 0.17, roza: j % 2 ? 1.3 : -1.1, raspa: 0.4, va: [z * 0.5, j % 2 ? -0.5 : 0.4] }));
  CANTA.push({ b: s, n: midi(c), d: [0.66, 0.5, 0.45, 0.4][i] }); SOPLA.push({ b: s, n: midi(r), d: 0.9 }); BAJO6.push([s, midi(b), a, 1.6]);
});
teclea('upper', CANTA); teclea('lower', SOPLA); repica(SEIS, [1, 2, 3, 4], G1 - 1, P7);
gong(BAJO6, P7);
// Los canales: de flojo a todo. Antes del golpe, un hueco: no a cero, que queda la nave
const sube6 = (c, l) => va(`salida/${c}/level`, l);
for (const c of [1, 2]) sube6(c, [[P6 + 0.1, 0], [P6 + 1.5, 8.75], [ABAJO, 8.4], [SUBE6, 8.45], [SUBE6 + 5, 8.8], [G1 - 0.3, 9.05], [G1 - 0.08, 8.3], [G1 - 0.01, 9.14]]);
sube6(3, [[P6, 0], [P6 + 1.5, 7.8], [P6B + 3, 7.4], [ABAJO, 7.8], [SUBE6 + 5, 8], [G1 - 0.3, 8.4], [G1 - 0.08, 7.6], [G1 - 0.01, 8.5]]);
sube6(4, [[P6, 0], [P6B, 7.1], [ABAJO, 7.1], [SUBE6 + 5, 7.5], [G1 - 0.3, 7.9], [G1 - 0.01, 8.5]]);
sube6(5, [[P6, 0], [P6B, 8.1], [ABAJO, 8], [SUBE6 + 5, 8.5], [G1 - 0.3, 9], [G1 - 0.01, 9.1]]);
sube6(6, [[P6, 0], [ABAJO, 9.1], [G1 - 0.3, 9], [G1 - 0.01, 8.95]]);
sube6(8, [[P6, 0], [P6B, 7.5], [ABAJO, 7.8], [G1 - 0.3, 7.9], [G1, 8.1]]); sube6(7, [[P6, 0], [ABAJO, 7.6], [G1 - 0.3, 7.7], [G1, 7.9]]);
for (const [c, x] of [[1, -1], [2, 1]]) va(`salida/${c}/pan`, [[P6, 0], [P6 + 1, x * 0.3], [ABAJO, x * 0.6], [G1 - 0.3, x], [G1 - 0.02, x * 0.7]]);
va('salida/4/pan', [[P6B, 0], ...[1, 2, 3, 4, 5, 6, 7, 8, 9].map(i => [P6B + i * 1.7, (i % 2 ? -1 : 1) * 0.7]), [G1 - 0.1, 0.1]]); va('salida/5/pan', [[P6B, 0], ...[1, 2, 3, 4, 5, 6, 7, 8, 9].map(i => [P6B + i * 1.7, (i % 2 ? 1 : -1) * 0.8]), [G1 - 0.1, -0.1]]);
va('salida/3/pan', [[SUBE6, 0], [G1 - 1, -0.35], [G1 + 0.3, -0.25]]);
va('lp/2/frequency', [[P6, 0], [P6 + 0.05, filtro(3200)], [P6 + 0.9, filtro(700)], [P6B, filtro(2000)], [ABAJO, filtro(650)], [SUBE6 + 3, filtro(1500)], [G1 - 0.3, filtro(6500)], [G1 - 0.02, filtro(7500)]]);
va('osc/7/frequency', [[P6, 0], [P6B, hz(830)], [ABAJO, hz(277)], [SUBE6, hz(311)], [G1 - 0.3, hz(2217)], [G1 - 0.02, hz(1760)]]);
// Detrás de cada golpe la nave aguanta sola: el eco se abre, y se cierra un momento para que entre el siguiente
va('eco/level', [[P6, 0], [P6 + 0.5, 3.8], [G1 - 0.3, 3.9], ...GOLPE.flatMap(([s], i) => [[s - (i ? 0.25 : 0.05), i ? 4.3 : 3.9], [s + 0.02, 3.2], [s + 0.5, 4.4]])]);
GOLPE.forEach(([s, , , , , a], i) => {
  const z = GOLPE[i + 1]?.[0] ?? P7, m = s + (z - s) * 0.5, x = i % 2 ? 1 : -1, k = Math.log10(a) * 20 / 10.8;
  if (i) for (const [c, v] of [[1, 9.28], [2, 9.28], [3, 8.7], [4, 8.35], [5, 8.9], [8, 8.1], [7, 7.9]]) p.gesto(s - 0.1, s - 0.01, `salida/${c}/level`, v + k);
  for (const [c, v] of [[1, 8.3], [2, 8.3], [3, 8.2], [8, 8.5], [7, 8.55]]) p.gesto(s + [0.65, 0.5, 0.45, 0.35][i], m, `salida/${c}/level`, v + k * 0.6);
  p.gesto(s + 0.2, z - 0.2, 'salida/7/pan', x * 0.9).gesto(s + 0.2, z - 0.2, 'salida/8/pan', -x * 0.6);
  p.gesto(s + [0.4, 0.25, 0.2, 0.1][i], m, 'lp/2/frequency', filtro(900)).gesto(m + 0.01, z - 0.1, 'lp/2/frequency', filtro(2600)).gesto(z - 0.08, z - 0.01, 'lp/2/frequency', filtro(7000));
  p.gesto(s + 0.1, z - 0.1, 'osc/7/frequency', hz([1397, 1864, 1109, 740][i]));
});

// ── 7. El pedal, solo ───────────────────────────────────────────────────────
// La nave se cierra como una puerta, y queda la línea de abajo a un palmo. Es una sola voz, pero de seis cosas: el gong da el cuerpo; dos
// barras, la cuerda, una a cada lado y cada una resonando sobre la otra; las otras dos, un armónico distinto en cada nota, que sube
// según baja el pedal; el metal, que va con ella; y el aire, que es su sombra y cada vez se queda más atrás
p.parte(P7 - 0.05);
const P8 = P7 + 14.7, SIETE = [], AIRE7 = [], PEDAL7 = [], LUZ = [];
va('eco/level', [[P7 - 0.03, 0], [P7 + 0.3, 3.2]]); p.quita(P7 + 0.9, 'audio', 'eco', 'reverb');
va('salida/7/level', [[P7 - 0.02, 0], [P7 + 0.45, 7.4]]); va('salida/8/level', [[P7 - 0.02, 0], [P7 + 0.4, 7.7]]);
[1, 2, 3, 4].forEach((o, i) => p.quita(P7 - 0.03 + 0.003 * i, 'audio', `osc/${o}/sineSaw`, 'reverb'));
despierta(P7 + 0.3, ABAJO5);
p.poner(P7 - 0.02, { 'salida/1/pan': -0.4, 'salida/2/pan': 0.4, 'salida/3/pan': -0.3, 'salida/5/pan': 0.35, 'salida/1/level': 9, 'salida/2/level': 9, 'salida/6/level': 9.15, 'env/2/release': 3.5 });
/** Una nota del pedal: cuándo, cuál (como está escrita), cuánto dura y con qué fuerza; `m`, qué armónico asoma; `r`, a qué distancia va el metal */
const pisa = (x, n, d, a, { m = 0, r = 3.5, abre: f = 3000, cola = 1.1, arco = 0.02, tarde = 0 } = {}) => {
  const s = P7 + x, i = PEDAL7.length, larga = d > 0.6;
  PEDAL7.push([s, n - 12, a * 0.9, d]); LUZ.push([s, d, hercios(n) * r, f]);
  SIETE.push({ o: 1 + i % 2, s, n, a, cola: larga ? d * 1.6 : cola, sube: arco, aguanta: larga ? d * 0.5 : 0.05, roza: i % 2 ? 0.25 : -0.25, raspa: larga ? 1.1 : 0.8 });
  if (larga) SIETE.push({ o: 2 - i % 2, s: s + 0.06, n, a: a * 0.9, cola: d * 1.5, sube: d * 0.4, aguanta: d * 0.3, roza: 0.9, raspa: 0.9 });   // el arco aprieta a media nota
  if (m) SIETE.push({ o: 3 + i % 2, s: s + 0.012, n: n - 12 + 12 * Math.log2(m), a: a * 0.34, cola: 0.8, sube: 0.008, raspa: 0.2 });
  if (tarde) AIRE7.push({ b: s + tarde, n: n + 12, d: d * 1.04 });
};
const asoma = (x, n, a, cola, o, sube = 0.02, gira = null) => SIETE.push({ o, s: P7 + x, n: midi(n), a, cola, sube, aguanta: cola * 0.35, raspa: 0.35, roza: o === 3 ? 0.4 : -0.4, ...(gira && { va: gira }) });
// El la. De dentro, de sus armónicos, sale la llamada: la sol la
pisa(0.03, midi('la3'), 1.75, 0.95, { arco: 0.16, abre: 4200, r: 4 });
[['la5', 0.62, 0.11], ['sol5', 0.74, 0.11], ['la5', 0.86, 0.9]].forEach(([n, x, d], i) => { asoma(x, n, 0.85, d + 0.35, 3 + i % 2, 0.012); AIRE7.push({ b: P7 + x + 0.06, n: midi(n) - 12, d }); });
// Lo escrito: mi fa re mi do♯ re si do♯ la si♭ sol♯ la. Se embala, y se frena contra el la
const CORREN = 'mi3 fa3 re3 mi3 do+3 re3 si2 do+3 la2 si-2 la-2'.split(' ').map(midi), DURAN = [0.37, 0.33, 0.3, 0.28, 0.27, 0.26, 0.27, 0.29, 0.33, 0.39, 0.5];
let x7 = 1.8;
CORREN.forEach((n, i) => { const k = i / 10; pisa(x7, n, DURAN[i], mezcla(0.85, 1, k), { m: [5, 6, 7, 6, 8, 7, 9, 8, 10, 9, 11][i], r: [3.5, 2.5, 4.5, 3.5, 5.5][i % 5], abre: mezcla(2600, 4600, k), cola: mezcla(0.7, 1.3, k), tarde: mezcla(0.05, 0.5, k) }); x7 += DURAN[i]; });
// Y abajo del todo, el la. Encima, la llamada sigue: sol fa mi re do♯. El re no llega
pisa(x7, midi('la2'), 1.8, 1, { arco: 0.05, abre: 5000, r: 7 });
[['sol5', 0.34, 0.14], ['fa5', 0.48, 0.15], ['mi5', 0.63, 0.17], ['re5', 0.8, 0.2], ['do+5', 1, 0.75]].forEach(([n, x, d], i) => { asoma(x7 + x, n, 0.62 - 0.03 * i, d + 0.5, 3 + i % 2, 0.015); AIRE7.push({ b: P7 + x7 + x + 0.55, n: midi(n) - 12, d: d * 1.03 }); });
x7 += 1.95;
// La cadencia, y la cuarta que se resiste: el re que se tuerce hasta el do♯
pisa(x7, midi('sol3'), 0.5, 0.8, { m: 5, abre: 2400 }); x7 += 0.5;
pisa(x7, midi('fa3'), 1.1, 0.85, { arco: 0.05, abre: 3000, r: 5 }); asoma(x7 + 0.05, 'la4', 0.4, 1.5, 3, 0.1); asoma(x7 + 0.12, 're4', 0.5, 1.4, 4, 0.1); x7 += 1.1;
pisa(x7, midi('re3'), 0.65, 0.75, { m: 6, abre: 2000 }); x7 += 0.65;
pisa(x7, midi('la2'), 1.6, 0.85, { arco: 0.07, abre: 2600, r: 6 }); asoma(x7 + 0.1, 're4', 0.5, 1.6, 4, 0.15, [1.1, -1]); asoma(x7 + 0.2, 'mi4', 0.36, 1.5, 3, 0.15); x7 += 1.6;
// Re. Y arriba, sol, fa, mi, fa: menor. La sombra lo repite cuando ya se ha acabado
const RE7 = x7; pisa(RE7, midi('re3'), 3.1, 0.95, { arco: 0.1, abre: 1900, r: 5 });
[['sol4', 0.5, 0.33], ['fa4', 0.83, 0.33], ['mi4', 1.16, 0.55], ['fa4', 1.71, 1.1]].forEach(([n, x, d], i) => { asoma(RE7 + x, n, 0.72 - 0.05 * i, d * 1.9, 3 + i % 2, 0.04); AIRE7.push({ b: P7 + RE7 + x + 1.25, n: midi(n) + 12, d: d * 1.03 }); });
p.gesto(P7 + RE7 + 0.5, P7 + RE7 + 1.65, 'salida/8/level', 7); p.pin(P7 + RE7 + 1.7, 'audio', 'env/2', 'reverb');   // la sombra ya no está aquí: entra por el muelle
repica(SIETE, [1, 2, 3, 4], P7 - 1, P8 + 0.3); gong(PEDAL7, P8 + 0.94); teclea('lower', AIRE7);
PEDAL7.forEach(([t, n, , d], i) => SUENA.push(['7 gong', t + 0.05, t + d, hercios(n), 6], ['7 cuerda', t + 0.05, t + d, hercios(n + 12), 1 + i % 2]));
SUENA.push(...AIRE7.filter(({ d }) => d > 0.25).map(({ b, n, d }) => ['7 sombra', b, b + d, hercios(n), 5]));
// El metal va con la voz: salta con cada nota, se abre, y se tuerce un poco mientras dura
LUZ.forEach(([s, d, f, a], i) => {
  p.gesto(s - 0.02, s + 0.03, 'osc/7/frequency', hz(f)).gesto(s + 0.05, s + d - 0.03, 'osc/7/frequency', hz(f * (i % 2 ? 1.07 : 0.94)));
  p.gesto(s - 0.01, s + Math.min(0.14, d * 0.3), 'lp/2/frequency', filtro(a)).gesto(s + Math.min(0.14, d * 0.3) + 0.01, s + d - 0.025, 'lp/2/frequency', filtro(a * (d > 0.6 ? 0.16 : 0.45)));
});
va('salida/3/level', [[P7 - 0.02, 0], [P7 + 0.04, 8.2], [P7 + 1.8, 8.25], [P7 + 5.3, 8.3], [P7 + 7.3, 8.1], [P7 + RE7, 8], [P8 - 0.4, 7.3]]); va('salida/3/pan', [[P7, 0], [P7 + 1.8, 0.3], [P7 + 5.3, -0.35], [P7 + 9, 0.3], [P8, 0]]);
va('salida/5/level', [[P7, 0], [P7 + 0.3, 8.5], [P7 + 5.4, 8.6], [P7 + 7.4, 8.2], [P7 + RE7 + 1.2, 8], [P8, 7.6]]); va('salida/5/pan', [[P7 + 0.1, 0], [P7 + 3, -0.5], [P7 + 6, 0.6], [P7 + 9, -0.6], [P8 - 1, 0.6]]);
for (const [c, x] of [[1, -1], [2, 1]]) { va(`salida/${c}/level`, [[P7 + 5.5, 0], [P7 + 7.5, 8.8], [P7 + RE7, 8.6], [P8, 7.6]]); va(`salida/${c}/pan`, [[P7 + 2, 0], [P7 + RE7, x * 0.12]]); }
va('salida/6/level', [[P7 + 7.4, 0], [P7 + RE7, 8.9], [P8, 8.4]]);

// ── 8. No hay nadie ─────────────────────────────────────────────────────────
// La nave, otra vez abierta y ya sin nadie. Llama la sombra, de aire y muy lejos, y lo que toca se queda en el bronce, hecho acorde. Del
// otro lado alguien toma aire, y no dice nada. Queda un re, que son dos, hasta que es uno
p.parte(P8 - 0.05);
const T8 = P8 + 1.3, TOMA = T8 + 7.1, SOLO = TOMA + 2.1, CALLA8 = SOLO + 6, FIN = CALLA8 + 2, OCHO = [], AIRE8 = [];
p.pines(P8 + 0.34, [...[1, 2, 3, 4].map(o => ['audio', `osc/${o}/sineSaw`, 'reverb']), ['audio', 'eco', 'reverb', 'PURPLE']], 0.01);
va('eco/level', [[P8 - 0.2, 0], [T8, 4.05], [SOLO, 4.05], [SOLO + 3.5, 3.75], [CALLA8 - 0.3, 0]]);
va('salida/8/level', [[P8 - 0.2, 0], [T8, 7.1], [TOMA, 7.1], [SOLO, 7.5], [CALLA8 - 0.2, 7.1]]); va('salida/7/level', [[P8 - 0.2, 0], [T8, 7.3], [TOMA, 7.2], [SOLO, 7.7], [CALLA8 - 0.2, 7.2]]);
va('salida/7/pan', [[P8, 0], [T8 + 3, -0.8], [TOMA, 0.8], [CALLA8, 0]]); va('salida/8/pan', [[P8, 0], [T8 + 3, 0.5], [TOMA, -0.5], [CALLA8, 0]]);
// La llamada, entera y sin prisa
dicho('la5 .17,sol5 .16,la5 1.95,- .75,sol5 .2,fa5 .21,mi5 .23,re5 .28,do+5 .85,re5 1.5').forEach(([x, n, d], i) => {
  AIRE8.push({ b: T8 + x, n, d: d * 1.03 });
  OCHO.push({ s: T8 + x + (d > 0.18 ? 0.18 : 0.03), n: n - 12, a: d > 0.8 ? 0.34 : 0.26, sube: Math.min(0.9, d * 0.5), aguanta: d * 0.5, cola: d > 0.8 ? 2.6 : 1.6, roza: i % 2 ? 0.7 : -0.7, raspa: 0.6, va: [3, i % 2 ? 0.2 : -0.25] });
});
// Alguien toma aire: el arco se apoya en el la de la otra mano, aprieta, y se levanta
p.poner(TOMA - 0.1, { 'env/2/attack': 6.6 });
AIRE8.push({ b: TOMA, n: midi('la3'), d: 1.5 });
for (const [o, r] of [[3, -0.6], [4, 0.9]]) OCHO.push({ o, s: TOMA + 0.1, n: midi('la3'), a: 0.5, sube: 1.35, aguanta: 0.02, cola: 0.5, roza: r, raspa: 1 });
// El re, que son dos
OCHO.push({ o: 1, s: TOMA - 1, n: midi('re3'), a: 0.42, sube: 1.6, aguanta: 2.2, cola: CALLA8 - TOMA - 0.7 }, { o: 2, s: TOMA - 0.6, n: midi('re3'), a: 0.42, sube: 1.6, aguanta: 1.8, cola: CALLA8 - TOMA - 1.1, roza: 1.5, va: [CALLA8 - TOMA - 1, -0.177] });
repica(OCHO, [3, 4, 1, 2], P8 + 0.32, CALLA8 - 0.1); teclea('lower', AIRE8);
SUENA.push(...AIRE8.filter(({ d }) => d > 0.25).map(({ b, n, d }) => ['8 sombra', b, b + d, hercios(typeof n === 'string' ? midi(n) : n), 5]), ['8 re', SOLO + 0.5, SOLO + 2.5, hercios(midi('re3')), 1]);
va('osc/9/sineLevel', [[P8 + 0.95, 0], [T8 + 0.6, niv(0.3)], [T8 + 2.6, niv(0.14)], [T8 + 4.6, niv(0.32)], [TOMA, niv(0.12)], [TOMA + 1.4, niv(0.3)], [SOLO + 1.5, niv(0.4)], [CALLA8 - 0.1, 0]], recto);
for (const [c, x] of [[1, -1], [2, 1]]) { va(`salida/${c}/level`, [[P8 + 0.31, 0], [T8, 7.9], [TOMA, 7.9], [SOLO, 8.2], [CALLA8 - 0.1, 7.6]]); va(`salida/${c}/pan`, [[P8 + 0.3, 0], [T8 + 1, x * 0.9], [TOMA, x * 0.8], [CALLA8, 0]]); }
va('salida/3/level', [[P8 - 0.3, 0], [T8, 8.1], [T8 + 2, 8.3], [T8 + 5, 8.1], [TOMA, 7.9], [TOMA + 1.4, 8.3], [SOLO, 7], [CALLA8 - 0.5, 5]]); va('salida/3/pan', [[P8 + 0.1, 0], [T8 + 2.5, -0.8], [TOMA, 0.7], [CALLA8, 0]]);
va('lp/2/frequency', [[P8 + 0.1, 0], [T8 + 1.2, filtro(1900)], [T8 + 3, filtro(700)], [T8 + 4.6, filtro(1700)], [TOMA, filtro(600)], [TOMA + 1.4, filtro(3200)], [SOLO, filtro(500)], [CALLA8 - 0.5, filtro(260)]]);
va('osc/7/frequency', [[P8 + 0.1, 0], [T8 + 2.5, hz(1187)], [TOMA, hz(1290)], [TOMA + 1.5, hz(1109)], [CALLA8 - 0.5, hz(880)]]);
va('salida/5/level', [[P8 + 0.05, 0], [T8 - 0.05, 7.4], [T8 + 5, 7.4], [TOMA, 7.3], [TOMA + 1.4, 8.1], [SOLO, 6]]); va('salida/5/pan', [[P8, 0], [T8 - 0.1, 0.8], [T8 + 4, 0.5], [TOMA - 0.05, -0.8]]);
va('salida/6/level', [[P8 + 0.1, 0], [T8 + 1, 8.1], [SOLO, 8.1], [CALLA8 - 0.3, 7.7]]);
// Y todo, en paz: lo que da sonido, a cero; los filtros, sin resonar; el muelle y el eco, cerrados; y los pines, fuera
for (const c of [1, 2, 3, 4, 5, 6, 7, 8]) p.gesto(CALLA8 - 0.05, CALLA8 + 0.7, `salida/${c}/level`, 0);
p.poner(CALLA8 + 0.8, {
  ...Object.assign({}, ...[1, 2, 3, 4, 5, 6, 9].map(o => de(`osc/${o}`, { sineLevel: 0, sawtoothLevel: 0 }))), 'osc/7/pulseLevel': 0, 'osc/8/pulseLevel': 0, 'osc/12/sineLevel': 0, 'ruido/1/level': 0,
  ...de('eco', { level: 0, feedback: 0, mix: 0 }), ...de('reverb', { level: 0, mix: 0 }), ...Object.assign({}, ...['lp/1', 'lp/2', 'lp/3'].map(f => de(f, { response: 0, level: 0 }))), ...Object.assign({}, ...[1, 2, 3].map(a => ({ [`anillo/${a}/level`]: 0 })))
});
p.despeja(CALLA8 + 0.9);

export { FIN };
export const SITIOS = { P2, RUGE, VACIO, CALLA2, P3, F1, P3B, F2, P3C, F3, P4, Q, FONDO, P5, P6, ABAJO, SUBE6, ARRIBA, G1, P7, P8, FIN };

export default p.sesion({ nombre: 'Una nave que no existe', fecha: '2027-01-01T12:00:00.000Z', duracion: FIN });
