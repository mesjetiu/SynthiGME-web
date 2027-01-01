/**
 * Los dibujos que salen en el rótulo de un mando: lo que hace el módulo con los mandos así. Sin DOM: cada uno da sus piezas, y
 * ui/rotuloDibujado.js las pone. Las curvas salen de las cuentas del sonido (utils/osciladorD100.js, filtroD100.js, envolventeD100.js,
 * bancoD100.js); las comparan con lo que suena tests/ui/dibujosDeMandos.test.js, dibujoDeEnvolvente.test.js y dibujoDeOctavas.test.js.
 *
 * Un dibujo es `{ clase, ancho, alto, texto, piezas }`. `texto`, lo mismo con palabras, para quien no lo ve. Cada pieza,
 * `[etiqueta, clase, atributos, letra?]`, y siempre las mismas y en el mismo orden, para que al girar el mando solo cambien los
 * atributos: la que ahora no hace falta va con `d` o la letra en blanco.
 *
 * Si lo que se dibuja se mueve, `punto(lo)`: dónde va ahora, `{ x, y }`, según lo que cuente su worklet (utils/mirilla.js).
 *
 * Los que vengan: otra función como estas, y `getDibujo` en las opciones de su mando.
 *
 * @module ui/dibujosDeMandos
 */

import { ondaDelOscilador } from '../utils/osciladorD100.js';
import { pasoBajo, polo } from '../utils/filtroD100.js';
import { formaDeEnvolvente, tensionEn, voltiosDeEnvolvente, gananciaDeSenal } from '../utils/envolventeD100.js';
import { bancoDeOctavas } from '../utils/bancoD100.js';
import { envelopeShaperConfig, octaveFilterBankConfig } from '../configs/index.js';
import { dialToLogGain } from '../utils/audioConversions.js';
import { formatFrequencyHz, formatVoltage, enSegundos, showAudioTooltip, showVoltageTooltip } from '../utils/tooltipUtils.js';
import { t } from '../i18n/index.js';

const f = (v) => +v.toFixed(1);
const camino = (puntos) => (puntos.length ? `M${puntos.map(([x, y]) => `${f(x)} ${f(y)}`).join('L')}` : '');
const entre = (v, a, b) => Math.max(a, Math.min(b, v));

// ─── Las ondas del oscilador ───

/** `voltio`, lo que mide uno; `medio`, dónde está el cero. */
export const ONDA = Object.freeze({ ancho: 204, alto: 58, medio: 29, voltio: 5.2, vueltas: 2 });

/** En qué punto de la vuelta empieza cada una: donde se reconoce mejor. */
export const EMPIEZA = Object.freeze({ seno: 0.25, triangulo: 0.75, sierra: 0, pulso: 0 });

/** Dónde poner puntos, de 0 a 1: el seno es curvo; las demás, rectas entre esquinas (y en un salto, dos). */
function esquinas(forma, ciclo) {
  if (forma === 'seno') return Array.from({ length: 48 }, (_, i) => i / 48);
  if (forma === 'triangulo') return [0, 0.25, 0.75];
  if (forma === 'sierra') return [0, 1 - 1e-9];
  const w = entre(ciclo, 0, 1);
  if (w === 0 || w === 1) return [0];
  return [0, 0.5 - w / 2 - 1e-9, 0.5 - w / 2 + 1e-9, 0.5 + w / 2 - 1e-9, 0.5 + w / 2 + 1e-9, 1 - 1e-9];
}

/**
 * @param {{ forma: string, simetria?: number, ciclo?: number, nivel: number }} mandos `nivel`, la ganancia del mando, de 0 a 1
 */
