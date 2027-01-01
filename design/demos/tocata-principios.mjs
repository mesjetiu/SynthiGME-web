/**
 * Tres principios para «Una nave que no existe», para elegir de oído (tocata-en-re.md, «El principio, otra vez»). Cada uno, un timbre:
 * a, el enjambre; b, la caña; c, el bronce. Cada función recibe la partitura, lo monta, lo toca y lo recoge, y dice dónde empieza la
 * parte 2: ahí solo queda el re de abajo (osc/9 en salida/6), que es suyo, y la cola del muelle (salida/8).
 */
import { canal, de, hz, lento, recto, filtro, hercios, midi } from './partitura.mjs';

/** El mando de nivel de un oscilador para esa parte de su amplitud: es logarítmico */
const niv = (a) => Math.log(1 + 99 * a) / Math.log(100);
/** Azar que sale siempre igual */
const dado = (x) => () => { x = (x * 1664525 + 1013904223) % 4294967296; return x / 4294967296; };
const va = (p, clave, puntos, curva) => puntos.slice(1).forEach(([s, v], i) => p.gesto(puntos[i][0], s, clave, v, curva));
/** El tono de un oscilador, por puntos: [segundo, nota (con decimales)] */
const tono = (p, o, puntos, curva) => { p.poner(puntos[0][0], { [`osc/${o}/frequency`]: hz(hercios(puntos[0][1])) }); va(p, `osc/${o}/frequency`, puntos.map(([s, n]) => [s, hz(hercios(n))]), curva); };
/** Escalones que resbalan: [cuándo, nota]; llega en `liga` segundos y se queda */
const pasos = (l, liga) => l.flatMap(([s, n], i) => i ? [[s, l[i - 1][1]], [s + liga, n]] : [[s, n]]);
const RE2 = midi('re2');
/** El re de abajo, el mismo que recoge la parte 2 */
const RE = { ...de('osc/9', { frequency: hz(hercios(RE2)), sineLevel: 0, sawtoothLevel: 0 }), ...canal(6, 8.95, 0) };
const recoge = (p, s) => p.despeja(s, [['audio', 'osc/9/sineSaw', 'salida/6'], ['audio', 'reverb', 'salida/8']]);

