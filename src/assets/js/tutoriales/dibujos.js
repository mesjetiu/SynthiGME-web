/**
 * Los dibujos de la tarjeta: hechos aquí, en SVG, con números y sin palabras, para que valgan en todos los
 * idiomas (el pie va en los textos). Sin DOM: dan el SVG como texto.
 *
 *   { onda: 'seno'|'triangulo'|'sierra'|'pulso' }   la onda y, al lado, sus armónicos; un seno torcido, con `simetria` (el mando, de
 *                                                   0 a 1), y un pulso, con `ancho`, la parte de la vuelta que está arriba
 *   { ondas: [[3, 1], [3, 0.5]] }                   dos ondas, una sobre otra: las vueltas y lo alta que es cada una; en blanco, la
 *                                                   primera
 *   { suma: 4, fuera? }                             los primeros senos de una sierra, sumados, y sus rayas; con `fuera`, el tercero va
 *                                                   ahí en vez de a 3
 *   { batidos: 4 }                                  dos ondas casi iguales, sumadas: las veces que se hinchan
 *   { oido: 12.5 }                                  hasta dónde se oye, de 20 a 20 000 hercios, y dónde cae esto
 *   { nivel: 0.5 }                                  lo que mide la onda según el mando de nivel, y dónde está ahora
 *   { ruido: 'blanco'|'oscuro'|'claro' }            el ruido y, al lado, lo que lleva de cada altura
 *   { filtro: 'lp'|'hp', corte: 0-1 }               los armónicos de una sierra y lo que deja pasar; con `realza`, de 0 a 1, lo
 *                                                   que se levanta el corte (Response) y se hunde el resto; con `de: 'pulso'`, los
 *                                                   armónicos de otra onda, o los del 'ruido', que están en todas partes
 *   { filtro: 'banda', corte: [0-1, 0-1] }          un paso alto y un paso bajo, seguidos
 *   { octavas: [0, 0, 10, 10, 0, 0, 0, 0] }         los ocho mandos del banco de octavas, de 0 a 10
 *   { altura: hondo 0-1, vueltas, con? }            una nota que sube y baja con el tiempo, como un seno o con otra onda: con: 'triangulo'
 *   { saltos: hondo 0-1, cuantos, desiguales? }     una nota que salta al azar, siempre al mismo paso o a trompicones
 *   { volumen: hondo 0-1, vueltas, golpes? }        un sonido cuyo volumen sube y baja con el tiempo; con `golpes`, a saltos
 *   { notas: [0, 4, 7], puerta?, cola?, desliza? }  lo que manda un teclado: la altura, en escalones (o resbalando, con
 *                                                   `desliza`, de 0 a 1 de lo que dura cada nota) y, debajo, lo que suena:
 *                                                   'sueltas', 'ligadas' (solo ataca la primera) o 'redispara'
 *   { secuencia: [0, 4, 7], va?, curva? }          la memoria del secuenciador, una raya por paso; debajo, una flecha con el
 *                                                   sentido, 'adelante', 'atras' o 'vuelve' (llega al final y salta al principio);
 *                                                   con `curva`, lo que se movió la mano; con `encima`, otra pista, de 0 a 1;
 *                                                   `este`, el paso que hay que mirar
 *   { envolvente: {…}, pulsos?, este? }             lo que da una envolvente mientras pasa el tiempo; debajo, lo que se tiene pulsado
 *                                                   (`pulsos`: [[desde, hasta], …], de 0 a 1 de lo ancho). Los tiempos, también en
 *                                                   anchos: { ataque, caida (o una por pulsación), sostenido (de 0 a 1), extincion, retardo?, modo?, nivel? };
 *                                                   con `nivel: -1`, del revés. En una lista, una encima de otra. `este`, el tramo que
 *                                                   hay que mirar: 'retardo', 'ataque', 'caida', 'sostenido' o 'extincion'
 *   { mapa: 'panel-3' }                             los paneles, con uno encendido
 *   { anyos: 1971, de? }                            unos años, con uno encendido: los del Synthi 100 o, con `de: 'gabinete'`, los suyos
 *
 * @module tutoriales/dibujos
 */