export function dibujoDeOnda({ forma, simetria, ciclo = 0.5, nivel }) {
  const { ancho, alto, medio, voltio, vueltas } = ONDA;
  const onda = ondaDelOscilador(forma, { simetria, ciclo });
  const sitios = [...Array.from({ length: vueltas }, (_, n) => esquinas(forma, ciclo).map(p => n + p)).flat(), vueltas - 1e-9];
  const puntos = sitios.map(p => [p / vueltas * ancho, onda((p + EMPIEZA[forma]) % 1)]);
  const a = (ganancia) => camino(puntos.map(([x, v]) => [x, medio - voltio * v * ganancia]));
  const plana = forma === 'pulso' && (ciclo <= 0 || ciclo >= 1);
  return {
    clase: 'onda', ancho, alto,
    texto: t(plana ? 'dibujo.onda.plana' : 'dibujo.onda', { onda: t(`dibujo.onda.${forma}`), nivel: Math.round(nivel * 100) }),
    piezas: [
      ['path', 'eje', { d: `M0 ${medio}H${ancho}` }],
      // A tope, detrás: con el nivel bajo la forma se sigue viendo, y se ve cuánto falta
      ['path', 'trazo trazo--tope', { d: a(1) }],
      ['path', 'trazo', { d: nivel > 0 ? a(nivel) : '' }]
    ]
  };
}

// ─── El paso bajo ───

/** El recuadro de la curva, y lo que cabe en él: hercios (cada octava, lo mismo) y decibelios. */
export const FILTRO = Object.freeze({ ancho: 204, alto: 98, x0: 24, x1: 200, y0: 15, y1: 84, hz: [20, 20000], db: [18, -48] });

const OCTAVAS = Math.log2(FILTRO.hz[1] / FILTRO.hz[0]);
export const sitioDeHz = (hz) => FILTRO.x0 + (FILTRO.x1 - FILTRO.x0) * Math.log2(hz / FILTRO.hz[0]) / OCTAVAS;
export const alturaDeDb = (db) => FILTRO.y0 + (FILTRO.y1 - FILTRO.y0) * (FILTRO.db[0] - db) / (FILTRO.db[0] - FILTRO.db[1]);

/** Los hercios donde se mira la curva; alrededor del pico, más juntos (en octavas). */
const REJA = Array.from({ length: 81 }, (_, i) => FILTRO.hz[0] * 2 ** (i / 80 * OCTAVAS));
const ALREDEDOR = [-0.3, -0.15, -0.08, -0.04, -0.02, -0.01, 0, 0.01, 0.02, 0.04, 0.08, 0.15, 0.3];
/** Desde cuántos decibelios se señala el realce: menos no se ve. */
const REALCE_MINIMO = 1;

/** Lo fijo: las rayas de los decibelios y las cifras de los dos ejes. */
const EJES = [
  ['path', 'eje', { d: [0, -24, -48].map(db => `M${FILTRO.x0} ${f(alturaDeDb(db))}H${FILTRO.x1}`).join('') }],
  ['path', 'eje eje--hz', { d: [200, 2000].map(hz => `M${f(sitioDeHz(hz))} ${FILTRO.y0}V${FILTRO.y1}`).join('') }],
  ...[0, -24, -48].map(db => ['text', 'cifra cifra--db', { x: FILTRO.x0 - 3, y: f(alturaDeDb(db) + 3) }, db ? `−${-db}` : '0']),
  ['text', 'cifra cifra--db', { x: FILTRO.x0 - 3, y: FILTRO.y0 + 4 }, 'dB'],
  ...[[20, '20'], [200, '200'], [2000, '2k'], [20000, '20k Hz']].map(([hz, letra], i) =>
    ['text', `cifra${i === 0 ? ' cifra--izquierda' : i === 3 ? ' cifra--derecha' : ''}`, { x: f(sitioDeHz(hz)), y: FILTRO.alto - 3 }, letra])
];

/**
 * @param {Object} banco filterConfig.lowPass
 * @param {{ frecuencia: number, response: number, fs?: number }} mandos de 0 a 10
 */