// ── a. El enjambre ──────────────────────────────────────────────────────────
// Ocho voces que vuelan, cada una por su lado, y de pronto son un la
function enjambre(p, suena) {
  const al = dado(7), V = [1, 2, 3, 4, 5, 6, 7, 8];
  p.poner(0, {
    ...RE, ...Object.assign({}, ...V.map(o => de(`osc/${o}`, { frequency: 6, sineLevel: niv(0.5), sawtoothLevel: niv(0.12) }))),
    // las alas: dos temblores de distinta prisa, uno por lado, y el aire que mueven
    ...de('osc/10', { frequency: hz(17), sineLevel: niv(0.5) }), ...de('osc/11', { frequency: hz(12.3), sineLevel: niv(0.5) }),
    ...de('ruido/2', { colour: 8, level: 8 }), ...de('hp/1', { frequency: filtro(5000), response: 5, level: 8 }), ...canal(7, 7.6, 0.3),
    ...de('lp/1', { frequency: filtro(2600), response: 2.5, level: 8 }), ...de('lp/2', { frequency: filtro(3200), response: 2.5, level: 8 }),
    ...de('osc/12', { range: 'lo', frequency: lento(0.45), sineLevel: niv(0.5) }), ...de('invertor', { gain: -5 }), ...de('azar', { mean: 0.5, variance: 2, voltage1: 7, voltage2: 7, key: 0 }), ...de('slew/1', { rate: 3 }), ...de('slew/2', { rate: 3 }),
    ...de('reverb', { mix: 8, level: 8 }), ...canal(1, 7.6, -0.8), ...canal(2, 7.6, 0.8), ...canal(8, 8.9, 0)
  });
  p.pines(0, [
    ...V.map(o => ['audio', `osc/${o}/sineSaw`, `lp/${o % 2 ? 1 : 2}`]), ...V.map(o => ['control', `osc/${o % 2 ? 10 : 11}/sineSaw`, `osc/${o}/frequency`, 'PURPLE']),
    ['audio', 'lp/1', 'salida/1'], ['audio', 'lp/2', 'salida/2'], ['audio', 'salida/1', 'reverb'], ['audio', 'salida/2', 'reverb'], ['audio', 'reverb', 'salida/8'],
    ['audio', 'ruido/2', 'hp/1'], ['audio', 'hp/1', 'salida/7'], ['control', 'osc/10/sineSaw', 'salida/7/level', 'CYAN'], ['audio', 'osc/9/sineSaw', 'salida/6'],
    ['control', 'osc/12/sineSaw', 'salida/1/level', 'PURPLE'], ['control', 'osc/12/sineSaw', 'invertor'], ['control', 'invertor', 'salida/2/level', 'PURPLE'],
    ['control', 'azar/voltage1', 'slew/1'], ['control', 'slew/1', 'lp/1/frequency', 'PURPLE'], ['control', 'azar/voltage2', 'slew/2'], ['control', 'slew/2', 'lp/2/frequency', 'PURPLE']
  ], 0);
  const LA = [1.9, 7.9, 13.9], SE_VA = [5.5, 11.6], FIN = 23;
  // En qué octava canta cada una, en cada llamada; la última la van dejando caer hasta el fondo
  const OCTAVA = [[72, 72, 60, 84, 72, 60, 72, 84], [60, 60, 48, 72, 60, 48, 60, 72], [48, 48, 36, 60, 48, 48, 60, 36]].map(l => l.map(x => x - 60));
  const la = midi('la4'), g = (t) => t.split(' ').map(n => midi(n) - la);
  const CAE = [[g('sol4 fa4 mi4 re4 do+4 re4'), [0, 0.15, 0.3, 0.47, 0.66, 1.15]], [g('mi4 fa4 do+4 re4'), [0, 0.2, 0.42, 1.05]], [g('sol4 fa4 mi4 re4 do+4 re4'), [0, 0.2, 0.42, 0.68, 1, 2]]];
  const DURA = [1.5, 1.7, 1.9], MORDE = [0.11, 0.12, 0.14];
  V.forEach((o, i) => {
    const l = [], vuela = (a, z, centro0, centro1, ancho0, ancho1, prisa) => { let s = a; while (s < z - 0.12) { const x = (s - a) / (z - a); l.push([s, centro0 + (centro1 - centro0) * x + (al() - 0.5) * (ancho0 + (ancho1 - ancho0) * x)]); s += prisa * (0.6 + 0.8 * al()); } };
    vuela(0, LA[0] - 0.15, 93, 82, 34, 22, 0.3);
    LA.forEach((s, k) => {
      const n = la + OCTAVA[k][i], roza = [0.11, -0.09, 0.05, -0.04, -0.12, 0.08, -0.06, 0.1][i], m = MORDE[k], tarde = (i * 5 % 8) * 0.012, c = s + 3 * m + DURA[k];
      // Dos llegan tarde, cayendo de arriba; y mientras aguantan ninguna se está quieta: se rozan, y se van juntando
      const rezaga = i === 3 || i === 6 ? 0.55 + 0.35 * al() : 0;
      if (rezaga) l.push([s + 0.1, n + 5 + 4 * al()], [s + rezaga * 0.5, n + 2.5 * (al() - 0.3)], [s + rezaga, n + roza]);
      else l.push([s + tarde, n + roza], [s + m, n + roza], [s + m + 0.05, n - 2], [s + 2 * m, n - 2], [s + 2 * m + 0.05, n + roza]);
      for (let t = s + Math.max(rezaga, 3 * m) + 0.25; t < c - 0.3; t += 0.22 + 0.2 * al()) l.push([t, n + roza + (al() - 0.5) * (0.42 - 0.3 * (t - s) / (c - s))]);
      l.push([c - 0.02, n + roza * 0.4]);
      // Caen en desbandada: la mitad, juntas; las otras, detrás, cada una a su hora y resbalando más
      const [notas, cuando] = CAE[k], sigue = i % 4 > 1, prisa = 1 + (sigue ? 0.15 + 0.35 * al() : 0.05 * al()), atras = sigue ? 0.1 + 0.25 * al() : 0.03 * al(), liga = sigue ? 0.15 : 0.08; let antes = n + roza * 0.4;
      notas.forEach((x, j) => { const t = c + cuando[j] * prisa + atras; l.push([t, antes + (j ? (al() - 0.5) * 0.15 : 0)], [t + liga, antes = n + x + roza * 0.6]); });
      suena.push([`1 la ${k + 1}`, s + 3 * m + 0.8, c - 0.1, hercios(n), i % 2 ? 2 : 1]);
      if (k < 2) { l.push([SE_VA[k] + al() * 0.3, antes]); vuela(SE_VA[k] + 0.5, LA[k + 1] - 0.15, n - 2, la + OCTAVA[k + 1][i] + 3, 16, 20, 0.45); }
      // Al final, la mitad se vuelve a ir, muy lejos
      else if (i % 4 > 1) { l.push([19.3 + i * 0.25, antes]); vuela(20 + i * 0.25, FIN - 0.6, n + 6, n + 26, 8, 20, 0.5); }
    });
    tono(p, o, l.filter((x, j) => !j || x[0] > l[j - 1][0] + 0.005));
  });
  // Las alas se paran cuando cantan
  for (const [o, mas] of [[10, 1], [11, 0.8]]) {
    va(p, `osc/${o}/sineLevel`, [[0, 0], [1.5, niv(0.35 * mas)], [1.95, niv(0.01)], [3.4, niv(0.03)], [5.3, niv(0.02)], [6.2, niv(0.4 * mas)], [7.5, niv(0.3)], [7.95, niv(0.01)], [9.8, niv(0.05)], [11.4, niv(0.03)], [12.3, niv(0.4 * mas)], [13.5, niv(0.3)], [13.95, niv(0.01)], [15.8, niv(0.13)], [17.6, niv(0.05)], [19.5, niv(0.05)], [21, niv(0.25)]]);
  }
  va(p, 'osc/10/frequency', [[0, 0], [1.9, hz(9)], [5.5, hz(8)], [7.9, hz(14)], [11.6, hz(7)], [13.9, hz(11)], [15.8, hz(26)], [18, hz(6)]]);
  const nivel = (c, l) => va(p, `salida/${c}/level`, l);
  for (const c of [1, 2]) nivel(c, [[0, 0], [0.35, 8.6], [1.4, 8.3], [2.3, 8.5], [3.4, 8.9], [5.2, 8.2], [6.3, 7.6], [7.6, 8], [8.4, 8.7], [9.8, 9.15], [11.3, 8.4], [12.3, 7.9], [13.6, 8.3], [14.5, 8.9], [16, 9.5], [18.3, 9], [21, 7.5], [22.6, 4]]);
  nivel(7, [[0, 0], [0.5, 8.5], [1.3, 8.5], [2.1, 6], [3.4, 6.2], [5.3, 6.3], [6.5, 7.9], [7.6, 7.6], [8.2, 5.5], [9.8, 6.6], [11.4, 6.3], [12.6, 8], [13.6, 7.8], [14.2, 5.5], [15.8, 7.2], [18, 6], [21, 7.2], [22.5, 0]]);
  for (const [f, x] of [['lp/1', 1], ['lp/2', 1.25]]) va(p, `${f}/frequency`, [[0, 0], [1.8, filtro(1500 * x)], [3.5, filtro(4200 * x)], [5.3, filtro(1100 * x)], [7.7, filtro(1700 * x)], [8.2, filtro(900 * x)], [9.8, filtro(3600 * x)], [11.5, filtro(700 * x)], [13.6, filtro(1300 * x)], [14.2, filtro(600 * x)], [16, filtro(3200 * x)], [18.3, filtro(900 * x)], [22, filtro(180 * x)]]);
  va(p, 'osc/9/sineLevel', [[3.4, 0], [5.4, niv(0.12)], [7.8, niv(0.05)], [11.5, niv(0.2)], [13.8, niv(0.08)], [18.3, niv(0.4)], [FIN, niv(0.1)]]);
  recoge(p, FIN - 0.4);
  return FIN;
}