import { TODOS_LOS_PANELES } from '../utils/paneles.js';

const [ANCHO, ALTO] = [300, 84];
const ARMONICOS = 10;

const f = (v) => +v.toFixed(1);
const camino = (puntos) => `M${puntos.map(([x, y]) => `${f(x)} ${f(y)}`).join('L')}`;
const linea = (puntos, clase = 'trazo') => `<path class="${clase}" d="${camino(puntos)}"/>`;
const barra = (x, y, w, h, clase = 'raya') => `<rect class="${clase}" x="${f(x)}" y="${f(y)}" width="${f(w)}" height="${f(h)}" rx="1.5"/>`;

/** Números sin orden, siempre los mismos. */
const suerte = (i) => Math.abs(Math.sin(i * 12.9898) * 43758.5453 % 1);

/** Una vuelta de cada onda, de -1 a 1; `t`, de 0 a 1. */
export const ONDAS = Object.freeze({
  seno: (t) => Math.sin(2 * Math.PI * t),
  triangulo: (t) => 1 - 4 * Math.abs(((t + 0.25) % 1) - 0.5),
  sierra: (t) => 2 * ((t + 0.5) % 1) - 1,
  pulso: (t) => (t % 1 < 0.5 ? 1 : -1)
});

/** Lo fuerte que suena cada armónico, con el primero en 1. */
const FUERZA = {
  seno: (n) => (n === 1 ? 1 : 0),
  triangulo: (n) => (n % 2 ? 1 / n ** 2 : 0),
  sierra: (n) => 1 / n,
  pulso: (n) => (n % 2 ? 1 / n : 0)
};
export const armonicosDe = (forma) => Array.from({ length: ARMONICOS }, (_, i) => FUERZA[forma](i + 1));

/** Rayas de abajo arriba, una por armónico. En raíz: de otro modo los últimos no se verían. */
function rayas(fuerzas, x, w, clase = () => 'raya') {
  const paso = w / fuerzas.length;
  return fuerzas.map((v, i) => {
    const h = Math.max(1.5, Math.sqrt(v) * (ALTO - 16));
    return barra(x + i * paso + paso * 0.2, ALTO - 6 - h, paso * 0.6, h, v ? clase(i) : 'raya raya--nada');
  }).join('');
}

/** El seno que da el Synthi con el mando de simetría en `s` (worklets/synthOscillator.worklet.js), llevado de -1 a 1. */
export function senoTorcido(s) {
  const crudo = (t) => Math.tanh(1.4 * ONDAS.triangulo(t) - (s - 0.5) * 10);
  const [bajo, alto] = [crudo(0.75), crudo(0.25)];
  return (t) => 2 * (crudo(t) - bajo) / (alto - bajo) - 1;
}

/** Los armónicos de una onda cualquiera, con el más fuerte en 1. */
export function armonicosMedidos(onda, N = 720) {
  const v = Array.from({ length: N }, (_, i) => onda((i + 0.5) / N));
  const fuerzas = Array.from({ length: ARMONICOS }, (_, k) => {
    const suma = (g) => v.reduce((s, y, i) => s + y * g(2 * Math.PI * (k + 1) * (i + 0.5) / N), 0);
    return Math.hypot(suma(Math.sin), suma(Math.cos));
  });
  const tope = Math.max(...fuerzas);
  return fuerzas.map(x => (x < tope * 1e-3 ? 0 : x / tope));
}

/** Una onda a la izquierda, sobre su eje: `fn`, de 0 a `vueltas`. */
function trazar(fn, { w = 160, vueltas = 2, N = 240, alto = ALTO / 2 - 8, clase } = {}) {
  const medio = ALTO / 2;
  const puntos = Array.from({ length: N + 1 }, (_, i) => [4 + i / N * w, medio - alto * fn(i / N * vueltas * 0.9999)]);
  return linea(puntos, clase);
}
const eje = (w = 160) => linea([[4, ALTO / 2], [4 + w, ALTO / 2]], 'eje');