export function dibujoDePasoBajo(banco, { frecuencia, response, fs }) {
  const { x0, x1, y0, y1, ancho, alto, hz: [grave, agudo] } = FILTRO;
  const { corte, oscila, fondo, pico, realce, enDb } = pasoBajo(banco, frecuencia, response, fs);
  const cabe = (hz) => hz >= grave && hz <= agudo;

  const donde = [...REJA, ...ALREDEDOR.map(o => pico * 2 ** o).filter(cabe)].sort((a, b) => a - b);
  const curva = donde.map(hz => [sitioDeHz(hz), entre(alturaDeDb(enDb(hz)), y0, y1)]);

  // Fuera de lo que se oye, la marca se queda en el borde, con una flecha
  const x = sitioDeHz(entre(corte, grave, agudo));
  const cifra = formatFrequencyHz(corte);
  const marca = `${corte < grave ? '◂ ' : ''}${oscila ? `${t('dibujo.oscila')} ` : ''}${cifra}`;
  const lado = x < 70 ? 'izquierda' : x > 140 ? 'derecha' : 'centro';

  // Del fondo a la punta del borde, y al lado, cuánto es: a la derecha, que ahí la curva cae; si no cabe, a la izquierda y arriba
  const xPico = sitioDeHz(entre(pico, grave, agudo));
  const [abajo, arriba] = [alturaDeDb(fondo), entre(alturaDeDb(fondo + realce), y0, y1)];
  const seRealza = !oscila && realce >= REALCE_MINIMO && cabe(pico);
  const cuanto = `+${realce.toFixed(realce < 10 ? 1 : 0)} dB`;
  const aLaDerecha = xPico < x1 - 48;

  return {
    clase: oscila ? 'filtro rotulo-dibujo--oscila' : 'filtro', ancho, alto,
    texto: t(oscila ? 'dibujo.pasoBajo.oscila' : realce >= REALCE_MINIMO ? 'dibujo.pasoBajo.realza' : 'dibujo.pasoBajo', { corte: cifra, realce: cuanto }),
    piezas: [
      ...EJES,
      ['path', 'relleno', { d: `${camino(curva)}V${y1}H${x0}Z` }],
      ['path', 'marca', { d: `M${f(x)} ${y0 - 2}V${y1}` }],
      ['path', 'trazo', { d: camino(curva) }],
      ['path', 'realce', { d: seRealza ? `M${f(xPico)} ${f(abajo)}V${f(arriba)}` : '' }],
      ['text', `cifra cifra--marca cifra--${lado}`, { x: f(x), y: y0 - 5 }, marca],
      ['text', `cifra cifra--realce cifra--${aLaDerecha ? 'izquierda' : 'derecha'}`,
        { x: f(xPico + (aLaDerecha ? 9 : -9)), y: f(entre(aLaDerecha ? (abajo + arriba) / 2 + 3 : arriba + 4, y0 + 8, y1)) }, seRealza ? cuanto : '']
    ]
  };
}

const CERO = 5;   // el dial con el que el mando de corte no suma nada

/**
 * Lo que se le añade a ese dibujo si un cable mueve el corte: la curva de verdad. Si va de un sitio a otro, la franja por la que pasa.
 * @param {Object} banco filterConfig.lowPass
 * @param {{ desde: number, hasta: number, response: number, fs?: number }} real lo que le llega al corte, mando y cables (V)
 */