// ── b. La caña ──────────────────────────────────────────────────────────────
// Ruido muy grave por un seno, en el anillo: aire afinado. Cuanto más se cierra el filtro del ruido, más nota y menos aire
function cana(p, suena) {
  p.poner(0, {
    ...RE, ...de('ruido/1', { colour: 2, level: 10 }), ...de('ruido/2', { colour: 2, level: 10 }),
    ...de('lp/1', { frequency: filtro(2500), response: 0, level: 10 }), ...de('lp/2', { frequency: filtro(3000), response: 0, level: 10 }), ...de('anillo/1', { level: 10 }), ...de('anillo/2', { level: 10 }),
    ...de('osc/1', { frequency: 6, sineLevel: 1, sawtoothLevel: 0, triangleLevel: niv(0.35), pulseLevel: 0 }), ...de('osc/2', { frequency: 6, sineLevel: 1, sawtoothLevel: 0 }),
    ...de('osc/11', { range: 'lo', frequency: lento(4.6), sineLevel: 0 }), ...de('osc/10', { frequency: hz(24), sineLevel: 0 }),
    // el viento de alrededor, que gira
    ...de('lp/3', { frequency: filtro(500), response: 3, level: 8 }), ...de('lp/4', { frequency: filtro(900), response: 3, level: 8 }), ...de('osc/12', { range: 'lo', frequency: lento(0.23), sineLevel: niv(0.5) }), ...de('invertor', { gain: -5 }),
    ...de('azar', { mean: 1, variance: 2.5, voltage1: 8, voltage2: 8, key: 0 }), ...de('slew/1', { rate: 7 }), ...de('slew/2', { rate: 7.5 }), ...de('hp/1', { frequency: filtro(3800), response: 2, level: 0 }), ...de('hp/2', { frequency: filtro(5200), response: 2, level: 0 }),
    ...de('eco', { delay: 7.6, mix: 10, feedback: 5.2, level: 7.5 }), ...de('reverb', { mix: 9, level: 8 }),
    ...canal(1, 0, -0.55), ...canal(2, 0, -0.1), ...canal(3, 0, 0.7), ...canal(4, 7.6, 0.85), ...canal(5, 6.8, -0.9), ...canal(7, 6.8, 0.9), ...canal(8, 8, 0)
  });
  p.pines(0, [
    ['audio', 'ruido/1', 'lp/1'], ['audio', 'lp/1', 'anillo/1/a'], ['audio', 'osc/1/sineSaw', 'anillo/1/b'], ['audio', 'anillo/1', 'salida/1'],
    ['audio', 'ruido/2', 'lp/2'], ['audio', 'lp/2', 'anillo/2/a'], ['audio', 'osc/2/sineSaw', 'anillo/2/b'], ['audio', 'anillo/2', 'salida/3'],
    ['audio', 'ruido/1', 'hp/1'], ['audio', 'hp/1', 'salida/1'], ['audio', 'ruido/2', 'hp/2'], ['audio', 'hp/2', 'salida/3'],   // el siseo del borde, con el mismo soplo
    ['audio', 'osc/1/sineSaw', 'salida/2'], ['audio', 'osc/1/triPulse', 'salida/2'], ['control', 'osc/10/sineSaw', 'salida/2/level', 'CYAN'], ['control', 'osc/10/sineSaw', 'salida/1/level', 'CYAN'],
    ['control', 'osc/11/sineSaw', 'osc/1/frequency', 'PURPLE'], ['control', 'osc/11/sineSaw', 'osc/2/frequency', 'PURPLE'],
    ['control', 'osc/11/sineSaw', 'lp/1/frequency'], ['control', 'osc/11/sineSaw', 'lp/2/frequency'], ['control', 'osc/11/sineSaw', 'salida/2/level'], ['control', 'slew/1', 'salida/1/level', 'PURPLE'], ['control', 'slew/2', 'salida/3/level', 'PURPLE'],   // y no hay dos alientos iguales
    ['audio', 'ruido/1', 'lp/3'], ['audio', 'ruido/2', 'lp/4'], ['audio', 'lp/3', 'salida/5'], ['audio', 'lp/4', 'salida/7'], ['control', 'osc/12/sineSaw', 'salida/5/level', 'CYAN'], ['control', 'osc/12/sineSaw', 'invertor'], ['control', 'invertor', 'salida/7/level', 'CYAN'],
    ['control', 'azar/voltage1', 'slew/1'], ['control', 'slew/1', 'lp/3/frequency', 'PURPLE'], ['control', 'azar/voltage2', 'slew/2'], ['control', 'slew/2', 'lp/4/frequency', 'PURPLE'],
    ['audio', 'salida/1', 'reverb'], ['audio', 'salida/2', 'reverb'], ['audio', 'salida/3', 'reverb'], ['audio', 'salida/2', 'eco'], ['audio', 'salida/1', 'eco'], ['audio', 'eco', 'salida/4'], ['audio', 'reverb', 'salida/8'], ['audio', 'osc/9/sineSaw', 'salida/6']
  ], 0);
  const AIRE = { 1: [], 2: [], 3: [] }, ANCHO = [], TONO = [], OTRO = [], SISEO = [];
  /**
   * Un soplo: notas [cuándo, nota], dónde se acaba y cómo es. `cuerpo`, `aire`: los faders; `arriba`: a cuántos semitonos va el otro aire.
   * Empieza en un golpe de aire abierto que se cierra en la nota, medio tono por debajo; cada nota, un empujón; y se va en aire
   */
  const sopla = (s, l, fin, { cuerpo, aire, arriba, cierra = 45, liga = 0.06 }) => {
    const n = l.map(([t, x]) => [s + t, midi(x)]);
    const curva = [[s - 0.02, n[0][1] - 1.3], [s + 0.16, n[0][1]], ...pasos(n, liga).slice(1), [s + fin, n.at(-1)[1]], [s + fin + 0.9, n.at(-1)[1] - 1.5]];
    TONO.push(...curva); OTRO.push(...curva.map(([t, x]) => [t, x + arriba]));
    ANCHO.push([s - 0.03, 900], [s + 0.35, cierra], [n[2][0] + 0.6, cierra * 0.6], [n[3][0] - 0.3, cierra * 1.7], [n[3][0] + 0.5, cierra], [s + fin - 0.5, cierra * 1.6], [s + fin + 0.8, 2200]);
    // El borde: un escupitajo al entrar, otro en cada empujón, y lo demás apenas
    SISEO.push([s - 0.04, 0], [s + 0.04, 6.2], [s + 0.5, 2.4], [n[3][0] - 0.4, 3.1], ...n.slice(3).flatMap(([t], i) => [[t - 0.04, 2.2], [t + 0.05, 4.8 - i * 0.25], [t + 0.2, 2]]), [s + fin - 0.4, 2.6], [s + fin + 0.4, 5], [s + fin + 1.6, 0]);
    const sobre = (c, alto, golpe, entra, sale) => AIRE[c].push([s - 0.03, 0], [s + entra, golpe], [s + entra + 0.3, alto - 0.25], [n[2][0] + 0.3, alto - 0.3], [n[3][0] - 0.45, alto + 0.35], ...n.slice(3).flatMap(([t], i) => [[t - 0.05, alto + 0.1 - i * 0.05], [t, alto - 0.9 - i * 0.05], [t + 0.07, alto + 0.05 - i * 0.08]]), [s + fin - 0.3, alto - 0.5], [s + fin + sale, 0]);
    sobre(1, aire, aire - 0.1, 0.09, 1.5); sobre(3, aire - 0.2, aire - 0.2, 0.12, 1.8); sobre(2, cuerpo, cuerpo - 0.4, 0.2, 0.5);
    n.forEach(([t, x], i) => { const z = n[i + 1]?.[0] ?? s + fin; if (z - t > 0.6) suena.push(['1 caña', t + 0.25, z - 0.05, hercios(x), 2]); });
  };
  const A = 0.15, B = 8.3, C = 15.9, FIN = 23;
  sopla(A, [[0, 'la4'], [0.5, 'sol4'], [0.62, 'la4'], [2.3, 'sol4'], [2.5, 'fa4'], [2.7, 'mi4'], [2.95, 're4'], [3.25, 'do+4'], [4.15, 're4']], 5, { cuerpo: 8.75, aire: 9.5, arriba: 12, cierra: 32 });
  sopla(B, [[0, 'la3'], [0.5, 'sol3'], [0.64, 'la3'], [2.7, 'mi3'], [2.95, 'fa3'], [3.3, 'do+3'], [4.3, 're3']], 5.4, { cuerpo: 9.25, aire: 9.8, arriba: 19, cierra: 42 });
  // La última no la sopla nadie: silba el viento solo, arriba y lejos
  sopla(C, [[0, 'la5'], [0.5, 'sol5'], [0.63, 'la5'], [2.2, 'sol5'], [2.5, 'fa5'], [2.85, 'mi5'], [3.25, 're5'], [3.7, 'do+5'], [5, 're5']], 5.9, { cuerpo: 7, aire: 9.4, arriba: -12, cierra: 22, liga: 0.16 });
  tono(p, 1, TONO); tono(p, 2, OTRO);
  for (const c of [1, 2, 3]) va(p, `salida/${c}/level`, AIRE[c], recto);
  SISEO.sort(([x], [y]) => x - y);
  for (const h of [1, 2]) va(p, `hp/${h}/level`, SISEO, recto);
  for (const [h, x] of [[1, 1], [2, 1.35]]) va(p, `hp/${h}/frequency`, SISEO.map(([t, v]) => [t, filtro((1500 + 650 * v) * x)]), recto);
  for (const [f, x] of [['lp/1', 1], ['lp/2', 1.3]]) va(p, `${f}/frequency`, ANCHO.map(([s, h]) => [s, filtro(h * x)]));
  // Le tiembla el aliento, más cuanto más aguanta; la segunda acaba en gruñido
  va(p, 'osc/11/sineLevel', [[0.8, 0], [2.1, niv(0.07)], [3, niv(0.03)], [4.5, niv(0.06)], [5.3, 0], [9, 0], [10.8, niv(0.075)], [12.2, niv(0.03)], [13.5, niv(0.06)], [14, 0], [16.6, 0], [18, niv(0.06)], [21, niv(0.04)]]);
  va(p, 'osc/10/sineLevel', [[9.4, 0], [10.9, niv(0.3)], [11.6, niv(0.1)], [13.4, niv(0.25)], [14, 0]]);
  // Entre soplo y soplo, el viento toma aire
  for (const [c, f, x] of [[5, 'lp/3', 1], [7, 'lp/4', 1.6]]) {
    va(p, `salida/${c}/level`, [[0.3, 0], [4, 6.6], [6.2, 8], [7.9, 8.9], [8.3, 6], [12, 6.9], [14.2, 8.2], [15.5, 8.9], [15.9, 7], [19, 7.7], [21, 8.2], [FIN - 0.5, 0]]);
    va(p, `${f}/frequency`, [[0, 0], [5.6, filtro(260 * x)], [8.1, filtro(1500 * x)], [9, filtro(350 * x)], [13.8, filtro(200 * x)], [15.7, filtro(1100 * x)], [17, filtro(300 * x)], [22, filtro(130 * x)]]);
  }
  va(p, 'osc/9/sineLevel', [[12.4, 0], [14, niv(0.2)], [17, niv(0.06)], [20.8, niv(0.3)], [FIN, niv(0.1)]]);
  recoge(p, FIN - 0.4);
  return FIN;
}