function onda({ onda: forma, ancho, simetria }) {
  const torcida = ancho ? (t) => (t % 1 < ancho ? 1 : -1) : simetria ? senoTorcido(simetria) : null;
  return eje() + trazar(torcida ?? ONDAS[forma]) + rayas(torcida ? armonicosMedidos(torcida) : armonicosDe(forma), 184, 112);
}

function ondas({ ondas: cuales }) {
  const w = ANCHO - 8;
  return eje(w) + cuales.map(([vueltas, alto], i) =>
    trazar(ONDAS.seno, { w, vueltas, alto: alto * (ALTO / 2 - 8), clase: i ? 'trazo' : 'trazo trazo--curva' })).join('');
}

function suma({ suma: cuantos, fuera }) {
  const senos = Array.from({ length: cuantos }, (_, i) => ({ n: i === 2 && fuera ? fuera : i + 1, v: 1 / (i + 1) }));
  const fn = (t) => senos.reduce((s, { n, v }) => s + v * Math.sin(2 * Math.PI * n * t), 0);
  const tope = Math.max(...Array.from({ length: 480 }, (_, i) => Math.abs(fn(i / 240))));
  const paso = 112 / 6;
  return eje() + trazar((t) => fn(t) / tope) + senos.map(({ n, v }) => {
    const h = Math.sqrt(v) * (ALTO - 16);
    return barra(184 + (n - 0.8) * paso, ALTO - 6 - h, paso * 0.6, h, Number.isInteger(n) ? 'raya' : 'raya raya--este');
  }).join('');
}

function batidos({ batidos: cuantos }) {
  const w = ANCHO - 8;
  const hincha = (t) => Math.abs(Math.sin(Math.PI * cuantos * t));
  const borde = (signo) => trazar((t) => signo * hincha(t), { w, vueltas: 1, clase: 'trazo trazo--curva' });
  return eje(w) + trazar((t) => hincha(t) * Math.sin(2 * Math.PI * 40 * t), { w, vueltas: 1, N: 800 }) + borde(1) + borde(-1);
}

/** Lo que oye una persona, en hercios, y dónde cae uno en el dibujo: cada octava ocupa lo mismo. */
const OIDO = [20, 20000];
export const sitioEnElOido = (hz) => 40 + 210 * Math.log(hz / OIDO[0]) / Math.log(OIDO[1] / OIDO[0]);

function oido({ oido: hz }) {
  const y = 34;
  const [a, b] = OIDO.map(sitioEnElOido);
  return linea([[8, y], [ANCHO - 8, y]], 'eje') + linea([[a, y], [b, y]])
    + [20, 200, 2000, 20000].map(n => `<circle class="punto punto--hecho" cx="${f(sitioEnElOido(n))}" cy="${y}" r="4"/>`
      + `<text class="cifra" x="${f(sitioEnElOido(n))}" y="${y + 32}">${n < 10000 ? n : '20 000'}</text>`).join('')
    + `<circle class="punto punto--aqui" cx="${f(sitioEnElOido(hz))}" cy="${y}" r="9"/>`;
}

function nivel({ nivel: mando }) {
  const [x0, w, suelo, alto] = [30, ANCHO - 60, ALTO - 8, ALTO - 18];
  const mide = (k) => (100 ** k - 1) / 99;
  const punto = (k) => [x0 + k * w, suelo - alto * mide(k)];
  const [x, y] = punto(mando);
  return linea([[x0, suelo], [x0 + w, suelo]], 'eje') + linea([[x, suelo], [x, y]], 'eje')
    + linea(Array.from({ length: 101 }, (_, i) => punto(i / 100))) + `<circle class="punto punto--aqui" cx="${f(x)}" cy="${f(y)}" r="7"/>`;
}