export function dibujoDePasoBajoReal(banco, { desde, hasta, response, fs }) {
  const { y0, y1, hz: [grave, agudo] } = FILTRO;
  const curvas = (desde === hasta ? [desde] : [desde, hasta]).map(v => pasoBajo(banco, CERO, response, fs, v));
  const donde = [...REJA, ...curvas.flatMap(({ pico }) => ALREDEDOR.map(o => pico * 2 ** o).filter(hz => hz >= grave && hz <= agudo))].sort((a, b) => a - b);
  const linea = (enDb) => donde.map(hz => [sitioDeHz(hz), entre(alturaDeDb(enDb(hz)), y0, y1)]);
  const marca = curvas.map(({ corte }) => `M${f(sitioDeHz(entre(corte, grave, agudo)))} ${y0 - 2}V${y1}`).join('');
  const [de, a = de] = curvas;
  // Al pasar, el pico levanta todo lo que hay entre los dos extremos
  const [picoDe, picoA] = [de, a].map(({ pico, enDb }) => Math.min(60, enDb(pico)));
  const arriba = (hz) => (hz > de.pico && hz < a.pico
    ? picoDe + (picoA - picoDe) * Math.log(hz / de.pico) / Math.log(a.pico / de.pico)
    : Math.max(de.enDb(hz), a.enDb(hz)));
  const franja = a === de ? '' : `${camino([...linea(arriba), ...linea(hz => Math.min(de.enDb(hz), a.enDb(hz))).reverse()])}Z`;
  return [
    ['path', 'franja', { d: franja }],
    ['path', 'marca-real', { d: marca }],
    ['path', 'real', { d: franja ? '' : camino(linea(de.enDb)) }]
  ];
}

/** Lo que dice el rótulo de Frequency de un filtro cuando un cable mueve el corte: un renglón por cada cifra que esté puesta. */
export function cifrasDelCorteReal(banco, desde, hasta) {
  const renglon = (da, masLargo) => {
    const [de, a] = [da(desde), da(hasta)];
    const anchos = [t('rotulo.cables', { valor: masLargo }), t('rotulo.cables.entre', { desde: masLargo, hasta: masLargo })];
    return {
      dice: desde === hasta ? t('rotulo.cables', { valor: de }) : t('rotulo.cables.entre', { desde: de, hasta: a }),
      ancho: anchos.reduce((x, y) => (y.length > x.length ? y : x))
    };
  };
  return [
    showAudioTooltip() && renglon(v => formatFrequencyHz(polo(banco, CERO, v)), '00.00 kHz'),
    showVoltageTooltip() && renglon(v => formatVoltage(v, 1), '-00.0 V')
  ].filter(Boolean);
}

/** Lo mismo, para quien no lo ve. */
export function textoDelCorteReal(banco, desde, hasta) {
  const [de, a] = [desde, hasta].map(v => formatFrequencyHz(polo(banco, CERO, v)));
  return de === a ? t('dibujo.cables.corte', { valor: de }) : t('dibujo.cables.corte.entre', { desde: de, hasta: a });
}

// ─── El banco de octavas ───

/** Como el del paso bajo, con menos de lo de abajo: así se ven las ondas de la suma. Cada octava, lo mismo de ancho. */
export const OCTAVAS_JUNTAS = Object.freeze({ ancho: 204, alto: 98, x0: 24, x1: 200, y0: 6, y1: 82, hz: [30, 16000], db: [18, -36] });

const sitioEnOctavas = (hz) => {
  const { x0, x1, hz: [grave, agudo] } = OCTAVAS_JUNTAS;
  return x0 + (x1 - x0) * Math.log2(hz / grave) / Math.log2(agudo / grave);
};
const alturaEnOctavas = (db) => {
  const { y0, y1, db: [arriba, abajo] } = OCTAVAS_JUNTAS;
  return y0 + (y1 - y0) * (arriba - entre(db, abajo, arriba)) / (arriba - abajo);
};

/** Dónde se mira, `[x, hercios]`, con tantos puntos por píxel. */
const rejaDeOctavas = (porPixel, { x0, x1, hz: [grave, agudo] } = OCTAVAS_JUNTAS) =>
  Array.from({ length: (x1 - x0) * porPixel + 1 }, (_, i) => [x0 + i / porPixel, grave * (agudo / grave) ** (i / porPixel / (x1 - x0))]);
const REJA_DE_BANDA = rejaDeOctavas(1);
/** Más junta: donde dos bandas se quitan, la suma hace un pico hacia abajo muy estrecho. */
const REJA_DE_SUMA = rejaDeOctavas(2);