// ── c. El bronce ────────────────────────────────────────────────────────────
// Una barra por nota, frotada, y ninguna se apaga del todo: la caída se queda en el aire hecha acorde
function bronce(p, suena) {
  const BARRAS = [1, 2, 3, 4, 5, 6];
  p.poner(0, {
    ...RE, ...Object.assign({}, ...BARRAS.map(o => de(`osc/${o}`, { frequency: 6, sineLevel: 0, sawtoothLevel: 0 }))),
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
  const FIN = 23, libre = {}, L = Object.fromEntries(BARRAS.map(o => [o, []]));
  /** Una barra: cuándo, nota, lo que tarda en hincharse, hasta cuándo se sostiene, lo que tarda en irse, y cuánto */
  const frota = (o, s, n, sube, hasta, cola, a, roza = 0) => {
    const q = typeof n === 'string' ? midi(n) : n;
    if (libre[o] > s) throw new Error(`la barra ${o} suena todavía en ${s}`);
    p.poner(s - 0.03, { [`osc/${o}/frequency`]: hz(hercios(q) + roza) });
    va(p, `osc/${o}/sineLevel`, [[s, 0], [s + sube, niv(a)], [hasta, niv(a * 0.7)], [hasta + cola, 0]], recto);
    // El arco raspa: un diente, que se va antes que el cuerpo
    va(p, `osc/${o}/sawtoothLevel`, [[s, 0], [s + sube, niv(a * 0.3)], [hasta, niv(a * 0.1)], [hasta + cola * 0.6, 0]], recto);
    libre[o] = hasta + cola + 0.05;
    if (hasta - s - sube > 0.25 && !roza) suena.push(['1 bronce', s + sube, hasta, hercios(q), o % 2 ? 1 : 2]);
  };
  const METAL = (c, l) => va(p, `salida/${c}/level`, l);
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
  for (const c of [1, 2]) METAL(c, [[0, 0], [0.6, 8.8], [3, 8.7], [6, 8.5], [B + 1.3, 9.1], [B + 4, 9], [C + 1, 8.95], [C + 4, 8.8], [FIN - 0.6, 7]]);
  METAL(5, [[0, 0], [1.2, 9], [3, 8], [B + 1.2, 9.3], [B + 3.5, 8.3], [C + 1, 9.3], [C + 3, 8.8]]);
  // El arco aprieta, y el metal se abre
  for (const [f, x] of [['lp/2', 1], ['lp/3', 1.3]]) va(p, `${f}/frequency`, [[0.05, 0], [1.3, filtro(5200 * x)], [3.3, filtro(1500 * x)], [3.6, filtro(3800 * x)], [7.5, filtro(700 * x)], [B, filtro(600 * x)], [B + 1.3, filtro(5600 * x)], [B + 3.4, filtro(1200 * x)], [B + 4.3, filtro(3400 * x)], [B + 7.5, filtro(500 * x)], [C, filtro(450 * x)], [C + 1.6, filtro(6000 * x)], [C + 3, filtro(3000 * x)], [C + 5, filtro(500 * x)]]);
  // El metal se tuerce despacio, cada lado hacia donde quiere
  va(p, 'osc/7/frequency', [[0, 0], [1.4, hz(1260)], [3.5, hz(1120)], [B, hz(760)], [B + 3, hz(690)], [C, hz(430)], [C + 4.5, hz(310)]]);
  va(p, 'osc/8/frequency', [[0, 0], [1.4, hz(2120)], [3.5, hz(1870)], [B, hz(1170)], [B + 3, hz(1240)], [C, hz(640)], [C + 4.5, hz(700)]]);
  // El gong de debajo
  va(p, 'osc/9/sineLevel', [[5.4, 0], [5.6, niv(0.55)], [8.2, niv(0.1)], [B + 5.3, niv(0.05)], [B + 5.5, niv(0.7)], [C, niv(0.15)], [C + 2.8, niv(0.15)], [C + 3.1, niv(0.8)], [FIN, niv(0.1)]], recto);
  recoge(p, FIN - 0.4);
  return FIN;
}

export const PRINCIPIOS = { a: enjambre, b: cana, c: bronce };