function ruido({ ruido: color }) {
  const crudo = Array.from({ length: 110 }, (_, i) => 2 * suerte(i + 1) - 1);
  const v = crudo.map((y, i) => (color === 'oscuro' ? crudo.slice(i, i + 7).reduce((s, z) => s + z, 0) / 3.4 : color === 'claro' ? y * (i % 2 ? 1 : -1) * 0.5 + (i % 2 ? 0.45 : -0.45) : y));
  const puntos = v.map((y, i) => [4 + i / (v.length - 1) * 160, ALTO / 2 - (ALTO / 2 - 8) * Math.max(-1, Math.min(1, y))]);
  const cae = { blanco: () => 1, oscuro: (t) => 1 - 0.93 * t ** 2, claro: (t) => 1 - 0.93 * (1 - t) ** 2 }[color];
  const N = 28;
  const fuerzas = Array.from({ length: N }, (_, i) => cae(i / (N - 1)) * (0.62 + 0.3 * suerte(i + 7)));
  return eje() + linea(puntos, 'trazo trazo--fino') + rayas(fuerzas, 184, 112);
}

/** Lo que deja pasar un filtro de 24 dB por octava, de 0 a 1; `x` y `corte`, a lo ancho del dibujo. */
const pasa = (tipo, x, corte, realza = 0) => {
  if (tipo === 'banda') return pasa('hp', x, corte[0]) * pasa('lp', x, corte[1]);
  const octavas = (x - corte) * 6 * (tipo === 'lp' ? 1 : -1);
  const recto = 1 / Math.sqrt(1 + 2 ** (8 * octavas));
  return Math.max(recto * (1 - 0.85 * realza), realza * Math.exp(-(((x - corte) / 0.05) ** 2)));
};

/** El ruido lo tiene todo: rayas muy juntas y desiguales, siempre las mismas. */
const RUIDO = Array.from({ length: 48 }, (_, i) => 0.35 + 0.4 * suerte(i));

/** En qué parte del dibujo cae el armónico `n`. */
export const sitioDelArmonico = (n) => (n - 0.5) / ARMONICOS;

function filtro({ filtro: tipo, corte, realza, de = 'sierra' }) {
  const [x, w] = [6, ANCHO - 12];
  const fuerzas = de === 'ruido' ? RUIDO : armonicosDe(de);
  const curva = Array.from({ length: 201 }, (_, i) => [x + i / 200 * w, ALTO - 6 - (ALTO - 14) * pasa(tipo, i / 200, corte, realza)]);
  const antes = rayas(fuerzas, x, w, () => 'raya raya--antes');
  const ahora = rayas(fuerzas.map((v, i) => v * pasa(tipo, (i + 0.5) / fuerzas.length, corte, realza)), x, w);
  return antes + ahora + linea(curva, 'trazo trazo--curva');
}

function octavas({ octavas: mandos }) {
  const [x, w, alto] = [40, ANCHO - 80, ALTO - 16];
  const paso = w / mandos.length;
  const columna = (v, i, clase) => barra(x + (i + 0.2) * paso, ALTO - 6 - v * alto, paso * 0.6, v * alto, clase);
  return mandos.map((v, i) => columna(1, i, 'raya raya--antes') + columna(Math.max(0.03, v / 10), i, v ? 'raya' : 'raya raya--nada')).join('');
}

function altura({ altura: hondo, vueltas, con = 'seno' }) {
  const [w, medio, alto, recto] = [ANCHO - 12, ALTO / 2, ALTO / 2 - 7, 0.18];
  const puntos = Array.from({ length: 301 }, (_, i) => {
    const t = i / 300;
    const v = t < recto ? 0 : ONDAS[con](vueltas * (t - recto) / (1 - recto));
    return [6 + t * w, medio - alto * hondo * v];
  });
  return linea([[6, medio], [6 + w, medio]], 'eje') + linea(puntos);
}

/** A dónde va cada salto y cuánto se queda, si va a trompicones: azar de mentira, para que el dibujo no cambie. */
const ADONDE = [0.35, -0.7, 0.9, 0.1, -0.35, 0.6, -1, -0.15, 1, -0.55, 0.25, 0.75, -0.8, 0.45, -0.25];
const QUEDARSE = [3, 0.4, 0.3, 0.5, 5, 0.3, 1.2, 0.4, 0.3, 4, 0.6, 0.3, 2];