const ROTULOS_DE_OCTAVA = octaveFilterBankConfig.centerFrequencies.map(hz => [sitioEnOctavas(hz), hz < 1000 ? `${hz}` : `${hz / 1000}k`]);
const EJES_OCTAVAS = [
  ['path', 'eje', { d: [0, -12, -24, -36].map(db => `M${OCTAVAS_JUNTAS.x0} ${f(alturaEnOctavas(db))}H${OCTAVAS_JUNTAS.x1}`).join('') }],
  ['path', 'eje eje--hz', { d: ROTULOS_DE_OCTAVA.map(([x]) => `M${f(x)} ${OCTAVAS_JUNTAS.y0}V${OCTAVAS_JUNTAS.y1}`).join('') }],
  ...[0, -12, -24, -36].map(db => ['text', 'cifra cifra--db', { x: OCTAVAS_JUNTAS.x0 - 3, y: f(alturaEnOctavas(db) + 3) }, db ? `−${-db}` : '0']),
  ['text', 'cifra cifra--db', { x: OCTAVAS_JUNTAS.x0 - 3, y: OCTAVAS_JUNTAS.y0 + 4 }, 'dB']
];
/** Lo que ocupa a cada lado la cifra de la banda que se toca: las que caen debajo se callan. */
const MEDIA_CIFRA = 24;

const conSigno = (db) => `${db < 0 ? '−' : '+'}${Math.abs(db).toFixed(1)} dB`;

/** Lo que una curva asoma por encima del suelo del dibujo; por debajo no se pinta, que se amontonarían las ocho en la misma raya. */
function loQueAsoma(enDb) {
  const suelo = OCTAVAS_JUNTAS.db[1];
  const sale = [];
  let antes = null;
  for (const [x, hz] of REJA_DE_BANDA) {
    const db = enDb(hz);
    if (antes && (db > suelo) !== (antes[1] > suelo)) sale.push([antes[0] + (x - antes[0]) * (suelo - antes[1]) / (db - antes[1]), OCTAVAS_JUNTAS.y1]);
    if (db > suelo) sale.push([x, alturaEnOctavas(db)]);
    antes = [x, db];
  }
  return sale;
}

/** Las ocho curvas de la última vez: al girar un mando solo cambia la suya. */
const bandasHechas = [];
function curvaDeBanda(banco, i, dial, fs) {
  const hecha = bandasHechas[i];
  if (hecha?.dial === dial && hecha.fs === fs) return hecha.d;
  // Con su mando a cero una banda no asoma, así que ni se mira
  const d = dial > 0 ? camino(loQueAsoma(hz => banco.banda(i, hz))) : '';
  bandasHechas[i] = { dial, fs, d };
  return d;
}

/**
 * Las ocho bandas, tenues; todas juntas, con sus fases; y resaltada la del mando que se toca, con su centro debajo.
 *
 * @param {{ diales: number[], banda: number, fs?: number }} mandos los ocho, de 0 a 10, y cuál se toca
 */
export function dibujoDeOctavas({ diales, banda, fs }) {
  const { ancho, alto, x0, y0, y1 } = OCTAVAS_JUNTAS;
  const banco = bancoDeOctavas(diales, fs);
  const centro = octaveFilterBankConfig.circuito.centros[banda];
  const cifra = formatFrequencyHz(centro);
  const x = sitioEnOctavas(centro);
  const xCifra = entre(x, MEDIA_CIFRA, ancho - MEDIA_CIFRA);

  let pico = { db: -Infinity };
  const juntas = REJA_DE_SUMA.map(([donde, hz]) => {
    const db = banco.suma(hz);
    if (db > pico.db) pico = { db, hz };
    return [donde, alturaEnOctavas(db)];
  });
  const todas = camino(juntas);
  const suyas = diales.map((dial, i) => curvaDeBanda(banco, i, dial, fs));
  const muda = pico.db === -Infinity;
  const clave = muda ? 'dibujo.octavas.nada' : diales[banda] > 0 ? 'dibujo.octavas' : 'dibujo.octavas.cerrada';

  return {
    clase: 'octavas', ancho, alto,
    texto: t(clave, { centro: cifra, nivel: conSigno(banco.banda(banda, centro)), pico: conSigno(pico.db), donde: muda ? '' : formatFrequencyHz(+pico.hz.toPrecision(2)) }),
    piezas: [
      ...EJES_OCTAVAS,
      ['path', 'relleno', { d: muda ? '' : `${todas}V${y1}H${x0}Z` }],
      ...suyas.map(d => ['path', 'banda', { d }]),
      ['path', 'marca', { d: `M${f(x)} ${y0}V${y1}` }],
      ['path', 'trazo', { d: todas }],
      ['path', 'tocado', { d: suyas[banda] }],
      ...ROTULOS_DE_OCTAVA.map(([suyo, letra]) => ['text', 'cifra', { x: f(suyo), y: alto - 4 }, Math.abs(suyo - xCifra) < MEDIA_CIFRA + 9 ? '' : letra]),
      ['text', 'cifra cifra--marca', { x: f(xCifra), y: alto - 4 }, cifra]
    ]
  };
}