function saltos({ saltos: hondo, cuantos, desiguales }) {
  const [w, medio, alto] = [ANCHO - 12, ALTO / 2, ALTO / 2 - 7];
  const dura = Array.from({ length: cuantos }, (_, i) => (desiguales ? QUEDARSE[i % QUEDARSE.length] : 1));
  const total = dura.reduce((a, b) => a + b);
  let t = 0;
  const puntos = dura.flatMap((d, i) => {
    const y = medio - alto * hondo * ADONDE[i % ADONDE.length];
    return [[6 + t / total * w, y], [6 + (t += d) / total * w, y]];
  });
  return linea([[6, medio], [6 + w, medio]], 'eje') + linea(puntos);
}

function volumen({ volumen: hondo, vueltas, golpes }) {
  const [w, recto] = [ANCHO - 8, 0.18];
  const fuerza = (t) => {
    if (t < recto) return 0.55;
    const v = Math.sin(2 * Math.PI * vueltas * (t - recto) / (1 - recto));
    return 0.55 * (1 + hondo * (golpes ? Math.sign(v) || 1 : v));
  };
  const borde = (signo) => trazar((t) => signo * fuerza(t), { w, vueltas: 1, N: 600, clase: 'trazo trazo--curva' });
  return eje(w) + trazar((t) => fuerza(t) * Math.sin(2 * Math.PI * 60 * t), { w, vueltas: 1, N: 1200 }) + borde(1) + borde(-1);
}

/** Lo que baja el sonido tras el ataque, y dónde se queda mientras hay tecla. */
const QUEDA = 0.55;

function notas({ notas: alturas, puerta, cola = 0, desliza = 0 }) {
  const [x0, w, sube] = [6, ANCHO - 12, Math.max(...alturas) || 1];
  const [alto, bajo] = puerta ? [7, 38] : [10, ALTO - 12];
  const y = (v) => bajo - (bajo - alto) * v / sube;
  const N = alturas.length;
  const linea1 = Array.from({ length: 301 }, (_, i) => {
    const t = i / 300 * N;
    const n = Math.min(N - 1, Math.floor(t));
    const p = desliza && n ? Math.min(1, (t - n) / desliza) : 1;
    return [x0 + i / 300 * w, y(n ? alturas[n - 1] + (alturas[n] - alturas[n - 1]) * p : alturas[0])];
  });
  if (!puerta) return linea(linea1);
  const [suelo, techo, sostiene] = [ALTO - 5, 47, puerta === 'sueltas' ? 0.6 : 1];
  const suena = (t) => {
    const n = Math.min(N - 1, Math.floor(t));
    const s = t - n;
    const desde = puerta === 'ligadas' ? t : s;
    const conTecla = QUEDA + (1 - QUEDA) * Math.exp(-desde * 6);
    return s <= sostiene ? conTecla : conTecla * Math.exp(-(s - sostiene) / (0.03 + cola * 0.3));
  };
  const forma = Array.from({ length: 301 }, (_, i) => [x0 + i / 300 * w, suelo - (suelo - techo) * suena(i / 300 * N * 0.9999)]);
  return linea(linea1, 'trazo trazo--curva') + linea([[x0, suelo], [x0 + w, suelo]], 'eje') + linea([[x0, suelo], ...forma, [x0 + w, suelo]]);
}

function secuencia({ secuencia: alturas, va, curva, encima, este }) {
  const [x0, w, suelo, techo] = [6, ANCHO - 12, va ? ALTO - 18 : ALTO - 6, 8];
  const [ancho, tope] = [w / alturas.length, Math.max(...alturas)];
  // La altura más grave también se ve: grabado no es lo mismo que en blanco
  const alto = (v) => (0.12 + 0.88 * v / tope) * (suelo - techo);
  const pasos = alturas.map((v, i) => barra(x0 + (i + 0.08) * ancho, suelo - alto(v), ancho * 0.84, alto(v), i === este ? 'raya raya--este' : 'raya')).join('');
  const mano = curva ? linea(alturas.map((v, i) => [x0 + (i + 0.5) * ancho, suelo - alto(v)]), 'trazo trazo--curva') : '';
  const otra = encima ? linea(encima.map((v, i) => [x0 + (i + 0.5) * w / encima.length, suelo - 2 - v * (suelo - techo)]), 'trazo trazo--curva') : '';
  if (!va) return pasos + mano + otra;
  const y = ALTO - 7;
  const [cola, punta] = va === 'adelante' ? [x0 + 4, x0 + w - 4] : [x0 + w - 4, x0 + 4];
  const atras = Math.sign(cola - punta) * 7;
  // La que vuelve sale de debajo del último paso y sube al primero
  const gancho = va === 'vuelve' ? [[cola, y - 8]] : [];
  const flecha = va === 'vuelve' ? [[punta - 5, y - 3], [punta, y - 9], [punta + 5, y - 3]] : [[punta + atras, y - 5], [punta, y], [punta + atras, y + 5]];
  return pasos + mano + otra + linea([...gancho, [cola, y], [punta, y], ...(va === 'vuelve' ? [[punta, y - 8]] : [])], 'trazo trazo--curva') + linea(flecha, 'trazo trazo--curva');
}

/**
 * Una envolvente a lo largo del dibujo, con los modos del selector: 'gated', 'triggered', 'libre' (free run), 'rafagas' (gated
 * f/r) y 'hold'. @returns {{ v: number, tramo: string }[]} lo alto que va, de 0 a 1, y en qué tramo está
 */
export function recorrido({ ataque = 0.01, caida = 0.1, sostenido = 0.6, extincion = 0.05, retardo = 0, modo = 'gated' }, pulsos = [], N = 600) {
  const paso = 1 / N;
  const sola = modo === 'libre';
  const seCierra = modo !== 'gated' && modo !== 'hold';
  let [v, tramo, falta, antes] = [0, 'reposo', 0, false];
  /** Con una lista, lo de cada pulsación. */
  let vez = -1;
  const deEsta = (x) => (Array.isArray(x) ? x[Math.max(0, vez) % x.length] : x);
  return Array.from({ length: N + 1 }, (_, i) => {
    const pulsada = pulsos.some(([de, a]) => i * paso >= de && i * paso < a);
    const empieza = sola || modo === 'rafagas' ? tramo === 'reposo' && (sola || pulsada) : pulsada && !antes;
    if (pulsada && !antes) vez++;
    antes = pulsada;
    if (empieza) [tramo, falta] = ['retardo', retardo];
    if (modo === 'gated' && !pulsada && v > 0) tramo = 'extincion';
    if (tramo === 'retardo' && (falta -= paso) < 0) tramo = pulsada || sola ? 'ataque' : 'reposo';
    if (tramo === 'ataque') {
      v = Math.min(1, v + paso / ataque);
      if (v === 1) tramo = 'caida';
    } else if (tramo === 'caida' || tramo === 'sostenido') {
      v = sostenido + (v - sostenido) * Math.exp(-3 * paso / deEsta(caida));
      if (v - sostenido < 0.04) tramo = seCierra ? 'extincion' : 'sostenido';
    } else if (tramo === 'extincion') {
      v *= Math.exp(-3 * paso / extincion);
      if (v < 0.03) [v, tramo] = [0, 'reposo'];
    }
    return { v, tramo };
  });
}