// ─── La envolvente ───

/**
 * El recuadro, y lo que cabe en él de alto. Según el mando: la envolvente (V), la que sale a la matriz, que puede ir del revés, o lo que
 * gana la señal (dB). De ancho, cada tramo tiene lo suyo: `minimo`, para su cifra, y de lo que sobra, más cuanto más dura (en décadas). Por
 * dentro de cada uno el tiempo corre igual, así que la curva es la de verdad. `meseta`, el sustain, y `cola`, lo que se ve de la caída tras
 * lo que dice su cifra, que es el 95 %: las dos siguen al paso del tramo del que salen.
 */
export const ENVOLVENTE = Object.freeze({
  ancho: 204, alto: 84, y0: 15, y1: 69, minimo: 32, meseta: 26, cola: 7,
  voltios: [envelopeShaperConfig.circuito.tope.alto, 0],
  conSigno: [envelopeShaperConfig.circuito.tope.alto, -envelopeShaperConfig.circuito.tope.alto],
  db: [15, -60]
});
const DECADA = 1e-3;
const TEXTO_DEL_MODO = ['puertaVueltas', 'vueltas', 'puerta', 'disparo', 'queda'];

/** Las cifras, cortas, que van juntas: «49 ms», «0.1 ms», «3.9 s». */
const corto = (s) => (s >= 0.9995 ? `${s.toFixed(1)} s` : `${(s * 1000).toFixed(s >= 0.00995 ? 0 : 1)} ms`);

/**
 * Dónde empieza y acaba cada tramo, y cuánto `sigue` tras su cifra (en veces lo que dura). `sitioDe(fase, t)`: dónde cae lo que pasa `t`
 * segundos después de empezar; en el sustain, al final de la meseta, y si ya no cabe, nada.
 */
function repartir({ tramos, seQueda, periodo }) {
  const { ancho, minimo, meseta, cola } = ENVOLVENTE;
  const pesos = tramos.map(({ dura }) => Math.log10(1 + dura / DECADA));
  const total = pesos.reduce((a, b) => a + b);
  const fijo = (seQueda ? meseta : 0) + (periodo ? 0 : cola);
  const sobra = ancho - fijo - minimo * tramos.length;
  const sitios = {};
  let x = 0;
  tramos.forEach(({ fase, dura }, i) => {
    const largo = minimo + sobra * pesos[i] / total;
    const mas = fase === 'decay' && seQueda ? meseta : fase === 'release' && !periodo ? cola : 0;
    sitios[fase] = { dura, x0: x, x1: x += largo, sigue: 1 + mas / largo };
    if (fase === 'decay' && seQueda) sitios.sustain = { x0: x, x1: x += meseta };
  });
  const sitioDe = (fase, t) => {
    const { x0, x1, dura, sigue } = sitios[fase];
    const parte = Math.min(t / dura, fase === 'decay' ? sigue : Infinity);
    return parte < sigue + 1e-9 ? x0 + (x1 - x0) * parte : null;
  };
  return { sitios, sitioDe };
}