function envolvente({ envolvente: cuales, pulsos, este }) {
  const lista = [cuales].flat();
  const [x0, w, techo, suelo] = [6, ANCHO - 12, 7, pulsos ? ALTO - 20 : ALTO - 6];
  const alto = (suelo - techo) / lista.length;
  const filas = lista.map((una, fila) => {
    const [arriba, abajo] = [techo + fila * alto + (fila ? 4 : 0), techo + (fila + 1) * alto];
    const puntos = recorrido(una, pulsos);
    const reves = una.nivel < 0;
    const y = (v) => (reves ? arriba + v * (abajo - arriba) : abajo - v * (abajo - arriba));
    const enSitio = puntos.map(({ v }, i) => [x0 + i / (puntos.length - 1) * w, y(v)]);
    // El tramo que hay que mirar, encima y en blanco; la primera vez que sale
    const de = puntos.findIndex(p => p.tramo === este);
    const hasta = de < 0 ? -1 : puntos.findIndex((p, i) => i > de && p.tramo !== este);
    const tramo = de < 0 ? '' : linea(enSitio.slice(Math.max(0, de - 1), hasta < 0 ? undefined : hasta), 'trazo trazo--curva trazo--este');
    return linea([[x0, y(0)], [x0 + w, y(0)]], 'eje') + linea(enSitio) + tramo;
  }).join('');
  return filas + (pulsos ?? []).map(([de, a]) => barra(x0 + de * w, ALTO - 13, (a - de) * w, 9, 'raya raya--pulso')).join('');
}

/** Arriba el armario, abajo el pupitre, con el cuero entre las matrices, y en medio la regleta de enchufes. */
function mapa({ mapa: panel }) {
  const [lado, franja, aire] = [34, 7, 3];
  const x0 = (ANCHO - 4 * lado - 3 * aire) / 2;
  const [y1, y2] = [2 + lado + aire, 2 + lado + franja + 2 * aire];
  return TODOS_LOS_PANELES.map(({ id, rotulo, col, zona }) => {
    const [x, y, alto] = [x0 + col * (lado + aire), { armario: 2, regleta: y1, pupitre: y2 }[zona], zona === 'regleta' ? franja : lado];
    const si = id === panel ? ' cuadro--este' : '';
    return `<rect class="cuadro${si}" x="${x}" y="${y}" width="${lado}" height="${alto}" rx="${zona === 'regleta' ? 1.5 : 3}"/>`
      + (zona === 'regleta' ? '' : `<text class="cifra${si && ' cifra--este'}" x="${x + lado / 2}" y="${y + lado / 2 + 5}">${rotulo}</text>`);
  }).join('');
}

/** Los años que se cuentan, del Synthi 100 y del Gabinete de Cuenca. */
export const ANYOS = Object.freeze([1969, 1971, 1979, 1982]);
export const ANYOS_DE = Object.freeze({ synthi: ANYOS, gabinete: Object.freeze([1983, 2006, 2016, 2019]) });

function anyos({ anyos: este, de = 'synthi' }) {
  const lista = ANYOS_DE[de];
  const [x0, w, y] = [30, ANCHO - 60, 50];
  const sitio = (a) => x0 + (a - lista[0]) / (lista.at(-1) - lista[0]) * w;
  return linea([[x0 - 18, y], [x0 + w + 18, y]], 'eje') + linea([[x0, y], [sitio(este), y]])
    + lista.map((a, i) => {
      const si = a === este;
      // Uno abajo y otro arriba: los hay muy juntos
      const cerca = i % 2;
      return `<circle class="punto${si ? ' punto--este' : a < este ? ' punto--hecho' : ''}" cx="${f(sitio(a))}" cy="${y}" r="${si ? 8 : 5}"/>`
        + `<text class="cifra${si ? ' cifra--este' : ''}" x="${f(sitio(a))}" y="${cerca ? y - 16 : y + 26}">${a}</text>`;
    }).join('');
}

const CLASES = { onda, ondas, suma, batidos, oido, nivel, ruido, filtro, octavas, altura, saltos, volumen, notas, secuencia, envolvente, mapa, anyos };
const claseDe = (que) => Object.keys(CLASES).find(k => k in que);

/** @returns {string} el SVG; vacío si no se sabe dibujar */
export function dibujar(que) {
  const clase = claseDe(que);
  if (!clase) return '';
  return `<svg class="tutorial-dibujo tutorial-dibujo--${clase}" viewBox="0 0 ${ANCHO} ${ALTO}" aria-hidden="true">${CLASES[clase](que)}</svg>`;
}