/** En qué momentos de un tramo se pone un punto: seguidos, y donde la curva hace esquina por topar arriba o abajo. */
function momentos(tramo, hasta, esquinas) {
  const { desde, meta, tau } = tramo;
  const pasos = Math.ceil(24 * hasta / tramo.dura);
  const donde = Array.from({ length: pasos + 1 }, (_, i) => hasta * i / pasos);
  for (const v of esquinas) {
    const t = tau * Math.log((desde - meta) / (v - meta));
    if (t > 0 && t < hasta) donde.push(t);
  }
  return donde.sort((a, b) => a - b);
}

/**
 * @param {{ mode: number, delay: number, attack: number, decay: number, sustain: number, release: number, envelopeLevel: number, signalLevel: number }} mandos
 *   como los da su perilla
 * @param {'delay'|'attack'|'decay'|'sustain'|'release'|'envelopeLevel'|'signalLevel'} mando el que se toca
 */
export function dibujoDeEnvolvente(mandos, mando) {
  const { ancho, alto, y0, y1 } = ENVOLVENTE;
  const forma = formaDeEnvolvente(mandos);
  const { tramos, seQueda, sinSoltar, periodo, nivel } = forma;
  const { sitios, sitioDe } = repartir(forma);

  // Lo alto que va, según lo que gobierne el mando; `atope`, lo mismo con el nivel al máximo
  const senal = mando === 'signalLevel';
  const matriz = mando === 'envelopeLevel';
  const [arriba, abajo] = senal ? ENVOLVENTE.db : matriz ? ENVOLVENTE.conSigno : ENVOLVENTE.voltios;
  const y = (cuanto) => y0 + (y1 - y0) * (arriba - entre(cuanto, abajo, arriba)) / (arriba - abajo);
  const cuantoSenal = dialToLogGain(mandos.signalLevel, envelopeShaperConfig.signalLevelCurve.logBase);
  const atenua = 20 * Math.log10(cuantoSenal);
  const conNivel = senal ? (e) => gananciaDeSenal(e) + atenua : matriz ? (e) => e * mandos.envelopeLevel / 5 : (e) => e;
  const aTope = senal ? gananciaDeSenal : (e) => e;
  const altura = (v) => y(conNivel(voltiosDeEnvolvente(v)));

  const { tope, salida, vca } = envelopeShaperConfig.circuito;
  const esquinas = [tope.alto / salida.ganancia];
  if (senal) for (const resta of [0, atenua]) esquinas.push((tope.alto + (abajo - resta - gananciaDeSenal(tope.alto)) / vca.dbPorVoltio) / salida.ganancia);

  const curvaDe = (tramo, sube) => {
    const { sigue } = sitios[tramo.fase];
    return momentos(tramo, tramo.dura * sigue, esquinas).map(t => [sitioDe(tramo.fase, t), y(sube(voltiosDeEnvolvente(tensionEn(tramo, t))))]);
  };
  const curvas = (sube) => Object.fromEntries(tramos.map((tramo) => {
    const curva = curvaDe(tramo, sube);
    if (tramo.fase === 'decay' && seQueda) curva.push([sitios.sustain.x1, y(sube(voltiosDeEnvolvente(nivel)))]);
    return [tramo.fase, curva];
  }));
  const suya = curvas(conNivel);
  const seguida = (c, fases) => camino(fases.flatMap(fase => c[fase]));
  const suenan = sinSoltar ? ['delay', 'attack', 'decay'] : ['delay', 'attack', 'decay', 'release'];
  const muda = senal && cuantoSenal === 0;

  // El tramo que se toca; con Sustain, la raya de lo alto donde se queda, o donde da la vuelta
  const tocado = sitios[mando]?.dura === undefined ? null : sitios[mando];
  const yNivel = f(altura(nivel));
  const voltios = `${voltiosDeEnvolvente(nivel).toFixed(1)} V`;
  const cifras = tramos.map(({ fase, dura }) => [
    'text', `cifra${fase === mando ? ' cifra--marca' : ''}`, { x: f((sitios[fase].x0 + sitios[fase].x1) / 2), y: alto - 4 }, corto(dura)
  ]);
  const dice = Object.fromEntries(tramos.map(({ fase, dura }) => [fase, enSegundos(dura)]));
  const vuelta = periodo ? enSegundos(periodo) : '';
  const aparte = senal ? (muda ? t('dibujo.envolvente.muda') : t('dibujo.envolvente.senal', { db: `${conNivel(tope.alto) < 0 ? '−' : '+'}${Math.abs(conNivel(tope.alto)).toFixed(0)}` }))
    : matriz ? t('dibujo.envolvente.matriz', { pico: conNivel(tope.alto).toFixed(1).replace('-', '−') }) : '';

  /**
   * Dónde va el punto. La altura es la que hay. De ancho, lo que llevaría la curva para estar a esa altura: así va por ella aunque el ataque
   * empiece a medias o un cable cambie los tiempos. Si al soltar iba más alta que el sustain, cae desde donde iba.
   */
  const punto = ({ tramo, v, avance, saleDe }) => {
    const fase = [null, 'delay', 'attack', 'decay', 'release'][tramo];
    if (!fase) return { x: 0, y: f(altura(0)) };
    const sitio = sitios[fase];
    const { desde, meta, tau } = tramos[tramo - 1];
    const sale = fase === 'release' ? Math.max(desde, saleDe) : desde;
    const veces = (sale - meta) / (v - meta);
    const lleva = fase === 'delay' ? avance * sitio.dura : veces > 0 && veces < Infinity ? Math.max(0, tau * Math.log(veces)) : Infinity;
    // Acabada la caída, a esperar al principio
    return { x: f(sitioDe(fase, lleva) ?? (periodo ? sitio.x1 : 0)), y: f(altura(v)) };
  };

  return {
    clase: 'envolvente', ancho, alto, sitioDe, punto,
    texto: `${t(`dibujo.envolvente.${TEXTO_DEL_MODO[mandos.mode]}`, { ...dice, nivel: voltios, periodo: vuelta })}${aparte && `. ${aparte}`}`,
    piezas: [
      ['path', 'tramo', { d: tocado ? `M${f(tocado.x0)} ${y0}H${f(tocado.x1)}V${y1}H${f(tocado.x0)}Z` : '' }],
      ['path', 'eje', { d: `M0 ${f(y(senal ? abajo : 0))}H${ancho}` }],
      ['path', 'eje eje--hz', { d: Object.values(sitios).slice(1).map(({ x0 }) => `M${f(x0)} ${y0}V${y1}`).join('') }],
      // Detrás: con un nivel, la envolvente a tope; y en Hold, la caída, que no llega sola
      ['path', 'trazo trazo--tope', { d: `${senal || matriz ? seguida(curvas(aTope), suenan) : ''}${sinSoltar && !muda ? camino(suya.release) : ''}` }],
      ['path', 'trazo', { d: muda ? '' : seguida(suya, suenan) }],
      ['path', 'tocado', { d: tocado ? camino(suya[mando].filter(([x]) => x <= tocado.x1 + 1e-6)) : '' }],
      ['path', 'marca', { d: mando === 'sustain' ? `M0 ${yNivel}H${ancho}` : '' }],
      ...cifras,
      ['text', 'cifra', { x: f(sitios.sustain ? (sitios.sustain.x0 + sitios.sustain.x1) / 2 : 0), y: alto - 4 }, sinSoltar ? '∞' : ''],
      ['text', 'cifra cifra--derecha', { x: ancho, y: 9 }, periodo ? `↻ ${vuelta}` : ''],
      ['text', 'cifra cifra--izquierda cifra--nivel', { x: 0, y: 9 }, mando === 'sustain' ? voltios : '']
    ]
  };
}
